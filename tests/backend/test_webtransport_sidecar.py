# SPDX-License-Identifier: 0BSD

"""WebTransport sidecar status and framing references."""

from __future__ import annotations

import asyncio
import contextlib
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from meshchatx.src.backend.webtransport_sidecar import (
    CLOSED_REASONS,
    WT_PATH,
    WT_REASON_AIOQUIC_MISSING,
    WT_REASON_AUTH_REQUIRED,
    WT_REASON_DISABLED,
    WT_REASON_HTTP_ONLY,
    WT_REASON_LANDLOCK_UDP,
    WT_REASON_LISTENER_PENDING,
    WtClientAdapter,
    _wt_feed_inbound_chunk,
    _WtLiveSession,
    aioquic_webtransport_server_capable,
    build_webtransport_status,
    try_start_webtransport_sidecar,
    webtransport_udp_bind_host,
    wt_frame_encode,
    wt_frame_feed,
)


def test_status_disabled_by_default():
    state = build_webtransport_status(
        https_enabled=True,
        sidecar_enabled=False,
        env_enabled=False,
    )
    assert state.server_available is False
    assert state.reason == WT_REASON_DISABLED
    assert state.reason in CLOSED_REASONS


def test_status_http_only():
    state = build_webtransport_status(
        https_enabled=False,
        sidecar_enabled=True,
        env_enabled=True,
    )
    assert state.reason == WT_REASON_HTTP_ONLY


def test_status_dict_shape():
    state = build_webtransport_status(
        https_enabled=True,
        sidecar_enabled=False,
        env_enabled=False,
    )
    d = state.status_dict()
    assert d["experimental"] is True
    assert d["server_available"] is False
    assert d["client_probe_supported"] is True


@given(
    obj=st.fixed_dictionaries(
        {
            "type": st.sampled_from(["ping", "announce", "error"]),
            "n": st.integers(min_value=0, max_value=1000),
        },
    ),
)
@settings(max_examples=40, deadline=None)
def test_wt_frame_round_trip(obj):
    raw = wt_frame_encode(obj).decode("utf-8")
    objects, buf, errors = wt_frame_feed("", raw)
    assert errors == []
    assert buf == ""
    assert objects == [obj]


def test_wt_frame_rejects_oversize_line():
    huge = '{"type":"' + ("a" * (1024 * 1024 + 10)) + '"}\n'
    objects, _buf, errors = wt_frame_feed("", huge)
    assert objects == []
    assert "line_too_large" in errors


def test_wt_frame_rejects_nul():
    _objects, _buf, errors = wt_frame_feed("", '{"type":"x\x00"}\n')
    assert "embedded_nul" in errors or "invalid_json" in errors


def test_webtransport_udp_bind_all_interfaces_uses_loopback():
    assert webtransport_udp_bind_host("0.0.0.0") == "127.0.0.1"
    assert webtransport_udp_bind_host("192.168.1.5") == "127.0.0.1"


def test_aioquic_capability_probe():
    capable = aioquic_webtransport_server_capable()
    if capable:
        from aioquic.asyncio import serve  # type: ignore[import-untyped]
        from aioquic.h3.connection import H3Connection  # type: ignore[import-untyped]

        assert callable(serve)
        assert "enable_webtransport" in H3Connection.__init__.__annotations__


@pytest.mark.asyncio
async def test_try_start_available_only_after_udp_bind(tmp_path, monkeypatch):
    if not aioquic_webtransport_server_capable():
        pytest.skip("aioquic WebTransport server APIs unavailable")

    bound = asyncio.Event()

    async def fake_serve(host, port, **kwargs):
        bound.set()
        return MagicMock(close=MagicMock())

    import meshchatx.src.backend.webtransport_sidecar as wt_mod

    monkeypatch.setattr(wt_mod, "aioquic_available", lambda: True)
    monkeypatch.setattr(wt_mod, "aioquic_webtransport_server_capable", lambda: True)
    monkeypatch.setattr("aioquic.asyncio.serve", fake_serve)

    cfg = SimpleNamespace(
        webtransport_sidecar_enabled=SimpleNamespace(get=lambda: True),
    )
    app = SimpleNamespace(
        use_https=True,
        landlock_active=False,
        storage_path=str(tmp_path),
        listen_host="127.0.0.1",
        listen_port=9443,
        config=cfg,
        current_context=None,
        websocket_clients=[],
        webtransport_state=None,
    )

    state = await try_start_webtransport_sidecar(app)
    assert state.reason == WT_REASON_LISTENER_PENDING
    assert state.server_available is False

    await asyncio.wait_for(bound.wait(), timeout=2.0)
    for _ in range(100):
        if app.webtransport_state.server_available:
            break
        await asyncio.sleep(0.01)

    assert app.webtransport_state.server_available is True
    assert app.webtransport_state.reason is None
    assert app.webtransport_state.url is not None
    assert app.webtransport_state.url.startswith("https://127.0.0.1:")
    assert WT_PATH in app.webtransport_state.url

    app.webtransport_state.task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await app.webtransport_state.task


@pytest.mark.asyncio
async def test_try_start_udp_host_when_http_binds_all(tmp_path, monkeypatch):
    if not aioquic_webtransport_server_capable():
        pytest.skip("aioquic WebTransport server APIs unavailable")

    seen: dict[str, str] = {}

    async def fake_serve(host, port, **kwargs):
        seen["host"] = host
        return MagicMock(close=MagicMock())

    import meshchatx.src.backend.webtransport_sidecar as wt_mod

    monkeypatch.setattr(wt_mod, "aioquic_available", lambda: True)
    monkeypatch.setattr(wt_mod, "aioquic_webtransport_server_capable", lambda: True)
    monkeypatch.setattr("aioquic.asyncio.serve", fake_serve)

    cfg = SimpleNamespace(
        webtransport_sidecar_enabled=SimpleNamespace(get=lambda: True),
    )
    app = SimpleNamespace(
        use_https=True,
        landlock_active=False,
        storage_path=str(tmp_path),
        listen_host="0.0.0.0",
        listen_port=9444,
        config=cfg,
        current_context=None,
        websocket_clients=[],
        webtransport_state=None,
    )

    await try_start_webtransport_sidecar(app)
    await asyncio.sleep(0.05)
    assert seen.get("host") == "127.0.0.1"

    if app.webtransport_state.task is not None:
        app.webtransport_state.task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await app.webtransport_state.task


@pytest.mark.asyncio
async def test_wt_inbound_chunk_dispatches_websocket_handler():
    adapter = WtClientAdapter()
    app = SimpleNamespace(on_websocket_data_received=AsyncMock())
    payload = {"type": "ping", "n": 1}
    line = wt_frame_encode(payload).decode("utf-8")
    buf = await _wt_feed_inbound_chunk(app, adapter, "", line)
    assert buf == ""
    app.on_websocket_data_received.assert_awaited_once_with(adapter, payload)


@pytest.mark.asyncio
async def test_try_start_aioquic_missing(tmp_path, monkeypatch):
    import meshchatx.src.backend.webtransport_sidecar as wt_mod

    monkeypatch.setattr(wt_mod, "aioquic_available", lambda: False)

    app = SimpleNamespace(
        use_https=True,
        landlock_active=False,
        storage_path=str(tmp_path),
        listen_host="127.0.0.1",
        listen_port=9443,
        config=SimpleNamespace(
            webtransport_sidecar_enabled=SimpleNamespace(get=lambda: True),
        ),
        current_context=None,
        webtransport_state=None,
    )
    state = await try_start_webtransport_sidecar(app)
    assert state.server_available is False
    assert state.reason == WT_REASON_AIOQUIC_MISSING


@pytest.mark.asyncio
async def test_try_start_landlock_bind_failure(tmp_path, monkeypatch):
    import meshchatx.src.backend.webtransport_sidecar as wt_mod

    async def fail_serve(host, port, **kwargs):
        raise OSError("operation not permitted")

    monkeypatch.setattr(wt_mod, "aioquic_available", lambda: True)
    monkeypatch.setattr(wt_mod, "aioquic_webtransport_server_capable", lambda: True)
    monkeypatch.setattr("aioquic.asyncio.serve", fail_serve)

    app = SimpleNamespace(
        use_https=True,
        landlock_active=True,
        storage_path=str(tmp_path),
        listen_host="127.0.0.1",
        listen_port=9445,
        config=SimpleNamespace(
            webtransport_sidecar_enabled=SimpleNamespace(get=lambda: True),
        ),
        current_context=None,
        websocket_clients=[],
        webtransport_state=None,
    )
    await try_start_webtransport_sidecar(app)
    await asyncio.sleep(0.05)
    assert app.webtransport_state.server_available is False
    assert app.webtransport_state.reason == WT_REASON_LANDLOCK_UDP


@pytest.mark.asyncio
async def test_try_start_refuses_when_auth_enabled(tmp_path, monkeypatch):
    import meshchatx.src.backend.webtransport_sidecar as wt_mod

    monkeypatch.setattr(wt_mod, "aioquic_available", lambda: True)
    monkeypatch.setattr(wt_mod, "aioquic_webtransport_server_capable", lambda: True)

    app = SimpleNamespace(
        use_https=True,
        landlock_active=False,
        storage_path=str(tmp_path),
        listen_host="127.0.0.1",
        listen_port=9446,
        auth_enabled=True,
        config=SimpleNamespace(
            webtransport_sidecar_enabled=SimpleNamespace(get=lambda: True),
        ),
        current_context=None,
        websocket_clients=[],
        webtransport_state=None,
    )
    state = await try_start_webtransport_sidecar(app)
    assert state.server_available is False
    assert state.reason == WT_REASON_AUTH_REQUIRED
    assert state.reason in CLOSED_REASONS
    assert app.websocket_clients == []


@pytest.mark.asyncio
async def test_register_client_rejects_unauthenticated_when_auth_enabled():
    app = SimpleNamespace(
        auth_enabled=True,
        max_websocket_clients=64,
        websocket_clients=[],
        send_config_to_websocket_clients=AsyncMock(),
        send_active_sessions_to_websocket_clients=AsyncMock(),
        on_websocket_data_received=AsyncMock(),
    )
    session = _WtLiveSession(
        app=app,
        connection=MagicMock(),
        connect_stream_id=1,
        transmit=lambda: None,
    )
    adapter = WtClientAdapter()
    registered = await session._register_client(adapter)
    assert registered is False
    assert adapter not in app.websocket_clients
    app.send_config_to_websocket_clients.assert_not_awaited()
    app.send_active_sessions_to_websocket_clients.assert_not_awaited()


@pytest.mark.asyncio
async def test_stream_does_not_broadcast_config_when_auth_enabled():
    app = SimpleNamespace(
        auth_enabled=True,
        max_websocket_clients=64,
        websocket_clients=[],
        send_config_to_websocket_clients=AsyncMock(),
        send_active_sessions_to_websocket_clients=AsyncMock(),
        on_websocket_data_received=AsyncMock(),
        websocket_broadcast=MagicMock(),
    )
    session = _WtLiveSession(
        app=app,
        connection=MagicMock(),
        connect_stream_id=1,
        transmit=lambda: None,
    )
    event = SimpleNamespace(
        stream_id=4,
        data=b'{"type":"lxmf.delivery"}\n',
        stream_ended=False,
    )
    await session._handle_stream_data(event)
    assert app.websocket_clients == []
    app.send_config_to_websocket_clients.assert_not_awaited()
    app.on_websocket_data_received.assert_not_awaited()
    app.websocket_broadcast.assert_not_called()
