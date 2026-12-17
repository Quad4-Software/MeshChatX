# SPDX-License-Identifier: 0BSD AND MIT

import contextlib
import logging
import sys
import time

import RNS

from meshchatx.src.backend.async_utils import AsyncUtils

logger = logging.getLogger("meshchatx")


class ReticulumMeshChatRealtimeCallbacksMixin:
    def on_new_voicemail_received(
        self,
        remote_hash,
        remote_name,
        duration,
        context=None,
    ):
        ctx = context or self.current_context
        if not ctx:
            return
        # Add system notification
        self.database.misc.add_notification(
            notification_type="telephone_voicemail",
            remote_hash=remote_hash,
            title="New Voicemail",
            content=f"New voicemail from {remote_name or remote_hash} ({duration}s)",
        )

        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "new_voicemail",
                    "remote_identity_hash": remote_hash,
                    "remote_identity_name": remote_name,
                    "duration": duration,
                    "timestamp": time.time(),
                },
            ),
        )

    def on_incoming_telephone_call(self, caller_identity: RNS.Identity, context=None):
        meshchat_mod = sys.modules["meshchatx.meshchat"]
        threading = meshchat_mod.threading
        AsyncUtils = meshchat_mod.AsyncUtils
        ctx = context or self.current_context
        if not ctx:
            return

        telephone_manager = ctx.telephone_manager

        # Reject all calls if telephony is disabled
        if not ctx.config.telephone_enabled.get():
            if telephone_manager and hasattr(telephone_manager, "request_hangup"):
                threading.Timer(0.5, telephone_manager.request_hangup).start()
            else:
                telephone = getattr(telephone_manager, "telephone", None)
                if telephone:
                    threading.Timer(
                        0.5,
                        lambda t=telephone: t.hangup(),
                    ).start()
            return

        if telephone_manager and telephone_manager.initiation_status:
            # Outgoing dial owns the line. Reject the inbound caller so they are
            # not left ringing while we ignore the callback locally.
            print(
                "on_incoming_telephone_call: Rejecting as we are currently initiating an outgoing call.",
            )
            telephone = getattr(telephone_manager, "telephone", None)
            if telephone:
                threading.Timer(
                    0.5,
                    lambda t=telephone: t.hangup(),
                ).start()
            return

        caller_hash = caller_identity.hash.hex()

        # Check if caller is blocked
        if self.is_destination_blocked(caller_hash, context=ctx):
            print(f"Rejecting incoming call from blocked source: {caller_hash}")
            if telephone_manager and hasattr(telephone_manager, "request_hangup"):
                threading.Timer(0.5, telephone_manager.request_hangup).start()
            else:
                telephone = getattr(telephone_manager, "telephone", None)
                if telephone:
                    # Use a small delay to avoid deadlocking with LXST call_handler_lock
                    threading.Timer(
                        0.5,
                        lambda t=telephone: t.hangup(),
                    ).start()
            return

        # Check for Do Not Disturb
        if ctx.config.do_not_disturb_enabled.get():
            print(f"Rejecting incoming call due to Do Not Disturb: {caller_hash}")
            if telephone_manager and hasattr(telephone_manager, "request_hangup"):
                threading.Timer(0.5, telephone_manager.request_hangup).start()
            else:
                telephone = getattr(telephone_manager, "telephone", None)
                if telephone:
                    threading.Timer(
                        0.5,
                        lambda t=telephone: t.hangup(),
                    ).start()
            return

        # Check if only allowing calls from contacts, or blocking all from strangers
        if (
            ctx.config.telephone_allow_calls_from_contacts_only.get()
            or ctx.config.block_all_from_strangers.get()
        ):
            if not self._is_contact(caller_hash, context=ctx):
                print(f"Rejecting incoming call from non-contact: {caller_hash}")
                if telephone_manager and hasattr(telephone_manager, "request_hangup"):
                    threading.Timer(0.5, telephone_manager.request_hangup).start()
                else:
                    telephone = getattr(telephone_manager, "telephone", None)
                    if telephone:
                        threading.Timer(
                            0.5,
                            lambda t=telephone: t.hangup(),
                        ).start()
                return

        # Trigger voicemail handling
        ctx.voicemail_manager.handle_incoming_call(caller_identity)

        print(f"on_incoming_telephone_call: {caller_identity.hash.hex()}")
        ch = caller_identity.hash.hex()
        caller_name = (self.get_name_for_identity_hash(ch) or "").strip() or "Mesh"
        is_contact = self._is_contact(ch, context=ctx)
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "telephone_ringing",
                    "remote_identity_hash": ch,
                    "remote_identity_name": caller_name,
                    "is_contact": is_contact,
                },
            ),
        )

    def on_telephone_call_established(
        self,
        caller_identity: RNS.Identity,
        context=None,
    ):
        ctx = context or self.current_context
        if not ctx:
            return
        print(f"on_telephone_call_established: {caller_identity.hash.hex()}")
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "telephone_call_established",
                },
            ),
        )

    def on_telephone_call_ended(self, caller_identity: RNS.Identity, context=None):
        ctx = context or self.current_context
        if not ctx:
            return
        # Stop voicemail recording if active
        ctx.voicemail_manager.stop_recording()

        print(
            f"on_telephone_call_ended: {caller_identity.hash.hex() if caller_identity else 'Unknown'}",
        )
        try:
            self.web_audio_bridge.on_call_ended()
        except Exception as e:
            logger.exception("Error in web_audio_bridge.on_call_ended: %s", e)

        # Record call history
        if caller_identity:
            remote_identity_hash = caller_identity.hash.hex()
            remote_identity_name = self.get_name_for_identity_hash(remote_identity_hash)

            is_incoming = ctx.telephone_manager.call_is_incoming
            status_code = ctx.telephone_manager.call_status_at_end

            status_map = {
                0: "Busy",
                1: "Rejected",
                2: "Calling",
                3: "Available",
                4: "Ringing",
                5: "Connecting",
                6: "Completed",
            }
            status_text = status_map.get(status_code, f"Status {status_code}")

            duration = 0
            if ctx.telephone_manager.call_start_time:
                duration = int(time.time() - ctx.telephone_manager.call_start_time)

            ctx.database.telephone.add_call_history(
                remote_identity_hash=remote_identity_hash,
                remote_identity_name=remote_identity_name,
                is_incoming=is_incoming,
                status=status_text,
                duration_seconds=duration,
                timestamp=time.time(),
            )

            # Trigger missed call notification if it was an incoming call that ended without being established
            if is_incoming and not ctx.telephone_manager.call_was_established:
                if not self.is_destination_blocked(remote_identity_hash, context=ctx):
                    ctx.database.misc.add_notification(
                        notification_type="telephone_missed_call",
                        remote_hash=remote_identity_hash,
                        title="Missed Call",
                        content=f"You missed a call from {remote_identity_name or remote_identity_hash}",
                    )

                    if not self.incoming_call_is_policy_filtered(
                        remote_identity_hash,
                        context=ctx,
                    ):
                        AsyncUtils.run_async(
                            self.websocket_broadcast(
                                {
                                    "type": "telephone_missed_call",
                                    "remote_identity_hash": remote_identity_hash,
                                    "remote_identity_name": remote_identity_name,
                                    "timestamp": time.time(),
                                },
                            ),
                        )

        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "telephone_call_ended",
                },
            ),
        )

    def on_telephone_initiation_status(self, status, target_hash, context=None):
        ctx = context or self.current_context
        if not ctx:
            return

        target_name = None
        if target_hash:
            try:
                contact = ctx.database.contacts.get_contact_by_identity_hash(
                    target_hash,
                )
                if contact:
                    target_name = contact.name
            except Exception:
                pass

        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "telephone_initiation_status",
                    "status": status,
                    "target_hash": target_hash,
                    "target_name": target_name,
                },
            ),
        )

    def on_rrc_change(self, hub, context=None):
        """Broadcast an RRC hub state change to connected clients."""
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "rrc.change",
                    "hub_hash": hub.hub_hash.hex() if hub is not None else None,
                },
            ),
        )

    def _rrc_mention_remote_hash(self, hub_hash_hex, room):
        from meshchatx.src.backend.rrc import protocol as rrc_protocol

        return f"{hub_hash_hex}:{rrc_protocol.normalize_room(room)}"

    def _maybe_add_rrc_mention_notification(self, hub, msg, context=None):
        if hub is None or not getattr(msg, "mention", False):
            return
        if msg.kind not in ("msg", "action"):
            return
        if not msg.room:
            return
        ctx = context or self.current_context
        if ctx is None:
            return
        from meshchatx.src.backend.rrc import protocol as rrc_protocol

        room = rrc_protocol.normalize_room(msg.room)
        hub_hash = hub.hub_hash.hex()
        remote_hash = self._rrc_mention_remote_hash(hub_hash, room)
        hub_label = (
            hub.get_display_name()
            if hasattr(hub, "get_display_name")
            else (hub.name or hub_hash[:12])
        )
        nick = msg.nick if isinstance(msg.nick, str) and msg.nick else None
        if not nick and isinstance(msg.src, (bytes, bytearray)):
            nick = msg.src.hex()[:12]
        nick = nick or "Someone"
        preview = (msg.text or "").strip()
        if len(preview) > 180:
            preview = preview[:177] + "..."
        title = f"#{room} · {hub_label}"
        content = f"{nick}: {preview}" if preview else f"{nick} mentioned you"
        ctx.database.misc.dismiss_unviewed_notifications(
            notification_type="rrc_mention",
            remote_hash=remote_hash,
        )
        ctx.database.misc.add_notification(
            "rrc_mention",
            remote_hash,
            title,
            content,
        )

    def _mark_rrc_mention_notifications_viewed(self, hub_hash_hex, room, context=None):
        ctx = context or self.current_context
        if ctx is None or not room:
            return
        with contextlib.suppress(ValueError):
            ctx.database.misc.dismiss_unviewed_notifications(
                notification_type="rrc_mention",
                remote_hash=self._rrc_mention_remote_hash(hub_hash_hex, room),
            )

    def on_rrc_message(self, hub, msg, context=None):
        """Broadcast a new RRC message to connected clients."""
        with contextlib.suppress(Exception):
            self._maybe_add_rrc_mention_notification(hub, msg, context=context)
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "rrc.message",
                    "hub_hash": hub.hub_hash.hex() if hub is not None else None,
                    "room": msg.room,
                    "message": msg.to_dict(),
                    "mention": bool(getattr(msg, "mention", False)),
                },
            ),
        )

    def on_rrc_server_change(self, hub, context=None):
        """Broadcast a hosted RRC hub state change to connected clients."""
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "rrc.server.change",
                    "hub_id": hub.hub_id if hub is not None else None,
                },
            ),
        )

    def on_rnsh_change(self, session, context=None):
        """Broadcast an RNSh session state change to connected clients."""
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "rnsh.session.change",
                    "session_id": session.session_id if session is not None else None,
                },
            ),
        )

    def on_rnsh_output(self, session, chunk, context=None):
        """Broadcast RNSh output chunks to connected clients."""
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "rnsh.output",
                    "session_id": session.session_id if session is not None else None,
                    "chunk": chunk,
                },
            ),
        )

    def on_rnx_change(self, session, context=None):
        """Broadcast an RNX session state change to connected clients."""
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "rnx.session.change",
                    "session_id": session.session_id if session is not None else None,
                },
            ),
        )

    def on_rnx_output(self, session, chunk, context=None):
        """Broadcast RNX output chunks to connected clients."""
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "rnx.output",
                    "session_id": session.session_id if session is not None else None,
                    "chunk": chunk,
                },
            ),
        )
