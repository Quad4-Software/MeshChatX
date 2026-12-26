# SPDX-License-Identifier: 0BSD

"""Thread patch helpers for tests."""

import threading
from typing import ClassVar
from unittest.mock import patch


def _is_runtime_thread(thread):
    """Return True for asyncio and executor threads that tests must let run."""
    target = getattr(thread, "_target", None)
    module = getattr(target, "__module__", "") or ""
    if module.startswith(("concurrent.futures", "asyncio.")):
        return True
    name = str(getattr(thread, "name", "") or "")
    return name.startswith("ThreadPoolExecutor")


def patch_nonstarting_thread():
    """Patch Thread with a recording subclass that still initializes correctly.

    Application background threads stay stubbed. Executor workers and asyncio
    shutdown threads still start so asyncio.to_thread and loop close do not hang.
    """
    real_thread = threading.Thread

    class NonStartingThread(real_thread):
        calls: ClassVar[list] = []
        call_args: ClassVar[tuple | None] = None

        def __init__(self, *args, **kwargs):
            NonStartingThread.calls.append((args, kwargs))
            NonStartingThread.call_args = (args, kwargs)
            real_thread.__init__(self, *args, **kwargs)

        def start(self):
            if _is_runtime_thread(self):
                return real_thread.start(self)
            return None

        def join(self, timeout=None):
            if _is_runtime_thread(self):
                return real_thread.join(self, timeout)
            return None

        def is_alive(self):
            if _is_runtime_thread(self):
                return real_thread.is_alive(self)
            return False

        @classmethod
        def assert_not_called(cls):
            assert not cls.calls

    return patch("threading.Thread", NonStartingThread)
