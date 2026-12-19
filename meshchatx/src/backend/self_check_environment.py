# SPDX-License-Identifier: 0BSD

from __future__ import annotations

import contextlib
import importlib
import os
import shutil
import subprocess
import sys
import tempfile
from collections.abc import Callable
from typing import Any

from meshchatx.src.backend.self_check_common import (
    _APPCONTAINER_PROBE_WAIT_S,
    _CRITICAL_IMPORTS,
    _MESHCHATX_RUN_MODULE_FLAG,
    _SELF_CHECK_PROBE_MODULE,
    _status,
)
from meshchatx.src.env_utils import env_snapshot, env_str


def _is_chaquopy_android() -> bool:
    return hasattr(sys, "getandroidapilevel")


def _chaquopy_run_probe_argv(
    argv_tail: list[str],
    env: dict[str, str] | None = None,
) -> tuple[int, str, str]:
    """Run self_check_probe.main in-process when subprocess spawn is unavailable."""
    import contextlib
    import io

    saved_env: dict[str, str | None] = {}
    if env:
        for key, value in env.items():
            saved_env[key] = env_str(key)
            os.environ[key] = value
    old_argv = list(sys.argv)
    out = io.StringIO()
    err = io.StringIO()
    try:
        sys.argv = [_SELF_CHECK_PROBE_MODULE, *argv_tail]
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            from meshchatx.src.backend.self_check_probe import main as probe_main

            probe_main()
        return 0, out.getvalue(), err.getvalue()
    except Exception as exc:
        return 1, out.getvalue(), f"{err.getvalue()}{exc}"
    finally:
        sys.argv = old_argv
        for key, previous in saved_env.items():
            if previous is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = previous


def check_python_runtime() -> dict[str, str]:
    if not sys.executable or not os.path.exists(sys.executable):
        return _status(False, f"sys.executable is missing: {sys.executable!r}")
    return _status(True)


def check_critical_imports() -> dict[str, str]:
    missing: list[str] = []
    errors: list[str] = []
    for name in _CRITICAL_IMPORTS:
        try:
            importlib.import_module(name)
        except ModuleNotFoundError:
            missing.append(name)
        except Exception as exc:
            errors.append(f"{name}: {exc}")
    if missing or errors:
        parts = []
        if missing:
            parts.append("missing " + ", ".join(missing))
        if errors:
            parts.append("errors " + " | ".join(errors))
        return _status(False, ". ".join(parts))
    return _status(True)


def check_identity(identity: Any) -> dict[str, str]:
    if identity is None:
        return _status(False, "Identity is not loaded")
    try:
        raw = getattr(identity, "hash", None)
        if raw is None:
            return _status(False, "Identity has no hash")
        if isinstance(raw, (bytes, bytearray, memoryview)):
            hx = bytes(raw).hex()
        else:
            hx = str(raw).strip().lower()
        if len(hx) != 32:
            return _status(False, f"Identity hash length is {len(hx)}, expected 32")
        return _status(True)
    except Exception as exc:
        return _status(False, f"Identity check failed: {exc}")


def check_lxmf_router(message_router: Any, local_destination: Any) -> dict[str, str]:
    if message_router is None:
        return _status(False, "LXMF message router is not initialized")
    if local_destination is None:
        return _status(False, "Local LXMF destination is not available")
    try:
        dest_hash = getattr(local_destination, "hash", None)
        if dest_hash is None:
            return _status(False, "Local LXMF destination has no hash")
    except Exception as exc:
        return _status(False, f"LXMF destination check failed: {exc}")
    return _status(True)


def check_storage_lock(base_dir: str) -> dict[str, str]:
    """Verify StorageLock acquire/contest/release (native flock/msvcrt or soft)."""
    from meshchatx.src.backend.storage_lock import StorageLock, StorageLockError

    if not base_dir or not os.path.isdir(base_dir):
        return _status(False, "Storage directory does not exist")

    lock_dir = os.path.join(base_dir, ".self_test_storage_lock")
    try:
        if os.path.isdir(lock_dir):
            shutil.rmtree(lock_dir, ignore_errors=True)
        os.makedirs(lock_dir, exist_ok=True)

        first = StorageLock(lock_dir)
        first.acquire()
        mode = "soft" if getattr(first, "_soft", False) else "native"
        second = StorageLock(lock_dir)
        contested = False
        try:
            second.acquire()
        except StorageLockError:
            contested = True
        except Exception as exc:
            first.release()
            return _status(False, f"Unexpected lock error ({mode}): {exc}")
        else:
            second.release()
            first.release()
            return _status(
                False,
                f"Second lock acquire should have failed while held ({mode})",
            )

        if not contested:
            first.release()
            return _status(
                False,
                f"Storage lock did not reject a second holder ({mode})",
            )

        first.release()

        third = StorageLock(lock_dir)
        third.acquire()
        third.release()

        # Soft-lock path used when flock is ENOSYS (Android / some FS). Exercise it
        # on every CI OS so regressions in the fallback are caught on Win/macOS/Linux.
        soft_dir = os.path.join(base_dir, ".self_test_storage_lock_soft")
        if os.path.isdir(soft_dir):
            shutil.rmtree(soft_dir, ignore_errors=True)
        os.makedirs(soft_dir, exist_ok=True)
        soft_result = _check_storage_lock_soft_fallback(soft_dir)
        if soft_result["status"] != "ok":
            return soft_result

        return _status(True)
    except Exception as exc:
        return _status(False, f"Storage lock check failed: {exc}")
    finally:
        with contextlib.suppress(Exception):
            if os.path.isdir(lock_dir):
                shutil.rmtree(lock_dir, ignore_errors=True)
            soft_dir = os.path.join(base_dir, ".self_test_storage_lock_soft")
            if os.path.isdir(soft_dir):
                shutil.rmtree(soft_dir, ignore_errors=True)


def _check_storage_lock_soft_fallback(lock_dir: str) -> dict[str, str]:
    """Force ENOSYS flock path and verify soft PID lock contest/release."""
    import errno
    from unittest.mock import patch

    from meshchatx.src.backend.storage_lock import StorageLock, StorageLockError

    if sys.platform == "win32":
        # Windows uses msvcrt, so soft fallback is Unix-only. Still verify a second
        # native holder is rejected (covered above) and return ok here.
        return _status(True)

    def _enosys_flock(*_args, **_kwargs):
        raise OSError(errno.ENOSYS, "Function not implemented")

    with patch("fcntl.flock", side_effect=_enosys_flock):
        first = StorageLock(lock_dir)
        first.acquire()
        if not getattr(first, "_soft", False):
            first.release()
            return _status(False, "Expected soft lock after flock ENOSYS")
        second = StorageLock(lock_dir)
        try:
            second.acquire()
        except StorageLockError:
            pass
        else:
            second.release()
            first.release()
            return _status(False, "Soft lock did not reject same-process second holder")
        first.release()
        third = StorageLock(lock_dir)
        third.acquire()
        if not getattr(third, "_soft", False):
            third.release()
            return _status(False, "Soft re-acquire after release did not use soft mode")
        third.release()
    return _status(True)


def check_temp_filesystem() -> dict[str, str]:
    path = None
    try:
        fd, path = tempfile.mkstemp(prefix="meshchatx_self_check_")
        os.close(fd)
        payload = b"meshchatx-temp-check"
        with open(path, "wb") as handle:
            handle.write(payload)
        with open(path, "rb") as handle:
            if handle.read() != payload:
                return _status(False, "Temp file readback mismatch")
        return _status(True)
    except Exception as exc:
        return _status(False, f"Temp filesystem check failed: {exc}")
    finally:
        if path and os.path.exists(path):
            with contextlib.suppress(Exception):
                os.unlink(path)


def check_fs_sandbox() -> dict[str, str]:
    """Verify Landlock/AppContainer/Seccomp helpers import and report status.

    Does not enable sandboxes. Confirms modules load and exchange-folder
    helpers create MeshChatX subdirs under a fake profile root.
    """
    try:
        from meshchatx.src.backend import appcontainer_sandbox as ac
        from meshchatx.src.backend import landlock_sandbox as ll
        from meshchatx.src.backend import seccomp_sandbox as sc
    except Exception as exc:
        return _status(False, f"sandbox import failed: {exc}")

    bool_checks = (
        ("landlock_kernel_supported", ll.landlock_kernel_supported()),
        ("landlock_requested", ll.landlock_requested()),
        ("landlock_disabled_by_env", ll.landlock_disabled_by_env()),
        ("appcontainer_supported", ac.appcontainer_supported()),
        ("appcontainer_requested", ac.appcontainer_requested()),
        ("appcontainer_disabled_by_env", ac.appcontainer_disabled_by_env()),
        ("appcontainer_forced", ac.appcontainer_forced()),
        ("is_appcontainer_child", ac.is_appcontainer_child()),
        ("seccomp_kernel_supported", sc.seccomp_kernel_supported()),
        ("seccomp_requested", sc.seccomp_requested()),
        ("seccomp_disabled_by_env", sc.seccomp_disabled_by_env()),
    )
    for name, value in bool_checks:
        if not isinstance(value, bool):
            return _status(False, f"{name} returned non-bool: {type(value)!r}")

    if ac.USER_EXCHANGE_DIR_NAME != "MeshChatX":
        return _status(
            False,
            f"unexpected USER_EXCHANGE_DIR_NAME={ac.USER_EXCHANGE_DIR_NAME!r}",
        )

    try:
        with tempfile.TemporaryDirectory(prefix="meshchatx_exchange_") as tmp:
            documents = os.path.join(tmp, "Documents")
            downloads = os.path.join(tmp, "Downloads")
            pictures = os.path.join(tmp, "Pictures")
            os.makedirs(documents)
            os.makedirs(downloads)
            os.makedirs(pictures)

            original_profile = ac._user_profile_dir
            original_known = ac._windows_known_folder
            try:
                ac._user_profile_dir = lambda: tmp  # type: ignore[assignment]
                ac._windows_known_folder = lambda _fid: None  # type: ignore[assignment]
                roots = ac.collect_user_exchange_roots(create=True)
            finally:
                ac._user_profile_dir = original_profile  # type: ignore[assignment]
                ac._windows_known_folder = original_known  # type: ignore[assignment]

            expected = {
                os.path.join(documents, "MeshChatX"),
                os.path.join(downloads, "MeshChatX"),
                os.path.join(pictures, "MeshChatX"),
            }
            if set(roots) != expected:
                return _status(
                    False,
                    f"exchange roots mismatch: got={roots!r} expected={sorted(expected)!r}",
                )
            for path in expected:
                if not os.path.isdir(path):
                    return _status(False, f"exchange dir missing: {path}")
    except Exception as exc:
        return _status(False, f"exchange roots check failed: {exc}")

    return _status(True)


def check_rns_backbone_patch() -> dict[str, str]:
    """Verify the backbone epoll degradation is correct for this platform.

    RNS 1.5.5's BackboneClientInterface needs the Linux epoll loop. On
    macOS and Windows the patch must rebind it to TCPClientInterface or
    every backbone client connection retries forever. On Linux and
    Android it must be left alone.
    """
    try:
        from meshchatx.src.backend.rns_backbone_patch import (
            _epoll_supported,
            install_rns_backbone_patches,
        )
    except Exception as exc:
        return _status(False, f"rns_backbone_patch unavailable: {exc}")
    try:
        epoll = _epoll_supported()
        applied = install_rns_backbone_patches()
        if epoll:
            if applied:
                return _status(
                    False,
                    "epoll available but BackboneClientInterface was degraded",
                )
            return _status(True)
        from RNS.Interfaces import BackboneInterface as backbone_module
        from RNS.Interfaces import TCPInterface as tcp_module

        if backbone_module.BackboneClientInterface is not tcp_module.TCPClientInterface:
            return _status(
                False,
                "no epoll but BackboneClientInterface is not TCPClientInterface",
            )
        return _status(True)
    except Exception as exc:
        return _status(False, f"backbone patch probe failed: {exc}")


def check_appcontainer_launch() -> dict[str, str]:
    """Spawn a real child inside the AppContainer and require it to run.

    Catches loader-init regressions such as STATUS_DLL_INIT_FAILED
    (0xC0000142) that only appear when the frozen backend is launched into the
    LPAC container on Windows. The child writes a marker file under the
    sandboxed storage dir because it has no console or stdout.
    """
    if sys.platform != "win32":
        return {"status": "skipped", "reason": "Windows only"}
    try:
        from meshchatx.src.backend import appcontainer_sandbox as ac
    except Exception as exc:
        return _status(False, f"import failed: {exc}")

    if ac.is_appcontainer_child():
        return {"status": "skipped", "reason": "already inside AppContainer"}
    if not ac.appcontainer_supported():
        return {"status": "skipped", "reason": "AppContainer APIs unavailable"}
    if ac.appcontainer_disabled_by_env():
        return {
            "status": "skipped",
            "reason": "disabled by MESHCHAT_APPCONTAINER",
        }

    exe = sys.executable
    if not _is_frozen_executable():
        # In a venv, sys.executable is the redirector shim. Inside the
        # container it would have to spawn the real interpreter again and
        # that nested CreateProcess fails with access denied, so run the
        # real base interpreter directly.
        exe = getattr(sys, "_base_executable", None) or exe
    if not exe:
        return _status(False, "sys.executable is unset")

    marker_dir = tempfile.mkdtemp(prefix="meshchatx_ac_probe_")
    marker = os.path.join(marker_dir, "probe.out")
    child_log = os.path.join(marker_dir, "probe_child.log")
    env_flag = "MESHCHATX_SELF_CHECK_PROBE_PATH"
    saved = env_snapshot((env_flag,))
    os.environ[env_flag] = marker
    try:
        if _is_frozen_executable():
            args = [_MESHCHATX_RUN_MODULE_FLAG, _SELF_CHECK_PROBE_MODULE]
        else:
            # A self-contained snippet avoids resolving meshchatx through
            # site-packages inside the container, where the editable-install
            # .pth finder is unreadable.
            args = [
                "-c",
                "import sys; open(sys.argv[1], 'w', encoding='utf-8').write('ok\\n')",
                marker,
            ]
        results = []
        try:
            for use_lpac in (True, False):
                result = ac.launch_backend_sandboxed(
                    exe,
                    args,
                    storage_dir=marker_dir,
                    reticulum_config_dir=marker_dir,
                    log_dir=marker_dir,
                    forced=True,
                    use_lpac=use_lpac,
                    child_log_path=child_log,
                    wait_timeout_s=_APPCONTAINER_PROBE_WAIT_S,
                )
                results.append((use_lpac, result))
                # Production treats LPAC loader-init exits (0xC0000142 and
                # friends) as fallback-worthy, so retry once as a plain
                # AppContainer child. Any other outcome is final.
                if (
                    not result.ok
                    or result.exit_code not in ac._SANDBOX_INIT_FAILURE_CODES
                ):
                    break
        except Exception as exc:
            return _status(False, f"sandboxed spawn raised: {exc}")
    finally:
        previous = saved[env_flag]
        if previous is None:
            os.environ.pop(env_flag, None)
        else:
            os.environ[env_flag] = previous

    detail = ""
    if os.path.isfile(child_log):
        with open(child_log, encoding="utf-8", errors="replace") as handle:
            tail = handle.read().strip().splitlines()[-5:]
        if tail:
            detail = ", child log: " + " | ".join(tail)

    try:
        for use_lpac, result in results:
            if not result.ok:
                return _status(
                    False,
                    f"sandboxed spawn failed: {result.error}{detail}",
                )
            if result.fell_back or not result.used_appcontainer:
                return _status(
                    False,
                    f"probe did not run inside the AppContainer{detail}",
                )
            if result.exit_code == ac._CHILD_WAIT_TIMEOUT_EXIT:
                return _status(
                    False,
                    "sandboxed child did not exit within "
                    f"{_APPCONTAINER_PROBE_WAIT_S}s{detail}",
                )
            marker_ok = False
            if os.path.isfile(marker):
                with open(marker, encoding="utf-8") as handle:
                    marker_ok = "ok" in handle.read()
            if marker_ok:
                mode = "lpac" if use_lpac else "plain"
                return _status(True, f"child ran inside AppContainer ({mode})")
        return _status(
            False,
            f"sandboxed child exited {result.exit_code} without marker{detail}",
        )
    finally:
        shutil.rmtree(marker_dir, ignore_errors=True)


def _is_frozen_executable() -> bool:
    return bool(getattr(sys, "frozen", False))


def _frontend_source_available() -> bool:
    """True when running from a source tree with Vite frontend sources.

    Built meshchatx/public/ is gitignored and often absent in CI / E2E
    (Vite serves the UI). Frozen desktop builds still require bundled public.
    """
    try:
        package_dir = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))
        frontend = os.path.join(package_dir, "src", "frontend")
        return os.path.isdir(frontend) and os.path.isfile(
            os.path.join(frontend, "main.js"),
        )
    except Exception:
        return False


def check_public_assets(public_path_fn: Callable[[str], str]) -> dict[str, str]:
    try:
        root = public_path_fn("")
        index_path = public_path_fn("index.html") if root else ""
        if root and os.path.isdir(root):
            if os.path.isfile(index_path):
                return _status(True)
            names = [n for n in os.listdir(root) if not n.startswith(".")]
            if names:
                return _status(True)

        # Source / CI / E2E: no built public dir, but frontend sources exist.
        if not _is_frozen_executable() and _frontend_source_available():
            return _status(True)

        if not root or not os.path.isdir(root):
            return _status(False, f"Public assets directory missing: {root!r}")
        return _status(False, "Public assets directory is empty")
    except Exception as exc:
        return _status(False, f"Public assets check failed: {exc}")


def check_meshchatx_run_module() -> dict[str, str]:
    """Verify --meshchatx-run-module re-entry used by bots/rnsh on frozen builds."""
    marker_dir = tempfile.mkdtemp(prefix="meshchatx_run_module_check_")
    marker = os.path.join(marker_dir, "probe.out")
    env = os.environ.copy()
    env["MESHCHATX_SELF_CHECK_PROBE_PATH"] = marker
    env["PYTHONUNBUFFERED"] = "1"
    env["MESHCHAT_SKIP_STORAGE_LOCK"] = "1"
    # Keep child logs/storage under the temp dir (Landlock RW + no user home writes).
    env["MESHCHAT_LOG_DIR"] = os.path.join(marker_dir, "logs")
    env["MESHCHAT_STORAGE_DIR"] = os.path.join(marker_dir, "storage")
    os.makedirs(env["MESHCHAT_LOG_DIR"], exist_ok=True)
    os.makedirs(env["MESHCHAT_STORAGE_DIR"], exist_ok=True)

    if _is_frozen_executable():
        cmd = [
            sys.executable,
            _MESHCHATX_RUN_MODULE_FLAG,
            _SELF_CHECK_PROBE_MODULE,
            "self-check",
        ]
    else:
        cmd = [
            sys.executable,
            "-m",
            "meshchatx.meshchat",
            _MESHCHATX_RUN_MODULE_FLAG,
            _SELF_CHECK_PROBE_MODULE,
            "self-check",
        ]

    try:
        if _is_chaquopy_android():
            rc, stdout, stderr = _chaquopy_run_probe_argv(["self-check"], env=env)
            result = subprocess.CompletedProcess(
                args=cmd,
                returncode=rc,
                stdout=stdout,
                stderr=stderr,
            )
        else:
            result = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=45,
                check=False,
                env=env,
                stdin=subprocess.DEVNULL,
            )
        if result.returncode != 0:
            detail = (result.stderr or result.stdout or "").strip()[-500:]
            return _status(
                False,
                f"run-module exited {result.returncode}: {detail or 'no output'}",
            )
        if not os.path.isfile(marker):
            return _status(False, "Probe marker file was not written")
        with open(marker, encoding="utf-8") as handle:
            text = handle.read()
        if "ok" not in text or "self-check" not in text:
            return _status(False, f"Unexpected probe output: {text!r}")
        return _status(True)
    except subprocess.TimeoutExpired:
        return _status(False, "run-module probe timed out")
    except Exception as exc:
        return _status(False, f"run-module check failed: {exc}")
    finally:
        with contextlib.suppress(Exception):
            shutil.rmtree(marker_dir, ignore_errors=True)


def check_subprocess_spawn() -> dict[str, str]:
    """Spawn a short-lived child process (covers Windows CreateProcess / POSIX fork).

    Frozen desktop builds (AppImage / EXE / macOS) set sys.executable to
    MeshChatX itself, which rejects Python -c. Those builds re-enter via
    --meshchatx-run-module like bots and rnsh.
    """
    try:
        env = {**os.environ, "PYTHONUNBUFFERED": "1"}
        if _is_chaquopy_android():
            rc, stdout, stderr = _chaquopy_run_probe_argv(["spawn-ok"], env=env)
            if rc != 0:
                detail = (stderr or stdout or "").strip()[-300:]
                return _status(
                    False,
                    f"in-process spawn probe exited {rc}: {detail or 'no output'}",
                )
            if "meshchatx-self-check-probe" not in (stdout or ""):
                return _status(
                    False,
                    f"Unexpected in-process spawn output: {stdout!r}",
                )
            return _status(True)
        if _is_frozen_executable():
            env["MESHCHAT_SKIP_STORAGE_LOCK"] = "1"
            cmd = [
                sys.executable,
                _MESHCHATX_RUN_MODULE_FLAG,
                _SELF_CHECK_PROBE_MODULE,
                "spawn-ok",
            ]
            expected = "meshchatx-self-check-probe"
        else:
            cmd = [
                sys.executable,
                "-c",
                "print('meshchatx-spawn-ok', flush=True)",
            ]
            expected = "meshchatx-spawn-ok"

        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
            env=env,
            stdin=subprocess.DEVNULL,
        )
        if result.returncode != 0:
            return _status(
                False,
                f"spawn exited {result.returncode}: {(result.stderr or result.stdout or '')[-300:]}",
            )
        if expected not in (result.stdout or ""):
            return _status(False, f"Unexpected spawn output: {result.stdout!r}")
        return _status(True)
    except Exception as exc:
        return _status(False, f"Subprocess spawn check failed: {exc}")
