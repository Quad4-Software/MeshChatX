# SPDX-License-Identifier: 0BSD
"""HTTP routes: lxmf."""

from __future__ import annotations

import asyncio
import json
import logging

import RNS
from aiohttp import web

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
    http_payload_too_large,
    http_unavailable,
    parse_int_param,
)
from meshchatx.src.backend.http.routes.lxmf_route_helpers import (
    reset_manual_propagation_sync_cooldown_for_tests as reset_manual_propagation_sync_cooldown_for_tests,
)
from meshchatx.src.backend.http.uploads import (
    PayloadTooLargeError,
    read_json_limited,
)
from meshchatx.src.backend.lxmf_sieve import (
    normalize_lxmf_sieve_filters,
    parse_lxmf_sieve_filters_json,
)
from meshchatx.src.backend.lxmf_utils import (
    compute_lxmf_conversation_unread_from_latest_row,
    lxmf_row_arrival_timestamp,
    lxmf_sidebar_preview_for_conversation_latest_row,
)
from meshchatx.src.backend.meshchat_utils import (
    json_bool,
    message_fields_have_attachments,
    parse_bool_query_param,
    parse_lxmf_display_name,
    prefer_known_lxmf_display_name,
)

logger = logging.getLogger(__name__)


def register_lxmf_inbox_routes(routes, app):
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
            except (TypeError, ValueError):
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
            offset = max(0, int(offset)) if offset is not None else 0
        except (TypeError, ValueError):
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
                display_name = prefer_known_lxmf_display_name(
                    display_name,
                    contact_name=row.get("contact_name"),
                )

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
                    "next_offset": offset + len(db_conversations)
                    if limit and len(db_conversations) == limit
                    else None,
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
        mark_all = json_bool(data.get("mark_all"), False)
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
