# SPDX-License-Identifier: 0BSD

"""RNX session manager for MeshChatX.

Tracks multiple rnx subprocess sessions for remote command execution and
listeners, keeps them running while the app is active, and persists session
definitions plus output history.
"""

from __future__ import annotations

import contextlib
import importlib.util
import json
import os
import re
import shlex
import shutil
import signal
import struct
import subprocess
import sys
import threading
import time
import uuid
from collections import deque

from meshchatx.src.json_store import load_json_required
from meshchatx.src.path_utils import atomic_write_text

try:
    from meshchatx.src.path_utils import (
        PathJailError,
        resolve_user_path,
    )
except ImportError:  # pragma: no cover
    PathJailError = Exception

    def resolve_user_path(*_a, **_k) -> str:
        raise PathJailError("path utils unavailable")


try:
    import fcntl
    import pty
    import termios
except ImportError:  # pragma: no cover - non-POSIX platforms
    fcntl = None
    pty = None
    termios = None

_PTY_SUPPORTED = os.name == "posix" and pty is not None and termios is not None

# Default pseudo-terminal geometry used until the client reports a real size.
DEFAULT_TERMINAL_ROWS = 40
DEFAULT_TERMINAL_COLS = 120

# Matches the listener address that rnx logs on startup, e.g.
# "rnx listening for commands on <a1b2c3...>" or "Listening on : <...>".
# Require the listening phrase so verbose identity/transport hashes are ignored.
_LISTEN_ADDRESS_RE = re.compile(
    r"listening(?:\s+for\s+commands)?\s+on\s*:?\s*<([0-9a-fA-F]{16,})>",
    re.IGNORECASE,
)

_RNX_MODULE = "RNS.Utilities.rnx"
# cx_Freeze / AppImage bundles set sys.executable to MeshChatX itself, which
# does not accept Python's -m. meshchat.main() dispatches this flag to
# runpy.run_module before argparse (see meshchatx/meshchat.py).
_MESHCHATX_RUN_MODULE_FLAG = "--meshchatx-run-module"


class RNXSession:
    """Runtime state for a single rnx session."""

    STATUS_STOPPED = "stopped"
    STATUS_RUNNING = "running"
    STATUS_FAILED = "failed"

    def __init__(self, manager, session_id, config):
        self.manager = manager
        self.session_id = session_id
        self.config = dict(config or {})
        self.created_at = float(self.config.get("created_at") or time.time())
        self.updated_at = float(self.config.get("updated_at") or self.created_at)

        self.status = str(self.config.get("status") or self.STATUS_STOPPED)
        self.pid = self.config.get("pid")
        self.last_exit_code = self.config.get("last_exit_code")
        self.last_error = self.config.get("last_error")
        self.last_command = self.config.get("last_command")

        self._process = None
        self._master_fd = None
        self._stop_requested = False
        self._output_seq = int(self.config.get("output_seq") or 0)
        self._output_chunks = deque(maxlen=4000)
        self._output_text = ""
        self._lock = threading.RLock()
        self._last_persist = 0.0

        try:
            self._rows = max(1, int(self.config.get("rows") or DEFAULT_TERMINAL_ROWS))
        except (TypeError, ValueError):
            self._rows = DEFAULT_TERMINAL_ROWS
        try:
            self._cols = max(1, int(self.config.get("cols") or DEFAULT_TERMINAL_COLS))
        except (TypeError, ValueError):
            self._cols = DEFAULT_TERMINAL_COLS

        stored_address = self.config.get("listen_address")
        self.listen_address = (
            stored_address.strip() if isinstance(stored_address, str) else ""
        )

        saved_output = self.config.get("output_chunks")
        if isinstance(saved_output, list):
            for item in saved_output:
                if not isinstance(item, dict):
                    continue
                seq = item.get("seq")
                text = item.get("text")
                ts = item.get("ts")
                if isinstance(seq, int) and isinstance(text, str):
                    self._output_chunks.append(
                        {
                            "seq": seq,
                            "text": text,
                            "ts": float(ts)
                            if isinstance(ts, (int, float))
                            else time.time(),
                        },
                    )
            if self._output_chunks:
                self._output_seq = max(self._output_seq, self._output_chunks[-1]["seq"])
                self._output_text = "".join(
                    chunk["text"] for chunk in self._output_chunks
                )

    @property
    def name(self):
        configured = self.config.get("name")
        if isinstance(configured, str) and configured.strip():
            return configured.strip()
        mode = self.mode
        if mode == "listen":
            return "Listener"
        destination = self.destination
        if destination:
            return f"Session {destination[:10]}"
        return "Session"

    @property
    def mode(self):
        mode = self.config.get("mode")
        if mode == "listen":
            return "listen"
        if mode == "interactive":
            return "interactive"
        return "execute"

    @property
    def destination(self):
        value = self.config.get("destination")
        if isinstance(value, str):
            return value.strip()
        return ""

    @property
    def resolved_config_dir(self):
        """The Reticulum config directory rnx is launched against.

        A per-session config_path override wins. Otherwise the manager's
        shared directory (the MeshChatX app's Reticulum instance) is used so
        rnx attaches to the same shared instance.
        """
        configured = (self.config.get("config_path") or "").strip()
        if configured:
            return configured
        manager_config_dir = getattr(self.manager, "reticulum_config_dir", "")
        if isinstance(manager_config_dir, str):
            return manager_config_dir.strip()
        return ""

    def to_dict(self, include_output_tail=False, output_tail_size=120):
        with self._lock:
            payload = {
                "id": self.session_id,
                "name": self.name,
                "mode": self.mode,
                "destination": self.destination,
                "config_dir": self.resolved_config_dir,
                "listen_address": self.listen_address,
                "rows": self._rows,
                "cols": self._cols,
                "config": dict(self.config),
                "status": self.status,
                "pid": self.pid,
                "last_exit_code": self.last_exit_code,
                "last_error": self.last_error,
                "last_command": self.last_command,
                "created_at": self.created_at,
                "updated_at": self.updated_at,
                "output_seq": self._output_seq,
                "output_size": len(self._output_chunks),
            }
            if include_output_tail:
                payload["output_chunks"] = list(self._output_chunks)[
                    -max(1, int(output_tail_size)) :
                ]
                payload["output_text"] = self._output_text[-50000:]
            return payload

    def output_since(self, cursor):
        with self._lock:
            chunks = [chunk for chunk in self._output_chunks if chunk["seq"] > cursor]
            return {
                "chunks": chunks,
                "next_cursor": self._output_seq,
            }

    def clear_output(self):
        with self._lock:
            self._output_chunks.clear()
            self._output_text = ""
            self._output_seq = 0
            self.updated_at = time.time()
        self.manager._on_session_change(self)
        self.manager.save()

    def append_output(self, text):
        if not isinstance(text, str) or not text:
            return None
        listen_address_changed = False
        with self._lock:
            self._output_seq += 1
            chunk = {
                "seq": self._output_seq,
                "text": text,
                "ts": time.time(),
            }
            self._output_chunks.append(chunk)
            self._output_text += text
            if len(self._output_text) > 200000:
                self._output_text = self._output_text[-200000:]
            self.updated_at = chunk["ts"]
            listen_address_changed = self._maybe_detect_listen_address()
        if listen_address_changed:
            self.manager._on_session_change(self)
        return chunk

    def _maybe_detect_listen_address(self):
        """Extract the listener destination hash from rnx log output.

        Must be called while holding self._lock.
        Returns True when a new listen address was stored.
        """
        if self.mode != "listen" or self.listen_address:
            return False
        tail = self._output_text[-4000:]
        match = _LISTEN_ADDRESS_RE.search(tail)
        if match:
            self.listen_address = match.group(1).lower()
            return True
        return False

    def _listen_address_from_identity(self):
        """Derive the listener destination hash from the rnx identity file.

        Must be called while holding self._lock. The listener reports its
        address through RNS.log, which quiet output suppresses entirely, so
        this computes rnx.execute's destination hash the same way the
        subprocess does once its identity file exists.
        """
        import RNS

        # rnx resolves its identity in exactly this order: the -i path, then
        # <configdir>/storage/identities/rnx, then the default Reticulum
        # identity dir. Anything else would be a different identity and
        # produce a wrong address.
        configured = (self.config.get("identity_path") or "").strip()
        config_dir = self.resolved_config_dir
        if configured:
            path = configured
        elif config_dir:
            path = os.path.join(config_dir, "storage", "identities", "rnx")
        else:
            path = os.path.join(
                os.path.expanduser("~"),
                ".reticulum",
                "storage",
                "identities",
                "rnx",
            )
        try:
            identity = RNS.Identity.from_file(path)
        except Exception:
            return False
        if identity is None:
            return False
        try:
            dest_hash = RNS.Destination.hash_from_name_and_identity(
                "rnx.execute", identity
            )
        except Exception:
            return False
        self.listen_address = dest_hash.hex()
        return True

    def _listen_address_monitor(self):
        """Poll for the listener identity file until the address is known.

        Quiet listeners emit no output for append_output to scan, so the
        address must be derived from the identity file directly. Stops once
        the address is set, the process exits, or the deadline passes.
        """
        deadline = time.time() + 120.0
        while time.time() < deadline:
            with self._lock:
                if (
                    self.mode != "listen"
                    or self.listen_address
                    or self.status != self.STATUS_RUNNING
                    or self._process is None
                ):
                    return
                found = False
                try:
                    found = self._listen_address_from_identity()
                except Exception:
                    found = False
            if found:
                self.manager._on_session_change(self)
                self.manager.save()
                return
            time.sleep(0.5)

    @staticmethod
    def _rnx_module_available():
        try:
            return importlib.util.find_spec(_RNX_MODULE) is not None
        except (ImportError, ModuleNotFoundError, ValueError, AttributeError):
            return False

    @staticmethod
    def _is_frozen_executable():
        return bool(getattr(sys, "frozen", False))

    @staticmethod
    def _resolve_rnx_launcher():
        """Return argv prefix for launching rnx.

        Prefer the Python module entry point so sessions work when the PATH
        console-script wrapper is not executable (common with pip --user
        installs) or when Landlock denies executing paths outside allowed
        read roots (for example ~/.local/bin/rnx).

        Frozen desktop builds (Windows EXE, AppImage, macOS) set
        sys.executable to MeshChatX itself, which rejects -m. Those
        builds re-enter via --meshchatx-run-module instead.
        """
        if RNXSession._rnx_module_available():
            if RNXSession._is_frozen_executable():
                return [
                    sys.executable,
                    _MESHCHATX_RUN_MODULE_FLAG,
                    _RNX_MODULE,
                ]
            return [sys.executable, "-m", _RNX_MODULE]
        executable = shutil.which("rnx")
        if executable and os.access(executable, os.X_OK):
            return [executable]
        if executable:
            raise PermissionError(f"Permission denied: '{executable}'")
        raise FileNotFoundError(
            "rnx is not available. Install the rns package or ensure rnx is on PATH",
        )

    def _build_command(self):
        command = list(self._resolve_rnx_launcher())

        # Attach rnx to the same Reticulum config directory (and therefore the
        # same shared instance and rpc_key) as the MeshChatX app. Without this
        # rnx bootstraps its own default config, becomes a mismatched shared
        # instance client and fails RPC auth with "digest sent was rejected".
        config_path = self.resolved_config_dir
        if config_path:
            command.extend(["--config", config_path])

        identity_path = (self.config.get("identity_path") or "").strip()
        if identity_path:
            command.extend(["-i", identity_path])

        verbose = int(self.config.get("verbose") or 0)
        quiet = int(self.config.get("quiet") or 0)
        if verbose > 0:
            command.extend(["-v"] * min(verbose, 3))
        if quiet > 0:
            command.extend(["-q"] * min(quiet, 3))

        if bool(self.config.get("mirror")):
            command.append("-m")

        if bool(self.config.get("detailed")):
            command.append("-d")

        timeout = self.config.get("timeout")
        if timeout not in (None, ""):
            command.extend(["-w", str(timeout)])

        result_timeout = self.config.get("result_timeout")
        if result_timeout not in (None, ""):
            command.extend(["-W", str(result_timeout)])

        stdin_value = self.config.get("stdin")
        if isinstance(stdin_value, str) and stdin_value:
            command.extend(["--stdin", stdin_value])

        stdout_limit = self.config.get("stdout_limit")
        if stdout_limit not in (None, ""):
            command.extend(["--stdout", str(stdout_limit)])

        stderr_limit = self.config.get("stderr_limit")
        if stderr_limit not in (None, ""):
            command.extend(["--stderr", str(stderr_limit)])

        extra_args = (self.config.get("extra_args") or "").strip()
        if extra_args:
            raise ValueError("extra_args is not allowed")

        mode = self.mode
        if mode == "listen":
            command.append("-l")

            if bool(self.config.get("no_announce")):
                command.append("-b")

            allowed_hashes = self.config.get("allowed_hashes")
            if isinstance(allowed_hashes, list):
                for item in allowed_hashes:
                    value = str(item).strip()
                    if value:
                        command.extend(["-a", value])

            if bool(self.config.get("no_auth")):
                command.append("-n")
        else:
            if bool(self.config.get("no_id")):
                command.append("-N")

            destination = self.destination
            if not destination:
                raise ValueError("Destination hash is required for execute mode")
            command.append(destination)

            if mode == "interactive":
                command.append("-x")
            else:
                remote_command = (self.config.get("remote_command") or "").strip()
                if not remote_command:
                    raise ValueError("Command is required for execute mode")
                command.append(remote_command)

        return command

    @staticmethod
    def _supports_pty():
        return _PTY_SUPPORTED

    def _build_env(self):
        env = dict(os.environ)
        env.setdefault("TERM", "xterm-256color")
        env["COLUMNS"] = str(self._cols)
        env["LINES"] = str(self._rows)
        # Pipe mode (Windows and pytest) has no TTY, so CPython fully buffers
        # stdout and listen-address lines never reach the reader promptly.
        env["PYTHONUNBUFFERED"] = "1"
        return env

    @staticmethod
    def _set_winsize(fd, rows, cols):
        if fcntl is None or termios is None:
            return
        with contextlib.suppress(Exception):
            winsize = struct.pack("HHHH", int(rows), int(cols), 0, 0)
            fcntl.ioctl(fd, termios.TIOCSWINSZ, winsize)

    @staticmethod
    def _acquire_controlling_tty():  # pragma: no cover - runs in child process
        """Make the slave pty the controlling terminal of the child.

        Runs in the forked child after start_new_session has called
        setsid and after stdio has been redirected to the slave pty.
        """
        with contextlib.suppress(Exception):
            fcntl.ioctl(0, termios.TIOCSCTTY, 0)

    def start(self):
        notify_failure = False
        failure = None
        started_process = None
        with self._lock:
            if self._process is not None and self._process.poll() is None:
                return self.to_dict(include_output_tail=True)

            try:
                command = self._build_command()
            except Exception as exc:
                self.status = self.STATUS_FAILED
                self.last_error = str(exc)
                self.pid = None
                self.updated_at = time.time()
                notify_failure = True
                failure = exc
            else:
                self._stop_requested = False
                self.last_error = None
                self.last_exit_code = None
                self.last_command = " ".join(shlex.quote(part) for part in command)

                notify_failure = False
                failure: Exception | None = None

                try:
                    if self._supports_pty():
                        self._start_with_pty(command)
                    else:
                        self._start_with_pipe(command)
                except Exception as exc:
                    self.status = self.STATUS_FAILED
                    self.last_error = str(exc)
                    self.pid = None
                    self._process = None
                    self._master_fd = None
                    self.updated_at = time.time()
                    notify_failure = True
                    failure = exc
                else:
                    self.pid = self._process.pid
                    self.status = self.STATUS_RUNNING
                    self.updated_at = time.time()
                    started_process = self._process

        if notify_failure:
            self.manager._on_session_change(self)
            self.manager.save()
            if failure is None:
                raise RuntimeError("session start failed")
            raise failure

        self.manager._on_session_change(self)
        self.manager.save()

        reader = threading.Thread(target=self._reader_loop, daemon=True, name="mcx-rnx")
        reader.start()

        waiter = threading.Thread(
            target=self._waiter_loop,
            args=(started_process,),
            daemon=True,
            name="mcx-rnx",
        )
        waiter.start()

        if self.mode == "listen" and not self.listen_address:
            monitor = threading.Thread(
                target=self._listen_address_monitor,
                daemon=True,
                name="mcx-rnx",
            )
            monitor.start()

        return self.to_dict(include_output_tail=True)

    def _start_with_pty(self, command):
        master_fd, slave_fd = pty.openpty()
        self._set_winsize(master_fd, self._rows, self._cols)
        try:
            self._process = subprocess.Popen(
                command,
                stdin=slave_fd,
                stdout=slave_fd,
                stderr=slave_fd,
                start_new_session=True,
                preexec_fn=self._acquire_controlling_tty,
                close_fds=True,
                env=self._build_env(),
            )
        except Exception:
            with contextlib.suppress(Exception):
                os.close(master_fd)
            with contextlib.suppress(Exception):
                os.close(slave_fd)
            self._master_fd = None
            raise
        finally:
            with contextlib.suppress(Exception):
                os.close(slave_fd)
        self._master_fd = master_fd

    def _start_with_pipe(self, command):
        self._master_fd = None
        self._process = subprocess.Popen(
            command,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            bufsize=0,
            env=self._build_env(),
        )

    def stop(self):
        with self._lock:
            process = self._process
            self._stop_requested = True
        if process is None:
            with self._lock:
                if self.status == self.STATUS_RUNNING:
                    self.status = self.STATUS_STOPPED
                    self.pid = None
                    self.updated_at = time.time()
            return self.to_dict(include_output_tail=True)
        with contextlib.suppress(Exception):
            process.terminate()
        try:
            process.wait(timeout=2.5)
        except Exception:
            # Kill the whole PTY process group first so subshells spawned in
            # the session are not orphaned when the leader refuses to die.
            if hasattr(os, "killpg"):
                with contextlib.suppress(ProcessLookupError, PermissionError, OSError):
                    os.killpg(process.pid, signal.SIGKILL)
            with contextlib.suppress(Exception):
                process.kill()
            with contextlib.suppress(Exception):
                process.wait(timeout=1.0)
        with self._lock:
            if self._process is process:
                self.last_exit_code = process.poll()
                self.pid = None
                self._process = None
                self.status = self.STATUS_STOPPED
                self.updated_at = time.time()
        self.manager._on_session_change(self)
        self.manager.save()
        return self.to_dict(include_output_tail=True)

    def resize(self, rows, cols):
        try:
            rows = max(1, int(rows))
            cols = max(1, int(cols))
        except (TypeError, ValueError):
            raise ValueError("rows and cols must be integers") from None
        with self._lock:
            self._rows = rows
            self._cols = cols
            fd = self._master_fd
        if fd is not None:
            self._set_winsize(fd, rows, cols)
        return self.to_dict(include_output_tail=False)

    def send_input(self, text):
        if not isinstance(text, str):
            raise ValueError("Input must be a string")
        data = text.encode("utf-8", errors="replace")
        with self._lock:
            process = self._process
            if process is None or process.poll() is not None:
                raise RuntimeError("Session is not running")
            fd = self._master_fd
            if fd is not None:
                # os.write on a PTY may accept fewer bytes than requested, so
                # loop until the full payload lands instead of truncating.
                view = memoryview(data)
                while len(view) > 0:
                    written = os.write(fd, view)
                    view = view[written:]
            else:
                stdin = process.stdin
                if stdin is None:
                    raise RuntimeError("Session stdin is unavailable")
                stdin.write(data)
                stdin.flush()
            self.updated_at = time.time()
        return self.to_dict(include_output_tail=False)

    def _reader_loop(self):
        with self._lock:
            process = self._process
            master_fd = self._master_fd
            fd = master_fd
            if fd is None and process is not None and process.stdout is not None:
                fd = process.stdout.fileno()
        if process is None or fd is None:
            return
        try:
            while True:
                try:
                    chunk = os.read(fd, 4096)
                except OSError:
                    # A closed pty slave surfaces as EIO once the child exits.
                    return
                except Exception:
                    return
                if not chunk:
                    return
                text = chunk.decode("utf-8", errors="replace")
                output_chunk = self.append_output(text)
                if output_chunk is not None:
                    self.manager._on_session_output(self, output_chunk)
                    self._persist_throttled()
        finally:
            if master_fd is not None:
                with self._lock:
                    if self._master_fd == master_fd:
                        self._master_fd = None
                with contextlib.suppress(Exception):
                    os.close(master_fd)

    def _persist_throttled(self):
        """Persist session state at most a few times per second.

        Interactive sessions produce many small output chunks. Saving the
        whole store on every chunk would thrash the disk.
        """
        now = time.time()
        if now - self._last_persist < 1.5:
            return
        self._last_persist = now
        self.manager.save()

    def _waiter_loop(self, process):
        """Wait for process and update status only if it is still current.

        The process is passed in so a later restart cannot be clobbered by an
        older waiter finishing after a new session process was started.
        """
        if process is None:
            return

        exit_code = process.wait()
        with self._lock:
            if self._process is not process:
                return
            self.last_exit_code = exit_code
            self.pid = None
            self._process = None
            if self._stop_requested:
                self.status = self.STATUS_STOPPED
            else:
                self.status = (
                    self.STATUS_FAILED if exit_code != 0 else self.STATUS_STOPPED
                )
                if exit_code != 0 and not self.last_error:
                    self.last_error = f"rnx exited with code {exit_code}"
            self.updated_at = time.time()
        self.manager._on_session_change(self)
        self.manager.save()

    def shutdown(self):
        with contextlib.suppress(Exception):
            self.stop()

    def to_store(self):
        data = self.to_dict(include_output_tail=True, output_tail_size=400)
        data["created_at"] = self.created_at
        data["updated_at"] = self.updated_at
        data["status"] = self.status
        data["listen_address"] = self.listen_address
        data["rows"] = self._rows
        data["cols"] = self._cols
        return data


class RNXManager:
    """Manage multiple rnx sessions and persisted state."""

    def __init__(self, storage_dir, reticulum_config_dir=None):
        self.storage_dir = storage_dir
        self.reticulum_config_dir = (
            reticulum_config_dir.strip()
            if isinstance(reticulum_config_dir, str)
            else ""
        )
        self._sessions = {}
        self._change_callback = None
        self._output_callback = None
        self._lock = threading.RLock()

    def set_change_callback(self, callback):
        self._change_callback = callback

    def set_output_callback(self, callback):
        self._output_callback = callback

    def _store_path(self):
        return os.path.join(self.storage_dir, "rnx_sessions.json")

    def resolve_allowed_path(self, user_path):
        """Resolve a user path under storage or the shared Reticulum config dir."""
        try:
            return resolve_user_path(
                user_path,
                default_root=self.storage_dir,
                allowed_roots=(self.storage_dir, self.reticulum_config_dir),
                expanduser=True,
                forbidden_names=frozenset({".ssh", ".gnupg"}),
            )
        except PathJailError:
            return None

    def sanitize_session_config(self, config):
        """Fail closed on path overrides and reject free-form extra_args."""
        if not isinstance(config, dict):
            return {}
        out = dict(config)
        for key in ("config_path", "identity_path"):
            raw = out.get(key)
            if raw in (None, ""):
                out.pop(key, None)
                continue
            if not isinstance(raw, str):
                raise ValueError(f"Invalid {key}")
            resolved = self.resolve_allowed_path(raw)
            if resolved is None:
                raise ValueError(f"{key} is outside the allowed directories")
            out[key] = resolved
        extra = out.get("extra_args")
        if isinstance(extra, str) and extra.strip():
            raise ValueError("extra_args is not allowed")
        out.pop("extra_args", None)
        return out

    def load(self):
        path = self._store_path()
        if not os.path.exists(path):
            return
        data = load_json_required(path, expect=dict)
        sessions = data.get("sessions")
        if not isinstance(sessions, list):
            return
        with self._lock:
            self._sessions = {}
            for item in sessions:
                if not isinstance(item, dict):
                    continue
                session_id = item.get("id")
                if not isinstance(session_id, str) or not session_id.strip():
                    continue
                try:
                    cfg = self.sanitize_session_config(item.get("config") or item)
                except ValueError:
                    continue
                session = RNXSession(self, session_id, cfg)
                session.created_at = float(item.get("created_at") or session.created_at)
                session.updated_at = float(item.get("updated_at") or session.updated_at)
                session.status = RNXSession.STATUS_STOPPED
                session.pid = None
                session.last_exit_code = item.get("last_exit_code")
                session.last_error = item.get("last_error")
                session.last_command = item.get("last_command")
                stored_address = item.get("listen_address")
                if isinstance(stored_address, str) and stored_address.strip():
                    session.listen_address = stored_address.strip().lower()
                session._output_seq = int(item.get("output_seq") or session._output_seq)
                stored_chunks = item.get("output_chunks")
                if isinstance(stored_chunks, list):
                    session._output_chunks.clear()
                    session._output_text = ""
                    for chunk in stored_chunks:
                        if (
                            isinstance(chunk, dict)
                            and isinstance(chunk.get("seq"), int)
                            and isinstance(chunk.get("text"), str)
                        ):
                            session._output_chunks.append(
                                {
                                    "seq": chunk["seq"],
                                    "text": chunk["text"],
                                    "ts": float(chunk.get("ts") or time.time()),
                                },
                            )
                    session._output_text = "".join(
                        c["text"] for c in session._output_chunks
                    )
                    if session._output_chunks:
                        session._output_seq = max(
                            session._output_seq,
                            session._output_chunks[-1]["seq"],
                        )
                self._sessions[session_id] = session

    def save(self):
        with self._lock:
            payload = {
                "sessions": [session.to_store() for session in self._sessions.values()],
            }
        path = self._store_path()
        atomic_write_text(path, json.dumps(payload, ensure_ascii=False, indent=2))

    def list_sessions(self):
        with self._lock:
            sessions = [
                session.to_dict(include_output_tail=True, output_tail_size=400)
                for session in self._sessions.values()
            ]
        sessions.sort(key=lambda item: item.get("updated_at", 0), reverse=True)
        return {"sessions": sessions}

    def find_session(self, session_id):
        with self._lock:
            return self._sessions.get(session_id)

    def create_session(self, config):
        session_id = uuid.uuid4().hex
        session = RNXSession(
            self, session_id, self.sanitize_session_config(config or {})
        )
        with self._lock:
            self._sessions[session_id] = session
        self._on_session_change(session)
        self.save()
        return session

    def remove_session(self, session_id):
        with self._lock:
            session = self._sessions.get(session_id)
        if session is None:
            raise KeyError("Session not found")
        session.shutdown()
        with self._lock:
            self._sessions.pop(session_id, None)
        self.save()
        return True

    def start_session(self, session_id):
        session = self.find_session(session_id)
        if session is None:
            raise KeyError("Session not found")
        return session.start()

    def stop_session(self, session_id):
        session = self.find_session(session_id)
        if session is None:
            raise KeyError("Session not found")
        return session.stop()

    def send_input(self, session_id, text):
        session = self.find_session(session_id)
        if session is None:
            raise KeyError("Session not found")
        return session.send_input(text)

    def resize_session(self, session_id, rows, cols):
        session = self.find_session(session_id)
        if session is None:
            raise KeyError("Session not found")
        return session.resize(rows, cols)

    def output_since(self, session_id, cursor=0):
        session = self.find_session(session_id)
        if session is None:
            raise KeyError("Session not found")
        try:
            cursor = int(cursor)
        except Exception:
            cursor = 0
        return session.output_since(max(0, cursor))

    def clear_output(self, session_id):
        session = self.find_session(session_id)
        if session is None:
            raise KeyError("Session not found")
        session.clear_output()
        return session.to_dict(include_output_tail=True)

    def shutdown(self):
        with self._lock:
            sessions = list(self._sessions.values())
        for session in sessions:
            with contextlib.suppress(Exception):
                session.shutdown()
        self.save()

    def _on_session_change(self, session):
        callback = self._change_callback
        if callback is not None:
            with contextlib.suppress(Exception):
                callback(session)

    def _on_session_output(self, session, chunk):
        callback = self._output_callback
        if callback is not None:
            with contextlib.suppress(Exception):
                callback(session, chunk)
