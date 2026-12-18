# SPDX-License-Identifier: 0BSD

"""Telephony get_codec patch accepts LXST 0.6.0 and 0.6.2 layouts."""

import importlib.util
from pathlib import Path

_SCRIPT = (
    Path(__file__).resolve().parents[2] / "scripts" / "patch_lxst_codec2_optional.py"
)
_spec = importlib.util.spec_from_file_location("patch_lxst_codec2_optional", _SCRIPT)
mod = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(mod)


def test_patches_lxst_060_get_codec():
    patched = mod.apply_get_codec_patch("header\n" + mod._OLD_GET_CODEC + "tail\n")
    assert patched is not None
    assert "if Codec2 is not None:" in patched
    assert "STREAM_BALANCED" not in patched
    assert mod.apply_get_codec_patch(patched) == patched


def test_patches_lxst_062_stream_profiles():
    patched = mod.apply_get_codec_patch(
        "header\n" + mod._OLD_GET_CODEC_STREAM + "tail\n"
    )
    assert patched is not None
    assert "if Codec2 is not None:" in patched
    assert "Profiles.STREAM_BALANCED" in patched
    assert "Profiles.STREAM_HIGH" in patched
    assert "PROFILE_AUDIO_MEDIUM" in patched
    assert "PROFILE_AUDIO_HIGH" in patched
    assert mod.apply_get_codec_patch(patched) == patched


def test_unknown_get_codec_layout_is_rejected():
    assert (
        mod.apply_get_codec_patch("def get_codec(profile):\n    return None\n") is None
    )
