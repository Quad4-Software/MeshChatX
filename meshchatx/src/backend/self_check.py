# SPDX-License-Identifier: 0BSD

"""Headless / Settings self-check helpers for critical cross-platform diagnostics."""

from __future__ import annotations

import json
import subprocess
import sys
from collections.abc import Callable

from meshchatx.src.backend import self_check_environment as _self_check_environment
from meshchatx.src.backend import self_check_probe as _self_check_probe  # noqa: F401
from meshchatx.src.backend.self_check_common import (
    _MESHCHATX_RUN_MODULE_FLAG,
    _SELF_CHECK_PROBE_MODULE,
    _status,
)
from meshchatx.src.backend.self_check_common import (
    SELF_CHECK_LABELS as SELF_CHECK_LABELS,
)
from meshchatx.src.backend.self_check_environment import (
    _is_frozen_executable,
)
from meshchatx.src.backend.self_check_media import (
    check_audio_codec_roundtrip,
    check_lxst_telephony,
    check_miniaudio_decode,
)


def check_public_assets(public_path_fn: Callable[[str], str]) -> dict[str, str]:
    mod = _self_check_environment
    sc = sys.modules[__name__]
    orig_frozen = mod._is_frozen_executable
    orig_frontend = mod._frontend_source_available
    mod._is_frozen_executable = sc._is_frozen_executable
    mod._frontend_source_available = sc._frontend_source_available
    try:
        return mod.check_public_assets(public_path_fn)
    finally:
        mod._is_frozen_executable = orig_frozen
        mod._frontend_source_available = orig_frontend


def check_subprocess_spawn() -> dict[str, str]:
    mod = _self_check_environment
    sc = sys.modules[__name__]
    orig_frozen = mod._is_frozen_executable
    orig_subprocess = mod.subprocess
    mod._is_frozen_executable = sc._is_frozen_executable
    mod.subprocess = sc.subprocess
    try:
        return mod.check_subprocess_spawn()
    finally:
        mod._is_frozen_executable = orig_frozen
        mod.subprocess = orig_subprocess


_PROBE_RESULT_PREFIX = "SELF_CHECK_JSON:"

# Native-code checks that can hard-crash the interpreter when host codec
# libraries are missing or mismatched. They run in a probe subprocess via
# run_isolated so a segfault reports as a failed row instead of killing
# the entire self-check.
_PROBE_CHECKS = {
    "lxst_telephony": check_lxst_telephony,
    "audio_codec_roundtrip": check_audio_codec_roundtrip,
    "miniaudio_decode": check_miniaudio_decode,
}


def run_probe(name: str) -> dict[str, str]:
    """Run a named check in this process (invoked by the probe subprocess)."""
    fn = _PROBE_CHECKS.get(name)
    if fn is None:
        return _status(False, f"unknown self-check probe: {name}")
    try:
        result = fn()
    except Exception as exc:
        return _status(False, f"{name} probe failed: {exc}")
    if not isinstance(result, dict) or "status" not in result:
        return _status(False, f"{name} probe returned invalid result")
    return result


def run_isolated(name: str, timeout: float = 120.0) -> dict[str, str]:
    """Run a probe-registered check in a subprocess and return its status."""
    if _is_frozen_executable():
        cmd = [
            sys.executable,
            _MESHCHATX_RUN_MODULE_FLAG,
            _SELF_CHECK_PROBE_MODULE,
            "--check",
            name,
        ]
    else:
        cmd = [
            sys.executable,
            "-m",
            _SELF_CHECK_PROBE_MODULE,
            "--check",
            name,
        ]
    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
            stdin=subprocess.DEVNULL,
        )
    except subprocess.TimeoutExpired:
        return _status(False, f"{name} probe timed out")
    except OSError as exc:
        return _status(False, f"{name} probe could not start: {exc}")
    for line in (proc.stdout or "").splitlines():
        if not line.startswith(_PROBE_RESULT_PREFIX):
            continue
        try:
            result = json.loads(line[len(_PROBE_RESULT_PREFIX) :])
        except ValueError:
            continue
        if isinstance(result, dict) and "status" in result:
            return {
                "status": str(result["status"]),
                "reason": str(result.get("reason") or ""),
            }
    detail = (proc.stderr or proc.stdout or "")[-300:]
    return _status(False, f"{name} probe exited rc={proc.returncode} {detail}")
