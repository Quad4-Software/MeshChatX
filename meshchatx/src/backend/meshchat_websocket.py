# SPDX-License-Identifier: 0BSD AND MIT

import asyncio
import json
import sys

from aiohttp import WSCloseCode

from meshchatx.src.backend.active_sessions import should_warn_multi_session
from meshchatx.src.backend.meshchat_app_collaborator import (
    AppBoundCollaborator,
    get_collaborator,
)


class Websocket(AppBoundCollaborator):
    def _broadcast_to_websocket_clients(self, payload: dict) -> None:
        """Thread-safe fire-and-forget broadcast from RNS callback threads."""
        try:
            run_async = sys.modules["meshchatx.meshchat"].AsyncUtils.run_async
            run_async(self.websocket_broadcast(payload))
        except Exception as e:
            print(f"websocket broadcast failed: {e}")

    def _on_rns_link_broadcast(self, payload: dict) -> None:
        self._broadcast_to_websocket_clients(payload)
        if payload.get("type") == "rns.link.event":
            plugin_manager = getattr(self, "plugin_manager", None)
            if plugin_manager is not None:
                plugin_manager.on_rns_link_event(payload)

    async def _websocket_broadcast_coalesced(self, payload: dict) -> None:
        await self.websocket_broadcast(payload, _skip_coalesce=True)

    async def _broadcast_websocket_message(self, data):
        """Compatibility wrapper: older call sites predating the rename."""
        await self.websocket_broadcast(data)

    async def websocket_broadcast(self, data, *, _skip_coalesce: bool = False):
        from meshchatx.src.backend.websocket_runtime import (
            WS_BROADCAST_SEND_TIMEOUT_SEC,
            client_allows_topic,
            send_str_on_client_loop,
            topic_for_type,
            touch_client_activity,
        )

        # Per-identity background loops share the meshchatx-async daemon loop
        # (IdentityContext.start_background_threads), so a broadcast awaited
        # from them lands on a foreign event loop. The broadcast lock, the
        # coalesce flush task, and the aiohttp send transports are all bound
        # to the main loop. Sending from here would interleave send_str calls
        # across loops and tear frames. Re-dispatch onto the main loop.
        main_loop = sys.modules["meshchatx.meshchat"].AsyncUtils.main_loop
        running_loop = asyncio.get_running_loop()
        if (
            isinstance(main_loop, asyncio.AbstractEventLoop)
            and main_loop is not running_loop
        ):
            if not main_loop.is_running():
                # Owning loop is gone (shutdown) or never came up. Falling
                # through would touch shared asyncio primitives bound to the
                # other loop and raise "bound to a different event loop".
                # No client can receive the broadcast at this point anyway.
                return
            future = asyncio.run_coroutine_threadsafe(
                self.websocket_broadcast(data, _skip_coalesce=_skip_coalesce),
                main_loop,
            )
            # Bound the wait so a loop that stops between the is_running()
            # check and scheduling cannot wedge this caller forever.
            try:
                await asyncio.wait_for(asyncio.wrap_future(future), timeout=30.0)
            except TimeoutError:
                future.cancel()
                print("websocket_broadcast: dispatch to main loop timed out")
            return

        if not getattr(self, "websocket_clients", None):
            return

        payload_obj = None
        if isinstance(data, dict):
            payload_obj = data
        elif isinstance(data, str):
            try:
                parsed = json.loads(data)
                if isinstance(parsed, dict):
                    payload_obj = parsed
            except (TypeError, ValueError, json.JSONDecodeError):
                payload_obj = None
        elif isinstance(data, list):
            data = json.dumps(data)

        if payload_obj is not None and not _skip_coalesce:
            coalesce = getattr(self, "_ws_coalesce", None)
            if coalesce is not None and coalesce.offer(dict(payload_obj)):
                return

        if payload_obj is None and not isinstance(data, str):
            data = json.dumps(data)

        msg_type = payload_obj.get("type") if payload_obj else None
        topic = topic_for_type(msg_type if isinstance(msg_type, str) else None)

        # Serialize seq stamping, list mutation, and sends together so the
        # stamped order matches the order clients observe. Fan-out sends run
        # in parallel so one slow client does not stall every other socket.
        sessions_changed = False
        async with self._websocket_broadcast_lock:
            if payload_obj is not None:
                seq_state = getattr(self, "ws_seq_state", None)
                if seq_state is not None:
                    await seq_state.stamp(payload_obj)
                data = json.dumps(payload_obj)
            clients = list(self.websocket_clients)
            targets = [c for c in clients if client_allows_topic(c, topic)]
        if not isinstance(data, str):
            data = json.dumps(data)

        async def _send_one(websocket_client):
            try:
                await send_str_on_client_loop(
                    websocket_client,
                    data,
                    timeout=WS_BROADCAST_SEND_TIMEOUT_SEC,
                )
                touch_client_activity(websocket_client)
                counters = getattr(self, "ws_counters", None)
                if counters is not None:
                    counters.msgs_out += 1
                return None
            except Exception as e:
                print(f"Failed to broadcast to websocket client: {e}")
                counters = getattr(self, "ws_counters", None)
                if counters is not None:
                    counters.broadcast_failures += 1
                    if isinstance(e, (TimeoutError, asyncio.TimeoutError)):
                        counters.slow_drops += 1
                return websocket_client

        results = await asyncio.gather(
            *[_send_one(c) for c in targets],
            return_exceptions=True,
        )
        dead = []
        for item in results:
            if isinstance(item, BaseException):
                continue
            if item is not None:
                dead.append(item)
        if dead:
            async with self._websocket_broadcast_lock:
                for client in dead:
                    try:
                        self.websocket_clients.remove(client)
                    except ValueError:
                        pass
                    if self._detach_active_session(client):
                        sessions_changed = True
            for client in dead:
                try:
                    await client.close(code=WSCloseCode.GOING_AWAY)
                except Exception:
                    pass
        if sessions_changed:
            await self.send_active_sessions_to_websocket_clients()

    async def on_websocket_binary_received(self, client, data: bytes):
        """Optional binary rns.link frames (msgpack). JSON path remains default."""
        if not getattr(client, "_meshchatx_binary_rns_link", False):
            return
        if not data or len(data) < 2:
            return
        try:
            import msgpack  # type: ignore[import-not-found]
        except ImportError:
            return
        try:
            decoded = msgpack.unpackb(data, raw=False)
        except Exception:
            from meshchatx.src.backend.websocket_runtime import send_ws_error

            await send_ws_error(
                client,
                message="Invalid binary frame",
                code="invalid_binary",
            )
            return
        if isinstance(decoded, dict):
            # The upgrade loop already priced this frame by type before
            # dispatch; nothing left to charge here.
            await self.on_websocket_data_received(client, decoded)

    def _detach_active_session(self, websocket_response) -> bool:
        session_id = getattr(websocket_response, "_meshchatx_session_id", None)
        if not session_id:
            return False
        try:
            delattr(websocket_response, "_meshchatx_session_id")
        except Exception:
            pass
        return self.active_sessions.remove(session_id)

    def get_active_sessions_payload(self) -> dict:
        snap = self.active_sessions.snapshot()
        warning_enabled = True
        try:
            cfg = getattr(self, "config", None)
            if cfg is not None and hasattr(cfg, "multi_session_warning_enabled"):
                warning_enabled = bool(cfg.multi_session_warning_enabled.get())
        except Exception:
            warning_enabled = True
        count = int(snap.get("count") or 0)
        sessions = list(snap.get("sessions") or [])
        return {
            "count": count,
            "sessions": sessions,
            "warning": should_warn_multi_session(count, warning_enabled, sessions),
            "warning_enabled": warning_enabled,
        }

    async def send_active_sessions_to_websocket_clients(self):
        payload = self.get_active_sessions_payload()
        payload["type"] = "app.sessions.updated"
        await self.websocket_broadcast(payload)

    async def send_config_to_websocket_clients(self, context=None, changed_keys=None):
        ctx = context or self.current_context
        if not ctx:
            return
        config_dict = self.get_config_dict(context=ctx)
        await self.websocket_broadcast(
            {
                "type": "config",
                "config": config_dict,
            },
        )
        keys = changed_keys
        if keys is None:
            keys = list(config_dict.keys()) if isinstance(config_dict, dict) else []
        await self.websocket_broadcast(
            {
                "type": "config.changed",
                "keys": keys,
            },
        )

    async def send_announced_to_websocket_clients(self, context=None):
        ctx = context or self.current_context
        if not ctx:
            return
        await self.websocket_broadcast(
            {
                "type": "announced",
                "identity_hash": ctx.identity_hash,
                "last_announced_at": ctx.config.last_announced_at.get(),
            },
        )

    async def _broadcast_blocked_destinations(self):
        try:
            blocked = self.database.misc.get_blocked_destinations()
            blocked_list = [
                {
                    "destination_hash": b["destination_hash"],
                    "created_at": b["created_at"],
                }
                for b in blocked
            ]
            await self.websocket_broadcast(
                {
                    "type": "blocked_destinations",
                    "blocked_destinations": blocked_list,
                },
            )
        except Exception as e:
            print(f"_broadcast_blocked_destinations: failed: {e}")


class ReticulumMeshChatWebsocketMixin:
    def _broadcast_to_websocket_clients(self, payload: dict) -> None:
        collab = get_collaborator(self, "websocket", Websocket)
        return Websocket._broadcast_to_websocket_clients(collab, payload)

    def _on_rns_link_broadcast(self, payload: dict) -> None:
        collab = get_collaborator(self, "websocket", Websocket)
        return Websocket._on_rns_link_broadcast(collab, payload)

    async def _websocket_broadcast_coalesced(self, payload: dict) -> None:
        collab = get_collaborator(self, "websocket", Websocket)
        return await Websocket._websocket_broadcast_coalesced(collab, payload)

    async def _broadcast_websocket_message(self, data):
        collab = get_collaborator(self, "websocket", Websocket)
        return await Websocket._broadcast_websocket_message(collab, data)

    async def websocket_broadcast(self, data, *, _skip_coalesce: bool = False):
        collab = get_collaborator(self, "websocket", Websocket)
        return await Websocket.websocket_broadcast(
            collab, data, _skip_coalesce=_skip_coalesce
        )

    async def on_websocket_binary_received(self, client, data: bytes):
        collab = get_collaborator(self, "websocket", Websocket)
        return await Websocket.on_websocket_binary_received(collab, client, data)

    def _detach_active_session(self, websocket_response) -> bool:
        collab = get_collaborator(self, "websocket", Websocket)
        return Websocket._detach_active_session(collab, websocket_response)

    def get_active_sessions_payload(self) -> dict:
        collab = get_collaborator(self, "websocket", Websocket)
        return Websocket.get_active_sessions_payload(collab)

    async def send_active_sessions_to_websocket_clients(self):
        collab = get_collaborator(self, "websocket", Websocket)
        return await Websocket.send_active_sessions_to_websocket_clients(collab)

    async def send_config_to_websocket_clients(self, context=None, changed_keys=None):
        collab = get_collaborator(self, "websocket", Websocket)
        return await Websocket.send_config_to_websocket_clients(
            collab, context, changed_keys
        )

    async def send_announced_to_websocket_clients(self, context=None):
        collab = get_collaborator(self, "websocket", Websocket)
        return await Websocket.send_announced_to_websocket_clients(collab, context)

    async def _broadcast_blocked_destinations(self):
        collab = get_collaborator(self, "websocket", Websocket)
        return await Websocket._broadcast_blocked_destinations(collab)
