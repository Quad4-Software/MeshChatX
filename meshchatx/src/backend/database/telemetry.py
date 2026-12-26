# SPDX-License-Identifier: 0BSD

import json
from datetime import UTC, datetime

from .provider import DatabaseProvider, clamp_limit_offset, iter_sql_chunks

# Cap stored rows per peer so remote-controlled timestamps cannot grow
# the table without bound.
MAX_TELEMETRY_ROWS_PER_DESTINATION = 1000

# Sane window for remote-supplied telemetry timestamps, relative to now.
TELEMETRY_MAX_PAST_SEC = 30 * 24 * 60 * 60
TELEMETRY_MAX_FUTURE_SEC = 24 * 60 * 60


class TelemetryDAO:
    def __init__(self, provider: DatabaseProvider):
        self.provider = provider

    def upsert_telemetry(
        self,
        destination_hash,
        timestamp,
        data,
        received_from=None,
        physical_link=None,
    ):
        now = datetime.now(UTC).isoformat()

        # If physical_link is a dict, convert to json
        if isinstance(physical_link, dict):
            physical_link = json.dumps(physical_link)

        self.provider.execute(
            """
            INSERT INTO lxmf_telemetry (destination_hash, timestamp, data, received_from, physical_link, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(destination_hash, timestamp) DO UPDATE SET
                data = EXCLUDED.data,
                received_from = EXCLUDED.received_from,
                physical_link = EXCLUDED.physical_link,
                updated_at = EXCLUDED.updated_at
        """,
            (destination_hash, timestamp, data, received_from, physical_link, now, now),
        )
        self.trim_telemetry_for_destination(destination_hash)

    def trim_telemetry_for_destination(
        self,
        destination_hash,
        max_rows=MAX_TELEMETRY_ROWS_PER_DESTINATION,
    ):
        """Delete oldest rows for this destination until at most max_rows remain."""
        if max_rows < 1 or not destination_hash:
            return
        row = self.provider.fetchone(
            "SELECT COUNT(*) AS c FROM lxmf_telemetry WHERE destination_hash = ?",
            (destination_hash,),
        )
        count = int(row["c"]) if row else 0
        excess = count - max_rows
        if excess <= 0:
            return
        self.provider.execute(
            """
            DELETE FROM lxmf_telemetry WHERE id IN (
                SELECT id FROM lxmf_telemetry
                WHERE destination_hash = ?
                ORDER BY timestamp ASC, id ASC
                LIMIT ?
            )
            """,
            (destination_hash, excess),
        )

    def get_latest_telemetry(self, destination_hash):
        return self.provider.fetchone(
            "SELECT * FROM lxmf_telemetry WHERE destination_hash = ? ORDER BY timestamp DESC LIMIT 1",
            (destination_hash,),
        )

    def get_telemetry_history(self, destination_hash, limit=100, offset=0):
        safe_limit, safe_offset = clamp_limit_offset(
            limit,
            offset,
            default_limit=100,
            max_limit=1000,
        )
        return self.provider.fetchall(
            "SELECT * FROM lxmf_telemetry WHERE destination_hash = ? ORDER BY timestamp DESC LIMIT ? OFFSET ?",
            (destination_hash, safe_limit, safe_offset),
        )

    def get_all_latest_telemetry(self):
        # Get the latest telemetry entry for every unique destination_hash
        query = """
            SELECT t1.* FROM lxmf_telemetry t1
            JOIN (
                SELECT destination_hash, MAX(timestamp) as max_ts
                FROM lxmf_telemetry
                GROUP BY destination_hash
            ) t2 ON t1.destination_hash = t2.destination_hash AND t1.timestamp = t2.max_ts
            ORDER BY t1.timestamp DESC
        """
        return self.provider.fetchall(query)

    def is_tracking(self, destination_hash):
        row = self.provider.fetchone(
            "SELECT is_tracking FROM telemetry_tracking WHERE destination_hash = ?",
            (destination_hash,),
        )
        return bool(row["is_tracking"]) if row else False

    def get_tracking_states(self, destination_hashes):
        """Batch lookup of tracking flags for conversation list rows."""
        if not destination_hashes:
            return {}
        unique = []
        seen = set()
        for destination_hash in destination_hashes:
            if not destination_hash or destination_hash in seen:
                continue
            seen.add(destination_hash)
            unique.append(destination_hash)
        if not unique:
            return {}
        out = {}
        for chunk in iter_sql_chunks(unique):
            placeholders = ", ".join(["?"] * len(chunk))
            rows = self.provider.fetchall(
                f"SELECT destination_hash, is_tracking FROM telemetry_tracking "  # nosec: BAN-B608
                f"WHERE destination_hash IN ({placeholders})",
                tuple(chunk),
            )
            for row in rows:
                out[row["destination_hash"]] = bool(row["is_tracking"])
        return out

    def toggle_tracking(self, destination_hash, is_tracking=None):
        if is_tracking is None:
            is_tracking = not self.is_tracking(destination_hash)

        now = datetime.now(UTC).isoformat()
        self.provider.execute(
            """
            INSERT INTO telemetry_tracking (destination_hash, is_tracking, unanswered_count, updated_at)
            VALUES (?, ?, 0, ?)
            ON CONFLICT(destination_hash) DO UPDATE SET
                is_tracking = EXCLUDED.is_tracking,
                unanswered_count = 0,
                updated_at = EXCLUDED.updated_at
        """,
            (destination_hash, int(is_tracking), now),
        )
        return is_tracking

    def mark_request_sent(self, destination_hash, timestamp=None):
        """Record an outbound request.

        Stamps last_request_at and grows the unanswered counter that
        drives request backoff.
        """
        import time

        ts = time.time() if timestamp is None else timestamp
        self.provider.execute(
            "UPDATE telemetry_tracking SET last_request_at = ?, "
            "unanswered_count = COALESCE(unanswered_count, 0) + 1 "
            "WHERE destination_hash = ?",
            (ts, destination_hash),
        )

    def mark_response_received(self, destination_hash):
        """Reset the unanswered counter when the peer sends telemetry.

        Only applies to rows that exist, which keeps tracking state
        meaningful.
        """
        self.provider.execute(
            "UPDATE telemetry_tracking SET unanswered_count = 0 "
            "WHERE destination_hash = ? AND COALESCE(unanswered_count, 0) > 0",
            (destination_hash,),
        )

    def get_tracked_peers(self):
        return self.provider.fetchall(
            "SELECT * FROM telemetry_tracking WHERE is_tracking = 1",
        )

    def update_last_request_at(self, destination_hash, timestamp=None):
        if timestamp is None:
            import time

            timestamp = time.time()
        self.provider.execute(
            "UPDATE telemetry_tracking SET last_request_at = ? WHERE destination_hash = ?",
            (timestamp, destination_hash),
        )
