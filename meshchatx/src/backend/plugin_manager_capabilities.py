# SPDX-License-Identifier: 0BSD

from __future__ import annotations

import json
import threading
from typing import Any

from meshchatx.src.backend.results import ok_result


class PluginManagerCapabilitiesMixin:
    def call_manager(
        self,
        plugin_id: str,
        capability: str,
        args: dict[str, Any],
    ) -> Any:
        record = self._require_plugin(plugin_id)
        if not record.enabled:
            raise PermissionError("plugin is disabled")
        if not self._permission_allowed(record, capability):
            raise PermissionError(f"capability not granted: {capability}")
        if capability == "destinationPath.read":
            return self._destination_path_read(args)
        if capability == "debugLog.read":
            return self._debug_log_read(args)
        if capability == "rnsLink.open":
            return self._rns_link_open(args)
        if capability == "rnsLink.identify":
            return self._rns_link_identify(args)
        if capability == "rnsLink.request":
            return self._rns_link_request(args)
        if capability == "rnsLink.send":
            return self._rns_link_send(args)
        if capability == "rnsLink.close":
            return self._rns_link_close(args)
        if capability == "status.read":
            return self._status_read(args)
        if capability == "contacts.read":
            return self._contacts_read(args)
        if capability == "nodes.read":
            return self._nodes_read(args)
        if capability == "conversations.list":
            return self._conversations_list(args)
        if capability == "messages.read":
            return self._messages_read(args)
        if capability == "message.send":
            return self._message_send(args)
        if capability == "telemetry.read":
            return self._telemetry_read(args)
        raise ValueError(f"unknown capability: {capability}")

    def _debug_log_read(self, args: dict[str, Any]) -> dict[str, Any]:
        """Read application debug logs with diagnostic redaction.

        Prefers the process-global in-memory handler, then the app's bound
        handler, then the on-disk debug_logs table.
        """
        from meshchatx.src.backend import persistent_log_handler as plh
        from meshchatx.src.backend.log_redaction import redact_diagnostic_text

        limit = max(1, min(int(args.get("limit") or 200), 500))
        search = args.get("search")
        level = args.get("level")
        module = args.get("module")

        handler = getattr(plh, "memory_log_handler", None)
        if handler is None and self.app is not None:
            handler = getattr(self.app, "memory_log_handler", None)

        if handler is not None:
            logs = handler.get_logs(
                limit=limit,
                search=search,
                level=level,
                module=module,
            )
            total = handler.get_total_count(
                search=search,
                level=level,
                module=module,
            )
        else:
            database = getattr(self.app, "database", None)
            if database is None or not hasattr(database, "debug_logs"):
                return {"logs": [], "total": 0, "limit": limit}
            logs = database.debug_logs.get_logs(
                limit=limit,
                search=search,
                level=level,
                module=module,
            )
            total = database.debug_logs.get_total_count(
                search=search,
                level=level,
                module=module,
            )

        redacted = []
        for entry in logs or []:
            if not isinstance(entry, dict):
                redacted.append(entry)
                continue
            copy = dict(entry)
            message = copy.get("message")
            if isinstance(message, str):
                copy["message"] = redact_diagnostic_text(message)
            redacted.append(copy)
        return {"logs": redacted, "total": total, "limit": limit}

    def _status_read(self, args: dict[str, Any]) -> dict[str, Any]:
        """Return a narrow, secret-free snapshot of application status."""
        from meshchatx.src.backend.privacy_mode import privacy_mode_enabled

        app = self.app
        counts: dict[str, int] = {}
        database = getattr(app, "database", None) if app is not None else None
        provider = getattr(database, "provider", None) if database is not None else None
        if provider is not None:
            for table in (
                "contacts",
                "announces",
                "lxmf_messages",
                "lxmf_telemetry",
            ):
                try:
                    row = provider.fetchone(f"SELECT COUNT(*) AS n FROM {table}")
                    counts[table] = int((row or {}).get("n") or 0)
                except Exception:
                    counts[table] = -1
        version = ""
        for attr in ("version", "app_version", "VERSION"):
            candidate = getattr(app, attr, None) if app is not None else None
            if candidate:
                version = str(candidate)
                break
        return ok_result(
            version=version,
            privacy_mode=privacy_mode_enabled(getattr(app, "config", None)),
            plugins_enabled=bool(getattr(app, "plugins_enabled", True)),
            counts=counts,
        )

    def _contacts_read(self, args: dict[str, Any]) -> dict[str, Any]:
        database = getattr(self.app, "database", None) if self.app else None
        contacts_dao = getattr(database, "contacts", None) if database else None
        if contacts_dao is None:
            raise RuntimeError("contacts store is not available")
        limit = max(1, min(int(args.get("limit") or 100), 500))
        try:
            offset = max(0, int(args.get("offset") or 0))
        except (TypeError, ValueError):
            offset = 0
        search = args.get("search")
        if search is not None and not isinstance(search, str):
            raise ValueError("search must be a string")
        rows = contacts_dao.get_contacts(
            search=search or None,
            limit=limit,
            offset=offset,
        )
        total = contacts_dao.get_contacts_count(search=search or None)
        contacts = [
            {key: row[key] for key in self._CONTACT_READ_FIELDS if key in row}
            for row in rows or []
            if isinstance(row, dict)
        ]
        return ok_result(
            contacts=contacts, total=int(total or 0), limit=limit, offset=offset
        )

    def _nodes_read(self, args: dict[str, Any]) -> dict[str, Any]:
        database = getattr(self.app, "database", None) if self.app else None
        announces_dao = getattr(database, "announces", None) if database else None
        if announces_dao is None:
            raise RuntimeError("announces store is not available")
        limit = max(1, min(int(args.get("limit") or 200), 500))
        try:
            offset = max(0, int(args.get("offset") or 0))
        except (TypeError, ValueError):
            offset = 0
        aspect = args.get("aspect")
        if aspect is not None and not isinstance(aspect, str):
            raise ValueError("aspect must be a string")
        rows = announces_dao.get_announces(
            aspect=aspect or None,
            limit=limit,
            offset=offset,
        )
        nodes = [
            {key: row[key] for key in self._ANNOUNCE_READ_FIELDS if key in row}
            for row in rows or []
            if isinstance(row, dict)
        ]
        return ok_result(nodes=nodes, limit=limit, offset=offset)

    def _conversations_list(self, args: dict[str, Any]) -> dict[str, Any]:
        handler = getattr(self.app, "message_handler", None) if self.app else None
        if handler is None:
            raise RuntimeError("message handler is not available")
        limit = max(1, min(int(args.get("limit") or 100), 500))
        try:
            offset = max(0, int(args.get("offset") or 0))
        except (TypeError, ValueError):
            offset = 0
        search = args.get("search")
        if search is not None and not isinstance(search, str):
            raise ValueError("search must be a string")
        local_hash = self._local_lxmf_hash()
        rows = handler.get_conversations(
            local_hash,
            search=search or None,
            limit=limit,
            offset=offset,
        )
        conversations = [self._sanitize_conversation_row(row) for row in rows or []]
        return ok_result(
            conversations=conversations,
            limit=limit,
            offset=offset,
        )

    _CONVERSATION_READ_FIELDS = (
        "id",
        "hash",
        "peer_hash",
        "state",
        "progress",
        "is_incoming",
        "title",
        "timestamp",
        "is_spam",
        "reply_to_hash",
        "has_image",
        "has_audio",
        "has_files",
        "has_reaction",
        "has_telemetry",
        "has_attachments",
        "contact_name",
        "custom_display_name",
        "peer_app_data",
        "is_contact",
        "failed_count",
        "folder_id",
        "folder_name",
        "created_at",
        "updated_at",
    )

    @staticmethod
    def _sanitize_conversation_row(row: Any) -> dict[str, Any]:
        if not isinstance(row, dict):
            return {}
        return {
            key: row[key]
            for key in PluginManagerCapabilitiesMixin._CONVERSATION_READ_FIELDS
            if key in row
        }

    def _messages_read(self, args: dict[str, Any]) -> dict[str, Any]:
        from meshchatx.src.backend.lxmf_utils import (
            convert_db_lxmf_message_to_dict,
        )

        handler = getattr(self.app, "message_handler", None) if self.app else None
        if handler is None:
            raise RuntimeError("message handler is not available")
        peer_hash = args.get("peer_hash") or args.get("destination_hash")
        if not isinstance(peer_hash, str) or not peer_hash:
            raise ValueError("peer_hash is required")
        limit = max(1, min(int(args.get("limit") or 50), 200))
        try:
            offset = max(0, int(args.get("offset") or 0))
        except (TypeError, ValueError):
            offset = 0
        local_hash = self._local_lxmf_hash()
        rows = handler.get_conversation_messages(
            local_hash,
            peer_hash,
            limit=limit,
            offset=offset,
        )
        messages = [
            convert_db_lxmf_message_to_dict(row, include_attachments=False)
            for row in rows or []
            if isinstance(row, dict)
        ]
        return ok_result(
            messages=messages,
            peer_hash=peer_hash,
            limit=limit,
            offset=offset,
        )

    def _local_lxmf_hash(self) -> str:
        destination = getattr(self.app, "local_lxmf_destination", None)
        digest = getattr(destination, "hash", None)
        if digest is None:
            return ""
        return digest.hex() if isinstance(digest, (bytes, bytearray)) else str(digest)

    def _message_send(self, args: dict[str, Any]) -> dict[str, Any]:
        from meshchatx.src.backend.demo_mode import demo_mode_active

        if self.app is None:
            raise RuntimeError("app is not available")
        if demo_mode_active(self.app):
            raise PermissionError("message sending is disabled in demo mode")
        send_message = getattr(self.app, "send_message", None)
        if send_message is None:
            raise RuntimeError("send_message is not available")
        destination_hash = args.get("destination_hash")
        if not isinstance(destination_hash, str) or not self._HEX_HASH_RE.match(
            destination_hash
        ):
            raise ValueError("destination_hash must be a 32-byte hex string")
        content = args.get("content")
        if isinstance(content, bytes):
            content = content.decode("utf-8", errors="replace")
        if not isinstance(content, str):
            raise ValueError("content must be a string")
        if (
            len(content.encode("utf-8", errors="replace"))
            > self._MESSAGE_SEND_MAX_CONTENT
        ):
            raise ValueError("content exceeds 128 KiB limit")
        title = args.get("title") or ""
        if not isinstance(title, str):
            raise ValueError("title must be a string")
        if len(title) > 500:
            raise ValueError("title exceeds 500 characters")
        reply_to_hash = args.get("reply_to_hash")
        if reply_to_hash is not None and (
            not isinstance(reply_to_hash, str)
            or not self._HEX_HASH_RE.match(reply_to_hash)
        ):
            raise ValueError("reply_to_hash must be a 32-byte hex string")
        self._await_rns_link_coro(
            send_message(
                destination_hash=destination_hash,
                content=content,
                title=title,
                reply_to_hash=reply_to_hash,
            ),
        )
        return ok_result(destination_hash=destination_hash)

    _TELEMETRY_READ_FIELDS = (
        "destination_hash",
        "timestamp",
        "telemetry",
        "physical_link",
        "updated_at",
    )

    @staticmethod
    def _shape_telemetry_row(row: Any) -> dict[str, Any]:
        """Shape a raw lxmf_telemetry row like the telemetry HTTP routes.

        The stored ``data`` column is a packed BLOB; returning it raw would
        both leak the encoding and break JSON serialization, so it is
        unpacked through Telemeter and only whitelisted fields survive.
        """
        from meshchatx.src.backend.telemetry_utils import Telemeter

        if not isinstance(row, dict):
            return {}
        telemetry = None
        try:
            telemetry = Telemeter.from_packed(row.get("data"))
        except Exception:
            telemetry = None
        physical_link = row.get("physical_link")
        if isinstance(physical_link, str):
            try:
                physical_link = json.loads(physical_link)
            except (TypeError, ValueError):
                physical_link = None
        shaped = {
            "destination_hash": row.get("destination_hash"),
            "timestamp": row.get("timestamp"),
            "telemetry": telemetry,
            "physical_link": physical_link,
            "updated_at": row.get("updated_at"),
        }
        return {
            key: shaped[key]
            for key in PluginManagerCapabilitiesMixin._TELEMETRY_READ_FIELDS
        }

    def _telemetry_read(self, args: dict[str, Any]) -> dict[str, Any]:
        database = getattr(self.app, "database", None) if self.app else None
        telemetry_dao = getattr(database, "telemetry", None) if database else None
        if telemetry_dao is None:
            raise RuntimeError("telemetry store is not available")
        destination_hash = args.get("destination_hash") or args.get("peer_hash")
        if destination_hash is not None and (
            not isinstance(destination_hash, str) or not destination_hash
        ):
            raise ValueError("destination_hash must be a string")
        if destination_hash:
            limit = max(1, min(int(args.get("limit") or 50), 200))
            try:
                offset = max(0, int(args.get("offset") or 0))
            except (TypeError, ValueError):
                offset = 0
            rows = telemetry_dao.get_telemetry_history(
                destination_hash,
                limit=limit,
                offset=offset,
            )
            return ok_result(
                telemetry=[self._shape_telemetry_row(row) for row in rows or []],
                destination_hash=destination_hash,
                limit=limit,
                offset=offset,
            )
        limit = max(1, min(int(args.get("limit") or 200), 500))
        rows = telemetry_dao.get_all_latest_telemetry()
        telemetry = [self._shape_telemetry_row(row) for row in rows or []]
        return ok_result(
            telemetry=telemetry[:limit],
            total=len(telemetry),
            limit=limit,
        )

    def _require_rns_link_manager(self):
        if not self.app:
            raise RuntimeError("app is not available")
        manager = getattr(self.app, "rns_link_manager", None)
        if manager is None:
            raise RuntimeError("rns_link_manager is not available")
        return manager

    @staticmethod
    def _parse_rns_link_args(args: dict[str, Any]) -> tuple[bytes, str]:
        dest_hex = args.get("destination_hash")
        aspect = args.get("aspect")
        if not isinstance(dest_hex, str) or not dest_hex:
            raise ValueError("destination_hash is required")
        if not isinstance(aspect, str) or not aspect:
            raise ValueError("aspect is required")
        try:
            return bytes.fromhex(dest_hex), aspect
        except ValueError as exc:
            raise ValueError("invalid destination_hash") from exc

    def _await_rns_link_coro(self, coro, *, timeout: float = 45.0):
        import asyncio

        from meshchatx.src.backend.async_utils import AsyncUtils

        loop = AsyncUtils.main_loop
        if loop is not None and loop.is_running():
            return asyncio.run_coroutine_threadsafe(coro, loop).result(timeout=timeout)
        try:
            asyncio.get_running_loop()
        except RuntimeError:
            return asyncio.run(coro)
        raise RuntimeError("event loop is not available")

    def _rns_link_open(self, args: dict[str, Any]) -> dict[str, Any]:
        dest_hash, aspect = self._parse_rns_link_args(args)
        manager = self._require_rns_link_manager()
        auto_identify = bool(args.get("auto_identify", False))
        link, identified, failure_reason = self._await_rns_link_coro(
            manager.open_link(
                dest_hash,
                aspect,
                auto_identify=auto_identify,
            ),
        )
        if link is None:
            return {
                "ok": False,
                "failure_reason": failure_reason or "unknown",
                "destination_hash": dest_hash.hex(),
                "aspect": aspect,
            }
        return ok_result(
            identified=identified,
            destination_hash=dest_hash.hex(),
            aspect=aspect,
        )

    def _rns_link_identify(self, args: dict[str, Any]) -> dict[str, Any]:
        dest_hash, aspect = self._parse_rns_link_args(args)
        manager = self._require_rns_link_manager()
        ok, failure_reason = manager.identify(dest_hash, aspect)
        return {
            "ok": ok,
            "failure_reason": failure_reason,
            "destination_hash": dest_hash.hex(),
            "aspect": aspect,
        }

    def _rns_link_request(self, args: dict[str, Any]) -> dict[str, Any]:
        import base64

        dest_hash, aspect = self._parse_rns_link_args(args)
        path = args.get("path")
        if not isinstance(path, str) or not path:
            raise ValueError("path is required")
        manager = self._require_rns_link_manager()
        link, _identified, failure_reason = self._await_rns_link_coro(
            manager.open_link(dest_hash, aspect, auto_identify=False),
        )
        if link is None:
            return {
                "ok": False,
                "failure_reason": failure_reason or "unknown",
                "destination_hash": dest_hash.hex(),
                "aspect": aspect,
            }

        data_b64 = args.get("data_b64")
        try:
            body_bytes = base64.b64decode(data_b64, validate=True) if data_b64 else None
        except Exception as exc:
            raise ValueError("invalid data_b64") from exc
        if body_bytes is None or len(body_bytes) == 0:
            link_request_data = None
        else:
            from RNS.vendor import umsgpack

            try:
                link_request_data = umsgpack.unpackb(body_bytes)
            except Exception as exc:
                raise ValueError(f"data_msgpack_decode_failed: {exc}") from exc

        timeout = args.get("timeout")
        if timeout is not None:
            try:
                timeout = float(timeout)
            except (TypeError, ValueError):
                timeout = None
            else:
                timeout = max(1.0, min(timeout, 120.0))
        done = threading.Event()
        result: dict[str, Any] = {
            "ok": False,
            "destination_hash": dest_hash.hex(),
            "aspect": aspect,
        }

        def on_response(request_receipt):
            raw = request_receipt.response
            from RNS.vendor import umsgpack

            try:
                if hasattr(raw, "read") and not isinstance(raw, (bytes, bytearray)):
                    raw_to_pack = raw.read()
                else:
                    raw_to_pack = raw
                result["body_b64"] = base64.b64encode(
                    umsgpack.packb(raw_to_pack),
                ).decode("ascii")
                result["ok"] = True
            except Exception as exc:
                result["failure_reason"] = f"response_encode_failed: {exc}"
            done.set()

        def on_failed(_receipt=None):
            result["failure_reason"] = "request_failed"
            done.set()

        def on_progress(_receipt):
            return

        try:
            manager.request(
                dest_hash,
                aspect,
                path,
                link_request_data,
                response_callback=on_response,
                failed_callback=on_failed,
                progress_callback=on_progress,
                timeout=timeout,
            )
        except Exception as exc:
            return {
                "ok": False,
                "failure_reason": f"request_dispatch_failed: {exc}",
                "destination_hash": dest_hash.hex(),
                "aspect": aspect,
            }

        wait_timeout = float(timeout) if timeout is not None else 30.0
        if not done.wait(timeout=max(wait_timeout, 1.0) + 5.0):
            result["failure_reason"] = "request_timeout"
        return result

    def _rns_link_send(self, args: dict[str, Any]) -> dict[str, Any]:
        import base64

        dest_hash, aspect = self._parse_rns_link_args(args)
        manager = self._require_rns_link_manager()
        payload_b64 = args.get("payload_b64", "")
        try:
            payload = (
                base64.b64decode(payload_b64, validate=True) if payload_b64 else b""
            )
        except Exception as exc:
            raise ValueError("invalid payload_b64") from exc
        ok, failure_reason = manager.send_packet(dest_hash, aspect, payload)
        return {
            "ok": ok,
            "failure_reason": failure_reason,
            "destination_hash": dest_hash.hex(),
            "aspect": aspect,
        }

    def _rns_link_close(self, args: dict[str, Any]) -> dict[str, Any]:
        dest_hash, aspect = self._parse_rns_link_args(args)
        manager = self._require_rns_link_manager()
        ok = manager.close(dest_hash, aspect)
        return {
            "ok": ok,
            "failure_reason": None if ok else "no_active_link",
            "destination_hash": dest_hash.hex(),
            "aspect": aspect,
        }

    def on_rns_link_event(self, payload: dict[str, Any]) -> None:
        if not self._plugins_runtime_enabled():
            return
        event_payload = {
            "event": payload.get("event"),
            "destination_hash": payload.get("destination_hash"),
            "aspect": payload.get("aspect"),
            "payload_b64": payload.get("payload_b64"),
        }
        for record in list(self._plugins.values()):
            if record.enabled and self._hook_allowed(record, "rns.link.event"):
                self.dispatch_hook(record.id, "rns.link.event", event_payload)

    def _destination_path_read(self, args: dict[str, Any]) -> dict[str, Any]:
        if not self.app or not getattr(self.app, "reticulum", None):
            return {"paths": [], "total": 0, "responsive": 0, "unresponsive": 0}
        search = args.get("search")
        try:
            limit = int(args.get("limit") or 200)
        except (TypeError, ValueError):
            limit = 200
        limit = max(1, min(limit, 1000))
        handler = getattr(self.app, "rnpath_handler", None)
        if handler:
            result = handler.get_path_table(
                search=str(search).strip() if search else None,
                limit=limit,
            )
            paths = [
                {
                    "destination_hash": entry["hash"],
                    "hops": entry["hops"],
                    "via": entry.get("via"),
                    "interface": entry.get("interface"),
                    "state": entry.get("state"),
                    "timestamp": entry.get("timestamp"),
                }
                for entry in result.get("table", [])
            ]
            return {
                "paths": paths,
                "total": result.get("total", len(paths)),
                "responsive": result.get("responsive", 0),
                "unresponsive": result.get("unresponsive", 0),
            }
        destination_hash = args.get("destination_hash")
        paths: list[dict[str, Any]] = []
        reticulum = self.app.reticulum
        if destination_hash:
            hashes = [destination_hash]
        else:
            hashes = []
            try:
                table = reticulum.get_path_table()
                hashes = [
                    entry.get("destination_hash")
                    for entry in table
                    if entry.get("destination_hash")
                ]
            except Exception:
                hashes = []
        hops_to = None
        try:
            import RNS

            hops_to = getattr(RNS.Transport, "hops_to", None)
        except Exception:
            hops_to = None
        for item in hashes:
            if not item:
                continue
            try:
                raw = bytes.fromhex(item) if isinstance(item, str) else item
                hops = hops_to(raw) if hops_to is not None else None
                paths.append({"destination_hash": item, "hops": hops})
            except Exception:
                paths.append({"destination_hash": item, "hops": None})
        return {
            "paths": paths,
            "total": len(paths),
            "responsive": 0,
            "unresponsive": 0,
        }
