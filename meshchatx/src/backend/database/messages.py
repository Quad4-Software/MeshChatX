# SPDX-License-Identifier: 0BSD

import json
import math
from contextlib import contextmanager
from datetime import UTC, datetime

from .provider import DatabaseProvider, clamp_limit_offset

_LXMF_UPSERT_FIELDS = (
    "hash",
    "source_hash",
    "destination_hash",
    "peer_hash",
    "state",
    "progress",
    "is_incoming",
    "method",
    "delivery_attempts",
    "next_delivery_attempt_at",
    "title",
    "content",
    "fields",
    "fields_meta",
    "has_image",
    "has_audio",
    "has_files",
    "has_reaction",
    "has_telemetry",
    "timestamp",
    "rssi",
    "snr",
    "quality",
    "is_spam",
    "reply_to_hash",
    "attachments_stripped",
    "path_hops_at_send",
    "path_interface_at_send",
    "path_finding_measure",
    "path_row_hash_hex",
)
_LXMF_OPTIONAL_UPSERT_FIELDS = frozenset(
    {
        "attachments_stripped",
        "fields_meta",
        "has_image",
        "has_audio",
        "has_files",
        "has_reaction",
        "has_telemetry",
    },
)
_LXMF_EXPORT_ONLY_KEYS = frozenset({"id", "lxmf_icon"})
_LXMF_KEEP_IF_INCOMING_BLANK = frozenset(
    {
        "content",
        "title",
        "fields",
        "fields_meta",
    },
)
_LXMF_ATTACHMENT_FLAG_KEYS = (
    "has_image",
    "has_audio",
    "has_files",
    "has_reaction",
    "has_telemetry",
)
_LXMF_CANONICAL_CREATED_AT_FMT = "%Y-%m-%dT%H:%M:%S.%f+00:00"
_LXMF_RETENTION_CHUNK = 500


def _lxmf_created_at_epoch(raw) -> float | None:
    """Epoch seconds for a created_at value, or None when unparseable."""
    if raw is None or raw == "" or isinstance(raw, bool):
        return None
    if isinstance(raw, (int, float)):
        val = float(raw)
        return val if math.isfinite(val) else None
    if isinstance(raw, datetime):
        dt = raw
    else:
        try:
            dt = datetime.fromisoformat(str(raw))
        except (TypeError, ValueError):
            return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    try:
        epoch = dt.timestamp()
    except (OverflowError, OSError, ValueError):
        return None
    return epoch if math.isfinite(epoch) else None


def _lxmf_canonical_created_at(raw=None, *, fallback=None) -> str:
    """Return created_at as UTC ISO-8601 with microseconds and +00:00."""
    epoch = _lxmf_created_at_epoch(raw) if raw not in (None, "") else None
    if epoch is not None:
        try:
            return datetime.fromtimestamp(epoch, UTC).strftime(
                _LXMF_CANONICAL_CREATED_AT_FMT,
            )
        except (OverflowError, OSError, ValueError):
            pass
    dt = fallback if isinstance(fallback, datetime) else datetime.now(UTC)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    else:
        dt = dt.astimezone(UTC)
    return dt.strftime(_LXMF_CANONICAL_CREATED_AT_FMT)


def _lxmf_created_at_cutoff_iso(cutoff_ts: float) -> str:
    try:
        return datetime.fromtimestamp(float(cutoff_ts), UTC).strftime(
            _LXMF_CANONICAL_CREATED_AT_FMT,
        )
    except (OverflowError, OSError, ValueError, TypeError):
        if isinstance(cutoff_ts, (int, float)) and cutoff_ts > 0:
            return "9999-12-31T23:59:59.999999+00:00"
        return ""


class MessageDAO:
    def __init__(self, provider: DatabaseProvider):
        self.provider = provider
        self._lxmf_columns_cache = None
        self._lxmf_upsert_fields_cache = None
        self._conversation_page_columns_cache = None

    def _provider_in_transaction(self) -> bool:
        try:
            return self.provider.connection.in_transaction is True
        except Exception:
            return False

    @contextmanager
    def _write_transaction(self):
        """Hold BEGIN IMMEDIATE unless this thread is already in a transaction.

        Provider.__exit__ always commits or rolls back, so a nested
        with self.provider block would finish the outer unit of work early.
        """
        if self._provider_in_transaction():
            yield
            return
        with self.provider:
            yield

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

    def refresh_conversation_summary(self, peer_hash):
        """Rebuild the materialized list row for one peer.

        Conversation list queries read lxmf_conversation_summaries so they do
        not GROUP BY the full messages table on every refresh.
        """
        if not peer_hash or not isinstance(peer_hash, str):
            return
        peer_hash = peer_hash.strip()
        if not peer_hash:
            return
        row = self.provider.fetchone(
            """
            SELECT
                id, hash, source_hash, destination_hash, peer_hash, state, progress,
                is_incoming, title,
                substr(COALESCE(content, ''), 1, 240) AS content_preview,
                timestamp, is_spam, reply_to_hash, created_at, updated_at,
                COALESCE(has_image, 0) AS has_image,
                COALESCE(has_audio, 0) AS has_audio,
                COALESCE(has_files, 0) AS has_files,
                COALESCE(has_reaction, 0) AS has_reaction,
                COALESCE(has_telemetry, 0) AS has_telemetry
            FROM lxmf_messages
            WHERE peer_hash = ?
            ORDER BY id DESC
            LIMIT 1
            """,
            (peer_hash,),
        )
        if not row:
            self.provider.execute(
                "DELETE FROM lxmf_conversation_summaries WHERE peer_hash = ?",
                (peer_hash,),
            )
            return
        failed_row = self.provider.fetchone(
            """
            SELECT COUNT(*) AS failed_count
            FROM lxmf_messages
            WHERE peer_hash = ? AND state = 'failed'
            """,
            (peer_hash,),
        )
        failed_count = int(failed_row["failed_count"] or 0) if failed_row else 0
        self.provider.execute(
            """
            INSERT INTO lxmf_conversation_summaries (
                peer_hash, latest_message_id, latest_message_hash,
                source_hash, destination_hash, state, progress, is_incoming,
                title, content_preview, timestamp, is_spam, reply_to_hash,
                created_at, updated_at,
                has_image, has_audio, has_files, has_reaction, has_telemetry,
                failed_count
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(peer_hash) DO UPDATE SET
                latest_message_id = EXCLUDED.latest_message_id,
                latest_message_hash = EXCLUDED.latest_message_hash,
                source_hash = EXCLUDED.source_hash,
                destination_hash = EXCLUDED.destination_hash,
                state = EXCLUDED.state,
                progress = EXCLUDED.progress,
                is_incoming = EXCLUDED.is_incoming,
                title = EXCLUDED.title,
                content_preview = EXCLUDED.content_preview,
                timestamp = EXCLUDED.timestamp,
                is_spam = EXCLUDED.is_spam,
                reply_to_hash = EXCLUDED.reply_to_hash,
                created_at = EXCLUDED.created_at,
                updated_at = EXCLUDED.updated_at,
                has_image = EXCLUDED.has_image,
                has_audio = EXCLUDED.has_audio,
                has_files = EXCLUDED.has_files,
                has_reaction = EXCLUDED.has_reaction,
                has_telemetry = EXCLUDED.has_telemetry,
                failed_count = EXCLUDED.failed_count
            WHERE EXCLUDED.latest_message_id
                >= lxmf_conversation_summaries.latest_message_id
               OR NOT EXISTS (
                    SELECT 1 FROM lxmf_messages
                    WHERE id = lxmf_conversation_summaries.latest_message_id
               )
            """,
            (
                peer_hash,
                row["id"],
                row["hash"],
                row["source_hash"],
                row["destination_hash"],
                row["state"],
                row["progress"],
                row["is_incoming"],
                row["title"],
                row["content_preview"],
                row["timestamp"],
                row["is_spam"],
                row["reply_to_hash"],
                row["created_at"],
                row["updated_at"],
                row["has_image"],
                row["has_audio"],
                row["has_files"],
                row["has_reaction"],
                row["has_telemetry"],
                failed_count,
            ),
        )

    def refresh_conversation_summaries_for_peers(self, peer_hashes):
        seen = set()
        for peer_hash in peer_hashes or []:
            if not isinstance(peer_hash, str):
                continue
            key = peer_hash.strip()
            if not key or key in seen:
                continue
            seen.add(key)
            self.refresh_conversation_summary(key)

    def delete_conversation_summary(self, peer_hash):
        if not peer_hash or not isinstance(peer_hash, str):
            return
        key = peer_hash.strip()
        self.provider.execute(
            "DELETE FROM lxmf_conversation_summaries WHERE peer_hash = ?",
            (key,),
        )
        # Orphaned viewed-state would resurrect unread markers if the peer
        # hash is ever reused by a new conversation.
        self.provider.execute(
            "DELETE FROM notification_viewed_state WHERE destination_hash = ?",
            (key,),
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

    def get_lxmf_message_by_hash(self, message_hash):
        # stored hashes are lowercase hex. Normalize mixed-case lookups
        if isinstance(message_hash, str):
            message_hash = message_hash.lower()
        return self.provider.fetchone(
            "SELECT * FROM lxmf_messages WHERE hash = ?",
            (message_hash,),
        )

    def list_message_hashes_for_peer(self, peer_hash):
        rows = self.provider.fetchall(
            "SELECT hash FROM lxmf_messages WHERE peer_hash = ?",
            (peer_hash,),
        )
        return [r["hash"] for r in rows]

    def get_pinned_peer_hashes(self):
        rows = self.provider.fetchall(
            "SELECT peer_hash FROM lxmf_conversation_pins ORDER BY pinned_at DESC",
        )
        return [r["peer_hash"] for r in rows]

    def is_peer_pinned(self, peer_hash):
        row = self.provider.fetchone(
            "SELECT 1 AS ok FROM lxmf_conversation_pins WHERE peer_hash = ?",
            (peer_hash,),
        )
        return row is not None

    def set_peer_pinned(self, peer_hash, pinned):
        if pinned:
            self.provider.execute(
                """
                INSERT INTO lxmf_conversation_pins (peer_hash, pinned_at)
                VALUES (?, strftime('%s', 'now'))
                ON CONFLICT(peer_hash) DO UPDATE SET pinned_at = EXCLUDED.pinned_at
                """,
                (peer_hash,),
            )
        else:
            self.provider.execute(
                "DELETE FROM lxmf_conversation_pins WHERE peer_hash = ?",
                (peer_hash,),
            )

    def toggle_peer_pin(self, peer_hash):
        # Wrap read+write in one IMMEDIATE transaction so concurrent toggles
        # serialize on the SQLite write lock instead of racing the check.
        with self.provider:
            if self.is_peer_pinned(peer_hash):
                self.set_peer_pinned(peer_hash, False)
                return False
            self.set_peer_pinned(peer_hash, True)
            return True

    def list_lxmf_message_hashes(self) -> list[str]:
        rows = self.provider.fetchall(
            "SELECT hash FROM lxmf_messages WHERE hash IS NOT NULL",
        )
        return [r["hash"] for r in rows if r.get("hash")]

    def _iter_expired_created_at_rows(self, cutoff_ts: float, *, batch_size: int):
        cutoff_iso = _lxmf_created_at_cutoff_iso(cutoff_ts)
        if not cutoff_iso:
            return
        last_created_at = ""
        last_id = 0
        while True:
            rows = self.provider.fetchall(
                "SELECT id, hash, created_at FROM lxmf_messages "
                "WHERE created_at IS NOT NULL AND created_at < ? "
                "AND (created_at > ? OR (created_at = ? AND id > ?)) "
                "ORDER BY created_at ASC, id ASC LIMIT ?",
                (cutoff_iso, last_created_at, last_created_at, last_id, batch_size),
            )
            if not rows:
                break
            last_created_at = rows[-1]["created_at"]
            last_id = int(rows[-1]["id"])
            yield from rows
            if len(rows) < batch_size:
                break
        after_id = 0
        while True:
            rows = self.provider.fetchall(
                "SELECT id, hash, created_at FROM lxmf_messages "
                "WHERE created_at IS NOT NULL AND id > ? "
                "AND (instr(created_at, 'T') = 0 OR created_at NOT LIKE '%+00:00') "
                "ORDER BY id LIMIT ?",
                (after_id, batch_size),
            )
            if not rows:
                break
            after_id = int(rows[-1]["id"])
            yield from rows
            if len(rows) < batch_size:
                break

    def list_message_hashes_with_timestamp_before(
        self,
        cutoff_ts: float,
        *,
        limit: int | None = None,
    ) -> list[str]:
        """Hashes of rows whose created_at is strictly before cutoff_ts."""
        hashes: list[str] = []
        seen: set[str] = set()
        page_limit = None if limit is None else max(1, int(limit))
        batch_size = _LXMF_RETENTION_CHUNK if page_limit is None else page_limit
        for row in self._iter_expired_created_at_rows(
            cutoff_ts,
            batch_size=max(batch_size, 1),
        ):
            message_hash = row.get("hash")
            ts = _lxmf_created_at_epoch(row.get("created_at"))
            if (
                message_hash
                and message_hash not in seen
                and ts is not None
                and ts < cutoff_ts
            ):
                seen.add(message_hash)
                hashes.append(message_hash)
                if page_limit is not None and len(hashes) >= page_limit:
                    break
        return hashes

    def count_lxmf_messages_with_timestamp_before(self, cutoff_ts: float) -> int:
        total = 0
        seen: set[str] = set()
        for row in self._iter_expired_created_at_rows(
            cutoff_ts,
            batch_size=_LXMF_RETENTION_CHUNK,
        ):
            message_hash = row.get("hash")
            ts = _lxmf_created_at_epoch(row.get("created_at"))
            if (
                message_hash
                and message_hash not in seen
                and ts is not None
                and ts < cutoff_ts
            ):
                seen.add(message_hash)
                total += 1
        return total

    def get_lxmf_messages_with_timestamp_before(
        self,
        cutoff_ts: float,
        limit: int = 5000,
        offset: int = 0,
    ):
        cutoff_iso = _lxmf_created_at_cutoff_iso(cutoff_ts)
        if not cutoff_iso:
            return []
        safe_limit, safe_offset = clamp_limit_offset(
            limit,
            offset,
            default_limit=5000,
            max_limit=10000,
        )
        if not isinstance(safe_limit, int) or safe_limit == 0:
            return []
        out = []
        skipped = 0
        after_id = 0
        batch_size = min(max(safe_limit, 500), 5000)
        while len(out) < safe_limit:
            rows = self.provider.fetchall(
                "SELECT * FROM lxmf_messages "
                "WHERE created_at IS NOT NULL AND id > ? "
                "AND (created_at < ? OR instr(created_at, 'T') = 0 "
                "OR created_at NOT LIKE '%+00:00') "
                "ORDER BY id LIMIT ?",
                (after_id, cutoff_iso, batch_size),
            )
            if not rows:
                break
            after_id = int(rows[-1]["id"])
            for row in rows:
                ts = _lxmf_created_at_epoch(row.get("created_at"))
                if ts is None or ts >= cutoff_ts:
                    continue
                if skipped < safe_offset:
                    skipped += 1
                    continue
                out.append(row)
                if len(out) >= safe_limit:
                    break
            if len(rows) < batch_size:
                break
        return out

    def prune_conversation_metadata_for_peers_with_no_messages(self) -> None:
        self.provider.execute(
            """
            DELETE FROM lxmf_conversation_read_state
            WHERE destination_hash NOT IN (
                SELECT DISTINCT peer_hash FROM lxmf_messages WHERE peer_hash IS NOT NULL
            )
            """,
        )
        self.provider.execute(
            """
            DELETE FROM lxmf_conversation_folders
            WHERE peer_hash NOT IN (
                SELECT DISTINCT peer_hash FROM lxmf_messages WHERE peer_hash IS NOT NULL
            )
            """,
        )
        self.provider.execute(
            """
            DELETE FROM lxmf_conversation_pins
            WHERE peer_hash NOT IN (
                SELECT DISTINCT peer_hash FROM lxmf_messages WHERE peer_hash IS NOT NULL
            )
            """,
        )

    def delete_lxmf_messages_by_hashes(self, message_hashes):
        if not message_hashes:
            return
        # Chunk under SQLite's bound-parameter ceiling for large batches.
        chunk_size = 500
        peer_hashes = set()
        with self._write_transaction():
            for i in range(0, len(message_hashes), chunk_size):
                chunk = message_hashes[i : i + chunk_size]
                placeholders = ", ".join(["?"] * len(chunk))
                peers = self.provider.fetchall(
                    f"SELECT DISTINCT peer_hash FROM lxmf_messages WHERE hash IN ({placeholders})",  # nosec: BAN-B608
                    tuple(chunk),
                )
                self.provider.execute(
                    f"DELETE FROM lxmf_messages WHERE hash IN ({placeholders})",  # nosec: BAN-B608
                    tuple(chunk),
                )
                peer_hashes.update(
                    row["peer_hash"] for row in peers if row and row.get("peer_hash")
                )
            self.refresh_conversation_summaries_for_peers(sorted(peer_hashes))

    def delete_lxmf_message_by_hash(self, message_hash):
        if isinstance(message_hash, str):
            message_hash = message_hash.lower()
        with self._write_transaction():
            row = self.provider.fetchone(
                "SELECT peer_hash FROM lxmf_messages WHERE hash = ?",
                (message_hash,),
            )
            self.provider.execute(
                "DELETE FROM lxmf_messages WHERE hash = ?",
                (message_hash,),
            )
            if row and row.get("peer_hash"):
                self.refresh_conversation_summary(row["peer_hash"])

    def delete_all_lxmf_messages(self):
        with self.provider:
            self.provider.execute("DELETE FROM lxmf_messages")
            self.provider.execute("DELETE FROM lxmf_conversation_read_state")
            self.provider.execute("DELETE FROM lxmf_conversation_summaries")
            self.provider.execute("DELETE FROM notification_viewed_state")
            self.provider.execute("DELETE FROM lxmf_conversation_pins")
            self.provider.execute("DELETE FROM lxmf_conversation_folders")

    def get_all_lxmf_messages(self, limit=5000, offset=0):
        safe_limit, safe_offset = clamp_limit_offset(
            limit,
            offset,
            default_limit=5000,
            max_limit=10000,
        )
        return self.provider.fetchall(
            "SELECT * FROM lxmf_messages ORDER BY id LIMIT ? OFFSET ?",
            (safe_limit, safe_offset),
        )

    def count_lxmf_messages(self):
        row = self.provider.fetchone("SELECT COUNT(*) AS count FROM lxmf_messages")
        return row["count"] if row and row["count"] is not None else 0

    def count_lxmf_messages_by_state(self, state):
        row = self.provider.fetchone(
            "SELECT COUNT(*) AS count FROM lxmf_messages WHERE state = ?",
            (state,),
        )
        return row["count"] if row and row["count"] is not None else 0

    def _conversation_page_columns(self, include_fields: bool) -> str:
        if include_fields:
            return "*"
        if self._conversation_page_columns_cache is None:
            names = [
                row["name"]
                for row in self.provider.fetchall("PRAGMA table_info(lxmf_messages)")
            ]
            slim = [name for name in names if name != "fields"]
            self._conversation_page_columns_cache = ", ".join(slim) if slim else "*"
        return self._conversation_page_columns_cache

    def get_conversation_messages(
        self,
        destination_hash,
        limit=100,
        offset=0,
        include_fields=False,
    ):
        safe_limit, safe_offset = clamp_limit_offset(
            limit,
            offset,
            default_limit=100,
            max_limit=1000,
        )
        columns = self._conversation_page_columns(include_fields)
        return self.provider.fetchall(
            f"SELECT {columns} FROM lxmf_messages WHERE peer_hash = ? ORDER BY timestamp DESC, id DESC LIMIT ? OFFSET ?",  # nosec: BAN-B608
            (destination_hash, safe_limit, safe_offset),
        )

    def get_latest_user_facing_incoming_message(self, peer_hash, *, scan_limit=50):
        """Return the most recent incoming user-facing message for peer_hash.

        Walks recent incoming messages in timestamp-descending order and applies
        is_user_facing_lxmf_payload in Python (the SQLite layer cannot
        cheaply parse the JSON fields blob). scan_limit bounds the walk
        so a long chain of reactions/telemetry won't degrade the bell endpoint.

        Returns None if no user-facing incoming message exists in the
        scanned window.
        """
        from meshchatx.src.backend.lxmf_utils import is_user_facing_lxmf_payload

        safe_scan, _unused_offset = clamp_limit_offset(
            scan_limit,
            0,
            default_limit=50,
            max_limit=500,
        )
        if safe_scan == 0:
            return None
        rows = self.provider.fetchall(
            "SELECT id, hash, peer_hash, source_hash, destination_hash, "
            "is_incoming, title, "
            "substr(COALESCE(content, ''), 1, 240) as content, "
            "CASE WHEN length(COALESCE(fields, '')) > 16384 THEN NULL ELSE fields END as fields, "
            "CASE WHEN fields IS NOT NULL AND fields != '' AND fields != '{}' "
            "AND (instr(fields, '\"image\"') > 0 OR instr(fields, '\"0x05\"') > 0 "
            "OR instr(fields, '\"audio\"') > 0 OR instr(fields, '\"0x06\"') > 0 "
            "OR instr(fields, '\"file_attachments\"') > 0 OR instr(fields, '\"0x07\"') > 0) "
            "THEN 1 ELSE 0 END as has_attachments, "
            "CASE WHEN fields IS NOT NULL AND fields != '' AND fields != '{}' "
            "AND (instr(fields, '\"reaction\"') > 0 OR instr(fields, '\"0x40\"') > 0) "
            "THEN 1 ELSE 0 END as has_reaction, "
            "CASE WHEN fields IS NOT NULL AND fields != '' AND fields != '{}' "
            "AND (instr(fields, '\"image\"') > 0 OR instr(fields, '\"0x05\"') > 0) "
            "THEN 1 ELSE 0 END as has_image, "
            "CASE WHEN fields IS NOT NULL AND fields != '' AND fields != '{}' "
            "AND (instr(fields, '\"audio\"') > 0 OR instr(fields, '\"0x06\"') > 0) "
            "THEN 1 ELSE 0 END as has_audio, "
            "CASE WHEN fields IS NOT NULL AND fields != '' AND fields != '{}' "
            "AND (instr(fields, '\"file_attachments\"') > 0 OR instr(fields, '\"0x07\"') > 0) "
            "THEN 1 ELSE 0 END as has_files, "
            "timestamp, created_at "
            "FROM lxmf_messages WHERE peer_hash = ? AND is_incoming = 1 "
            "ORDER BY timestamp DESC, id DESC LIMIT ?",
            (peer_hash, safe_scan),
        )
        for row in rows:
            row_dict = dict(row) if not isinstance(row, dict) else row
            fields = row_dict.get("fields")
            if fields is None and (
                row_dict.get("has_attachments")
                or row_dict.get("has_image")
                or row_dict.get("has_audio")
                or row_dict.get("has_files")
            ):
                # Huge attachment blob omitted from SELECT: still user-facing.
                return row_dict
            if row_dict.get("has_reaction") and not (
                (row_dict.get("content") and str(row_dict.get("content")).strip())
                or (row_dict.get("title") and str(row_dict.get("title")).strip())
                or row_dict.get("has_attachments")
            ):
                continue
            if is_user_facing_lxmf_payload(
                fields,
                row_dict.get("content"),
                row_dict.get("title"),
            ):
                return row_dict
        return None

    CONVERSATION_LIST_COLUMNS = (
        "m1.id, m1.hash, m1.source_hash, m1.destination_hash, m1.peer_hash, "
        "m1.state, m1.is_incoming, m1.title, m1.timestamp, m1.created_at, m1.updated_at"
    )

    def get_conversations(self):
        query = f"""
            SELECT {self.CONVERSATION_LIST_COLUMNS}
            FROM lxmf_conversation_summaries s
            INNER JOIN lxmf_messages m1 ON m1.id = s.latest_message_id
            ORDER BY s.latest_message_id DESC
        """
        return self.provider.fetchall(query)

    def mark_conversation_as_read(self, destination_hash):
        now = datetime.now(UTC).isoformat()
        self.provider.execute(
            """
            INSERT INTO lxmf_conversation_read_state (destination_hash, last_read_at, created_at, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(destination_hash) DO UPDATE SET
                last_read_at = EXCLUDED.last_read_at,
                updated_at = EXCLUDED.updated_at
            """,
            (destination_hash, now, now, now),
        )

    def mark_conversations_as_read(self, destination_hashes):
        if not destination_hashes:
            return
        now = datetime.now(UTC).isoformat()
        with self.provider:
            self.provider.executemany(
                """
                INSERT INTO lxmf_conversation_read_state (destination_hash, last_read_at, created_at, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(destination_hash) DO UPDATE SET
                    last_read_at = EXCLUDED.last_read_at,
                    updated_at = EXCLUDED.updated_at
                """,
                [(h, now, now, now) for h in destination_hashes],
            )

    def mark_all_conversations_as_read(self):
        now = datetime.now(UTC).isoformat()
        self.provider.execute(
            """
            INSERT INTO lxmf_conversation_read_state (destination_hash, last_read_at, created_at, updated_at)
            SELECT peer_hash, ?, ?, ? FROM lxmf_messages
            WHERE peer_hash IS NOT NULL
            GROUP BY peer_hash
            ON CONFLICT(destination_hash) DO UPDATE SET
                last_read_at = EXCLUDED.last_read_at,
                updated_at = EXCLUDED.updated_at
            """,
            (now, now, now),
        )

    def get_all_conversation_read_state(self):
        return self.provider.fetchall(
            "SELECT destination_hash, last_read_at, created_at, updated_at "
            "FROM lxmf_conversation_read_state",
        )

    def import_conversation_read_state(self, rows):
        if not isinstance(rows, list) or not rows:
            return 0
        imported = 0
        now = datetime.now(UTC).isoformat()
        with self.provider:
            for row in rows:
                if not isinstance(row, dict):
                    continue
                dest = row.get("destination_hash")
                last_read_at = row.get("last_read_at")
                if not dest or not last_read_at:
                    continue
                self.provider.execute(
                    """
                    INSERT INTO lxmf_conversation_read_state
                        (destination_hash, last_read_at, created_at, updated_at)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(destination_hash) DO UPDATE SET
                        last_read_at = EXCLUDED.last_read_at,
                        updated_at = EXCLUDED.updated_at
                    """,
                    (dest, last_read_at, now, now),
                )
                imported += 1
        return imported

    def get_all_notification_viewed_state(self):
        return self.provider.fetchall(
            "SELECT destination_hash, last_viewed_at, created_at, updated_at "
            "FROM notification_viewed_state",
        )

    def import_notification_viewed_state(self, rows):
        if not isinstance(rows, list) or not rows:
            return 0
        imported = 0
        now = datetime.now(UTC).isoformat()
        with self.provider:
            for row in rows:
                if not isinstance(row, dict):
                    continue
                dest = row.get("destination_hash")
                last_viewed_at = row.get("last_viewed_at")
                if not dest or not last_viewed_at:
                    continue
                self.provider.execute(
                    """
                    INSERT INTO notification_viewed_state
                        (destination_hash, last_viewed_at, created_at, updated_at)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(destination_hash) DO UPDATE SET
                        last_viewed_at = EXCLUDED.last_viewed_at,
                        updated_at = EXCLUDED.updated_at
                    """,
                    (dest, last_viewed_at, now, now),
                )
                imported += 1
        return imported

    def is_conversation_unread(self, destination_hash):
        row = self.provider.fetchone(
            """
            SELECT m.created_at, m.timestamp, r.last_read_at
            FROM lxmf_messages m
            LEFT JOIN lxmf_conversation_read_state r ON r.destination_hash = ?
            WHERE m.peer_hash = ? AND m.is_incoming = 1
            ORDER BY m.id DESC LIMIT 1
        """,
            (destination_hash, destination_hash),
        )

        if not row:
            return False
        if not row["last_read_at"]:
            return True

        try:
            last_read_at = datetime.fromisoformat(row["last_read_at"])
        except (TypeError, ValueError):
            return True
        if last_read_at.tzinfo is None:
            last_read_at = last_read_at.replace(tzinfo=UTC)

        # Rows migrated before created_at existed fall back to the
        # sender-supplied timestamp, matching pre-migration behavior.
        arrival_ts = _lxmf_created_at_epoch(row["created_at"])
        if arrival_ts is None:
            arrival_ts = row["timestamp"]
        return arrival_ts is not None and arrival_ts > last_read_at.timestamp()

    def mark_stuck_messages_as_failed(self):
        """Repair received rows and unproven sends after router state is lost."""
        affected = """
            (is_incoming = 1 AND state = 'failed')
            OR (is_incoming = 0 AND (
                state IN ('outbound', 'sending', 'generating')
                OR (state = 'sent' AND method IN ('opportunistic', 'direct'))
            ))
        """
        with self.provider:
            peers = self.provider.fetchall(
                "SELECT DISTINCT peer_hash FROM lxmf_messages WHERE " + affected,
            )
            if not peers:
                return
            self.provider.execute(
                """
                UPDATE lxmf_messages
                SET state = CASE WHEN is_incoming = 1 THEN 'delivered' ELSE 'failed' END,
                    updated_at = CASE WHEN is_incoming = 1 THEN updated_at ELSE ? END
                WHERE """
                + affected,
                (datetime.now(UTC).isoformat(),),
            )
            self.refresh_conversation_summaries_for_peers(
                row["peer_hash"] for row in peers
            )

    def list_duplicate_lxmf_message_hashes_by_content(self) -> list[str]:
        """Hashes of duplicate rows (same peer, direction, and text), excluding the oldest keep.

        Empty or whitespace-only content is ignored so attachment-only or blank
        rows are not collapsed together. Oldest is by timestamp then id.
        """
        rows = self.provider.fetchall(
            """
            SELECT hash FROM (
                SELECT
                    hash,
                    ROW_NUMBER() OVER (
                        PARTITION BY peer_hash, is_incoming, content
                        ORDER BY
                            CASE WHEN timestamp IS NULL THEN 1 ELSE 0 END,
                            timestamp ASC,
                            id ASC
                    ) AS rn
                FROM lxmf_messages
                WHERE content IS NOT NULL AND TRIM(content) != ''
            )
            WHERE rn > 1
            """,
        )
        return [row["hash"] for row in rows if row.get("hash")]

    def count_duplicate_lxmf_messages_by_content(self) -> int:
        return len(self.list_duplicate_lxmf_message_hashes_by_content())

    def delete_duplicate_lxmf_messages_by_content(self) -> int:
        """Delete content-duplicate message rows, keeping the oldest per group."""
        hashes = self.list_duplicate_lxmf_message_hashes_by_content()
        if not hashes:
            return 0
        self.delete_lxmf_messages_by_hashes(hashes)
        self.prune_conversation_metadata_for_peers_with_no_messages()
        return len(hashes)

    def get_failed_messages_for_destination(self, destination_hash):
        return self.provider.fetchall(
            "SELECT * FROM lxmf_messages WHERE state = 'failed' AND peer_hash = ? ORDER BY id ASC",
            (destination_hash,),
        )

    def try_claim_failed_message_for_auto_resend(
        self,
        message_hash: str,
        *,
        cooldown_until: float,
        now: float,
    ) -> bool:
        """Atomically claim a failed row for one auto-resend attempt.

        Sets next_delivery_attempt_at into the future so overlapping announce,
        ping, and path handlers cannot claim the same row again until cooldown.
        """
        now_iso = datetime.now(UTC).isoformat()
        cursor = self.provider.execute(
            """
            UPDATE lxmf_messages
            SET next_delivery_attempt_at = ?, updated_at = ?
            WHERE hash = ?
              AND state = 'failed'
              AND (
                next_delivery_attempt_at IS NULL
                OR next_delivery_attempt_at <= ?
              )
            """,
            (float(cooldown_until), now_iso, message_hash, float(now)),
        )
        return bool(cursor and cursor.rowcount and cursor.rowcount > 0)

    def set_message_fields_json(self, message_hash: str, fields_json: str) -> None:
        now_iso = datetime.now(UTC).isoformat()
        self.provider.execute(
            "UPDATE lxmf_messages SET fields = ?, updated_at = ? WHERE hash = ?",
            (fields_json, now_iso, message_hash),
        )

    def set_auto_resend_count_on_message(self, message_hash: str, count: int) -> None:
        from meshchatx.src.backend.auto_resend_guard import (
            fields_with_auto_resend_count,
        )

        row = self.provider.fetchone(
            "SELECT fields FROM lxmf_messages WHERE hash = ?",
            (message_hash,),
        )
        if not row:
            return
        self.set_message_fields_json(
            message_hash,
            fields_with_auto_resend_count(row.get("fields"), count),
        )

    def has_recent_outbound_with_content(
        self,
        peer_hash: str,
        content: str | None,
        *,
        within_seconds: float,
        now: float | None = None,
    ) -> bool:
        """True when a recent non-failed outbound already carries the same body."""
        import time as _time

        now_ts = float(now if now is not None else _time.time())
        cutoff = now_ts - float(within_seconds)
        row = self.provider.fetchone(
            """
            SELECT 1 AS ok FROM lxmf_messages
            WHERE peer_hash = ?
              AND is_incoming = 0
              AND state != 'failed'
              AND content = ?
              AND timestamp IS NOT NULL
              AND timestamp >= ?
            LIMIT 1
            """,
            (peer_hash, content if content is not None else "", cutoff),
        )
        return bool(row)

    def has_incoming_feature_message(self, peer_hash: str) -> bool:
        """True when the peer has ever sent a feature-field message.

        Commands, reaction, and telemetry fields are the observed
        evidence that the peer can parse feature-only payloads.
        """
        flagged = self.provider.fetchone(
            """
            SELECT 1 AS ok FROM lxmf_messages
            WHERE peer_hash = ?
              AND is_incoming = 1
              AND (
                  COALESCE(has_reaction, 0) = 1
                  OR COALESCE(has_telemetry, 0) = 1
              )
            LIMIT 1
            """,
            (peer_hash,),
        )
        if flagged:
            return True
        row = self.provider.fetchone(
            """
            SELECT 1 AS ok FROM lxmf_messages
            WHERE peer_hash = ?
              AND is_incoming = 1
              AND (
                  (
                      fields_meta IS NOT NULL AND fields_meta != ''
                      AND (
                          instr(fields_meta, '"reaction"') > 0
                          OR instr(fields_meta, '"0x40"') > 0
                          OR instr(fields_meta, '"commands"') > 0
                          OR instr(fields_meta, '"0x09"') > 0
                          OR instr(fields_meta, '"telemetry"') > 0
                          OR instr(fields_meta, '"0x02"') > 0
                          OR instr(fields_meta, '"0x03"') > 0
                      )
                  )
                  OR (
                      (fields_meta IS NULL OR fields_meta = ''
                       OR has_reaction IS NULL OR has_telemetry IS NULL)
                      AND fields IS NOT NULL
                      AND (
                          instr(fields, '"reaction"') > 0
                          OR instr(fields, '"0x40"') > 0
                          OR instr(fields, '"commands"') > 0
                          OR instr(fields, '"0x09"') > 0
                          OR instr(fields, '"telemetry"') > 0
                          OR instr(fields, '"0x02"') > 0
                          OR instr(fields, '"0x03"') > 0
                      )
                  )
              )
            LIMIT 1
            """,
            (peer_hash,),
        )
        return bool(row)

    def get_failed_messages_count(self, destination_hash):
        row = self.provider.fetchone(
            "SELECT COUNT(*) as count FROM lxmf_messages WHERE state = 'failed' AND peer_hash = ?",
            (destination_hash,),
        )
        return row["count"] if row else 0

    def get_conversations_unread_states(self, destination_hashes):
        if not destination_hashes:
            return {}

        unique = []
        seen = set()
        for raw in destination_hashes:
            if not isinstance(raw, str):
                continue
            key = raw.strip()
            if not key or key in seen:
                continue
            seen.add(key)
            unique.append(key)
        if not unique:
            return {}

        unread_states = {}
        chunk_size = 400
        for start in range(0, len(unique), chunk_size):
            chunk = unique[start : start + chunk_size]
            placeholders = ", ".join(["?"] * len(chunk))
            query = f"""
                SELECT m.peer_hash, m.created_at as latest_created_at,
                    m.timestamp as latest_ts, r.last_read_at
                FROM lxmf_messages m
                JOIN (
                    SELECT peer_hash, MAX(id) as max_id
                    FROM lxmf_messages
                    WHERE peer_hash IN ({placeholders}) AND is_incoming = 1
                    GROUP BY peer_hash
                ) latest ON latest.max_id = m.id
                LEFT JOIN lxmf_conversation_read_state r ON r.destination_hash = m.peer_hash
            """
            rows = self.provider.fetchall(query, chunk)

            for row in rows:
                peer_hash = row["peer_hash"]
                latest_created_at = row["latest_created_at"]
                last_read_at_str = row["last_read_at"]

                if not last_read_at_str:
                    unread_states[peer_hash] = True
                    continue

                try:
                    last_read_at = datetime.fromisoformat(last_read_at_str)
                except (TypeError, ValueError):
                    unread_states[peer_hash] = True
                    continue
                if last_read_at.tzinfo is None:
                    last_read_at = last_read_at.replace(tzinfo=UTC)

                arrival_ts = _lxmf_created_at_epoch(latest_created_at)
                if arrival_ts is None:
                    arrival_ts = row["latest_ts"]
                unread_states[peer_hash] = (
                    arrival_ts is not None and arrival_ts > last_read_at.timestamp()
                )

        return unread_states

    def get_forwarding_mapping(
        self,
        alias_hash=None,
        original_sender_hash=None,
        final_recipient_hash=None,
    ):
        if alias_hash:
            return self.provider.fetchone(
                "SELECT * FROM lxmf_forwarding_mappings WHERE alias_hash = ?",
                (alias_hash,),
            )
        if original_sender_hash and final_recipient_hash:
            return self.provider.fetchone(
                "SELECT * FROM lxmf_forwarding_mappings WHERE original_sender_hash = ? AND final_recipient_hash = ?",
                (original_sender_hash, final_recipient_hash),
            )
        return None

    def update_forwarding_alias_hash(self, old_hash, new_hash):
        self.provider.execute(
            "UPDATE lxmf_forwarding_mappings SET alias_hash = ? WHERE alias_hash = ?",
            (new_hash, old_hash),
        )

    def create_forwarding_mapping(self, data):
        # Ensure data is a dict if it's a sqlite3.Row
        if not isinstance(data, dict):
            data = dict(data)

        fields = [
            "alias_identity_private_key",
            "alias_hash",
            "original_sender_hash",
            "final_recipient_hash",
            "original_destination_hash",
        ]
        columns = ", ".join(fields)
        placeholders = ", ".join(["?"] * len(fields))
        query = f"INSERT INTO lxmf_forwarding_mappings ({columns}, created_at) VALUES ({placeholders}, ?)"  # nosec: BAN-B608
        params = [data.get(f) for f in fields]
        params.append(datetime.now(UTC).isoformat())
        self.provider.execute(query, params)

    def get_all_forwarding_mappings(self):
        return self.provider.fetchall("SELECT * FROM lxmf_forwarding_mappings")

    def mark_notification_as_viewed(self, destination_hash):
        now = datetime.now(UTC).isoformat()
        self.provider.execute(
            """
            INSERT INTO notification_viewed_state (destination_hash, last_viewed_at, created_at, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(destination_hash) DO UPDATE SET
                last_viewed_at = EXCLUDED.last_viewed_at,
                updated_at = EXCLUDED.updated_at
            """,
            (destination_hash, now, now, now),
        )

    def mark_all_notifications_as_viewed(self, destination_hashes=None):
        now = datetime.now(UTC).isoformat()
        if destination_hashes:
            with self.provider:
                self.provider.executemany(
                    """
                    INSERT INTO notification_viewed_state (destination_hash, last_viewed_at, created_at, updated_at)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(destination_hash) DO UPDATE SET
                        last_viewed_at = EXCLUDED.last_viewed_at,
                        updated_at = EXCLUDED.updated_at
                    """,
                    [(h, now, now, now) for h in destination_hashes],
                )
        else:
            # mark all conversations as viewed
            self.provider.execute(
                """
                INSERT INTO notification_viewed_state (destination_hash, last_viewed_at, created_at, updated_at)
                SELECT peer_hash, ?, ?, ? FROM lxmf_messages
                WHERE peer_hash IS NOT NULL
                GROUP BY peer_hash
                ON CONFLICT(destination_hash) DO UPDATE SET
                    last_viewed_at = EXCLUDED.last_viewed_at,
                    updated_at = EXCLUDED.updated_at
                """,
                (now, now, now),
            )

    @staticmethod
    def notification_viewed_covers(last_viewed_at_str, message_timestamp):
        if not last_viewed_at_str or message_timestamp is None:
            return False
        try:
            last_viewed_at = datetime.fromisoformat(last_viewed_at_str)
        except (TypeError, ValueError):
            return False
        if last_viewed_at.tzinfo is None:
            last_viewed_at = last_viewed_at.replace(tzinfo=UTC)
        return message_timestamp <= last_viewed_at.timestamp()

    def is_notification_viewed(self, destination_hash, message_timestamp):
        row = self.provider.fetchone(
            "SELECT last_viewed_at FROM notification_viewed_state WHERE destination_hash = ?",
            (destination_hash,),
        )
        if not row or not row["last_viewed_at"]:
            return False
        return self.notification_viewed_covers(
            row["last_viewed_at"],
            message_timestamp,
        )

    def get_notification_last_viewed_at_map(self, destination_hashes):
        unique = []
        seen = set()
        for raw in destination_hashes or []:
            if not isinstance(raw, str):
                continue
            key = raw.strip()
            if not key or key in seen:
                continue
            seen.add(key)
            unique.append(key)
        if not unique:
            return {}
        out = {}
        chunk_size = 400
        for start in range(0, len(unique), chunk_size):
            chunk = unique[start : start + chunk_size]
            placeholders = ", ".join(["?"] * len(chunk))
            rows = self.provider.fetchall(
                "SELECT destination_hash, last_viewed_at FROM notification_viewed_state "  # nosec: BAN-B608
                f"WHERE destination_hash IN ({placeholders})",
                chunk,
            )
            for row in rows:
                out[row["destination_hash"]] = row["last_viewed_at"]
        return out

    # Folders
    def get_all_folders(self):
        return self.provider.fetchall("SELECT * FROM lxmf_folders ORDER BY name ASC")

    def create_folder(self, name):
        now = datetime.now(UTC).isoformat()
        return self.provider.execute(
            "INSERT INTO lxmf_folders (name, created_at, updated_at) VALUES (?, ?, ?)",
            (name, now, now),
        )

    def rename_folder(self, folder_id, new_name):
        now = datetime.now(UTC).isoformat()
        self.provider.execute(
            "UPDATE lxmf_folders SET name = ?, updated_at = ? WHERE id = ?",
            (new_name, now, folder_id),
        )

    def delete_folder(self, folder_id):
        # PRAGMA foreign_keys is off on these connections, so the declared
        # ON DELETE CASCADE never runs. Delete the child rows explicitly in
        # the same transaction instead of leaving orphan assignments.
        with self.provider:
            self.provider.execute(
                "DELETE FROM lxmf_conversation_folders WHERE folder_id = ?",
                (folder_id,),
            )
            self.provider.execute(
                "DELETE FROM lxmf_folders WHERE id = ?",
                (folder_id,),
            )

    def get_conversation_folder(self, peer_hash):
        return self.provider.fetchone(
            "SELECT * FROM lxmf_conversation_folders WHERE peer_hash = ?",
            (peer_hash,),
        )

    def move_conversation_to_folder(self, peer_hash, folder_id):
        now = datetime.now(UTC).isoformat()
        if folder_id is None:
            self.provider.execute(
                "DELETE FROM lxmf_conversation_folders WHERE peer_hash = ?",
                (peer_hash,),
            )
        else:
            self.provider.execute(
                """
                INSERT INTO lxmf_conversation_folders (peer_hash, folder_id, created_at, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(peer_hash) DO UPDATE SET
                    folder_id = EXCLUDED.folder_id,
                    updated_at = EXCLUDED.updated_at
                """,
                (peer_hash, folder_id, now, now),
            )

    def move_conversations_to_folder(self, peer_hashes, folder_id):
        if not peer_hashes:
            return
        now = datetime.now(UTC).isoformat()
        with self.provider:
            if folder_id is None:
                chunk_size = 400
                for start in range(0, len(peer_hashes), chunk_size):
                    chunk = peer_hashes[start : start + chunk_size]
                    placeholders = ", ".join(["?"] * len(chunk))
                    self.provider.execute(
                        f"DELETE FROM lxmf_conversation_folders WHERE peer_hash IN ({placeholders})",  # nosec: BAN-B608
                        tuple(chunk),
                    )
            else:
                self.provider.executemany(
                    """
                    INSERT INTO lxmf_conversation_folders (peer_hash, folder_id, created_at, updated_at)
                    VALUES (?, ?, ?, ?)
                    ON CONFLICT(peer_hash) DO UPDATE SET
                        folder_id = EXCLUDED.folder_id,
                        updated_at = EXCLUDED.updated_at
                    """,
                    [(h, folder_id, now, now) for h in peer_hashes],
                )

    def get_all_conversation_folders(self):
        return self.provider.fetchall("SELECT * FROM lxmf_conversation_folders")
