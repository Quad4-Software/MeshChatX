# SPDX-License-Identifier: 0BSD

"""Regression tests for the bot system and Reticulum tool audit fixes."""

import os
import queue
import threading
import time
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest

from meshchatx.src.backend.bot_templates import (
    EchoBotTemplate,
    NoteBotTemplate,
    ReminderBotTemplate,
    StoppableBot,
)

# --- vendored lxmfy outbound fixes ---


def _make_outbound_bot(pending=None):
    from lxmfy._outbound import OutboundMixin

    class FakeBot(OutboundMixin):
        pass

    bot = FakeBot()
    bot.config = SimpleNamespace(
        pending_sends_enabled=True,
        pending_sends_max=200,
        pending_sends_ttl=0,
        test_mode=False,
        include_tickets=True,
        direct_delivery_retries=3,
        propagation_fallback_enabled=False,
        propagation_node=None,
        autopeer_propagation=False,
        opportunistic_sending=False,
        enable_propagation_node=False,
        message_persistence_enabled=False,
    )
    bot.delivery = MagicMock()
    bot.delivery_attempts = {}
    bot.local = None
    bot.logger = MagicMock()
    bot.queue = queue.Queue()
    bot.router = MagicMock()
    bot.storage = MagicMock()
    bot.storage.get = lambda key, default=None: (
        pending if key == "pending_sends" else default
    )
    bot.storage.set = MagicMock()
    bot._delivery_lock = threading.Lock()
    return bot


def test_pending_send_announce_handler_receives_path_responses():
    from lxmfy._outbound import PendingSendAnnounceHandler

    assert PendingSendAnnounceHandler.receive_path_responses is True


def test_send_defers_before_requesting_path():
    bot = _make_outbound_bot()
    order = []

    def fake_defer(*args, **kwargs):
        order.append("defer")

    def fake_request_path(dest):
        order.append("request_path")

    bot._defer_pending_send = fake_defer
    dest_hex = "ab" * 16
    with (
        patch("lxmfy._outbound.RNS.Identity") as identity,
        patch("lxmfy._outbound.RNS.Transport") as transport,
    ):
        identity.recall.return_value = None
        transport.request_path.side_effect = fake_request_path
        result = bot.send(dest_hex, "hello")
    assert result is True
    assert order == ["defer", "request_path"]


def test_send_no_defer_still_requests_path():
    bot = _make_outbound_bot()
    bot._defer_pending_send = MagicMock()
    dest_hex = "ab" * 16
    with (
        patch("lxmfy._outbound.RNS.Identity") as identity,
        patch("lxmfy._outbound.RNS.Transport") as transport,
    ):
        identity.recall.return_value = None
        result = bot.send(dest_hex, "hello", defer=False)
    assert result is False
    bot._defer_pending_send.assert_not_called()
    transport.request_path.assert_called_once()


def test_flush_ready_pending_sends_only_flushes_recallable():
    known = "ab" * 16
    unknown = "cd" * 16
    pending = [
        {"destination": known, "content": "a", "queued_at": 1},
        {"destination": unknown, "content": "b", "queued_at": 1},
    ]
    bot = _make_outbound_bot(pending=pending)
    bot._flush_pending_sends = MagicMock()

    def fake_recall(raw):
        return MagicMock() if raw.hex() == known else None

    with (
        patch("lxmfy._outbound.RNS.Identity") as identity,
        patch("lxmfy._outbound.RNS.Transport") as transport,
    ):
        identity.recall.side_effect = fake_recall
        bot._flush_ready_pending_sends()

    bot._flush_pending_sends.assert_called_once_with(known)
    transport.request_path.assert_not_called()


def test_flush_ready_pending_sends_noop_when_empty():
    bot = _make_outbound_bot(pending=[])
    bot._flush_pending_sends = MagicMock()
    bot._flush_ready_pending_sends()
    bot._flush_pending_sends.assert_not_called()


# --- StoppableBot.run ---


def _make_run_bot():
    bot = MagicMock()
    bot.queue = queue.Queue()
    bot.config = SimpleNamespace(pending_sends_retry=300)
    return bot


def test_stoppable_bot_run_exits_on_request_stop():
    sb = StoppableBot()
    sb.bot = _make_run_bot()
    thread = threading.Thread(target=sb.run, daemon=True)
    thread.start()
    time.sleep(0.2)
    assert thread.is_alive()
    sb.request_stop()
    thread.join(timeout=3.0)
    assert not thread.is_alive()
    sb.bot.cleanup.assert_called_once()


def test_stoppable_bot_run_flushes_ready_pending_sends():
    sb = StoppableBot()
    sb.bot = _make_run_bot()
    thread = threading.Thread(target=sb.run, daemon=True)
    thread.start()
    deadline = time.time() + 3.0
    while time.time() < deadline:
        if sb.bot._flush_ready_pending_sends.called:
            break
        time.sleep(0.05)
    sb.request_stop()
    thread.join(timeout=3.0)
    sb.bot._flush_ready_pending_sends.assert_called()


def test_stoppable_bot_run_requeues_on_router_exception():
    sb = StoppableBot()
    sb.bot = _make_run_bot()
    sb.bot.router.handle_outbound.side_effect = RuntimeError("boom")
    lxm = MagicMock()
    sb.bot.queue.put(lxm)

    thread = threading.Thread(target=sb.run, daemon=True)
    thread.start()
    deadline = time.time() + 3.0
    while time.time() < deadline:
        if sb.bot._enqueue_outbound.called:
            break
        time.sleep(0.05)
    sb.request_stop()
    thread.join(timeout=3.0)
    sb.bot._enqueue_outbound.assert_called_once_with(lxm)
    # The bot stayed alive: cleanup only runs once, at shutdown.
    assert sb.bot.cleanup.call_count == 1


def test_stoppable_bot_should_stop_handles_replaced_event():
    sb = StoppableBot()
    assert sb.should_stop() is False
    sb.request_stop()
    assert sb.should_stop() is True
    sb._stop_event = None
    assert sb.should_stop() is False


# --- template hardening ---


@pytest.fixture
def template_dirs(tmp_path):
    storage = tmp_path / "storage"
    cfg = tmp_path / "config"
    rns = tmp_path / "reticulum"
    for d in (storage, cfg, rns):
        d.mkdir()
    return str(storage), str(cfg), str(rns)


def test_echo_bot_handles_none_and_invalid_utf8(template_dirs):
    storage, cfg, rns = template_dirs
    bot = EchoBotTemplate(
        name="Echo",
        storage_path=storage,
        test_mode=True,
        config_path=cfg,
        reticulum_config_dir=rns,
    )
    handler = bot.bot.message_handlers[0]

    message_none = SimpleNamespace(content=None)
    assert handler("sender", message_none) is False
    assert bot.bot.queue.empty()

    # Invalid UTF-8 decodes with replacement characters instead of crashing,
    # and the cleaned text is echoed back.
    message_bad = SimpleNamespace(content=b"\xff\xfe invalid \x80")
    assert handler("sender", message_bad) is False
    assert not bot.bot.queue.empty()

    message_empty = SimpleNamespace(content=b"   ")
    assert handler("sender", message_empty) is False


def test_reminder_bot_rejects_huge_duration(template_dirs):
    storage, cfg, rns = template_dirs
    bot = ReminderBotTemplate(
        name="Remind",
        storage_path=os.path.join(storage, "reminders.db"),
        test_mode=True,
        config_path=cfg,
        reticulum_config_dir=rns,
    )
    ctx = MagicMock()
    ctx.args = ["999999999999d", "too long"]
    bot.bot.commands["remind"].callback(ctx)
    ctx.reply.assert_called_once()
    assert "too large" in ctx.reply.call_args[0][0]


def test_reminder_bot_check_reminders_sends_due(template_dirs):
    storage, cfg, rns = template_dirs
    bot = ReminderBotTemplate(
        name="Remind",
        storage_path=os.path.join(storage, "reminders.db"),
        test_mode=True,
        config_path=cfg,
        reticulum_config_dir=rns,
    )
    bot.bot.storage.set(
        "reminders",
        [
            {
                "user": "someuser",
                "message": "hi",
                "time": time.time() - 5,
                "created": time.time() - 10,
            },
        ],
    )
    bot._check_reminders()
    assert bot.bot.storage.get("reminders", []) == []


# --- bot_process runner ---


def _run_bot_process_main(argv, runtime_opts, bot_cls):
    import sys

    import meshchatx.src.backend.bot_process as bp

    with (
        patch.object(sys, "argv", argv),
        patch.object(
            bp,
            "load_bot_lxmf_config_sidecar",
            return_value=None,
        ),
        patch.object(
            bp,
            "load_bot_runtime_sidecar",
            return_value=runtime_opts,
        ),
        patch.dict(bp.TEMPLATE_MAP, {"rrc": bot_cls}),
        patch.object(bp.signal, "signal"),
    ):
        bp.main()


def test_bot_process_preserves_icon_for_rrc(tmp_path):
    import meshchatx.src.backend.bot_process as bp  # noqa: F401

    captured = {}

    bot_instance = MagicMock()
    bot_instance.should_stop.return_value = True

    def fake_cls(**kwargs):
        captured.update(kwargs)
        return bot_instance

    icon = {"icon_name": "chat", "fg_color": "#aabbcc", "bg_color": "#112233"}
    storage = tmp_path / "storage"
    argv = [
        "bot_process",
        "--template",
        "rrc",
        "--name",
        "RRCBot",
        "--storage",
        str(storage),
        "--rrc-hub",
        "aa" * 16,
        "--parent-pid",
        "0",
    ]
    _run_bot_process_main(argv, {"icon": icon}, fake_cls)

    assert captured["icon"] == icon
    assert captured["rrc_hub"] == "aa" * 16


def test_bot_process_writes_display_name_before_construction(tmp_path):
    captured = {}

    bot_instance = MagicMock()
    bot_instance.should_stop.return_value = True

    def fake_cls(**kwargs):
        config_path = kwargs["config_path"]
        captured["display_name_existed"] = os.path.isfile(
            os.path.join(config_path, "bot_display_name.txt"),
        )
        return bot_instance

    storage = tmp_path / "storage"
    argv = [
        "bot_process",
        "--template",
        "rrc",
        "--name",
        "Named Bot",
        "--storage",
        str(storage),
        "--rrc-hub",
        "aa" * 16,
        "--parent-pid",
        "0",
    ]
    _run_bot_process_main(argv, {}, fake_cls)
    assert captured["display_name_existed"] is True


def test_bot_process_does_not_force_announce(tmp_path):
    bot_instance = MagicMock()
    bot_instance.should_stop.return_value = True

    def fake_cls(**kwargs):
        return bot_instance

    storage = tmp_path / "storage"
    argv = [
        "bot_process",
        "--template",
        "rrc",
        "--name",
        "Quiet Bot",
        "--storage",
        str(storage),
        "--rrc-hub",
        "aa" * 16,
        "--parent-pid",
        "0",
    ]
    _run_bot_process_main(argv, {}, fake_cls)
    bot_instance.bot.announce_now.assert_not_called()
    # announce_enabled must never be force-set on the bot.
    assert "announce_enabled" not in bot_instance.bot.__dict__


# --- BotHandler lifecycle ---


@pytest.fixture
def bot_handler(tmp_path):
    from meshchatx.src.backend.bot_handler import BotHandler

    identity_dir = tmp_path / "identity"
    identity_dir.mkdir()
    return BotHandler(str(identity_dir))


def test_get_status_reaps_dead_running_bot(bot_handler):
    bot_handler.bots_state.append(
        {
            "id": "b1",
            "template_id": "echo",
            "name": "Echo",
            "storage_dir": str(bot_handler.bots_dir),
            "enabled": True,
            "pid": None,
        },
    )
    proc = MagicMock()
    proc.poll.return_value = 1  # exited
    bot_handler.running_bots["b1"] = {"proc": proc, "pid": 43210}

    status = bot_handler.get_status()
    entry = next(b for b in status["bots"] if b.get("id") == "b1")
    assert entry["running"] is False
    assert "b1" not in bot_handler.running_bots


def test_get_status_reports_live_proc_running(bot_handler):
    bot_handler.bots_state.append(
        {
            "id": "b2",
            "template_id": "echo",
            "name": "Echo",
            "storage_dir": str(bot_handler.bots_dir),
            "enabled": True,
            "pid": None,
        },
    )
    proc = MagicMock()
    proc.poll.return_value = None  # alive
    bot_handler.running_bots["b2"] = {"proc": proc}

    status = bot_handler.get_status()
    entry = next(b for b in status["bots"] if b.get("id") == "b2")
    assert entry["running"] is True
    assert "b2" in bot_handler.running_bots


def test_start_bot_stops_existing_live_instance(bot_handler, monkeypatch):
    monkeypatch.setenv("MESHCHAT_BOT_RETICULUM_CONFIG_DIR", "/tmp/nonexistent-rns")
    proc = MagicMock()
    proc.poll.return_value = None  # alive
    proc.pid = 43210

    bot_id = "existing1"
    bot_handler.bots_state.append(
        {
            "id": bot_id,
            "template_id": "echo",
            "name": "Echo",
            "storage_dir": os.path.join(bot_handler.bots_dir, bot_id),
            "bot_config_dir": os.path.join(bot_handler.bots_dir, bot_id, "config"),
            "reticulum_config_dir": "/tmp/nonexistent-rns",
            "enabled": True,
            "pid": None,
        },
    )
    bot_handler.running_bots[bot_id] = {"proc": proc, "pid": 43210}

    with (
        patch("subprocess.Popen") as popen,
        patch.object(
            bot_handler,
            "stop_bot",
            wraps=bot_handler.stop_bot,
        ) as stop_spy,
    ):
        new_proc = MagicMock()
        new_proc.pid = 54321
        new_proc.poll.return_value = None
        popen.return_value = new_proc
        bot_handler.start_bot(template_id="echo", bot_id=bot_id)

    stop_spy.assert_called_once_with(bot_id)


# --- RNX hardening ---


def test_rnx_send_input_retries_partial_writes(monkeypatch):
    from meshchatx.src.backend import rnx_manager as rnx_mod

    manager = MagicMock()
    session = rnx_mod.RNXSession(
        manager,
        "s1",
        {"mode": "connect", "destination": "deadbeef"},
    )
    process = MagicMock()
    process.poll.return_value = None
    session._process = process
    session._master_fd = 99

    payload = "x" * 100
    writes = []

    def fake_write(fd, data):
        data = bytes(data)
        chunk = data[:30]
        writes.append(chunk)
        return len(chunk)

    monkeypatch.setattr(rnx_mod.os, "write", fake_write)
    session.send_input(payload)
    assert b"".join(writes) == payload.encode()
    assert len(writes) > 1


def _rn_tool_route(path, method):
    from aiohttp import web as aio_web

    from meshchatx.src.backend.http.routes.rn_tools import register_rn_tools_routes

    routes = aio_web.RouteTableDef()
    app = MagicMock()
    register_rn_tools_routes(routes, app)
    for route in routes:
        if route.path == path and route.method == method:
            return route.handler, app
    raise AssertionError(f"route not found: {method} {path}")


@pytest.mark.asyncio
async def test_rnx_sessions_post_value_error_is_400():
    from tests.backend.http_request_stubs import json_request

    handler, app = _rn_tool_route("/api/v1/rnx/sessions", "POST")
    app.rnx_manager.create_session.side_effect = ValueError("bad config")
    response = await handler(json_request({"destination": "aa"}))
    assert response.status == 400
    assert "bad config" in response.text


@pytest.mark.asyncio
async def test_rnprobe_route_rejects_short_destination_hash():
    from tests.backend.http_request_stubs import json_request

    handler, _app = _rn_tool_route("/api/v1/rnprobe", "POST")
    response = await handler(
        json_request({"destination_hash": "aabb", "full_name": "x"}),
    )
    assert response.status == 400
    assert "32 hex characters" in response.text


@pytest.mark.asyncio
async def test_rnprobe_route_rejects_empty_destination_hash():
    from tests.backend.http_request_stubs import json_request

    handler, _app = _rn_tool_route("/api/v1/rnprobe", "POST")
    response = await handler(
        json_request({"destination_hash": "", "full_name": "x"}),
    )
    assert response.status == 400


# --- RNProbeHandler hardening ---


@pytest.mark.asyncio
async def test_rnprobe_recall_none_raises_timeout():
    from meshchatx.src.backend.rnprobe_handler import RNProbeHandler

    handler = RNProbeHandler(MagicMock(), MagicMock())
    dest = b"\x44" * 16
    with (
        patch("meshchatx.src.backend.rnprobe_handler.RNS.Transport") as transport,
        patch("meshchatx.src.backend.rnprobe_handler.RNS.Identity") as identity,
    ):
        transport.has_path.return_value = True
        identity.recall.return_value = None
        with pytest.raises(TimeoutError, match="Could not recall identity"):
            await handler.probe_destination(dest, "lxmf.delivery")


@pytest.mark.asyncio
async def test_rnprobe_tolerates_none_proof_packet_on_shared_instance():
    import RNS as real_rns

    from meshchatx.src.backend.rnprobe_handler import RNProbeHandler

    reticulum = MagicMock()
    reticulum.is_connected_to_shared_instance = True
    handler = RNProbeHandler(reticulum, MagicMock())
    dest = b"\x44" * 16

    real_aspects = real_rns.Destination.app_and_aspects_from_name
    real_out = real_rns.Destination.OUT
    real_single = real_rns.Destination.SINGLE

    receipt = MagicMock()
    receipt.status = real_rns.PacketReceipt.DELIVERED
    receipt.proof_packet = None
    receipt.get_rtt.return_value = 0.01

    packet = MagicMock()
    packet.send.return_value = receipt
    packet.raw = b"x"

    with (
        patch("meshchatx.src.backend.rnprobe_handler.RNS.Transport") as transport,
        patch("meshchatx.src.backend.rnprobe_handler.RNS.Identity") as identity,
        patch("meshchatx.src.backend.rnprobe_handler.RNS.Destination") as mock_dest,
        patch(
            "meshchatx.src.backend.rnprobe_handler.RNS.Packet",
            return_value=packet,
        ),
    ):
        mock_dest.app_and_aspects_from_name = real_aspects
        mock_dest.OUT = real_out
        mock_dest.SINGLE = real_single
        transport.has_path.return_value = True
        transport.hops_to.return_value = 1
        identity.recall.return_value = MagicMock()
        result = await handler.probe_destination(
            dest,
            "lxmf.delivery",
            probes=1,
            timeout=0.5,
        )

    probe_result = result["results"][0]
    assert probe_result["status"] == "delivered"


# --- RNPathTraceHandler hardening ---


@pytest.mark.asyncio
async def test_rnpath_trace_rejects_wrong_length_hash():
    from meshchatx.src.backend.rnpath_trace_handler import RNPathTraceHandler

    handler = RNPathTraceHandler(MagicMock(), MagicMock())
    result = await handler.trace_path("aabbcc")
    assert result == {"error": "Invalid destination hash"}


@pytest.mark.asyncio
async def test_rnpath_trace_accepts_padded_valid_hash():
    import RNS as real_rns  # noqa: F401

    from meshchatx.src.backend.rnpath_trace_handler import RNPathTraceHandler

    handler = RNPathTraceHandler(MagicMock(), MagicMock())
    with patch("meshchatx.src.backend.rnpath_trace_handler.RNS.Transport") as transport:
        transport.has_path.return_value = True
        transport.hops_to.return_value = 0
        result = await handler.trace_path("  " + "22" * 16 + "  ")
    assert "error" not in result


# --- storage path and key fixes ---


def test_reminder_bot_accepts_directory_storage_path(template_dirs):
    storage, cfg, rns = template_dirs
    bot = ReminderBotTemplate(
        name="Remind",
        storage_path=storage,
        test_mode=True,
        config_path=cfg,
        reticulum_config_dir=rns,
    )
    assert os.path.isfile(os.path.join(storage, "reminders.db"))
    bot.bot.storage.set("probe", {"x": 1})
    assert bot.bot.storage.get("probe") == {"x": 1}


def test_sqlite_storage_resolves_directory_to_db_file(tmp_path):
    from lxmfy.storage import SQLiteStorage

    directory = tmp_path / "botdir"
    directory.mkdir()
    storage = SQLiteStorage(str(directory))
    assert os.path.isfile(str(directory / "storage.db"))
    storage.set("k", {"v": 2})
    assert storage.get("k") == {"v": 2}


def test_flush_pending_sends_restores_numeric_field_keys():
    pending = [
        {
            "destination": "ab" * 16,
            "content": "hi",
            "title": "Reply",
            "fields": {"4": ["note-text", b"\x11\x22\x33", b"\x44\x55\x66"], "x": 1},
            "queued_at": 1,
        },
    ]
    bot = _make_outbound_bot(pending=pending)
    bot.send = MagicMock(return_value=True)
    bot._flush_pending_sends()
    assert bot.send.called
    fields = bot.send.call_args.kwargs["lxmf_fields"]
    assert 4 in fields
    assert "4" not in fields
    assert fields[4] == ["note-text", b"\x11\x22\x33", b"\x44\x55\x66"]
    # Non-digit string keys are preserved as strings.
    assert fields["x"] == 1


def test_note_bot_uses_windows_safe_storage_key(template_dirs):
    storage, cfg, rns = template_dirs
    bot = NoteBotTemplate(
        name="Note",
        storage_path=storage,
        test_mode=True,
        config_path=cfg,
        reticulum_config_dir=rns,
    )
    ctx = MagicMock()
    ctx.sender = "abc123"
    ctx.args = ["buy", "milk"]
    bot.bot.commands["note"].callback(ctx)
    saved = bot.bot.storage.get("notes_abc123")
    assert saved is not None
    assert saved[0]["text"] == "buy milk"
    assert bot.bot.storage.get("notes:abc123") is None

    # Legacy colon-keyed notes are still readable.
    bot.bot.storage.set("notes:legacy1", [{"text": "old", "tags": []}])
    assert bot._get_notes("legacy1")[0]["text"] == "old"
    # New-style key wins when both exist.
    bot.bot.storage.set("notes_legacy1", [{"text": "new", "tags": []}])
    assert bot._get_notes("legacy1")[0]["text"] == "new"


# --- stamp cost recall from cached app_data ---


def _send_with_stamp_setup(recall_app_data, router_cost):
    bot = _make_outbound_bot()
    bot.router.get_outbound_stamp_cost.return_value = router_cost
    dest_hex = "ab" * 16
    with (
        patch("lxmfy._outbound.RNS.Identity") as identity,
        patch("lxmfy._outbound.RNS.Destination"),
        patch("lxmfy._outbound.LXMessage") as mock_lxmessage,
    ):
        identity.recall.return_value = MagicMock()
        identity.recall_app_data.return_value = recall_app_data
        result = bot.send(dest_hex, "hello")
    assert result is True
    return mock_lxmessage.call_args.kwargs["stamp_cost"]


def test_send_reads_stamp_cost_from_recalled_app_data():
    import RNS.vendor.umsgpack as msgpack

    app_data = msgpack.packb([b"", 8])
    cost = _send_with_stamp_setup(app_data, router_cost=None)
    assert cost == 8


def test_send_prefers_router_stamp_cost_over_app_data():
    import RNS.vendor.umsgpack as msgpack

    app_data = msgpack.packb([b"", 8])
    cost = _send_with_stamp_setup(app_data, router_cost=12)
    # Router already knows a fresher cost, so stamp_cost stays None and
    # LXMRouter applies its own outbound stamp cost table.
    assert cost is None


def test_send_tolerates_garbage_app_data():
    cost = _send_with_stamp_setup(b"\x90", router_cost=None)
    assert cost is None


def test_send_tolerates_non_lxmf_app_data():
    cost = _send_with_stamp_setup(b"\xff\xfe random bytes", router_cost=None)
    assert cost is None
