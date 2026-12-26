# SPDX-License-Identifier: 0BSD

import time

from meshchatx.src.backend.rrc import protocol as proto
from meshchatx.src.backend.rrc.identity_util import parse_identity_hash
from meshchatx.src.backend.rrc.room_key_crypto import (
    normalize_room_key,
)


class RRCHubServerRoomsMixin:
    def register_room(
        self,
        name,
        topic=None,
        private=False,
        moderated=False,
        invite_only=False,
        topic_ops_only=False,
        no_outside_msgs=False,
        key=None,
        founder=None,
    ):
        r = self._norm_room(name)
        with self._lock:
            cap_error = self.rooms.registration_cap_error(r, founder=founder)
            if cap_error is not None:
                raise ValueError(cap_error)
            self.rooms.register_room(
                r,
                topic=topic,
                private=private,
                moderated=moderated,
                invite_only=invite_only,
                topic_ops_only=topic_ops_only,
                no_outside_msgs=no_outside_msgs,
                key=key,
                founder=founder,
            )
            self._room_members.setdefault(r, set())
        return r

    def unregister_room(self, name):
        r = proto.normalize_room(name)
        with self._lock:
            self.rooms.unregister_room(r)
            members = self._room_members.get(r)
            if members is not None and not members:
                self._room_members.pop(r, None)
        return r

    def set_room_key(self, name, key):
        """Set or clear the +k room key. Empty/None clears the key."""
        r = proto.normalize_room(name)
        with self._lock:
            st = self.rooms.ensure_state(r)
            if key is None or (isinstance(key, str) and not key.strip()):
                st["key"] = None
            elif isinstance(key, str):
                st["key"] = normalize_room_key(key)
            else:
                msg = "room key must be a string or null"
                raise TypeError(msg)
            if st.get("registered"):
                self.rooms.persist(r)
            outgoing = []
            self.rooms.broadcast_mode(r, outgoing)
        self._flush_outgoing(outgoing)
        return r

    def client_count(self):
        with self._lock:
            return sum(1 for s in self._sessions.values() if s.welcomed)

    def members_dict(self, room=None):
        """Return connected clients, optionally filtered to a single room."""
        with self._lock:
            out = []
            if room is not None:
                r = self._norm_room(room)
                links = list(self._room_members.get(r, set()))
                seen = set()
                for link in links:
                    sess = self._sessions.get(link)
                    if sess is None or not sess.welcomed:
                        continue
                    peer = sess.peer
                    if not isinstance(peer, (bytes, bytearray)):
                        continue
                    ph = bytes(peer)
                    if ph in seen:
                        continue
                    seen.add(ph)
                    out.append(self._member_entry(sess, ph))
            else:
                for sess in self._sessions.values():
                    if not sess.welcomed:
                        continue
                    peer = sess.peer
                    if not isinstance(peer, (bytes, bytearray)):
                        continue
                    out.append(self._member_entry(sess, bytes(peer)))
            out.sort(key=lambda m: m["name"].lower())
            return out

    def _member_entry(self, sess, peer_hash):
        nick = sess.nick if isinstance(sess.nick, str) and sess.nick else None
        return {
            "hash": peer_hash.hex(),
            "name": nick or peer_hash.hex()[:12],
            "nick": nick,
            "rooms": sorted(sess.rooms),
        }

    def rooms_activity(self):
        with self._lock:
            rooms_cfg = {}
            names = set(self.rooms._registry.keys()) | set(self._room_members.keys())
            for name in names:
                cfg = self.rooms.room_config_for_api(name)
                cfg["members"] = len(self._room_members.get(name, set()))
                cfg["message_count"] = 0
                cfg["last_activity_ts"] = None
                rooms_cfg[name] = cfg
            recent = []
            for entry in reversed(self._message_log):
                r = entry.get("room")
                if r in rooms_cfg:
                    rooms_cfg[r]["message_count"] += 1
                    ts = entry.get("ts")
                    if ts is not None and (
                        rooms_cfg[r]["last_activity_ts"] is None
                        or ts > rooms_cfg[r]["last_activity_ts"]
                    ):
                        rooms_cfg[r]["last_activity_ts"] = ts
                if len(recent) < 80:
                    recent.append(dict(entry))
            rooms = [rooms_cfg[n] for n in sorted(rooms_cfg.keys())]
            return {"rooms": rooms, "recent": list(reversed(recent))}

    def stats_dict(self):
        """Return counters and a newest-first event log for observability."""
        with self._lock:
            stats = dict(self._stats)
            stats["sessions"] = len(self._sessions)
            stats["welcomed"] = sum(1 for s in self._sessions.values() if s.welcomed)
            stats["uptime_s"] = (
                int(time.time() - self._started_at) if self._started_at else 0
            )
            events = [dict(e) for e in reversed(self._events)]
        return {"stats": stats, "events": events}

    def messages_for_peer(self, peer_hex, room=None, limit=200):
        peer = parse_identity_hash(peer_hex)
        if peer is None:
            msg = "invalid peer hash"
            raise ValueError(msg)
        ph = peer.hex()
        limit = max(1, min(int(limit) if limit is not None else 200, 500))
        room_n = None
        if isinstance(room, str) and room.strip():
            room_n = self._norm_room(room)
        out = []
        with self._lock:
            for entry in reversed(self._message_log):
                if entry.get("peer") != ph:
                    continue
                if room_n is not None and entry.get("room") != room_n:
                    continue
                out.append(dict(entry))
                if len(out) >= limit:
                    break
        out.reverse()
        return out
