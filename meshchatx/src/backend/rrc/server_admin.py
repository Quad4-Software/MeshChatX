# SPDX-License-Identifier: 0BSD

import time

from meshchatx.src.backend.rrc.identity_util import parse_identity_hash
from meshchatx.src.backend.rrc.server_config import (
    HUB_CONFIG_VERSION,
)


class RRCHubServerAdminMixin:
    def admin_kick_from_room(self, peer_hex, room):
        peer = parse_identity_hash(peer_hex)
        if peer is None:
            msg = "invalid peer hash"
            raise ValueError(msg)
        r = self._norm_room(room)
        outgoing = []
        target_link = None
        tsess = None
        with self._lock:
            for link, sess in self._sessions.items():
                if (
                    isinstance(sess.peer, (bytes, bytearray))
                    and bytes(sess.peer) == peer
                    and r in sess.rooms
                ):
                    target_link = link
                    tsess = sess
                    break
        if target_link is None:
            msg = "peer not in room"
            raise ValueError(msg)
        self._force_leave_room(
            target_link,
            tsess,
            r,
            outgoing,
            error_text="kicked from " + r,
        )
        with self._lock:
            self._bump("kicks")
            self._record_event("kick", peer=peer, room=r)
        self._flush_outgoing(outgoing)
        return True

    def admin_hub_ban(self, peer_hex):
        peer = parse_identity_hash(peer_hex)
        if peer is None:
            msg = "invalid peer hash"
            raise ValueError(msg)
        outgoing = []
        self.policy.add_ban(peer)
        self.policy.save()
        with self._lock:
            self._bump("bans")
            self._record_event("ban", peer=peer)
        self._disconnect_banned(peer, outgoing, "banned (kline)")
        self._flush_outgoing(outgoing)
        return True

    def admin_room_ban(self, peer_hex, room):
        peer = parse_identity_hash(peer_hex)
        if peer is None:
            msg = "invalid peer hash"
            raise ValueError(msg)
        r = self._norm_room(room)
        outgoing = []
        with self._lock:
            st = self.rooms.ensure_state(r)
            bans = st.setdefault("bans", set())
            bans.add(peer)
            self._bump("bans")
            self._record_event("room_ban", peer=peer, room=r)
            self.rooms.touch_room(r)
            self.rooms.persist(r)
            for member in list(self._room_members.get(r, set())):
                ms = self._sessions.get(member)
                if ms is not None and isinstance(ms.peer, (bytes, bytearray)):
                    if bytes(ms.peer) == peer:
                        self._force_leave_room(
                            member,
                            ms,
                            r,
                            outgoing,
                            error_text="banned from " + r,
                        )
        self._flush_outgoing(outgoing)
        return True

    def to_dict(self):
        """Return a JSON-serializable summary of this hub."""
        with self._lock:
            rooms = []
            names = set(self.rooms._registry.keys()) | set(self._room_members.keys())
            for name in sorted(names):
                cfg = self.rooms.room_config_for_api(name)
                cfg["members"] = len(self._room_members.get(name, set()))
                rooms.append(cfg)
            policy = self.policy.to_dict()
            uptime_seconds = 0
            if self.running and self._started_at is not None:
                uptime_seconds = max(0, int(time.time() - self._started_at))
            return {
                "id": self.hub_id,
                "name": self.name,
                "dest_hash": self.dest_hash.hex() if self.dest_hash else None,
                "enabled": self.enabled,
                "running": self.running,
                "uptime_seconds": uptime_seconds,
                "announce": self.announce,
                "announce_interval_seconds": self.announce_interval_seconds,
                "rate_limit_msgs_per_minute": self.rate_limit_msgs_per_minute,
                "greeting": self.greeting,
                "clients": sum(1 for s in self._sessions.values() if s.welcomed),
                "trusted_identities": policy["trusted_identities"],
                "banned_identities": policy["banned_identities"],
                "rooms": rooms,
            }

    def config_entry(self):
        with self._lock:
            rooms = []
            for name in sorted(self.rooms._registry.keys()):
                st = self.rooms._registry[name]
                rooms.append(
                    {
                        "name": name,
                        "topic": st.get("topic"),
                        "private": bool(st.get("private")),
                        "moderated": bool(st.get("moderated")),
                        "invite_only": bool(st.get("invite_only")),
                        "topic_ops_only": bool(st.get("topic_ops_only")),
                        "no_outside_msgs": bool(st.get("no_outside_msgs")),
                        "key": st.get("key"),
                    },
                )
            policy = self.policy.to_dict()
        return {
            "id": self.hub_id,
            "name": self.name,
            "config_version": HUB_CONFIG_VERSION,
            "enabled": self.enabled,
            "announce": self.announce,
            "announce_interval_seconds": self.announce_interval_seconds,
            "rate_limit_msgs_per_minute": self.rate_limit_msgs_per_minute,
            "greeting": self.greeting,
            "trusted_identities": policy["trusted_identities"],
            "banned_identities": policy["banned_identities"],
            "rooms": rooms,
        }
