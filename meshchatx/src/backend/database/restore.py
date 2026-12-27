# SPDX-License-Identifier: 0BSD

import logging
import os
import shutil
import tempfile
import zipfile
from contextlib import suppress
from datetime import UTC, datetime

from .constants import (
    BACKUP_SKIP_DIR_PREFIXES,
    INTEGRITY_MANIFEST_NAME,
)

_log = logging.getLogger("meshchatx.database")


class DatabaseRestoreError(RuntimeError):
    pass


class DatabaseRestoreMixin:
    def _repair_interrupted_restore(self) -> None:
        """Recover when a restore was killed between the aside and staged moves.

        A hard kill in the middle of restore_database can leave the live
        database file moved into a .meshchatx-aside-* dir with nothing at the
        real path. Booting then creates an empty database and silently drops
        all history. Move the aside files back when the live file is absent.
        Staging leftovers are copies of a zip that still exists, so they are
        removed. Aside dirs that still hold a db while a live one exists are
        kept as a manual rollback artifact.
        """
        try:
            target_dir = self._identity_storage_dir()
        except ValueError:
            return
        db_path = self.provider.db_path
        if not db_path or db_path == ":memory:":
            return
        main_name = os.path.basename(db_path)
        try:
            names = os.listdir(target_dir)
        except OSError:
            return
        asides_with_db: list[str] = []
        for name in names:
            if not name.startswith(".meshchatx-"):
                continue
            full = os.path.join(target_dir, name)
            if not os.path.isdir(full):
                continue
            if name.startswith(".meshchatx-aside-"):
                for suffix in ("", "-wal", "-shm"):
                    aside_file = os.path.join(full, main_name + suffix)
                    live_file = db_path + suffix
                    if os.path.isfile(aside_file) and not os.path.exists(live_file):
                        try:
                            os.replace(aside_file, live_file)
                            _log.warning(
                                "Restored %s from interrupted restore aside %s",
                                live_file,
                                name,
                            )
                        except OSError as exc:
                            _log.warning(
                                "Failed to restore %s from aside %s: %s",
                                live_file,
                                name,
                                exc,
                            )
                try:
                    if not os.listdir(full):
                        os.rmdir(full)
                        continue
                except OSError:
                    pass
                if os.path.isfile(os.path.join(full, main_name)):
                    asides_with_db.append(full)
            elif name.startswith(".meshchatx-extras-aside-"):
                with suppress(Exception):
                    DatabaseRestoreMixin._restore_extras_aside(full, target_dir)
                shutil.rmtree(full, ignore_errors=True)
            elif name.startswith(".meshchatx-restore-"):
                shutil.rmtree(full, ignore_errors=True)
        # Keep only the newest aside holding a db as a manual rollback
        # artifact. Older ones are an unbounded disk leak.
        if len(asides_with_db) > 1:
            asides_with_db.sort(key=os.path.getmtime, reverse=True)
            for stale in asides_with_db[1:]:
                _log.warning("Removing stale interrupted-restore aside %s", stale)
                shutil.rmtree(stale, ignore_errors=True)

    @staticmethod
    def _safe_zip_extract_member(
        zf: zipfile.ZipFile,
        member: str,
        target_dir: str,
    ) -> None:
        from meshchatx.src.path_utils import is_safe_archive_member, is_under_root

        # Normalize separators and reject absolute / parent traversal early.
        normalized = member.replace("\\", "/")
        if not is_safe_archive_member(normalized):
            msg = f"Unsafe zip entry path: {member}"
            raise DatabaseRestoreError(msg)
        abs_target = os.path.realpath(target_dir)
        # realpath resolves existing symlink prefixes (e.g. identity_dir/plugins -> outside).
        abs_dest = os.path.realpath(os.path.join(target_dir, normalized))
        if not is_under_root(abs_dest, abs_target):
            msg = f"Unsafe zip entry path: {member}"
            raise DatabaseRestoreError(msg)
        info = zf.getinfo(member)
        zf.extract(member, target_dir)
        # ZipFile.extract applies stored unix mode bits verbatim, including
        # setuid/setgid/sticky and group/other access. Keep only owner rwx.
        stored_mode = (info.external_attr >> 16) & 0o7777
        sanitized_mode = stored_mode & 0o700
        if sanitized_mode:
            try:
                os.chmod(abs_dest, sanitized_mode)
            except OSError:
                pass

    @staticmethod
    def _check_zip_fits_disk(zf: zipfile.ZipFile, target_dir: str) -> None:
        """Refuse a restore whose uncompressed payload cannot fit on disk.

        Extraction failing halfway leaves a half-restored staging dir. A
        failed zip bomb also fills the disk the database lives on.
        """
        total = sum(info.file_size for info in zf.infolist() if not info.is_dir())
        free = shutil.disk_usage(target_dir).free
        headroom = max(total // 10, 64 * 1024 * 1024)
        if total + headroom > free:
            msg = (
                f"Backup needs {total + headroom} bytes free but only "
                f"{free} bytes are available on the storage disk"
            )
            raise DatabaseRestoreError(msg)

    @staticmethod
    def _looks_like_sqlite(path: str) -> bool:
        try:
            with open(path, "rb") as handle:
                return handle.read(16) == b"SQLite format 3\x00"
        except OSError:
            return False

    def restore_database(self, backup_path: str):
        if not os.path.exists(backup_path):
            msg = "Backup not found"
            raise FileNotFoundError(msg)

        paths = self._database_paths()
        self._checkpoint_and_close()

        target_dir = os.path.dirname(paths["main"])
        main_name = os.path.basename(paths["main"])
        staging_dir = tempfile.mkdtemp(prefix=".meshchatx-restore-", dir=target_dir)
        integrity_rows = None
        try:
            if zipfile.is_zipfile(backup_path):
                with zipfile.ZipFile(backup_path, "r") as zf:
                    self._check_zip_fits_disk(zf, target_dir)
                    for member in zf.namelist():
                        if member.endswith("/"):
                            continue
                        self._safe_zip_extract_member(zf, member, staging_dir)
            else:
                shutil.copy2(backup_path, os.path.join(staging_dir, main_name))

            staging_main = os.path.join(staging_dir, main_name)
            if not os.path.exists(staging_main):
                # Zip may use a different basename for the primary db file.
                candidates = [
                    os.path.join(staging_dir, name)
                    for name in os.listdir(staging_dir)
                    if name.endswith(".db") and not name.endswith(("-wal", "-shm"))
                ]
                if len(candidates) == 1:
                    staging_main = candidates[0]
                else:
                    raise DatabaseRestoreError(
                        "Backup does not contain a primary database file",
                    )

            if not self._looks_like_sqlite(staging_main):
                raise DatabaseRestoreError(
                    "Restored file is not a valid SQLite database",
                )

            aside_dir = tempfile.mkdtemp(
                prefix=".meshchatx-aside-",
                dir=target_dir,
            )
            pre_restore_copy: str | None = None
            try:
                for live_path in paths.values():
                    if os.path.exists(live_path):
                        shutil.move(
                            live_path,
                            os.path.join(aside_dir, os.path.basename(live_path)),
                        )

                shutil.move(staging_main, paths["main"])
                for suffix, key in (("-wal", "wal"), ("-shm", "shm")):
                    staged = os.path.join(
                        staging_dir,
                        os.path.basename(paths["main"]) + suffix,
                    )
                    if not os.path.exists(staged):
                        staged = os.path.join(
                            staging_dir,
                            os.path.basename(staging_main) + suffix,
                        )
                    if os.path.exists(staged):
                        shutil.move(staged, paths[key])

                try:
                    self.initialize()
                except Exception as exc:
                    self._restore_aside_files(aside_dir, paths)
                    with suppress(Exception):
                        self.initialize()
                    raise DatabaseRestoreError(
                        f"Restored files from backup but database failed to open: {exc!s}",
                    ) from exc
                self._tune_sqlite_pragmas()
                integrity_rows = self.provider.integrity_check()
                integrity = self._integrity_labels(integrity_rows)
                if integrity and integrity[0] != "ok":
                    self.close_all()
                    self._restore_aside_files(aside_dir, paths)
                    with suppress(Exception):
                        self.initialize()
                    raise DatabaseRestoreError(
                        f"Restored backup failed integrity check: {integrity[0]!s}",
                    )
                try:
                    self._copy_identity_storage_from_staging(
                        staging_dir,
                        target_dir,
                        main_name,
                    )
                except Exception as exc:
                    self.close_all()
                    self._restore_aside_files(aside_dir, paths)
                    with suppress(Exception):
                        self.initialize()
                    raise DatabaseRestoreError(
                        f"Restored database but identity files failed to copy: {exc!s}",
                    ) from exc
                # The manifest on disk still describes the pre-restore tree.
                # Drop it so a bare restore cannot block the next boot. The
                # app-level restore writes a fresh signed baseline.
                with suppress(OSError):
                    os.remove(
                        os.path.join(target_dir, INTEGRITY_MANIFEST_NAME),
                    )
                # The pre-restore backup baseline would flag the restored db
                # as a content anomaly at next open. Re-baseline it.
                with suppress(Exception):
                    stats = self._get_current_db_content_stats()
                    if stats.get("message_count", -1) >= 0:
                        self._write_backup_baseline(
                            target_dir,
                            stats["message_count"],
                            stats["total_bytes"],
                            stats.get("main_bytes"),
                        )
                pre_restore_copy = self._preserve_pre_restore_copy(
                    aside_dir,
                    target_dir,
                )
            finally:
                shutil.rmtree(aside_dir, ignore_errors=True)
        finally:
            shutil.rmtree(staging_dir, ignore_errors=True)

        return {
            "restored_from": backup_path,
            "integrity_check": integrity_rows,
            "health": self.get_database_health_snapshot(),
            "pre_restore_copy": pre_restore_copy,
        }

    @staticmethod
    def _preserve_pre_restore_copy(aside_dir: str, target_dir: str) -> str | None:
        backups_dir = os.path.join(target_dir, "database-backups")
        timestamp = datetime.now(UTC).strftime("%Y%m%d-%H%M%S")
        dest = os.path.join(backups_dir, f"pre-restore-{timestamp}")
        try:
            os.makedirs(backups_dir, mode=0o700, exist_ok=True)
            suffix = 0
            while os.path.exists(dest):
                suffix += 1
                dest = os.path.join(
                    backups_dir,
                    f"pre-restore-{timestamp}-{suffix}",
                )
            os.rename(aside_dir, dest)
        except OSError as exc:
            _log.warning(
                "Could not keep pre-restore copy at %s: %s",
                dest,
                exc,
            )
            return None
        try:
            kept = sorted(
                (
                    name
                    for name in os.listdir(backups_dir)
                    if name.startswith("pre-restore-")
                ),
                reverse=True,
            )[:2]
            for name in os.listdir(backups_dir):
                if name.startswith("pre-restore-") and name not in kept:
                    shutil.rmtree(
                        os.path.join(backups_dir, name),
                        ignore_errors=True,
                    )
        except OSError:
            pass
        return dest

    @staticmethod
    def _copy_identity_storage_from_staging(
        staging_dir: str,
        target_dir: str,
        main_name: str,
    ) -> None:
        skip = {main_name, f"{main_name}-wal", f"{main_name}-shm"}
        main_stem = os.path.splitext(main_name)[0]
        extras_aside = tempfile.mkdtemp(
            prefix=".meshchatx-extras-aside-",
            dir=target_dir,
        )
        created: list[str] = []
        try:
            for root, _dirs, files in os.walk(staging_dir, followlinks=False):
                for name in files:
                    src = os.path.join(root, name)
                    rel = os.path.relpath(src, staging_dir)
                    rel_parts = rel.split(os.sep)
                    if any(
                        part.startswith(BACKUP_SKIP_DIR_PREFIXES) for part in rel_parts
                    ):
                        continue
                    if rel in skip or rel == INTEGRITY_MANIFEST_NAME:
                        continue
                    if name.endswith(("-wal", "-shm")) and name.startswith(main_stem):
                        continue
                    if os.path.islink(src):
                        continue
                    dest = os.path.join(target_dir, rel)
                    dest_dir = os.path.dirname(dest)
                    if dest_dir:
                        os.makedirs(dest_dir, exist_ok=True)
                    if os.path.lexists(dest):
                        aside = os.path.join(extras_aside, rel)
                        aside_dir = os.path.dirname(aside)
                        if aside_dir:
                            os.makedirs(aside_dir, exist_ok=True)
                        shutil.move(dest, aside)
                    shutil.copy2(src, dest)
                    created.append(dest)
        except Exception:
            for dest in reversed(created):
                with suppress(OSError):
                    if os.path.lexists(dest) and not os.path.isdir(dest):
                        os.remove(dest)
            DatabaseRestoreMixin._restore_extras_aside(extras_aside, target_dir)
            raise
        finally:
            shutil.rmtree(extras_aside, ignore_errors=True)

    @staticmethod
    def _restore_extras_aside(extras_aside: str, target_dir: str) -> None:
        if not os.path.isdir(extras_aside):
            return
        for root, _dirs, files in os.walk(extras_aside, followlinks=False):
            for name in files:
                src = os.path.join(root, name)
                rel = os.path.relpath(src, extras_aside)
                dest = os.path.join(target_dir, rel)
                dest_dir = os.path.dirname(dest)
                if dest_dir:
                    os.makedirs(dest_dir, exist_ok=True)
                if os.path.isdir(dest):
                    continue
                DatabaseRestoreMixin._replace_from_aside(src, dest)

    @staticmethod
    def _replace_from_aside(aside: str, live_path: str) -> None:
        """Move aside onto live_path without deleting live first."""
        if not os.path.exists(aside):
            return
        with suppress(OSError):
            os.replace(aside, live_path)

    @staticmethod
    def _restore_aside_files(aside_dir: str, paths: dict) -> None:
        """Put previously moved live DB files back after a failed restore."""
        for live_path in paths.values():
            aside = os.path.join(aside_dir, os.path.basename(live_path))
            DatabaseRestoreMixin._replace_from_aside(aside, live_path)
