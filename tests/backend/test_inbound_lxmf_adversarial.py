# SPDX-License-Identifier: 0BSD
"""Malformed-protocol fuzz through the real on_lxmf_delivery boundary.

Every case feeds an LXMF-shaped object through the real delivery handler
against the real test DB and asserts the handler either stores the message
cleanly or drops it without raising or corrupting other rows.
"""

import json
import time
from unittest.mock import MagicMock

import pytest

from meshchatx.src.backend.meshchat_lxmf_send import MAX_INBOUND_LXMF_CONTENT_CHARS
from meshchatx.src.backend.meshchat_utils import MAX_LXMF_FILE_ATTACHMENTS
from tests.backend.lxmf_tools_support import (
    LOCAL_LXMF,
    PEER_SPAMMER,
    make_inbound_lxmf,
    prepare_messaging_app,
    stored_message,
)


def _make(**kw):
    return make_inbound_lxmf(
        source_hash=kw.pop("source_hash", PEER_SPAMMER),
        destination_hash=LOCAL_LXMF,
        **kw,
    )


def _deliver(app, msg):
    """Delivery must not raise. If it does, that is the bug under test."""
    app.on_lxmf_delivery(msg)


def _stored_fields(row):
    raw = row.get("fields") if row is not None else None
    if not raw:
        return {}
    if isinstance(raw, dict):
        return raw
    try:
        parsed = json.loads(raw)
    except (TypeError, ValueError, json.JSONDecodeError):
        return {}
    return parsed if isinstance(parsed, dict) else {}


# -- field/type confusion ----------------------------------------------------


@pytest.mark.parametrize(
    "fields",
    [
        {"not-int-key": "x"},
        {16: {"telemetry": {"lat": float("nan"), "lon": float("inf")}}},
        {16: {"telemetry": {"lat": -1e308 * 10}}},
        {i: {"k": "v"} for i in range(2000)},  # huge field list
        {16: {"list": list(range(5000))}},
        {16: {"deep": {"a": [{"b": "c"}] * 3}}},
    ],
    ids=[
        "str-key",
        "nan-telemetry",
        "inf-telemetry",
        "huge-field-list",
        "big-list-value",
        "nested",
    ],
)
def test_inbound_weird_fields_no_crash(mock_app, fields):
    app = prepare_messaging_app(mock_app)
    msg = _make(fields=fields)
    _deliver(app, msg)
    row = stored_message(app, msg)
    if row is not None:
        assert row.get("hash") == msg.hash.hex()
    control = _make(content="control-after-weird-fields")
    _deliver(app, control)
    stored_control = stored_message(app, control)
    assert stored_control is not None
    assert stored_control.get("content") == "control-after-weird-fields"


def test_inbound_get_fields_raises(mock_app):
    app = prepare_messaging_app(mock_app)
    msg = _make()
    msg.get_fields = MagicMock(side_effect=ValueError("corrupt msgpack"))
    _deliver(app, msg)
    app.handle_forwarding(msg, context=app.current_context)
    row = stored_message(app, msg)
    assert row is not None
    assert row.get("hash") == msg.hash.hex()
    assert not _stored_fields(row).get("file_attachments")
    control = _make(content="control-after-get-fields-raise")
    _deliver(app, control)
    stored_control = stored_message(app, control)
    assert stored_control is not None
    assert stored_control.get("content") == "control-after-get-fields-raise"


def test_inbound_get_fields_returns_non_dict(mock_app):
    app = prepare_messaging_app(mock_app)
    msg = _make()
    msg.get_fields = lambda: "not-a-dict"
    _deliver(app, msg)
    app.handle_forwarding(msg, context=app.current_context)
    row = stored_message(app, msg)
    assert row is not None
    assert row.get("hash") == msg.hash.hex()
    assert not _stored_fields(row).get("file_attachments")
    control = _make(content="control-after-non-dict-fields")
    _deliver(app, control)
    stored_control = stored_message(app, control)
    assert stored_control is not None
    assert stored_control.get("content") == "control-after-non-dict-fields"


def test_inbound_far_future_timestamp(mock_app):
    app = prepare_messaging_app(mock_app)
    msg = _make()
    msg.timestamp = time.time() + 60 * 60 * 24 * 365 * 50
    _deliver(app, msg)
    row = stored_message(app, msg)
    assert row is not None
    assert row.get("hash") == msg.hash.hex()


def test_inbound_far_past_timestamp(mock_app):
    app = prepare_messaging_app(mock_app)
    msg = _make()
    msg.timestamp = 0.0
    _deliver(app, msg)
    row = stored_message(app, msg)
    assert row is not None
    assert row.get("hash") == msg.hash.hex()


def test_inbound_huge_content_bounded(mock_app):
    app = prepare_messaging_app(mock_app)
    huge = b"x" * 5 * 1024 * 1024
    msg = _make(content=huge)
    t0 = time.monotonic()
    _deliver(app, msg)
    assert time.monotonic() - t0 < 30
    row = stored_message(app, msg)
    assert row is not None
    content = row.get("content") or ""
    assert len(content) <= MAX_INBOUND_LXMF_CONTENT_CHARS
    assert len(content) < len(huge)


def test_inbound_huge_attachment_list(mock_app):
    app = prepare_messaging_app(mock_app)
    attachments = [[f"f{i}.bin", b"\x00"] for i in range(5000)]
    msg = _make(fields={LXMF_FIELD_ATTACHMENTS: attachments})
    _deliver(app, msg)
    row = stored_message(app, msg)
    assert row is not None
    files = _stored_fields(row).get("file_attachments") or []
    assert isinstance(files, list)
    assert len(files) == MAX_LXMF_FILE_ATTACHMENTS
    assert files[0]["file_name"] == "f0.bin"
    assert files[-1]["file_name"] == f"f{MAX_LXMF_FILE_ATTACHMENTS - 1}.bin"


def test_inbound_duplicate_hash_twice(mock_app):
    app = prepare_messaging_app(mock_app)
    msg = _make()
    app.on_lxmf_delivery(msg)
    app.on_lxmf_delivery(msg)
    row = stored_message(app, msg)
    assert row is not None
    matches = [
        dict(item)
        for item in app.database.messages.get_conversation_messages(PEER_SPAMMER)
        if dict(item).get("hash") == msg.hash.hex()
    ]
    assert len(matches) == 1


LXMF_FIELD_ATTACHMENTS = 5
