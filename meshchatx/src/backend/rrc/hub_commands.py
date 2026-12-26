# SPDX-License-Identifier: 0BSD

"""Operator and moderation commands for hosted RRC hubs (rrcd-compatible)."""

import time

from meshchatx.src.backend.rrc import protocol as proto
from meshchatx.src.backend.rrc.identity_util import (
    find_session_by_token,
    find_sessions_by_token,
    format_ambiguous_targets,
    parse_identity_hash,
    resolve_identity_hash,
)
from meshchatx.src.backend.rrc.room_key_crypto import normalize_room_key
from meshchatx.src.backend.rrc.rooms_toml import INVITE_DEFAULT_TTL_S


def _room_state_has_key(st):
    return isinstance(st.get("key"), str) and bool(st.get("key"))


HELP_TEXT = (
    "commands: /list, /who [room], /nick <name>, /topic <room> [text], "
    "/kick <room> <nick|hash>, /ban <room> add|del|list [target], "
    "/invite <room> add|del|list [target], /mode <room> <flags>, "
    "/register <room>, /unregister <room>, /op|/deop|/voice|/devoice <room> <target>, "
    "/kline add|del|list [hash], /history [room] [n], /help"
)

HISTORY_DEFAULT_LIMIT = 20
HISTORY_MAX_LIMIT = 50


def _format_history_line(entry):
    ts = entry.get("ts")
    try:
        stamp = time.strftime("%H:%M", time.gmtime(float(ts) / 1000.0))
    except (TypeError, ValueError, OverflowError):
        stamp = "??:??"
    nick = entry.get("nick")
    if not isinstance(nick, str) or not nick:
        peer = entry.get("peer")
        nick = peer[:12] if isinstance(peer, str) and peer else "?"
    text = entry.get("text")
    if not isinstance(text, str):
        text = ""
    if entry.get("kind") == "action":
        return "[" + stamp + "] * " + nick + " " + text
    return "[" + stamp + "] " + nick + ": " + text


class HubCommandHandler:
    """Dispatches in-room slash commands for RRCHubServer."""

    def handle(self, server, link, sess, room, text, outgoing):
        cmdline = text.strip()
        if not cmdline.startswith("/"):
            return False
        parts = [p for p in cmdline[1:].split() if p]
        if not parts:
            return False
        cmd = parts[0].lower()
        peer = sess.peer if isinstance(sess.peer, (bytes, bytearray)) else None

        if cmd == "help":
            server._queue_notice(outgoing, link, room, HELP_TEXT)
            return True

        if cmd == "list":
            return self._cmd_list(server, link, outgoing)

        if cmd in ("who", "names"):
            return self._cmd_who(server, link, room, parts, outgoing, peer)

        if cmd == "nick":
            return self._cmd_nick(server, link, sess, room, parts, outgoing)

        if cmd == "topic":
            return self._cmd_topic(server, link, room, parts, outgoing, peer)

        if cmd == "kick":
            return self._cmd_kick(server, link, room, parts, outgoing, peer)

        if cmd == "kline":
            return self._cmd_kline(server, link, parts, outgoing, peer)

        if cmd == "register":
            return self._cmd_register(server, link, sess, room, parts, outgoing, peer)

        if cmd == "unregister":
            return self._cmd_unregister(server, link, sess, room, parts, outgoing, peer)

        if cmd in ("op", "deop", "voice", "devoice"):
            return self._cmd_op_voice(server, link, room, parts, outgoing, peer, cmd)

        if cmd == "mode":
            return self._cmd_mode(server, link, room, parts, outgoing, peer)

        if cmd == "ban":
            return self._cmd_ban(server, link, room, parts, outgoing, peer)

        if cmd == "invite":
            return self._cmd_invite(server, link, room, parts, outgoing, peer)

        if cmd == "history":
            return self._cmd_history(server, link, sess, room, parts, outgoing)

        return False

    def _cmd_list(self, server, link, outgoing):
        public = []
        for room_name, st in server.rooms._state.items():
            if st.get("registered") and not st.get("private"):
                public.append((room_name, st.get("topic"), _room_state_has_key(st)))
        for room_name, st in server.rooms._registry.items():
            if room_name not in server.rooms._state and not st.get("private"):
                public.append((room_name, st.get("topic"), _room_state_has_key(st)))
        if not public:
            server._queue_notice(outgoing, link, None, "No public rooms registered")
            return True
        max_rooms = max(1, int(getattr(server, "max_list_rooms", 256)))
        max_bytes = max(64, int(getattr(server, "max_list_notice_bytes", 64 * 1024)))
        lines = ["Registered public rooms:"]
        used = len(lines[0].encode("utf-8"))
        listed = 0
        for name, topic, has_key in sorted(public, key=lambda x: x[0]):
            if listed >= max_rooms:
                break
            line = "  " + name
            if has_key:
                line += " [+k]"
            topic_txt = topic.strip() if isinstance(topic, str) else ""
            if topic_txt:
                if len(topic_txt) > 1024:
                    topic_txt = topic_txt[:1024]
                line += " - " + topic_txt
            encoded = len(line.encode("utf-8", errors="replace")) + 1
            if used + encoded > max_bytes:
                break
            lines.append(line)
            used += encoded
            listed += 1
        server._queue_notice(outgoing, link, None, "\n".join(lines))
        return True

    def _cmd_who(self, server, link, room, parts, outgoing, peer):
        target = parts[1] if len(parts) >= 2 else room
        if not isinstance(target, str) or not target:
            server._queue_notice(outgoing, link, None, "usage: /who [room]")
            return True
        try:
            r = server._norm_room(target)
        except ValueError as e:
            server._queue_notice(outgoing, link, None, "bad room: " + str(e))
            return True
        st = server.rooms.get_state(r)
        if st is not None and st.get("private"):
            is_member = link in server._room_members.get(r, set())
            can_see = (
                is_member
                or server.rooms.is_room_op(r, peer)
                or server.policy.is_server_op(peer)
            )
            if not can_see:
                # Same shape as an empty/unknown room so outsiders cannot
                # distinguish private registered rooms from nonexistent ones.
                server._queue_notice(
                    outgoing,
                    link,
                    None,
                    "members in " + r + ": (none)",
                )
                return True
        members = []
        for member in server._room_members.get(r, set()):
            s = server._sessions.get(member)
            if s is None:
                continue
            ident = (
                bytes(s.peer).hex() if isinstance(s.peer, (bytes, bytearray)) else "?"
            )
            if s.nick:
                members.append(s.nick + " (" + ident[:12] + ")")
            else:
                members.append(ident)
        server._queue_notice(
            outgoing,
            link,
            None,
            "members in " + r + ": " + (", ".join(members) if members else "(none)"),
        )
        return True

    def _cmd_nick(self, server, link, sess, room, parts, outgoing):
        if len(parts) < 2:
            server._queue_notice(outgoing, link, room, "usage: /nick <name>")
            return True
        n = proto.normalize_nick(" ".join(parts[1:]), server.max_nick_bytes)
        if n is None:
            server._queue_notice(outgoing, link, room, "invalid nickname")
            return True
        sess.nick = n
        server._queue_notice(outgoing, link, room, "nickname set to " + n)
        return True

    def _cmd_topic(self, server, link, room, parts, outgoing, peer):
        if len(parts) < 2:
            server._queue_notice(outgoing, link, None, "usage: /topic <room> [topic]")
            return True
        try:
            r = server._norm_room(parts[1])
        except ValueError as e:
            server._queue_notice(outgoing, link, None, "bad room: " + str(e))
            return True
        is_member = link in server._room_members.get(r, set())
        is_server_op = server.policy.is_server_op(peer)
        st = server.rooms.get_state(r)
        is_room_op = False
        if st is not None and isinstance(peer, (bytes, bytearray)):
            founder = st.get("founder")
            ops = st.get("ops") or set()
            peer_b = bytes(peer)
            if (
                isinstance(founder, (bytes, bytearray)) and bytes(founder) == peer_b
            ) or (isinstance(ops, set) and peer_b in {bytes(x) for x in ops}):
                is_room_op = True
        can_see = is_member or is_room_op or is_server_op
        if len(parts) == 2:
            # Do not create ghost room state on read. Hide private topics from outsiders.
            if st is not None and st.get("private") and not can_see:
                server._queue_notice(
                    outgoing,
                    link,
                    room,
                    f"topic for {r}: (none)",
                )
                return True
            topic = st.get("topic") if st is not None else None
            server._queue_notice(
                outgoing,
                link,
                room,
                f"topic for {r}: {topic or '(none)'}",
            )
            return True
        if not is_member and not is_server_op:
            server._queue_error(outgoing, link, "not in room", room=r)
            return True
        st = server.rooms.ensure_state(r)
        if not server.rooms.is_room_op(r, peer):
            if bool(st.get("topic_ops_only")):
                server._queue_error(outgoing, link, "not authorized (+t)", room=r)
                return True
        topic = " ".join(parts[2:]).strip()
        st["topic"] = topic or None
        server.rooms.touch_room(r)
        server.rooms.persist(r)
        for member in list(server._room_members.get(r, set())):
            server._queue_notice(
                outgoing,
                member,
                r,
                f"topic for {r} is now: {topic or '(cleared)'}",
            )
        return True

    def _cmd_kick(self, server, link, room, parts, outgoing, peer):
        if len(parts) < 3:
            server._queue_notice(
                outgoing,
                link,
                None,
                "usage: /kick <room> <nick|hashprefix>",
            )
            return True
        try:
            r = server._norm_room(parts[1])
        except ValueError as e:
            server._queue_notice(outgoing, link, room, "bad room: " + str(e))
            return True
        if not server.rooms.is_room_op(r, peer):
            server._queue_error(outgoing, link, "not authorized", room=r)
            return True
        target_link = find_session_by_token(server, parts[2], room=r)
        if target_link is None:
            matches = find_sessions_by_token(server, parts[2], room=r)
            server._queue_notice(
                outgoing,
                link,
                room,
                format_ambiguous_targets(parts[2], matches),
            )
            return True
        tsess = server._sessions.get(target_link)
        if tsess is None or r not in tsess.rooms:
            server._queue_notice(outgoing, link, room, "target not in room")
            return True
        server._force_leave_room(
            target_link,
            tsess,
            r,
            outgoing,
            error_text=f"kicked from {r}",
        )
        server._bump("kicks")
        server._record_event("kick", peer=tsess.peer, room=r)
        server._queue_notice(outgoing, link, room, f"kicked {parts[2]} from {r}")
        return True

    def _cmd_kline(self, server, link, parts, outgoing, peer):
        if not server.policy.is_server_op(peer):
            server._queue_error(outgoing, link, "not authorized")
            return True
        if len(parts) < 2:
            server._queue_notice(
                outgoing,
                link,
                None,
                "usage: /kline add|del|list [nick|hashprefix|hash]",
            )
            return True
        op = parts[1].lower()
        if op == "list":
            items = server.policy.list_banned_hex()
            server._queue_notice(
                outgoing,
                link,
                None,
                "klines: " + (", ".join(items) if items else "(none)"),
            )
            return True
        if op not in ("add", "del"):
            server._queue_notice(
                outgoing,
                link,
                None,
                "usage: /kline add|del|list [nick|hashprefix|hash]",
            )
            return True
        if len(parts) < 3:
            server._queue_notice(
                outgoing,
                link,
                None,
                f"usage: /kline {op} <nick|hashprefix|hash>",
            )
            return True
        target_hash, _ = resolve_identity_hash(server, parts[2])
        if target_hash is None:
            target_hash = parse_identity_hash(parts[2])
        if target_hash is None:
            server._queue_notice(outgoing, link, None, f"no match for {parts[2]}")
            return True
        if op == "add":
            server.policy.add_ban(target_hash)
            server.policy.save()
            server._bump("bans")
            server._record_event("ban", peer=target_hash)
            server._disconnect_banned(target_hash, outgoing, "banned (kline)")
            server._queue_notice(
                outgoing,
                link,
                None,
                f"kline added for {target_hash.hex()}",
            )
        elif server.policy.is_banned(target_hash):
            server.policy.remove_ban(target_hash)
            server.policy.save()
            server._queue_notice(
                outgoing,
                link,
                None,
                f"kline removed for {target_hash.hex()}",
            )
        else:
            server._queue_notice(
                outgoing,
                link,
                None,
                f"not klined: {target_hash.hex()}",
            )
        return True

    def _cmd_register(self, server, link, sess, room, parts, outgoing, peer):
        if len(parts) < 2:
            server._queue_notice(outgoing, link, None, "usage: /register <room>")
            return True
        try:
            r = server._norm_room(parts[1])
        except ValueError as e:
            server._queue_notice(outgoing, link, room, "bad room: " + str(e))
            return True
        if r not in sess.rooms:
            server._queue_notice(
                outgoing,
                link,
                room,
                "must be present in the room to register it",
            )
            return True
        st = server.rooms.ensure_state(r)
        founder = st.get("founder")
        if founder is not None and peer is not None and bytes(founder) != bytes(peer):
            if not server.rooms.is_room_op(r, peer):
                server._queue_error(
                    outgoing,
                    link,
                    "only the room founder can register",
                    room=r,
                )
                return True
        elif founder is None and st.get("registered") and peer is not None:
            # An already-registered room with no founder (e.g. created via the
            # API) must not be claimed by the first member to send /register.
            if not server.policy.is_server_op(peer):
                server._queue_error(
                    outgoing,
                    link,
                    "registered room has no founder; only hub operators can claim it",
                    room=r,
                )
                return True
        if not st.get("registered"):
            cap_error = server.rooms.registration_cap_error(r, founder=peer)
            if cap_error is not None:
                server._queue_error(outgoing, link, cap_error, room=r)
                return True
        st["registered"] = True
        if st.get("founder") is None and peer is not None:
            st["founder"] = peer
            st.setdefault("ops", set()).add(peer)
        server.rooms.touch_room(r)
        server.rooms.persist(r)
        server._queue_notice(outgoing, link, room, f"registered room {r}")
        server.manager._notify_change(server)
        return True

    def _cmd_unregister(self, server, link, sess, room, parts, outgoing, peer):
        if len(parts) < 2:
            server._queue_notice(outgoing, link, None, "usage: /unregister <room>")
            return True
        try:
            r = server._norm_room(parts[1])
        except ValueError as e:
            server._queue_notice(outgoing, link, room, "bad room: " + str(e))
            return True
        if r not in sess.rooms:
            server._queue_notice(
                outgoing,
                link,
                room,
                "must be present in the room to unregister it",
            )
            return True
        st = server.rooms.ensure_state(r)
        founder = st.get("founder")
        if founder is not None and peer is not None and bytes(founder) != bytes(peer):
            if not server.policy.is_server_op(peer):
                server._queue_error(
                    outgoing,
                    link,
                    "only the room founder can unregister",
                    room=r,
                )
                return True
        elif founder is None and st.get("registered") and peer is not None:
            if not server.policy.is_server_op(peer):
                server._queue_error(
                    outgoing,
                    link,
                    "registered room has no founder; only hub operators can unregister it",
                    room=r,
                )
                return True
        if not st.get("registered"):
            server._queue_notice(outgoing, link, room, f"room {r} is not registered")
            return True
        server.rooms.unregister_room(r)
        server._queue_notice(outgoing, link, room, f"unregistered room {r}")
        server.manager._notify_change(server)
        return True

    def _cmd_op_voice(self, server, link, room, parts, outgoing, peer, cmd):
        if len(parts) < 3:
            server._queue_notice(
                outgoing,
                link,
                None,
                f"usage: /{cmd} <room> <nick|hashprefix|hash>",
            )
            return True
        try:
            r = server._norm_room(parts[1])
        except ValueError as e:
            server._queue_notice(outgoing, link, None, "bad room: " + str(e))
            return True
        if not server.rooms.is_room_op(r, peer):
            server._queue_error(outgoing, link, "not authorized", room=r)
            return True
        target_hash, matches = resolve_identity_hash(server, parts[2], room=r)
        if target_hash is None:
            server._queue_notice(
                outgoing,
                link,
                room,
                format_ambiguous_targets(parts[2], matches),
            )
            return True
        st = server.rooms.ensure_state(r)
        founder = st.get("founder")
        founder_b = bytes(founder) if isinstance(founder, (bytes, bytearray)) else None
        if cmd in ("op", "deop"):
            ops = st.setdefault("ops", set())
            if cmd == "op":
                ops.add(target_hash)
                server._queue_notice(outgoing, link, room, f"op granted in {r}")
            else:
                if founder_b is not None and target_hash == founder_b:
                    server._queue_notice(outgoing, link, room, "cannot deop founder")
                    return True
                ops.discard(target_hash)
                server._queue_notice(outgoing, link, room, f"op removed in {r}")
        else:
            voiced = st.setdefault("voiced", set())
            if cmd == "voice":
                voiced.add(target_hash)
                server._queue_notice(outgoing, link, room, f"voice granted in {r}")
            else:
                voiced.discard(target_hash)
                server._queue_notice(outgoing, link, room, f"voice removed in {r}")
        server.rooms.touch_room(r)
        server.rooms.persist(r)
        return True

    def _cmd_mode(self, server, link, room, parts, outgoing, peer):
        if len(parts) < 3:
            server._queue_notice(
                outgoing,
                link,
                None,
                "usage: /mode <room> (+m|-m|+i|-i|+t|-t|+n|-n|+p|-p|+k|-k) [key] | "
                "/mode <room> (+o|-o|+v|-v) <nick|hash>",
            )
            return True
        try:
            r = server._norm_room(parts[1])
        except ValueError as e:
            server._queue_notice(outgoing, link, None, "bad room: " + str(e))
            return True
        if not server.rooms.is_room_op(r, peer):
            server._queue_error(outgoing, link, "not authorized", room=r)
            return True
        flag = parts[2].lower()
        st = server.rooms.ensure_state(r)
        if flag in ("+m", "-m"):
            st["moderated"] = flag == "+m"
        elif flag in ("+i", "-i"):
            st["invite_only"] = flag == "+i"
        elif flag in ("+t", "-t"):
            st["topic_ops_only"] = flag == "+t"
        elif flag in ("+n", "-n"):
            st["no_outside_msgs"] = flag == "+n"
        elif flag in ("+p", "-p"):
            st["private"] = flag == "+p"
        elif flag in ("+k", "-k"):
            if flag == "+k":
                if len(parts) < 4:
                    server._queue_notice(
                        outgoing,
                        link,
                        room,
                        "usage: /mode <room> +k <key>",
                    )
                    return True
                key = " ".join(parts[3:]).strip()
                if not key:
                    server._queue_notice(outgoing, link, room, "key must not be empty")
                    return True
                try:
                    st["key"] = normalize_room_key(key)
                except ValueError as e:
                    server._queue_notice(outgoing, link, room, str(e))
                    return True
            else:
                st["key"] = None
        elif flag in ("+r", "-r"):
            server._queue_notice(
                outgoing,
                link,
                room,
                "use /register or /unregister to change +r",
            )
            return True
        elif flag in ("+o", "-o", "+v", "-v"):
            if len(parts) < 4:
                server._queue_notice(
                    outgoing,
                    link,
                    room,
                    "usage: /mode <room> (+o|-o|+v|-v) <nick|hashprefix|hash>",
                )
                return True
            target_hash, matches = resolve_identity_hash(server, parts[3], room=r)
            if target_hash is None:
                server._queue_notice(
                    outgoing,
                    link,
                    room,
                    format_ambiguous_targets(parts[3], matches),
                )
                return True
            founder = st.get("founder")
            founder_b = (
                bytes(founder) if isinstance(founder, (bytes, bytearray)) else None
            )
            if flag in ("+o", "-o"):
                ops = st.setdefault("ops", set())
                if flag == "+o":
                    ops.add(target_hash)
                elif founder_b is not None and target_hash == founder_b:
                    server._queue_notice(outgoing, link, room, "cannot deop founder")
                    return True
                else:
                    ops.discard(target_hash)
            else:
                voiced = st.setdefault("voiced", set())
                if flag == "+v":
                    voiced.add(target_hash)
                else:
                    voiced.discard(target_hash)
        else:
            server._queue_notice(
                outgoing,
                link,
                room,
                "supported modes: +m -m +i -i +k -k +t -t +n -n +p -p +r -r +o -o +v -v",
            )
            return True
        server.rooms.touch_room(r)
        server.rooms.persist(r)
        server.rooms.broadcast_mode(r, outgoing)
        server.manager._notify_change(server)
        return True

    def _cmd_ban(self, server, link, room, parts, outgoing, peer):
        if len(parts) < 3:
            server._queue_notice(
                outgoing,
                link,
                None,
                "usage: /ban <room> add|del|list [nick|hashprefix|hash]",
            )
            return True
        try:
            r = server._norm_room(parts[1])
        except ValueError as e:
            server._queue_notice(outgoing, link, None, "bad room: " + str(e))
            return True
        op = parts[2].lower()
        if not server.rooms.is_room_op(r, peer):
            server._queue_error(outgoing, link, "not authorized", room=r)
            return True
        st = server.rooms.ensure_state(r)
        bans = st.setdefault("bans", set())
        if op == "list":
            if not bans:
                server._queue_notice(outgoing, link, room, f"no bans in {r}")
            else:
                items = sorted(bytes(x).hex() for x in bans)
                server._queue_notice(
                    outgoing,
                    link,
                    room,
                    f"bans in {r}: " + ", ".join(items),
                )
            return True
        if op not in ("add", "del"):
            server._queue_notice(
                outgoing,
                link,
                room,
                "usage: /ban <room> add|del|list [nick|hashprefix|hash]",
            )
            return True
        if len(parts) < 4:
            server._queue_notice(
                outgoing,
                link,
                room,
                f"usage: /ban {r} {op} <nick|hashprefix|hash>",
            )
            return True
        target_hash, matches = resolve_identity_hash(server, parts[3], room=r)
        if target_hash is None:
            server._queue_notice(
                outgoing,
                link,
                room,
                format_ambiguous_targets(parts[3], matches),
            )
            return True
        if op == "add":
            bans.add(target_hash)
            server._bump("bans")
            server._record_event("room_ban", peer=target_hash, room=r)
            server.rooms.touch_room(r)
            server.rooms.persist(r)
            for member in list(server._room_members.get(r, set())):
                ms = server._sessions.get(member)
                if ms is not None and isinstance(ms.peer, (bytes, bytearray)):
                    if bytes(ms.peer) == target_hash:
                        server._force_leave_room(
                            member,
                            ms,
                            r,
                            outgoing,
                            error_text=f"banned from {r}",
                        )
            server._queue_notice(outgoing, link, room, f"ban added in {r}")
        else:
            bans.discard(target_hash)
            server.rooms.touch_room(r)
            server.rooms.persist(r)
            server._queue_notice(outgoing, link, room, f"ban removed in {r}")
        return True

    def _cmd_invite(self, server, link, room, parts, outgoing, peer):
        if len(parts) < 3:
            server._queue_notice(
                outgoing,
                link,
                None,
                "usage: /invite <room> add|del|list [nick|hashprefix|hash]",
            )
            return True
        try:
            r = server._norm_room(parts[1])
        except ValueError as e:
            server._queue_notice(outgoing, link, None, "bad room: " + str(e))
            return True
        if not server.rooms.is_room_op(r, peer):
            server._queue_error(outgoing, link, "not authorized", room=r)
            return True
        op = parts[2].lower()
        st = server.rooms.ensure_state(r)
        invited = st.setdefault("invited", {})
        if server.rooms.prune_expired_invites(r):
            server.rooms.persist(r)
        if op == "list":
            now = float(time.time())
            items = []
            for h, exp in invited.items():
                try:
                    exp_f = float(exp)
                except (TypeError, ValueError):
                    continue
                if exp_f > now:
                    items.append(f"{bytes(h).hex()} expires_in={int(exp_f - now)}s")
            server._queue_notice(
                outgoing,
                link,
                room,
                f"invites in {r}: " + (", ".join(sorted(items)) if items else "(none)"),
            )
            return True
        if op not in ("add", "del"):
            server._queue_notice(
                outgoing,
                link,
                room,
                "usage: /invite <room> add|del|list [nick|hashprefix|hash]",
            )
            return True
        if len(parts) < 4:
            server._queue_notice(
                outgoing,
                link,
                room,
                f"usage: /invite {r} {op} <nick|hashprefix|hash>",
            )
            return True
        if op == "add":
            target_link = find_session_by_token(server, parts[3], room=None)
            if target_link is None:
                matches = find_sessions_by_token(server, parts[3], room=None)
                server._queue_error(
                    outgoing,
                    link,
                    f"invite failed: {format_ambiguous_targets(parts[3], matches)}",
                    room=r,
                )
                return True
            tsess = server._sessions.get(target_link)
            ph = tsess.peer if tsess else None
            if not isinstance(ph, (bytes, bytearray)):
                server._queue_error(
                    outgoing,
                    link,
                    "invite failed: target not identified",
                    room=r,
                )
                return True
            target_hash = bytes(ph)
            key_val = st.get("key")
            is_keyed = isinstance(key_val, str) and bool(key_val)
            is_invite_only = bool(st.get("invite_only"))
            if is_keyed:
                msg = (
                    f"You have been invited to join {r}. "
                    "This invite allows joining without the key (+k)."
                )
            else:
                msg = f"You have been invited to join {r}."
            server._queue_notice(outgoing, target_link, r, msg)
            if is_keyed or is_invite_only:
                server.rooms.add_invite(r, target_hash, INVITE_DEFAULT_TTL_S)
                server.rooms.touch_room(r)
                server.rooms.persist(r)
                server._queue_notice(
                    outgoing,
                    link,
                    room,
                    f"invite added in {r} (expires in {int(INVITE_DEFAULT_TTL_S)}s)",
                )
            else:
                server._queue_notice(
                    outgoing,
                    link,
                    room,
                    f"invite sent to {parts[3]} for {r}",
                )
            return True
        target_hash, matches = resolve_identity_hash(server, parts[3], room=None)
        if target_hash is None:
            server._queue_notice(
                outgoing,
                link,
                room,
                format_ambiguous_targets(parts[3], matches),
            )
            return True
        invited.pop(target_hash, None)
        server.rooms.touch_room(r)
        server.rooms.persist(r)
        server._queue_notice(outgoing, link, room, f"invite removed in {r}")
        return True

    def _cmd_history(self, server, link, sess, room, parts, outgoing):
        usage = "usage: /history [room] [n]"
        n = HISTORY_DEFAULT_LIMIT
        target = None
        rest = parts[1:]
        if rest:
            try:
                n = int(rest[0])
                rest = rest[1:]
            except ValueError:
                target = rest[0]
                rest = rest[1:]
        if rest:
            try:
                n = int(rest[0])
                rest = rest[1:]
            except ValueError:
                server._queue_notice(outgoing, link, room, usage)
                return True
        if rest:
            server._queue_notice(outgoing, link, room, usage)
            return True
        n = max(1, min(HISTORY_MAX_LIMIT, n))

        target_room = target if target is not None else room
        if not isinstance(target_room, str) or not target_room.strip():
            server._queue_notice(outgoing, link, room, usage)
            return True
        try:
            r = server._norm_room(target_room)
        except ValueError as e:
            server._queue_notice(outgoing, link, room, "bad room: " + str(e))
            return True
        if r not in sess.rooms:
            server._queue_notice(outgoing, link, room, "not a member of " + r)
            return True

        entries = [e for e in server._message_log if e.get("room") == r]
        entries = entries[-n:]
        if not entries:
            server._queue_notice(outgoing, link, room, "no history for " + r)
            return True

        server._queue_notice(
            outgoing,
            link,
            r,
            "--- history for " + r + " (" + str(len(entries)) + " messages) ---",
        )
        for entry in entries:
            server._queue_notice(outgoing, link, r, _format_history_line(entry))
        server._queue_notice(outgoing, link, r, "--- end history ---")
        server._record_event(
            "history",
            peer=sess.peer,
            room=r,
            detail=str(n),
        )
        return True
