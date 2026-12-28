# SPDX-License-Identifier: 0BSD

import asyncio
import threading
import time
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import RNS

from meshchatx.meshchat import ReticulumMeshChat
from meshchatx.src.backend.meshchat_background_loops import (
    CRAWLER_ANNOUNCE_SWEEP_LIMIT,
)
from meshchatx.src.backend.meshchat_hot_reload import ReticulumMeshChatHotReloadMixin
from meshchatx.src.backend.meshchat_identity_lifecycle import (
    MAX_KEEP_ALIVE_CONTEXTS,
    IdentityLifecycle,
)
from meshchatx.src.backend.nomadnet_downloader import NomadnetDownloader
from meshchatx.src.backend.telephone_manager import TelephoneManager


class Field:
    def __init__(self, value):
        self.value = value

    def get(self):
        return self.value

    def set(self, value):
        self.value = value


def _wait_for_loop_progress(progressed: threading.Event, timeout: float = 1.0) -> None:
    if not progressed.wait(timeout):
        raise AssertionError("event loop did not make progress during blocking work")


@pytest.mark.asyncio
async def test_hotswap_setup_identity_runs_off_event_loop(tmp_path):
    class StubApp(ReticulumMeshChatHotReloadMixin):
        pass

    app = StubApp()
    app._identity_hotswap_lock = asyncio.Lock()
    app.identity = SimpleNamespace(hash=b"\x11" * 16)
    app.storage_dir = str(tmp_path)
    app.identity_file_path = str(tmp_path / "identity")
    app.running = True
    app.auth_enabled = False
    app.config = SimpleNamespace(display_name=Field("User"))
    app.websocket_broadcast = AsyncMock()
    app.teardown_identity = MagicMock()
    app._clear_mesh_link_caches = MagicMock()

    new_hash = "aa" * 16
    identity_dir = tmp_path / "identities" / new_hash
    identity_dir.mkdir(parents=True)
    (identity_dir / "identity").write_bytes(b"new_private_key")
    (tmp_path / "identity").write_bytes(b"old_private_key")

    new_identity = MagicMock()
    new_identity.hash = bytes.fromhex(new_hash)
    loop_thread = threading.get_ident()
    setup_threads: list[int] = []
    progressed = threading.Event()

    def slow_setup(_identity):
        setup_threads.append(threading.get_ident())
        _wait_for_loop_progress(progressed)
        app.current_context = SimpleNamespace(
            config=SimpleNamespace(display_name=Field("New User")),
        )

    app.setup_identity = slow_setup

    async def sibling():
        await asyncio.sleep(0)
        progressed.set()

    with (
        patch.object(RNS.Identity, "from_file", return_value=new_identity),
        patch("asyncio.sleep", new=AsyncMock()),
    ):
        sibling_task = asyncio.create_task(sibling())
        result = await asyncio.wait_for(app.hotswap_identity(new_hash), timeout=2)

    await sibling_task
    assert result is True
    assert setup_threads
    assert setup_threads[0] != loop_thread


@pytest.mark.asyncio
async def test_crawler_sweep_db_runs_off_loop_with_announce_limit():
    cfg = SimpleNamespace(
        limited_bandwidth_enabled=Field(False),
        crawler_enabled=Field(True),
        nomad_default_page_path=Field("/page/index.mu"),
        crawler_max_retries=Field(3),
        crawler_max_concurrent=Field(1),
    )
    ctx = SimpleNamespace(
        running=True,
        session_id=1,
        config=cfg,
        identity_hash="id",
        crawler_manager=MagicMock(),
        database=MagicMock(),
    )
    app = ReticulumMeshChat.__new__(ReticulumMeshChat)
    app.running = True

    loop_thread = threading.get_ident()
    db_threads: list[int] = []
    progressed = threading.Event()
    captured_limit = {}

    def slow_get_announces(*, aspect=None, limit=None, offset=0):
        db_threads.append(threading.get_ident())
        captured_limit["limit"] = limit
        captured_limit["aspect"] = aspect
        _wait_for_loop_progress(progressed)
        return [{"destination_hash": "bb" * 16}]

    ctx.database.announces.get_announces.side_effect = slow_get_announces
    ctx.crawler_manager.queue_if_allowed.return_value = True
    ctx.database.misc.reset_stale_crawl_tasks.return_value = None
    ctx.crawler_manager.select_next_tasks.return_value = []

    async def sibling():
        await asyncio.sleep(0)
        progressed.set()

    async def stop_after_first_sleep(seconds):
        if seconds >= 1:
            app.running = False

    with patch("meshchatx.meshchat.asyncio.sleep", new=stop_after_first_sleep):
        sibling_task = asyncio.create_task(sibling())
        await asyncio.wait_for(app.crawler_loop(1, context=ctx), timeout=2)

    await sibling_task
    assert db_threads
    assert db_threads[0] != loop_thread
    assert captured_limit["aspect"] == "nomadnetwork.node"
    assert captured_limit["limit"] == CRAWLER_ANNOUNCE_SWEEP_LIMIT
    ctx.crawler_manager.queue_if_allowed.assert_called()
    ctx.crawler_manager.select_next_tasks.assert_called()


@pytest.mark.asyncio
async def test_initiate_resolve_identity_runs_off_event_loop():
    tm = TelephoneManager(identity=MagicMock())
    tm.telephone = MagicMock()
    tm.telephone.busy = False
    tm.telephone.call_status = 3
    tm.telephone.active_call = None
    tm._path_poll_interval_s = 0.005
    tm._path_retry_interval_s = 0.01
    tm._status_poll_interval_s = 0.01
    tm.initiation_status = None

    destination_hash = bytes.fromhex("aa" * 16)
    loop_thread = threading.get_ident()
    recall_threads: list[int] = []
    progressed = threading.Event()

    def slow_recall(_target_hash, from_identity_hash=False):
        recall_threads.append(threading.get_ident())
        _wait_for_loop_progress(progressed)
        return MagicMock()

    tm.telephone.call.side_effect = lambda _identity, *_a, **_k: setattr(
        tm.telephone,
        "call_status",
        0,
    )

    async def sibling():
        await asyncio.sleep(0)
        progressed.set()

    with (
        patch(
            "meshchatx.src.backend.telephone_manager.RNS.Identity.recall",
            side_effect=slow_recall,
        ),
        patch(
            "meshchatx.src.backend.telephone_manager.RNS.Transport.has_path",
            return_value=True,
        ),
        patch(
            "meshchatx.src.backend.telephone_manager.RNS.Destination",
            return_value=SimpleNamespace(hash=destination_hash),
        ),
    ):
        sibling_task = asyncio.create_task(sibling())
        await asyncio.wait_for(
            tm.initiate(destination_hash, timeout_seconds=1),
            timeout=2,
        )

    await sibling_task
    assert recall_threads
    assert recall_threads[0] != loop_thread


@pytest.mark.asyncio
async def test_announce_loop_gc_and_announce_leave_loop_free():
    cfg = SimpleNamespace(
        limited_bandwidth_enabled=Field(False),
        auto_announce_enabled=Field(True),
        auto_announce_interval_seconds=Field(900),
        last_announced_at=Field(int(time.time() - 901)),
        display_name=Field("peer"),
        lxmf_local_propagation_node_enabled=Field(False),
        telephone_announce_enabled=Field(False),
    )
    ctx = SimpleNamespace(
        running=True,
        session_id=1,
        config=cfg,
        identity_hash="id",
        forwarding_manager=None,
        local_lxmf_destination=SimpleNamespace(hash=b"\x11" * 16, display_name=None),
        message_router=MagicMock(),
        telephone_manager=MagicMock(),
    )
    app = ReticulumMeshChat.__new__(ReticulumMeshChat)
    app.running = True
    app.demo_mode = False
    app.current_context = ctx
    app.memory_pressure = MagicMock()
    app._aget_interface_stats_payload = AsyncMock(return_value={"interfaces": []})
    app.send_announced_to_websocket_clients = AsyncMock()
    app.announce = ReticulumMeshChat.announce.__get__(app, ReticulumMeshChat)

    loop_thread = threading.get_ident()
    announce_threads: list[int] = []
    gc_threads: list[int] = []
    announce_progressed = threading.Event()
    gc_progressed = threading.Event()
    iterations = {"n": 0}

    def slow_announce(*_a, **_k):
        announce_threads.append(threading.get_ident())
        _wait_for_loop_progress(announce_progressed)

    ctx.message_router.announce.side_effect = slow_announce

    def slow_collect(*_a, **_k):
        gc_threads.append(threading.get_ident())
        _wait_for_loop_progress(gc_progressed)
        return 0

    async def sibling_announce():
        await asyncio.sleep(0)
        announce_progressed.set()

    real_sleep = asyncio.sleep

    async def sibling_gc():
        while not gc_threads:
            await real_sleep(0)
        gc_progressed.set()

    async def counting_sleep(seconds):
        if seconds >= 1:
            iterations["n"] += 1
            if iterations["n"] >= 300:
                ctx.running = False
                app.running = False
            return
        await real_sleep(seconds)

    with (
        patch("meshchatx.meshchat.asyncio.sleep", new=counting_sleep),
        patch(
            "meshchatx.src.backend.meshchat_background_loops.gc.collect",
            new=slow_collect,
        ),
    ):
        announce_sibling = asyncio.create_task(sibling_announce())
        gc_sibling = asyncio.create_task(sibling_gc())
        await asyncio.wait_for(app.announce_loop(1, context=ctx), timeout=5)

    await announce_sibling
    await gc_sibling
    assert announce_threads
    assert announce_threads[0] != loop_thread
    assert gc_threads
    assert gc_threads[0] != loop_thread


def test_keep_alive_contexts_stay_capped_and_evict_lru(tmp_path):
    class FakeContext:
        def __init__(self, identity, _app):
            self.identity = identity
            self.identity_hash = identity.hash.hex()
            self.running = True
            self.database = MagicMock()
            self.telephone_manager = MagicMock()
            self.config = MagicMock()
            self.teardown = MagicMock()

        def setup(self):
            self.running = True

    class StubApp:
        def __init__(self, storage_dir):
            self.storage_dir = storage_dir
            self.contexts = {}
            self.current_context = None
            self.running = True
            self.reticulum = object()
            self._network_ready = False
            self.demo_mode = False
            self.web_audio_bridge = MagicMock()
            self.page_node_manager = SimpleNamespace(nodes={})
            self._crash_recovery = None
            self._health_monitor = object()
            self._propagation_sync_metrics = {}
            self.identity_lifecycle = IdentityLifecycle(self)

        def setup_identity(self, identity):
            return self.identity_lifecycle.setup_identity(identity)

        def _touch_identity_context(self, identity_hash):
            return self.identity_lifecycle._touch_identity_context(identity_hash)

        def _evict_excess_keep_alive_contexts(self):
            return self.identity_lifecycle._evict_excess_keep_alive_contexts()

        def web_audio_required(self):
            return False

        def _sync_discovery_autoconnect_pause(self, identity=None):
            return None

        def _apply_demo_mode_runtime(self):
            return None

        def _register_local_page_node_announce(self, node):
            return None

        def _set_startup_stage(self, stage):
            return None

        def _drop_auto_resend_locks(self, identity_hash):
            return None

    app = StubApp(str(tmp_path))
    identities = []
    for index in range(MAX_KEEP_ALIVE_CONTEXTS + 2):
        identity_hash = f"{index + 1:02x}" * 16
        identity_dir = tmp_path / "identities" / identity_hash
        identity_dir.mkdir(parents=True)
        identity = SimpleNamespace(hash=bytes.fromhex(identity_hash))
        identities.append(identity)

    with patch("meshchatx.meshchat.IdentityContext", FakeContext):
        for identity in identities:
            app.setup_identity(identity)
            assert len(app.contexts) <= MAX_KEEP_ALIVE_CONTEXTS
            assert app.current_context is not None
            assert app.current_context.identity_hash in app.contexts

    first_hash = identities[0].hash.hex()
    second_hash = identities[1].hash.hex()
    active_hash = identities[-1].hash.hex()
    assert first_hash not in app.contexts
    assert second_hash not in app.contexts
    assert active_hash in app.contexts
    assert app.current_context.identity_hash == active_hash
    assert len(app.contexts) == MAX_KEEP_ALIVE_CONTEXTS

    reused = identities[-2]
    app.setup_identity(reused)
    assert reused.hash.hex() in app.contexts
    assert app.current_context.identity_hash == reused.hash.hex()
    assert len(app.contexts) == MAX_KEEP_ALIVE_CONTEXTS
    assert app.current_context.teardown.call_count == 0


@pytest.mark.asyncio
async def test_nomadnet_identity_recall_runs_off_event_loop():
    dest = b"ab" * 8
    downloader = NomadnetDownloader(
        dest,
        "/page.mu",
        None,
        MagicMock(),
        MagicMock(),
        MagicMock(),
    )
    loop_thread = threading.get_ident()
    recall_threads: list[int] = []
    progressed = threading.Event()
    link = MagicMock()
    link.status = RNS.Link.ACTIVE

    def slow_recall(_destination_hash):
        recall_threads.append(threading.get_ident())
        _wait_for_loop_progress(progressed)
        return MagicMock()

    async def sibling():
        await asyncio.sleep(0)
        progressed.set()

    with (
        patch.object(RNS.Transport, "has_path", return_value=True),
        patch.object(RNS.Transport, "path_is_unresponsive", return_value=False),
        patch.object(RNS.Identity, "recall", side_effect=slow_recall),
        patch.object(RNS, "Destination", return_value=MagicMock()),
        patch.object(RNS, "Link", return_value=link),
        patch(
            "meshchatx.src.backend.nomadnet_downloader.link_establishment_window",
            return_value=0.01,
        ),
        patch.object(downloader, "link_established"),
    ):
        sibling_task = asyncio.create_task(sibling())
        await asyncio.wait_for(
            downloader.download(
                path_lookup_timeout=0.05,
                link_establishment_timeout=0.05,
            ),
            timeout=2,
        )

    await sibling_task
    assert recall_threads
    assert recall_threads[0] != loop_thread


def _capture_handlers(register, app):
    routes = MagicMock()
    captured = {}

    def _make(method):
        def registrar(path):
            def decorator(fn):
                captured[(method, path)] = fn
                return fn

            return decorator

        return registrar

    routes.get = _make("GET")
    routes.post = _make("POST")
    routes.patch = _make("PATCH")
    routes.delete = _make("DELETE")
    routes.put = _make("PUT")
    register(routes, app)
    return captured


async def _run_with_loop_probe(handler, request, work_threads, progressed):
    loop_thread = threading.get_ident()

    async def sibling():
        await asyncio.sleep(0)
        progressed.set()

    sibling_task = asyncio.create_task(sibling())
    response = await asyncio.wait_for(handler(request), timeout=2)
    await sibling_task
    assert work_threads
    assert work_threads[0] != loop_thread
    return response


@pytest.mark.asyncio
async def test_contacts_get_runs_off_event_loop():
    from meshchatx.src.backend.http.routes.contacts import register_contacts_routes

    progressed = threading.Event()
    work_threads: list[int] = []

    def slow_get_contacts(*_a, **_k):
        work_threads.append(threading.get_ident())
        _wait_for_loop_progress(progressed)
        return []

    app = SimpleNamespace(
        database=SimpleNamespace(
            contacts=SimpleNamespace(
                get_contacts=slow_get_contacts,
                get_contacts_count=MagicMock(return_value=0),
            ),
        ),
    )
    handler = _capture_handlers(register_contacts_routes, app)[
        ("GET", "/api/v1/telephone/contacts")
    ]
    request = MagicMock()
    request.query = {}
    response = await _run_with_loop_probe(
        handler,
        request,
        work_threads,
        progressed,
    )
    assert response.status == 200


@pytest.mark.asyncio
async def test_call_history_runs_off_event_loop():
    from meshchatx.src.backend.http.routes.telephone import register_telephone_routes

    progressed = threading.Event()
    work_threads: list[int] = []

    def slow_history(*_a, **_k):
        work_threads.append(threading.get_ident())
        _wait_for_loop_progress(progressed)
        return []

    app = SimpleNamespace(
        database=SimpleNamespace(
            telephone=SimpleNamespace(get_call_history=slow_history),
        ),
    )
    handler = _capture_handlers(register_telephone_routes, app)[
        ("GET", "/api/v1/telephone/history")
    ]
    request = MagicMock()
    request.query = {}
    response = await _run_with_loop_probe(
        handler,
        request,
        work_threads,
        progressed,
    )
    assert response.status == 200


@pytest.mark.asyncio
async def test_propagation_nodes_get_runs_off_event_loop():
    from meshchatx.src.backend.http.routes.lxmf import register_lxmf_routes

    progressed = threading.Event()
    work_threads: list[int] = []

    def slow_announces(*_a, **_k):
        work_threads.append(threading.get_ident())
        _wait_for_loop_progress(progressed)
        return []

    database = SimpleNamespace(
        announces=SimpleNamespace(
            get_announces=slow_announces,
            get_announces_for_identity_hashes=MagicMock(return_value=[]),
            index_announces_by_identity_aspect=MagicMock(return_value={}),
        ),
    )
    ctx = SimpleNamespace(
        running=True,
        database=database,
        identity=SimpleNamespace(hash=SimpleNamespace(hex=lambda: "11" * 16)),
        message_router=SimpleNamespace(propagation_destination=None),
        config=SimpleNamespace(
            display_name=Field("User"),
            lxmf_local_propagation_node_enabled=Field(False),
        ),
    )
    app = SimpleNamespace(
        current_context=ctx,
        get_local_propagation_node_stats=MagicMock(return_value=None),
    )
    handler = _capture_handlers(register_lxmf_routes, app)[
        ("GET", "/api/v1/lxmf/propagation-nodes")
    ]
    request = MagicMock()
    request.query = {}
    response = await _run_with_loop_probe(
        handler,
        request,
        work_threads,
        progressed,
    )
    assert response.status == 200


@pytest.mark.asyncio
async def test_lxmf_attachment_runs_off_event_loop():
    from meshchatx.src.backend.http.routes.lxmf import register_lxmf_routes

    progressed = threading.Event()
    work_threads: list[int] = []

    def slow_lookup(*_a, **_k):
        work_threads.append(threading.get_ident())
        _wait_for_loop_progress(progressed)
        return

    app = SimpleNamespace(
        database=SimpleNamespace(
            messages=SimpleNamespace(get_lxmf_message_by_hash=slow_lookup),
        ),
    )
    handler = _capture_handlers(register_lxmf_routes, app)[
        (
            "GET",
            "/api/v1/lxmf-messages/attachment/{message_hash}/{attachment_type}",
        )
    ]
    request = MagicMock()
    request.match_info = {"message_hash": "ab" * 16, "attachment_type": "image"}
    request.query = {}
    response = await _run_with_loop_probe(
        handler,
        request,
        work_threads,
        progressed,
    )
    assert response.status == 404


@pytest.mark.asyncio
async def test_plugin_storage_runs_off_event_loop():
    from meshchatx.src.backend.http.routes.plugins import register_plugins_routes
    from tests.backend.http_request_stubs import json_request

    progressed = threading.Event()
    work_threads: list[int] = []

    def slow_get_plugin(_plugin_id):
        work_threads.append(threading.get_ident())
        _wait_for_loop_progress(progressed)
        return {"id": "demo.plugin", "enabled": True}

    app = SimpleNamespace(
        plugins_enabled=True,
        plugin_manager=SimpleNamespace(
            get_plugin=slow_get_plugin,
            storage_get=MagicMock(return_value="stored"),
        ),
    )
    handler = _capture_handlers(register_plugins_routes, app)[
        ("POST", "/api/v1/plugins/{plugin_id}/storage")
    ]
    request = json_request({"action": "get", "key": "k"})
    request.match_info = {"plugin_id": "demo.plugin"}
    response = await _run_with_loop_probe(
        handler,
        request,
        work_threads,
        progressed,
    )
    assert response.status == 200


@pytest.mark.asyncio
async def test_send_message_identity_recall_runs_off_event_loop():
    app = ReticulumMeshChat.__new__(ReticulumMeshChat)
    app.current_context = MagicMock()
    ctx = app.current_context
    ctx.message_router = MagicMock()
    ctx.database = MagicMock()
    ctx.config = MagicMock()
    ctx.local_lxmf_destination = MagicMock()
    ctx.forwarding_manager = None
    ctx.identity = MagicMock()
    app._await_transport_path = AsyncMock()
    app._is_self_lxmf_destination = MagicMock(return_value=False)
    loop_thread = threading.get_ident()
    recall_threads: list[int] = []
    progressed = threading.Event()

    def slow_recall(_destination_hash):
        recall_threads.append(threading.get_ident())
        _wait_for_loop_progress(progressed)
        return

    app.recall_identity = slow_recall

    async def sibling():
        await asyncio.sleep(0)
        progressed.set()

    sibling_task = asyncio.create_task(sibling())
    with pytest.raises(LookupError, match="Could not recall destination identity"):
        await asyncio.wait_for(
            app.send_message(destination_hash="aa" * 16, content="hi"),
            timeout=2,
        )
    await sibling_task
    assert recall_threads
    assert recall_threads[0] != loop_thread


@pytest.mark.asyncio
async def test_failed_message_resend_db_runs_off_event_loop():
    import types

    from meshchatx.src.backend.auto_resend_guard import AutoResendCoordinator

    app = MagicMock()
    app._auto_resend_coordinator = AutoResendCoordinator()
    app._auto_resend_warned_at = {}
    app.resend_failed_messages_for_destination = types.MethodType(
        ReticulumMeshChat.resend_failed_messages_for_destination,
        app,
    )
    ctx = MagicMock()
    ctx.identity.hash.hex.return_value = "aa" * 16
    loop_thread = threading.get_ident()
    db_threads: list[int] = []
    progressed = threading.Event()

    def slow_failed(_lookup_hash):
        db_threads.append(threading.get_ident())
        _wait_for_loop_progress(progressed)
        return []

    ctx.database.messages.get_failed_messages_for_destination.side_effect = slow_failed
    app.get_lxmf_destination_hash_for_identity_hash.return_value = "bb" * 16

    async def sibling():
        await asyncio.sleep(0)
        progressed.set()

    sibling_task = asyncio.create_task(sibling())
    await asyncio.wait_for(
        app.resend_failed_messages_for_destination("bb" * 16, context=ctx),
        timeout=2,
    )
    await sibling_task
    assert db_threads
    assert db_threads[0] != loop_thread
