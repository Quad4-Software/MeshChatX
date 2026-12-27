# SPDX-License-Identifier: 0BSD

import logging
import os
import shutil as shutil
import time

from .access_attempts import AccessAttemptsDAO
from .announces import AnnounceDAO
from .backup import DatabaseBackupMixin
from .backup import _pre_migrate_backup_keep as _pre_migrate_backup_keep
from .backup import _zip_file_date_time as _zip_file_date_time
from .backup import _zip_write_file as _zip_write_file
from .config import ConfigDAO
from .constants import _CONTENT_ANOMALY_PREFIX as _CONTENT_ANOMALY_PREFIX
from .constants import _EPOCH_1980 as _EPOCH_1980
from .constants import _MIN_ZIP_DATE_TIME as _MIN_ZIP_DATE_TIME
from .constants import BACKUP_BASELINE_FILENAME as BACKUP_BASELINE_FILENAME
from .constants import BACKUP_MANIFEST_NAME as BACKUP_MANIFEST_NAME
from .constants import BACKUP_SKIP_DIR_NAMES as BACKUP_SKIP_DIR_NAMES
from .constants import BACKUP_SKIP_DIR_PREFIXES as BACKUP_SKIP_DIR_PREFIXES
from .constants import INTEGRITY_MANIFEST_NAME as INTEGRITY_MANIFEST_NAME
from .constants import MESSAGE_DROP_RATIO as MESSAGE_DROP_RATIO
from .constants import MIN_SIZE_COMPARE_BYTES as MIN_SIZE_COMPARE_BYTES
from .constants import MIN_SIZE_RATIO as MIN_SIZE_RATIO
from .constants import MIN_WIPE_MESSAGE_COUNT as MIN_WIPE_MESSAGE_COUNT
from .constants import PRE_MIGRATE_BACKUP_PREFIX as PRE_MIGRATE_BACKUP_PREFIX
from .contacts import ContactsDAO
from .crash_history import CrashHistoryDAO
from .debug_logs import DebugLogsDAO
from .gifs import UserGifsDAO
from .health import DatabaseHealthMixin
from .health import merge_health_issues as merge_health_issues
from .map_drawings import MapDrawingsDAO
from .map_overlays import MapOverlaysDAO
from .map_published import MapPublishedDAO
from .messages import MessageDAO
from .misc import MiscDAO
from .notification_sounds import NotificationSoundDAO
from .pragmas import _ALLOWED_WAL_CHECKPOINT_MODES as _ALLOWED_WAL_CHECKPOINT_MODES
from .pragmas import _PRAGMA_READ_NAME_RE as _PRAGMA_READ_NAME_RE
from .pragmas import DatabasePragmaMixin
from .pragmas import _sanitize_pragma_read_name as _sanitize_pragma_read_name
from .pragmas import (
    _sanitize_wal_checkpoint_mode as _sanitize_wal_checkpoint_mode,
)
from .provider import DatabaseProvider
from .restore import DatabaseRestoreError as DatabaseRestoreError
from .restore import DatabaseRestoreMixin
from .ringtones import RingtoneDAO
from .rrc_room_keys import RrcRoomKeysDAO
from .schema import DatabaseSchema
from .schema import DatabaseTooNewError as DatabaseTooNewError
from .schema import (
    PostMigrationVerificationError as PostMigrationVerificationError,
)
from .schema import PreMigrationBackupError as PreMigrationBackupError
from .sticker_packs import UserStickerPacksDAO
from .stickers import UserStickersDAO
from .telemetry import TelemetryDAO
from .telephone import TelephoneDAO
from .voicemails import VoicemailDAO

_log = logging.getLogger("meshchatx.database")


class Database(
    DatabaseRestoreMixin,
    DatabaseBackupMixin,
    DatabaseHealthMixin,
    DatabasePragmaMixin,
):
    def __init__(self, db_path):
        self._provider = None
        self.provider = DatabaseProvider.get_instance(db_path)
        self.schema = DatabaseSchema(self.provider)
        self.config = ConfigDAO(self.provider)
        self.messages = MessageDAO(self.provider)
        self.announces = AnnounceDAO(self.provider)
        self.misc = MiscDAO(self.provider)
        self.telephone = TelephoneDAO(self.provider)
        self.telemetry = TelemetryDAO(self.provider)
        self.voicemails = VoicemailDAO(self.provider)
        self.ringtones = RingtoneDAO(self.provider)
        self.notification_sounds = NotificationSoundDAO(self.provider)
        self.contacts = ContactsDAO(self.provider)
        self.map_drawings = MapDrawingsDAO(self.provider)
        self.map_overlays = MapOverlaysDAO(self.provider)
        self.map_published = MapPublishedDAO(self.provider)
        self.stickers = UserStickersDAO(self.provider)
        self.sticker_packs = UserStickerPacksDAO(self.provider)
        self.gifs = UserGifsDAO(self.provider)
        self.debug_logs = DebugLogsDAO(self.provider)
        self.access_attempts = AccessAttemptsDAO(self.provider)
        self.crash_history = CrashHistoryDAO(self.provider)
        self.rrc_room_keys = RrcRoomKeysDAO(self.provider)
        self._sqlite_memory_relaxed = False
        # Runs at construction so restore_database's own staging/aside dirs
        # are never mistaken for leftovers mid-restore.
        self._repair_interrupted_restore()

    def initialize(self):
        self._tune_sqlite_pragmas()
        self.schema._create_initial_tables()
        current_version = self.schema.get_current_version()
        target_version = DatabaseSchema.LATEST_VERSION
        backup_path: str | None = None
        started = time.monotonic()
        from_version = current_version

        if current_version > target_version:
            msg = (
                f"Database version {current_version} is newer than this MeshChatX build "
                f"supports ({target_version}). Restore a backup or upgrade the application."
            )
            raise DatabaseTooNewError(msg)

        try:
            if 0 < current_version < target_version:
                from meshchatx.src.env_utils import env_bool

                if not env_bool("MESHCHAT_SKIP_PRE_MIGRATE_BACKUP", False):
                    try:
                        result = self._backup_pre_migration(
                            current_version,
                            target_version,
                        )
                        backup_path = result.get("path")
                    except Exception as exc:
                        msg = (
                            "Pre-migration backup failed. Aborting schema upgrade. "
                            "Fix disk space or permissions, or set "
                            "MESHCHAT_SKIP_PRE_MIGRATE_BACKUP=1: "
                            f"{exc}"
                        )
                        raise PreMigrationBackupError(msg) from exc
            self.schema.migrate(
                current_version,
                target_version,
                update_version=False,
            )
            self._verify_after_migration()
            self.schema._update_database_version_to(target_version)
            keep = _pre_migrate_backup_keep()
            if keep > 0:
                self._prune_pre_migrate_backups(
                    self._identity_storage_dir(),
                    keep=keep,
                    preserve_path=backup_path,
                )
        except Exception as exc:
            duration_ms = int((time.monotonic() - started) * 1000)
            _log.info(
                "schema_migration from=%s to=%s backup=%s duration_ms=%s status=failed error=%s",
                from_version,
                target_version,
                backup_path or "",
                duration_ms,
                type(exc).__name__,
            )
            raise
        else:
            duration_ms = int((time.monotonic() - started) * 1000)
            if from_version < target_version:
                _log.info(
                    "schema_migration from=%s to=%s backup=%s duration_ms=%s status=ok",
                    from_version,
                    target_version,
                    backup_path or "",
                    duration_ms,
                )

    def _verify_after_migration(self) -> None:
        rows = self.provider.quick_check()
        if rows:
            first = rows[0]
            val = next(iter(first.values())) if isinstance(first, dict) else first[0]
            if val != "ok":
                msg = f"Post-migration quick_check failed: {val!s}"
                raise PostMigrationVerificationError(msg)
        self.provider.fetchone("SELECT 1")

    def _database_paths(self):
        db_path = self.provider.db_path
        return {
            "main": db_path,
            "wal": f"{db_path}-wal",
            "shm": f"{db_path}-shm",
        }

    @property
    def provider(self):
        provider = self._provider
        # A closed provider refuses new connections on purpose, but a
        # Database object may legitimately outlive close_all() (tests and
        # long-lived app handles reuse it). Re-resolve through the
        # registry: get_instance() revives a closed-but-registered
        # provider in place — keeping DAO references valid — or returns
        # its registered replacement after close_all_instances().
        # `is True` keeps Mock providers (truthy auto-attrs) untouched.
        if (
            provider is not None
            and getattr(provider, "_closed", False) is True
            and getattr(provider, "db_path", None)
        ):
            self._provider = DatabaseProvider.get_instance(provider.db_path)
            provider = self._provider
        return provider

    @provider.setter
    def provider(self, value):
        self._provider = value

    def close(self):
        self.close_all()

    def close_all(self):
        if hasattr(self, "_provider") and self._provider is not None:
            self._provider.close_all()

    def _identity_storage_dir(self) -> str:
        db_path = self.provider.db_path
        if not db_path:
            msg = "database path is not configured"
            raise ValueError(msg)
        return os.path.dirname(os.path.abspath(db_path))
