# SPDX-License-Identifier: 0BSD
"""HTTP routes: lxmf."""

from __future__ import annotations

import asyncio
import base64
import binascii
import contextlib
import json
import logging
import os
import threading
import time
from datetime import UTC, datetime

import RNS
from aiohttp import web

from meshchatx.src.backend import reticulum_pathfinding
from meshchatx.src.backend.async_utils import AsyncUtils
from meshchatx.src.backend.constants import API_V1_PREFIX
from meshchatx.src.backend.database.sqlite_errors import sqlite_error_is_retryable
from meshchatx.src.backend.http.db_availability import (
    http_for_database_exception,
    require_database,
)
from meshchatx.src.backend.http.errors import (
    http_bad_request,
    http_error,
    http_error_from_exception,
    http_not_found,
    http_payload_too_large,
    http_rate_limited,
    http_unavailable,
    parse_int_param,
)
from meshchatx.src.backend.http.uploads import (
    UPLOAD_LIMITS,
    PayloadTooLargeError,
    read_json_limited,
)
from meshchatx.src.backend.lxmf_message_fields import (
    LxmfAudioField,
    LxmfFileAttachment,
    LxmfFileAttachmentsField,
    LxmfImageField,
)
from meshchatx.src.backend.lxmf_sieve import (
    normalize_lxmf_sieve_filters,
    parse_lxmf_sieve_filters_json,
)
from meshchatx.src.backend.lxmf_utils import (
    compute_lxmf_conversation_unread_from_latest_row,
    convert_db_lxmf_message_to_dict,
    convert_lxmf_message_to_dict,
    lxmf_row_arrival_timestamp,
    lxmf_sidebar_preview_for_conversation_latest_row,
)
from meshchatx.src.backend.meshchat_utils import (
    cancel_inbound_deliveries,
    convert_propagation_node_state_to_string,
    list_inbound_deliveries,
    message_fields_have_attachments,
    parse_bool_query_param,
    parse_lxmf_display_name,
    parse_lxmf_propagation_node_app_data,
    parse_nomadnetwork_node_display_name,
)
from meshchatx.src.backend.sticker_utils import detect_image_format_from_magic
from meshchatx.src.backend.telemetry_utils import Telemeter

logger = logging.getLogger(__name__)

# Attachment bytes are content-addressed by message hash and never change, so
# clients may keep them forever. "private" because they sit behind auth.
LXMF_ATTACHMENT_CACHE_HEADERS = {
    "Cache-Control": "private, max-age=31536000, immutable",
}

# A manual propagation sync can force path discovery and a fresh link to the
# same node. Keep repeat clicks bounded even when the operator or a client
# retries aggressively; automatic sync policy has its own interval.
MANUAL_PROPAGATION_SYNC_COOLDOWN_SECONDS = 300.0
_MANUAL_PROPAGATION_SYNC_MAX_ENTRIES = 512
_manual_propagation_sync_lock = threading.Lock()
_manual_propagation_sync_last_at: dict[bytes, float] = {}


def reset_manual_propagation_sync_cooldown_for_tests() -> None:
    with _manual_propagation_sync_lock:
        _manual_propagation_sync_last_at.clear()


def _claim_manual_propagation_sync_slot(destination_hash: bytes) -> float:
    """Claim a manual sync attempt or return seconds remaining in cooldown."""
    now = time.monotonic()
    with _manual_propagation_sync_lock:
        last = _manual_propagation_sync_last_at.get(destination_hash)
        if last is not None:
            remaining = MANUAL_PROPAGATION_SYNC_COOLDOWN_SECONDS - (now - last)
            if remaining > 0:
                return remaining

        if (
            destination_hash not in _manual_propagation_sync_last_at
            and len(_manual_propagation_sync_last_at)
            >= _MANUAL_PROPAGATION_SYNC_MAX_ENTRIES
        ):
            oldest = min(
                _manual_propagation_sync_last_at.items(),
                key=lambda item: item[1],
            )[0]
            _manual_propagation_sync_last_at.pop(oldest, None)
        _manual_propagation_sync_last_at[destination_hash] = now
        return 0.0


def _lxmf_fields_to_send_parts(fields):
    """Build LXMF attachment parts from a fields dict.

    Returns (image_field, audio_field, file_attachments_field,
    telemetry_data, commands). Raises ValueError on malformed input.
    """
    image_field = None
    audio_field = None
    file_attachments_field = None
    telemetry_data = None
    commands = None

    try:
        if "image" in fields and isinstance(fields.get("image"), dict):
            if "image_bytes" not in fields["image"]:
                raise ValueError(
                    "Invalid lxmf_message.fields: image.image_bytes is missing"
                )
            try:
                image_bytes = base64.b64decode(fields["image"]["image_bytes"])
            except (TypeError, binascii.Error) as decode_error:
                raise ValueError(
                    "Invalid lxmf_message.fields: image.image_bytes is not valid base64"
                ) from decode_error
            detected = detect_image_format_from_magic(image_bytes)
            if detected is None or detected in {"webm", "tgs"}:
                raise ValueError("Invalid image attachment")
            image_type = "jpg" if detected == "jpeg" else detected
            image_field = LxmfImageField(image_type, image_bytes)

        if "audio" in fields and isinstance(fields.get("audio"), dict):
            if "audio_bytes" not in fields["audio"]:
                raise ValueError(
                    "Invalid lxmf_message.fields: audio.audio_bytes is missing"
                )
            audio_mode = fields["audio"]["audio_mode"]
            audio_bytes = base64.b64decode(fields["audio"]["audio_bytes"])
            audio_field = LxmfAudioField(audio_mode, audio_bytes)

        if "file_attachments" in fields and isinstance(
            fields.get("file_attachments"),
            list,
        ):
            file_attachments = []
            for file_attachment in fields["file_attachments"]:
                if not isinstance(file_attachment, dict):
                    continue
                file_name = file_attachment["file_name"]
                if "file_bytes" not in file_attachment:
                    raise ValueError(
                        "Invalid lxmf_message.fields: file_attachments.file_bytes is missing"
                    )
                file_bytes = base64.b64decode(file_attachment["file_bytes"])
                file_attachments.append(
                    LxmfFileAttachment(file_name, file_bytes),
                )

            file_attachments_field = LxmfFileAttachmentsField(file_attachments)

        if "telemetry" in fields:
            telemetry_val = fields["telemetry"]
            if isinstance(telemetry_val, dict):
                # Stored shape is Telemeter.from_packed output. Decompose it
                # back into pack kwargs or every sensor lands in location.
                tele_time = telemetry_val.get("time") or {}
                telemetry_data = Telemeter.pack(
                    time_utc=tele_time.get("utc"),
                    location=telemetry_val.get("location"),
                    battery=telemetry_val.get("battery"),
                    physical_link=telemetry_val.get("physical_link"),
                )
            elif isinstance(telemetry_val, str):
                telemetry_data = base64.b64decode(telemetry_val)

        if "commands" in fields and isinstance(fields.get("commands"), list):
            commands = []
            for cmd in fields["commands"]:
                new_cmd = {}
                if not isinstance(cmd, dict):
                    continue
                for k, v in cmd.items():
                    try:
                        if k.startswith("0x"):
                            new_cmd[int(k, 16)] = v
                        else:
                            new_cmd[int(k)] = v
                    except (ValueError, TypeError):
                        new_cmd[k] = v
                commands.append(new_cmd)
    except ValueError as e:
        if str(e).startswith("Invalid lxmf_message.fields"):
            raise
        raise ValueError("Invalid lxmf_message.fields") from e
    except (KeyError, TypeError, binascii.Error) as e:
        raise ValueError("Invalid lxmf_message.fields") from e

    return (
        image_field,
        audio_field,
        file_attachments_field,
        telemetry_data,
        commands,
    )


def register_lxmf_routes(routes, app):
    @routes.get(API_V1_PREFIX + "/lxmf/propagation-node/status")
    async def propagation_node_status(request):
        router = app.message_router
        current_state = None
        current_progress = 0.0
        transfer_size = None
        if router is not None:
            try:
                current_state = router.propagation_transfer_state
                current_progress = router.propagation_transfer_progress
                transfer_size = getattr(
                    router,
                    "propagation_transfer_size",
                    None,
                )
                # COMPLETE is terminal, so reset to idle so the UI does not keep
                # looking "busy" after a finished auto/manual sync.
                if current_state == router.PR_COMPLETE:
                    with contextlib.suppress(Exception):
                        router.propagation_transfer_state = router.PR_IDLE
                        router.propagation_transfer_progress = 0.0
                        if hasattr(router, "propagation_transfer_size"):
                            router.propagation_transfer_size = None
            except Exception:
                pass
        sync_metrics = app._collect_propagation_sync_metrics()
        progress_raw = current_progress
        try:
            progress_pct = float(progress_raw) * 100
        except (TypeError, ValueError):
            progress_pct = 0.0
        last_result = getattr(
            app.message_router,
            "propagation_transfer_last_result",
            None,
        )
        if not isinstance(last_result, (int, float, str, type(None))):
            last_result = None
        if current_state is None:
            current_state = 0
        transfer_size_bytes = None
        if isinstance(transfer_size, (int, float)) and transfer_size > 0:
            transfer_size_bytes = int(transfer_size)
        inbound_delivery_count = 0
        inbound_deliveries = []
        if router is not None:
            inbound_deliveries = list_inbound_deliveries(router)
            inbound_delivery_count = len(inbound_deliveries)
        return web.json_response(
            {
                "propagation_node_status": {
                    "state": convert_propagation_node_state_to_string(
                        current_state,
                    ),
                    "progress": progress_pct,
                    "transfer_size_bytes": transfer_size_bytes,
                    "inbound_delivery_count": inbound_delivery_count,
                    "inbound_deliveries": inbound_deliveries,
                    "messages_received": last_result,
                    "messages_stored": sync_metrics["messages_stored"],
                    "delivery_confirmations": sync_metrics["delivery_confirmations"],
                    "messages_hidden": sync_metrics["messages_hidden"],
                },
                "local_propagation_node": app.get_local_propagation_node_stats(),
            },
        )

    # sync propagation node

    # sync propagation node
    @routes.post(API_V1_PREFIX + "/lxmf/propagation-node/sync")
    async def propagation_node_sync(request):
        from meshchatx.src.backend.demo_mode import demo_mode_block_response

        blocked = demo_mode_block_response(app)
        if blocked is not None:
            return blocked
        # ensure propagation node is configured before attempting to sync
        outbound_node = app.message_router.get_outbound_propagation_node()
        if outbound_node is None:
            return http_bad_request(
                "A propagation node must be configured to sync messages.",
                code="propagation_node_not_configured",
            )

        outbound_node = bytes(outbound_node)
        cooldown_remaining = _claim_manual_propagation_sync_slot(outbound_node)
        if cooldown_remaining > 0:
            return http_rate_limited(
                "Manual propagation sync was already started recently.",
                code="propagation_sync_cooldown",
                retry_after=round(cooldown_remaining, 1),
            )

        # Proactively prepare path discovery through the shared per-destination
        # and mesh-wide budget, but do not block/fail here. LXMF internally
        # manages PR_PATH_REQUESTED and retries.
        if not RNS.Transport.has_path(outbound_node):
            with contextlib.suppress(Exception):
                await asyncio.to_thread(
                    reticulum_pathfinding.prepare_fresh_path_request,
                    getattr(app, "reticulum", None),
                    outbound_node,
                )

        # request messages from propagation node
        await app.sync_propagation_nodes(force=True)

        return web.json_response(
            {
                "message": "Sync is starting",
            },
        )

    # stop syncing propagation node

    # stop syncing propagation node
    @routes.post(API_V1_PREFIX + "/lxmf/propagation-node/stop-sync")
    async def propagation_node_stop_sync(request):
        from meshchatx.src.backend.demo_mode import demo_mode_block_response

        blocked = demo_mode_block_response(app)
        if blocked is not None:
            return blocked
        app.stop_propagation_node_sync()

        return web.json_response(
            {
                "message": "Sync is stopping",
            },
        )

    @routes.post(API_V1_PREFIX + "/lxmf/propagation-node/cancel-inbound")
    async def propagation_node_cancel_inbound(request):
        router = app.message_router
        data = {}
        try:
            data = await read_json_limited(request)
        except PayloadTooLargeError:
            return http_payload_too_large()
        except Exception:
            pass
        if not isinstance(data, dict):
            data = {}
        resource_hash = data.get("resource_hash")
        result = cancel_inbound_deliveries(router, resource_hash=resource_hash)
        if not result.get("ok"):
            status = 503 if "unavailable" in str(result.get("error") or "") else 400
            return http_error(
                status,
                result.get(
                    "error",
                    "Failed to cancel inbound deliveries",
                ),
                cancelled=result.get("cancelled", 0),
            )
        cancelled = int(result.get("cancelled") or 0)
        if resource_hash:
            message = (
                "Cancelled inbound delivery"
                if cancelled
                else "Inbound delivery was not active"
            )
        else:
            message = f"Cancelled {cancelled} inbound deliveries"
        return web.json_response(
            {
                "message": message,
                "cancelled": cancelled,
                "resource_hash": result.get("resource_hash"),
                "inbound_delivery_count": len(list_inbound_deliveries(router)),
                "inbound_deliveries": list_inbound_deliveries(router),
            },
        )

    @routes.post(API_V1_PREFIX + "/lxmf/propagation-node/stop")
    async def propagation_node_stop(request):
        app.config.lxmf_local_propagation_node_enabled.set(False)
        app.stop_local_propagation_node()
        AsyncUtils.run_async(app.send_config_to_websocket_clients())
        return web.json_response(
            {
                "message": "Local propagation node stopped",
                "local_propagation_node": app.get_local_propagation_node_stats(),
            },
        )

    @routes.post(API_V1_PREFIX + "/lxmf/propagation-node/restart")
    async def propagation_node_restart(request):
        app.config.lxmf_local_propagation_node_enabled.set(True)
        app.restart_local_propagation_node()
        AsyncUtils.run_async(app.send_config_to_websocket_clients())
        return web.json_response(
            {
                "message": "Local propagation node restarted",
                "local_propagation_node": app.get_local_propagation_node_stats(),
            },
        )

    # serve propagation nodes

    # serve propagation nodes
    @routes.get(API_V1_PREFIX + "/lxmf/propagation-nodes")
    async def propagation_nodes_get(request):
        ctx = app.current_context
        if not ctx or not getattr(ctx, "running", False) or ctx.database is None:
            return http_unavailable("Application is initializing or switching identity")
        database = ctx.database
        # get query params
        limit = request.query.get("limit", None)

        # get lxmf.propagation announces
        limit_int = None
        if limit is not None:
            try:
                limit_int = max(0, int(limit))
            except (ValueError, TypeError):
                limit_int = None
        results = database.announces.get_announces(
            aspect="lxmf.propagation",
            limit=limit_int,
        )

        related_index = database.announces.index_announces_by_identity_aspect(
            database.announces.get_announces_for_identity_hashes(
                [a.get("identity_hash") for a in results],
                aspects=["lxmf.delivery", "nomadnetwork.node"],
            ),
        )

        # process announces
        lxmf_propagation_nodes = []
        local_identity_hash = ctx.identity.hash.hex() if ctx else None
        local_destination_hash_raw = (
            getattr(ctx.message_router.propagation_destination, "hexhash", None)
            if ctx
            else None
        )
        if local_destination_hash_raw is None and ctx:
            local_destination_hash_raw = getattr(
                ctx.message_router.propagation_destination,
                "hash",
                None,
            )
        if isinstance(local_destination_hash_raw, bytes):
            local_destination_hash = local_destination_hash_raw.hex()
        elif isinstance(local_destination_hash_raw, str):
            local_destination_hash = local_destination_hash_raw
        else:
            local_destination_hash = None
        local_stats = app.get_local_propagation_node_stats(context=ctx) if ctx else None
        for announce in results:
            ident = announce.get("identity_hash")
            lxmf_delivery_announce = related_index.get((ident, "lxmf.delivery"))
            nomadnetwork_node_announce = related_index.get(
                (ident, "nomadnetwork.node"),
            )

            # get a display name from other announces belonging to the propagation nodes identity
            operator_display_name = None
            if (
                lxmf_delivery_announce is not None
                and lxmf_delivery_announce["app_data"] is not None
            ):
                operator_display_name = parse_lxmf_display_name(
                    lxmf_delivery_announce["app_data"],
                    None,
                )
            elif (
                nomadnetwork_node_announce is not None
                and nomadnetwork_node_announce["app_data"] is not None
            ):
                operator_display_name = parse_nomadnetwork_node_display_name(
                    nomadnetwork_node_announce["app_data"],
                    None,
                )

            # parse app_data so we can see if propagation is enabled or disabled for this node
            is_propagation_enabled = None
            per_transfer_limit = None
            propagation_node_data = parse_lxmf_propagation_node_app_data(
                announce["app_data"],
            )
            if propagation_node_data is not None:
                is_propagation_enabled = propagation_node_data["enabled"]
                per_transfer_limit = propagation_node_data["per_transfer_limit"]

            # ensure created_at and updated_at have Z suffix for UTC if they don't have a timezone
            created_at = str(announce["created_at"])
            if created_at and "+" not in created_at and "Z" not in created_at:
                created_at += "Z"

            updated_at = str(announce["updated_at"])
            if updated_at and "+" not in updated_at and "Z" not in updated_at:
                updated_at += "Z"

            is_local_node = (
                announce["identity_hash"] == local_identity_hash
                or announce["destination_hash"] == local_destination_hash
            )
            if is_local_node and isinstance(local_stats, dict):
                local_running = local_stats.get("is_running")
                if isinstance(local_running, bool):
                    is_propagation_enabled = local_running

            lxmf_propagation_nodes.append(
                {
                    "destination_hash": announce["destination_hash"],
                    "identity_hash": announce["identity_hash"],
                    "operator_display_name": operator_display_name,
                    "is_propagation_enabled": is_propagation_enabled,
                    "per_transfer_limit": per_transfer_limit,
                    "is_local_node": is_local_node,
                    "local_node_stats": (local_stats if is_local_node else None),
                    "created_at": created_at,
                    "updated_at": updated_at,
                },
            )

        if (
            ctx is not None
            and local_destination_hash is not None
            and not any(
                node["destination_hash"] == local_destination_hash
                for node in lxmf_propagation_nodes
            )
        ):
            now_iso = datetime.now(UTC).isoformat()
            lxmf_propagation_nodes.insert(
                0,
                {
                    "destination_hash": local_destination_hash,
                    "identity_hash": local_identity_hash,
                    "operator_display_name": ctx.config.display_name.get(),
                    "is_propagation_enabled": (
                        local_stats.get("is_running")
                        if isinstance(local_stats, dict)
                        and isinstance(local_stats.get("is_running"), bool)
                        else ctx.config.lxmf_local_propagation_node_enabled.get()
                    ),
                    "per_transfer_limit": int(
                        getattr(
                            ctx.message_router,
                            "propagation_per_transfer_limit",
                            0,
                        ),
                    ),
                    "is_local_node": True,
                    "local_node_stats": local_stats,
                    "created_at": now_iso,
                    "updated_at": now_iso,
                },
            )

        return web.json_response(
            {
                "lxmf_propagation_nodes": lxmf_propagation_nodes,
            },
        )

    # get path to destination
    async def path_table(request):
        limit = request.query.get("limit", None)
        offset = request.query.get("offset", None)
        destination_hashes = None
        if request.method == "POST" and request.can_read_body:
            try:
                body = await read_json_limited(request)
                destination_hashes = body.get("destination_hashes")
                if destination_hashes and not isinstance(destination_hashes, list):
                    destination_hashes = None
            except PayloadTooLargeError:
                return http_payload_too_large()
            except Exception:
                return http_bad_request("invalid json")

        all_paths = []
        if hasattr(app, "reticulum") and app.reticulum:
            try:
                all_paths = await app._reticulum_rpc("get_path_table")
            except Exception:
                pass

        if destination_hashes:
            hash_set = {h.lower() for h in destination_hashes if isinstance(h, str)}
            all_paths = [p for p in all_paths if p["hash"].hex().lower() in hash_set]

        total_count = len(all_paths)

        # apply pagination if requested
        if limit is not None or offset is not None:
            try:
                start = int(offset) if offset else 0
                end = (start + int(limit)) if limit else total_count
                paginated_paths = all_paths[start:end]
            except (ValueError, TypeError):
                paginated_paths = all_paths
        else:
            paginated_paths = all_paths

        path_table = []
        for path in paginated_paths:
            path["hash"] = path["hash"].hex()
            path["via"] = path["via"].hex()
            interface_hash = path.get("interface_hash")
            if interface_hash is not None:
                path["interface_hash"] = (
                    interface_hash.hex()
                    if hasattr(interface_hash, "hex")
                    else str(interface_hash)
                )
            path_table.append(path)

        return web.json_response(
            {
                "path_table": path_table,
                "total_count": total_count,
            },
        )

    # send lxmf message
    @routes.post(API_V1_PREFIX + "/lxmf-messages/send")
    async def lxmf_messages_send(request):
        from meshchatx.src.backend.demo_mode import demo_mode_block_response

        blocked = demo_mode_block_response(app)
        if blocked is not None:
            return blocked
        # get request body as json
        try:
            data = await read_json_limited(
                request,
                UPLOAD_LIMITS["audio_upload"],
            )
        except PayloadTooLargeError:
            return http_payload_too_large()

        if not isinstance(data, dict) or "lxmf_message" not in data:
            return http_bad_request("lxmf_message is required")
        lm = data["lxmf_message"]
        if not isinstance(lm, dict):
            return http_bad_request("lxmf_message must be an object")

        # get delivery method
        delivery_method = None
        if "delivery_method" in data:
            delivery_method = data["delivery_method"]

        try:
            destination_hash = lm["destination_hash"]
            content = lm["content"]
        except (KeyError, TypeError):
            return http_bad_request("destination_hash and content are required")
        if not isinstance(destination_hash, str):
            return http_bad_request("destination_hash must be a string")
        if not isinstance(content, (str, bytes)):
            return http_bad_request("content must be a string")

        raw_fields = lm.get("fields")
        fields = dict(raw_fields) if isinstance(raw_fields, dict) else {}
        app_extensions_payload = fields.pop("app_extensions", None)
        validated_app_extensions = (
            app_extensions_payload if isinstance(app_extensions_payload, dict) else None
        )

        try:
            (
                image_field,
                audio_field,
                file_attachments_field,
                telemetry_data,
                commands,
            ) = _lxmf_fields_to_send_parts(fields)
        except ValueError as fields_error:
            return http_bad_request(str(fields_error))

        reply_to_hash = None
        if "reply_to_hash" in lm:
            reply_to_hash = lm["reply_to_hash"]
        reply_quoted_content = lm.get("reply_quoted_content") or None

        try:
            # send lxmf message to destination
            lxmf_message = await app.send_message(
                destination_hash=destination_hash,
                content=content,
                image_field=image_field,
                audio_field=audio_field,
                file_attachments_field=file_attachments_field,
                telemetry_data=telemetry_data,
                commands=commands,
                delivery_method=delivery_method,
                reply_to_hash=reply_to_hash,
                reply_quoted_content=reply_quoted_content,
                app_extensions=validated_app_extensions,
            )

            is_local_self = app._is_self_lxmf_destination(destination_hash)
            return web.json_response(
                {
                    "lxmf_message": convert_lxmf_message_to_dict(
                        lxmf_message,
                        include_attachments=False,
                        reticulum=app.reticulum,
                        message_router=app.current_context.message_router
                        if app.current_context
                        else None,
                        state_override="delivered" if is_local_self else None,
                        method_override="local" if is_local_self else None,
                    ),
                },
            )

        except Exception as e:
            internal = str(e).strip()
            status = 503
            if isinstance(e, (ValueError, LookupError)):
                status = 400
            elif isinstance(e, TimeoutError):
                status = 503
            # Only validation-style errors are safe to echo. OS/RNS errors
            # can carry paths and internals, so clients get a generic line.
            if isinstance(e, (ValueError, LookupError)):
                detail = internal or "Invalid request"
            elif isinstance(e, TimeoutError):
                detail = "Sending timed out"
            else:
                detail = "Sending failed"
            body: dict[str, object] = {
                "error": detail,
                "code": "send_failed",
                "message": detail,
            }
            lower = internal.lower()
            failure_hint = None
            if "could not recall" in lower:
                failure_hint = "recall"
            elif "preferred propagation node configured" in lower:
                failure_hint = "no_propagation_node"
            elif "path to preferred propagation" in lower:
                failure_hint = "no_path_propagation_node"
            elif "no path" in lower:
                failure_hint = "no_path"
            elif "invalid destination" in lower:
                failure_hint = "invalid"
            elif status == 503:
                failure_hint = "router_error"
            ctx = app.current_context
            helptips_on = (
                ctx is not None
                and ctx.config is not None
                and ctx.config.delivery_helptips_enabled.get()
            )
            if helptips_on and destination_hash and status in (400, 503):
                from meshchatx.src.backend.delivery_diagnostics import (
                    build_delivery_diagnostics,
                )

                body["diagnostics"] = build_delivery_diagnostics(
                    app,
                    destination_hash,
                    failure_hint=failure_hint,
                )
            return web.json_response(body, status=status)

    @routes.post(API_V1_PREFIX + "/lxmf-messages/reactions")
    async def lxmf_messages_reactions(request):
        try:
            data = await read_json_limited(request)
        except PayloadTooLargeError:
            return http_payload_too_large()
        destination_hash = data.get("destination_hash")
        target_message_hash = data.get("target_message_hash")
        emoji = data.get("emoji", "")
        if not destination_hash or not target_message_hash or not emoji:
            return http_error(
                422, "destination_hash, target_message_hash, and emoji are required"
            )
        try:
            lxmf_message = await app.send_reaction(
                destination_hash=destination_hash,
                target_message_hash=target_message_hash,
                emoji=emoji,
            )
            return web.json_response(
                {
                    "lxmf_message": convert_lxmf_message_to_dict(
                        lxmf_message,
                        include_attachments=False,
                        reticulum=app.reticulum,
                        message_router=app.current_context.message_router
                        if app.current_context
                        else None,
                    ),
                },
            )
        except Exception as e:
            status = 503
            if isinstance(e, (ValueError, LookupError)):
                status = 400
            elif isinstance(e, TimeoutError):
                status = 503
            if isinstance(e, (ValueError, LookupError)):
                detail = str(e).strip() or "Invalid request"
            elif isinstance(e, TimeoutError):
                detail = "Reaction timed out"
            else:
                detail = "Reaction failed"
            return http_error(status, detail)

    # cancel sending lxmf message

    # cancel sending lxmf message
    @routes.post(API_V1_PREFIX + "/lxmf-messages/{hash}/cancel")
    async def lxmf_messages_cancel(request):
        # get path params
        message_hash = request.match_info.get("hash", None)

        # convert hash to bytes
        try:
            hash_as_bytes = bytes.fromhex(message_hash)
        except (TypeError, ValueError):
            return http_bad_request("Invalid message hash")

        # cancel outbound message by lxmf message hash. Forwarded sends are
        # queued on per-alias routers, not the main one
        app.message_router.cancel_outbound(hash_as_bytes)
        forwarding_manager = getattr(app, "forwarding_manager", None)
        for router in getattr(forwarding_manager, "forwarding_routers", {}).values():
            try:
                router.cancel_outbound(hash_as_bytes)
            except Exception:
                pass

        # get lxmf message from database. Stored hashes are lowercase hex
        lxmf_message = None
        db_lxmf_message = app.database.messages.get_lxmf_message_by_hash(
            message_hash.lower(),
        )
        if db_lxmf_message is not None:
            # cancel_outbound only reaches live queued objects. After a
            # restart or for forwarded sends nothing is queued, so reconcile
            # the row to a terminal state the UI and resend can act on.
            if db_lxmf_message["state"] in (
                "generating",
                "outbound",
                "sending",
                "failed",
            ):
                app.database.messages.update_lxmf_message_state(
                    message_hash,
                    "cancelled",
                    db_lxmf_message.get("progress") or 0.0,
                    db_lxmf_message.get("delivery_attempts") or 0,
                    db_lxmf_message.get("next_delivery_attempt_at"),
                )
                db_lxmf_message = app.database.messages.get_lxmf_message_by_hash(
                    message_hash,
                )
            lxmf_message = convert_db_lxmf_message_to_dict(db_lxmf_message)

        return web.json_response(
            {
                "message": "ok",
                "lxmf_message": lxmf_message,
            },
        )

    # identify self on existing nomadnetwork link

    # delete lxmf message
    @routes.delete(API_V1_PREFIX + "/lxmf-messages/{hash}")
    async def lxmf_messages_delete(request):
        # get path params
        message_hash = request.match_info.get("hash", None)

        # hash is required
        if message_hash is None:
            return http_error(422, "hash is required")

        # delete lxmf messages from db where hash matches. Stored hashes are
        # lowercase hex so a mixed-case path would silently miss the row
        app.database.messages.delete_lxmf_message_by_hash(message_hash.lower())

        return web.json_response(
            {
                "message": "ok",
            },
        )

    # resend a failed or cancelled outbound lxmf message
    @routes.post(API_V1_PREFIX + "/lxmf-messages/{hash}/resend")
    async def lxmf_messages_resend(request):
        from meshchatx.src.backend.demo_mode import demo_mode_block_response

        blocked = demo_mode_block_response(app)
        if blocked is not None:
            return blocked

        message_hash = request.match_info.get("hash", None)
        if not message_hash:
            return http_error(422, "hash is required")
        # stored hashes are lowercase hex. Normalize so mixed-case paths hit
        message_hash = message_hash.lower()

        db_lxmf_message = app.database.messages.get_lxmf_message_by_hash(
            message_hash,
        )
        if db_lxmf_message is None:
            return http_not_found("Message not found")
        if db_lxmf_message["is_incoming"]:
            return http_bad_request("Cannot resend an incoming message")
        if db_lxmf_message["state"] in ("delivered", "rejected"):
            return http_error(409, "Only undelivered messages can be resent")

        # Stop a live in-flight copy first so the resend cannot race it. Dead
        # rows in progress states (lost object after a crash or a receipt that
        # never arrived) fall through to the same rebuild path. The resend
        # pins the original timestamp, so a payload that rebuilds identically
        # keeps the original message hash: a copy still parked on a
        # propagation node then dedupes on receipt instead of delivering
        # twice. Fields that do not round-trip still mint a new hash.
        if app.message_router is not None:
            try:
                app.message_router.cancel_outbound(bytes.fromhex(message_hash))
            except Exception as e:
                RNS.log(
                    f"Failed to cancel outbound {message_hash} before resend: {e}",
                    RNS.LOG_ERROR,
                )

        from meshchatx.src.backend.lxmf_utils import parse_stored_lxmf_fields

        raw_fields = parse_stored_lxmf_fields(db_lxmf_message["fields"])
        fields = dict(raw_fields) if isinstance(raw_fields, dict) else {}
        app_extensions_payload = fields.pop("app_extensions", None)
        validated_app_extensions = (
            app_extensions_payload if isinstance(app_extensions_payload, dict) else None
        )
        reaction_field = fields.pop("reaction", None)
        reaction_to_hash = None
        reaction_emoji = None
        if isinstance(reaction_field, dict) and reaction_field.get("reaction_to"):
            reaction_to_hash = reaction_field["reaction_to"]
            reaction_emoji = reaction_field.get("reaction_content") or ""
        reply_quoted_content = fields.pop("reply_quoted_content", None)
        if not isinstance(reply_quoted_content, str):
            reply_quoted_content = None

        try:
            (
                image_field,
                audio_field,
                file_attachments_field,
                telemetry_data,
                commands,
            ) = _lxmf_fields_to_send_parts(fields)
        except ValueError:
            return http_error(500, "Stored message attachments are invalid")

        destination_hash = db_lxmf_message["destination_hash"]
        try:
            lxmf_message = await app.send_message(
                destination_hash=destination_hash,
                content=db_lxmf_message["content"] or "",
                image_field=image_field,
                audio_field=audio_field,
                file_attachments_field=file_attachments_field,
                telemetry_data=telemetry_data,
                commands=commands,
                delivery_method=db_lxmf_message["method"],
                title=db_lxmf_message["title"] or "",
                reply_to_hash=db_lxmf_message["reply_to_hash"],
                reply_quoted_content=reply_quoted_content,
                reaction_to_hash=reaction_to_hash,
                reaction_emoji=reaction_emoji,
                app_extensions=validated_app_extensions,
                timestamp=db_lxmf_message["timestamp"],
            )
        except Exception as e:
            internal = str(e).strip()
            status = 503
            if isinstance(e, (ValueError, LookupError)):
                status = 400
                detail = internal or "Invalid request"
            elif isinstance(e, TimeoutError):
                detail = "Sending timed out"
            else:
                detail = "Sending failed"
            return web.json_response({"message": detail}, status=status)

        is_local_self = app._is_self_lxmf_destination(destination_hash)
        new_message_hash = lxmf_message.hash.hex() if lxmf_message.hash else None
        if new_message_hash == message_hash:
            # An identical resend carries the original hash. The upsert's
            # terminal-state guard keeps a failed/cancelled row marked
            # failed, so replace it to reopen delivery tracking.
            app.database.messages.delete_lxmf_message_by_hash(message_hash)
            app.db_upsert_lxmf_message(lxmf_message)
        else:
            app.database.messages.delete_lxmf_message_by_hash(message_hash)
            # Tell every client the old failed row is gone. The initiating client
            # removes it locally but other sessions would keep a stale row.
            await app.websocket_broadcast(
                json.dumps(
                    {
                        "type": "lxmf_message_deleted",
                        "hash": message_hash,
                    },
                ),
            )
        return web.json_response(
            {
                "lxmf_message": convert_lxmf_message_to_dict(
                    lxmf_message,
                    include_attachments=False,
                    reticulum=app.reticulum,
                    message_router=app.current_context.message_router
                    if app.current_context
                    else None,
                    state_override="delivered" if is_local_self else None,
                    method_override="local" if is_local_self else None,
                ),
            },
        )

    # serve lxmf messages for conversation

    # serve lxmf messages for conversation
    @routes.get(API_V1_PREFIX + "/lxmf-messages/conversation/{destination_hash}")
    async def lxmf_messages_conversation(request):
        # get path params
        destination_hash = request.match_info.get("destination_hash", "")
        order = request.query.get("order", "asc")
        count = request.query.get("count")
        after_id = request.query.get("after_id")

        local_hash = app.local_lxmf_destination.hash.hex()

        try:
            results = await asyncio.to_thread(
                app.message_handler.get_conversation_messages,
                local_hash,
                destination_hash,
                limit=app.message_handler.clamp_conversation_messages_limit(count),
                after_id=after_id if order == "asc" else None,
                before_id=after_id if order == "desc" else None,
            )
        except Exception as e:
            RNS.log(f"Error in lxmf_messages_conversation: {e}", RNS.LOG_ERROR)
            status = 503 if sqlite_error_is_retryable(e) else 500
            return http_error(
                status,
                "Database temporarily unavailable. Retry shortly."
                if status == 503
                else "Failed to load conversation",
            )

        # convert to response json
        lxmf_messages = [
            convert_db_lxmf_message_to_dict(db_lxmf_message)
            for db_lxmf_message in results
        ]

        return web.json_response(
            {
                "lxmf_messages": lxmf_messages,
            },
        )

    # fetch lxmf message attachment

    # fetch lxmf message attachment
    @routes.get(
        API_V1_PREFIX + "/lxmf-messages/attachment/{message_hash}/{attachment_type}"
    )
    async def lxmf_message_attachment(request):
        message_hash = request.match_info.get("message_hash")
        attachment_type = request.match_info.get("attachment_type")
        file_index = request.query.get("file_index")

        # find message from database. Stored hashes are lowercase hex
        db_lxmf_message = app.database.messages.get_lxmf_message_by_hash(
            (message_hash or "").lower(),
        )
        if db_lxmf_message is None:
            return http_not_found("Message not found")

        from meshchatx.src.backend.lxmf_utils import parse_stored_lxmf_fields

        fields = parse_stored_lxmf_fields(db_lxmf_message["fields"])
        if fields is None:
            return http_bad_request("Invalid attachment data")

        # handle image
        if attachment_type == "image" and "image" in fields:
            image_field = fields["image"]
            if not isinstance(image_field, dict):
                return http_bad_request("Invalid image attachment")
            image_bytes_b64 = image_field.get("image_bytes")
            if not isinstance(image_bytes_b64, str) or not image_bytes_b64:
                return http_bad_request("Missing image data")
            try:
                image_data = base64.b64decode(image_bytes_b64)
            except Exception:
                return http_bad_request("Invalid image data")
            allowed_image_types = {"png", "jpeg", "jpg", "gif", "webp", "bmp"}
            detected = detect_image_format_from_magic(image_data)
            if detected is None or detected not in allowed_image_types:
                return http_bad_request("Invalid image attachment")
            # Serve Content-Type from magic bytes, not the peer-declared type.
            image_type = "jpeg" if detected == "jpeg" else detected
            return web.Response(
                body=image_data,
                content_type=f"image/{image_type}",
                headers=LXMF_ATTACHMENT_CACHE_HEADERS,
            )

        # handle audio
        if attachment_type == "audio" and "audio" in fields:
            audio_field = fields["audio"]
            if not isinstance(audio_field, dict):
                return http_bad_request("Invalid audio attachment")
            audio_bytes_b64 = audio_field.get("audio_bytes")
            if not isinstance(audio_bytes_b64, str) or not audio_bytes_b64:
                return http_bad_request("Missing audio data")
            try:
                audio_data = base64.b64decode(audio_bytes_b64)
            except Exception:
                return http_bad_request("Invalid audio data")
            return web.Response(
                body=audio_data,
                content_type="application/octet-stream",
                headers=LXMF_ATTACHMENT_CACHE_HEADERS,
            )

        # handle file attachments
        if attachment_type == "file" and "file_attachments" in fields:
            if file_index is not None:
                try:
                    index = int(file_index)
                    if index < 0:
                        return http_bad_request("Invalid file index")
                    file_attachments = fields["file_attachments"]
                    if not isinstance(file_attachments, list) or index >= len(
                        file_attachments,
                    ):
                        return http_bad_request("Invalid file index")
                    file_attachment = file_attachments[index]
                    if not isinstance(file_attachment, dict):
                        return http_bad_request("Invalid file attachment")
                    file_bytes_b64 = file_attachment.get("file_bytes")
                    if not isinstance(file_bytes_b64, str) or not file_bytes_b64:
                        return http_bad_request("Missing file data")
                    try:
                        file_data = base64.b64decode(file_bytes_b64)
                    except Exception:
                        return http_bad_request("Invalid file data")
                    raw_name = file_attachment.get("file_name") or "download"
                    if not isinstance(raw_name, str):
                        raw_name = "download"
                    safe_name = (
                        os.path.basename(raw_name)
                        .replace('"', "_")
                        .replace("\r", "")
                        .replace("\n", "")
                        .replace("\x00", "")
                    ) or "download"
                    return web.Response(
                        body=file_data,
                        content_type="application/octet-stream",
                        headers={
                            **LXMF_ATTACHMENT_CACHE_HEADERS,
                            "Content-Disposition": f'attachment; filename="{safe_name}"',
                        },
                    )
                except (ValueError, IndexError):
                    pass

        return http_not_found("Attachment not found")

    @routes.get(API_V1_PREFIX + "/lxmf-messages/{message_hash}/uri")
    async def lxmf_message_uri(request):
        """Build a reticulum:// URI. Prefer the router cache over DB-only state."""
        from meshchatx.src.backend.meshchat_utils import (
            find_lxm_by_content_hash_for_paper_uri,
            hex_identifier_to_bytes,
            lxmf_message_try_paper_uri_string,
            normalized_meshchat_lxmf_message_hash_hex,
        )

        raw_hash = request.match_info.get("message_hash")
        nh = normalized_meshchat_lxmf_message_hash_hex(raw_hash)
        if not nh:
            return http_bad_request("Invalid message hash")
        hb = hex_identifier_to_bytes(nh)
        if hb is None:
            return http_bad_request("Invalid message hash")

        lxm = find_lxm_by_content_hash_for_paper_uri(app.message_router, hb)

        if lxm:
            uri, err_detail = lxmf_message_try_paper_uri_string(lxm)
        else:
            # The router only holds packed bytes while a message is queued.
            # Rebuild delivered or post-restart outbound messages from the
            # stored row instead of 404ing.
            db_row = app.database.messages.get_lxmf_message_by_hash(nh)
            if db_row is None:
                return http_not_found("Message not found")
            from meshchatx.src.backend.lxmf_utils import (
                rebuild_paper_uri_from_db_lxmf_message,
            )

            uri, err_detail = rebuild_paper_uri_from_db_lxmf_message(app, db_row)
        if not uri:
            body = {
                "message": "Could not serialize this LXMF payload as a Paper URI",
            }
            if err_detail:
                body["detail"] = err_detail
            return web.json_response(body, status=422)

        return web.json_response({"uri": uri})

    # delete lxmf messages for conversation

    # delete lxmf messages for conversation
    @routes.delete(API_V1_PREFIX + "/lxmf-messages/conversation/{destination_hash}")
    async def lxmf_messages_conversation_delete(request):
        # get path params
        destination_hash = request.match_info.get("destination_hash", "")

        # get source hash from local lxmf destination
        local_hash = app.local_lxmf_destination.hash.hex()

        for message_hash in app.database.messages.list_message_hashes_for_peer(
            destination_hash,
        ):
            try:
                app.message_router.cancel_outbound(bytes.fromhex(message_hash))
            except Exception:
                pass

        # delete lxmf messages from db where "source to destination" or "destination to source"
        app.message_handler.delete_conversation(local_hash, destination_hash)

        return web.json_response(
            {
                "message": "ok",
            },
        )

    @routes.get(API_V1_PREFIX + "/lxmf/conversation-pins")
    async def lxmf_conversation_pins_get(request):
        peer_hashes = app.database.messages.get_pinned_peer_hashes()
        return web.json_response({"peer_hashes": peer_hashes})

    @routes.post(API_V1_PREFIX + "/lxmf/conversation-pins/toggle")
    async def lxmf_conversation_pins_toggle(request):
        try:
            data = await read_json_limited(request)
        except PayloadTooLargeError:
            return http_payload_too_large()
        except Exception:
            return http_bad_request("invalid json")
        destination_hash = (
            data.get("destination_hash") if isinstance(data, dict) else None
        )
        if not destination_hash:
            return http_bad_request("missing destination_hash")
        pinned = app.database.messages.toggle_peer_pin(destination_hash)
        return web.json_response(
            {
                "peer_hashes": app.database.messages.get_pinned_peer_hashes(),
                "pinned": pinned,
            },
        )

    # get lxmf conversations

    # get lxmf conversations
    @routes.get(API_V1_PREFIX + "/lxmf/conversations")
    async def lxmf_conversations_get(request):
        not_ready = app._require_identity_context_ready()
        if not_ready is not None:
            return not_ready
        identity_context = app.current_context
        message_handler = getattr(identity_context, "message_handler", None)
        database = getattr(identity_context, "database", None)
        local_destination = getattr(identity_context, "local_lxmf_destination", None)
        if identity_context is None or message_handler is None or database is None:
            return http_unavailable(
                "Identity database temporarily unavailable. Retry shortly."
            )

        def identity_context_is_current():
            return (
                app.current_context is identity_context
                and getattr(identity_context, "running", False)
                and getattr(identity_context, "database", None) is database
            )

        # get query params
        search_query = request.query.get("search", request.query.get("q", None))
        filter_unread = parse_bool_query_param(
            request.query.get(
                "unread",
                request.query.get("filter_unread", "false"),
            ),
        )
        filter_failed = parse_bool_query_param(
            request.query.get(
                "failed",
                request.query.get("filter_failed", "false"),
            ),
        )
        filter_has_attachments = parse_bool_query_param(
            request.query.get(
                "has_attachments",
                request.query.get("filter_has_attachments", "false"),
            ),
        )
        folder_id = request.query.get("folder_id")
        if folder_id is not None:
            try:
                folder_id = int(folder_id)
            except ValueError:
                folder_id = None

        # get pagination params
        try:
            limit = request.query.get("limit")
            limit = int(limit) if limit is not None else None
        except ValueError:
            limit = None
        limit = message_handler.clamp_conversations_limit(limit)

        try:
            offset = request.query.get("offset")
            offset = int(offset) if offset is not None else 0
        except ValueError:
            offset = 0

        try:
            if local_destination is None:
                return http_unavailable(
                    "Identity database temporarily unavailable. Retry shortly."
                )
            local_hash = local_destination.hexhash

            db_conversations = await asyncio.to_thread(
                message_handler.get_conversations,
                local_hash,
                search=search_query,
                filter_unread=filter_unread,
                filter_failed=filter_failed,
                filter_has_attachments=filter_has_attachments,
                folder_id=folder_id,
                limit=limit,
                offset=offset,
            )
            if not identity_context_is_current():
                return http_unavailable(
                    "Identity changed while loading conversations. Retry shortly."
                )

            row_dicts = []
            peer_hashes = []
            for row in db_conversations:
                if not isinstance(row, dict):
                    row = dict(row)
                other_user_hash = row["peer_hash"]
                if app._lxmf_sieve_hides_peer(
                    other_user_hash,
                    message_title=row.get("title"),
                    message_content=row.get("content"),
                ):
                    continue
                row_dicts.append(row)
                peer_hashes.append(other_user_hash)

            tracking_states = await asyncio.to_thread(
                database.telemetry.get_tracking_states,
                peer_hashes,
            )
            if not identity_context_is_current():
                return http_unavailable(
                    "Identity changed while loading conversations. Retry shortly."
                )
            viewed_map = {}
            if filter_unread:
                viewed_map = await asyncio.to_thread(
                    database.messages.get_notification_last_viewed_at_map,
                    peer_hashes,
                )
                if not identity_context_is_current():
                    return http_unavailable(
                        "Identity changed while loading conversations. Retry shortly."
                    )

            conversations = []
            for row in row_dicts:
                other_user_hash = row["peer_hash"]

                display_name = None
                if row.get("peer_app_data"):
                    display_name = parse_lxmf_display_name(
                        app_data_base64=row["peer_app_data"],
                        default_value=None,
                    )
                if not display_name and row.get("contact_name"):
                    display_name = row["contact_name"]
                if not display_name:
                    display_name = "Anonymous Peer"

                # user icon
                user_icon = None
                if row.get("icon_name"):
                    user_icon = {
                        "icon_name": row["icon_name"],
                        "foreground_colour": row["foreground_colour"],
                        "background_colour": row["background_colour"],
                    }

                # contact image blob stays out of the list payload
                has_contact_image = bool(row.get("has_contact_image", 0))

                try:
                    is_unread = compute_lxmf_conversation_unread_from_latest_row(
                        row,
                    )
                except Exception:
                    is_unread = False

                # Add extra check for notification viewed state if unread
                if is_unread and filter_unread:
                    if database.messages.notification_viewed_covers(
                        viewed_map.get(other_user_hash),
                        lxmf_row_arrival_timestamp(row) or row["timestamp"],
                    ):
                        is_unread = False
                        if filter_unread:
                            continue  # Skip this conversation if filtering unread and it's actually viewed

                has_attachments = bool(
                    row.get("has_attachments") in (1, True, "1")
                    or message_fields_have_attachments(row.get("fields")),
                )

                # add to conversations
                conversations.append(
                    {
                        "display_name": display_name,
                        "custom_display_name": row["custom_display_name"],
                        "contact_image": None,
                        "has_contact_image": has_contact_image,
                        "destination_hash": other_user_hash,
                        "is_unread": is_unread,
                        "is_tracking": tracking_states.get(other_user_hash, False),
                        "failed_messages_count": row["failed_count"],
                        "has_attachments": has_attachments,
                        "latest_message_title": row["title"],
                        "latest_message_preview": lxmf_sidebar_preview_for_conversation_latest_row(
                            row,
                            local_hash=local_hash,
                            peer_display_name=(
                                row.get("custom_display_name")
                                or display_name
                                or "Anonymous Peer"
                            ),
                        ),
                        "latest_message_created_at": row["created_at"],
                        "lxmf_user_icon": user_icon,
                        "is_contact": bool(row.get("is_contact", 0)),
                        "updated_at": row["created_at"],
                    },
                )

            if not identity_context_is_current():
                return http_unavailable(
                    "Identity changed while loading conversations. Retry shortly."
                )
            return web.json_response(
                {
                    "conversations": conversations,
                },
            )
        except Exception as e:
            RNS.log(f"Error in lxmf_conversations_get: {e}", RNS.LOG_ERROR)
            if not identity_context_is_current():
                return http_unavailable(
                    "Identity changed while loading conversations. Retry shortly."
                )
            status = 503 if sqlite_error_is_retryable(e) else 500
            return http_error(
                status,
                "Database temporarily unavailable. Retry shortly."
                if status == 503
                else "Failed to load conversations",
            )

    @routes.get(API_V1_PREFIX + "/lxmf/folders")
    async def lxmf_folders_get(request):
        unavailable = require_database(app)
        if unavailable is not None:
            return unavailable
        try:
            folders = app.database.messages.get_all_folders()
            return web.json_response([dict(f) for f in folders])
        except Exception as e:
            return http_for_database_exception(e)

    @routes.post(API_V1_PREFIX + "/lxmf/folders")
    async def lxmf_folders_post(request):
        try:
            data = await read_json_limited(request)
        except PayloadTooLargeError:
            return http_payload_too_large()
        name = data.get("name")
        if not isinstance(name, str) or not name.strip():
            return http_bad_request("Name is required")
        try:
            app.database.messages.create_folder(name.strip())
            return web.json_response({"message": "Folder created"})
        except Exception as e:
            return http_error_from_exception(e, key="message", fallback_status=500)

    @routes.patch(API_V1_PREFIX + "/lxmf/folders/{id}")
    async def lxmf_folders_patch(request):
        folder_id = parse_int_param(request.match_info["id"], minimum=1)
        if folder_id is None:
            return http_bad_request("invalid folder id")
        try:
            data = await read_json_limited(request)
        except PayloadTooLargeError:
            return http_payload_too_large()
        name = data.get("name")
        if not isinstance(name, str) or not name.strip():
            return http_bad_request("Name is required")
        app.database.messages.rename_folder(folder_id, name.strip())
        return web.json_response({"message": "Folder renamed"})

    @routes.delete(API_V1_PREFIX + "/lxmf/folders/{id}")
    async def lxmf_folders_delete(request):
        folder_id = parse_int_param(request.match_info["id"], minimum=1)
        if folder_id is None:
            return http_bad_request("invalid folder id")
        app.database.messages.delete_folder(folder_id)
        return web.json_response({"message": "Folder deleted"})

    @routes.get(API_V1_PREFIX + "/lxmf/sieve-filters")
    async def lxmf_sieve_filters_get(request):
        raw = app.config.lxmf_sieve_filters_json.get()
        return web.json_response(
            {
                "filters": parse_lxmf_sieve_filters_json(raw),
            },
        )

    @routes.put(API_V1_PREFIX + "/lxmf/sieve-filters")
    async def lxmf_sieve_filters_put(request):
        try:
            data = await read_json_limited(request)
        except PayloadTooLargeError:
            return http_payload_too_large()
        filters = data.get("filters")
        if not isinstance(filters, list):
            return http_bad_request("filters must be a list")
        normalized = normalize_lxmf_sieve_filters(filters)
        folder_rows = app.database.messages.get_all_folders()
        valid_folder_ids = {f["id"] for f in folder_rows}
        for r in normalized:
            if r["action"] == "folder" and r["folder_id"] not in valid_folder_ids:
                return http_bad_request(f"Unknown folder_id {r['folder_id']}")
        app.config.lxmf_sieve_filters_json.set(json.dumps(normalized))
        return web.json_response({"filters": normalized})

    @routes.post(API_V1_PREFIX + "/lxmf/conversations/move-to-folder")
    async def lxmf_conversations_move_to_folder(request):
        try:
            data = await read_json_limited(request)
        except PayloadTooLargeError:
            return http_payload_too_large()
        peer_hashes = data.get("peer_hashes", [])
        folder_id = data.get("folder_id")  # Can be None to remove from folder
        if not peer_hashes:
            return http_bad_request("peer_hashes is required")
        app.database.messages.move_conversations_to_folder(peer_hashes, folder_id)
        return web.json_response({"message": "Conversations moved"})

    @routes.post(API_V1_PREFIX + "/lxmf/conversations/bulk-mark-as-read")
    async def lxmf_conversations_bulk_mark_read(request):
        try:
            data = await read_json_limited(request)
        except PayloadTooLargeError:
            return http_payload_too_large()
        mark_all = bool(data.get("mark_all"))
        destination_hashes = data.get("destination_hashes", [])
        if not isinstance(destination_hashes, list):
            return http_bad_request("destination_hashes must be a list")
        if mark_all:
            app.database.messages.mark_all_conversations_as_read()
            app.database.messages.mark_all_notifications_as_viewed()
            return web.json_response(
                {"message": "All conversations marked as read"},
            )
        if not destination_hashes:
            return http_bad_request("destination_hashes is required")
        app.database.messages.mark_conversations_as_read(destination_hashes)
        # Keep notification viewed state in sync so the bell never
        # disagrees with the conversation list.
        app.database.messages.mark_all_notifications_as_viewed(destination_hashes)
        return web.json_response({"message": "Conversations marked as read"})

    @routes.post(API_V1_PREFIX + "/lxmf/conversations/bulk-delete")
    async def lxmf_conversations_bulk_delete(request):
        try:
            data = await read_json_limited(request)
        except PayloadTooLargeError:
            return http_payload_too_large()
        destination_hashes = data.get("destination_hashes", [])
        if not isinstance(destination_hashes, list) or not destination_hashes:
            return http_bad_request("destination_hashes is required")
        local_hash = app.local_lxmf_destination.hexhash
        for dest_hash in destination_hashes:
            for message_hash in app.database.messages.list_message_hashes_for_peer(
                dest_hash,
            ):
                try:
                    app.message_router.cancel_outbound(bytes.fromhex(message_hash))
                except Exception:
                    pass
            app.message_handler.delete_conversation(local_hash, dest_hash)
        return web.json_response({"message": "Conversations deleted"})

    @routes.get(API_V1_PREFIX + "/lxmf/folders/export")
    async def lxmf_folders_export(request):
        folders = [dict(f) for f in app.database.messages.get_all_folders()]
        mappings = [
            dict(m) for m in app.database.messages.get_all_conversation_folders()
        ]
        return web.json_response({"folders": folders, "mappings": mappings})

    @routes.post(API_V1_PREFIX + "/lxmf/folders/import")
    async def lxmf_folders_import(request):
        try:
            data = await read_json_limited(request)
        except PayloadTooLargeError:
            return http_payload_too_large()
        folders = data.get("folders", [])
        mappings = data.get("mappings", [])
        if not isinstance(folders, list) or not isinstance(mappings, list):
            return http_bad_request("folders and mappings must be lists")
        for f in folders:
            if (
                not isinstance(f, dict)
                or not isinstance(f.get("name"), str)
                or "id" not in f
            ):
                return http_bad_request("invalid folder entry")
        for m in mappings:
            if (
                not isinstance(m, dict)
                or not isinstance(m.get("peer_hash"), str)
                or "folder_id" not in m
            ):
                return http_bad_request("invalid mapping entry")

        # We'll try to recreate folders by name to avoid ID conflicts
        folder_name_to_new_id = {}
        for f in folders:
            try:
                app.database.messages.create_folder(f["name"])
            except Exception as e:
                logger.debug("Folder %s likely already exists: %s", f["name"], e)

        # Refresh folder list to get new IDs
        all_folders = app.database.messages.get_all_folders()
        for f in all_folders:
            folder_name_to_new_id[f["name"]] = f["id"]

        # Map old IDs to new IDs if possible, or just use names if we had them
        # Since IDs might change, we should have exported names too
        # Let's assume the export had folder names in mappings or we match by old folder info
        old_id_to_name = {f["id"]: f["name"] for f in folders}

        for m in mappings:
            peer_hash = m["peer_hash"]
            old_folder_id = m["folder_id"]
            folder_name = old_id_to_name.get(old_folder_id)
            if folder_name and folder_name in folder_name_to_new_id:
                new_folder_id = folder_name_to_new_id[folder_name]
                app.database.messages.move_conversation_to_folder(
                    peer_hash,
                    new_folder_id,
                )

        return web.json_response({"message": "Folders and mappings imported"})

    # mark lxmf conversation as read

    # mark lxmf conversation as read
    @routes.post(API_V1_PREFIX + "/lxmf/conversations/{destination_hash}/mark-as-read")
    async def lxmf_conversations_mark_read(request):
        # get path params
        destination_hash = request.match_info.get("destination_hash", "")

        # mark lxmf conversation as read
        app.database.messages.mark_conversation_as_read(destination_hash)
        # Keep notification viewed state in sync so the bell never
        # disagrees with the conversation list.
        app.database.messages.mark_notification_as_viewed(destination_hash)

        return web.json_response(
            {
                "message": "ok",
            },
        )

    # mark notifications as viewed
