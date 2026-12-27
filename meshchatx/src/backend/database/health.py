# SPDX-License-Identifier: 0BSD

import logging
import os
import shutil
from datetime import UTC, datetime

from .constants import (
    _CONTENT_ANOMALY_PREFIX,
    BACKUP_BASELINE_FILENAME,
    MESSAGE_DROP_RATIO,
    MIN_SIZE_COMPARE_BYTES,
    MIN_SIZE_RATIO,
    MIN_WIPE_MESSAGE_COUNT,
)

_log = logging.getLogger("meshchatx.database")


def merge_health_issues(existing, incoming):
    """Merge health issue lists without duplicating content-anomaly snapshots.

    Quick then full open checks can produce two anomaly strings that differ
    only in live byte counts (WAL growth). Keep the first anomaly.
    """
    merged: list[str] = []
    have_anomaly = False
    for issue in list(existing or []) + list(incoming or []):
        if not issue or not isinstance(issue, str):
            continue
        if issue in merged:
            continue
        if issue.startswith(_CONTENT_ANOMALY_PREFIX):
            if have_anomaly:
                continue
            have_anomaly = True
        merged.append(issue)
    return merged


class DatabaseHealthMixin:
    def _get_database_file_stats(self):
        def size_for(path):
            try:
                return os.path.getsize(path)
            except OSError:
                return 0

        db_path = self.provider.db_path
        wal_path = f"{db_path}-wal"
        shm_path = f"{db_path}-shm"

        main_bytes = size_for(db_path)
        wal_bytes = size_for(wal_path)
        shm_bytes = size_for(shm_path)

        return {
            "main_bytes": main_bytes,
            "wal_bytes": wal_bytes,
            "shm_bytes": shm_bytes,
            "total_bytes": main_bytes + wal_bytes + shm_bytes,
        }

    def _get_backup_baseline_path(self, storage_path):
        default_dir = os.path.join(storage_path, "database-backups")
        return os.path.join(default_dir, BACKUP_BASELINE_FILENAME)

    def _read_backup_baseline(self, storage_path):
        from meshchatx.src.json_store import load_json

        path = self._get_backup_baseline_path(storage_path)
        return load_json(path)

    def _write_backup_baseline(
        self,
        storage_path,
        message_count,
        total_bytes,
        main_bytes=None,
    ):
        path = self._get_backup_baseline_path(storage_path)
        try:
            data = {
                "message_count": message_count,
                "total_bytes": total_bytes,
                "timestamp": datetime.now(UTC).isoformat(),
            }
            if main_bytes is not None:
                data["main_bytes"] = main_bytes
            from meshchatx.src.json_store import save_json

            save_json(path, data, indent=2, newline=False)
        except OSError as e:
            print(f"Failed to write backup baseline: {e}")

    def _get_current_db_content_stats(self):
        stats = self._get_database_file_stats()
        try:
            message_count = self.messages.count_lxmf_messages()
        except Exception:
            message_count = -1
        return {
            "message_count": message_count,
            "total_bytes": stats["total_bytes"],
            "main_bytes": stats["main_bytes"],
        }

    @staticmethod
    def _size_bytes_for_compare(current_stats, baseline):
        """Prefer main file size when both sides have it.

        total_bytes includes WAL and SHM, which shrink on checkpoint or vacuum
        without any message loss.
        """
        prev_main = baseline.get("main_bytes")
        curr_main = current_stats.get("main_bytes")
        if prev_main is not None and curr_main is not None:
            return prev_main, curr_main
        return (
            baseline.get("total_bytes", 0),
            current_stats.get("total_bytes", 0),
        )

    def _is_backup_suspicious(self, current_stats, baseline):
        if not baseline:
            return False
        prev_count = baseline.get("message_count", 0)
        curr_count = current_stats.get("message_count", 0)
        if curr_count < 0:
            return False
        prev_bytes, curr_bytes = self._size_bytes_for_compare(current_stats, baseline)
        if prev_count >= MIN_WIPE_MESSAGE_COUNT and curr_count == 0:
            return True
        if (
            prev_bytes > MIN_SIZE_COMPARE_BYTES
            and curr_bytes < prev_bytes * MIN_SIZE_RATIO
            and prev_count > 0
            and curr_count < prev_count * MESSAGE_DROP_RATIO
        ):
            return True
        return False

    merge_health_issues = staticmethod(merge_health_issues)

    def check_db_health_at_open(self, storage_path, *, quick: bool = False):
        """Run integrity and baseline checks after opening the database.

        Returns human-readable issue strings. Empty if healthy.
        When quick is True, use PRAGMA quick_check instead of full integrity_check.
        """
        issues = []
        try:
            integrity_rows = (
                self.provider.quick_check()
                if quick
                else self.provider.integrity_check()
            )
            check_label = "quick check" if quick else "integrity check"
            if not integrity_rows:
                issues.append(f"Database {check_label} failed: no result")
                _log.warning("DB open health check: no result")
            else:
                first = integrity_rows[0]
                val = (
                    next(iter(first.values())) if isinstance(first, dict) else first[0]
                )
                if val != "ok":
                    issues.append(f"Database {check_label} failed: {val!s}")
                    _log.warning("DB open health check: %s", val)
        except Exception as e:
            msg = f"Database integrity check error: {e!s}"
            issues.append(msg)
            _log.warning("DB open health check: %s", msg)

        try:
            current = self._get_current_db_content_stats()
            baseline = self._read_backup_baseline(storage_path)
            if self._is_backup_suspicious(current, baseline):
                prev_c = baseline.get("message_count", 0)
                prev_b = baseline.get("total_bytes", 0)
                curr_c = current.get("message_count", 0)
                curr_b = current.get("total_bytes", 0)
                msg = (
                    f"Database content anomaly: was {prev_c} messages / {prev_b} bytes, "
                    f"now {curr_c} / {curr_b}. Restore from backup if needed."
                )
                issues.append(msg)
                _log.warning("DB open health check: %s", msg)
            else:
                _log.info(
                    "DB open health check ok: messages=%s total_bytes=%s",
                    current.get("message_count"),
                    current.get("total_bytes"),
                )
        except Exception as e:
            _log.warning("DB open health check (baseline): %s", e)

        return issues

    def check_db_health_at_close(self, storage_path):
        """Run health checks before closing the database (for logging only).

        Uses quick_check instead of full integrity_check so Ctrl+C during
        shutdown is less likely to race a long scan. Returns issue strings.
        Empty if healthy.
        """
        issues = []
        try:
            quick_rows = self.provider.quick_check()
            if not quick_rows:
                issues.append("Database quick_check failed: no result")
                _log.warning("DB close health check: no result")
            else:
                first = quick_rows[0]
                val = (
                    next(iter(first.values())) if isinstance(first, dict) else first[0]
                )
                if val != "ok":
                    issues.append(f"Database integrity check failed: {val!s}")
                    _log.warning("DB close health check: quick_check failed")
        except Exception as e:
            _log.warning("DB close health check: %s", e)

        try:
            current = self._get_current_db_content_stats()
            baseline = self._read_backup_baseline(storage_path)
            if self._is_backup_suspicious(current, baseline):
                issues.append(
                    "Database content anomaly detected at close. Consider restoring from backup.",
                )
                _log.warning("DB close health check: content anomaly")
            else:
                _log.info(
                    "DB close health check ok: messages=%s total_bytes=%s",
                    current.get("message_count"),
                    current.get("total_bytes"),
                )
        except Exception as e:
            _log.warning("DB close health check (baseline): %s", e)

        return issues

    def get_database_health_snapshot(self):
        page_size = self._get_pragma_value("page_size", 0) or 0
        page_count = self._get_pragma_value("page_count", 0) or 0
        freelist_pages = self._get_pragma_value("freelist_count", 0) or 0
        freelist_bytes = (
            page_size * freelist_pages if page_size > 0 and freelist_pages > 0 else 0
        )
        if freelist_bytes > 0:
            free_bytes = freelist_bytes
        else:
            try:
                db_path = self.provider.db_path
                if not db_path:
                    free_bytes = 0
                else:
                    db_dir = os.path.dirname(os.path.abspath(db_path))
                    free_bytes = shutil.disk_usage(db_dir).free if db_dir else 0
            except OSError:
                free_bytes = 0

        return {
            "quick_check": self._get_pragma_value("quick_check", "unknown"),
            "journal_mode": self._get_pragma_value("journal_mode", "unknown"),
            "synchronous": self._get_pragma_value("synchronous", None),
            "wal_autocheckpoint": self._get_pragma_value("wal_autocheckpoint", None),
            "auto_vacuum": self._get_pragma_value("auto_vacuum", None),
            "page_size": page_size,
            "page_count": page_count,
            "freelist_pages": freelist_pages,
            "estimated_free_bytes": free_bytes,
            "files": self._get_database_file_stats(),
        }
