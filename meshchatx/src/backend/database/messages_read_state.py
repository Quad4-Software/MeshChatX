# SPDX-License-Identifier: 0BSD

from datetime import UTC, datetime

from .messages_created_at import (
    _lxmf_created_at_epoch,
)


class MessageReadStateMixin:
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
