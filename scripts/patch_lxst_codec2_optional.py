#!/usr/bin/env python3
# SPDX-License-Identifier: 0BSD
"""Make LXST Codec2 import optional so missing libcodec2 does not break telephony.

Upstream LXST 0.5.x imports Codec2 unconditionally in Codecs/__init__.py.
When pycodec2/libcodec2 is missing, that raises and prevents Opus profiles
and the whole Telephone stack from loading. Android wheels already soft-import
Codec2. This patch applies the same guard to a site-packages install.

Also guards the LXST 0.6.0 wants_destination_type() call in Telephony.py:
it dereferences Reticulum.get_instance() unconditionally, which crashes
Telephone construction when no Reticulum instance exists yet.

LXST 0.6.2 adds STREAM_BALANCED and STREAM_HIGH Opus profiles to
Telephone.get_codec. Both layouts are patched. The stream branches stay
Opus and do not require Codec2.

Idempotent. Safe to run after every uv sync / pip install.
"""

from __future__ import annotations

import importlib.metadata
import sys
from pathlib import Path

_CODECS_MARKER = "# meshchatx-lxst-codec2-optional (do not remove)\n"

_CODECS_INIT = """# Copyright 2024-2026, Mark Qvist
# meshchatx-lxst-codec2-optional (do not remove)

from .Codec import CodecError as CodecError
from .Codec import Codec as Codec
from .Codec import Null as Null
from .Raw import Raw as Raw
from .Opus import Opus as Opus

_CODEC2_IMPORT_ERROR = None
try:
    from .Codec2 import Codec2 as Codec2
except Exception as _codec2_exc:
    Codec2 = None
    _CODEC2_IMPORT_ERROR = _codec2_exc

NULL   = 0xFF
RAW    = 0x00
OPUS   = 0x01
CODEC2 = 0x02

def _raise_codec2_unavailable():
    if _CODEC2_IMPORT_ERROR is not None:
        raise CodecError(f"Codec2 backend unavailable: {_CODEC2_IMPORT_ERROR}")
    raise CodecError("Codec2 backend unavailable")

def codec_header_byte(codec):
    if codec == Raw:
        return RAW.to_bytes()
    elif codec == Opus:
        return OPUS.to_bytes()
    elif Codec2 is not None and codec == Codec2:
        return CODEC2.to_bytes()

    raise TypeError(f"No header mapping for codec type {codec}")

def codec_type(header_byte):
    if header_byte == RAW:
        return Raw
    elif header_byte == OPUS:
        return Opus
    elif header_byte == CODEC2:
        if Codec2 is None:
            _raise_codec2_unavailable()
        return Codec2
"""

_OLD_GET_CODEC = """    @staticmethod
    def get_codec(profile):
        if   profile == Profiles.BANDWIDTH_ULTRA_LOW: return Codec2(mode=Codec2.CODEC2_700C)
        elif profile == Profiles.BANDWIDTH_VERY_LOW:  return Codec2(mode=Codec2.CODEC2_1600)
        elif profile == Profiles.BANDWIDTH_LOW:       return Codec2(mode=Codec2.CODEC2_3200)
        elif profile == Profiles.QUALITY_MEDIUM:      return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
        elif profile == Profiles.QUALITY_HIGH:        return Opus(profile=Opus.PROFILE_VOICE_HIGH)
        elif profile == Profiles.QUALITY_MAX:         return Opus(profile=Opus.PROFILE_VOICE_MAX)
        elif profile == Profiles.LATENCY_LOW:         return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
        elif profile == Profiles.LATENCY_ULTRA_LOW:   return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
        else:                                         return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
"""

_NEW_GET_CODEC = """    @staticmethod
    def get_codec(profile):
        if Codec2 is not None:
            if   profile == Profiles.BANDWIDTH_ULTRA_LOW: return Codec2(mode=Codec2.CODEC2_700C)
            elif profile == Profiles.BANDWIDTH_VERY_LOW:  return Codec2(mode=Codec2.CODEC2_1600)
            elif profile == Profiles.BANDWIDTH_LOW:       return Codec2(mode=Codec2.CODEC2_3200)
        if   profile == Profiles.QUALITY_MEDIUM:      return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
        elif profile == Profiles.QUALITY_HIGH:        return Opus(profile=Opus.PROFILE_VOICE_HIGH)
        elif profile == Profiles.QUALITY_MAX:         return Opus(profile=Opus.PROFILE_VOICE_MAX)
        elif profile == Profiles.LATENCY_LOW:         return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
        elif profile == Profiles.LATENCY_ULTRA_LOW:   return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
        else:                                         return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
"""

# LXST 0.6.2 inserts two Opus audio profiles before the default branch.
_OLD_GET_CODEC_STREAM = """    @staticmethod
    def get_codec(profile):
        if   profile == Profiles.BANDWIDTH_ULTRA_LOW: return Codec2(mode=Codec2.CODEC2_700C)
        elif profile == Profiles.BANDWIDTH_VERY_LOW:  return Codec2(mode=Codec2.CODEC2_1600)
        elif profile == Profiles.BANDWIDTH_LOW:       return Codec2(mode=Codec2.CODEC2_3200)
        elif profile == Profiles.QUALITY_MEDIUM:      return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
        elif profile == Profiles.QUALITY_HIGH:        return Opus(profile=Opus.PROFILE_VOICE_HIGH)
        elif profile == Profiles.QUALITY_MAX:         return Opus(profile=Opus.PROFILE_VOICE_MAX)
        elif profile == Profiles.LATENCY_LOW:         return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
        elif profile == Profiles.LATENCY_ULTRA_LOW:   return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
        elif profile == Profiles.STREAM_BALANCED:     return Opus(profile=Opus.PROFILE_AUDIO_MEDIUM)
        elif profile == Profiles.STREAM_HIGH:         return Opus(profile=Opus.PROFILE_AUDIO_HIGH)
        else:                                         return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
"""

_NEW_GET_CODEC_STREAM = """    @staticmethod
    def get_codec(profile):
        if Codec2 is not None:
            if   profile == Profiles.BANDWIDTH_ULTRA_LOW: return Codec2(mode=Codec2.CODEC2_700C)
            elif profile == Profiles.BANDWIDTH_VERY_LOW:  return Codec2(mode=Codec2.CODEC2_1600)
            elif profile == Profiles.BANDWIDTH_LOW:       return Codec2(mode=Codec2.CODEC2_3200)
        if   profile == Profiles.QUALITY_MEDIUM:      return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
        elif profile == Profiles.QUALITY_HIGH:        return Opus(profile=Opus.PROFILE_VOICE_HIGH)
        elif profile == Profiles.QUALITY_MAX:         return Opus(profile=Opus.PROFILE_VOICE_MAX)
        elif profile == Profiles.LATENCY_LOW:         return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
        elif profile == Profiles.LATENCY_ULTRA_LOW:   return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
        elif profile == Profiles.STREAM_BALANCED:     return Opus(profile=Opus.PROFILE_AUDIO_MEDIUM)
        elif profile == Profiles.STREAM_HIGH:         return Opus(profile=Opus.PROFILE_AUDIO_HIGH)
        else:                                         return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
"""

_GET_CODEC_PATCHES = (
    (_OLD_GET_CODEC, _NEW_GET_CODEC),
    (_OLD_GET_CODEC_STREAM, _NEW_GET_CODEC_STREAM),
)


def apply_get_codec_patch(tel_text: str) -> str | None:
    """Return patched Telephony source.

    None means the get_codec layout is not one this script knows.
    Already guarded source is returned unchanged.
    """
    if "if Codec2 is not None:" in tel_text and "BANDWIDTH_ULTRA_LOW" in tel_text:
        return tel_text
    for old, new in _GET_CODEC_PATCHES:
        if old in tel_text:
            return tel_text.replace(old, new, 1)
    return None


# LXST 0.6.0 declares destination-type interest for RNS 1.6 announce
# filtering, but calls Reticulum.get_instance() unguarded. With no live
# Reticulum (tests, diagnostics, early init) that raises AttributeError and
# Telephone cannot be constructed at all. Skip the declaration when no
# instance exists; there is no network to declare interest to anyway.
_RET_GUARD_MARKER = "_reticulum_instance = RNS.Reticulum.get_instance()"
_UNGUARDED_WANTS = (
    "        RNS.Reticulum.get_instance().wants_destination_type("
    'f"{APP_NAME}.{PRIMITIVE_NAME}")\n'
)
_GUARDED_WANTS = (
    "        _reticulum_instance = RNS.Reticulum.get_instance()\n"
    "        if _reticulum_instance is not None:\n"
    "            _reticulum_instance.wants_destination_type("
    'f"{APP_NAME}.{PRIMITIVE_NAME}")\n'
)


def _lxst_file(*parts: str) -> Path | None:
    try:
        dist = importlib.metadata.distribution("lxst")
    except importlib.metadata.PackageNotFoundError:
        return None
    for rel in dist.files or ():
        if tuple(rel.parts[-len(parts) :]) == parts:
            return Path(dist.locate_file(rel))
    return None


def main() -> int:
    codecs_init = _lxst_file("Codecs", "__init__.py")
    telephony = _lxst_file("Primitives", "Telephony.py")
    if codecs_init is None:
        print(
            "patch_lxst_codec2_optional: lxst not installed, nothing to do",
            file=sys.stderr,
        )
        return 0

    codecs_text = codecs_init.read_text(encoding="utf-8")
    if _CODECS_MARKER not in codecs_text:
        codecs_init.write_text(_CODECS_INIT, encoding="utf-8")
        print(f"patch_lxst_codec2_optional: patched Codecs/__init__.py ({codecs_init})")
    else:
        print(f"patch_lxst_codec2_optional: Codecs already patched ({codecs_init})")

    if telephony is None:
        print(
            "patch_lxst_codec2_optional: Telephony.py not found",
            file=sys.stderr,
        )
        return 1

    tel_text = telephony.read_text(encoding="utf-8")
    patched = apply_get_codec_patch(tel_text)
    if patched is None:
        print(
            "patch_lxst_codec2_optional: unexpected Telephony get_codec layout. "
            f"manual check required ({telephony})",
            file=sys.stderr,
        )
        return 1
    if patched == tel_text:
        print(
            f"patch_lxst_codec2_optional: Telephony get_codec already guarded ({telephony})",
        )
    else:
        telephony.write_text(patched, encoding="utf-8")
        print(f"patch_lxst_codec2_optional: patched Telephony get_codec ({telephony})")

    # Guard the RNS 1.6 destination-type declaration so Telephone() survives
    # without a live Reticulum instance. Runs on every invocation, including
    # when get_codec was already patched by an older script revision.
    tel_text = telephony.read_text(encoding="utf-8")
    if _RET_GUARD_MARKER in tel_text:
        print(
            "patch_lxst_codec2_optional: Telephony reticulum guard already applied "
            f"({telephony})"
        )
    elif _UNGUARDED_WANTS in tel_text:
        telephony.write_text(
            tel_text.replace(_UNGUARDED_WANTS, _GUARDED_WANTS, 1),
            encoding="utf-8",
        )
        print(
            "patch_lxst_codec2_optional: patched Telephony reticulum guard "
            f"({telephony})"
        )
    else:
        # Older LXST has no wants_destination_type call; newer upstream may
        # have guarded or removed it. Either way there is nothing to do.
        print(
            "patch_lxst_codec2_optional: no unguarded wants_destination_type "
            f"call found ({telephony})"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
