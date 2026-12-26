# SPDX-License-Identifier: 0BSD

from datetime import UTC, datetime

from .messages_created_at import (
    _lxmf_created_at_cutoff_iso,
    _lxmf_created_at_epoch,
)
from .messages_schema import (
    _LXMF_RETENTION_CHUNK,
)
from .provider import clamp_limit_offset


class MessageRetentionMixin:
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
