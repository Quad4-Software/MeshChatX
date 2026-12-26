# SPDX-License-Identifier: 0BSD

"""Edge-case and query-plan regressions for database DAOs and HTTP routes."""

from __future__ import annotations

import json
import sqlite3
import threading
import time
from datetime import UTC, datetime, timedelta
from unittest.mock import MagicMock

import pytest

from meshchatx.src.backend.database.access_attempts import AccessAttemptsDAO
from meshchatx.src.backend.database.announces import AnnounceDAO
from meshchatx.src.backend.database.contacts import ContactsDAO
from meshchatx.src.backend.database.debug_logs import DebugLogsDAO
from meshchatx.src.backend.database.messages import (
    MessageDAO,
    _lxmf_canonical_created_at,
    _lxmf_created_at_epoch,
)
from meshchatx.src.backend.database.misc import MiscDAO
from meshchatx.src.backend.database.provider import (
    DatabaseProvider,
    clamp_limit_offset,
)
from meshchatx.src.backend.database.schema import DatabaseSchema
from meshchatx.src.backend.database.telephone import TelephoneDAO
from meshchatx.src.backend.database.voicemails import VoicemailDAO
from meshchatx.src.backend.http.routes.lxmf_route_helpers import parse_hex_hash
from tests.backend.http_request_stubs import json_request


def _open_db(tmp_path, name="edge.db"):
    path = str(tmp_path / name)
    provider = DatabaseProvider(path)
    DatabaseSchema(provider).initialize()
    return path, provider


def _close(provider):
    provider.close_all()
    DatabaseProvider.drop_instance(provider.db_path)


def _plan_text(provider, sql, params=()):
    rows = provider.fetchall("EXPLAIN QUERY PLAN " + sql, params)
    return " ".join(str(row.get("detail") or row) for row in rows).lower()


def _message(peer, msg_hash, *, content="hello", created_at=None, incoming=1):
    now = time.time()
    row = {
        "hash": msg_hash,
        "source_hash": peer,
        "destination_hash": peer,
        "peer_hash": peer,
        "state": "delivered",
        "progress": 1.0,
        "is_incoming": incoming,
        "method": "direct",
        "delivery_attempts": 1,
        "next_delivery_attempt_at": None,
        "title": "t",
        "content": content,
        "fields": "{}",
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


def _handler(app, method, path):
    for route in app.get_routes():
        if route.method == method and route.path == path:
            return route.handler
    return None


def test_clamp_limit_offset_rejects_negative_and_invalid_values():
    assert clamp_limit_offset(-1, -5) == (0, 0)
    assert clamp_limit_offset("x", "y", default_limit=25) == (25, 0)
    assert clamp_limit_offset(None, None, allow_none_limit=True) == (None, 0)
    assert clamp_limit_offset(10**9, 3, max_limit=100) == (100, 3)


def test_created_at_guards_reject_non_finite_and_malformed_values():
    assert _lxmf_created_at_epoch(None) is None
    assert _lxmf_created_at_epoch("") is None
    assert _lxmf_created_at_epoch(True) is None
    assert _lxmf_created_at_epoch(float("nan")) is None
    assert _lxmf_created_at_epoch(float("inf")) is None
    assert _lxmf_created_at_epoch("not-a-date") is None
    assert _lxmf_created_at_epoch("\x00") is None
    canon = _lxmf_canonical_created_at(1e20)
    assert canon.endswith("+00:00")
    parsed = _lxmf_created_at_epoch("2020-01-01T00:00:00Z")
    assert parsed == 1577836800.0


def test_parse_hex_hash_rejects_nul_odd_and_wrong_length():
    assert parse_hex_hash("aa" * 16) == "aa" * 16
    assert parse_hex_hash("AA" * 16) == "aa" * 16
    assert parse_hex_hash("aa" * 16 + "\x00") is None
    assert parse_hex_hash("gg" * 16) is None
    assert parse_hex_hash("aa") is None
    assert parse_hex_hash("aa" * 80) is None
    assert parse_hex_hash(None) is None
    assert parse_hex_hash("  " + "bb" * 16 + "  ") == "bb" * 16


def test_dao_limit_offset_clamps_negative_sqlite_unlimited(tmp_path):
    _path, provider = _open_db(tmp_path, "limits.db")
    contacts = ContactsDAO(provider)
    announces = AnnounceDAO(provider)
    misc = MiscDAO(provider)
    debug = DebugLogsDAO(provider)
    attempts = AccessAttemptsDAO(provider)
    messages = MessageDAO(provider)
    telephone = TelephoneDAO(provider)
    voicemail = VoicemailDAO(provider)
    peer = "11" * 16
    for i in range(12):
        ident = f"{i:032x}"
        contacts.add_contact(f"n{i}", ident, lxmf_address=ident)
        announces.upsert_announce(
            {
                "destination_hash": ident,
                "aspect": "lxmf.delivery",
                "identity_hash": ident,
                "identity_public_key": "pk",
                "app_data": None,
                "rssi": -40,
                "snr": 1.0,
                "quality": 1,
            },
        )
        misc.archive_page(ident, f"/p/{i}", "body", f"h{i}")
        misc.add_notification("message", ident, "t", "c")
        debug.insert_log("INFO", "mod", f"m{i}")
        attempts.insert(ident, "127.0.0.1", "ua", "/x", "GET", "ok")
        messages.upsert_lxmf_message(_message(peer, f"{i:032x}", content=f"m{i}"))
        telephone.add_call_history(ident, f"n{i}", False, 1, 1, time.time())
        voicemail.add_voicemail(ident, f"n{i}", f"f{i}.ogg", 1, time.time())

    assert contacts.get_contacts(limit=-1, offset=-4) == []
    assert len(contacts.get_contacts(limit=3, offset=0)) == 3
    assert announces.get_filtered_announces(limit=-1, offset=0) == []
    assert announces.get_filtered_announces(limit=0, offset=0) == []
    assert misc.get_archived_pages_paginated(limit=-1, offset=-2) == []
    assert misc.get_notifications(limit=-1) == []
    assert debug.get_logs(limit=-1, offset=-2) == []
    assert attempts.list_attempts(limit=-1, offset=-2) == []
    assert messages.get_conversation_messages(peer, limit=-1, offset=-3) == []
    assert messages.get_all_lxmf_messages(limit=-8, offset=0) == []
    assert telephone.get_call_history(limit=-1, offset=-1) == []
    assert voicemail.get_voicemails(limit=-1, offset=-1) == []
    _close(provider)


def test_retention_pages_in_id_order_and_handles_mixed_timestamps(tmp_path):
    _path, provider = _open_db(tmp_path, "retain.db")
    messages = MessageDAO(provider)
    peer = "22" * 16
    now = datetime.now(UTC)
    old = (now - timedelta(days=40)).strftime("%Y-%m-%dT%H:%M:%S.%f+00:00")
    mid = (now - timedelta(days=38)).strftime("%Y-%m-%dT%H:%M:%S.%f+00:00")
    newer_old = (now - timedelta(days=35)).strftime("%Y-%m-%dT%H:%M:%S.%f+00:00")
    fresh = now.strftime("%Y-%m-%dT%H:%M:%S.%f+00:00")
    messages.upsert_lxmf_message(_message(peer, "a" * 32, created_at=old))
    messages.upsert_lxmf_message(_message(peer, "b" * 32, created_at=newer_old))
    messages.upsert_lxmf_message(_message(peer, "c" * 32, created_at=mid))
    messages.upsert_lxmf_message(_message(peer, "d" * 32, created_at=fresh))
    cutoff = time.time() - 30 * 86400
    rows = messages.get_lxmf_messages_with_timestamp_before(cutoff, limit=10)
    assert [row["hash"] for row in rows] == ["a" * 32, "b" * 32, "c" * 32]
    page = messages.get_lxmf_messages_with_timestamp_before(
        cutoff,
        limit=1,
        offset=1,
    )
    assert [row["hash"] for row in page] == ["b" * 32]
    provider.execute(
        "UPDATE lxmf_messages SET created_at = ? WHERE hash = ?",
        ((now - timedelta(days=36)).strftime("%Y-%m-%dT%H:%M:%SZ"), "c" * 32),
    )
    mixed = messages.get_lxmf_messages_with_timestamp_before(cutoff, limit=10)
    assert [row["hash"] for row in mixed] == ["a" * 32, "b" * 32, "c" * 32]
    assert messages.get_lxmf_messages_with_timestamp_before(cutoff, limit=0) == []
    _close(provider)


def test_unread_malformed_last_read_counts_as_unread(tmp_path):
    _path, provider = _open_db(tmp_path, "unread.db")
    messages = MessageDAO(provider)
    peer = "33" * 16
    messages.upsert_lxmf_message(_message(peer, "e" * 32))
    provider.execute(
        "INSERT INTO lxmf_conversation_read_state "
        "(destination_hash, last_read_at, created_at, updated_at) "
        "VALUES (?, ?, ?, ?)",
        (peer, "not-a-date", "x", "x"),
    )
    assert messages.is_conversation_unread(peer) is True
    assert messages.get_conversations_unread_states([peer])[peer] is True
    _close(provider)


def test_explain_hot_query_plans_use_indexes(tmp_path):
    _path, provider = _open_db(tmp_path, "plans.db")
    messages = MessageDAO(provider)
    contacts = ContactsDAO(provider)
    announces = AnnounceDAO(provider)
    misc = MiscDAO(provider)
    debug = DebugLogsDAO(provider)
    attempts = AccessAttemptsDAO(provider)
    peers = [f"{i:032x}" for i in range(24)]
    now = datetime.now(UTC)
    for i in range(240):
        peer = peers[i % len(peers)]
        created = (now - timedelta(minutes=i)).strftime(
            "%Y-%m-%dT%H:%M:%S.%f+00:00",
        )
        messages.upsert_lxmf_message(
            _message(
                peer,
                f"{i:032x}",
                content=f"m{i}",
                created_at=created,
                incoming=i % 2,
            ),
        )
    provider.execute(
        "UPDATE lxmf_messages SET created_at = replace(created_at, '+00:00', 'Z') "
        "WHERE id % 40 = 0",
    )
    for i, ident in enumerate(peers):
        contacts.add_contact(f"n{i}", ident, lxmf_address=ident, lxst_address=ident)
        announces.upsert_announce(
            {
                "destination_hash": ident,
                "aspect": "lxmf.delivery" if i % 2 == 0 else "nomadnetwork.node",
                "identity_hash": ident,
                "identity_public_key": "pk",
                "app_data": None,
                "rssi": -40,
                "snr": 1.0,
                "quality": 1,
            },
        )
        misc.archive_page(ident, f"/p/{i}", "content", f"h{i}")
        misc.add_notification("message", ident, "t", "c")
        debug.insert_log("ERROR" if i % 2 == 0 else "INFO", "mod", f"m{i}")
        attempts.insert(
            ident,
            "127.0.0.1",
            "ua",
            "/x",
            "GET",
            "denied" if i % 2 else "ok",
        )
    provider.execute(
        "INSERT INTO contacts (name, remote_identity_hash, lxmf_address) "
        "VALUES (?, ?, ?)",
        ("Legacy", "DD" * 16, "EE" * 16),
    )
    provider.execute("ANALYZE")

    conv_plan = _plan_text(
        provider,
        "SELECT id FROM lxmf_messages WHERE peer_hash = ? "
        "ORDER BY timestamp DESC, id DESC LIMIT ? OFFSET ?",
        (peers[0], 20, 0),
    )
    assert "scan lxmf_messages" not in conv_plan
    assert "idx_lxmf_messages_peer_ts" in conv_plan

    incoming_plan = _plan_text(
        provider,
        "SELECT id FROM lxmf_messages WHERE peer_hash = ? AND is_incoming = 1 "
        "ORDER BY timestamp DESC, id DESC LIMIT ?",
        (peers[0], 20),
    )
    assert "scan lxmf_messages" not in incoming_plan
    assert "idx_lxmf_messages_peer_incoming" in incoming_plan

    unread_plan = _plan_text(
        provider,
        "SELECT m.created_at FROM lxmf_messages m "
        "WHERE m.peer_hash = ? AND m.is_incoming = 1 "
        "ORDER BY m.id DESC LIMIT 1",
        (peers[0],),
    )
    assert "idx_lxmf_messages_peer_incoming_id" in unread_plan

    retention_plan = _plan_text(
        provider,
        "SELECT id, hash, created_at FROM lxmf_messages "
        "WHERE created_at IS NOT NULL AND id > ? "
        "AND (instr(created_at, 'T') = 0 OR created_at NOT LIKE '%+00:00') "
        "ORDER BY id LIMIT ?",
        (0, 50),
    )
    assert "idx_lxmf_messages_noncanonical_created_at" in retention_plan

    noncanon_plan = _plan_text(
        provider,
        "SELECT id FROM lxmf_messages "
        "WHERE created_at IS NOT NULL AND id > ? "
        "AND (instr(created_at, 'T') = 0 OR created_at NOT LIKE '%+00:00') "
        "ORDER BY id LIMIT ?",
        (0, 50),
    )
    assert "idx_lxmf_messages_noncanonical_created_at" in noncanon_plan

    announce_plan = _plan_text(
        provider,
        "SELECT * FROM announces WHERE aspect = ? "
        "ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?",
        ("lxmf.delivery", 10, 0),
    )
    assert "idx_announces_aspect_updated" in announce_plan

    archive_plan = _plan_text(
        provider,
        "SELECT id FROM archived_pages WHERE destination_hash = ? "
        "ORDER BY created_at DESC, id DESC LIMIT ?",
        (peers[0], 10),
    )
    assert "idx_archived_pages_dest_created_id" in archive_plan

    archive_all_plan = _plan_text(
        provider,
        "SELECT id FROM archived_pages ORDER BY created_at DESC, id DESC LIMIT ?",
        (10,),
    )
    assert "idx_archived_pages_created" in archive_all_plan
    assert "scan archived_pages" not in archive_all_plan or "using" in archive_all_plan

    notif_unread_plan = _plan_text(
        provider,
        "SELECT * FROM notifications WHERE is_viewed = 0 "
        "ORDER BY timestamp DESC, id DESC LIMIT ?",
        (10,),
    )
    assert "idx_notifications_is_viewed_ts_id" in notif_unread_plan

    notif_all_plan = _plan_text(
        provider,
        "SELECT * FROM notifications ORDER BY timestamp DESC, id DESC LIMIT ?",
        (10,),
    )
    assert "idx_notifications" in notif_all_plan
    assert "scan notifications" not in notif_all_plan or "using" in notif_all_plan

    debug_level_plan = _plan_text(
        provider,
        "SELECT * FROM debug_logs WHERE level = ? "
        "ORDER BY timestamp DESC, id DESC LIMIT ? OFFSET ?",
        ("ERROR", 10, 0),
    )
    assert "idx_debug_logs_level_ts_id" in debug_level_plan

    debug_all_plan = _plan_text(
        provider,
        "SELECT * FROM debug_logs ORDER BY timestamp DESC, id DESC LIMIT ? OFFSET ?",
        (10, 0),
    )
    assert (
        "idx_debug_logs_ts_id" in debug_all_plan
        or "idx_debug_logs_timestamp" in debug_all_plan
    )

    attempts_plan = _plan_text(
        provider,
        "SELECT id FROM access_attempts WHERE outcome = ? "
        "ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
        ("denied", 10, 0),
    )
    assert "idx_access_attempts_outcome_created" in attempts_plan

    lower_plan = _plan_text(
        provider,
        "SELECT * FROM contacts WHERE lower(remote_identity_hash) IN (?) "
        "OR lower(lxmf_address) IN (?) OR lower(lxst_address) IN (?) LIMIT 1",
        ("dd" * 16, "dd" * 16, "dd" * 16),
    )
    assert "idx_contacts_remote_identity_hash_lower" in lower_plan
    _close(provider)


def test_schema_initialize_creates_new_indexes_idempotently(tmp_path):
    _path, provider = _open_db(tmp_path, "schema.db")
    names = {
        "idx_lxmf_messages_peer_ts_id",
        "idx_lxmf_messages_peer_incoming_ts",
        "idx_lxmf_messages_peer_incoming_id",
        "idx_announces_aspect_updated",
        "idx_archived_pages_dest_created_id",
        "idx_notifications_is_viewed_ts_id",
        "idx_debug_logs_level_ts_id",
        "idx_contacts_remote_identity_hash_lower",
        "idx_access_attempts_outcome_created",
    }
    for name in names:
        row = provider.fetchone(
            "SELECT name FROM sqlite_master WHERE type = 'index' AND name = ?",
            (name,),
        )
        assert row is not None, name
    DatabaseSchema(provider).migrate(DatabaseSchema(provider).get_current_version())
    assert DatabaseSchema.LATEST_VERSION == 59
    _close(provider)


def test_chunked_icon_and_tracking_lookups_accept_large_hash_lists(tmp_path):
    _path, provider = _open_db(tmp_path, "chunk.db")
    misc = MiscDAO(provider)
    hashes = [f"{i:032x}" for i in range(450)]
    for dest in hashes[:5]:
        misc.update_lxmf_user_icon(dest, "robot", "#ffffff", "#000000")
    rows = misc.get_user_icons(hashes)
    assert len(rows) == 5
    tracking = provider  # keep provider alive for telemetry via Database facade
    from meshchatx.src.backend.database.telemetry import TelemetryDAO

    telemetry = TelemetryDAO(tracking)
    telemetry.toggle_tracking(hashes[0], True)
    states = telemetry.get_tracking_states(hashes)
    assert states[hashes[0]] is True
    _close(provider)


def test_begin_immediate_contention_serializes_writers(tmp_path):
    path, provider = _open_db(tmp_path, "lock.db")
    messages = MessageDAO(provider)
    peer = "44" * 16
    blocker = sqlite3.connect(path, timeout=30.0)
    blocker.execute("PRAGMA busy_timeout=30000")
    blocker.execute("BEGIN IMMEDIATE")
    started = threading.Event()
    finished = threading.Event()
    errors = []

    def writer():
        started.set()
        try:
            messages.upsert_lxmf_message(_message(peer, "f" * 32))
        except Exception as exc:
            errors.append(exc)
        finished.set()

    thread = threading.Thread(target=writer)
    thread.start()
    assert started.wait(2)
    time.sleep(0.2)
    assert not finished.is_set()
    blocker.rollback()
    blocker.close()
    thread.join(5)
    assert errors == []
    assert finished.is_set()
    assert messages.count_lxmf_messages() == 1
    _close(provider)


def test_empty_tables_and_null_columns_do_not_crash(tmp_path):
    _path, provider = _open_db(tmp_path, "empty.db")
    messages = MessageDAO(provider)
    contacts = ContactsDAO(provider)
    misc = MiscDAO(provider)
    assert messages.get_conversations() == []
    assert messages.get_conversation_messages("55" * 16) == []
    assert messages.count_lxmf_messages() == 0
    assert contacts.get_contacts() == []
    assert contacts.get_contact_by_identity_hash("") is None
    assert contacts.get_contact_by_identity_hash(None) is None
    assert misc.get_notifications() == []
    provider.execute(
        "INSERT INTO lxmf_messages (hash, source_hash, destination_hash, peer_hash, "
        "state, is_incoming, content, fields, timestamp) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        ("66" * 16, None, None, "66" * 16, None, 1, None, None, None),
    )
    rows = messages.get_conversation_messages("66" * 16, include_fields=True)
    assert len(rows) == 1
    _close(provider)


@pytest.mark.asyncio
async def test_http_rejects_invalid_hashes_and_pagination(mock_app):
    conversation = _handler(
        mock_app,
        "GET",
        "/api/v1/lxmf-messages/conversation/{destination_hash}",
    )
    display = _handler(
        mock_app,
        "GET",
        "/api/v1/destination/{destination_hash}/custom-display-name",
    )
    diagnostics = _handler(
        mock_app,
        "GET",
        "/api/v1/destination/{destination_hash}/delivery-diagnostics",
    )
    archives = _handler(mock_app, "GET", "/api/v1/nomadnet/archives")
    contacts = _handler(mock_app, "POST", "/api/v1/telephone/contacts")
    path_table = _handler(mock_app, "GET", "/api/v1/path-table")
    send = _handler(mock_app, "POST", "/api/v1/lxmf-messages/send")
    conversations = _handler(mock_app, "GET", "/api/v1/lxmf/conversations")
    notifications = _handler(mock_app, "GET", "/api/v1/notifications")
    propagation = _handler(mock_app, "GET", "/api/v1/lxmf/propagation-nodes")
    announces = _handler(mock_app, "GET", "/api/v1/announces")
    contacts_get = _handler(mock_app, "GET", "/api/v1/telephone/contacts")
    history_get = _handler(mock_app, "GET", "/api/v1/telephone/history")
    assert conversation is not None
    assert display is not None
    assert diagnostics is not None
    assert archives is not None
    assert contacts is not None
    assert send is not None
    assert path_table is not None
    assert conversations is not None
    assert notifications is not None
    assert propagation is not None
    assert announces is not None
    assert contacts_get is not None
    assert history_get is not None

    request = MagicMock()
    request.match_info = {"destination_hash": "not-hex"}
    request.query = {}
    response = await conversation(request)
    assert response.status == 400
    payload = json.loads(response.body)
    assert "traceback" not in json.dumps(payload).lower()
    assert "/" not in payload.get("error", "")

    request.match_info = {"destination_hash": "aa" * 16 + "\x00"}
    response = await display(request)
    assert response.status == 400

    request.match_info = {"destination_hash": "gg" * 16}
    response = await diagnostics(request)
    assert response.status == 400

    request = MagicMock()
    request.query = {"destination_hash": "zz" * 16}
    response = await archives(request)
    assert response.status == 400

    response = await contacts(
        json_request({"name": "n", "remote_identity_hash": "nope"}),
    )
    assert response.status == 400

    response = await contacts(
        json_request({"name": "n\x00ame", "lxmf_address": "aa" * 16})
    )
    assert response.status == 400

    response = await send(
        json_request(
            {
                "lxmf_message": {
                    "destination_hash": "aa" * 40,
                    "content": "hello",
                },
            },
        ),
    )
    assert response.status == 400
    send_payload = json.loads(response.body)
    assert "traceback" not in json.dumps(send_payload).lower()

    request = MagicMock()
    request.query = {"limit": "-1", "offset": "-4"}
    request.method = "GET"
    request.can_read_body = False
    response = await path_table(request)
    assert response.status == 400
    body = json.loads(response.body)
    assert "traceback" not in json.dumps(body).lower()

    from meshchatx.src.backend.announce_manager import AnnounceManager
    from meshchatx.src.backend.message_handler import MessageHandler

    mock_app.current_context.message_handler = MessageHandler(mock_app.database)
    mock_app.current_context.announce_manager = AnnounceManager(
        mock_app.database,
        mock_app.config,
    )
    mock_app.announce_manager = mock_app.current_context.announce_manager
    mock_app.current_context.running = True
    mock_app.database.misc.get_blocked_destinations = MagicMock(return_value=[])

    def _convert_announces(results, _aspect):
        converted = []
        for row in results:
            item = dict(row)
            item["hops"] = 1
            converted.append(item)
        return converted

    mock_app._batch_convert_announces_to_api_dicts = _convert_announces
    local_hash = "11" * 16
    if mock_app.local_lxmf_destination is None:
        mock_app.local_lxmf_destination = MagicMock()
        mock_app.local_lxmf_destination.hash = bytes.fromhex(local_hash)
    mock_app.local_lxmf_destination.hexhash = local_hash

    peer = "aa" * 16
    for index in range(3):
        mock_app.database.messages.upsert_lxmf_message(
            {
                "hash": f"{index:02x}" * 16,
                "source_hash": peer,
                "destination_hash": local_hash,
                "peer_hash": peer,
                "state": "delivered",
                "progress": 1.0,
                "is_incoming": 1,
                "method": "direct",
                "delivery_attempts": 1,
                "title": "",
                "content": f"row-{index}",
                "fields": "{}",
                "timestamp": 1_700_000_000 + index,
                "rssi": None,
                "snr": None,
                "quality": None,
                "is_spam": 0,
            },
        )

    request = MagicMock()
    request.match_info = {"destination_hash": peer}
    request.query = {"count": "-1"}
    response = await conversation(request)
    assert response.status == 200
    conv_payload = json.loads(response.body)
    assert conv_payload.get("lxmf_messages") == []

    request = MagicMock()
    request.query = {"limit": "-1"}
    response = await conversations(request)
    assert response.status == 200
    conversations_payload = json.loads(response.body)
    assert conversations_payload.get("conversations") == []

    mock_app.database.misc.add_notification("message", peer, "t1", "c1")
    mock_app.database.misc.add_notification("message", peer, "t2", "c2")
    mock_app.database.misc.add_notification("message", peer, "t3", "c3")
    request = MagicMock()
    request.query = {"limit": "-1"}
    response = await notifications(request)
    assert response.status == 200
    notifications_payload = json.loads(response.body)
    assert notifications_payload.get("notifications") == []

    for index in range(3):
        ident = f"{index + 20:032x}"
        mock_app.database.announces.upsert_announce(
            {
                "destination_hash": ident,
                "aspect": "lxmf.propagation",
                "identity_hash": ident,
                "identity_public_key": "pk",
                "app_data": None,
                "rssi": -40,
                "snr": 1.0,
                "quality": 1,
            },
        )
        mock_app.database.announces.upsert_announce(
            {
                "destination_hash": f"{index + 40:032x}",
                "aspect": "lxmf.delivery",
                "identity_hash": f"{index + 40:032x}",
                "identity_public_key": "pk",
                "app_data": None,
                "rssi": -40,
                "snr": 1.0,
                "quality": 1,
            },
        )

    request = MagicMock()
    request.query = {"limit": "-1"}
    response = await propagation(request)
    assert response.status == 200
    propagation_payload = json.loads(response.body)
    assert propagation_payload.get("lxmf_propagation_nodes") == []

    request = MagicMock()
    request.query = {"limit": "-1"}
    response = await announces(request)
    assert response.status == 200
    announces_payload = json.loads(response.body)
    announce_rows = announces_payload.get("announces") or []
    assert len(announce_rows) == 1

    mock_app.database.contacts.add_contact("Peer A", "11" * 16)
    mock_app.database.contacts.add_contact("Peer B", "22" * 16)
    request = MagicMock()
    request.query = {"limit": "-1"}
    response = await contacts_get(request)
    assert response.status == 200
    contacts_payload = json.loads(response.body)
    contact_rows = contacts_payload.get("contacts") or []
    assert len(contact_rows) == 1

    request = MagicMock()
    request.query = {"limit": "-1", "offset": "0"}
    response = await history_get(request)
    assert response.status == 400
    history_payload = json.loads(response.body)
    assert "traceback" not in json.dumps(history_payload).lower()


def test_get_all_contacts_pages_past_list_cap(tmp_path):
    _path, provider = _open_db(tmp_path, "contacts-export.db")
    contacts = ContactsDAO(provider)
    for index in range(501):
        contacts.add_contact(f"Peer {index:03d}", f"{index:032x}")
    assert contacts.get_contacts(limit=10000) == contacts.get_contacts(limit=500)
    exported = contacts.get_all_contacts()
    assert len(exported) == 501
    assert contacts.get_contacts_count() == 501
    _close(provider)
