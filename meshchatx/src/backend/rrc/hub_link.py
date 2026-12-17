# SPDX-License-Identifier: 0BSD

import contextlib

import RNS

from meshchatx.src.backend import traffic_stats
from meshchatx.src.backend.rrc import protocol as proto
from meshchatx.src.backend.rrc.server import _LoopbackEndpoint


class RRCHubLinkMixin:
    def _send_env(self, env):
        with self._lock:
            link = self.link
        if link is None or link.status != RNS.Link.ACTIVE:
            msg = "not connected"
            raise RuntimeError(msg)
        payload = proto.encode(env)
        if isinstance(link, _LoopbackEndpoint):
            link.from_client(payload)
            return
        if not self._packet_would_fit(link, payload):
            msg = "message exceeds link MTU"
            raise RuntimeError(msg)
        traffic_stats.get_meter().record(
            traffic_stats.COMPONENT_RRC, tx=len(payload), peer=self._peer_label()
        )
        RNS.Packet(link, payload).send()

    def _send_env_then_maybe_record(self, env, local_msg):
        """Send on the wire, then record local history if send succeeded.

        Mesh send is async, so the local echo still lands before a remote
        reply. Loopback delivery is synchronous, so the echo is recorded
        first or the hub notice would appear above the typed command.
        """
        with self._lock:
            link = self.link
            loopback = isinstance(link, _LoopbackEndpoint)
        if link is None or link.status != RNS.Link.ACTIVE:
            msg = "not connected"
            raise RuntimeError(msg)
        if local_msg is not None and loopback:
            self._record_message(local_msg, local=True)
        self._send_env(env)
        if local_msg is not None and not loopback:
            self._record_message(local_msg, local=True)

    def _messages_buf(self, room):
        """Return the room's message buffer, creating the key if needed.

        Caller must hold self._lock. New keys go through the ephemeral
        room cap so wire input cannot grow self.messages without bound.
        """
        buf = self.messages.get(room)
        if buf is None:
            self._register_room_key(room)
            buf = self.messages.setdefault(room, [])
        elif room not in self._room_bytes and room not in self._room_bytes_dirty:
            # Buffer exists without byte accounting (legacy path); recompute
            # on the next append rather than undercounting forever.
            self._invalidate_room_buf(room)
        return buf

    def _retry_failed_for_room(self, room):
        """Resend once messages that failed when the previous link dropped.

        Only in-session failures qualify: history-loaded rows read as
        "failed" because they were persisted while still unconfirmed,
        and replaying them duplicates delivered messages on every
        restart. Command-shaped text is skipped as well: a resent
        "/..." body executes as a hub command, not a chat message.
        """
        retried = 0
        budget_blocked = False
        for m in list(self.messages.get(room, [])):
            if (
                m.delivery != "failed"
                or getattr(m, "_auto_retried", False)
                or not getattr(m, "_auto_retryable", False)
            ):
                continue
            if isinstance(m.text, str) and m.text.lstrip().startswith("/"):
                continue
            if not self._has_send_budget():
                # Hub send budget is spent. Leave the remaining rows
                # failed so a later rejoin or manual retry can send
                # them without tripping hub-side enforcement.
                budget_blocked = True
                break
            m._auto_retried = True
            with contextlib.suppress(Exception):
                self.retry_message(room, m.seq)
            retried += 1
        if retried:
            # Rejoin replay is bounded but still worth surfacing: a
            # persistent count here means links keep dropping with
            # unconfirmed sends on them.
            self._log(
                "rejoin retry resent " + str(retried) + " held message(s) to #" + room,
                RNS.LOG_DEBUG,
            )
        if budget_blocked:
            remaining = sum(
                1
                for m in self.messages.get(room, [])
                if m.delivery == "failed"
                and getattr(m, "_auto_retryable", False)
                and not getattr(m, "_auto_retried", False)
            )
            self._log(
                "send budget reached, "
                + str(remaining)
                + " failed message(s) in #"
                + room
                + " wait for a later rejoin or manual retry",
                RNS.LOG_INFO,
            )

    def _total_member_count(self):
        """Total unique members across all joined rooms."""
        with self._lock:
            seen = set()
            for hashes in self.members.values():
                seen.update(hashes)
            return len(seen)

    def _hop_count(self):
        """RNS path hop count to this hub, if known."""
        try:
            link = self.link
            if link is not None and not isinstance(link, _LoopbackEndpoint):
                hops = getattr(link, "expected_hops", None)
                if isinstance(hops, int) and 0 <= hops < 64:
                    return hops
            dest = bytes.fromhex(self.hub_hash)
            hops = RNS.Transport.hops_to(dest)
            if isinstance(hops, int) and 0 <= hops < 64:
                return hops
            return None
        except Exception:
            return None
