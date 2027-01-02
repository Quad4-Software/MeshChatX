# SPDX-License-Identifier: 0BSD

import contextlib
import hashlib
import threading
import time
from typing import ClassVar

import RNS

from meshchatx.src.backend import traffic_stats
from meshchatx.src.backend.rrc import protocol as proto
from meshchatx.src.backend.rrc.server import _LoopbackEndpoint

MAX_WIRE_NICK_BYTES = 1024
MAX_WIRE_BODY_BYTES = 256 * 1024
MAX_WIRE_NOTICE_BYTES = 512 * 1024
MAX_WIRE_HUB_STR_BYTES = 256
MAX_ROOM_LIST_CHUNKS = 128
MAX_ROOM_LIST_CHUNK_BYTES = 512 * 1024
MAX_PACKET_BYTES = proto.MAX_PACKET_BYTES


class RRCHub:
    STATUS_CONNECTED = 2


class RRCHubPacketsMixin:
    def _on_packet(self, data):
        if not isinstance(data, (bytes, bytearray)) or len(data) > MAX_PACKET_BYTES:
            return
        if not isinstance(self.link, _LoopbackEndpoint):
            traffic_stats.get_meter().record(
                traffic_stats.COMPONENT_RRC, rx=len(data), peer=self._peer_label()
            )
        self._sweep_pending_delivery()
        try:
            env = proto.decode(data)
        except Exception as e:
            self._log("decode failed: " + str(e), RNS.LOG_DEBUG)
            return
        if not isinstance(env, dict):
            return
        t = env.get(proto.K_T)
        if t is None:
            return

        # A non-NOTICE envelope terminates a chunked /list burst.
        if t != proto.T_NOTICE and self._room_list_chunks is not None:
            self._flush_room_list_chunks()

        handler = self._PACKET_HANDLERS.get(t)
        if handler is not None:
            try:
                handler(self, env)
            except Exception as e:
                self._log("packet handler failed: " + str(e), RNS.LOG_DEBUG)

    def _handle_ping(self, env):
        with contextlib.suppress(Exception):
            pong = proto.make_envelope(
                proto.T_PONG,
                src=self.manager.identity.hash,
                body=env.get(proto.K_BODY),
            )
            self._send_env(pong)

    def _handle_seen(self, env):
        """Hub delivery receipts: confirm pending sends, restore failed rows."""
        body = env.get(proto.K_BODY)
        if not isinstance(body, list):
            return
        room = env.get(proto.K_ROOM)
        r = room.strip().lower() if isinstance(room, str) and room.strip() else None
        resolved = 0
        for raw in body[: proto.SYNC_MAX_MIDS]:
            mid = self._wire_bytes(raw)
            if mid is None:
                continue
            if self._confirm_delivery(mid):
                resolved += 1
            elif self._restore_failed_delivery(mid, r) is not None:
                resolved += 1
        if resolved:
            self._log(
                "hub confirmed " + str(resolved) + " earlier send(s) on resync",
                RNS.LOG_DEBUG,
            )

    def _handle_welcome(self, env):
        self.welcomed = True
        body = env.get(proto.K_BODY)
        limits = None
        if isinstance(body, dict):
            hub_name = body.get(proto.B_WELCOME_HUB)
            if isinstance(hub_name, str):
                self.hub_name = self._wire_text(hub_name, MAX_WIRE_HUB_STR_BYTES)
            ver = body.get(proto.B_WELCOME_VER)
            if isinstance(ver, str):
                self.hub_version = self._wire_text(ver, MAX_WIRE_HUB_STR_BYTES)
            limits = body.get(proto.B_WELCOME_LIMITS)
        with self._lock:
            was_reconnect = self._had_session
            self._reconnect_attempts = 0
            self._had_session = True
            rooms = list(self.rooms)
        self._set_status(RRCHub.STATUS_CONNECTED, "Connected")
        if was_reconnect and rooms:
            self._record_connection_event("Reconnected to hub", rooms=rooms)
        # Advertised limits only tune send-side budgets. Apply them after
        # the session is marked CONNECTED and _apply_limits validates each
        # value independently, so a malformed limit can never strand the
        # hub in CONNECTING or skip the welcome callbacks.
        if isinstance(limits, dict):
            self._apply_limits(limits)
        self.manager._on_welcome(self)
        if self.auto_list:
            self._request_room_list()

    def _handle_joined(self, env):
        room = env.get(proto.K_ROOM)
        if not (isinstance(room, str) and room):
            return
        r = self._sanitize_wire_room(room)
        if not r:
            return
        body = env.get(proto.K_BODY)
        joiner_nick = env.get(proto.K_NICK)
        own_hash = self._own_hash()

        body_hashes = self._wire_member_hashes(body)

        with self._lock:
            self_join = r in self._pending_joins
            silent = r in self._silent_joins
            if self_join:
                self._pending_joins.discard(r)
            if silent:
                self._silent_joins.discard(r)

            # A hub that reports a join for a room we never entered must not
            # create phantom membership/state here.
            member = self_join or r in self.rooms
            if member:
                self.rooms.add(r)
                self._ephemeral_rooms.pop(r, None)
                self._messages_buf(r)
                members = self.members.setdefault(r, set())
                for h in body_hashes:
                    members.add(h)
                if own_hash is not None:
                    members.add(own_hash)

            if (
                member
                and (not self_join)
                and isinstance(joiner_nick, str)
                and joiner_nick
                and len(body_hashes) == 1
            ):
                jh = body_hashes[0]
                if own_hash is None or jh != own_hash:
                    self._note_nick(jh, joiner_nick)

        if self_join:
            if silent:
                self._record_system(r, "You rejoined #" + r)
            else:
                self._record_system(r, "You joined #" + r)
            if self.auto_who:
                try:
                    with self._lock:
                        self._silent_who_rooms.add(r)
                    self._silent_who_ts[r] = time.monotonic()
                    self.send_command("/who " + r, room=r, record_local=False)
                except Exception:
                    with self._lock:
                        self._silent_who_rooms.discard(r)
                        self._silent_who_ts.pop(r, None)
            # The JOINED confirm is in, so the room is real again. First
            # ask the hub which failed sends it already relayed, then run
            # the retry pass after the T_SEEN reply has had time to land.
            # Rows the hub confirms are restored to sent and never resent,
            # which avoids relaying a second copy of a delivered message.
            self._request_delivery_sync(r)
            self._queue_rejoin_retry(r)
            self.manager.save()
        else:
            joiner = None
            if len(body_hashes) == 1 and (
                own_hash is None or body_hashes[0] != own_hash
            ):
                joiner = body_hashes[0]
            if joiner is not None:
                self._record_system(
                    r, self.display_name_for(joiner) + " joined", event="join"
                )
        self.manager._notify_change(self)

    def _handle_parted(self, env):
        room = env.get(proto.K_ROOM)
        if not (isinstance(room, str) and room):
            return
        r = self._sanitize_wire_room(room)
        if not r:
            return
        body = env.get(proto.K_BODY)
        parter_nick = env.get(proto.K_NICK)
        own_hash = self._own_hash()

        body_hashes = self._wire_member_hashes(body)

        with self._lock:
            self_part = r in self._pending_parts
            if self_part:
                self._pending_parts.discard(r)

            if (
                (not self_part)
                and isinstance(parter_nick, str)
                and parter_nick
                and len(body_hashes) == 1
            ):
                ph = body_hashes[0]
                if own_hash is None or ph != own_hash:
                    self._note_nick(ph, parter_nick)

            members = self.members.get(r)
            if members is not None:
                for h in body_hashes:
                    members.discard(h)
            if self_part:
                self.rooms.discard(r)
                self.members.pop(r, None)

        if self_part:
            self.manager.save()
        else:
            parter = None
            if len(body_hashes) == 1 and (
                own_hash is None or body_hashes[0] != own_hash
            ):
                parter = body_hashes[0]
            if parter is not None:
                self._record_system(
                    r, self.display_name_for(parter) + " left", event="part"
                )
        self.manager._notify_change(self)

    def _handle_chat(self, env, kind):
        body = env.get(proto.K_BODY)
        room = env.get(proto.K_ROOM)
        src = env.get(proto.K_SRC)
        nick = env.get(proto.K_NICK)
        mid = env.get(proto.K_ID)
        ts = env.get(proto.K_TS)
        # Ingest caps: envelope ids, identity hashes, and nicks are tiny on
        # the wire; bodies are bounded so one hostile packet cannot mint a
        # multi-megabyte stored message.
        src_b = self._wire_bytes(src)
        mid_b = self._wire_bytes(mid)
        nick_safe = self._wire_text(nick, MAX_WIRE_NICK_BYTES)
        own_hash = self._own_hash()
        is_own = src_b is not None and own_hash is not None and src_b == own_hash
        own_echo = False
        if is_own and mid_b is not None:
            with self._lock:
                own_echo = mid_b in self._sent_ids
        if own_echo:
            confirmed = self._confirm_delivery(mid_b)
            with self._lock:
                self._mark_envelope_seen(
                    mid_b,
                    self._sanitize_wire_room(room),
                )
            if not confirmed:
                # An echo arriving after the row already failed is still
                # proof of delivery and restores it. Only when the row was
                # already sent is this a genuine extra copy to count.
                if self._restore_failed_delivery(mid_b, room) is None:
                    self._bump_duplicate_by_mid(mid_b, room)
            return
        # Validate the body before consuming the envelope id: an invalid
        # envelope must not mark its mid seen, or a later valid copy of the
        # same mid would be dropped as a duplicate, and a flood of garbage
        # mids would evict legitimate ids from the bounded seen set.
        body_safe = self._wire_text(body, MAX_WIRE_BODY_BYTES)
        if body_safe is None:
            return
        # A hub that strips or rewrites the message id on fanout echoes
        # our own send back with no way to match it by mid. Confirm the
        # in-flight send by content instead of folding the echo into the
        # row as a dup_count=2 duplicate stuck in sending.
        if is_own and self._confirm_pending_delivery_by_content(
            kind,
            self._sanitize_wire_room(room),
            body_safe,
            mid_b,
        ):
            return
        msg_ts = (
            ts
            if isinstance(ts, int) and 0 < ts <= proto.now_ms() + 300_000
            else proto.now_ms()
        )
        if src_b is not None and nick_safe:
            self._note_nick(src_b, nick_safe)
        if mid_b is not None:
            with self._lock:
                stale = not self._mark_envelope_seen(
                    mid_b,
                    self._sanitize_wire_room(room),
                )
            if stale:
                # Redelivery of an already recorded envelope. Fold it
                # into the original row as a repeat count.
                self._bump_duplicate_by_mid(mid_b, room)
                return
        msg = proto.RRCMessage(
            kind,
            self._sanitize_wire_room(room),
            src_b,
            nick_safe,
            body_safe,
            msg_ts,
        )
        if mid_b is not None:
            msg.mid = mid_b
        if not is_own and proto.text_mentions(body_safe, self.get_effective_nick()):
            msg.mention = True
        self._record_message(msg)

    def _handle_msg(self, env):
        self._handle_chat(env, "msg")

    def _handle_action(self, env):
        self._handle_chat(env, "action")

    def _handle_notice(self, env):
        body = env.get(proto.K_BODY)
        room = env.get(proto.K_ROOM)
        src = env.get(proto.K_SRC)
        mid = env.get(proto.K_ID)
        ts = env.get(proto.K_TS)
        body_safe = self._wire_text(body, MAX_WIRE_NOTICE_BYTES)
        if body_safe is None:
            return
        body = body_safe
        src_b = self._wire_bytes(src)
        mid_b = self._wire_bytes(mid)

        # Only the hub may drive protocol state via NOTICE. Peer NOTICEs are
        # fanned out to room members with src rewritten to the peer's hash, so
        # without this check any member could spoof nick overrides, room
        # lists, WHO results, or the MOTD. A missing src is unattributed and
        # can only come from the hub itself. Accept both the hub identity hash
        # and the hub destination hash: foreign server implementations may
        # stamp either one, and both belong to the endpoint we linked to.
        is_hub_src = src is None or (
            src_b is not None
            and (
                (
                    self._hub_identity_hash is not None
                    and src_b == bytes(self._hub_identity_hash)
                )
                or src_b == bytes(self.hub_hash)
            )
        )

        flushed = False
        if is_hub_src:
            with self._lock:
                if self._room_list_chunks is not None:
                    if (
                        body.startswith("  ")
                        and time.monotonic() < self._room_list_chunk_deadline
                        and len(self._room_list_chunks) < MAX_ROOM_LIST_CHUNKS
                        and self._room_list_chunk_bytes + len(body)
                        <= MAX_ROOM_LIST_CHUNK_BYTES
                    ):
                        self._room_list_chunks.append(body)
                        self._room_list_chunk_bytes += len(body)
                        return
                    flushed = True
                elif body.strip() == "Registered public rooms:":
                    self._room_list_chunks = [body.strip()]
                    self._room_list_chunk_src = src_b
                    self._room_list_chunk_bytes = len(body)
                    self._room_list_chunk_deadline = time.monotonic() + 1.5
                    old_timer = self._room_list_chunk_timer
                    timer = threading.Timer(1.6, self._flush_room_list_chunks)
                    timer.daemon = True
                    self._room_list_chunk_timer = timer
                    timer.start()
                    if old_timer is not None:
                        with contextlib.suppress(Exception):
                            old_timer.cancel()
                    return
        if flushed:
            self._flush_room_list_chunks()

        nick_prefix = "nickname set to "
        if body.startswith(nick_prefix) and is_hub_src:
            new_nick = body[len(nick_prefix) :].strip()
            if new_nick:
                self.set_nick_override(new_nick)

        parsed = proto.parse_room_list_notice_details(body)
        if parsed is not None and is_hub_src:
            with self._lock:
                self.available_rooms = {
                    name: info.get("topic") for name, info in parsed.items()
                }
                self.available_keyed_rooms = sorted(
                    name for name, info in parsed.items() if info.get("has_key")
                )
                now = time.monotonic()
                if now > self._silent_list_deadline:
                    self._silent_list_pending = 0
                silent = self._silent_list_pending > 0
                if silent:
                    self._silent_list_pending -= 1
            self.manager._notify_change(self)
            if silent:
                return

        parsed_who = proto.parse_who_notice(body)
        if parsed_who is not None and is_hub_src:
            who_room, who_entries = parsed_who
            with self._lock:
                # A /who reply for a room we do not track must not mint a
                # new members table: the room name is hub-controlled.
                tracked = (
                    who_room in self.members
                    or who_room in self.rooms
                    or who_room in self.messages
                )
                if tracked:
                    members = self.members.setdefault(who_room, set())
                    for nick, hash_hex in who_entries:
                        try:
                            hash_bytes = bytes.fromhex(hash_hex)
                        except Exception:
                            continue
                        if nick is None:
                            members.add(hash_bytes)
                            continue
                        for ph in members:
                            if ph.startswith(hash_bytes):
                                self._note_nick(ph, nick)
                                break
                # A stale silent marker must not swallow a manual /who reply.
                stale = [
                    k
                    for k, ts in self._silent_who_ts.items()
                    if time.monotonic() - ts > 60.0
                ]
                for k in stale:
                    self._silent_who_rooms.discard(k)
                    self._silent_who_ts.pop(k, None)
                silent_who = who_room in self._silent_who_rooms
                if silent_who:
                    self._silent_who_rooms.discard(who_room)
                    self._silent_who_ts.pop(who_room, None)
            self.manager._notify_change(self)
            if silent_who:
                return

        if mid_b is not None:
            room_n = self._sanitize_wire_room(room)
            with self._lock:
                if not self._mark_envelope_seen(mid_b, room_n):
                    return
        else:
            room_n = self._sanitize_wire_room(room)
        if room_n is None and body.strip() and is_hub_src:
            with self._lock:
                self.motd = body
            self.manager._notify_change(self)
        msg_ts = (
            ts
            if isinstance(ts, int) and 0 < ts <= proto.now_ms() + 300_000
            else proto.now_ms()
        )
        msg = proto.RRCMessage(
            "notice",
            room_n,
            src_b,
            None,
            body,
            msg_ts,
        )
        if mid_b is not None:
            msg.mid = mid_b
        self._record_notice(msg)

    def _flush_room_list_chunks(self):
        with self._lock:
            chunks = self._room_list_chunks
            src = self._room_list_chunk_src
            timer = self._room_list_chunk_timer
            self._room_list_chunks = None
            self._room_list_chunk_src = None
            self._room_list_chunk_timer = None
            self._room_list_chunk_bytes = 0
        if timer is not None:
            with contextlib.suppress(Exception):
                timer.cancel()
        if not chunks:
            return
        # Replay the buffered lines as the single notice the hub meant to
        # send so parsing, silence handling, and recording all apply once.
        self._handle_notice(
            {
                proto.K_T: proto.T_NOTICE,
                proto.K_BODY: "\n".join(chunks),
                proto.K_ROOM: None,
                proto.K_SRC: src,
            }
        )

    def _handle_error(self, env):
        body = env.get(proto.K_BODY)
        room = env.get(proto.K_ROOM)
        text = (
            self._wire_text(body, MAX_WIRE_NOTICE_BYTES)
            if isinstance(body, str)
            else "(error)"
        )
        r = self._sanitize_wire_room(room)
        if isinstance(room, str) and room.strip() and r is None:
            # A present but unusable room name must not fall into the
            # room-less forced-leave path below, which drops every room.
            return
        rollback_join = False
        leave_rooms = []
        with self._lock:
            if r:
                if r in self._pending_joins and self.manager.is_fatal_join_error(
                    text,
                ):
                    rollback_join = True
                self._pending_joins.discard(r)
                self._silent_joins.discard(r)
                self._pending_parts.discard(r)
                if rollback_join:
                    self.rooms.discard(r)
                    self.unread_rooms.discard(r)
                    self.mention_rooms.discard(r)
                    self.unread_counts.pop(r, None)
                    leave_rooms.append(r)
                elif self.manager.is_forced_leave_error(text) and r in self.rooms:
                    self.rooms.discard(r)
                    self.members.pop(r, None)
                    self.unread_rooms.discard(r)
                    self.mention_rooms.discard(r)
                    self.unread_counts.pop(r, None)
                    leave_rooms.append(r)
            elif self.manager.is_forced_leave_error(text):
                # A bare forced-leave error names no room. keep the persisted
                # history so one packet cannot wipe the whole archive.
                leave_rooms = list(self.rooms)
                self._pending_joins.clear()
                self._silent_joins.clear()
                self._pending_parts.clear()
                for room_name in leave_rooms:
                    self.rooms.discard(room_name)
                    self.members.pop(room_name, None)
                    self.unread_rooms.discard(room_name)
                    self.mention_rooms.discard(room_name)
                    self.unread_counts.pop(room_name, None)
        if r and self.manager.is_bad_key_error(text):
            with contextlib.suppress(Exception):
                self.manager.forget_room_key(self, r)
        msg = proto.RRCMessage("error", r, None, None, text, proto.now_ms())
        self._record_notice(msg)
        if rollback_join or leave_rooms:
            # History files survive forced-leave and fatal-join errors:
            # only remove_room/clear_messages delete the archive. A hub
            # error string must never decide what data gets erased.
            with self._lock:
                for room_name in leave_rooms:
                    self.messages.pop(room_name, None)
                    self._room_bytes.pop(room_name, None)
                    self._room_bytes_dirty.discard(room_name)
                    self.members.pop(room_name, None)
            for room_name in leave_rooms:
                if self.manager.active_room_for(self) == room_name:
                    self.manager.set_active(self, None)
            self.manager.save()
            self.manager._notify_change(self)

    def _handle_resource_envelope(self, env):
        body = env.get(proto.K_BODY)
        if not isinstance(body, dict):
            return
        with contextlib.suppress(Exception):
            rid = body.get(proto.B_RES_ID)
            kind = body.get(proto.B_RES_KIND)
            size = body.get(proto.B_RES_SIZE)
            sha256 = body.get(proto.B_RES_SHA256)
            encoding = body.get(proto.B_RES_ENCODING)
            rid_b = self._wire_bytes(rid)
            sha256_b = (
                self._wire_bytes(sha256, limit=128)
                if isinstance(sha256, (bytes, bytearray))
                else None
            )
            if rid_b is None:
                return
            kind_safe = self._wire_text(kind, MAX_WIRE_HUB_STR_BYTES)
            if kind_safe is None:
                return
            if not isinstance(size, int) or isinstance(size, bool) or size <= 0:
                return
            room = env.get(proto.K_ROOM)
            with self._lock:
                # Expiry is otherwise only evaluated when a resource concludes,
                # so a hub that never sends resources must not grow this dict.
                now = time.monotonic()
                expired = [
                    k
                    for k, v in self._resource_expectations.items()
                    if v.get("expires", 0) < now
                ]
                for k in expired:
                    self._resource_expectations.pop(k, None)
                if len(self._resource_expectations) >= 256:
                    return
                self._resource_expectations[rid_b] = {
                    "kind": kind_safe,
                    "size": size,
                    "sha256": sha256_b,
                    "encoding": (
                        self._wire_text(encoding, 64)
                        if isinstance(encoding, str)
                        else "utf-8"
                    ),
                    "room": self._sanitize_wire_room(room),
                    "expires": time.monotonic() + 30.0,
                }

    _PACKET_HANDLERS: ClassVar = {
        proto.T_PING: _handle_ping,
        proto.T_WELCOME: _handle_welcome,
        proto.T_JOINED: _handle_joined,
        proto.T_PARTED: _handle_parted,
        proto.T_MSG: _handle_msg,
        proto.T_ACTION: _handle_action,
        proto.T_NOTICE: _handle_notice,
        proto.T_SEEN: _handle_seen,
        proto.T_ERROR: _handle_error,
        proto.T_RESOURCE_ENVELOPE: _handle_resource_envelope,
    }

    def _resource_advertised(self, resource):
        try:
            if hasattr(resource, "get_data_size"):
                size = resource.get_data_size()
            elif hasattr(resource, "total_size"):
                size = resource.total_size
            else:
                size = getattr(resource, "size", 0)
        except Exception:
            return False
        return size <= 262144

    def _resource_concluded(self, resource):
        try:
            if resource.status != RNS.Resource.COMPLETE:
                with contextlib.suppress(Exception):
                    if hasattr(resource, "data") and resource.data:
                        resource.data.close()
                return
            data = None
            try:
                data = resource.data.read()
            finally:
                with contextlib.suppress(Exception):
                    if hasattr(resource, "data") and resource.data:
                        resource.data.close()
            if data is None:
                return

            now = time.monotonic()
            matched = None
            with self._lock:
                expired = [
                    k
                    for k, v in self._resource_expectations.items()
                    if v["expires"] < now
                ]
                for k in expired:
                    self._resource_expectations.pop(k, None)
                for k, exp in list(self._resource_expectations.items()):
                    if exp["size"] == len(data):
                        matched = exp
                        self._resource_expectations.pop(k, None)
                        break

            kind = matched["kind"] if matched else proto.RES_KIND_BLOB
            room = matched["room"] if matched else None
            encoding = matched["encoding"] if matched else "utf-8"
            sha = matched["sha256"] if matched else None
            if sha is not None and hashlib.sha256(data).digest() != sha:
                return
            if kind in (proto.RES_KIND_NOTICE, proto.RES_KIND_MOTD):
                try:
                    text = data.decode(encoding, errors="replace")
                except Exception:
                    return
                if kind == proto.RES_KIND_MOTD:
                    with self._lock:
                        self.motd = text
                    self.manager._notify_change(self)
                    msg = proto.RRCMessage(
                        "notice", room, None, None, text, proto.now_ms()
                    )
                    self._record_notice(msg)
                else:
                    # An oversized notice (eg a big /list) still carries the
                    # same command responses. Run it through the normal notice
                    # path so room lists and /who results actually populate.
                    self._handle_notice(
                        {
                            proto.K_T: proto.T_NOTICE,
                            proto.K_BODY: text,
                            proto.K_ROOM: room,
                            proto.K_SRC: None,
                        }
                    )
        except Exception as e:
            self._log("resource handling failed: " + str(e), RNS.LOG_ERROR)
