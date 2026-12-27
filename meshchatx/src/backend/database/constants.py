# SPDX-License-Identifier: 0BSD

BACKUP_BASELINE_FILENAME = "backup-baseline.json"
BACKUP_MANIFEST_NAME = "backup-manifest.json"
INTEGRITY_MANIFEST_NAME = "integrity-manifest.json"
BACKUP_SKIP_DIR_NAMES = frozenset({"database-backups", "snapshots", "sqlite-tmp"})
BACKUP_SKIP_DIR_PREFIXES = (".meshchatx-",)
PRE_MIGRATE_BACKUP_PREFIX = "backup-pre-migrate-"
MIN_SIZE_RATIO = 0.2
MIN_WIPE_MESSAGE_COUNT = 5
MESSAGE_DROP_RATIO = 0.5
MIN_SIZE_COMPARE_BYTES = 100_000
_MIN_ZIP_DATE_TIME = (1980, 1, 1, 0, 0, 0)
_EPOCH_1980 = 315532800.0
_CONTENT_ANOMALY_PREFIX = "Database content anomaly:"
