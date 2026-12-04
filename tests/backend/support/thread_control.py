# SPDX-License-Identifier: 0BSD

"""Thread patch helpers for tests."""

import threading
from typing import ClassVar
from unittest.mock import patch


def patch_nonstarting_thread():
    """Patch Thread with a recording subclass that still initializes correctly."""
    real_thread = threading.Thread

    class NonStartingThread(real_thread):
        calls: ClassVar[list] = []
        call_args: ClassVar[tuple | None] = None

        def __init__(self, *args, **kwargs):
            NonStartingThread.calls.append((args, kwargs))
            NonStartingThread.call_args = (args, kwargs)
            real_thread.__init__(self, *args, **kwargs)

        def start(self):
            return None

        def join(self, timeout=None):
            return None

        def is_alive(self):
            return False

        @classmethod
        def assert_not_called(cls):
            assert not cls.calls

    return patch("threading.Thread", NonStartingThread)
