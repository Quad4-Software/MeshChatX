# SPDX-License-Identifier: 0BSD

from meshchatx.src.backend import constants
from meshchatx.src.backend.rrc import protocol as proto

SERVER_DIR_NAME = "rrc_server"
MESSAGE_LOG_CAP = 5000
EVENT_LOG_CAP = 200
RATE_EVENT_MIN_INTERVAL_S = 30.0
FORCED_ANNOUNCE_MIN_INTERVAL_S = constants.FORCED_ANNOUNCE_MIN_INTERVAL_SECONDS
DEFAULT_MAX_SESSIONS = 512
# Links that never complete HELLO are reaped after this window.
PRE_WELCOME_TIMEOUT_S = 90.0
DEFAULT_MAX_SESSIONS_PER_PEER = 3
MIN_SESSIONS_PER_PEER = 2
STORE_FILENAME = "hubs"
HUB_CONFIG_FILENAME = "hub.toml"
ROOMS_FILENAME = "rooms.toml"
HUB_CONFIG_VERSION = 3
DEFAULT_ANNOUNCE_INTERVAL_SECONDS = constants.DEFAULT_ANNOUNCE_INTERVAL_SECONDS
LEGACY_DEFAULT_ANNOUNCE_INTERVAL_SECONDS = (
    constants.LEGACY_DEFAULT_ANNOUNCE_INTERVAL_SECONDS
)

# Announce interval that was the default when each config version was
# written. Entries with no config_version predate versioning and shipped
# the 900 default.
_ANNOUNCE_DEFAULT_BY_CONFIG_VERSION = {
    2: 3600,
}
MIN_ANNOUNCE_INTERVAL_SECONDS = constants.MIN_ANNOUNCE_INTERVAL_SECONDS
MAX_ANNOUNCE_INTERVAL_SECONDS = constants.MAX_ANNOUNCE_INTERVAL_SECONDS

# Bounds for the per-client message rate a hub advertises in WELCOME and
# enforces on inbound chat envelopes.
MIN_RATE_LIMIT_MSGS_PER_MINUTE = 1
MAX_RATE_LIMIT_MSGS_PER_MINUTE = 10000
DEFAULT_PING_RATE_PER_MINUTE = 60
MAX_PING_BODY_BYTES = 256
DEFAULT_MAX_REGISTERED_ROOMS = 256
DEFAULT_MAX_REGISTERED_ROOMS_PER_FOUNDER = 16
DEFAULT_MAX_LIST_ROOMS = 256
MAX_LIST_NOTICE_BYTES = 64 * 1024


def normalize_announce_interval_seconds(
    value,
    default=DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
):
    """Clamp announce interval to a supported range, or 0 to disable periodic announces."""
    if value is None:
        return int(default)
    try:
        seconds = int(value)
    except (TypeError, ValueError):
        return int(default)
    if seconds <= 0:
        return 0
    return max(
        MIN_ANNOUNCE_INTERVAL_SECONDS,
        min(MAX_ANNOUNCE_INTERVAL_SECONDS, seconds),
    )


def normalize_rate_limit_msgs_per_minute(
    value,
    default=proto.DEFAULT_RATE_PER_MINUTE,
):
    """Clamp the per-client message rate the hub advertises and enforces."""
    if value is None:
        return int(default)
    try:
        per_min = int(value)
    except (TypeError, ValueError):
        return int(default)
    return max(
        MIN_RATE_LIMIT_MSGS_PER_MINUTE,
        min(MAX_RATE_LIMIT_MSGS_PER_MINUTE, per_min),
    )


def _persisted_hub_interval(entry):
    """Return the announce interval stored in a hub entry, or None when absent.

    A stored value equal to the default that was in effect when the
    entry was written migrates to the current default, so existing hubs
    inherit the slower cadence. Any other value is an explicit choice
    and is kept as-is.
    """
    value = entry.get("announce_interval_seconds")
    try:
        version = int(entry.get("config_version") or 0)
    except (TypeError, ValueError):
        version = 0
    if version >= HUB_CONFIG_VERSION:
        return value
    default_at_write = _ANNOUNCE_DEFAULT_BY_CONFIG_VERSION.get(
        version,
        LEGACY_DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
    )
    if value == default_at_write:
        return DEFAULT_ANNOUNCE_INTERVAL_SECONDS
    return value
