# SPDX-License-Identifier: 0BSD

import contextlib
import threading
import time

import RNS

from meshchatx.src.backend.rrc import protocol as proto
from meshchatx.src.backend.rrc.server_config import (
    FORCED_ANNOUNCE_MIN_INTERVAL_S,
    normalize_announce_interval_seconds,
)


class RRCHubServerLifecycleMixin:
    def _log(self, msg, level=None):
        if level is None:
            level = RNS.LOG_INFO
        RNS.log("[RRC hub " + self.name + "] " + msg, level)

    def start(self):
        with self._lock:
            if self.running:
                return
            app_name, aspects = RNS.Destination.app_and_aspects_from_name(
                proto.DEFAULT_DEST_NAME,
            )
            self.destination = RNS.Destination(
                self.identity,
                RNS.Destination.IN,
                RNS.Destination.SINGLE,
                app_name,
                *aspects,
            )
            self.destination.set_link_established_callback(self._on_link)
            self.running = True
            self._started_at = time.time()
        if self.announce:
            self.announce_now()
        self._sync_announce_timer()
        self._log("hub started at " + self.dest_hash.hex())

    def announce_now(self):
        """Announce the hub, with a short floor even for manual triggers.

        The first announce after startup is always allowed. Repeat forced or
        manual calls inside one minute collapse instead of turning a UI button
        or control hook into an announce storm. Periodic timers already use
        the much larger configured interval.
        """
        if self.destination is None:
            return False
        with self._lock:
            now = time.monotonic()
            if (
                self._last_announce_sent_at is not None
                and now - self._last_announce_sent_at < FORCED_ANNOUNCE_MIN_INTERVAL_S
            ):
                return False
            self._last_announce_sent_at = now
        with contextlib.suppress(Exception):
            self.destination.announce(
                app_data=proto.encode({"proto": "rrc", "v": 1, "hub": self.name}),
            )
        return True

    def _cancel_announce_timer(self):
        with self._lock:
            timer = self._announce_timer
            self._announce_timer = None
        if timer is not None:
            with contextlib.suppress(Exception):
                timer.cancel()

    def _sync_announce_timer(self):
        with self._lock:
            old_timer = self._announce_timer
            self._announce_timer = None
            if not self.running or not self.announce:
                timer = None
            else:
                interval = normalize_announce_interval_seconds(
                    self.announce_interval_seconds,
                    default=0,
                )
                if interval <= 0:
                    timer = None
                else:
                    timer = threading.Timer(interval, self._announce_timer_fire)
                    timer.daemon = True
                    self._announce_timer = timer
        if old_timer is not None:
            with contextlib.suppress(Exception):
                old_timer.cancel()
        if timer is not None:
            timer.start()

    def _announce_timer_fire(self):
        with self._lock:
            self._announce_timer = None
            if not self.running or not self.announce:
                return
        with contextlib.suppress(Exception):
            self.announce_now()
        self._sync_announce_timer()

    def set_announce_settings(self, announce=None, announce_interval_seconds=None):
        if announce is not None:
            self.announce = bool(announce)
        if announce_interval_seconds is not None:
            self.announce_interval_seconds = normalize_announce_interval_seconds(
                announce_interval_seconds,
            )
        self._sync_announce_timer()

    def stop(self):
        with self._lock:
            links = list(self._sessions.keys())
            self._sessions.clear()
            self._room_members.clear()
            dest = self.destination
            self.destination = None
            self.running = False
            self._started_at = None
        self._cancel_announce_timer()
        for link in links:
            with contextlib.suppress(Exception):
                link.teardown()
        if dest is not None:
            with contextlib.suppress(Exception):
                RNS.Transport.deregister_destination(dest)
