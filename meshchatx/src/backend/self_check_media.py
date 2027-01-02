# SPDX-License-Identifier: 0BSD

from __future__ import annotations

import os
import sys
from typing import Any

from meshchatx.src.backend.self_check_common import _status
from meshchatx.src.env_utils import env_str


def check_rnode_support() -> dict[str, str]:
    """Import rnode_support and verify transport classification helpers."""
    try:
        from meshchatx.src.backend import rnode_support as rn

        cases = (
            ({"port": "tcp://127.0.0.1"}, "tcp"),
            ({"port": "ble://aa:bb:cc:dd:ee:ff"}, "ble"),
            ({"port": "bt://MyRNode"}, "bluetooth_classic"),
            ({"port": "/dev/ttyUSB0"}, "serial"),
            ({"port": "", "allow_bluetooth": "true"}, "bluetooth_classic"),
            ({"ble_name": "MyRNode"}, "ble"),
        )
        for iface, expected in cases:
            got = rn._rnode_iface_transport(iface)
            if got != expected:
                return _status(
                    False,
                    f"transport for {iface!r} was {got!r}, expected {expected!r}",
                )
        if not rn.rnode_port_is_tcp("tcp://127.0.0.1"):
            return _status(False, "rnode_port_is_tcp rejected tcp://127.0.0.1")
        if rn.rnode_port_is_tcp("/dev/ttyUSB0"):
            return _status(False, "rnode_port_is_tcp accepted serial path")
        return _status(True)
    except Exception as exc:
        return _status(False, f"RNode support check failed: {exc}")


def check_bot_launcher() -> dict[str, str]:
    """Verify BotHandler launcher argv for frozen and unfrozen modes."""
    try:
        from unittest.mock import patch

        from meshchatx.src.backend.bot_handler import (
            _BOT_PROCESS_MODULE,
            _MESHCHATX_RUN_MODULE_FLAG,
            BotHandler,
        )

        handler = BotHandler.__new__(BotHandler)
        handler.runner_path = os.path.join("fake", "bot_process.py")

        with patch.object(BotHandler, "_is_frozen_executable", return_value=False):
            unfrozen = handler._resolve_bot_launcher()
        if unfrozen != [sys.executable, handler.runner_path]:
            return _status(False, f"Unexpected unfrozen launcher: {unfrozen!r}")

        with patch.object(BotHandler, "_is_frozen_executable", return_value=True):
            frozen = handler._resolve_bot_launcher()
        expected_frozen = [
            sys.executable,
            _MESHCHATX_RUN_MODULE_FLAG,
            _BOT_PROCESS_MODULE,
        ]
        if frozen != expected_frozen:
            return _status(False, f"Unexpected frozen launcher: {frozen!r}")
        return _status(True)
    except Exception as exc:
        return _status(False, f"Bot launcher check failed: {exc}")


def check_umsgpack_roundtrip() -> dict[str, str]:
    """Verify RNS.vendor.umsgpack pack/unpack roundtrip used by LXMF/RNS ratchet."""
    try:
        from RNS.vendor import umsgpack as msgpack
    except Exception as exc:
        return _status(False, f"RNS.vendor.umsgpack import failed: {exc}")

    payload = {
        "bytes": b"\x00\x01\x02\xff",
        "text": "meshchatx-umsgpack-ok",
        "number": 42,
        "flag": True,
        "empty": None,
        "list": [1, 2, "three"],
    }
    try:
        packed = msgpack.packb(payload)
        unpacked = msgpack.unpackb(packed)
    except Exception as exc:
        return _status(False, f"umsgpack roundtrip failed: {exc}")

    if unpacked != payload:
        return _status(False, f"umsgpack roundtrip mismatch: {unpacked!r}")
    return _status(True)


def check_cbor_roundtrip() -> dict[str, str]:
    """Verify the cborx-backed RRC codec encodes, decodes, and replays items."""
    try:
        from meshchatx.src.backend.rrc import protocol as rrc_protocol
    except Exception as exc:
        return _status(False, f"RRC protocol import failed: {exc}")

    payload = {
        0: 1,
        1: 20,
        2: b"\x00\x01\x02\xff\x03\x04\x05\x06",
        3: 1_700_000_000_000,
        4: b"\xaa" * 16,
        5: "selfcheck",
        6: "meshchatx-cbor-ok",
    }
    try:
        packed = rrc_protocol.encode(payload)
        unpacked = rrc_protocol.decode(packed)
        first, end = rrc_protocol.decode_item(packed + packed, 0)
        second, _ = rrc_protocol.decode_item(packed + packed, end)
    except Exception as exc:
        return _status(False, f"cbor roundtrip failed: {exc}")

    if unpacked != payload:
        return _status(False, f"cbor roundtrip mismatch: {unpacked!r}")
    if first != payload or second != payload:
        return _status(False, "cbor stream item decode mismatch")
    return _status(True)


def _lxst_filterlib_path() -> Any:
    """Return the expected LXST filterlib native artifact path if it exists."""
    import contextlib
    import importlib.util
    import sysconfig
    from pathlib import Path

    spec = importlib.util.find_spec("LXST")
    if spec is None or not spec.submodule_search_locations:
        return None
    root = Path(next(iter(spec.submodule_search_locations)))
    ext = sysconfig.get_config_var("EXT_SUFFIX") or ""

    if sys.platform == "win32":
        dll = root / "filterlib.dll"
        if dll.is_file():
            return dll

    # Android jniLibs copy in the app native library directory. Loading from
    # nativeLibraryDir also works on GrapheneOS with strict storage DCL
    # policies, where dlopen from writable app storage is blocked.
    for env_key in ("MESHCHAT_NATIVE_LIB_DIR", "ANDROID_NATIVE_LIBRARY_DIR"):
        native_dir = env_str(env_key)
        if not native_dir:
            continue
        candidate = Path(native_dir) / "liblxst_filterlib.so"
        if candidate.is_file():
            return candidate

    # Chaquopy ships LXST/filterlib.so as a lazily extracted asset. The spec
    # origin does not exist on disk until create_module runs, so trigger the
    # extraction before testing the path. Only accept origins inside the LXST
    # package root so a foreign installation cannot leak in when LXST itself
    # is mocked.
    try:
        filterlib_spec = importlib.util.find_spec("LXST.filterlib")
    except (ImportError, AttributeError, ValueError):
        filterlib_spec = None
    if filterlib_spec is not None and isinstance(filterlib_spec.origin, str):
        origin = Path(filterlib_spec.origin)
        try:
            origin.relative_to(root)
            in_root = True
        except ValueError:
            in_root = False
        if in_root:
            if not origin.exists():
                loader = getattr(filterlib_spec, "loader", None)
                create_module = getattr(loader, "create_module", None)
                if callable(create_module):
                    with contextlib.suppress(Exception):
                        create_module(filterlib_spec)
            if origin.is_file():
                return origin

    if ext:
        candidate = root / f"filterlib{ext}"
        if candidate.is_file():
            return candidate

    plain = root / "filterlib.so"
    if plain.is_file():
        return plain
    return None


def check_lxst_telephony() -> dict[str, str]:
    """Verify LXST, Telephone, Profiles, filterlib, and Codec2 load without crashing."""
    from meshchatx.src.backend.lxst_pyogg_ctypes_compat import (
        ensure_lxst_pyogg_ctypes_compat,
    )

    ensure_lxst_pyogg_ctypes_compat()

    try:
        from meshchatx import android_codec2

        android_codec2.ensure_opus_native_libraries()
    except Exception:
        pass

    try:
        filterlib_path = _lxst_filterlib_path()
        if filterlib_path is None:
            return _status(False, "LXST filterlib native artifact is missing")

        import LXST
        from LXST import Telephone

        if not callable(Telephone):
            return _status(False, "LXST.Telephone is not a callable class")

        from LXST.Primitives.Telephony import Profiles

        profiles = Profiles.available_profiles()
        modes = Profiles.available_modes()
        if not profiles:
            return _status(False, "Profiles.available_profiles() returned empty")
        if not modes:
            return _status(False, "Profiles.available_modes() returned empty")

        if not getattr(LXST.Filters, "USE_NATIVE_FILTERS", False):
            return _status(
                False,
                "LXST filterlib native did not load (USE_NATIVE_FILTERS is False)",
            )

        try:
            from meshchatx import android_codec2

            android_codec2.ensure_lxst_codec2_binding()
        except Exception:
            pass

        from LXST.Codecs.libs.pyogg import opus as _pyogg_opus

        libopus = getattr(_pyogg_opus, "libopus", None)
        if libopus is None:
            try:
                from meshchatx import android_codec2 as _ac2

                on_android = _ac2._is_chaquopy_android()
            except Exception:
                on_android = False
            if on_android:
                return _status(
                    False,
                    "LXST Opus native library (libopus) is missing",
                )
        else:
            try:
                import types as _types

                import numpy as np
                from LXST.Codecs import Opus as _Opus

                opus_codec = _Opus(profile=_Opus.PROFILE_VOICE_MEDIUM)
                samplerate = opus_codec.output_samplerate
                opus_codec.source = _types.SimpleNamespace(samplerate=samplerate)
                opus_codec.sink = _types.SimpleNamespace(
                    samplerate=samplerate,
                    channels=opus_codec.output_channels,
                )
                samples = int(samplerate * 0.02)
                frame = np.zeros(
                    (samples, opus_codec.input_channels),
                    dtype=np.float32,
                )
                encoded = opus_codec.encode(frame)
                if not encoded:
                    return _status(False, "LXST Opus encode returned no bytes")
                decoded = opus_codec.decode(encoded)
                if decoded is None or decoded.shape[0] == 0:
                    return _status(False, "LXST Opus decode returned no samples")
            except Exception as exc:
                return _status(False, f"LXST Opus encode/decode failed: {exc}")

        from LXST.Codecs import Codec2

        if Codec2 is None:
            return _status(
                True,
                "LXST Codec2 is not installed. Telephony will use Opus profiles",
            )

        try:
            codec2 = Codec2(mode=Codec2.CODEC2_1600)
        except Exception as exc:
            return _status(False, f"LXST Codec2 construction failed: {exc}")

        try:
            import numpy as np

            spf = codec2.c2.samples_per_frame()
            pcm = (0.1 * np.sin(np.linspace(0, 8 * np.pi, spf))).astype(np.float32)
            pcm_i16 = (pcm * 32767.0).astype(np.int16)
            encoded = codec2.c2.encode(pcm_i16)
            if len(encoded) != codec2.c2.bytes_per_frame():
                return _status(
                    False,
                    f"LXST Codec2 encode size mismatch: {len(encoded)} bytes",
                )
            decoded = codec2.c2.decode(encoded)
            if len(decoded) != spf:
                return _status(
                    False,
                    f"LXST Codec2 decode size mismatch: {len(decoded)} samples",
                )
        except Exception as exc:
            return _status(False, f"LXST Codec2 encode/decode failed: {exc}")

        return _status(True)
    except Exception as exc:
        return _status(False, f"LXST telephony check failed: {exc}")


def _sine_wav_bytes(duration: float = 0.1, samplerate: int = 48000) -> bytes:
    """Return a tiny mono WAV with a 440 Hz sine tone."""
    import io
    import math
    import struct
    import wave

    n = max(1, int(samplerate * duration))
    with io.BytesIO() as out:
        with wave.open(out, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(samplerate)
            samples = (
                int(32767 * math.sin(2 * math.pi * 440 * i / samplerate))
                for i in range(n)
            )
            wf.writeframes(struct.pack(f"<{n}h", *samples))
        return out.getvalue()


def check_miniaudio_decode() -> dict[str, str]:
    """Verify miniaudio can import and decode a WAV without crashing."""
    try:
        import miniaudio
    except Exception as exc:
        return _status(False, f"miniaudio import failed: {exc}")

    try:
        decoded = miniaudio.decode(
            _sine_wav_bytes(),
            output_format=miniaudio.SampleFormat.SIGNED16,
        )
    except Exception as exc:
        return _status(False, f"miniaudio decode failed: {exc}")

    if not decoded or decoded.num_frames <= 0 or decoded.nchannels <= 0:
        return _status(False, "miniaudio decode returned empty frames")
    return _status(True)


def check_audio_codec_roundtrip() -> dict[str, str]:
    """Verify audio_codec can write and read an OGG/Opus file.

    This exercises pyogg/libopus/libogg plus miniaudio/LXST fallback decoders.
    Reports skipped when the opus system libraries are not installed, which
    happens on hosts (CI images, minimal containers) without libopusfile.
    """
    import tempfile

    from meshchatx.src.backend import audio_codec
    from meshchatx.src.backend.lxst_pyogg_ctypes_compat import (
        ensure_lxst_pyogg_ctypes_compat,
    )

    ensure_lxst_pyogg_ctypes_compat()
    try:
        from meshchatx import android_codec2

        android_codec2.ensure_opus_native_libraries()
    except Exception:
        pass

    try:
        from LXST.Codecs.libs.pyogg import opus as _pyogg_opus
    except ImportError:
        return {
            "status": "skipped",
            "reason": "pyogg codec bindings not installed",
        }
    if getattr(_pyogg_opus, "libopus", None) is None:
        return {
            "status": "skipped",
            "reason": "libopus system library not available",
        }

    try:
        with tempfile.TemporaryDirectory() as tmp:
            out_path = os.path.join(tmp, "silence.opus")
            audio_codec.write_silence_ogg_opus(
                out_path,
                seconds=0.1,
                samplerate=48000,
                channels=1,
            )
            decoded = audio_codec.decode_audio(out_path)
    except Exception as exc:
        if getattr(_pyogg_opus, "libopusfile", None) is None and (
            "could not decode with" in str(exc)
        ):
            return {
                "status": "skipped",
                "reason": "libopusfile not available. Decode unsupported",
            }
        return _status(False, f"audio codec roundtrip failed: {exc}")

    if decoded is None or decoded.samples.shape[0] == 0:
        return _status(False, "audio codec decode returned empty frames")
    if decoded.samplerate != 48000 or decoded.channels != 1:
        return _status(
            False,
            f"audio codec decode mismatch: {decoded.samplerate} Hz, "
            f"{decoded.channels} channels",
        )
    return _status(True)


def check_translation_pack_import() -> dict[str, str]:
    """Verify TranslationPackManager can extract and register a minimal pack archive."""
    import tempfile
    import zipfile

    from meshchatx.src.backend.translation_pack_manager import (
        TranslationPackManager,
    )

    try:
        with tempfile.TemporaryDirectory() as tmp:
            storage = os.path.join(tmp, "storage")
            manager = TranslationPackManager(storage)
            archive = os.path.join(tmp, "test.zip")
            with zipfile.ZipFile(archive, "w") as zf:
                zf.writestr("enes/model.enes", b"model")
                zf.writestr("enes/lex.enes.enes", b"lex")
                zf.writestr("enes/vocab.enes.enes", b"vocab")
            pairs = manager.import_archive(archive)
            if pairs != ["enes"]:
                return _status(
                    False,
                    f"unexpected imported pairs: {pairs!r}",
                )
            installed = manager.list_installed()
            if not installed or installed[0].get("pair") != "enes":
                return _status(
                    False,
                    f"translation pack not listed: {installed!r}",
                )
    except Exception as exc:
        return _status(False, f"translation pack import failed: {exc}")
    return _status(True)
