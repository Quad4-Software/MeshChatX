# SPDX-License-Identifier: 0BSD

import os
import shutil

import pytest

from meshchatx.src.backend.reticulum_config_choice import (
    apply_choice,
    default_system_config_dir,
    marker_path,
    needs_choice,
    private_config_dir,
    read_marker,
    write_marker,
)


def _system_config(tmp_path):
    system = tmp_path / "system-reticulum"
    system.mkdir()
    (system / "config").write_text("[reticulum]\n")
    (system / "storage").mkdir()
    return system


def test_no_system_config_no_prompt(tmp_path, monkeypatch):
    monkeypatch.setenv("HOME", str(tmp_path))
    storage = tmp_path / "storage"
    storage.mkdir()
    assert default_system_config_dir() is None
    assert (
        needs_choice(storage, False, None, profile_new=True, suppress_prompt=False)
        is False
    )


def test_system_config_new_profile_prompts(tmp_path):
    storage = tmp_path / "storage"
    storage.mkdir()
    system = _system_config(tmp_path)
    assert (
        needs_choice(storage, False, system, profile_new=True, suppress_prompt=False)
        is True
    )


def test_explicit_dir_no_prompt(tmp_path):
    storage = tmp_path / "storage"
    storage.mkdir()
    system = _system_config(tmp_path)
    assert (
        needs_choice(storage, True, system, profile_new=True, suppress_prompt=False)
        is False
    )


def test_grandfathered_profile_writes_shared_marker(tmp_path):
    storage = tmp_path / "storage"
    (storage / "identities").mkdir(parents=True)
    system = _system_config(tmp_path)
    assert needs_choice(storage, False, system, suppress_prompt=False) is False
    marker = read_marker(storage)
    assert marker["mode"] == "shared"
    assert marker["path"] == str(system)


def test_private_apply_creates_private_dir_and_marker(tmp_path):
    storage = tmp_path / "storage"
    storage.mkdir()
    system = _system_config(tmp_path)
    resolved = apply_choice("private", storage, system)
    assert resolved == private_config_dir(storage)
    assert os.path.isdir(resolved)
    assert not os.path.exists(os.path.join(resolved, "config"))
    assert read_marker(storage)["mode"] == "private"


def test_copy_apply_copies_only_config_and_leaves_source(tmp_path):
    storage = tmp_path / "storage"
    storage.mkdir()
    system = _system_config(tmp_path)
    before = (system / "config").read_bytes()
    resolved = apply_choice("copy", storage, system)
    assert (system / "config").read_bytes() == before
    assert os.path.join(resolved, "config")
    assert open(os.path.join(resolved, "config"), "rb").read() == before
    assert not os.path.exists(os.path.join(resolved, "storage"))


def test_shared_apply_uses_system_dir(tmp_path):
    storage = tmp_path / "storage"
    storage.mkdir()
    system = _system_config(tmp_path)
    assert apply_choice("shared", storage, system) == str(system)
    assert read_marker(storage)["path"] == str(system)


def test_marker_round_trip_and_permissions(tmp_path):
    storage = tmp_path / "storage"
    storage.mkdir()
    write_marker(storage, "private", "/tmp/example")
    assert read_marker(storage)["path"] == "/tmp/example"
    assert os.stat(marker_path(storage)).st_mode & 0o777 == 0o600


def test_corrupt_marker_treated_as_absent(tmp_path):
    storage = tmp_path / "storage"
    storage.mkdir()
    (storage / "reticulum_config_choice.json").write_text("not json")
    assert read_marker(storage) is None
    system = _system_config(tmp_path)
    assert (
        needs_choice(storage, False, system, profile_new=True, suppress_prompt=False)
        is True
    )


def test_invalid_mode_rejected(tmp_path):
    with pytest.raises(ValueError):
        apply_choice("bogus", tmp_path, tmp_path)


def test_explicit_config_dir_precedes_marker_and_marker_used_without_explicit(
    tmp_path, monkeypatch
):
    from unittest.mock import MagicMock

    from meshchatx.meshchat import ReticulumMeshChat

    monkeypatch.setenv("MESHCHAT_SKIP_STORAGE_LOCK", "1")

    def make_identity():
        identity = MagicMock()
        identity.hash = b"test_hash_32_bytes_long_01234567"
        identity.hexhash = identity.hash.hex()
        return identity

    marker_dir = tmp_path / "marker-reticulum"
    explicit_dir = tmp_path / "explicit-reticulum"

    storage_explicit = tmp_path / "storage-explicit"
    storage_explicit.mkdir()
    write_marker(storage_explicit, "copy", str(marker_dir))
    app_explicit = ReticulumMeshChat(
        identity=make_identity(),
        storage_dir=str(storage_explicit),
        reticulum_config_dir=str(explicit_dir),
        defer_network_setup=True,
        reticulum_config_dir_explicit=True,
    )
    assert app_explicit.reticulum_config_dir == str(explicit_dir)
    assert app_explicit._reticulum_config_choice_event.is_set()

    storage_marker = tmp_path / "storage-marker"
    storage_marker.mkdir()
    write_marker(storage_marker, "copy", str(marker_dir))
    app_marker = ReticulumMeshChat(
        identity=make_identity(),
        storage_dir=str(storage_marker),
        reticulum_config_dir=str(explicit_dir),
        defer_network_setup=True,
        reticulum_config_dir_explicit=False,
    )
    assert app_marker.reticulum_config_dir == str(marker_dir)
    assert app_marker._reticulum_config_choice_event.is_set()


def test_copy_apply_with_unreadable_source_raises_value_error(tmp_path, monkeypatch):
    storage = tmp_path / "storage"
    storage.mkdir()
    system = _system_config(tmp_path)

    real_copyfile = shutil.copyfile

    def deny_copy(src, dst):
        raise PermissionError("permission denied")

    monkeypatch.setattr(shutil, "copyfile", deny_copy)
    try:
        with pytest.raises(ValueError, match="unreadable"):
            apply_choice("copy", storage, system)
    finally:
        monkeypatch.setattr(shutil, "copyfile", real_copyfile)
    assert read_marker(storage) is None
