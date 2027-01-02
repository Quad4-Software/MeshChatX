# SPDX-License-Identifier: 0BSD

"""Regression tests for the 5.0.2 auth persistence and message ordering fixes."""

from __future__ import annotations

import time
from unittest.mock import MagicMock

import pytest
from aiohttp import web
from aiohttp.test_utils import make_mocked_request

from meshchatx.src.backend.database import Database
from meshchatx.src.backend.database.provider import DatabaseProvider
from meshchatx.src.backend.database.schema import DatabaseSchema
from meshchatx.src.backend.http.middleware import create_auth_middleware
from meshchatx.src.backend.message_handler import MessageHandler

PEER = "b" * 32


@pytest.fixture
def real_db(tmp_path):
    db_path = str(tmp_path / "messages.db")
    provider = DatabaseProvider(db_path)
    DatabaseSchema(provider).initialize()
    database = Database(db_path)
    yield database
    database.close_all()
    provider.close_all()


def _insert_message(db, hash_hex, *, timestamp, peer=PEER, is_incoming=0, content="c"):
    db.messages.upsert_lxmf_message(
        {
            "hash": hash_hex,
            "source_hash": peer if is_incoming else "a" * 32,
            "destination_hash": "a" * 32 if is_incoming else peer,
            "peer_hash": peer,
            "state": "delivered",
            "progress": 1.0,
            "is_incoming": is_incoming,
            "method": "propagated",
            "delivery_attempts": 1,
            "next_delivery_attempt_at": None,
            "title": "",
            "content": content,
            "fields": None,
            "timestamp": timestamp,
            "rssi": None,
            "snr": None,
            "quality": None,
            "is_spam": 0,
            "reply_to_hash": None,
            "attachments_stripped": 0,
        },
    )


def _timestamps(rows):
    return [row["timestamp"] for row in rows]


def test_conversation_messages_return_in_sent_order(real_db):
    # Propagation delivers smallest-first: C(ts=300) arrives first (id=1).
    _insert_message(real_db, "c" * 32, timestamp=300)
    _insert_message(real_db, "b" * 31 + "1", timestamp=200)
    _insert_message(real_db, "a" * 32, timestamp=100)
    _insert_message(real_db, "d" * 32, timestamp=150)

    handler = MessageHandler(real_db)
    rows = handler.get_conversation_messages("local", PEER)
    assert _timestamps(rows) == [300, 200, 150, 100]


def test_conversation_keyset_pagination_scrambled_ids(real_db):
    hashes = ["f" * 32, "e" * 32, "d" * 32, "c" * 32, "b" * 32, "a" * 32]
    timestamps = [300, 200, 150, 100, 50, 25]
    # Insert newest-first so arrival ids invert sent order.
    for hash_hex, ts in zip(hashes, timestamps, strict=True):
        _insert_message(real_db, hash_hex, timestamp=ts)

    handler = MessageHandler(real_db)
    page1 = handler.get_conversation_messages("local", PEER, limit=2)
    assert _timestamps(page1) == [300, 200]

    oldest = page1[-1]
    page2 = handler.get_conversation_messages(
        "local",
        PEER,
        limit=2,
        before_id=oldest["id"],
        before_timestamp=oldest["timestamp"],
    )
    assert _timestamps(page2) == [150, 100]

    oldest2 = page2[-1]
    page3 = handler.get_conversation_messages(
        "local",
        PEER,
        limit=2,
        before_id=oldest2["id"],
        before_timestamp=oldest2["timestamp"],
    )
    assert _timestamps(page3) == [50, 25]

    # Zero drops and zero duplicates across the whole walk.
    seen = [row["hash"] for row in page1 + page2 + page3]
    assert len(seen) == len(set(seen)) == 6


def test_conversation_keyset_tie_breaks_on_id(real_db):
    # Identical timestamps must not drop rows across page boundaries.
    for i in range(4):
        _insert_message(real_db, f"{i:064x}", timestamp=500)

    handler = MessageHandler(real_db)
    page1 = handler.get_conversation_messages("local", PEER, limit=2)
    assert len(page1) == 2
    oldest = page1[-1]
    page2 = handler.get_conversation_messages(
        "local",
        PEER,
        limit=2,
        before_id=oldest["id"],
        before_timestamp=oldest["timestamp"],
    )
    assert len(page2) == 2
    ids = [row["id"] for row in page1 + page2]
    assert len(ids) == len(set(ids)) == 4


def test_summary_keeps_newer_sent_message_as_preview(real_db):
    # Newer-timestamp message arrives first, then propagation sync delivers
    # an older-timestamp message after it. The summary preview must stay on
    # the newer sent message.
    _insert_message(real_db, "n" * 32, timestamp=900, content="newer")
    _insert_message(real_db, "o" * 32, timestamp=100, content="older")

    rows = real_db.messages.get_conversations()
    assert rows, "expected a conversation row"
    row = rows[0]
    assert row["timestamp"] == 900


def test_conversations_sorted_by_sent_timestamp(real_db):
    other = "c" * 32
    # Peer conversation: newest sent ts=900 but arriving first.
    _insert_message(real_db, "n" * 32, timestamp=900)
    # Other peer: sent ts=500, arriving later (higher id).
    _insert_message(real_db, "m" * 32, timestamp=500, peer=other)

    rows = real_db.messages.get_conversations()
    assert len(rows) == 2
    # The ts=900 conversation sorts first even though its latest message
    # has the smaller arrival id.
    assert rows[0]["timestamp"] == 900
    assert rows[1]["timestamp"] == 500


def test_unread_detection_still_uses_arrival_order(real_db):
    # An older-timestamp incoming message arriving after last_read must
    # still mark the conversation unread.
    real_db.messages.mark_conversation_as_read(PEER)
    time.sleep(0.01)
    _insert_message(real_db, "x" * 32, timestamp=100, is_incoming=1)
    assert real_db.messages.is_conversation_unread(PEER) is True


class _FakeConfigValue:
    def __init__(self, value):
        self._value = value

    def get(self):
        return self._value


class _FakeConfig:
    def __init__(self, auth_enabled=False):
        self.auth_enabled = _FakeConfigValue(auth_enabled)


def _make_app(*, auth_initial, config_auth=None):
    from meshchatx.src.backend.meshchat_context_properties import (
        ReticulumMeshChatContextPropertiesMixin,
    )

    app = object.__new__(ReticulumMeshChatContextPropertiesMixin)
    app.auth_enabled_initial = auth_initial
    ctx = MagicMock()
    ctx.config = _FakeConfig(config_auth) if config_auth is not None else None
    app.current_context = ctx
    app._oidc_ready = lambda: False
    return app


def test_auth_enabled_initial_survives_config_default_false():
    app = _make_app(auth_initial=True, config_auth=False)
    assert app.auth_enabled is True


def test_auth_enabled_without_initial_flag():
    app = _make_app(auth_initial=False, config_auth=False)
    assert app.auth_enabled is False
    app_on = _make_app(auth_initial=False, config_auth=True)
    assert app_on.auth_enabled is True


def test_auth_bypass_env_overrides_initial(monkeypatch):
    monkeypatch.setenv("MESHCHAT_AUTH_BYPASS", "1")
    app = _make_app(auth_initial=True, config_auth=False)
    assert app.auth_enabled is False


def _middleware_app(*, auth_initial, config_auth):
    app = _make_app(auth_initial=auth_initial, config_auth=config_auth)
    app.current_context.running = True
    app._startup_stage = "ready"
    app.identity = MagicMock()
    app.identity.hash = b"\x01" * 16
    app._auth_session_epoch_valid = lambda session: True
    return app


@pytest.mark.asyncio
async def test_middleware_blocks_unauthenticated_when_auth_initial_true():
    """--auth with a False DB default must not open the API.

    Before the fix auth_enabled flipped to False once config loaded and
    the middleware passed everything through.
    """
    app = _middleware_app(auth_initial=True, config_auth=False)
    assert app.auth_enabled is True
    middleware = create_auth_middleware(app)

    async def handler(request):
        return web.json_response({"ok": True})

    request = make_mocked_request("GET", "/api/v1/config")
    response = await middleware(request, handler)
    assert response.status == 401


@pytest.mark.asyncio
async def test_middleware_open_when_auth_disabled():
    app = _middleware_app(auth_initial=False, config_auth=False)
    assert app.auth_enabled is False
    middleware = create_auth_middleware(app)

    async def handler(request):
        return web.json_response({"ok": True})

    request = make_mocked_request("GET", "/api/v1/config")
    response = await middleware(request, handler)
    assert response.status == 200


@pytest.mark.asyncio
async def test_middleware_auth_status_reports_enabled():
    app = _middleware_app(auth_initial=True, config_auth=False)
    middleware = create_auth_middleware(app)

    async def handler(request):
        return web.json_response(
            {"auth_enabled": app.auth_enabled, "authenticated": False}
        )

    # /api/v1/auth/status is reachable without authentication by design.
    request = make_mocked_request("GET", "/api/v1/auth/status")
    response = await middleware(request, handler)
    assert response.status == 200
