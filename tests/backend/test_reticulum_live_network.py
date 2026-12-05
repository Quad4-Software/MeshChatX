# SPDX-License-Identifier: 0BSD

"""Optional live Reticulum smoke test.

Reticulum is a process-wide singleton. This test runs a short script in a
subprocess so it does not interfere with other tests.

Enable with: MESHCHAT_LIVE_RETICULUM=1

This does not replace multi-node mesh interoperability testing. It only
verifies that a default-config Reticulum instance can start and exit cleanly
in an isolated config directory (useful after RNS upgrades or OS changes).
"""

import os
import subprocess
import sys

import pytest

from tests.backend.support.test_temp_dir import subprocess_test_env

_RUN = os.environ.get("MESHCHAT_LIVE_RETICULUM") == "1"


@pytest.mark.integration
@pytest.mark.skipif(
    not _RUN,
    reason="Set MESHCHAT_LIVE_RETICULUM=1 to run live Reticulum subprocess smoke test",
)
def test_reticulum_subprocess_start_and_exit():
    script = r"""
import tempfile
import RNS

tmpdir = tempfile.mkdtemp(prefix="meshchat_rns_live_")
try:
    # Live tests skip PoW stamps on announce/path requests (RNS 1.6.1 enables
    # them by default. 1.6.0 had them off and CI runners are slow).
    RNS.Transport.STAMP_DESTINATIONS = False
    RNS.Transport.STAMP_PRS = False
    RNS.Transport.STAMPS_ENFORCED = False
    RNS.Transport.LR_STAMPS_ENFORCED = False
    RNS.Reticulum(configdir=tmpdir, loglevel=RNS.LOG_ERROR)
finally:
    RNS.exit(0)
"""
    result = subprocess.run(
        [sys.executable, "-c", script],
        capture_output=True,
        text=True,
        timeout=120,
        check=False,
        env=subprocess_test_env(),
    )
    assert result.returncode == 0, result.stderr + result.stdout
