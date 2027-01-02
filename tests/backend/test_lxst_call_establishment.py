# SPDX-License-Identifier: 0BSD
"""Two-process hostless LXST call establishment over loopback TCP.

Callee and caller run in isolated Reticulum subprocesses connected over a
loopback TCP server/client interface pair. Both use the headless MeshChatX
audio stack through TelephoneManager. The test verifies the call reaches
STATUS_ESTABLISHED (6) on both sides and tears down cleanly, with no wedged
active_call left behind on either phone.

Enable with MESHCHAT_LIVE_RETICULUM=1 or MESHCHAT_LIVE_VALIDATION=1.
"""

from __future__ import annotations

import json
import os
import socket
import subprocess
import sys
import textwrap
import time
from pathlib import Path

import pytest

pytest.importorskip("LXST")

from tests.backend.support.test_temp_dir import subprocess_test_env

_RUN = (
    os.environ.get("MESHCHAT_LIVE_RETICULUM") == "1"
    or os.environ.get("MESHCHAT_LIVE_VALIDATION") == "1"
)

REPO_ROOT = Path(__file__).resolve().parents[2]
CALL_TIMEOUT_S = int(os.environ.get("MESHCHAT_LIVE_LXST_TIMEOUT", "90"))


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _write_config(config_dir: Path, interface_block: str) -> None:
    config_dir.mkdir(parents=True, exist_ok=True)
    (config_dir / "config").write_text(
        "[reticulum]\n"
        "enable_transport = No\n"
        "share_instance = No\n"
        "panic_on_interface_error = No\n"
        "\n"
        "[logging]\n"
        "loglevel = 3\n"
        "\n"
        "[interfaces]\n"
        f"{interface_block}",
        encoding="utf-8",
    )


_PEER_SCRIPT = textwrap.dedent(
    """\
    import json, os, sys, threading, time

    repo_root, config_dir, share_dir, role = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
    sys.path.insert(0, repo_root)

    import RNS
    # Live tests skip PoW stamps on announce/path requests (RNS 1.6.1 enables
    # them by default and CI runners are slow).
    RNS.Transport.STAMP_DESTINATIONS = False
    RNS.Transport.STAMP_PRS = False
    RNS.Transport.STAMPS_ENFORCED = False
    RNS.Transport.LR_STAMPS_ENFORCED = False
    RNS.Reticulum(configdir=config_dir, loglevel=RNS.LOG_ERROR)

    from meshchatx.src.backend.web_audio_bridge import install_hostless_lxst_audio
    from meshchatx.src.backend.telephone_manager import TelephoneManager

    result = {
        "role": role,
        "ringing": 0,
        "established_status": False,
        "ended": 0,
        "wedged_active_call": False,
        "errors": [],
    }

    install_hostless_lxst_audio()

    identity = RNS.Identity()
    tm = TelephoneManager(identity, storage_dir=share_dir)
    tm.web_audio_required = True
    tm.init_telephone()
    tm.set_call_policy(allowed_fn=lambda _hash: True)
    tel = tm.telephone

    def on_ringing(caller_identity):
        result["ringing"] += 1
        def _answer():
            time.sleep(0.5)
            try:
                if tel.call_status == 4:
                    tel.answer(caller_identity)
            except Exception as exc:
                result["errors"].append(f"answer: {exc}")
        threading.Thread(target=_answer, daemon=True).start()

    def on_ended(caller_identity):
        result["ended"] += 1

    tm.set_callbacks(ringing=on_ringing, established=lambda _i: None, ended=on_ended)

    if role == "callee":
        with open(os.path.join(share_dir, "callee.json"), "w", encoding="utf-8") as fh:
            json.dump({"identity_hash": identity.hash.hex()}, fh)

    def finish():
        result["wedged_active_call"] = bool(
            tel.active_call is not None and tel.call_status == 3
        )
        with open(os.path.join(share_dir, role + "_result.json"), "w", encoding="utf-8") as fh:
            json.dump(result, fh)
        RNS.exit(0)
        os._exit(0)

    def watch():
        deadline = time.time() + float(os.environ.get("MCX_LIVE_WAIT", "70"))
        established_since = None
        while time.time() < deadline:
            if tel.call_status == 6 and tel.active_call:
                result["established_status"] = True
                if established_since is None:
                    established_since = time.time()
                # Hold the call briefly, then the caller hangs up.
                if role == "caller" and time.time() - established_since > 2.0:
                    try:
                        tel.hangup()
                    except Exception as exc:
                        result["errors"].append(f"hangup: {exc}")
                    time.sleep(2.0)
                    finish()
            if result["ended"] and result["established_status"]:
                time.sleep(1.0)
                finish()
            time.sleep(0.1)
        finish()

    if role == "caller":
        callee_hash = bytes.fromhex(
            json.load(open(os.path.join(share_dir, "callee.json")))["identity_hash"]
        )
        def dial_when_ready():
            deadline = time.time() + 40
            remote_identity = None
            while time.time() < deadline and remote_identity is None:
                remote_identity = RNS.Identity.recall(callee_hash, from_identity_hash=True)
                time.sleep(0.25)
            if remote_identity is None:
                result["errors"].append("callee identity never announced")
                return
            try:
                tel.call(remote_identity)
            except Exception as exc:
                result["errors"].append(f"call: {exc}")
        threading.Thread(target=dial_when_ready, daemon=True).start()

    threading.Thread(target=watch, daemon=True).start()
    while True:
        try:
            tel.announce()
        except Exception:
            pass
        time.sleep(2.0)
    """,
)


@pytest.mark.integration
@pytest.mark.skipif(
    not _RUN,
    reason="Set MESHCHAT_LIVE_RETICULUM=1 to run the two-process call establishment test",
)
def test_lxst_two_process_call_establishes_cleanly(tmp_path):
    port = _free_port()
    callee_dir = tmp_path / "callee"
    caller_dir = tmp_path / "caller"
    share_dir = tmp_path / "share"
    share_dir.mkdir(parents=True, exist_ok=True)

    _write_config(
        callee_dir,
        "  [[LiveServer]]\n"
        "    type = TCPServerInterface\n"
        "    enabled = Yes\n"
        "    listen_ip = 127.0.0.1\n"
        f"    listen_port = {port}\n",
    )
    _write_config(
        caller_dir,
        "  [[LiveClient]]\n"
        "    type = TCPClientInterface\n"
        "    enabled = Yes\n"
        "    target_host = 127.0.0.1\n"
        f"    target_port = {port}\n",
    )

    env = subprocess_test_env({"MCX_LIVE_WAIT": str(CALL_TIMEOUT_S)})

    callee = subprocess.Popen(
        [
            sys.executable,
            "-c",
            _PEER_SCRIPT,
            str(REPO_ROOT),
            str(callee_dir),
            str(share_dir),
            "callee",
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        env=env,
    )
    caller = None
    try:
        ready_deadline = time.time() + 30
        callee_json = share_dir / "callee.json"
        while time.time() < ready_deadline and not callee_json.exists():
            if callee.poll() is not None:
                break
            time.sleep(0.2)
        assert callee_json.exists(), "callee never wrote identity info"
        time.sleep(2.0)

        caller = subprocess.Popen(
            [
                sys.executable,
                "-c",
                _PEER_SCRIPT,
                str(REPO_ROOT),
                str(caller_dir),
                str(share_dir),
                "caller",
            ],
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            env=env,
        )
        caller.wait(timeout=CALL_TIMEOUT_S + 30)
        callee.wait(timeout=CALL_TIMEOUT_S + 30)
    finally:
        for proc in (callee, caller):
            if proc is not None and proc.poll() is None:
                proc.kill()

    callee_result_path = share_dir / "callee_result.json"
    caller_result_path = share_dir / "caller_result.json"
    callee_out = callee.stdout.read()[-1500:] if callee.stdout else ""
    assert callee_result_path.exists(), f"callee produced no result: {callee_out}"
    assert caller_result_path.exists(), "caller produced no result"

    callee_result = json.loads(callee_result_path.read_text(encoding="utf-8"))
    caller_result = json.loads(caller_result_path.read_text(encoding="utf-8"))

    assert callee_result["ringing"] >= 1, f"callee never rang: {callee_result}"
    assert callee_result["established_status"] is True, (
        f"callee never reached STATUS_ESTABLISHED: {callee_result}"
    )
    assert caller_result["established_status"] is True, (
        f"caller never reached STATUS_ESTABLISHED: {caller_result}"
    )
    assert callee_result["wedged_active_call"] is False, (
        f"callee phone wedged after teardown: {callee_result}"
    )
    assert caller_result["wedged_active_call"] is False, (
        f"caller phone wedged after teardown: {caller_result}"
    )
    assert not callee_result["errors"], callee_result["errors"]
    assert not caller_result["errors"], caller_result["errors"]
