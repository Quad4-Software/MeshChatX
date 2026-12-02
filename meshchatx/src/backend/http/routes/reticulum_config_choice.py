# SPDX-License-Identifier: 0BSD

"""HTTP routes: first-run Reticulum config choice."""

from __future__ import annotations

from aiohttp import web

from meshchatx.src.backend.constants import API_V1_PREFIX
from meshchatx.src.backend.http.errors import http_bad_request, http_payload_too_large
from meshchatx.src.backend.http.uploads import PayloadTooLargeError, read_json_limited


def register_reticulum_config_choice_routes(routes, app):
    @routes.get(API_V1_PREFIX + "/reticulum/config-choice")
    async def reticulum_config_choice_get(request):
        return web.json_response(app.reticulum_config_choice_state())

    @routes.post(API_V1_PREFIX + "/reticulum/config-choice")
    async def reticulum_config_choice_post(request):
        try:
            data = await read_json_limited(request)
        except PayloadTooLargeError:
            return http_payload_too_large()
        except Exception:
            return http_bad_request("invalid request body")
        if not isinstance(data, dict):
            return http_bad_request("Expected a JSON object")
        mode = data.get("mode")
        try:
            resolved = app.apply_reticulum_config_choice(mode)
        except ValueError as exc:
            return http_bad_request(str(exc))
        return web.json_response(
            {
                "message": "Reticulum config choice applied",
                "path": resolved,
                "status": app._startup_status_payload(),
            },
        )
