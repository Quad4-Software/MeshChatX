# SPDX-License-Identifier: 0BSD

import asyncio
import json
from unittest.mock import AsyncMock, MagicMock, patch

import LXMF
import pytest
import RNS
from aiohttp import web

from meshchatx.meshchat import ReticulumMeshChat
from meshchatx.src.backend.auto_propagation_manager import AutoPropagationManager
from meshchatx.src.backend.http.routes.lxmf_propagation import (
    register_lxmf_propagation_routes,
)
from meshchatx.src.backend.meshchat_propagation import (
    ReticulumMeshChatPropagationMixin,
)
from meshchatx.src.backend.reticulum_pathfinding import OutboundPathOutcome

_APP_DATA_ENABLED = b"\x94\x00\x00\x01\x00"
_APP_DATA_DISABLED = b"\x94\x00\x00\x00\x00"


class _FakePropagationRouter:
    """Mimics upstream LXMRouter propagation registration behaviour."""

    def __init__(self):
        self.propagation_node = False
        self.propagation_destination = None
        self.control_destination = None
        self.enable_calls = 0
        self.disable_calls = 0

    def enable_propagation(self):
        self.enable_calls += 1
        # Upstream LXMF registers the control destination unconditionally and
        # RNS.Transport raises KeyError when it is already registered.
        if self.control_destination is not None:
            raise KeyError("Attempt to register an already registered destination.")
        self.control_destination = object()
        self.propagation_destination = object()
        self.propagation_node = True

    def disable_propagation(self):
        self.disable_calls += 1
        self.propagation_node = False
        self.propagation_destination = None
        # Upstream LXMF never deregisters control_destination here.


def _make_mixin_app(router):
    app = ReticulumMeshChatPropagationMixin()
    ctx = MagicMock()
    ctx.message_router = router
    ctx.identity_hash = "test_identity"
    app.current_context = ctx
    return app


@pytest.fixture
def patched_deregister():
    with patch.object(
        RNS.Transport,
        "deregister_destination",
        create=True,
    ) as mock:
        yield mock


def test_restart_deregisters_stale_control_destination(patched_deregister):
    router = _FakePropagationRouter()
    app = _make_mixin_app(router)

    assert app.enable_local_propagation_node(True) is True
    assert router.enable_calls == 1
    first_control = router.control_destination
    assert first_control is not None

    # Upstream disable never clears control_destination. The restart must
    # deregister it first or the second enable_propagation raises KeyError.
    assert app.restart_local_propagation_node() is True
    assert router.enable_calls == 2
    assert router.propagation_node is True
    patched_deregister.assert_called()
    assert router.control_destination is not first_control


def test_enable_is_idempotent_when_already_running(patched_deregister):
    router = _FakePropagationRouter()
    app = _make_mixin_app(router)

    assert app.enable_local_propagation_node(True) is True
    assert app.enable_local_propagation_node(True) is True
    # Second enable without force must not re-run enable_propagation, so
    # settings re-saves never re-index the messagestore or crash.
    assert router.enable_calls == 1

    # Forced restart does re-enable.
    assert app.enable_local_propagation_node(True, force=True) is True
    assert router.enable_calls == 2


def test_disable_without_propagation_destination_does_not_crash(patched_deregister):
    router = _FakePropagationRouter()
    router.propagation_node = True
    router.propagation_destination = None
    app = _make_mixin_app(router)

    assert app.enable_local_propagation_node(False) is True
    assert router.disable_calls == 0
    assert router.propagation_node is False


def test_enable_returns_false_without_router():
    app = ReticulumMeshChatPropagationMixin()
    ctx = MagicMock()
    ctx.message_router = None
    app.current_context = ctx
    assert app.enable_local_propagation_node(True) is False
    assert app.restart_local_propagation_node() is False


@pytest.mark.asyncio
async def test_restart_route_returns_500_when_restart_fails():
    app = MagicMock()
    app.restart_local_propagation_node = MagicMock(return_value=False)
    routes = web.RouteTableDef()
    register_lxmf_propagation_routes(routes, app)

    route = next(
        r for r in list(routes) if r.path == "/api/v1/lxmf/propagation-node/restart"
    )
    response = await route.handler(MagicMock())
    assert response.status == 500
    data = json.loads(response.body)
    assert "restart" in data["error"].lower() or "restart" in json.dumps(data).lower()


@pytest.mark.asyncio
async def test_restart_route_success_when_restart_returns_true():
    app = MagicMock()
    app.restart_local_propagation_node = MagicMock(return_value=True)
    app.get_local_propagation_node_stats = MagicMock(return_value={"is_running": True})
    routes = web.RouteTableDef()
    register_lxmf_propagation_routes(routes, app)

    route = next(
        r for r in list(routes) if r.path == "/api/v1/lxmf/propagation-node/restart"
    )
    response = await route.handler(MagicMock())
    assert response.status == 200


def _make_auto_manager():
    app = MagicMock()
    context = MagicMock()
    config = MagicMock()
    database = MagicMock()
    context.config = config
    context.database = database
    context.identity_hash = "test_identity"
    context.running = True
    manager = AutoPropagationManager(app, context)
    return manager, app, context, config, database


def test_collect_candidates_includes_pending_announces():
    manager, _app, context, _config, database = _make_auto_manager()
    database.announces.get_announces.return_value = []
    dest_hex = "ab" * 16
    pending_row = {
        "destination_hash": dest_hex,
        "aspect": "lxmf.propagation",
        "app_data": _APP_DATA_ENABLED,
    }
    context.announce_manager.get_pending_announces.return_value = [pending_row]

    best_by_hex, announced = manager._collect_candidates()
    assert dest_hex in best_by_hex
    assert dest_hex in announced
    context.announce_manager.get_pending_announces.assert_called_once_with(
        aspect="lxmf.propagation",
    )


def test_collect_candidates_ignores_disabled_pending_announces():
    manager, _app, context, _config, database = _make_auto_manager()
    database.announces.get_announces.return_value = []
    dest_hex = "cd" * 16
    context.announce_manager.get_pending_announces.return_value = [
        {
            "destination_hash": dest_hex,
            "aspect": "lxmf.propagation",
            "app_data": _APP_DATA_DISABLED,
        },
    ]

    best_by_hex, _announced = manager._collect_candidates()
    assert dest_hex not in best_by_hex


def test_collect_candidates_tolerates_magicmock_pending():
    # MagicMock contexts must never break candidate collection: a non-list
    # return value is ignored entirely.
    manager, _app, context, _config, database = _make_auto_manager()
    database.announces.get_announces.return_value = []
    context.announce_manager.get_pending_announces.return_value = MagicMock()
    best_by_hex, _announced = manager._collect_candidates()
    assert best_by_hex == {}


def test_notify_propagation_announce_triggers_when_auto_select_on():
    manager, _app, _context, config, _db = _make_auto_manager()
    config.lxmf_preferred_propagation_node_auto_select.get.return_value = True
    config.lxmf_preferred_propagation_node_destination_hash.get.return_value = None
    manager.trigger_check = MagicMock()

    manager.notify_propagation_announce(_APP_DATA_ENABLED)
    manager.trigger_check.assert_called_once_with(delay_seconds=2.0)

    # A second announce inside the debounce window does not retrigger.
    manager.notify_propagation_announce(_APP_DATA_ENABLED)
    assert manager.trigger_check.call_count == 1


def test_notify_propagation_announce_skipped_when_not_eligible():
    manager, _app, _context, config, _db = _make_auto_manager()
    manager.trigger_check = MagicMock()

    # Auto-select off.
    config.lxmf_preferred_propagation_node_auto_select.get.return_value = False
    config.lxmf_preferred_propagation_node_destination_hash.get.return_value = None
    manager.notify_propagation_announce(_APP_DATA_ENABLED)
    manager.trigger_check.assert_not_called()

    # Preferred node already pinned.
    config.lxmf_preferred_propagation_node_auto_select.get.return_value = True
    config.lxmf_preferred_propagation_node_destination_hash.get.return_value = "ab" * 16
    manager.notify_propagation_announce(_APP_DATA_ENABLED)
    manager.trigger_check.assert_not_called()

    # Announce for a disabled node.
    config.lxmf_preferred_propagation_node_destination_hash.get.return_value = None
    manager.notify_propagation_announce(_APP_DATA_DISABLED)
    manager.trigger_check.assert_not_called()


@pytest.mark.asyncio
async def test_trigger_check_wakes_run_loop_promptly():
    manager, _app, _context, config, _db = _make_auto_manager()
    config.lxmf_preferred_propagation_node_auto_select.get.return_value = True
    manager.check_and_update_propagation_node = AsyncMock()

    task = asyncio.create_task(manager._run())
    try:
        # Wait until the loop captured its event, then wake it explicitly.
        for _ in range(100):
            if manager._wake_event is not None:
                break
            await asyncio.sleep(0.01)
        assert manager._wake_event is not None

        manager.trigger_check()
        for _ in range(200):
            if manager.check_and_update_propagation_node.await_count >= 1:
                break
            await asyncio.sleep(0.01)
        # The first check happens promptly, not after 10s startup + 300s.
        assert manager.check_and_update_propagation_node.await_count >= 1
    finally:
        manager.stop()
        await asyncio.wait_for(task, timeout=5)


@pytest.mark.asyncio
async def test_stop_exits_run_loop_without_waiting():
    manager, _app, _context, config, _db = _make_auto_manager()
    config.lxmf_preferred_propagation_node_auto_select.get.return_value = False
    manager.check_and_update_propagation_node = AsyncMock()

    task = asyncio.create_task(manager._run())
    for _ in range(100):
        if manager._wake_event is not None:
            break
        await asyncio.sleep(0.01)
    manager.stop()
    # stop() must wake the loop, so the task finishes well under 300s.
    await asyncio.wait_for(task, timeout=5)
    assert task.done()


# --- Fix 3: pathless send propagation fallback ---


@pytest.fixture
def mock_send_app():
    app = ReticulumMeshChat.__new__(ReticulumMeshChat)
    app.current_context = MagicMock()
    app.config = MagicMock()
    app.database = MagicMock()
    app.reticulum = MagicMock()
    app.message_router = MagicMock()
    app.get_current_icon_hash = MagicMock(return_value=None)
    app.db_upsert_lxmf_message = MagicMock()
    app.websocket_broadcast = AsyncMock()
    app._is_contact = MagicMock(return_value=False)
    app._convert_webm_opus_to_ogg = MagicMock(side_effect=lambda b: b)
    app.handle_lxmf_message_progress = AsyncMock()
    app._is_self_lxmf_destination = MagicMock(return_value=False)

    ctx = app.current_context
    ctx.message_router = app.message_router
    ctx.database = app.database
    ctx.config = app.config
    ctx.local_lxmf_destination = MagicMock()
    ctx.local_lxmf_destination.hexhash = "local_hash"
    ctx.forwarding_manager = None
    return app


def _mock_outbound_msg():
    mock_msg = MagicMock()
    mock_msg.hash = b"\x01" * 16
    mock_msg.fields = {}
    mock_msg.incoming = False
    return mock_msg


def _patch_message_construction(mock_msg):
    return (
        patch("meshchatx.meshchat.LXMF.LXMessage", return_value=mock_msg),
        patch(
            "meshchatx.meshchat.convert_lxmf_message_to_dict",
            return_value={"hash": "01" * 16, "state": "sent"},
        ),
    )


def _setup_pathless_peer_with_propagation(mock_send_app, prop_path_available):
    ident = RNS.Identity()
    prop_bytes = b"\x09" * 16
    mock_send_app.recall_identity = MagicMock(return_value=ident)
    mock_send_app.message_router.get_outbound_propagation_node.return_value = prop_bytes
    # Real bytes mean the local-node isinstance check falls through to the
    # transport path wait for the propagation node hash.
    mock_send_app.message_router.propagation_destination.hash = b"\x07" * 16

    def _path_side_effect(dest):
        if bytes(dest) == prop_bytes:
            return OutboundPathOutcome(prop_path_available, "reused_valid_path", False)
        return OutboundPathOutcome(False, "new_path_requested", True)

    mock_send_app._await_transport_path = AsyncMock(side_effect=_path_side_effect)
    return ident, prop_bytes


@pytest.mark.asyncio
async def test_pathless_direct_send_falls_back_to_propagation(mock_send_app):
    ident, _prop_bytes = _setup_pathless_peer_with_propagation(
        mock_send_app,
        prop_path_available=True,
    )
    mock_send_app.config.auto_send_failed_messages_to_propagation_node.get.return_value = True
    mock_msg = _mock_outbound_msg()
    lxmessage_patch, convert_patch = _patch_message_construction(mock_msg)
    real_propagated = LXMF.LXMessage.PROPAGATED
    real_direct = LXMF.LXMessage.DIRECT
    real_opportunistic = LXMF.LXMessage.OPPORTUNISTIC
    with lxmessage_patch as mock_lxmessage_class, convert_patch:
        # Inside the patch context LXMF.LXMessage IS the mock, so the real
        # constants must come from outside it.
        mock_lxmessage_class.PROPAGATED = real_propagated
        mock_lxmessage_class.DIRECT = real_direct
        mock_lxmessage_class.OPPORTUNISTIC = real_opportunistic
        result = await mock_send_app.send_message(
            destination_hash=ident.hash.hex(),
            content="hi",
            delivery_method="direct",
        )
    assert result is mock_msg
    mock_send_app.message_router.handle_outbound.assert_called_once_with(mock_msg)
    _, kwargs = mock_lxmessage_class.call_args
    assert kwargs["desired_method"] == LXMF.LXMessage.PROPAGATED


@pytest.mark.asyncio
async def test_pathless_send_no_fallback_when_config_disabled(mock_send_app):
    ident, _prop_bytes = _setup_pathless_peer_with_propagation(
        mock_send_app,
        prop_path_available=True,
    )
    mock_send_app.config.auto_send_failed_messages_to_propagation_node.get.return_value = False
    mock_msg = _mock_outbound_msg()
    lxmessage_patch, convert_patch = _patch_message_construction(mock_msg)
    with lxmessage_patch, convert_patch:
        with pytest.raises(TimeoutError, match="No path to destination"):
            await mock_send_app.send_message(
                destination_hash=ident.hash.hex(),
                content="hi",
                delivery_method="direct",
            )
    mock_send_app.message_router.handle_outbound.assert_not_called()


@pytest.mark.asyncio
async def test_pathless_send_no_fallback_when_propagation_node_pathless(
    mock_send_app,
):
    ident, _prop_bytes = _setup_pathless_peer_with_propagation(
        mock_send_app,
        prop_path_available=False,
    )
    mock_send_app.config.auto_send_failed_messages_to_propagation_node.get.return_value = True
    mock_msg = _mock_outbound_msg()
    lxmessage_patch, convert_patch = _patch_message_construction(mock_msg)
    with lxmessage_patch, convert_patch:
        with pytest.raises(TimeoutError, match="No path to destination"):
            await mock_send_app.send_message(
                destination_hash=ident.hash.hex(),
                content="hi",
                delivery_method="direct",
            )
    mock_send_app.message_router.handle_outbound.assert_not_called()


@pytest.mark.asyncio
async def test_pathless_telemetry_send_never_falls_back(mock_send_app):
    ident, _prop_bytes = _setup_pathless_peer_with_propagation(
        mock_send_app,
        prop_path_available=True,
    )
    mock_send_app.config.auto_send_failed_messages_to_propagation_node.get.return_value = True
    mock_msg = _mock_outbound_msg()
    lxmessage_patch, convert_patch = _patch_message_construction(mock_msg)
    with lxmessage_patch, convert_patch:
        with pytest.raises(TimeoutError, match="No path to destination"):
            await mock_send_app.send_message(
                destination_hash=ident.hash.hex(),
                content="",
                delivery_method="opportunistic",
                telemetry_data=b"\x82\xa4time\xcb\x00\x00\x00\x00\x00\x00\x00\x00",
            )
    mock_send_app.message_router.handle_outbound.assert_not_called()
