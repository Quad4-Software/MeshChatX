# SPDX-License-Identifier: 0BSD

"""Regression tests for database races, indexes, locking, and query plans."""

from __future__ import annotations

import sqlite3
import threading
import time
from datetime import UTC, datetime, timedelta

from meshchatx.src.backend import local_message_retention as lmr
from meshchatx.src.backend.database.config import ConfigDAO
from meshchatx.src.backend.database.contacts import ContactsDAO
from meshchatx.src.backend.database.messages import MessageDAO
from meshchatx.src.backend.database.misc import MiscDAO
from meshchatx.src.backend.database.provider import DatabaseProvider
from meshchatx.src.backend.database.schema import DatabaseSchema


def _open_db(tmp_path, name="race.db"):
    path = str(tmp_path / name)
    provider = DatabaseProvider(path)
    DatabaseSchema(provider).initialize()
    return path, provider


def _close(provider):
    provider.close_all()
    DatabaseProvider.drop_instance(provider.db_path)


def _message(peer, msg_hash, *, content="hello", created_at=None, fields="{}"):
    now = time.time()
    row = {
        "hash": msg_hash,
        "source_hash": peer,
        "destination_hash": peer,
        "peer_hash": peer,
        "state": "delivered",
        "progress": 1.0,
        "is_incoming": 1,
        "method": "direct",
        "delivery_attempts": 1,
        "next_delivery_attempt_at": None,
        "title": "t",
        "content": content,
        "fields": fields,
        "timestamp": now,
        "rssi": None,
        "snr": None,
        "quality": None,
        "is_spam": 0,
        "reply_to_hash": None,
    }
    if created_at is not None:
        row["created_at"] = created_at
    return row


def _plan_text(provider, sql, params=()):
    rows = provider.fetchall("EXPLAIN QUERY PLAN " + sql, params)
    parts = [str(row.get("detail") or row) for row in rows]
    return " ".join(parts).lower()


def test_concurrent_upserts_keep_summary_latest_message_id(tmp_path):
    _path, provider = _open_db(tmp_path, "concurrent.db")
    dao = MessageDAO(provider)
    peer = "ab" * 16
    errors = []

    def worker(worker_id):
        try:
            for i in range(25):
                msg_hash = f"{worker_id:02x}{i:02x}" + ("cd" * 14)
                dao.upsert_lxmf_message(
                    _message(peer, msg_hash, content=f"{worker_id}-{i}")
                )
        except Exception as exc:
            errors.append(exc)

    threads = [threading.Thread(target=worker, args=(n,)) for n in range(4)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert errors == []
    max_row = provider.fetchone(
        "SELECT MAX(id) AS max_id FROM lxmf_messages WHERE peer_hash = ?",
        (peer,),
    )
    summary = provider.fetchone(
        "SELECT latest_message_id FROM lxmf_conversation_summaries WHERE peer_hash = ?",
        (peer,),
    )
    assert summary is not None
    assert summary["latest_message_id"] == max_row["max_id"]
    _close(provider)


def test_explain_retention_contacts_and_crawl_plans(tmp_path):
    _path, provider = _open_db(tmp_path, "plans.db")
    messages = MessageDAO(provider)
    contacts = ContactsDAO(provider)
    misc = MiscDAO(provider)
    peer = "11" * 16
    old = (datetime.now(UTC) - timedelta(days=10)).strftime(
        "%Y-%m-%dT%H:%M:%S.%f+00:00",
    )
    for i in range(40):
        messages.upsert_lxmf_message(
            _message(peer, f"{i:032x}", content=f"m{i}", created_at=old),
        )
    for i in range(40):
        ident = f"{i:032x}"
        contacts.add_contact(f"n{i}", ident, lxmf_address=ident, lxst_address=ident)
    now = datetime.now(UTC)
    for i in range(80):
        misc.upsert_crawl_task(
            "22" * 16,
            f"/p/{i}",
            status="completed" if i < 60 else "pending",
            priority=float(i),
        )
        misc.upsert_crawl_task(
            "33" * 16,
            f"/f/{i}",
            status="failed",
            retry_count=0,
            priority=float(i) + 0.5,
        )
    provider.execute("ANALYZE")

    cutoff = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%S.%f+00:00")
    retention_plan = _plan_text(
        provider,
        "SELECT id, hash, created_at FROM lxmf_messages "
        "WHERE created_at IS NOT NULL AND created_at < ? "
        "AND (created_at > ? OR (created_at = ? AND id > ?)) "
        "ORDER BY created_at ASC, id ASC LIMIT ?",
        (cutoff, "", "", 0, 500),
    )
    assert "idx_lxmf_messages_created_at" in retention_plan

    contact_plan = _plan_text(
        provider,
        "SELECT * FROM contacts WHERE remote_identity_hash IN (?) "
        "UNION SELECT * FROM contacts WHERE lxmf_address IN (?) "
        "UNION SELECT * FROM contacts WHERE lxst_address IN (?) LIMIT 1",
        (peer, peer, peer),
    )
    assert "scan contacts" not in contact_plan

    crawl_plan = _plan_text(
        provider,
        "SELECT * FROM crawl_tasks WHERE status = ? AND retry_count < ? "
        "AND (next_retry_at IS NULL OR next_retry_at <= ?) "
        "ORDER BY priority ASC, created_at ASC LIMIT ?",
        ("pending", 5, now.isoformat(), 4),
    )
    assert "scan crawl_tasks" not in crawl_plan
    _close(provider)


def test_chunked_retention_purges_expired_and_keeps_fresh(tmp_path):
    _path, provider = _open_db(tmp_path, "chunk.db")
    messages = MessageDAO(provider)
    peer = "44" * 16
    old = (datetime.now(UTC) - timedelta(days=12)).strftime(
        "%Y-%m-%dT%H:%M:%S.%f+00:00",
    )
    fresh = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%S.%f+00:00")
    for i in range(1200):
        messages.upsert_lxmf_message(
            _message(peer, f"{i:032x}", content=f"old{i}", created_at=old),
        )
    for i in range(8):
        messages.upsert_lxmf_message(
            _message(peer, f"{i + 5000:032x}", content=f"new{i}", created_at=fresh),
        )
    deleted = lmr.purge_messages_before_cutoff(
        messages,
        None,
        time.time() - 2 * 86400,
    )
    assert deleted == 1200
    assert messages.count_lxmf_messages() == 8
    remaining = {
        row["hash"] for row in provider.fetchall("SELECT hash FROM lxmf_messages")
    }
    assert remaining == {f"{i + 5000:032x}" for i in range(8)}
    _close(provider)


def test_contact_lookup_after_lowercase_write_normalization(tmp_path):
    _path, provider = _open_db(tmp_path, "contacts.db")
    contacts = ContactsDAO(provider)
    mixed = "AABB" + "cc" * 14
    contacts.add_contact("Case", mixed, lxmf_address=mixed.upper())
    stored = provider.fetchone(
        "SELECT remote_identity_hash, lxmf_address FROM contacts",
    )
    assert stored["remote_identity_hash"] == mixed.lower()
    assert stored["lxmf_address"] == mixed.lower()
    found = contacts.get_contact_by_identity_hash(mixed.swapcase())
    assert found is not None
    assert found["name"] == "Case"

    provider.execute(
        "INSERT INTO contacts (name, remote_identity_hash, lxmf_address) "
        "VALUES (?, ?, ?)",
        ("Legacy", "DD" * 16, "EE" * 16),
    )
    legacy = contacts.get_contact_by_identity_hash("dd" * 16)
    assert legacy is not None
    assert legacy["name"] == "Legacy"

    shared = "ab" * 16
    contacts.add_contact("Owner", shared)
    contacts.add_contact("Other", "cd" * 16, lxmf_address=shared)
    preferred = contacts.get_contact_by_identity_hash(shared)
    assert preferred is not None
    assert preferred["name"] == "Owner"
    _close(provider)


def test_config_cached_read_not_blocked_by_uncached_db_wait(tmp_path):
    path, provider = _open_db(tmp_path, "config.db")
    dao = ConfigDAO(provider)
    dao.set("cached_key", "cached_value")
    assert dao.get("cached_key") == "cached_value"

    blocker = sqlite3.connect(path, timeout=30.0)
    blocker.execute("PRAGMA busy_timeout=30000")
    blocker.execute("BEGIN IMMEDIATE")
    blocker.execute(
        "UPDATE config SET updated_at = updated_at WHERE key = ?",
        ("cached_key",),
    )

    entered = threading.Event()
    release = threading.Event()
    real_fetchone = provider.fetchone

    def gated_fetchone(query, params=None):
        if params and params[0] == "uncached_key":
            entered.set()
            release.wait(5)
        return real_fetchone(query, params)

    provider.fetchone = gated_fetchone
    errors = []

    def reader_a():
        try:
            dao.get("uncached_key")
        except Exception as exc:
            errors.append(exc)

    thread = threading.Thread(target=reader_a)
    thread.start()
    assert entered.wait(2)
    started = time.monotonic()
    value = dao.get("cached_key")
    elapsed = time.monotonic() - started
    release.set()
    thread.join(5)
    blocker.rollback()
    blocker.close()
    provider.fetchone = real_fetchone
    assert errors == []
    assert value == "cached_value"
    assert elapsed < 1.0
    _close(provider)


def test_bulk_import_refreshes_each_peer_summary_once(tmp_path):
    _path, provider = _open_db(tmp_path, "import.db")
    messages = MessageDAO(provider)
    peers = ["55" * 16, "66" * 16, "77" * 16]
    payload = [
        _message(
            peer,
            f"{p_index:02x}{i:02x}" + ("89" * 14),
            content=f"{peer}-{i}",
        )
        for p_index, peer in enumerate(peers)
        for i in range(5)
    ]
    result = messages.import_lxmf_messages(payload)
    assert result["imported"] == 15
    assert result["skipped"] == 0
    assert result["errors"] == []
    for peer in peers:
        max_row = provider.fetchone(
            "SELECT MAX(id) AS max_id FROM lxmf_messages WHERE peer_hash = ?",
            (peer,),
        )
        summary = provider.fetchone(
            "SELECT latest_message_id FROM lxmf_conversation_summaries "
            "WHERE peer_hash = ?",
            (peer,),
        )
        assert summary["latest_message_id"] == max_row["max_id"]
    _close(provider)


def test_duplicate_window_query_matches_previous_delete_set(tmp_path):
    _path, provider = _open_db(tmp_path, "dup.db")
    messages = MessageDAO(provider)
    peer = "88" * 16
    base = time.time()
    messages.upsert_lxmf_message(
        _message(peer, "1" * 32, content="hello") | {"timestamp": base - 30},
    )
    messages.upsert_lxmf_message(
        _message(peer, "2" * 32, content="hello") | {"timestamp": base - 20},
    )
    messages.upsert_lxmf_message(
        _message(peer, "3" * 32, content="hello") | {"timestamp": base - 10},
    )
    messages.upsert_lxmf_message(
        _message(peer, "4" * 32, content="other") | {"timestamp": base},
    )
    hashes = messages.list_duplicate_lxmf_message_hashes_by_content()
    assert set(hashes) == {"2" * 32, "3" * 32}
    _close(provider)


def test_mixed_created_at_formats_retention(tmp_path):
    _path, provider = _open_db(tmp_path, "mixed.db")
    messages = MessageDAO(provider)
    peer = "99" * 16
    now = datetime.now(UTC)
    expired_z = (now - timedelta(days=9)).strftime("%Y-%m-%dT%H:%M:%SZ")
    expired_space = (now - timedelta(days=9)).strftime("%Y-%m-%d %H:%M:%S")
    fresh_z = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    messages.upsert_lxmf_message(_message(peer, "a" * 32, content="canon-old"))
    provider.execute(
        "UPDATE lxmf_messages SET created_at = ? WHERE hash = ?",
        ((now - timedelta(days=9)).strftime("%Y-%m-%dT%H:%M:%S.%f+00:00"), "a" * 32),
    )
    for msg_hash, created in (
        ("b" * 32, expired_z),
        ("c" * 32, expired_space),
        ("d" * 32, fresh_z),
    ):
        messages.upsert_lxmf_message(_message(peer, msg_hash, content=msg_hash[:4]))
        provider.execute(
            "UPDATE lxmf_messages SET created_at = ? WHERE hash = ?",
            (created, msg_hash),
        )
    messages.upsert_lxmf_message(_message(peer, "e" * 32, content="fresh-canon"))
    deleted = lmr.purge_messages_before_cutoff(
        messages,
        None,
        time.time() - 2 * 86400,
    )
    assert deleted == 3
    remaining = {
        row["hash"] for row in provider.fetchall("SELECT hash FROM lxmf_messages")
    }
    assert remaining == {"d" * 32, "e" * 32}
    stored = provider.fetchone(
        "SELECT created_at FROM lxmf_messages WHERE hash = ?",
        ("e" * 32,),
    )
    assert stored["created_at"].endswith("+00:00")
    assert "T" in stored["created_at"]
    _close(provider)


def test_schema_initialize_creates_created_at_index(tmp_path):
    _path, provider = _open_db(tmp_path, "schema.db")
    row = provider.fetchone(
        "SELECT name FROM sqlite_master WHERE type = 'index' "
        "AND name = 'idx_lxmf_messages_created_at'",
    )
    assert row is not None
    DatabaseSchema(provider).migrate(DatabaseSchema(provider).get_current_version())
    again = provider.fetchone(
        "SELECT name FROM sqlite_master WHERE type = 'index' "
        "AND name = 'idx_lxmf_messages_created_at'",
    )
    assert again is not None
    _close(provider)
