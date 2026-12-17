# SPDX-License-Identifier: 0BSD

"""Crash recovery and adaptive diagnostics for MeshChatX.

Uses entropy, KL-divergence, and Bayesian weight learning. Crash history is
persisted. Priors refine over time (conjugate Beta-Binomial model).
"""

import asyncio
import contextlib
import faulthandler
import hashlib
import json
import os
import platform
import shutil
import signal
import sqlite3
import sys
import threading
import time
import traceback

import psutil
import RNS

from meshchatx.src.backend.log_redaction import redact_diagnostic_text
from meshchatx.src.backend.recovery.crash_recovery_analysis import (
    CrashRecoveryAnalysisMixin,
)
from meshchatx.src.env_utils import env_bool

_DEFAULT_PRIORS = {
    "DB_SYNC_FAILURE": 0.05,
    "DB_CORRUPTION": 0.05,
    "ASYNC_RACE": 0.10,
    "CROSS_LOOP_BOUND": 0.10,
    "OOM": 0.02,
    "CONFIG_MISSING": 0.01,
    "FILESYSTEM_PERMISSION_DENIED": 0.05,
    "RNS_IDENTITY_FAILURE": 0.05,
    "LXMF_STORAGE_FAILURE": 0.05,
    "INTERFACE_OFFLINE": 0.05,
    "UNSUPPORTED_PYTHON": 0.05,
    "LEGACY_SYSTEM_LIMITATION": 0.05,
}

# Repeat reports for the same crash signature are summarized instead of
# re-printing the full diagnosis, so a crash loop cannot flood stderr.
_REPEAT_REPORT_WINDOW_SEC = 60.0

# Crash reports are mirrored to <storage_dir>/crash_reports/, capped.
_CRASH_REPORT_KEEP = 20


class CrashRecovery(CrashRecoveryAnalysisMixin):
    """Intercept crashes and report diagnostics plus environment state.

    Learns from crash history to refine root-cause probabilities over time.
    """

    def __init__(
        self,
        storage_dir=None,
        database_path=None,
        public_dir=None,
        reticulum_config_dir=None,
        database=None,
        log_handler=None,
    ):
        self.storage_dir = storage_dir
        self.database_path = database_path
        self.public_dir = public_dir
        self.reticulum_config_dir = reticulum_config_dir
        self.database = database
        self.log_handler = log_handler
        self.app = None
        self.enabled = True
        self._learned_priors = None
        # Re-entrancy is per-thread. a shared bool would either miss the
        # guard under a non-atomic check-set or suppress a second thread's
        # report entirely. The report lock serializes output instead.
        self._local = threading.local()
        self._report_lock = threading.Lock()
        self._signature_last_report: dict[str, float] = {}
        self._prev_sys_hook = None
        self._prev_threading_hook = None
        self._prev_unraisable_hook = None

        # Check environment variable to allow disabling the recovery system
        if env_bool("MESHCHAT_NO_CRASH_RECOVERY"):
            self.enabled = False

    def install(self):
        """Installs the crash recovery exception hook into the system.

        Covers both the main thread (sys.excepthook) and background
        threads (threading.excepthook).  A daemon worker dying silently is
        a common source of hard-to-diagnose failures, so its exception is
        diagnosed and logged without tearing down the whole process.
        """
        if not self.enabled:
            return

        if self._prev_sys_hook is None:
            self._prev_sys_hook = sys.excepthook
        sys.excepthook = self.handle_exception

        if self._prev_threading_hook is None:
            self._prev_threading_hook = threading.excepthook
        threading.excepthook = self._handle_thread_exception

        if self._prev_unraisable_hook is None:
            self._prev_unraisable_hook = sys.unraisablehook
        sys.unraisablehook = self._handle_unraisable

        # Native crashes (segfaults inside RNS crypto, codec libs, sqlite)
        # never reach Python hooks. faulthandler at least dumps the frames.
        with contextlib.suppress(Exception):
            faulthandler.enable()
        # Manual all-thread stack dump for diagnosing silent wedges:
        #   kill -USR1 <pid>   (or: podman exec <ctr> kill -USR1 1)
        # Only meaningful in the main thread. suppress on non-POSIX.
        if hasattr(signal, "SIGUSR1"):
            with contextlib.suppress(Exception):
                faulthandler.register(signal.SIGUSR1, all_threads=True, chain=False)

        # asyncio task exceptions ("never retrieved") and loop errors are
        # not covered by sys.excepthook. route them through this handler.
        self.install_asyncio_handlers()

    def disable(self):
        """Disables the crash recovery system manually."""
        self.enabled = False
        if self._prev_sys_hook is not None:
            sys.excepthook = self._prev_sys_hook
            self._prev_sys_hook = None
        if self._prev_threading_hook is not None:
            threading.excepthook = self._prev_threading_hook
            self._prev_threading_hook = None
        if self._prev_unraisable_hook is not None:
            sys.unraisablehook = self._prev_unraisable_hook
            self._prev_unraisable_hook = None
        try:
            from meshchatx.src.backend.async_utils import AsyncUtils

            AsyncUtils.set_exception_handler(None)
        except Exception:
            pass

    def install_asyncio_handlers(self):
        """Attach the loop exception handler to every known event loop."""
        try:
            from meshchatx.src.backend.async_utils import AsyncUtils

            AsyncUtils.set_exception_handler(self.handle_asyncio_exception)
        except Exception:
            pass

    def handle_asyncio_exception(self, loop, context):
        """Loop exception handler routing real exceptions to the diagnosis.

        Message-only contexts (e.g. destroyed pending tasks) stay with the
        default handler.
        """
        if not self.enabled:
            with contextlib.suppress(Exception):
                loop.default_exception_handler(context)
            return
        exc = context.get("exception") if isinstance(context, dict) else None
        if not isinstance(exc, BaseException) or isinstance(
            exc,
            (KeyboardInterrupt, SystemExit),
        ):
            with contextlib.suppress(Exception):
                loop.default_exception_handler(context)
            return
        # asyncio.CancelledError reaching the loop handler is normal
        # teardown noise, not a crash.
        if isinstance(exc, asyncio.CancelledError):
            return
        # This runs on the loop thread: waiting on the report lock would
        # stall every task on the loop while another crash is diagnosed.
        self.handle_exception(
            type(exc),
            exc,
            exc.__traceback__,
            exit_process=False,
            wait_for_report=False,
        )

    def _handle_unraisable(self, args):
        """sys.unraisablehook adapter for __del__ and GC-side exceptions."""
        if not self.enabled or getattr(args, "exc_type", None) is None:
            fallback = self._prev_unraisable_hook or getattr(
                sys,
                "__unraisablehook__",
                None,
            )
            if fallback is not None:
                with contextlib.suppress(Exception):
                    fallback(args)
            return
        # Unraisable hooks can run inside GC pauses or interpreter shutdown;
        # never block them on the report lock.
        self.handle_exception(
            args.exc_type,
            args.exc_value,
            args.exc_traceback,
            exit_process=False,
            wait_for_report=False,
        )

    def _handle_thread_exception(self, args):
        """threading.excepthook adapter. Diagnoses without killing the process."""
        if args.exc_type is None or issubclass(args.exc_type, SystemExit):
            return
        thread_name = getattr(args.thread, "name", "unknown")
        try:
            sys.stderr.write(
                f"\n[crash_recovery] Unhandled exception in thread '{thread_name}':\n",
            )
        except Exception:
            pass
        self.handle_exception(
            args.exc_type,
            args.exc_value,
            args.exc_traceback,
            exit_process=False,
        )

    def update_paths(
        self,
        storage_dir=None,
        database_path=None,
        public_dir=None,
        reticulum_config_dir=None,
    ):
        """Updates the internal paths used for system diagnosis."""
        if storage_dir:
            self.storage_dir = storage_dir
        if database_path:
            self.database_path = database_path
        if public_dir:
            self.public_dir = public_dir
        if reticulum_config_dir:
            self.reticulum_config_dir = reticulum_config_dir

    def set_database(self, database):
        """Provide database access for crash persistence and weight learning."""
        self.database = database
        self._load_learned_priors()

    def _load_learned_priors(self):
        """Load learned Bayesian priors from the config table."""
        if not self.database:
            return
        try:
            raw = self.database.config.get("diagnostic_weights")
            if raw:
                self._learned_priors = json.loads(raw)
        except Exception:
            self._learned_priors = None

    def _get_prior(self, cause_key):
        """Return the learned prior for a cause, falling back to the hardcoded default."""
        if self._learned_priors and cause_key in self._learned_priors:
            return self._learned_priors[cause_key]
        return _DEFAULT_PRIORS.get(cause_key, 0.05)

    def _persist_crash(
        self,
        error_type,
        error_msg,
        causes,
        symptoms,
        entropy,
        divergence,
        exc_value=None,
        exc_traceback=None,
        signature=None,
    ):
        """Store crash event in crash_history for future learning."""
        if not self.database:
            return
        try:
            top_cause = causes[0]["description"] if causes else "Unknown"
            # Store the raw heuristic score, not the normalized share: the
            # learner's confidence gate (min_probability=60) is calibrated
            # against the heuristic scale, where shares run much lower.
            top_prob = causes[0].get("score", causes[0]["probability"]) if causes else 0
            stored_symptoms = dict(symptoms) if isinstance(symptoms, dict) else {}
            if signature:
                stored_symptoms["_signature"] = signature
            self.database.crash_history.insert_crash(
                timestamp=time.time(),
                error_type=error_type,
                error_message=redact_diagnostic_text(error_msg),
                diagnosed_cause=top_cause,
                symptoms=stored_symptoms,
                probability=top_prob,
                entropy=entropy,
                divergence=divergence,
            )
            self.database.crash_history.cleanup_old(max_entries=200)
        except Exception:
            pass

    def _update_learned_weights(self):
        """Bayesian weight update using Beta-Binomial conjugate model.

        Only confident diagnoses train the model: learning from its own
        low-confidence guesses would amplify early mistakes (pseudo-label
        confirmation bias). The posterior is also clamped to a band around
        the default prior so self-labels can shift but never dominate.
        """
        if not self.database:
            return
        try:
            freq_rows = self.database.crash_history.get_cause_frequencies(
                limit=50,
                min_probability=60,
            )
            if not freq_rows:
                return
            total = sum(r["count"] for r in freq_rows)
            if total < 3:
                return

            cause_counts = {r["diagnosed_cause"]: r["count"] for r in freq_rows}
            weights = {}
            for key, default in _DEFAULT_PRIORS.items():
                desc = self._cause_key_to_description(key)
                count = cause_counts.get(desc, 0)
                alpha = 1.0 + count
                beta = 1.0 + (total - count)
                posterior = alpha / (alpha + beta)
                floor = default * 0.25
                ceiling = min(0.9, default * 4.0)
                weights[key] = round(
                    max(floor, min(ceiling, posterior)),
                    4,
                )

            self.database.config.set("diagnostic_weights", json.dumps(weights))
            self._learned_priors = weights
        except Exception:
            pass

    def handle_exception(
        self,
        exc_type,
        exc_value,
        exc_traceback,
        *,
        exit_process=True,
        wait_for_report=True,
    ):
        """Intercepts unhandled exceptions to provide a detailed diagnosis report."""
        if not self.enabled:
            sys.__excepthook__(exc_type, exc_value, exc_traceback)
            return

        # Let keyboard interrupts pass through normally
        if not isinstance(exc_type, type) or issubclass(exc_type, KeyboardInterrupt):
            sys.__excepthook__(exc_type, exc_value, exc_traceback)
            return

        # Guard against re-entrancy per thread: if the diagnostic path itself
        # raises, fall back to the default hook instead of recursing.
        if getattr(self._local, "handling", False):
            sys.__excepthook__(exc_type, exc_value, exc_traceback)
            return
        self._local.handling = True

        try:
            signature = self._crash_signature(exc_type, exc_value, exc_traceback)
            suppressed = self._is_repeat_signature(signature)
            # Serialize concurrent crash reports so two threads do not
            # interleave output. Bounded so a wedged first report cannot
            # block process exit. Non-blocking callers (asyncio loop handler,
            # unraisable hook) drop to a one-liner plus persistence instead.
            acquired = (
                self._report_lock.acquire(timeout=10)
                if wait_for_report
                else self._report_lock.acquire(blocking=False)
            )
            if acquired:
                try:
                    self._diagnose_and_report(
                        exc_type,
                        exc_value,
                        exc_traceback,
                        signature=signature,
                        suppressed=suppressed,
                    )
                finally:
                    self._report_lock.release()
            elif not wait_for_report:
                with contextlib.suppress(Exception):
                    sys.stderr.write(
                        f"[crash_recovery] {signature} "
                        f"{getattr(exc_type, '__name__', exc_type)} report "
                        "deferred: another diagnosis is in progress\n",
                    )
                self._persist_lightweight(
                    exc_type,
                    exc_value,
                    exc_traceback,
                    signature,
                )
            else:
                sys.__excepthook__(exc_type, exc_value, exc_traceback)
        except Exception:
            try:
                sys.__excepthook__(exc_type, exc_value, exc_traceback)
            except Exception:
                pass
        finally:
            self._local.handling = False

        if exit_process:
            sys.exit(1)

    @staticmethod
    def _crash_signature(exc_type, exc_value, exc_traceback):
        """Stable fingerprint: exception type plus top in-app frames.

        Sentry-style grouping: stack frames are normalized to file basename
        and function name, so line shifts do not churn the signature and the
        same root cause lands in the same bucket.
        """
        parts = [getattr(exc_type, "__name__", str(exc_type))]
        try:
            frames = traceback.extract_tb(exc_traceback) if exc_traceback else []
            app_frames = [
                f for f in frames if "meshchat" in f.filename.replace("\\", "/")
            ]
            chosen = app_frames[:4] if app_frames else frames[-4:]
            parts.extend(f"{os.path.basename(f.filename)}:{f.name}" for f in chosen)
        except Exception:
            pass
        raw = "\n".join(parts).encode("utf-8", "replace")
        return hashlib.sha256(raw).hexdigest()[:16]

    def _is_repeat_signature(self, signature):
        """True when this signature produced a full report recently."""
        now = time.monotonic()
        last = self._signature_last_report.get(signature)
        self._signature_last_report[signature] = now
        if len(self._signature_last_report) > 256:
            cutoff = now - _REPEAT_REPORT_WINDOW_SEC
            self._signature_last_report = {
                s: t for s, t in self._signature_last_report.items() if t >= cutoff
            }
            # Rapid churn of distinct signatures can out-run expiry, so drop
            # the oldest entries outright to keep the map bounded.
            if len(self._signature_last_report) > 256:
                oldest = sorted(
                    self._signature_last_report.items(),
                    key=lambda kv: kv[1],
                )
                for s, _ in oldest[: len(self._signature_last_report) - 256]:
                    self._signature_last_report.pop(s, None)
        return last is not None and (now - last) < _REPEAT_REPORT_WINDOW_SEC

    def _persist_lightweight(
        self,
        exc_type,
        exc_value,
        exc_traceback,
        signature,
    ):
        """Persist a deferred crash without the full environment scan.

        Used when the report lock is busy and the caller must not block
        (asyncio loop handler, unraisable hook).
        """
        analysis = self._analyze_cause_full(
            exc_type,
            exc_value,
            {},
            exc_traceback=exc_traceback,
        )
        with contextlib.suppress(Exception):
            self._persist_crash(
                getattr(exc_type, "__name__", str(exc_type)),
                str(exc_value),
                analysis["causes"],
                analysis["symptoms"],
                0.0,
                0.0,
                exc_value=exc_value,
                exc_traceback=exc_traceback,
                signature=signature,
            )

    def _count_signature_occurrences(self, signature):
        """Count prior persisted crashes with this signature."""
        if not self.database or not signature:
            return 0
        try:
            count = 0
            for row in self.database.crash_history.get_recent_crashes(
                limit=200,
            ):
                symptoms = row.get("symptoms")
                if isinstance(symptoms, str):
                    try:
                        symptoms = json.loads(symptoms)
                    except (TypeError, ValueError):
                        continue
                if (
                    isinstance(symptoms, dict)
                    and symptoms.get("_signature") == signature
                ):
                    count += 1
            return count
        except Exception:
            return 0

    def _open_report_file(self, signature):
        """Mirror the report to <storage_dir>/crash_reports/ for attachability."""
        if not self.storage_dir:
            return None
        try:
            report_dir = os.path.join(self.storage_dir, "crash_reports")
            os.makedirs(report_dir, exist_ok=True)
            stamp = time.strftime("%Y%m%d-%H%M%S")
            path = os.path.join(
                report_dir,
                f"crash-{stamp}-{signature or 'na'}.log",
            )
            handle = open(path, "w", encoding="utf-8", errors="replace")
            self._rotate_report_dir(report_dir)
            return handle
        except Exception:
            return None

    @staticmethod
    def _rotate_report_dir(report_dir):
        """Keep only the newest _CRASH_REPORT_KEEP report files."""
        try:
            entries = [
                os.path.join(report_dir, name)
                for name in os.listdir(report_dir)
                if name.startswith("crash-") and name.endswith(".log")
            ]
            if len(entries) <= _CRASH_REPORT_KEEP:
                return
            entries.sort(key=lambda p: os.path.getmtime(p))
            for stale in entries[:-_CRASH_REPORT_KEEP]:
                with contextlib.suppress(OSError):
                    os.remove(stale)
        except Exception:
            pass

    class _TeeWriter:
        """Minimal write/flush fan-out to stderr and a report file."""

        __slots__ = ("_targets",)

        def __init__(self, targets):
            self._targets = targets

        def write(self, text):
            for target in self._targets:
                try:
                    target.write(text)
                except Exception:
                    pass

        def flush(self):
            for target in self._targets:
                try:
                    target.flush()
                except Exception:
                    pass

    class _RedactingWriter:
        """File proxy that scrubs sensitive fragments from each write."""

        __slots__ = ("_target",)

        def __init__(self, target):
            self._target = target

        def write(self, text):
            try:
                self._target.write(redact_diagnostic_text(text))
            except Exception:
                pass

        def flush(self):
            try:
                self._target.flush()
            except Exception:
                pass

    def _diagnose_and_report(
        self,
        exc_type,
        exc_value,
        exc_traceback,
        signature=None,
        suppressed=False,
    ):
        """Render the crash diagnosis report to stderr and a report file."""
        error_msg = str(exc_value)
        error_type = exc_type.__name__

        if suppressed:
            # Same signature reported within the window: persist for learning
            # but keep stderr quiet so a crash loop cannot flood the console.
            try:
                sys.stderr.write(
                    f"[crash_recovery] repeat crash {signature} "
                    f"({error_type}: {error_msg[:120]}) suppressed\n",
                )
            except Exception:
                pass
            analysis = self._analyze_cause_full(
                exc_type,
                exc_value,
                {},
                exc_traceback=exc_traceback,
            )
            entropy, divergence = self._calculate_system_entropy({})
            with contextlib.suppress(Exception):
                self._persist_crash(
                    error_type,
                    error_msg,
                    analysis["causes"],
                    analysis["symptoms"],
                    entropy,
                    divergence,
                    exc_value=exc_value,
                    exc_traceback=exc_traceback,
                    signature=signature,
                )
                self._update_learned_weights()
            return

        report_file = self._open_report_file(signature)
        targets = [sys.stderr]
        if report_file is not None:
            targets.append(self._RedactingWriter(report_file))
        out = self._TeeWriter(targets)

        try:
            self._write_report_body(
                out,
                exc_type,
                exc_value,
                exc_traceback,
                error_type,
                error_msg,
                signature,
            )
        finally:
            if report_file is not None:
                with contextlib.suppress(Exception):
                    report_file.close()

    def _write_report_body(
        self,
        out,
        exc_type,
        exc_value,
        exc_traceback,
        error_type,
        error_msg,
        signature,
    ):
        # Print visual separator
        out.write("\n" + "=" * 70 + "\n")
        out.write("!!! APPLICATION CRASH DETECTED !!!\n")
        out.write("=" * 70 + "\n")

        if signature:
            out.write(f"\nCrash Signature: {signature}\n")
            occurrences = self._count_signature_occurrences(signature)
            if occurrences:
                out.write(
                    f"  This signature has been seen {occurrences} "
                    "time(s) before in crash history.\n",
                )

        top_frame = self._top_app_frame(exc_traceback)
        if top_frame is not None:
            out.write(
                f"  Top app frame: {os.path.basename(top_frame.filename)}:"
                f"{top_frame.lineno} in {top_frame.name}\n",
            )

        out.write("\nError Summary:\n")
        out.write(f"  Type:    {error_type}\n")
        out.write(f"  Message: {error_msg}\n")

        # Perform logical diagnosis
        out.write("\nSystem Environment Diagnosis:\n")
        diagnosis_results = {}
        try:
            diagnosis_results = self.run_diagnosis(file=out, crash_exception=exc_value)
        except Exception as e:
            out.write(f"  [ERROR] Failed to complete diagnosis: {e}\n")

        out.write("\nRoot Cause Analysis:\n")
        analysis = self._analyze_cause_full(
            exc_type,
            exc_value,
            diagnosis_results,
            exc_traceback=exc_traceback,
        )
        causes = analysis["causes"]
        symptoms = analysis["symptoms"]

        entropy, divergence = self._calculate_system_entropy(diagnosis_results)

        out.write(f"  [System Entropy: {entropy:.4f} bits]\n")
        out.write(f"  [KL-Divergence: {divergence:.4f} bits]\n")

        if self.log_handler:
            log_ent = self.log_handler.current_log_entropy
            err_rate = self.log_handler.current_error_rate
            out.write(f"  [Log Entropy (60s): {log_ent:.4f} bits]\n")
            out.write(f"  [Error Rate (60s): {err_rate:.2%}]\n")

        if self._learned_priors:
            out.write("  [Bayesian Priors: Learned from crash history]\n")

        out.write("  (shares are normalized across candidate causes)\n")

        for cause in causes:
            out.write(
                f"  - [{cause['probability']}% Probability] {cause['description']}\n",
            )
            out.write(f"    Reasoning: {cause['reasoning']}\n")

        out.write("\nTechnical Traceback:\n")
        traceback.print_exception(exc_type, exc_value, exc_traceback, file=out)

        self._write_recent_log_tail(out)

        out.write("\n" + "=" * 70 + "\n")
        out.write("Recovery Suggestions:\n")

        # Dynamic suggestions based on causes
        if causes:
            for i, cause in enumerate(causes, 1):
                for suggestion in cause.get("suggestions", []):
                    out.write(f"  {i}. {suggestion}\n")
        else:
            # Fallback standard suggestions
            out.write("  1. Review the 'System Environment Diagnosis' section above.\n")
            out.write(
                "  2. Verify that all dependencies are installed (poetry install or pip install -r requirements.txt).\n",
            )
            out.write(
                "  3. If database corruption is suspected, try starting with --auto-recover.\n",
            )

        out.write(
            "  *. If the issue persists, report it to Ivan over another LXMF client: f489752fbef161c64d65e385a4e9fc74\n",
        )
        out.write("=" * 70 + "\n\n")
        out.flush()

        # Persist crash and update weights (best-effort, never raise)
        with contextlib.suppress(Exception):
            self._persist_crash(
                error_type,
                error_msg,
                causes,
                symptoms,
                entropy,
                divergence,
                exc_value=exc_value,
                exc_traceback=exc_traceback,
                signature=signature,
            )
            self._update_learned_weights()

    @staticmethod
    def _top_app_frame(exc_traceback):
        """Deepest traceback frame inside application code, if any."""
        if exc_traceback is None:
            return None
        try:
            frames = traceback.extract_tb(exc_traceback)
            app_frames = [
                f for f in frames if "meshchat" in f.filename.replace("\\", "/")
            ]
            if app_frames:
                return app_frames[-1]
            return frames[-1] if frames else None
        except Exception:
            return None

    def _write_recent_log_tail(self, out):
        """Last warnings/errors from the in-memory log ring as breadcrumbs."""
        handler = self.log_handler
        if handler is None:
            return
        try:
            with handler.lock:
                entries = [
                    e
                    for e in list(handler.logs_buffer)
                    if e.get("level") in ("WARNING", "ERROR", "CRITICAL")
                ][-12:]
        except Exception:
            return
        if not entries:
            return
        out.write("\nRecent warnings/errors (breadcrumbs):\n")
        for entry in entries:
            msg = str(entry.get("message", "")).replace("\n", " ")[:200]
            module = entry.get("module", "?")
            level = entry.get("level", "?")
            out.write(f"  [{level}] {module}: {msg}\n")

    def run_diagnosis(self, file=sys.stderr, crash_exception=None):
        """Performs a series of OS-agnostic checks on the application's environment."""
        results = {
            "low_memory": False,
            "config_missing": False,
            "available_mem_mb": 0,
            "db_type": "file",
            "permission_denied": False,
        }

        # Basic System Info
        file.write(
            f"- OS: {platform.system()} {platform.release()} ({platform.machine()})\n",
        )
        file.write(f"- Python: {sys.version.split()[0]}\n")

        self._append_permission_failure_diagnosis(crash_exception, file, results)

        # Resource Monitoring
        with contextlib.suppress(Exception):
            mem = psutil.virtual_memory()
            results["available_mem_mb"] = mem.available / (1024**2)
            file.write(
                f"- Memory: {mem.percent}% used ({results['available_mem_mb']:.1f} MB available)\n",
            )
            if mem.percent > 95 or results["available_mem_mb"] < 400:
                results["low_memory"] = True
                file.write("  [CRITICAL] System memory is dangerously low!\n")

        # Filesystem Status
        if self.storage_dir:
            file.write(f"- Storage Path: {self.storage_dir}\n")
            if not os.path.exists(self.storage_dir):
                parent = os.path.dirname(self.storage_dir.rstrip(os.sep))
                if parent and os.path.exists(parent):
                    pw = os.access(parent, os.W_OK)
                    file.write(
                        "  [ERROR] Storage path does not exist. Parent "
                        f"{'is writable (mkdir should succeed)' if pw else 'is NOT writable (permission issue)'}\n",
                    )
                else:
                    file.write(
                        "  [ERROR] Storage path does not exist. Check MESHCHAT_STORAGE_DIR "
                        "or parent paths.\n",
                    )
            else:
                if not os.access(self.storage_dir, os.W_OK):
                    file.write(
                        "  [ERROR] Storage path is NOT writable. Check filesystem permissions.\n",
                    )

                with contextlib.suppress(Exception):
                    usage = shutil.disk_usage(self.storage_dir)
                    free_mb = usage.free / (1024**2)
                    file.write(f"  - Disk Space: {free_mb:.1f} MB free\n")
                    if free_mb < 50:
                        file.write(
                            "  [CRITICAL] Disk space is critically low (< 50MB)!\n",
                        )

        # Database Integrity
        if self.database_path:
            file.write(f"- Database: {self.database_path}\n")
            if self.database_path == ":memory:":
                results["db_type"] = "memory"
                file.write("  - Type: In-Memory\n")
            elif os.path.exists(self.database_path):
                if os.path.getsize(self.database_path) == 0:
                    file.write(
                        "  [WARNING] Database file exists but is empty (0 bytes).\n",
                    )
                else:
                    try:
                        # Open in read-only mode for safety during crash handling
                        conn = sqlite3.connect(
                            f"file:{self.database_path}?mode=ro",
                            uri=True,
                        )
                        cursor = conn.cursor()
                        cursor.execute("PRAGMA integrity_check")
                        res = cursor.fetchone()[0]
                        if res != "ok":
                            file.write(
                                f"  [ERROR] Database corruption detected: {res}\n",
                            )
                        else:
                            file.write("  - Integrity: OK\n")
                        conn.close()
                    except sqlite3.DatabaseError as e:
                        file.write(
                            f"  [ERROR] Database is unreadable or not a SQLite file: {e}\n",
                        )
                    except Exception as e:
                        file.write(f"  [ERROR] Database check failed: {e}\n")
            else:
                file.write("  - Database: File not yet created\n")

        # Frontend Assets
        if self.public_dir:
            file.write(f"- Frontend Assets: {self.public_dir}\n")
            if not os.path.exists(self.public_dir):
                file.write(
                    "  [ERROR] Frontend directory is missing. Web interface will fail to load.\n",
                )
            else:
                index_path = os.path.join(self.public_dir, "index.html")
                if not os.path.exists(index_path):
                    file.write(
                        "  [ERROR] index.html not found in frontend directory!\n",
                    )
                else:
                    file.write("  - Frontend Status: Assets verified\n")

        # Reticulum Status
        results.update(self.run_reticulum_diagnosis(file=file))

        return results

    def run_reticulum_diagnosis(self, file=sys.stderr):
        """Diagnoses the Reticulum Network Stack environment."""
        file.write("- Reticulum Network Stack:\n")
        results = {"config_missing": False, "active_interfaces": 0}

        config_dir = self.reticulum_config_dir or getattr(
            RNS.Reticulum,
            "configpath",
            None,
        )
        if config_dir is None:
            config_dir = ""
        display_cfg = config_dir if str(config_dir).strip() else "(not resolved yet)"
        file.write(f"  - Config Directory: {display_cfg}\n")

        if not str(config_dir).strip():
            file.write(
                "  [INFO] Config path not set until Reticulum initializes. "
                "skipping on-disk config checks.\n",
            )
            results["config_not_resolved"] = True
        elif not os.path.exists(config_dir):
            file.write("  [ERROR] Reticulum config directory does not exist.\n")
            results["config_missing"] = True
            return results

        if str(config_dir).strip():
            config_file = os.path.join(config_dir, "config")
            if not os.path.exists(config_file):
                file.write("  [ERROR] Reticulum config file is missing.\n")
                results["config_missing"] = True
            else:
                try:
                    # Basic config validation
                    with open(config_file) as f:
                        content = f.read()
                        if "[reticulum]" not in content:
                            file.write(
                                "  [ERROR] Reticulum config file is invalid (missing [reticulum] section).\n",
                            )
                            results["config_invalid"] = True
                        else:
                            file.write("  - Config File: OK\n")
                except Exception as e:
                    file.write(f"  [ERROR] Could not read Reticulum config: {e}\n")
                    results["config_unreadable"] = True

            # Extract recent RNS log entries if possible
            # Check common log file locations
            log_paths = [
                os.path.join(config_dir, "logfile"),
                os.path.join(config_dir, "rnsd.log"),
                "/var/log/rnsd.log",
            ]

            found_logs = False
            for logfile in log_paths:
                if os.path.exists(logfile):
                    file.write(f"  - Recent Log Entries ({logfile}):\n")
                    try:
                        with open(logfile) as f:
                            lines = f.readlines()
                            if not lines:
                                file.write("    (Log file is empty)\n")
                            else:
                                for line in lines[-15:]:
                                    if "ERROR" in line or "CRITICAL" in line:
                                        file.write(f"    > [ALERT] {line.strip()}\n")
                                    else:
                                        file.write(f"    > {line.strip()}\n")
                        found_logs = True
                        break  # Stop at first found log file
                    except Exception as e:
                        file.write(f"    [ERROR] Could not read logfile: {e}\n")

            if not found_logs:
                file.write("  - Logs: No RNS log files found in standard locations.\n")

        # Check for interfaces and transport status
        with contextlib.suppress(Exception):
            # Try to get more info from RNS if it's already running
            if hasattr(RNS.Transport, "interfaces") and RNS.Transport.interfaces:
                results["active_interfaces"] = len(RNS.Transport.interfaces)
                file.write(f"  - Active Interfaces: {results['active_interfaces']}\n")
                for iface in RNS.Transport.interfaces:
                    status = "Active" if iface.online else "Offline"
                    file.write(f"    > {iface} [{status}]\n")
            else:
                file.write(
                    "  - Active Interfaces: None registered (Reticulum may not be initialized yet)\n",
                )

        # Check for common port conflicts
        common_ports = [4242, 8000, 8080]  # Reticulum default is often 4242
        for port in common_ports:
            with contextlib.suppress(Exception):
                for conn in psutil.net_connections():
                    if conn.laddr.port == port and conn.status == "LISTEN":
                        file.write(
                            f"  [ALERT] Port {port} is already in use by PID {conn.pid}. Potential conflict.\n",
                        )

        return results
