# SPDX-License-Identifier: 0BSD

import contextlib
import time

import RNS

from meshchatx.src.backend.rrc import protocol as proto


class _LoopbackEndpoint:
    """In-process link bridging a local client hub to a hosted hub server.

    Reticulum does not loop packets back to destinations hosted within the same
    instance, so connecting to a locally hosted hub goes through this direct
    bridge instead of the mesh. It exposes just enough of the
    RNS.Link surface for both sides to treat it like a link.
    """

    def __init__(self, client_hub, server):
        self.status = RNS.Link.ACTIVE
        self._client = client_hub
        self._server = server
        self._closed = False

    def get_remote_identity(self):
        return self._client.manager.identity

    def from_client(self, payload):
        if not self._closed:
            self._server._on_packet(self, payload)

    def from_server(self, payload):
        if not self._closed:
            self._client._on_packet(payload)

    def teardown(self):
        if self._closed:
            return
        self._closed = True
        self.status = RNS.Link.CLOSED
        with contextlib.suppress(Exception):
            self._server._detach_loopback(self)
        with contextlib.suppress(Exception):
            self._client._on_closed(self)


class _Session:
    """Per-link client session state."""

    def __init__(self):
        self.welcomed = False
        self.peer = None
        self.created = time.monotonic()
        self.nick = None
        self.rooms = set()
        self.tokens = float(proto.DEFAULT_RATE_PER_MINUTE)
        self.last_refill = time.monotonic()
        # Lazily filled from the hosting hub control rate on first use so
        # tests and per-hub overrides take effect.
        self.ctrl_tokens = None
        self.ctrl_last_refill = time.monotonic()
        self.last_rate_event_ts = 0.0
