# SPDX-License-Identifier: 0BSD

import threading
import unicodedata
from datetime import UTC, datetime, timedelta

from .provider import DatabaseProvider, clamp_limit_offset, iter_sql_chunks


def _normalize_spam_text(text):
    normalized = unicodedata.normalize("NFKC", text)
    normalized = "".join(ch for ch in normalized if unicodedata.category(ch) != "Cf")
    return normalized.casefold()


class MiscDAO:
    def __init__(self, provider: DatabaseProvider):
        self.provider = provider

    def _lookup_cache(self):
        state = getattr(self.provider, "_misc_dao_lookup_cache", None)
        if not isinstance(state, dict):
            state = {"lock": threading.Lock(), "blocked": None, "spam": None}
            self.provider._misc_dao_lookup_cache = state
        return state

    # Blocked Destinations
    def add_blocked_destination(self, destination_hash):
        now = datetime.now(UTC)
        state = self._lookup_cache()
        with state["lock"]:
            self.provider.execute(
                "INSERT OR IGNORE INTO blocked_destinations (destination_hash, created_at, updated_at) VALUES (?, ?, ?)",
                (destination_hash, now, now),
            )
            state["blocked"] = None

    def is_destination_blocked(self, destination_hash):
        state = self._lookup_cache()
        with state["lock"]:
            blocked = state["blocked"]
            if blocked is None:
                blocked = {
                    row["destination_hash"] for row in self.get_blocked_destinations()
                }
                state["blocked"] = blocked
            return destination_hash in blocked

    def get_blocked_destinations(self):
        return self.provider.fetchall("SELECT * FROM blocked_destinations")

    def delete_blocked_destination(self, destination_hash):
        state = self._lookup_cache()
        with state["lock"]:
            self.provider.execute(
                "DELETE FROM blocked_destinations WHERE destination_hash = ?",
                (destination_hash,),
            )
            state["blocked"] = None

    # Spam Keywords
    def add_spam_keyword(self, keyword):
        now = datetime.now(UTC)
        state = self._lookup_cache()
        with state["lock"]:
            self.provider.execute(
                "INSERT OR IGNORE INTO spam_keywords (keyword, created_at, updated_at) VALUES (?, ?, ?)",
                (keyword, now, now),
            )
            state["spam"] = None

    def get_spam_keywords(self):
        return self.provider.fetchall("SELECT * FROM spam_keywords")

    def delete_spam_keyword(self, keyword_id):
        state = self._lookup_cache()
        with state["lock"]:
            self.provider.execute(
                "DELETE FROM spam_keywords WHERE id = ?", (keyword_id,)
            )
            state["spam"] = None

    def check_spam_keywords(self, title, content):
        state = self._lookup_cache()
        with state["lock"]:
            keywords = state["spam"]
            if keywords is None:
                keywords = [
                    _normalize_spam_text(kw["keyword"])
                    for kw in self.get_spam_keywords()
                ]
                state["spam"] = keywords
        search_text = _normalize_spam_text(title + " " + content)
        for kw in keywords:
            if kw in search_text:
                return True
        return False

    # User Icons
    def update_lxmf_user_icon(
        self,
        destination_hash,
        icon_name,
        foreground_colour,
        background_colour,
    ):
        now = datetime.now(UTC)
        self.provider.execute(
            """
            INSERT INTO lxmf_user_icons (destination_hash, icon_name, foreground_colour, background_colour, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(destination_hash) DO UPDATE SET
                icon_name = EXCLUDED.icon_name,
                foreground_colour = EXCLUDED.foreground_colour,
                background_colour = EXCLUDED.background_colour,
                updated_at = EXCLUDED.updated_at
        """,
            (
                destination_hash,
                icon_name,
                foreground_colour,
                background_colour,
                now,
                now,
            ),
        )

    def get_user_icon(self, destination_hash):
        return self.provider.fetchone(
            "SELECT * FROM lxmf_user_icons WHERE destination_hash = ?",
            (destination_hash,),
        )

    def get_user_icons(self, destination_hashes):
        if not destination_hashes:
            return []
        rows = []
        for chunk in iter_sql_chunks(destination_hashes):
            placeholders = ", ".join(["?"] * len(chunk))
            rows.extend(
                self.provider.fetchall(
                    f"SELECT * FROM lxmf_user_icons WHERE destination_hash IN ({placeholders})",  # nosec: BAN-B608
                    tuple(chunk),
                ),
            )
        return rows

    def delete_user_icon(self, destination_hash):
        self.provider.execute(
            "DELETE FROM lxmf_user_icons WHERE destination_hash = ?",
            (destination_hash,),
        )

    def delete_all_user_icons(self):
        self.provider.execute("DELETE FROM lxmf_user_icons")

    # Forwarding Rules
    def get_forwarding_rules(self, identity_hash=None, active_only=False):
        query = "SELECT * FROM lxmf_forwarding_rules WHERE 1=1"
        params = []
        if identity_hash:
            query += " AND (identity_hash = ? OR identity_hash IS NULL)"
            params.append(identity_hash)
        if active_only:
            query += " AND is_active = 1"
        return self.provider.fetchall(query, params)

    def create_forwarding_rule(
        self,
        identity_hash,
        forward_to_hash,
        source_filter_hash,
        is_active=True,
        name=None,
    ):
        now = datetime.now(UTC)
        self.provider.execute(
            "INSERT INTO lxmf_forwarding_rules (identity_hash, forward_to_hash, source_filter_hash, is_active, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                identity_hash,
                forward_to_hash,
                source_filter_hash,
                1 if is_active else 0,
                name,
                now,
                now,
            ),
        )

    def delete_forwarding_rule(self, rule_id):
        self.provider.execute(
            "DELETE FROM lxmf_forwarding_rules WHERE id = ?",
            (rule_id,),
        )

    def toggle_forwarding_rule(self, rule_id):
        self.provider.execute(
            "UPDATE lxmf_forwarding_rules SET is_active = NOT is_active WHERE id = ?",
            (rule_id,),
        )

    # Archived Pages
    def archive_page(self, destination_hash, page_path, content, page_hash):
        now = datetime.now(UTC)
        self.provider.execute(
            "INSERT INTO archived_pages (destination_hash, page_path, content, hash, created_at) VALUES (?, ?, ?, ?, ?)",
            (destination_hash, page_path, content, page_hash, now),
        )

    def get_archived_page_versions(self, destination_hash, page_path):
        return self.provider.fetchall(
            "SELECT * FROM archived_pages WHERE destination_hash = ? AND page_path = ? ORDER BY id DESC",
            (destination_hash, page_path),
        )

    def count_archived_distinct_paths(self, destination_hash):
        row = self.provider.fetchone(
            "SELECT COUNT(DISTINCT page_path) AS n FROM archived_pages WHERE destination_hash = ?",
            (destination_hash,),
        )
        return int(row["n"] or 0) if row else 0

    def get_archived_pages_paginated(
        self,
        destination_hash=None,
        query=None,
        *,
        limit=None,
        offset=None,
        include_content=True,
    ):
        columns = (
            "id, destination_hash, page_path, hash, created_at, content"
            if include_content
            else "id, destination_hash, page_path, hash, created_at, "
            "SUBSTR(content, 1, 2000) AS content_preview"
        )
        sql = f"SELECT {columns} FROM archived_pages WHERE 1=1"  # nosec: BAN-B608
        params = []
        if destination_hash:
            sql += " AND destination_hash = ?"
            params.append(destination_hash)
        if query:
            like_term = f"%{query}%"
            sql += (
                " AND (destination_hash LIKE ? OR page_path LIKE ? OR content LIKE ?)"
            )
            params.extend([like_term, like_term, like_term])

        sql += " ORDER BY created_at DESC, id DESC"
        if limit is not None:
            safe_limit, safe_offset = clamp_limit_offset(
                limit,
                0 if offset is None else offset,
                default_limit=25,
                max_limit=500,
            )
            sql += " LIMIT ?"
            params.append(safe_limit)
            if offset is not None:
                sql += " OFFSET ?"
                params.append(safe_offset)
        return self.provider.fetchall(sql, params)

    def count_archived_pages(self, destination_hash=None, query=None):
        sql = "SELECT COUNT(*) AS n FROM archived_pages WHERE 1=1"
        params = []
        if destination_hash:
            sql += " AND destination_hash = ?"
            params.append(destination_hash)
        if query:
            like_term = f"%{query}%"
            sql += (
                " AND (destination_hash LIKE ? OR page_path LIKE ? OR content LIKE ?)"
            )
            params.extend([like_term, like_term, like_term])
        row = self.provider.fetchone(sql, params)
        return int(row["n"] or 0) if row else 0

    def delete_archived_pages(self, destination_hash=None, page_path=None, ids=None):
        if ids:
            for chunk in iter_sql_chunks(ids):
                placeholders = ", ".join(["?"] * len(chunk))
                self.provider.execute(
                    f"DELETE FROM archived_pages WHERE id IN ({placeholders})",  # nosec: BAN-B608
                    tuple(chunk),
                )
        elif destination_hash and page_path:
            self.provider.execute(
                "DELETE FROM archived_pages WHERE destination_hash = ? AND page_path = ?",
                (destination_hash, page_path),
            )
        else:
            self.provider.execute("DELETE FROM archived_pages")

    # Crawl Tasks
    def upsert_crawl_task(
        self,
        destination_hash,
        page_path,
        status="pending",
        retry_count=0,
        depth=0,
        priority=0.0,
        reset_completed=True,
    ):
        now = datetime.now(UTC)
        if not reset_completed:
            existing = self.get_crawl_task(destination_hash, page_path)
            if existing and existing.get("status") == "completed":
                self.provider.execute(
                    """
                    UPDATE crawl_tasks
                    SET depth = ?, priority = ?, updated_at = ?
                    WHERE destination_hash = ? AND page_path = ?
                    """,
                    (depth, priority, now, destination_hash, page_path),
                )
                return
        self.provider.execute(
            """
            INSERT INTO crawl_tasks (
                destination_hash, page_path, status, retry_count,
                depth, priority, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(destination_hash, page_path) DO UPDATE SET
                status = EXCLUDED.status,
                retry_count = EXCLUDED.retry_count,
                depth = EXCLUDED.depth,
                priority = EXCLUDED.priority,
                updated_at = EXCLUDED.updated_at
            """,
            (
                destination_hash,
                page_path,
                status,
                retry_count,
                depth,
                priority,
                now,
                now,
            ),
        )

    def get_crawl_task(self, destination_hash, page_path):
        return self.provider.fetchone(
            "SELECT * FROM crawl_tasks WHERE destination_hash = ? AND page_path = ?",
            (destination_hash, page_path),
        )

    def count_open_crawl_tasks_for_node(self, destination_hash):
        row = self.provider.fetchone(
            """
            SELECT COUNT(*) AS n FROM crawl_tasks
            WHERE destination_hash = ?
              AND status IN ('pending', 'failed', 'crawling')
            """,
            (destination_hash,),
        )
        return int(row["n"] or 0) if row else 0

    def update_crawl_task(self, task_id, **kwargs):
        allowed_keys = {
            "destination_hash",
            "page_path",
            "status",
            "retry_count",
            "last_retry_at",
            "next_retry_at",
            "updated_at",
            "depth",
            "priority",
        }
        filtered_kwargs = {k: v for k, v in kwargs.items() if k in allowed_keys}

        if not filtered_kwargs:
            return

        set_clause = ", ".join([f"{k} = ?" for k in filtered_kwargs])
        params = list(filtered_kwargs.values())
        params.append(task_id)
        query = f"UPDATE crawl_tasks SET {set_clause} WHERE id = ?"  # nosec: BAN-B608
        self.provider.execute(query, params)

    def fail_crawl_task_if_crawling(self, task_id):
        self.provider.execute(
            """
            UPDATE crawl_tasks
            SET status = 'failed',
                retry_count = retry_count + 1,
                updated_at = ?
            WHERE id = ? AND status = 'crawling'
            """,
            (datetime.now(UTC), task_id),
        )

    def reset_stale_crawl_tasks(self, stale_seconds):
        cutoff = (datetime.now(UTC) - timedelta(seconds=stale_seconds)).isoformat()
        self.provider.execute(
            """
            UPDATE crawl_tasks
            SET status = 'failed',
                retry_count = retry_count + 1,
                updated_at = ?
            WHERE status = 'crawling'
              AND (last_retry_at IS NULL OR last_retry_at < ?)
            """,
            (datetime.now(UTC), cutoff),
        )

    def get_pending_or_failed_crawl_tasks(self, max_retries, max_concurrent):
        return self.get_prioritized_crawl_tasks(
            max_retries=max_retries,
            max_concurrent=max_concurrent,
        )

    def get_prioritized_crawl_tasks(self, max_retries, max_concurrent):
        now = datetime.now(UTC).isoformat()
        limit = max(0, int(max_concurrent))
        if limit == 0:
            return []
        pending = self.provider.fetchall(
            """
            SELECT * FROM crawl_tasks
            WHERE status = ?
              AND retry_count < ?
              AND (next_retry_at IS NULL OR next_retry_at <= ?)
            ORDER BY priority ASC, created_at ASC
            LIMIT ?
            """,
            ("pending", max_retries, now, limit),
        )
        failed = self.provider.fetchall(
            """
            SELECT * FROM crawl_tasks
            WHERE status = ?
              AND retry_count < ?
              AND (next_retry_at IS NULL OR next_retry_at <= ?)
            ORDER BY priority ASC, created_at ASC
            LIMIT ?
            """,
            ("failed", max_retries, now, limit),
        )
        merged = list(pending) + list(failed)
        merged.sort(
            key=lambda row: (
                row.get("priority") if row.get("priority") is not None else 0,
                str(row.get("created_at") or ""),
            ),
        )
        return merged[:limit]

    def cancel_crawl_tasks_for_destination(self, destination_hash):
        now = datetime.now(UTC)
        self.provider.execute(
            """
            UPDATE crawl_tasks
            SET status = 'cancelled', updated_at = ?
            WHERE destination_hash = ?
              AND status IN ('pending', 'failed', 'crawling')
            """,
            (now, destination_hash),
        )

    def get_archived_page_by_id(self, archive_id):
        return self.provider.fetchone(
            "SELECT * FROM archived_pages WHERE id = ?",
            (archive_id,),
        )

    # Crawl opt-outs and per-node stats
    def is_crawl_opted_out(self, destination_hash):
        row = self.provider.fetchone(
            "SELECT destination_hash FROM crawl_opt_outs WHERE destination_hash = ?",
            (destination_hash,),
        )
        return row is not None

    def upsert_crawl_opt_out(self, destination_hash, reason="signal", source="signal"):
        now = datetime.now(UTC)
        self.provider.execute(
            """
            INSERT INTO crawl_opt_outs (destination_hash, reason, source, created_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(destination_hash) DO UPDATE SET
                reason = EXCLUDED.reason,
                source = EXCLUDED.source
            """,
            (destination_hash, reason, source, now),
        )

    def delete_crawl_opt_out(self, destination_hash):
        self.provider.execute(
            "DELETE FROM crawl_opt_outs WHERE destination_hash = ?",
            (destination_hash,),
        )

    def list_crawl_opt_outs(self):
        return self.provider.fetchall(
            "SELECT * FROM crawl_opt_outs ORDER BY created_at DESC",
        )

    def get_crawl_node_stats(self, destination_hash):
        return self.provider.fetchone(
            "SELECT * FROM crawl_node_stats WHERE destination_hash = ?",
            (destination_hash,),
        )

    def upsert_crawl_node_stats(
        self,
        destination_hash,
        *,
        pages_indexed=None,
        last_request_at=None,
        last_rtt_ms=None,
        last_hops=None,
        skipped_reason=None,
        clear_skipped_reason=False,
    ):
        now = datetime.now(UTC)
        existing = self.get_crawl_node_stats(destination_hash)
        if existing is None:
            self.provider.execute(
                """
                INSERT INTO crawl_node_stats (
                    destination_hash, pages_indexed, last_request_at,
                    last_rtt_ms, last_hops, skipped_reason, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    destination_hash,
                    pages_indexed if pages_indexed is not None else 0,
                    last_request_at,
                    last_rtt_ms,
                    last_hops,
                    skipped_reason,
                    now,
                ),
            )
            return
        fields: dict[str, object] = {"updated_at": now}
        if pages_indexed is not None:
            fields["pages_indexed"] = pages_indexed
        if last_request_at is not None:
            fields["last_request_at"] = last_request_at
        if last_rtt_ms is not None:
            fields["last_rtt_ms"] = last_rtt_ms
        if last_hops is not None:
            fields["last_hops"] = last_hops
        if clear_skipped_reason:
            fields["skipped_reason"] = None
        elif skipped_reason is not None:
            fields["skipped_reason"] = skipped_reason
        set_clause = ", ".join(f"{k} = ?" for k in fields)
        params = list(fields.values())
        params.append(destination_hash)
        self.provider.execute(
            f"UPDATE crawl_node_stats SET {set_clause} WHERE destination_hash = ?",  # nosec: BAN-B608
            params,
        )

    # Notifications
    def add_notification(self, notification_type, remote_hash, title, content):
        now = datetime.now(UTC)
        timestamp = datetime.now(UTC).timestamp()
        self.provider.execute(
            "INSERT INTO notifications (type, remote_hash, title, content, timestamp, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (notification_type, remote_hash, title, content, timestamp, now),
        )

    def get_notifications(self, filter_unread=False, limit=50):
        safe_limit, _unused_offset = clamp_limit_offset(
            limit,
            0,
            default_limit=50,
            max_limit=500,
        )
        query = "SELECT * FROM notifications"
        params = []
        if filter_unread:
            query += " WHERE is_viewed = 0"
        query += " ORDER BY timestamp DESC, id DESC LIMIT ?"
        params.append(safe_limit)
        return self.provider.fetchall(query, params)

    def mark_notifications_as_viewed(self, notification_ids=None):
        if notification_ids:
            for chunk in iter_sql_chunks(notification_ids):
                placeholders = ", ".join(["?"] * len(chunk))
                self.provider.execute(
                    f"UPDATE notifications SET is_viewed = 1 WHERE id IN ({placeholders})",  # nosec: BAN-B608
                    chunk,
                )
        else:
            self.provider.execute("UPDATE notifications SET is_viewed = 1")

    def dismiss_unviewed_notifications(self, notification_type=None, remote_hash=None):
        query = "UPDATE notifications SET is_viewed = 1 WHERE is_viewed = 0"
        params = []
        if notification_type:
            query += " AND type = ?"
            params.append(notification_type)
        if remote_hash:
            query += " AND remote_hash = ?"
            params.append(remote_hash)
        self.provider.execute(query, params)

    def get_unread_notification_count(self):
        row = self.provider.fetchone(
            "SELECT COUNT(*) as count FROM notifications WHERE is_viewed = 0",
        )
        return row["count"] if row else 0

    def get_unread_notification_count_by_type(self, notification_type):
        if not notification_type:
            return 0
        row = self.provider.fetchone(
            "SELECT COUNT(*) as count FROM notifications "
            "WHERE is_viewed = 0 AND type = ?",
            (notification_type,),
        )
        return row["count"] if row else 0

    # Keyboard Shortcuts
    def get_keyboard_shortcuts(self, identity_hash):
        return self.provider.fetchall(
            "SELECT * FROM keyboard_shortcuts WHERE identity_hash = ?",
            (identity_hash,),
        )

    def upsert_keyboard_shortcut(self, identity_hash, action, keys):
        now = datetime.now(UTC)
        self.provider.execute(
            """
            INSERT INTO keyboard_shortcuts (identity_hash, action, keys, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(identity_hash, action) DO UPDATE SET
                keys = EXCLUDED.keys,
                updated_at = EXCLUDED.updated_at
        """,
            (identity_hash, action, keys, now, now),
        )

    def delete_keyboard_shortcut(self, identity_hash, action):
        self.provider.execute(
            "DELETE FROM keyboard_shortcuts WHERE identity_hash = ? AND action = ?",
            (identity_hash, action),
        )

    # Last Sent Icon Hashes
    def get_last_sent_icon_hash(self, destination_hash):
        row = self.provider.fetchone(
            "SELECT icon_hash FROM lxmf_last_sent_icon_hashes WHERE destination_hash = ?",
            (destination_hash,),
        )
        return row["icon_hash"] if row else None

    def update_last_sent_icon_hash(self, destination_hash, icon_hash):
        now = datetime.now(UTC)
        self.provider.execute(
            """
            INSERT INTO lxmf_last_sent_icon_hashes (destination_hash, icon_hash, created_at, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(destination_hash) DO UPDATE SET icon_hash = EXCLUDED.icon_hash, updated_at = EXCLUDED.updated_at
        """,
            (destination_hash, icon_hash, now, now),
        )

    def clear_last_sent_icon_hashes(self):
        self.provider.execute("DELETE FROM lxmf_last_sent_icon_hashes")
