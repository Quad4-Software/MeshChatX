# SPDX-License-Identifier: 0BSD
"""HTTP routes: LAN access settings for the web UI."""

from __future__ import annotations

from aiohttp import web

from meshchatx.src.backend.app_security_settings import get_web_ui_ip_allowlist
from meshchatx.src.backend.constants import API_V1_PREFIX
from meshchatx.src.backend.http.errors import (
    http_bad_request,
    http_error_from_exception,
    http_payload_too_large,
)
from meshchatx.src.backend.http.uploads import (
    PayloadTooLargeError,
    read_json_limited,
)
from meshchatx.src.backend.lan_access import (
    auth_gate_ok,
    bind_is_device_address,
    candidate_lan_addresses,
    cert_fingerprint_sha256,
    is_valid_bind_value,
    lan_private_default_active,
    load_lan_access,
    save_lan_access,
)


def _lan_status_payload(app) -> dict:
    storage_dir = app.storage_dir
    settings = load_lan_access(storage_dir)
    enabled = bool(settings.get("enabled"))
    bind = str(settings.get("bind") or "all")
    port = app.listen_port
    https = bool(getattr(app, "use_https", False))
    active = list(getattr(app, "active_listen_hosts", None) or [])
    candidates = candidate_lan_addresses()
    addresses = [c["address"] for c in candidates]

    urls = []
    if enabled:
        scheme = "https" if https else "http"
        if bind == "all":
            for c in candidates:
                host = c["address"]
                if ":" in host:
                    host = f"[{host}]"
                urls.append(f"{scheme}://{host}:{port}")
        elif bind in addresses:
            host = f"[{bind}]" if ":" in bind else bind
            urls.append(f"{scheme}://{host}:{port}")

    active_non_loopback = [
        h for h in active if h not in ("127.0.0.1", "::1", "localhost")
    ]
    extras_active = bool(active_non_loopback)
    restart_required = False
    if enabled and not extras_active:
        restart_required = True
    if not enabled and extras_active:
        restart_required = True

    user_allowlist = get_web_ui_ip_allowlist(storage_dir)
    return {
        "enabled": enabled,
        "bind": bind,
        "port": port,
        "https": https,
        "auth_ok": auth_gate_ok(app),
        "restart_required": restart_required,
        "active": extras_active,
        "active_listeners": active,
        "blocked_reason": getattr(app, "lan_extra_hosts_blocked_reason", None),
        "candidates": candidates,
        "urls": urls,
        "cert_fingerprint_sha256": cert_fingerprint_sha256(storage_dir),
        "private_range_default_active": lan_private_default_active(
            storage_dir,
            user_allowlist,
        ),
        "user_allowlist_configured": bool((user_allowlist or "").strip()),
    }


def register_lan_access_routes(routes, app):

    @routes.get(API_V1_PREFIX + "/lan-access/status")
    async def lan_access_status(request):
        return web.json_response(_lan_status_payload(app))

    @routes.put(API_V1_PREFIX + "/lan-access")
    async def lan_access_update(request):
        try:
            data = await read_json_limited(request)
        except PayloadTooLargeError:
            return http_payload_too_large()
        except Exception:
            return http_bad_request("Invalid JSON body")

        enabled = data.get("enabled")
        bind = data.get("bind", "all")
        if not isinstance(enabled, bool):
            return http_bad_request("enabled must be a boolean")
        if not isinstance(bind, str) or not bind.strip():
            return http_bad_request("bind must be a non-empty string")
        bind = bind.strip()
        if not is_valid_bind_value(bind):
            return http_bad_request("bind must be 'all' or a valid IP address")

        if enabled and not auth_gate_ok(app):
            return web.json_response(
                {
                    "error": "LAN access requires authentication with a password. Set a password and enable auth first.",
                    "code": "lan_auth_required",
                },
                status=400,
            )

        candidates = candidate_lan_addresses()
        addresses = [c["address"] for c in candidates]
        if enabled and not bind_is_device_address(bind, addresses):
            return http_bad_request(
                "bind must be 'all' or one of this device's current addresses",
                code="lan_bind_invalid",
            )

        try:
            save_lan_access(app.storage_dir, enabled=enabled, bind=bind)
        except Exception as exc:
            return http_error_from_exception(exc)

        payload = _lan_status_payload(app)
        payload["restart_required"] = True
        payload["message"] = "Restart the app to apply LAN access changes."
        return web.json_response(payload)
