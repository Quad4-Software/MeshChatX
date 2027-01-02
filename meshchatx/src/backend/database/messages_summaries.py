# SPDX-License-Identifier: 0BSD


class MessageSummariesMixin:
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
            ORDER BY COALESCE(timestamp, 0) DESC, id DESC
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
            WHERE COALESCE(EXCLUDED.timestamp, 0)
                > COALESCE(lxmf_conversation_summaries.timestamp, 0)
               OR (
                   COALESCE(EXCLUDED.timestamp, 0)
                       = COALESCE(lxmf_conversation_summaries.timestamp, 0)
                   AND EXCLUDED.latest_message_id
                       >= lxmf_conversation_summaries.latest_message_id
               )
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
