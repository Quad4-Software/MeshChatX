# SPDX-License-Identifier: 0BSD

import json
from datetime import UTC, datetime

from .messages_created_at import (
    _lxmf_canonical_created_at,
)
from .messages_schema import (
    _LXMF_ATTACHMENT_FLAG_KEYS,
    _LXMF_EXPORT_ONLY_KEYS,
    _LXMF_KEEP_IF_INCOMING_BLANK,
    _LXMF_OPTIONAL_UPSERT_FIELDS,
    _LXMF_UPSERT_FIELDS,
)


class MessageWriteMixin:
    def _lxmf_table_columns(self):
        if self._lxmf_columns_cache is None:
            rows = self.provider.fetchall("PRAGMA table_info(lxmf_messages)")
            self._lxmf_columns_cache = {row["name"] for row in rows}
        return self._lxmf_columns_cache

    def _lxmf_upsert_field_names(self):
        if self._lxmf_upsert_fields_cache is None:
            columns = self._lxmf_table_columns()
            self._lxmf_upsert_fields_cache = [
                field
                for field in _LXMF_UPSERT_FIELDS
                if field in columns or field not in _LXMF_OPTIONAL_UPSERT_FIELDS
            ]
        return self._lxmf_upsert_fields_cache

    @staticmethod
    def normalize_lxmf_message_for_import(data):
        if not isinstance(data, dict):
            data = dict(data)

        row = {
            key: value
            for key, value in data.items()
            if key not in _LXMF_EXPORT_ONLY_KEYS
        }

        message_hash = row.get("hash")
        if not message_hash or not isinstance(message_hash, str):
            return None

        source_hash = row.get("source_hash")
        destination_hash = row.get("destination_hash")
        if not source_hash or not destination_hash:
            return None

        if not row.get("peer_hash"):
            is_incoming = row.get("is_incoming")
            row["peer_hash"] = (
                source_hash if is_incoming in (1, True, "1") else destination_hash
            )

        fields_value = row.get("fields")
        if isinstance(fields_value, dict):
            row["fields"] = json.dumps(fields_value)
        elif isinstance(fields_value, str):
            stripped = fields_value.strip()
            if stripped.startswith("{") or stripped.startswith("["):
                try:
                    parsed = json.loads(stripped)
                    if isinstance(parsed, dict):
                        row["fields"] = json.dumps(parsed)
                except json.JSONDecodeError:
                    pass

        for key in (
            "is_incoming",
            "is_spam",
            "attachments_stripped",
            *_LXMF_ATTACHMENT_FLAG_KEYS,
        ):
            if key in row and isinstance(row[key], bool):
                row[key] = int(row[key])

        if row.get("progress") is None:
            row["progress"] = 0.0

        return row

    @staticmethod
    def _enrich_lxmf_message_list_cache(data: dict) -> dict:
        """Fill fields_meta and has_* so list/thread APIs avoid reading fields blobs."""
        needs_flags = any(data.get(key) is None for key in _LXMF_ATTACHMENT_FLAG_KEYS)
        needs_meta = not data.get("fields_meta")
        if not needs_flags and not needs_meta:
            return data

        from meshchatx.src.backend.lxmf_utils import (
            lxmf_fields_attachment_flags,
            lxmf_fields_without_attachment_bytes,
        )

        fields_value = data.get("fields")
        fields_dict = None
        if isinstance(fields_value, dict):
            fields_dict = fields_value
        elif isinstance(fields_value, str) and fields_value.strip():
            try:
                parsed = json.loads(fields_value)
                if isinstance(parsed, dict):
                    fields_dict = parsed
            except json.JSONDecodeError:
                fields_dict = None

        if fields_dict is None:
            fields_dict = {}

        if needs_flags:
            flags = lxmf_fields_attachment_flags(fields_dict)
            for key, value in flags.items():
                if data.get(key) is None:
                    data[key] = value

        if needs_meta:
            data["fields_meta"] = json.dumps(
                lxmf_fields_without_attachment_bytes(fields_dict),
            )

        return data

    def import_lxmf_messages(self, messages):
        imported = 0
        skipped = 0
        errors = []

        if not isinstance(messages, list):
            raise ValueError("messages must be an array")

        affected_peers = []
        with self._write_transaction():
            for index, message in enumerate(messages):
                try:
                    # Normalization must also be inside the guard: a row that
                    # raises there used to kill the whole import.
                    normalized = self.normalize_lxmf_message_for_import(message)
                except Exception as exc:
                    errors.append({"index": index, "hash": None, "error": str(exc)})
                    continue
                if normalized is None:
                    skipped += 1
                    continue
                try:
                    self.upsert_lxmf_message(normalized, refresh_summary=False)
                    imported += 1
                    peer_hash = normalized.get("peer_hash")
                    if isinstance(peer_hash, str) and peer_hash.strip():
                        affected_peers.append(peer_hash.strip())
                except Exception as exc:
                    errors.append(
                        {
                            "index": index,
                            "hash": normalized.get("hash"),
                            "error": str(exc),
                        },
                    )
            self.refresh_conversation_summaries_for_peers(affected_peers)

        return {
            "imported": imported,
            "skipped": skipped,
            "errors": errors,
        }

    def upsert_lxmf_message(self, data, *, refresh_summary=True):
        # Ensure data is a dict if it's a sqlite3.Row
        if not isinstance(data, dict):
            data = dict(data)

        data = self._enrich_lxmf_message_list_cache(data)

        fields = self._lxmf_upsert_field_names()

        columns = ", ".join(fields)
        placeholders = ", ".join(["?"] * len(fields))
        update_fields = [
            f
            for f in fields
            if f != "hash"
            and f
            not in (
                "timestamp",
                "created_at",
                "path_hops_at_send",
                "path_interface_at_send",
                "path_finding_measure",
                "path_row_hash_hex",
            )
        ]
        update_set = ", ".join(
            [self._lxmf_upsert_update_expr(field) for field in update_fields],
        )

        query = (
            f"INSERT INTO lxmf_messages ({columns}, created_at, updated_at) VALUES ({placeholders}, ?, ?) "  # nosec: BAN-B608
            f"ON CONFLICT(hash) DO UPDATE SET {update_set}, updated_at = EXCLUDED.updated_at"
        )

        params = []
        for field in fields:
            val = data.get(field)
            if field in ("fields", "fields_meta") and isinstance(val, dict):
                val = json.dumps(val)
            params.append(val)

        now_dt = datetime.now(UTC)
        now = now_dt.isoformat()
        created_at = data.get("created_at")
        updated_at = data.get("updated_at")
        if not isinstance(created_at, str) or not created_at.strip():
            created_at = _lxmf_canonical_created_at(fallback=now_dt)
        else:
            created_at = _lxmf_canonical_created_at(created_at, fallback=now_dt)
        if not isinstance(updated_at, str) or not updated_at.strip():
            updated_at = now
        params.append(created_at)
        params.append(updated_at)

        with self._write_transaction():
            self.provider.execute(query, params)
            peer_hash = data.get("peer_hash")
            if refresh_summary and isinstance(peer_hash, str) and peer_hash.strip():
                self.refresh_conversation_summary(peer_hash.strip())

    @staticmethod
    def _lxmf_upsert_update_expr(field: str) -> str:
        # A same-hash inbound delivery (replayed own message, self-delivery
        # via exotic routing) must not demote an outbound row to incoming or
        # repoint it at a different peer.
        if field in ("is_incoming", "peer_hash", "source_hash", "destination_hash"):
            return (
                f"{field} = CASE WHEN lxmf_messages.is_incoming = 0 "
                f"AND EXCLUDED.is_incoming = 1 "
                f"THEN lxmf_messages.{field} ELSE EXCLUDED.{field} END"
            )
        if field == "state":
            # An inbound copy of an outbound message carries the fresh-object
            # GENERATING state, so it must never touch the stored state. A
            # terminal state also must not regress to an in-flight one, matching
            # the update_lxmf_message_state guard.
            return (
                "state = CASE "
                "WHEN lxmf_messages.is_incoming = 0 AND EXCLUDED.is_incoming = 1 "
                "THEN lxmf_messages.state "
                "WHEN lxmf_messages.state IN ('delivered', 'rejected', 'cancelled', 'failed') "
                "AND EXCLUDED.state IN ('generating', 'outbound', 'sending', 'sent') "
                "THEN lxmf_messages.state "
                "ELSE EXCLUDED.state END"
            )
        if field in (
            "progress",
            "method",
            "delivery_attempts",
            "next_delivery_attempt_at",
        ):
            # Delivery tracking fields belong to the outbound lifecycle. An
            # inbound copy would reset them to fresh-object values.
            return (
                f"{field} = CASE WHEN lxmf_messages.is_incoming = 0 "
                f"AND EXCLUDED.is_incoming = 1 "
                f"THEN lxmf_messages.{field} ELSE EXCLUDED.{field} END"
            )
        if field not in _LXMF_KEEP_IF_INCOMING_BLANK:
            return f"{field} = EXCLUDED.{field}"
        if field in ("fields", "fields_meta"):
            return (
                f"{field} = CASE WHEN EXCLUDED.{field} IS NULL "
                f"OR EXCLUDED.{field} = '' OR EXCLUDED.{field} = '{{}}' "
                f"THEN lxmf_messages.{field} ELSE EXCLUDED.{field} END"
            )
        return (
            f"{field} = CASE WHEN EXCLUDED.{field} IS NULL OR EXCLUDED.{field} = '' "
            f"THEN lxmf_messages.{field} ELSE EXCLUDED.{field} END"
        )

    def set_lxmf_message_path_at_send_if_unset(
        self,
        message_hash,
        hops,
        interface_name,
    ):
        """Store Reticulum path snapshot once (send or receive). Never overwrites."""
        now = datetime.now(UTC).isoformat()
        self.provider.execute(
            "UPDATE lxmf_messages SET path_hops_at_send = ?, path_interface_at_send = ?, updated_at = ? "
            "WHERE hash = ? AND path_hops_at_send IS NULL",
            (hops, interface_name, now, message_hash),
        )

    # Outbound lifecycle is monotonic: generating -> outbound -> sending ->
    # sent -> delivered. Terminal states must not regress to in-flight ones.
    # a stale progress poll could otherwise flip delivered back to sent.
    _LXMF_TERMINAL_STATES = frozenset(
        {"delivered", "rejected", "cancelled", "failed"},
    )
    _LXMF_PROGRESS_STATES = frozenset(
        {"generating", "outbound", "sending", "sent"},
    )

    def update_lxmf_message_state(
        self,
        message_hash,
        state,
        progress,
        delivery_attempts,
        next_delivery_attempt_at,
        rssi=None,
        snr=None,
        quality=None,
        method=None,
    ):
        """Lightweight update for delivery-state changes only.

        Avoids re-serializing the full message (including base64 attachment
        data) which the heavy upsert_lxmf_message path does.
        """
        now = datetime.now(UTC).isoformat()
        with self._write_transaction():
            existing = self.provider.fetchone(
                "SELECT state FROM lxmf_messages WHERE hash = ?",
                (message_hash,),
            )
            if (
                existing
                and existing.get("state") in self._LXMF_TERMINAL_STATES
                and state in self._LXMF_PROGRESS_STATES
            ):
                # Keep the terminal state but still accept fresh progress,
                # delivery-attempt, and radio telemetry fields.
                state = existing["state"]
            if method is None:
                self.provider.execute(
                    "UPDATE lxmf_messages SET state = ?, progress = ?, "
                    "delivery_attempts = ?, next_delivery_attempt_at = ?, "
                    "rssi = ?, snr = ?, quality = ?, updated_at = ? "
                    "WHERE hash = ?",
                    (
                        state,
                        progress,
                        delivery_attempts,
                        next_delivery_attempt_at,
                        rssi,
                        snr,
                        quality,
                        now,
                        message_hash,
                    ),
                )
            else:
                self.provider.execute(
                    "UPDATE lxmf_messages SET state = ?, progress = ?, "
                    "delivery_attempts = ?, next_delivery_attempt_at = ?, "
                    "rssi = ?, snr = ?, quality = ?, method = ?, updated_at = ? "
                    "WHERE hash = ?",
                    (
                        state,
                        progress,
                        delivery_attempts,
                        next_delivery_attempt_at,
                        rssi,
                        snr,
                        quality,
                        method,
                        now,
                        message_hash,
                    ),
                )
            row = self.provider.fetchone(
                "SELECT peer_hash FROM lxmf_messages WHERE hash = ?",
                (message_hash,),
            )
            if row and row.get("peer_hash"):
                self.refresh_conversation_summary(row["peer_hash"])
