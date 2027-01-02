# SPDX-License-Identifier: 0BSD

"""Load Codec2 native libraries before pycodec2/LXST on Chaquopy Android."""

from __future__ import annotations

import ctypes
import importlib
import logging
import sys
from pathlib import Path

from meshchatx.src.env_utils import env_str

logger = logging.getLogger(__name__)

_codec2_preload_error: str | None = None
_codec2_preload_ok = False
_codec2_preload_attempted = False


def _is_chaquopy_android() -> bool:
    try:
        import java  # noqa: F401
    except ImportError:
        return False
    return True


def _cdll_load(path_or_name: str):
    """Load a shared library with RTLD_GLOBAL when the platform supports it.

    pycodec2.so declares NEEDED libcodec2.so. Loading with RTLD_GLOBAL lets the
    later dlopen of the extension resolve that dependency.
    """
    mode = getattr(ctypes, "RTLD_GLOBAL", None)
    if mode is None:
        return ctypes.CDLL(path_or_name)
    return ctypes.CDLL(path_or_name, mode=mode)


def _libcodec2_candidates() -> list[Path]:
    """Return candidate paths for libcodec2.so without importing pycodec2.

    import pycodec2 loads the extension which already needs libcodec2.so.
    Searching sys.path on disk avoids that chicken-and-egg failure.
    """
    candidates: list[Path] = []
    seen: set[str] = set()

    def add(path: Path) -> None:
        key = str(path)
        if key in seen:
            return
        seen.add(key)
        candidates.append(path)

    explicit = Path(env_str("MESHCHAT_LIBCODEC2_PATH") or "")
    if explicit.is_file():
        add(explicit)

    for entry in sys.path:
        if not entry:
            continue
        root = Path(entry)
        add(root / "pycodec2" / "libcodec2.so")
        add(root / "chaquopy" / "lib" / "libcodec2.so")
        # Some Chaquopy layouts nest native libs under site-packages directly.
        add(root / "libcodec2.so")

    # Extracted APK native lib dirs (ABI-specific jniLibs sync target).
    for env_key in ("MESHCHAT_NATIVE_LIB_DIR", "ANDROID_NATIVE_LIBRARY_DIR"):
        native_dir = Path(env_str(env_key) or "")
        if native_dir.is_dir():
            add(native_dir / "libcodec2.so")

    return candidates


def _java_system_load_library(name: str = "codec2") -> bool:
    """Ask the Android runtime to load a jniLibs shared object by soname."""
    try:
        from java.lang import System as JavaSystem

        JavaSystem.loadLibrary(name)
        return True
    except Exception as exc:
        logger.debug("Java System.loadLibrary(%s) failed: %s", name, exc)
        return False


def _java_system_load_absolute(path: Path) -> bool:
    """Load an absolute .so path via Java System.load."""
    try:
        from java.lang import System as JavaSystem

        JavaSystem.load(str(path))
        return True
    except Exception as exc:
        logger.debug("Java System.load(%s) failed: %s", path, exc)
        return False


def ensure_codec2_native_library(*, force: bool = False) -> bool:
    """Preload libcodec2.so so import pycodec2 works on Android.

    Chaquopy installs chaquopy-libcodec2 separately from pycodec2. The
    extension module only declares a NEEDED entry for libcodec2.so. Without
    preloading or bundling the shared library next to pycodec2.so, imports
    fail at runtime with dlopen errors.

    Always prefer absolute-path loads with RTLD_GLOBAL even after a successful
    Java System.loadLibrary. On some Android or Chaquopy linker setups the
    Java load alone is not enough for the Python extension dlopen.
    """
    global _codec2_preload_attempted, _codec2_preload_error, _codec2_preload_ok

    if _codec2_preload_ok and not force:
        return True
    if _codec2_preload_attempted and not force and _codec2_preload_error is not None:
        # Previous attempt failed. Allow one more try when force=True only.
        return False

    _codec2_preload_attempted = True
    _codec2_preload_error = None

    if not _is_chaquopy_android():
        _codec2_preload_ok = True
        return True

    loaded_any = False
    if _java_system_load_library("codec2"):
        logger.info("Loaded Codec2 via Java System.loadLibrary(codec2)")
        loaded_any = True

    try:
        _cdll_load("libcodec2.so")
        loaded_any = True
    except OSError:
        pass

    last_error: str | None = None
    for lib_path in _libcodec2_candidates():
        if not lib_path.is_file():
            continue
        if _java_system_load_absolute(lib_path):
            loaded_any = True
            logger.info("Loaded Codec2 via Java System.load(%s)", lib_path)
        try:
            _cdll_load(str(lib_path))
            logger.info("Loaded Codec2 native library from %s", lib_path)
            loaded_any = True
            break
        except OSError as exc:
            last_error = f"{lib_path}: {exc}"

    if loaded_any:
        _codec2_preload_ok = True
        _codec2_preload_error = None
        return True

    _codec2_preload_ok = False
    _codec2_preload_error = last_error or "libcodec2.so not found on Android"
    logger.warning("Codec2 native preload failed: %s", _codec2_preload_error)
    return False


def _install_pycodec2_ctypes_fallback() -> tuple[bool, str | None]:
    """Install a ctypes pycodec2 stand-in when the Cython extension cannot load.

    Some Android vendor wheels ship an empty pycodec2.so (no PyInit). libcodec2.so
    is still present. Expose the same Codec2 API LXST expects via ctypes.
    """
    try:
        from meshchatx import pycodec2_ctypes

        ok, err = pycodec2_ctypes.probe()
        if not ok:
            return False, err
        # Drop a broken partial import so LXST picks up the stand-in.
        sys.modules.pop("pycodec2", None)
        sys.modules["pycodec2"] = pycodec2_ctypes
        logger.warning(
            "Using ctypes Codec2 fallback (native pycodec2 extension unavailable)",
        )
        return True, None
    except Exception as exc:
        return False, str(exc)


def probe_pycodec2() -> tuple[bool, str | None]:
    """Import pycodec2 after preload and report whether Codec2 works."""
    if _is_chaquopy_android() and not ensure_codec2_native_library():
        # Retry once in case native libs appeared after an early failed attempt.
        if not ensure_codec2_native_library(force=True):
            # Still try ctypes against whatever path we can find.
            return _install_pycodec2_ctypes_fallback()
    try:
        import pycodec2

        c2 = pycodec2.Codec2(1600)
        _ = c2.samples_per_frame()
        return True, None
    except Exception as exc:
        native_error = str(exc)
        # The ctypes fallback is not Android-only. pycodec2 ships no macOS
        # wheel, so a broken or missing extension elsewhere should also fall
        # back to plain libcodec2 instead of disabling Codec2.
        ok, fallback_error = _install_pycodec2_ctypes_fallback()
        if ok:
            return True, None
        return False, fallback_error or native_error


def ensure_lxst_codec2_binding() -> bool:
    """Ensure LXST.Codecs.Codec2 is bound after a successful pycodec2 probe.

    Soft-import patches set Codec2 to None when the first LXST.Codecs import
    fails. Reload Codecs after preload so telephony can use Codec2 modes.
    """
    ok, _err = probe_pycodec2()
    if not ok:
        return False
    try:
        codecs_mod = importlib.import_module("LXST.Codecs")

        if getattr(codecs_mod, "Codec2", None) is not None:
            return True
        codecs_mod = importlib.reload(codecs_mod)
        if getattr(codecs_mod, "Codec2", None) is None:
            return False
        # Refresh Telephony bindings that may have imported Codec2 as None.
        # Reloading the module would re-create the Telephone class and break
        # isinstance checks for callers holding the original class, so rebind
        # only the codec names Telephony imported from LXST.Codecs.
        try:
            telephony_mod = importlib.import_module("LXST.Primitives.Telephony")
            for _name in ("Raw", "Opus", "Codec2", "Null"):
                if hasattr(codecs_mod, _name):
                    setattr(telephony_mod, _name, getattr(codecs_mod, _name))
        except Exception as tel_exc:
            logger.debug("LXST Telephony Codec2 rebind skipped: %s", tel_exc)
        return True
    except Exception as exc:
        logger.warning("LXST Codec2 binding failed: %s", exc)
        return False


_opus_preload_error: str | None = None
_opus_preload_ok = False
_opus_preload_attempted = False

_OPUS_LOAD_ORDER = ("ogg", "opus", "opusfile")


def _opus_lib_candidates(name: str) -> list[Path]:
    """Return candidate paths for lib{name}.so without importing pyogg."""
    candidates: list[Path] = []
    seen: set[str] = set()

    def add(path: Path) -> None:
        key = str(path)
        if key in seen:
            return
        seen.add(key)
        candidates.append(path)

    for env_key in ("MESHCHAT_NATIVE_LIB_DIR", "ANDROID_NATIVE_LIBRARY_DIR"):
        native_dir = Path(env_str(env_key) or "")
        if native_dir.is_dir():
            add(native_dir / f"lib{name}.so")

    for entry in sys.path:
        if not entry:
            continue
        root = Path(entry)
        add(root / "chaquopy" / "lib" / f"lib{name}.so")
        add(root / f"lib{name}.so")

    return candidates


def ensure_opus_native_libraries(*, force: bool = False) -> bool:
    """Preload libogg/libopus/libopusfile so pyogg binds them on Android.

    ctypes.util.find_library cannot resolve anything on Android, so pyogg
    would report the Opus stack as missing even when the shared libraries
    are present. Loading them first with RTLD_GLOBAL in dependency order
    lets both the pyogg ctypes bindings and libopusfile's own NEEDED entries
    resolve. Returns True when libogg and libopus are available (libopusfile
    is best effort: voicemail decode degrades, live calls are unaffected).
    """
    global _opus_preload_attempted, _opus_preload_error, _opus_preload_ok

    if _opus_preload_ok and not force:
        return True
    if _opus_preload_attempted and not force and _opus_preload_error is not None:
        return False

    _opus_preload_attempted = True
    _opus_preload_error = None

    if not _is_chaquopy_android():
        _opus_preload_ok = True
        return True

    missing: list[str] = []
    for name in _OPUS_LOAD_ORDER:
        loaded = False
        if _java_system_load_library(name):
            logger.info("Loaded lib%s via Java System.loadLibrary", name)
            loaded = True
        try:
            _cdll_load(f"lib{name}.so")
            loaded = True
        except OSError:
            pass
        last_error: str | None = None
        for lib_path in _opus_lib_candidates(name):
            if not lib_path.is_file():
                continue
            if _java_system_load_absolute(lib_path):
                loaded = True
                logger.info("Loaded lib%s via Java System.load(%s)", name, lib_path)
            try:
                _cdll_load(str(lib_path))
                logger.info("Loaded lib%s native library from %s", name, lib_path)
                loaded = True
                break
            except OSError as exc:
                last_error = f"{lib_path}: {exc}"
        if not loaded:
            missing.append(name)
            if last_error:
                logger.warning("lib%s preload failed: %s", name, last_error)

    if "ogg" in missing or "opus" in missing:
        _opus_preload_ok = False
        _opus_preload_error = "missing opus stack libraries: " + ",".join(missing)
        logger.warning("Opus native preload failed: %s", _opus_preload_error)
        return False

    if "opusfile" in missing:
        logger.warning(
            "libopusfile preload failed; Opus call audio still works, "
            "voicemail/greeting decode may degrade",
        )

    _opus_preload_ok = True
    _opus_preload_error = None
    return True


def opus_preload_error() -> str | None:
    """Return the last Opus preload failure message, if any."""
    return _opus_preload_error


def reset_opus_preload_state_for_tests() -> None:
    """Clear Opus preload memoization (tests only)."""
    global _opus_preload_attempted, _opus_preload_error, _opus_preload_ok
    _opus_preload_attempted = False
    _opus_preload_ok = False
    _opus_preload_error = None


def codec2_preload_error() -> str | None:
    """Return the last preload failure message, if any."""
    return _codec2_preload_error


def reset_codec2_preload_state_for_tests() -> None:
    """Clear preload memoization (tests only)."""
    global _codec2_preload_attempted, _codec2_preload_error, _codec2_preload_ok
    _codec2_preload_attempted = False
    _codec2_preload_ok = False
    _codec2_preload_error = None
