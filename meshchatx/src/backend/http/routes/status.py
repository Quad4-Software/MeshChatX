# SPDX-License-Identifier: 0BSD
"""HTTP routes: status."""

from __future__ import annotations

import asyncio
import contextlib
import traceback

from aiohttp import web

from meshchatx.src.backend.app_security_settings import get_trusted_proxy_cidrs
from meshchatx.src.backend.constants import API_V1_PREFIX
from meshchatx.src.backend.http.errors import (
    http_bad_request,
    http_error_from_exception,
    http_forbidden,
    http_payload_too_large,
    http_unavailable,
)
from meshchatx.src.backend.http.uploads import (
    PayloadTooLargeError,
    read_json_limited,
)
from meshchatx.src.backend.lan_access import client_ip_is_loopback
from meshchatx.src.backend.meshchat_utils import json_bool
from meshchatx.src.path_utils import request_client_ip


def register_status_routes(routes, app):

    @routes.get(API_V1_PREFIX + "/status")
    async def status(request):
        return web.json_response(app._startup_status_payload())

    @routes.post(API_V1_PREFIX + "/reticulum/recover")
    async def reticulum_recover(request):
        """Disable risky interfaces and retry network setup without wiping data."""
        storage_dir = getattr(app, "storage_dir", None)
        trusted_proxy_cidrs = (
            get_trusted_proxy_cidrs(storage_dir)
            if isinstance(storage_dir, str)
            else None
        )
        client_ip = request_client_ip(request, trusted_proxy_cidrs)
        if not client_ip_is_loopback(client_ip):
            return http_forbidden("Reticulum recovery requires local access")
        if app._network_ready and app.current_context and app.current_context.running:
            return web.json_response(
                {
                    "message": "Network stack is already running",
                    "status": app._startup_status_payload(),
                },
            )

        identity = app._pending_identity or app.identity
        if identity is None:
            return http_bad_request("No identity available for recovery")

        # A background setup thread may still be mid-run. Recovering now
        # would run setup_identity twice and corrupt the context state.
        setup_thread = getattr(app, "_network_setup_thread", None)
        if setup_thread is not None and setup_thread.is_alive():
            return http_unavailable(
                "Network setup already in progress, retry shortly",
                status=app._startup_status_payload(),
            )

        config_path = app._reticulum_config_file_path()
        try:
            data = await read_json_limited(request)
        except PayloadTooLargeError:
            return http_payload_too_large()
        except Exception:
            data = {}
        if not isinstance(data, dict):
            data = {}

        disable_all = json_bool(data.get("disable_all_interfaces"))
        named = data.get("disable_interfaces")

        def _apply_recovery_steps() -> list[str]:
            """Config-file recovery edits; runs off the event loop."""
            steps: list[str] = []
            if isinstance(named, list) and named:
                from meshchatx.src.backend.rns_startup_recovery import (
                    disable_named_interfaces_in_config,
                )

                disabled = disable_named_interfaces_in_config(
                    config_path,
                    [str(n) for n in named],
                )
                steps.extend(disabled)
            elif disable_all:
                from meshchatx.src.backend.rns_startup_recovery import (
                    disable_named_interfaces_in_config,
                    list_enabled_interface_names,
                )

                names = list_enabled_interface_names(config_path)
                disabled = disable_named_interfaces_in_config(config_path, names)
                steps.extend(disabled)
            else:
                from meshchatx.src.backend.rns_startup_recovery import (
                    apply_startup_recovery_step,
                )

                for attempt in range(4):
                    disabled = apply_startup_recovery_step(
                        config_path,
                        app._startup_error or "manual recover",
                        attempt=attempt,
                    )
                    steps.extend(disabled)
                    if disabled:
                        break
            return steps

        async def _recover() -> list[str]:
            actions = await asyncio.to_thread(_apply_recovery_steps)
            app._rns_recovery_actions = actions
            app._startup_error = None
            app._startup_stage = "starting"
            app._network_degraded = False
            app._ui_ready = True
            app._network_ready = False
            app._reticulum_secondary_started = False
            if hasattr(app, "reticulum"):
                with contextlib.suppress(Exception):
                    delattr(app, "reticulum")

            # setup_identity rebuilds the whole identity context and RNS
            # stack; it is heavy synchronous work, so keep it off the loop.
            await asyncio.to_thread(app.setup_identity, identity)
            app._mark_network_ready()
            app._finish_deferred_startup_services()
            return actions

        # Serialize against reload_reticulum/hotswap_identity: recovery
        # tears down and rebuilds the same Reticulum stack, so it must not
        # interleave with an in-flight lifecycle operation.
        lifecycle_lock = getattr(app, "_reticulum_reload_lock", None)
        try:
            if lifecycle_lock is None:
                actions = await _recover()
            else:
                async with lifecycle_lock:
                    actions = await _recover()
            return web.json_response(
                {
                    "message": "Network stack recovered",
                    "disabled_interfaces": actions,
                    "status": app._startup_status_payload(),
                },
            )
        except Exception as exc:
            traceback.print_exc()
            app._mark_network_degraded(str(exc))
            return http_error_from_exception(
                exc,
                fallback_status=503,
                extra={
                    "disabled_interfaces": getattr(app, "_rns_recovery_actions", []),
                    "status": app._startup_status_payload(),
                },
            )

    @routes.get(API_V1_PREFIX + "/self-test")
    async def self_test(request):
        import asyncio

        # run_self_test is a long synchronous routine. Running it inline
        # would freeze the event loop (and starve every client and the
        # probe server's broadcast forwarding) for the whole check.
        results = await asyncio.get_running_loop().run_in_executor(
            None, app.run_self_test
        )
        return web.json_response(results)
