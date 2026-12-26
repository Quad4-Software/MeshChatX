# SPDX-License-Identifier: 0BSD

import json
import time
from unittest.mock import MagicMock

import pytest

from meshchatx.src.backend.database import Database
from meshchatx.src.backend.database.messages import MessageDAO
from meshchatx.src.backend.database.provider import DatabaseProvider
from meshchatx.src.backend.database.schema import DatabaseSchema


@pytest.fixture
def mock_provider():
    return MagicMock()


@pytest.fixture
def message_dao(mock_provider):
    return MessageDAO(mock_provider)


@pytest.fixture
def real_db(tmp_path):
    db_path = str(tmp_path / "messages.db")
    provider = DatabaseProvider(db_path)
    DatabaseSchema(provider).initialize()
    return Database(db_path)


def _insert_message(db, hash_hex, *, is_incoming, state, method="direct"):
    peer = "b" * 32
    db.messages.upsert_lxmf_message(
        {
            "hash": hash_hex,
            "source_hash": peer,
            "destination_hash": peer,
            "peer_hash": peer,
            "state": state,
            "progress": 0.0,
            "is_incoming": is_incoming,
            "method": method,
            "delivery_attempts": 0,
            "next_delivery_attempt_at": None,
            "title": "t",
            "content": "c",
            "fields": None,
            "timestamp": time.time(),
            "rssi": None,
            "snr": None,
            "quality": None,
            "is_spam": 0,
            "reply_to_hash": None,
            "attachments_stripped": 0,
        },
    )


def test_mark_stuck_messages_never_fails_incoming_messages(real_db):
    # Incoming messages are stored with the default "generating" state and must
    # never be flagged as failed by the stuck-message sweep.
    _insert_message(real_db, "a" * 32, is_incoming=1, state="generating")
    # Outbound messages stuck mid-send should be failed.
    _insert_message(real_db, "c" * 32, is_incoming=0, state="generating")
    _insert_message(real_db, "d" * 32, is_incoming=0, state="sending")
    _insert_message(real_db, "e" * 32, is_incoming=0, state="delivered")

    real_db.messages.mark_stuck_messages_as_failed()

    assert real_db.messages.get_lxmf_message_by_hash("a" * 32)["state"] == "generating"
    assert real_db.messages.get_lxmf_message_by_hash("c" * 32)["state"] == "failed"
    assert real_db.messages.get_lxmf_message_by_hash("d" * 32)["state"] == "failed"
    assert real_db.messages.get_lxmf_message_by_hash("e" * 32)["state"] == "delivered"


def test_mark_stuck_messages_fails_unproven_direct_sends(real_db):
    # sent+direct means transmitted-but-unproven. After a restart the router
    # memory holding it is gone so it can never advance. Parked propagated
    # sends stay untouched.
    _insert_message(real_db, "a" * 32, is_incoming=0, state="sent", method="direct")
    _insert_message(
        real_db, "b" * 32, is_incoming=0, state="sent", method="opportunistic"
    )
    _insert_message(real_db, "c" * 32, is_incoming=0, state="sent", method="propagated")
    _insert_message(
        real_db, "d" * 32, is_incoming=0, state="delivered", method="direct"
    )

    real_db.messages.mark_stuck_messages_as_failed()

    assert real_db.messages.get_lxmf_message_by_hash("a" * 32)["state"] == "failed"
    assert real_db.messages.get_lxmf_message_by_hash("b" * 32)["state"] == "failed"
    assert real_db.messages.get_lxmf_message_by_hash("c" * 32)["state"] == "sent"
    assert real_db.messages.get_lxmf_message_by_hash("d" * 32)["state"] == "delivered"


def test_upsert_inbound_collision_keeps_outbound_direction(real_db):
    # A same-hash inbound delivery must not demote an outbound row.
    _insert_message(real_db, "a" * 32, is_incoming=0, state="sent")
    db = real_db
    db.messages.upsert_lxmf_message(
        {
            "hash": "a" * 32,
            "source_hash": "e" * 32,
            "destination_hash": "f" * 32,
            "peer_hash": "e" * 32,
            "state": "delivered",
            "progress": 1.0,
            "is_incoming": 1,
            "method": "direct",
            "delivery_attempts": 0,
            "next_delivery_attempt_at": None,
            "title": "t",
            "content": "c",
            "fields": None,
            "timestamp": time.time(),
            "rssi": None,
            "snr": None,
            "quality": None,
            "is_spam": 0,
            "reply_to_hash": None,
            "attachments_stripped": 0,
        },
    )
    row = real_db.messages.get_lxmf_message_by_hash("a" * 32)
    assert row["is_incoming"] == 0
    assert row["peer_hash"] == "b" * 32
    assert row["source_hash"] == "b" * 32
    assert row["destination_hash"] == "b" * 32


def test_mark_stuck_messages_repairs_previously_failed_incoming(real_db):
    # Simulate a database corrupted by the previous buggy sweep that flipped
    # received messages to "failed". The row was received, so it must land
    # on a terminal state: nothing advances an incoming generating row.
    _insert_message(real_db, "a" * 32, is_incoming=1, state="failed")

    real_db.messages.mark_stuck_messages_as_failed()

    assert real_db.messages.get_lxmf_message_by_hash("a" * 32)["state"] == "delivered"


def test_update_state_never_regresses_terminal_to_progress(real_db):
    # A stale in-flight poll must not flip a finished message back to sent.
    h = "a" * 32
    _insert_message(real_db, h, is_incoming=0, state="delivered")

    real_db.messages.update_lxmf_message_state(
        message_hash=h,
        state="sent",
        progress=42.0,
        delivery_attempts=3,
        next_delivery_attempt_at=None,
    )

    row = real_db.messages.get_lxmf_message_by_hash(h)
    assert row["state"] == "delivered"
    # Non-state fields still accept the fresh telemetry.
    assert row["progress"] == 42.0
    assert row["delivery_attempts"] == 3


def test_update_state_progress_states_still_advance(real_db):
    h = "b" * 32
    _insert_message(real_db, h, is_incoming=0, state="sending")

    real_db.messages.update_lxmf_message_state(
        message_hash=h,
        state="sent",
        progress=90.0,
        delivery_attempts=1,
        next_delivery_attempt_at=None,
    )
    assert real_db.messages.get_lxmf_message_by_hash(h)["state"] == "sent"

    real_db.messages.update_lxmf_message_state(
        message_hash=h,
        state="delivered",
        progress=100.0,
        delivery_attempts=1,
        next_delivery_attempt_at=None,
    )
    assert real_db.messages.get_lxmf_message_by_hash(h)["state"] == "delivered"

    # Terminal to terminal updates still apply (delivered -> failed).
    real_db.messages.update_lxmf_message_state(
        message_hash=h,
        state="failed",
        progress=0.0,
        delivery_attempts=1,
        next_delivery_attempt_at=None,
    )
    assert real_db.messages.get_lxmf_message_by_hash(h)["state"] == "failed"


def test_normalize_lxmf_message_for_import_strips_export_metadata():
    row = {
        "id": 1,
        "hash": "a" * 64,
        "source_hash": "b" * 32,
        "destination_hash": "c" * 32,
        "state": "generating",
        "is_incoming": 1,
        "fields": "{}",
        "created_at": "2026-05-09T01:12:37.063720+00:00",
        "lxmf_icon": {"icon_name": "account"},
    }
    normalized = MessageDAO.normalize_lxmf_message_for_import(row)
    assert normalized is not None
    assert normalized["peer_hash"] == "b" * 32
    assert "id" not in normalized
    assert "lxmf_icon" not in normalized


def test_import_lxmf_messages_skips_invalid_rows(real_db):
    messages = [
        {"hash": "a" * 64, "source_hash": "b" * 32, "destination_hash": "c" * 32},
        {"hash": "", "source_hash": "b" * 32, "destination_hash": "c" * 32},
    ]
    result = real_db.messages.import_lxmf_messages(messages)
    assert result["imported"] == 1
    assert result["skipped"] == 1
    assert result["errors"] == []


def test_import_lxmf_messages_without_attachments_stripped_column(tmp_path):
    db_path = str(tmp_path / "legacy.db")
    provider = DatabaseProvider(db_path)
    DatabaseSchema(provider).initialize()
    provider.execute("ALTER TABLE lxmf_messages DROP COLUMN attachments_stripped")
    db = Database(db_path)

    result = db.messages.import_lxmf_messages(
        [
            {
                "id": 1,
                "hash": "a" * 64,
                "source_hash": "b" * 32,
                "destination_hash": "c" * 32,
                "peer_hash": "b" * 32,
                "state": "generating",
                "progress": 0,
                "is_incoming": 1,
                "method": "opportunistic",
                "fields": "{}",
                "timestamp": 1773512977.322906,
                "attachments_stripped": 0,
            },
        ],
    )
    assert result["imported"] == 1
    assert result["errors"] == []


def test_upsert_lxmf_message(message_dao, mock_provider):
    mock_provider.fetchall.return_value = [
        {"name": field}
        for field in (
            "hash",
            "source_hash",
            "destination_hash",
            "peer_hash",
            "state",
            "progress",
            "is_incoming",
            "method",
            "delivery_attempts",
            "next_delivery_attempt_at",
            "title",
            "content",
            "fields",
            "timestamp",
            "rssi",
            "snr",
            "quality",
            "is_spam",
            "reply_to_hash",
            "attachments_stripped",
            "path_hops_at_send",
            "path_interface_at_send",
            "path_finding_measure",
            "path_row_hash_hex",
            "created_at",
            "updated_at",
        )
    ]
    data = {"hash": "hash1", "content": "hello", "fields": {"key": "val"}}
    message_dao.upsert_lxmf_message(data)

    args, _ = mock_provider.execute.call_args
    query, params = args
    assert "INSERT INTO lxmf_messages" in query
    assert "hash1" in params
    assert "hello" in params
    assert json.dumps({"key": "val"}) in params


def test_get_lxmf_message_by_hash(message_dao, mock_provider):
    message_dao.get_lxmf_message_by_hash("hash1")
    mock_provider.fetchone.assert_called_with(
        "SELECT * FROM lxmf_messages WHERE hash = ?",
        ("hash1",),
    )


def test_delete_lxmf_messages_by_hashes(message_dao, mock_provider):
    message_dao.delete_lxmf_messages_by_hashes(["h1", "h2"])
    args, _ = mock_provider.execute.call_args
    assert "DELETE FROM lxmf_messages WHERE hash IN (?, ?)" in args[0]
    assert args[1] == ("h1", "h2")


def test_delete_all_lxmf_messages(message_dao, mock_provider):
    message_dao.delete_all_lxmf_messages()
    assert mock_provider.execute.call_count == 6
    calls = [call[0][0] for call in mock_provider.execute.call_args_list]
    assert any("DELETE FROM lxmf_messages" in q for q in calls)
    assert any("DELETE FROM lxmf_conversation_read_state" in q for q in calls)
    assert any("DELETE FROM lxmf_conversation_summaries" in q for q in calls)
    assert any("DELETE FROM notification_viewed_state" in q for q in calls)
    assert any("DELETE FROM lxmf_conversation_pins" in q for q in calls)
    assert any("DELETE FROM lxmf_conversation_folders" in q for q in calls)


def test_get_conversation_messages(message_dao, mock_provider):
    mock_provider.fetchall.return_value = []
    message_dao.get_conversation_messages(
        "peer1",
        limit=10,
        offset=5,
        include_fields=True,
    )
    mock_provider.fetchall.assert_called_with(
        "SELECT * FROM lxmf_messages WHERE peer_hash = ? ORDER BY timestamp DESC, id DESC LIMIT ? OFFSET ?",
        ("peer1", 10, 5),
    )


def test_set_lxmf_message_path_at_send_if_unset(message_dao, mock_provider):
    message_dao.set_lxmf_message_path_at_send_if_unset("deadbeef", 2, "UDP Interface")
    args, _ = mock_provider.execute.call_args
    query, params = args
    assert "path_hops_at_send" in query
    assert "path_hops_at_send IS NULL" in query
    assert params[0] == 2
    assert params[1] == "UDP Interface"
    assert params[3] == "deadbeef"


def test_upsert_empty_content_does_not_clobber_stored_body(real_db):
    msg_hash = "a" * 32
    _insert_message(real_db, msg_hash, is_incoming=1, state="delivered")
    real_db.messages.upsert_lxmf_message(
        {
            "hash": msg_hash,
            "source_hash": "b" * 32,
            "destination_hash": "b" * 32,
            "peer_hash": "b" * 32,
            "state": "failed",
            "progress": 0.0,
            "is_incoming": 1,
            "method": "direct",
            "delivery_attempts": 3,
            "next_delivery_attempt_at": None,
            "title": "",
            "content": "",
            "fields": "{}",
            "timestamp": time.time(),
            "rssi": None,
            "snr": None,
            "quality": None,
            "is_spam": 0,
            "reply_to_hash": None,
            "attachments_stripped": 0,
        },
    )
    row = real_db.messages.get_lxmf_message_by_hash(msg_hash)
    assert row["content"] == "c"
    assert row["title"] == "t"
    assert row["state"] == "failed"
    assert row["delivery_attempts"] == 3


def test_upsert_nonempty_content_still_replaces(real_db):
    msg_hash = "c" * 32
    _insert_message(real_db, msg_hash, is_incoming=1, state="delivered")
    real_db.messages.upsert_lxmf_message(
        {
            "hash": msg_hash,
            "source_hash": "b" * 32,
            "destination_hash": "b" * 32,
            "peer_hash": "b" * 32,
            "state": "delivered",
            "progress": 1.0,
            "is_incoming": 1,
            "method": "direct",
            "delivery_attempts": 1,
            "next_delivery_attempt_at": None,
            "title": "new-title",
            "content": "new-body",
            "fields": '{"k":1}',
            "timestamp": time.time(),
            "rssi": None,
            "snr": None,
            "quality": None,
            "is_spam": 0,
            "reply_to_hash": None,
            "attachments_stripped": 0,
        },
    )
    row = real_db.messages.get_lxmf_message_by_hash(msg_hash)
    assert row["content"] == "new-body"
    assert row["title"] == "new-title"


def test_upsert_inbound_collision_keeps_outbound_state(real_db):
    # An inbound copy of a same-hash outbound message arrives as a fresh
    # object in the generating state. It must not regress a delivered row or
    # reset its delivery tracking fields.
    db = real_db
    db.messages.upsert_lxmf_message(
        {
            "hash": "a" * 32,
            "source_hash": "b" * 32,
            "destination_hash": "b" * 32,
            "peer_hash": "b" * 32,
            "state": "delivered",
            "progress": 1.0,
            "is_incoming": 0,
            "method": "opportunistic",
            "delivery_attempts": 2,
            "next_delivery_attempt_at": "2026-01-01T00:00:00",
            "title": "t",
            "content": "c",
            "fields": None,
            "timestamp": time.time(),
            "rssi": None,
            "snr": None,
            "quality": None,
            "is_spam": 0,
            "reply_to_hash": None,
            "attachments_stripped": 0,
        },
    )
    db.messages.upsert_lxmf_message(
        {
            "hash": "a" * 32,
            "source_hash": "e" * 32,
            "destination_hash": "f" * 32,
            "peer_hash": "e" * 32,
            "state": "generating",
            "progress": 0.0,
            "is_incoming": 1,
            "method": "direct",
            "delivery_attempts": 0,
            "next_delivery_attempt_at": None,
            "title": "t",
            "content": "c",
            "fields": None,
            "timestamp": time.time(),
            "rssi": None,
            "snr": None,
            "quality": None,
            "is_spam": 0,
            "reply_to_hash": None,
            "attachments_stripped": 0,
        },
    )
    row = db.messages.get_lxmf_message_by_hash("a" * 32)
    assert row["is_incoming"] == 0
    assert row["state"] == "delivered"
    assert row["progress"] == 1.0
    assert row["method"] == "opportunistic"
    assert row["delivery_attempts"] == 2


def test_upsert_keeps_terminal_state_against_progress_state(real_db):
    # A stale outbound upsert carrying an in-flight state must not demote a
    # row that already reached a terminal state.
    db = real_db
    db.messages.upsert_lxmf_message(
        {
            "hash": "a" * 32,
            "source_hash": "b" * 32,
            "destination_hash": "b" * 32,
            "peer_hash": "b" * 32,
            "state": "delivered",
            "progress": 1.0,
            "is_incoming": 0,
            "method": "direct",
            "delivery_attempts": 1,
            "next_delivery_attempt_at": None,
            "title": "t",
            "content": "c",
            "fields": None,
            "timestamp": time.time(),
            "rssi": None,
            "snr": None,
            "quality": None,
            "is_spam": 0,
            "reply_to_hash": None,
            "attachments_stripped": 0,
        },
    )
    db.messages.upsert_lxmf_message(
        {
            "hash": "a" * 32,
            "source_hash": "b" * 32,
            "destination_hash": "b" * 32,
            "peer_hash": "b" * 32,
            "state": "sent",
            "progress": 0.5,
            "is_incoming": 0,
            "method": "direct",
            "delivery_attempts": 1,
            "next_delivery_attempt_at": None,
            "title": "t",
            "content": "c",
            "fields": None,
            "timestamp": time.time(),
            "rssi": None,
            "snr": None,
            "quality": None,
            "is_spam": 0,
            "reply_to_hash": None,
            "attachments_stripped": 0,
        },
    )
    row = db.messages.get_lxmf_message_by_hash("a" * 32)
    assert row["state"] == "delivered"


def test_is_conversation_unread_tolerates_malformed_last_read_at(real_db):
    peer = "e" * 32
    real_db.messages.upsert_lxmf_message(
        {
            "hash": "f" * 32,
            "source_hash": peer,
            "destination_hash": peer,
            "peer_hash": peer,
            "state": "delivered",
            "progress": 1.0,
            "is_incoming": 1,
            "method": "direct",
            "delivery_attempts": 0,
            "next_delivery_attempt_at": None,
            "title": "t",
            "content": "c",
            "fields": None,
            "timestamp": time.time(),
            "rssi": None,
            "snr": None,
            "quality": None,
            "is_spam": 0,
            "reply_to_hash": None,
            "attachments_stripped": 0,
        },
    )
    real_db.messages.import_conversation_read_state(
        [{"destination_hash": peer, "last_read_at": "not-a-date"}],
    )
    assert real_db.messages.is_conversation_unread(peer) is True


def test_failed_message_count_and_list_are_peer_scoped(real_db):
    peer = "b" * 32
    other = "c" * 32
    _insert_message(real_db, "1" * 32, is_incoming=0, state="failed")
    _insert_message(real_db, "2" * 32, is_incoming=0, state="failed")
    _insert_message(real_db, "3" * 32, is_incoming=0, state="delivered")
    real_db.messages.upsert_lxmf_message(
        {
            "hash": "4" * 32,
            "source_hash": other,
            "destination_hash": other,
            "peer_hash": other,
            "state": "failed",
            "progress": 0.0,
            "is_incoming": 0,
            "method": "direct",
            "delivery_attempts": 0,
            "next_delivery_attempt_at": None,
            "title": "t",
            "content": "c",
            "fields": None,
            "timestamp": time.time(),
            "rssi": None,
            "snr": None,
            "quality": None,
            "is_spam": 0,
            "reply_to_hash": None,
            "attachments_stripped": 0,
        },
    )

    assert real_db.messages.get_failed_messages_count(peer) == 2
    failed = real_db.messages.get_failed_messages_for_destination(peer)
    assert [row["hash"] for row in failed] == ["1" * 32, "2" * 32]
    assert real_db.messages.get_failed_messages_count(other) == 1
