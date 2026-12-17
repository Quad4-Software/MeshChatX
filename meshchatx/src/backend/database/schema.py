# SPDX-License-Identifier: 0BSD

import re

from .provider import DatabaseProvider
from .schema_initial import DatabaseSchemaInitialMixin
from .schema_migrations import DatabaseSchemaMigrationsMixin

_IDENTIFIER_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")

# Column types come from parsed CREATE TABLE statements. SQLite allows quoted
# DEFAULT literals, so instead of a char allowlist reject the tokens that make
# an appended clause dangerous: statement/comment terminators and quoting that
# could break out of the type position.
_COLUMN_TYPE_FORBIDDEN_RE = re.compile(r";|--|/\*|\*/|[`\"\[\]\\]")


def _validate_column_type(column_type: str) -> str:
    if not isinstance(column_type, str) or not column_type.strip():
        msg = "Invalid SQL column type"
        raise ValueError(msg)
    if len(column_type) > 200 or _COLUMN_TYPE_FORBIDDEN_RE.search(column_type):
        msg = f"Invalid SQL column type: {column_type!r}"
        raise ValueError(msg)
    return column_type


class DatabaseMigrationError(RuntimeError):
    pass


class PreMigrationBackupError(RuntimeError):
    pass


class PostMigrationVerificationError(RuntimeError):
    pass


class DatabaseTooNewError(RuntimeError):
    pass


def _validate_identifier(name: str, label: str = "identifier") -> str:
    if not _IDENTIFIER_RE.match(name):
        msg = f"Invalid SQL {label}: {name!r}"
        raise ValueError(msg)
    return name


class DatabaseSchema(DatabaseSchemaInitialMixin, DatabaseSchemaMigrationsMixin):
    LATEST_VERSION = 59

    def __init__(self, provider: DatabaseProvider):
        self.provider = provider
        self._strict_migrations = False
        self._migration_errors: list[str] = []

    def _safe_execute(self, query, params=None):
        try:
            return self.provider.execute(query, params)
        except Exception as e:
            err_msg = str(e).lower()
            if "duplicate column name" in err_msg or "already exists" in err_msg:
                return None
            if self._strict_migrations:
                self._migration_errors.append(str(e))
            print(f"Database operation failed: {query[:100]}... Error: {e}")
            return None

    def initialize(self):
        # Create core tables if they don't exist
        self._create_initial_tables()

        # Run migrations
        current_version = self._get_current_version()
        self.migrate(current_version)

    def _ensure_column(self, table_name, column_name, column_type):
        """Add a column to a table if it doesn't exist."""
        _validate_identifier(table_name, "table name")
        _validate_identifier(column_name, "column name")
        _validate_column_type(column_type)

        cursor = self.provider.connection.cursor()
        try:
            cursor.execute(f"PRAGMA table_info({table_name})")
            columns = [row[1] for row in cursor.fetchall()]
        finally:
            cursor.close()

        if column_name not in columns:
            try:
                stmt_type = column_type
                forbidden_defaults = [
                    "CURRENT_TIMESTAMP",
                    "CURRENT_TIME",
                    "CURRENT_DATE",
                ]
                for forbidden in forbidden_defaults:
                    if f"DEFAULT {forbidden}" in stmt_type.upper():
                        stmt_type = re.sub(
                            f"DEFAULT\\s+{forbidden}",
                            "",
                            stmt_type,
                            flags=re.IGNORECASE,
                        ).strip()

                res = self._safe_execute(
                    f"ALTER TABLE {table_name} ADD COLUMN {column_name} {stmt_type}",
                )
                return res is not None
            except Exception as e:
                # Log but don't crash, we might be able to continue
                print(
                    f"Unexpected error adding column {column_name} to {table_name}: {e}",
                )
                return False
        return True

    def _sync_table_columns(self, table_name, create_sql):
        """Parse CREATE TABLE and add any missing columns to match the declaration.

        Finds the column list between the first ( and last ), splits on
        commas outside nested parentheses (e.g. DECIMAL(10,2)), then ensures
        each column exists on the actual table.
        """
        start_idx = create_sql.find("(")
        end_idx = create_sql.rfind(")")

        if start_idx == -1 or end_idx == -1:
            return

        inner_content = create_sql[start_idx + 1 : end_idx]

        definitions = []
        depth = 0
        current = ""
        for char in inner_content:
            if char == "(":
                depth += 1
            elif char == ")":
                depth -= 1

            if char == "," and depth == 0:
                definitions.append(current.strip())
                current = ""
            else:
                current += char
        if current.strip():
            definitions.append(current.strip())

        for definition in definitions:
            definition = definition.strip()
            # Skip table-level constraints
            if not definition or definition.upper().startswith(
                ("PRIMARY KEY", "FOREIGN KEY", "UNIQUE", "CHECK"),
            ):
                continue

            parts = definition.split(None, 1)
            if not parts:
                continue

            column_name = parts[0].strip('"').strip("`").strip("[").strip("]")
            column_type = parts[1] if len(parts) > 1 else "TEXT"

            # Special case for column types that are already PRIMARY KEY
            if "PRIMARY KEY" in column_type.upper() and column_name.upper() != "ID":
                # We usually don't want to ALTER TABLE ADD COLUMN with PRIMARY KEY
                # unless it's the main ID which should already exist
                continue

            self._ensure_column(table_name, column_name, column_type)

    def get_current_version(self) -> int:
        return self._get_current_version()

    def _get_current_version(self):
        try:
            row = self.provider.fetchone(
                "SELECT value FROM config WHERE key = ?",
                ("database_version",),
            )
            if row:
                return int(row["value"])
        except Exception as e:
            print(f"Failed to get database version: {e}")
        return 0

    def migrate(
        self,
        current_version,
        target_version: int | None = None,
        *,
        update_version: bool = True,
    ):
        target = (
            self.LATEST_VERSION
            if target_version is None
            else min(max(0, int(target_version)), self.LATEST_VERSION)
        )
        self._strict_migrations = True
        self._migration_errors = []
        try:
            self._run_migrations(current_version, target)
        finally:
            self._strict_migrations = False
        if self._migration_errors:
            first = self._migration_errors[0]
            raise DatabaseMigrationError(
                f"{len(self._migration_errors)} migration step(s) failed: {first}",
            )
        if update_version:
            self._update_database_version_to(target)

    def migrate_up_to(self, version: int) -> None:
        """Apply migrations up to version (for fixtures and tests)."""
        current = self.get_current_version()
        self.migrate(current, target_version=version)

    def _update_database_version(self):
        self._update_database_version_to(self.LATEST_VERSION)

    def _update_database_version_to(self, version: int) -> None:
        self.provider.execute(
            """
            INSERT INTO config (key, value, created_at, updated_at)
            VALUES (?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
            ON CONFLICT(key) DO UPDATE SET
                value = EXCLUDED.value,
                updated_at = EXCLUDED.updated_at
            """,
            ("database_version", str(version)),
        )
