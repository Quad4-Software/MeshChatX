# SPDX-License-Identifier: 0BSD

import contextlib
import random
import re
import threading
import time
from collections import deque

import RNS

from meshchatx.src.backend import reticulum_pathfinding, traffic_stats
from meshchatx.src.backend.path_utils import (
    path_response_window,
    slowest_online_bitrate,
)
from meshchatx.src.backend.rrc import protocol as proto
from meshchatx.src.backend.rrc.hub_history import RRCHubHistoryMixin
from meshchatx.src.backend.rrc.hub_link import RRCHubLinkMixin
from meshchatx.src.backend.rrc.hub_packets import RRCHubPacketsMixin
from meshchatx.src.backend.rrc.hub_rooms import RRCHubRoomsMixin
from meshchatx.src.backend.rrc.hub_send import RRCHubSendMixin
from meshchatx.src.backend.rrc.hub_wire import (
    MAX_WIRE_ID_BYTES,
    RRCHubWireMixin,
)
from meshchatx.src.backend.rrc.hub_wire import (
    MAX_WIRE_ROOM_BYTES as MAX_WIRE_ROOM_BYTES,
)
from meshchatx.src.backend.rrc.server import _LoopbackEndpoint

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
# Chat bodies are small text; the default advertised limit is 350 bytes.
# 256 KiB is generous headroom while keeping per-room memory bounded.
MAX_WIRE_BODY_BYTES = 256 * 1024
# Notices carry room lists and MOTD text; matches the chunk total cap.
MAX_WIRE_NOTICE_BYTES = 512 * 1024
# Nicks are display strings; the negotiated max is clamped to 1024.
MAX_WIRE_NICK_BYTES = 1024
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


class RRCHub(
    RRCHubLinkMixin,
    RRCHubSendMixin,
    RRCHubRoomsMixin,
    RRCHubWireMixin,
    RRCHubHistoryMixin,
    RRCHubPacketsMixin,
):
    """A single RRC hub connection and its associated rooms and history."""

    STATUS_DISCONNECTED = 0
    STATUS_CONNECTING = 1
    STATUS_CONNECTED = 2
    STATUS_FAILED = 3

    CLEAN_HISTORY_INTERVAL = 5
    SYS_NOTICE_TIMEOUT = 600
    HISTORY_FILE_MAX_BYTES = 8 * 1024 * 1024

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
        already_recorded = False
        with self._lock:
            entry = self._pending_delivery.pop(mid, None)
            if entry is not None:
                msg = entry[0]
                msg.delivery = "sent"
                # A fast echo can land before _record_message assigned a
                # sequence number. In that case the record path notifies
                # and persists once with delivery == sent, so doing it here
                # would emit a seq=None update and write the row twice.
                already_recorded = msg.seq is not None
        if msg is not None and already_recorded:
            self.manager._notify_messages(self, msg)
            self._persist_delivery(msg)
        return msg is not None

    def _confirm_pending_delivery_by_content(self, kind, room, text, mid_b=None):
        """Confirm an in-flight own send when a hub echo lost its message id.

        Some hubs strip or rewrite the id field on fanout, so the echo can
        no longer match the pending row by id. Matching on kind, room, and
        text confirms the oldest identical in-flight send. When nothing
        matching is pending locally (the message came from another client
        using the same identity) the caller records it normally.
        """
        msg = None
        already_recorded = False
        with self._lock:
            for pending_mid, (pending_msg, _ts) in list(self._pending_delivery.items()):
                if (
                    pending_msg.kind == kind
                    and pending_msg.room == room
                    and pending_msg.text == text
                ):
                    self._pending_delivery.pop(pending_mid, None)
                    pending_msg.delivery = "sent"
                    if mid_b is not None:
                        self._mark_envelope_seen(mid_b, room)
                    already_recorded = pending_msg.seq is not None
                    msg = pending_msg
                    break
        if msg is not None and already_recorded:
            self.manager._notify_messages(self, msg)
            self._persist_delivery(msg)
        return msg is not None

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

    def get_messages(self, room):
        with self._lock:
            return list(self.messages.get(room, []))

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

    def _current_rtt_ms(self):
        """Best available link RTT in ms, from link setup timing."""
        link = self.link
        if link is None or isinstance(link, _LoopbackEndpoint):
            return None
        rtt = getattr(link, "rtt", None)
        if isinstance(rtt, (int, float)) and rtt > 0:
            return int(rtt * 1000)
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

    def members_dict(self, room):
        """Return serialized members for a room."""
        r = proto.normalize_room(room)
        out = [
            {"hash": h.hex(), "name": self.display_name_for(h)}
            for h in self.get_members(r)
        ]
        out.sort(key=lambda m: m["name"].lower())
        return out
