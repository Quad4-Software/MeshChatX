# SPDX-License-Identifier: 0BSD

from __future__ import annotations

import contextlib
import os
import tempfile

from meshchatx.src.backend.self_check_common import _status


def check_sqlite_roundtrip(base_dir: str | None = None) -> dict[str, str]:
    """Create a temp SQLite DB, write a row, read it back, then delete the file."""
    import sqlite3

    root = base_dir if base_dir and os.path.isdir(base_dir) else tempfile.gettempdir()
    path = None
    try:
        fd, path = tempfile.mkstemp(
            prefix="meshchatx_self_check_",
            suffix=".db",
            dir=root,
        )
        os.close(fd)
        conn = sqlite3.connect(path)
        try:
            conn.execute("CREATE TABLE probe (id INTEGER PRIMARY KEY, note TEXT)")
            conn.execute(
                "INSERT INTO probe (note) VALUES (?)",
                ("meshchatx-sqlite-ok",),
            )
            conn.commit()
            row = conn.execute("SELECT note FROM probe WHERE id = 1").fetchone()
        finally:
            conn.close()
        if not row or row[0] != "meshchatx-sqlite-ok":
            return _status(False, f"Unexpected SQLite readback: {row!r}")
        return _status(True)
    except Exception as exc:
        return _status(False, f"SQLite roundtrip failed: {exc}")
    finally:
        if path and os.path.exists(path):
            with contextlib.suppress(Exception):
                os.unlink(path)


def check_identity_file_roundtrip(base_dir: str | None = None) -> dict[str, str]:
    """Generate a Reticulum identity, save to disk, reload, and compare hashes."""
    try:
        import RNS
    except Exception as exc:
        return _status(False, f"RNS import failed: {exc}")

    root = base_dir if base_dir and os.path.isdir(base_dir) else tempfile.gettempdir()
    path = None
    try:
        fd, path = tempfile.mkstemp(
            prefix="meshchatx_id_",
            suffix=".identity",
            dir=root,
        )
        os.close(fd)
        identity = RNS.Identity(create_keys=True)
        orig_hash = identity.hash
        if orig_hash is None:
            return _status(False, "Generated identity hash is None")
        original = bytes(orig_hash)
        priv_key = identity.get_private_key()
        if priv_key is None:
            return _status(False, "Generated private key is None")
        with open(path, "wb") as handle:
            handle.write(priv_key)
        loaded = RNS.Identity(create_keys=False)
        loaded.load(path)
        loaded_hash = loaded.hash
        if loaded_hash is None:
            return _status(False, "Loaded identity hash is None")
        if bytes(loaded_hash) != original:
            return _status(False, "Reloaded identity hash mismatch")
        return _status(True)
    except Exception as exc:
        return _status(False, f"Identity file roundtrip failed: {exc}")
    finally:
        if path and os.path.exists(path):
            with contextlib.suppress(Exception):
                os.unlink(path)


def check_loopback_tcp() -> dict[str, str]:
    """Bind and accept a short-lived TCP connection on 127.0.0.1."""
    import socket
    import threading

    try:
        server = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        server.bind(("127.0.0.1", 0))
        server.listen(1)
        host, port = server.getsockname()
        received: dict[str, bytes] = {}

        def _accept():
            conn, _addr = server.accept()
            try:
                received["data"] = conn.recv(64)
                conn.sendall(b"meshchatx-tcp-ok")
            finally:
                conn.close()

        thread = threading.Thread(target=_accept, daemon=True, name="mcx-self-check")
        thread.start()
        client = socket.create_connection((host, port), timeout=5)
        try:
            client.sendall(b"ping")
            reply = client.recv(64)
        finally:
            client.close()
        thread.join(timeout=5)
        server.close()
        if received.get("data") != b"ping":
            return _status(False, f"Server received {received.get('data')!r}")
        if reply != b"meshchatx-tcp-ok":
            return _status(False, f"Unexpected client reply: {reply!r}")
        return _status(True)
    except Exception as exc:
        return _status(False, f"Loopback TCP check failed: {exc}")


def check_unicode_path(base_dir: str | None = None) -> dict[str, str]:
    """Write and read a file whose name contains non-ASCII characters."""
    root = base_dir if base_dir and os.path.isdir(base_dir) else tempfile.gettempdir()
    path = os.path.join(root, "meshchatx_self_check_ユニコード.txt")
    try:
        payload = "meshchatx-unicode-ok-αβγ"
        with open(path, "w", encoding="utf-8") as handle:
            handle.write(payload)
        with open(path, encoding="utf-8") as handle:
            if handle.read() != payload:
                return _status(False, "Unicode path readback mismatch")
        return _status(True)
    except Exception as exc:
        return _status(False, f"Unicode path check failed: {exc}")
    finally:
        with contextlib.suppress(Exception):
            if os.path.exists(path):
                os.unlink(path)
