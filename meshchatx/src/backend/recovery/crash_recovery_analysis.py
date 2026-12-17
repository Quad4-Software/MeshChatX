# SPDX-License-Identifier: 0BSD

import contextlib
import errno
import os
import platform
import re
import sys
import traceback


class CrashRecoveryAnalysisMixin:
    @staticmethod
    def _cause_key_to_description(key):
        """Map internal cause keys to their human-readable descriptions."""
        mapping = {
            "DB_SYNC_FAILURE": "In-Memory Database Sync Failure",
            "DB_CORRUPTION": "SQLite Database Corruption",
            "ASYNC_RACE": "Asynchronous Initialization Race Condition",
            "CROSS_LOOP_BOUND": "Cross-Loop asyncio Primitive Reuse",
            "OOM": "System Resource Exhaustion (OOM)",
            "CONFIG_MISSING": "Missing Reticulum Configuration",
            "FILESYSTEM_PERMISSION_DENIED": "Filesystem Permission Denied",
            "RNS_IDENTITY_FAILURE": "Reticulum Identity Load Failure",
            "LXMF_STORAGE_FAILURE": "LXMF Router Storage Failure",
            "INTERFACE_OFFLINE": "Reticulum Interface Initialization Failure",
            "UNSUPPORTED_PYTHON": "Unsupported Python Environment",
            "LEGACY_SYSTEM_LIMITATION": "Legacy System Resource Limitation",
        }
        return mapping.get(key, key)

    def _analyze_cause(self, exc_type, exc_value, diagnosis, exc_traceback=None):
        """Rank likely root causes using heuristics and Bayesian priors."""
        return self._analyze_cause_full(
            exc_type,
            exc_value,
            diagnosis,
            exc_traceback=exc_traceback,
        )["causes"]

    def _analyze_cause_full(
        self,
        exc_type,
        exc_value,
        diagnosis,
        exc_traceback=None,
    ):
        causes = []
        error_msg = str(exc_value).lower()
        error_type = exc_type.__name__.lower()

        # Traceback evidence: which subsystems appear in the failing stack.
        # Frames in application code carry far more signal than the exception
        # message alone, which is why the analysis reads the traceback.
        frame_paths = []
        if exc_traceback is not None:
            try:
                frame_paths = [
                    f.filename.replace("\\", "/").lower()
                    for f in traceback.extract_tb(exc_traceback)
                ]
            except Exception:
                frame_paths = []

        def frames_have(*needles):
            return any(needle in path for needle in needles for path in frame_paths)

        # Define potential root causes with prior probabilities (learned or default)
        potential_causes = {
            "DB_SYNC_FAILURE": {
                "probability": self._get_prior("DB_SYNC_FAILURE"),
                "description": "In-Memory Database Sync Failure",
                "reasoning": "A background thread attempted to access an in-memory database that was not initialized in its local context.",
                "suggestions": [
                    "Ensure the application is using a shared connection for :memory: databases.",
                    "Update to the latest version of MeshChatX which includes a fix for this.",
                ],
            },
            "DB_CORRUPTION": {
                "probability": self._get_prior("DB_CORRUPTION"),
                "description": "SQLite Database Corruption",
                "reasoning": "The database file on disk has become physically or logically corrupted.",
                "suggestions": [
                    "Use --auto-recover to attempt a repair.",
                    "Restore from a recent backup using --restore-db <backup_path>.",
                ],
            },
            "ASYNC_RACE": {
                "probability": self._get_prior("ASYNC_RACE"),
                "description": "Asynchronous Initialization Race Condition",
                "reasoning": "A component tried to access the asyncio event loop before it was started.",
                "suggestions": [
                    "Check if you are running a supported Python version (3.10+ recommended).",
                    "Verify that background tasks are correctly deferred until the loop is running.",
                ],
            },
            "CROSS_LOOP_BOUND": {
                "probability": self._get_prior("CROSS_LOOP_BOUND"),
                "description": "Cross-Loop asyncio Primitive Reuse",
                "reasoning": (
                    "An asyncio primitive (Lock, Queue, Event, Task) created on one "
                    "event loop was awaited on a different loop, usually a worker "
                    "thread running asyncio.run or a stale loop reference."
                ),
                "suggestions": [
                    "Re-dispatch the work onto the owning loop via asyncio.run_coroutine_threadsafe.",
                    "Report this crash: it indicates a shared asyncio object reached a foreign event loop.",
                ],
            },
            "OOM": {
                "probability": self._get_prior("OOM"),
                "description": "System Resource Exhaustion (OOM)",
                "reasoning": "Available system memory is extremely low, leading to allocation failures.",
                "suggestions": [
                    "Close other memory-intensive applications.",
                    "Relaunch in Emergency Mode (--emergency) to reduce startup memory use.",
                    "Add more RAM or swap space to the system.",
                ],
            },
            "CONFIG_MISSING": {
                "probability": self._get_prior("CONFIG_MISSING"),
                "description": "Missing Reticulum Configuration",
                "reasoning": "The Reticulum Network Stack (RNS) could not find its configuration file.",
                "suggestions": [
                    "Ensure ~/.reticulum/config exists or provide a custom path via --reticulum-config-dir.",
                ],
            },
            "FILESYSTEM_PERMISSION_DENIED": {
                "probability": self._get_prior("FILESYSTEM_PERMISSION_DENIED"),
                "description": "Filesystem Permission Denied",
                "reasoning": "The process could not create or write a required directory or file (EACCES/EPERM).",
                "suggestions": [
                    "Fix ownership or permissions on the storage path (or its parent). The process user must be able to create that directory.",
                    "If using Docker or Podman, mount the volume with UID/GID matching the container user, use docker run --user, or chown the host directory.",
                    "Set MESHCHAT_STORAGE_DIR to a writable location, or point --storage-dir at a directory the runtime user owns.",
                ],
            },
            "RNS_IDENTITY_FAILURE": {
                "probability": self._get_prior("RNS_IDENTITY_FAILURE"),
                "description": "Reticulum Identity Load Failure",
                "reasoning": "The Reticulum identity file is missing, corrupt, or unreadable.",
                "suggestions": [
                    "Check permissions on the identity file.",
                    "If the file is corrupt, you may need to recreate it (this will change your address).",
                ],
            },
            "LXMF_STORAGE_FAILURE": {
                "probability": self._get_prior("LXMF_STORAGE_FAILURE"),
                "description": "LXMF Router Storage Failure",
                "reasoning": "The LXMF router could not access its message storage directory.",
                "suggestions": [
                    "Verify that the storage directory is writable.",
                    "Check for filesystem-level locks or full disks.",
                ],
            },
            "INTERFACE_OFFLINE": {
                "probability": self._get_prior("INTERFACE_OFFLINE"),
                "description": "Reticulum Interface Initialization Failure",
                "reasoning": "No active communication interfaces could be established.",
                "suggestions": [
                    "Check your Reticulum config for interface errors.",
                    "Verify hardware connections (USB, Serial, Ethernet) for LoRa/TNC devices.",
                ],
            },
            "UNSUPPORTED_PYTHON": {
                "probability": self._get_prior("UNSUPPORTED_PYTHON"),
                "description": "Unsupported Python Environment",
                "reasoning": "The application is running on an outdated or incompatible Python version.",
                "suggestions": [
                    "Upgrade to Python 3.10 or higher (3.11/3.12+ recommended).",
                    "Check if you are running inside a legacy virtualenv.",
                ],
            },
            "LEGACY_SYSTEM_LIMITATION": {
                "probability": self._get_prior("LEGACY_SYSTEM_LIMITATION"),
                "description": "Legacy System Resource Limitation",
                "reasoning": "The host system lacks modern kernel features or resource allocation capabilities required for high-performance mesh networking.",
                "suggestions": [
                    "If running on a very old kernel, consider upgrading or using a more modern distribution.",
                    "Ensure 'psutil' and other system wrappers are correctly installed for your architecture.",
                ],
            },
        }

        # Symptom Weights (Likelihoods)
        # We use a simplified Bayesian update: P(Cause|Symptom) is boosted if symptom is present
        py_version = sys.version_info
        symptoms = {
            "sqlite_in_msg": any(x in error_msg for x in ["sqlite", "database"])
            or "sqlite" in error_type,
            "no_table_config": "no such table: config" in error_msg,
            "in_memory_db": diagnosis.get("db_type") == "memory",
            "corrupt_in_msg": "corrupt" in error_msg or "malformed" in error_msg,
            "async_in_msg": any(
                x in error_msg for x in ["asyncio", "event loop", "runtimeerror"]
            ),
            "no_loop_in_msg": "no current event loop" in error_msg
            or "no running event loop" in error_msg,
            "cross_loop_in_msg": "bound to a different event loop" in error_msg
            or "attached to a different loop" in error_msg,
            "low_mem": diagnosis.get("low_memory", False),
            "rns_config_missing": diagnosis.get("config_missing", False),
            "rns_in_msg": "reticulum" in error_msg or "rns" in error_msg,
            "lxmf_in_msg": "lxmf" in error_msg or "lxmr" in error_msg,
            "identity_in_msg": "identity" in error_msg or "private key" in error_msg,
            "no_interfaces": diagnosis.get("active_interfaces", 0) == 0,
            "old_python": py_version.major < 3
            or (py_version.major == 3 and py_version.minor < 10),
            "legacy_kernel": "linux" in platform.system().lower()
            and (
                (_m := re.search(r"(\d+\.\d+)", platform.release())) is not None
                and float(_m.group(1)) < 4.0
            ),
            "attribute_error": "attributeerror" in error_type,
            "permission_denied": diagnosis.get("permission_denied", False),
            "db_in_frames": frames_have("database/", "sqlite"),
            "concurrency_in_frames": frames_have(
                "websocket",
                "async_utils",
                "/http/",
                "identity_context",
            ),
            "lxmf_in_frames": frames_have("lxmf", "message_router"),
            "identity_in_frames": frames_have("identity"),
        }

        # Update probabilities based on symptoms (Heuristic Likelihoods)
        if symptoms["old_python"]:
            potential_causes["UNSUPPORTED_PYTHON"]["probability"] = 0.98
            if symptoms["attribute_error"] or symptoms["async_in_msg"]:
                potential_causes["UNSUPPORTED_PYTHON"]["probability"] = 0.99
                potential_causes["UNSUPPORTED_PYTHON"]["reasoning"] += (
                    " Detected missing standard library features common in older Python releases."
                )

        if symptoms["legacy_kernel"]:
            potential_causes["LEGACY_SYSTEM_LIMITATION"]["probability"] = 0.80
            potential_causes["LEGACY_SYSTEM_LIMITATION"]["reasoning"] += (
                f" (Kernel detected: {platform.release()})"
            )

        if symptoms["rns_in_msg"]:
            if symptoms["identity_in_msg"]:
                potential_causes["RNS_IDENTITY_FAILURE"]["probability"] = 0.95
            elif symptoms["no_interfaces"]:
                potential_causes["INTERFACE_OFFLINE"]["probability"] = 0.85

        if symptoms["lxmf_in_msg"]:
            if "storage" in error_msg or "directory" in error_msg:
                potential_causes["LXMF_STORAGE_FAILURE"]["probability"] = 0.90

        if symptoms["sqlite_in_msg"]:
            if symptoms["no_table_config"] and symptoms["in_memory_db"]:
                potential_causes["DB_SYNC_FAILURE"]["probability"] = 0.95
            elif symptoms["corrupt_in_msg"]:
                potential_causes["DB_CORRUPTION"]["probability"] = 0.92
            else:
                # Generic DB issue
                pass

        if symptoms["async_in_msg"]:
            if symptoms["cross_loop_in_msg"]:
                potential_causes["CROSS_LOOP_BOUND"]["probability"] = 0.92
            elif symptoms["no_loop_in_msg"]:
                potential_causes["ASYNC_RACE"]["probability"] = 0.88
            else:
                potential_causes["ASYNC_RACE"]["probability"] = 0.45

        # Traceback-frame evidence raises the floor for the subsystem that
        # actually failed, even when the message is unhelpful.
        if symptoms["db_in_frames"]:
            potential_causes["DB_CORRUPTION"]["probability"] = max(
                potential_causes["DB_CORRUPTION"]["probability"],
                0.55,
            )
            potential_causes["DB_SYNC_FAILURE"]["probability"] = max(
                potential_causes["DB_SYNC_FAILURE"]["probability"],
                0.50,
            )
        if symptoms["concurrency_in_frames"]:
            potential_causes["ASYNC_RACE"]["probability"] = max(
                potential_causes["ASYNC_RACE"]["probability"],
                0.50,
            )
            potential_causes["CROSS_LOOP_BOUND"]["probability"] = max(
                potential_causes["CROSS_LOOP_BOUND"]["probability"],
                0.50,
            )
        if symptoms["lxmf_in_frames"]:
            potential_causes["LXMF_STORAGE_FAILURE"]["probability"] = max(
                potential_causes["LXMF_STORAGE_FAILURE"]["probability"],
                0.45,
            )
        if symptoms["identity_in_frames"]:
            potential_causes["RNS_IDENTITY_FAILURE"]["probability"] = max(
                potential_causes["RNS_IDENTITY_FAILURE"]["probability"],
                0.50,
            )

        if exc_type is MemoryError or "memoryerror" in error_type:
            potential_causes["OOM"]["probability"] = 0.95
            potential_causes["OOM"]["reasoning"] += (
                " Python raised MemoryError during allocation."
            )

        if symptoms["low_mem"]:
            # If we have a DB error and low memory, OOM is highly likely as the true cause
            if symptoms["sqlite_in_msg"]:
                potential_causes["OOM"]["probability"] = max(
                    potential_causes["OOM"]["probability"],
                    0.85,
                )
            else:
                potential_causes["OOM"]["probability"] = max(
                    potential_causes["OOM"]["probability"],
                    0.75,
                )

        if symptoms["rns_config_missing"]:
            potential_causes["CONFIG_MISSING"]["probability"] = 0.99

        if (
            symptoms["permission_denied"]
            or exc_type is PermissionError
            or (
                isinstance(exc_value, OSError)
                and getattr(exc_value, "errno", None) in (errno.EACCES, errno.EPERM)
            )
        ):
            symptoms["permission_denied"] = True
            potential_causes["FILESYSTEM_PERMISSION_DENIED"]["probability"] = 0.99
            potential_causes["CONFIG_MISSING"]["probability"] = min(
                potential_causes["CONFIG_MISSING"]["probability"],
                0.02,
            )
            if self._likely_container_runtime():
                extra = (
                    "Container runtime detected: verify volume mounts, user namespace "
                    "(--user), and host directory ownership."
                )
                suggestions = potential_causes["FILESYSTEM_PERMISSION_DENIED"][
                    "suggestions"
                ]
                if extra not in suggestions:
                    suggestions.append(extra)

        # Normalize raw heuristic scores into a share over candidate causes.
        # The per-cause score is a hand-tuned confidence weight, not a
        # calibrated probability. dividing by the total keeps the printed
        # percentages honest (they sum to ~100) and preserves ranking.
        total_score = sum(d["probability"] for d in potential_causes.values()) or 1.0

        def _cause_entry(data):
            return {
                "probability": round(
                    100.0 * data["probability"] / total_score,
                ),
                "score": int(data["probability"] * 100),
                "description": data["description"],
                "reasoning": data["reasoning"],
                "suggestions": data["suggestions"],
            }

        # Filter and sort. An empty list would leave the report's Root Cause
        # Analysis section blank, so fall back to the three strongest priors
        # when no symptom matched.
        causes = [
            _cause_entry(data)
            for data in potential_causes.values()
            if data["probability"] > 0.3
        ]

        if not causes:
            ranked = sorted(
                potential_causes.values(),
                key=lambda d: d["probability"],
                reverse=True,
            )
            causes = [_cause_entry(d) for d in ranked[:3]]
        else:
            causes.sort(key=lambda x: x["score"], reverse=True)

        return {"causes": causes, "symptoms": symptoms}

    def _calculate_system_entropy(self, diagnosis):
        """Return heuristic system entropy and KL-divergence (information gain)."""
        import math

        def h(p):
            p = min(0.99, max(0.01, p))
            return -(p * math.log2(p) + (1.0 - p) * math.log2(1.0 - p))

        def kl_div(p, q):
            """Kullback-Leibler Divergence: D_KL(P || Q) for Bernoulli distributions."""
            p = min(0.99, max(0.01, p))
            q = min(0.99, max(0.01, q))
            return p * math.log2(p / q) + (1.0 - p) * math.log2((1.0 - p) / (1.0 - q))

        # Dimensions of uncertainty (Baseline vs Observed)
        # Dimensions are Memory, Config, Database, PythonVersion. The
        # baseline comes from learned priors so divergence measures surprise
        # against this install's own crash history rather than constants.
        p_vec = [
            self._get_prior("OOM"),
            self._get_prior("CONFIG_MISSING"),
            self._get_prior("DB_CORRUPTION"),
            self._get_prior("UNSUPPORTED_PYTHON"),
        ]
        q_vec = list(p_vec)  # Observed Probabilities

        # 1. Memory Stability Dimension
        try:
            avail_mem = diagnosis.get("available_mem_mb", 1024)
            if not isinstance(avail_mem, (int, float)):
                avail_mem = float(avail_mem) if avail_mem else 1024

            if diagnosis.get("low_memory"):
                q_vec[0] = 0.6
            elif avail_mem < 500:
                q_vec[0] = 0.3
        except (ValueError, TypeError):
            if diagnosis.get("low_memory"):
                q_vec[0] = 0.6

        # 2. Configuration/RNS Dimension
        if diagnosis.get("permission_denied"):
            q_vec[1] = 0.25
        elif diagnosis.get("config_missing"):
            q_vec[1] = 0.8
        elif diagnosis.get("config_invalid"):
            q_vec[1] = 0.4

        # 3. Database State Dimension
        if diagnosis.get("db_type") == "memory":
            q_vec[2] = 0.3

        # 4. Compatibility Dimension
        py_version = sys.version_info
        if py_version.major < 3 or (py_version.major == 3 and py_version.minor < 10):
            q_vec[3] = 0.7
        elif py_version.major == 3 and py_version.minor == 10:
            q_vec[3] = 0.2

        # Entropy: Current Disorder
        entropy = sum(h(q) for q in q_vec)

        # Systemic Divergence: How 'surprising' this state is compared to ideal
        divergence = sum(kl_div(q, p) for q, p in zip(q_vec, p_vec, strict=False))

        return entropy, divergence

    @staticmethod
    def _likely_container_runtime():
        try:
            if os.path.exists("/.dockerenv"):
                return True
            if os.path.isfile("/proc/self/cgroup"):
                with open("/proc/self/cgroup") as f:
                    cg = f.read()
                if any(
                    x in cg
                    for x in ("docker", "containerd", "kubepods", "libpod", "podman")
                ):
                    return True
        except Exception:
            pass
        return False

    def _append_permission_failure_diagnosis(self, exc, file, results):
        if exc is None:
            return
        if isinstance(exc, PermissionError) or (
            isinstance(exc, OSError)
            and getattr(exc, "errno", None)
            in (
                errno.EACCES,
                errno.EPERM,
            )
        ):
            pass
        else:
            return

        path = getattr(exc, "filename", None)
        if not path:
            return

        results["permission_denied"] = True
        results["permission_denied_path"] = path

        file.write("- Filesystem permission failure (from this crash):\n")
        file.write(f"  - Path: {path}\n")
        parent = os.path.dirname(path) or path
        file.write(f"  - Parent directory: {parent}\n")

        if os.path.exists(parent):
            writable = os.access(parent, os.W_OK)
            file.write(
                "  - Parent exists: yes. Writable by this process: "
                f"{'yes' if writable else 'NO (cannot create files or subdirectories here)'}\n",
            )
            with contextlib.suppress(Exception):
                st = os.stat(parent)
                file.write(
                    f"  - Parent mode: {oct(st.st_mode)} uid={st.st_uid} gid={st.st_gid}\n",
                )
        else:
            file.write(
                "  - Parent does not exist: creation failed, or an ancestor directory "
                "is missing or not writable.\n",
            )
            cur = parent
            steps = 0
            while cur and steps < 64:
                if os.path.exists(cur):
                    ok = os.access(cur, os.W_OK)
                    file.write(
                        f"  - First existing ancestor: {cur}; writable: "
                        f"{'yes' if ok else 'NO'}\n",
                    )
                    with contextlib.suppress(Exception):
                        st = os.stat(cur)
                        file.write(
                            f"    mode={oct(st.st_mode)} uid={st.st_uid} gid={st.st_gid}\n",
                        )
                    break
                nxt = os.path.dirname(cur)
                if nxt == cur:
                    break
                cur = nxt
                steps += 1

        if self._likely_container_runtime():
            file.write(
                "  [NOTE] Container-style environment: bind mounts must be writable by "
                "the container UID/GID (check docker run --user, volume ownership).\n",
            )
