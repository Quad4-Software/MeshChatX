# SPDX-License-Identifier: 0BSD AND MIT

import asyncio
import base64
import contextlib
import hashlib
import logging
import mimetypes
import os
import secrets
import ssl
import sys
import time
import webbrowser
from typing import cast

import RNS
from aiohttp import WSCloseCode, web
from aiohttp.typedefs import Middleware
from aiohttp_session import setup as setup_session
from aiohttp_session.cookie_storage import EncryptedCookieStorage

from meshchatx.src.backend.app_security_settings import get_trusted_proxy_cidrs
from meshchatx.src.backend.appcontainer_sandbox import (
    appcontainer_auto_enabled,
    appcontainer_disabled_by_env,
    appcontainer_requested,
    appcontainer_supported,
)
from meshchatx.src.backend.async_utils import AsyncUtils
from meshchatx.src.backend.database.access_attempts import (
    MAX_FAILED_BEFORE_LOCKOUT,
    MAX_TRUSTED_LOGIN_PER_WINDOW,
    MAX_UNTRUSTED_LOGIN_PER_WINDOW,
    WINDOW_LOCKOUT_S,
    WINDOW_RATE_TRUSTED_S,
    WINDOW_RATE_UNTRUSTED_S,
    user_agent_hash,
)
from meshchatx.src.backend.landlock_sandbox import (
    landlock_abi_version,
    landlock_auto_enabled,
    landlock_disabled_by_env,
    landlock_kernel_supported,
    landlock_requested,
)
from meshchatx.src.backend.privacy_mode import ensure_outbound_http_allowed
from meshchatx.src.backend.seccomp_sandbox import (
    seccomp_auto_enabled,
    seccomp_disabled_by_env,
    seccomp_kernel_supported,
    seccomp_requested,
)
from meshchatx.src.path_utils import (
    PathJailError,
    is_loopback_bind_host,
    resolve_under_root,
)

logger = logging.getLogger("meshchatx")


class ReticulumMeshChatHttpLifecycleMixin:
    async def shutdown(self, app):
        from meshchatx.src.backend.lifecycle import shutdown_progress

        progress = shutdown_progress.get_progress()
        disarm = shutdown_progress.arm_watchdog(progress.deadline_s)
        try:
            self.running = False
            contexts = list(self.contexts.values())
            if (
                self.current_context is not None
                and self.current_context not in contexts
            ):
                contexts.append(self.current_context)
            for ctx in contexts:
                if ctx is not None:
                    ctx.running = False
                    with contextlib.suppress(Exception):
                        ctx.stop_periodic_tasks()

            async def _cancel_requests():
                loop = asyncio.get_running_loop()
                tasks = list(getattr(self, "_propagation_node_request_tasks", ()))
                tasks.extend(list(getattr(self, "_telemetry_request_tasks", ())))
                mem_diag_task = getattr(self, "_mem_diag_task", None)
                if mem_diag_task is not None:
                    tasks.append(mem_diag_task)
                rns_link_tasks = getattr(self, "_rns_link_tasks", None)
                if isinstance(rns_link_tasks, dict):
                    for bucket in list(rns_link_tasks.values()):
                        tasks.extend(list(bucket))
                    rns_link_tasks.clear()
                for task in tasks:
                    if task.done():
                        continue
                    owner = task.get_loop()
                    if owner is loop:
                        task.cancel()
                    elif owner.is_running():
                        with contextlib.suppress(RuntimeError):
                            owner.call_soon_threadsafe(task.cancel)
                while any(not task.done() for task in tasks):
                    await asyncio.sleep(0.05)
                if mem_diag_task is not None:
                    self._mem_diag_task = None

            await shutdown_progress.run_step_async(
                progress,
                "propagation-tasks",
                _cancel_requests,
                timeout=1.0,
            )

            cancel_timers = getattr(
                self,
                "_cancel_config_change_announce_timers",
                None,
            )
            if callable(cancel_timers):
                with contextlib.suppress(Exception):
                    cancel_timers()

            # Flush pending coalesced websocket updates before any teardown so
            # the last state changes are not dropped for connected clients.
            progress.report("websocket-flush")
            with contextlib.suppress(Exception):
                coalesce = getattr(self, "_ws_coalesce", None)
                if coalesce is not None:
                    await asyncio.wait_for(coalesce.flush_now(), timeout=2.0)

            # Always flush SQLite first. Signal handlers may have already
            # done this. It stays an early step so a later stall can never
            # cost data.
            def _flush_databases():
                from meshchatx.src.backend.lifecycle.signal_shutdown import (
                    durable_flush_all_databases,
                )

                durable_flush_all_databases(self)

            await shutdown_progress.run_step(
                progress,
                "databases",
                _flush_databases,
                timeout=6.0,
                detail="checkpoint and close",
            )

            # Ratchet writes held during an IO-pressure window must land
            # before exit or the next start misses ratchet state.
            def _flush_ratchet():
                from meshchatx.src.backend import rns_ratchet_persist

                rns_ratchet_persist.set_io_pressure(False)
                rns_ratchet_persist.flush_pending()

            await shutdown_progress.run_step(
                progress,
                "ratchet",
                _flush_ratchet,
                timeout=2.0,
            )

            # Background services are independent, so they stop in parallel.
            async def _stop_background():
                stops = []
                for ctx in list(self.contexts.values()):
                    bh = getattr(ctx, "bot_handler", None) if ctx else None
                    if bh is not None:
                        stops.append(bh.stop_all)
                if hasattr(self, "page_node_manager"):
                    stops.append(self.page_node_manager.teardown)
                if getattr(self, "update_manager", None) is not None:
                    stops.append(self.update_manager.stop)
                if getattr(self, "_health_monitor", None) is not None:
                    stops.append(self._health_monitor.stop)
                if self._mem_diag is not None:
                    stops.append(self._mem_diag.stop)
                if stops:
                    await asyncio.gather(
                        *(asyncio.to_thread(stop) for stop in stops),
                        return_exceptions=True,
                    )

            await shutdown_progress.run_step_async(
                progress,
                "background-services",
                _stop_background,
                timeout=4.0,
            )

            # Identity contexts tear down in parallel. Each owns its own
            # LXMF router and worker threads, so they do not depend on each
            # other. Teardown runs in threads because the steps block.
            async def _teardown_contexts():
                ctxs = [c for c in contexts if c is not None]
                if ctxs:
                    await asyncio.gather(
                        *(asyncio.to_thread(c.teardown) for c in ctxs),
                        return_exceptions=True,
                    )

            await shutdown_progress.run_step_async(
                progress,
                "contexts",
                _teardown_contexts,
                timeout=6.0,
                detail=f"{len(self.contexts)} identities",
            )
            self.contexts.clear()
            self.current_context = None

            # Force close websocket clients. Closes run together so one dead
            # client cannot serialize seconds of wait behind every other one.
            async def _close_ws_clients():
                clients = list(self.websocket_clients)
                self.websocket_clients.clear()
                if clients:
                    await asyncio.gather(
                        *(
                            client.close(code=WSCloseCode.GOING_AWAY)
                            for client in clients
                        ),
                        return_exceptions=True,
                    )

            await shutdown_progress.run_step_async(
                progress,
                "websocket-clients",
                _close_ws_clients,
                timeout=3.0,
            )

            async def _stop_webtransport_sidecar():
                state = getattr(self, "webtransport_state", None)
                if state is None:
                    return
                task = state.task
                if task is not None and not task.done():
                    task.cancel()
                    with contextlib.suppress(asyncio.CancelledError, Exception):
                        await task
                state.server_available = False
                state.task = None

            await shutdown_progress.run_step_async(
                progress,
                "webtransport-sidecar",
                _stop_webtransport_sidecar,
                timeout=2.0,
            )

            # Stop Reticulum. Interface detach and the exit handler join
            # network threads, which is where a dead link stalls, so the
            # whole block gets one bounded budget.
            def _stop_reticulum():
                try:
                    RNS.Transport.detach_interfaces()
                except Exception:
                    pass
                if hasattr(self, "reticulum") and self.reticulum:
                    try:
                        self.reticulum.exit_handler()
                    except Exception:
                        pass
                try:
                    RNS.exit()
                except Exception:
                    pass

            await shutdown_progress.run_step(
                progress,
                "network",
                _stop_reticulum,
                timeout=6.0,
                detail="detaching interfaces",
            )
            progress.report("done", "backend teardown complete")
        except asyncio.CancelledError:
            progress.report("cancelled", "teardown task was cancelled")
            raise
        except BaseException as exc:
            progress.report("teardown-error", repr(exc))
            raise
        finally:
            disarm()

    def exit_app(self, code=0):
        sys.exit(code)

    def _require_identity_context_ready(self):
        """Return an HTTP 503 response when identity/DB is not ready yet."""
        if not self.current_context or not getattr(
            self.current_context,
            "running",
            False,
        ):
            return web.json_response(
                {
                    "message": "Identity context is still starting. Retry shortly.",
                    "stage": self._startup_stage,
                    "network_ready": bool(self._network_ready),
                },
                status=503,
            )
        if self.database is None or self.message_handler is None:
            return web.json_response(
                {
                    "message": "Database is still starting. Retry shortly.",
                    "stage": self._startup_stage,
                    "network_ready": bool(self._network_ready),
                },
                status=503,
            )
        if self.local_lxmf_destination is None:
            return web.json_response(
                {
                    "message": "Local LXMF destination is still starting. Retry shortly.",
                    "stage": self._startup_stage,
                    "network_ready": bool(self._network_ready),
                },
                status=503,
            )
        return None

    def _require_rns_tool_handler(self, handler, tool_name: str):
        """Return 503 when an RNS tool handler is unavailable (e.g. mid-reload)."""
        if handler is None:
            return web.json_response(
                {
                    "message": f"{tool_name} is unavailable while the RNS stack is reloading.",
                    "stage": self._startup_stage,
                    "network_ready": bool(self._network_ready),
                },
                status=503,
            )
        reticulum = getattr(handler, "reticulum", None)
        if reticulum is None and not hasattr(self, "reticulum"):
            return web.json_response(
                {
                    "message": f"{tool_name} is unavailable while the RNS stack is reloading.",
                    "stage": self._startup_stage,
                    "network_ready": bool(self._network_ready),
                },
                status=503,
            )
        return None

    def _require_outbound_http(self, feature: str) -> None:
        if self.config:
            ensure_outbound_http_allowed(self.config, feature=feature)

    def _landlock_status_dict(self) -> dict:
        return {
            "landlock_kernel_supported": landlock_kernel_supported(),
            "landlock_abi": landlock_abi_version(),
            "landlock_requested": landlock_requested(),
            "landlock_auto_enabled": landlock_auto_enabled(),
            "landlock_disabled_by_env": landlock_disabled_by_env(),
            "landlock_active": self.landlock_active,
            "appcontainer_supported": appcontainer_supported(),
            "appcontainer_requested": appcontainer_requested(),
            "appcontainer_auto_enabled": appcontainer_auto_enabled(),
            "appcontainer_disabled_by_env": appcontainer_disabled_by_env(),
            "appcontainer_active": self.appcontainer_active,
            "fs_sandbox_active": bool(self.landlock_active or self.appcontainer_active),
            "seccomp_kernel_supported": seccomp_kernel_supported(),
            "seccomp_requested": seccomp_requested(),
            "seccomp_auto_enabled": seccomp_auto_enabled(),
            "seccomp_disabled_by_env": seccomp_disabled_by_env(),
            "seccomp_active": self.seccomp_active,
        }

    @property
    def fs_sandbox_active(self) -> bool:
        return bool(self.landlock_active or self.appcontainer_active)

    def get_routes(self):
        routes = web.RouteTableDef()
        self._define_routes(routes)
        return routes

    async def meshchatx_docs_handler(self, request):
        """Serve a jailed file from the synced MeshChatX docs tree."""
        dm = self.docs_manager
        root = getattr(dm, "meshchatx_docs_dir", None) if dm else None
        if not root or not os.path.isdir(root):
            return web.json_response(
                {"error": "Documentation unavailable"},
                status=503,
            )
        filename = request.match_info.get("filename", "")
        if not filename:
            return web.json_response({"error": "Not found"}, status=404)
        try:
            resolved = resolve_under_root(
                root,
                filename,
                strict=True,
                must_be_file=True,
            )
        except PathJailError:
            return web.json_response({"error": "Not found"}, status=404)
        return web.FileResponse(resolved)

    def _define_routes(self, routes):
        from meshchatx.src.backend.http.register import register_all_routes

        (
            bad_request_middleware,
            sqlite_unavailable_middleware,
            auth_middleware,
            mime_type_middleware,
            cache_control_middleware,
            security_middleware,
            csrf_middleware,
            ip_allowlist_middleware,
            demo_mode_middleware,
        ) = register_all_routes(routes, self)

        return (
            bad_request_middleware,
            sqlite_unavailable_middleware,
            auth_middleware,
            mime_type_middleware,
            cache_control_middleware,
            security_middleware,
            csrf_middleware,
            ip_allowlist_middleware,
            demo_mode_middleware,
        )

    def _encrypted_cookie_storage(self, use_https: bool) -> EncryptedCookieStorage:
        try:
            secret_key_bytes = base64.urlsafe_b64decode(self.session_secret_key + "===")
            if len(secret_key_bytes) < 32:
                secret_key_bytes = secret_key_bytes.ljust(32, b"\0")
            elif len(secret_key_bytes) > 32:
                secret_key_bytes = secret_key_bytes[:32]
        except Exception:
            secret_key_bytes = hashlib.sha256(
                self.session_secret_key.encode("utf-8"),
            ).digest()
        return EncryptedCookieStorage(
            secret_key_bytes,
            secure=use_https,
            httponly=True,
            samesite="Lax",
        )

    def _enforce_login_access(self, request, path: str):
        if not self.database:
            return None
        ip = sys.modules["meshchatx.meshchat"]._request_client_ip(
            request,
            get_trusted_proxy_cidrs(self.storage_dir),
        )
        ua = request.headers.get("User-Agent", "") or ""
        ua_h = user_agent_hash(ua)
        id_hash = self.identity.hash.hex()
        dao = self.database.access_attempts
        trusted = dao.is_trusted(id_hash, ip, ua_h)
        now = time.time()
        if trusted:
            if (
                dao.count_login_attempts_ip_ua(
                    ip,
                    ua_h,
                    path,
                    now - WINDOW_RATE_TRUSTED_S,
                )
                >= MAX_TRUSTED_LOGIN_PER_WINDOW
            ):
                dao.insert(
                    id_hash,
                    ip,
                    ua,
                    path,
                    request.method,
                    "rate_limited",
                    "trusted_window",
                )
                return web.json_response(
                    {"error": "Too many requests. Try again later."},
                    status=429,
                )
        else:
            if (
                dao.count_login_attempts_ip(ip, path, now - WINDOW_RATE_UNTRUSTED_S)
                >= MAX_UNTRUSTED_LOGIN_PER_WINDOW
            ):
                dao.insert(
                    id_hash,
                    ip,
                    ua,
                    path,
                    request.method,
                    "rate_limited",
                    "ip_window",
                )
                return web.json_response(
                    {"error": "Too many requests. Try again later."},
                    status=429,
                )
            if (
                dao.count_lockout_failures(id_hash, ip, now - WINDOW_LOCKOUT_S)
                >= MAX_FAILED_BEFORE_LOCKOUT
            ):
                dao.insert(
                    id_hash,
                    ip,
                    ua,
                    path,
                    request.method,
                    "lockout",
                    "failures",
                )
                return web.json_response(
                    {
                        "error": "Too many failed login attempts from this address. Try again later.",
                    },
                    status=429,
                )
        return None

    def run(
        self,
        host,
        port,
        launch_browser: bool,
        enable_https: bool = True,
        extra_listen_hosts: list | None = None,
    ):
        # create route table
        routes = web.RouteTableDef()
        (
            bad_request_middleware,
            sqlite_unavailable_middleware,
            auth_middleware,
            mime_type_middleware,
            cache_control_middleware,
            security_middleware,
            csrf_middleware,
            ip_allowlist_middleware,
            demo_mode_middleware,
        ) = self._define_routes(routes)

        ssl_context = None
        use_https = enable_https
        self.listen_host = host
        self.listen_port = port
        self.use_https = use_https
        if not is_loopback_bind_host(host) and not self.auth_enabled:
            logger.warning(
                "Web UI is listening on %s:%s with authentication disabled. "
                "Anyone who can reach this address can read and send messages. "
                "Enable auth with --auth / MESHCHAT_AUTH=1, or bind to 127.0.0.1.",
                host,
                port,
            )
        if enable_https:
            custom_ssl = bool(self.ssl_cert_path and self.ssl_key_path)
            if custom_ssl:
                cert_path = os.path.abspath(self.ssl_cert_path)
                key_path = os.path.abspath(self.ssl_key_path)
            else:
                cert_dir = os.path.join(self.storage_path, "ssl")
                cert_path = os.path.join(cert_dir, "cert.pem")
                key_path = os.path.join(cert_dir, "key.pem")

            try:
                if custom_ssl:
                    if not os.path.isfile(cert_path) or not os.path.isfile(key_path):
                        msg = f"Custom SSL files not found (cert={cert_path!r}, key={key_path!r})"
                        raise FileNotFoundError(msg)
                    ssl_context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
                    ssl_context.load_cert_chain(cert_path, key_path)
                    print(
                        f"HTTPS enabled with custom certificate at {cert_path}",
                        flush=True,
                    )
                else:
                    # Tests patch this name on meshchatx.meshchat.
                    import meshchatx.meshchat as meshchat_mod

                    meshchat_mod.generate_ssl_certificate(cert_path, key_path)
                    ssl_context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
                    ssl_context.load_cert_chain(cert_path, key_path)
                    print(f"HTTPS enabled with certificate at {cert_path}", flush=True)
            except Exception as e:
                if custom_ssl:
                    print(f"Failed to load custom SSL certificate: {e}")
                else:
                    print(f"Failed to generate SSL certificate: {e}")
                print("Falling back to HTTP")
                use_https = False

        # Optional extra listeners (LAN access). Loopback stays bound unless a
        # wildcard extra already covers it. HTTPS is mandatory for extras.
        self.active_listen_hosts: list[str] = []
        self.lan_extra_hosts_blocked_reason: str | None = None
        from meshchatx.src.backend.lan_access import plan_listen_hosts

        requested_extras = [
            str(h).strip() for h in (extra_listen_hosts or []) if str(h).strip()
        ]
        listen_hosts, _granted_extras, blocked_reason = plan_listen_hosts(
            host,
            requested_extras,
            https_active=bool(use_https and ssl_context),
            config=getattr(self, "config", None),
            auth_enabled=bool(self.auth_enabled),
        )
        self.lan_extra_hosts_blocked_reason = blocked_reason
        if blocked_reason is not None:
            logger.warning(
                "Extra listen hosts %s refused: %s",
                requested_extras,
                blocked_reason,
            )

        # session secret for encrypted cookies (generate once and store in shared storage)
        session_secret_path = os.path.join(self.storage_dir, "session_secret")
        self.session_secret_key = None

        if os.path.exists(session_secret_path):
            try:
                with open(session_secret_path) as f:
                    self.session_secret_key = f.read().strip()
            except Exception as e:
                print(f"Failed to read session secret from {session_secret_path}: {e}")

        if not self.session_secret_key:
            # try to migrate from current identity config if available
            if self.config is not None:
                self.session_secret_key = self.config.auth_session_secret.get()
            if not self.session_secret_key:
                self.session_secret_key = secrets.token_urlsafe(32)

            try:
                # The secret signs/encrypts session cookies. Other local users
                # must not read it (forged cookies would bypass auth).
                fd = os.open(
                    session_secret_path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600
                )
                with os.fdopen(fd, "w") as f:
                    f.write(self.session_secret_key)
            except Exception as e:
                print(f"Failed to write session secret to {session_secret_path}: {e}")

        # Tighten a preexisting loose file left by older versions.
        try:
            os.chmod(session_secret_path, 0o600)
        except OSError:
            pass

        # ensure it's also in the current config for consistency when identity is ready
        if self.config is not None:
            self.config.auth_session_secret.set(self.session_secret_key)

        # called when web app has started
        async def on_startup(app):
            # remember main event loop
            AsyncUtils.set_main_loop(asyncio.get_running_loop())

            if not self._network_ready:
                self.start_network_setup_in_background()

            # auto launch web browser
            if launch_browser:
                try:
                    protocol = "https" if use_https else "http"
                    webbrowser.open(f"{protocol}://127.0.0.1:{port}")
                except Exception:
                    print("failed to launch web browser")

            # start memory diagnostics periodic snapshot task
            if self._mem_diag and self._mem_diag.enabled:
                self._mem_diag_task = asyncio.create_task(
                    self._memory_diag_snapshot_loop()
                )

            try:
                from meshchatx.src.backend.webtransport_sidecar import (
                    try_start_webtransport_sidecar,
                )

                await try_start_webtransport_sidecar(self)
            except Exception:
                print("webtransport sidecar startup failed (non-fatal)")

            um = getattr(self, "update_manager", None)
            if um is not None:
                try:
                    um.start()
                except Exception:
                    pass

        # create and run web app
        app = web.Application(
            client_max_size=1024 * 1024 * 256,
        )  # allow large message exports with embedded attachments

        # setup session storage
        # aiohttp_session.setup must be called before other middlewares that use sessions
        setup_session(
            app,
            self._encrypted_cookie_storage(use_https),
        )

        # add other middlewares
        app.middlewares.extend(
            cast(
                list[Middleware],
                [
                    bad_request_middleware,
                    sqlite_unavailable_middleware,
                    auth_middleware,
                    mime_type_middleware,
                    cache_control_middleware,
                    security_middleware,
                    csrf_middleware,
                    ip_allowlist_middleware,
                    demo_mode_middleware,
                ],
            ),
        )

        app.add_routes(routes)

        async def robots_txt_handler(_request):
            return web.Response(
                text="User-agent: *\nDisallow: /\n",
                content_type="text/plain; charset=utf-8",
            )

        app.router.add_get("/robots.txt", robots_txt_handler)

        # serve anything else from public folder
        # we use add_static here as it's more robust for serving directories
        public_dir = self.get_public_path()

        # Serve Reticulum docs from user-uploaded storage with a fallback to the
        # bundled offline copy shipped under <public>/reticulum-docs-bundled/current.
        # No remote network fallback exists, so users supply replacements via upload.
        async def reticulum_docs_handler(request):
            dm = self.docs_manager
            if dm is None:
                return web.json_response(
                    {"error": "Documentation unavailable"},
                    status=503,
                )
            path = request.match_info.get("filename", "manual/index.html")
            if not path:
                path = "manual/index.html"
            if path.endswith("/"):
                path += "index.html"

            resolved = dm.find_docs_file(path)
            if resolved is None:
                return web.json_response(
                    {"error": "Documentation not found"},
                    status=404,
                )
            return web.FileResponse(resolved)

        app.router.add_get("/reticulum-docs/{filename:.*}", reticulum_docs_handler)

        # Serve synced MeshChatX docs assets (markdown + images/clips) from
        # per-identity storage. Resolved lazily: the docs manager only exists
        # once an identity context starts, so add_static cannot be wired here.
        app.router.add_get(
            "/meshchatx-docs/{filename:.*}",
            self.meshchatx_docs_handler,
        )

        mimetypes.add_type("application/wasm", ".wasm")
        if os.path.exists(public_dir):
            app.router.add_static("/", public_dir, name="static")
        else:
            print(f"Warning: Static files directory not found at {public_dir}")

        app.on_shutdown.append(
            self.shutdown,
        )  # need to force close websockets and stop reticulum now
        app.on_startup.append(on_startup)

        protocol = "https" if use_https else "http"
        print(f"Starting web server on {protocol}://{host}:{port}", flush=True)

        # Start memory diagnostics if enabled
        if self._memory_diag_enabled:
            from meshchatx.src.backend.diagnostics import MemoryDiagnostics

            self._mem_diag = MemoryDiagnostics()
            self._mem_diag.start()
            print(
                "[mem_diag] Memory diagnostics enabled. "
                "see /api/v1/diagnostics/memory for reports",
            )

        self.active_listen_hosts = (
            list(listen_hosts) if isinstance(listen_hosts, list) else [host]
        )

        if use_https and ssl_context:
            web.run_app(app, host=listen_hosts, port=port, ssl_context=ssl_context)
        else:
            web.run_app(app, host=listen_hosts, port=port)
