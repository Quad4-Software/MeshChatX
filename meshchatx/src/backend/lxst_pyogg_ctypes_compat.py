# SPDX-License-Identifier: 0BSD
"""Ensure LXST vendored pyogg exports ctypes aliases Opus needs.

Upstream ogg.py defines c_int_p and related names only inside
if PYOGG_OGG_AVAIL. When libopus loads but libogg does not, opus.py
still references those names and raises NameError on import.

Docker and Taskfile run a post-install disk patch. Plain pip install
does not, so MeshChatX applies the same fix before importing LXST.
"""

from __future__ import annotations

import ctypes
import importlib.abc
import importlib.machinery
import importlib.metadata
import importlib.util
import os
import sys
from ctypes import POINTER, c_char_p, c_float, c_int, c_ubyte
from pathlib import Path

_MARKER = "# meshchatx-lxst-pyogg-ctypes-compat (do not remove; idempotency)\n"

_LEGACY_MARKER = (
    "# meshchatx-lxst-pyogg-ctypes-pointer-aliases (do not remove; idempotency)\n"
)

_LEGACY_BLOCK = (
    _LEGACY_MARKER
    + "c_int_p = POINTER(c_int)\n"
    + "c_float_p = POINTER(c_float)\n"
    + "c_uchar_p = POINTER(c_ubyte)\n"
    + "c_char_p_p = POINTER(c_char_p)\n"
)

_INSERT = (
    _MARKER
    + "c_int_p = POINTER(c_int)\n"
    + "c_float_p = POINTER(c_float)\n"
    + "c_uchar_p = POINTER(c_ubyte)\n"
    + "c_char_p_p = POINTER(c_char_p)\n"
    + "c_uchar = c_ubyte\n"
)

_NEEDLE = (
    "from ctypes import c_int, c_int8, c_int16, c_int32, c_int64, c_uint, c_uint8, "
    "c_uint16, c_uint32, c_uint64, c_float, c_long, c_ulong, c_char, c_char_p, "
    "c_ubyte, c_longlong, c_ulonglong, c_size_t, c_void_p, c_double, POINTER, "
    "pointer, cast\n"
)

_OGG_MODULE = "LXST.Codecs.libs.pyogg.ogg"
_HOOK_INSTALLED = False

_ALIAS_VALUES = {
    "c_int_p": POINTER(c_int),
    "c_float_p": POINTER(c_float),
    "c_uchar_p": POINTER(c_ubyte),
    "c_char_p_p": POINTER(c_char_p),
    "c_uchar": c_ubyte,
}


def find_ogg_py() -> Path | None:
    """Locate LXST bundled pyogg ogg.py without importing LXST."""
    try:
        dist = importlib.metadata.distribution("lxst")
    except importlib.metadata.PackageNotFoundError:
        return None
    for rel in dist.files or ():
        parts = rel.parts
        if len(parts) >= 2 and parts[-2] == "pyogg" and parts[-1] == "ogg.py":
            return Path(str(dist.locate_file(rel)))
    return None


def inject_ctypes_aliases(ogg_module) -> list[str]:
    """Set missing ctypes aliases on a loaded ogg module. Returns names set."""
    added: list[str] = []
    for name, value in _ALIAS_VALUES.items():
        if not hasattr(ogg_module, name):
            setattr(ogg_module, name, value)
            added.append(name)
    return added


def apply_disk_patch(ogg: Path | None = None) -> str:
    """Patch ogg.py on disk. Returns status token."""
    target = ogg if ogg is not None else find_ogg_py()
    if target is None:
        return "missing"
    text = target.read_text(encoding="utf-8")
    if _MARKER in text:
        return "already"
    if _LEGACY_BLOCK in text:
        target.write_text(text.replace(_LEGACY_BLOCK, _INSERT, 1), encoding="utf-8")
        return "upgraded"
    if _NEEDLE not in text:
        return "unexpected"
    target.write_text(text.replace(_NEEDLE, _NEEDLE + _INSERT, 1), encoding="utf-8")
    return "patched"


class _OggCompatLoader(importlib.abc.Loader):
    """Load ogg.py then inject module-level ctypes aliases."""

    def __init__(self, origin: Path):
        self.origin = origin

    def create_module(self, spec):
        return None

    def exec_module(self, module):
        source = self.origin.read_text(encoding="utf-8")
        code = compile(source, str(self.origin), "exec")
        exec(code, module.__dict__)  # noqa: S102 - module loader requires exec
        inject_ctypes_aliases(module)


class _OggCompatFinder(importlib.abc.MetaPathFinder):
    """Intercept LXST pyogg ogg import when disk patch is unavailable."""

    def find_spec(self, fullname, path, target=None):
        if fullname != _OGG_MODULE:
            return None
        if fullname in sys.modules:
            return None
        ogg = find_ogg_py()
        if ogg is None or not ogg.is_file():
            return None
        try:
            text = ogg.read_text(encoding="utf-8")
        except OSError:
            return None
        if _MARKER in text:
            return None
        loader = _OggCompatLoader(ogg)
        return importlib.util.spec_from_file_location(
            fullname,
            ogg,
            loader=loader,
            submodule_search_locations=None,
        )


_LOADER_MODULE = "LXST.Codecs.libs.pyogg.library_loader"


def _fallback_load_other(name, paths=None, tests=()):
    """Resolve lib{name}.so directly when ctypes.util.find_library cannot.

    find_library relies on ldconfig, gcc, or objdump. None of those exist on
    Android, and minimal Linux containers often lack them too, so pyogg would
    report libogg/libopus/libopusfile as missing even when the shared
    libraries are present in the app native library directory or the
    Chaquopy lib folder.
    """
    # env_str is imported lazily: the Docker builder loads this file
    # standalone before the meshchatx package exists, so a top-level import
    # would crash the build. test_env_access_contract forbids os.environ.
    try:
        from meshchatx.src.env_utils import env_str
    except ImportError:
        env_str = None

    candidates = []
    for env_key in ("MESHCHAT_NATIVE_LIB_DIR", "ANDROID_NATIVE_LIBRARY_DIR"):
        native_dir = env_str(env_key) if env_str is not None else ""
        if native_dir:
            candidates.append(os.path.join(native_dir, f"lib{name}.so"))
    for entry in sys.path:
        if not entry:
            continue
        candidates.append(os.path.join(entry, "chaquopy", "lib", f"lib{name}.so"))
        candidates.append(os.path.join(entry, f"lib{name}.so"))
    candidates.append(f"lib{name}.so")
    candidates.append(f"lib{name}.so.0")

    rtld = getattr(ctypes, "RTLD_GLOBAL", None)
    for candidate in candidates:
        try:
            if rtld is not None:
                lib = ctypes.CDLL(candidate, mode=rtld)
            else:
                lib = ctypes.CDLL(candidate)
        except (OSError, TypeError):
            continue
        try:
            if not tests or all(test(lib) for test in tests):
                return lib
        except Exception:
            continue
    return None


def patch_pyogg_library_loader(module) -> bool:
    """Patch ExternalLibrary.load_other on a library_loader module object.

    The upstream loader returns None on platforms where ctypes.util.find_library
    is non-functional. The patched version falls back to direct soname
    resolution. Returns True when the patch is active afterwards.
    """
    external = getattr(module, "ExternalLibrary", None)
    if external is None:
        return False
    current = getattr(external, "load_other", None)
    if current is None or getattr(current, "_meshchatx_fallback", False):
        return current is not None
    original = current

    def load_other(name, paths=None, tests=None):
        if tests is None:
            tests = []
        try:
            lib = original(name, paths, tests)
        except Exception:
            lib = None
        if lib is not None:
            return lib
        return _fallback_load_other(name, paths, tests)

    load_other._meshchatx_fallback = True
    external.load_other = staticmethod(load_other)
    return True


class _LibraryLoaderCompatFinder(importlib.abc.MetaPathFinder):
    """Wrap the library_loader import so the fallback patch lands before use."""

    def find_spec(self, fullname, path, target=None):
        if fullname != _LOADER_MODULE:
            return None
        if fullname in sys.modules:
            return None
        spec = importlib.machinery.PathFinder.find_spec(fullname, path)
        if spec is None or spec.loader is None:
            return None
        original_loader = spec.loader
        if getattr(original_loader, "_meshchatx_loader_wrap", False):
            return None

        class _Wrapper(importlib.abc.Loader):
            _meshchatx_loader_wrap = True

            def create_module(self, loader_spec):
                create = getattr(original_loader, "create_module", None)
                if create is not None:
                    return create(loader_spec)
                return None

            def exec_module(self, module):
                original_loader.exec_module(module)
                patch_pyogg_library_loader(module)

        spec.loader = _Wrapper()
        return spec


def install_library_loader_hook() -> bool:
    """Install a meta path finder patching library_loader on import."""
    for finder in sys.meta_path:
        if isinstance(finder, _LibraryLoaderCompatFinder):
            return False
    sys.meta_path.insert(0, _LibraryLoaderCompatFinder())
    return True


def install_import_hook() -> bool:
    """Install a one-shot meta path finder for read-only site-packages."""
    global _HOOK_INSTALLED
    if _HOOK_INSTALLED:
        return False
    for finder in sys.meta_path:
        if isinstance(finder, _OggCompatFinder):
            _HOOK_INSTALLED = True
            return False
    sys.meta_path.insert(0, _OggCompatFinder())
    _HOOK_INSTALLED = True
    return True


def ensure_lxst_pyogg_ctypes_compat() -> str:
    """Disk-patch when possible and install an import hook as fallback.

    Safe to call repeatedly. Does not import LXST.
    """
    status = "skipped"
    try:
        status = apply_disk_patch()
    except OSError:
        status = "readonly"
    install_import_hook()
    install_library_loader_hook()
    existing = sys.modules.get(_OGG_MODULE)
    if existing is not None:
        inject_ctypes_aliases(existing)
    existing_loader = sys.modules.get(_LOADER_MODULE)
    if existing_loader is not None:
        patch_pyogg_library_loader(existing_loader)
    return status


def patch_cli() -> int:
    """CLI used by scripts/patch_lxst_pyogg_ogg_ctypes.py."""
    try:
        status = apply_disk_patch()
    except OSError as exc:
        print(f"patch_lxst_pyogg_ogg_ctypes: write failed ({exc})", file=sys.stderr)
        return 1
    ogg = find_ogg_py()
    if status == "missing":
        print(
            "patch_lxst_pyogg_ogg_ctypes: lxst not installed, nothing to do",
            file=sys.stderr,
        )
        return 0
    if status == "already":
        print(f"patch_lxst_pyogg_ogg_ctypes: already applied ({ogg})")
        return 0
    if status == "upgraded":
        print(f"patch_lxst_pyogg_ogg_ctypes: upgraded legacy block ({ogg})")
        return 0
    if status == "unexpected":
        print(
            "patch_lxst_pyogg_ogg_ctypes: unexpected ogg.py layout. "
            f"manual check required ({ogg})",
            file=sys.stderr,
        )
        return 1
    print(f"patch_lxst_pyogg_ogg_ctypes: patched {ogg}")
    return 0
