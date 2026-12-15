# SPDX-License-Identifier: 0BSD

"""Reticulum Relay Chat session management.

Contains RRCHub, which owns the Reticulum link and protocol state for a
single hub, and RRCManager, which tracks the set of configured hubs,
persists them, and relays change and message notifications to the application.
"""

import bisect
import contextlib
import hashlib
import os
import random
import re
import threading
import time
from collections import deque
from typing import ClassVar

import RNS

from meshchatx.src.backend import reticulum_pathfinding, traffic_stats
from meshchatx.src.backend.path_utils import (
    path_response_window,
    slowest_online_bitrate,
)
from meshchatx.src.backend.rrc import protocol as proto
from meshchatx.src.backend.rrc.room_key_crypto import decrypt_room_key, encrypt_room_key
from meshchatx.src.backend.rrc.server import _LoopbackEndpoint
from meshchatx.src.path_utils import atomic_write_bytes

DEFAULT_DEST_NAME = proto.DEFAULT_DEST_NAME
SLOW_CHANNEL_BPS = 300
_slow_connect_gate = threading.Semaphore(1)

# Auto-reconnect backoff: starts at RECONNECT_BACKOFF_BASE_S, doubles per
# failed attempt, and is capped at RECONNECT_BACKOFF_MAX_S with a random
# jitter so large hub sets do not retry in lockstep.
RECONNECT_BACKOFF_BASE_S = 2.0
RECONNECT_BACKOFF_MAX_S = 900.0
RECONNECT_BACKOFF_JITTER = 0.25

# A hub announce proves the hub is alive, so it is worth retrying soon.
# Announce-driven backoff resets are rate limited per hub so an announcing
# but unreachable hub cannot pin the reconnect loop at the fastest tier.
ANNOUNCE_RESET_MIN_INTERVAL_S = 300.0

# Minimum seconds between path requests emitted by connect workers. Doubles
# as the in-window retry cadence: a single request on cold air stalls a
# connect, while 60s was far too coarse for a retry to matter inside one
# attempt window.
CONNECT_PATH_RETRY_S = 5.0
# A path request is broadcast on every interface, so a hub that stays
# unreachable gets a small burst (the initial request plus one in-window
# retry) and then at most one request per refill window across attempts.
# Without this floor, a large configured hub set with dead hubs sprays
# path requests for as long as the backoff ladder takes to decay.
PATH_REQUEST_BURST = 2.0
PATH_REQUEST_REFILL_S = 60.0
# Minimum seconds between send budget warnings for the same hub.
BUDGET_WARN_MIN_INTERVAL_S = 60.0
# Repeat counts that log a redelivery warning for the same row.
DUP_WARN_COUNTS = (5, 10, 25, 50, 100, 250, 500)
# Upper bound for a link stuck in PENDING during connect. RNS's own
# establishment timeout can run several minutes on a dead path, which
# leaves the hub parked in CONNECTING with no forward progress.
CONNECT_LINK_WATCHDOG_S = 60.0

# Delay between auto-connect starts so a large configured hub set does
# not burst link requests at startup.
AUTO_CONNECT_STAGGER_S = 0.25

# Manual connect is an intentional override, but repeated clicks must not keep
# restarting the backoff ladder. Allow the first click immediately, then rate
# limit further manual starts for a short per-hub window.
MANUAL_CONNECT_MIN_INTERVAL_S = 30.0


def _format_reconnect_delay(seconds):
    if seconds >= 120:
        return str(round(seconds / 60)) + "m"
    return str(int(seconds)) + "s"


BAD_KEY_MARKERS = ("bad key (+k)", "bad key")
FORCED_LEAVE_MARKERS = ("kicked from", "banned from", "banned (kline)")
JOIN_FATAL_MARKERS = ("banned from", "bad key", "invite-only")

HISTORY_DIR_NAME = "rrc_history"
HISTORY_FILENAME_SANITIZE_RE = re.compile(r"[^a-z0-9._-]+")

# Wire-driven room state is untrusted: a hostile hub or peer can mint
# arbitrary room names in NOTICE/MSG/PARTED envelopes. Rooms the client
# never joined are tracked as ephemeral and capped oldest-first so
# messages, members, unread counters, and nicks cannot grow without
# bound. Joined rooms (self.rooms) are never evicted by this cap.
MAX_EPHEMERAL_ROOMS = 256
# Hard ceiling on total per-room message buffers, including persisted
# parted rooms loaded from disk.
MAX_ROOM_KEYS = 4096
# Largest room name accepted from the wire, in UTF-8 bytes. Legitimate
# hubs advertise far smaller limits (rrcd defaults to 64).
MAX_WIRE_ROOM_BYTES = 1024
# Peer nick table is keyed by identity hash and fed by every inbound
# envelope; cap it so a flood of distinct sources cannot grow it forever.
MAX_TRACKED_NICKS = 8192
# A /list reply can arrive as a burst of NOTICE chunks. Bound both the
# chunk count and the total buffered bytes so a hostile hub cannot make
# the client accumulate an unbounded reply.
MAX_ROOM_LIST_CHUNKS = 128
MAX_ROOM_LIST_CHUNK_BYTES = 512 * 1024

# Inbound field caps. The WELCOME-advertised limits describe what the hub
# accepts from us; a hostile hub can advertise huge values and then send
# oversized fields, so ingest uses independent hard caps.
# Identity hashes and envelope ids are ~16 bytes; 64 leaves slack.
MAX_WIRE_ID_BYTES = 64
# Chat bodies are small text; the default advertised limit is 350 bytes.
# 256 KiB is generous headroom while keeping per-room memory bounded.
MAX_WIRE_BODY_BYTES = 256 * 1024
# Notices carry room lists and MOTD text; matches the chunk total cap.
MAX_WIRE_NOTICE_BYTES = 512 * 1024
# Nicks are display strings; the negotiated max is clamped to 1024.
MAX_WIRE_NICK_BYTES = 1024
# Member hash entries in JOINED/PARTED bodies (real hashes are 16 bytes).
MAX_WIRE_HASH_BYTES = 32
# Members listed in one JOINED body; real rooms are far smaller.
MAX_ROOM_MEMBERS = 2048
# Hub name/version strings shown in the UI.
MAX_WIRE_HUB_STR_BYTES = 256
# Hub entries restored from the store file; real setups have a handful.
MAX_HUB_ENTRIES = 256
# Largest single wire packet accepted for CBOR decode. Legitimate RRC
# envelopes are small (messages <=256 KiB, chunked notices <=512 KiB
# total); anything bigger is hostile or corrupt and must not reach the
# decoder. Canonical definition lives in protocol.py.
MAX_PACKET_BYTES = proto.MAX_PACKET_BYTES

# Advertised WELCOME limits are clamped to sane ranges: a hostile or
# buggy hub must not zero out send limits (which would reject every
# outgoing message) or advertise absurd values.
LIMIT_FIELDS = (
    (proto.L_MAX_NICK_BYTES, "max_nick_bytes", 1, 1024),
    (proto.L_MAX_ROOM_NAME_BYTES, "max_room_name_bytes", 1, 4096),
    (proto.L_MAX_MSG_BODY_BYTES, "max_msg_body_bytes", 1, 4 * 1024 * 1024),
    (proto.L_MAX_ROOMS_PER_SESSION, "max_rooms_per_session", 1, 4096),
    (proto.L_RATE_LIMIT_MSGS_PER_MINUTE, "rate_limit_msgs_per_minute", 1, 100000),
)

H_KIND = "k"
H_SRC = "s"
H_NICK = "n"
H_TEXT = "t"
H_TS = "ts"
H_MENTION = "m"
H_EVENT = "e"
H_DELIVERY = "d"
H_MID = "id"
H_DUP = "c"

# Own messages are confirmed when the hub relays the echo back. Links are
# reliable transport, so a missing echo past this window means the hub
# dropped it (rate limit, crash) or the link is silently wedged.
DELIVERY_TIMEOUT_S = 15.0

# After a join the client asks the hub which of its failed sends it
# actually relayed (T_SYNC). The rejoin retry pass waits this long so the
# T_SEEN reply can restore already delivered rows before they resend.
REJOIN_RETRY_DELAY_S = 2.5


class RateLimitedError(RuntimeError):
    """Raised when a hub's advertised message rate would be exceeded.

    The hub counts inbound chat envelopes against its own limit and may
    respond with ERROR or drop the link for clients that ignore it. The
    client keeps a local budget so no code path can spend more than the
    advertised rate.
    """

    def __init__(self, retry_after):
        self.retry_after = max(0.0, float(retry_after))
        super().__init__(
            "hub rate limit reached, retry in " + str(round(self.retry_after, 1)) + "s",
        )


class RRCHub:
    """A single RRC hub connection and its associated rooms and history."""

    STATUS_DISCONNECTED = 0
    STATUS_CONNECTING = 1
    STATUS_CONNECTED = 2
    STATUS_FAILED = 3

    CLEAN_HISTORY_INTERVAL = 5
    SYS_NOTICE_TIMEOUT = 600

    def __init__(self, manager, hub_hash, dest_name=None, name=None):
        self.manager = manager
        self.hub_hash = hub_hash
        self.dest_name = dest_name or proto.DEFAULT_DEST_NAME
        self.name = name or RNS.prettyhexrep(hub_hash)

        self.link = None
        self._expected_closed_link = None
        self.status = RRCHub.STATUS_DISCONNECTED
        self.status_text = "Disconnected"
        self.welcomed = False
        self.hub_name = None
        self._hub_identity_hash = None
        self.hub_version = None
        self.motd = None

        self.max_nick_bytes = proto.DEFAULT_MAX_NICK_BYTES
        self.max_room_name_bytes = proto.DEFAULT_MAX_ROOM_BYTES
        self.max_msg_body_bytes = proto.DEFAULT_MAX_MSG_BYTES
        self.max_rooms_per_session = proto.DEFAULT_MAX_ROOMS
        self.rate_limit_msgs_per_minute = proto.DEFAULT_RATE_PER_MINUTE
        # Local copy of the hub's advertised send budget, refilled at the
        # advertised rate so client sends never trip hub-side enforcement.
        self._send_budget_tokens = float(self.rate_limit_msgs_per_minute)
        self._send_budget_last = time.monotonic()

        self.rooms = set()
        self.messages = {}
        # Approximate per-room buffer sizes in bytes. Count caps alone let a
        # hub advertising large max_msg_body_bytes grow a room to
        # history_per_room_cap * body-size before file compaction runs, so
        # appends also enforce HISTORY_FILE_MAX_BYTES per room. The dirty
        # set marks rooms whose buffer changed outside the tracked append
        # and trim paths; the next accounting pass recomputes the total.
        self._room_bytes = {}
        self._room_bytes_dirty = set()
        self.notices = []
        self._notice_bytes = 0
        self.unread_rooms = set()
        self.unread_counts = {}
        self.mention_rooms = set()
        self.members = {}
        self.nicks = {}

        self.auto_reconnect = True
        self.custom_name = None
        self.hub_icon = None
        self.room_order = []
        self.auto_list = True
        self.auto_who = False

        self._lock = threading.RLock()
        self._resource_expectations = {}
        self._sent_ids = deque(maxlen=256)
        self._connect_epoch = 0
        # Hubs redeliver held envelopes on reconnect. Envelope ids seen this
        # session let _handle_chat drop replays before they reach the room
        # buffer. The content key check in _record_message catches replays
        # whose ids differ or whose originals were loaded from history.
        # mid -> sanitized room hint. Bounded like the old deque; the room
        # hint scopes duplicate bumps so a replay cannot force an
        # all-rooms scan under _lock.
        self._seen_envelope_ids = {}

        self._hello_thread = None
        self._stop_hello = threading.Event()
        self._manual_disconnect = False
        self._reconnect_attempts = 0
        self._reconnect_timer = None
        self._last_announce_reset = float("-inf")
        self._last_path_request = float("-inf")
        self._last_manual_connect_at = float("-inf")
        self._path_request_tokens = PATH_REQUEST_BURST
        self._path_token_last = time.monotonic()
        self._last_budget_warn = float("-inf")
        self._had_session = False
        # Envelope id -> (message, sent monotonic). Echo-confirmed, timed out,
        # or flushed failed on link loss.
        self._pending_delivery = {}
        # Rooms queued for the deferred rejoin retry pass. The delay lets
        # a T_SEEN reply restore delivered rows before they resend.
        self._rejoin_retry_rooms = set()
        self._rejoin_retry_timer = None
        self._last_history_clean = 0

        self.available_rooms = {}
        self.available_keyed_rooms = []
        self._silent_list_pending = 0
        self._silent_list_deadline = 0.0
        self._silent_who_rooms = set()
        self._silent_who_ts = {}
        # rrcd splits a /list reply that exceeds the link MDU into separate
        # T_NOTICE envelopes, one line each. The bare
        # "Registered public rooms:" header starts a short collection window;
        # following indented room lines are buffered and replayed as one
        # notice so the list parser still sees the full text.
        self._room_list_chunks = None
        self._room_list_chunk_src = None
        self._room_list_chunk_timer = None
        self._room_list_chunk_bytes = 0
        # Messages keys created by wire input for rooms we never joined.
        # Ordered dict used as a FIFO set; capped by MAX_EPHEMERAL_ROOMS.
        self._ephemeral_rooms = {}

        self.nick_override = None
        self._pending_joins = set()
        self._pending_parts = set()
        self._silent_joins = set()

        self._history_write_failed = False
        self._seq_counter = 0

    def _next_seq(self):
        with self._lock:
            self._seq_counter += 1
            return self._seq_counter

    def _log(self, msg, level=None):
        if level is None:
            level = RNS.LOG_INFO
        RNS.log("[RRC " + self.name + "] " + msg, level)

    def add_room(self, room):
        room_n = proto.normalize_room(room)
        with self._lock:
            self.rooms.add(room_n)
            self._ephemeral_rooms.pop(room_n, None)
            self._messages_buf(room_n)
        self.manager.save()
        self.manager._notify_change(self)
        return room_n

    def remove_room(self, room):
        r = proto.normalize_room(room)
        with self._lock:
            self.rooms.discard(r)
            self.messages.pop(r, None)
            self._room_bytes.pop(r, None)
            self._room_bytes_dirty.discard(r)
            self.unread_rooms.discard(r)
            self.unread_counts.pop(r, None)
            self.mention_rooms.discard(r)
            self.members.pop(r, None)
        self._delete_history(r)
        self.manager.save()
        self.manager._notify_change(self)

    def clear_messages(self, room):
        r = proto.normalize_room(room)
        with self._lock:
            if r in self.messages:
                self.messages[r] = []
                self._room_bytes.pop(r, None)
                self._room_bytes_dirty.discard(r)
            self.unread_rooms.discard(r)
            self.unread_counts.pop(r, None)
            self.mention_rooms.discard(r)
        self._delete_history(r)
        self.manager._notify_change(self)

    def get_members(self, room):
        with self._lock:
            return list(self.members.get(room, set()))

    def display_name_for(self, peer):
        if not isinstance(peer, (bytes, bytearray)):
            return "<unknown>"
        ph = bytes(peer)
        with self._lock:
            nick = self.nicks.get(ph)
        if nick:
            return nick
        resolver = self.manager.get_name_for_identity_hash
        if resolver is not None:
            with contextlib.suppress(Exception):
                resolved = resolver(ph)
                if isinstance(resolved, str) and resolved:
                    return resolved
        return ph.hex()[:12]

    def mark_read(self, room):
        r = proto.normalize_room(room)
        with self._lock:
            self.unread_rooms.discard(r)
            self.unread_counts.pop(r, None)
            self.mention_rooms.discard(r)
        self.manager._notify_change(self)

    def get_display_name(self):
        with self._lock:
            if isinstance(self.custom_name, str) and self.custom_name.strip():
                return self.custom_name.strip()
            if isinstance(self.hub_name, str) and self.hub_name.strip():
                return self.hub_name.strip()
            return self.name

    def set_custom_name(self, name, save=True):
        with self._lock:
            if name is None or (isinstance(name, str) and not name.strip()):
                self.custom_name = None
            else:
                self.custom_name = str(name).strip()
        if save:
            self.manager.save()
        self.manager._notify_change(self)

    def get_hub_icon(self):
        with self._lock:
            if isinstance(self.hub_icon, str) and self.hub_icon.strip():
                return self.hub_icon.strip()
            return None

    def ordered_known_rooms(self):
        with self._lock:
            known = set(self.messages.keys()) | self.rooms
            ordered = []
            seen = set()
            for room in self.room_order:
                if not isinstance(room, str):
                    continue
                rn = room.strip().lower()
                if rn and rn in known and rn not in seen:
                    ordered.append(rn)
                    seen.add(rn)
            ordered.extend(sorted(known - seen))
            return ordered

    def reorder_rooms(self, room_names):
        if not isinstance(room_names, list):
            return False
        known = set(self.ordered_known_rooms())
        order = []
        for name in room_names:
            if not isinstance(name, str):
                continue
            try:
                rn = proto.normalize_room(name)
            except ValueError:
                continue
            if rn in known and rn not in order:
                order.append(rn)
        with self._lock:
            remaining = [r for r in known if r not in order]
            self.room_order = order + sorted(remaining)
        self.manager.save()
        self.manager._notify_change(self)
        return True

    def set_hub_icon(self, icon_name, save=True):
        from meshchatx.src.backend.mdi_icon_util import normalize_mdi_icon_name

        normalized = normalize_mdi_icon_name(icon_name)
        with self._lock:
            self.hub_icon = normalized
        if save:
            self.manager.save()
        self.manager._notify_change(self)

    def _bump_unread(self, room):
        if not room:
            return
        self.unread_rooms.add(room)
        self.unread_counts[room] = min(9999, self.unread_counts.get(room, 0) + 1)

    def _set_status(self, status, text=None):
        self.status = status
        if text is not None:
            self.status_text = text
        self.manager._notify_change(self)

    def connect(self, reset_attempts=True):
        """Start a connect attempt.

        A user or policy driven connect clears the retry counter so a hub
        that decayed to a slow backoff retries immediately. Repeat manual
        starts inside MANUAL_CONNECT_MIN_INTERVAL_S are ignored so clicking
        connect repeatedly cannot keep resetting the backoff ladder. Timer
        driven reconnects call this with reset_attempts=False so the backoff
        can keep growing across consecutive failures.
        """
        with self._lock:
            if self.status in (RRCHub.STATUS_CONNECTING, RRCHub.STATUS_CONNECTED):
                return
            if reset_attempts:
                now = time.monotonic()
                if now - self._last_manual_connect_at < MANUAL_CONNECT_MIN_INTERVAL_S:
                    return
                self._last_manual_connect_at = now
            self._manual_disconnect = False
            if reset_attempts:
                self._reconnect_attempts = 0
            if self._reconnect_timer is not None:
                self._reconnect_timer.cancel()
                self._reconnect_timer = None
            if self._reconnect_attempts > 0:
                text = "Reconnecting (attempt " + str(self._reconnect_attempts) + ")"
            else:
                text = "Connecting"
            self._connect_epoch += 1
            epoch = self._connect_epoch
            self._set_status(RRCHub.STATUS_CONNECTING, text)

        t = threading.Thread(
            target=self._connect_worker, args=(epoch,), daemon=True, name="mcx-rrc"
        )
        t.start()

    def note_hub_announce(self):
        """Handle a fresh announce for this hub.

        An announce proves the hub is still on the network, so decayed
        backoff is reset and a pending slow retry is brought forward. The
        reset is rate limited so a hub that announces regularly while its
        listener is down cannot hold the backoff at the fastest tier.
        """
        with self._lock:
            if self.status in (RRCHub.STATUS_CONNECTING, RRCHub.STATUS_CONNECTED):
                return
            if self._manual_disconnect or not self.auto_reconnect:
                return
            if self._reconnect_attempts <= 0:
                return
            now = time.monotonic()
            if now - self._last_announce_reset < ANNOUNCE_RESET_MIN_INTERVAL_S:
                return
            self._last_announce_reset = now
            self._reconnect_attempts = 0
            reschedule = self._reconnect_timer is not None
        if reschedule:
            self._schedule_reconnect()

    def _connect_attempt_stale(self, epoch):
        """True when disconnect() or a newer connect() superseded this attempt.

        epoch=None marks a worker started without connect() (tests drive
        _connect_worker directly); only the manual-disconnect flag can
        stale those.
        """
        with self._lock:
            return self._manual_disconnect or (
                epoch is not None and epoch != self._connect_epoch
            )

    def _connect_loopback(self, server, epoch=None):
        if self._connect_attempt_stale(epoch):
            return
        self._stop_hello.clear()
        link = _LoopbackEndpoint(self, server)
        server._attach_loopback(link, self.manager.identity)
        with self._lock:
            if self._connect_attempt_stale(epoch):
                stale = True
            else:
                self._hub_identity_hash = server.identity.hash
                self._expected_closed_link = None
                self.link = link
                stale = False
        if stale:
            # disconnect() or a newer connect() landed while the endpoint
            # was being attached: tear it down instead of resurrecting a
            # session the caller already cancelled. Mark the close as
            # expected so _on_closed does not schedule a spurious retry.
            with self._lock:
                self._expected_closed_link = link
            with contextlib.suppress(Exception):
                link.teardown()
            return
        self._set_status(RRCHub.STATUS_CONNECTING, "Connected locally, sending HELLO")
        self._hello_thread = threading.Thread(
            target=self._hello_loop, daemon=True, name="mcx-rrc"
        )
        self._hello_thread.start()

    def _connect_worker(self, epoch=None):
        try:
            server = self.manager.find_local_server(self.hub_hash)
            if server is not None:
                self._connect_loopback(server, epoch)
                return

            timeout_s = 20.0
            bitrate = slowest_online_bitrate()
            gate = (
                _slow_connect_gate
                if bitrate is not None and bitrate < SLOW_CHANNEL_BPS
                else None
            )
            if gate is not None:
                gate.acquire()
            try:
                path_wait = timeout_s
                if not RNS.Transport.has_path(self.hub_hash):
                    try:
                        path_wait = path_response_window(self.hub_hash)
                    except Exception:
                        path_wait = float(RNS.Transport.PATH_REQUEST_TIMEOUT)

                # A single deadline covers both the path response and the
                # identity recall: the announce that creates the path also
                # delivers the identity. Both must be present before the
                # link is created - RNS.Link sends the link request exactly
                # once, so a link created with no known path is dropped on
                # the floor and stalls until its establishment timeout.
                hub_identity = None
                deadline = time.monotonic() + path_wait
                while time.monotonic() < deadline:
                    hub_identity = RNS.Identity.recall(self.hub_hash)
                    if hub_identity is not None and RNS.Transport.has_path(
                        self.hub_hash
                    ):
                        break
                    hub_identity = None
                    now_m = time.monotonic()
                    if (
                        not RNS.Transport.has_path(self.hub_hash)
                        and now_m - self._last_path_request >= CONNECT_PATH_RETRY_S
                        and self._take_path_request_token()
                    ):
                        # Retry the request inside the connect window: the
                        # first packet can go out before an interface is
                        # fully online, and a single dropped request would
                        # otherwise stall the whole window. The token bucket
                        # bounds the sustained rate across attempts so dead
                        # hubs cannot spray mesh wide requests.
                        self._last_path_request = now_m
                        reticulum_pathfinding.request_path_rate_limited(self.hub_hash)
                    time.sleep(0.2)
            finally:
                if gate is not None:
                    gate.release()

            if self._connect_attempt_stale(epoch):
                # disconnect() or a newer connect() ran during the
                # path/identity wait window: do not create the link the
                # caller already asked to cancel.
                if self._manual_disconnect:
                    self._set_status(RRCHub.STATUS_DISCONNECTED, "Disconnected")
                return
            if hub_identity is None:
                if not self._connect_attempt_stale(epoch):
                    self._set_status(RRCHub.STATUS_FAILED, "Hub identity unknown")
                    self._maybe_schedule_reconnect_after_failed_connect()
                return

            app_name, aspects = RNS.Destination.app_and_aspects_from_name(
                self.dest_name,
            )
            hub_dest = RNS.Destination(
                hub_identity,
                RNS.Destination.OUT,
                RNS.Destination.SINGLE,
                app_name,
                *aspects,
            )

            if hub_dest.hash != self.hub_hash:
                if not self._connect_attempt_stale(epoch):
                    self._set_status(
                        RRCHub.STATUS_FAILED,
                        "Hash/destination name mismatch",
                    )
                    self._maybe_schedule_reconnect_after_failed_connect()
                return

            if self._connect_attempt_stale(epoch):
                # disconnect() landed during identity/destination setup:
                # bail before the link request goes out on the wire.
                return
            with self._lock:
                self._hub_identity_hash = hub_identity.hash

            self._stop_hello.clear()
            link = RNS.Link(
                hub_dest,
                established_callback=lambda lnk: self._on_established(lnk, epoch),
                closed_callback=self._on_closed,
            )
            link.set_packet_callback(lambda data, pkt: self._on_packet(data))
            with self._lock:
                if self._connect_attempt_stale(epoch):
                    # disconnect() or a newer connect() owns the session
                    # now: drop this attempt's link instead of racing two
                    # live links or resurrecting a cancelled connection.
                    # Mark the close as expected so _on_closed does not
                    # schedule a spurious reconnect for the stale link.
                    self._expected_closed_link = link
                    with contextlib.suppress(Exception):
                        link.teardown()
                    return
                self._expected_closed_link = None
                self.link = link

            # Bound the establishment phase: a link stuck PENDING on a dead
            # path sits in CONNECTING until RNS's multi-minute timeout. Give
            # up sooner and let reconnect backoff retry instead.
            def _establish_watchdog():
                try:
                    bound = max(
                        CONNECT_LINK_WATCHDOG_S,
                        path_response_window(self.hub_hash),
                    )
                except Exception:
                    bound = CONNECT_LINK_WATCHDOG_S
                deadline = time.monotonic() + bound
                while time.monotonic() < deadline:
                    if link.status != RNS.Link.PENDING:
                        return
                    if self._stop_hello.is_set():
                        return
                    time.sleep(0.5)
                if link.status == RNS.Link.PENDING:
                    with self._lock:
                        if self.link is not link:
                            return
                        self._expected_closed_link = link
                    with contextlib.suppress(Exception):
                        link.teardown()
                    self._set_status(
                        RRCHub.STATUS_FAILED,
                        "Link establishment timed out",
                    )
                    self._maybe_schedule_reconnect_after_failed_connect()

            watchdog = threading.Thread(
                target=_establish_watchdog, daemon=True, name="mcx-rrc"
            )
            watchdog.start()
        except Exception as e:
            if not self._connect_attempt_stale(epoch):
                self._set_status(RRCHub.STATUS_FAILED, "Connect error: " + str(e))
                self._maybe_schedule_reconnect_after_failed_connect()

    def _maybe_schedule_reconnect_after_failed_connect(self):
        with self._lock:
            if self._manual_disconnect or not self.auto_reconnect:
                return
            if self.link is not None:
                return
        self._schedule_reconnect()

    def _take_path_request_token(self):
        """Spend one path request token, or False when the burst is spent.

        Path requests are flooded on every interface, so retries are token
        bucketed per hub: the burst covers the initial request and one
        in-window retry, and the refill bounds what a permanently
        unreachable hub can send across connect attempts.
        """
        with self._lock:
            now = time.monotonic()
            elapsed = max(0.0, now - self._path_token_last)
            self._path_token_last = now
            self._path_request_tokens = min(
                PATH_REQUEST_BURST,
                self._path_request_tokens + elapsed / PATH_REQUEST_REFILL_S,
            )
            if self._path_request_tokens < 1.0:
                return False
            self._path_request_tokens -= 1.0
            return True

    def _on_established(self, link, epoch=None):
        if self._connect_attempt_stale(epoch):
            # disconnect() or a newer connect() landed while the link was
            # handshaking: do not start HELLO on a session the caller
            # already cancelled or superseded. Mark the close expected so
            # its callback cannot schedule a spurious reconnect.
            with self._lock:
                self._expected_closed_link = link
            with contextlib.suppress(Exception):
                link.teardown()
            return
        with contextlib.suppress(Exception):
            link.set_resource_strategy(RNS.Link.ACCEPT_APP)
            link.set_resource_callback(self._resource_advertised)
            link.set_resource_started_callback(self._resource_advertised)
            link.set_resource_concluded_callback(self._resource_concluded)

        try:
            link.identify(self.manager.identity)
        except Exception as e:
            self._log("identify failed: " + str(e), RNS.LOG_ERROR)
            with contextlib.suppress(Exception):
                link.teardown()
            return

        self._set_status(RRCHub.STATUS_CONNECTING, "Identified, sending HELLO")

        self._hello_thread = threading.Thread(
            target=self._hello_loop, daemon=True, name="mcx-rrc"
        )
        self._hello_thread.start()

    def _hello_loop(self):
        attempts = 0
        while not self._stop_hello.is_set() and not self.welcomed and attempts < 5:
            with self._lock:
                cur_link = self.link
            if cur_link is None or cur_link.status != RNS.Link.ACTIVE:
                if self.status == RRCHub.STATUS_CONNECTING:
                    self._on_closed(cur_link)
                return
            try:
                self._send_hello(cur_link)
            except Exception as e:
                self._log("HELLO send failed: " + str(e), RNS.LOG_ERROR)
            attempts += 1
            self._stop_hello.wait(timeout=3.0)
        if not self.welcomed and not self._stop_hello.is_set():
            self._fail_welcome_timeout()

    def _fail_welcome_timeout(self):
        self._set_status(RRCHub.STATUS_FAILED, "WELCOME timeout")
        with self._lock:
            link = self.link
            # The teardown callback may arrive later. mark it expected so
            # _on_closed does not double-count this failure in the backoff.
            self._expected_closed_link = link
        if link is not None:
            with contextlib.suppress(Exception):
                link.teardown()
        with self._lock:
            if self.link is link:
                self.link = None
        if self.status == RRCHub.STATUS_FAILED:
            self._maybe_schedule_reconnect_after_failed_connect()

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

    def _on_closed(self, link):
        with self._lock:
            if getattr(self, "_last_closed_link", None) is link:
                # Same dead link delivered twice (watchdog teardown after
                # RNS already reported the close, or a second teardown):
                # everything below must run once per link.
                return
            if self.link is not None and link is not self.link:
                # A stale teardown callback (late watchdog close or a racing
                # reconnect) must not tear down the current live session,
                # and must not stop its HELLO loop either.
                return
            self._stop_hello.set()
            self._last_closed_link = link
            was_welcomed = self.welcomed
            rooms = list(self.rooms)
            manual = self._manual_disconnect
            self.link = None
            self.welcomed = False
            self.motd = None
            self.members.clear()
            self._resource_expectations.clear()
            self._pending_joins.clear()
            self._pending_parts.clear()
            flushed = self._flush_pending_delivery_locked()
            self._silent_joins.clear()
            self._silent_who_rooms.clear()
            self._silent_who_ts.clear()
            self.nicks.clear()
            chunk_timer = self._room_list_chunk_timer
            self._room_list_chunks = None
            self._room_list_chunk_src = None
            self._room_list_chunk_timer = None
            self._room_list_chunk_bytes = 0
            retry_timer = self._rejoin_retry_timer
            self._rejoin_retry_timer = None
            self._rejoin_retry_rooms.clear()
            expected = link is getattr(self, "_expected_closed_link", None)
            if expected:
                self._expected_closed_link = None
            should_reconnect = (
                self.auto_reconnect and not self._manual_disconnect and not expected
            )
        if chunk_timer is not None:
            with contextlib.suppress(Exception):
                chunk_timer.cancel()
        if retry_timer is not None:
            with contextlib.suppress(Exception):
                retry_timer.cancel()
        if was_welcomed and rooms:
            text = "Disconnected from hub" if manual else "Connection lost"
            self._record_connection_event(text, rooms=rooms)
        for msg in flushed:
            self.manager._notify_messages(self, msg)
        self._set_status(RRCHub.STATUS_DISCONNECTED, "Disconnected")
        if should_reconnect:
            self._schedule_reconnect()

    def _schedule_reconnect(self):
        with self._lock:
            self._reconnect_attempts += 1
            backoff = min(
                RECONNECT_BACKOFF_MAX_S,
                RECONNECT_BACKOFF_BASE_S ** min(self._reconnect_attempts, 12),
            )
            backoff += random.uniform(  # noqa: S311 - retry jitter, not crypto
                0.0,
                backoff * RECONNECT_BACKOFF_JITTER,
            )
            if self._reconnect_timer is not None:
                self._reconnect_timer.cancel()

            self._reconnect_timer = threading.Timer(backoff, self._fire_reconnect)
            self._reconnect_timer.daemon = True
            self._reconnect_timer.start()
            self._set_status(
                RRCHub.STATUS_DISCONNECTED,
                "Reconnect in " + _format_reconnect_delay(backoff),
            )

    def _fire_reconnect(self):
        with self._lock:
            self._reconnect_timer = None
            if self._manual_disconnect or not self.auto_reconnect:
                return
        self.connect(reset_attempts=False)

    def disconnect(self):
        self._stop_hello.set()
        with self._lock:
            self._manual_disconnect = True
            # A deliberate disconnect ends the previous connect attempt. The
            # anti-spam window is for repeated connect clicks on the same
            # attempt, not for blocking an explicit disconnect/reconnect cycle.
            self._last_manual_connect_at = float("-inf")
            # Invalidate any in-flight connect worker so a link created
            # after this point cannot resurrect the cancelled session.
            self._connect_epoch += 1
            self._reconnect_attempts = 0
            if self._reconnect_timer is not None:
                self._reconnect_timer.cancel()
                self._reconnect_timer = None
            link = self.link
            self.link = None
        if link is not None:
            with contextlib.suppress(Exception):
                link.teardown()
        self._set_status(RRCHub.STATUS_DISCONNECTED, "Disconnected")

    def set_auto_reconnect(self, enabled, save=True):
        with self._lock:
            self.auto_reconnect = bool(enabled)
            if not enabled and self._reconnect_timer is not None:
                self._reconnect_timer.cancel()
                self._reconnect_timer = None
        if save:
            self.manager.save()
        self.manager._notify_change(self)

    def set_auto_list(self, enabled, save=True):
        with self._lock:
            self.auto_list = bool(enabled)
            should_list = self.auto_list and self.welcomed
        if save:
            self.manager.save()
        self.manager._notify_change(self)
        if should_list:
            self._request_room_list()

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

    def _request_room_list(self):
        with contextlib.suppress(Exception):
            self.request_room_list()

    def set_auto_who(self, enabled, save=True):
        with self._lock:
            self.auto_who = bool(enabled)
        if save:
            self.manager.save()
        self.manager._notify_change(self)

    def get_effective_nick(self):
        if isinstance(self.nick_override, str) and self.nick_override:
            return self.nick_override
        return self.manager.get_nickname()

    def set_nick_override(self, nick):
        with self._lock:
            if nick is None or (isinstance(nick, str) and nick == ""):
                self.nick_override = None
            else:
                self.nick_override = str(nick)
        self.manager.save()
        self.manager._notify_change(self)

    def _packet_would_fit(self, link, payload):
        try:
            pkt = RNS.Packet(link, payload)
            pkt.pack()
            return True
        except Exception:
            return False

    def _peer_label(self):
        hub = self.hub_hash
        return hub.hex() if isinstance(hub, (bytes, bytearray)) else str(hub)

    def _raw_send(self, link, payload):
        if not isinstance(link, _LoopbackEndpoint):
            traffic_stats.get_meter().record(
                traffic_stats.COMPONENT_RRC, tx=len(payload), peer=self._peer_label()
            )
        if isinstance(link, _LoopbackEndpoint):
            link.from_client(payload)
        else:
            RNS.Packet(link, payload).send()

    def _send_budget_capacity(self):
        try:
            per_min = int(self.rate_limit_msgs_per_minute)
        except (TypeError, ValueError):
            per_min = proto.DEFAULT_RATE_PER_MINUTE
        return float(max(1, per_min))

    def _refill_send_budget(self):
        capacity = self._send_budget_capacity()
        now = time.monotonic()
        elapsed = max(0.0, now - self._send_budget_last)
        self._send_budget_last = now
        self._send_budget_tokens = min(
            capacity,
            self._send_budget_tokens + elapsed * (capacity / 60.0),
        )

    def _take_send_budget(self):
        """Spend one message token, or raise RateLimitedError."""
        warn = False
        retry_after = 0.0
        with self._lock:
            self._refill_send_budget()
            if self._send_budget_tokens < 1.0:
                rate = self._send_budget_capacity() / 60.0
                retry_after = (1.0 - self._send_budget_tokens) / rate
                now = time.monotonic()
                if now - self._last_budget_warn >= BUDGET_WARN_MIN_INTERVAL_S:
                    self._last_budget_warn = now
                    warn = True
            else:
                self._send_budget_tokens -= 1.0
                return
        if warn:
            # Rate limited so a burst cannot fill the log with one warning
            # per rejected send.
            self._log(
                "send budget exhausted, next send in "
                + str(max(1, round(retry_after)))
                + "s",
                RNS.LOG_WARNING,
            )
        raise RateLimitedError(retry_after)

    def _refund_send_budget(self):
        with self._lock:
            self._refill_send_budget()
            self._send_budget_tokens = min(
                self._send_budget_capacity(),
                self._send_budget_tokens + 1.0,
            )

    def _has_send_budget(self):
        with self._lock:
            self._refill_send_budget()
            return self._send_budget_tokens >= 1.0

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

    @staticmethod
    def _redact_command_for_history(text):
        """Omit +k secrets from locally recorded command history."""
        parts = text.split()
        if len(parts) >= 4 and parts[0].lower() == "/mode" and parts[2].lower() == "+k":
            return " ".join([*parts[:3], "***"])
        return text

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

    def _untrack_outbound(self, local_msg):
        """Send raised before recording; drop the pending echo marker."""
        mid = getattr(local_msg, "mid", None)
        local_msg.delivery = None
        if isinstance(mid, (bytes, bytearray)):
            with self._lock:
                self._pending_delivery.pop(bytes(mid), None)

    def _sweep_pending_delivery(self):
        """Flag pending own messages whose hub echo never arrived."""
        expired = []
        now = time.monotonic()
        with self._lock:
            for mid, (msg, sent_at) in list(self._pending_delivery.items()):
                if now - sent_at >= DELIVERY_TIMEOUT_S:
                    msg.delivery = "failed"
                    msg._auto_retryable = True
                    expired.append(msg)
                    del self._pending_delivery[mid]
        for msg in expired:
            self.manager._notify_messages(self, msg)

    def _flush_pending_delivery_locked(self):
        """Link is gone: every unconfirmed send is marked failed."""
        failed = [msg for msg, _t in self._pending_delivery.values()]
        self._pending_delivery.clear()
        # Notifications fire outside the lock by the caller on a snapshot.
        for msg in failed:
            msg.delivery = "failed"
            msg._auto_retryable = True
        return failed

    def _confirm_delivery(self, mid):
        """Confirm a pending own-message echo. True when one was pending."""
        msg = None
        with self._lock:
            entry = self._pending_delivery.pop(mid, None)
            if entry is not None:
                msg = entry[0]
                msg.delivery = "sent"
        if msg is not None:
            self.manager._notify_messages(self, msg)
            self._persist_delivery(msg)
        return msg is not None

    def _persist_delivery(self, msg):
        """Append the current delivery state as a history update record.

        Own rows are first written while still "sending", and a sending
        row reloads as failed. Without this record every confirmed send
        would render as "not delivered to hub" after a restart.
        """
        self._append_history(getattr(msg, "room", None), msg)
        self._clean_history()

    def _restore_failed_delivery(self, mid, room=None):
        """A late echo or T_SEEN proves hub delivery: restore a failed row.

        Returns the restored row, or None when no matching failed row
        exists. An already confirmed row stays untouched so genuinely
        extra copies still count as repeats.
        """
        if not isinstance(mid, (bytes, bytearray)):
            return None
        mid_b = bytes(mid)
        room_n = room.strip().lower() if isinstance(room, str) else None
        found = None
        with self._lock:
            if room_n is None:
                hint = self._seen_envelope_ids.get(mid_b)
                if isinstance(hint, str) and hint.strip():
                    room_n = hint.strip().lower()
            candidates = [room_n] if room_n else list(self.messages.keys())
            scanned = 0
            for r in candidates:
                if not r:
                    continue
                for m in reversed(self.messages.get(r, [])):
                    scanned += 1
                    if scanned > self._DUP_SCAN_MAX_MESSAGES:
                        return None
                    m_mid = getattr(m, "mid", None)
                    if isinstance(m_mid, (bytes, bytearray)) and bytes(m_mid) == mid_b:
                        if m.delivery == "failed":
                            m.delivery = "sent"
                            found = m
                        break
                if found is not None:
                    break
        if found is None:
            return None
        self.manager._notify_messages(self, found)
        self._persist_delivery(found)
        return found

    def retry_message(self, room, seq):
        """Resend an own message that failed delivery. Returns the mid.

        The original envelope id and timestamp are reused: a retry is the
        same logical message, and a hub that relays it after the original
        already landed lets dedup-aware receivers collapse the pair.
        """
        room = proto.normalize_room(room)
        msg = None
        with self._lock:
            for m in self.messages.get(room, []):
                if m.seq == seq:
                    msg = m
                    break
        if msg is None:
            raise ValueError(f"no message with seq {seq}")
        if msg.delivery != "failed":
            raise ValueError("only failed messages can be retried")
        resend_mid = msg.mid if isinstance(msg.mid, (bytes, bytearray)) else None
        resend_ts = msg.ts if isinstance(msg.ts, int) and msg.ts > 0 else None
        if msg.kind == "action":
            env = proto.make_envelope(
                proto.T_ACTION,
                src=self.manager.identity.hash,
                room=room,
                body=msg.text,
                mid=resend_mid,
                ts=resend_ts,
            )
        else:
            env = proto.make_envelope(
                proto.T_MSG,
                src=self.manager.identity.hash,
                room=room,
                body=msg.text,
                mid=resend_mid,
                ts=resend_ts,
            )
        nick = msg.nick or self.get_effective_nick()
        if nick:
            env[proto.K_NICK] = nick
        mid = env[proto.K_ID]
        # A rate-limited retry must not flip the row back to sending.
        self._take_send_budget()
        with self._lock:
            if isinstance(msg.mid, (bytes, bytearray)):
                self._pending_delivery.pop(bytes(msg.mid), None)
        mid_b = None
        if isinstance(mid, (bytes, bytearray)):
            mid_b = bytes(mid)
            with self._lock:
                msg.mid = mid_b
                msg.delivery = "sending"
                self._sent_ids.append(mid_b)
                self._pending_delivery[mid_b] = (msg, time.monotonic())
        try:
            self._send_env(env)
        except Exception:
            if mid_b is not None:
                with self._lock:
                    self._pending_delivery.pop(mid_b, None)
            msg.delivery = "failed"
            msg._auto_retryable = True
            self._refund_send_budget()
            raise
        self.manager._notify_messages(self, msg)
        return mid

    def _per_room_cap(self):
        v = self.manager.history_per_room_cap
        try:
            v = int(v)
        except Exception:
            return None
        return v if v > 0 else None

    @staticmethod
    def _msg_buf_size(msg):
        size = 192
        text = getattr(msg, "text", None)
        if isinstance(text, str):
            size += len(text.encode("utf-8", "ignore"))
        nick = getattr(msg, "nick", None)
        if isinstance(nick, str):
            size += len(nick.encode("utf-8", "ignore"))
        return size

    def _room_buf_bytes(self, room, buf):
        if room in self._room_bytes_dirty:
            total = 0
            for m in buf:
                total += self._msg_buf_size(m)
            self._room_bytes[room] = total
            self._room_bytes_dirty.discard(room)
        return self._room_bytes.get(room, 0)

    def _append_room_msg(self, room, buf, msg):
        """Append under both the count and byte caps, dropping oldest first.

        Caller must hold self._lock.
        """
        total = self._room_buf_bytes(room, buf) + self._msg_buf_size(msg)
        self._room_bytes[room] = total
        buf.append(msg)
        self._trim_room_buf(room, buf)

    def _trim_room_buf(self, room, buf, enforce_count=True):
        """Drop oldest messages until the count and byte caps hold.

        The newest message always survives the byte cap so one oversized
        record cannot empty the room. Caller must hold self._lock.
        """
        total = self._room_buf_bytes(room, buf)
        limit = self.HISTORY_FILE_MAX_BYTES
        cap = self._per_room_cap() if enforce_count else None
        need = max(0, len(buf) - cap) if cap is not None else 0
        drop = 0
        while drop < len(buf):
            byte_over = total > limit and drop < len(buf) - 1
            if need <= 0 and not byte_over:
                break
            total -= self._msg_buf_size(buf[drop])
            drop += 1
            if need > 0:
                need -= 1
        if drop:
            del buf[:drop]
            self._room_bytes[room] = max(0, total)

    def _invalidate_room_buf(self, room):
        self._room_bytes_dirty.add(room)

    def _filter_history(self):
        return bool(self.manager.filter_loaded_history)

    def _ephemeral_notices_history(self):
        return self.manager.ephemeral_notices

    def _entry_for(self, msg):
        entry = {
            H_KIND: msg.kind,
            H_SRC: bytes(msg.src) if isinstance(msg.src, (bytes, bytearray)) else None,
            H_NICK: msg.nick if isinstance(msg.nick, str) else None,
            H_TEXT: msg.text if isinstance(msg.text, str) else "",
            H_TS: int(msg.ts) if isinstance(msg.ts, int) else proto.now_ms(),
            H_MENTION: bool(getattr(msg, "mention", False)),
            H_EVENT: getattr(msg, "event", None),
            H_DELIVERY: getattr(msg, "delivery", None),
            H_MID: bytes(msg.mid)
            if isinstance(getattr(msg, "mid", None), (bytes, bytearray))
            else None,
        }
        dup_count = int(getattr(msg, "dup_count", 1) or 1)
        if dup_count > 1:
            entry[H_DUP] = dup_count
        return entry

    def _msg_from_entry(self, room, entry):
        if not isinstance(entry, dict):
            return None
        # History files are our own writes, but a corrupt or hand-edited
        # file must not re-inflate the same unbounded fields the wire caps
        # guard against.
        kind = entry.get(H_KIND)
        kind = self._wire_text(kind, 32) if isinstance(kind, str) else None
        nick = entry.get(H_NICK)
        nick = self._wire_text(nick, MAX_WIRE_NICK_BYTES)
        text = entry.get(H_TEXT)
        text = self._wire_text(text, MAX_WIRE_BODY_BYTES)
        m = proto.RRCMessage(
            kind if kind else "msg",
            room,
            self._wire_bytes(entry.get(H_SRC)),
            nick,
            text if text is not None else "",
            entry.get(H_TS) if isinstance(entry.get(H_TS), int) else 0,
        )
        m.mention = bool(entry.get(H_MENTION, False))
        event = entry.get(H_EVENT)
        event = self._wire_text(event, 64) if isinstance(event, str) else None
        m.event = event if event else None
        mid = self._wire_bytes(entry.get(H_MID))
        if mid is not None:
            m.mid = mid
        delivery = entry.get(H_DELIVERY)
        if delivery in ("sent", "failed"):
            m.delivery = delivery
        elif delivery == "sending":
            # History only survives across sessions. anything still pending at
            # load can never be confirmed by this connection.
            m.delivery = "failed"
        try:
            m.dup_count = max(1, int(entry.get(H_DUP, 1) or 1))
        except (TypeError, ValueError):
            m.dup_count = 1
        return m

    def _persistable_room(self, room):
        return isinstance(room, str) and room and room != "*"

    def _sanitize_wire_room(self, room):
        """Canonicalize a room name received from the wire.

        Returns the normalized name, or None when the value is missing,
        empty, or too large to be a legitimate room. Wire rooms are
        untrusted: without a bound a hostile hub could mint megabyte-long
        room keys.
        """
        if not isinstance(room, str):
            return None
        r = room.strip().lower()
        if not r:
            # Preserve legacy semantics: a blank room field normalized to
            # "" (distinct from a missing room, which stays None).
            return ""
        if len(r.encode("utf-8", errors="replace")) > MAX_WIRE_ROOM_BYTES:
            return None
        return r

    @staticmethod
    def _wire_bytes(value, limit=MAX_WIRE_ID_BYTES):
        """bytes-like wire field → bytes, or None when oversized/invalid.

        Identity hashes and envelope ids are tiny; without a bound a
        hostile hub could attach megabyte blobs to every envelope.
        """
        if not isinstance(value, (bytes, bytearray)):
            return None
        if len(value) > limit:
            return None
        return bytes(value)

    @staticmethod
    def _wire_text(value, limit):
        """Str wire field → str capped at limit UTF-8 bytes.

        Returns None for non-str input. Oversized text is truncated rather
        than dropped so a slightly-over message still renders; the stored
        copy is what the cap protects.
        """
        if not isinstance(value, str):
            return None
        try:
            encoded = value.encode("utf-8")
        except UnicodeEncodeError:
            encoded = value.encode("utf-8", errors="replace")
        if len(encoded) <= limit:
            return value
        return encoded[:limit].decode("utf-8", errors="ignore")

    _SEEN_ENVELOPE_MAX = 2048
    # Hard bound on rows scanned while resolving a duplicate bump when no
    # room hint exists. Keeps a replay flood from holding _lock across
    # every room buffer.
    _DUP_SCAN_MAX_MESSAGES = 100_000

    def _mark_envelope_seen(self, mid_b, room_hint=None):
        """Record an envelope id, returning False when it was already seen.

        Caller must hold self._lock (an RLock). room_hint is the sanitized
        room the envelope claimed; it lets duplicate resolution scan one
        room instead of every buffer. The dict preserves insertion order,
        so evicting the first key drops the oldest id.
        """
        seen = self._seen_envelope_ids
        if mid_b in seen:
            # Refresh recency so hot ids are not evicted by the cap.
            del seen[mid_b]
            seen[mid_b] = room_hint
            return False
        if len(seen) >= self._SEEN_ENVELOPE_MAX:
            seen.pop(next(iter(seen)))
        seen[mid_b] = room_hint
        return True

    def _wire_member_hashes(self, body):
        """Bounded list of member hash bytes from a JOINED/PARTED body."""
        if not isinstance(body, list):
            return []
        out = []
        for e in body[:MAX_ROOM_MEMBERS]:
            if not isinstance(e, (bytes, bytearray)) or len(e) > MAX_WIRE_HASH_BYTES:
                continue
            out.append(bytes(e))
        return out

    def _register_room_key(self, room):
        """Track a newly created messages key, enforcing room caps.

        Caller must hold self._lock. Keys for joined rooms are always
        allowed; keys minted by wire input for rooms we never joined are
        ephemeral and capped oldest-first.
        """
        if not room or room == "*" or room in self.rooms:
            return
        self._ephemeral_rooms[room] = None
        while len(self._ephemeral_rooms) > MAX_EPHEMERAL_ROOMS:
            victim = next(iter(self._ephemeral_rooms), None)
            if victim is None:
                break
            self._ephemeral_rooms.pop(victim, None)
            self.messages.pop(victim, None)
            self._room_bytes.pop(victim, None)
            self._room_bytes_dirty.discard(victim)
            self.members.pop(victim, None)
            self.unread_rooms.discard(victim)
            self.unread_counts.pop(victim, None)
            self.mention_rooms.discard(victim)
            self._delete_history(victim)
        # Persisted parted rooms and wire-minted rooms share the messages
        # dict; bound the total so a crafted store file cannot grow it
        # without limit either.
        while len(self.messages) > MAX_ROOM_KEYS:
            victim = next((r for r in self.messages if r not in self.rooms), None)
            if victim is None:
                break
            self._ephemeral_rooms.pop(victim, None)
            self.messages.pop(victim, None)
            self._room_bytes.pop(victim, None)
            self._room_bytes_dirty.discard(victim)
            self.members.pop(victim, None)
            self.unread_rooms.discard(victim)
            self.unread_counts.pop(victim, None)
            self.mention_rooms.discard(victim)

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

    def _note_nick(self, peer_hash, nick):
        """Record a peer nick, bounded so floods cannot grow the table."""
        if (
            not isinstance(peer_hash, (bytes, bytearray))
            or not nick
            or len(peer_hash) > MAX_WIRE_ID_BYTES
        ):
            return
        if not isinstance(nick, str):
            return
        nick = self._wire_text(nick, MAX_WIRE_NICK_BYTES)
        if not nick:
            return
        ph = bytes(peer_hash)
        with self._lock:
            if ph in self.nicks:
                self.nicks[ph] = nick
                return
            if len(self.nicks) >= MAX_TRACKED_NICKS:
                # dicts preserve insertion order: evict the oldest entry.
                self.nicks.pop(next(iter(self.nicks)), None)
            self.nicks[ph] = nick

    def _append_history(self, room, msg):
        if not self._persistable_room(room):
            return
        with self._lock:
            if room in self._ephemeral_rooms:
                # Wire-minted rooms that were never joined get no history
                # file: this is what bounds on-disk growth under hostile
                # room names.
                return
        try:
            self.manager._ensure_history_dir(self)
            path = self.manager._history_path(self, room)
            with open(path, "ab") as f:
                f.write(proto.encode(self._entry_for(msg)))
            self._history_write_failed = False
        except Exception as e:
            if not self._history_write_failed:
                self._history_write_failed = True
                self._log(
                    "history persistence failed, suppressing further warnings "
                    "until recovery: " + str(e),
                    RNS.LOG_ERROR,
                )

    def _delete_history(self, room):
        if not self._persistable_room(room):
            return
        path = self.manager._history_path(self, room)
        with contextlib.suppress(Exception):
            if os.path.isfile(path):
                os.unlink(path)

    def _load_history(self):
        with self._lock:
            rooms = list(self.messages.keys())
        for room in rooms:
            if not self._persistable_room(room):
                continue
            path = self.manager._history_path(self, room)
            if not os.path.isfile(path):
                continue
            records = []
            decode_error = None
            window = self.HISTORY_FILE_MAX_BYTES + 1024 * 1024
            try:
                try:
                    file_size = os.path.getsize(path)
                except OSError:
                    file_size = 0
                with open(path, "rb") as f:
                    # Compaction keeps files under HISTORY_FILE_MAX_BYTES;
                    # read a bounded window so a corrupt oversized file
                    # cannot balloon memory on load. For oversized legacy
                    # files seek to the tail: the newest records live at
                    # the end, and the resync loop below skips the partial
                    # first record to find a real boundary.
                    if file_size > window:
                        f.seek(file_size - window)
                    data = f.read(window)
                pos = 0
                size = len(data)
                while pos < size:
                    start = pos
                    try:
                        entry, pos = proto.decode_item(data, pos)
                    except Exception as ex:
                        decode_error = ex
                        pos = start + 1
                    else:
                        records.append(entry)
            except OSError as ex:
                self._log(
                    "history load failed for #" + room + ": " + str(ex),
                    RNS.LOG_ERROR,
                )
                continue
            if decode_error is not None:
                self._log(
                    "history file for #"
                    + room
                    + " has a corrupt record, kept "
                    + str(len(records))
                    + " valid messages: "
                    + str(decode_error),
                    RNS.LOG_ERROR,
                )
            pairs = []
            filter_msgs = self._filter_history()
            for e in records:
                m = self._msg_from_entry(room, e)
                if m is None:
                    continue
                if filter_msgs and m.kind in ("system", "notice"):
                    continue
                pairs.append((e, m))
            cap = self._per_room_cap()
            if cap is not None and len(pairs) > cap:
                pairs = pairs[len(pairs) - cap :]
            # Files written before redelivery dedup exist may already hold
            # duplicate rows. Collapse them on load, but only within the
            # retained window: _find_duplicate is a linear scan, so running
            # it over the whole file was quadratic on large histories, and
            # records older than the cap are discarded anyway. The next
            # compaction then writes back a clean file.
            deduped = []
            for e, m in pairs:
                existing = self._find_duplicate(deduped, m)
                if existing is not None:
                    # Later records for the same mid are updates: delivery
                    # confirmations rewrite the state of the first record.
                    if m.delivery is not None:
                        existing.delivery = m.delivery
                    # Update records append the running repeat total and win
                    # by max. Plain repeat rows from files written before
                    # counts existed each stand for one more delivery.
                    if H_DUP in e:
                        existing.dup_count = max(
                            int(getattr(existing, "dup_count", 1) or 1),
                            int(getattr(m, "dup_count", 1) or 1),
                        )
                    else:
                        existing.dup_count = (
                            int(getattr(existing, "dup_count", 1) or 1) + 1
                        )
                    continue
                deduped.append(m)
            msgs = deduped
            for m in msgs:
                m.seq = self._next_seq()
            with self._lock:
                self.messages[room] = msgs
                self._invalidate_room_buf(room)
                self._trim_room_buf(room, msgs, enforce_count=False)

    def _clean_history(self):
        now = time.time()
        remove_after = self._ephemeral_notices_history()
        if now > self._last_history_clean + self.CLEAN_HISTORY_INTERVAL:
            with self._lock:
                try:
                    for r in self.messages:
                        old = set()
                        for m in self.messages[r]:
                            age = now - m.ts / 1000.0
                            if m.kind in ("system", "notice") and age > remove_after:
                                old.add(m)
                        for m in old:
                            self.messages[r].remove(m)
                        if old:
                            self._invalidate_room_buf(r)
                except Exception as e:
                    RNS.trace_exception(e)
            # Compaction must run on file size on the sweep cadence, not
            # only when aged rows were removed: a room of plain chat
            # messages can push the file past HISTORY_FILE_MAX_BYTES
            # indefinitely otherwise. Per-room it is a getsize check.
            self._compact_history_files()
        self._last_history_clean = time.time()

    HISTORY_FILE_MAX_BYTES = 8 * 1024 * 1024

    def _compact_history_files(self):
        with self._lock:
            rooms = list(self.messages.keys())
        for room in rooms:
            if not self._persistable_room(room):
                continue
            path = self.manager._history_path(self, room)
            try:
                if os.path.getsize(path) <= self.HISTORY_FILE_MAX_BYTES:
                    continue
            except OSError:
                continue
            try:
                with self._lock:
                    msgs = list(self.messages.get(room, []))
                entries = [
                    self._entry_for(m) for m in msgs if isinstance(m, proto.RRCMessage)
                ]
                from meshchatx.src.path_utils import atomic_write_bytes

                atomic_write_bytes(
                    path,
                    b"".join(proto.encode(e) for e in entries),
                )
                self._log(
                    "compacted history for #" + room,
                    RNS.LOG_DEBUG,
                )
            except Exception as e:
                self._log(
                    "history compaction failed for #" + room + ": " + str(e),
                    RNS.LOG_ERROR,
                )

    def _find_duplicate(self, buf, msg):
        """Return the row in buf that this envelope repeats, or None.

        Matches on the envelope id when both sides have one, otherwise on
        identical kind, source, nick, and text. Timestamps are ignored:
        transports that re-stamp on retry would defeat a ts-aware check, and
        a verbatim repeat from the same peer is indistinguishable from a
        replay either way. The check only covers the bounded room buffer, so
        the repeat window closes once the original scrolls out.
        Locally sent rows carry no mid and are recorded through local=True,
        which skips this check entirely.
        """
        mid = (
            msg.mid
            if isinstance(getattr(msg, "mid", None), (bytes, bytearray))
            else None
        )
        for m in buf:
            m_mid = getattr(m, "mid", None)
            if (
                mid is not None
                and isinstance(m_mid, (bytes, bytearray))
                and bytes(m_mid) == mid
            ):
                return m
            src_same = (m.src == msg.src) or (
                isinstance(m.src, (bytes, bytearray))
                and isinstance(msg.src, (bytes, bytearray))
                and bytes(m.src) == bytes(msg.src)
            )
            if (
                m.kind == msg.kind
                and m.nick == msg.nick
                and m.text == msg.text
                and src_same
            ):
                return m
        return None

    def _room_has_duplicate(self, buf, msg):
        """True when buf already holds this envelope."""
        return self._find_duplicate(buf, msg) is not None

    def _bump_duplicate_by_mid(self, mid, room=None):
        """Increment the repeat count on the recorded row with this mid.

        Returns True when a row was found. A replay whose original already
        scrolled out of the bounded buffer has nothing to bump and stays
        silently dropped.
        """
        if not isinstance(mid, (bytes, bytearray)):
            return False
        mid_b = bytes(mid)
        room_n = None
        if isinstance(room, str) and room.strip():
            room_n = room.strip().lower()
        found = None
        with self._lock:
            if room_n is None:
                # No room on the replay: fall back to the room recorded
                # when the envelope id was first seen so the scan stays
                # scoped to one buffer.
                hint = self._seen_envelope_ids.get(mid_b)
                if isinstance(hint, str) and hint.strip():
                    room_n = hint.strip().lower()
            candidates = [room_n] if room_n else list(self.messages.keys())
            scanned = 0
            for r in candidates:
                if not r:
                    continue
                # Newest rows sit at the end; scan backwards so a live
                # redelivery resolves without walking the whole buffer.
                for m in reversed(self.messages.get(r, [])):
                    scanned += 1
                    if scanned > self._DUP_SCAN_MAX_MESSAGES:
                        return False
                    m_mid = getattr(m, "mid", None)
                    if isinstance(m_mid, (bytes, bytearray)) and bytes(m_mid) == mid_b:
                        m.dup_count = int(getattr(m, "dup_count", 1) or 1) + 1
                        self.manager._notify_messages(self, m)
                        found = m
                        break
                if found is not None:
                    break
        if found is None:
            return False
        count = int(getattr(found, "dup_count", 1) or 1)
        if count in DUP_WARN_COUNTS:
            # A row that keeps growing means a peer is redelivering the
            # same envelope over and over, which is the wire spam pattern
            # the repeat badge exists to expose.
            self._log(
                "message redelivered "
                + str(count)
                + " times in #"
                + str(found.room)
                + " from "
                + self._short_hash(found.src),
                RNS.LOG_WARNING,
            )
        self._append_history(found.room, found)
        self._clean_history()
        return True

    @staticmethod
    def _short_hash(value):
        if isinstance(value, (bytes, bytearray)) and value:
            return bytes(value).hex()[:12]
        return "unknown"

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

    def _record_system(self, room, text, event=None):
        if not room:
            return
        msg = proto.RRCMessage("system", room, None, None, text, proto.now_ms())
        msg.event = event if isinstance(event, str) and event else None
        with self._lock:
            msg.seq = self._next_seq()
            buf = self._messages_buf(room)
            self._append_room_msg(room, buf, msg)
            self.manager._notify_messages(self, msg)
        self._append_history(room, msg)
        self._clean_history()

    def _record_connection_event(self, text, rooms=None):
        """Write a connection status line into each joined room timeline."""
        if rooms is None:
            with self._lock:
                rooms = list(self.rooms)
        for room in rooms:
            with contextlib.suppress(Exception):
                self._record_system(room, text)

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

    def get_messages(self, room):
        with self._lock:
            return list(self.messages.get(room, []))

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

    def _queue_rejoin_retry(self, room):
        """Retry failed sends after the T_SEEN resync window has passed."""
        with self._lock:
            self._rejoin_retry_rooms.add(room)
            if self._rejoin_retry_timer is not None:
                return
            self._rejoin_retry_timer = threading.Timer(
                REJOIN_RETRY_DELAY_S,
                self._rejoin_retry_pass,
            )
            self._rejoin_retry_timer.daemon = True
            self._rejoin_retry_timer.start()

    def _rejoin_retry_pass(self):
        with self._lock:
            rooms = sorted(self._rejoin_retry_rooms)
            self._rejoin_retry_rooms.clear()
            self._rejoin_retry_timer = None
            link = self.link
        if link is None or link.status != RNS.Link.ACTIVE:
            return
        for r in rooms:
            with contextlib.suppress(Exception):
                self._retry_failed_for_room(r)
        self.manager.save()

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

    def _apply_limits(self, limits):
        rate_updated = False
        for key, attr, lo, hi in LIMIT_FIELDS:
            if key not in limits:
                continue
            raw = limits[key]
            if isinstance(raw, bool):
                # CBOR true/false decode to bool; int(True) would silently
                # become a 1-byte/1-per-minute limit.
                continue
            try:
                value = int(raw)
            except (TypeError, ValueError, OverflowError):
                continue
            setattr(self, attr, max(lo, min(hi, value)))
            if key == proto.L_RATE_LIMIT_MSGS_PER_MINUTE:
                rate_updated = True
        if rate_updated:
            # A fresh session starts with a full budget for the new limit.
            with self._lock:
                self._send_budget_tokens = self._send_budget_capacity()
                self._send_budget_last = time.monotonic()

    def _own_hash(self):
        return self.manager.identity.hash if self.manager.identity is not None else None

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
                    timer = threading.Timer(1.6, self._flush_room_list_chunks)
                    timer.daemon = True
                    timer.start()
                    self._room_list_chunk_timer = timer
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

    def _current_rtt_ms(self):
        """Best available link RTT in ms, from link setup timing."""
        link = self.link
        if link is None or isinstance(link, _LoopbackEndpoint):
            return None
        rtt = getattr(link, "rtt", None)
        if isinstance(rtt, (int, float)) and rtt > 0:
            return int(rtt * 1000)
        return None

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

    def to_dict(self):
        """Return a JSON-serializable summary of this hub's state."""
        stored_key_rooms = []
        with contextlib.suppress(Exception):
            stored_key_rooms = [
                entry["room"] for entry in self.manager.list_stored_room_keys(self)
            ]
        with self._lock:
            rooms = sorted(self.rooms)
            known_rooms = self.ordered_known_rooms()
            unread_counts = {k: v for k, v in self.unread_counts.items() if v > 0}
            total_unread = sum(unread_counts.values())
            return {
                "hub_hash": self.hub_hash.hex(),
                "dest_name": self.dest_name,
                "name": self.name,
                "display_name": self.get_display_name(),
                "custom_name": self.custom_name,
                "hub_icon": self.get_hub_icon(),
                "hub_name_announced": self.hub_name,
                "status": self.status,
                "status_text": self.status_text,
                "connected": self.status == RRCHub.STATUS_CONNECTED,
                "hub_name": self.hub_name,
                "hub_version": self.hub_version,
                "motd": self.motd,
                "rooms": rooms,
                "known_rooms": known_rooms,
                "unread_rooms": sorted(self.unread_rooms),
                "unread_counts": unread_counts,
                "total_unread": total_unread,
                "mention_rooms": sorted(self.mention_rooms),
                "available_rooms": dict(self.available_rooms),
                "available_keyed_rooms": list(self.available_keyed_rooms),
                "stored_key_rooms": stored_key_rooms,
                "auto_reconnect": bool(self.auto_reconnect),
                "rtt_ms": self._current_rtt_ms(),
                "hop_count": self._hop_count(),
                "member_count": self._total_member_count(),
                "auto_list": bool(self.auto_list),
                "auto_who": bool(self.auto_who),
                "nick_override": self.nick_override,
                "max_msg_body_bytes": self.max_msg_body_bytes,
            }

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
        if limit is not None and len(msgs) > limit:
            has_more = True
            msgs = msgs[-limit:]
        return [m.to_dict() for m in msgs], has_more

    def members_dict(self, room):
        """Return serialized members for a room."""
        r = proto.normalize_room(room)
        out = [
            {"hash": h.hex(), "name": self.display_name_for(h)}
            for h in self.get_members(r)
        ]
        out.sort(key=lambda m: m["name"].lower())
        return out


class RRCManager:
    """Owns the set of configured RRC hubs and relays their events."""

    def __init__(
        self,
        identity,
        storage_dir,
        get_nickname=None,
        get_name_for_identity_hash=None,
        history_per_room_cap=5000,
        filter_loaded_history=True,
        ephemeral_notices=RRCHub.SYS_NOTICE_TIMEOUT,
        database=None,
    ):
        self.identity = identity
        self.storage_dir = storage_dir
        self._get_nickname = get_nickname
        self.get_name_for_identity_hash = get_name_for_identity_hash
        self.history_per_room_cap = history_per_room_cap
        self.filter_loaded_history = filter_loaded_history
        self.ephemeral_notices = ephemeral_notices
        self.database = database

        self.hubs = []
        self._server_manager = None
        self._lock = threading.RLock()
        self._change_callback = None
        self._message_callback = None
        self._active_hub = None
        self._active_room = None
        self._loaded = False
        self._loading = False
        self._interface_wait_done = False
        self._save_lock = threading.Lock()

    def set_database(self, database):
        self.database = database

    def _private_key_bytes(self):
        identity = self.identity
        if identity is None:
            return None
        with contextlib.suppress(Exception):
            key = identity.get_private_key()
            if isinstance(key, (bytes, bytearray)) and key:
                return bytes(key)
        return None

    def _room_key_dao(self):
        db = self.database
        if db is None:
            return None
        return getattr(db, "rrc_room_keys", None)

    @staticmethod
    def _hub_hash_hex(hub_or_hash):
        if isinstance(hub_or_hash, RRCHub):
            return hub_or_hash.hub_hash.hex()
        if isinstance(hub_or_hash, (bytes, bytearray)):
            return bytes(hub_or_hash).hex()
        if isinstance(hub_or_hash, str):
            return hub_or_hash.strip().lower()
        msg = "invalid hub hash"
        raise TypeError(msg)

    @staticmethod
    def _dest_name_for(hub_or_dest):
        if isinstance(hub_or_dest, RRCHub):
            return hub_or_dest.dest_name or DEFAULT_DEST_NAME
        if isinstance(hub_or_dest, str) and hub_or_dest.strip():
            return hub_or_dest.strip()
        return DEFAULT_DEST_NAME

    def remember_room_key(self, hub, room, key):
        """Encrypt and persist a room key for later joins."""
        dao = self._room_key_dao()
        private_key = self._private_key_bytes()
        if dao is None or private_key is None:
            msg = "room key storage is unavailable"
            raise RuntimeError(msg)
        room_n = proto.normalize_room(room)
        nonce, ciphertext = encrypt_room_key(private_key, key)
        dao.upsert(
            self._hub_hash_hex(hub),
            self._dest_name_for(hub),
            room_n,
            nonce,
            ciphertext,
        )

    def forget_room_key(self, hub, room):
        dao = self._room_key_dao()
        if dao is None:
            return 0
        room_n = proto.normalize_room(room)
        return dao.delete(
            self._hub_hash_hex(hub),
            self._dest_name_for(hub),
            room_n,
        )

    def get_room_key(self, hub, room):
        """Return the decrypted room key, or None when missing or undecryptable."""
        dao = self._room_key_dao()
        private_key = self._private_key_bytes()
        if dao is None or private_key is None:
            return None
        room_n = proto.normalize_room(room)
        row = dao.get(
            self._hub_hash_hex(hub),
            self._dest_name_for(hub),
            room_n,
        )
        if not row:
            return None
        try:
            return decrypt_room_key(private_key, row["nonce"], row["ciphertext"])
        except Exception:
            return None

    def has_stored_room_key(self, hub, room):
        dao = self._room_key_dao()
        if dao is None:
            return False
        room_n = proto.normalize_room(room)
        row = dao.get(
            self._hub_hash_hex(hub),
            self._dest_name_for(hub),
            room_n,
        )
        return row is not None

    def list_stored_room_keys(self, hub):
        dao = self._room_key_dao()
        if dao is None:
            return []
        rows = dao.list_for_hub(
            self._hub_hash_hex(hub),
            self._dest_name_for(hub),
        )
        return [
            {
                "hub_hash": row["hub_hash"],
                "dest_name": row["dest_name"],
                "room": row["room"],
                "updated_at": row.get("updated_at"),
            }
            for row in rows or []
        ]

    @staticmethod
    def is_bad_key_error(text):
        if not isinstance(text, str):
            return False
        lowered = text.strip().lower()
        # Require the words "bad key" so mode hints like "enable +k" do not wipe storage.
        return any(marker in lowered for marker in BAD_KEY_MARKERS)

    @staticmethod
    def is_forced_leave_error(text):
        if not isinstance(text, str):
            return False
        lowered = text.strip().lower()
        return any(marker in lowered for marker in FORCED_LEAVE_MARKERS)

    @staticmethod
    def is_fatal_join_error(text):
        """Whether a JOIN error means the room can never be joined.

        Transient failures like rate limiting must keep room membership
        and history so saved rooms can retry on the next connect.
        """
        if not isinstance(text, str):
            return False
        lowered = text.strip().lower()
        return any(marker in lowered for marker in JOIN_FATAL_MARKERS)

    def get_nickname(self):
        if self._get_nickname is None:
            return None
        try:
            n = self._get_nickname()
        except Exception:
            return None
        return n if isinstance(n, str) and n else None

    def set_server_manager(self, server_manager):
        self._server_manager = server_manager

    def find_local_server(self, hub_hash):
        """Return a running locally hosted hub matching hub_hash, if any."""
        sm = self._server_manager
        if sm is None:
            return None
        with contextlib.suppress(Exception):
            for hub in list(sm.hubs):
                if hub.running and hub.dest_hash == hub_hash:
                    return hub
        return None

    def set_change_callback(self, cb):
        self._change_callback = cb

    def set_message_callback(self, cb):
        self._message_callback = cb

    def _notify_change(self, hub=None):
        with contextlib.suppress(Exception):
            if self._change_callback is not None:
                self._change_callback(hub)

    def _notify_messages(self, hub, msg):
        with contextlib.suppress(Exception):
            if self._message_callback is not None:
                self._message_callback(hub, msg)

    def _on_welcome(self, hub):
        with hub._lock:
            rooms_to_rejoin = list(hub.rooms)

        def join(room):
            with contextlib.suppress(Exception):
                key = self.get_room_key(hub, room)
                hub.join_room(room, key=key, silent=True)

        for index, room in enumerate(rooms_to_rejoin):
            delay = index * AUTO_CONNECT_STAGGER_S
            if delay <= 0:
                join(room)
                continue
            timer = threading.Timer(delay, join, args=(room,))
            timer.daemon = True
            timer.start()

    def set_active(self, hub, room):
        with contextlib.suppress(ValueError):
            room = proto.normalize_room(room)
        self._active_hub = hub
        self._active_room = room
        if hub is not None and room is not None:
            hub.mark_read(room)

    def active_room_for(self, hub):
        if self._active_hub is hub:
            return self._active_room
        return None

    def add_hub(self, hub_hash, dest_name=None, name=None):
        with self._lock:
            for h in self.hubs:
                if h.hub_hash == hub_hash and h.dest_name == (
                    dest_name or proto.DEFAULT_DEST_NAME
                ):
                    return h
            hub = RRCHub(self, hub_hash, dest_name=dest_name, name=name)
            self.hubs.append(hub)
        self.save()
        self._notify_change()
        return hub

    def remove_hub(self, hub):
        with self._lock:
            if hub in self.hubs:
                self.hubs.remove(hub)
        with contextlib.suppress(Exception):
            hub.disconnect()
        dao = self._room_key_dao()
        if dao is not None:
            with contextlib.suppress(Exception):
                dao.delete_for_hub(
                    self._hub_hash_hex(hub),
                    self._dest_name_for(hub),
                )
        self.save()
        self._notify_change()

    def find_hub(self, hub_hash, dest_name=None):
        dn = dest_name or proto.DEFAULT_DEST_NAME
        with self._lock:
            for h in self.hubs:
                if h.hub_hash == hub_hash and h.dest_name == dn:
                    return h
        return None

    def find_hub_by_hex(self, hub_hash_hex, dest_name=None):
        try:
            hub_hash = bytes.fromhex(hub_hash_hex)
        except (ValueError, TypeError):
            return None
        if dest_name is not None:
            return self.find_hub(hub_hash, dest_name=dest_name)
        with self._lock:
            for h in self.hubs:
                if h.hub_hash == hub_hash:
                    return h
        return None

    def _store_path(self):
        return os.path.join(self.storage_dir, "rrc_hubs")

    def _history_root(self):
        return os.path.join(self.storage_dir, HISTORY_DIR_NAME)

    def _history_dir(self, hub):
        hub_key = hub.hub_hash.hex()
        if hub.dest_name and hub.dest_name != proto.DEFAULT_DEST_NAME:
            suffix = hashlib.sha256(hub.dest_name.encode("utf-8")).hexdigest()[:8]
            hub_key = hub_key + "__" + suffix
        return os.path.join(self._history_root(), hub_key)

    def _history_path(self, hub, room):
        sanitized = HISTORY_FILENAME_SANITIZE_RE.sub("_", room or "")[:64]
        room_hash = hashlib.sha256((room or "").encode("utf-8")).hexdigest()[:8]
        if sanitized:
            filename = sanitized + "_" + room_hash + ".log"
        else:
            filename = room_hash + ".log"
        return os.path.join(self._history_dir(hub), filename)

    def _ensure_history_dir(self, hub):
        d = self._history_dir(hub)
        os.makedirs(d, exist_ok=True)
        return d

    def load(self):
        if self._loaded:
            return
        self._loaded = True
        path = self._store_path()
        if not os.path.isfile(path):
            return
        self._loading = True
        try:
            with open(path, "rb") as f:
                data = f.read()
            obj = proto.decode(data)
            if not isinstance(obj, dict):
                return
            entries = obj.get("hubs")
            if not isinstance(entries, list):
                return
            for e in entries[:MAX_HUB_ENTRIES]:
                self._load_hub_entry(e)
        except Exception as e:
            RNS.log("Failed to load RRC hubs: " + str(e), RNS.LOG_ERROR)
        finally:
            self._loading = False

    def _wait_for_first_interface(self, timeout_s=15.0):
        """Block until some interface is online so path requests reach the mesh.

        Startup fires connect attempts as soon as Reticulum exists, but TCP
        client interfaces and shared-instance links take a beat to come up.
        A path request sent in that gap is dropped and costs a whole response
        window before the hub fails over to reconnect backoff. Wait briefly
        for any online interface instead. Interfaces absent entirely (pure
        loopback setups) bail after a short grace so nothing stalls forever.
        """
        deadline = time.monotonic() + timeout_s
        empty_grace = time.monotonic() + 3.0
        while time.monotonic() < deadline:
            try:
                reticulum = RNS.Reticulum.get_instance()
            except Exception:
                # No Reticulum at all (degraded mode): nothing to wait for.
                return False
            try:
                stats = reticulum.get_interface_stats()
                interfaces = stats.get("interfaces", [])
                if not isinstance(interfaces, (list, tuple)):
                    interfaces = []
                for iface in interfaces:
                    if iface.get("status"):
                        return True
                if not interfaces and time.monotonic() > empty_grace:
                    return False
            except Exception:
                pass
            time.sleep(0.25)
        return False

    def connect_auto_reconnect_hubs(self):
        """Connect hubs that have auto-reconnect enabled (e.g. after startup load)."""
        with self._lock:
            hubs = [h for h in self.hubs if h.auto_reconnect]
        if not hubs:
            return
        if not self._interface_wait_done:
            self._interface_wait_done = True
            self._wait_for_first_interface()
        started = 0
        for hub in hubs:
            with hub._lock:
                if hub.status in (
                    RRCHub.STATUS_CONNECTING,
                    RRCHub.STATUS_CONNECTED,
                ):
                    continue
            hub.connect()
            started += 1
            if started < len(hubs):
                time.sleep(AUTO_CONNECT_STAGGER_S)

    def _load_hub_entry(self, e):
        if not isinstance(e, dict):
            return
        hh = e.get("hash")
        if not isinstance(hh, (bytes, bytearray)):
            return
        dn = e.get("dest_name")
        nm = e.get("name")
        hub = self.add_hub(
            bytes(hh),
            dest_name=dn if isinstance(dn, str) else None,
            name=nm if isinstance(nm, str) else None,
        )
        rooms = e.get("rooms")
        if isinstance(rooms, list):
            for r in rooms[:MAX_ROOM_KEYS]:
                if (
                    isinstance(r, str)
                    and len(r.encode("utf-8", errors="replace")) <= MAX_WIRE_ROOM_BYTES
                ):
                    with contextlib.suppress(Exception):
                        hub.add_room(r)
        parted = e.get("parted_rooms")
        if isinstance(parted, list):
            for r in parted[:MAX_ROOM_KEYS]:
                if (
                    isinstance(r, str)
                    and len(r.encode("utf-8", errors="replace")) <= MAX_WIRE_ROOM_BYTES
                ):
                    with contextlib.suppress(Exception):
                        rn = proto.normalize_room(r)
                        with hub._lock:
                            if (
                                rn not in hub.messages
                                and len(hub.messages) < MAX_ROOM_KEYS
                            ):
                                hub.messages[rn] = []
                                hub._room_bytes.pop(rn, None)
                                hub._room_bytes_dirty.discard(rn)
        cn = e.get("custom_name")
        if isinstance(cn, str) and cn.strip():
            hub.custom_name = cn.strip()
        hi = e.get("hub_icon")
        if isinstance(hi, str) and hi.strip():
            with contextlib.suppress(ValueError):
                hub.set_hub_icon(hi.strip(), save=False)
        ro = e.get("room_order")
        if isinstance(ro, list):
            cleaned = []
            for r in ro[:MAX_ROOM_KEYS]:
                if isinstance(r, str) and r.strip():
                    with contextlib.suppress(ValueError):
                        cleaned.append(proto.normalize_room(r))
            hub.room_order = cleaned
        ar = e.get("auto_reconnect")
        if isinstance(ar, bool):
            hub.auto_reconnect = ar
        elif ar is None:
            hub.auto_reconnect = True
        al = e.get("auto_list")
        if isinstance(al, bool):
            hub.auto_list = al
        aw = e.get("auto_who")
        if isinstance(aw, bool):
            hub.auto_who = aw
        no = e.get("nick")
        if isinstance(no, str) and no:
            hub.nick_override = no
        try:
            hub._load_history()
        except Exception as ex:
            RNS.log(
                "Failed to load RRC history for " + hub.name + ": " + str(ex),
                RNS.LOG_ERROR,
            )

    def save(self):
        if self._loading:
            return
        path = self._store_path()
        tmp_path = path + ".tmp"
        with self._save_lock:
            try:
                with self._lock:
                    entries = [self._hub_entry(h) for h in self.hubs]
                data = proto.encode({"hubs": entries})
                atomic_write_bytes(path, data)
            except Exception:
                with contextlib.suppress(Exception):
                    os.unlink(tmp_path)

    def _hub_entry(self, h):
        with h._lock:
            joined = set(h.rooms)
            parted = set(h.messages.keys()) - joined
        entry = {
            "hash": h.hub_hash,
            "dest_name": h.dest_name,
            "name": h.name,
            "rooms": sorted(joined),
            "parted_rooms": sorted(parted),
            "auto_reconnect": bool(h.auto_reconnect),
            "auto_list": bool(h.auto_list),
            "auto_who": bool(h.auto_who),
        }
        if isinstance(h.nick_override, str) and h.nick_override:
            entry["nick"] = h.nick_override
        if isinstance(h.custom_name, str) and h.custom_name:
            entry["custom_name"] = h.custom_name
        icon = h.get_hub_icon()
        if icon:
            entry["hub_icon"] = icon
        if h.room_order:
            entry["room_order"] = list(h.room_order)
        return entry

    def reorder_hubs(self, hub_hashes):
        if not isinstance(hub_hashes, list):
            return False
        order = []
        for hh in hub_hashes:
            if not isinstance(hh, str):
                continue
            hub = self.find_hub_by_hex(hh.strip())
            if hub is not None:
                order.append(hub)
        with self._lock:
            remaining = [h for h in self.hubs if h not in order]
            self.hubs = order + remaining
        self.save()
        self._notify_change()
        return True

    def to_dict(self):
        """Return a JSON-serializable summary of all configured hubs."""
        with self._lock:
            hubs = list(self.hubs)
        return {"hubs": [h.to_dict() for h in hubs]}

    def shutdown(self):
        for h in list(self.hubs):
            with contextlib.suppress(Exception):
                h.disconnect()
