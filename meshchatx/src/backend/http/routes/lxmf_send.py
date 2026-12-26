# SPDX-License-Identifier: 0BSD
"""HTTP routes: lxmf."""

from __future__ import annotations

import asyncio
import json
import logging

import RNS
from aiohttp import web

from meshchatx.src.backend.constants import API_V1_PREFIX
from meshchatx.src.backend.http.errors import (
    http_bad_request,
    http_error,
    http_not_found,
    http_payload_too_large,
)
from meshchatx.src.backend.http.routes.lxmf_route_helpers import (
    _lxmf_fields_to_send_parts,
    parse_hex_hash,
)
from meshchatx.src.backend.http.routes.lxmf_route_helpers import (
    reset_manual_propagation_sync_cooldown_for_tests as reset_manual_propagation_sync_cooldown_for_tests,
)
from meshchatx.src.backend.http.uploads import (
    UPLOAD_LIMITS,
    PayloadTooLargeError,
    read_json_limited,
)
from meshchatx.src.backend.lxmf_utils import (
    convert_db_lxmf_message_to_dict,
    convert_lxmf_message_to_dict,
)

logger = logging.getLogger(__name__)


def register_lxmf_send_routes(routes, app):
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
        parsed_destination = parse_hex_hash(destination_hash, lengths=(32,))
        if parsed_destination is None:
            return http_bad_request("destination_hash must be 32 hex characters")
        destination_hash = parsed_destination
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
        destination_hash = parse_hex_hash(
            data.get("destination_hash"),
            lengths=(32,),
        )
        target_message_hash = parse_hex_hash(
            data.get("target_message_hash"),
            lengths=(32, 64),
        )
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
        message_hash = parse_hex_hash(
            request.match_info.get("hash", None),
            lengths=(32, 64),
        )
        if message_hash is None:
            return http_bad_request("Invalid message hash")
        hash_as_bytes = bytes.fromhex(message_hash)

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

        db_lxmf_message = await asyncio.to_thread(
            app.database.messages.get_lxmf_message_by_hash,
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

        def _rebuild_send_parts():
            from meshchatx.src.backend.lxmf_utils import parse_stored_lxmf_fields

            raw_fields = parse_stored_lxmf_fields(db_lxmf_message["fields"])
            fields = dict(raw_fields) if isinstance(raw_fields, dict) else {}
            app_extensions_payload = fields.pop("app_extensions", None)
            validated_app_extensions = (
                app_extensions_payload
                if isinstance(app_extensions_payload, dict)
                else None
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
            (
                image_field,
                audio_field,
                file_attachments_field,
                telemetry_data,
                commands,
            ) = _lxmf_fields_to_send_parts(fields)
            return (
                image_field,
                audio_field,
                file_attachments_field,
                telemetry_data,
                commands,
                validated_app_extensions,
                reaction_to_hash,
                reaction_emoji,
                reply_quoted_content,
            )

        try:
            (
                image_field,
                audio_field,
                file_attachments_field,
                telemetry_data,
                commands,
                validated_app_extensions,
                reaction_to_hash,
                reaction_emoji,
                reply_quoted_content,
            ) = await asyncio.to_thread(_rebuild_send_parts)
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
            def _replace_identical_row():
                app.database.messages.delete_lxmf_message_by_hash(message_hash)
                app.db_upsert_lxmf_message(lxmf_message)

            await asyncio.to_thread(_replace_identical_row)
        else:
            await asyncio.to_thread(
                app.database.messages.delete_lxmf_message_by_hash,
                message_hash,
            )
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
