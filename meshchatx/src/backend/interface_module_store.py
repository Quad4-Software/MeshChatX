# SPDX-License-Identifier: 0BSD

"""Install custom Reticulum interface modules into configdir/interfaces."""

from __future__ import annotations

import contextlib
import logging
import os
import re

from meshchatx.src.path_utils import atomic_write_bytes

logger = logging.getLogger(__name__)

_MODULE_NAME_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
_MAX_MODULE_BYTES = 512 * 1024
_BUNDLED_INTERFACE_MODULES = ("HTTPInterface.py", "AwareInterface.py")
# Chaquopy compiles app .py files into the APK and never extracts them, so the
# Android build ships each bundled module again under this data-file suffix.
BUNDLED_SOURCE_SUFFIX = ".src"


def interface_modules_dir(reticulum_config_dir: str | None) -> str:
    """Return the RNS interfacepath directory for this MeshChatX instance."""
    if not reticulum_config_dir:
        raise ValueError("Reticulum config directory is not configured")
    root = os.path.abspath(os.path.expanduser(str(reticulum_config_dir)))
    return os.path.join(root, "interfaces")


def bundled_interface_modules_dir() -> str:
    """Return the package-data directory of MeshChatX-shipped interface modules."""
    return os.path.join(os.path.dirname(__file__), "data", "interfaces")


def resolve_bundled_interface_module_path(filename: str) -> str | None:
    """Return an absolute path to a bundled TypeName.py, or None when missing."""
    stem_name = os.path.basename(str(filename or ""))
    if not stem_name.endswith(".py"):
        return None
    packaged = os.path.join(bundled_interface_modules_dir(), stem_name)
    if os.path.isfile(packaged):
        return packaged
    data_copy = packaged + BUNDLED_SOURCE_SUFFIX
    if os.path.isfile(data_copy):
        return data_copy
    # Dev checkout: vendor/rns_over_http next to the repo root.
    repo_vendor = os.path.abspath(
        os.path.join(
            os.path.dirname(__file__),
            "..",
            "..",
            "..",
            "..",
            "vendor",
            "rns_over_http",
            stem_name,
        ),
    )
    if os.path.isfile(repo_vendor):
        return repo_vendor
    return None


def ensure_bundled_interface_modules(reticulum_config_dir: str | None) -> list[dict]:
    """Install or refresh MeshChatX-bundled interface modules into interfacepath.

    Returns a list of install result dicts for modules that were written.
    Missing bundled sources are skipped. Identical files are left untouched.
    """
    written: list[dict] = []
    if not reticulum_config_dir:
        return written
    for filename in _BUNDLED_INTERFACE_MODULES:
        source_path = resolve_bundled_interface_module_path(filename)
        if source_path is None:
            logger.warning(
                "Bundled interface module %s was not found; it cannot be installed",
                filename,
            )
            continue
        try:
            with open(source_path, "rb") as handle:
                data = handle.read()
        except OSError:
            continue
        stem = sanitize_interface_module_stem(filename)
        if stem is None:
            continue
        target_dir = interface_modules_dir(reticulum_config_dir)
        target_path = os.path.join(target_dir, f"{stem}.py")
        if os.path.isfile(target_path):
            try:
                with open(target_path, "rb") as handle:
                    existing = handle.read()
            except OSError:
                existing = None
            if existing == data:
                continue
        try:
            written.append(
                install_interface_module(
                    reticulum_config_dir,
                    filename=filename,
                    data=data,
                    overwrite=True,
                ),
            )
        except ValueError as exc:
            logger.warning("Bundled interface module %s rejected: %s", filename, exc)
            continue
    return written


def sanitize_interface_module_stem(name: str | None) -> str | None:
    """Return a safe TypeName stem, or None when the name is invalid."""
    if not name or not isinstance(name, str):
        return None
    raw = name.strip()
    if not raw or "/" in raw or "\\" in raw or ".." in raw:
        return None
    stem = os.path.basename(raw)
    if stem.lower().endswith(".py"):
        stem = stem[:-3]
    if not _MODULE_NAME_RE.fullmatch(stem):
        return None
    return stem


def validate_interface_module_source(data: bytes) -> str | None:
    """Return an error message when module bytes are unsafe or incomplete."""
    if not data:
        return "Interface module file is empty"
    if len(data) > _MAX_MODULE_BYTES:
        return f"Interface module is too large (max {_MAX_MODULE_BYTES} bytes)"
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        return "Interface module must be UTF-8 text"
    if "\x00" in text:
        return "Interface module must be plain text"
    if "interface_class" not in text:
        return (
            "Interface module must define interface_class "
            "(RNS loads TypeName.py and expects that name)"
        )
    return None


def list_interface_modules(reticulum_config_dir: str | None) -> dict:
    """List installed *.py modules under interfacepath."""
    path = interface_modules_dir(reticulum_config_dir)
    modules: list[dict] = []
    if os.path.isdir(path):
        for entry in sorted(os.listdir(path)):
            if not entry.endswith(".py") or entry.startswith("."):
                continue
            stem = sanitize_interface_module_stem(entry)
            if stem is None:
                continue
            full = os.path.join(path, entry)
            if not os.path.isfile(full):
                continue
            try:
                size = os.path.getsize(full)
            except OSError:
                size = 0
            modules.append({"type": stem, "filename": entry, "size": size})
    return {
        "interfacepath": path,
        "modules": modules,
    }


def install_interface_module(
    reticulum_config_dir: str | None,
    *,
    filename: str | None,
    data: bytes,
    overwrite: bool = False,
) -> dict:
    """Write a custom interface module into interfacepath.

    Returns a dict with type, filename, path, and interfacepath.
    Raises ValueError on validation failures.
    """
    err = validate_interface_module_source(data)
    if err:
        raise ValueError(err)
    stem = sanitize_interface_module_stem(filename)
    if stem is None:
        raise ValueError(
            "Filename must be a Python identifier plus .py (example: WeaveInterface.py)",
        )
    target_dir = interface_modules_dir(reticulum_config_dir)
    os.makedirs(target_dir, mode=0o700, exist_ok=True)
    target_name = f"{stem}.py"
    target_path = os.path.join(target_dir, target_name)
    if os.path.exists(target_path) and not overwrite:
        raise ValueError(
            f"{target_name} already exists. Re-upload with overwrite enabled "
            "to replace it.",
        )
    atomic_write_bytes(target_path, data, mode=0o600)
    with contextlib.suppress(OSError):
        os.chmod(target_path, 0o600)
    return {
        "type": stem,
        "filename": target_name,
        "path": target_path,
        "interfacepath": target_dir,
        "size": len(data),
    }


def delete_interface_module(
    reticulum_config_dir: str | None,
    type_name: str | None,
) -> dict:
    """Delete an installed interface module by type stem."""
    stem = sanitize_interface_module_stem(type_name)
    if stem is None:
        raise ValueError("Invalid interface module type name")
    target_dir = interface_modules_dir(reticulum_config_dir)
    target_path = os.path.join(target_dir, f"{stem}.py")
    if not os.path.isfile(target_path):
        raise FileNotFoundError(f"{stem}.py is not installed")
    os.remove(target_path)
    return {
        "type": stem,
        "filename": f"{stem}.py",
        "interfacepath": target_dir,
    }
