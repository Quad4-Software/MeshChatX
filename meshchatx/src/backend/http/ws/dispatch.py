# SPDX-License-Identifier: 0BSD
"""WebSocket inbound dispatch extracted from ReticulumMeshChat."""

from __future__ import annotations

import json
import logging

from meshchatx.src.backend.constants import (
    WS_RUNTIME_CONTROL_TYPES,
    WsInboundType,
)
from meshchatx.src.backend.demo_mode import demo_mode_blocks_ws_type
from meshchatx.src.backend.http.ws.handlers_core import HANDLERS as _CORE_HANDLERS
from meshchatx.src.backend.http.ws.handlers_lxmf import HANDLERS as _LXMF_HANDLERS
from meshchatx.src.backend.http.ws.handlers_nomad import HANDLERS as _NOMAD_HANDLERS
from meshchatx.src.backend.http.ws.handlers_rns_link import (
    HANDLERS as _RNS_LINK_HANDLERS,
)
from meshchatx.src.backend.websocket_config_guard import (
    websocket_type_requires_auth,
)
from meshchatx.src.backend.websocket_runtime import (
    apply_subscribe,
    send_ws_error,
    touch_client_activity,
    validate_ws_envelope,
)

logger = logging.getLogger(__name__)

WS_HANDLERS = {}
WS_HANDLERS.update(_CORE_HANDLERS)
WS_HANDLERS.update(_NOMAD_HANDLERS)
WS_HANDLERS.update(_LXMF_HANDLERS)
WS_HANDLERS.update(_RNS_LINK_HANDLERS)

_KNOWN_TYPES = frozenset(WS_HANDLERS.keys()) | WS_RUNTIME_CONTROL_TYPES


async def _handle_runtime_control(app, client, data, msg_type: str) -> bool:
    """Handle subscribe / caps / sync. Returns True if handled."""
    if msg_type == WsInboundType.WS_SUBSCRIBE:
        changed = apply_subscribe(client, data.get("topics"), subscribe=True)
        await client.send_str(
            json.dumps(
                {
                    "type": WsInboundType.WS_SUBSCRIBE,
                    "status": "success",
                    "topics": sorted(
                        getattr(client, "_meshchatx_ws_topics", []) or [],
                    ),
                    "changed": changed,
                    "request_id": data.get("request_id"),
                },
            ),
        )
        return True
    if msg_type == WsInboundType.WS_UNSUBSCRIBE:
        changed = apply_subscribe(client, data.get("topics"), subscribe=False)
        await client.send_str(
            json.dumps(
                {
                    "type": WsInboundType.WS_UNSUBSCRIBE,
                    "status": "success",
                    "topics": sorted(
                        getattr(client, "_meshchatx_ws_topics", []) or [],
                    ),
                    "changed": changed,
                    "request_id": data.get("request_id"),
                },
            ),
        )
        return True
    if msg_type == WsInboundType.SYNC_SUBSCRIBE:
        since = data.get("since_seq")
        seq_state = getattr(app, "ws_seq_state", None)
        if since is None:
            since = 0
        try:
            if isinstance(since, bool):
                raise TypeError("bool is not a valid since_seq")
            since = int(since)
        except (TypeError, ValueError):
            await send_ws_error(
                client,
                message="Invalid since_seq",
                code="invalid_since_seq",
                request_id=data.get("request_id"),
            )
            return True
        if seq_state is None:
            hint = {"status": "ok", "resync": False}
        else:
            hint = seq_state.gap_hint(since)
        await client.send_str(
            json.dumps(
                {
                    "type": WsInboundType.SYNC_SUBSCRIBE,
                    "request_id": data.get("request_id"),
                    **hint,
                },
            ),
        )
        return True
    if msg_type == WsInboundType.WS_CAPS:
        if data.get("binary_rns_link") is True:
            client._meshchatx_binary_rns_link = True
        await client.send_str(
            json.dumps(
                {
                    "type": WsInboundType.WS_CAPS,
                    "status": "success",
                    "binary_rns_link": bool(
                        getattr(client, "_meshchatx_binary_rns_link", False),
                    ),
                    "request_id": data.get("request_id"),
                },
            ),
        )
        return True
    return False


async def dispatch_websocket_data(app, client, data):
    touch_client_activity(client)

    msg_type, envelope_err = validate_ws_envelope(data, _KNOWN_TYPES)
    if envelope_err:
        await send_ws_error(
            client,
            message="Invalid message",
            code=envelope_err,
            request_id=data.get("request_id") if isinstance(data, dict) else None,
        )
        return
    if not msg_type:
        return

    if await _handle_runtime_control(app, client, data, msg_type):
        return

    if demo_mode_blocks_ws_type(app, msg_type):
        logger.warning("Rejected WebSocket mutator in demo mode: %s", msg_type)
        await send_ws_error(
            client,
            message="Demo mode is read-only",
            code="demo_readonly",
            request_id=data.get("request_id") if isinstance(data, dict) else None,
        )
        return

    if websocket_type_requires_auth(msg_type):
        if not await app._websocket_session_authorized(client):
            logger.warning("Rejected unauthorized WebSocket mutator: %s", msg_type)
            await send_ws_error(
                client,
                message="Authentication required",
                code="auth_required",
                request_id=data.get("request_id") if isinstance(data, dict) else None,
            )
            return

    handler = WS_HANDLERS.get(msg_type)
    if handler is None:
        await send_ws_error(
            client,
            message="Unhandled message type",
            code="unhandled_type",
            request_id=data.get("request_id") if isinstance(data, dict) else None,
        )
        return
    try:
        await handler(app, client, data)
    except Exception:
        logger.exception("WebSocket handler failed for %s", msg_type)
        await send_ws_error(
            client,
            message="Handler failed",
            code="handler_failed",
            request_id=data.get("request_id") if isinstance(data, dict) else None,
        )
