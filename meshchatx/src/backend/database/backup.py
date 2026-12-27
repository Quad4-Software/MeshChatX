# SPDX-License-Identifier: 0BSD

import json
import logging
import os
import shutil
import time
import zipfile
from contextlib import suppress
from datetime import UTC, datetime

from meshchatx.src.env_utils import env_int

from .constants import (
    _EPOCH_1980,
    _MIN_ZIP_DATE_TIME,
    BACKUP_MANIFEST_NAME,
    BACKUP_SKIP_DIR_NAMES,
    BACKUP_SKIP_DIR_PREFIXES,
    INTEGRITY_MANIFEST_NAME,
    PRE_MIGRATE_BACKUP_PREFIX,
)

_log = logging.getLogger("meshchatx.database")


def _zip_file_date_time(file_path: str) -> tuple:
    try:
        mtime = os.path.getmtime(file_path)
    except OSError:
        return _MIN_ZIP_DATE_TIME
    if mtime < _EPOCH_1980:
        return _MIN_ZIP_DATE_TIME
    return time.localtime(mtime)[:6]


def _zip_write_file(
    zf: zipfile.ZipFile,
    file_path: str,
    arcname: str | None = None,
) -> None:
    name = arcname if arcname is not None else os.path.basename(file_path)
    # O_NOFOLLOW closes the walk-to-open race: a file swapped for a symlink
    # between listing and read fails here instead of leaking outside data
    # into the backup.
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_BINARY", 0)
    fd = os.open(file_path, flags)
    zinfo = zipfile.ZipInfo(filename=name)
    zinfo.date_time = _zip_file_date_time(file_path)
    zinfo.compress_type = zipfile.ZIP_DEFLATED
    with os.fdopen(fd, "rb") as src, zf.open(zinfo, mode="w") as dst:
        shutil.copyfileobj(src, dst, length=1024 * 1024)


def _pre_migrate_backup_keep() -> int:
    keep = env_int("MESHCHAT_PRE_MIGRATE_BACKUP_KEEP", 5)
    return max(0, keep if keep is not None else 5)


class DatabaseBackupMixin:
    @staticmethod
    def _prune_pre_migrate_backups(
        storage_path: str,
        *,
        keep: int,
        preserve_path: str | None = None,
    ) -> None:
        if keep <= 0:
            return
        backup_dir = os.path.join(storage_path, "database-backups")
        if not os.path.isdir(backup_dir):
            return
        preserve_abs = os.path.abspath(preserve_path) if preserve_path else None
        entries: list[tuple[str, float]] = []
        for name in os.listdir(backup_dir):
            if not name.startswith(PRE_MIGRATE_BACKUP_PREFIX) or not name.endswith(
                ".zip",
            ):
                continue
            full = os.path.join(backup_dir, name)
            entries.append((full, os.stat(full).st_mtime))
        entries.sort(key=lambda item: item[1])
        idx = 0
        while len(entries) > keep and idx < len(entries):
            path, _mtime = entries[idx]
            if preserve_abs and os.path.abspath(path) == preserve_abs:
                idx += 1
                continue
            with suppress(OSError):
                os.remove(path)
            entries.pop(idx)

    def _add_identity_storage_to_zip(
        self,
        zf: zipfile.ZipFile,
        db_basenames: set[str],
        *,
        exclude_paths: set[str] | None = None,
    ) -> list[str]:
        identity_dir = self._identity_storage_dir()
        excluded = {os.path.abspath(path) for path in (exclude_paths or ())}
        included: list[str] = []
        for root, dirs, files in os.walk(identity_dir, followlinks=False):
            dirs[:] = [
                d
                for d in dirs
                if d not in BACKUP_SKIP_DIR_NAMES
                and not d.startswith(BACKUP_SKIP_DIR_PREFIXES)
                and not os.path.islink(os.path.join(root, d))
            ]
            for name in files:
                if name in db_basenames or name in (
                    BACKUP_MANIFEST_NAME,
                    INTEGRITY_MANIFEST_NAME,
                ):
                    continue
                full_path = os.path.join(root, name)
                if os.path.islink(full_path):
                    continue
                if os.path.abspath(full_path) in excluded:
                    continue
                rel_path = os.path.relpath(full_path, identity_dir).replace("\\", "/")
                if rel_path.startswith(".."):
                    continue
                _zip_write_file(zf, full_path, arcname=rel_path)
                included.append(rel_path)
        return included

    def _backup_to_zip(self, backup_path: str):
        paths = self._database_paths()
        os.makedirs(os.path.dirname(backup_path) or ".", exist_ok=True)
        # ensure WAL is checkpointed to get a consistent snapshot
        self._checkpoint_wal()

        main_filename = os.path.basename(paths["main"])
        db_basenames = {os.path.basename(p) for p in paths.values()}
        backup_abs = os.path.abspath(backup_path)
        with zipfile.ZipFile(backup_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            _zip_write_file(zf, paths["main"], arcname=main_filename)
            if os.path.exists(paths["wal"]):
                _zip_write_file(zf, paths["wal"], arcname=f"{main_filename}-wal")
            if os.path.exists(paths["shm"]):
                _zip_write_file(zf, paths["shm"], arcname=f"{main_filename}-shm")
            included = self._add_identity_storage_to_zip(
                zf,
                db_basenames,
                exclude_paths={backup_abs},
            )
            manifest = {
                "version": 1,
                "created_at": datetime.now(UTC).isoformat(),
                "includes_identity_storage": True,
                "files": sorted(included),
            }
            zf.writestr(BACKUP_MANIFEST_NAME, json.dumps(manifest, indent=2))

        return {
            "path": backup_path,
            "size": os.path.getsize(backup_path),
            "identity_files": len(included),
        }

    def _backup_pre_migration(self, from_version: int, to_version: int) -> dict:
        storage_path = self._identity_storage_dir()
        backup_dir = os.path.join(storage_path, "database-backups")
        os.makedirs(backup_dir, exist_ok=True)
        timestamp = datetime.now(UTC).strftime("%Y%m%d-%H%M%S")
        backup_path = self._unique_backup_path(
            backup_dir,
            f"{PRE_MIGRATE_BACKUP_PREFIX}v{from_version}-to-v{to_version}-",
            timestamp,
        )
        result = self._backup_to_zip(backup_path)
        print(
            f"Pre-migration backup written to {result['path']} ({result['size']} bytes)",
            flush=True,
        )
        return result

    def list_auto_backups(self, storage_path: str) -> list[dict]:
        backup_dir = os.path.join(storage_path, "database-backups")
        if not os.path.exists(backup_dir):
            return []

        backups = []
        for file in os.listdir(backup_dir):
            if not file.endswith(".zip"):
                continue
            full_path = os.path.join(backup_dir, file)
            stats = os.stat(full_path)
            backups.append(
                {
                    "name": file,
                    "path": full_path,
                    "size": stats.st_size,
                    "created_at": datetime.fromtimestamp(
                        stats.st_mtime,
                        UTC,
                    ).isoformat(),
                },
            )
        return sorted(backups, key=lambda row: row["created_at"], reverse=True)

    def copy_auto_backup(
        self,
        storage_path: str,
        filename: str,
        dest_path: str,
    ) -> dict:
        from meshchatx.src.path_utils import safe_path_under_dir

        if not isinstance(filename, str) or not filename or "\x00" in filename:
            msg = "Invalid backup name"
            raise ValueError(msg)
        normalized = filename.replace("\\", "/")
        if normalized != os.path.basename(normalized) or ".." in normalized:
            msg = "Invalid backup name"
            raise ValueError(msg)

        backup_dir = os.path.join(storage_path, "database-backups")
        name = filename if filename.endswith(".zip") else f"{filename}.zip"
        src = safe_path_under_dir(backup_dir, name)
        if not src or not os.path.isfile(src):
            msg = f"Backup not found: {name}"
            raise FileNotFoundError(msg)

        dest_parent = os.path.dirname(os.path.abspath(dest_path))
        if dest_parent:
            os.makedirs(dest_parent, exist_ok=True)
        shutil.copy2(src, dest_path)
        return {
            "name": name,
            "source": src,
            "path": os.path.abspath(dest_path),
            "size": os.path.getsize(dest_path),
        }

    def backup_database(
        self,
        storage_path,
        backup_path: str | None = None,
        max_count: int | None = None,
    ):
        default_dir = os.path.join(storage_path, "database-backups")
        os.makedirs(default_dir, exist_ok=True)
        timestamp = datetime.now(UTC).strftime("%Y%m%d-%H%M%S")
        current_stats = self._get_current_db_content_stats()
        baseline = self._read_backup_baseline(storage_path)
        suspicious = self._is_backup_suspicious(current_stats, baseline)

        if backup_path is None:
            prefix = "backup-SUSPICIOUS-" if suspicious else "backup-"
            backup_path = self._unique_backup_path(default_dir, prefix, timestamp)

        result = self._backup_to_zip(backup_path)

        if suspicious:
            _log.warning(
                "Backup data-loss guard: current DB looks wrong (was %s messages / %s bytes, now %s / %s). "
                "wrote backup-SUSPICIOUS-*.zip, skipping rotation",
                baseline.get("message_count"),
                baseline.get("total_bytes"),
                current_stats.get("message_count"),
                current_stats.get("total_bytes"),
            )
            print(
                "Backup data-loss guard: current database looks wrong "
                f"(was {baseline.get('message_count')} messages / {baseline.get('total_bytes')} bytes, "
                f"now {current_stats.get('message_count')} / {current_stats.get('total_bytes')}). "
                "Wrote backup-SUSPICIOUS-*.zip. Skipping rotation and baseline update. Check disk and DB.",
            )
            result["suspicious"] = True
            result["baseline"] = baseline
            result["current_stats"] = current_stats
            return result

        if current_stats.get("message_count", 0) < 0:
            _log.warning(
                "Backup message count unavailable, skipping rotation and baseline update",
            )
            result["count_unknown"] = True
            result["current_stats"] = current_stats
            return result

        if max_count is not None and max_count > 0:
            try:
                backups = []
                suspicious_backups = []
                for file in os.listdir(default_dir):
                    if (
                        not file.endswith(".zip")
                        or not file.startswith("backup-")
                        or file.startswith(PRE_MIGRATE_BACKUP_PREFIX)
                    ):
                        continue
                    full_path = os.path.join(default_dir, file)
                    stats = os.stat(full_path)
                    if "SUSPICIOUS" in file:
                        suspicious_backups.append((full_path, stats.st_mtime))
                    else:
                        backups.append((full_path, stats.st_mtime))

                for pool in (backups, suspicious_backups):
                    if len(pool) > max_count:
                        pool.sort(key=lambda x: x[1])
                        to_delete = pool[: len(pool) - max_count]
                        for path, _ in to_delete:
                            if os.path.exists(path):
                                os.remove(path)
            except Exception as e:
                print(f"Failed to cleanup old backups: {e}")

        self._write_backup_baseline(
            storage_path,
            current_stats["message_count"],
            current_stats["total_bytes"],
            current_stats.get("main_bytes"),
        )
        return result

    @staticmethod
    def _unique_backup_path(directory: str, prefix: str, timestamp: str) -> str:
        """Second-resolution timestamps collide. Never overwrite a backup."""
        candidate = os.path.join(directory, f"{prefix}{timestamp}.zip")
        counter = 2
        while os.path.exists(candidate):
            candidate = os.path.join(
                directory,
                f"{prefix}{timestamp}-{counter}.zip",
            )
            counter += 1
        return candidate

    def create_snapshot(self, storage_path, name: str):
        """Creates a named snapshot of the database."""
        snapshot_dir = os.path.join(storage_path, "snapshots")
        os.makedirs(snapshot_dir, exist_ok=True)
        # Ensure name is safe for filesystem
        safe_name = "".join(
            [c for c in name if c.isalnum() or c in (" ", ".", "-", "_")],
        ).strip()
        if not safe_name:
            safe_name = "unnamed_snapshot"

        snapshot_path = os.path.join(snapshot_dir, f"{safe_name}.zip")
        return self._backup_to_zip(snapshot_path)

    def list_snapshots(self, storage_path):
        """Lists all available snapshots."""
        snapshot_dir = os.path.join(storage_path, "snapshots")
        if not os.path.exists(snapshot_dir):
            return []

        snapshots = []
        for file in os.listdir(snapshot_dir):
            if file.endswith(".zip"):
                full_path = os.path.join(snapshot_dir, file)
                stats = os.stat(full_path)
                snapshots.append(
                    {
                        "name": file,
                        "path": full_path,
                        "size": stats.st_size,
                        "created_at": datetime.fromtimestamp(
                            stats.st_mtime,
                            UTC,
                        ).isoformat(),
                    },
                )
        return sorted(snapshots, key=lambda x: x["created_at"], reverse=True)

    def delete_snapshot_or_backup(
        self,
        storage_path,
        filename: str,
        is_backup: bool = False,
    ):
        """Deletes a database snapshot or auto-backup."""
        from meshchatx.src.path_utils import safe_path_under_dir

        if not isinstance(filename, str) or not filename or "\x00" in filename:
            msg = "Invalid path"
            raise ValueError(msg)
        normalized = filename.replace("\\", "/")
        if normalized != os.path.basename(normalized) or ".." in normalized:
            msg = "Invalid path"
            raise ValueError(msg)

        base_dir = "database-backups" if is_backup else "snapshots"
        directory = os.path.join(storage_path, base_dir)
        name = filename if filename.endswith(".zip") else f"{filename}.zip"
        abs_path = safe_path_under_dir(directory, name)
        if not abs_path:
            msg = "Invalid path"
            raise ValueError(msg)

        # Unlink the literal entry, not the resolved path: safe_path_under_dir
        # returns a realpath, so removing it would delete the target of a
        # symlink entry and leave the link itself behind.
        entry = os.path.join(directory, name)
        if os.path.lexists(entry):
            os.remove(entry)
            return True
        return False
