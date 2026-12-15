# SPDX-License-Identifier: 0BSD

"""Live two-peer MeshChatX FileSync over loopback TCP.

Two separate Reticulum processes on 127.0.0.1 use RnsFilesyncHandler to
connect and exchange a file. Enable with MESHCHAT_LIVE_RETICULUM=1.
"""

from __future__ import annotations

import contextlib
import multiprocessing as mp
import os
import queue
import socket
import textwrap
import time
import uuid
from pathlib import Path

import pytest

_RUN = os.environ.get("MESHCHAT_LIVE_RETICULUM") == "1"

_PATH_TIMEOUT_S = float(os.environ.get("MESHCHAT_LIVE_LOCAL_PATH_TIMEOUT", "40"))
_SYNC_TIMEOUT_S = float(os.environ.get("MESHCHAT_LIVE_FILESYNC_TIMEOUT", "90"))


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def write_config(
    config_dir: Path,
    *,
    name: str,
    listen_port: int | None,
    peer_port: int | None,
    shared_port: int | None = None,
) -> None:
    config_dir.mkdir(parents=True, exist_ok=True)
    (config_dir / "storage").mkdir(exist_ok=True)
    interfaces = []
    if listen_port is not None:
        interfaces.append(
            textwrap.dedent(
                f"""
                [[TCP Server {name}]]
                  type = TCPServerInterface
                  enabled = yes
                  listen_ip = 127.0.0.1
                  listen_port = {listen_port}
                """,
            ).strip(),
        )
    if peer_port is not None:
        interfaces.append(
            textwrap.dedent(
                f"""
                [[TCP Client {name}]]
                  type = TCPClientInterface
                  enabled = yes
                  target_host = 127.0.0.1
                  target_port = {peer_port}
                """,
            ).strip(),
        )
    if shared_port is None:
        shared_port = free_port()
    config = (
        textwrap.dedent(
            f"""
        [reticulum]
          enable_transport = Yes
          share_instance = No
          shared_instance_port = {shared_port}
          instance_name = meshchatx_filesync_{name}_{listen_port or peer_port}_{shared_port}
          panic_on_interface_error = No

        [logging]
          loglevel = 5

        [interfaces]
        {chr(10).join(interfaces)}
        """,
        ).strip()
        + "\n"
    )
    (config_dir / "config").write_text(config)


def wait_until(predicate, timeout: float = 30.0, interval: float = 0.25) -> bool:
    deadline = time.time() + timeout
    while time.time() < deadline:
        if predicate():
            return True
        time.sleep(interval)
    return bool(predicate())


def _peer_worker(
    config_dir: str,
    storage_dir: str,
    ready_q,
    cmd_q,
    result_q,
) -> None:
    import RNS

    from meshchatx.src.backend import constants
    from meshchatx.src.backend.rns_filesync_handler import RnsFilesyncHandler

    RNS.Transport.STAMP_DESTINATIONS = False
    RNS.Transport.STAMP_PRS = False
    RNS.Transport.STAMPS_ENFORCED = False
    RNS.Transport.LR_STAMPS_ENFORCED = False
    RNS.loglevel = RNS.LOG_ERROR
    RNS.Reticulum(config_dir)
    identity = RNS.Identity()
    handler = RnsFilesyncHandler(
        RNS.Reticulum.get_instance(),
        identity,
        storage_dir,
    )
    started = handler.start(
        monitor=True,
        announce_interval=constants.MIN_ANNOUNCE_INTERVAL_SECONDS,
    )
    if not started.get("ok"):
        ready_q.put({"ok": False, "error": started})
        return

    acl = handler.get_acl()
    ready_q.put(
        {
            "ok": True,
            "identity": identity.hash.hex(),
            "destination_hash": started.get("destination_hash"),
            "sync_dir": handler._sync_directory,
            "acl_enforce": acl.get("enforce"),
        },
    )

    while True:
        try:
            cmd = cmd_q.get(timeout=2.0)
        except queue.Empty:
            with contextlib.suppress(Exception):
                handler.announce_now()
            continue

        if cmd is None or cmd.get("op") == "stop":
            handler.stop()
            result_q.put({"stopped": True})
            break

        op = cmd.get("op")
        if op == "connect":
            targets: list[str] = []
            for key in ("identity_hash", "destination_hash"):
                val = cmd.get(key)
                if val:
                    targets.append(str(val))
            deadline = time.time() + float(cmd.get("timeout", _PATH_TIMEOUT_S))
            connected = {"ok": False}
            while time.time() < deadline and not connected.get("ok"):
                for target in targets:
                    connected = handler.connect_peer(target)
                    if connected.get("ok"):
                        break
                if connected.get("ok"):
                    break
                time.sleep(1.0)
            result_q.put(connected)
        elif op == "grant":
            result_q.put(
                handler.update_acl(
                    identity_hash=cmd.get("identity_hash"),
                    perms=cmd.get("perms") or ["read", "write", "delete"],
                ),
            )
        elif op == "upload":
            result = handler.manager_upload(
                filename=cmd.get("filename"),
                data=cmd["data"],
            )
            result_q.put(result)
        elif op == "delete":
            result_q.put(handler.manager_delete(str(cmd.get("path") or "")))
        elif op == "announce":
            result_q.put(handler.announce_now())
        else:
            result_q.put({"ok": False, "error": f"unknown op {op!r}"})


class _PeerProc:
    def __init__(
        self,
        name: str,
        root: Path,
        *,
        listen_port: int | None,
        peer_port: int | None,
    ) -> None:
        self.name = name
        self.storage_dir = root / f"storage_{name}"
        self.config_dir = root / f"cfg_{name}"
        self.storage_dir.mkdir(parents=True, exist_ok=True)
        write_config(
            self.config_dir,
            name=name,
            listen_port=listen_port,
            peer_port=peer_port,
        )
        ctx = mp.get_context("spawn")
        self.ready_q = ctx.Queue()
        self.cmd_q = ctx.Queue()
        self.result_q = ctx.Queue()
        self.proc: mp.Process | None = None
        self.identity: str | None = None
        self.destination_hash: str | None = None
        self.sync_dir: str | None = None
        self.acl_enforce = False

    def start(self) -> None:
        ctx = mp.get_context("spawn")
        self.proc = ctx.Process(
            target=_peer_worker,
            args=(
                str(self.config_dir),
                str(self.storage_dir),
                self.ready_q,
                self.cmd_q,
                self.result_q,
            ),
            daemon=False,
        )
        self.proc.start()
        info = self.ready_q.get(timeout=45)
        if not info.get("ok"):
            raise RuntimeError(f"peer {self.name} failed to start: {info}")
        self.identity = info["identity"]
        self.destination_hash = info.get("destination_hash")
        self.sync_dir = info["sync_dir"]
        self.acl_enforce = bool(info.get("acl_enforce"))

    def request(self, cmd: dict, *, wait_s: float = 60.0) -> dict:
        self.cmd_q.put(cmd)
        return self.result_q.get(timeout=wait_s)

    def connect(
        self,
        identity_hash: str,
        *,
        destination_hash: str | None = None,
        timeout: float = _PATH_TIMEOUT_S,
    ) -> dict:
        return self.request(
            {
                "op": "connect",
                "identity_hash": identity_hash,
                "destination_hash": destination_hash,
                "timeout": timeout,
            },
            wait_s=timeout + 30.0,
        )

    def grant(self, identity_hash: str) -> dict:
        return self.request(
            {
                "op": "grant",
                "identity_hash": identity_hash,
                "perms": ["read", "write", "delete"],
            },
        )

    def upload(self, filename: str, data: bytes) -> dict:
        return self.request(
            {"op": "upload", "filename": filename, "data": data},
            wait_s=45.0,
        )

    def stop(self) -> None:
        if self.proc is None:
            return
        try:
            self.cmd_q.put({"op": "stop"})
            self.result_q.get(timeout=15)
        except Exception:
            pass
        self.proc.join(timeout=8)
        if self.proc.is_alive():
            self.proc.terminate()
            self.proc.join(timeout=5)
            if self.proc.is_alive():
                self.proc.kill()


@pytest.mark.integration
@pytest.mark.timeout(180)
@pytest.mark.skipif(not _RUN, reason="Set MESHCHAT_LIVE_RETICULUM=1")
def test_live_filesync_loopback_exchange(tmp_path: Path) -> None:
    port = free_port()
    peer_b = _PeerProc("b", tmp_path, listen_port=port, peer_port=None)
    peer_a = _PeerProc("a", tmp_path, listen_port=None, peer_port=port)

    unique = uuid.uuid4().hex
    payload = f"meshchatx-filesync-loopback-{unique}".encode()
    rel_name = f"loopback-{unique}.bin"

    try:
        peer_b.start()
        time.sleep(0.5)
        peer_a.start()
        dest_on_a = Path(peer_a.sync_dir or "") / rel_name

        assert peer_b.identity and peer_a.identity

        if peer_a.acl_enforce or peer_b.acl_enforce:
            assert peer_b.grant(peer_a.identity).get("ok")
            assert peer_a.grant(peer_b.identity).get("ok")

        connected = peer_a.connect(
            peer_b.identity,
            destination_hash=peer_b.destination_hash,
            timeout=_PATH_TIMEOUT_S,
        )
        assert connected.get("ok"), connected

        uploaded = peer_b.upload(rel_name, payload)
        assert uploaded.get("ok"), uploaded

        assert wait_until(
            lambda: dest_on_a.is_file() and dest_on_a.read_bytes() == payload,
            timeout=_SYNC_TIMEOUT_S,
        ), f"file not replicated to peer a at {dest_on_a}"

        deleted = peer_b.request({"op": "delete", "path": rel_name})
        assert deleted.get("ok"), deleted
        assert wait_until(
            lambda: not dest_on_a.exists(),
            timeout=_SYNC_TIMEOUT_S,
        ), f"deleted file still present on peer a at {dest_on_a}"
    finally:
        peer_a.stop()
        peer_b.stop()
