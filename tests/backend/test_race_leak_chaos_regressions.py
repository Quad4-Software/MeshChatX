# SPDX-License-Identifier: 0BSD

"""Regression coverage for backend races, leaks, and chaos paths."""

from __future__ import annotations

import asyncio
import gc
import sqlite3
import threading
import time
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import pytest

from meshchatx.src.backend import rns_ratchet_persist as ratchet_mod
from meshchatx.src.backend import traffic_stats as traffic_stats_mod
from meshchatx.src.backend.announce_manager import (
    ANNOUNCE_PENDING_COUNTS_MAX,
    AnnounceManager,
)
from meshchatx.src.backend.meshchat_background_loops import (
    ReticulumMeshChatBackgroundLoopsMixin,
)
from meshchatx.src.backend.meshchat_http_lifecycle import (
    ReticulumMeshChatHttpLifecycleMixin,
)
from meshchatx.src.backend.meshchat_lxmf_delivery import (
    ReticulumMeshChatLxmfDeliveryMixin,
)
from meshchatx.src.backend.meshchat_lxmf_sieve import ReticulumMeshChatLxmfSieveMixin
from meshchatx.src.backend.page_node import (
    MAX_ACTIVE_LINKS,
    MAX_FILE_ACCESS_GRANTS,
    PageNode,
)
from meshchatx.src.backend.plugin_manager import PluginManager
from meshchatx.src.backend.rncp_handler import FETCH_REQUEST_TIMEOUT_S, RNCPHandler
from meshchatx.src.backend.rrc.server import RRCHubServer
from meshchatx.src.backend.traffic_stats import MAX_PEERS, TrafficStats
from meshchatx.src.backend.web_audio_bridge import WebAudioBridge, WebAudioSink


def _flush_thread_count() -> int:
    return sum(
        1
        for thread in threading.enumerate()
        if thread.name == "meshchatx-announce-flush" and thread.is_alive()
    )


def test_announce_manager_concurrent_start_keeps_one_flush_thread():
    db = MagicMock()
    manager = AnnounceManager(db)
    before = _flush_thread_count()
    barrier = threading.Barrier(8)

    def start():
        barrier.wait(timeout=5)
        manager.start()

    threads = [threading.Thread(target=start) for _ in range(8)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=5)
    try:
        assert _flush_thread_count() == before + 1
        assert manager._flush_thread is not None
        assert manager._flush_thread.is_alive()
    finally:
        manager.stop()
    assert manager._flush_thread is None


def test_announce_pending_counts_are_bounded(monkeypatch):
    db = MagicMock()
    db.announces.get_announce_by_hash.return_value = {
        "destination_hash": "aa",
        "app_data": None,
        "updated_at": time.time(),
    }
    manager = AnnounceManager(db)
    monkeypatch.setattr(manager, "_announce_content_matches_stored", lambda *_: True)
    monkeypatch.setattr(manager, "_stored_updated_age_seconds", lambda *_: 1.0)
    for index in range(ANNOUNCE_PENDING_COUNTS_MAX + 25):
        key = f"{index:064x}"
        db.announces.get_announce_by_hash.return_value = {
            "destination_hash": key,
            "app_data": None,
            "updated_at": time.time(),
        }
        assert manager._skip_identical_immediate_upsert(key, {}) is True
    assert len(manager._pending_announce_counts) <= ANNOUNCE_PENDING_COUNTS_MAX


def test_announce_peer_set_reload_does_not_stampede():
    db = MagicMock()
    db.provider.fetchall.return_value = []
    db.announces.get_favourites.return_value = []
    db.misc.get_blocked_destinations.return_value = []
    manager = AnnounceManager(db)
    started = threading.Event()
    release = threading.Event()
    calls = {"n": 0}
    original = manager._reload_peer_sets

    def slow_reload():
        calls["n"] += 1
        started.set()
        release.wait(timeout=2)
        original()

    manager._reload_peer_sets = slow_reload
    workers = [threading.Thread(target=manager._ensure_peer_sets) for _ in range(6)]
    workers[0].start()
    assert started.wait(timeout=2)
    for worker in workers[1:]:
        worker.start()
    time.sleep(0.05)
    release.set()
    for worker in workers:
        worker.join(timeout=2)
    assert calls["n"] == 1


@pytest.mark.asyncio
async def test_crawler_cancel_stops_inflight_download():
    started = asyncio.Event()
    cancel_calls = {"n": 0}

    class HangDownloader:
        def __init__(self, **kwargs):
            self.kwargs = kwargs

        async def download(self):
            started.set()
            await asyncio.sleep(30)

        def cancel(self):
            cancel_calls["n"] += 1

    mixin = ReticulumMeshChatBackgroundLoopsMixin()
    mixin.reticulum = None
    mixin._own_nomad_destination_hashes = lambda: set()
    ctx = SimpleNamespace(
        config=MagicMock(),
        crawler_manager=None,
        database=MagicMock(),
        running=True,
        session_id="s1",
        identity_hash="id",
    )
    ctx.database.misc.update_crawl_task = MagicMock()
    task = {
        "id": 1,
        "destination_hash": "ab" * 16,
        "page_path": "/page/index.mu",
        "depth": 0,
        "retry_count": 0,
    }
    with (
        patch(
            "meshchatx.src.backend.meshchat_background_loops.limited_bandwidth_enabled",
            return_value=False,
        ),
        patch(
            "meshchatx.src.backend.meshchat_background_loops.NomadnetPageDownloader",
            HangDownloader,
        ),
        patch(
            "meshchatx.src.backend.meshchat_background_loops.nomad_link_identity_kwargs",
            return_value={},
        ),
    ):
        crawler_task = asyncio.create_task(
            mixin._process_crawler_task(task, context=ctx),
        )
        await asyncio.wait_for(started.wait(), timeout=2)
        crawler_task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await crawler_task
    assert cancel_calls["n"] >= 1


def test_rncp_fetch_request_closes_handle_when_resource_fails(tmp_path):
    handler = RNCPHandler(MagicMock(), MagicMock(), str(tmp_path))
    jail = tmp_path / "share"
    jail.mkdir()
    payload = jail / "note.txt"
    payload.write_bytes(b"hello")
    handler.fetch_jail = str(jail)
    opened = []
    real_open = open

    def tracking_open(path, mode="r", *args, **kwargs):
        handle = real_open(path, mode, *args, **kwargs)
        opened.append(handle)
        return handle

    class BoomResource:
        def __init__(self, file_obj, link, metadata=None, auto_compress=True, **kwargs):
            raise RuntimeError("resource failed")

    link = SimpleNamespace(link_id=b"link-id")
    with (
        patch("meshchatx.src.backend.rncp_handler.RNS.Transport") as transport,
        patch("meshchatx.src.backend.rncp_handler.RNS.Resource", BoomResource),
        patch("builtins.open", tracking_open),
    ):
        transport.active_links = [link]
        result = handler._fetch_request(
            path="fetch_file",
            data="note.txt",
            request_id=None,
            link_id=link.link_id,
            remote_identity=None,
            requested_at=0,
        )
    assert result is False
    assert opened
    assert opened[0].closed


@pytest.mark.asyncio
async def test_rncp_send_file_tears_down_link_when_resource_fails(tmp_path):
    storage = tmp_path / "storage"
    storage.mkdir()
    payload = storage / "note.txt"
    payload.write_bytes(b"hello")
    handler = RNCPHandler(MagicMock(), MagicMock(), str(storage))
    dest = b"\x11" * 16
    link = MagicMock()
    link.status = 1
    opened = []
    real_open = open

    def tracking_open(path, mode="r", *args, **kwargs):
        handle = real_open(path, mode, *args, **kwargs)
        opened.append(handle)
        return handle

    class BoomResource:
        def __init__(self, *args, **kwargs):
            raise RuntimeError("resource failed")

    with (
        patch("meshchatx.src.backend.rncp_handler.RNS.Transport") as transport,
        patch("meshchatx.src.backend.rncp_handler.RNS.Identity") as identity,
        patch("meshchatx.src.backend.rncp_handler.RNS.Destination"),
        patch("meshchatx.src.backend.rncp_handler.RNS.Link", return_value=link),
        patch("meshchatx.src.backend.rncp_handler.RNS.Resource", BoomResource),
        patch("meshchatx.src.backend.rncp_handler.RNS.Link.ACTIVE", 1),
        patch(
            "meshchatx.src.backend.rncp_handler.link_establishment_window",
            return_value=1.0,
        ),
        patch("builtins.open", tracking_open),
    ):
        transport.has_path.return_value = True
        identity.recall.return_value = MagicMock()
        with pytest.raises(RuntimeError, match="resource failed"):
            await handler.send_file(dest, str(payload), timeout=0.1)
    link.teardown.assert_called()
    assert opened
    assert opened[0].closed


@pytest.mark.asyncio
async def test_rncp_fetch_file_times_out_unanswered_request(tmp_path, monkeypatch):
    handler = RNCPHandler(MagicMock(), MagicMock(), str(tmp_path))
    dest = b"\x22" * 16
    link = MagicMock()
    link.status = 1
    monkeypatch.setattr(
        "meshchatx.src.backend.rncp_handler.FETCH_REQUEST_TIMEOUT_S",
        0.2,
    )
    with (
        patch("meshchatx.src.backend.rncp_handler.RNS.Transport") as transport,
        patch("meshchatx.src.backend.rncp_handler.RNS.Identity") as identity,
        patch("meshchatx.src.backend.rncp_handler.RNS.Destination"),
        patch("meshchatx.src.backend.rncp_handler.RNS.Link", return_value=link),
        patch("meshchatx.src.backend.rncp_handler.RNS.Link.ACTIVE", 1),
        patch(
            "meshchatx.src.backend.rncp_handler.link_establishment_window",
            return_value=1.0,
        ),
    ):
        transport.has_path.return_value = True
        identity.recall.return_value = MagicMock()
        with pytest.raises(TimeoutError, match="Timed out waiting for fetch request"):
            await handler.fetch_file(dest, "note.txt", timeout=0.1)
    link.teardown.assert_called()
    assert FETCH_REQUEST_TIMEOUT_S == 120.0


@pytest.mark.asyncio
async def test_rncp_fetch_file_cancel_tears_down_link(tmp_path):
    handler = RNCPHandler(MagicMock(), MagicMock(), str(tmp_path))
    dest = b"\x33" * 16
    link = MagicMock()
    link.status = 1
    with (
        patch("meshchatx.src.backend.rncp_handler.RNS.Transport") as transport,
        patch("meshchatx.src.backend.rncp_handler.RNS.Identity") as identity,
        patch("meshchatx.src.backend.rncp_handler.RNS.Destination"),
        patch("meshchatx.src.backend.rncp_handler.RNS.Link", return_value=link),
        patch("meshchatx.src.backend.rncp_handler.RNS.Link.ACTIVE", 1),
        patch(
            "meshchatx.src.backend.rncp_handler.link_establishment_window",
            return_value=1.0,
        ),
    ):
        transport.has_path.return_value = True
        identity.recall.return_value = MagicMock()
        task = asyncio.create_task(handler.fetch_file(dest, "note.txt", timeout=0.1))
        await asyncio.sleep(0.05)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
    link.teardown.assert_called()


def _make_page_node(tmp_path):
    identity = MagicMock()
    identity.hash = b"\x01" * 16
    identity.get_public_key.return_value = b"\x02" * 64
    destination = MagicMock()
    destination.hash = b"\x03" * 16
    with patch("meshchatx.src.backend.page_node.RNS") as mock_rns:
        mock_rns.Identity.return_value = identity
        mock_rns.Identity.from_file.return_value = identity
        mock_rns.Destination.return_value = destination
        mock_rns.Destination.IN = 1
        mock_rns.Destination.SINGLE = 0
        mock_rns.Destination.ALLOW_ALL = 0xFF
        mock_rns.Transport = MagicMock()
        mock_rns.vendor.platformutils.is_windows.return_value = False
        node = PageNode(
            node_id="race-node",
            name="Race Node",
            base_dir=str(tmp_path),
            identity=identity,
        )
        node.setup()
        return node, mock_rns


def test_page_node_teardown_wins_announce_timer_race(tmp_path):
    node, _mock = _make_page_node(tmp_path)
    try:
        assert node._announce_timer is not None
        barrier = threading.Barrier(4)

        def fire():
            barrier.wait(timeout=5)
            node._announce_timer_fire()

        def stop():
            barrier.wait(timeout=5)
            node.teardown()

        threads = [
            threading.Thread(target=fire),
            threading.Thread(target=fire),
            threading.Thread(target=stop),
            threading.Thread(target=node._sync_announce_timer),
        ]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=5)
        node.teardown()
        assert node.running is False
        assert node._announce_timer is None
        assert node._scan_timer is None
    finally:
        node.teardown()


def test_page_node_active_links_are_capped(tmp_path):
    node, _mock = _make_page_node(tmp_path)
    try:
        links = []
        for _ in range(MAX_ACTIVE_LINKS + 8):
            link = MagicMock()
            link.get_remote_identity.return_value = None
            links.append(link)
            node._link_established(link)
        assert len(node.active_links) == MAX_ACTIVE_LINKS
        torn = [link for link in links if link.teardown.called]
        assert len(torn) == 8
    finally:
        node.teardown()


def test_page_node_file_access_grants_are_capped(tmp_path, monkeypatch):
    node, _mock = _make_page_node(tmp_path)
    monkeypatch.setattr(
        "meshchatx.src.backend.page_node.MAX_FILE_ACCESS_GRANTS",
        8,
    )
    try:
        for index in range(20):
            node._grant_file_access(f"link-{index}", None, ttl=300)
        assert len(node._file_access_grants) <= 8
        assert MAX_FILE_ACCESS_GRANTS == 4096
    finally:
        node.teardown()


def test_page_node_executable_page_closes_stdout(tmp_path):
    node, _mock = _make_page_node(tmp_path)
    script = tmp_path / "pages" / "hello.mu"
    script.parent.mkdir(parents=True, exist_ok=True)
    script.write_text("#!/bin/sh\necho hi\n", encoding="utf-8")
    script.chmod(0o755)
    captured = {}
    real_popen = __import__("subprocess").Popen

    def tracking_popen(*args, **kwargs):
        proc = real_popen(*args, **kwargs)
        captured["proc"] = proc
        return proc

    try:
        with patch("meshchatx.src.backend.page_node.subprocess.Popen", tracking_popen):
            node.executable_pages_enabled = True
            node._executable_page_names = {"hello.mu"}
            node._execute_page_bytes(str(script))
        proc = captured.get("proc")
        assert proc is not None
        assert proc.stdout is None or proc.stdout.closed
    finally:
        node.teardown()


def test_plugin_sqlite_connections_are_closed(tmp_path):
    tracked = []
    real_connect = sqlite3.connect

    class TrackingConnection:
        def __init__(self, conn):
            self._conn = conn
            self.closed = False
            tracked.append(self)

        def close(self):
            self.closed = True
            return self._conn.close()

        def __getattr__(self, name):
            return getattr(self._conn, name)

        def __enter__(self):
            self._conn.__enter__()
            return self

        def __exit__(self, *args):
            self.closed = True
            return self._conn.__exit__(*args)

    def tracking_connect(*args, **kwargs):
        return TrackingConnection(real_connect(*args, **kwargs))

    with (
        patch("meshchatx.src.backend.plugin_manager.sqlite3.connect", tracking_connect),
        patch(
            "meshchatx.src.backend.plugin_trusted_publishers.sqlite3.connect",
            tracking_connect,
        ),
    ):
        manager = PluginManager(str(tmp_path))
        manager.install_bundled_examples()
        plugin_id = "com.meshchatx.mcx-hello"
        manager.enable(plugin_id)
        manager._read_plugin_state(plugin_id)
        manager.remove(plugin_id)
    gc.collect()
    assert tracked
    assert all(item.closed for item in tracked)


def test_ratchet_latest_map_is_bounded(monkeypatch):
    ratchet_mod._PATCHED = False
    ratchet_mod._ORIGINAL_REMEMBER = None
    ratchet_mod._QUEUE = None
    ratchet_mod._WORKER = None
    with ratchet_mod._LATEST_LOCK:
        ratchet_mod._LATEST.clear()
    monkeypatch.setattr(ratchet_mod, "_LATEST_MAX", 4)
    hold = threading.Event()

    def blocked_persist(destination_hash, ratchet):
        hold.wait(timeout=2)

    with patch.object(ratchet_mod, "_persist_one", side_effect=blocked_persist):
        for index in range(12):
            ratchet_mod._enqueue_persist(bytes([index]) * 32, b"\x22" * 32)
        with ratchet_mod._LATEST_LOCK:
            assert len(ratchet_mod._LATEST) <= 4
        hold.set()
        ratchet_mod.flush_pending()


def test_traffic_stats_get_meter_is_singleton():
    traffic_stats_mod._meter = None
    meters = []
    barrier = threading.Barrier(8)

    def grab():
        barrier.wait(timeout=5)
        meters.append(traffic_stats_mod.get_meter())

    threads = [threading.Thread(target=grab) for _ in range(8)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=5)
    try:
        assert meters
        assert all(meter is meters[0] for meter in meters)
    finally:
        meter = traffic_stats_mod._meter
        traffic_stats_mod._meter = None
        if meter is not None:
            stop = getattr(meter, "stop_flood_guard", None)
            if callable(stop):
                stop()


def test_traffic_stats_prunes_peers_during_record():
    meter = TrafficStats()
    for index in range(MAX_PEERS + 20):
        meter.record("lxmf", tx=1, peer=f"{index:032x}")
    assert len(meter._peers) <= MAX_PEERS


@pytest.mark.asyncio
async def test_web_audio_sink_close_cancels_inflight_sends():
    started = asyncio.Event()

    async def hang(_pcm):
        started.set()
        await asyncio.sleep(30)

    sink = WebAudioSink(asyncio.get_running_loop(), hang)
    sink.handle_frame(b"\x00\x01", None)
    await asyncio.wait_for(started.wait(), timeout=2)
    assert sink._tasks
    sink.close()
    await asyncio.sleep(0.05)
    assert sink._closed is True
    assert not sink._tasks or all(task.done() for task in sink._tasks)


def test_web_audio_restore_closes_rx_sink():
    bridge = WebAudioBridge(MagicMock(), MagicMock())
    sink = MagicMock()
    tele = MagicMock()
    tele.receive_pipeline = None
    tele.audio_output = None
    tele.receive_mixer = None
    bridge.telephone_manager.telephone = tele
    bridge.rx_sink = sink
    bridge.rx_tee = None
    bridge._restore_host_audio()
    sink.close.assert_called_once()
    assert bridge.rx_sink is None


def test_rrc_hub_stop_does_not_reschedule_announce_timer():
    class FakeIdentity:
        def __init__(self):
            self.hash = bytes(range(16))

    class FakeManager:
        def _notify_change(self, hub=None):
            pass

        def save(self):
            pass

    server = RRCHubServer(
        FakeManager(),
        FakeIdentity(),
        name="Race Hub",
        announce=True,
        announce_interval_seconds=60,
    )
    destination = MagicMock()
    destination.hash = b"\x03" * 16
    with patch("meshchatx.src.backend.rrc.server_lifecycle.RNS") as mock_rns:
        mock_rns.Destination.app_and_aspects_from_name.return_value = ("rrc", ["hub"])
        mock_rns.Destination.return_value = destination
        mock_rns.Destination.IN = 1
        mock_rns.Destination.SINGLE = 0
        mock_rns.Transport = MagicMock()
        server.start()
        try:
            barrier = threading.Barrier(3)

            def fire():
                barrier.wait(timeout=5)
                server._announce_timer_fire()

            def stop():
                barrier.wait(timeout=5)
                server.stop()

            threads = [
                threading.Thread(target=fire),
                threading.Thread(target=stop),
                threading.Thread(target=server._sync_announce_timer),
            ]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join(timeout=5)
            server.stop()
            assert server.running is False
            assert server._announce_timer is None
        finally:
            server.stop()


def test_config_change_announce_timers_cancel_on_shutdown():
    mixin = ReticulumMeshChatLxmfSieveMixin()
    fired = {"value": False}

    def emit():
        fired["value"] = True

    lock, _last, pending, timers = mixin._config_change_announce_state()
    timer = threading.Timer(30, emit)
    timer.daemon = True
    with lock:
        pending[("id", "lxmf_delivery")] = emit
        timers[("id", "lxmf_delivery")] = timer
    timer.start()
    mixin._cancel_config_change_announce_timers()
    time.sleep(0.05)
    assert fired["value"] is False
    assert timers == {}
    assert pending == {}
    assert not timer.is_alive()


def test_lxmf_propagation_requeue_skips_stopped_context():
    mixin = ReticulumMeshChatLxmfDeliveryMixin()
    mixin.current_context = None
    ctx = SimpleNamespace(
        running=True,
        message_router=MagicMock(),
        forwarding_manager=None,
    )
    lock = threading.Lock()
    lock.acquire()
    ctx.message_router.outbound_processing_lock = lock
    ctx.message_router.get_outbound_propagation_node.return_value = b"\x01" * 16
    message = MagicMock()
    message.source_hash = b"\x02" * 16
    captured = []

    class DeferredThread:
        def __init__(self, target=None, name=None, daemon=None):
            captured.append(target)

        def start(self):
            return None

    with patch(
        "meshchatx.src.backend.meshchat_lxmf_delivery.threading.Thread",
        DeferredThread,
    ):
        mixin.send_failed_message_via_propagation_node(message, context=ctx)
    assert captured
    ctx.running = False
    captured[0]()
    lock.release()
    ctx.message_router.handle_outbound.assert_not_called()


@pytest.mark.asyncio
async def test_http_shutdown_cancels_mem_diag_and_rns_link_tasks():
    class Dummy(ReticulumMeshChatHttpLifecycleMixin):
        pass

    app = Dummy()
    app.running = True
    app.contexts = {}
    app.current_context = None
    app.websocket_clients = []
    app._mem_diag = None
    app._ws_coalesce = None
    cancelled = {"mem": False, "link": False}

    async def hang(flag):
        try:
            await asyncio.sleep(30)
        except asyncio.CancelledError:
            cancelled[flag] = True
            raise

    app._mem_diag_task = asyncio.create_task(hang("mem"))
    link_task = asyncio.create_task(hang("link"))
    app._rns_link_tasks = {"client": {link_task}}
    await asyncio.sleep(0)
    fake_app = MagicMock()
    with (
        patch("RNS.exit"),
        patch(
            "meshchatx.src.backend.lifecycle.signal_shutdown.durable_flush_all_databases",
        ),
        patch(
            "meshchatx.src.backend.rns_ratchet_persist.flush_pending",
        ),
    ):
        await app.shutdown(fake_app)
    await asyncio.sleep(0)
    assert cancelled["mem"] is True
    assert cancelled["link"] is True
    assert app._mem_diag_task is None
    assert app._rns_link_tasks == {}
