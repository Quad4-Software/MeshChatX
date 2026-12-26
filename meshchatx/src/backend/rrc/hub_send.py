# SPDX-License-Identifier: 0BSD

import bisect
import contextlib
import time

from meshchatx.src.backend.rrc import protocol as proto


class RRCHubSendMixin:
    def _send_hello(self, link):
        body = {
            proto.B_HELLO_NAME: proto.HELLO_CLIENT_NAME,
            proto.B_HELLO_VER: proto.HELLO_CLIENT_VERSION,
            proto.B_HELLO_CAPS: {
                proto.CAP_RESOURCE_ENVELOPE: True,
                proto.CAP_ACTION: True,
            },
        }
        env = proto.make_envelope(
            proto.T_HELLO,
            src=self.manager.identity.hash,
            body=body,
        )
        nick = self.get_effective_nick()
        if nick:
            env[proto.K_NICK] = nick
        payload = proto.encode(env)
        self._raw_send(link, payload)

    def request_room_list(self):
        """Request a fresh public room list from the hub (/list).

        The hub reply replaces available_rooms (adds new rooms and drops
        removed ones). The list notice is silent so it does not appear in
        chat history.
        """
        with self._lock:
            now = time.monotonic()
            if now > self._silent_list_deadline:
                self._silent_list_pending = 0
            self._silent_list_pending += 1
            self._silent_list_deadline = now + 60.0
        try:
            self.send_command("/list", room=None, record_local=False)
        except Exception:
            with self._lock:
                if self._silent_list_pending > 0:
                    self._silent_list_pending -= 1
            raise

    def join_room(self, room, key=None, silent=False):
        r = proto.normalize_room(room)
        body = None
        if isinstance(key, str):
            stripped = key.strip()
            if stripped:
                body = stripped
        env = proto.make_envelope(
            proto.T_JOIN,
            src=self.manager.identity.hash,
            room=r,
            body=body,
        )
        nick = self.get_effective_nick()
        if nick:
            env[proto.K_NICK] = nick
        with self._lock:
            self._pending_joins.add(r)
            # A fresh JOIN supersedes any stale pending-PART for this room;
            # otherwise a later PARTED (even for another member) would be
            # mistaken for our own part-echo and eject us.
            self._pending_parts.discard(r)
            if silent:
                self._silent_joins.add(r)
        try:
            self._send_env(env)
        except Exception:
            with self._lock:
                self._pending_joins.discard(r)
                self._silent_joins.discard(r)
            raise
        with self._lock:
            if r not in self.messages:
                self._messages_buf(r)
        self.manager._notify_change(self)

    def send_command(self, text, room=None, record_local=True):
        if not isinstance(text, str) or not text.startswith("/"):
            msg = "command must start with /"
            raise ValueError(msg)
        r = None
        if isinstance(room, str) and room.strip():
            r = proto.normalize_room(room)
        nick = self.get_effective_nick()
        env = proto.make_envelope(
            proto.T_MSG,
            src=self.manager.identity.hash,
            room=r,
            body=text,
        )
        if nick:
            env[proto.K_NICK] = nick
        local_msg = None
        if record_local:
            local_msg = proto.RRCMessage(
                "msg",
                r,
                self.manager.identity.hash,
                nick,
                self._redact_command_for_history(text),
                proto.now_ms(),
            )
        self._take_send_budget()
        try:
            self._send_env_then_maybe_record(env, local_msg)
        except Exception:
            self._refund_send_budget()
            raise

    def part_room(self, room):
        room_n = proto.normalize_room(room)
        env = proto.make_envelope(
            proto.T_PART,
            src=self.manager.identity.hash,
            room=room_n,
        )
        with self._lock:
            self._pending_parts.add(room_n)
        with contextlib.suppress(Exception):
            self._send_env(env)
        with self._lock:
            self.rooms.discard(room_n)
            self.messages.pop(room_n, None)
            self._room_bytes.pop(room_n, None)
            self._room_bytes_dirty.discard(room_n)
            self.unread_rooms.discard(room_n)
            self.unread_counts.pop(room_n, None)
            self.mention_rooms.discard(room_n)
            self.members.pop(room_n, None)
        self._delete_history(room_n)
        self.manager.save()
        self.manager._notify_change(self)

    def send_message(self, room, text):
        r = proto.normalize_room(room)
        if not isinstance(text, str) or not text.strip():
            msg = "message text must be non-empty"
            raise ValueError(msg)
        if len(text.encode("utf-8")) > self.max_msg_body_bytes:
            msg = "message too long for hub limit"
            raise ValueError(msg)
        env = proto.make_envelope(
            proto.T_MSG,
            src=self.manager.identity.hash,
            room=r,
            body=text,
        )
        nick = self.get_effective_nick()
        if nick:
            env[proto.K_NICK] = nick
        mid = env[proto.K_ID]
        local_msg = proto.RRCMessage(
            "msg",
            r,
            self.manager.identity.hash,
            nick,
            text,
            proto.now_ms(),
        )
        self._take_send_budget()
        self._track_outbound(local_msg, mid)
        try:
            self._send_env_then_maybe_record(env, local_msg)
        except Exception:
            self._untrack_outbound(local_msg)
            self._refund_send_budget()
            raise
        return mid

    def send_action(self, room, text):
        r = proto.normalize_room(room)
        if not isinstance(text, str) or not text.strip():
            msg = "action text must be non-empty"
            raise ValueError(msg)
        if len(text.encode("utf-8")) > self.max_msg_body_bytes:
            msg = "action too long for hub limit"
            raise ValueError(msg)
        env = proto.make_envelope(
            proto.T_ACTION,
            src=self.manager.identity.hash,
            room=r,
            body=text,
        )
        nick = self.get_effective_nick()
        if nick:
            env[proto.K_NICK] = nick
        mid = env[proto.K_ID]
        local_msg = proto.RRCMessage(
            "action",
            r,
            self.manager.identity.hash,
            nick,
            text,
            proto.now_ms(),
        )
        self._take_send_budget()
        self._track_outbound(local_msg, mid)
        try:
            self._send_env_then_maybe_record(env, local_msg)
        except Exception:
            self._untrack_outbound(local_msg)
            self._refund_send_budget()
            raise
        return mid

    def _track_outbound(self, local_msg, mid):
        """Mark a locally sent message as pending hub echo confirmation."""
        if isinstance(mid, (bytes, bytearray)):
            mid = bytes(mid)
            local_msg.mid = mid
            local_msg.delivery = "sending"
            with self._lock:
                self._sent_ids.append(mid)
                self._pending_delivery[mid] = (local_msg, time.monotonic())
                stale = []
                while len(self._pending_delivery) > 256:
                    stale_mid, (stale_msg, _t) = next(
                        iter(self._pending_delivery.items())
                    )
                    stale_msg.delivery = "failed"
                    stale_msg._auto_retryable = True
                    stale.append(stale_msg)
                    del self._pending_delivery[stale_mid]
            for stale_msg in stale:
                self.manager._notify_messages(self, stale_msg)

    def _record_message(self, msg, local=False):
        bumped = None
        with self._lock:
            buf = self._messages_buf(msg.room or "*")
            if not local:
                existing = self._find_duplicate(buf, msg)
                if existing is not None:
                    existing.dup_count = int(getattr(existing, "dup_count", 1) or 1) + 1
                    self.manager._notify_messages(self, existing)
                    bumped = existing
            if bumped is None:
                msg.seq = self._next_seq()
                self._append_room_msg(msg.room or "*", buf, msg)
                if (
                    not local
                    and msg.room
                    and msg.room != self.manager.active_room_for(self)
                ):
                    self._bump_unread(msg.room)
                    if msg.mention:
                        self.mention_rooms.add(msg.room)
                self.manager._notify_messages(self, msg)
        if bumped is not None:
            self._append_history(bumped.room, bumped)
            self._clean_history()
            return
        self._append_history(msg.room, msg)
        self._clean_history()

    def _record_notice(self, msg):
        target_room = msg.room
        if not target_room:
            target_room = self.manager.active_room_for(self)
            if target_room:
                msg.room = target_room

        with self._lock:
            msg.seq = self._next_seq()
            self.notices.append(msg)
            self._notice_bytes += self._msg_buf_size(msg)
            while self.notices and (
                len(self.notices) > 200
                or self._notice_bytes > self.HISTORY_FILE_MAX_BYTES
            ):
                self._notice_bytes -= self._msg_buf_size(self.notices.pop(0))
            if target_room:
                buf = self._messages_buf(target_room)
                self._append_room_msg(target_room, buf, msg)
                if target_room != self.manager.active_room_for(self):
                    # Informational notices (MOTD, WHO replies, room lists, and
                    # join/part chatter on hubs that send it as NOTICE) must not
                    # light the unread badge. Errors still do, so kicks and bad
                    # keys surface. After kick/rollback the room is already
                    # removed from self.rooms, so guard on membership.
                    if msg.kind == "error" and target_room in self.rooms:
                        self._bump_unread(target_room)
            self.manager._notify_messages(self, msg)
        if target_room:
            self._append_history(target_room, msg)
            self._clean_history()

    def _request_delivery_sync(self, room):
        """Ask the hub which of this room's failed sends it relayed.

        Envelope ids are the only payload. Hubs without the feature drop
        the unknown type, and rows simply stay unconfirmed.
        """
        with self._lock:
            mids = []
            for m in self.messages.get(room, []):
                mid = getattr(m, "mid", None)
                if m.delivery == "failed" and isinstance(mid, (bytes, bytearray)):
                    b = bytes(mid)
                    if b not in mids:
                        mids.append(b)
            mids = mids[-proto.SYNC_MAX_MIDS :]
        if not mids:
            return
        env = proto.make_envelope(
            proto.T_SYNC,
            src=self.manager.identity.hash,
            room=room,
            body=mids,
        )
        with contextlib.suppress(Exception):
            self._send_env(env)

    def room_messages(self, room, limit=None, before_seq=None):
        self._sweep_pending_delivery()
        """Return (messages, has_more) for a room, newest page last.

        before_seq, when given, restricts results to messages recorded
        before that sequence number, letting callers page backwards through
        history. limit caps how many of the most recent matching messages
        are returned. Has_more reports whether older messages remain.
        """
        msgs = self.get_messages(proto.normalize_room(room))
        if before_seq is not None:
            seqs = [m.seq or 0 for m in msgs]
            cut = bisect.bisect_left(seqs, before_seq)
            msgs = msgs[:cut]
        has_more = False
        if limit is not None:
            try:
                limit = int(limit)
            except (TypeError, ValueError):
                limit = None
        if limit is not None:
            if limit <= 0:
                return [], bool(msgs)
            if len(msgs) > limit:
                has_more = True
                msgs = msgs[-limit:]
        return [m.to_dict() for m in msgs], has_more
