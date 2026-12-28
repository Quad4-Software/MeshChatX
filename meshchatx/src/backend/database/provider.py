# SPDX-License-Identifier: 0BSD

import logging
import sqlite3
import sys
import threading
import time
import typing
import weakref
from datetime import datetime

from meshchatx.src.backend.android_rns_perf import _is_android
from meshchatx.src.backend.database.sqlite_errors import sqlite_error_is_retryable

logger = logging.getLogger("meshchatx.database")

# SQLite treats a negative LIMIT as unlimited. Keep list queries bounded.
_DEFAULT_SQL_LIST_CAP = 10000
_SQLITE_IN_CHUNK = 400


def clamp_limit_offset(
    limit,
    offset=0,
    *,
    default_limit=None,
    max_limit=_DEFAULT_SQL_LIST_CAP,
    allow_none_limit=False,
) -> tuple[int | None, int]:
    """Return non-negative LIMIT/OFFSET values safe for SQLite list queries.

    Invalid values fall back to default_limit when given, otherwise 0.
    When allow_none_limit is true, a missing limit stays None so callers
    can omit the LIMIT clause.
    """
    if limit is None and allow_none_limit:
        safe_limit = None
    else:
        if limit is None:
            safe_limit = 0
            if default_limit is not None:
                safe_limit = int(default_limit)
        else:
            try:
                safe_limit = int(limit)
            except (TypeError, ValueError):
                safe_limit = 0
                if default_limit is not None:
                    safe_limit = int(default_limit)
        if safe_limit < 0:
            safe_limit = 0
        if max_limit is not None and safe_limit > max_limit:
            safe_limit = int(max_limit)
    try:
        safe_offset = int(0 if offset in (None, "") else offset)
    except (TypeError, ValueError):
        safe_offset = 0
    if safe_offset < 0:
        safe_offset = 0
    return safe_limit, safe_offset


def iter_sql_chunks(items, size=_SQLITE_IN_CHUNK):
    """Yield successive slices of items for bounded IN-clause batches."""
    seq = list(items)
    chunk_size = max(1, int(size))
    for start in range(0, len(seq), chunk_size):
        yield seq[start : start + chunk_size]


_SQLITE_CONNECT_KW = {}
if sys.version_info >= (3, 14):
    _SQLITE_CONNECT_KW["cached_statements"] = 100

_SQLITE_BUSY_TIMEOUT_MS = 5000

# Dead threads and idle live threads are both pruned. Keeping an idle
# connection open for a live thread leaks FDs when RNS/LXMF spawns many
# short-lived workers (GitHub issue 72).
_IDLE_REAP_INTERVAL_SECONDS = 30
_DEFAULT_IDLE_CONNECTION_TIMEOUT_SECONDS = 120
_DEFAULT_MAX_CONNECTIONS_SOFT = 64
_IDLE_CONNECTION_TIMEOUT_SECONDS = _DEFAULT_IDLE_CONNECTION_TIMEOUT_SECONDS
_MAX_CONNECTIONS_SOFT = _DEFAULT_MAX_CONNECTIONS_SOFT
_ANDROID_MAX_CONNECTIONS_SOFT = 16
_ANDROID_IDLE_CONNECTION_TIMEOUT_SECONDS = 45


def _normal_cache_size_kb() -> int:
    return -2000 if _is_android() else -8000


def _normal_mmap_size_bytes() -> int:
    return 8388608 if _is_android() else 67108864


# Wedge detection: when a WAL/SHM file is unlinked underneath open
# connections (observed after a crash-recovery or a second process touching
# the same database), every statement on those connections fails with
# "disk I/O error" and fresh connections can land on a different wal-index
# generation, so the single-connection drop-and-retry in
# _call_with_reconnect never recovers. Detection requires failures that
# persist even on a fresh connection, sustained over _WEDGE_DETECT_SECONDS.
_WEDGE_DETECT_SECONDS = 15.0
_WEDGE_MIN_FAILURES = 4
_WEDGE_RESET_COOLDOWN = 60.0
# Failures still occurring this long after a full reset mean the wedge is
# not fixable in-process, so the app is told once via on_unrecoverable.
_WEDGE_ESCALATE_DELAY = 30.0


class DatabaseProvider:
    # Per-path providers: a hotswap to another identity's database must not
    # close the live provider mid-transaction. _instance remains an alias for
    # the most recently requested provider for legacy callers and tests.
    _instance = None
    _instances: typing.ClassVar[dict] = {}
    _lock = threading.RLock()
    _IDLE_REAP_INTERVAL_SECONDS = _IDLE_REAP_INTERVAL_SECONDS
    _IDLE_CONNECTION_TIMEOUT_SECONDS: int = _DEFAULT_IDLE_CONNECTION_TIMEOUT_SECONDS
    _MAX_CONNECTIONS_SOFT: int = _DEFAULT_MAX_CONNECTIONS_SOFT

    def __init__(self, db_path=None):
        self.db_path = db_path
        self._local = threading.local()
        # conn -> {"thread_ident": int | None, "last_used": float, "active_count": int}
        self._connection_meta: dict[sqlite3.Connection, dict] = {}
        self._by_ident: dict[int, sqlite3.Connection] = {}
        self._close_generation = 0
        self._memory_connection = None
        # Set by the app to escalate a wedge that survived a connection
        # reset (e.g. schedule a process restart). Called at most once.
        self.on_unrecoverable = None
        self._wedge_suppressed = False
        self._closed = False
        self._persistent_failure_started = None
        self._persistent_failures = 0
        self._wedge_reset_at = None
        self._unrecoverable_notified = False
        # Per-connection default. Worker threads opened via asyncio.to_thread
        # never see Database._tune_sqlite_pragmas(), so this must be set here.
        # FILE temp under Landlock often fails with "unable to open database file"
        # when SQLite spills sort/hash work for large conversation queries.
        self.prefer_temp_store_file = False
        self._reaper_stop = threading.Event()
        self._reaper_thread: threading.Thread | None = None
        if _is_android():
            self._MAX_CONNECTIONS_SOFT = _ANDROID_MAX_CONNECTIONS_SOFT
            self._IDLE_CONNECTION_TIMEOUT_SECONDS = (
                _ANDROID_IDLE_CONNECTION_TIMEOUT_SECONDS
            )
        self._start_reaper()

    @property
    def _connections(self):
        """Compatibility alias for older callers and tests."""
        return self._connection_meta.keys()

    def connection_count(self) -> int:
        with self._lock:
            return len(self._connection_meta)

    def _configure_connection(self, connection):
        if connection is None:
            return
        try:
            connection.execute(f"PRAGMA busy_timeout={_SQLITE_BUSY_TIMEOUT_MS}")
        except sqlite3.OperationalError:
            pass
        try:
            connection.execute("PRAGMA journal_mode=WAL")
        except sqlite3.OperationalError:
            pass
        try:
            if self.prefer_temp_store_file:
                connection.execute("PRAGMA temp_store=FILE")
                connection.execute("PRAGMA cache_size=-2000")
                connection.execute("PRAGMA mmap_size=0")
            else:
                connection.execute("PRAGMA temp_store=MEMORY")
                connection.execute(f"PRAGMA cache_size={_normal_cache_size_kb()}")
                connection.execute(f"PRAGMA mmap_size={_normal_mmap_size_bytes()}")
        except sqlite3.OperationalError:
            pass
        try:
            connection.execute("PRAGMA synchronous=NORMAL")
        except sqlite3.OperationalError:
            pass

    def _connection_usable(self, conn) -> bool:
        if conn is None:
            return False
        if conn not in self._connection_meta:
            return False
        try:
            _ = conn.in_transaction  # probe: raises on closed conn
        except sqlite3.ProgrammingError:
            return False
        except Exception:
            return False
        return True

    def _close_tracked_connection(self, conn: sqlite3.Connection) -> None:
        meta = self._connection_meta.pop(conn, None)
        if meta is not None:
            ident = meta.get("thread_ident")
            if ident is not None and self._by_ident.get(ident) is conn:
                self._by_ident.pop(ident, None)
        # Roll back, never commit: a connection being dropped may hold a
        # half-finished explicit transaction, and committing it would
        # persist partial work. No-op when autocommit already settled.
        try:
            conn.rollback()
        except Exception:
            pass
        try:
            conn.close()
        except Exception:
            pass

    def _drop_local_connection(self) -> None:
        conn = getattr(self._local, "connection", None)
        if conn is not None:
            with self._lock:
                self._close_tracked_connection(conn)
        if hasattr(self._local, "connection"):
            del self._local.connection

    def prune_orphaned_connections(self) -> int:
        """Close dead threads' handles and idle live threads' handles."""
        with self._lock:
            return self._prune_connections_unlocked()

    def _prune_orphaned_connections_unlocked(self) -> int:
        alive = {t.ident for t in threading.enumerate() if t.ident is not None}
        dropped = 0
        for ident, conn in list(self._by_ident.items()):
            if ident in alive:
                continue
            self._close_tracked_connection(conn)
            dropped += 1
        # Connections missing from _by_ident (should not happen) still leak FDs.
        for conn, meta in list(self._connection_meta.items()):
            tid = meta.get("thread_ident")
            if tid is None or tid not in alive:
                self._close_tracked_connection(conn)
                dropped += 1
        return dropped

    def _prune_idle_connections_unlocked(self) -> int:
        """Close live threads' connections that have been idle too long.

        Keeps handles with active queries or open transactions. This prevents
        the announce-flood FD growth described in issue 72.
        """
        if self.db_path == ":memory:":
            return 0
        now = time.monotonic()
        timeout = self._IDLE_CONNECTION_TIMEOUT_SECONDS
        dropped = 0
        for conn, meta in list(self._connection_meta.items()):
            if meta.get("active_count", 0) > 0:
                continue
            if not self._connection_usable(conn):
                self._close_tracked_connection(conn)
                dropped += 1
                continue
            if conn.in_transaction:
                continue
            last_used = meta.get("last_used", 0)
            if now - last_used > timeout:
                self._close_tracked_connection(conn)
                dropped += 1
        return dropped

    def _prune_connections_unlocked(self) -> int:
        """Close dead and idle connections before opening a new handle."""
        return (
            self._prune_orphaned_connections_unlocked()
            + self._prune_idle_connections_unlocked()
        )

    def _evict_lru_idle_unlocked(self, keep: int) -> int:
        """Close least-recently-used idle connections to stay under keep.

        Runs when the tracked count passes the soft cap. Only idle handles
        (no active queries, not in a transaction) are evicted; owning
        threads reopen transparently on next use.
        """
        candidates = sorted(
            (
                (meta.get("last_used", 0), conn)
                for conn, meta in self._connection_meta.items()
                if meta.get("active_count", 0) <= 0
                and not conn.in_transaction
                and self._connection_usable(conn)
            ),
            key=lambda row: row[0],
        )
        evict = min(len(candidates), max(0, len(self._connection_meta) - keep))
        dropped = 0
        for _last, conn in candidates[:evict]:
            self._close_tracked_connection(conn)
            dropped += 1
        return dropped

    def _start_reaper(self) -> None:
        if self._IDLE_CONNECTION_TIMEOUT_SECONDS <= 0:
            return
        weak_self = weakref.ref(self)
        self._reaper_thread = threading.Thread(
            target=self._reaper_loop,
            args=(weak_self, self._reaper_stop),
            name="meshchatx-db-reaper",
            daemon=True,
        )
        self._reaper_thread.start()

    def _stop_reaper(self) -> None:
        if self._reaper_thread is None:
            return
        self._reaper_stop.set()
        self._reaper_thread.join(timeout=1.0)
        self._reaper_thread = None

    @staticmethod
    def _reaper_loop(weak_self, stop_event) -> None:
        while True:
            provider = weak_self()
            if provider is None:
                return
            interval = provider._IDLE_REAP_INTERVAL_SECONDS
            if stop_event.wait(interval):
                return
            provider = weak_self()
            if provider is None:
                return
            try:
                with provider._lock:
                    provider._prune_connections_unlocked()
            except Exception:
                logger.debug("Database connection reaper failed", exc_info=True)

    def _track_connection(self, conn: sqlite3.Connection) -> None:
        ident = threading.get_ident()
        old = self._by_ident.get(ident)
        if old is not None and old is not conn:
            self._close_tracked_connection(old)
        self._by_ident[ident] = conn
        self._connection_meta[conn] = {
            "thread_ident": ident,
            "last_used": time.monotonic(),
            "active_count": 0,
        }

    def _touch_connection(self, conn: sqlite3.Connection) -> None:
        meta = self._connection_meta.get(conn)
        if meta is not None:
            meta["last_used"] = time.monotonic()
            meta["thread_ident"] = threading.get_ident()

    def _set_active(self, conn: sqlite3.Connection, delta: int) -> None:
        meta = self._connection_meta.get(conn)
        if meta is None:
            return
        count = meta.get("active_count", 0) + delta
        meta["active_count"] = max(0, count)

    @classmethod
    def get_instance(cls, db_path=None):
        with cls._lock:
            if db_path is None:
                if len(cls._instances) == 1:
                    cls._instance = next(iter(cls._instances.values()))
                    return cls._instance
                msg = "Database path must be provided for the first initialization"
                raise ValueError(msg)
            inst = cls._instances.get(db_path)
            if inst is None:
                inst = cls(db_path)
                cls._instances[db_path] = inst
            else:
                inst._revive()
            cls._instance = inst
            return inst

    @classmethod
    def drop_instance(cls, db_path):
        """Close and forget the provider for db_path (identity teardown)."""
        with cls._lock:
            inst = cls._instances.pop(db_path, None)
            if cls._instance is inst:
                cls._instance = next(iter(cls._instances.values()), None)
        if inst is not None:
            inst.close_all()

    @classmethod
    def close_all_instances(cls):
        with cls._lock:
            instances = list(cls._instances.values())
            cls._instances.clear()
            cls._instance = None
        for inst in instances:
            inst.close_all()

    def _revive(self):
        """Re-enable a provider whose handles were closed by a prior shutdown.

        close_all() stops the reaper and suppresses wedge escalation; reusing
        the same database path must restore both.
        """
        if not self._closed:
            return
        self._closed = False
        self._wedge_suppressed = False
        self._wedge_reset_at = None
        self._unrecoverable_notified = False
        self._persistent_failure_started = None
        self._persistent_failures = 0
        self._reaper_stop.clear()
        self._start_reaper()

    def _open_file_connection(self) -> sqlite3.Connection:
        if self.db_path is None:
            msg = "db_path is required for database connections"
            raise ValueError(msg)
        self._prune_orphaned_connections_unlocked()
        conn = sqlite3.connect(
            self.db_path,
            timeout=30.0,
            check_same_thread=False,
            isolation_level=None,
            **_SQLITE_CONNECT_KW,
        )
        conn.row_factory = sqlite3.Row
        self._configure_connection(conn)
        self._local.connection = conn
        self._local.generation = self._close_generation
        self._track_connection(conn)
        if len(self._connection_meta) > self._MAX_CONNECTIONS_SOFT:
            evicted = self._evict_lru_idle_unlocked(self._MAX_CONNECTIONS_SOFT)
            if evicted:
                logger.debug(
                    "SQLite connection soft cap %s exceeded; evicted %s idle handles",
                    self._MAX_CONNECTIONS_SOFT,
                    evicted,
                )
            if len(self._connection_meta) > self._MAX_CONNECTIONS_SOFT:
                logger.warning(
                    "SQLite connection count %s exceeds %s live-thread handles",
                    len(self._connection_meta),
                    self._MAX_CONNECTIONS_SOFT,
                )
        return conn

    def _revive_if_registered(self):
        """Revive a closed provider only while it is still registered.

        close()/close_all() leave the provider in ``_instances`` and tests
        rely on ``connection`` reopening afterwards, so a registered
        provider revives (restarting the reaper and clearing wedge
        suppression — the part a bare reopen used to skip). A provider
        removed by drop_instance()/close_all_instances() is torn down for
        good: stale references must not resurrect it.
        """
        if not self._closed:
            return
        cls = type(self)
        if self.db_path is None:
            return
        with cls._lock:
            if cls._instances.get(self.db_path) is not self:
                return
            self._revive()

    @property
    def connection(self):
        # A closed provider may reopen only through the registry: a
        # registered provider revives (reaper + wedge state restored);
        # a dropped one refuses so lifecycle teardown cannot be undone
        # by a stale reference. The refusal message avoids
        # sqlite_error_is_retryable() snippets so _call_with_reconnect
        # does not drop-and-retry into the same refusal.
        if self._closed:
            self._revive_if_registered()
            if self._closed:
                raise sqlite3.ProgrammingError("database provider is closed")
        # In-memory databases are private to the connection.
        # If we use threading.local(), each thread gets a DIFFERENT in-memory database.
        # For :memory:, we must share the connection across threads.
        if self.db_path == ":memory:":
            if self._memory_connection is None:
                with self._lock:
                    if self._memory_connection is None:
                        self._memory_connection = sqlite3.connect(
                            self.db_path,
                            check_same_thread=False,
                            isolation_level=None,
                            **_SQLITE_CONNECT_KW,
                        )
                        self._memory_connection.row_factory = sqlite3.Row
                        self._configure_connection(self._memory_connection)
            return self._memory_connection

        local_gen = getattr(self._local, "generation", None)
        local_conn = getattr(self._local, "connection", None)
        if local_conn is not None and local_gen == self._close_generation:
            with self._lock:
                if self._connection_usable(local_conn):
                    self._touch_connection(local_conn)
                    return local_conn
                self._close_tracked_connection(local_conn)
            if hasattr(self._local, "connection"):
                del self._local.connection

        with self._lock:
            local_gen = getattr(self._local, "generation", None)
            local_conn = getattr(self._local, "connection", None)
            if (
                local_conn is not None
                and local_gen == self._close_generation
                and self._connection_usable(local_conn)
            ):
                self._touch_connection(local_conn)
                return local_conn
            # Re-check under the lock: close_all()/close() set _closed
            # before taking this lock to drop tracked connections, so a
            # concurrent teardown cannot slip a fresh handle through.
            # A registered provider may still revive; a dropped one
            # refuses.
            if self._closed:
                self._revive_if_registered()
                if self._closed:
                    raise sqlite3.ProgrammingError("database provider is closed")
            return self._open_file_connection()

    def _force_connection_reset(self) -> None:
        """Close every tracked connection so the next use opens fresh handles.

        Unlike close_all this keeps the reaper running and does not suppress
        wedge recovery. It exists to recover from a WAL/SHM generation split
        where live connections hold deleted inodes.
        """
        with self._lock:
            self._close_generation += 1
            for conn in list(self._connection_meta.keys()):
                self._close_tracked_connection(conn)
            self._connection_meta.clear()
            self._by_ident.clear()
            if hasattr(self._local, "connection"):
                del self._local.connection

    def _note_persistent_failure(self) -> None:
        """Record a retryable failure that survived a fresh connection.

        A single failed statement after drop-and-retry means the problem is
        not the thread's connection but the on-disk state seen by every
        connection, which is the wedge signature.
        """
        if self.db_path == ":memory:" or self._wedge_suppressed:
            return
        now = time.monotonic()
        with self._lock:
            if self._persistent_failure_started is None:
                self._persistent_failure_started = now
                self._persistent_failures = 0
            self._persistent_failures += 1
            if (
                now - self._persistent_failure_started < _WEDGE_DETECT_SECONDS
                or self._persistent_failures < _WEDGE_MIN_FAILURES
            ):
                return
            # None until the first reset. time.monotonic() can be smaller
            # than the cooldown shortly after boot, so 0 is not a safe sentinel.
            reset_due = (
                self._wedge_reset_at is None
                or now - self._wedge_reset_at >= _WEDGE_RESET_COOLDOWN
            )
            escalate = (
                self._wedge_reset_at is not None
                and now - self._wedge_reset_at >= _WEDGE_ESCALATE_DELAY
                and not self._unrecoverable_notified
            )
            if escalate:
                self._unrecoverable_notified = True
            if reset_due:
                self._wedge_reset_at = now
        if reset_due:
            logger.warning(
                "SQLite statements keep failing on fresh connections for %.0fs. "
                "closing all connections to recover",
                now - self._persistent_failure_started,
            )
            self._force_connection_reset()
        if escalate:
            callback = self.on_unrecoverable
            if callback is not None:
                try:
                    callback()
                except Exception:
                    logger.exception("on_unrecoverable callback failed")

    def _clear_persistent_failures(self) -> None:
        if self._persistent_failure_started is None:
            return
        with self._lock:
            self._persistent_failure_started = None
            self._persistent_failures = 0

    def _call_with_reconnect(self, fn):
        try:
            result = fn()
        except (sqlite3.ProgrammingError, sqlite3.OperationalError) as exc:
            if not sqlite_error_is_retryable(exc):
                raise
            # Never drop-and-retry inside an explicit transaction: the
            # connection owns the BEGIN block, so dropping it would roll
            # back earlier statements and the retried statement would run
            # on a fresh autocommit connection, splitting the unit of work.
            # Re-raise so the provider context manager rolls back cleanly.
            conn = getattr(self._local, "connection", None)
            if conn is not None and conn.in_transaction:
                raise
            self._drop_local_connection()
            try:
                result = fn()
            except (sqlite3.ProgrammingError, sqlite3.OperationalError) as exc2:
                if sqlite_error_is_retryable(exc2):
                    self._note_persistent_failure()
                raise
        self._clear_persistent_failures()
        return result

    @staticmethod
    def _bound_params(params):
        """Convert datetime objects in params to ISO strings.

        Avoids the DeprecationWarning Python 3.12+ raises when sqlite3
        adapts datetime objects itself. Avoids allocating a new container
        when no parameter is a datetime.
        """
        if not params:
            return None
        if isinstance(params, dict):
            if not any(isinstance(v, datetime) for v in params.values()):
                return params
            return {
                k: (v.isoformat() if isinstance(v, datetime) else v)
                for k, v in params.items()
            }
        if isinstance(params, (list, tuple)):
            if not any(isinstance(p, datetime) for p in params):
                return params
        return tuple((p.isoformat() if isinstance(p, datetime) else p) for p in params)

    def _run_statement(self, conn, query, params, commit=None):
        """Execute query on conn and return the cursor.

        Caller must hold the connection's active-count protection.
        """
        cursor = conn.cursor()
        bound = self._bound_params(params)
        if bound:
            cursor.execute(query, bound)
        else:
            cursor.execute(query)

        # In autocommit mode (isolation_level=None), in_transaction is True
        # only if we explicitly started one with BEGIN and haven't committed/rolled back.
        if commit is True:
            conn.commit()
        elif commit is False:
            pass
        # Default behavior: if we're in a manual transaction, don't commit automatically
        elif not conn.in_transaction:
            # In autocommit mode, non-DML statements don't start transactions.
            # DML statements might if they are part of a BEGIN block.
            # Actually, in isolation_level=None, NOTHING starts a transaction unless we say BEGIN.
            pass
        return cursor

    def _release_cursor_protection(self, conn) -> None:
        """Balance the +1 taken for a returned cursor (see execute())."""
        self._set_active(conn, -1)
        self._touch_connection(conn)

    def _arm_cursor_protection(self, conn, cursor) -> None:
        """Keep the connection protected until the cursor is released.

        Callers fetch rows after execute() returns; without this the
        reaper or a lifecycle close can drop the handle between execute
        and fetch, and the cursor then raises on a closed database.
        weakref.finalize keeps itself alive until it fires or is
        detached, and the callback runs when the cursor is GC'd.
        """
        try:
            weakref.finalize(cursor, self._release_cursor_protection, conn)
        except Exception:
            # Cursor does not support weakrefs on this runtime; release
            # immediately rather than leaking the active count forever.
            self._release_cursor_protection(conn)

    def execute(self, query, params=None, commit=None):
        def _run():
            conn = self.connection
            self._set_active(conn, 1)
            try:
                cursor = self._run_statement(conn, query, params, commit)
            except Exception:
                self._set_active(conn, -1)
                self._touch_connection(conn)
                raise
            self._arm_cursor_protection(conn, cursor)
            return cursor

        return self._call_with_reconnect(_run)

    def _execute_and_fetch(self, query, params, consume):
        """Run a query and consume the cursor under active protection.

        fetchone/fetchall must not fetch after execute() releases the
        active count: the reaper or a lifecycle close can drop the
        connection in between, and the cursor then raises
        sqlite3.ProgrammingError on a closed database.
        """

        def _run():
            conn = self.connection
            self._set_active(conn, 1)
            try:
                cursor = self._run_statement(conn, query, params)
                return consume(cursor)
            finally:
                self._set_active(conn, -1)
                self._touch_connection(conn)

        return self._call_with_reconnect(_run)

    def begin(self):
        def _run():
            try:
                # IMMEDIATE acquires a reserved lock up front so concurrent writers wait
                # on busy_timeout instead of failing with "database is locked" at commit.
                self.connection.execute("BEGIN IMMEDIATE")
            except sqlite3.OperationalError as e:
                if "within a transaction" in str(e):
                    pass
                else:
                    raise

        self._call_with_reconnect(_run)

    def _transaction_connection(self):
        """The connection commit()/rollback() would act on, or None.

        Never opens a new connection: after close() the connection
        property would silently reopen the file handle the shutdown just
        released, and a provider with no live handle has nothing to
        commit anyway.
        """
        if self.db_path == ":memory:":
            return self._memory_connection
        return getattr(self._local, "connection", None)

    def commit(self):
        if self._closed:
            return
        conn = self._transaction_connection()
        if conn is None:
            return
        try:
            if conn.in_transaction:
                conn.commit()
        except sqlite3.ProgrammingError:
            # The tracked handle was closed out from under us; there is
            # nothing safe to commit on it.
            pass

    def rollback(self):
        if self._closed:
            return
        conn = self._transaction_connection()
        if conn is None:
            return
        try:
            if conn.in_transaction:
                conn.rollback()
        except sqlite3.ProgrammingError:
            pass

    def __enter__(self):
        self.begin()
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        if exc_type:
            self.rollback()
        else:
            self.commit()

    def executemany(self, query, params_seq):
        def _run():
            conn = self.connection
            self._set_active(conn, 1)
            try:
                cursor = conn.cursor()
                cursor.executemany(query, params_seq)
            except Exception:
                self._set_active(conn, -1)
                self._touch_connection(conn)
                raise
            self._arm_cursor_protection(conn, cursor)
            return cursor

        return self._call_with_reconnect(_run)

    def fetchone(self, query, params=None):
        def _consume(cursor):
            row = cursor.fetchone()
            return dict(row) if row else None

        return self._execute_and_fetch(query, params, _consume)

    def fetchall(self, query, params=None):
        def _consume(cursor):
            return [dict(row) for row in cursor.fetchall()]

        return self._execute_and_fetch(query, params, _consume)

    def close(self):
        # Commit this thread's open transaction before marking the
        # provider closed: commit() refuses to run once _closed is set.
        if hasattr(self._local, "connection"):
            conn = self._local.connection
            try:
                self.commit()
            except Exception:
                pass
            with self._lock:
                self._close_tracked_connection(conn)
            del self._local.connection
        self._closed = True
        self._stop_reaper()
        # A provider being torn down must not escalate stale-handle errors
        # into a wedge reset or a process restart.
        self._wedge_suppressed = True
        if self.db_path == ":memory:" and self._memory_connection:
            try:
                self._memory_connection.commit()
                self._memory_connection.close()
            except Exception:
                pass
            self._memory_connection = None

    def close_all(self):
        self._closed = True
        self._stop_reaper()
        self._wedge_suppressed = True
        with self._lock:
            self._close_generation += 1
            if self._memory_connection:
                try:
                    self._memory_connection.commit()
                    self._memory_connection.close()
                except Exception:
                    pass
                self._memory_connection = None

            for conn in list(self._connection_meta.keys()):
                self._close_tracked_connection(conn)
            self._connection_meta.clear()
            self._by_ident.clear()
            if hasattr(self._local, "connection"):
                del self._local.connection

    def vacuum(self):
        if self._closed:
            # VACUUM on a closed provider would reopen the database file
            # through the connection property after teardown released it.
            return
        # VACUUM cannot run inside a transaction
        self.commit()
        self.connection.execute("VACUUM")

    def integrity_check(self):
        return self.fetchall("PRAGMA integrity_check")

    def quick_check(self):
        return self.fetchall("PRAGMA quick_check")

    def checkpoint(self):
        return self.fetchall("PRAGMA wal_checkpoint(TRUNCATE)")
