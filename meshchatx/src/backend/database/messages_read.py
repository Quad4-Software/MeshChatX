# SPDX-License-Identifier: 0BSD


from .provider import clamp_limit_offset


class MessageReadMixin:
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
            ORDER BY COALESCE(s.timestamp, 0) DESC, s.latest_message_id DESC
            LIMIT 10000
        """
        return self.provider.fetchall(query)

    def get_failed_messages_for_destination(self, destination_hash):
        return self.provider.fetchall(
            "SELECT * FROM lxmf_messages WHERE state = 'failed' AND peer_hash = ? ORDER BY id ASC",
            (destination_hash,),
        )

    def get_failed_messages_count(self, destination_hash):
        row = self.provider.fetchone(
            "SELECT COUNT(*) as count FROM lxmf_messages WHERE state = 'failed' AND peer_hash = ?",
            (destination_hash,),
        )
        return row["count"] if row else 0
