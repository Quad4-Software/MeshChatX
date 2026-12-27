# SPDX-License-Identifier: 0BSD AND MIT

import contextlib
import logging
import sys
import threading
import time
from collections import deque

import LXMF
import RNS

from meshchatx.src.backend import reticulum_pathfinding
from meshchatx.src.backend.async_utils import AsyncUtils  # noqa: F401
from meshchatx.src.backend.lxmf_message_fields import (
    LxmfAudioField,
    LxmfFileAttachment,
    LxmfFileAttachmentsField,
    LxmfImageField,
)
from meshchatx.src.backend.lxmf_utils import (
    LXMF_APP_EXTENSIONS_FIELD,
    convert_lxmf_message_to_dict,
    extract_sideband_command_entries,
    lxmf_fields_dict,
)
from meshchatx.src.backend.meshchat_app_collaborator import get_lxmf_delivery
from meshchatx.src.backend.meshchat_lxmf_send import (
    ReticulumMeshChatLxmfSendMixin,
)
from meshchatx.src.backend.meshchat_lxmf_send_collaborator import LxmfSend
from meshchatx.src.backend.meshchat_rns_bootstrap import (
    _FAILED_PATH_REFRESH_COOLDOWN_S,
    _FAILED_PATH_REFRESH_MAX_PER_WINDOW,
    _FAILED_PATH_REFRESH_WINDOW_S,
)
from meshchatx.src.backend.meshchat_utils import (
    lxmf_signature_validated,
    normalize_hex_identifier,
    parse_lxmf_audio_field_value,
    parse_lxmf_file_attachments_field_value,
    parse_lxmf_image_field_value,
)
from meshchatx.src.backend.sideband_commands import SidebandCommands

logger = logging.getLogger("meshchatx")


class LxmfDelivery(LxmfSend):
    def handle_forwarding(self, lxmf_message: LXMF.LXMessage, context=None):
        try:
            run_async = sys.modules["meshchatx.meshchat"].AsyncUtils.run_async
            ctx = context or self.current_context
            if not ctx:
                return
            if not lxmf_signature_validated(lxmf_message):
                return

            source_hash = lxmf_message.source_hash.hex()
            destination_hash = lxmf_message.destination_hash.hex()

            # extract fields for potential forwarding
            lxmf_fields = lxmf_fields_dict(lxmf_message)
            image_field = None
            audio_field = None
            file_attachments_field = None

            if LXMF.FIELD_IMAGE in lxmf_fields:
                parsed_image = parse_lxmf_image_field_value(
                    lxmf_fields[LXMF.FIELD_IMAGE],
                )
                if parsed_image:
                    image_field = LxmfImageField(parsed_image[0], parsed_image[1])

            if LXMF.FIELD_AUDIO in lxmf_fields:
                parsed_audio = parse_lxmf_audio_field_value(
                    lxmf_fields[LXMF.FIELD_AUDIO],
                )
                if parsed_audio:
                    audio_field = LxmfAudioField(parsed_audio[0], parsed_audio[1])

            if LXMF.FIELD_FILE_ATTACHMENTS in lxmf_fields:
                parsed_files = parse_lxmf_file_attachments_field_value(
                    lxmf_fields[LXMF.FIELD_FILE_ATTACHMENTS],
                )
                if parsed_files:
                    attachments = [
                        LxmfFileAttachment(name, data) for name, data in parsed_files
                    ]
                    file_attachments_field = LxmfFileAttachmentsField(attachments)

            app_extensions = None
            if LXMF_APP_EXTENSIONS_FIELD in lxmf_fields and isinstance(
                lxmf_fields[LXMF_APP_EXTENSIONS_FIELD],
                dict,
            ):
                app_extensions = lxmf_fields[LXMF_APP_EXTENSIONS_FIELD]

            # check if this message is for an alias identity (REPLY PATH)
            mapping = ctx.database.messages.get_forwarding_mapping(
                alias_hash=destination_hash,
            )

            if mapping:
                # this is a reply from User C to User B (alias). Forward to User A.
                print(
                    f"Forwarding reply from {source_hash} back to original sender {mapping['original_sender_hash']}",
                )
                run_async(
                    self.send_message(
                        destination_hash=mapping["original_sender_hash"],
                        content=lxmf_message.content,
                        title=lxmf_message.title
                        if hasattr(lxmf_message, "title")
                        else "",
                        image_field=image_field,
                        audio_field=audio_field,
                        file_attachments_field=file_attachments_field,
                        app_extensions=app_extensions,
                        context=ctx,
                    ),
                )
                return

            # check if this message matches a forwarding rule (FORWARD PATH)
            # we check for rules that apply to the destination of this message
            rules = ctx.database.misc.get_forwarding_rules(
                identity_hash=destination_hash,
                active_only=True,
            )

            for rule in rules:
                # check source filter if set
                if (
                    rule["source_filter_hash"]
                    and rule["source_filter_hash"] != source_hash
                ):
                    continue

                # find or create mapping for this (Source, Final Recipient) pair
                mapping = ctx.forwarding_manager.get_or_create_mapping(
                    source_hash,
                    rule["forward_to_hash"],
                    destination_hash,
                )

                # forward to User C from Alias Identity
                print(
                    f"Forwarding message from {source_hash} to {rule['forward_to_hash']} via alias {mapping['alias_hash']}",
                )
                run_async(
                    self.send_message(
                        destination_hash=rule["forward_to_hash"],
                        content=lxmf_message.content,
                        title=lxmf_message.title
                        if hasattr(lxmf_message, "title")
                        else "",
                        sender_identity_hash=mapping["alias_hash"],
                        image_field=image_field,
                        audio_field=audio_field,
                        file_attachments_field=file_attachments_field,
                        app_extensions=app_extensions,
                        context=ctx,
                    ),
                )
        except Exception as e:
            print(f"Error in handle_forwarding: {e}")
            import traceback

            traceback.print_exc()

    def _merge_stored_path_fields_from_db(self, ctx, msg_hash_hex, msg_dict):
        try:
            row = ctx.database.messages.get_lxmf_message_by_hash(msg_hash_hex)
            if not row:
                return

            def _scalar_row_value(key):
                try:
                    if hasattr(row, "get"):
                        v = row.get(key)
                    elif hasattr(row, "keys") and key in row.keys():
                        v = row[key]
                    else:
                        return None
                except Exception:
                    return None
                if isinstance(v, (bool, int, float, str)):
                    return v
                return None

            hops = _scalar_row_value("path_hops_at_send")
            if hops is not None:
                msg_dict["path_hops_at_send"] = hops
            iface = _scalar_row_value("path_interface_at_send")
            if iface is not None:
                msg_dict["path_interface_at_send"] = iface
            pfm = _scalar_row_value("path_finding_measure")
            if pfm is not None:
                msg_dict["path_finding_measure"] = pfm
            prh = _scalar_row_value("path_row_hash_hex")
            if prh is not None:
                msg_dict["path_row_hash_hex"] = prh
        except Exception:
            pass

    def _reticulum_path_hops_and_interface_to_identity(self, ctx, identity_hash_bytes):
        if not identity_hash_bytes:
            return None, None
        try:
            destination_hash = (
                identity_hash_bytes
                if isinstance(identity_hash_bytes, (bytes, bytearray))
                else bytes.fromhex(str(identity_hash_bytes))
            )
        except Exception:
            return None, None
        destination_hash_hex = destination_hash.hex()
        local_hashes: set[str] = set()
        with contextlib.suppress(Exception):
            if ctx and ctx.identity:
                local_hashes.add(ctx.identity.hash.hex())
        with contextlib.suppress(Exception):
            if self.local_lxmf_destination is not None:
                local_hashes.add(self.local_lxmf_destination.hash.hex())
        with contextlib.suppress(Exception):
            if ctx and ctx.message_router:
                pdest = ctx.message_router.propagation_destination
                if pdest is not None and getattr(pdest, "hash", None):
                    local_hashes.add(pdest.hash.hex())

        if destination_hash_hex in local_hashes:
            return 0, "Local"
        if not RNS.Transport.has_path(destination_hash):
            return None, None
        hops = RNS.Transport.hops_to(destination_hash)
        reticulum = getattr(self, "reticulum", None)
        next_hop_bytes = None
        if reticulum is not None:
            next_hop_bytes = reticulum.get_next_hop(destination_hash)
        if next_hop_bytes is None:
            return None, None
        iface = (
            reticulum.get_next_hop_if_name(destination_hash)
            if reticulum is not None
            else None
        )
        return hops, iface

    def _maybe_store_path_at_send_for_lxmf(self, ctx, lxmf_message):
        try:
            msg_hash = lxmf_message.hash.hex()
            row = ctx.database.messages.get_lxmf_message_by_hash(msg_hash)
            if not row or row.get("path_hops_at_send") is not None:
                return
            if getattr(lxmf_message, "incoming", False):
                dest_bytes = lxmf_message.source_hash
            else:
                dest_bytes = lxmf_message.destination_hash
            hops, iface = self._reticulum_path_hops_and_interface_to_identity(
                ctx,
                dest_bytes,
            )
            if hops is None:
                return
            ctx.database.messages.set_lxmf_message_path_at_send_if_unset(
                msg_hash,
                hops,
                iface,
            )
        except Exception:
            pass

    def on_lxmf_sending_state_updated(self, lxmf_message, context=None):
        meshchat_mod = sys.modules["meshchatx.meshchat"]
        run_async = meshchat_mod.AsyncUtils.run_async
        ctx = context or self.current_context
        # Router callbacks can fire during/after identity teardown: a
        # stopped context must not write through its closed provider.
        if not ctx or not getattr(ctx, "running", True) or not ctx.database:
            return
        # self.reticulum is deleted and recreated by reload/recovery; a
        # callback holding an old context must not dereference the mutable
        # attribute after it is gone.
        reticulum = getattr(self, "reticulum", None)

        progress_pct = round(lxmf_message.progress * 100, 2)
        rssi = lxmf_message.rssi
        snr = lxmf_message.snr
        quality = lxmf_message.q
        if reticulum is not None:
            with contextlib.suppress(Exception):
                # The deadlined shared RPC can raise TimeoutError; missing
                # signal metrics must never skip the state update below.
                if rssi is None:
                    rssi = reticulum.get_packet_rssi(lxmf_message.hash)
                if snr is None:
                    snr = reticulum.get_packet_snr(lxmf_message.hash)
                if quality is None:
                    quality = reticulum.get_packet_q(lxmf_message.hash)

        try:
            ctx.database.messages.update_lxmf_message_state(
                message_hash=lxmf_message.hash.hex(),
                state=meshchat_mod.convert_lxmf_state_to_string(lxmf_message),
                progress=progress_pct,
                delivery_attempts=lxmf_message.delivery_attempts,
                next_delivery_attempt_at=getattr(
                    lxmf_message,
                    "next_delivery_attempt",
                    None,
                ),
                rssi=rssi,
                snr=snr,
                quality=quality,
                method=meshchat_mod.convert_lxmf_method_to_string(lxmf_message),
            )
        except Exception:
            if not getattr(ctx, "running", True):
                return
            raise
        self._maybe_store_path_at_send_for_lxmf(ctx, lxmf_message)

        msg_dict = meshchat_mod.convert_lxmf_message_to_dict(
            lxmf_message,
            include_attachments=False,
            reticulum=reticulum,
            message_router=ctx.message_router,
        )
        self._merge_stored_path_fields_from_db(ctx, lxmf_message.hash.hex(), msg_dict)

        run_async(
            self.websocket_broadcast(
                {
                    "type": "lxmf_message_state_updated",
                    "lxmf_message": msg_dict,
                },
            ),
        )

    def on_lxmf_sending_failed(self, lxmf_message, context=None):
        ctx = context if context is not None else self.current_context
        # Capture before the propagation fallback rewrites desired_method:
        # only a direct or opportunistic failure says anything about the
        # recipient path.
        was_failed = (
            lxmf_message.state == LXMF.LXMessage.FAILED
            and getattr(lxmf_message, "desired_method", None)
            != LXMF.LXMessage.PROPAGATED
            and not self._lxmf_message_is_telemetry(lxmf_message)
        )
        # check if this failed message should fall back to sending via a propagation node
        if (
            lxmf_message.state == LXMF.LXMessage.FAILED
            and hasattr(lxmf_message, "try_propagation_on_fail")
            and lxmf_message.try_propagation_on_fail
        ):
            self.send_failed_message_via_propagation_node(lxmf_message, context=ctx)

        # update state
        self.on_lxmf_sending_state_updated(lxmf_message, context=ctx)

        if was_failed:
            with contextlib.suppress(Exception):
                self._refresh_stale_path_after_failed_send(
                    lxmf_message.destination_hash,
                    context=ctx,
                )

    @staticmethod
    def _lxmf_message_is_telemetry(lxmf_message) -> bool:
        try:
            fields = getattr(lxmf_message, "fields", None)
            if not isinstance(fields, dict):
                return False
            if LXMF.FIELD_TELEMETRY in fields:
                return True
            stream_field = getattr(LXMF, "FIELD_TELEMETRY_STREAM", None)
            if stream_field is not None and stream_field in fields:
                return True
            for command in extract_sideband_command_entries(
                fields.get(LXMF.FIELD_COMMANDS),
            ):
                if (
                    (
                        isinstance(command, dict)
                        and (
                            SidebandCommands.TELEMETRY_REQUEST in command
                            or str(SidebandCommands.TELEMETRY_REQUEST) in command
                            or f"0x{SidebandCommands.TELEMETRY_REQUEST:02x}" in command
                        )
                    )
                    or (
                        isinstance(command, (list, tuple))
                        and SidebandCommands.TELEMETRY_REQUEST in command
                    )
                    or command == SidebandCommands.TELEMETRY_REQUEST
                ):
                    return True
            return False
        except Exception:
            return False

    def _refresh_stale_path_after_failed_send(self, destination_hash, context=None):
        if not destination_hash:
            return
        ctx = context if context is not None else self.current_context
        local = getattr(ctx, "local_lxmf_destination", None) if ctx else None
        local_hash = getattr(local, "hash", None)
        if local_hash is not None and bytes(destination_hash) == bytes(local_hash):
            return
        cooldowns = getattr(self, "_path_refresh_after_failed_send_at", None)
        if cooldowns is None:
            cooldowns = self._path_refresh_after_failed_send_at = {}
        last = cooldowns.get(bytes(destination_hash), float("-inf"))
        now = time.time()
        if now - last < _FAILED_PATH_REFRESH_COOLDOWN_S:
            return
        recent = getattr(self, "_path_refresh_after_failed_send_recent", None)
        if recent is None:
            recent = self._path_refresh_after_failed_send_recent = deque()
        while recent and now - recent[0] >= _FAILED_PATH_REFRESH_WINDOW_S:
            recent.popleft()
        if len(recent) >= _FAILED_PATH_REFRESH_MAX_PER_WINDOW:
            return
        if len(cooldowns) > 512:
            cooldowns.clear()
        cooldowns[bytes(destination_hash)] = now
        recent.append(now)
        logger.debug(
            "Failed send to %s, dropping stale path and requesting a fresh one",
            RNS.prettyhexrep(destination_hash),
        )
        if getattr(self, "reticulum", None):
            with contextlib.suppress(Exception):
                self.reticulum.drop_path(destination_hash)
        with contextlib.suppress(Exception):
            reticulum_pathfinding.request_path_rate_limited(destination_hash)

    def send_failed_message_via_propagation_node(
        self,
        lxmf_message: LXMF.LXMessage,
        context=None,
    ):
        ctx = context or self.current_context
        if not ctx or not getattr(ctx, "running", True):
            return

        # reset internal message state
        lxmf_message.packed = None
        lxmf_message.delivery_attempts = 0
        if hasattr(lxmf_message, "next_delivery_attempt"):
            del lxmf_message.next_delivery_attempt

        # resend message
        source_hash = lxmf_message.source_hash.hex()
        router = ctx.message_router
        if (
            ctx.forwarding_manager
            and source_hash in ctx.forwarding_manager.forwarding_routers
        ):
            router = ctx.forwarding_manager.forwarding_routers[source_hash]

        # Nothing to propagate to. handle_outbound raises IOError for a
        # propagated message with no configured node.
        if router is None or router.get_outbound_propagation_node() is None:
            # Clear the fallback flag so a failed send becomes terminal;
            # otherwise the progress poller loops forever at 1 Hz.
            lxmf_message.try_propagation_on_fail = False
            return

        # this message should now be sent via a propagation node
        lxmf_message.desired_method = LXMF.LXMessage.PROPAGATED
        lxmf_message.try_propagation_on_fail = False

        # process_outbound holds outbound_processing_lock and calls the
        # failed callback on that same thread. handle_outbound waits until
        # the lock is free, so calling it here deadlocks the router.
        lock = getattr(router, "outbound_processing_lock", None)
        if isinstance(lock, threading.Lock) and lock.locked():

            def _requeue_after_outbound_unlock():
                if not getattr(ctx, "running", True):
                    return
                try:
                    router.handle_outbound(lxmf_message)
                except Exception:
                    logger.exception(
                        "Propagation fallback failed to requeue message",
                    )

            threading.Thread(
                target=_requeue_after_outbound_unlock,
                name="lxmf-propagation-fallback",
                daemon=True,
            ).start()
            return

        router.handle_outbound(lxmf_message)

    def _is_self_lxmf_destination(self, destination_hash: str, context=None) -> bool:
        """True when destination_hash refers to this identity's own LXMF peer."""
        ctx = context or self.current_context
        if not ctx or not ctx.local_lxmf_destination:
            return False
        norm_dest = normalize_hex_identifier(destination_hash)
        if not norm_dest:
            return False
        local_lxmf = normalize_hex_identifier(ctx.local_lxmf_destination.hexhash)
        if norm_dest == local_lxmf:
            return True
        if ctx.identity:
            local_id = normalize_hex_identifier(ctx.identity.hash.hex())
            if norm_dest == local_id:
                return True
        try:
            resolved = self.get_lxmf_destination_hash_for_identity_hash(norm_dest)
            if resolved and normalize_hex_identifier(resolved) == local_lxmf:
                return True
        except Exception:
            pass
        return False

    def db_upsert_lxmf_message(
        self,
        lxmf_message: LXMF.LXMessage,
        is_spam: bool = False,
        attachments_stripped: bool = False,
        context=None,
        path_finding_measure: str | None = None,
        path_row_hash_hex: str | None = None,
        state_override: str | None = None,
        method_override: str | None = None,
    ):
        ctx = context or self.current_context
        if not ctx:
            return

        # convert lxmf message to dict
        lxmf_message_dict = convert_lxmf_message_to_dict(
            lxmf_message,
            reticulum=getattr(self, "reticulum", None),
            message_router=ctx.message_router,
        )
        if state_override is not None:
            lxmf_message_dict["state"] = state_override
        if method_override is not None:
            lxmf_message_dict["method"] = method_override
        lxmf_message_dict["is_spam"] = 1 if is_spam else 0
        lxmf_message_dict["attachments_stripped"] = 1 if attachments_stripped else 0
        if path_finding_measure is not None:
            lxmf_message_dict["path_finding_measure"] = path_finding_measure
        if path_row_hash_hex is not None:
            lxmf_message_dict["path_row_hash_hex"] = path_row_hash_hex

        # calculate peer hash. Direction decides the peer rather than comparing
        # source to the main identity: outbound copies sent via forwarding
        # aliases have a different source hash but are still our messages, so
        # the peer is the destination, not the alias.
        if lxmf_message_dict.get("is_incoming"):
            lxmf_message_dict["peer_hash"] = lxmf_message_dict["source_hash"]
        else:
            lxmf_message_dict["peer_hash"] = lxmf_message_dict["destination_hash"]

        try:
            ctx.database.messages.upsert_lxmf_message(lxmf_message_dict)
        except Exception:
            message_hash = getattr(lxmf_message, "hash", None)
            hash_label = message_hash.hex() if message_hash is not None else "unknown"
            logger.exception(
                "Failed to persist inbound LXMF message %s from %s",
                hash_label,
                lxmf_message_dict.get("source_hash", "unknown"),
            )
            raise

    def _lxmf_path_wait_seconds(self):
        return reticulum_pathfinding.lxmf_path_wait_cap_seconds()

    async def _await_transport_path(self, destination_hash_bytes: bytes):
        r = self.reticulum if hasattr(self, "reticulum") else None
        return await reticulum_pathfinding.await_transport_path_for_outbound_lxmf(
            r,
            destination_hash_bytes,
        )

    async def send_reaction(
        self,
        destination_hash: str,
        target_message_hash: str,
        emoji: str,
        context=None,
    ) -> LXMF.LXMessage:
        ctx = context or self.current_context
        if not ctx:
            raise RuntimeError("No identity context available for sending reaction")
        return await self.send_message(
            destination_hash=destination_hash,
            content="",
            delivery_method="opportunistic",
            reaction_to_hash=target_message_hash,
            reaction_emoji=emoji,
            context=context,
        )


class ReticulumMeshChatLxmfDeliveryMixin(ReticulumMeshChatLxmfSendMixin):
    def handle_forwarding(self, lxmf_message: LXMF.LXMessage, context=None):
        collab = get_lxmf_delivery(self)
        return LxmfDelivery.handle_forwarding(collab, lxmf_message, context)

    def _merge_stored_path_fields_from_db(self, ctx, msg_hash_hex, msg_dict):
        collab = get_lxmf_delivery(self)
        return LxmfDelivery._merge_stored_path_fields_from_db(
            collab, ctx, msg_hash_hex, msg_dict
        )

    def _reticulum_path_hops_and_interface_to_identity(self, ctx, identity_hash_bytes):
        collab = get_lxmf_delivery(self)
        return LxmfDelivery._reticulum_path_hops_and_interface_to_identity(
            collab, ctx, identity_hash_bytes
        )

    def _maybe_store_path_at_send_for_lxmf(self, ctx, lxmf_message):
        collab = get_lxmf_delivery(self)
        return LxmfDelivery._maybe_store_path_at_send_for_lxmf(
            collab, ctx, lxmf_message
        )

    def on_lxmf_sending_state_updated(self, lxmf_message, context=None):
        collab = get_lxmf_delivery(self)
        return LxmfDelivery.on_lxmf_sending_state_updated(collab, lxmf_message, context)

    def on_lxmf_sending_failed(self, lxmf_message, context=None):
        collab = get_lxmf_delivery(self)
        return LxmfDelivery.on_lxmf_sending_failed(collab, lxmf_message, context)

    @staticmethod
    def _lxmf_message_is_telemetry(lxmf_message) -> bool:
        return LxmfDelivery._lxmf_message_is_telemetry(lxmf_message)

    def _refresh_stale_path_after_failed_send(self, destination_hash, context=None):
        collab = get_lxmf_delivery(self)
        return LxmfDelivery._refresh_stale_path_after_failed_send(
            collab, destination_hash, context
        )

    def send_failed_message_via_propagation_node(
        self, lxmf_message: LXMF.LXMessage, context=None
    ):
        collab = get_lxmf_delivery(self)
        return LxmfDelivery.send_failed_message_via_propagation_node(
            collab, lxmf_message, context
        )

    def _is_self_lxmf_destination(self, destination_hash: str, context=None) -> bool:
        collab = get_lxmf_delivery(self)
        return LxmfDelivery._is_self_lxmf_destination(collab, destination_hash, context)

    def db_upsert_lxmf_message(
        self,
        lxmf_message: LXMF.LXMessage,
        is_spam: bool = False,
        attachments_stripped: bool = False,
        context=None,
        path_finding_measure: str | None = None,
        path_row_hash_hex: str | None = None,
        state_override: str | None = None,
        method_override: str | None = None,
    ):
        collab = get_lxmf_delivery(self)
        return LxmfDelivery.db_upsert_lxmf_message(
            collab,
            lxmf_message,
            is_spam,
            attachments_stripped,
            context,
            path_finding_measure,
            path_row_hash_hex,
            state_override,
            method_override,
        )

    def _lxmf_path_wait_seconds(self):
        collab = get_lxmf_delivery(self)
        return LxmfDelivery._lxmf_path_wait_seconds(collab)

    async def _await_transport_path(self, destination_hash_bytes: bytes):
        collab = get_lxmf_delivery(self)
        return await LxmfDelivery._await_transport_path(collab, destination_hash_bytes)

    async def send_reaction(
        self, destination_hash: str, target_message_hash: str, emoji: str, context=None
    ) -> LXMF.LXMessage:
        collab = get_lxmf_delivery(self)
        return await LxmfDelivery.send_reaction(
            collab, destination_hash, target_message_hash, emoji, context
        )
