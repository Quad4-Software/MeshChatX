# SPDX-License-Identifier: 0BSD

from datetime import UTC, datetime

from .provider import DatabaseProvider, clamp_limit_offset


class DebugLogsDAO:
    def __init__(self, provider: DatabaseProvider):
        self.provider = provider

    def insert_log(self, level, module, message, is_anomaly=0, anomaly_type=None):
        sql = """
            INSERT INTO debug_logs (timestamp, level, module, message, is_anomaly, anomaly_type)
            VALUES (?, ?, ?, ?, ?, ?)
        """
        self.provider.execute(
            sql,
            (
                datetime.now(UTC).timestamp(),
                level,
                module,
                message,
                is_anomaly,
                anomaly_type,
            ),
        )

    def insert_logs(self, rows):
        """Insert a batch of log rows as one transaction.

        Rows are (timestamp, level, module, message, is_anomaly,
        anomaly_type) tuples. Batching turns a flush burst into a single
        WAL commit instead of one transaction per log line.
        """
        if not rows:
            return
        sql = """
            INSERT INTO debug_logs (timestamp, level, module, message, is_anomaly, anomaly_type)
            VALUES (?, ?, ?, ?, ?, ?)
        """
        if self.provider.connection.in_transaction:
            # The flushing thread already holds a transaction, so join it
            # instead of committing work the caller has not finished.
            self.provider.executemany(sql, rows)
            return
        self.provider.begin()
        try:
            self.provider.executemany(sql, rows)
            self.provider.commit()
        except Exception:
            self.provider.rollback()
            raise

    def get_logs(
        self,
        limit=100,
        offset=0,
        search=None,
        level=None,
        module=None,
        is_anomaly=None,
    ):
        sql = "SELECT * FROM debug_logs WHERE 1=1"
        params = []

        if search:
            sql += " AND (message LIKE ? OR module LIKE ?)"
            params.extend([f"%{search}%", f"%{search}%"])

        if level:
            sql += " AND level = ?"
            params.append(level)

        if module:
            sql += " AND module = ?"
            params.append(module)

        if is_anomaly is not None:
            sql += " AND is_anomaly = ?"
            params.append(1 if is_anomaly else 0)

        safe_limit, safe_offset = clamp_limit_offset(
            limit,
            offset,
            default_limit=100,
            max_limit=1000,
        )
        sql += " ORDER BY timestamp DESC, id DESC LIMIT ? OFFSET ?"
        params.extend([safe_limit, safe_offset])

        return self.provider.fetchall(sql, tuple(params))

    def get_total_count(self, search=None, level=None, module=None, is_anomaly=None):
        sql = "SELECT COUNT(*) as count FROM debug_logs WHERE 1=1"
        params = []

        if search:
            sql += " AND (message LIKE ? OR module LIKE ?)"
            params.extend([f"%{search}%", f"%{search}%"])

        if level:
            sql += " AND level = ?"
            params.append(level)

        if module:
            sql += " AND module = ?"
            params.append(module)

        if is_anomaly is not None:
            sql += " AND is_anomaly = ?"
            params.append(1 if is_anomaly else 0)

        row = self.provider.fetchone(sql, tuple(params))
        return row["count"] if row else 0

    def cleanup_old_logs(self, max_logs=10000):
        """Removes old logs keeping only the newest max_logs."""
        count = self.get_total_count()
        if count > max_logs:
            # Find the timestamp of the N-th newest log
            sql = "SELECT timestamp FROM debug_logs ORDER BY timestamp DESC LIMIT 1 OFFSET ?"
            row = self.provider.fetchone(sql, (max_logs - 1,))
            if row:
                cutoff_ts = row["timestamp"]
                self.provider.execute(
                    "DELETE FROM debug_logs WHERE timestamp < ?",
                    (cutoff_ts,),
                )
