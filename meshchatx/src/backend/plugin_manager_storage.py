# SPDX-License-Identifier: 0BSD

from __future__ import annotations

import contextlib
import sqlite3


class PluginManagerStorageMixin:
    def storage_get(self, plugin_id: str, key: str) -> str | None:
        record = self._require_plugin(plugin_id)
        if not self._storage_allowed(record):
            raise PermissionError("storage permission not granted")
        if not isinstance(key, str) or not key or len(key) > 256:
            raise ValueError("storage key must be 1-256 chars")
        with contextlib.closing(sqlite3.connect(self.state_db_path)) as conn:
            row = conn.execute(
                "SELECT storage_value FROM plugin_storage WHERE plugin_id = ? AND storage_key = ?",
                (plugin_id, key),
            ).fetchone()
        return row[0] if row else None

    def storage_set(self, plugin_id: str, key: str, value: str) -> None:
        record = self._require_plugin(plugin_id)
        if not self._storage_allowed(record):
            raise PermissionError("storage permission not granted")
        if not isinstance(key, str) or len(key) > 256 or not key:
            raise ValueError("storage key must be 1-256 chars")
        if (
            not isinstance(value, str)
            or len(value.encode("utf-8", errors="replace")) > 256 * 1024
        ):
            raise ValueError("storage value exceeds 256 KiB")
        with contextlib.closing(sqlite3.connect(self.state_db_path)) as conn:
            with conn:
                conn.execute(
                    """
        INSERT INTO plugin_storage (plugin_id, storage_key, storage_value)
        VALUES (?, ?, ?)
        ON CONFLICT(plugin_id, storage_key) DO UPDATE SET storage_value = excluded.storage_value
        """,
                    (plugin_id, key, value),
                )

    def storage_delete(self, plugin_id: str, key: str) -> bool:
        record = self._require_plugin(plugin_id)
        if not self._storage_allowed(record):
            raise PermissionError("storage permission not granted")
        if not isinstance(key, str) or not key or len(key) > 256:
            raise ValueError("storage key must be 1-256 chars")
        with contextlib.closing(sqlite3.connect(self.state_db_path)) as conn:
            with conn:
                cursor = conn.execute(
                    "DELETE FROM plugin_storage WHERE plugin_id = ? AND storage_key = ?",
                    (plugin_id, key),
                )
        return cursor.rowcount > 0

    def storage_list(self, plugin_id: str, limit: int = 500) -> list[str]:
        record = self._require_plugin(plugin_id)
        if not self._storage_allowed(record):
            raise PermissionError("storage permission not granted")
        limit = max(1, min(int(limit or 500), 1000))
        with contextlib.closing(sqlite3.connect(self.state_db_path)) as conn:
            rows = conn.execute(
                "SELECT storage_key FROM plugin_storage WHERE plugin_id = ? ORDER BY storage_key LIMIT ?",
                (plugin_id, limit),
            ).fetchall()
        return [row[0] for row in rows]

    def storage_clear(self, plugin_id: str) -> int:
        record = self._require_plugin(plugin_id)
        if not self._storage_allowed(record):
            raise PermissionError("storage permission not granted")
        with contextlib.closing(sqlite3.connect(self.state_db_path)) as conn:
            with conn:
                cursor = conn.execute(
                    "DELETE FROM plugin_storage WHERE plugin_id = ?",
                    (plugin_id,),
                )
        return cursor.rowcount

    def network_fetch_allowed(self, plugin_id: str) -> bool:
        record = self._require_plugin(plugin_id)
        if not record.enabled:
            return False
        return self._network_fetch_allowed(record)
