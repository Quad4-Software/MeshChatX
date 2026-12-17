# SPDX-License-Identifier: 0BSD AND MIT

import asyncio
import contextlib
import hashlib
import json
import logging
import sys

import RNS

from meshchatx.src.backend.limited_bandwidth import limited_bandwidth_enabled
from meshchatx.src.backend.meshchat_utils import (
    hex_identifier_to_bytes,
    parse_lxmf_display_name,
    prefer_known_lxmf_display_name,
)
from meshchatx.src.backend.sideband_commands import SidebandCommands

logger = logging.getLogger("meshchatx")


class ReticulumMeshChatRuntimeHelpersMixin:
    async def _request_propagation_node_messages(self, context=None):
        ctx = context or self.current_context
        if not ctx or not ctx.message_router:
            return

        router = ctx.message_router

        def _request():
            try:
                router.request_messages_from_propagation_node(ctx.identity)
            except (EOFError, BrokenPipeError, ConnectionResetError, OSError):
                with contextlib.suppress(Exception):
                    router.propagation_transfer_state = router.PR_IDLE
                    router.propagation_transfer_progress = 0.0
            except Exception:
                logging.getLogger("meshchatx").exception(
                    "Propagation node message request failed",
                )

        await asyncio.to_thread(_request)
        await self.send_config_to_websocket_clients(context=ctx)

    async def _send_telemetry_tracking_request(self, dest_hash, context):
        """Send one tracked-peer request independently of the polling loop."""
        try:
            await self.send_message(
                destination_hash=dest_hash,
                content="",
                commands=[{SidebandCommands.TELEMETRY_REQUEST: 0}],
                delivery_method="opportunistic",
                no_display=False,
                context=context,
            )
        except Exception as exc:
            # The attempt has already been counted. A missing path or identity
            # is exactly the unanswered case the backoff ladder exists for.
            logger.debug(
                "Telemetry request to %s failed before/during send: %s",
                dest_hash,
                exc,
            )

    @staticmethod
    def _parse_bool(value):
        if value is None:
            return False
        if isinstance(value, str):
            return value.lower() == "true"
        return bool(value)

    # Coerce untrusted config input to int. Returns None when the value
    # cannot be converted so update_config can skip or fall back instead of
    # raising on None/strings/lists received via the websocket API.
    @staticmethod
    def _coerce_int(value):
        try:
            return int(value)
        except (TypeError, ValueError):
            return None

    @staticmethod
    def _coerce_float(value):
        try:
            return float(value)
        except (TypeError, ValueError):
            return None

    @staticmethod
    def _normalize_optional_hex_color(value):
        if value is None or value == "":
            return None
        if isinstance(value, str):
            trimmed = value.strip()
            if len(trimmed) == 7 and trimmed.startswith("#"):
                try:
                    int(trimmed[1:], 16)
                    return trimmed
                except ValueError:
                    return None
        return None

    def _own_nomad_destination_hashes(self) -> set:
        manager = getattr(self, "page_node_manager", None)
        if manager is None:
            return set()
        out = set()
        for node in getattr(manager, "nodes", {}).values():
            try:
                h = node.get_destination_hash()
            except Exception:
                h = None
            if h:
                out.add(str(h).lower())
        return out

    def archive_page(
        self,
        destination_hash: str,
        page_path: str,
        content: str,
        is_manual: bool = False,
        context=None,
    ):
        ctx = context or self.current_context
        if not ctx:
            return None
        return ctx.nomadnet_manager.archive_page(
            destination_hash,
            page_path,
            content,
            is_manual,
        )

    def get_archived_page_versions(self, destination_hash: str, page_path: str):
        return self.nomadnet_manager.get_archived_page_versions(
            destination_hash,
            page_path,
        )

    def flush_all_archived_pages(self):
        return self.nomadnet_manager.flush_all_archived_pages()

    async def _websocket_session_authorized(self, client) -> bool:
        if not self.auth_enabled:
            return True
        request = getattr(client, "_meshchatx_request", None)
        if request is None:
            request = getattr(client, "request", None)
        if request is None:
            return False
        try:
            session = await sys.modules["meshchatx.meshchat"].get_session(request)
        except Exception:
            return False
        identity_hash = self.identity.hash.hex() if self.identity else None
        return bool(
            session.get("authenticated", False)
            and identity_hash
            and session.get("identity_hash") == identity_hash
            and self._auth_session_epoch_valid(session),
        )

    # handle data received from websocket client
    async def on_websocket_data_received(self, client, data):
        from meshchatx.src.backend.http.ws.dispatch import dispatch_websocket_data

        await dispatch_websocket_data(self, client, data)

    def _track_rns_link_task(self, client, task: asyncio.Task) -> None:
        bucket = self._rns_link_tasks.get(client)
        if bucket is None:
            bucket = set()
            self._rns_link_tasks[client] = bucket
        bucket.add(task)
        task.add_done_callback(lambda t, c=client: self._untrack_rns_link_task(c, t))

    def _untrack_rns_link_task(self, client, task: asyncio.Task) -> None:
        bucket = self._rns_link_tasks.get(client)
        if not bucket:
            return
        bucket.discard(task)
        if not bucket:
            self._rns_link_tasks.pop(client, None)

    def _cancel_rns_link_tasks_for_client(self, client) -> None:
        bucket = self._rns_link_tasks.pop(client, None)
        if bucket:
            for task in bucket:
                if not task.done():
                    task.cancel()
        stale_keys = [k for k in self._rns_request_receipts if k[0] is client]
        for key in stale_keys:
            self._rns_request_receipts.pop(key, None)

    @staticmethod
    def _rns_link_parse_dest_aspect(data):
        dest_hex = data.get("destination_hash")
        aspect = data.get("aspect")
        if not dest_hex or not aspect:
            return None, None, "missing_destination_or_aspect"
        dest = hex_identifier_to_bytes(dest_hex if isinstance(dest_hex, str) else None)
        if dest is None or len(dest) != 16:
            return None, None, "invalid_destination_hash"
        return dest, aspect, None

    @staticmethod
    async def _rns_link_send(client, payload):
        from meshchatx.src.backend.websocket_runtime import send_str_on_client_loop

        try:
            await send_str_on_client_loop(client, json.dumps(payload))
        except Exception as e:
            print(f"rns.link reply failed: {e}")

    def update_lxmf_user_icon(
        self,
        destination_hash: str,
        icon_name: str,
        foreground_colour: str,
        background_colour: str,
        context=None,
    ):
        ctx = context or self.current_context
        if not ctx:
            return

        # ensure we're not storing the user's own icon with a peer's hash
        # only store icons for remote peers, not for the local user
        if (
            ctx.local_lxmf_destination
            and destination_hash == ctx.local_lxmf_destination.hexhash
        ):
            print(f"skipping icon update for local user's own hash: {destination_hash}")
            return

        # log
        print(
            f"updating lxmf user icon for {destination_hash} to icon_name={icon_name}, foreground_colour={foreground_colour}, background_colour={background_colour}",
        )

        ctx.database.misc.update_lxmf_user_icon(
            destination_hash,
            icon_name,
            foreground_colour,
            background_colour,
        )

    # get hash of current icon appearance configuration

    def get_current_icon_hash(self, context=None):
        ctx = context or self.current_context
        if not ctx:
            return None

        name = ctx.config.lxmf_user_icon_name.get()
        fg = ctx.config.lxmf_user_icon_foreground_colour.get()
        bg = ctx.config.lxmf_user_icon_background_colour.get()

        if not all([name, fg, bg]):
            return None

        data = f"{name}|{fg}|{bg}"
        return hashlib.sha256(data.encode()).hexdigest()

    def queue_crawler_task(
        self,
        destination_hash: str,
        page_path: str,
        context=None,
        force: bool = False,
    ):
        ctx = context or self.current_context
        if not ctx:
            return
        if limited_bandwidth_enabled(ctx.config):
            return
        crawler = getattr(ctx, "crawler_manager", None)
        if crawler and not force and not ctx.config.crawler_enabled.get():
            return
        if crawler:
            crawler.queue_if_allowed(
                destination_hash,
                page_path,
                depth=0,
                announced_recently=True,
                force=force,
            )
            return
        ctx.database.misc.upsert_crawl_task(destination_hash, page_path)

    # gets the custom display name a user has set for the provided destination hash
    def get_custom_destination_display_name(self, destination_hash: str):
        db_destination_display_name = self.database.announces.get_custom_display_name(
            destination_hash,
        )
        if db_destination_display_name is not None:
            return db_destination_display_name

        return None

    # get name to show for an lxmf conversation (from most recent announce app data)
    def get_lxmf_conversation_name(
        self,
        destination_hash,
        default_name: str | None = "Anonymous Peer",
    ):
        # Optimized to fetch only the needed announce
        lxmf_announce = self.database.announces.get_announce_by_hash(destination_hash)

        # if app data is available in database, it should be base64 encoded text that was announced
        # we will return the parsed lxmf display name as the conversation name
        announced = None
        if lxmf_announce is not None and lxmf_announce["app_data"] is not None:
            announced = parse_lxmf_display_name(
                app_data_base64=lxmf_announce["app_data"],
                default_value=None,
            )
        contact_name = None
        try:
            contact = self.database.contacts.get_contact_by_identity_hash(
                destination_hash,
            )
            if contact:
                contact_name = contact["name"]
        except Exception:
            contact_name = None
        return prefer_known_lxmf_display_name(
            announced,
            contact_name=contact_name,
            default=default_name or "Anonymous Peer",
        )

    # reads the lxmf display name from the provided base64 app data

    # returns true if the conversation has messages newer than the last read at timestamp
    def is_lxmf_conversation_unread(self, destination_hash):
        return self.database.messages.is_conversation_unread(destination_hash)

    # returns number of messages that failed to send in a conversation
    def lxmf_conversation_failed_messages_count(self, destination_hash: str):
        return self.database.messages.get_failed_messages_count(destination_hash)

    # find an interface by name
    @staticmethod
    def find_interface_by_name(name: str):
        for interface in RNS.Transport.interfaces:
            interface_name = str(interface)
            if name == interface_name:
                return interface

        return None
