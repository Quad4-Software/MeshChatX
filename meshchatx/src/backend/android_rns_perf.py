# SPDX-License-Identifier: 0BSD
"""Android-safe proc reads and Reticulum memory-trim patching."""

from __future__ import annotations

import importlib
import os
import sys


def _is_android() -> bool:
    return (
        hasattr(sys, "getandroidapilevel")
        or "ANDROID_ROOT" in os.environ
        or "ANDROID_ARGUMENT" in os.environ
    )


def read_proc_file_text(path: str, max_bytes: int = 16384) -> str | None:
    """Read a small proc file without TextIOWrapper's isatty/ioctl probe."""
    fd = None
    try:
        fd = os.open(path, os.O_RDONLY)
        data = os.read(fd, max_bytes)
    except OSError:
        return None
    finally:
        if fd is not None:
            try:
                os.close(fd)
            except OSError:
                pass
    return data.decode("utf-8", errors="replace")


def proc_status_kb_no_ioctl(*fields: str) -> dict[str, int]:
    """Parse /proc/self/status with the same missing-field contract as RNS."""
    values = dict.fromkeys(fields, -1)
    text = read_proc_file_text("/proc/self/status")
    if text is None:
        return values
    for line in text.splitlines():
        for field in fields:
            if not line.startswith(field):
                continue
            try:
                values[field] = int(line.split()[1])
            except (IndexError, ValueError):
                pass
    return values


def install_android_rns_trim_patch(
    transport_module=None,
    *,
    check_interval_s: float = 60.0,
) -> bool:
    """Install ioctl-free /proc reads and rate-limit RNS heap-trim RSS checks."""
    if transport_module is None:
        transport_module = sys.modules.get("RNS.Transport")
        if transport_module is None:
            try:
                transport_module = importlib.import_module("RNS.Transport")
            except Exception:
                return False

    if getattr(transport_module, "_meshchatx_android_trim_patched", False):
        return True

    if hasattr(transport_module, "_proc_status_kb"):
        transport_module._proc_status_kb = proc_status_kb_no_ioctl

    transport_cls = getattr(transport_module, "Transport", None)
    if hasattr(transport_module, "_trim_due") and transport_cls is not None:

        def _trim_due_rate_limited(now):
            if not transport_cls.mem_dirty:
                return None
            elapsed = now - transport_cls.last_mem_trim

            if transport_cls.mem_trim_gate_mb <= 0:
                if now > transport_cls.last_mem_trim + transport_cls.mem_trim_throttle:
                    return -1
                return None

            if elapsed < getattr(transport_module, "MEM_TRIM_FLOOR", 60):
                return None

            if transport_cls.last_trim_rss_kb < 0:
                return -1

            last_check = getattr(transport_cls, "_mcx_last_rss_check", 0.0)
            if now - last_check < check_interval_s:
                return None
            transport_cls._mcx_last_rss_check = now

            rss = proc_status_kb_no_ioctl("VmRSS")["VmRSS"]
            if rss < 0:
                if now > transport_cls.last_mem_trim + transport_cls.mem_trim_throttle:
                    return -1
                return None

            surplus = rss - transport_cls.last_trim_rss_kb
            if surplus >= transport_cls.mem_trim_gate_mb * 1024:
                return surplus
            return None

        transport_module._trim_due = _trim_due_rate_limited

    transport_module._meshchatx_android_trim_patched = True
    return True
