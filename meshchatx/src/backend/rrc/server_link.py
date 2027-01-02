# SPDX-License-Identifier: 0BSD

import contextlib
import os

import RNS

from meshchatx.src.backend.rrc import protocol as proto
from meshchatx.src.backend.rrc.hub_policy import HubPolicy
from meshchatx.src.backend.rrc.room_registry import RoomRegistry
from meshchatx.src.backend.rrc.rooms_toml import INVITE_DEFAULT_TTL_S, RoomsTomlStore
from meshchatx.src.backend.rrc.server_config import (
    HUB_CONFIG_FILENAME,
    MIN_SESSIONS_PER_PEER,
    ROOMS_FILENAME,
)
from meshchatx.src.backend.rrc.server_loopback import _LoopbackEndpoint, _Session


class RRCHubServerLinkMixin:
    def _on_link(self, link):
        with self._lock:
            self._stats["links_total"] += 1
            over_cap = len(self._sessions) >= max(1, int(self.max_sessions))
            if over_cap:
                self._stats["session_cap_drops"] += 1
                self._record_event("session_cap_drop")
            else:
                self._sessions[link] = _Session()
        if over_cap:
            with contextlib.suppress(Exception):
                if hasattr(link, "teardown"):
                    link.teardown()
            return
        link.set_packet_callback(lambda data, pkt: self._on_packet(link, data))
        link.set_link_closed_callback(self._on_close)
        link.set_remote_identified_callback(self._on_remote_identified)

    def configure_storage(self, hub_dir, trusted=None, banned=None):
        """Attach per-hub storage (hub.toml, rooms.toml) under hub_dir."""
        self._hub_dir = hub_dir
        os.makedirs(hub_dir, exist_ok=True)
        policy_path = os.path.join(hub_dir, HUB_CONFIG_FILENAME)
        rooms_path = os.path.join(hub_dir, ROOMS_FILENAME)
        self.policy = HubPolicy(policy_path)
        if trusted is not None:
            self.policy.apply_config(trusted_list=trusted)
        if banned is not None:
            self.policy.apply_config(banned_list=banned)
        if trusted is not None or banned is not None:
            self.policy.save()
        self.rooms = RoomRegistry(self, RoomsTomlStore(rooms_path))

    def _disconnect_banned(self, peer_hash, outgoing, message):
        with self._lock:
            targets = [
                (lnk, sess)
                for lnk, sess in self._sessions.items()
                if isinstance(sess.peer, (bytes, bytearray))
                and bytes(sess.peer) == bytes(peer_hash)
            ]
            if targets:
                self._bump("banned_disconnects", len(targets))
                self._record_event(
                    "banned_disconnect",
                    peer=peer_hash,
                    detail=message,
                )
        for lnk, _sess in targets:
            # Send the error immediately instead of queueing into outgoing:
            # the teardown below would close the link before any caller had a
            # chance to flush the queue, and the banned client would never
            # learn why it was dropped.
            with contextlib.suppress(Exception):
                env = proto.make_envelope(
                    proto.T_ERROR,
                    src=self.identity.hash,
                    body=message,
                )
                self._send_payload(lnk, proto.encode(env))
            with contextlib.suppress(Exception):
                if hasattr(lnk, "teardown"):
                    lnk.teardown()

    def _peer_cap_extras(self, peer_hash):
        """Return newest excess links for peer_hash. Caller must hold _lock."""
        if not isinstance(peer_hash, (bytes, bytearray)):
            return []
        peer_b = bytes(peer_hash)
        links = [
            lnk
            for lnk, s in self._sessions.items()
            if not isinstance(lnk, _LoopbackEndpoint)
            and isinstance(s.peer, (bytes, bytearray))
            and bytes(s.peer) == peer_b
        ]
        cap = max(MIN_SESSIONS_PER_PEER, int(self.max_sessions_per_peer))
        over = len(links) - cap
        if over <= 0:
            return []
        extras = links[-over:]
        self._bump("peer_cap_drops", len(extras))
        self._record_event(
            "peer_cap_drop",
            peer=peer_b,
            detail="dropped " + str(len(extras)) + " over cap " + str(cap),
        )
        return extras

    def _on_remote_identified(self, link, identity):
        if identity is None:
            return
        with self._lock:
            sess = self._sessions.get(link)
            extras = []
            if sess is not None:
                sess.peer = identity.hash
                # Only enforce the cap for links that are live sessions: a
                # stale identify on a cap-dropped link must not evict others.
                extras = self._peer_cap_extras(identity.hash)
        if identity is not None and self.policy.is_banned(identity.hash):
            self._log(
                "Disconnecting banned peer " + identity.hash.hex()[:12],
                RNS.LOG_WARNING,
            )
            outgoing = []
            self._disconnect_banned(identity.hash, outgoing, "banned")
            for out_link, payload in outgoing:
                self._send_payload(out_link, payload)
            with contextlib.suppress(Exception):
                link.teardown()
        for lnk in extras:
            with contextlib.suppress(Exception):
                if hasattr(lnk, "teardown"):
                    lnk.teardown()

    def _on_close(self, link):
        parted = []
        reconnect_invites = []
        with self._lock:
            sess = self._sessions.pop(link, None)
            if sess is None:
                return
            self._bump("links_closed")
            peer = sess.peer
            for room in list(sess.rooms):
                members = self._room_members.get(room)
                remaining = []
                if members is not None:
                    members.discard(link)
                    remaining = list(members)
                    reg = self.rooms.get_state(room)
                    if not members and (reg is None or not reg.get("registered")):
                        self._room_members.pop(room, None)
                        self.rooms.drop_transient_state(room)
                else:
                    reg = self.rooms.get_state(room)
                if remaining and peer is not None:
                    parted.append((room, peer, sess.nick, remaining))
                # Unexpected drop (not PART/kick): grant a one-shot reconnect
                # invite so auto-rejoin works after +i invite was consumed.
                if (
                    peer is not None
                    and isinstance(reg, dict)
                    and reg.get("invite_only")
                    and not self.rooms.is_room_banned(room, peer)
                    and not self.policy.is_banned(peer)
                ):
                    reconnect_invites.append((room, peer))
        for room, peer, nick, remaining in parted:
            env = proto.make_envelope(
                proto.T_PARTED,
                src=self.identity.hash,
                room=room,
                body=[peer],
                nick=nick,
            )
            payload = proto.encode(env)
            for member in remaining:
                self._send_payload(member, payload)
        for room, peer in reconnect_invites:
            with contextlib.suppress(Exception):
                # rooms registry is shared with packet threads. hold the lock.
                with self._lock:
                    self.rooms.add_invite(room, peer, ttl_s=INVITE_DEFAULT_TTL_S)
                    self.rooms.persist(room)
        self.manager._notify_change(self)

    def _attach_loopback(self, link, client_identity):
        with self._lock:
            sess = _Session()
            sess.peer = client_identity.hash if client_identity is not None else None
            self._sessions[link] = sess
            self._bump("links_total")
            extras = self._peer_cap_extras(sess.peer)
        for lnk in extras:
            with contextlib.suppress(Exception):
                if hasattr(lnk, "teardown"):
                    lnk.teardown()
        self.manager._notify_change(self)

    def _detach_loopback(self, link):
        self._on_close(link)
