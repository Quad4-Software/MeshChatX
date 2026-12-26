# SPDX-License-Identifier: 0BSD

import json

import pytest
import RNS

from meshchatx.src.backend.plugin_rsg import (
    RSGError,
    create_rsg,
    validate_rsg,
    verify_rsg_payload,
)
from meshchatx.src.backend.plugin_trusted_publishers import (
    add_user_trusted_publisher,
    init_trusted_publishers_integrity,
    list_trusted_publishers,
    lookup_trusted_publisher_in_storage,
    user_trusted_publishers_tampered,
    verify_user_trusted_publishers_integrity,
)


def test_validate_rsg_roundtrip():
    identity = RNS.Identity()
    message = b"canonical-plugin-payload"
    rsg = create_rsg(message, identity)
    signer = validate_rsg(rsg, message)
    assert signer == identity.hash.hex()


def test_validate_rsg_wrong_hash():
    identity = RNS.Identity()
    rsg = create_rsg(b"payload-a", identity)
    with pytest.raises(RSGError, match="hash"):
        validate_rsg(rsg, b"payload-b")


def test_validate_rsg_truncated():
    with pytest.raises(RSGError, match="too short"):
        validate_rsg(b"short", b"payload")


def test_verify_rsg_payload_and_trusted_lookup(tmp_path):
    identity = RNS.Identity()
    message = b"payload"
    rsg = create_rsg(message, identity)
    info = verify_rsg_payload(rsg, message)
    assert info.present is True
    assert info.valid is True
    assert info.signer == identity.hash.hex()

    db = tmp_path / "state.db"
    plugins_root = tmp_path / "plugins"
    plugins_root.mkdir()
    add_user_trusted_publisher(
        str(plugins_root),
        str(db),
        identity.hash.hex(),
        "Example Publisher",
    )
    pubs = list_trusted_publishers(str(plugins_root), str(db))
    assert any(p["identity"] == identity.hash.hex() for p in pubs)
    name, trusted = lookup_trusted_publisher_in_storage(
        identity.hash.hex(),
        str(plugins_root),
        str(db),
    )
    assert trusted is True
    assert name == "Example Publisher"


def test_add_trusted_publisher_refuses_unreadable_file(tmp_path):
    db = tmp_path / "state.db"
    plugins_root = tmp_path / "plugins"
    plugins_root.mkdir()
    path = plugins_root / "trusted_publishers.json"
    original = b"{not-json"
    path.write_bytes(original)
    with pytest.raises(ValueError, match="unreadable"):
        add_user_trusted_publisher(
            str(plugins_root),
            str(db),
            "bb" * 16,
            "New Publisher",
        )
    assert path.read_bytes() == original


def test_trusted_publishers_json_tamper_refuses_injected_publisher(tmp_path):
    db = tmp_path / "state.db"
    plugins_root = tmp_path / "plugins"
    plugins_root.mkdir()
    original = "aa" * 16
    injected = "cc" * 16
    add_user_trusted_publisher(
        str(plugins_root),
        str(db),
        original,
        "Original Publisher",
    )
    init_trusted_publishers_integrity(str(db), str(plugins_root))
    path = plugins_root / "trusted_publishers.json"
    path.write_text(
        json.dumps(
            {
                "publishers": [
                    {"identity": original, "name": "Original Publisher"},
                    {"identity": injected, "name": "Injected Publisher"},
                ],
            },
        )
        + "\n",
        encoding="utf-8",
    )
    verify_user_trusted_publishers_integrity(str(db), str(plugins_root))
    tampered, _reason = user_trusted_publishers_tampered()
    assert tampered is True
    _name, trusted = lookup_trusted_publisher_in_storage(
        injected,
        str(plugins_root),
        str(db),
    )
    assert trusted is False
    pubs = list_trusted_publishers(str(plugins_root), str(db))
    assert all(row["identity"] != injected for row in pubs)
