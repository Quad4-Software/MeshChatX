# SPDX-License-Identifier: 0BSD

import asyncio
import builtins
import types
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

import meshchatx.src.backend.android_rns_perf as perf
import meshchatx.src.backend.battery_usage_estimate as battery
import meshchatx.src.backend.database.pragmas as pragmas
import meshchatx.src.backend.database.provider as provider_mod
import meshchatx.src.backend.recovery.health_monitor as health_monitor
import meshchatx.src.backend.reticulum_pathfinding as pathfinding
from meshchatx.src.backend.database.pragmas import DatabasePragmaMixin
from meshchatx.src.backend.database.provider import DatabaseProvider
from meshchatx.src.backend.meshchat_announce_ingress import (
    ReticulumMeshChatAnnounceIngressMixin,
)
from meshchatx.src.backend.meshchat_websocket import Websocket


def test_proc_status_kb_no_ioctl_parses_without_builtin_open(monkeypatch):
    opened = []

    def forbidden_open(*args, **kwargs):
        raise AssertionError("builtins.open must not be used")

    def fake_open(path, flags):
        opened.append((path, flags))
        return 17

    def fake_read(fd, max_bytes):
        assert fd == 17
        assert max_bytes == 16384
        return b"VmRSS:\t   1234 kB\nVmSize:\t  5678 kB\n"

    closed = []
    monkeypatch.setattr(builtins, "open", forbidden_open)
    monkeypatch.setattr(perf.os, "open", fake_open)
    monkeypatch.setattr(perf.os, "read", fake_read)
    monkeypatch.setattr(perf.os, "close", closed.append)

    assert perf.proc_status_kb_no_ioctl("VmRSS", "VmMissing") == {
        "VmRSS": 1234,
        "VmMissing": -1,
    }
    assert opened == [("/proc/self/status", perf.os.O_RDONLY)]
    assert closed == [17]


def test_health_monitor_io_pressure_returns_none_on_android_without_open(monkeypatch):
    monkeypatch.setattr(health_monitor, "_is_android", lambda: True)

    def forbidden_open(*args, **kwargs):
        raise AssertionError("/proc/pressure/io must not be opened on Android")

    monkeypatch.setattr(builtins, "open", forbidden_open)

    assert health_monitor.HealthMonitor._read_io_pressure() is None


def test_install_android_rns_trim_patch_rate_limits_and_is_idempotent(monkeypatch):
    transport_module = types.ModuleType("fake_rns_transport")

    class FakeTransport:
        mem_dirty = True
        last_mem_trim = 100.0
        mem_trim_gate_mb = 8
        mem_trim_throttle = 300
        last_trim_rss_kb = 1000

    transport_module.Transport = FakeTransport
    transport_module.MEM_TRIM_FLOOR = 60
    transport_module._proc_status_kb = lambda *fields: {}
    transport_module._trim_due = lambda now: None

    assert (
        perf.install_android_rns_trim_patch(
            transport_module,
            check_interval_s=60.0,
        )
        is True
    )
    patched_trim = transport_module._trim_due
    assert transport_module._proc_status_kb is perf.proc_status_kb_no_ioctl

    reads = []

    rss = {"value": 1000 + (8 * 1024) + 5}

    def fake_proc_status(*fields):
        reads.append(fields)
        return {"VmRSS": rss["value"]}

    monkeypatch.setattr(perf, "proc_status_kb_no_ioctl", fake_proc_status)

    assert transport_module._trim_due(200.0) == (8 * 1024) + 5
    assert len(reads) == 1
    assert transport_module._trim_due(201.0) is None
    assert len(reads) == 1
    rss["value"] = 1000
    assert transport_module._trim_due(260.0) is None
    assert len(reads) == 2

    assert (
        perf.install_android_rns_trim_patch(
            transport_module,
            check_interval_s=1.0,
        )
        is True
    )
    assert transport_module._trim_due is patched_trim


def test_trim_patch_preserves_dirty_floor_and_baseline_semantics():
    transport_module = types.ModuleType("fake_rns_transport_semantics")

    class FakeTransport:
        mem_dirty = False
        last_mem_trim = 100.0
        mem_trim_gate_mb = 8
        mem_trim_throttle = 300
        last_trim_rss_kb = 1000

    transport_module.Transport = FakeTransport
    transport_module.MEM_TRIM_FLOOR = 60
    transport_module._proc_status_kb = lambda *fields: {}
    transport_module._trim_due = lambda now: None
    perf.install_android_rns_trim_patch(transport_module, check_interval_s=60.0)

    assert transport_module._trim_due(500.0) is None
    FakeTransport.mem_dirty = True
    assert transport_module._trim_due(150.0) is None
    FakeTransport.last_trim_rss_kb = -1
    assert transport_module._trim_due(200.0) == -1
    FakeTransport.mem_trim_gate_mb = 0
    FakeTransport.last_mem_trim = 0.0
    assert transport_module._trim_due(301.0) == -1


def test_read_linux_host_battery_returns_unknown_on_android_without_sysfs(monkeypatch):
    monkeypatch.setattr(battery, "_is_android", lambda: True)

    def forbidden_isdir(path):
        raise AssertionError("sysfs must not be touched on Android")

    monkeypatch.setattr(battery.os.path, "isdir", forbidden_isdir)
    assert battery.read_linux_host_battery() == (None, None)


def test_note_announce_timestamp_throttles_pruning(monkeypatch):
    import meshchatx.src.backend.meshchat_announce_ingress as ingress

    calls = []

    def fake_prune(stamps, *, now):
        calls.append((list(stamps), now))
        return list(stamps)

    monkeypatch.setattr(ingress, "prune_announce_timestamps", fake_prune)
    obj = SimpleNamespace(announce_timestamps=[], _last_announce_ts_prune=1000.0)

    monkeypatch.setattr(ingress.time, "time", lambda: 1005.0)
    ReticulumMeshChatAnnounceIngressMixin._note_announce_timestamp(obj)
    assert calls == []
    assert obj.announce_timestamps == [1005.0]

    monkeypatch.setattr(ingress.time, "time", lambda: 1015.0)
    ReticulumMeshChatAnnounceIngressMixin._note_announce_timestamp(obj)
    assert calls == [([1005.0, 1015.0], 1015.0)]
    assert obj._last_announce_ts_prune == 1015.0


def test_has_ws_topic_subscribers_real_collection_semantics():
    unsubscribed = SimpleNamespace(_meshchatx_ws_topics={"lxmf"})
    subscribed = SimpleNamespace(_meshchatx_ws_topics={"announce"})
    app = SimpleNamespace(websocket_clients=[unsubscribed])
    websocket = Websocket(app)

    assert websocket.has_ws_topic_subscribers("announce") is False
    app.websocket_clients.append(subscribed)
    assert websocket.has_ws_topic_subscribers("announce") is True
    app.websocket_clients = []
    assert websocket.has_ws_topic_subscribers("announce") is False
    app.websocket_clients = object()
    assert websocket.has_ws_topic_subscribers("announce") is True


@pytest.mark.asyncio
async def test_websocket_broadcast_skips_stamp_and_serialize_without_topic_targets(
    monkeypatch,
):
    import meshchatx.meshchat as meshchat_mod
    import meshchatx.src.backend.meshchat_websocket as websocket_mod

    client = SimpleNamespace(
        _meshchatx_ws_topics={"lxmf"},
        send_str=AsyncMock(),
    )
    stamp = AsyncMock()
    app = SimpleNamespace(
        websocket_clients=[client],
        ws_seq_state=SimpleNamespace(stamp=stamp),
        ws_counters=None,
        _ws_coalesce=None,
        _websocket_broadcast_lock=asyncio.Lock(),
    )
    websocket = Websocket(app)
    dumps_calls = []
    real_dumps = websocket_mod.json.dumps

    def counted_dumps(*args, **kwargs):
        dumps_calls.append(args)
        return real_dumps(*args, **kwargs)

    monkeypatch.setattr(meshchat_mod.AsyncUtils, "main_loop", None)
    monkeypatch.setattr(websocket_mod.json, "dumps", counted_dumps)

    await websocket.websocket_broadcast({"type": "announce", "announce": {"x": 1}})

    stamp.assert_not_awaited()
    assert dumps_calls == []
    client.send_str.assert_not_awaited()


def test_android_sqlite_provider_defaults(monkeypatch):
    monkeypatch.setattr(provider_mod, "_is_android", lambda: True)
    provider = DatabaseProvider(":memory:")
    try:
        assert provider._MAX_CONNECTIONS_SOFT == 16
        assert provider._IDLE_CONNECTION_TIMEOUT_SECONDS == 45

        class FakeConnection:
            def __init__(self):
                self.statements = []

            def execute(self, statement):
                self.statements.append(statement)
                return self

        conn = FakeConnection()
        provider.prefer_temp_store_file = False
        provider._configure_connection(conn)
        assert "PRAGMA cache_size=-2000" in conn.statements
        assert "PRAGMA mmap_size=8388608" in conn.statements
    finally:
        provider.close_all()


def test_android_sqlite_pragma_tune_and_restore_defaults(monkeypatch):
    statements = []

    class FakeDatabase(DatabasePragmaMixin):
        def __init__(self):
            self.provider = SimpleNamespace(prefer_temp_store_file=True)
            self._sqlite_memory_relaxed = True

        def execute_sql(self, query, params=None):
            statements.append(query)
            return

    fake = FakeDatabase()
    monkeypatch.setattr(pragmas, "_is_android", lambda: True)
    fake._tune_sqlite_pragmas()
    assert "PRAGMA cache_size=-2000" in statements
    assert "PRAGMA mmap_size=8388608" in statements

    statements.clear()
    fake.apply_memory_pressure_pragmas(False)
    assert "PRAGMA cache_size=-2000" in statements
    assert "PRAGMA mmap_size=8388608" in statements

    statements.clear()
    monkeypatch.setattr(pragmas, "_is_android", lambda: False)
    fake._tune_sqlite_pragmas()
    assert "PRAGMA cache_size=-8000" in statements
    assert "PRAGMA mmap_size=67108864" in statements


def test_android_path_table_defaults(monkeypatch):
    monkeypatch.setattr(pathfinding, "_is_android", lambda: True)
    assert pathfinding._default_path_prune_trigger() == 3000
    assert pathfinding._default_path_table_soft_cap() == 4000

    monkeypatch.setattr(pathfinding, "_is_android", lambda: False)
    assert pathfinding._default_path_prune_trigger() == 10_000
    assert pathfinding._default_path_table_soft_cap() == 15_000
