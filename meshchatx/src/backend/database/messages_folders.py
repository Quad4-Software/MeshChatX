# SPDX-License-Identifier: 0BSD

from datetime import UTC, datetime


class MessageFoldersMixin:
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
