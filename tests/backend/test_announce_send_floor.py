# SPDX-License-Identifier: 0BSD

"""Send-edge announce throttles for manual and service-triggered announces."""

import os
import time
import types
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from lxmfy._announcing import FORCED_ANNOUNCE_MIN_INTERVAL_SECONDS, AnnounceMixin

from meshchatx.meshchat import ReticulumMeshChat
from meshchatx.src.backend.constants import (
    ANNOUNCE_SEND_MIN_INTERVAL_SECONDS,
    MANUAL_ANNOUNCE_MIN_INTERVAL_SECONDS,
)
from meshchatx.src.backend.rrc.server import (
    FORCED_ANNOUNCE_MIN_INTERVAL_S,
    RRCHubServer,
)


class ConfigField:
    def __init__(self, value=None):
        self.value = value

    def get(self):
        return self.value

    def set(self, value):
        self.value = value


def _announce_test_app():
    app = types.SimpleNamespace(demo_mode=False)
    ctx = types.SimpleNamespace(
        identity_hash="identity-1",
        running=True,
        local_lxmf_destination=types.SimpleNamespace(
            hash=b"\x11" * 16,
            display_name=None,
        ),
        message_router=MagicMock(),
    )
    ctx.config = types.SimpleNamespace(
        last_announced_at=ConfigField(None),
        display_name=ConfigField("peer"),
        lxmf_local_propagation_node_enabled=ConfigField(False),
        telephone_announce_enabled=ConfigField(False),
    )
    app.current_context = ctx
    app.send_announced_to_websocket_clients = AsyncMock()
    app.announce = types.MethodType(ReticulumMeshChat.announce, app)
    return app, ctx


@pytest.mark.asyncio
async def test_primary_announce_has_send_edge_floor():
    app, ctx = _announce_test_app()

    assert await app.announce() is True
    assert await app.announce() is False
    assert ctx.message_router.announce.call_count == 1

    ctx.config.last_announced_at.set(
        int(time.time() - ANNOUNCE_SEND_MIN_INTERVAL_SECONDS - 1),
    )
    assert await app.announce() is True
    assert ctx.message_router.announce.call_count == 2


@pytest.mark.asyncio
async def test_forced_manual_announce_has_shorter_nonzero_floor():
    app, ctx = _announce_test_app()

    ctx.config.last_announced_at.set(
        int(time.time() - MANUAL_ANNOUNCE_MIN_INTERVAL_SECONDS - 1),
    )
    assert await app.announce(force=True) is True
    assert await app.announce(force=True) is False
    assert ctx.message_router.announce.call_count == 1


def test_config_change_announces_coalesce_trailing_repeats(monkeypatch):
    monkeypatch.setattr(
        "meshchatx.meshchat.ANNOUNCE_SEND_MIN_INTERVAL_SECONDS",
        30.0,
    )
    app = object.__new__(ReticulumMeshChat)
    ctx = types.SimpleNamespace(
        identity_hash="identity-1",
        running=True,
        local_lxmf_destination=types.SimpleNamespace(
            hash=b"\x22" * 16,
            display_name=None,
        ),
        message_router=MagicMock(),
    )
    ctx.config = types.SimpleNamespace(
        last_announced_at=ConfigField(None),
        display_name=ConfigField("peer"),
    )
    app.current_context = ctx

    app._queue_config_change_announce(ctx, "lxmf_delivery")
    app._queue_config_change_announce(ctx, "lxmf_delivery")
    app._queue_config_change_announce(ctx, "lxmf_delivery")

    assert ctx.message_router.announce.call_count == 1
    pending = app._config_change_announce_pending
    assert len(pending) == 1

    key = next(iter(pending))
    app._flush_config_change_announce(key)
    assert ctx.message_router.announce.call_count == 2

    for timer in list(app._config_change_announce_timers.values()):
        timer.cancel()


def test_rrc_forced_announce_floor_allows_first_then_throttles():
    server = RRCHubServer(
        MagicMock(),
        types.SimpleNamespace(hash=b"\x33" * 16),
        name="Hub",
    )
    server.destination = MagicMock()

    assert server.announce_now() is True
    assert server.announce_now() is False
    assert server.destination.announce.call_count == 1

    server._last_announce_sent_at -= FORCED_ANNOUNCE_MIN_INTERVAL_S + 1
    assert server.announce_now() is True
    assert server.destination.announce.call_count == 2


def _bot_for_announce_test(config_path):
    bot = object.__new__(AnnounceMixin)
    bot.config = types.SimpleNamespace(
        test_mode=False,
        name="bot",
        announce_display_name_file=None,
    )
    bot.config_path = str(config_path)
    bot.local = MagicMock()
    bot.local.hash = b"\x44" * 16
    bot.logger = MagicMock()
    bot.announce_enabled = True
    bot.announce_time = 3600
    return bot


def test_bot_forced_announce_floor_allows_first_then_throttles(tmp_path):
    bot = _bot_for_announce_test(tmp_path)
    bot.announce_now(force=True)
    bot.announce_now(force=True)
    assert bot.local.announce.call_count == 1

    # A restarted bot has no in-memory timestamp, but the throttle-file mtime
    # still prevents an immediate forced repeat.
    restarted = _bot_for_announce_test(tmp_path)
    restarted.announce_now(force=True)
    assert restarted.local.announce.call_count == 0

    announce_path = tmp_path / "announce"
    old = time.time() - FORCED_ANNOUNCE_MIN_INTERVAL_SECONDS - 2
    os.utime(announce_path, (old, old))
    restarted.announce_now(force=True)
    assert restarted.local.announce.call_count == 1


# --- Send-edge floor: filesync, map data, rncp listener announces ---


def test_filesync_announce_now_send_edge_floor(tmp_path):
    from meshchatx.src.backend.constants import FORCED_ANNOUNCE_MIN_INTERVAL_SECONDS
    from meshchatx.src.backend.rns_filesync_handler import RnsFilesyncHandler

    handler = RnsFilesyncHandler(MagicMock(), MagicMock(), str(tmp_path))
    handler.service = MagicMock()

    first = handler.announce_now()
    assert first["ok"] is True
    assert first["throttled"] is False
    assert handler.service.announce_now.call_count == 1

    second = handler.announce_now()
    assert second["ok"] is True
    assert second["throttled"] is True
    assert handler.service.announce_now.call_count == 1

    handler._last_announce_sent_at -= FORCED_ANNOUNCE_MIN_INTERVAL_SECONDS + 1
    third = handler.announce_now()
    assert third["throttled"] is False
    assert handler.service.announce_now.call_count == 2


def test_filesync_announce_now_not_running(tmp_path):
    from meshchatx.src.backend.rns_filesync_handler import RnsFilesyncHandler

    handler = RnsFilesyncHandler(MagicMock(), MagicMock(), str(tmp_path))
    result = handler.announce_now()
    assert result["ok"] is False


class _FloorFakeValue:
    def __init__(self, value):
        self._value = value

    def get(self):
        return self._value

    def set(self, value):
        self._value = value


class _FloorFakeConfig:
    def __init__(self):
        self.map_overlay_max_bytes = _FloorFakeValue(8 * 1024 * 1024)
        self.map_data_max_bytes = _FloorFakeValue(512 * 1024)
        self.map_data_announce_enabled = _FloorFakeValue(True)
        self.map_data_announce_interval = _FloorFakeValue(900)
        self.map_data_display_name = _FloorFakeValue("Camp maps")


class _FloorFakeIdentity:
    def __init__(self):
        self.hash = bytes.fromhex("ab" * 16)


def _make_floor_map_manager(tmp_path):
    from meshchatx.src.backend.map_data_manager import MapDataManager

    database = MagicMock()
    mgr = MapDataManager(
        _FloorFakeConfig(),
        database,
        str(tmp_path / "storage"),
        _FloorFakeIdentity(),
    )
    mgr._destination = MagicMock()
    mgr._running = True
    mgr._published_count = MagicMock(return_value=1)
    mgr._should_announce = MagicMock(return_value=True)
    mgr._ensure_destination_locked = MagicMock()
    mgr._sync_announce_timer = MagicMock()
    return mgr


def test_map_data_announce_send_edge_floor(tmp_path):
    from meshchatx.src.backend.constants import FORCED_ANNOUNCE_MIN_INTERVAL_SECONDS

    mgr = _make_floor_map_manager(tmp_path)
    dest = mgr._destination

    mgr.announce()
    assert dest.announce.call_count == 1

    mgr.announce()
    assert dest.announce.call_count == 1

    mgr._last_announce_sent_at -= FORCED_ANNOUNCE_MIN_INTERVAL_SECONDS + 1
    mgr.announce()
    assert dest.announce.call_count == 2


def test_map_data_update_settings_send_edge_floor(tmp_path):
    mgr = _make_floor_map_manager(tmp_path)
    dest = mgr._destination

    mgr.update_settings(display_name="one")
    assert dest.announce.call_count == 1

    mgr.update_settings(display_name="two")
    assert dest.announce.call_count == 1


def _patched_rncp_listener(handler, **kwargs):
    dest_obj = MagicMock()
    dest_obj.hash = b"dest_hash"
    with (
        patch(
            "meshchatx.src.backend.rncp_handler.RNS.Identity",
        ) as mock_identity_class,
        patch(
            "meshchatx.src.backend.rncp_handler.RNS.Destination",
        ) as mock_dest,
        patch("meshchatx.src.backend.rncp_handler.RNS.Reticulum") as mock_reticulum,
        patch("os.path.isfile", return_value=True),
    ):
        mock_reticulum.identitypath = "/tmp/rns/identities"
        mock_identity_class.from_file.return_value = MagicMock()
        mock_dest.return_value = dest_obj
        handler.setup_receive_destination(**kwargs)
    return dest_obj


def test_rncp_listener_announce_send_edge_floor(tmp_path):
    from meshchatx.src.backend.constants import FORCED_ANNOUNCE_MIN_INTERVAL_SECONDS
    from meshchatx.src.backend.rncp_handler import RNCPHandler

    handler = RNCPHandler(MagicMock(), MagicMock(), str(tmp_path))

    dest_obj = _patched_rncp_listener(handler)
    assert dest_obj.announce.call_count == 1

    # A rapid restart inside the floor window skips the redundant announce.
    dest_obj = _patched_rncp_listener(handler)
    assert dest_obj.announce.call_count == 0

    handler._last_announce_sent_at -= FORCED_ANNOUNCE_MIN_INTERVAL_SECONDS + 1
    dest_obj = _patched_rncp_listener(handler)
    assert dest_obj.announce.call_count == 1


def test_rncp_listener_announce_disabled(tmp_path):
    from meshchatx.src.backend.rncp_handler import RNCPHandler

    handler = RNCPHandler(MagicMock(), MagicMock(), str(tmp_path))
    dest_obj = _patched_rncp_listener(handler, announce=False)
    assert dest_obj.announce.call_count == 0


def test_rncp_allowed_hashes_validation(tmp_path):
    from meshchatx.src.backend.rncp_handler import RNCPHandler

    handler = RNCPHandler(MagicMock(), MagicMock(), str(tmp_path))

    def try_setup(hashes):
        with (
            patch("meshchatx.src.backend.rncp_handler.RNS.Identity"),
            patch("meshchatx.src.backend.rncp_handler.RNS.Destination"),
            patch("meshchatx.src.backend.rncp_handler.RNS.Reticulum") as mock_ret,
            patch("os.path.isfile", return_value=True),
        ):
            mock_ret.identitypath = "/tmp/rns/identities"
            return handler.setup_receive_destination(allowed_hashes=hashes)

    with pytest.raises(ValueError, match="Invalid allowed identity hash"):
        try_setup(["not-hex-at-all"])
    with pytest.raises(ValueError, match="Invalid allowed identity hash"):
        try_setup([""])
    with pytest.raises(ValueError, match="Invalid allowed identity hash"):
        try_setup([b""])

    # Valid hex strings and non-empty bytes still pass through unchanged.
    result = try_setup(["abcd"])
    assert result is not None
