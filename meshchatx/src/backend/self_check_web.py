# SPDX-License-Identifier: 0BSD

from __future__ import annotations

import contextlib
from collections.abc import Callable
from typing import Any

from meshchatx.src.backend.self_check_common import _status


def _ensure_app_session_secret(app: Any) -> None:
    if getattr(app, "session_secret_key", None):
        return
    secret = None
    try:
        if app.config is not None:
            secret = app.config.auth_session_secret.get()
    except Exception:
        secret = None
    if not secret:
        import secrets

        secret = secrets.token_urlsafe(32)
        with contextlib.suppress(Exception):
            if app.config is not None:
                app.config.auth_session_secret.set(secret)
    app.session_secret_key = secret


def _ensure_awaitable_method(app: Any, name: str) -> None:
    """Ensure app.name is awaitable (unit tests often patch with sync MagicMock)."""
    import asyncio

    method = getattr(app, name, None)
    if method is None:
        return
    try:
        result = method()
    except TypeError:
        return
    except Exception:
        return
    if asyncio.iscoroutine(result):
        result.close()
        return

    async def _noop(*_args, **_kwargs):
        return None

    try:
        object.__setattr__(app, name, _noop)
    except Exception:
        setattr(app, name, _noop)


async def _build_probe_aio_app(app: Any):
    import asyncio

    from aiohttp import web
    from aiohttp_session import setup as setup_session

    _ensure_app_session_secret(app)
    _ensure_awaitable_method(app, "send_config_to_websocket_clients")
    broadcast = getattr(app, "websocket_broadcast", None)
    if callable(broadcast):
        try:
            maybe = broadcast("{}")
            if asyncio.iscoroutine(maybe):
                maybe.close()
            else:

                async def _broadcast(_data):
                    return None

                try:
                    object.__setattr__(app, "websocket_broadcast", _broadcast)
                except Exception:
                    app.websocket_broadcast = _broadcast
        except Exception:
            pass
    routes = web.RouteTableDef()
    aio_app = web.Application(middlewares=list(app._define_routes(routes)))
    setup_session(aio_app, app._encrypted_cookie_storage(use_https=False))
    aio_app.add_routes(routes)
    return aio_app


_WEB_PROBE_KEYS = (
    "http_status_good",
    "http_app_info_good",
    "http_config_good",
    "http_db_health_good",
    "http_auth_csrf_good",
    "http_bots_status_good",
    "http_security_good",
    "http_interfaces_good",
    "http_reticulum_instance_good",
    "http_identities_good",
    "http_favourites_good",
    "http_telephone_good",
    "http_plugins_good",
    "http_plugins_trust_good",
    "http_sideband_plugins_good",
    "http_sideband_config_good",
    "http_rrc_hubs_good",
    "http_rrc_servers_good",
    "websocket_good",
    "websocket_rns_link_good",
)


def check_plugins_runtime(app: Any) -> dict[str, str]:
    """Verify plugin manager is wired and bundled example is available when enabled."""
    manager = getattr(app, "plugin_manager", None)
    if manager is None:
        return _status(False, "plugin_manager is not initialized")
    try:
        plugins = manager.list_plugins()
    except Exception as exc:
        return _status(False, f"list_plugins failed: {exc}")
    if not isinstance(plugins, list):
        return _status(False, "list_plugins did not return a list")
    plugins_enabled = bool(getattr(app, "plugins_enabled", True))
    if not plugins_enabled:
        return _status(True)
    bundled_id = "com.meshchatx.mcx-hello"
    if any(isinstance(item, dict) and item.get("id") == bundled_id for item in plugins):
        return _status(True)
    try:
        manager.install_bundled_examples()
        plugins = manager.list_plugins()
    except Exception as exc:
        return _status(False, f"install_bundled_examples failed: {exc}")
    if any(isinstance(item, dict) and item.get("id") == bundled_id for item in plugins):
        return _status(True)
    return _status(False, f"bundled plugin {bundled_id} missing after install")


async def _probe_rns_link_api(ws: Any, *, timeout: float = 10.0) -> dict[str, str]:
    """Exercise generic rns.link.* handlers without requiring a live mesh peer."""
    import asyncio
    import json

    from aiohttp import WSMsgType

    request_id = "self-check-rns-link"
    try:
        await ws.send_str(
            json.dumps(
                {
                    "type": "rns.link.close",
                    "destination_hash": "aa" * 16,
                    "aspect": "meshchatx.selfcheck",
                    "request_id": request_id,
                },
            ),
        )
        deadline = asyncio.get_running_loop().time() + timeout
        while True:
            remaining = deadline - asyncio.get_running_loop().time()
            if remaining <= 0:
                return _status(False, "rns.link.close reply timed out")
            msg = await asyncio.wait_for(ws.receive(), timeout=remaining)
            if msg.type != WSMsgType.TEXT:
                continue
            try:
                payload = json.loads(msg.data)
            except Exception:
                continue
            if not isinstance(payload, dict):
                continue
            if payload.get("type") != "rns.link.close":
                continue
            if payload.get("request_id") != request_id:
                continue
            status = payload.get("status")
            if status not in ("success", "failure"):
                return _status(False, f"unexpected status={status!r}")
            # No cached link is expected in self-check, so failure is the normal path.
            if status == "failure" and payload.get("failure_reason") not in (
                None,
                "no_active_link",
            ):
                return _status(
                    False,
                    f"unexpected failure_reason={payload.get('failure_reason')!r}",
                )
            return _status(True)
    except TimeoutError:
        return _status(False, "rns.link.close reply timed out")
    except Exception as exc:
        return _status(False, str(exc))


async def _probe_json_get(
    client: Any,
    path: str,
    *,
    require_keys: tuple[str, ...] = (),
    require_nested: tuple[tuple[str, type], ...] = (),
    validate: Callable[[dict[str, Any]], str | None] | None = None,
    timeout: float = 15.0,
) -> dict[str, str]:
    import asyncio

    async def _once() -> dict[str, str]:
        resp = await client.get(path)
        body = await resp.json()
        if resp.status != 200 or not isinstance(body, dict):
            return _status(False, f"{path} status={resp.status}")
        for key in require_keys:
            if key not in body:
                return _status(False, f"{path} missing key {key!r}")
        for key, expected_type in require_nested:
            value = body.get(key)
            if not isinstance(value, expected_type):
                return _status(
                    False,
                    f"{path} key {key!r} type={type(value).__name__}",
                )
        if validate is not None:
            reason = validate(body)
            if reason:
                return _status(False, reason)
        return _status(True)

    try:
        return await asyncio.wait_for(_once(), timeout=timeout)
    except TimeoutError:
        return _status(False, f"{path} timed out after {timeout:.0f}s")
    except Exception as exc:
        return _status(False, f"{path}: {exc}")


async def _run_web_api_probes(app: Any) -> dict[str, dict[str, str]]:
    """Hit critical HTTP + WebSocket endpoints on an ephemeral TestServer."""
    import asyncio
    import json

    from aiohttp import WSMsgType
    from aiohttp.test_utils import TestClient, TestServer

    results: dict[str, dict[str, str]] = {
        key: _status(False, "not run") for key in _WEB_PROBE_KEYS
    }

    try:
        aio_app = await _build_probe_aio_app(app)
    except Exception as exc:
        failed = _status(False, f"Failed to build probe app: {exc}")
        return dict.fromkeys(results, failed)

    try:
        async with TestClient(TestServer(aio_app)) as client:
            results["http_status_good"] = await _probe_json_get(
                client,
                "/api/v1/status",
                require_keys=("status",),
                validate=lambda body: (
                    None if body.get("status") == "ok" else f"status body={body!r}"
                ),
            )
            results["http_app_info_good"] = await _probe_json_get(
                client,
                "/api/v1/app/info",
                require_nested=(("app_info", dict),),
                validate=lambda body: (
                    None
                    if body.get("app_info", {}).get("version")
                    and isinstance(
                        body.get("app_info", {}).get("appcontainer_supported"),
                        bool,
                    )
                    and isinstance(
                        body.get("app_info", {}).get("landlock_active"),
                        bool,
                    )
                    and isinstance(
                        body.get("app_info", {}).get("fs_sandbox_active"),
                        bool,
                    )
                    and isinstance(body.get("app_info", {}).get("seccomp_active"), bool)
                    else "app_info missing version or FS sandbox status fields"
                ),
            )
            results["http_config_good"] = await _probe_json_get(
                client,
                "/api/v1/config",
                require_nested=(("config", dict),),
            )
            results["http_db_health_good"] = await _probe_json_get(
                client,
                "/api/v1/database/health",
                require_nested=(("database", dict),),
            )

            try:
                resp = await asyncio.wait_for(
                    client.get("/api/v1/auth/csrf"),
                    timeout=15,
                )
                body = await resp.json()
                token = body.get("csrf_token") if isinstance(body, dict) else None
                if resp.status != 200 or not token:
                    results["http_auth_csrf_good"] = _status(
                        False,
                        f"csrf status={resp.status}",
                    )
                else:
                    auth_resp = await asyncio.wait_for(
                        client.get("/api/v1/auth/status"),
                        timeout=15,
                    )
                    auth_body = await auth_resp.json()
                    if auth_resp.status != 200 or "auth_enabled" not in auth_body:
                        results["http_auth_csrf_good"] = _status(
                            False,
                            f"auth/status status={auth_resp.status}",
                        )
                    else:
                        results["http_auth_csrf_good"] = _status(True)
            except TimeoutError:
                results["http_auth_csrf_good"] = _status(False, "auth csrf timed out")
            except Exception as exc:
                results["http_auth_csrf_good"] = _status(False, str(exc))

            results["http_bots_status_good"] = await _probe_json_get(
                client,
                "/api/v1/bots/status",
                require_keys=("status", "templates"),
            )
            results["http_security_good"] = await _probe_json_get(
                client,
                "/api/v1/server/security",
                require_keys=(
                    "listen_host",
                    "listen_port",
                    "auth_enabled",
                    "landlock_kernel_supported",
                    "landlock_requested",
                    "landlock_auto_enabled",
                    "landlock_disabled_by_env",
                    "landlock_active",
                    "appcontainer_supported",
                    "appcontainer_requested",
                    "appcontainer_auto_enabled",
                    "appcontainer_disabled_by_env",
                    "appcontainer_active",
                    "fs_sandbox_active",
                    "seccomp_kernel_supported",
                    "seccomp_requested",
                    "seccomp_auto_enabled",
                    "seccomp_disabled_by_env",
                    "seccomp_active",
                ),
            )
            results["http_interfaces_good"] = await _probe_json_get(
                client,
                "/api/v1/reticulum/interfaces",
                require_nested=(("interfaces", dict),),
            )
            results["http_reticulum_instance_good"] = await _probe_json_get(
                client,
                "/api/v1/reticulum/instance",
                require_nested=(("instance", dict),),
                validate=lambda body: (
                    None
                    if isinstance(body.get("instance"), dict)
                    and "share_instance" in body["instance"]
                    and "local_hops_delta" in body["instance"]
                    else "instance missing share_instance/local_hops_delta"
                ),
            )
            results["http_identities_good"] = await _probe_json_get(
                client,
                "/api/v1/identities",
                require_nested=(("identities", list),),
            )
            results["http_favourites_good"] = await _probe_json_get(
                client,
                "/api/v1/favourites",
                require_nested=(("favourites", list),),
            )
            results["http_telephone_good"] = await _probe_json_get(
                client,
                "/api/v1/telephone/status",
                require_keys=("enabled",),
            )
            results["http_plugins_good"] = await _probe_json_get(
                client,
                "/api/v1/plugins",
                require_keys=("plugins_enabled",),
                require_nested=(("plugins", list),),
            )
            results["http_plugins_trust_good"] = await _probe_json_get(
                client,
                "/api/v1/plugins/trusted-publishers",
                require_keys=("tampered",),
                require_nested=(("publishers", list),),
            )
            results["http_sideband_plugins_good"] = await _probe_json_get(
                client,
                "/api/v1/sideband-plugins",
                require_nested=(("config", dict), ("plugins", list)),
            )
            results["http_sideband_config_good"] = await _probe_json_get(
                client,
                "/api/v1/sideband-plugins/config",
                require_keys=(
                    "service_plugins_enabled",
                    "command_plugins_enabled",
                ),
            )
            results["http_rrc_hubs_good"] = await _probe_json_get(
                client,
                "/api/v1/rrc/hubs",
                require_nested=(("hubs", list),),
            )
            results["http_rrc_servers_good"] = await _probe_json_get(
                client,
                "/api/v1/rrc/servers",
                require_nested=(("hubs", list),),
            )

            try:
                ws = await asyncio.wait_for(client.ws_connect("/ws"), timeout=15)
                try:
                    try:
                        msg = await asyncio.wait_for(ws.receive(), timeout=5)
                    except TimeoutError:
                        if ws.closed:
                            results["websocket_good"] = _status(
                                False,
                                "ws closed without first message",
                            )
                        else:
                            # Connection works, and first push may be absent under test doubles.
                            results["websocket_good"] = _status(True)
                    else:
                        if msg.type not in (WSMsgType.TEXT, WSMsgType.BINARY):
                            results["websocket_good"] = _status(
                                False,
                                f"unexpected ws message type={int(msg.type)} ({msg.type.name})",
                            )
                        elif msg.type == WSMsgType.TEXT:
                            try:
                                payload = json.loads(msg.data)
                                ok = isinstance(payload, dict)
                            except Exception:
                                ok = False
                            results["websocket_good"] = _status(
                                ok,
                                "" if ok else "first ws message was not JSON object",
                            )
                        else:
                            results["websocket_good"] = _status(True)

                    if results["websocket_good"]["status"] == "ok":
                        results["websocket_rns_link_good"] = await _probe_rns_link_api(
                            ws,
                        )
                    else:
                        results["websocket_rns_link_good"] = _status(
                            False,
                            "skipped: websocket_good failed",
                        )
                finally:
                    await ws.close()
            except Exception as exc:
                results["websocket_good"] = _status(False, str(exc))
                results["websocket_rns_link_good"] = _status(False, str(exc))
    except Exception as exc:
        failed = _status(False, f"Web probe client failed: {exc}")
        for key in results:
            if results[key]["status"] != "ok":
                results[key] = failed

    return results


def check_web_stack(app: Any) -> dict[str, dict[str, str]]:
    """Run HTTP/WebSocket probes against an ephemeral aiohttp TestServer."""
    import asyncio

    try:
        try:
            asyncio.get_running_loop()
        except RuntimeError:
            return asyncio.run(_run_web_api_probes(app))

        # Already inside an event loop (e.g. aiohttp request handler).
        import concurrent.futures

        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            return pool.submit(lambda: asyncio.run(_run_web_api_probes(app))).result(
                timeout=90,
            )
    except Exception as exc:
        failed = _status(False, f"Web stack check failed: {exc}")
        return dict.fromkeys(_WEB_PROBE_KEYS, failed)
