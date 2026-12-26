# SPDX-License-Identifier: 0BSD

"""Reticulum Relay Chat hub hosting.

Provides RRCHubServer, a self-contained RRC hub that listens on a
Reticulum destination and relays messages between connected clients, and
RRCServerManager, which lets a node host several independent hubs and
manage their public rooms. The wire behaviour mirrors the reference rrcd hub so
standard RRC clients (including the MeshChatX client) can connect.
"""

import threading
from collections import deque

import RNS as RNS

from meshchatx.src.backend.rrc import protocol as proto
from meshchatx.src.backend.rrc.hub_commands import HubCommandHandler
from meshchatx.src.backend.rrc.hub_policy import HubPolicy
from meshchatx.src.backend.rrc.room_registry import RoomRegistry
from meshchatx.src.backend.rrc.server_admin import RRCHubServerAdminMixin
from meshchatx.src.backend.rrc.server_config import (
    _ANNOUNCE_DEFAULT_BY_CONFIG_VERSION as _ANNOUNCE_DEFAULT_BY_CONFIG_VERSION,
)
from meshchatx.src.backend.rrc.server_config import (
    DEFAULT_ANNOUNCE_INTERVAL_SECONDS as DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
)
from meshchatx.src.backend.rrc.server_config import (
    DEFAULT_MAX_LIST_ROOMS as DEFAULT_MAX_LIST_ROOMS,
)
from meshchatx.src.backend.rrc.server_config import (
    DEFAULT_MAX_REGISTERED_ROOMS as DEFAULT_MAX_REGISTERED_ROOMS,
)
from meshchatx.src.backend.rrc.server_config import (
    DEFAULT_MAX_REGISTERED_ROOMS_PER_FOUNDER as DEFAULT_MAX_REGISTERED_ROOMS_PER_FOUNDER,
)
from meshchatx.src.backend.rrc.server_config import (
    DEFAULT_MAX_SESSIONS as DEFAULT_MAX_SESSIONS,
)
from meshchatx.src.backend.rrc.server_config import (
    DEFAULT_MAX_SESSIONS_PER_PEER as DEFAULT_MAX_SESSIONS_PER_PEER,
)
from meshchatx.src.backend.rrc.server_config import (
    DEFAULT_PING_RATE_PER_MINUTE as DEFAULT_PING_RATE_PER_MINUTE,
)
from meshchatx.src.backend.rrc.server_config import EVENT_LOG_CAP as EVENT_LOG_CAP
from meshchatx.src.backend.rrc.server_config import (
    FORCED_ANNOUNCE_MIN_INTERVAL_S as FORCED_ANNOUNCE_MIN_INTERVAL_S,
)
from meshchatx.src.backend.rrc.server_config import (
    HUB_CONFIG_FILENAME as HUB_CONFIG_FILENAME,
)
from meshchatx.src.backend.rrc.server_config import (
    HUB_CONFIG_VERSION as HUB_CONFIG_VERSION,
)
from meshchatx.src.backend.rrc.server_config import (
    LEGACY_DEFAULT_ANNOUNCE_INTERVAL_SECONDS as LEGACY_DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
)
from meshchatx.src.backend.rrc.server_config import (
    MAX_ANNOUNCE_INTERVAL_SECONDS as MAX_ANNOUNCE_INTERVAL_SECONDS,
)
from meshchatx.src.backend.rrc.server_config import (
    MAX_LIST_NOTICE_BYTES as MAX_LIST_NOTICE_BYTES,
)
from meshchatx.src.backend.rrc.server_config import (
    MAX_PING_BODY_BYTES as MAX_PING_BODY_BYTES,
)
from meshchatx.src.backend.rrc.server_config import (
    MAX_RATE_LIMIT_MSGS_PER_MINUTE as MAX_RATE_LIMIT_MSGS_PER_MINUTE,
)
from meshchatx.src.backend.rrc.server_config import MESSAGE_LOG_CAP as MESSAGE_LOG_CAP
from meshchatx.src.backend.rrc.server_config import (
    MIN_ANNOUNCE_INTERVAL_SECONDS as MIN_ANNOUNCE_INTERVAL_SECONDS,
)
from meshchatx.src.backend.rrc.server_config import (
    MIN_RATE_LIMIT_MSGS_PER_MINUTE as MIN_RATE_LIMIT_MSGS_PER_MINUTE,
)
from meshchatx.src.backend.rrc.server_config import (
    MIN_SESSIONS_PER_PEER as MIN_SESSIONS_PER_PEER,
)
from meshchatx.src.backend.rrc.server_config import (
    PRE_WELCOME_TIMEOUT_S as PRE_WELCOME_TIMEOUT_S,
)
from meshchatx.src.backend.rrc.server_config import (
    RATE_EVENT_MIN_INTERVAL_S as RATE_EVENT_MIN_INTERVAL_S,
)
from meshchatx.src.backend.rrc.server_config import ROOMS_FILENAME as ROOMS_FILENAME
from meshchatx.src.backend.rrc.server_config import SERVER_DIR_NAME as SERVER_DIR_NAME
from meshchatx.src.backend.rrc.server_config import (
    STORE_FILENAME as STORE_FILENAME,
)
from meshchatx.src.backend.rrc.server_config import (
    _persisted_hub_interval as _persisted_hub_interval,
)
from meshchatx.src.backend.rrc.server_config import (
    normalize_announce_interval_seconds as normalize_announce_interval_seconds,
)
from meshchatx.src.backend.rrc.server_config import (
    normalize_rate_limit_msgs_per_minute as normalize_rate_limit_msgs_per_minute,
)
from meshchatx.src.backend.rrc.server_lifecycle import RRCHubServerLifecycleMixin
from meshchatx.src.backend.rrc.server_link import RRCHubServerLinkMixin
from meshchatx.src.backend.rrc.server_loopback import (
    _LoopbackEndpoint as _LoopbackEndpoint,
)
from meshchatx.src.backend.rrc.server_loopback import (
    _Session as _Session,
)
from meshchatx.src.backend.rrc.server_packets import RRCHubServerPacketsMixin
from meshchatx.src.backend.rrc.server_rooms import RRCHubServerRoomsMixin


class RRCHubServer(
    RRCHubServerLifecycleMixin,
    RRCHubServerLinkMixin,
    RRCHubServerPacketsMixin,
    RRCHubServerRoomsMixin,
    RRCHubServerAdminMixin,
):
    """A single hosted RRC hub with its own Reticulum identity and rooms."""

    def __init__(
        self,
        manager,
        identity,
        name=None,
        greeting=None,
        announce=True,
        announce_interval_seconds=DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
        rate_limit_msgs_per_minute=None,
        enabled=True,
    ):
        self.manager = manager
        self.identity = identity
        self.hub_id = identity.hash.hex()
        self.name = name or ("Hub " + identity.hash.hex()[:8])
        self.greeting = greeting
        self.announce = announce
        self.announce_interval_seconds = normalize_announce_interval_seconds(
            announce_interval_seconds,
        )
        self.enabled = enabled

        self.max_nick_bytes = proto.DEFAULT_MAX_NICK_BYTES
        self.max_room_name_bytes = proto.DEFAULT_MAX_ROOM_BYTES
        self.max_msg_body_bytes = proto.DEFAULT_MAX_MSG_BYTES
        self.max_rooms_per_session = proto.DEFAULT_MAX_ROOMS
        self.rate_limit_msgs_per_minute = normalize_rate_limit_msgs_per_minute(
            rate_limit_msgs_per_minute,
        )
        self.control_rate_per_minute = proto.DEFAULT_CONTROL_RATE_PER_MINUTE
        self.ping_rate_per_minute = DEFAULT_PING_RATE_PER_MINUTE
        self.max_ping_body_bytes = MAX_PING_BODY_BYTES
        self.max_registered_rooms = DEFAULT_MAX_REGISTERED_ROOMS
        self.max_registered_rooms_per_founder = DEFAULT_MAX_REGISTERED_ROOMS_PER_FOUNDER
        self.max_list_rooms = DEFAULT_MAX_LIST_ROOMS
        self.max_list_notice_bytes = MAX_LIST_NOTICE_BYTES
        self.max_sessions = DEFAULT_MAX_SESSIONS
        self.max_sessions_per_peer = DEFAULT_MAX_SESSIONS_PER_PEER

        self.destination = None
        self.running = False
        self._started_at = None
        self._announce_timer = None
        self._last_announce_sent_at = None

        self._lock = threading.RLock()
        self._sessions = {}
        self._room_members = {}
        self._hub_dir = None
        self.replay_log = ""
        self.policy = HubPolicy()
        self.rooms = RoomRegistry(self, None)
        self._commands = HubCommandHandler()
        self._message_log = deque(maxlen=MESSAGE_LOG_CAP)
        self._events = deque(maxlen=EVENT_LOG_CAP)
        self._stats = {
            "links_total": 0,
            "links_closed": 0,
            "messages_relayed": 0,
            "rate_limited_drops": 0,
            "control_drops": 0,
            "session_cap_drops": 0,
            "peer_cap_drops": 0,
            "banned_disconnects": 0,
            "kicks": 0,
            "bans": 0,
        }

    @property
    def dest_hash(self):
        if self.destination is not None:
            return self.destination.hash
        return None

    def _norm_room(self, room):
        r = proto.normalize_room(room)
        if len(r.encode("utf-8", errors="replace")) > self.max_room_name_bytes:
            msg = "room name too long"
            raise ValueError(msg)
        return r


# Imported after RRCHubServer so server_manager can import that class.
from meshchatx.src.backend.rrc.server_manager import (  # noqa: E402
    RRCServerManager as RRCServerManager,
)
