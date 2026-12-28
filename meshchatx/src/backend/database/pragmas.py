# SPDX-License-Identifier: 0BSD

import logging
import os
import re
from contextlib import suppress

from meshchatx.src.backend.android_rns_perf import _is_android

_log = logging.getLogger("meshchatx.database")

_PRAGMA_READ_NAME_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*\Z")

_ALLOWED_WAL_CHECKPOINT_MODES = frozenset({"PASSIVE", "FULL", "RESTART", "TRUNCATE"})


def _normal_cache_size_kb() -> int:
    return -2000 if _is_android() else -8000


def _normal_mmap_size_bytes() -> int:
    return 8388608 if _is_android() else 67108864


def _sanitize_pragma_read_name(name: str | None) -> str | None:
    """Allow only simple SQLite pragma tokens for dynamic PRAGMA name reads."""
    if not name or not isinstance(name, str):
        return None
    token = name.strip()
    if not token or not _PRAGMA_READ_NAME_RE.match(token):
        return None
    return token


def _sanitize_wal_checkpoint_mode(mode: str) -> str:
    if not isinstance(mode, str):
        msg = "WAL checkpoint mode must be a string"
        raise ValueError(msg)
    m = mode.strip().upper()
    if m not in _ALLOWED_WAL_CHECKPOINT_MODES:
        msg = f"Invalid WAL checkpoint mode: {mode!r}"
        raise ValueError(msg)
    return m


class DatabasePragmaMixin:
    def execute_sql(self, query, params=None):
        return self.provider.execute(query, params)

    def _ensure_sqlite_temp_dir(self):
        """Prefer a storage-local temp dir so Landlock can open spill files."""
        try:
            db_dir = self._identity_storage_dir()
        except Exception:
            return None
        if not db_dir:
            return None
        temp_dir = os.path.join(db_dir, "sqlite-tmp")
        try:
            os.makedirs(temp_dir, exist_ok=True)
        except OSError:
            return None
        # SQLite uses TMPDIR for PRAGMA temp_store=FILE spill files.
        os.environ.update(
            {"TMPDIR": temp_dir, "TMP": temp_dir, "TEMP": temp_dir},
        )
        return temp_dir

    def _tune_sqlite_pragmas(self):
        try:
            self.provider.prefer_temp_store_file = False
            self.execute_sql("PRAGMA journal_mode=WAL")
            self.execute_sql("PRAGMA synchronous=NORMAL")
            self.execute_sql("PRAGMA wal_autocheckpoint=1000")
            self.execute_sql("PRAGMA temp_store=MEMORY")
            self.execute_sql(f"PRAGMA cache_size={_normal_cache_size_kb()}")
            self.execute_sql(f"PRAGMA mmap_size={_normal_mmap_size_bytes()}")
            self.execute_sql("PRAGMA busy_timeout=5000")  # 5 s wait on lock contention
            self._sqlite_memory_relaxed = False
        except Exception as exc:
            print(f"SQLite pragma setup failed: {exc}")

    def apply_memory_pressure_pragmas(
        self,
        relax: bool,
        *,
        landlock_active: bool = False,
        fs_sandbox_active: bool | None = None,
    ) -> bool:
        """Shrink SQLite cache under low RAM.

        FILE temp spills break complex conversation queries under filesystem
        sandboxes (Landlock or Windows AppContainer), even when TMPDIR is
        inside the allowed storage tree. Keep MEMORY temp while a FS sandbox
        is active and only reduce cache/mmap. Without a sandbox, FILE temp
        is still used.
        """
        sandbox_active = (
            landlock_active if fs_sandbox_active is None else bool(fs_sandbox_active)
        )
        try:
            if relax:
                self._ensure_sqlite_temp_dir()
                use_file_temp = not sandbox_active
                self.provider.prefer_temp_store_file = use_file_temp
                if use_file_temp:
                    self.execute_sql("PRAGMA temp_store=FILE")
                else:
                    self.execute_sql("PRAGMA temp_store=MEMORY")
                    _log.info(
                        "Memory pressure under FS sandbox: keeping temp_store=MEMORY",
                    )
                self.execute_sql("PRAGMA cache_size=-2000")  # 2 MB
                self.execute_sql("PRAGMA mmap_size=0")
                self._sqlite_memory_relaxed = True
            else:
                self.provider.prefer_temp_store_file = False
                self.execute_sql("PRAGMA temp_store=MEMORY")
                self.execute_sql(f"PRAGMA cache_size={_normal_cache_size_kb()}")
                self.execute_sql(f"PRAGMA mmap_size={_normal_mmap_size_bytes()}")
                self._sqlite_memory_relaxed = False
            return True
        except Exception as exc:
            print(f"SQLite memory-pressure pragma update failed: {exc}")
            return False

    def _get_pragma_value(self, pragma: str, default=None):
        safe = _sanitize_pragma_read_name(pragma)
        if safe is None:
            return default
        try:
            cursor = self.execute_sql(f"PRAGMA {safe}")
            row = cursor.fetchone()
            if row is None:
                return default
            return row[0]
        except Exception:
            return default

    def _checkpoint_wal(self, mode: str = "TRUNCATE"):
        safe_mode = _sanitize_wal_checkpoint_mode(mode)
        rows = self.execute_sql(f"PRAGMA wal_checkpoint({safe_mode})").fetchall()
        # sqlite3.Row is not JSON-serializable; the recovery endpoint embeds
        # this result in a JSON response.
        return [dict(row) for row in rows]

    def run_database_vacuum(self):
        try:
            # Attempt to checkpoint WAL, ignore errors if busy
            try:
                self._checkpoint_wal()
            except Exception as e:
                print(
                    f"Warning: WAL checkpoint during vacuum failed (non-critical): {e}",
                )

            self.execute_sql("VACUUM")
            self._tune_sqlite_pragmas()

            return {
                "health": self.get_database_health_snapshot(),
            }
        except Exception as e:
            # Wrap in a cleaner error message
            raise Exception(f"Database vacuum failed: {e!s}") from e

    def run_database_recovery(self):
        actions = []

        actions.append(
            {
                "step": "quick_check_before",
                "result": self._get_pragma_value("quick_check", "unknown"),
            },
        )

        actions.append({"step": "wal_checkpoint", "result": self._checkpoint_wal()})

        integrity_rows = self.provider.integrity_check()
        integrity = self._integrity_labels(integrity_rows)
        actions.append({"step": "integrity_check", "result": integrity})

        integrity_ok = bool(integrity) and integrity[0] == "ok"
        if integrity_ok:
            self.provider.vacuum()
            actions.append({"step": "vacuum", "result": "ok"})
            self._tune_sqlite_pragmas()
        else:
            actions.append({"step": "vacuum", "result": "skipped"})

        actions.append(
            {
                "step": "quick_check_after",
                "result": self._get_pragma_value("quick_check", "unknown"),
            },
        )

        return {
            "actions": actions,
            "health": self.get_database_health_snapshot(),
        }

    @staticmethod
    def _integrity_labels(rows) -> list:
        labels = []
        for row in rows or []:
            if isinstance(row, dict):
                labels.append(next(iter(row.values())))
            else:
                labels.append(row[0])
        return labels

    def _checkpoint_and_close(self):
        try:
            self._checkpoint_wal()
        except Exception as e:
            print(f"Failed to checkpoint WAL: {e}")
        try:
            self.close_all()
        except Exception as e:
            print(f"Failed to close database: {e}")

    def durable_shutdown(self):
        """Commit, force a durable WAL checkpoint, then close all connections.

        Use on SIGINT/SIGTERM and identity teardown so Ctrl+C cannot leave an
        uncheckpointed WAL that later fails PRAGMA quick_check.
        """
        try:
            # FULL before the final checkpoint so the last pages hit disk even
            # when the process is about to die (NORMAL can delay fsync).
            self.execute_sql("PRAGMA synchronous=FULL")
        except Exception as e:
            print(f"Failed to set synchronous=FULL before shutdown: {e}")
        try:
            self._checkpoint_wal("TRUNCATE")
        except Exception as e:
            print(f"Failed to checkpoint WAL during durable shutdown: {e}")
            with suppress(Exception):
                self._checkpoint_wal("FULL")
        try:
            self.close_all()
        except Exception as e:
            print(f"Failed to close database during durable shutdown: {e}")
