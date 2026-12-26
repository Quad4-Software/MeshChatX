# SPDX-License-Identifier: 0BSD

"""Thread stub must keep asyncio.to_thread workers alive."""

from __future__ import annotations

import asyncio
import threading

import pytest

from tests.backend.support.thread_control import patch_nonstarting_thread


def test_nonstarting_thread_still_records_and_skips_app_threads():
    started = []

    def _mark():
        started.append(True)

    with patch_nonstarting_thread():
        thread = threading.Thread(target=_mark, name="meshchat-background")
        thread.start()
        thread.join(timeout=1)
        assert started == []
        assert thread.is_alive() is False


@pytest.mark.asyncio
async def test_asyncio_to_thread_runs_under_nonstarting_thread_patch():
    with patch_nonstarting_thread():
        result = await asyncio.wait_for(
            asyncio.to_thread(lambda: "ok"),
            timeout=2,
        )
    assert result == "ok"


def test_event_loop_shutdown_joins_executor_under_thread_patch():
    async def _work():
        return await asyncio.to_thread(lambda: "ok")

    with patch_nonstarting_thread():
        assert asyncio.run(_work()) == "ok"
