# SPDX-License-Identifier: 0BSD
"""HTTP routes: lxmf."""

from __future__ import annotations

import asyncio
import base64
import logging
import os

import RNS
from aiohttp import web

from meshchatx.src.backend.constants import API_V1_PREFIX
from meshchatx.src.backend.database.sqlite_errors import sqlite_error_is_retryable
from meshchatx.src.backend.http.errors import (
    http_bad_request,
    http_error,
    http_not_found,
    http_payload_too_large,
)
from meshchatx.src.backend.http.routes.lxmf_route_helpers import (
    LXMF_ATTACHMENT_CACHE_HEADERS,
    parse_hex_hash,
)
from meshchatx.src.backend.http.routes.lxmf_route_helpers import (
    reset_manual_propagation_sync_cooldown_for_tests as reset_manual_propagation_sync_cooldown_for_tests,
)
from meshchatx.src.backend.http.uploads import (
    PayloadTooLargeError,
    read_json_limited,
)
from meshchatx.src.backend.lxmf_utils import (
    convert_db_lxmf_message_to_dict,
)
from meshchatx.src.backend.sticker_utils import detect_image_format_from_magic

logger = logging.getLogger(__name__)


def register_lxmf_message_routes(routes, app):

    # serve lxmf messages for conversation
    @routes.get(API_V1_PREFIX + "/lxmf-messages/conversation/{destination_hash}")
    async def lxmf_messages_conversation(request):
        # get path params
        destination_hash = parse_hex_hash(
            request.match_info.get("destination_hash", ""),
            lengths=(32,),
        )
        if destination_hash is None:
            return http_bad_request("destination_hash must be 32 hex characters")
        order = request.query.get("order", "asc")
        count = request.query.get("count")

        def _int_or_none(value):
            try:
                return int(value)
            except (TypeError, ValueError):
                return None

        def _ts_or_none(value):
            try:
                parsed = float(value)
            except (TypeError, ValueError):
                return None
            if parsed != parsed or parsed in (float("inf"), float("-inf")):
                return None
            return parsed

        raw_after_id = request.query.get("after_id")
        after_id = _int_or_none(raw_after_id)
        after_ts = _ts_or_none(request.query.get("after_timestamp"))
        before_ts = _ts_or_none(request.query.get("before_timestamp"))

        local_hash = app.local_lxmf_destination.hash.hex()

        try:
            results = await asyncio.to_thread(
                app.message_handler.get_conversation_messages,
                local_hash,
                destination_hash,
                limit=app.message_handler.clamp_conversation_messages_limit(count),
                after_id=after_id if order == "asc" else None,
                before_id=after_id if order == "desc" else None,
                after_timestamp=after_ts if order == "asc" else None,
                before_timestamp=before_ts if order == "desc" else None,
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

        def _serve_attachment():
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
                                "Content-Disposition": (
                                    f'attachment; filename="{safe_name}"'
                                ),
                            },
                        )
                    except (ValueError, IndexError):
                        pass

            return http_not_found("Attachment not found")

        return await asyncio.to_thread(_serve_attachment)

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
        destination_hash = parse_hex_hash(
            request.match_info.get("destination_hash", ""),
            lengths=(32,),
        )
        if destination_hash is None:
            return http_bad_request("destination_hash must be 32 hex characters")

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
        parsed_destination = parse_hex_hash(destination_hash, lengths=(32,))
        if parsed_destination is None:
            return http_bad_request("destination_hash must be 32 hex characters")
        pinned = app.database.messages.toggle_peer_pin(parsed_destination)
        return web.json_response(
            {
                "peer_hashes": app.database.messages.get_pinned_peer_hashes(),
                "pinned": pinned,
            },
        )
