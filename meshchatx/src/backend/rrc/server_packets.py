# SPDX-License-Identifier: 0BSD

import contextlib
import time

import RNS

from meshchatx.src.backend import traffic_stats
from meshchatx.src.backend.rrc import protocol as proto
from meshchatx.src.backend.rrc.room_key_crypto import (
    room_keys_equal,
)
from meshchatx.src.backend.rrc.server_config import (
    PRE_WELCOME_TIMEOUT_S,
    RATE_EVENT_MIN_INTERVAL_S,
)
from meshchatx.src.backend.rrc.server_loopback import _LoopbackEndpoint


class RRCHubServerPacketsMixin:
    def _refill_and_take(self, sess, cost=1.0):
        now = time.monotonic()
        per_min = float(max(1, int(self.rate_limit_msgs_per_minute)))
        elapsed = max(0.0, now - sess.last_refill)
        sess.tokens = min(per_min, sess.tokens + elapsed * (per_min / 60.0))
        sess.last_refill = now
        if sess.tokens < cost:
            return False
        sess.tokens -= cost
        return True

    def _refill_ctrl_and_take(self, sess, cost=1.0):
        now = time.monotonic()
        per_min = float(max(1, int(self.control_rate_per_minute)))
        if sess.ctrl_tokens is None:
            sess.ctrl_tokens = per_min
            sess.ctrl_last_refill = now
        elapsed = max(0.0, now - sess.ctrl_last_refill)
        sess.ctrl_tokens = min(
            per_min,
            sess.ctrl_tokens + elapsed * (per_min / 60.0),
        )
        sess.ctrl_last_refill = now
        if sess.ctrl_tokens < cost:
            return False
        sess.ctrl_tokens -= cost
        return True

    def _refill_ping_and_take(self, sess, cost=1.0):
        now = time.monotonic()
        per_min = float(max(1, int(self.ping_rate_per_minute)))
        ping_tokens = getattr(sess, "ping_tokens", None)
        ping_last_refill = getattr(sess, "ping_last_refill", now)
        if ping_tokens is None:
            ping_tokens = per_min
            ping_last_refill = now
        elapsed = max(0.0, now - ping_last_refill)
        ping_tokens = min(per_min, ping_tokens + elapsed * (per_min / 60.0))
        sess.ping_last_refill = now
        if ping_tokens < cost:
            sess.ping_tokens = ping_tokens
            return False
        sess.ping_tokens = ping_tokens - cost
        return True

    def _ping_body_too_large(self, body):
        limit = max(1, int(self.max_ping_body_bytes))
        if body is None:
            return False
        if isinstance(body, str):
            return len(body.encode("utf-8", errors="replace")) > limit
        if isinstance(body, (bytes, bytearray)):
            return len(body) > limit
        try:
            return len(proto.encode(body)) > limit
        except Exception:
            return True

    def _bump(self, key, n=1):
        self._stats[key] = self._stats.get(key, 0) + n

    def _record_event(self, ev_type, peer=None, room=None, detail=None):
        peer_hex = bytes(peer).hex() if isinstance(peer, (bytes, bytearray)) else None
        self._events.append(
            {
                "ts": time.time(),
                "type": ev_type,
                "peer": peer_hex,
                "room": room,
                "detail": detail,
            },
        )

    def _note_rate_limited(self, sess):
        # Throttle the event log so a flood cannot flush useful history.
        now = time.monotonic()
        if now - sess.last_rate_event_ts >= RATE_EVENT_MIN_INTERVAL_S:
            sess.last_rate_event_ts = now
            self._record_event("rate_limited", peer=sess.peer)

    def _send_payload(self, link, payload):
        if isinstance(link, _LoopbackEndpoint):
            link.from_server(payload)
            return
        peer = self._peer_label_for(link)
        traffic_stats.get_meter().record(
            traffic_stats.COMPONENT_RRC, tx=len(payload), peer=peer
        )
        with contextlib.suppress(Exception):
            RNS.Packet(link, payload).send()

    def _peer_label_for(self, link):
        with self._lock:
            sess = self._sessions.get(link)
        peer = getattr(sess, "peer", None) if sess is not None else None
        if isinstance(peer, (bytes, bytearray)):
            return peer.hex()
        return str(peer) if peer else None

    def _on_packet(self, link, data):
        if not isinstance(link, _LoopbackEndpoint):
            traffic_stats.get_meter().record(
                traffic_stats.COMPONENT_RRC,
                rx=len(data),
                peer=self._peer_label_for(link),
            )
        # Same bound as the client link path: oversized frames must not
        # reach the decoder.
        if (
            not isinstance(data, (bytes, bytearray))
            or len(data) > proto.MAX_PACKET_BYTES
        ):
            return
        try:
            env = proto.decode(data)
        except Exception:
            return
        if not isinstance(env, dict):
            return
        banned_peer = None
        extras = []
        outgoing = []
        with self._lock:
            sess = self._sessions.get(link)
            if sess is None:
                return
            # Un-welcomed sessions have a finite lifetime: a peer that links
            # up but never sends HELLO would otherwise pin a slot forever.
            now = time.monotonic()
            stale = [
                lnk
                for lnk, se in self._sessions.items()
                if not se.welcomed and now - se.created > PRE_WELCOME_TIMEOUT_S
            ]
            for lnk in stale:
                se = self._sessions.pop(lnk, None)
                if se is not None:
                    extras.append(lnk)
                    self._stats["pre_welcome_timeouts"] = (
                        self._stats.get("pre_welcome_timeouts", 0) + 1
                    )
            if sess.peer is None:
                ri = link.get_remote_identity()
                if ri is None:
                    return
                sess.peer = ri.hash
                # The identified callback may never fire for this link, so
                # enforce the per-peer session cap on first packet too.
                extras.extend(self._peer_cap_extras(ri.hash))
                if self.policy.is_banned(sess.peer):
                    banned_peer = bytes(sess.peer)
            if banned_peer is None and link not in extras:
                if self.replay_log:
                    self._record_replay(env)
                # A malformed envelope can raise inside a handler. contain
                # it so one bad packet cannot kill the hub session loop.
                try:
                    self._route(link, sess, env, outgoing)
                except Exception as e:
                    self._log("packet route failed: " + str(e), RNS.LOG_DEBUG)
        if banned_peer is not None:
            self._log(
                "Disconnecting banned peer " + banned_peer.hex()[:12],
                RNS.LOG_WARNING,
            )
            ban_out = []
            self._disconnect_banned(banned_peer, ban_out, "banned")
            for out_link, payload in ban_out:
                self._send_payload(out_link, payload)
            with contextlib.suppress(Exception):
                if hasattr(link, "teardown"):
                    link.teardown()
            if link in self._sessions:
                self._on_close(link)
            for lnk in extras:
                if lnk is link:
                    continue
                with contextlib.suppress(Exception):
                    if hasattr(lnk, "teardown"):
                        lnk.teardown()
            return
        for lnk in extras:
            with contextlib.suppress(Exception):
                if hasattr(lnk, "teardown"):
                    lnk.teardown()
        for out_link, payload in outgoing:
            self._send_payload(out_link, payload)

    def _record_replay(self, env):
        import json as _json

        try:
            src = env.get(proto.K_SRC)
            row = {
                "t": env.get(proto.K_T),
                "room": env.get(proto.K_ROOM),
                "src": src.hex() if isinstance(src, (bytes, bytearray)) else src,
                "body": env.get(proto.K_BODY)
                if isinstance(env.get(proto.K_BODY), str)
                else None,
            }
            with open(self.replay_log, "a", encoding="utf-8") as f:
                f.write(_json.dumps(row) + "\n")
        except Exception:
            pass

    def _route(self, link, sess, env, outgoing):
        t = env.get(proto.K_T)
        if t == proto.T_PONG:
            return
        if t == proto.T_PING:
            if not self._refill_ping_and_take(sess):
                self._bump("control_drops")
                self._note_rate_limited(sess)
                self._queue_error(outgoing, link, "rate limited")
                return
            ping_body = env.get(proto.K_BODY)
            if self._ping_body_too_large(ping_body):
                self._queue_error(outgoing, link, "ping too large")
                return
            outgoing.append(
                (
                    link,
                    proto.encode(
                        proto.make_envelope(
                            proto.T_PONG,
                            src=self.identity.hash,
                            body=ping_body,
                        ),
                    ),
                ),
            )
            return
        if t not in (proto.T_MSG, proto.T_ACTION, proto.T_NOTICE):
            # HELLO/JOIN/PART and unknown types share a slower control bucket
            # so join/part churn cannot flood the hub for free.
            if not self._refill_ctrl_and_take(sess):
                self._bump("control_drops")
                self._note_rate_limited(sess)
                self._queue_error(
                    outgoing,
                    link,
                    "rate limited",
                    room=env.get(proto.K_ROOM),
                )
                return
        if not sess.welcomed:
            if t == proto.T_HELLO:
                self._handle_hello(link, sess, env, outgoing)
            return
        if t in (proto.T_MSG, proto.T_ACTION, proto.T_NOTICE):
            if not self._refill_and_take(sess):
                self._bump("rate_limited_drops")
                self._note_rate_limited(sess)
                self._queue_error(
                    outgoing,
                    link,
                    "rate limited",
                    room=env.get(proto.K_ROOM),
                )
                return
        if t == proto.T_HELLO:
            self._handle_hello(link, sess, env, outgoing)
        elif t == proto.T_JOIN:
            self._handle_join(link, sess, env, outgoing)
        elif t == proto.T_PART:
            self._handle_part(link, sess, env, outgoing)
        elif t == proto.T_SYNC:
            self._handle_sync(link, sess, env, outgoing)
        elif t in (proto.T_MSG, proto.T_ACTION, proto.T_NOTICE):
            self._handle_message(link, sess, env, outgoing)

    def _handle_hello(self, link, sess, env, outgoing):
        nick = proto.normalize_nick(env.get(proto.K_NICK), self.max_nick_bytes)
        if nick is not None:
            sess.nick = nick
        sess.welcomed = True
        caps = {proto.CAP_ACTION: True}
        limits = {
            proto.L_MAX_NICK_BYTES: self.max_nick_bytes,
            proto.L_MAX_ROOM_NAME_BYTES: self.max_room_name_bytes,
            proto.L_MAX_MSG_BODY_BYTES: self.max_msg_body_bytes,
            proto.L_MAX_ROOMS_PER_SESSION: self.max_rooms_per_session,
            proto.L_RATE_LIMIT_MSGS_PER_MINUTE: self.rate_limit_msgs_per_minute,
        }
        body = {
            proto.B_WELCOME_HUB: self.name,
            proto.B_WELCOME_VER: proto.HELLO_CLIENT_VERSION,
            proto.B_WELCOME_CAPS: caps,
            proto.B_WELCOME_LIMITS: limits,
        }
        outgoing.append(
            (
                link,
                proto.encode(
                    proto.make_envelope(
                        proto.T_WELCOME,
                        src=self.identity.hash,
                        body=body,
                    ),
                ),
            ),
        )
        if self.greeting:
            outgoing.append(
                (
                    link,
                    proto.encode(
                        proto.make_envelope(
                            proto.T_NOTICE,
                            src=self.identity.hash,
                            body=self.greeting,
                        ),
                    ),
                ),
            )

    def _room_member_hashes(self, room):
        hashes = []
        for member in self._room_members.get(room, set()):
            s = self._sessions.get(member)
            if s is not None and isinstance(s.peer, (bytes, bytearray)):
                hashes.append(bytes(s.peer))
        return hashes

    def _handle_join(self, link, sess, env, outgoing):
        room = env.get(proto.K_ROOM)
        if not isinstance(room, str) or not room:
            self._queue_error(outgoing, link, "JOIN requires room name")
            return
        try:
            r = self._norm_room(room)
        except ValueError as e:
            self._queue_error(outgoing, link, str(e))
            return
        if r not in sess.rooms and len(sess.rooms) >= self.max_rooms_per_session:
            self._queue_error(outgoing, link, "too many rooms")
            return

        peer = sess.peer if isinstance(sess.peer, (bytes, bytearray)) else None
        join_body = env.get(proto.K_BODY)
        # Missing identity must deny ACL paths. Skipping checks would bypass +k/+i.
        if peer is None:
            self._queue_error(outgoing, link, "not identified")
            return
        if self.rooms.is_room_banned(r, peer):
            self._queue_error(outgoing, link, "banned from room", room=r)
            return

        # Do not promote founder/ops until +i/+k checks pass. Otherwise the
        # first JOIN into a keyed room with no founder bypasses the key.
        st = self.rooms.ensure_state(r)
        if bool(st.get("invite_only")):
            if not self.rooms.is_room_op(r, peer) and not self.rooms.is_invited(
                r,
                peer,
            ):
                self._queue_error(outgoing, link, "invite-only (+i)", room=r)
                return

        key = st.get("key")
        if isinstance(key, str) and key:
            if not self.rooms.is_room_op(r, peer) and not self.rooms.is_invited(
                r,
                peer,
            ):
                if not room_keys_equal(
                    join_body if isinstance(join_body, str) else None,
                    key,
                ):
                    self._queue_error(outgoing, link, "bad key (+k)", room=r)
                    return

        if not self._room_members.get(r):
            self.rooms.ensure_state(r, founder=peer)

        members = self._room_members.setdefault(r, set())
        already = link in members
        existing = [m for m in members if m != link]
        # One-shot invite: consume after a successful ACL pass so PART+reJOIN
        # cannot reuse the same invite forever while TTL is live. Skip consume
        # on re-JOIN so a fresh invite issued while present is not burned.
        if not already and self.rooms.consume_invite(r, peer):
            self.rooms.persist(r)
        members.add(link)
        sess.rooms.add(r)
        if not already:
            self._record_event("join", peer=sess.peer, room=r)

        if existing and not already:
            fanout = proto.encode(
                proto.make_envelope(
                    proto.T_JOINED,
                    src=self.identity.hash,
                    room=r,
                    body=[sess.peer] if sess.peer is not None else None,
                    nick=sess.nick,
                ),
            )
            for member in existing:
                outgoing.append((member, fanout))

        outgoing.append(
            (
                link,
                proto.encode(
                    proto.make_envelope(
                        proto.T_JOINED,
                        src=self.identity.hash,
                        room=r,
                        body=self._room_member_hashes(r),
                    ),
                ),
            ),
        )

        st = self.rooms.ensure_state(r)
        topic = st.get("topic")
        reg_txt = "registered" if st.get("registered") else "unregistered"
        modes = self.rooms.get_mode_string(r)
        self._queue_notice(
            outgoing,
            link,
            r,
            "room "
            + r
            + ": "
            + reg_txt
            + "; topic="
            + (topic or "(none)")
            + "; modes="
            + modes,
        )
        self.rooms.touch_room(r)
        self.manager._notify_change(self)

    def _handle_part(self, link, sess, env, outgoing):
        room = env.get(proto.K_ROOM)
        if not isinstance(room, str) or not room:
            self._queue_error(outgoing, link, "PART requires room name")
            return
        try:
            r = self._norm_room(room)
        except ValueError as e:
            self._queue_error(outgoing, link, str(e))
            return

        if r not in sess.rooms:
            self._queue_error(outgoing, link, "not in room", room=r)
            return

        self._force_leave_room(
            link,
            sess,
            r,
            outgoing,
            ack_parted=True,
        )
        self._record_event("part", peer=sess.peer, room=r)

    def _force_leave_room(
        self,
        link,
        sess,
        room,
        outgoing,
        *,
        error_text=None,
        ack_parted=False,
    ):
        """Remove a link from a room and fan out PARTED to remaining members."""
        r = room
        sess.rooms.discard(r)
        members = self._room_members.get(r)
        remaining = []
        if members is not None:
            members.discard(link)
            remaining = list(members)
            reg = self.rooms.get_state(r)
            if not members and (reg is None or not reg.get("registered")):
                self._room_members.pop(r, None)
                self.rooms.drop_transient_state(r)

        if remaining and sess.peer is not None:
            fanout = proto.encode(
                proto.make_envelope(
                    proto.T_PARTED,
                    src=self.identity.hash,
                    room=r,
                    body=[sess.peer],
                    nick=sess.nick,
                ),
            )
            for member in remaining:
                outgoing.append((member, fanout))

        if error_text:
            self._queue_error(outgoing, link, error_text, room=r)
        elif ack_parted:
            outgoing.append(
                (
                    link,
                    proto.encode(
                        proto.make_envelope(
                            proto.T_PARTED,
                            src=self.identity.hash,
                            room=r,
                            body=[sess.peer] if sess.peer is not None else None,
                        ),
                    ),
                ),
            )
        self.manager._notify_change(self)

    def _handle_message(self, link, sess, env, outgoing):
        t = env.get(proto.K_T)
        room = env.get(proto.K_ROOM)
        body = env.get(proto.K_BODY)

        if not isinstance(body, str):
            self._queue_error(
                outgoing,
                link,
                "message body must be text",
                room=room if isinstance(room, str) else None,
            )
            return

        if t in (proto.T_MSG, proto.T_NOTICE) and isinstance(body, str):
            if body.strip().startswith("/"):
                if self._commands.handle(self, link, sess, room, body, outgoing):
                    return
                self._queue_error(outgoing, link, "unrecognized command", room=room)
                return

        if not isinstance(room, str) or not room:
            self._queue_error(outgoing, link, "message requires room name")
            return
        if len(body.encode("utf-8", errors="replace")) > self.max_msg_body_bytes:
            self._queue_error(outgoing, link, "message too large")
            return
        try:
            r = self._norm_room(room)
        except ValueError as e:
            self._queue_error(outgoing, link, str(e))
            return

        peer = sess.peer if isinstance(sess.peer, (bytes, bytearray)) else None

        if r not in sess.rooms:
            st_check = self.rooms.get_state(r)
            if st_check is None and not self._room_members.get(r):
                self._queue_error(outgoing, link, "no such room", room=r)
                return
            if st_check is not None and bool(st_check.get("no_outside_msgs")):
                self._queue_error(outgoing, link, "no outside messages (+n)", room=r)
                return

        if peer is not None and self.rooms.is_room_banned(r, peer):
            self._queue_error(outgoing, link, "banned from room", room=r)
            return

        if self.rooms.is_room_moderated(r) and not self.rooms.is_room_voiced(r, peer):
            self._queue_error(outgoing, link, "room is moderated (+m)", room=r)
            return

        members = self._room_members.get(r)
        if not members:
            self._queue_error(outgoing, link, "no such room", room=r)
            return

        env[proto.K_SRC] = (
            bytes(sess.peer) if isinstance(sess.peer, (bytes, bytearray)) else sess.peer
        )
        env[proto.K_ROOM] = r
        incoming_nick = proto.normalize_nick(env.get(proto.K_NICK), self.max_nick_bytes)
        if incoming_nick is not None:
            sess.nick = incoming_nick
            env[proto.K_NICK] = incoming_nick
        elif sess.nick:
            env[proto.K_NICK] = sess.nick
        else:
            env.pop(proto.K_NICK, None)

        payload = proto.encode(env)
        self._record_message_log(r, sess, env)
        for member in list(members):
            outgoing.append((member, payload))
        if t in (proto.T_MSG, proto.T_ACTION) and link not in members:
            # A sender outside the room never receives the fanout echo, so
            # without a direct receipt its client would show a delivered
            # message as failed once the echo wait expires.
            mid = env.get(proto.K_ID)
            if isinstance(mid, (bytes, bytearray)):
                outgoing.append(
                    (
                        link,
                        proto.encode(
                            proto.make_envelope(
                                proto.T_SEEN,
                                src=self.identity.hash,
                                room=r,
                                body=[bytes(mid)],
                            ),
                        ),
                    ),
                )
        self._bump("messages_relayed")

    def _record_message_log(self, room, sess, env):
        t = env.get(proto.K_T)
        if t not in (proto.T_MSG, proto.T_ACTION):
            return
        body = env.get(proto.K_BODY)
        if not isinstance(body, str) or not body.strip():
            return
        if body.strip().startswith("/"):
            return
        peer = sess.peer
        if not isinstance(peer, (bytes, bytearray)):
            return
        nick = sess.nick if isinstance(sess.nick, str) else None
        if nick is None:
            incoming = proto.normalize_nick(env.get(proto.K_NICK), self.max_nick_bytes)
            if incoming is not None:
                nick = incoming
        text = body
        if len(text.encode("utf-8", errors="replace")) > 500:
            text = text[:500] + "..."
        mid = env.get(proto.K_ID)
        with self._lock:
            self._message_log.append(
                {
                    "ts": proto.now_ms(),
                    "room": room,
                    "peer": bytes(peer).hex(),
                    "nick": nick,
                    "kind": "action" if t == proto.T_ACTION else "msg",
                    "text": text,
                    "mid": bytes(mid) if isinstance(mid, (bytes, bytearray)) else None,
                },
            )

    def _handle_sync(self, link, sess, env, outgoing):
        """Answer which of the requester's own envelope ids were relayed.

        Only mids recorded under the requesting peer confirm: answering
        for any logged mid would turn the hub into an oracle for message
        ids it relayed for other people.
        """
        peer = sess.peer
        if not isinstance(peer, (bytes, bytearray)):
            return
        body = env.get(proto.K_BODY)
        if not isinstance(body, list):
            return
        room = env.get(proto.K_ROOM)
        r = None
        if isinstance(room, str) and room.strip():
            try:
                r = self._norm_room(room)
            except ValueError:
                return
        want = set()
        for raw in body:
            if isinstance(raw, (bytes, bytearray)):
                want.add(bytes(raw))
            if len(want) >= proto.SYNC_MAX_MIDS:
                break
        if not want:
            return
        ph = bytes(peer).hex()
        found = []
        with self._lock:
            for entry in self._message_log:
                if entry.get("peer") != ph:
                    continue
                if r is not None and entry.get("room") != r:
                    continue
                mid = entry.get("mid")
                if isinstance(mid, (bytes, bytearray)) and bytes(mid) in want:
                    found.append(bytes(mid))
        if not found:
            return
        outgoing.append(
            (
                link,
                proto.encode(
                    proto.make_envelope(
                        proto.T_SEEN,
                        src=self.identity.hash,
                        room=r,
                        body=found,
                    ),
                ),
            ),
        )

    def _flush_outgoing(self, outgoing):
        for out_link, payload in outgoing:
            self._send_payload(out_link, payload)

    def _queue_notice(self, outgoing, link, room, text):
        outgoing.append(
            (
                link,
                proto.encode(
                    proto.make_envelope(
                        proto.T_NOTICE,
                        src=self.identity.hash,
                        room=room,
                        body=text,
                    ),
                ),
            ),
        )

    def _queue_error(self, outgoing, link, text, room=None):
        outgoing.append(
            (
                link,
                proto.encode(
                    proto.make_envelope(
                        proto.T_ERROR,
                        src=self.identity.hash,
                        room=room,
                        body=text,
                    ),
                ),
            ),
        )
