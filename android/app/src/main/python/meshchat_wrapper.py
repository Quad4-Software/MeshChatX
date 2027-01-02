# SPDX-License-Identifier: 0BSD

import contextlib
import errno
import os
import shutil
import signal
import sys
import threading
import time

# Prevents a second meshchat main() if Java starts two threads (e.g. activity edge cases).
_server_loop_lock = threading.Lock()
_server_loop_active = False


def _ensure_android_reticulum_config(reticulum_config_dir):
    if not reticulum_config_dir:
        return

    config_path = os.path.join(reticulum_config_dir, "config")
    if os.path.exists(config_path):
        with open(config_path, encoding="utf-8") as existing_file:
            content = existing_file.read()
        changed = False
        if "share_instance = Yes" in content:
            content = content.replace("share_instance = Yes", "share_instance = No")
            changed = True
        if "panic_on_interface_error" not in content:
            if "[reticulum]" in content:
                content = content.replace(
                    "[reticulum]",
                    "[reticulum]\n  panic_on_interface_error = No",
                    1,
                )
            else:
                content = "[reticulum]\n  panic_on_interface_error = No\n\n" + content
            changed = True
        if changed:
            with open(config_path, "w", encoding="utf-8") as config_file:
                config_file.write(content)
        return

    with open(config_path, "w", encoding="utf-8") as config_file:
        config_file.write(
            "[reticulum]\n"
            "  share_instance = No\n"
            "  panic_on_interface_error = No\n"
            "\n"
            "[interfaces]\n"
            "  [[Default Interface]]\n"
            "    type = AutoInterface\n"
            "    enabled = Yes\n",
        )


def _patch_asyncio_signal_handlers_for_android():
    try:
        from asyncio import unix_events
    except Exception:
        return None

    loop_cls = getattr(unix_events, "_UnixSelectorEventLoop", None)
    if loop_cls is None:
        return None

    original_add_signal_handler = loop_cls.add_signal_handler

    def _safe_add_signal_handler(self, sig, callback, *args):
        try:
            return original_add_signal_handler(self, sig, callback, *args)
        except (RuntimeError, ValueError) as exc:
            message = str(exc)
            if "set_wakeup_fd only works in main thread" in message:
                return None
            if "main thread of the main interpreter" in message:
                return None
            raise

    loop_cls.add_signal_handler = _safe_add_signal_handler
    return loop_cls, original_add_signal_handler


def _patch_aiohttp_run_app_for_android():
    try:
        from aiohttp import web
    except Exception:
        return None

    original_run_app = web.run_app

    def _safe_run_app(*args, **kwargs):
        kwargs.setdefault("handle_signals", False)
        return original_run_app(*args, **kwargs)

    web.run_app = _safe_run_app
    return web, original_run_app


def _patch_shutil_copyxattr_for_android():
    """Tolerate unreadable SELinux xattrs during shutil.copy2 on Android.

    Chaquopy Python 3.11's shutil._copyxattr crashes with EACCES when a
    source file carries security.selinux, because os.listxattr itself is
    not prepared for a permission error on GrapheneOS. File contents copy
    fine, so dropping the xattr copy is safe.
    """
    copyxattr = getattr(shutil, "_copyxattr", None)
    if copyxattr is None:
        return None

    ignored_errnos = {
        errno.EACCES,
        errno.EPERM,
        errno.ENODATA,
        errno.EINVAL,
    }
    enotsup = getattr(errno, "ENOTSUP", None)
    if enotsup is not None:
        ignored_errnos.add(enotsup)

    def _safe_copyxattr(src, dst, *, follow_symlinks=True):
        try:
            return copyxattr(src, dst, follow_symlinks=follow_symlinks)
        except OSError as exc:
            if exc.errno in ignored_errnos:
                return None
            raise

    shutil._copyxattr = _safe_copyxattr
    return shutil, copyxattr


def _clear_stale_storage_lock(storage_dir):
    """Drop a leftover soft lock from a previous process death.

    Android often lacks flock (ENOSYS), so StorageLock falls back to a PID
    file. After force-stop / crash the old PID may still look "alive" under
    Android's process model, which would make boot exit with SystemExit(1).
    The Java wrapper already serializes start_server, so clearing is safe.
    """
    if not storage_dir:
        return
    lock_path = os.path.join(storage_dir, ".meshchatx.lock")
    try:
        if os.path.exists(lock_path):
            os.remove(lock_path)
    except OSError as exc:
        print(f"meshchat_wrapper: could not clear storage lock: {exc}")


def _patch_rns_panic_for_android():
    """Stop RNS.panic/os._exit from killing the whole Android process."""
    try:
        from meshchatx.src.backend.rns_startup_recovery import (
            install_rns_panic_containment,
        )

        return install_rns_panic_containment()
    except Exception as exc:
        print(f"meshchat_wrapper: RNS panic containment skipped: {exc}")
        return False


def _install_android_rnode_support(activity=None):
    try:
        from meshchatx.src.backend.android_rnode import install_android_rnode_support

        ok = install_android_rnode_support(activity)
        if ok:
            print("meshchat_wrapper: Android RNode USB/Bluetooth support ready")
        else:
            print("meshchat_wrapper: Android RNode support not fully configured")
    except Exception as exc:
        print(f"meshchat_wrapper: Android RNode support skipped: {exc}")


def _install_android_locallink_support(activity=None):
    try:
        from meshchatx.src.backend.android_locallink import install_android_locallink

        ok = install_android_locallink(activity)
        if ok:
            print("meshchat_wrapper: Android local-link support ready")
        else:
            print("meshchat_wrapper: Android local-link support not fully configured")
    except Exception as exc:
        print(f"meshchat_wrapper: Android local-link support skipped: {exc}")


def _load_pinned_cert_der(cert_path):
    if not cert_path or not os.path.isfile(cert_path):
        return None
    try:
        import ssl

        with open(cert_path, encoding="utf-8") as cert_file:
            pem = cert_file.read()
        return ssl.PEM_cert_to_DER_cert(pem)
    except Exception:
        return None


def _https_peer_cert_matches(port, cert_path, timeout=1.5):
    import socket
    import ssl

    pinned = _load_pinned_cert_der(cert_path)
    if pinned is None:
        return False
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    context.minimum_version = ssl.TLSVersion.TLSv1_2
    context.check_hostname = False
    context.verify_mode = ssl.CERT_NONE
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=timeout) as raw:
            with context.wrap_socket(raw, server_hostname="127.0.0.1") as tls:
                presented = tls.getpeercert(binary_form=True)
        return presented == pinned
    except Exception:
        return False


def _probe_local_status_payload(port, timeout=1.5, cert_path=None):
    import http.client
    import json
    import ssl

    if not _https_peer_cert_matches(port, cert_path, timeout=timeout):
        return None
    conn = None
    try:
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        context.minimum_version = ssl.TLSVersion.TLSv1_2
        context.check_hostname = False
        context.verify_mode = ssl.CERT_NONE
        conn = http.client.HTTPSConnection(
            "127.0.0.1",
            port,
            timeout=timeout,
            context=context,
        )
        conn.connect()
        presented = (
            conn.sock.getpeercert(binary_form=True) if conn.sock is not None else None
        )
        if presented != _load_pinned_cert_der(cert_path):
            return None
        conn.request("GET", "/api/v1/status")
        response = conn.getresponse()
        body = response.read()
        if response.status != 200:
            return None
        return json.loads(body.decode("utf-8"))
    except Exception:
        return None
    finally:
        if conn is not None:
            with contextlib.suppress(Exception):
                conn.close()


def _local_backend_matches(port, timeout=1.5, cert_path=None):
    payload = _probe_local_status_payload(port, timeout=timeout, cert_path=cert_path)
    if not isinstance(payload, dict):
        return False
    expected_keys = {"stage", "network_ready", "listen_port", "https_enabled"}
    if not expected_keys.issubset(payload.keys()):
        return False
    return payload.get("listen_port") == port and payload.get("https_enabled") is True


def _wait_for_own_backend_or_free_port(
    port,
    *,
    wait_seconds=3.0,
    poll_interval=0.3,
    probe_timeout=1.5,
    cert_path=None,
):
    from meshchatx.src.backend.interface_port_check import is_port_in_use

    deadline = time.monotonic() + wait_seconds
    while True:
        if not is_port_in_use("127.0.0.1", port):
            return "free"
        if _local_backend_matches(port, timeout=probe_timeout, cert_path=cert_path):
            return "serving"
        if time.monotonic() >= deadline:
            return "busy"
        time.sleep(poll_interval)


def start_server(port=8000, app_files_dir=None, activity=None):
    global _server_loop_active
    # Rebind the Activity into the Java bridges before any early return.
    # On Activity recreation both paths below return without reaching the
    # install calls, which would leave usb4a, org.able.BLE, LocalLink, and
    # the lazy NFC/Aware bridges bound to a destroyed Activity.
    _install_android_rnode_support(activity)
    _install_android_locallink_support(activity)
    with _server_loop_lock:
        if _server_loop_active:
            print("meshchat_wrapper: start_server ignored (server loop already active)")
            return
        _server_loop_active = True
    try:
        storage_dir = None
        reticulum_config_dir = None
        if app_files_dir:
            base_dir = os.path.join(app_files_dir, "meshchatx")
            storage_dir = os.path.join(base_dir, "storage")
            reticulum_config_dir = os.path.join(base_dir, "reticulum")
            os.makedirs(storage_dir, exist_ok=True)
            os.makedirs(reticulum_config_dir, exist_ok=True)
            _ensure_android_reticulum_config(reticulum_config_dir)
            _clear_stale_storage_lock(storage_dir)

        try:
            cert_path = (
                os.path.join(storage_dir, "ssl", "cert.pem") if storage_dir else None
            )
            port_outcome = _wait_for_own_backend_or_free_port(port, cert_path=cert_path)
        except Exception as port_check_exc:
            port_outcome = "free"
            print(
                f"meshchat_wrapper: port availability check skipped: {port_check_exc}",
            )

        if port_outcome == "serving":
            print(
                f"meshchat_wrapper: MeshChatX backend already serving on port {port}, "
                "skipping duplicate start_server (activity was likely recreated)",
            )
            return
        if port_outcome == "busy":
            print(
                f"meshchat_wrapper: port {port} is still occupied by another process "
                "after waiting, attempting to start anyway",
            )

        original_signal = signal.signal

        def _safe_signal(sig, handler):
            try:
                return original_signal(sig, handler)
            except ValueError as exc:
                if "main thread of the main interpreter" in str(exc):
                    return None
                raise

        signal.signal = _safe_signal
        asyncio_signal_patch = _patch_asyncio_signal_handlers_for_android()
        aiohttp_run_app_patch = _patch_aiohttp_run_app_for_android()
        shutil_copyxattr_patch = _patch_shutil_copyxattr_for_android()
        _patch_rns_panic_for_android()
        try:
            from meshchatx.src.backend.android_rns_perf import (
                install_android_rns_trim_patch,
            )

            install_android_rns_trim_patch()
        except Exception as trim_patch_exc:
            print(f"meshchat_wrapper: RNS trim patch skipped: {trim_patch_exc}")
        # Codec2 must be ready before any import that pulls LXST.Codecs (soft-import
        # locks Codec2=None for the process if pycodec2 fails on first import).
        try:
            from meshchatx.android_codec2 import (
                ensure_codec2_native_library,
                ensure_lxst_codec2_binding,
                ensure_opus_native_libraries,
                probe_pycodec2,
            )
            from meshchatx.src.backend.lxst_pyogg_ctypes_compat import (
                ensure_lxst_pyogg_ctypes_compat,
            )

            ensure_lxst_pyogg_ctypes_compat()
            ensure_opus_native_libraries(force=True)
            ensure_codec2_native_library(force=True)
            ok, err = probe_pycodec2()
            if ok:
                bound = ensure_lxst_codec2_binding()
                print(
                    "meshchat_wrapper: Codec2/pycodec2 ready"
                    + (" (LXST bound)" if bound else " (LXST bind deferred)"),
                )
            else:
                print(f"meshchat_wrapper: Codec2/pycodec2 unavailable: {err}")
        except Exception as codec2_exc:
            print(f"meshchat_wrapper: Codec2 preload skipped: {codec2_exc}")
        from meshchatx.meshchat import ReticulumMeshChat, main

        try:
            from meshchatx.android_codec2 import ensure_lxst_codec2_binding

            if ensure_lxst_codec2_binding():
                print(
                    "meshchat_wrapper: LXST Codec2 binding confirmed after meshchat import",
                )
        except Exception as bind_exc:
            print(f"meshchat_wrapper: LXST Codec2 bind skipped: {bind_exc}")

        try:
            from meshchatx.android_push_bridge import install_websocket_hook

            install_websocket_hook(ReticulumMeshChat)
        except Exception as hook_exc:
            print(f"meshchat_wrapper: install_websocket_hook skipped: {hook_exc}")

        sys.argv = [
            "meshchat",
            "--headless",
            "--host",
            "127.0.0.1",
            "--port",
            str(port),
        ]
        if storage_dir:
            sys.argv.extend(["--storage-dir", storage_dir])
            try:
                import json as _json

                lan_path = os.path.join(storage_dir, "lan_access.json")
                lan_settings = {}
                if os.path.isfile(lan_path):
                    with open(lan_path) as lan_file:
                        parsed = _json.load(lan_file)
                    if isinstance(parsed, dict):
                        lan_settings = parsed
                if lan_settings.get("enabled") is True:
                    bind = str(lan_settings.get("bind") or "all").strip()
                    if bind == "all":
                        sys.argv.extend(["--extra-listen-host", "0.0.0.0"])  # noqa: S104
                    elif bind:
                        sys.argv.extend(["--extra-listen-host", bind])
                    print(f"meshchat_wrapper: LAN access requested, bind={bind}")
            except Exception as lan_exc:
                print(
                    f"meshchat_wrapper: LAN access config unreadable, loopback only: {lan_exc}"
                )
        if reticulum_config_dir:
            sys.argv.extend(["--reticulum-config-dir", reticulum_config_dir])

        try:
            main()
        finally:
            signal.signal = original_signal
            if asyncio_signal_patch is not None:
                loop_cls, original_add_signal_handler = asyncio_signal_patch
                loop_cls.add_signal_handler = original_add_signal_handler
            if aiohttp_run_app_patch is not None:
                web_module, original_run_app = aiohttp_run_app_patch
                web_module.run_app = original_run_app
            if shutil_copyxattr_patch is not None:
                shutil_module, original_copyxattr = shutil_copyxattr_patch
                shutil_module._copyxattr = original_copyxattr
    except SystemExit as e:
        # Chaquopy surfaces SystemExit as PyException; re-raise as RuntimeError
        # so Java retry/error UI gets a readable message.
        code = getattr(e, "code", e)
        cause = e.__cause__ or e.__context__
        cause_text = str(cause).strip() if cause is not None else ""
        if cause_text:
            message = f"MeshChatX exited during startup (code={code}): {cause_text}"
        else:
            message = f"MeshChatX exited during startup (code={code})"
        print(f"Error starting MeshChatX server: {message}")
        raise RuntimeError(message) from e
    except Exception as e:
        print(f"Error starting MeshChatX server: {e}")
        import traceback

        traceback.print_exc()
        raise
    finally:
        with _server_loop_lock:
            _server_loop_active = False
