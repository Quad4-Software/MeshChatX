# SPDX-License-Identifier: 0BSD AND MIT


import contextlib
import logging
import os
import sys
import threading
import time

import RNS

from meshchatx.src.backend.meshchat_rns_bootstrap import _atomic_copy_identity_file
from meshchatx.src.env_utils import env_int, env_set
from meshchatx.src.path_utils import is_path_within_dir

logger = logging.getLogger("meshchatx")


class ReticulumMeshChatDatabaseAdminMixin:
    def backup_database(self, backup_path=None):
        if not self.database:
            raise RuntimeError("Database not initialized")
        return self.database.backup_database(self.storage_path, backup_path)

    def list_database_backups(self):
        if not self.database:
            raise RuntimeError("Database not initialized")
        return self.database.list_auto_backups(self.storage_path)

    def export_database_backup(self, name: str, dest_path: str):
        if not self.database:
            raise RuntimeError("Database not initialized")
        return self.database.copy_auto_backup(self.storage_path, name, dest_path)

    def prepare_for_database_restore(self) -> str | None:
        db_path = self.database_path
        self._teardown_all_contexts_for_reload()
        from meshchatx.src.backend.database.provider import DatabaseProvider

        DatabaseProvider.close_all_instances()
        return db_path

    @staticmethod
    def _schedule_process_restart(delay: float = 1.0) -> None:
        def restart():
            time.sleep(delay)
            try:
                os.execv(sys.executable, [sys.executable, *sys.argv])  # noqa: S606
            except Exception as e:
                print(f"Failed to restart: {e}")
                os._exit(0)

        threading.Thread(target=restart, daemon=True).start()

    def _database_unrecoverable(self) -> None:
        """Provider reports a wedge that survived a full connection reset.

        Restarting execs over the same environment, so the attempt counter
        in MESHCHAT_DB_WEDGE_RESTARTS bounds the restart loop if the
        underlying storage is broken beyond in-process repair.
        """
        attempts = env_int("MESHCHAT_DB_WEDGE_RESTARTS", 0) or 0
        if attempts >= 2:
            logger.error(
                "SQLite wedge persists across %d restarts. Serving 503s instead "
                "of restart-looping",
                attempts,
            )
            return
        env_set("MESHCHAT_DB_WEDGE_RESTARTS", str(attempts + 1))
        logger.error(
            "SQLite wedge unrecoverable after connection reset. Restarting process",
        )
        self._schedule_process_restart()

    def restore_database(self, backup_path, *, relaunch: bool = False):
        # Two concurrent restores would interleave aside/staging moves and
        # corrupt the live database. Serialize them.
        with self._restore_lock:
            return self._restore_database_locked(backup_path, relaunch=relaunch)

    def _restore_database_locked(self, backup_path, *, relaunch: bool = False):
        db_path = self.prepare_for_database_restore()
        if not db_path:
            raise RuntimeError("Database path is unknown")
        try:
            from meshchatx.src.backend.database import Database

            db = Database(db_path)
            try:
                result = db.restore_database(backup_path)
            finally:
                db.close_all()
            identity_storage_file = os.path.join(os.path.dirname(db_path), "identity")
            main_identity_file = self.identity_file_path or os.path.join(
                self.storage_dir,
                "identity",
            )
            restored_identity_hash = None
            if os.path.isfile(identity_storage_file):
                try:
                    restored_identity = RNS.Identity.from_file(identity_storage_file)
                    restored_identity_hash = restored_identity.hash.hex()
                except Exception as exc:
                    print(
                        "Restored identity file is invalid. Keeping the current "
                        f"identity key: {exc}",
                    )
                else:
                    os.makedirs(os.path.dirname(main_identity_file), exist_ok=True)
                    _atomic_copy_identity_file(
                        identity_storage_file, main_identity_file
                    )
            final_db_path = db_path
            if restored_identity_hash:
                final_db_path = self._relocate_restored_identity_dir(
                    db_path,
                    restored_identity_hash,
                )
            self._rebaseline_integrity_after_restore(
                final_db_path,
                restored_identity_hash,
            )
        except Exception:
            # Contexts were torn down before the backup was validated. Without
            # re-setup the app stays contextless and every request 503s until
            # a manual restart.
            try:
                if self.identity:
                    self.running = True
                    self.setup_identity(self.identity)
            except Exception as rec_exc:
                print(f"Recovery after failed database restore failed: {rec_exc}")
            raise
        if relaunch:
            self._schedule_process_restart()
        return result

    def _relocate_restored_identity_dir(self, db_path, restored_identity_hash):
        """Move a restored tree into the slot matching its identity.

        Identity storage is keyed by identity hash. A backup zip carries its
        own identity file, so restoring a different identity's backup leaves
        the tree under the old hash while the next launch looks under
        identities/<restored hash> and finds nothing. Relocate the restored
        tree so the restored identity actually finds its data.
        """
        identity_dir = os.path.dirname(db_path)
        db_name = os.path.basename(db_path)
        identities_root = os.path.join(self.storage_dir, "identities")
        if not is_path_within_dir(identity_dir, identities_root):
            return os.path.join(identity_dir, db_name)
        if os.path.basename(identity_dir) == restored_identity_hash:
            return os.path.join(identity_dir, db_name)
        target_dir = os.path.join(identities_root, restored_identity_hash)
        try:
            if os.path.exists(target_dir):
                aside = f"{target_dir}.prerestore-{int(time.time())}"
                os.rename(target_dir, aside)
                print(f"Existing identity dir moved aside to {aside}")
            os.rename(identity_dir, target_dir)
            print(f"Restored tree moved to identity slot {restored_identity_hash}")
            return os.path.join(target_dir, db_name)
        except OSError as exc:
            print(f"Failed to relocate restored identity dir: {exc}")
            return os.path.join(identity_dir, db_name)

    def _rebaseline_integrity_after_restore(self, db_path, restored_identity_hash):
        """Re-baseline file integrity over the restored identity dir.

        The backup's signed manifest is install-local state and is excluded
        from restore, so the manifest on disk still describes the pre-restore
        tree. Without a fresh baseline the next boot flags every restored
        file. Restore is an explicit user action, so blessing the restored
        state here matches the acknowledge flow.
        """
        try:
            from meshchatx.src.backend.integrity_manager import IntegrityManager

            identity_dir = os.path.dirname(db_path)
            identity_hash = restored_identity_hash
            if identity_hash is None:
                current = getattr(self, "identity", None)
                if current is not None:
                    identity_hash = current.hash.hex()
            app_version = None
            with contextlib.suppress(Exception):
                version = self.get_app_version()
                if isinstance(version, str):
                    app_version = version
            manager = IntegrityManager(
                identity_dir,
                db_path,
                identity_hash=identity_hash,
                trust_dir=os.path.join(self.storage_dir, "integrity"),
                app_version=app_version,
            )
            if identity_hash is None:
                # Without an identity to bind to, a saved manifest would only
                # raise a mismatch next boot. Drop the stale baseline so the
                # next run rebuilds it.
                manager.clear_baseline()
            else:
                manager.save_manifest(reason="acknowledge")
        except Exception as exc:
            print(f"Failed to refresh integrity baseline after restore: {exc}")

    def auto_recover_database(self, *, relaunch: bool = True) -> dict:
        from meshchatx.src.backend.database.auto_recover import (
            run_auto_database_recover,
        )
        from meshchatx.src.backend.database.schema import DatabaseSchema

        storage = self.storage_path
        if not storage:
            msg = "Storage path is unknown"
            raise RuntimeError(msg)

        def restore_fn(path: str) -> dict:
            return self.restore_database(path, relaunch=relaunch)

        def sqlite_recover_fn() -> dict:
            path = self.database_path
            if not path:
                msg = "Database path is unknown"
                raise RuntimeError(msg)
            from meshchatx.src.backend.database import Database

            db = Database(path)
            return db.run_database_recovery()

        return run_auto_database_recover(
            storage,
            self.database_path,
            DatabaseSchema.LATEST_VERSION,
            restore_fn,
            sqlite_recover_fn=sqlite_recover_fn,
        )

    def _resolve_database_restore_path(self, path: str) -> str | None:
        """Resolve a restore zip under identity snapshots or database-backups only."""
        if not isinstance(path, str) or not path or "\x00" in path:
            return None
        storage = self.storage_path
        if not storage:
            return None
        allowed_roots = [
            os.path.join(storage, "snapshots"),
            os.path.join(storage, "database-backups"),
        ]
        candidates: list[str] = []
        if os.path.isabs(path):
            candidates.append(path)
        else:
            for root in allowed_roots:
                candidates.append(os.path.join(root, path))
                if not path.endswith(".zip"):
                    candidates.append(os.path.join(root, path + ".zip"))
        for candidate in candidates:
            real = os.path.realpath(candidate)
            if not os.path.isfile(real):
                continue
            if any(is_path_within_dir(real, root) for root in allowed_roots):
                return real
        return None

    def reset_password(self):
        """Clear the stored password hash so a new password can be set via the web UI."""
        if self.config.auth_password_hash.get() is not None:
            self.config.auth_password_hash.set(None)
            self._bump_auth_session_epoch()
            return True
        return False
