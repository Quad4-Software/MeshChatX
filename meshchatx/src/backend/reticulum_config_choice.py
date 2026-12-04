# SPDX-License-Identifier: 0BSD

import json
import os
import shutil

from meshchatx.src.path_utils import atomic_write_text

MARKER_NAME = "reticulum_config_choice.json"
MARKER_VERSION = 1
MODES = ("private", "copy", "shared")


def default_system_config_dir(home=None):
    home = os.path.expanduser(home or "~")
    candidates = (
        "/etc/reticulum",
        os.path.join(home, ".config", "reticulum"),
        os.path.join(home, ".reticulum"),
    )
    for candidate in candidates:
        if os.path.isfile(os.path.join(candidate, "config")):
            return candidate
    return None


def private_config_dir(storage_dir):
    return os.path.join(os.fspath(storage_dir), "reticulum")


def marker_path(storage_dir):
    return os.path.join(os.fspath(storage_dir), MARKER_NAME)


def read_marker(storage_dir):
    path = marker_path(storage_dir)
    try:
        with open(path, encoding="utf-8") as handle:
            data = json.load(handle)
    except (OSError, json.JSONDecodeError, UnicodeDecodeError):
        return None
    if not isinstance(data, dict):
        return None
    if data.get("version") != MARKER_VERSION:
        return None
    if data.get("mode") not in MODES or not isinstance(data.get("path"), str):
        return None
    return data


def write_marker(storage_dir, mode, path):
    if mode not in MODES:
        raise ValueError("invalid reticulum config choice mode")
    os.makedirs(storage_dir, exist_ok=True)
    atomic_write_text(
        marker_path(storage_dir),
        json.dumps(
            {"mode": mode, "path": os.fspath(path), "version": MARKER_VERSION},
            sort_keys=True,
        ),
        mode=0o600,
    )


def profile_is_new(storage_dir):
    storage_dir = os.fspath(storage_dir)
    if os.path.isdir(os.path.join(storage_dir, "identities")):
        return False
    for name in ("identity", "database.db", "meshchat.db"):
        if os.path.exists(os.path.join(storage_dir, name)):
            return False
    return True


def is_docker_container():
    if os.path.exists("/.dockerenv"):
        return True
    try:
        with open("/proc/1/cgroup", encoding="utf-8") as handle:
            data = handle.read()
    except OSError:
        return False
    return any(
        x in data for x in ("docker", "containerd", "kubepods", "libpod", "podman")
    )


def prompt_suppressed_by_platform():
    if is_docker_container():
        return True
    try:
        from meshchatx.android_push_bridge import _is_chaquopy_android

        return bool(_is_chaquopy_android())
    except Exception:
        return False


def needs_choice(
    storage_dir,
    explicit_config_dir_given,
    default_dir,
    profile_new=None,
    suppress_prompt=None,
):
    if explicit_config_dir_given or not default_dir:
        return False
    if suppress_prompt is None:
        suppress_prompt = prompt_suppressed_by_platform()
    if suppress_prompt:
        return False
    if read_marker(storage_dir):
        return False
    if profile_new is None:
        profile_new = profile_is_new(storage_dir)
    if profile_new:
        return True
    write_marker(storage_dir, "shared", os.fspath(default_dir))
    return False


def apply_choice(mode, storage_dir, system_dir):
    if mode not in MODES:
        raise ValueError("invalid reticulum config choice mode")
    if mode == "shared":
        if not system_dir:
            raise ValueError("system reticulum config dir is unavailable")
        resolved = os.fspath(system_dir)
    else:
        resolved = private_config_dir(storage_dir)
        os.makedirs(resolved, mode=0o700, exist_ok=True)
        os.chmod(resolved, 0o700)
        if mode == "copy":
            if not system_dir:
                raise ValueError("system reticulum config dir is unavailable")
            source = os.path.join(os.fspath(system_dir), "config")
            if not os.path.isfile(source):
                raise ValueError("system reticulum config file is unavailable")
            try:
                shutil.copyfile(source, os.path.join(resolved, "config"))
            except OSError as exc:
                raise ValueError(
                    "system reticulum config file is unreadable"
                ) from exc
            os.chmod(os.path.join(resolved, "config"), 0o600)
    write_marker(storage_dir, mode, resolved)
    return resolved
