# SPDX-License-Identifier: 0BSD

"""Tests for Ctrl+C-safe SQLite shutdown."""

from __future__ import annotations

import asyncio
import contextlib
import signal
import sqlite3
import subprocess
import sys
import threading
from concurrent.futures import Future
from pathlib import Path
from unittest.mock import MagicMock

import pytest
from aiohttp.web_runner import GracefulExit

from meshchatx.src.backend.database import Database
from meshchatx.src.backend.database.provider import DatabaseProvider
from meshchatx.src.backend.lifecycle import signal_shutdown as ss


@pytest.fixture(autouse=True)
def _reset_signal_shutdown_state(monkeypatch):
    import faulthandler

    import meshchatx.src.backend.lifecycle.shutdown_progress as shutdown_progress

    # The real handler arms a faulthandler hard-exit timer that nothing in the
    # test disarms. It would fire twelve seconds later and kill the xdist
    # worker in the middle of an unrelated test. Record the arming instead,
    # and cancel any stray C-level timer as a second line of defense.
    armed = []

    def fake_arm_watchdog(seconds, **kwargs):
        armed.append(seconds)
        return lambda: None

    monkeypatch.setattr(shutdown_progress, "arm_watchdog", fake_arm_watchdog)
    ss.reset_shutdown_state_for_tests()
    DatabaseProvider._instance = None
    yield
    with contextlib.suppress(Exception):
        faulthandler.cancel_dump_traceback_later()
    ss.reset_shutdown_state_for_tests()
    if DatabaseProvider._instance is not None:
        DatabaseProvider._instance.close_all()
        DatabaseProvider._instance = None


@pytest.mark.asyncio
async def test_shutdown_stops_identity_work_before_database_flush(monkeypatch):
    from meshchatx.src.backend import meshchat_http_lifecycle as lifecycle
    from meshchatx.src.backend.identity_context import IdentityContext
    from meshchatx.src.backend.lifecycle import shutdown_progress

    app = lifecycle.ReticulumMeshChatHttpLifecycleMixin()
    ctx = MagicMock()
    periodic = Future()
    ctx._deferred_setup_lock = threading.Lock()
    ctx._periodic_futures = [periodic]
    ctx.stop_periodic_tasks.side_effect = lambda: IdentityContext.stop_periodic_tasks(
        ctx
    )
    app.running = ctx.running = True
    app.contexts = {"identity": ctx}
    app.current_context = ctx
    app.websocket_clients = []
    app._mem_diag = None
    app.update_manager = MagicMock()
    telemetry = asyncio.create_task(asyncio.sleep(60))
    propagation = asyncio.create_task(asyncio.sleep(60))
    app._telemetry_request_tasks = {telemetry}
    app._propagation_node_request_tasks = {propagation}
    observed = []

    async def run_step(progress, name, fn, **kwargs):
        if name == "databases":
            observed.append(
                (
                    app.running,
                    ctx.running,
                    periodic.cancelled(),
                    telemetry.cancelled(),
                    propagation.cancelled(),
                )
            )

    monkeypatch.setattr(shutdown_progress, "run_step", run_step)
    monkeypatch.setattr(shutdown_progress, "get_progress", MagicMock())
    await app.shutdown(None)
    assert observed == [(False, False, True, True, True)]
    app.update_manager.stop.assert_called_once()
    ctx.teardown.assert_called_once()


def test_durable_shutdown_checkpoints_wal_and_leaves_healthy_db(tmp_path: Path):
    db_path = tmp_path / "database.db"
    db = Database(str(db_path))
    db.initialize()
    db.execute_sql("CREATE TABLE IF NOT EXISTS t (id INTEGER PRIMARY KEY, v TEXT)")
    db.execute_sql("INSERT INTO t (v) VALUES (?)", ("hello",))
    db.provider.commit()

    db.durable_shutdown()

    assert db_path.is_file()
    wal = Path(f"{db_path}-wal")
    # Truncate checkpoint should clear or empty the WAL when quiet.
    if wal.exists():
        assert wal.stat().st_size == 0

    conn = sqlite3.connect(str(db_path))
    try:
        assert conn.execute("PRAGMA quick_check").fetchone()[0] == "ok"
        assert conn.execute("SELECT v FROM t").fetchone()[0] == "hello"
    finally:
        conn.close()


def test_signal_handler_flushes_registered_app_then_raises_graceful_exit(
    tmp_path: Path,
):
    db_path = tmp_path / "database.db"
    db = Database(str(db_path))
    db.initialize()
    db.execute_sql("CREATE TABLE IF NOT EXISTS t (id INTEGER PRIMARY KEY, v TEXT)")
    db.execute_sql("INSERT INTO t (v) VALUES (?)", ("sigint",))
    db.provider.commit()

    ctx = MagicMock()
    ctx.database = db
    app = MagicMock()
    app.contexts = {"abc": ctx}
    app.current_context = ctx
    ss.register_shutdown_app(app)

    with pytest.raises(GracefulExit):
        ss.meshchat_signal_handler(signal.SIGINT, None)

    conn = sqlite3.connect(str(db_path))
    try:
        assert conn.execute("PRAGMA quick_check").fetchone()[0] == "ok"
        assert conn.execute("SELECT v FROM t").fetchone()[0] == "sigint"
    finally:
        conn.close()


def test_install_meshchat_signal_handlers_registers_sigint_sigterm():
    seen = {}

    def fake_signal(signum, handler):
        seen[signum] = handler

    assert (
        ss.install_meshchat_signal_handlers(force=True, signal_fn=fake_signal) is True
    )
    assert seen[signal.SIGINT] is ss.meshchat_signal_handler
    assert seen[signal.SIGTERM] is ss.meshchat_signal_handler
    if hasattr(signal, "SIGPIPE"):
        assert seen[signal.SIGPIPE] is signal.SIG_IGN


def test_ignore_sigpipe_sets_sig_ign_when_available():
    seen = {}

    def fake_signal(signum, handler):
        seen[signum] = handler

    if not hasattr(signal, "SIGPIPE"):
        assert ss.ignore_sigpipe(signal_fn=fake_signal) is False
        assert seen == {}
        return

    assert ss.ignore_sigpipe(signal_fn=fake_signal) is True
    assert seen[signal.SIGPIPE] is signal.SIG_IGN


def test_ignore_sigpipe_returns_false_off_main_thread_valueerror():
    def boom(_signum, _handler):
        raise ValueError("signal only works in main thread")

    assert ss.ignore_sigpipe(signal_fn=boom) is False


def test_durable_flush_all_databases_is_idempotent(tmp_path: Path):
    db_path = tmp_path / "database.db"
    db = Database(str(db_path))
    db.initialize()
    ctx = MagicMock()
    ctx.database = db
    app = MagicMock()
    app.contexts = {"abc": ctx}
    app.current_context = ctx

    assert ss.durable_flush_all_databases(app) == 1
    # Second flush after close should not raise.
    assert ss.durable_flush_all_databases(app) >= 0


def test_sigterm_does_not_cancel_aiohttp_shutdown_steps(tmp_path: Path):
    script = tmp_path / "sigterm_app.py"
    out = tmp_path / "out"
    out.mkdir()
    script.write_text(
        """
import asyncio
import json
import sys
from pathlib import Path

from aiohttp import web

from meshchatx.src.backend.lifecycle.signal_shutdown import install_meshchat_signal_handlers

out = Path(sys.argv[1])

async def on_startup(app):
    install_meshchat_signal_handlers(force=True)
    out.joinpath("ready").write_text("ready")

async def on_shutdown(app):
    steps = []
    try:
        for index in range(4):
            await asyncio.sleep(0.03)
            steps.append(index)
            out.joinpath("steps.json").write_text(json.dumps(steps))
    except asyncio.CancelledError:
        out.joinpath("cancelled").write_text("cancelled")
        raise

app = web.Application()
app.on_startup.append(on_startup)
app.on_shutdown.append(on_shutdown)
web.run_app(app, host="127.0.0.1", port=0, print=None)
out.joinpath("exited").write_text("exited")
"""
    )
    proc = subprocess.Popen(
        [sys.executable, str(script), str(out)],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    try:
        for _ in range(50):
            if (out / "ready").exists():
                break
            if proc.poll() is not None:
                break
            import time

            time.sleep(0.1)
        assert (out / "ready").exists()
        proc.send_signal(signal.SIGTERM)
        stdout, stderr = proc.communicate(timeout=10)
    finally:
        if proc.poll() is None:
            proc.kill()
            proc.communicate()

    assert proc.returncode == 0, stderr + stdout
    assert (out / "steps.json").read_text() == "[0, 1, 2, 3]"
    assert (out / "exited").exists()
    assert not (out / "cancelled").exists()
