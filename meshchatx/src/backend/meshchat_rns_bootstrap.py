# SPDX-License-Identifier: 0BSD AND MIT

import configparser
import logging
import os
import signal
import sys
import threading

import RNS

from meshchatx.src.backend.constants import API_V1_PREFIX
from meshchatx.src.backend.meshchat_utils import normalize_identity_storage_hash
from meshchatx.src.backend.rns_startup_recovery import create_reticulum_with_recovery
from meshchatx.src.env_utils import env_bool, env_str
from meshchatx.src.path_utils import atomic_write_bytes

log_dir = None


def _truncated_hash32_hex_ok(value: str | None) -> bool:
    """32 lowercase hex chars (Reticulum truncated hash) without relying on live RNS constants."""
    return bool(normalize_identity_storage_hash(value))


def _atomic_copy_identity_file(src: str, dst: str) -> None:
    """Copy an identity file atomically (tmp + fsync + rename).

    shutil.copy2 truncates the destination in place, so a crash mid-copy
    leaves a torn identity file. Identity files carry private keys, so
    they are written with private 0o600 permissions.
    """
    with open(src, "rb") as handle:
        data = handle.read()
    atomic_write_bytes(dst, data, mode=0o600)


_INTERFACE_STATS_RPC_TIMEOUT_S = 5.0
_INTERFACE_STATS_CACHE_S = 2.0

_FAILED_PATH_REFRESH_COOLDOWN_S = 60.0
_FAILED_PATH_REFRESH_WINDOW_S = 60.0
_FAILED_PATH_REFRESH_MAX_PER_WINDOW = 10

_RNS_LINK_RESPONSE_MAX_BYTES = 64 * 1024 * 1024

_RELATED_HASH_CACHE_TTL_S = 60.0
_RELATED_HASH_CACHE_MAX = 256


def _parse_rns_loglevel_value(raw: str | None) -> int | None:
    if not raw or not str(raw).strip():
        return None
    raw = str(raw).strip().lower()
    named = {
        "none": RNS.LOG_NONE,
        "critical": RNS.LOG_CRITICAL,
        "error": RNS.LOG_ERROR,
        "warning": RNS.LOG_WARNING,
        "notice": RNS.LOG_NOTICE,
        "verbose": RNS.LOG_VERBOSE,
        "debug": RNS.LOG_DEBUG,
        "extreme": RNS.LOG_EXTREME,
    }
    if raw in named:
        return named[raw]
    try:
        return int(raw)
    except ValueError:
        return None


def _resolve_rns_loglevel(cli_override: str | None) -> int | None:
    if cli_override is not None and str(cli_override).strip():
        return _parse_rns_loglevel_value(cli_override)
    return _parse_rns_loglevel_value(env_str("MESHCHAT_RNS_LOG_LEVEL"))


_rns_bridge_logger = logging.getLogger("meshchatx.rns")


def _rns_log_to_python_logging(logstring: str) -> None:
    """Forward already-formatted RNS log lines into the MeshChatX logger."""
    try:
        _rns_bridge_logger.info("%s", logstring)
    except Exception:
        pass


def _resolve_rns_logdest():
    """Choose RNS log destination.

    When a writable log_dir exists, default to a callback into Python logging
    so RNS output shares SafeRotatingFileHandler and does not flood Docker
    stdout. Set MESHCHAT_RNS_LOG_DEST=stdout to keep the RNS console default.
    """
    raw = (env_str("MESHCHAT_RNS_LOG_DEST") or "").strip().lower()
    if raw in ("stdout", "console", "stderr"):
        return None
    if raw in ("", "logging", "callback", "file") and log_dir:
        return _rns_log_to_python_logging
    return None


def _restore_rns_console_logging_after_reticulum_init(app) -> None:
    """Undo shutdown side effects from RNS.Reticulum.exit_handler.

    That handler sets RNS.loglevel to LOG_NONE and points sys.stdout /
    sys.stderr at os.devnull. Without this, hot reload appears to stop all
    announce traffic logging even though interfaces are up.

    When no CLI or MESHCHAT_RNS_LOG_LEVEL value applies and the level is still
    LOG_NONE after reading config, fall back to LOG_WARNING so notices are
    visible. Explicit none in the environment remains respected.
    """
    try:
        if hasattr(sys, "__stdout__"):
            sys.stdout = sys.__stdout__
        if hasattr(sys, "__stderr__"):
            sys.stderr = sys.__stderr__
    except Exception:
        pass
    resolved = _resolve_rns_loglevel(getattr(app, "_rns_loglevel_cli", None))
    if resolved is None and RNS.loglevel == RNS.LOG_NONE:
        RNS.loglevel = RNS.LOG_WARNING


_DISCOVERY_THRESHOLD_CONFIG = (
    ("interface_discovery_unknown_after_days", "THRESHOLD_UNKNOWN", 24 * 60 * 60),
    ("interface_discovery_stale_after_days", "THRESHOLD_STALE", 3 * 24 * 60 * 60),
    ("interface_discovery_remove_after_days", "THRESHOLD_REMOVE", 7 * 24 * 60 * 60),
)


def _apply_interface_discovery_thresholds(config_dir: str):
    """Set InterfaceDiscovery aging thresholds from reticulum config keys.

    The keys are named with a _days suffix and accept float values. RNS
    ignores unknown reticulum section options, so they live safely in the
    same config file. Defaults match RNS when the keys are unset.
    """
    try:
        from RNS.Discovery import InterfaceDiscovery

        cfg = configparser.ConfigParser()
        cfg.read(os.path.join(config_dir, "config"), encoding="utf-8")
        section = cfg["reticulum"] if cfg.has_section("reticulum") else {}
    except Exception:
        section = {}
    for key, attr, default_seconds in _DISCOVERY_THRESHOLD_CONFIG:
        seconds = default_seconds
        raw = section.get(key)
        if raw is not None and str(raw).strip() != "":
            try:
                days = float(str(raw).strip())
                if days > 0:
                    seconds = days * 86400.0
            except (TypeError, ValueError):
                pass
        try:
            setattr(InterfaceDiscovery, attr, seconds)
        except Exception:
            pass


def _apply_stamp_env_overrides() -> None:
    """Apply opt-in stamp override for test stacks.

    MESHCHAT_RNS_DISABLE_STAMPS=1 restores the RNS 1.6.0 defaults and skips
    PoW stamps on announces and path requests. E2E stacks enable it so
    loopback peers do not burn seconds per request on small CI runners.
    Production launches never set it. RNS 1.6.2 enforces stamps by default,
    so the override also relaxes enforcement or the stack would drop its own
    unstamped traffic.
    """
    if env_bool("MESHCHAT_RNS_DISABLE_STAMPS"):
        RNS.Transport.STAMP_DESTINATIONS = False
        RNS.Transport.STAMP_PRS = False
        RNS.Transport.STAMPS_ENFORCED = False
        RNS.Transport.LR_STAMPS_ENFORCED = False


def _from_meshchat(name):
    # Tests patch these names on meshchatx.meshchat. Look them up there.
    import meshchatx.meshchat as meshchat_mod

    return getattr(meshchat_mod, name)


def _create_reticulum_instance(
    config_dir: str,
    loglevel: int | None = None,
    logdest=None,
):
    """Construct RNS.Reticulum even when called off the main thread.

    Reticulum registers SIGINT/SIGTERM handlers in __init__. Python only allows
    signal.signal on the main thread, so deferred network setup must skip that
    registration when running in a background worker and install handlers later.

    On failure, progressively disables risky interfaces (I2P, unsupported RNode,
    AutoInterface, etc.) and retries so Android/desktop can recover without
    wiping app data or the whole .reticulum tree. RNS.panic is contained
    so it cannot os._exit the MeshChatX process.
    """
    kwargs = {}
    if loglevel is not None:
        kwargs["loglevel"] = loglevel
    resolved_logdest = (
        logdest if logdest is not None else _from_meshchat("_resolve_rns_logdest")()
    )
    if resolved_logdest is not None:
        kwargs["logdest"] = resolved_logdest

    def _construct():
        _from_meshchat("_apply_interface_discovery_thresholds")(config_dir)
        _from_meshchat("_apply_stamp_env_overrides")()
        if threading.current_thread() is threading.main_thread():
            return RNS.Reticulum(config_dir, **kwargs)

        real_signal = signal.signal

        def _signal_allow_non_main(signum, handler):
            try:
                return real_signal(signum, handler)
            except ValueError:
                return signal.getsignal(signum)

        signal.signal = _signal_allow_non_main
        try:
            return RNS.Reticulum(config_dir, **kwargs)
        finally:
            signal.signal = real_signal

    reticulum = create_reticulum_with_recovery(
        config_dir,
        construct=_construct,
    )
    from meshchatx.src.backend.announce_ingress import want_listened_destination_types

    want_listened_destination_types()
    return reticulum


def _install_reticulum_signal_handlers() -> bool:
    """Install MeshChat SIGINT/SIGTERM handlers (flush DB, then GracefulExit).

    Must run on the main thread. Replaces raw RNS handlers that used to call
    RNS.exit / os._exit and skip SQLite WAL checkpoint.
    """
    from meshchatx.src.backend.lifecycle.signal_shutdown import (
        install_meshchat_signal_handlers,
    )

    return install_meshchat_signal_handlers(force=True)


def _csrf_exempt_path(path: str) -> bool:
    return path == f"{API_V1_PREFIX}/auth/csrf"


def _linux_pulse_server_present() -> bool:
    """True when a PulseAudio server endpoint exists on Linux.

    LXST's Linux backend talks to PulseAudio through libpulse. On hosts
    with no audio server the frozen build can abort inside
    ``pa_operation_unref(NULL)`` because cx_Freeze optimize=2 strips the
    asserts LXST relies on for control flow. When no server endpoint
    exists the probe is skipped entirely so startup cannot abort.
    """
    if env_str("PULSE_SERVER"):
        return True
    candidates = []
    xdg_runtime = env_str("XDG_RUNTIME_DIR")
    if xdg_runtime:
        candidates.append(os.path.join(xdg_runtime, "pulse", "native"))
    candidates.append("/run/pulse/native")
    getuid = getattr(os, "getuid", None)
    if getuid is not None:
        candidates.append(f"/run/user/{getuid()}/pulse/native")
    candidates.append(os.path.expanduser("~/.pulse/native"))
    return any(os.path.exists(path) for path in candidates)
