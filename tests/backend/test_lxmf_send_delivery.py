# SPDX-License-Identifier: 0BSD
"""References for LXMF outbound send, delivery proofs, and auto-resend cascades.

Guarantee: missing RNS delivery proofs leave opportunistic/direct messages in
SENT (not DELIVERED). Progress polling must not treat that as terminal. Auto
resend only claims failed rows and emits a new hash. Same-content guards do not
treat a failed-only lineage as recent success.

These tests document the no-receipt double-send cascade:
LXMF retries the same hash until MAX_DELIVERY_ATTEMPTS, then MeshChat may
auto-resend a new hash when a peer announces or a path/ping succeeds.
"""

from __future__ import annotations

import asyncio
import subprocess
import sys
import textwrap
import threading
import time
import types
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import LXMF
import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from meshchatx.meshchat import ReticulumMeshChat
from meshchatx.src.backend import auto_resend_guard as guard
from meshchatx.src.backend.database import Database
from meshchatx.src.backend.database.provider import DatabaseProvider
from meshchatx.src.backend.database.schema import DatabaseSchema
from meshchatx.src.backend.lxmf_utils import is_lxmf_outbound_progress_terminal


def _msg(**attrs):
    defaults = {
        "state": LXMF.LXMessage.OUTBOUND,
        "method": LXMF.LXMessage.DIRECT,
        "try_propagation_on_fail": False,
    }
    defaults.update(attrs)
    return SimpleNamespace(**defaults)


@pytest.fixture
def db(tmp_path):
    path = str(tmp_path / "send_delivery_expected.db")
    provider = DatabaseProvider(path)
    DatabaseSchema(provider).initialize()
    database = Database(path)
    yield database
    database.close_all()
    provider.close_all()


def _insert_row(
    db,
    *,
    msg_hash,
    peer,
    content,
    state,
    fields="{}",
    delivery_attempts=0,
    ts=None,
    next_at=None,
):
    now = ts if ts is not None else time.time()
    db.messages.upsert_lxmf_message(
        {
            "hash": msg_hash,
            "source_hash": peer,
            "destination_hash": peer,
            "peer_hash": peer,
            "state": state,
            "progress": 1 if state == "delivered" else 0,
            "is_incoming": 0,
            "method": "opportunistic",
            "delivery_attempts": delivery_attempts,
            "next_delivery_attempt_at": next_at,
            "title": "",
            "content": content,
            "fields": fields,
            "rssi": None,
            "snr": None,
            "quality": None,
            "is_spam": 0,
            "reply_to_hash": None,
            "attachments_stripped": 0,
            "timestamp": now,
        },
    )


def _bind_resend_app(db):
    app = MagicMock()
    app._auto_resend_coordinator = guard.AutoResendCoordinator()
    app._auto_resend_warned_at = {}
    app.websocket_broadcast = AsyncMock()
    app.send_message = AsyncMock()
    app.resend_failed_messages_for_destination = types.MethodType(
        ReticulumMeshChat.resend_failed_messages_for_destination,
        app,
    )
    ctx = MagicMock()
    ctx.identity.hash.hex.return_value = "aa" * 16
    ctx.database = db
    ctx.config.allow_auto_resending_failed_messages_with_attachments.get.return_value = True
    return app, ctx


def test_lxmf_sent_is_not_delivered_without_proof():
    """Independent LXMF contract: SENT != DELIVERED. Proofs flip to DELIVERED."""
    assert LXMF.LXMessage.SENT != LXMF.LXMessage.DELIVERED
    assert LXMF.LXMRouter.MAX_DELIVERY_ATTEMPTS >= 1
    assert LXMF.LXMRouter.DELIVERY_RETRY_WAIT > 0


@pytest.mark.parametrize(
    ("state", "method", "try_prop", "expected"),
    [
        (LXMF.LXMessage.SENT, LXMF.LXMessage.OPPORTUNISTIC, False, False),
        (LXMF.LXMessage.SENT, LXMF.LXMessage.DIRECT, False, False),
        (LXMF.LXMessage.OUTBOUND, LXMF.LXMessage.DIRECT, False, False),
        (LXMF.LXMessage.SENDING, LXMF.LXMessage.DIRECT, False, False),
        (LXMF.LXMessage.SENT, LXMF.LXMessage.PROPAGATED, False, True),
        (LXMF.LXMessage.DELIVERED, LXMF.LXMessage.OPPORTUNISTIC, False, True),
        (LXMF.LXMessage.DELIVERED, LXMF.LXMessage.PROPAGATED, False, True),
        (LXMF.LXMessage.FAILED, LXMF.LXMessage.DIRECT, False, True),
        (LXMF.LXMessage.FAILED, LXMF.LXMessage.DIRECT, True, False),
        (LXMF.LXMessage.CANCELLED, LXMF.LXMessage.DIRECT, False, True),
        (LXMF.LXMessage.REJECTED, LXMF.LXMessage.DIRECT, False, True),
    ],
)
def test_progress_terminal_matrix(state, method, try_prop, expected):
    msg = _msg(state=state, method=method, try_propagation_on_fail=try_prop)
    assert is_lxmf_outbound_progress_terminal(msg) is expected


@given(
    method=st.sampled_from(
        [
            LXMF.LXMessage.OPPORTUNISTIC,
            LXMF.LXMessage.DIRECT,
            LXMF.LXMessage.PAPER,
        ],
    ),
)
@settings(max_examples=24, deadline=None)
def test_sent_without_propagated_never_terminal(method):
    """No-receipt peers leave opportunistic/direct at SENT. Must keep polling."""
    assert not is_lxmf_outbound_progress_terminal(
        _msg(state=LXMF.LXMessage.SENT, method=method),
    )


@pytest.mark.asyncio
async def test_progress_loop_keeps_polling_opportunistic_sent(db):
    app = ReticulumMeshChat.__new__(ReticulumMeshChat)
    app.current_context = MagicMock()
    app.current_context.database = db
    app.reticulum = None
    app.websocket_broadcast = AsyncMock()
    app._maybe_store_path_at_send_for_lxmf = MagicMock()
    app._merge_stored_path_fields_from_db = MagicMock()

    peer = "b" * 32
    msg_hash = "c" * 32
    _insert_row(db, msg_hash=msg_hash, peer=peer, content="hi", state="outbound")

    mock_msg = MagicMock()
    mock_msg.hash = bytes.fromhex(msg_hash)
    mock_msg.progress = 0.0
    mock_msg.delivery_attempts = 1
    mock_msg.state = LXMF.LXMessage.SENT
    mock_msg.method = LXMF.LXMessage.OPPORTUNISTIC
    mock_msg.try_propagation_on_fail = False
    mock_msg.next_delivery_attempt = None
    # Avoid MagicMock auto-attrs leaking into SQLite binds.
    type(mock_msg).rssi = property(lambda self: None)
    type(mock_msg).snr = property(lambda self: None)
    type(mock_msg).q = property(lambda self: None)

    sleeps = 0

    async def count_sleep(_duration):
        nonlocal sleeps
        sleeps += 1
        if sleeps >= 2:
            mock_msg.state = LXMF.LXMessage.FAILED

    with (
        patch(
            "meshchatx.meshchat.convert_lxmf_message_to_dict",
            return_value={"hash": msg_hash, "state": "sent"},
        ),
        patch("asyncio.sleep", side_effect=count_sleep),
    ):
        await ReticulumMeshChat.handle_lxmf_message_progress(
            app,
            mock_msg,
            context=app.current_context,
        )

    assert sleeps >= 2
    row = db.provider.fetchone(
        "SELECT state FROM lxmf_messages WHERE hash = ?",
        (msg_hash,),
    )
    assert row["state"] == "failed"


def test_claim_refuses_non_failed_states(db):
    peer = "d" * 32
    now = time.time()
    for state, msg_hash in (
        ("sent", "1" * 32),
        ("outbound", "2" * 32),
        ("delivered", "3" * 32),
        ("sending", "4" * 32),
    ):
        _insert_row(
            db,
            msg_hash=msg_hash,
            peer=peer,
            content="body",
            state=state,
            delivery_attempts=3,
        )
        assert not db.messages.try_claim_failed_message_for_auto_resend(
            msg_hash,
            cooldown_until=now + 120,
            now=now,
        )


def test_failed_only_lineage_does_not_count_as_recent_success(db):
    """After no-proof FAILED, only the failed row remains. Auto-resend may fire."""
    peer = "e" * 32
    now = time.time()
    _insert_row(
        db,
        msg_hash="5" * 32,
        peer=peer,
        content="same body",
        state="failed",
        delivery_attempts=LXMF.LXMRouter.MAX_DELIVERY_ATTEMPTS,
        ts=now - 10,
    )
    assert not db.messages.has_recent_outbound_with_content(
        peer,
        "same body",
        within_seconds=300,
        now=now,
    )


def test_in_flight_sent_blocks_same_content_resend(db):
    """While LXMF still holds SENT (retrying proofs), do not treat as free to resend."""
    peer = "f" * 32
    now = time.time()
    _insert_row(
        db,
        msg_hash="6" * 32,
        peer=peer,
        content="in flight",
        state="sent",
        delivery_attempts=2,
        ts=now - 5,
    )
    assert db.messages.has_recent_outbound_with_content(
        peer,
        "in flight",
        within_seconds=300,
        now=now,
    )


@pytest.mark.asyncio
async def test_auto_resend_skips_sent_rows_and_only_claims_failed(db):
    peer = "7" * 32
    _insert_row(db, msg_hash="8" * 32, peer=peer, content="alive", state="sent")
    _insert_row(db, msg_hash="9" * 32, peer=peer, content="dead", state="failed")
    app, ctx = _bind_resend_app(db)

    new_hash = bytes.fromhex("a" * 32)

    async def send_ok(*args, **kwargs):
        m = MagicMock()
        m.hash = new_hash
        _insert_row(
            db,
            msg_hash=new_hash.hex(),
            peer=peer,
            content="dead",
            state="outbound",
        )
        return m

    app.send_message.side_effect = send_ok
    await app.resend_failed_messages_for_destination(peer, context=ctx)
    assert app.send_message.await_count == 1
    assert (
        db.provider.fetchone(
            "SELECT state FROM lxmf_messages WHERE hash = ?",
            ("8" * 32,),
        )["state"]
        == "sent"
    )
    assert (
        db.provider.fetchone(
            "SELECT 1 FROM lxmf_messages WHERE hash = ?",
            ("9" * 32,),
        )
        is None
    )


@pytest.mark.asyncio
async def test_auto_resend_emits_new_hash_not_same_hash(db):
    peer = "b" * 32
    old_hash = "c" * 32
    new_hash = bytes.fromhex("d" * 32)
    _insert_row(db, msg_hash=old_hash, peer=peer, content="retry", state="failed")
    app, ctx = _bind_resend_app(db)

    async def send_ok(*args, **kwargs):
        m = MagicMock()
        m.hash = new_hash
        _insert_row(
            db,
            msg_hash=new_hash.hex(),
            peer=peer,
            content="retry",
            state="outbound",
        )
        return m

    app.send_message.side_effect = send_ok
    await app.resend_failed_messages_for_destination(peer, context=ctx)
    assert new_hash.hex() != old_hash
    assert app.send_message.await_count == 1
    assert (
        guard.read_auto_resend_count(
            db.provider.fetchone(
                "SELECT fields FROM lxmf_messages WHERE hash = ?",
                (new_hash.hex(),),
            )["fields"],
        )
        == 1
    )


@pytest.mark.asyncio
async def test_auto_resend_same_hash_keeps_row(db):
    """An identical resend upserts in place; the row must not be deleted.

    When title and timestamp carry over, a payload that rebuilds the same
    way hashes identically to the failed original and the upsert replaces
    it. Deleting by hash afterwards would kill the live outbound row.
    """
    peer = "a" * 32
    same_hash = bytes.fromhex("f" * 32)
    _insert_row(
        db, msg_hash=same_hash.hex(), peer=peer, content="retry", state="failed"
    )
    app, ctx = _bind_resend_app(db)

    async def send_ok(*args, **kwargs):
        m = MagicMock()
        m.hash = same_hash
        _insert_row(
            db,
            msg_hash=same_hash.hex(),
            peer=peer,
            content="retry",
            state="outbound",
        )
        return m

    app.send_message.side_effect = send_ok
    # The same-hash branch replaces the row via db_upsert_lxmf_message:
    # model it with a fresh insert of the reopened outbound row.
    app.db_upsert_lxmf_message.side_effect = lambda *a, **kw: _insert_row(
        db,
        msg_hash=same_hash.hex(),
        peer=peer,
        content="retry",
        state="outbound",
    )
    await app.resend_failed_messages_for_destination(peer, context=ctx)
    row = db.provider.fetchone(
        "SELECT state, fields FROM lxmf_messages WHERE hash = ?",
        (same_hash.hex(),),
    )
    assert row is not None
    assert row["state"] == "outbound"
    assert guard.read_auto_resend_count(row["fields"]) == 1


@pytest.mark.asyncio
async def test_auto_resend_passes_title_and_timestamp(db):
    """Resend forwards the original title and timestamp for hash-stable retries."""
    peer = "c" * 32
    old_ts = time.time() - 3600
    _insert_row(
        db, msg_hash="d" * 32, peer=peer, content="retry", state="failed", ts=old_ts
    )
    db.provider.execute(
        "UPDATE lxmf_messages SET title = ? WHERE hash = ?",
        ("hello", "d" * 32),
    )
    app, ctx = _bind_resend_app(db)
    m = MagicMock()
    m.hash = bytes.fromhex("e" * 32)
    app.send_message.return_value = m

    await app.resend_failed_messages_for_destination(peer, context=ctx)
    kwargs = app.send_message.call_args.kwargs
    assert kwargs["title"] == "hello"
    assert kwargs["timestamp"] == old_ts


def test_lxmf_pack_preserves_pinned_timestamp_hash():
    """Contract the resend relies on: pinned timestamp means identical hash.

    Runs in a subprocess: a live Reticulum instance fills the process-wide
    Transport tables and would break every later RNS test in the same worker.
    """
    script = textwrap.dedent(
        """
        import os, tempfile
        import RNS, LXMF

        tmpdir = tempfile.mkdtemp(prefix="meshchat_pack_test_")
        with open(os.path.join(tmpdir, "config"), "w") as f:
            f.write(
                "[reticulum]\\n"
                "  enable_transport = No\\n"
                "  share_instance = No\\n"
                "  panic_on_interface_error = No\\n"
                "\\n"
                "[interfaces]\\n"
            )
        # Live tests skip PoW stamps on announce/path requests (RNS 1.6.1 enables
        # them by default. 1.6.0 had them off and CI runners are slow).
        RNS.Transport.STAMP_DESTINATIONS = False
        RNS.Transport.STAMP_PRS = False
        RNS.Transport.STAMPS_ENFORCED = False
        RNS.Transport.LR_STAMPS_ENFORCED = False
        RNS.Reticulum(configdir=tmpdir, loglevel=RNS.LOG_NONE)
        identity = RNS.Identity()
        dest = RNS.Destination(
            identity, RNS.Destination.OUT, RNS.Destination.SINGLE, "lxmf", "delivery"
        )
        source = RNS.Destination(
            identity, RNS.Destination.IN, RNS.Destination.SINGLE, "lxmf", "delivery"
        )
        ts = 1700000000.5
        first = LXMF.LXMessage(dest, source, "body", title="t")
        first.timestamp = ts
        first.pack()
        second = LXMF.LXMessage(dest, source, "body", title="t")
        second.timestamp = ts
        second.pack()
        fresh = LXMF.LXMessage(dest, source, "body", title="t")
        fresh.pack()
        assert first.hash == second.hash, "pinned timestamp must keep the hash"
        assert fresh.hash != first.hash, "fresh timestamp must change the hash"
        print("PACK_HASH_OK")
        """
    )
    result = subprocess.run(
        [sys.executable, "-c", script],
        capture_output=True,
        text=True,
        timeout=120,
        check=False,
    )
    assert result.returncode == 0, (
        f"pack hash check failed:\n{result.stderr}\n{result.stdout}"
    )
    assert "PACK_HASH_OK" in result.stdout


@pytest.mark.asyncio
async def test_propagation_fallback_clears_packed_and_requeues_same_object():
    app = ReticulumMeshChat.__new__(ReticulumMeshChat)
    ctx = MagicMock()
    ctx.forwarding_manager = None
    ctx.message_router = MagicMock()
    app.current_context = ctx

    original_id = object()
    lxmf_message = MagicMock()
    lxmf_message.__id = original_id
    lxmf_message.packed = b"stale-packet"
    lxmf_message.delivery_attempts = 5
    lxmf_message.next_delivery_attempt = time.time() + 10
    lxmf_message.source_hash = bytes.fromhex("11" * 16)
    lxmf_message.message_id = b"mid" * 5 + b"xx"

    ReticulumMeshChat.send_failed_message_via_propagation_node(
        app,
        lxmf_message,
        context=ctx,
    )

    assert lxmf_message.packed is None
    assert lxmf_message.delivery_attempts == 0
    assert lxmf_message.desired_method == LXMF.LXMessage.PROPAGATED
    assert lxmf_message.try_propagation_on_fail is False
    assert not hasattr(lxmf_message, "next_delivery_attempt")
    ctx.message_router.handle_outbound.assert_called_once_with(lxmf_message)


def test_propagation_fallback_does_not_wait_on_the_outbound_lock():
    app = ReticulumMeshChat.__new__(ReticulumMeshChat)
    ctx = MagicMock()
    ctx.running = True
    ctx.forwarding_manager = None
    lock = threading.Lock()
    router = MagicMock()
    router.outbound_processing_lock = lock
    router.get_outbound_propagation_node.return_value = b"\x33" * 16
    entered = threading.Event()

    def handle_outbound(_message):
        entered.set()
        while lock.locked():
            time.sleep(0.01)

    router.handle_outbound.side_effect = handle_outbound
    ctx.message_router = router
    app.current_context = ctx

    lxmf_message = MagicMock()
    lxmf_message.packed = b"stale"
    lxmf_message.delivery_attempts = 2
    lxmf_message.source_hash = bytes.fromhex("11" * 16)

    def call_while_holding_lock():
        lock.acquire()
        try:
            ReticulumMeshChat.send_failed_message_via_propagation_node(
                app,
                lxmf_message,
                context=ctx,
            )
        finally:
            lock.release()

    worker = threading.Thread(target=call_while_holding_lock, daemon=True)
    worker.start()
    worker.join(1.0)
    assert not worker.is_alive()
    assert entered.wait(1.0)
    assert lxmf_message.desired_method == LXMF.LXMessage.PROPAGATED
    assert lxmf_message.try_propagation_on_fail is False


@pytest.mark.asyncio
async def test_concurrent_resend_claims_send_once(db):
    peer = "e" * 32
    old_hash = "f" * 32
    _insert_row(db, msg_hash=old_hash, peer=peer, content="race", state="failed")
    app, ctx = _bind_resend_app(db)

    async def slow_send(*args, **kwargs):
        await asyncio.sleep(0.05)
        m = MagicMock()
        m.hash = bytes.fromhex("1" * 32)
        _insert_row(
            db,
            msg_hash=m.hash.hex(),
            peer=peer,
            content="race",
            state="outbound",
        )
        return m

    app.send_message.side_effect = slow_send
    await asyncio.gather(
        app.resend_failed_messages_for_destination(peer, context=ctx),
        app.resend_failed_messages_for_destination(peer, context=ctx),
        app.resend_failed_messages_for_destination(peer, context=ctx),
    )
    assert app.send_message.await_count == 1


def test_no_receipt_cascade_contract_documented():
    """Closed contract for peers that never return delivery proofs."""
    from pathlib import Path

    # 1) Proof required for DELIVERED
    assert LXMF.LXMessage.SENT != LXMF.LXMessage.DELIVERED
    # 2) Library retries same outbound object
    assert LXMF.LXMRouter.MAX_DELIVERY_ATTEMPTS == 5
    # 3) Progress must keep polling SENT opportunistic
    assert not is_lxmf_outbound_progress_terminal(
        _msg(
            state=LXMF.LXMessage.SENT,
            method=LXMF.LXMessage.OPPORTUNISTIC,
        ),
    )
    # 4) Only FAILED is auto-resend eligible (claim SQL requires state=failed)
    messages_src = (
        Path(__file__).resolve().parents[2]
        / "meshchatx"
        / "src"
        / "backend"
        / "database"
        / "messages.py"
    ).read_text(encoding="utf-8")
    assert "state = 'failed'" in messages_src
    assert "try_claim_failed_message_for_auto_resend" in messages_src
    # 5) Auto-resend budget caps replacement floods
    assert guard.MAX_AUTO_RESEND_ATTEMPTS == 3
    assert guard.AUTO_RESEND_COOLDOWN_SECONDS == 120
    assert guard.RECENT_SAME_CONTENT_SECONDS == 300


def test_lxmf_send_delivery_proved():
    pairs = 0
    for state, method, expected in (
        (LXMF.LXMessage.SENT, LXMF.LXMessage.OPPORTUNISTIC, False),
        (LXMF.LXMessage.SENT, LXMF.LXMessage.DIRECT, False),
        (LXMF.LXMessage.SENT, LXMF.LXMessage.PROPAGATED, True),
        (LXMF.LXMessage.DELIVERED, LXMF.LXMessage.DIRECT, True),
        (LXMF.LXMessage.FAILED, LXMF.LXMessage.DIRECT, True),
        (LXMF.LXMessage.CANCELLED, LXMF.LXMessage.DIRECT, True),
    ):
        assert (
            is_lxmf_outbound_progress_terminal(_msg(state=state, method=method))
            is expected
        )
        pairs += 1
    assert pairs == 6
    print("LXMF_SEND_DELIVERY_ORACLE_PROVED")
