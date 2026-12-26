# SPDX-License-Identifier: 0BSD
"""Experimental WebTransport sidecar (optional aioquic). Shares live client bus."""

from __future__ import annotations

import asyncio
import contextlib
import inspect
import json
import logging
import time
from collections import deque
from email.utils import formatdate
from typing import Any

from meshchatx.src.env_utils import env_bool
from meshchatx.src.path_utils import is_loopback_bind_host

logger = logging.getLogger(__name__)

WT_PATH = "/meshchatx-live"
WT_REASON_DISABLED = "disabled"
WT_REASON_HTTP_ONLY = "http_only"
WT_REASON_AIOQUIC_MISSING = "aioquic_missing"
WT_REASON_BIND_FAILED = "bind_failed"
WT_REASON_LANDLOCK_UDP = "landlock_udp"
WT_REASON_UNSUPPORTED = "unsupported_platform"
WT_REASON_LISTENER_PENDING = "listener_pending"
WT_REASON_AUTH_REQUIRED = "auth_required"

CLOSED_REASONS = frozenset(
    {
        WT_REASON_DISABLED,
        WT_REASON_HTTP_ONLY,
        WT_REASON_AIOQUIC_MISSING,
        WT_REASON_BIND_FAILED,
        WT_REASON_LANDLOCK_UDP,
        WT_REASON_UNSUPPORTED,
        WT_REASON_LISTENER_PENDING,
        WT_REASON_AUTH_REQUIRED,
    },
)


def env_webtransport_enabled() -> bool:
    return env_bool("MESHCHAT_EXPERIMENTAL_WEBTRANSPORT")


def aioquic_available() -> bool:
    try:
        import aioquic  # type: ignore[import-not-found]  # noqa: F401

        return True
    except ImportError:
        return False


def aioquic_webtransport_server_capable() -> bool:
    """True when this aioquic build can run the experimental WT listener."""
    if not aioquic_available():
        return False
    try:
        from aioquic.asyncio import serve  # type: ignore[import-not-found]
        from aioquic.h3.connection import H3Connection  # type: ignore[import-not-found]

        if not callable(serve):
            return False
        sig = inspect.signature(H3Connection.__init__)
        return "enable_webtransport" in sig.parameters
    except ImportError:
        return False


def webtransport_udp_bind_host(http_host: str | None) -> str:
    """UDP listen host: loopback HTTP bind host only, else 127.0.0.1."""
    if is_loopback_bind_host(http_host):
        h = (http_host or "").strip()
        if not h or h.lower() == "localhost":
            return "127.0.0.1"
        if h.lower() in ("::1", "[::1]"):
            return "::1"
        return h
    return "127.0.0.1"


def webtransport_url_host(http_host: str | None) -> str:
    """Host segment for the advertised https URL."""
    if not is_loopback_bind_host(http_host):
        return "127.0.0.1"
    h = (http_host or "127.0.0.1").strip()
    if h.lower() == "localhost":
        return "127.0.0.1"
    if h in ("0.0.0.0", "::", "[::]"):  # noqa: S104
        return "127.0.0.1"
    return h


class WtClientAdapter:
    """Minimal send_str/close surface matching aiohttp WS clients for fan-out."""

    def __init__(self) -> None:
        self._queue: asyncio.Queue[str | None] = asyncio.Queue()
        self._closed = False
        self.transport_kind = "webtransport"

    async def send_str(self, data: str) -> None:
        if self._closed:
            raise RuntimeError("wt client closed")
        await self._queue.put(data)

    async def close(self, code: int = 1000) -> None:
        del code
        self._closed = True
        await self._queue.put(None)

    @property
    def closed(self) -> bool:
        return self._closed

    async def recv_outbound(self) -> str | None:
        return await self._queue.get()


class WebTransportSidecarState:
    """Runtime advertisement for /api/v1/status and debug."""

    __slots__ = (
        "cert_sha256_b64",
        "enabled_intent",
        "listen_host",
        "listen_port",
        "reason",
        "server_available",
        "task",
        "url",
    )

    def __init__(self) -> None:
        self.server_available = False
        self.reason: str | None = WT_REASON_DISABLED
        self.url: str | None = None
        self.cert_sha256_b64: str | None = None
        self.listen_host: str | None = None
        self.listen_port: int | None = None
        self.enabled_intent = False
        self.task: asyncio.Task | None = None

    def status_dict(self) -> dict[str, Any]:
        return {
            "experimental": True,
            "server_available": bool(self.server_available),
            "url": self.url,
            "cert_sha256_b64": self.cert_sha256_b64,
            "reason": self.reason if not self.server_available else None,
            "enabled_intent": bool(self.enabled_intent),
            "listen_host": self.listen_host,
            "listen_port": self.listen_port,
            "client_probe_supported": True,
        }


def build_webtransport_status(
    *,
    https_enabled: bool,
    sidecar_enabled: bool,
    env_enabled: bool,
    landlock_active: bool = False,
) -> WebTransportSidecarState:
    """Compute availability without binding. Used for status and startup decisions."""
    state = WebTransportSidecarState()
    state.enabled_intent = bool(sidecar_enabled or env_enabled)
    if not https_enabled:
        state.reason = WT_REASON_HTTP_ONLY
        return state
    if not state.enabled_intent:
        state.reason = WT_REASON_DISABLED
        return state
    if landlock_active:
        # UDP often blocked until rules allow it. Report clearly. Bind may still try.
        state.reason = WT_REASON_LANDLOCK_UDP
    if not aioquic_available():
        state.reason = WT_REASON_AIOQUIC_MISSING
        return state
    # Not bound yet
    state.reason = WT_REASON_DISABLED if not state.enabled_intent else None
    return state


async def _wt_feed_inbound_chunk(
    app, adapter: WtClientAdapter, buffer: str, chunk: str
) -> str:
    from meshchatx.src.backend.http.routes.websocket_upgrade import _ws_rate_gate
    from meshchatx.src.backend.websocket_runtime import (
        message_rate_cost,
        touch_client_activity,
    )

    objects, buf, errors = wt_frame_feed(buffer, chunk)
    counters = getattr(app, "ws_counters", None)
    for _err in errors:
        if counters is not None:
            counters.msgs_in += 1
        if not await _ws_rate_gate(app, adapter, 1.0) and adapter.closed:
            break
    for obj in objects:
        if adapter.closed:
            break
        touch_client_activity(adapter)
        if counters is not None:
            counters.msgs_in += 1
        msg_type = obj.get("type") if isinstance(obj, dict) else None
        cost = message_rate_cost(
            msg_type.strip() if isinstance(msg_type, str) else None
        )
        request_id = obj.get("request_id") if isinstance(obj, dict) else None
        if not await _ws_rate_gate(app, adapter, cost, request_id=request_id):
            if adapter.closed:
                break
            continue
        await app.on_websocket_data_received(adapter, obj)
    return buf


def _wt_outbound_bytes(message: str) -> bytes:
    try:
        parsed = json.loads(message)
    except json.JSONDecodeError:
        if message.endswith("\n"):
            return message.encode("utf-8")
        return (message + "\n").encode("utf-8")
    if isinstance(parsed, dict):
        return wt_frame_encode(parsed)
    if message.endswith("\n"):
        return message.encode("utf-8")
    return (message + "\n").encode("utf-8")


class _WtLiveSession:
    def __init__(
        self,
        *,
        app,
        connection,
        connect_stream_id: int,
        transmit: Any,
    ) -> None:
        self._app = app
        self._connection = connection
        self._connect_stream_id = connect_stream_id
        self._transmit = transmit
        self._queue: asyncio.Queue[Any] = asyncio.Queue()
        self._accepted = False
        self._closed = False
        self._pending_events: deque[Any] = deque()
        self._adapter: WtClientAdapter | None = None
        self._bidi_stream_id: int | None = None
        self._read_buffer = ""
        self._outbound_task: asyncio.Task | None = None

    def _accept_connect(self) -> None:
        headers = [
            (b":status", b"200"),
            (b"date", formatdate(time.time(), usegmt=True).encode()),
            (b"sec-webtransport-http3-draft", b"draft02"),
        ]
        self._connection.send_headers(
            stream_id=self._connect_stream_id, headers=headers
        )
        self._accepted = True
        self._transmit()
        while self._pending_events:
            self._queue.put_nowait(self._pending_events.popleft())

    def feed_http_event(self, event: Any) -> None:
        if self._closed:
            return
        if not self._accepted:
            self._pending_events.append(event)
            return
        self._queue.put_nowait(event)

    def _signal_disconnect(self) -> None:
        if not self._closed:
            self._closed = True
            self._queue.put_nowait(None)

    async def _outbound_loop(self, adapter: WtClientAdapter, stream_id: int) -> None:
        try:
            while not self._closed:
                msg = await adapter.recv_outbound()
                if msg is None:
                    break
                payload = _wt_outbound_bytes(msg)
                self._connection.quic_connection.send_stream_data(
                    stream_id=stream_id,
                    data=payload,
                )
                self._transmit()
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.debug("webtransport outbound loop ended", exc_info=True)

    async def _register_client(self, adapter: WtClientAdapter) -> bool:
        from meshchatx.src.backend.http.routes.websocket_upgrade import (
            _ws_upgrade_lock,
        )
        from meshchatx.src.backend.websocket_runtime import init_client_runtime

        if bool(getattr(self._app, "auth_enabled", False)):
            # HTTP/3 CONNECT on the sidecar cannot run aiohttp_session cookie
            # verification, so an authenticated live bus must not accept WT.
            return False
        max_clients = int(getattr(self._app, "max_websocket_clients", 64) or 64)
        async with _ws_upgrade_lock:
            if len(self._app.websocket_clients) >= max_clients:
                return False
            init_client_runtime(adapter)
            self._app.websocket_clients.append(adapter)
        with contextlib.suppress(Exception):
            await self._app.send_config_to_websocket_clients()
        with contextlib.suppress(Exception):
            await self._app.send_active_sessions_to_websocket_clients()
        return True

    async def _unregister_client(self, adapter: WtClientAdapter) -> None:
        with contextlib.suppress(ValueError):
            self._app.websocket_clients.remove(adapter)
        with contextlib.suppress(Exception):
            await adapter.close()
        detach = getattr(self._app, "_detach_active_session", None)
        if detach is not None:
            with contextlib.suppress(Exception):
                detach(adapter)
        with contextlib.suppress(Exception):
            await self._app.send_active_sessions_to_websocket_clients()

    async def _handle_stream_data(self, event: Any) -> None:
        if self._bidi_stream_id is None:
            self._bidi_stream_id = event.stream_id
            adapter = WtClientAdapter()
            if not await self._register_client(adapter):
                self._signal_disconnect()
                return
            self._adapter = adapter
            self._outbound_task = asyncio.create_task(
                self._outbound_loop(adapter, event.stream_id),
            )
        if event.stream_id != self._bidi_stream_id or self._adapter is None:
            return
        if event.data:
            try:
                chunk = event.data.decode("utf-8")
            except UnicodeDecodeError:
                return
            self._read_buffer = await _wt_feed_inbound_chunk(
                self._app,
                self._adapter,
                self._read_buffer,
                chunk,
            )
        if event.stream_ended:
            self._signal_disconnect()

    async def run(self) -> None:
        self._accept_connect()
        try:
            while not self._closed:
                item = await self._queue.get()
                if item is None:
                    break
                from aioquic.h3.events import (  # type: ignore[import-not-found]
                    DataReceived,
                    ResetReceived,
                    StopReceived,
                    WebTransportStreamDataReceived,
                )

                if isinstance(item, WebTransportStreamDataReceived):
                    await self._handle_stream_data(item)
                elif isinstance(item, DataReceived) and item.stream_ended:
                    self._signal_disconnect()
                elif isinstance(item, (ResetReceived, StopReceived)):
                    self._signal_disconnect()
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("webtransport session failed")
        finally:
            self._closed = True
            if self._outbound_task is not None:
                self._outbound_task.cancel()
                with contextlib.suppress(asyncio.CancelledError):
                    await self._outbound_task
            if self._adapter is not None:
                await self._unregister_client(self._adapter)


_MESHCHAT_WT_PROTOCOL: type | None = None


def _meshchat_wt_protocol_type():
    global _MESHCHAT_WT_PROTOCOL
    if _MESHCHAT_WT_PROTOCOL is not None:
        return _MESHCHAT_WT_PROTOCOL

    from aioquic.asyncio.protocol import QuicConnectionProtocol  # type: ignore[import-not-found]
    from aioquic.h3.connection import H3_ALPN, H3Connection  # type: ignore[import-not-found]
    from aioquic.h3.events import (  # type: ignore[import-not-found]
        DataReceived,
        HeadersReceived,
        ResetReceived,
        StopReceived,
        WebTransportStreamDataReceived,
    )
    from aioquic.quic.events import (  # type: ignore[import-not-found]
        ConnectionTerminated,
        ProtocolNegotiated,
    )

    class MeshchatWebTransportProtocol(QuicConnectionProtocol):
        """Per-connection HTTP/3 handler for the live WebTransport path."""

        def __init__(self, app, quic, stream_handler=None) -> None:
            super().__init__(quic, stream_handler=stream_handler)
            self._app = app
            self._http: H3Connection | None = None
            self._sessions: dict[int, _WtLiveSession] = {}
            self._session_tasks: set[asyncio.Task] = set()

        def _reject_connect(self, stream_id: int, *, status: bytes = b"404") -> None:
            http = self._http
            if http is None:
                return
            http.send_headers(
                stream_id=stream_id,
                headers=[(b":status", status)],
            )
            http.send_data(stream_id=stream_id, data=b"", end_stream=True)
            self.transmit()

        def _parse_connect(self, event) -> tuple[str, str | None, str]:
            method = ""
            path = ""
            protocol = None
            for header, value in event.headers:
                if header == b":method":
                    method = value.decode(errors="replace")
                elif header == b":path":
                    raw = value
                    if b"?" in raw:
                        path_bytes, _query = raw.split(b"?", maxsplit=1)
                    else:
                        path_bytes = raw
                    path = path_bytes.decode(errors="replace")
                elif header == b":protocol":
                    protocol = value.decode(errors="replace")
            return method, protocol, path

        def _route_http_event(self, event) -> None:
            if isinstance(event, HeadersReceived) and not event.is_trailers:
                method, protocol, path = self._parse_connect(event)
                if method == "CONNECT" and protocol == "webtransport":
                    if path != WT_PATH:
                        self._reject_connect(event.stream_id)
                        return
                    if bool(getattr(self._app, "auth_enabled", False)):
                        self._reject_connect(event.stream_id, status=b"401")
                        return
                    session = _WtLiveSession(
                        app=self._app,
                        connection=self._http,
                        connect_stream_id=event.stream_id,
                        transmit=self.transmit,
                    )
                    self._sessions[event.stream_id] = session
                    task = asyncio.create_task(session.run())
                    self._session_tasks.add(task)

                    def _done(t: asyncio.Task, sid: int = event.stream_id) -> None:
                        self._session_tasks.discard(t)
                        self._sessions.pop(sid, None)

                    task.add_done_callback(_done)
                else:
                    self._reject_connect(event.stream_id, status=b"405")
                return

            if isinstance(event, WebTransportStreamDataReceived):
                session = self._sessions.get(event.session_id)
                if session is not None:
                    session.feed_http_event(event)
                return

            stream_id = getattr(event, "stream_id", None)
            if stream_id is not None and stream_id in self._sessions:
                if isinstance(
                    event,
                    (DataReceived, HeadersReceived, ResetReceived, StopReceived),
                ):
                    self._sessions[stream_id].feed_http_event(event)

        def quic_event_received(self, event) -> None:
            if isinstance(event, ProtocolNegotiated):
                if event.alpn_protocol in H3_ALPN:
                    self._http = H3Connection(
                        self.quic_connection,
                        enable_webtransport=True,
                    )
            if self._http is not None:
                for http_event in self._http.handle_event(event):
                    self._route_http_event(http_event)
            if isinstance(event, ConnectionTerminated):
                for session in list(self._sessions.values()):
                    session._signal_disconnect()

    _MESHCHAT_WT_PROTOCOL = MeshchatWebTransportProtocol
    return _MESHCHAT_WT_PROTOCOL


def _make_meshchat_wt_protocol(app):
    protocol_cls = _meshchat_wt_protocol_type()

    def factory(quic, stream_handler=None):
        return protocol_cls(app, quic, stream_handler=stream_handler)

    return factory


async def _webtransport_listener(
    app,
    state: WebTransportSidecarState,
    *,
    cert_path,
    key_path,
    udp_host: str,
    port: int,
    display_host: str,
    landlock: bool,
) -> None:
    from aioquic.asyncio import serve  # type: ignore[import-not-found]
    from aioquic.h3.connection import H3_ALPN  # type: ignore[import-not-found]
    from aioquic.quic.configuration import QuicConfiguration  # type: ignore[import-not-found]

    quic_server = None
    try:
        configuration = QuicConfiguration(
            is_client=False,
            alpn_protocols=H3_ALPN,
        )
        configuration.load_cert_chain(str(cert_path), str(key_path))
        configuration.max_datagram_frame_size = 65535
        quic_server = await serve(
            udp_host,
            port,
            configuration=configuration,
            create_protocol=_make_meshchat_wt_protocol(app),
        )
        state.server_available = True
        state.reason = None
        state.url = f"https://{display_host}:{port}{WT_PATH}"
        logger.info("WebTransport listener active at %s", state.url)
        stop = asyncio.Event()
        try:
            await stop.wait()
        finally:
            stop.set()
    except asyncio.CancelledError:
        state.server_available = False
        raise
    except OSError:
        logger.exception("webtransport UDP bind failed on %s:%s", udp_host, port)
        state.server_available = False
        state.reason = WT_REASON_LANDLOCK_UDP if landlock else WT_REASON_BIND_FAILED
    except Exception:
        logger.exception("webtransport listener failed")
        state.server_available = False
        state.reason = WT_REASON_BIND_FAILED
    finally:
        if quic_server is not None:
            with contextlib.suppress(Exception):
                quic_server.close()


async def try_start_webtransport_sidecar(app) -> WebTransportSidecarState:
    """Start optional QUIC listener. Never raises into aiohttp boot."""
    state = getattr(app, "webtransport_state", None)
    if state is None:
        state = WebTransportSidecarState()
        app.webtransport_state = state

    https_enabled = bool(getattr(app, "use_https", False))
    cfg = None
    try:
        ctx = getattr(app, "current_context", None)
        cfg = getattr(ctx, "config", None) if ctx else None
        if cfg is None:
            cfg = getattr(app, "config", None)
    except Exception:
        cfg = None

    sidecar_cfg = False
    if cfg is not None:
        try:
            getter = getattr(cfg, "webtransport_sidecar_enabled", None)
            if getter is not None:
                sidecar_cfg = bool(getter.get())
        except Exception:
            sidecar_cfg = False

    env_on = env_webtransport_enabled()
    landlock = bool(getattr(app, "landlock_active", False))
    draft = build_webtransport_status(
        https_enabled=https_enabled,
        sidecar_enabled=sidecar_cfg,
        env_enabled=env_on,
        landlock_active=landlock,
    )
    state.enabled_intent = draft.enabled_intent
    if not draft.enabled_intent:
        state.server_available = False
        state.reason = WT_REASON_DISABLED
        return state
    if not https_enabled:
        state.server_available = False
        state.reason = WT_REASON_HTTP_ONLY
        return state
    if bool(getattr(app, "auth_enabled", False)):
        # Session cookies are verified on the aiohttp /ws upgrade. The QUIC
        # sidecar has no equivalent request object, so refuse to join the
        # live bus while password or OIDC auth is enabled.
        state.server_available = False
        state.reason = WT_REASON_AUTH_REQUIRED
        logger.warning(
            "WebTransport sidecar refused because authentication is enabled",
        )
        return state
    if not aioquic_available():
        state.server_available = False
        state.reason = WT_REASON_AIOQUIC_MISSING
        return state
    if not aioquic_webtransport_server_capable():
        logger.error(
            "aioquic is installed but lacks serve() or H3 enable_webtransport",
        )
        state.server_available = False
        state.reason = WT_REASON_UNSUPPORTED
        return state

    storage = getattr(app, "storage_path", None) or getattr(app, "storage_dir", None)
    if not storage:
        state.server_available = False
        state.reason = WT_REASON_UNSUPPORTED
        return state

    try:
        from meshchatx.src.backend.webtransport_cert import (
            ensure_webtransport_cert_pair,
        )

        cert_path, key_path, sha_b64 = ensure_webtransport_cert_pair(storage)
        state.cert_sha256_b64 = sha_b64
    except Exception:
        logger.exception("webtransport cert generation failed")
        state.server_available = False
        state.reason = WT_REASON_BIND_FAILED
        return state

    host = getattr(app, "listen_host", None) or "127.0.0.1"
    port = int(getattr(app, "listen_port", 0) or 0)
    if port <= 0:
        state.server_available = False
        state.reason = WT_REASON_BIND_FAILED
        return state

    udp_host = webtransport_udp_bind_host(host)
    display_host = webtransport_url_host(host)
    state.listen_host = host
    state.listen_port = port
    state.url = f"https://{display_host}:{port}{WT_PATH}"
    state.server_available = False
    state.reason = WT_REASON_LISTENER_PENDING

    prior = state.task
    if prior is not None and not prior.done():
        prior.cancel()
        with contextlib.suppress(asyncio.CancelledError, Exception):
            await prior
    state.task = asyncio.create_task(
        _webtransport_listener(
            app,
            state,
            cert_path=cert_path,
            key_path=key_path,
            udp_host=udp_host,
            port=port,
            display_host=display_host,
            landlock=landlock,
        ),
        name="webtransport-sidecar",
    )
    logger.info(
        "WebTransport experimental endpoint starting at %s (UDP %s:%s)",
        state.url,
        udp_host,
        port,
    )
    return state


def wt_frame_encode(obj: dict[str, Any]) -> bytes:
    return (json.dumps(obj, default=str) + "\n").encode("utf-8")


def wt_frame_feed(
    buffer: str, chunk: str, *, max_chars: int = 1024 * 1024
) -> tuple[list[dict], str, list[str]]:
    """Server-side newline JSON framing (mirrors frontend feedWtJsonLines)."""
    errors: list[str] = []
    buf = (buffer or "") + (chunk or "")
    if len(buf) > max_chars * 2:
        return [], "", ["frame_overflow"]
    objects: list[dict] = []
    while True:
        idx = buf.find("\n")
        if idx < 0:
            break
        line = buf[:idx]
        buf = buf[idx + 1 :]
        if not line:
            continue
        if len(line) > max_chars:
            errors.append("line_too_large")
            continue
        if "\0" in line:
            errors.append("embedded_nul")
            continue
        try:
            parsed = json.loads(line)
        except json.JSONDecodeError:
            errors.append("invalid_json")
            continue
        if isinstance(parsed, dict):
            objects.append(parsed)
        else:
            errors.append("not_object")
    return objects, buf, errors
