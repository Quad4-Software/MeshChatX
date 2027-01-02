# SPDX-License-Identifier: 0BSD AND MIT

import asyncio
import base64
import contextlib
import logging
import sys
import time

import LXMF
import RNS

from meshchatx.src.backend.async_utils import AsyncUtils
from meshchatx.src.backend.auto_resend_guard import (
    AUTO_RESEND_COOLDOWN_SECONDS,
    MAX_AUTO_RESEND_ATTEMPTS,
    RECENT_SAME_CONTENT_SECONDS,
    cooldown_until,
    fields_have_attachments,
    fields_with_auto_resend_count,
    is_feature_only_message,
    next_attempt_count,
    parse_fields_dict,
    should_skip_for_budget,
)
from meshchatx.src.backend.database.telemetry import (
    TELEMETRY_MAX_FUTURE_SEC,
    TELEMETRY_MAX_PAST_SEC,
)
from meshchatx.src.backend.lxmf_message_fields import (
    LxmfAudioField,
    LxmfFileAttachment,
    LxmfFileAttachmentsField,
    LxmfImageField,
)
from meshchatx.src.backend.lxmf_utils import (
    is_lxmf_outbound_progress_terminal,
)
from meshchatx.src.backend.memory_pressure import (
    ANNOUNCE_RATE_HARD_CAP,
    prune_announce_timestamps,
)
from meshchatx.src.backend.telemetry_utils import Telemeter
from meshchatx.src.backend.websocket_runtime import app_has_ws_topic_subscribers

logger = logging.getLogger("meshchatx")


def _notify_auto_propagation(ctx, app_data) -> None:
    manager = getattr(ctx, "auto_propagation_manager", None)
    notify = getattr(manager, "notify_propagation_announce", None)
    if callable(notify):
        try:
            notify(app_data)
        except Exception:
            pass


class ReticulumMeshChatAnnounceIngressMixin:
    def process_incoming_telemetry(
        self,
        source_hash,
        telemetry_data,
        lxmf_message,
        timestamp_override=None,
        context=None,
    ):
        ctx = context or self.current_context
        if not ctx:
            return

        try:
            unpacked = Telemeter.from_packed(telemetry_data)
            if unpacked:
                timestamp = timestamp_override or (
                    unpacked["time"]["utc"] if "time" in unpacked else int(time.time())
                )
                # Remote-controlled timestamps: clamp to a sane window
                # around now so a peer cannot poison ordering with absurd
                # values or flood the UNIQUE(destination_hash, timestamp)
                # key space.
                now_ts = time.time()
                timestamp = min(
                    max(timestamp, now_ts - TELEMETRY_MAX_PAST_SEC),
                    now_ts + TELEMETRY_MAX_FUTURE_SEC,
                )

                # physical link info
                def _packet_metric(name):
                    try:
                        fn = getattr(getattr(self, "reticulum", None), name, None)
                        return fn(lxmf_message.hash) if fn else None
                    except Exception:
                        return None

                physical_link = {
                    "rssi": _packet_metric("get_packet_rssi"),
                    "snr": _packet_metric("get_packet_snr"),
                    "q": _packet_metric("get_packet_q"),
                }

                ctx.database.telemetry.upsert_telemetry(
                    destination_hash=source_hash,
                    timestamp=timestamp,
                    data=telemetry_data,
                    received_from=ctx.local_lxmf_destination.hexhash,
                    physical_link=physical_link,
                )
                ctx.database.telemetry.mark_response_received(source_hash)

                # broadcast telemetry update via websocket
                AsyncUtils.run_async(
                    self.websocket_broadcast(
                        {
                            "type": "lxmf.telemetry",
                            "destination_hash": source_hash,
                            "timestamp": timestamp,
                            "telemetry": unpacked,
                            "physical_link": physical_link,
                            "is_tracking": ctx.database.telemetry.is_tracking(
                                source_hash,
                            ),
                        },
                    ),
                )
        except Exception as e:
            print(f"Error processing incoming telemetry: {e}")

    def _resolve_location_for_telemetry(self):
        """Return coords for mesh telemetry auto-reply, or (None, None).

        Only explicit manual coordinates may be answered over LXMF. Browser
        geolocation is client-side only. Map default center must never be
        shipped as if it were the operator's location.
        """
        location_source = self.config.location_source.get()
        if location_source == "manual":
            lat = self.config.location_manual_lat.get()
            lon = self.config.location_manual_lon.get()
            return lat, lon
        return None, None

    def handle_telemetry_request(self, to_addr_hash: str):
        lat, lon = self._resolve_location_for_telemetry()

        if lat is None or lon is None:
            print(
                f"Cannot respond to telemetry request from {to_addr_hash}: No location set",
            )
            return

        try:
            location = {
                "latitude": float(lat),
                "longitude": float(lon),
                "altitude": 0,
                "speed": 0,
                "bearing": 0,
                "accuracy": 0,
                "last_update": int(time.time()),
            }

            telemetry_data = Telemeter.pack(location=location)

            AsyncUtils.run_async(
                self.send_message(
                    destination_hash=to_addr_hash,
                    content="",
                    telemetry_data=telemetry_data,
                    delivery_method="opportunistic",
                    no_display=False,
                ),
            )
        except Exception as e:
            print(f"Failed to respond to telemetry request: {e}")

    async def handle_lxmf_message_progress(self, lxmf_message, context=None):
        ctx = context or self.current_context
        if not ctx:
            return
        meshchat_mod = sys.modules["meshchatx.meshchat"]

        # Dirty-check gate for the 1 Hz persistence below: an unconditional
        # update per tick costs one UPDATE plus a conversation-summary
        # rewrite per second for as long as a message is in flight (a slow
        # 5-minute outbound transfer was ~600 write transactions). The
        # websocket broadcast still runs every tick so UI progress bars
        # stay smooth; only the SQLite write is skipped when nothing
        # material changed. Loop-local on purpose: concurrent messages
        # each track their own last-persisted state, no shared state.
        last_persisted = None
        last_persist_key = None
        persist_key_since = None
        should_update_message = True
        while should_update_message:
            # The loop can outlive its identity: teardown closes the
            # context database and reload/recover can delete
            # getattr(self, "reticulum", None), so re-check liveness each iteration and
            # snapshot the instance instead of dereferencing the mutable
            # attribute mid-callback.
            if not ctx.running:
                break
            reticulum = getattr(self, "reticulum", None)
            try:
                terminal = is_lxmf_outbound_progress_terminal(lxmf_message)
                progress_pct = round(lxmf_message.progress * 100, 2)
                state = meshchat_mod.convert_lxmf_state_to_string(lxmf_message)
                delivery_attempts = lxmf_message.delivery_attempts
                next_delivery_attempt_at = getattr(
                    lxmf_message,
                    "next_delivery_attempt",
                    None,
                )
                method = meshchat_mod.convert_lxmf_method_to_string(lxmf_message)

                # Whole-percent progress floor: sub-percent movement is
                # broadcast but not persisted. State, delivery-attempt,
                # next-attempt and method changes always persist, as do
                # the first iteration and any terminal iteration.
                persist_key = (
                    state,
                    int(progress_pct),
                    delivery_attempts,
                    next_delivery_attempt_at,
                    method,
                )
                if last_persist_key is None or persist_key != last_persist_key:
                    last_persist_key = persist_key
                    persist_key_since = time.monotonic()
                elif (
                    not terminal
                    and persist_key_since is not None
                    and time.monotonic() - persist_key_since
                    >= self.LXMF_OUTBOUND_PROGRESS_STUCK_SECONDS
                ):
                    lxmf_message.state = LXMF.LXMessage.FAILED
                    terminal = True
                    state = "failed"
                if last_persisted is None or terminal or persist_key != last_persisted:
                    ctx.database.messages.update_lxmf_message_state(
                        message_hash=lxmf_message.hash.hex(),
                        state=state,
                        progress=progress_pct,
                        delivery_attempts=delivery_attempts,
                        next_delivery_attempt_at=next_delivery_attempt_at,
                        method=method,
                    )
                    last_persisted = persist_key
                self._maybe_store_path_at_send_for_lxmf(ctx, lxmf_message)

                msg_dict = meshchat_mod.convert_lxmf_message_to_dict(
                    lxmf_message,
                    include_attachments=False,
                    reticulum=reticulum,
                    message_router=ctx.message_router,
                )
                self._merge_stored_path_fields_from_db(
                    ctx,
                    lxmf_message.hash.hex(),
                    msg_dict,
                )

                await self.websocket_broadcast(
                    {
                        "type": "lxmf_message_state_updated",
                        "lxmf_message": msg_dict,
                    },
                )
            except Exception:
                # A torn-down context raises through the closed provider;
                # only keep polling while the identity is still live.
                if not ctx.running:
                    break
                raise

            # check if we should stop updating
            if is_lxmf_outbound_progress_terminal(lxmf_message):
                if terminal:
                    should_update_message = False
                # else: the transition happened mid-iteration, so this
                # iteration may have skipped the write. Loop once more
                # immediately (no sleep); the top-of-loop terminal check
                # then forces the final state to persist before exit.
            else:
                await asyncio.sleep(1)

    def _note_announce_timestamp(self) -> None:
        now = time.time()
        self.announce_timestamps.append(now)
        if (
            now - getattr(self, "_last_announce_ts_prune", 0.0) >= 15.0
            or len(self.announce_timestamps) >= ANNOUNCE_RATE_HARD_CAP + 1024
        ):
            self.announce_timestamps = prune_announce_timestamps(
                self.announce_timestamps,
                now=now,
            )
            self._last_announce_ts_prune = now

    def on_telephone_announce_received(
        self,
        aspect,
        destination_hash,
        announced_identity,
        app_data,
        announce_packet_hash,
        context=None,
    ):
        """Handle lxst.telephony announces (synchronous Reticulum callback)."""
        ctx = context or self.current_context
        if not ctx or not ctx.running or not ctx.announce_manager or not ctx.database:
            return
        identity_hash = announced_identity.hash.hex()
        verdict = ctx.announce_manager.classify_announce(
            destination_hash,
            identity_hash,
        )
        if verdict == "blocked":
            logger.debug(
                "Dropping telephone announce from blocked source: %s",
                identity_hash,
            )
            _rns = getattr(self, "reticulum", None)
            if _rns is not None:
                _rns.drop_path(destination_hash)
            return

        if not ctx.announce_manager.is_storing_announce_for_aspect(aspect):
            return

        logger.debug(
            "Received an announce from %s for [lxst.telephony]",
            RNS.prettyhexrep(destination_hash),
        )

        # track announce timestamp
        self._note_announce_timestamp()

        if verdict == "background":
            ctx.announce_manager.upsert_announce(
                getattr(self, "reticulum", None),
                announced_identity,
                destination_hash,
                aspect,
                app_data,
                announce_packet_hash,
                defer=True,
            )
            if app_has_ws_topic_subscribers(self, "announce"):
                self._broadcast_announce_event(
                    self.build_pending_announce_dict(
                        aspect,
                        destination_hash,
                        announced_identity,
                        app_data,
                        announce_packet_hash,
                    ),
                )
            return

        # upsert announce to database
        ctx.announce_manager.upsert_announce(
            getattr(self, "reticulum", None),
            announced_identity,
            destination_hash,
            aspect,
            app_data,
            announce_packet_hash,
        )

        # find announce from database
        announce = ctx.database.announces.get_announce_by_hash(destination_hash.hex())
        if not announce:
            return

        # send database announce to all websocket clients
        if app_has_ws_topic_subscribers(self, "announce"):
            AsyncUtils.run_async(
                self.websocket_broadcast(
                    {
                        "type": "announce",
                        "announce": self.convert_db_announce_to_dict(announce),
                    },
                ),
            )

    def on_lxmf_announce_received(
        self,
        aspect,
        destination_hash,
        announced_identity,
        app_data,
        announce_packet_hash,
        context=None,
    ):
        """Handle lxmf.delivery announces (synchronous Reticulum callback)."""
        ctx = context or self.current_context
        if not ctx or not ctx.running or not ctx.announce_manager or not ctx.database:
            return

        # check if announced identity or its hash is missing
        if not announced_identity or not announced_identity.hash:
            logger.debug(
                "Dropping announce with missing identity or hash: %s",
                RNS.prettyhexrep(destination_hash),
            )
            return

        # check if source is blocked - drop announce and path if blocked
        identity_hash = announced_identity.hash.hex()
        verdict = ctx.announce_manager.classify_announce(
            destination_hash,
            identity_hash,
        )
        if verdict == "blocked":
            logger.debug(
                "Dropping announce from blocked source: %s",
                identity_hash,
            )
            _rns = getattr(self, "reticulum", None)
            if _rns is not None:
                _rns.drop_path(destination_hash)
            return

        if not ctx.announce_manager.is_storing_announce_for_aspect(aspect):
            return

        logger.debug(
            "Received an announce from %s for [lxmf.delivery]",
            RNS.prettyhexrep(destination_hash),
        )

        # track announce timestamp
        self._note_announce_timestamp()

        if verdict == "background":
            ctx.announce_manager.upsert_announce(
                getattr(self, "reticulum", None),
                announced_identity,
                destination_hash,
                aspect,
                app_data,
                announce_packet_hash,
                defer=True,
            )
            if app_has_ws_topic_subscribers(self, "announce"):
                self._broadcast_announce_event(
                    self.build_pending_announce_dict(
                        aspect,
                        destination_hash,
                        announced_identity,
                        app_data,
                        announce_packet_hash,
                    ),
                )
            return

        # upsert announce to database
        ctx.announce_manager.upsert_announce(
            getattr(self, "reticulum", None),
            announced_identity,
            destination_hash,
            aspect,
            app_data,
            announce_packet_hash,
        )

        # find announce from database
        announce = ctx.database.announces.get_announce_by_hash(destination_hash.hex())
        if not announce:
            return

        # send database announce to all websocket clients
        if app_has_ws_topic_subscribers(self, "announce"):
            AsyncUtils.run_async(
                self.websocket_broadcast(
                    {
                        "type": "announce",
                        "announce": self.convert_db_announce_to_dict(announce),
                    },
                ),
            )

        # resend all failed messages that were intended for this destination
        if ctx.config.auto_resend_failed_messages_when_announce_received.get():
            try:
                path_ready = RNS.Transport.has_path(destination_hash)
            except Exception:
                path_ready = False
            if path_ready:
                AsyncUtils.run_async(
                    self.resend_failed_messages_for_destination(
                        destination_hash.hex(),
                        context=ctx,
                    ),
                )

    def on_lxmf_propagation_announce_received(
        self,
        aspect,
        destination_hash,
        announced_identity,
        app_data,
        announce_packet_hash,
        context=None,
    ):
        """Handle lxmf.propagation announces (synchronous Reticulum callback)."""
        ctx = context or self.current_context
        if not ctx or not ctx.running or not ctx.announce_manager or not ctx.database:
            return

        if not announced_identity or not announced_identity.hash:
            logger.debug(
                "Dropping propagation announce with missing identity or hash: %s",
                RNS.prettyhexrep(destination_hash),
            )
            return

        verdict = ctx.announce_manager.classify_announce(
            destination_hash,
            getattr(announced_identity, "hash", None),
        )
        if verdict == "blocked":
            _rns = getattr(self, "reticulum", None)
            if _rns is not None:
                _rns.drop_path(destination_hash)
            return

        if not ctx.announce_manager.is_storing_announce_for_aspect(aspect):
            return

        logger.debug(
            "Received an announce from %s for [lxmf.propagation]",
            RNS.prettyhexrep(destination_hash),
        )

        # track announce timestamp
        self._note_announce_timestamp()

        if verdict == "background":
            ctx.announce_manager.upsert_announce(
                getattr(self, "reticulum", None),
                announced_identity,
                destination_hash,
                aspect,
                app_data,
                announce_packet_hash,
                defer=True,
            )
            _notify_auto_propagation(ctx, app_data)
            if app_has_ws_topic_subscribers(self, "announce"):
                self._broadcast_announce_event(
                    self.build_pending_announce_dict(
                        aspect,
                        destination_hash,
                        announced_identity,
                        app_data,
                        announce_packet_hash,
                    ),
                )
            return

        # upsert announce to database
        ctx.announce_manager.upsert_announce(
            getattr(self, "reticulum", None),
            announced_identity,
            destination_hash,
            aspect,
            app_data,
            announce_packet_hash,
        )
        _notify_auto_propagation(ctx, app_data)

        # find announce from database
        announce = ctx.database.announces.get_announce_by_hash(destination_hash.hex())
        if not announce:
            return

        # send database announce to all websocket clients
        if app_has_ws_topic_subscribers(self, "announce"):
            AsyncUtils.run_async(
                self.websocket_broadcast(
                    {
                        "type": "announce",
                        "announce": self.convert_db_announce_to_dict(announce),
                    },
                ),
            )

    async def resend_failed_messages_for_destination(
        self,
        destination_hash: str,
        context=None,
    ):
        ctx = context or self.current_context
        if not ctx:
            return

        identity_key = ""
        try:
            if ctx.identity is not None and getattr(ctx.identity, "hash", None):
                identity_key = ctx.identity.hash.hex()
        except Exception:
            identity_key = destination_hash

        lock = self._auto_resend_coordinator.lock_for(identity_key, destination_hash)
        async with lock:
            lookup_hash = destination_hash
            try:
                resolved = await asyncio.to_thread(
                    self.get_lxmf_destination_hash_for_identity_hash,
                    destination_hash,
                )
                if isinstance(resolved, str) and resolved.strip():
                    lookup_hash = resolved.strip()
            except Exception:
                lookup_hash = destination_hash

            failed_messages = await asyncio.to_thread(
                ctx.database.messages.get_failed_messages_for_destination,
                lookup_hash,
            )
            now = time.time()
            resent = 0
            budget_skipped = 0

            def _prepare_failed_resend(failed_message):
                message_hash = failed_message.get("hash")
                if not message_hash:
                    return None

                if should_skip_for_budget(
                    failed_message.get("fields"),
                    max_attempts=MAX_AUTO_RESEND_ATTEMPTS,
                ):
                    return "budget"

                if ctx.database.messages.has_recent_outbound_with_content(
                    lookup_hash,
                    failed_message.get("content"),
                    within_seconds=RECENT_SAME_CONTENT_SECONDS,
                    now=now,
                ):
                    return None

                fields = parse_fields_dict(failed_message.get("fields"))
                if is_feature_only_message(
                    failed_message.get("content"),
                    failed_message.get("title"),
                    fields,
                ) and not ctx.database.messages.has_incoming_feature_message(
                    lookup_hash,
                ):
                    # Feature-only payloads (commands, reactions,
                    # telemetry) are meaningless to peers that never
                    # sent one back; do not spend resend attempts.
                    return None

                allow_attachments = ctx.config.allow_auto_resending_failed_messages_with_attachments.get()
                if not allow_attachments and fields_have_attachments(fields):
                    print(
                        "Not resending failed message with attachments, as setting is disabled",
                    )
                    return None

                claimed = (
                    ctx.database.messages.try_claim_failed_message_for_auto_resend(
                        message_hash,
                        cooldown_until=cooldown_until(
                            now,
                            seconds=AUTO_RESEND_COOLDOWN_SECONDS,
                        ),
                        now=now,
                    )
                )
                if not claimed:
                    return None

                # Count the attempt before parsing fields: a malformed
                # attachment must still spend resend budget, or it gets
                # reclaimed forever.
                attempt = next_attempt_count(failed_message.get("fields"))
                ctx.database.messages.set_message_fields_json(
                    message_hash,
                    fields_with_auto_resend_count(
                        failed_message.get("fields"),
                        attempt,
                    ),
                )

                # parse image field
                image_field = None
                if "image" in fields and isinstance(fields.get("image"), dict):
                    image_field = LxmfImageField(
                        fields["image"]["image_type"],
                        base64.b64decode(fields["image"]["image_bytes"]),
                    )

                # parse audio field
                audio_field = None
                if "audio" in fields and isinstance(fields.get("audio"), dict):
                    audio_field = LxmfAudioField(
                        fields["audio"]["audio_mode"],
                        base64.b64decode(fields["audio"]["audio_bytes"]),
                    )

                # parse file attachments field
                file_attachments_field = None
                if "file_attachments" in fields and isinstance(
                    fields.get("file_attachments"),
                    list,
                ):
                    file_attachments = [
                        LxmfFileAttachment(
                            file_attachment["file_name"],
                            base64.b64decode(file_attachment["file_bytes"]),
                        )
                        for file_attachment in fields["file_attachments"]
                        if isinstance(file_attachment, dict)
                    ]
                    file_attachments_field = LxmfFileAttachmentsField(
                        file_attachments,
                    )

                return {
                    "message_hash": message_hash,
                    "attempt": attempt,
                    "image_field": image_field,
                    "audio_field": audio_field,
                    "file_attachments_field": file_attachments_field,
                    "failed_message": failed_message,
                }

            def _finalize_failed_resend(message_hash, new_message, attempt):
                new_hash = new_message.hash.hex()
                if new_hash != message_hash:
                    ctx.database.messages.delete_lxmf_message_by_hash(message_hash)
                    replaced = True
                else:
                    # An identical resend carries the original hash. The
                    # upsert's terminal-state guard keeps the row marked
                    # failed, so replace it to reopen delivery tracking.
                    ctx.database.messages.delete_lxmf_message_by_hash(message_hash)
                    self.db_upsert_lxmf_message(new_message, context=ctx)
                    replaced = False
                ctx.database.messages.set_auto_resend_count_on_message(
                    new_hash,
                    attempt,
                )
                return new_hash, replaced

            for failed_message in failed_messages:
                try:
                    prepared = await asyncio.to_thread(
                        _prepare_failed_resend,
                        failed_message,
                    )
                    if prepared == "budget":
                        budget_skipped += 1
                        continue
                    if not isinstance(prepared, dict):
                        continue

                    message_hash = prepared["message_hash"]
                    attempt = prepared["attempt"]
                    failed_message = prepared["failed_message"]

                    # send new message with failed message content. Title
                    # and timestamp carry over so a payload that rebuilds
                    # identically keeps the original message hash and
                    # dedupes at receivers and propagation nodes.
                    new_message = await self.send_message(
                        failed_message["destination_hash"],
                        failed_message["content"],
                        image_field=prepared["image_field"],
                        audio_field=prepared["audio_field"],
                        file_attachments_field=prepared["file_attachments_field"],
                        title=failed_message.get("title") or "",
                        timestamp=failed_message.get("timestamp"),
                        context=ctx,
                    )

                    # Only drop the old failed row after a replacement was queued.
                    if (
                        new_message is None
                        or getattr(new_message, "hash", None) is None
                    ):
                        continue

                    _new_hash, replaced = await asyncio.to_thread(
                        _finalize_failed_resend,
                        message_hash,
                        new_message,
                        attempt,
                    )
                    if replaced:
                        # tell all websocket clients that old failed message was deleted so it can remove from ui
                        await self.websocket_broadcast(
                            {
                                "type": "lxmf_message_deleted",
                                "hash": message_hash,
                            },
                        )
                    resent += 1

                except Exception as e:
                    print("Error resending failed message: " + str(e))

            if resent:
                logger.debug(
                    "Auto-resend dispatched %d failed message(s) to %s",
                    resent,
                    destination_hash,
                )
            if budget_skipped:
                # Rate limited per destination so a busy announce peer does
                # not turn one stuck mailbox into a log flood.
                key = "lxmf:" + destination_hash
                last = self._auto_resend_warned_at.get(key, float("-inf"))
                if time.time() - last >= 300.0:
                    if len(self._auto_resend_warned_at) > 512:
                        self._auto_resend_warned_at.clear()
                    self._auto_resend_warned_at[key] = time.time()
                    logger.warning(
                        "Auto-resend budget exhausted for %d message(s) to %s, "
                        "manual retry required",
                        budget_skipped,
                        destination_hash,
                    )

    def on_rrc_hub_announce_received(
        self,
        aspect,
        destination_hash,
        announced_identity,
        app_data,
        announce_packet_hash,
        context=None,
    ):
        """Handle Relay Chat rrc.hub announces for hub discovery."""
        ctx = context or self.current_context
        if not ctx or not ctx.running or not ctx.announce_manager or not ctx.database:
            return
        if ctx.config and not ctx.config.rrc_enabled.get():
            return

        identity_hash = announced_identity.hash.hex()
        verdict = ctx.announce_manager.classify_announce(
            destination_hash,
            identity_hash,
        )
        if verdict == "blocked":
            logger.debug(
                "Dropping rrc.hub announce from blocked source: %s",
                identity_hash,
            )
            _rns = getattr(self, "reticulum", None)
            if _rns is not None:
                _rns.drop_path(destination_hash)
            return

        # A fresh announce proves the hub is still on the network. Let a
        # configured hub reset its reconnect backoff so recovery is quick
        # once a previously unreachable hub comes back.
        rrc = ctx.rrc_manager
        if rrc is not None and ctx is self.current_context:
            with contextlib.suppress(Exception):
                hub = rrc.find_hub_by_hex(destination_hash.hex())
                if hub is not None:
                    hub.note_hub_announce()

        if not ctx.announce_manager.is_storing_announce_for_aspect(aspect):
            return

        logger.debug(
            "Received an announce from %s for [rrc.hub]",
            RNS.prettyhexrep(destination_hash),
        )

        self._note_announce_timestamp()

        if verdict == "background":
            ctx.announce_manager.upsert_announce(
                getattr(self, "reticulum", None),
                announced_identity,
                destination_hash,
                aspect,
                app_data,
                announce_packet_hash,
                defer=True,
            )
            if app_has_ws_topic_subscribers(self, "announce"):
                self._broadcast_announce_event(
                    self.build_pending_announce_dict(
                        aspect,
                        destination_hash,
                        announced_identity,
                        app_data,
                        announce_packet_hash,
                    ),
                )
            return

        ctx.announce_manager.upsert_announce(
            getattr(self, "reticulum", None),
            announced_identity,
            destination_hash,
            aspect,
            app_data,
            announce_packet_hash,
        )

        announce = ctx.database.announces.get_announce_by_hash(destination_hash.hex())
        if not announce:
            return

        if app_has_ws_topic_subscribers(self, "announce"):
            AsyncUtils.run_async(
                self.websocket_broadcast(
                    {
                        "type": "announce",
                        "announce": self.convert_db_announce_to_dict(announce),
                    },
                ),
            )

    def on_nomadnet_node_announce_received(
        self,
        aspect,
        destination_hash,
        announced_identity,
        app_data,
        announce_packet_hash,
        context=None,
    ):
        """Handle nomadnetwork.node announces (synchronous Reticulum callback)."""
        ctx = context or self.current_context
        if not ctx or not ctx.running or not ctx.announce_manager or not ctx.database:
            return

        # check if source is blocked - drop announce and path if blocked
        identity_hash = announced_identity.hash.hex()
        verdict = ctx.announce_manager.classify_announce(
            destination_hash,
            identity_hash,
        )
        if verdict == "blocked":
            logger.debug(
                "Dropping announce from blocked source: %s",
                identity_hash,
            )
            _rns = getattr(self, "reticulum", None)
            if _rns is not None:
                _rns.drop_path(destination_hash)
            return

        if not ctx.announce_manager.is_storing_announce_for_aspect(aspect):
            return

        logger.debug(
            "Received an announce from %s for [nomadnetwork.node]",
            RNS.prettyhexrep(destination_hash),
        )

        # track announce timestamp
        self._note_announce_timestamp()

        if verdict == "background":
            ctx.announce_manager.upsert_announce(
                getattr(self, "reticulum", None),
                announced_identity,
                destination_hash,
                aspect,
                app_data,
                announce_packet_hash,
                defer=True,
            )
            if app_has_ws_topic_subscribers(self, "announce"):
                self._broadcast_announce_event(
                    self.build_pending_announce_dict(
                        aspect,
                        destination_hash,
                        announced_identity,
                        app_data,
                        announce_packet_hash,
                    ),
                )
            self.queue_crawler_task(
                destination_hash.hex(),
                ctx.config.nomad_default_page_path.get() or "/page/index.mu",
                context=ctx,
            )
            return

        # upsert announce to database
        ctx.announce_manager.upsert_announce(
            getattr(self, "reticulum", None),
            announced_identity,
            destination_hash,
            aspect,
            app_data,
            announce_packet_hash,
        )

        # find announce from database
        announce = ctx.database.announces.get_announce_by_hash(destination_hash.hex())
        if not announce:
            return

        # send database announce to all websocket clients
        if app_has_ws_topic_subscribers(self, "announce"):
            AsyncUtils.run_async(
                self.websocket_broadcast(
                    {
                        "type": "announce",
                        "announce": self.convert_db_announce_to_dict(announce),
                    },
                ),
            )

        self.queue_crawler_task(
            destination_hash.hex(),
            ctx.config.nomad_default_page_path.get() or "/page/index.mu",
            context=ctx,
        )

    def on_map_data_announce_received(
        self,
        aspect,
        destination_hash,
        announced_identity,
        app_data,
        announce_packet_hash,
        context=None,
    ):
        """Handle map-data-v1 announces (synchronous Reticulum callback)."""
        ctx = context or self.current_context
        if not ctx or not ctx.running or not ctx.announce_manager or not ctx.database:
            return
        if not announced_identity or not announced_identity.hash:
            return
        identity_hash = announced_identity.hash.hex()
        verdict = ctx.announce_manager.classify_announce(
            destination_hash,
            identity_hash,
        )
        if verdict == "blocked":
            _rns = getattr(self, "reticulum", None)
            if _rns is not None:
                _rns.drop_path(destination_hash)
            return
        if not ctx.announce_manager.is_storing_announce_for_aspect(aspect):
            return
        logger.debug(
            "Received an announce from %s for [map-data-v1]",
            RNS.prettyhexrep(destination_hash),
        )
        self._note_announce_timestamp()
        if verdict == "background":
            ctx.announce_manager.upsert_announce(
                getattr(self, "reticulum", None),
                announced_identity,
                destination_hash,
                aspect,
                app_data,
                announce_packet_hash,
                defer=True,
            )
            if app_has_ws_topic_subscribers(self, "announce"):
                self._broadcast_announce_event(
                    self.build_pending_announce_dict(
                        aspect,
                        destination_hash,
                        announced_identity,
                        app_data,
                        announce_packet_hash,
                    ),
                )
            return
        ctx.announce_manager.upsert_announce(
            getattr(self, "reticulum", None),
            announced_identity,
            destination_hash,
            aspect,
            app_data,
            announce_packet_hash,
        )
        announce = ctx.database.announces.get_announce_by_hash(destination_hash.hex())
        if not announce:
            return
        if app_has_ws_topic_subscribers(self, "announce"):
            AsyncUtils.run_async(
                self.websocket_broadcast(
                    {
                        "type": "announce",
                        "announce": self.convert_db_announce_to_dict(announce),
                    },
                ),
            )
