# SPDX-License-Identifier: 0BSD AND MIT

import argparse
import asyncio
import atexit
import base64
import configparser
import contextlib
import copy
import fnmatch
import gc
import hashlib
import importlib
import importlib.metadata
import io
import json
import logging
import math
import mimetypes
import os
import re
import runpy
import secrets
import shutil
import signal
import socket
import ssl
import sys
import threading
import time
import traceback
import webbrowser
from collections import deque
from datetime import UTC, datetime, timedelta
from typing import ClassVar

import bcrypt
import LXMF
import psutil
import RNS
from aiohttp import WSCloseCode, web
from aiohttp_session import get_session
from aiohttp_session import setup as setup_session
from aiohttp_session.cookie_storage import EncryptedCookieStorage

from meshchatx.android_push_bridge import (
    _get_android_external_files_dir,
    _is_chaquopy_android,
)
from meshchatx.src.backend import (
    i2p_support,
    reticulum_pathfinding,
    traffic_stats,
)
from meshchatx.src.backend.active_sessions import (
    ActiveSessionTracker,
    should_warn_multi_session,
)
from meshchatx.src.backend.app_security_settings import (
    get_trusted_proxy_cidrs,
)
from meshchatx.src.backend.appcontainer_sandbox import (
    appcontainer_auto_enabled,
    appcontainer_disabled_by_env,
    appcontainer_requested,
    appcontainer_supported,
    apply_windows_process_mitigations,
    is_appcontainer_child,
)
from meshchatx.src.backend.async_utils import (
    AsyncUtils,
    call_soon_threadsafe_or_none,
)
from meshchatx.src.backend.auth_page_hint import auth_page_hint_from_env
from meshchatx.src.backend.auto_resend_guard import (
    AUTO_RESEND_COOLDOWN_SECONDS,
    MAX_AUTO_RESEND_ATTEMPTS,
    RECENT_SAME_CONTENT_SECONDS,
    AutoResendCoordinator,
    cooldown_until,
    fields_have_attachments,
    fields_with_auto_resend_count,
    is_feature_only_message,
    next_attempt_count,
    parse_fields_dict,
    should_skip_for_budget,
)
from meshchatx.src.backend.colour_utils import ColourUtils
from meshchatx.src.backend.config_manager import effective_geocoder_url
from meshchatx.src.backend.constants import (
    ANNOUNCE_SEND_MIN_INTERVAL_SECONDS,
    API_V1_PREFIX,
    DEFAULT_DISPLAY_NAME,
    MANUAL_ANNOUNCE_MIN_INTERVAL_SECONDS,
    MIN_ANNOUNCE_INTERVAL_SECONDS,
)
from meshchatx.src.backend.database.access_attempts import (
    MAX_FAILED_BEFORE_LOCKOUT,
    MAX_TRUSTED_LOGIN_PER_WINDOW,
    MAX_UNTRUSTED_LOGIN_PER_WINDOW,
    WINDOW_LOCKOUT_S,
    WINDOW_RATE_TRUSTED_S,
    WINDOW_RATE_UNTRUSTED_S,
    user_agent_hash,
)
from meshchatx.src.backend.database.telemetry import (
    TELEMETRY_MAX_FUTURE_SEC,
    TELEMETRY_MAX_PAST_SEC,
)
from meshchatx.src.backend.demo_mode import (
    auth_bypass_from_env,
    demo_auth_password_from_env,
)
from meshchatx.src.backend.identity_context import IdentityContext
from meshchatx.src.backend.identity_manager import IdentityManager
from meshchatx.src.backend.interface_editor import InterfaceEditor
from meshchatx.src.backend.landlock_sandbox import (
    apply_landlock_sandbox,
    extra_read_roots_from_app,
    landlock_abi_version,
    landlock_auto_enabled,
    landlock_disabled_by_env,
    landlock_kernel_supported,
    landlock_requested,
)
from meshchatx.src.backend.legacy_migrator import (
    resolve_startup_storage,
)
from meshchatx.src.backend.limited_bandwidth import (
    clamp_periodic_mesh_interval,
    crawler_runtime_enabled,
    limited_bandwidth_enabled,
    read_stored_limited_bandwidth_enabled,
    telemetry_request_minimum_interval,
)
from meshchatx.src.backend.lxmf_message_fields import (
    LxmfAudioField,
    LxmfFileAttachment,
    LxmfFileAttachmentsField,
    LxmfImageField,
)
from meshchatx.src.backend.lxmf_sieve import (
    first_matching_lxmf_sieve_rule,
    parse_lxmf_sieve_filters_json,
)
from meshchatx.src.backend.lxmf_utils import (
    FIELD_REACTION,
    FIELD_REPLY_QUOTE,
    FIELD_REPLY_TO,
    LXMF_APP_EXTENSIONS_FIELD,
    _lxmf_hash_hex,
    build_lxmf_reaction_field,
    convert_lxmf_message_to_dict,
    convert_lxmf_method_to_string,
    convert_lxmf_state_to_string,
    extract_sideband_command_entries,
    is_lxmf_outbound_progress_terminal,
    lxmf_is_reaction_only_delivery,
)
from meshchatx.src.backend.map_overlay_manager import (
    CONFIG_CLAMPS,
    clamp_overlay_config_value,
)
from meshchatx.src.backend.memory_pressure import (
    MemoryPressureManager,
    prune_announce_timestamps,
    prune_lxmf_incoming_timestamps,
)
from meshchatx.src.backend.meshchat_utils import (
    clamp_interval_floor,
    has_attachments,
    hex_identifier_to_bytes,
    interval_action_due,
    list_inbound_deliveries,
    lxmf_signature_validated,
    message_fields_have_attachments,
    normalize_hex_identifier,
    normalize_identity_storage_hash,
    normalize_lxmf_destination_hash,
    parse_lxmf_audio_field_value,
    parse_lxmf_display_name,
    parse_lxmf_file_attachments_field_value,
    parse_lxmf_icon_appearance,
    parse_lxmf_image_field_value,
    parse_nomadnetwork_node_display_name,
    prefer_known_lxmf_display_name,
    propagation_sync_idle_like,
    propagation_sync_is_terminal,
)
from meshchatx.src.backend.message_blocklist import (
    first_matching_blocklist_entry,
    parse_message_blocklist_json,
)
from meshchatx.src.backend.nomadnet_downloader import (
    NomadnetPageDownloader,
    clear_all_nomadnet_cached_links,
    nomad_link_identity_kwargs,
)
from meshchatx.src.backend.page_node_manager import PageNodeManager
from meshchatx.src.backend.persistent_log_handler import memory_log_handler
from meshchatx.src.backend.plugin_manager import PluginManager
from meshchatx.src.backend.privacy_mode import (
    ensure_outbound_http_allowed,
)
from meshchatx.src.backend.recovery import (
    CrashRecovery,
    HealthMonitor,
    evaluate_startup_memory,
    format_memory_log_line,
)
from meshchatx.src.backend.reticulum_config_guard import (
    ensure_safe_reticulum_runtime_flags,
    repair_unparseable_reticulum_config,
    reticulum_config_has_required_sections,
)
from meshchatx.src.backend.rns_filesync_handler import (
    collect_external_filesync_rw_roots,
)
from meshchatx.src.backend.rns_link_manager import (
    RnsLinkManager,
    clear_all_cached_links,
)
from meshchatx.src.backend.rns_ratchet_persist import (
    install_bounded_ratchet_persist,
    raise_nofile_soft_limit,
)
from meshchatx.src.backend.rns_startup_recovery import (
    consume_recovery_report,
    create_reticulum_with_recovery,
    install_rns_panic_containment,
    install_shared_instance_rpc_backlog,
    install_shared_instance_rpc_deadline,
)
from meshchatx.src.backend.rrc import protocol as rrc_protocol
from meshchatx.src.backend.safe_rotating_file_handler import SafeRotatingFileHandler
from meshchatx.src.backend.seccomp_sandbox import (
    apply_seccomp_sandbox,
    seccomp_auto_enabled,
    seccomp_disabled_by_env,
    seccomp_kernel_supported,
    seccomp_requested,
)
from meshchatx.src.backend.sideband_commands import SidebandCommands
from meshchatx.src.backend.sideband_plugin_loader import SidebandPluginLoader
from meshchatx.src.backend.telemetry_request_policy import (
    effective_request_interval,
    is_request_paused,
)
from meshchatx.src.backend.telemetry_utils import Telemeter, _valid_number
from meshchatx.src.backend.web_audio_proxy import LazyWebAudioBridge
from meshchatx.src.env_config import MeshchatEnv
from meshchatx.src.env_utils import env_bool, env_int, env_set, env_str
from meshchatx.src.path_utils import (
    PathJailError,
    atomic_write_bytes,
    atomic_write_text,
    get_file_path,
    is_loopback_bind_host,
    is_path_within_dir,
    resolve_log_dir,
    resolve_meshchat_data_roots,
    resolve_under_root,
)
from meshchatx.src.path_utils import (
    request_client_ip as _request_client_ip,
)
from meshchatx.src.ssl_self_signed import generate_ssl_certificate
from meshchatx.src.version import __version__ as app_version


def __getattr__(name: str):
    # LXST pulls in numpy and audio backends, so it resolves lazily through
    # module __getattr__ instead of a top-level import. Keeping the name
    # module-scoped also keeps tests patching this attribute working.
    if name == "LXST":
        import LXST

        return LXST
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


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


# Global log handler (singleton lives in persistent_log_handler)
log_dir = resolve_log_dir()
handlers = [memory_log_handler]

# The desktop shell owns meshchatx.log and spools backend stdout/stderr into
# it. Let that be the only file writer there; CLI/container/systemd runs keep
# Python's own rotating file handler.
if log_dir and not env_bool("MESHCHATX_DESKTOP_SHELL"):
    file_handler = SafeRotatingFileHandler(
        os.path.join(log_dir, "meshchatx.log"),
        maxBytes=5 * 1024 * 1024,
        backupCount=3,
        encoding="utf-8",
    )
    handlers.append(file_handler)

# Always tee to stdout when one exists. Containers log to /config/logs only,
# which hides aiohttp.server request-handler tracebacks from docker logs and
# kubectl logs. Frozen GUI builds may have no console stream. Skip then.
if sys.stdout is not None:
    handlers.append(logging.StreamHandler(sys.stdout))

logging.basicConfig(level=logging.INFO, handlers=handlers)
logging.getLogger("aiohttp.access").setLevel(logging.WARNING)
logger = logging.getLogger("meshchatx")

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
    resolved_logdest = logdest if logdest is not None else _resolve_rns_logdest()
    if resolved_logdest is not None:
        kwargs["logdest"] = resolved_logdest

    def _construct():
        _apply_interface_discovery_thresholds(config_dir)
        _apply_stamp_env_overrides()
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

    return install_meshchat_signal_handlers()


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


class _TrackedConfigData(dict):
    """dict subclass that records every key probed via `in`, [] access, or .get().

    update_config uses the record to apply a generic catch-all for
    registered config fields that no explicit handler consumed.
    """

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._accessed = set()

    def __contains__(self, key):
        self._accessed.add(key)
        return super().__contains__(key)

    def __getitem__(self, key):
        self._accessed.add(key)
        return super().__getitem__(key)

    def get(self, key, default=None):
        if super().__contains__(key):
            self._accessed.add(key)
        return super().get(key, default)

    def pop(self, key, *args):
        self._accessed.add(key)
        return super().pop(key, *args)

    def setdefault(self, key, default=None):
        self._accessed.add(key)
        return super().setdefault(key, default)


# Config keys that must never be written through the generic catch-all in
# update_config. These are secrets, server-computed values, CSP controls, or
# filesystem paths managed by dedicated routes.
GENERIC_CONFIG_DENY = frozenset(
    {
        "auth_enabled",
        "auth_password_hash",
        "auth_session_secret",
        "auth_session_epoch",
        "lxmf_address_hash",
        "lxst_address_hash",
        "last_announced_at",
        "csp_extra_frame_src",
        "csp_extra_img_src",
        "csp_extra_script_src",
        "csp_extra_style_src",
        "map_offline_path",
        "ringtone_filename",
        "oidc_client_secret",
        "ui_custom_font_data",
    }
)


# Config keys that must never leave the process in serialized config output.
# Secrets are exposed to clients only as booleans (e.g. oidc_client_secret_set)
# in the explicit dict above.
SERIALIZE_CONFIG_DENY = frozenset(
    {
        "auth_password_hash",
        "auth_session_secret",
        "auth_session_epoch",
        "oidc_client_secret",
        # multi-megabyte base64 blob, fetched via dedicated path if needed
        "ui_custom_font_data",
    }
)


def _apply_generic_config_fields(cm, data) -> None:
    """Store any registered config key in `data` that explicit handlers did not consume.

    Coerces by field type. Denylisted keys are never set here.
    `data` must be a _TrackedConfigData (or anything exposing ._accessed).
    """
    accessed = getattr(data, "_accessed", set())
    for key, value in data.items():
        if key in accessed or key in GENERIC_CONFIG_DENY:
            continue
        field = getattr(cm, key, None)
        if field is None or not hasattr(field, "set"):
            continue
        if isinstance(field, cm.BoolConfig):
            # Mirrors ReticulumMeshChat._parse_bool.
            if value is None:
                field.set(False)
            elif isinstance(value, str):
                field.set(value.lower() == "true")
            else:
                field.set(bool(value))
        elif isinstance(field, cm.IntConfig):
            try:
                field.set(None if value is None else int(value))
            except (TypeError, ValueError):
                continue
        elif isinstance(field, cm.StringConfig):
            field.set(None if value is None else str(value))


class ReticulumMeshChat:
    DEFAULT_AUTOCONNECT_DISCOVERED_INTERFACES = 3
    # Upper bound for autoconnect_discovered_interfaces. RNS 1.6.1 clamps the
    # option to 12 unless the config opts out, so matching it here avoids the
    # app accepting values Reticulum silently ignores.
    MAX_AUTOCONNECT_DISCOVERED_INTERFACES = 12
    # Mesh send with no status change for this long is treated as stuck.
    LXMF_OUTBOUND_PROGRESS_STUCK_SECONDS = 30 * 60

    def __init__(
        self,
        identity: RNS.Identity,
        storage_dir,
        reticulum_config_dir,
        auto_recover: bool = False,
        identity_file_path: str | None = None,
        auth_enabled: bool = False,
        public_dir: str | None = None,
        emergency: bool = False,
        gitea_base_url: str | None = None,
        ssl_cert_path: str | None = None,
        ssl_key_path: str | None = None,
        rns_loglevel: str | None = None,
        migration_context: dict | None = None,
        memory_diag_enabled: bool = False,
        plugins_enabled: bool = True,
        defer_network_setup: bool = False,
        headless: bool = False,
        demo_mode: bool = False,
        reticulum_config_dir_explicit: bool = False,
        profile_was_new: bool | None = None,
    ):
        self.running = True
        self.plugins_enabled = plugins_enabled
        self.demo_mode = bool(demo_mode)
        self.auth_page_hint = auth_page_hint_from_env()
        self._memory_diag_enabled = memory_diag_enabled
        self._mem_diag = None
        self._headless = bool(headless)
        self.migration_context = (
            migration_context if migration_context is not None else {}
        )
        self.reticulum_config_dir = self._normalize_reticulum_config_dir(
            reticulum_config_dir,
        )
        self.storage_dir = storage_dir or os.path.join("storage")
        from meshchatx.src.backend.reticulum_config_choice import (
            default_system_config_dir,
            needs_choice,
            read_marker,
        )

        self._reticulum_config_choice_event = threading.Event()
        self._reticulum_config_choice_required = False
        self._reticulum_config_choice_system_dir = None
        self._reticulum_config_dir_explicit = bool(reticulum_config_dir_explicit)
        choice_marker = read_marker(self.storage_dir)
        if reticulum_config_dir_explicit:
            self._reticulum_config_choice_event.set()
        elif choice_marker:
            self.reticulum_config_dir = self._normalize_reticulum_config_dir(
                choice_marker["path"],
            )
            self._reticulum_config_choice_event.set()
        else:
            system_dir = default_system_config_dir()
            allow_choice_prompt = (
                bool(defer_network_setup) and not emergency and not demo_mode
            )
            if allow_choice_prompt and needs_choice(
                self.storage_dir,
                reticulum_config_dir_explicit,
                system_dir,
                profile_new=profile_was_new,
            ):
                self._reticulum_config_choice_required = True
                self._reticulum_config_choice_system_dir = system_dir
            else:
                self._reticulum_config_choice_event.set()
        from meshchatx.src.backend.profile_permissions import (
            tighten_existing_profile,
        )

        tighten_existing_profile(self.storage_dir, self.reticulum_config_dir)
        from meshchatx.src.backend.lifecycle.shutdown_progress import init_progress

        init_progress(self.storage_dir)
        skip_storage_lock = env_bool("MESHCHAT_SKIP_STORAGE_LOCK")
        self._storage_lock = None
        if not skip_storage_lock:
            # Serializes startup, schema migration, and runtime for one storage_dir.
            from meshchatx.src.backend.storage_lock import StorageLock, StorageLockError

            self._storage_lock = StorageLock(self.storage_dir)
            try:
                self._storage_lock.acquire()
            except StorageLockError as exc:
                print(str(exc))
                raise SystemExit(1) from exc
        self.ssl_cert_path = ssl_cert_path
        self.ssl_key_path = ssl_key_path
        self.identity_file_path = identity_file_path
        self.auto_recover = auto_recover
        self.emergency = emergency
        # MESHCHAT_LOG_DB=0 keeps log lines in the in-memory ring only,
        # so verbose logging cannot wear an SD card.
        memory_log_handler.db_writes_enabled = env_bool("MESHCHAT_LOG_DB", True)
        self.auth_enabled_initial = auth_enabled
        self.public_dir_override = public_dir
        self.gitea_base_url_override = gitea_base_url
        self._rns_loglevel_cli = rns_loglevel
        self.websocket_clients: list[web.WebSocketResponse] = []
        # Cap UI /ws clients so a reconnect storm cannot exhaust process FDs.
        self.max_websocket_clients = 64
        # Cap after Nomad chunking: whole-file frames only for small payloads.
        self.websocket_max_msg_size = 16 * 1024 * 1024

        self.active_sessions = ActiveSessionTracker()
        self._websocket_broadcast_lock = asyncio.Lock()
        from meshchatx.src.backend.websocket_runtime import (
            BroadcastSeqState,
            CoalesceBuffer,
            WsRuntimeCounters,
        )

        self.ws_counters = WsRuntimeCounters()
        self.ws_seq_state = BroadcastSeqState()
        self._ws_coalesce = CoalesceBuffer(self._websocket_broadcast_coalesced)
        from meshchatx.src.backend.webtransport_sidecar import WebTransportSidecarState

        self.webtransport_state = WebTransportSidecarState()
        # ONE lock serializes every operation that tears down or rebuilds
        # the Reticulum stack: reload, identity hotswap/delete, interface
        # management, and manual recovery. Separate locks let teardown and
        # setup interleave and corrupt the shared RNS state. The two
        # historical names remain as aliases for existing callers/tests.
        self._reticulum_lifecycle_lock = asyncio.Lock()
        self._identity_hotswap_lock = self._reticulum_lifecycle_lock
        self._reticulum_reload_lock = self._reticulum_lifecycle_lock
        self.listen_host: str | None = None
        self.listen_port: int | None = None
        self.use_https: bool = True
        self.landlock_active: bool = False
        self.appcontainer_active: bool = False
        self.seccomp_active: bool = False
        self._pending_identity = identity
        self._restore_lock = threading.Lock()
        self._network_setup_lock = threading.Lock()
        self._network_ready_event = threading.Event()
        self._network_setup_thread: threading.Thread | None = None
        self._startup_stage = "ready" if not defer_network_setup else "http"
        self._startup_error: str | None = None
        self._network_ready = not defer_network_setup
        self._network_degraded = False
        # HTTP can serve the shell immediately while RNS/identity finish.
        self._ui_ready = True
        self._rns_recovery_actions: list[str] = []
        self._reticulum_secondary_started = False

        # track announce timestamps for rate calculation (pruned to 1 hour / cap)
        self.announce_timestamps = []

        # track incoming lxmf message timestamps for flood protection
        # on_lxmf_delivery runs on RNS threads and the cooldown loop on the
        # event loop, so every mutation of this state goes through the lock.
        self._lxmf_incoming_timestamps = []
        self._lxmf_flood_lock = threading.RLock()
        self._lxmf_delivery_seen = {}
        self._flood_protection_current_cost = None
        self._flood_protection_last_bump_time = 0

        # track download speeds for nomadnetwork files
        self.download_speeds = []

        # track active downloads
        self.active_downloads = {}
        self.download_id_counter = 0
        self.download_id_lock = asyncio.Lock()

        # page -> file grants for local anti-deep-linking, keyed by a
        # random per-connection token (see _page_file_grant_key)
        self._page_file_grants: dict[object, dict] = {}

        self.identity_manager = IdentityManager(self.storage_dir, identity_file_path)
        from meshchatx.src.backend.translation_pack_manager import (
            TranslationPackManager,
        )

        self.translation_pack_manager = TranslationPackManager(self.storage_dir)
        self.page_node_manager = PageNodeManager(
            self.storage_dir,
            on_announce=self._register_local_page_node_announce,
        )
        self.plugin_manager = PluginManager(self.storage_dir, app=self)
        self.sideband_plugin_loader = SidebandPluginLoader(self)
        self._sideband_telemetry_thread = None
        self._sideband_telemetry_running = False

        # Multi-identity support
        self.contexts: dict[str, IdentityContext] = {}
        self.current_context: IdentityContext | None = None
        self._propagation_sync_metrics: dict[str, dict] = {}
        self._auto_resend_coordinator = AutoResendCoordinator()
        # Rate limits auto-resend budget warnings per destination.
        self._auto_resend_warned_at: dict[str, float] = {}
        # Rate limits path refresh after a failed direct send per destination.
        self._path_refresh_after_failed_send_at: dict[bytes, float] = {}
        # Trailing-edge debounce for stamp-cost/config-change announces.
        self._config_change_announce_lock = threading.RLock()
        self._config_change_announce_last: dict[tuple[str, str], float] = {}
        self._config_change_announce_pending = {}
        self._config_change_announce_timers = {}

        from meshchatx.src.backend.lifecycle.signal_shutdown import (
            register_shutdown_app,
        )

        register_shutdown_app(self)

        AsyncUtils.ensure_background_loop()
        self.web_audio_bridge = LazyWebAudioBridge()
        self.web_audio_bridge.configure(
            None,
            None,
            force_enabled=self.web_audio_required(),
        )
        self.rns_link_manager = RnsLinkManager(
            self_identity_getter=lambda: self.identity,
            reticulum_getter=lambda: getattr(self, "reticulum", None),
            broadcast_event=self._on_rns_link_broadcast,
        )
        # Update manager: opt-in signed update check/download/stage. With
        # default settings it performs no network I/O and registers nothing.
        try:
            from meshchatx.src.backend.update_manager import UpdateManager

            self.update_manager = UpdateManager(
                self.storage_dir,
                config_getter=lambda: getattr(self, "config", None),
                link_manager=self.rns_link_manager,
                build_meta=self.get_build_meta(),
            )
        except Exception:
            self.update_manager = None
        self.memory_pressure = MemoryPressureManager(app=self)
        from meshchatx.src.backend.battery_usage_estimate import BatteryUsageTracker

        self.battery_usage = BatteryUsageTracker()
        try:
            self._host_process = psutil.Process()
            # Prime cpu_percent so later non-blocking samples are meaningful.
            self._host_process.cpu_percent(interval=None)
        except Exception:
            self._host_process = None
        # Track long-running rns.link.* handler tasks per WS client so they can
        # be cancelled when the client disconnects.
        self._rns_link_tasks: dict[web.WebSocketResponse, set[asyncio.Task]] = {}
        # Keep strong refs to fire-and-forget propagation request tasks so the
        # event loop cannot garbage-collect them mid-flight.
        self._propagation_node_request_tasks: set[asyncio.Task] = set()
        # Anchor RequestReceipts returned by link.request() for the lifetime of
        # the request. Keyed by (client, request_id).
        self._rns_request_receipts: dict = {}
        if defer_network_setup:
            self._set_startup_stage("http")
        else:
            self.setup_identity(identity)
            self._mark_network_ready()
            self._finish_deferred_startup_services()

    def web_audio_required(self) -> bool:
        """True when LXST host audio is unusable and the browser bridge is mandatory.

        Chaquopy Android has no usable LXST LineSource path. Docker/Alpine images
        typically lack PulseAudio. Do not key this off --headless alone: frozen
        desktop shell also uses headless (no auto browser) while still having host audio.

        MESHCHAT_FORCE_WEB_AUDIO=1 forces the bridge for debugging or custom hosts.
        """
        if _is_chaquopy_android():
            return True
        if env_bool("MESHCHAT_FORCE_WEB_AUDIO"):
            return True
        cached = getattr(self, "_host_audio_unavailable_cached", None)
        if cached is not None:
            return cached
        unavailable = self._probe_host_audio_unavailable()
        self._host_audio_unavailable_cached = unavailable
        return unavailable

    @staticmethod
    def _probe_host_audio_unavailable() -> bool:
        """Return True when LXST cannot open a host capture device."""
        if sys.platform == "linux" and not _linux_pulse_server_present():
            return True
        try:
            from LXST.Sources import Backend

            if Backend is None:
                return True
            Backend()
            return False
        except Exception:
            return True

    # Proxy properties for backward compatibility
    @property
    def identity(self):
        return self.current_context.identity if self.current_context else None

    @identity.setter
    def identity(self, value):
        if self.current_context:
            self.current_context.identity = value

    @property
    def database(self):
        return self.current_context.database if self.current_context else None

    @database.setter
    def database(self, value):
        if self.current_context:
            self.current_context.database = value

    @property
    def db(self):
        return self.database

    @db.setter
    def db(self, value):
        self.database = value

    @property
    def config(self):
        return self.current_context.config if self.current_context else None

    @config.setter
    def config(self, value):
        if self.current_context:
            self.current_context.config = value

    @property
    def message_handler(self):
        return self.current_context.message_handler if self.current_context else None

    @message_handler.setter
    def message_handler(self, value):
        if self.current_context:
            self.current_context.message_handler = value

    @property
    def announce_manager(self):
        return self.current_context.announce_manager if self.current_context else None

    @announce_manager.setter
    def announce_manager(self, value):
        if self.current_context:
            self.current_context.announce_manager = value

    @property
    def archiver_manager(self):
        return self.current_context.archiver_manager if self.current_context else None

    @archiver_manager.setter
    def archiver_manager(self, value):
        if self.current_context:
            self.current_context.archiver_manager = value

    @property
    def map_manager(self):
        return self.current_context.map_manager if self.current_context else None

    @map_manager.setter
    def map_manager(self, value):
        if self.current_context:
            self.current_context.map_manager = value

    @property
    def map_overlay_manager(self):
        return (
            self.current_context.map_overlay_manager if self.current_context else None
        )

    @map_overlay_manager.setter
    def map_overlay_manager(self, value):
        if self.current_context:
            self.current_context.map_overlay_manager = value

    @property
    def map_data_manager(self):
        return self.current_context.map_data_manager if self.current_context else None

    @map_data_manager.setter
    def map_data_manager(self, value):
        if self.current_context:
            self.current_context.map_data_manager = value

    @property
    def docs_manager(self):
        return self.current_context.docs_manager if self.current_context else None

    @docs_manager.setter
    def docs_manager(self, value):
        if self.current_context:
            self.current_context.docs_manager = value

    @property
    def repository_server_manager(self):
        return (
            self.current_context.repository_server_manager
            if self.current_context
            else None
        )

    @repository_server_manager.setter
    def repository_server_manager(self, value):
        if self.current_context:
            self.current_context.repository_server_manager = value

    @property
    def nomadnet_manager(self):
        return self.current_context.nomadnet_manager if self.current_context else None

    @nomadnet_manager.setter
    def nomadnet_manager(self, value):
        if self.current_context:
            self.current_context.nomadnet_manager = value

    @property
    def message_router(self):
        return self.current_context.message_router if self.current_context else None

    @message_router.setter
    def message_router(self, value):
        if self.current_context:
            self.current_context.message_router = value

    @property
    def telephone_manager(self):
        return self.current_context.telephone_manager if self.current_context else None

    @telephone_manager.setter
    def telephone_manager(self, value):
        if self.current_context:
            self.current_context.telephone_manager = value

    @property
    def voicemail_manager(self):
        return self.current_context.voicemail_manager if self.current_context else None

    @voicemail_manager.setter
    def voicemail_manager(self, value):
        if self.current_context:
            self.current_context.voicemail_manager = value

    @property
    def ringtone_manager(self):
        return self.current_context.ringtone_manager if self.current_context else None

    @ringtone_manager.setter
    def ringtone_manager(self, value):
        if self.current_context:
            self.current_context.ringtone_manager = value

    @property
    def notification_sound_manager(self):
        return (
            self.current_context.notification_sound_manager
            if self.current_context
            else None
        )

    @notification_sound_manager.setter
    def notification_sound_manager(self, value):
        if self.current_context:
            self.current_context.notification_sound_manager = value

    @property
    def rncp_handler(self):
        return self.current_context.rncp_handler if self.current_context else None

    @rncp_handler.setter
    def rncp_handler(self, value):
        if self.current_context:
            self.current_context.rncp_handler = value

    @property
    def rns_filesync_handler(self):
        return (
            self.current_context.rns_filesync_handler if self.current_context else None
        )

    @rns_filesync_handler.setter
    def rns_filesync_handler(self, value):
        if self.current_context:
            self.current_context.rns_filesync_handler = value

    @property
    def rnsh_manager(self):
        return self.current_context.rnsh_manager if self.current_context else None

    @rnsh_manager.setter
    def rnsh_manager(self, value):
        if self.current_context:
            self.current_context.rnsh_manager = value

    @property
    def rnx_manager(self):
        return self.current_context.rnx_manager if self.current_context else None

    @rnx_manager.setter
    def rnx_manager(self, value):
        if self.current_context:
            self.current_context.rnx_manager = value

    @property
    def rnstatus_handler(self):
        return self.current_context.rnstatus_handler if self.current_context else None

    @rnstatus_handler.setter
    def rnstatus_handler(self, value):
        if self.current_context:
            self.current_context.rnstatus_handler = value

    @property
    def rnpath_handler(self):
        return self.current_context.rnpath_handler if self.current_context else None

    @rnpath_handler.setter
    def rnpath_handler(self, value):
        if self.current_context:
            self.current_context.rnpath_handler = value

    @property
    def rnpath_trace_handler(self):
        return (
            self.current_context.rnpath_trace_handler if self.current_context else None
        )

    @rnpath_trace_handler.setter
    def rnpath_trace_handler(self, value):
        if self.current_context:
            self.current_context.rnpath_trace_handler = value

    @property
    def rnprobe_handler(self):
        return self.current_context.rnprobe_handler if self.current_context else None

    @rnprobe_handler.setter
    def rnprobe_handler(self, value):
        if self.current_context:
            self.current_context.rnprobe_handler = value

    @property
    def bot_handler(self):
        return self.current_context.bot_handler if self.current_context else None

    @bot_handler.setter
    def bot_handler(self, value):
        if self.current_context:
            self.current_context.bot_handler = value

    @property
    def forwarding_manager(self):
        return self.current_context.forwarding_manager if self.current_context else None

    @forwarding_manager.setter
    def forwarding_manager(self, value):
        if self.current_context:
            self.current_context.forwarding_manager = value

    @property
    def rrc_manager(self):
        return self.current_context.rrc_manager if self.current_context else None

    @rrc_manager.setter
    def rrc_manager(self, value):
        if self.current_context:
            self.current_context.rrc_manager = value

    @property
    def rrc_server_manager(self):
        return self.current_context.rrc_server_manager if self.current_context else None

    @rrc_server_manager.setter
    def rrc_server_manager(self, value):
        if self.current_context:
            self.current_context.rrc_server_manager = value

    @property
    def community_interfaces_manager(self):
        return (
            self.current_context.community_interfaces_manager
            if self.current_context
            else None
        )

    @community_interfaces_manager.setter
    def community_interfaces_manager(self, value):
        if self.current_context:
            self.current_context.community_interfaces_manager = value

    @property
    def local_lxmf_destination(self):
        return (
            self.current_context.local_lxmf_destination
            if self.current_context
            else None
        )

    @local_lxmf_destination.setter
    def local_lxmf_destination(self, value):
        if self.current_context:
            self.current_context.local_lxmf_destination = value

    @property
    def auth_enabled(self):
        if auth_bypass_from_env():
            return False
        if self.config:
            return self.config.auth_enabled.get() or self._oidc_ready()
        return self.auth_enabled_initial or self._oidc_ready()

    def _oidc_settings(self):
        from meshchatx.src.backend.oidc import load_oidc_settings

        return load_oidc_settings(self.config)

    def _oidc_ready(self) -> bool:
        from meshchatx.src.backend.oidc import oidc_ready

        return oidc_ready(self._oidc_settings())

    @property
    def storage_path(self):
        return (
            self.current_context.storage_path
            if self.current_context
            else self.storage_dir
        )

    @storage_path.setter
    def storage_path(self, value):
        if self.current_context:
            self.current_context.storage_path = value

    def _check_bot_lifecycle(self) -> tuple[bool, str]:
        """Create, start, stop, and delete an Echo bot subprocess.

        Uses an isolated identity + Reticulum config under storage so the check
        does not touch user bots or ~/.reticulum.
        """
        from meshchatx.src.backend.bot_handler import BotHandler

        if not self.storage_path or not os.path.exists(self.storage_path):
            return False, "Storage directory does not exist"

        root = os.path.join(self.storage_path, ".self_test_bots")
        identity_dir = os.path.join(root, "identity")
        rns_dir = os.path.join(root, "reticulum")
        bot_id = None
        handler = None
        try:
            if os.path.isdir(root):
                shutil.rmtree(root, ignore_errors=True)
            os.makedirs(identity_dir, exist_ok=True)
            os.makedirs(rns_dir, exist_ok=True)

            # Process-env plumbing across the bot subprocess boundary, not
            # config: keep raw save/set/restore of the inherited value.
            previous_rns = env_str("MESHCHAT_BOT_RETICULUM_CONFIG_DIR")
            os.environ.update({"MESHCHAT_BOT_RETICULUM_CONFIG_DIR": rns_dir})
            try:
                handler = BotHandler(identity_path=identity_dir)
                bot_id = handler.start_bot("echo", "Self-Check Echo Bot")
            finally:
                if previous_rns is None:
                    os.environ.pop("MESHCHAT_BOT_RETICULUM_CONFIG_DIR", None)
                else:
                    os.environ.update(
                        {"MESHCHAT_BOT_RETICULUM_CONFIG_DIR": previous_rns},
                    )

            entry = next(
                (e for e in handler.bots_state if e.get("id") == bot_id),
                None,
            )
            if entry is None:
                return False, "Bot entry missing after start"

            pid = entry.get("pid")
            if not pid:
                return False, "Bot process did not report a pid"

            deadline = time.monotonic() + 12.0
            while time.monotonic() < deadline:
                if not BotHandler._is_pid_alive(pid):
                    last_err = BotHandler._read_bot_last_error(entry.get("storage_dir"))
                    log_tail = ""
                    try:
                        log_info = handler.read_subprocess_log(bot_id, max_bytes=2048)
                        log_tail = (log_info.get("log") or "").strip()[-500:]
                    except Exception:
                        pass
                    detail = last_err or log_tail or "process exited early"
                    return False, f"Bot process died after start: {detail}"
                # Confirm the launcher wrote something (script or run-module path).
                try:
                    log_info = handler.read_subprocess_log(bot_id, max_bytes=1024)
                    if log_info.get("total_bytes", 0) > 0:
                        break
                except Exception:
                    pass
                time.sleep(0.2)
            else:
                if not BotHandler._is_pid_alive(pid):
                    return False, "Bot process exited before becoming ready"
                # Still alive with empty log is acceptable (buffered / slow start).

            if not handler.stop_bot(bot_id):
                return False, "stop_bot returned False"
            stop_deadline = time.monotonic() + 8.0
            while time.monotonic() < stop_deadline and BotHandler._is_pid_alive(pid):
                time.sleep(0.1)
            if BotHandler._is_pid_alive(pid):
                return False, f"Bot pid {pid} still alive after stop"

            storage_dir = entry.get("storage_dir")
            if not handler.delete_bot(bot_id):
                return False, "delete_bot returned False"
            if any(e.get("id") == bot_id for e in handler.bots_state):
                return False, "Bot still present in state after delete"
            if storage_dir and os.path.exists(storage_dir):
                return False, "Bot storage directory still exists after delete"

            return True, ""
        except Exception as e:
            return False, f"Bot lifecycle check failed: {e}"
        finally:
            if handler is not None and bot_id is not None:
                with contextlib.suppress(Exception):
                    handler.stop_bot(bot_id)
                with contextlib.suppress(Exception):
                    handler.delete_bot(bot_id)
            with contextlib.suppress(Exception):
                if os.path.isdir(root):
                    shutil.rmtree(root, ignore_errors=True)

    def run_self_test(self) -> dict:
        stack_ok = True
        stack_reason = ""
        if not hasattr(self, "reticulum") or self.reticulum is None:
            stack_ok = False
            stack_reason = "Reticulum stack is not initialized"
        else:
            try:
                _ = self.reticulum.config
            except Exception as e:
                stack_ok = False
                stack_reason = f"Reticulum stack internal error: {e!s}"

        config_ok = True
        config_reason = ""
        try:
            if self.config is None:
                config_ok = False
                config_reason = "App configuration is not initialized"
            else:
                _ = self.config.display_name.get()
        except Exception as e:
            config_ok = False
            config_reason = f"App config error: {e!s}"

        if config_ok:
            try:
                reticulum_config_path = self._api_reticulum_config_path()
                if not reticulum_config_path or not os.path.exists(
                    reticulum_config_path,
                ):
                    config_ok = False
                    config_reason = "Reticulum config file not found"
                elif not reticulum_config_has_required_sections(
                    reticulum_config_path,
                ):
                    config_ok = False
                    config_reason = "Reticulum config is missing required sections"
            except Exception as e:
                config_ok = False
                config_reason = f"Reticulum config check failed: {e!s}"

        db_ok = True
        db_reason = ""
        if not self.database:
            db_ok = False
            db_reason = "Database is not initialized"
        else:
            try:
                self.database.execute_sql("SELECT 1").fetchone()
                snapshot = self.database.get_database_health_snapshot()
                if snapshot.get("quick_check") not in ("ok", "unknown"):
                    db_ok = False
                    db_reason = (
                        f"Database quick check returned: {snapshot.get('quick_check')}"
                    )
            except Exception as e:
                db_ok = False
                db_reason = f"Database check failed: {e!s}"

        rw_ok = True
        rw_reason = ""
        try:
            if not self.storage_path or not os.path.exists(self.storage_path):
                rw_ok = False
                rw_reason = "Storage directory does not exist"
            else:
                temp_file_path = os.path.join(self.storage_path, ".self_test_temp")
                test_data = "meshchatx_self_test_write_read_verify"
                with open(temp_file_path, "w", encoding="utf-8") as f:
                    f.write(test_data)

                with open(temp_file_path, encoding="utf-8") as f:
                    read_data = f.read()

                if os.path.exists(temp_file_path):
                    os.remove(temp_file_path)

                if read_data != test_data:
                    rw_ok = False
                    rw_reason = "Read data did not match written data"
        except Exception as e:
            rw_ok = False
            rw_reason = f"Read/write test failed: {e!s}"

        from meshchatx.src.backend import self_check as self_check_mod

        bots_ok, bots_reason = self._check_bot_lifecycle()
        identity_result = self_check_mod.check_identity(self.identity)
        imports_result = self_check_mod.check_critical_imports()
        # Fold Python runtime into imports so the UI stays one row.
        runtime_result = self_check_mod.check_python_runtime()
        if runtime_result["status"] != "ok" and imports_result["status"] == "ok":
            imports_result = runtime_result
        elif runtime_result["status"] != "ok":
            imports_result = {
                "status": "failed",
                "reason": f"{imports_result.get('reason') or ''} | {runtime_result.get('reason') or ''}".strip(
                    " |",
                ),
            }
        storage_lock_result = self_check_mod.check_storage_lock(
            self.storage_path or self.storage_dir,
        )
        temp_fs_result = self_check_mod.check_temp_filesystem()
        fs_sandbox_result = self_check_mod.check_fs_sandbox()
        appcontainer_launch_result = self_check_mod.check_appcontainer_launch()
        public_assets_result = self_check_mod.check_public_assets(self.get_public_path)
        lxmf_result = self_check_mod.check_lxmf_router(
            self.message_router,
            self.local_lxmf_destination,
        )
        subprocess_result = self_check_mod.check_subprocess_spawn()
        run_module_result = self_check_mod.check_meshchatx_run_module()
        storage_base = self.storage_path or self.storage_dir
        sqlite_result = self_check_mod.check_sqlite_roundtrip(storage_base)
        identity_file_result = self_check_mod.check_identity_file_roundtrip(
            storage_base,
        )
        loopback_result = self_check_mod.check_loopback_tcp()
        unicode_result = self_check_mod.check_unicode_path(storage_base)
        rnode_result = self_check_mod.check_rnode_support()
        bot_launcher_result = self_check_mod.check_bot_launcher()
        backbone_patch_result = self_check_mod.check_rns_backbone_patch()
        umsgpack_result = self_check_mod.check_umsgpack_roundtrip()
        cbor_result = self_check_mod.check_cbor_roundtrip()
        lxst_telephony_result = self_check_mod.run_isolated("lxst_telephony")
        audio_codec_result = self_check_mod.run_isolated("audio_codec_roundtrip")
        miniaudio_result = self_check_mod.run_isolated("miniaudio_decode")
        translation_pack_result = self_check_mod.check_translation_pack_import()
        plugins_runtime_result = self_check_mod.check_plugins_runtime(self)
        web_results = self_check_mod.check_web_stack(self)

        return {
            "stack_up": {
                "status": "ok" if stack_ok else "failed",
                "reason": stack_reason,
            },
            "config_good": {
                "status": "ok" if config_ok else "failed",
                "reason": config_reason,
            },
            "db_good": {
                "status": "ok" if db_ok else "failed",
                "reason": db_reason,
            },
            "read_write_good": {
                "status": "ok" if rw_ok else "failed",
                "reason": rw_reason,
            },
            "identity_good": identity_result,
            "imports_good": imports_result,
            "umsgpack_roundtrip": umsgpack_result,
            "cbor_roundtrip": cbor_result,
            "storage_lock_good": storage_lock_result,
            "temp_fs_good": temp_fs_result,
            "fs_sandbox_good": fs_sandbox_result,
            "appcontainer_launch": appcontainer_launch_result,
            "public_assets_good": public_assets_result,
            "lxmf_router_good": lxmf_result,
            "lxst_telephony": lxst_telephony_result,
            "subprocess_good": subprocess_result,
            "run_module_good": run_module_result,
            "audio_codec_roundtrip": audio_codec_result,
            "miniaudio_decode": miniaudio_result,
            "translation_pack_import": translation_pack_result,
            "sqlite_roundtrip": sqlite_result,
            "identity_roundtrip": identity_file_result,
            "loopback_tcp": loopback_result,
            "unicode_path_good": unicode_result,
            "rnode_support_good": rnode_result,
            "bot_launcher_good": bot_launcher_result,
            "backbone_patch_good": backbone_patch_result,
            "http_status_good": web_results.get(
                "http_status_good",
                {"status": "failed", "reason": "missing"},
            ),
            "http_app_info_good": web_results.get(
                "http_app_info_good",
                {"status": "failed", "reason": "missing"},
            ),
            "http_config_good": web_results.get(
                "http_config_good",
                {"status": "failed", "reason": "missing"},
            ),
            "http_db_health_good": web_results.get(
                "http_db_health_good",
                {"status": "failed", "reason": "missing"},
            ),
            "http_auth_csrf_good": web_results.get(
                "http_auth_csrf_good",
                {"status": "failed", "reason": "missing"},
            ),
            "http_bots_status_good": web_results.get(
                "http_bots_status_good",
                {"status": "failed", "reason": "missing"},
            ),
            "http_security_good": web_results.get(
                "http_security_good",
                {"status": "failed", "reason": "missing"},
            ),
            "http_interfaces_good": web_results.get(
                "http_interfaces_good",
                {"status": "failed", "reason": "missing"},
            ),
            "http_reticulum_instance_good": web_results.get(
                "http_reticulum_instance_good",
                {"status": "failed", "reason": "missing"},
            ),
            "http_identities_good": web_results.get(
                "http_identities_good",
                {"status": "failed", "reason": "missing"},
            ),
            "http_favourites_good": web_results.get(
                "http_favourites_good",
                {"status": "failed", "reason": "missing"},
            ),
            "http_telephone_good": web_results.get(
                "http_telephone_good",
                {"status": "failed", "reason": "missing"},
            ),
            "http_plugins_good": web_results.get(
                "http_plugins_good",
                {"status": "failed", "reason": "missing"},
            ),
            "http_plugins_trust_good": web_results.get(
                "http_plugins_trust_good",
                {"status": "failed", "reason": "missing"},
            ),
            "http_sideband_plugins_good": web_results.get(
                "http_sideband_plugins_good",
                {"status": "failed", "reason": "missing"},
            ),
            "http_sideband_config_good": web_results.get(
                "http_sideband_config_good",
                {"status": "failed", "reason": "missing"},
            ),
            "http_rrc_hubs_good": web_results.get(
                "http_rrc_hubs_good",
                {"status": "failed", "reason": "missing"},
            ),
            "http_rrc_servers_good": web_results.get(
                "http_rrc_servers_good",
                {"status": "failed", "reason": "missing"},
            ),
            "plugins_runtime_good": plugins_runtime_result,
            "websocket_good": web_results.get(
                "websocket_good",
                {"status": "failed", "reason": "missing"},
            ),
            "websocket_rns_link_good": web_results.get(
                "websocket_rns_link_good",
                {"status": "failed", "reason": "missing"},
            ),
            "bots_lifecycle": {
                "status": "ok" if bots_ok else "failed",
                "reason": bots_reason,
            },
        }

    @property
    def database_path(self):
        return self.current_context.database_path if self.current_context else None

    @property
    def _identity_session_id(self):
        return self.current_context.session_id if self.current_context else 0

    @_identity_session_id.setter
    def _identity_session_id(self, value):
        if self.current_context:
            self.current_context.session_id = value

    def get_public_path(self, filename=""):
        if self.public_dir_override:
            return os.path.join(self.public_dir_override, filename)
        return get_file_path(os.path.join("public", filename))

    @staticmethod
    def _normalize_reticulum_config_dir(config_candidate: str | None) -> str:
        """Normalize Reticulum config candidate to a config directory path."""
        candidate = config_candidate
        if not candidate:
            candidate = (
                getattr(RNS.Reticulum, "configdir", None)
                or os.path.dirname(getattr(RNS.Reticulum, "configpath", "") or "")
                or os.path.expanduser("~/.reticulum")
            )

        candidate = os.path.expanduser(str(candidate))
        # Reticulum's config file is plaintext named "config" (no extension).
        # If a file path is provided, convert it to its parent directory.
        if os.path.basename(candidate) == "config" and not os.path.isdir(candidate):
            return os.path.dirname(candidate) or os.path.expanduser("~/.reticulum")
        return candidate

    def _reticulum_config_file_path(self) -> str:
        return os.path.join(
            self._normalize_reticulum_config_dir(self.reticulum_config_dir),
            "config",
        )

    @staticmethod
    def _write_rns_reticulum_default_config_file(config_path: str) -> str:
        """Write RNS stock default config to config_path. Return on-disk text.

        Uses the same template and ConfigObj path as Reticulum.__create_default_config.
        """
        from RNS.vendor.configobj import ConfigObj

        rns_reticulum_mod = importlib.import_module("RNS.Reticulum")
        default_spec = rns_reticulum_mod.__default_rns_config__
        config_dir = os.path.dirname(config_path) or os.path.abspath(".")
        if not os.path.isdir(config_dir):
            os.makedirs(config_dir, exist_ok=True)
        cfg = ConfigObj(default_spec)
        cfg.filename = config_path
        cfg.write()
        with open(config_path) as f:
            return f.read()

    def backup_database(self, backup_path=None):
        if not self.database:
            raise RuntimeError("Database not initialized")
        return self.database.backup_database(self.storage_path, backup_path)

    def list_database_backups(self):
        if not self.database:
            raise RuntimeError("Database not initialized")
        return self.database.list_auto_backups(self.storage_path)

    def export_database_backup(self, name: str, dest_path: str):
        if not self.database:
            raise RuntimeError("Database not initialized")
        return self.database.copy_auto_backup(self.storage_path, name, dest_path)

    def prepare_for_database_restore(self) -> str | None:
        db_path = self.database_path
        self._teardown_all_contexts_for_reload()
        from meshchatx.src.backend.database.provider import DatabaseProvider

        DatabaseProvider.close_all_instances()
        return db_path

    @staticmethod
    def _schedule_process_restart(delay: float = 1.0) -> None:
        def restart():
            time.sleep(delay)
            try:
                os.execv(sys.executable, [sys.executable, *sys.argv])  # noqa: S606
            except Exception as e:
                print(f"Failed to restart: {e}")
                os._exit(0)

        threading.Thread(target=restart, daemon=True).start()

    def _database_unrecoverable(self) -> None:
        """Provider reports a wedge that survived a full connection reset.

        Restarting execs over the same environment, so the attempt counter
        in MESHCHAT_DB_WEDGE_RESTARTS bounds the restart loop if the
        underlying storage is broken beyond in-process repair.
        """
        attempts = env_int("MESHCHAT_DB_WEDGE_RESTARTS", 0) or 0
        if attempts >= 2:
            logger.error(
                "SQLite wedge persists across %d restarts. Serving 503s instead "
                "of restart-looping",
                attempts,
            )
            return
        env_set("MESHCHAT_DB_WEDGE_RESTARTS", str(attempts + 1))
        logger.error(
            "SQLite wedge unrecoverable after connection reset. Restarting process",
        )
        self._schedule_process_restart()

    def restore_database(self, backup_path, *, relaunch: bool = False):
        # Two concurrent restores would interleave aside/staging moves and
        # corrupt the live database. Serialize them.
        with self._restore_lock:
            return self._restore_database_locked(backup_path, relaunch=relaunch)

    def _restore_database_locked(self, backup_path, *, relaunch: bool = False):
        db_path = self.prepare_for_database_restore()
        if not db_path:
            raise RuntimeError("Database path is unknown")
        try:
            from meshchatx.src.backend.database import Database

            db = Database(db_path)
            try:
                result = db.restore_database(backup_path)
            finally:
                db.close_all()
            identity_storage_file = os.path.join(os.path.dirname(db_path), "identity")
            main_identity_file = self.identity_file_path or os.path.join(
                self.storage_dir,
                "identity",
            )
            restored_identity_hash = None
            if os.path.isfile(identity_storage_file):
                try:
                    restored_identity = RNS.Identity.from_file(identity_storage_file)
                    restored_identity_hash = restored_identity.hash.hex()
                except Exception as exc:
                    print(
                        "Restored identity file is invalid. Keeping the current "
                        f"identity key: {exc}",
                    )
                else:
                    os.makedirs(os.path.dirname(main_identity_file), exist_ok=True)
                    _atomic_copy_identity_file(
                        identity_storage_file, main_identity_file
                    )
            final_db_path = db_path
            if restored_identity_hash:
                final_db_path = self._relocate_restored_identity_dir(
                    db_path,
                    restored_identity_hash,
                )
            self._rebaseline_integrity_after_restore(
                final_db_path,
                restored_identity_hash,
            )
        except Exception:
            # Contexts were torn down before the backup was validated. Without
            # re-setup the app stays contextless and every request 503s until
            # a manual restart.
            try:
                if self.identity:
                    self.running = True
                    self.setup_identity(self.identity)
            except Exception as rec_exc:
                print(f"Recovery after failed database restore failed: {rec_exc}")
            raise
        if relaunch:
            self._schedule_process_restart()
        return result

    def _relocate_restored_identity_dir(self, db_path, restored_identity_hash):
        """Move a restored tree into the slot matching its identity.

        Identity storage is keyed by identity hash. A backup zip carries its
        own identity file, so restoring a different identity's backup leaves
        the tree under the old hash while the next launch looks under
        identities/<restored hash> and finds nothing. Relocate the restored
        tree so the restored identity actually finds its data.
        """
        identity_dir = os.path.dirname(db_path)
        db_name = os.path.basename(db_path)
        identities_root = os.path.join(self.storage_dir, "identities")
        if not is_path_within_dir(identity_dir, identities_root):
            return os.path.join(identity_dir, db_name)
        if os.path.basename(identity_dir) == restored_identity_hash:
            return os.path.join(identity_dir, db_name)
        target_dir = os.path.join(identities_root, restored_identity_hash)
        try:
            if os.path.exists(target_dir):
                aside = f"{target_dir}.prerestore-{int(time.time())}"
                os.rename(target_dir, aside)
                print(f"Existing identity dir moved aside to {aside}")
            os.rename(identity_dir, target_dir)
            print(f"Restored tree moved to identity slot {restored_identity_hash}")
            return os.path.join(target_dir, db_name)
        except OSError as exc:
            print(f"Failed to relocate restored identity dir: {exc}")
            return os.path.join(identity_dir, db_name)

    def _rebaseline_integrity_after_restore(self, db_path, restored_identity_hash):
        """Re-baseline file integrity over the restored identity dir.

        The backup's signed manifest is install-local state and is excluded
        from restore, so the manifest on disk still describes the pre-restore
        tree. Without a fresh baseline the next boot flags every restored
        file. Restore is an explicit user action, so blessing the restored
        state here matches the acknowledge flow.
        """
        try:
            from meshchatx.src.backend.integrity_manager import IntegrityManager

            identity_dir = os.path.dirname(db_path)
            identity_hash = restored_identity_hash
            if identity_hash is None:
                current = getattr(self, "identity", None)
                if current is not None:
                    identity_hash = current.hash.hex()
            app_version = None
            with contextlib.suppress(Exception):
                version = self.get_app_version()
                if isinstance(version, str):
                    app_version = version
            manager = IntegrityManager(
                identity_dir,
                db_path,
                identity_hash=identity_hash,
                trust_dir=os.path.join(self.storage_dir, "integrity"),
                app_version=app_version,
            )
            if identity_hash is None:
                # Without an identity to bind to, a saved manifest would only
                # raise a mismatch next boot. Drop the stale baseline so the
                # next run rebuilds it.
                manager.clear_baseline()
            else:
                manager.save_manifest(reason="acknowledge")
        except Exception as exc:
            print(f"Failed to refresh integrity baseline after restore: {exc}")

    def auto_recover_database(self, *, relaunch: bool = True) -> dict:
        from meshchatx.src.backend.database.auto_recover import (
            run_auto_database_recover,
        )
        from meshchatx.src.backend.database.schema import DatabaseSchema

        storage = self.storage_path
        if not storage:
            msg = "Storage path is unknown"
            raise RuntimeError(msg)

        def restore_fn(path: str) -> dict:
            return self.restore_database(path, relaunch=relaunch)

        def sqlite_recover_fn() -> dict:
            path = self.database_path
            if not path:
                msg = "Database path is unknown"
                raise RuntimeError(msg)
            from meshchatx.src.backend.database import Database

            db = Database(path)
            return db.run_database_recovery()

        return run_auto_database_recover(
            storage,
            self.database_path,
            DatabaseSchema.LATEST_VERSION,
            restore_fn,
            sqlite_recover_fn=sqlite_recover_fn,
        )

    def _resolve_database_restore_path(self, path: str) -> str | None:
        """Resolve a restore zip under identity snapshots or database-backups only."""
        if not isinstance(path, str) or not path or "\x00" in path:
            return None
        storage = self.storage_path
        if not storage:
            return None
        allowed_roots = [
            os.path.join(storage, "snapshots"),
            os.path.join(storage, "database-backups"),
        ]
        candidates: list[str] = []
        if os.path.isabs(path):
            candidates.append(path)
        else:
            for root in allowed_roots:
                candidates.append(os.path.join(root, path))
                if not path.endswith(".zip"):
                    candidates.append(os.path.join(root, path + ".zip"))
        for candidate in candidates:
            real = os.path.realpath(candidate)
            if not os.path.isfile(real):
                continue
            if any(is_path_within_dir(real, root) for root in allowed_roots):
                return real
        return None

    def _current_auth_session_epoch(self) -> int:
        try:
            return int(self.config.auth_session_epoch.get() or 0)
        except Exception:
            return 0

    def _bump_auth_session_epoch(self) -> None:
        """Invalidate every outstanding authenticated session cookie."""
        try:
            self.config.auth_session_epoch.set(self._current_auth_session_epoch() + 1)
        except Exception:
            pass

    def _auth_session_epoch_valid(self, session) -> bool:
        return session.get("session_epoch") == self._current_auth_session_epoch()

    def reset_password(self):
        """Clear the stored password hash so a new password can be set via the web UI."""
        if self.config.auth_password_hash.get() is not None:
            self.config.auth_password_hash.set(None)
            self._bump_auth_session_epoch()
            return True
        return False

    @staticmethod
    def _disable_rnode_interfaces_on_android(config_path: str) -> bool:
        """Disable enabled RNode* interfaces in Reticulum config (Android recovery helper)."""
        if not _is_chaquopy_android():
            return False
        from meshchatx.src.backend.rnode_support import (
            disable_rnode_interfaces_in_config,
        )

        return disable_rnode_interfaces_in_config(config_path, is_android=True)

    def _ensure_reticulum_config(self, materialize: bool = True):
        """Normalize reticulum_config_dir and optionally ensure a config file exists.

        When materialize is true (default), write RNS stock defaults if the file
        is missing or lacks required sections so first Reticulum startup is reliable.

        API handlers that must distinguish a missing file (e.g. raw config GET) pass
        materialize=False to only normalize the directory path.
        """
        config_dir = self._normalize_reticulum_config_dir(self.reticulum_config_dir)
        self.reticulum_config_dir = config_dir
        if not materialize:
            return
        if not getattr(self, "_reticulum_instance_name_startup_repair_done", False):
            self._repair_reticulum_instance_name_corruption()
            self._reticulum_instance_name_startup_repair_done = True
        config_path = os.path.join(config_dir, "config")
        if not os.path.isfile(config_path):
            if not os.path.isdir(config_dir):
                os.makedirs(config_dir, exist_ok=True)
            self._write_rns_reticulum_default_config_file(config_path)
        else:
            # Try to load the existing file. If it is readable, preserve the
            # user content and only add missing top-level sections. If it is
            # not readable, fall through to the backup-and-default repair path.
            from RNS.vendor.configobj import ConfigObj

            try:
                cfg = ConfigObj(config_path)
            except Exception:
                repair_unparseable_reticulum_config(
                    config_path,
                    write_default=self._write_rns_reticulum_default_config_file,
                )
                if not reticulum_config_has_required_sections(config_path):
                    self._write_rns_reticulum_default_config_file(config_path)
            else:
                changed = False
                for section in ("reticulum", "interfaces"):
                    if section not in cfg:
                        cfg[section] = {}
                        changed = True
                if changed:
                    try:
                        cfg.write()
                    except Exception as exc:
                        logger.warning(
                            "Failed to ensure required sections in %s: %s",
                            config_path,
                            exc,
                        )
        try:
            from RNS.vendor.configobj import ConfigObj

            cfg = ConfigObj(config_path)
            if "default_bootstrap_only" in cfg.get("reticulum", {}):
                cfg["reticulum"].pop("default_bootstrap_only", None)
                cfg.write()
        except Exception as exc:
            logger.warning(
                "Failed to scrub default_bootstrap_only from %s: %s",
                config_path,
                exc,
            )
        from meshchatx.src.backend.rnode_support import (
            guard_invalid_rnode_txpower_in_config,
            guard_rnode_interfaces_on_android,
            guard_rnode_interfaces_on_desktop,
            normalize_rnode_bluetooth_in_config,
            normalize_rnode_tcp_host_in_config,
        )

        normalize_rnode_tcp_host_in_config(config_path)
        normalize_rnode_bluetooth_in_config(config_path)
        guard_rnode_interfaces_on_android(config_path)
        guard_rnode_interfaces_on_desktop(config_path)
        guard_invalid_rnode_txpower_in_config(config_path)
        i2p_support.guard_i2p_interfaces_in_config(config_path)
        # Fix I2PInterface so outbound peers inherit the configured boundary
        # mode. Without this they default to MODE_FULL before the parent
        # mode is applied, leaking I2P announces onto internal interfaces.
        i2p_support.patch_i2p_interface()
        ensure_safe_reticulum_runtime_flags(config_path)
        try:
            from meshchatx.src.backend.announce_ingress import (
                ensure_required_announces_default,
            )

            ensure_required_announces_default(config_path)
        except Exception as exc:
            logger.warning(
                "Failed to default announce filtering in %s: %s",
                config_path,
                exc,
            )
        try:
            from meshchatx.src.backend.interface_module_store import (
                ensure_bundled_interface_modules,
            )

            ensure_bundled_interface_modules(config_dir)
        except Exception as exc:
            logger.warning(
                "Failed to sync bundled interface modules into %s: %s",
                config_dir,
                exc,
            )

    def _set_startup_stage(self, stage: str, error: str | None = None) -> None:
        previous = getattr(self, "_startup_stage", None)
        self._startup_stage = stage
        if error is not None:
            self._startup_error = error
        # Same stage can be set from both the network-setup wrapper and
        # setup_identity. Only log transitions to keep console noise down.
        if previous != stage or error is not None:
            print(f"Startup stage: {stage}", flush=True)

    def _mark_network_ready(self) -> None:
        self._network_ready = True
        self._network_degraded = False
        self._ui_ready = True
        self._startup_stage = "ready"
        self._startup_error = None
        self._rns_recovery_actions = []
        self._network_ready_event.set()
        self._schedule_reticulum_signal_handlers()

    def _mark_network_degraded(self, error: str) -> None:
        """Keep HTTP/UI alive when the mesh stack cannot start."""
        self._network_ready = False
        self._network_degraded = True
        self._ui_ready = True
        self._startup_stage = "failed"
        self._startup_error = error
        print(f"Network degraded: {error}", flush=True)

    def _schedule_reticulum_signal_handlers(self) -> None:
        """Install MeshChat SIGINT/SIGTERM handlers on the main thread.

        AsyncUtils.main_loop first points at a daemon background loop on a
        worker thread, where signal.signal raises ValueError. The aiohttp
        loop replaces it at server start, so a plain retry thread keeps
        attempting the install until it lands on the main thread.
        """
        if threading.current_thread() is threading.main_thread():
            _install_reticulum_signal_handlers()
            return

        def _retry_install() -> None:
            for _ in range(60):
                loop = AsyncUtils.main_loop
                if loop is not None and loop.is_running():
                    done = threading.Event()
                    result = {"installed": False}

                    def _attempt(done=done, result=result):
                        try:
                            result["installed"] = _install_reticulum_signal_handlers()
                        finally:
                            done.set()

                    try:
                        loop.call_soon_threadsafe(_attempt)
                        if done.wait(2.0) and result["installed"]:
                            return
                    except Exception:
                        pass
                time.sleep(0.5)

        threading.Thread(
            target=_retry_install,
            name="mcx-signal-handlers",
            daemon=True,
        ).start()

    def _ensure_sideband_telemetry_loop(self) -> None:
        config = self.sideband_plugin_loader.get_config()
        should_run = bool(config.get("service_plugins_enabled"))
        if should_run and not self._sideband_telemetry_running:
            self._sideband_telemetry_running = True

            def telemetry_job():
                while self._sideband_telemetry_running:
                    try:
                        self.sideband_plugin_loader.update_telemetry()
                    except Exception:
                        pass
                    time.sleep(60)

            self._sideband_telemetry_thread = threading.Thread(
                target=telemetry_job,
                daemon=True,
                name="sideband-plugin-telemetry",
            )
            self._sideband_telemetry_thread.start()
        elif not should_run:
            self._sideband_telemetry_running = False

    def reticulum_config_choice_state(self) -> dict:
        from meshchatx.src.backend.reticulum_config_choice import private_config_dir

        return {
            "required": bool(self._reticulum_config_choice_required),
            "system_dir": self._reticulum_config_choice_system_dir,
            "private_dir": private_config_dir(self.storage_dir),
            "modes": ["private", "copy", "shared"],
        }

    def apply_reticulum_config_choice(self, mode) -> str:
        if not self._reticulum_config_choice_required:
            raise ValueError("Reticulum config choice is not required")
        from meshchatx.src.backend.reticulum_config_choice import apply_choice

        resolved = apply_choice(
            mode,
            self.storage_dir,
            self._reticulum_config_choice_system_dir,
        )
        self.reticulum_config_dir = self._normalize_reticulum_config_dir(resolved)
        self._reticulum_config_choice_required = False
        self._reticulum_config_choice_event.set()
        recovery_obj = getattr(self, "_crash_recovery", None)
        if recovery_obj is not None:
            recovery_obj.update_paths(reticulum_config_dir=self.reticulum_config_dir)
        self._set_startup_stage("starting")
        return self.reticulum_config_dir

    def _startup_status_payload(self) -> dict:
        demo_fields = {
            "demo_mode": self.demo_mode,
            "auth_page_hint": self.auth_page_hint,
        }
        if self._startup_stage == "failed" or self._startup_error:
            payload = {
                "status": "failed",
                "stage": "failed",
                "version": app_version,
                "network_ready": False,
                "network_degraded": True,
                "ui_ready": True,
                "listen_host": self.listen_host,
                "listen_port": self.listen_port,
                "https_enabled": self.use_https,
                "is_loopback_bind": is_loopback_bind_host(self.listen_host),
                "plugins_enabled": self.plugins_enabled,
                **demo_fields,
                **self._landlock_status_dict(),
                "webtransport": self._webtransport_status_dict(),
            }
            if self._startup_error:
                payload["error"] = self._startup_error
            if self._rns_recovery_actions:
                payload["recovery_actions"] = list(self._rns_recovery_actions)
            return payload
        ready = bool(self._network_ready) and bool(
            self.current_context and self.current_context.running,
        )
        stage = "ready" if ready else (self._startup_stage or "starting")
        return {
            "status": "ok" if ready else "starting",
            "stage": stage,
            "version": app_version,
            "network_ready": ready,
            "network_degraded": False,
            "ui_ready": True if ready else bool(self._ui_ready),
            "listen_host": self.listen_host,
            "listen_port": self.listen_port,
            "https_enabled": self.use_https,
            "is_loopback_bind": is_loopback_bind_host(self.listen_host),
            "plugins_enabled": self.plugins_enabled,
            **demo_fields,
            **self._landlock_status_dict(),
            "webtransport": self._webtransport_status_dict(),
        }

    def _webtransport_status_dict(self) -> dict:
        state = getattr(self, "webtransport_state", None)
        if state is None:
            from meshchatx.src.backend.webtransport_sidecar import (
                WebTransportSidecarState,
            )

            state = WebTransportSidecarState()
            self.webtransport_state = state
        return state.status_dict()

    def wait_until_network_ready(self, timeout: float | None = None) -> bool:
        if (
            self._network_ready
            and self.current_context
            and self.current_context.running
        ):
            return True
        return self._network_ready_event.wait(timeout)

    def start_network_setup_in_background(
        self,
        identity: RNS.Identity | None = None,
    ) -> None:
        pending = identity if identity is not None else self._pending_identity
        if pending is None:
            raise RuntimeError("No identity available for network setup")
        self._pending_identity = pending
        if (
            self._network_ready
            and self.current_context
            and self.current_context.running
        ):
            return
        with self._network_setup_lock:
            if self._network_setup_thread and self._network_setup_thread.is_alive():
                return
            self._set_startup_stage("starting")
            thread = threading.Thread(
                target=self._run_network_setup,
                name="meshchatx-network-setup",
                daemon=True,
            )
            self._network_setup_thread = thread
            thread.start()

    def _run_network_setup(self) -> None:
        identity = self._pending_identity
        if identity is None:
            self._set_startup_stage("failed", "No identity available for network setup")
            return
        try:
            if self._reticulum_config_choice_required:
                self._set_startup_stage("config_choice")
                self._reticulum_config_choice_event.wait()
            self.setup_identity(identity)
            if self.config is not None and getattr(self, "session_secret_key", None):
                try:
                    self.config.auth_session_secret.set(self.session_secret_key)
                except Exception as exc:
                    print(f"Failed to persist session secret into config: {exc}")
            self._mark_network_ready()
            self._finish_deferred_startup_services()
            print("Network stack ready", flush=True)
            if self.websocket_clients:
                try:
                    AsyncUtils.run_async(
                        self.websocket_broadcast(
                            {
                                "type": "startup_status",
                                "status": "ok",
                                "stage": "ready",
                                "network_ready": True,
                            },
                        ),
                    )
                except Exception:
                    pass
        except Exception as exc:
            traceback.print_exc()
            self._mark_network_degraded(str(exc))
            if self.websocket_clients:
                try:
                    AsyncUtils.run_async(
                        self.websocket_broadcast(
                            {
                                "type": "startup_status",
                                "status": "failed",
                                "stage": "failed",
                                "network_ready": False,
                                "network_degraded": True,
                                "ui_ready": True,
                                "error": str(exc),
                            },
                        ),
                    )
                except Exception:
                    pass

    def _limited_bandwidth_enabled_for_identity(self, identity: RNS.Identity) -> bool:
        """Resolve the mode for an identity before or after context setup."""
        try:
            identity_hash = identity.hash.hex()
        except Exception:
            return False
        ctx = self.current_context
        if (
            ctx is not None
            and getattr(ctx, "identity_hash", None) == identity_hash
            and getattr(ctx, "config", None) is not None
        ):
            return limited_bandwidth_enabled(ctx.config)
        database_path = os.path.join(
            self.storage_dir,
            "identities",
            identity_hash,
            "database.db",
        )
        return read_stored_limited_bandwidth_enabled(database_path)

    def _sync_discovery_autoconnect_pause(self, identity: RNS.Identity | None = None):
        """Apply the current identity's runtime discovery-autoconnect gate."""
        try:
            from meshchatx.src.backend.rns_discovery_live import (
                set_discovery_autoconnect_paused,
            )

            subject = identity
            if subject is None and self.current_context is not None:
                subject = self.current_context.identity
            enabled = (
                self._limited_bandwidth_enabled_for_identity(subject)
                if subject is not None
                else False
            )
            set_discovery_autoconnect_paused(enabled)
        except Exception as exc:
            logger.debug("Could not apply limited-bandwidth discovery gate: %s", exc)

    def setup_identity(self, identity: RNS.Identity):
        identity_hash = identity.hash.hex()

        self.running = True

        # Check if we already have a context for this identity
        if identity_hash in self.contexts:
            identity_storage_dir = os.path.join(
                self.storage_dir,
                "identities",
                identity_hash,
            )
            if not os.path.isdir(identity_storage_dir):
                stale = self.contexts.pop(identity_hash)
                with contextlib.suppress(Exception):
                    stale.teardown()
            else:
                self.current_context = self.contexts[identity_hash]
                if not self.current_context.running:
                    self.current_context.setup()
                # Rebind app-level log sinks: keep-alive switches skip the
                # new-context path below, which would leave these pointed at
                # the previously selected identity's database.
                memory_log_handler.set_database(self.current_context.database)
                if hasattr(self, "_crash_recovery") and self._crash_recovery:
                    self._crash_recovery.set_database(self.current_context.database)
                    self._crash_recovery.log_handler = memory_log_handler
                self.web_audio_bridge.configure(
                    self.current_context.telephone_manager,
                    self.current_context.config,
                    force_enabled=self.web_audio_required(),
                )
                self._sync_discovery_autoconnect_pause(identity=identity)
                if self._network_ready:
                    self._finish_deferred_startup_services()
                self._apply_demo_mode_runtime()
                return

        # Initialize Reticulum if not already done
        if not hasattr(self, "reticulum"):
            self._set_startup_stage("rns")
            self._ensure_reticulum_config()
            rns_loglevel = _resolve_rns_loglevel(self._rns_loglevel_cli)
            self._sync_discovery_autoconnect_pause(identity=identity)
            self.reticulum = _create_reticulum_instance(
                self.reticulum_config_dir,
                loglevel=rns_loglevel,
            )
            _restore_rns_console_logging_after_reticulum_init(self)
            self.page_node_manager.load_nodes()
            self.plugin_manager.set_app(self)

        # Create new context
        self._set_startup_stage("identity")
        context = IdentityContext(identity, self)
        self.contexts[identity_hash] = context
        self.current_context = context
        context.setup()
        self._sync_discovery_autoconnect_pause(identity=identity)
        self.web_audio_bridge.configure(
            context.telephone_manager,
            context.config,
            force_enabled=self.web_audio_required(),
        )

        for node in self.page_node_manager.nodes.values():
            if node.running and node.destination:
                self._register_local_page_node_announce(node)

        # Link database to memory log handler
        memory_log_handler.set_database(context.database)

        # Wire crash recovery with DB + log handler for adaptive diagnostics
        if hasattr(self, "_crash_recovery") and self._crash_recovery:
            self._crash_recovery.set_database(context.database)
            self._crash_recovery.log_handler = memory_log_handler

        # Start health monitor if not already running
        if not hasattr(self, "_health_monitor") or self._health_monitor is None:
            self._health_monitor = HealthMonitor(
                log_handler=memory_log_handler,
                app=self,
            )
            self._health_monitor.start()

        if self._network_ready:
            self._finish_deferred_startup_services()

        self._apply_demo_mode_runtime()

    def _apply_demo_mode_runtime(self) -> None:
        if not self.demo_mode:
            return
        ctx = self.current_context
        if not ctx or not ctx.config:
            return
        self.plugins_enabled = False
        ctx.config.privacy_mode_enabled.set(True)
        ctx.config.auto_announce_enabled.set(False)
        if self.auth_enabled_initial:
            ctx.config.auth_enabled.set(True)
        if self.auth_enabled and ctx.config.auth_password_hash.get() is None:
            password = demo_auth_password_from_env()
            password_hash = bcrypt.hashpw(
                password.encode("utf-8"),
                bcrypt.gensalt(),
            ).decode("utf-8")
            ctx.config.auth_password_hash.set(password_hash)
            self._bump_auth_session_epoch()

    def _finish_deferred_startup_services(self) -> None:
        """Start non-critical services after network_ready is published."""
        context = self.current_context
        if context is not None:
            try:
                context.setup_deferred_services()
            except Exception as exc:
                print(f"Deferred identity services failed: {exc}", flush=True)
        self._start_deferred_reticulum_services()

    def _start_deferred_reticulum_services(self) -> None:
        if self._reticulum_secondary_started:
            return
        if not hasattr(self, "reticulum"):
            return
        # Mark started only after the attempts run: setting the flag first
        # would leave a mid-run failure permanently unretried.
        try:
            self.page_node_manager.start_all()
            for node in self.page_node_manager.nodes.values():
                if node.running and node.destination:
                    self._register_local_page_node_announce(node)
        except Exception as exc:
            print(f"Deferred page node start failed: {exc}", flush=True)
        if self.plugins_enabled:
            try:
                self.plugin_manager.install_bundled_examples()
            except Exception as exc:
                print(f"Bundled plugin sync failed: {exc}", flush=True)
            try:
                self.plugin_manager.restore_enabled_hooks()
            except Exception as exc:
                print(f"Plugin hook restore failed: {exc}", flush=True)
        try:
            self.sideband_plugin_loader.reload()
            self._ensure_sideband_telemetry_loop()
        except Exception as exc:
            print(f"Sideband plugin loader init failed: {exc}")
        self._reticulum_secondary_started = True

    def _checkpoint_and_close(self):
        # delegated to database instance
        self.database._checkpoint_and_close()

    def _get_identity_bytes(self) -> bytes:
        return self.identity_manager.get_identity_bytes(self.identity)

    def cleanup_rns_state_for_identity(self, identity_hash):
        if not identity_hash:
            return

        if isinstance(identity_hash, str):
            identity_hash_bytes = bytes.fromhex(identity_hash)
            identity_hash_hex = identity_hash
        else:
            identity_hash_bytes = identity_hash
            identity_hash_hex = identity_hash.hex()

        print(f"Aggressively cleaning up RNS state for identity {identity_hash_hex}")

        # 1. Deregister destinations
        try:
            # We iterate over a copy of the list because we are modifying it
            for destination in list(RNS.Transport.destinations):
                match = False
                # check identity hash
                if hasattr(destination, "identity") and destination.identity:
                    if destination.identity.hash == identity_hash_bytes:
                        match = True

                if match:
                    print(
                        f"Deregistering RNS destination {destination} ({RNS.prettyhexrep(destination.hash)})",
                    )
                    RNS.Transport.deregister_destination(destination)
        except Exception as e:
            print(f"Error while cleaning up RNS destinations: {e}")

        # 2. Teardown active links
        try:
            for link in list(RNS.Transport.active_links):
                match = False
                # check if local identity or destination matches
                if hasattr(link, "destination") and link.destination:
                    if (
                        hasattr(link.destination, "identity")
                        and link.destination.identity
                    ):
                        if link.destination.identity.hash == identity_hash_bytes:
                            match = True

                if match:
                    print(f"Tearing down RNS link {link}")
                    try:
                        link.teardown()
                    except Exception:
                        pass
        except Exception as e:
            print(f"Error while cleaning up RNS links: {e}")

    def _clear_mesh_link_caches(self):
        """Drop process-global mesh links so identity switch cannot reuse sessions."""
        clear_all_cached_links()
        clear_all_nomadnet_cached_links()

    def _drop_auto_resend_locks(self, identity_hash: str | None) -> None:
        """Drop idle auto-resend locks for a torn-down identity."""
        if not identity_hash:
            return
        coord = getattr(self, "_auto_resend_coordinator", None)
        if coord is None:
            return
        with contextlib.suppress(Exception):
            coord.drop_identity(identity_hash)
        canonical = normalize_identity_storage_hash(identity_hash)
        if canonical and canonical != identity_hash:
            with contextlib.suppress(Exception):
                coord.drop_identity(canonical)

    def teardown_identity(self):
        if self.current_context:
            # Do not clear self.running here: per-context loops already exit on
            # ctx.running/session_id, and an app-wide stop would kill loops for
            # other kept-alive contexts whose ctx.running stays True.
            identity_hash = self.current_context.identity_hash
            self.current_context.teardown()
            if identity_hash in self.contexts:
                del self.contexts[identity_hash]
            self.current_context = None
            # The context DB is closed. Drop the stale handle so later log
            # emits buffer in memory instead of hitting a dead SQLite file.
            memory_log_handler.set_database(None)
            # Drop Nomad and RNS links that may have identified as the prior identity.
            self._clear_mesh_link_caches()
            self._drop_auto_resend_locks(identity_hash)
            gc.collect()

    def _teardown_all_contexts_for_reload(self):
        # Stop per-identity long-running services before tearing down contexts.
        um = getattr(self, "update_manager", None)
        if um is not None:
            with contextlib.suppress(Exception):
                um.stop()

        for identity_hash in list(self.contexts.keys()):
            ctx = self.contexts.get(identity_hash)
            if ctx is None:
                continue
            bot_handler = getattr(ctx, "bot_handler", None)
            if bot_handler is not None:
                with contextlib.suppress(Exception):
                    bot_handler.stop_all()
            with contextlib.suppress(Exception):
                self.stop_local_propagation_node(context=ctx)

        # Stop page node mesh servers before resetting transport state.
        if hasattr(self, "page_node_manager"):
            with contextlib.suppress(Exception):
                self.page_node_manager.teardown()

        for identity_hash in list(self.contexts.keys()):
            ctx = self.contexts.get(identity_hash)
            if ctx is None:
                continue
            with contextlib.suppress(Exception):
                ctx.teardown()

        dropped_identity_hashes = list(self.contexts.keys())
        self.contexts.clear()
        self.current_context = None
        self.running = False
        # Context DBs are closed. Stop the log handler from writing to a
        # stale handle during the reload gap.
        memory_log_handler.set_database(None)
        # Same drop as teardown_identity. Reload and zip restore must not keep
        # Nomad or RNS Link sessions from the torn-down identities.
        self._clear_mesh_link_caches()
        for identity_hash in dropped_identity_hashes:
            self._drop_auto_resend_locks(identity_hash)
        gc.collect()

    async def _send_rns_reload_status(
        self,
        stage: str,
        message: str,
        *,
        level: str = "info",
        in_progress: bool = True,
    ):
        with contextlib.suppress(Exception):
            await self.websocket_broadcast(
                {
                    "type": "reticulum_reload_status",
                    "stage": stage,
                    "message": message,
                    "level": level,
                    "in_progress": in_progress,
                },
            )

    def _force_close_listener(self, listener):
        """Aggressively close a multiprocessing.connection.Listener.

        Calls Listener.close() and additionally drills through the inner
        SocketListener wrapper to close the underlying socket file descriptor.
        Necessary because the rpc_loop thread can retain references to the
        listener that prevent the kernel from releasing abstract AF_UNIX
        addresses on plain close().
        """
        try:
            if hasattr(listener, "close"):
                with contextlib.suppress(Exception):
                    listener.close()
        finally:
            socket_type = getattr(socket, "SocketType", None)
            wrappers = [listener]

            listener_inner = getattr(listener, "_listener", None)
            if listener_inner is not None:
                wrappers.append(listener_inner)

            for wrapper in list(wrappers):
                inner_socket = getattr(wrapper, "_socket", None)
                if inner_socket is not None:
                    wrappers.append(inner_socket)
                plain_socket = getattr(wrapper, "socket", None)
                if plain_socket is not None:
                    wrappers.append(plain_socket)

            for obj in wrappers:
                if socket_type is None or not isinstance(obj, socket_type):
                    continue
                fileno = -1
                try:
                    fileno = obj.fileno()
                except Exception:
                    pass
                with contextlib.suppress(Exception):
                    obj.close()
                if fileno != -1:
                    try:
                        os.close(fileno)
                    except OSError:
                        pass

            for wrapper in wrappers:
                with contextlib.suppress(Exception):
                    if hasattr(wrapper, "_socket"):
                        wrapper._socket = None
                with contextlib.suppress(Exception):
                    if hasattr(wrapper, "socket"):
                        wrapper.socket = None
            with contextlib.suppress(Exception):
                if hasattr(listener, "_listener"):
                    listener._listener = None

    def _force_close_abstract_unix_addr(self, addr) -> bool:
        """Close every socket FD in the current process bound to addr.

        Returns True if any FD was closed. addr is expected to be a string
        starting with a NUL byte (abstract AF_UNIX namespace).
        """
        if not (isinstance(addr, str) and addr.startswith("\0")):
            return False

        target_bytes = addr.encode("utf-8", errors="replace")
        target_no_nul = target_bytes[1:]
        closed_any = False

        try:
            current_process = psutil.Process()
            for conn in current_process.net_connections(kind="unix"):
                try:
                    laddr = getattr(conn, "laddr", None)
                    fd = getattr(conn, "fd", -1)
                    if not laddr or fd in (-1, None):
                        continue

                    if isinstance(laddr, str):
                        laddr_bytes = laddr.encode("utf-8", errors="replace")
                    elif isinstance(laddr, bytes):
                        laddr_bytes = laddr
                    else:
                        continue

                    laddr_no_nul = (
                        laddr_bytes[1:]
                        if laddr_bytes.startswith(b"\0")
                        else laddr_bytes
                    )

                    if (
                        laddr_bytes in (target_bytes, target_no_nul)
                        or laddr_no_nul == target_no_nul
                    ):
                        try:
                            os.close(fd)
                            closed_any = True
                            print(
                                f"Force closed lingering abstract UNIX FD {fd} for {addr[1:]}",
                            )
                        except OSError as fd_err:
                            print(
                                f"Failed to close FD {fd} for {addr[1:]}: {fd_err}",
                            )
                except Exception:
                    pass
        except Exception as e:
            print(f"Error scanning process for abstract UNIX FDs: {e}")

        if closed_any:
            gc.collect()
            time.sleep(0.2)

        return closed_any

    _reload_instance_suffix_re = re.compile(r"-reload-(\d+)-(\d+)$")
    _meshchat_reload_pid_max = 4_194_304
    _meshchat_reload_epoch_min = 1_577_836_800
    _meshchat_reload_epoch_max = 4_102_444_800

    @staticmethod
    def _reset_transport_globals_for_reload() -> None:
        """Clear RNS Transport globals so a new Reticulum can start cleanly.

        Reticulum.exit_handler sets Transport._should_run = False. Upstream
        Transport.start never flips it back, so hot reload must restore it or
        the new jobloop exits immediately and path/link tools stay dead while
        interface RX/TX counters still update.
        """
        RNS.Transport._should_run = True
        if hasattr(RNS.Transport, "jobs_running"):
            RNS.Transport.jobs_running = False
        RNS.Transport.interfaces = []
        RNS.Transport.local_client_interfaces = []
        RNS.Transport.destinations = []
        if hasattr(RNS.Transport, "destinations_map"):
            RNS.Transport.destinations_map = {}
        RNS.Transport.active_links = []
        RNS.Transport.pending_links = []
        # RNS 1.6 stores announce_handlers as a dict keyed by name hash;
        # 1.5.x used a list. Preserve whichever container type is active.
        existing_handlers = getattr(RNS.Transport, "announce_handlers", None)
        RNS.Transport.announce_handlers = (
            {} if isinstance(existing_handlers, dict) else []
        )
        RNS.Transport.announce_table = {}
        RNS.Transport.path_table = {}
        RNS.Transport.reverse_table = {}
        RNS.Transport.link_table = {}
        RNS.Transport.held_announces = {}
        RNS.Transport.tunnels = {}
        RNS.Transport.path_requests = {}
        RNS.Transport.path_states = {}
        rate_table_cls = getattr(
            getattr(RNS, "Storage", None), "AnnounceRateTable", None
        )
        RNS.Transport.announce_rate_table = (
            rate_table_cls(
                max_timestamps=getattr(RNS.Transport, "MAX_RATE_TIMESTAMPS", 16)
            )
            if rate_table_cls is not None
            else {}
        )
        RNS.Transport.control_destinations = []
        RNS.Transport.control_hashes = []
        RNS.Transport.mgmt_destinations = []
        RNS.Transport.mgmt_hashes = []

    @staticmethod
    def _looks_like_meshchat_hot_reload_tail(pid: int, epoch: int) -> bool:
        """Limit repairs to suffixes reload_reticulum actually writes.

        Hot reload uses -reload-{os.getpid()}-{int(time.time())}. Names like
        my-net-reload-peer must not be truncated.
        """
        if pid < 1 or pid > ReticulumMeshChat._meshchat_reload_pid_max:
            return False
        if (
            epoch < ReticulumMeshChat._meshchat_reload_epoch_min
            or epoch > ReticulumMeshChat._meshchat_reload_epoch_max
        ):
            return False
        return True

    @staticmethod
    def _strip_reload_instance_suffix(name):
        """Remove stacked MeshChat hot-reload tails only (validated pid + unix time)."""
        if not isinstance(name, str):
            return None
        out = name.strip()
        if not out:
            return None
        while True:
            m = ReticulumMeshChat._reload_instance_suffix_re.search(out)
            if not m or m.end() != len(out):
                break
            try:
                pid = int(m.group(1))
                epoch = int(m.group(2))
            except ValueError:
                break
            if not ReticulumMeshChat._looks_like_meshchat_hot_reload_tail(pid, epoch):
                break
            out = out[: m.start()].strip()
        return out or None

    def _read_reticulum_instance_name(self):
        """Return current Reticulum instance_name from config or None."""
        config_dir = self._normalize_reticulum_config_dir(
            getattr(self, "reticulum_config_dir", None),
        )
        config_path = os.path.join(config_dir, "config")
        if not os.path.isfile(config_path):
            return None

        cp = configparser.ConfigParser()
        try:
            cp.read(config_path)
        except configparser.Error:
            return None
        if not cp.has_section("reticulum"):
            return None
        return cp.get("reticulum", "instance_name", fallback=None)

    def _repair_reticulum_instance_name_corruption(self):
        """Rewrite persisted instance_name if hot-reload suffixes were left on disk."""
        raw = self._read_reticulum_instance_name()
        if not raw:
            return
        cleaned = ReticulumMeshChat._strip_reload_instance_suffix(raw)
        if cleaned == raw or cleaned is None:
            return
        self._write_reticulum_instance_name(cleaned)

    def _write_reticulum_instance_name(self, instance_name):
        """Persist a Reticulum instance_name value into the config."""
        config_dir = self._normalize_reticulum_config_dir(
            getattr(self, "reticulum_config_dir", None),
        )
        config_path = os.path.join(config_dir, "config")
        cp = configparser.ConfigParser()
        try:
            cp.read(config_path)
        except configparser.Error:
            cp = configparser.ConfigParser()
        if not cp.has_section("reticulum"):
            cp.add_section("reticulum")
        cp.set("reticulum", "instance_name", instance_name)
        # Write through a sibling tmp + rename: the live Reticulum config
        # must never be left half-written if the process dies mid-save.
        buf = io.StringIO()
        cp.write(buf)
        atomic_write_text(config_path, buf.getvalue())

    async def reload_reticulum(self):
        async with self._reticulum_reload_lock:
            return await self._reload_reticulum_locked()

    async def _reload_reticulum_locked(self):
        print("Hot reloading Reticulum stack...")
        # Keep reference to old reticulum instance for cleanup
        old_reticulum = getattr(self, "reticulum", None)
        identity_to_restore = self.identity
        identity_hashes = []
        for ctx in list(self.contexts.values()):
            with contextlib.suppress(Exception):
                identity_hashes.append(ctx.identity.hash)
        if not identity_hashes:
            identity_hash = getattr(identity_to_restore, "hash", None)
            if identity_hash:
                identity_hashes.append(identity_hash)

        try:
            if identity_to_restore is None:
                raise RuntimeError(
                    "Cannot reload Reticulum without an active identity context.",
                )
            await self._send_rns_reload_status(
                "starting",
                "Reloading RNS stack...",
            )

            # Signal background loops to exit
            self._identity_session_id += 1
            self._network_ready = False

            await self._send_rns_reload_status(
                "stopping-services",
                "Stopping bots and mesh services across identities...",
            )
            # Context teardown blocks on Event.wait and sleeps. Keep the web
            # loop responsive while it runs.
            await asyncio.to_thread(self._teardown_all_contexts_for_reload)

            # Give loops a moment to finish
            await asyncio.sleep(2)

            await self._send_rns_reload_status(
                "deregistering",
                "Deregistering destinations and active links...",
            )
            for identity_hash in identity_hashes:
                self.cleanup_rns_state_for_identity(identity_hash)

            # Close RNS instance first to let it detach interfaces naturally
            await self._send_rns_reload_status(
                "detaching",
                "Detaching interfaces and shutting down Reticulum...",
            )
            try:
                # Use class method to ensure all instances are cleaned up if any.
                # exit_handler and the socketserver shutdowns below can park
                # for seconds, so keep them off the aiohttp loop.
                await asyncio.to_thread(RNS.Reticulum.exit_handler)
            except Exception as e:
                print(f"Warning during RNS exit: {e}")

            # Aggressively close RNS interfaces to release sockets if they didn't close
            try:
                interfaces = []
                if hasattr(RNS.Transport, "interfaces"):
                    interfaces.extend(RNS.Transport.interfaces)
                if hasattr(RNS.Transport, "local_client_interfaces"):
                    interfaces.extend(RNS.Transport.local_client_interfaces)

                for interface in interfaces:
                    try:
                        # Generic socketserver shutdown
                        if hasattr(interface, "server") and interface.server:
                            try:
                                interface.server.shutdown()
                                interface.server.server_close()
                            except Exception:
                                pass

                        # AutoInterface specific
                        if hasattr(interface, "interface_servers"):
                            for server in interface.interface_servers.values():
                                try:
                                    server.shutdown()
                                    server.server_close()
                                except Exception:
                                    pass

                        # For LocalServerInterface which Reticulum doesn't close properly
                        if hasattr(interface, "server") and interface.server:
                            try:
                                interface.server.shutdown()
                                interface.server.server_close()
                            except Exception:
                                pass

                        # TCPClientInterface/etc
                        if hasattr(interface, "socket") and interface.socket:
                            try:
                                # Check if socket is still valid before shutdown
                                if (
                                    hasattr(interface.socket, "fileno")
                                    and interface.socket.fileno() != -1
                                ):
                                    try:
                                        interface.socket.shutdown(socket.SHUT_RDWR)
                                    except Exception:
                                        pass
                                    try:
                                        interface.socket.close()
                                    except Exception:
                                        pass
                            except Exception:
                                pass

                        interface.detach()
                        interface.detached = True
                    except Exception as e:
                        print(f"Warning closing interface during reload: {e}")
            except Exception as e:
                print(f"Warning during aggressive interface cleanup: {e}")

            if old_reticulum:
                rpc_listener_names = [
                    "rpc_listener",
                    "_Reticulum__rpc_listener",
                    "_rpc_listener",
                ]
                for attr_name in rpc_listener_names:
                    if hasattr(old_reticulum, attr_name):
                        listener = getattr(old_reticulum, attr_name)
                        if listener:
                            try:
                                print(
                                    f"Forcing closure of RPC listener in {attr_name}...",
                                )
                                self._force_close_listener(listener)
                                setattr(old_reticulum, attr_name, None)
                            except Exception as e:
                                print(f"Warning closing RPC listener {attr_name}: {e}")

            # Clear RNS singleton and internal state to allow re-initialization
            try:
                # Reticulum uses private variables for singleton and state control
                # We need to clear them so we can create a new instance
                if hasattr(RNS.Reticulum, "_Reticulum__instance"):
                    # Keep the instance object until we're done waiting for sockets.
                    # Some Reticulum background workers still consult get_instance().
                    pass
                if hasattr(RNS.Reticulum, "_Reticulum__exit_handler_ran"):
                    RNS.Reticulum._Reticulum__exit_handler_ran = False
                if hasattr(RNS.Reticulum, "_Reticulum__interface_detach_ran"):
                    RNS.Reticulum._Reticulum__interface_detach_ran = False

                self._reset_transport_globals_for_reload()
                clear_all_cached_links()
                clear_all_nomadnet_cached_links()

                # Clear Identity globals
                RNS.Identity.known_destinations = {}
                RNS.Identity.known_ratchets = {}
                stale_store = getattr(RNS.Identity, "known_destinations_store", None)
                if stale_store is not None:
                    with contextlib.suppress(Exception):
                        stale_store.close()
                    RNS.Identity.known_destinations_store = None

                # Unregister old exit handlers from atexit if possible
                try:
                    # Reticulum uses a staticmethod exit_handler
                    atexit.unregister(RNS.Reticulum.exit_handler)
                except Exception:
                    pass

            except Exception as e:
                print(f"Warning clearing RNS state: {e}")

            # Remove reticulum instance from self
            if hasattr(self, "reticulum"):
                del self.reticulum

            print("Waiting for ports to settle...")
            await asyncio.sleep(4)

            # Detect RPC type from reticulum instance if possible, otherwise default to both
            rpc_addrs = []
            if old_reticulum:
                if hasattr(old_reticulum, "rpc_addr") and old_reticulum.rpc_addr:
                    rpc_addrs.append(
                        (
                            old_reticulum.rpc_addr,
                            getattr(old_reticulum, "rpc_type", "AF_INET"),
                        ),
                    )

            # Also check the config file for ports
            try:
                config_dir = self._normalize_reticulum_config_dir(
                    getattr(self, "reticulum_config_dir", None),
                )
                config_path = os.path.join(config_dir, "config")
                if os.path.isfile(config_path):
                    cp = configparser.ConfigParser()
                    try:
                        cp.read(config_path)
                    except configparser.Error:
                        pass
                    else:
                        if cp.has_section("reticulum"):
                            rpc_port = cp.getint(
                                "reticulum",
                                "rpc_port",
                                fallback=37429,
                            )
                            rpc_bind = cp.get(
                                "reticulum",
                                "rpc_bind",
                                fallback="127.0.0.1",
                            )
                            shared_port = cp.getint(
                                "reticulum",
                                "shared_instance_port",
                                fallback=37428,
                            )
                            shared_bind = cp.get(
                                "reticulum",
                                "shared_instance_bind",
                                fallback="127.0.0.1",
                            )

                            # Only add if not already there
                            if not any(
                                addr == (rpc_bind, rpc_port) for addr, _ in rpc_addrs
                            ):
                                rpc_addrs.append(((rpc_bind, rpc_port), "AF_INET"))
                            if not any(
                                addr == (shared_bind, shared_port)
                                for addr, _ in rpc_addrs
                            ):
                                rpc_addrs.append(
                                    ((shared_bind, shared_port), "AF_INET"),
                                )
            except Exception as e:
                print(f"Warning reading Reticulum config for ports: {e}")

            if not rpc_addrs:
                rpc_addrs.append((("127.0.0.1", 37429), "AF_INET"))
                rpc_addrs.append((("127.0.0.1", 37428), "AF_INET"))

            abstract_unix_addr_in_use_after_wait = False
            reload_probe_attempts = 3
            for i in range(reload_probe_attempts):
                all_free = True
                for addr, family_str in rpc_addrs:
                    try:
                        family = (
                            socket.AF_INET
                            if family_str == "AF_INET"
                            else socket.AF_UNIX
                        )
                        s = socket.socket(family, socket.SOCK_STREAM)
                        s.settimeout(0.5)
                        try:
                            # Use SO_REUSEADDR to check if we can actually bind
                            if family == socket.AF_INET:
                                s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
                            s.bind(addr)
                            s.close()
                        except OSError:
                            addr_display = addr
                            if (
                                family == socket.AF_UNIX
                                and isinstance(addr, str)
                                and addr.startswith("\0")
                            ):
                                addr_display = addr[1:] + " (abstract)"

                            print(
                                f"RPC addr {addr_display} still in use... (attempt {i + 1}/{reload_probe_attempts})",
                            )
                            s.close()
                            is_abstract_unix_addr = (
                                family == socket.AF_UNIX
                                and isinstance(addr, str)
                                and addr.startswith("\0")
                            )
                            if is_abstract_unix_addr:
                                released = False
                                if self._force_close_abstract_unix_addr(addr):
                                    try:
                                        s2 = socket.socket(
                                            socket.AF_UNIX,
                                            socket.SOCK_STREAM,
                                        )
                                        try:
                                            s2.bind(addr)
                                            s2.close()
                                            print(
                                                f"Released abstract RPC addr {addr_display} from this process.",
                                            )
                                            released = True
                                        except OSError:
                                            s2.close()
                                    except Exception:
                                        pass

                                if released:
                                    continue

                                all_free = False
                                continue

                            all_free = False

                            # If we are stuck, try to force close the connection manually
                            if i > 1:
                                try:
                                    current_process = psutil.Process()
                                    # We use kind='all' to catch both TCP and UNIX sockets
                                    for conn in current_process.net_connections(
                                        kind="all",
                                    ):
                                        try:
                                            match = False
                                            if conn.laddr:
                                                if (
                                                    family_str == "AF_INET"
                                                    and isinstance(conn.laddr, tuple)
                                                ):
                                                    # Match IP and port for IPv4
                                                    if conn.laddr.port == addr[1] and (
                                                        conn.laddr.ip == addr[0]
                                                        or addr[0] == "0.0.0.0"  # noqa: S104
                                                    ):
                                                        match = True
                                                elif family_str == "AF_UNIX":
                                                    # Match path for UNIX sockets, including abstract
                                                    # Psutil sometimes returns abstract addresses as strings or bytes,
                                                    # with or without the leading null byte.
                                                    laddr = conn.laddr

                                                    # Normalize both to bytes for comparison
                                                    target_addr = (
                                                        addr
                                                        if isinstance(addr, bytes)
                                                        else addr.encode()
                                                        if isinstance(addr, str)
                                                        else b""
                                                    )
                                                    current_laddr = (
                                                        laddr
                                                        if isinstance(laddr, bytes)
                                                        else laddr.encode()
                                                        if isinstance(laddr, str)
                                                        else b""
                                                    )

                                                    if (
                                                        current_laddr == target_addr
                                                        or (
                                                            target_addr.startswith(
                                                                b"\0",
                                                            )
                                                            and current_laddr
                                                            == target_addr[1:]
                                                        )
                                                        or (
                                                            current_laddr.startswith(
                                                                b"\0",
                                                            )
                                                            and target_addr
                                                            == current_laddr[1:]
                                                        )
                                                    ):
                                                        match = True
                                                    elif (
                                                        target_addr in current_laddr
                                                        or current_laddr in target_addr
                                                    ):
                                                        # Last resort: partial match
                                                        if (
                                                            len(target_addr) > 5
                                                            and len(current_laddr) > 5
                                                        ):
                                                            match = True

                                            if match:
                                                # If we found a match, force close the file descriptor
                                                # to tell the OS to release the socket immediately.
                                                status_str = getattr(
                                                    conn,
                                                    "status",
                                                    "UNKNOWN",
                                                )
                                                print(
                                                    f"Force closing lingering {family_str} connection {conn.laddr} (status: {status_str})",
                                                )

                                                try:
                                                    if (
                                                        hasattr(conn, "fd")
                                                        and conn.fd != -1
                                                    ):
                                                        try:
                                                            os.close(conn.fd)
                                                        except Exception as fd_err:
                                                            print(
                                                                f"Failed to close FD {getattr(conn, 'fd', 'N/A')}: {fd_err}",
                                                            )
                                                except Exception:
                                                    pass
                                        except Exception:
                                            pass
                                except Exception as e:
                                    print(
                                        f"Error during manual RPC connection kill: {e}",
                                    )

                            break
                    except Exception as e:
                        print(f"Error checking RPC addr {addr}: {e}")

                if all_free:
                    print("All RNS ports/sockets are free.")
                    break

                await asyncio.sleep(1)

            if not all_free:
                await asyncio.sleep(2)
                for addr, family_str in rpc_addrs:
                    if (
                        family_str == "AF_UNIX"
                        and isinstance(addr, str)
                        and addr.startswith("\0")
                    ):
                        with contextlib.suppress(Exception):
                            self._force_close_abstract_unix_addr(addr)

                last_check_all_free = True
                for addr, family_str in rpc_addrs:
                    try:
                        family = (
                            socket.AF_INET
                            if family_str == "AF_INET"
                            else socket.AF_UNIX
                        )
                        s = socket.socket(family, socket.SOCK_STREAM)
                        try:
                            s.bind(addr)
                            s.close()
                        except OSError:
                            s.close()
                            is_abstract = (
                                family == socket.AF_UNIX
                                and isinstance(addr, str)
                                and addr.startswith("\0")
                            )
                            if is_abstract:
                                abstract_unix_addr_in_use_after_wait = True
                                continue
                            last_check_all_free = False
                            break
                        except Exception:
                            pass
                    except Exception:
                        pass

                if not last_check_all_free:
                    raise OSError(
                        "Timeout waiting for RNS ports to be released. Cannot restart.",
                    )
                print("RNS ports finally free after last-second check.")

            gc.collect()

            if hasattr(RNS.Reticulum, "_Reticulum__instance"):
                RNS.Reticulum._Reticulum__instance = None

            switched_instance_name = None
            instance_restore_name = None
            if abstract_unix_addr_in_use_after_wait:
                stored_instance_name = self._read_reticulum_instance_name()
                stable_base = ReticulumMeshChat._strip_reload_instance_suffix(
                    stored_instance_name,
                )
                instance_restore_name = (
                    stable_base if stable_base is not None else "default"
                )
                switched_instance_name = (
                    f"{instance_restore_name}-reload-{os.getpid()}-{int(time.time())}"
                )
                self._write_reticulum_instance_name(switched_instance_name)
                print(
                    "Abstract UNIX RPC address remained busy. "
                    f"Retrying with temporary instance_name={switched_instance_name}",
                )

            self.running = True
            await self._send_rns_reload_status(
                "starting-services",
                "Starting identity services again...",
            )
            try:
                self.setup_identity(identity_to_restore)
            finally:
                if switched_instance_name:
                    self._write_reticulum_instance_name(instance_restore_name)
            self._mark_network_ready()
            self._finish_deferred_startup_services()
            await self._send_rns_reload_status(
                "done",
                "RNS reload complete.",
                level="success",
                in_progress=False,
            )

            return True
        except Exception as e:
            print(f"Hot reload failed: {e}")

            traceback.print_exc()
            await self._send_rns_reload_status(
                "failed",
                f"RNS reload failed: {e!s}",
                level="error",
                in_progress=False,
            )

            # Try to recover if possible without wiping storage.
            # A failure between RNS shutdown and the attribute drop leaves a
            # dead self.reticulum that would make setup_identity reuse a
            # torn-down stack, so clear it (and the RNS singleton) first.
            # The singleton clear must run even when self.reticulum is already
            # gone: a failure after del self.reticulum but before __instance
            # was reset still leaves the singleton bound to the dead stack.
            if getattr(self, "reticulum", None) is not None:
                with contextlib.suppress(Exception):
                    RNS.Reticulum.exit_handler()
                with contextlib.suppress(Exception):
                    del self.reticulum
            with contextlib.suppress(Exception):
                RNS.Reticulum._Reticulum__instance = None

            if not hasattr(self, "reticulum") and identity_to_restore is not None:
                try:
                    self.setup_identity(identity_to_restore)
                    self._mark_network_ready()
                    self._finish_deferred_startup_services()
                    return False
                except Exception as recover_exc:
                    self._mark_network_degraded(
                        f"RNS reload failed and recovery failed: {recover_exc}",
                    )
            else:
                self._mark_network_degraded(f"RNS reload failed: {e}")

            return False

    async def hotswap_identity(self, identity_hash, keep_alive=False):
        async with self._identity_hotswap_lock:
            return await self._hotswap_identity_locked(
                identity_hash,
                keep_alive=keep_alive,
            )

    async def _hotswap_identity_locked(self, identity_hash, keep_alive=False):
        old_identity = self.identity

        main_identity_file = self.identity_file_path or os.path.join(
            self.storage_dir,
            "identity",
        )
        backup_identity_file = main_identity_file + ".bak"
        backup_created = False

        try:
            canonical = normalize_identity_storage_hash(identity_hash)
            if not canonical:
                raise ValueError("Invalid identity hash")
            # load the new identity
            identities_root = os.path.join(self.storage_dir, "identities")
            identity_dir = os.path.join(identities_root, canonical)
            identity_file = os.path.join(identity_dir, "identity")
            if not is_path_within_dir(identity_dir, identities_root):
                raise ValueError("Invalid identity hash")
            if not os.path.exists(identity_file):
                raise ValueError("Identity file not found")

            # Validate that the identity file can be loaded
            new_identity = RNS.Identity.from_file(identity_file)
            if not new_identity:
                raise ValueError("Identity file corrupted or invalid")

            # 1. Backup current identity file
            if os.path.exists(main_identity_file):
                _atomic_copy_identity_file(main_identity_file, backup_identity_file)
                backup_created = True

            # 2. teardown old identity if not keeping alive
            if not keep_alive:
                # Teardown waits on setup events and sleeps. Run it on a
                # worker thread so the web loop is not frozen.
                await asyncio.to_thread(self.teardown_identity)
                # Give a moment for destinations to clear from transport
                await asyncio.sleep(2)
            else:
                # Even when keeping the old context alive, never reuse mesh links
                # that may already be identified as the prior identity.
                self._clear_mesh_link_caches()

            # 3. update main identity file
            _atomic_copy_identity_file(identity_file, main_identity_file)

            # 4. setup new identity
            self.running = True
            # setup_identity initializes context if needed and sets it as current
            self.setup_identity(new_identity)

            # 5. broadcast update to clients
            await self.websocket_broadcast(
                {
                    "type": "identity_switched",
                    "identity_hash": canonical,
                    "display_name": (
                        self.config.display_name.get()
                        if hasattr(self, "config")
                        else "Unknown"
                    ),
                    "requires_reauth": bool(self.auth_enabled),
                },
            )

            # Clean up backup on success
            if backup_created and os.path.exists(backup_identity_file):
                os.remove(backup_identity_file)

            return True
        except Exception as e:
            print(f"Hotswap failed: {e}")
            traceback.print_exc()

            # RECOVERY: Try to switch back to last identity
            try:
                print("Attempting to restore previous identity...")
                if backup_created and os.path.exists(backup_identity_file):
                    _atomic_copy_identity_file(backup_identity_file, main_identity_file)
                    os.remove(backup_identity_file)

                self.running = True
                if old_identity:
                    self.setup_identity(old_identity)
            except Exception as recovery_err:
                print(f"Recovery failed: {recovery_err}")
                traceback.print_exc()

                # FINAL FAILSAFE: Create a brand new identity
                try:
                    print(
                        "CRITICAL: Restoration of previous identity failed. Creating a brand new emergency identity...",
                    )
                    new_id_data = self.create_identity(
                        display_name="Emergency Recovery",
                    )
                    new_id_hash = new_id_data["hash"]

                    # Try to load the newly created identity
                    emergency_identity_file = os.path.join(
                        self.storage_dir,
                        "identities",
                        new_id_hash,
                        "identity",
                    )
                    emergency_id = RNS.Identity.from_file(emergency_identity_file)

                    if emergency_id:
                        # Copy to main identity file
                        _atomic_copy_identity_file(
                            emergency_identity_file, main_identity_file
                        )
                        self.running = True
                        self.setup_identity(emergency_id)
                        print(f"Emergency identity created and loaded: {new_id_hash}")
                    else:
                        raise RuntimeError(
                            "Failed to load newly created emergency identity",
                        )

                except Exception as final_err:
                    print(
                        f"ULTIMATE FAILURE: Could not even create emergency identity: {final_err}",
                    )
                    traceback.print_exc()

            return False

    def backup_identity(self):
        return self.identity_manager.backup_identity(self.identity)

    def backup_identity_base32(self) -> str:
        return self.identity_manager.backup_identity_base32(self.identity)

    def list_identities(self):
        return self.identity_manager.list_identities(
            self.identity.hash.hex()
            if hasattr(self, "identity") and self.identity
            else None,
        )

    def create_identity(self, display_name=None):
        stamp_value = 0.0
        try:
            ctx = self.current_context
            if ctx is not None and getattr(ctx, "config", None) is not None:
                stamp_value = ctx.config.rns_identity_stamp_value.get() or 0.0
        except Exception:
            stamp_value = 0.0
        return self.identity_manager.create_identity(
            display_name,
            stamp_value=stamp_value,
        )

    def _evict_cached_identity_context(self, identity_hash: str) -> None:
        canonical = normalize_identity_storage_hash(identity_hash)
        if not canonical:
            return
        ctx = self.contexts.pop(canonical, None)
        if ctx is not None:
            with contextlib.suppress(Exception):
                ctx.teardown()
        self._propagation_sync_metrics.pop(canonical, None)
        self._drop_auto_resend_locks(canonical)

    def delete_identity(self, identity_hash):
        current_hash = (
            self.identity.hash.hex()
            if hasattr(self, "identity") and self.identity
            else None
        )
        # Tear down the live context before removing its storage so
        # background threads and the LXMF router stop touching on-disk
        # state first. Skip eviction when the delete will be refused
        # (invalid hash or the active identity) so a rejected request
        # cannot kill a live context.
        canonical = normalize_identity_storage_hash(identity_hash)
        current_canonical = normalize_identity_storage_hash(current_hash or "")
        if canonical and canonical != current_canonical:
            # A cached (non-active) context gets evicted and torn down before
            # its storage is removed.
            ctx = self.contexts.get(canonical)
            if ctx is not None:
                self._evict_cached_identity_context(identity_hash)
                # Eviction pops and tears down the context; if teardown
                # failed to stop it, refuse to delete storage it may still
                # be writing to.
                if getattr(ctx, "running", False):
                    msg = f"Identity {identity_hash} context still running"
                    raise ValueError(msg)
        return self.identity_manager.delete_identity(identity_hash, current_hash)

    def restore_identity_from_bytes(
        self,
        identity_bytes: bytes,
        display_name: str | None = None,
    ):
        return self.identity_manager.restore_identity_from_bytes(
            identity_bytes,
            display_name=display_name,
        )

    def restore_identity_from_base32(
        self,
        base32_value: str,
        display_name: str | None = None,
    ):
        return self.identity_manager.restore_identity_from_base32(
            base32_value,
            display_name=display_name,
        )

    def update_identity_metadata_cache(self):
        if not hasattr(self, "identity") or not self.identity:
            return

        identity_hash = self.identity.hash.hex()
        metadata = {
            "display_name": self.config.display_name.get(),
            "icon_name": self.config.lxmf_user_icon_name.get(),
            "icon_foreground_colour": self.config.lxmf_user_icon_foreground_colour.get(),
            "icon_background_colour": self.config.lxmf_user_icon_background_colour.get(),
            "lxmf_address": self.config.lxmf_address_hash.get(),
            "lxst_address": self.config.lxst_address_hash.get(),
        }
        self.identity_manager.update_metadata_cache(identity_hash, metadata)

    def _run_startup_auto_recovery(self):
        try:
            self.database.initialize()
            print("Attempting SQLite auto recovery on startup...")
            actions = []
            actions.append(
                {
                    "step": "wal_checkpoint",
                    "result": self.database.provider.checkpoint(),
                },
            )
            actions.append(
                {
                    "step": "integrity_check",
                    "result": self.database.provider.integrity_check(),
                },
            )
            self.database.provider.vacuum()
            self.database._tune_sqlite_pragmas()
            actions.append(
                {
                    "step": "quick_check_after",
                    "result": self.database.provider.quick_check(),
                },
            )
            print(f"Auto recovery completed: {actions}")
        finally:
            try:
                self.database.close_all()
            except Exception as e:
                print(f"Failed to close database during recovery: {e}")

    # gets app version from the synchronized Python version helper
    @staticmethod
    def get_app_version() -> str:
        return app_version

    @staticmethod
    def get_build_meta() -> dict:
        """Baked git commit / channel from meshchatx.src.build_meta."""
        try:
            from meshchatx.src import build_meta as _build_meta

            return dict(_build_meta.as_dict(app_version))
        except Exception:
            return {
                "git_commit": "",
                "git_commit_short": "",
                "build_channel": "local",
                "is_dev_build": False,
                "display_version": app_version,
            }

    def _api_reticulum_config_path(self) -> str | None:
        r = getattr(self, "reticulum", None)
        if r is not None:
            p = getattr(r, "configpath", None)
            if p:
                return str(p)
        rd = self._normalize_reticulum_config_dir(
            getattr(self, "reticulum_config_dir", None),
        )
        if rd:
            return os.path.join(rd, "config")
        return None

    @staticmethod
    def get_package_version(package_name: str, default: str = "unknown") -> str:
        """Resolve an installed distribution version for About /app/info.

        cx_Freeze and similar bundles often omit .dist-info. Fall back to module
        attributes and known submodule layouts (e.g. websockets.version).
        """
        try:
            from packaging.utils import canonicalize_name as _canonicalize_name
        except Exception:

            def _canonicalize_name(name: str) -> str:
                return str(name).strip().lower().replace("_", "-")

        def _from_metadata(dist_name: str) -> str | None:
            for candidate in dict.fromkeys((dist_name, _canonicalize_name(dist_name))):
                try:
                    v = importlib.metadata.version(candidate)
                    if v:
                        return str(v)
                except Exception:
                    pass
                try:
                    v = importlib.metadata.distribution(candidate).version
                    if v:
                        return str(v)
                except Exception:
                    pass
            return None

        resolved = _from_metadata(package_name)
        if resolved:
            return resolved

        module_name = package_name.replace("-", "_")
        top_level = module_name.split(".")[0]

        try:
            for dist_name in importlib.metadata.packages_distributions().get(
                top_level,
                (),
            ):
                resolved = _from_metadata(dist_name)
                if resolved:
                    return resolved
        except Exception:
            pass

        try:
            module = importlib.import_module(module_name)
            ver = getattr(module, "__version__", None)
            if ver:
                return str(ver)
        except Exception:
            pass

        if top_level == "websockets":
            try:
                from websockets.version import version as websockets_semver

                if websockets_semver:
                    return str(websockets_semver)
            except Exception:
                pass

        if top_level == "lxmfy":
            try:
                vmod = importlib.import_module("lxmfy.__version__")
                ver = getattr(vmod, "__version__", None)
                if ver:
                    return str(ver)
            except Exception:
                pass

        if top_level == "rns_filesync":
            try:
                module = importlib.import_module("rns_filesync")
                ver = getattr(module, "__version__", None)
                if ver:
                    return str(ver)
            except Exception:
                pass

        embedded_specs: dict[str, tuple[str, str]] = {
            "aiohttp": ("aiohttp", "__version__"),
            "aiohttp-session": ("aiohttp_session", "__version__"),
            "cryptography": ("cryptography", "__version__"),
            "psutil": ("psutil", "__version__"),
            "websockets": ("websockets", "__version__"),
            "bcrypt": ("bcrypt", "__version__"),
            "lxmfy": ("lxmfy", "__version__"),
            "rns-filesync": ("rns_filesync", "__version__"),
            "rns_filesync": ("rns_filesync", "__version__"),
        }
        if package_name in embedded_specs:
            mod_name, attr = embedded_specs[package_name]
            try:
                module = importlib.import_module(mod_name)
                ver = getattr(module, attr, None)
                if ver:
                    return str(ver)
            except Exception:
                pass

        return default

    @staticmethod
    def parse_discovery_patterns(value):
        if value is None:
            return []
        if isinstance(value, str):
            value = value.replace("\n", ",")
            return [part.strip() for part in value.split(",") if part.strip()]
        if isinstance(value, (list, tuple)):
            return [str(part).strip() for part in value if str(part).strip()]
        text_value = str(value).strip()
        return [text_value] if text_value else []

    @staticmethod
    def sanitize_discovery_patterns(
        value,
        max_patterns: int = 128,
        max_pattern_length: int = 128,
    ):
        sanitized = []
        seen = set()
        for pattern in ReticulumMeshChat.parse_discovery_patterns(value):
            cleaned = (
                pattern.replace("\r", "").replace("\n", "").replace(",", "").strip()
            )
            if not cleaned:
                continue
            cleaned = "".join(ch for ch in cleaned if ch.isprintable()).strip()
            if not cleaned:
                continue
            if len(cleaned) > max_pattern_length:
                cleaned = cleaned[:max_pattern_length]
            lowered = cleaned.lower()
            if lowered in seen:
                continue
            seen.add(lowered)
            sanitized.append(cleaned)
            if len(sanitized) >= max_patterns:
                break
        return sanitized

    @staticmethod
    def _reticulum_yes_no_preference(value, *, default):
        if value is None or value == "":
            return default
        if isinstance(value, bool):
            return value
        s = str(value).strip().lower()
        if s in ("false", "no", "0", "n", "off"):
            return False
        if s in ("true", "yes", "1", "y", "on"):
            return True
        return default

    @staticmethod
    def _bootstrap_only_request_yes_no(value):
        if value is None or value == "":
            return None
        if isinstance(value, bool):
            return "yes" if value else "no"
        s = str(value).strip().lower()
        if s in ("true", "yes", "1", "y", "on"):
            return "yes"
        if s in ("false", "no", "0", "n", "off"):
            return "no"
        return None

    @staticmethod
    def apply_bootstrap_only_to_interface(
        interface_details,
        data,
        default_enabled,
        *,
        updating_existing=False,
    ):
        if "bootstrap_only" in data:
            yn = ReticulumMeshChat._bootstrap_only_request_yes_no(
                data.get("bootstrap_only"),
            )
            if yn == "yes":
                interface_details["bootstrap_only"] = "yes"
            elif yn == "no":
                interface_details["bootstrap_only"] = "no"
            else:
                interface_details.pop("bootstrap_only", None)
            return
        if updating_existing:
            return
        if default_enabled:
            interface_details["bootstrap_only"] = "yes"
        else:
            interface_details.pop("bootstrap_only", None)

    @staticmethod
    def _to_jsonable(obj):
        if isinstance(obj, bytes):
            return obj.hex()
        if isinstance(obj, dict):
            return {k: ReticulumMeshChat._to_jsonable(v) for k, v in obj.items()}
        if isinstance(obj, list):
            return [ReticulumMeshChat._to_jsonable(v) for v in obj]
        return obj

    async def _reticulum_rpc(self, method, *args):
        # Shared-instance RNS methods block on an RPC socket. On the aiohttp
        # loop that freezes the whole server for the RPC deadline, so offload
        # those calls to a thread. Local Reticulum reads in-memory tables and
        # is cheap enough to call inline.
        reticulum = getattr(self, "reticulum", None)
        if not reticulum:
            return None
        fn = getattr(reticulum, method)
        if getattr(reticulum, "is_connected_to_shared_instance", False):
            return await asyncio.to_thread(fn, *args)
        return fn(*args)

    async def _aget_interface_stats_payload(self) -> dict:
        # get_interface_stats does a blocking socket RPC when connected to a
        # shared instance, and recv_bytes has no timeout. Calling it on the
        # aiohttp loop wedges the whole server when rnsd stalls, so run it in
        # a thread with a deadline and serve the last payload while dead.
        cache = getattr(self, "_interface_stats_cache", None)
        now = time.monotonic()
        if cache and now - cache[0] < _INTERFACE_STATS_CACHE_S:
            return cache[1]
        try:
            payload = await asyncio.wait_for(
                asyncio.to_thread(self._get_interface_stats_payload),
                timeout=_INTERFACE_STATS_RPC_TIMEOUT_S,
            )
        except Exception:
            # Timeout or RPC error: serve the last payload (or empty) and
            # extend the cache so polls do not pile threads on a dead RPC.
            # The stamp must be recomputed after the failed await or the
            # entry is born expired and every poll spawns a new thread.
            payload = cache[1] if cache else {"interfaces": []}
            self._interface_stats_cache = (time.monotonic(), payload)
            return payload
        self._interface_stats_cache = (time.monotonic(), payload)
        return payload

    def _get_interface_stats_payload(self) -> dict:
        empty: dict = {"interfaces": []}
        reticulum = getattr(self, "reticulum", None)
        if not reticulum:
            return empty
        try:
            raw = reticulum.get_interface_stats()
        except Exception as exc:
            logger.warning("Failed to get interface stats: %s", exc)
            return empty
        if not isinstance(raw, dict):
            return empty
        payload = self._to_jsonable(raw)
        for interface in payload.get("interfaces") or []:
            if isinstance(interface, dict) and "short_name" in interface:
                interface["interface_name"] = interface["short_name"]
        return payload

    @staticmethod
    def discovery_filter_candidates(interface):
        if not isinstance(interface, dict):
            return [str(interface)]
        candidates = []
        for key in (
            "name",
            "type",
            "reachable_on",
            "target_host",
            "remote",
            "listen_ip",
            "port",
            "target_port",
            "listen_port",
            "discovery_hash",
            "transport_id",
            "network_id",
            "network_name",
            "ifac_netname",
        ):
            value = interface.get(key)
            if value is not None and value != "":
                candidates.append(str(value))

        host = (
            interface.get("reachable_on")
            or interface.get("target_host")
            or interface.get("remote")
            or interface.get("listen_ip")
        )
        port = (
            interface.get("port")
            or interface.get("target_port")
            or interface.get("listen_port")
        )
        if host and port:
            candidates.append(f"{host}:{port}")
        return candidates

    @staticmethod
    def matches_discovery_pattern(patterns, interface):
        if not patterns:
            return False
        candidates = [
            value.lower()
            for value in ReticulumMeshChat.discovery_filter_candidates(interface)
        ]
        for pattern in patterns:
            normalized_pattern = str(pattern).lower()
            for candidate in candidates:
                if fnmatch.fnmatchcase(candidate, normalized_pattern):
                    return True
        return False

    @staticmethod
    def normalize_discovered_ifac_fields(interfaces):
        """Surface IFAC fields from discovery announces in a frontend-friendly shape.

        RNS publishes IFAC values in discovered interface dicts as
        ifac_netname and ifac_netkey (when the publishing interface
        sets publish_ifac = yes). The Reticulum config file uses
        network_name / passphrase instead. This helper keeps the raw
        RNS keys for backwards compatibility but also exposes the canonical
        config-style aliases (network_name and passphrase) and ensures
        the optional config_entry blob is always a string when present.

        Returns the list with new keys added. Missing values become None
        so the frontend can render placeholders consistently.
        """
        if not isinstance(interfaces, list):
            return interfaces
        normalized = []
        for entry in interfaces:
            if not isinstance(entry, dict):
                normalized.append(entry)
                continue
            updated = dict(entry)

            netname = updated.get("ifac_netname")
            netkey = updated.get("ifac_netkey")
            config_entry = updated.get("config_entry")

            if isinstance(netname, bytes):
                try:
                    netname = netname.decode("utf-8")
                except Exception:
                    netname = netname.hex()
            if isinstance(netkey, bytes):
                try:
                    netkey = netkey.decode("utf-8")
                except Exception:
                    netkey = netkey.hex()
            if isinstance(config_entry, bytes):
                try:
                    config_entry = config_entry.decode("utf-8")
                except Exception:
                    config_entry = None

            updated["ifac_netname"] = netname or None
            updated["ifac_netkey"] = netkey or None
            updated["config_entry"] = config_entry or None
            updated["network_name"] = updated["ifac_netname"]
            updated["passphrase"] = updated["ifac_netkey"]
            updated["publish_ifac"] = bool(
                updated["ifac_netname"] or updated["ifac_netkey"],
            )

            # Discovery announces are untrusted mesh data. Reject non-finite
            # or out-of-range coordinates before they reach map clients.
            lat = updated.get("latitude")
            lon = updated.get("longitude")
            if lat is not None or lon is not None:
                valid = (
                    isinstance(lat, (int, float))
                    and isinstance(lon, (int, float))
                    and not isinstance(lat, bool)
                    and not isinstance(lon, bool)
                    and math.isfinite(lat)
                    and math.isfinite(lon)
                    and -90.0 <= lat <= 90.0
                    and -180.0 <= lon <= 180.0
                )
                if not valid:
                    updated["latitude"] = None
                    updated["longitude"] = None
            normalized.append(updated)
        return normalized

    @staticmethod
    def filter_discovered_interfaces(
        interfaces,
        whitelist_patterns,
        blacklist_patterns,
    ):
        if not isinstance(interfaces, list):
            return interfaces
        whitelist = ReticulumMeshChat.sanitize_discovery_patterns(whitelist_patterns)
        blacklist = ReticulumMeshChat.sanitize_discovery_patterns(blacklist_patterns)
        return [
            interface
            for interface in interfaces
            if (
                (
                    not whitelist
                    or ReticulumMeshChat.matches_discovery_pattern(whitelist, interface)
                )
                and not ReticulumMeshChat.matches_discovery_pattern(
                    blacklist,
                    interface,
                )
            )
        ]

    def _default_announce_fetch_limit(self, aspect):
        ctx = self.current_context
        if not ctx or not ctx.config:
            return 2500
        keys = {
            "lxmf.delivery": ctx.config.announce_fetch_limit_lxmf_delivery,
            "nomadnetwork.node": ctx.config.announce_fetch_limit_nomadnetwork_node,
            "lxmf.propagation": ctx.config.announce_fetch_limit_lxmf_propagation,
            "lxst.telephony": ctx.config.announce_fetch_limit_lxmf_delivery,
        }
        cfg = keys.get(aspect)
        if cfg is None:
            return 2500
        v = cfg.get()
        if v is None or v < 1:
            return 2500
        return min(int(v), 100_000)

    def get_lxst_version(self) -> str:
        try:
            lxst = sys.modules[__name__].LXST
            lxst_version = getattr(lxst, "__version__", "unknown")
        except Exception:
            lxst_version = "unknown"
        return self.get_package_version("lxst", lxst_version)

    async def announce_loop(self, session_id, context=None):
        ctx = context or self.current_context
        if not ctx:
            return

        gc_counter = 0
        iface_tick = 0

        while self.running and ctx.running and ctx.session_id == session_id:
            try:
                now = time.time()
                should_announce = interval_action_due(
                    ctx.config.auto_announce_enabled.get(),
                    ctx.config.last_announced_at.get(),
                    clamp_periodic_mesh_interval(
                        ctx.config,
                        ctx.config.auto_announce_interval_seconds.get(),
                    ),
                    now,
                )

                # announce
                if should_announce:
                    await self.announce(context=ctx)

                    # also announce forwarding aliases if any
                    if ctx.forwarding_manager:
                        await asyncio.to_thread(
                            ctx.forwarding_manager.announce_aliases,
                        )

                # Feed the traffic flood guard a wire sample through the bounded
                # interface stats path. Catches residual floods (announces, path
                # requests, forwarding) that component attribution cannot see.
                iface_tick += 1
                if iface_tick >= 20:
                    iface_tick = 0
                    with contextlib.suppress(Exception):
                        stats_payload = await self._aget_interface_stats_payload()
                        traffic_stats.get_meter().sample_interfaces(
                            stats_payload.get("interfaces") or [],
                        )

                gc_counter += 1
                if gc_counter >= 300:
                    gc_counter = 0
                    try:
                        await asyncio.to_thread(
                            self.memory_pressure.run_periodic_cleanup,
                        )
                    except Exception as exc:
                        print(f"[memory_pressure] periodic cleanup error: {exc}")
                    # Python 3.14+ incremental GC: with threshold[2]==0 full gen2
                    # collections are never scheduled automatically, so force one.
                    if sys.version_info >= (3, 14) and gc.get_threshold()[2] == 0:
                        gc.collect(2)
                    else:
                        gc.collect()
            except Exception as exc:
                print(f"Error in announce loop for {ctx.identity_hash}: {exc}")

            await asyncio.sleep(1)

    async def _memory_diag_snapshot_loop(self):
        if not self._mem_diag:
            return
        while self.running and self._mem_diag.enabled:
            try:
                await asyncio.to_thread(self._mem_diag.snapshot)
                n = self._mem_diag.total_snapshots
                if n % 12 == 0:
                    report = await asyncio.to_thread(
                        self._mem_diag.diff_snapshots,
                        top_n=10,
                    )
                    if report:
                        growth = sum(r["size_mib"] for r in report)
                        print(
                            f"[mem_diag] Snapshot #{n}: +{growth:.2f} MiB "
                            f"growth in top {len(report)} sites",
                        )
            except Exception as exc:
                print(f"[mem_diag] Snapshot error: {exc}")
            await asyncio.sleep(300)  # every 5 minutes

    # automatically syncs propagation nodes based on user config
    async def announce_sync_propagation_nodes(self, session_id, context=None):
        ctx = context or self.current_context
        if not ctx:
            return

        router = ctx.message_router
        sync_start_time = None
        while self.running and ctx.running and ctx.session_id == session_id:
            try:
                auto_sync_interval_seconds = clamp_periodic_mesh_interval(
                    ctx.config,
                    ctx.config.lxmf_preferred_propagation_node_auto_sync_interval_seconds.get(),
                )
                last_synced_at = (
                    ctx.config.lxmf_preferred_propagation_node_last_synced_at.get()
                )
                outbound_node = (
                    router.get_outbound_propagation_node() if router else None
                )
                should_sync = outbound_node is not None and interval_action_due(
                    auto_sync_interval_seconds is not None
                    and auto_sync_interval_seconds > 0,
                    last_synced_at,
                    auto_sync_interval_seconds,
                    time.time(),
                )

                if should_sync and sync_start_time is None:
                    started = await self.sync_propagation_nodes(context=ctx)
                    if started:
                        sync_start_time = time.monotonic()

                if sync_start_time is not None and router:
                    state = router.propagation_transfer_state
                    elapsed = time.monotonic() - sync_start_time
                    path_stuck = (
                        state == router.PR_PATH_REQUESTED
                        and outbound_node is not None
                        and not RNS.Transport.has_path(outbound_node)
                        and elapsed > 45.0
                    )
                    if propagation_sync_is_terminal(state):
                        if state != router.PR_IDLE:
                            self.stop_propagation_node_sync(context=ctx)
                            with contextlib.suppress(Exception):
                                router.propagation_transfer_state = router.PR_IDLE
                                router.propagation_transfer_progress = 0.0
                        ctx.config.lxmf_preferred_propagation_node_last_synced_at.set(
                            int(time.time()),
                        )
                        await self.send_config_to_websocket_clients(context=ctx)
                        sync_start_time = None
                    elif path_stuck or elapsed > 120:
                        self.stop_propagation_node_sync(context=ctx)
                        with contextlib.suppress(Exception):
                            router.propagation_transfer_state = router.PR_IDLE
                        ctx.config.lxmf_preferred_propagation_node_last_synced_at.set(
                            int(time.time()),
                        )
                        await self.send_config_to_websocket_clients(context=ctx)
                        sync_start_time = None
            except Exception as exc:
                print(
                    f"Error in propagation sync loop for {ctx.identity_hash}: {exc}",
                )

            # wait 1 second before next loop
            await asyncio.sleep(1)

    async def crawler_loop(self, session_id, context=None):
        ctx = context or self.current_context
        if not ctx:
            return

        while self.running and ctx.running and ctx.session_id == session_id:
            try:
                if crawler_runtime_enabled(ctx.config):
                    crawler = getattr(ctx, "crawler_manager", None)
                    homepage = (
                        ctx.config.nomad_default_page_path.get() or "/page/index.mu"
                    )
                    # Sweep announced nodes. Policy decides whether to queue.
                    known_nodes = await asyncio.to_thread(
                        ctx.database.announces.get_announces,
                        aspect="nomadnetwork.node",
                    )
                    for node in known_nodes:
                        if (
                            not self.running
                            or not ctx.running
                            or ctx.session_id != session_id
                        ):
                            break
                        dest = node["destination_hash"]
                        if crawler:
                            crawler.queue_if_allowed(
                                dest,
                                homepage,
                                depth=0,
                                announced_recently=True,
                            )
                        else:
                            self.queue_crawler_task(dest, homepage, context=ctx)

                    max_retries = ctx.config.crawler_max_retries.get()
                    max_concurrent = max(
                        1,
                        min(2, int(ctx.config.crawler_max_concurrent.get() or 1)),
                    )
                    await asyncio.to_thread(
                        ctx.database.misc.reset_stale_crawl_tasks,
                        180,
                    )
                    if crawler:
                        tasks = crawler.select_next_tasks(
                            max_retries=max_retries,
                            max_concurrent=max_concurrent,
                        )
                    else:
                        tasks = await asyncio.to_thread(
                            ctx.database.misc.get_pending_or_failed_crawl_tasks,
                            max_retries=max_retries,
                            max_concurrent=max_concurrent,
                        )

                    if tasks and self.running and ctx.running:
                        await asyncio.gather(
                            *[
                                self.process_crawler_task(task, context=ctx)
                                for task in tasks
                            ],
                        )

            except Exception as e:
                print(f"Error in crawler loop for {ctx.identity_hash}: {e}")

            # Wait 60s between policy sweeps (was 30s). Less mesh load.
            for _ in range(60):
                if not self.running or not ctx.running or ctx.session_id != session_id:
                    return
                await asyncio.sleep(1)

    async def process_crawler_task(self, task, context=None):
        ctx = context or self.current_context
        try:
            await self._process_crawler_task(task, context=ctx)
        except BaseException:
            if ctx and isinstance(task, dict) and task.get("id") is not None:
                with contextlib.suppress(Exception):
                    ctx.database.misc.fail_crawl_task_if_crawling(task["id"])
            raise

    async def _process_crawler_task(self, task, context=None):
        ctx = context or self.current_context
        if not ctx:
            return

        if limited_bandwidth_enabled(ctx.config):
            return
        crawler = getattr(ctx, "crawler_manager", None)
        if crawler is not None:
            crawler.own_destination_hashes = self._own_nomad_destination_hashes()
        task_id = task["id"]
        destination_hash = task["destination_hash"]
        page_path = task["page_path"]
        depth = int(task.get("depth") or 0)

        if crawler and destination_hash in crawler.own_destination_hashes:
            ctx.database.misc.update_crawl_task(
                task_id,
                status="cancelled",
                updated_at=datetime.now(UTC),
            )
            return

        if crawler and crawler.is_opted_out(destination_hash):
            ctx.database.misc.update_crawl_task(
                task_id,
                status="cancelled",
                updated_at=datetime.now(UTC),
            )
            return

        if crawler and not crawler.node_may_request_today(destination_hash):
            # Defer until the daily slot opens.
            ctx.database.misc.update_crawl_task(
                task_id,
                status="pending",
                next_retry_at=datetime.now(UTC) + timedelta(hours=6),
                updated_at=datetime.now(UTC),
            )
            return

        if crawler:
            ok, reason, hops = crawler.path_ready_for_crawl(destination_hash)
            if not ok:
                if reason == "no_path":
                    ctx.database.misc.update_crawl_task(
                        task_id,
                        status="pending",
                        next_retry_at=datetime.now(UTC) + timedelta(minutes=15),
                        updated_at=datetime.now(UTC),
                    )
                    return
                crawler.mark_node_requested(
                    destination_hash,
                    hops=hops if hops < 64 else None,
                    skipped_reason=reason,
                )
                ctx.database.misc.update_crawl_task(
                    task_id,
                    status="skipped",
                    updated_at=datetime.now(UTC),
                )
                return
        else:
            hops = 0

        ctx.database.misc.update_crawl_task(
            task_id,
            status="crawling",
            last_retry_at=datetime.now(UTC),
        )

        print(
            f"Crawler: Archiving {destination_hash}:{page_path} "
            f"(Attempt {task['retry_count'] + 1}, depth={depth})",
        )

        done_event = asyncio.Event()
        loop = asyncio.get_running_loop()
        success = [False]
        content_received = [None]
        failure_reason = ["timeout"]
        started = time.monotonic()

        def on_success(content):
            success[0] = True
            content_received[0] = content
            # RNS request callbacks fire on the transport thread, so the
            # asyncio.Event must be set through the owning loop.
            call_soon_threadsafe_or_none(loop, done_event.set)

        def on_failure(reason):
            failure_reason[0] = reason
            call_soon_threadsafe_or_none(loop, done_event.set)

        def on_progress(progress):
            pass

        downloader = NomadnetPageDownloader(
            destination_hash=bytes.fromhex(destination_hash),
            page_path=page_path,
            data=None,
            on_page_download_success=on_success,
            on_page_download_failure=on_failure,
            on_progress_update=on_progress,
            timeout=120,
            max_bytes=2 * 1024 * 1024,
            reticulum=getattr(self, "reticulum", None),
            traffic_component=traffic_stats.COMPONENT_CRAWLER,
            **nomad_link_identity_kwargs(
                self,
                bytes.fromhex(destination_hash),
                private=False,
            ),
        )

        try:
            download_task = asyncio.create_task(downloader.download())
            try:
                await asyncio.wait_for(done_event.wait(), timeout=180)
            except TimeoutError:
                failure_reason[0] = "timeout"
                downloader.cancel()
            await download_task
        except Exception as e:
            print(
                f"Crawler: Error during download for {destination_hash}:{page_path}: {e}",
            )
            failure_reason[0] = str(e)
            done_event.set()

        elapsed_ms = (time.monotonic() - started) * 1000.0
        rtt_ms = None
        try:
            from meshchatx.src.backend.crawler_manager import link_rtt_ms
            from meshchatx.src.backend.nomadnet_downloader import get_cached_active_link

            link = get_cached_active_link(bytes.fromhex(destination_hash))
            rtt_ms = link_rtt_ms(link)
        except Exception:
            rtt_ms = None
        if rtt_ms is None:
            # Wall time for a single page request is a coarse stand-in.
            rtt_ms = elapsed_ms

        if crawler:
            crawler.mark_node_requested(
                destination_hash,
                rtt_ms=rtt_ms,
                hops=hops if isinstance(hops, int) else None,
            )

        if crawler and crawler.rtt_exceeds_limit(rtt_ms):
            print(
                f"Crawler: Skipping {destination_hash} (RTT {rtt_ms:.0f}ms above limit)",
            )
            crawler.mark_node_requested(
                destination_hash,
                rtt_ms=rtt_ms,
                hops=hops if isinstance(hops, int) else None,
                skipped_reason="rtt",
            )
            ctx.database.misc.update_crawl_task(
                task_id,
                status="skipped",
                updated_at=datetime.now(UTC),
            )
            return

        if success[0]:
            content = content_received[0] or ""
            from meshchatx.src.backend.crawler_manager import content_signals_nocrawl

            if content_signals_nocrawl(content):
                print(f"Crawler: Node {destination_hash} signalled nocrawl")
                if crawler:
                    crawler.record_opt_out(
                        destination_hash,
                        reason="page_signal",
                        source="signal",
                    )
                ctx.database.misc.update_crawl_task(
                    task_id,
                    status="cancelled",
                    updated_at=datetime.now(UTC),
                )
                return

            print(f"Crawler: Successfully archived {destination_hash}:{page_path}")
            self.archive_page(
                destination_hash,
                page_path,
                content,
                is_manual=False,
                context=ctx,
            )
            ctx.database.misc.update_crawl_task(
                task_id,
                status="completed",
                updated_at=datetime.now(UTC),
            )
            if crawler:
                # A successful crawl clears the previous skipped_reason so the
                # node is not reported as skipped after it worked.
                crawler.database.misc.upsert_crawl_node_stats(
                    destination_hash,
                    pages_indexed=crawler.pages_indexed_for_node(destination_hash),
                    clear_skipped_reason=True,
                )
                for child in crawler.discover_child_paths(
                    destination_hash,
                    content,
                    parent_depth=depth,
                    parent_path=page_path,
                ):
                    crawler.queue_if_allowed(
                        destination_hash,
                        child,
                        depth=depth + 1,
                        announced_recently=True,
                    )
        else:
            print(
                f"Crawler: Failed to archive {destination_hash}:{page_path} - {failure_reason[0]}",
            )
            retry_count = task["retry_count"] + 1
            retry_delay = ctx.config.crawler_retry_delay_seconds.get()
            backoff_delay = retry_delay * (2 ** (retry_count - 1))
            next_retry_at = datetime.now(UTC) + timedelta(seconds=backoff_delay)
            ctx.database.misc.update_crawl_task(
                task_id,
                status="failed",
                retry_count=retry_count,
                next_retry_at=next_retry_at,
                updated_at=datetime.now(UTC),
            )

    # uses the provided destination hash as the active propagation node
    def set_active_propagation_node(self, destination_hash: str | None, context=None):
        ctx = context or self.current_context
        if not ctx or not ctx.message_router:
            return

        # Always cancel an in-flight sync before switching nodes so we don't
        # orphan a transfer or leave the router in a stuck state.
        self.stop_propagation_node_sync(context=ctx)

        # set outbound propagation node
        if destination_hash is not None and destination_hash != "":
            try:
                destination_hash_bytes = bytes.fromhex(destination_hash)
                ctx.message_router.set_outbound_propagation_node(
                    destination_hash_bytes,
                )
                try:
                    have_path = RNS.Transport.has_path(destination_hash_bytes)
                except Exception:
                    have_path = False
                if not have_path:
                    with contextlib.suppress(Exception):
                        reticulum_pathfinding.prepare_fresh_path_request(
                            getattr(self, "reticulum", None),
                            destination_hash_bytes,
                        )
            except Exception:
                # failed to set propagation node, clear it to ensure we don't use an old one by mistake
                self.remove_active_propagation_node(context=ctx)

        # stop using propagation node
        else:
            self.remove_active_propagation_node(context=ctx)

    # stops the in progress propagation node sync
    def stop_propagation_node_sync(self, context=None):
        ctx = context or self.current_context
        if not ctx or not ctx.message_router:
            return
        router = ctx.message_router
        from meshchatx.src.backend.auto_propagation_manager import (
            non_propagation_outbound_active,
        )

        if non_propagation_outbound_active(router):
            return
        with contextlib.suppress(Exception):
            router.cancel_propagation_node_requests()
        # cancel_propagation_node_requests resets via acknowledge_sync_completion,
        # but a blocked RNS.Identity.recall can leave the router in an active state.
        with contextlib.suppress(Exception):
            active_states = {
                router.PR_PATH_REQUESTED,
                router.PR_LINK_ESTABLISHING,
                router.PR_LINK_ESTABLISHED,
                router.PR_REQUEST_SENT,
                router.PR_RECEIVING,
                router.PR_RESPONSE_RECEIVED,
            }
            if router.propagation_transfer_state in active_states:
                router.propagation_transfer_state = router.PR_IDLE
                router.propagation_transfer_progress = 0.0

    async def _request_propagation_node_messages(self, context=None):
        ctx = context or self.current_context
        if not ctx or not ctx.message_router:
            return

        router = ctx.message_router

        def _request():
            try:
                router.request_messages_from_propagation_node(ctx.identity)
            except (EOFError, BrokenPipeError, ConnectionResetError, OSError):
                with contextlib.suppress(Exception):
                    router.propagation_transfer_state = router.PR_IDLE
                    router.propagation_transfer_progress = 0.0
            except Exception:
                logging.getLogger("meshchatx").exception(
                    "Propagation node message request failed",
                )

        await asyncio.to_thread(_request)
        await self.send_config_to_websocket_clients(context=ctx)

    def _get_propagation_sync_metrics(self, context=None):
        ctx = context or self.current_context
        if not ctx:
            return None

        key = ctx.identity_hash
        if key not in self._propagation_sync_metrics:
            self._propagation_sync_metrics[key] = {
                "started_at": None,
                "baseline_total_messages": 0,
                "baseline_delivered_messages": 0,
                "messages_stored": 0,
                "delivery_confirmations": 0,
                "messages_hidden": 0,
            }

        return self._propagation_sync_metrics[key]

    def _begin_propagation_sync_metrics(self, context=None):
        ctx = context or self.current_context
        if not ctx or not ctx.database:
            return

        metrics = self._get_propagation_sync_metrics(context=ctx)
        if metrics is None:
            return

        metrics["started_at"] = datetime.now(UTC).isoformat()
        metrics["baseline_total_messages"] = ctx.database.messages.count_lxmf_messages()
        metrics["baseline_delivered_messages"] = (
            ctx.database.messages.count_lxmf_messages_by_state("delivered")
        )
        metrics["messages_stored"] = 0
        metrics["delivery_confirmations"] = 0
        metrics["messages_hidden"] = 0

    def _collect_propagation_sync_metrics(self, context=None):
        ctx = context or self.current_context
        if not ctx or not ctx.database:
            return {
                "messages_stored": 0,
                "delivery_confirmations": 0,
                "messages_hidden": 0,
            }

        metrics = self._get_propagation_sync_metrics(context=ctx)
        if metrics is None:
            return {
                "messages_stored": 0,
                "delivery_confirmations": 0,
                "messages_hidden": 0,
            }
        if metrics["started_at"] is None:
            return {
                "messages_stored": 0,
                "delivery_confirmations": 0,
                "messages_hidden": 0,
            }

        if not ctx.message_router:
            return {
                "messages_stored": 0,
                "delivery_confirmations": 0,
                "messages_hidden": 0,
            }

        messages_received = ctx.message_router.propagation_transfer_last_result or 0
        current_total_messages = ctx.database.messages.count_lxmf_messages()
        current_delivered_messages = ctx.database.messages.count_lxmf_messages_by_state(
            "delivered",
        )

        messages_stored = max(
            current_total_messages - metrics["baseline_total_messages"],
            0,
        )
        delivery_confirmations = max(
            current_delivered_messages - metrics["baseline_delivered_messages"],
            0,
        )
        messages_hidden = max(
            messages_received - messages_stored - delivery_confirmations,
            0,
        )

        metrics["messages_stored"] = messages_stored
        metrics["delivery_confirmations"] = delivery_confirmations
        metrics["messages_hidden"] = messages_hidden

        return {
            "messages_stored": messages_stored,
            "delivery_confirmations": delivery_confirmations,
            "messages_hidden": messages_hidden,
        }

    # stops and removes the active propagation node
    def remove_active_propagation_node(self, context=None):
        ctx = context or self.current_context
        if not ctx:
            return
        self.stop_propagation_node_sync(context=ctx)
        if ctx.message_router:
            ctx.message_router.outbound_propagation_node = None
            # Force the transfer state back to idle so nothing remains stuck
            # after the outbound node is removed.
            with contextlib.suppress(Exception):
                ctx.message_router.propagation_transfer_state = (
                    ctx.message_router.PR_IDLE
                )

    # enables or disables the local lxmf propagation node
    def enable_local_propagation_node(self, enabled: bool = True, context=None):
        ctx = context or self.current_context
        if not ctx or not ctx.message_router:
            return
        try:
            if enabled:
                ctx.message_router.enable_propagation()
            else:
                ctx.message_router.disable_propagation()
        except Exception:
            print(
                f"failed to enable or disable propagation node for {ctx.identity_hash}",
            )

    def stop_local_propagation_node(self, context=None):
        ctx = context or self.current_context
        if not ctx:
            return
        self.enable_local_propagation_node(False, context=ctx)

    def restart_local_propagation_node(self, context=None):
        ctx = context or self.current_context
        if not ctx:
            return
        self.stop_local_propagation_node(context=ctx)
        self.enable_local_propagation_node(True, context=ctx)

    def get_local_propagation_node_stats(self, context=None):
        ctx = context or self.current_context
        if not ctx:
            return None

        router = ctx.message_router
        if not router:
            return None

        is_running = bool(getattr(router, "propagation_node", False))
        stats = None
        if is_running:
            with contextlib.suppress(Exception):
                stats = router.compile_stats()

        def _numeric(value, default=0):
            return value if isinstance(value, (int, float)) else default

        destination_hash_raw = getattr(
            router.propagation_destination,
            "hexhash",
            None,
        )
        if destination_hash_raw is None:
            destination_hash_raw = getattr(
                router.propagation_destination,
                "hash",
                None,
            )
        if isinstance(destination_hash_raw, bytes):
            destination_hash = destination_hash_raw.hex()
        elif isinstance(destination_hash_raw, str):
            destination_hash = destination_hash_raw
        else:
            destination_hash = None

        message_store = stats.get("messagestore", {}) if isinstance(stats, dict) else {}
        clients = stats.get("clients", {}) if isinstance(stats, dict) else {}
        peers = stats.get("peers", {}) if isinstance(stats, dict) else {}
        uptime = _numeric(stats.get("uptime", 0)) if isinstance(stats, dict) else 0
        peer_rx_bytes = 0
        peer_tx_bytes = 0
        if isinstance(peers, dict):
            for peer_stats in peers.values():
                if not isinstance(peer_stats, dict):
                    continue
                peer_rx_bytes += int(_numeric(peer_stats.get("rx_bytes", 0)))
                peer_tx_bytes += int(_numeric(peer_stats.get("tx_bytes", 0)))
        unpeered_rx_bytes = (
            int(_numeric(stats.get("unpeered_propagation_rx_bytes", 0)))
            if isinstance(stats, dict)
            else 0
        )
        delivery_limit = (
            _numeric(stats.get("delivery_limit", 0))
            if isinstance(stats, dict)
            else _numeric(getattr(router, "delivery_per_transfer_limit", 0))
        )
        propagation_limit = (
            _numeric(stats.get("propagation_limit", 0))
            if isinstance(stats, dict)
            else _numeric(getattr(router, "propagation_per_transfer_limit", 0))
        )
        sync_limit = (
            _numeric(stats.get("sync_limit", 0))
            if isinstance(stats, dict)
            else _numeric(getattr(router, "propagation_per_sync_limit", 0))
        )
        result = {
            "is_running": is_running,
            "identity_hash": ctx.identity.hash.hex(),
            "destination_hash": destination_hash,
            "uptime_seconds": int(uptime) if uptime else 0,
            "messagestore_count": message_store.get("count", 0),
            "messagestore_bytes": message_store.get("bytes", 0),
            "messagestore_limit_bytes": message_store.get("limit"),
            "client_messages_received": clients.get(
                "client_propagation_messages_received",
                0,
            ),
            "client_messages_served": clients.get(
                "client_propagation_messages_served",
                0,
            ),
            "rx_bytes": peer_rx_bytes + unpeered_rx_bytes,
            "tx_bytes": peer_tx_bytes,
            "unpeered_rx_bytes": unpeered_rx_bytes,
            "static_peers": stats.get("static_peers", 0)
            if isinstance(stats, dict)
            else 0,
            "discovered_peers": (
                stats.get("discovered_peers", 0) if isinstance(stats, dict) else 0
            ),
            "total_peers": stats.get("total_peers", 0)
            if isinstance(stats, dict)
            else 0,
            "max_peers": stats.get("max_peers") if isinstance(stats, dict) else None,
            "delivery_limit_bytes": int(delivery_limit * 1000),
            "propagation_limit_bytes": int(propagation_limit * 1000),
            "sync_limit_bytes": int(sync_limit * 1000),
            "target_stamp_cost": _numeric(
                (
                    stats.get("target_stamp_cost", 0)
                    if isinstance(stats, dict)
                    else getattr(router, "propagation_stamp_cost", 0)
                ),
            ),
            "inbound_delivery_count": 0,
            "inbound_deliveries": [],
            "max_inbound_syncs": int(
                getattr(router, "propagation_max_inbound_syncs", 0) or 0,
            ),
            "sequential_validation": bool(
                getattr(router, "propagation_sequential_validation", True),
            ),
            "static_peers_bypass_sequential": not bool(
                getattr(router, "propagation_static_peer_sequential", False),
            ),
        }
        inbound_deliveries = list_inbound_deliveries(router)
        result["inbound_deliveries"] = inbound_deliveries
        result["inbound_delivery_count"] = len(inbound_deliveries)
        return result

    def _get_reticulum_section(self):
        try:
            if hasattr(self, "reticulum") and self.reticulum:
                reticulum_config = self.reticulum.config["reticulum"]
            else:
                return {}
        except Exception:
            reticulum_config = None

        if not isinstance(reticulum_config, dict):
            reticulum_config = {}
            if hasattr(self, "reticulum") and self.reticulum:
                self.reticulum.config["reticulum"] = reticulum_config

        return reticulum_config

    # Reticulum 1.6 tuning sections. Keys are the option names RNS reads from
    # the [filter] and [stamps] config sections (see RNS.Reticulum config
    # parsing). Scalar options only; destination-type allow/ignore lists stay
    # a raw-config-editor concern.
    _RNS_TUNING_SECTIONS: ClassVar[dict] = {
        "filter": {
            "bool": {"required_only"},
            "int": {"hop_limiter"},
        },
        "stamps": {
            "bool": {
                "stamp_destinations",
                "stamp_prs",
                "always_stamp_lrs",
                "enforce_stamps",
            },
            "int": {
                "max_workers",
                "worker_niceness",
            },
            "float": {
                "destination_cost",
                "destination_value",
                "pr_cost",
                "pr_value",
                "lr_cost",
                "lr_stamp_timeout",
                "pr_stamp_timeout",
            },
        },
    }

    # Effective-value sources for the tuning keys above. Plain names resolve
    # on RNS.Transport. A "Stamps." prefix resolves on RNS.Stamps (RNS 1.6.1
    # moved the worker-pool settings there).
    _RNS_TUNING_TRANSPORT_ATTRS: ClassVar[dict] = {
        ("filter", "required_only"): "required_destinations_only",
        ("filter", "hop_limiter"): "HOP_LIMITER",
        ("stamps", "stamp_destinations"): "STAMP_DESTINATIONS",
        ("stamps", "stamp_prs"): "STAMP_PRS",
        ("stamps", "always_stamp_lrs"): "ALWAYS_STAMP_LRS",
        ("stamps", "enforce_stamps"): "STAMPS_ENFORCED",
        ("stamps", "destination_cost"): "DESTINATION_COST",
        ("stamps", "destination_value"): "DESTINATION_VALUE",
        ("stamps", "pr_cost"): "PR_COST",
        ("stamps", "pr_value"): "PR_VALUE",
        ("stamps", "lr_cost"): "LR_COST",
        ("stamps", "lr_stamp_timeout"): "LINK_STAMP_TIMEOUT",
        ("stamps", "pr_stamp_timeout"): "PR_STAMP_TIMEOUT",
        ("stamps", "max_workers"): "Stamps.MAX_WORKERS",
        ("stamps", "worker_niceness"): "Stamps.NICENESS",
    }

    def _get_rns_config_section(self, name: str) -> dict:
        """Return a live RNS config section dict ([filter], [stamps], ...)."""
        try:
            reticulum = getattr(self, "reticulum", None)
            cfg = getattr(reticulum, "config", None) if reticulum else None
            if cfg is None:
                return {}
            section = cfg.get(name)
            return section if isinstance(section, dict) else {}
        except Exception:
            return {}

    def _rns_tuning_key_kind(self, section: str, key: str):
        spec = self._RNS_TUNING_SECTIONS.get(section, {})
        if key in spec.get("bool", set()):
            return "bool"
        if key in spec.get("int", set()):
            return "int"
        if key in spec.get("float", set()):
            return "float"
        return None

    def _build_rns_tuning_settings(self) -> dict:
        """Effective [filter]/[stamps] values (config or RNS defaults)."""
        transport = getattr(RNS, "Transport", None)
        result: dict[str, dict] = {}
        for section, spec in self._RNS_TUNING_SECTIONS.items():
            values: dict[str, object] = {}
            for group in ("bool", "int", "float"):
                for key in sorted(spec.get(group, set())):
                    attr = self._RNS_TUNING_TRANSPORT_ATTRS.get((section, key))
                    value = None
                    if attr:
                        if attr.startswith("Stamps."):
                            stamps_mod = getattr(RNS, "Stamps", None)
                            value = (
                                getattr(stamps_mod, attr.split(".", 1)[1], None)
                                if stamps_mod
                                else None
                            )
                        else:
                            value = getattr(transport, attr, None)
                    if group == "bool":
                        values[key] = (
                            bool(value)
                            if isinstance(value, (bool, int, float, str))
                            else False
                        )
                    elif group == "int":
                        try:
                            values[key] = int(value)
                        except (TypeError, ValueError):
                            values[key] = None
                    else:
                        try:
                            values[key] = float(value)
                        except (TypeError, ValueError):
                            values[key] = None
            result[section] = values
        return result

    def _apply_rns_tuning_patch(self, data: dict):
        """Apply {"filter": {...}, "stamps": {...}} sub-dicts to the RNS config.

        Returns (changed, error_message). Unknown keys and bad types are
        rejected; explicit null removes the key so RNS falls back to its
        default. Values are written with the same Yes/No + scalar formatting
        the [reticulum] options use.
        """
        reticulum = getattr(self, "reticulum", None)
        cfg = getattr(reticulum, "config", None) if reticulum else None
        if cfg is None:
            return False, "Reticulum is not initialized"

        changed = False
        for section_name in self._RNS_TUNING_SECTIONS:
            patch = data.get(section_name)
            if patch is None:
                continue
            if not isinstance(patch, dict):
                return False, f"{section_name} must be an object"
            section = cfg.get(section_name)
            if not isinstance(section, dict):
                section = {}
                cfg[section_name] = section
            for key, raw in patch.items():
                kind = self._rns_tuning_key_kind(section_name, key)
                if kind is None:
                    return False, f"Unknown {section_name} option: {key}"
                if raw is None:
                    if key in section:
                        del section[key]
                        changed = True
                    continue
                if kind == "bool":
                    section[key] = self._format_rns_config_bool(
                        self._parse_rns_config_bool(raw, default=False),
                    )
                elif kind == "int":
                    try:
                        section[key] = str(int(float(raw)))
                    except (TypeError, ValueError):
                        return False, f"{section_name}.{key} must be an integer"
                else:
                    try:
                        section[key] = str(float(raw))
                    except (TypeError, ValueError):
                        return False, f"{section_name}.{key} must be a number"
                changed = True
        return changed, None

    @staticmethod
    def _parse_rns_config_bool(value, default=False):
        """Parse Reticulum config Yes/No / bool-ish values."""
        if value is None:
            return bool(default)
        if isinstance(value, bool):
            return value
        if isinstance(value, (int, float)):
            return value != 0
        text = str(value).strip().lower()
        if text in ("yes", "true", "1", "on"):
            return True
        if text in ("no", "false", "0", "off", ""):
            return False
        return bool(default)

    @staticmethod
    def _format_rns_config_bool(value):
        return "Yes" if bool(value) else "No"

    @staticmethod
    def _parse_rns_hash_list(value):
        """Parse a RNS config identity-hash list into lowercase hex strings."""
        items = []
        if value is None:
            return items
        if isinstance(value, (list, tuple)):
            raw_items = value
        else:
            raw_items = str(value).replace(",", " ").split()
        try:
            expected = int(RNS.Reticulum.TRUNCATED_HASHLENGTH) // 8 * 2
        except Exception:
            expected = 32
        if expected <= 0:
            expected = 32
        for item in raw_items:
            text = str(item).strip().lower()
            if not text:
                continue
            if len(text) != expected:
                raise ValueError(
                    f"Identity hash {text} must be {expected} hexadecimal characters",
                )
            try:
                bytes.fromhex(text)
            except ValueError as exc:
                raise ValueError(f"Invalid identity hash: {text}") from exc
            if text not in items:
                items.append(text)
        return items

    def _get_reticulum_rpc_key_hex(self):
        """Return the live or configured RPC key as lowercase hex, or None."""
        reticulum = getattr(self, "reticulum", None)
        if reticulum is not None:
            key = getattr(reticulum, "rpc_key", None)
            if isinstance(key, (bytes, bytearray)) and key:
                try:
                    return RNS.hexrep(key, delimit=False)
                except Exception:
                    return bytes(key).hex()
            if isinstance(key, str) and key.strip():
                return key.strip().lower()
        section = self._get_reticulum_section()
        raw = section.get("rpc_key")
        if isinstance(raw, str) and raw.strip():
            return raw.strip().lower()
        return None

    def _build_reticulum_instance_settings(self):
        """Sideband-parity shared-instance / RPC / hop-obfuscation settings."""
        section = self._get_reticulum_section()
        reticulum = getattr(self, "reticulum", None)
        share_default = True
        if reticulum is not None and hasattr(reticulum, "share_instance"):
            share_default = bool(reticulum.share_instance)
        share_instance = self._parse_rns_config_bool(
            section.get("share_instance"),
            default=share_default,
        )
        if "local_hops_delta" in section:
            local_hops_delta = self._parse_rns_config_bool(
                section.get("local_hops_delta"),
                default=False,
            )
        else:
            local_hops_delta = False
            if reticulum is not None and hasattr(RNS.Reticulum, "local_hops_delta"):
                try:
                    local_hops_delta = bool(RNS.Reticulum.local_hops_delta())
                except Exception:
                    pass

        shared_type_raw = section.get("shared_instance_type")
        shared_instance_type = None
        if isinstance(shared_type_raw, str) and shared_type_raw.strip():
            shared_instance_type = shared_type_raw.strip().lower()
        elif reticulum is not None:
            live_type = getattr(reticulum, "shared_instance_type", None)
            if isinstance(live_type, str) and live_type.strip():
                shared_instance_type = live_type.strip().lower()

        instance_name = section.get("instance_name")
        if not isinstance(instance_name, str) or not instance_name.strip():
            instance_name = "default"
        else:
            instance_name = instance_name.strip()

        is_connected = bool(
            reticulum is not None
            and getattr(reticulum, "is_connected_to_shared_instance", False),
        )
        rpc_key = self._get_reticulum_rpc_key_hex()
        rpc_snippet = None
        if rpc_key:
            type_line = shared_instance_type or "tcp"
            rpc_snippet = f"shared_instance_type = {type_line}\nrpc_key = {rpc_key}"

        return {
            "share_instance": share_instance,
            "local_hops_delta": local_hops_delta,
            "shared_instance_type": shared_instance_type,
            "instance_name": instance_name,
            "rpc_key": rpc_key,
            "rpc_config_snippet": rpc_snippet,
            "is_connected_to_shared_instance": is_connected,
            "is_shared_instance": bool(
                reticulum is not None
                and getattr(reticulum, "is_shared_instance", False),
            ),
            "enable_transport": self._parse_rns_config_bool(
                section.get("enable_transport"),
                default=bool(
                    reticulum is not None
                    and getattr(reticulum, "transport_enabled", lambda: False)(),
                ),
            ),
            "respond_to_probes": self._parse_rns_config_bool(
                section.get("respond_to_probes"),
                default=False,
            ),
            "enable_remote_management": self._parse_rns_config_bool(
                section.get("enable_remote_management"),
                default=False,
            ),
            "remote_management_allowed": self._safe_remote_management_allowed(
                section.get("remote_management_allowed"),
            ),
            "tuning": self._build_rns_tuning_settings(),
        }

    def _safe_remote_management_allowed(self, value):
        try:
            return self._parse_rns_hash_list(value)
        except ValueError:
            return []

    def _get_interfaces_section(self):
        try:
            if hasattr(self, "reticulum") and self.reticulum:
                interfaces = self.reticulum.config["interfaces"]
            else:
                return {}
        except Exception:
            interfaces = None

        if not isinstance(interfaces, dict):
            interfaces = {}
            if hasattr(self, "reticulum") and self.reticulum:
                self.reticulum.config["interfaces"] = interfaces

        return interfaces

    @staticmethod
    def _copy_interface_section(details):
        try:
            return copy.deepcopy(dict(details))
        except Exception:
            try:
                return copy.deepcopy(details)
            except Exception:
                return {}

    def _disk_interface_sections(self) -> dict:
        """Parse [[interface]] sections from the on-disk Reticulum config file.

        The Interfaces page reads reticulum.config in memory. The raw config
        editor reads the file. Those two can diverge after a raw save, a
        failed write, or an external edit, which hides a configured interface
        from the tiles.
        """
        try:
            path = self._reticulum_config_file_path()
        except Exception:
            path = None
        if not path or not os.path.isfile(path):
            return {}
        try:
            from RNS.vendor.configobj import ConfigObj

            cfg = ConfigObj(path)
        except Exception:
            return {}
        interfaces = cfg.get("interfaces")
        if not isinstance(interfaces, dict):
            return {}
        copied = {}
        for name, details in interfaces.items():
            if not isinstance(details, dict):
                continue
            copied[str(name)] = self._copy_interface_section(details)
        return copied

    def _sync_interfaces_from_disk(self, *, replace: bool = False) -> None:
        """Align the live interfaces map with the on-disk config file.

        replace False adds disk-only sections so tiles and delete/enable can
        see them. replace True makes the live map match the file (raw editor
        save or restore).
        """
        disk = self._disk_interface_sections()
        mem = self._get_interfaces_section()
        if replace:
            for name in list(mem.keys()):
                if name not in disk:
                    del mem[name]
        for name, details in disk.items():
            if replace or name not in mem:
                mem[name] = details

    def _get_interfaces_snapshot(self):
        snapshot = {}
        interfaces = self._get_interfaces_section()
        for name, interface in interfaces.items():
            try:
                snapshot[name] = copy.deepcopy(dict(interface))
            except Exception:
                try:
                    snapshot[name] = copy.deepcopy(interface)
                except Exception:
                    snapshot[name] = {}
        return snapshot

    def _sanitize_interfaces_section_names(self) -> None:
        """Rewrite interface section keys so ConfigObj can reload the config file."""
        interfaces = self._get_interfaces_section()
        if not isinstance(interfaces, dict) or not interfaces:
            return
        renamed: dict = {}
        changed = False
        for name, details in list(interfaces.items()):
            safe = InterfaceEditor.sanitize_interface_section_name(name)
            if not safe:
                safe = "Interface"
            if safe != name:
                changed = True
            # Avoid collisions after sanitizing two distinct names to the same key.
            final = safe
            suffix = 2
            while final in renamed:
                final = f"{safe} ({suffix})"
                suffix += 1
            if final != name:
                changed = True
            renamed[final] = details
        if changed:
            if hasattr(self, "reticulum") and self.reticulum:
                self.reticulum.config["interfaces"] = renamed

    def _verify_reticulum_config_reloadable(self) -> None:
        """Ensure the on-disk config still parses after write (ConfigObj quirk)."""
        from RNS.vendor.configobj import ConfigObj

        path = None
        try:
            path = self._api_reticulum_config_path()
        except Exception:
            path = None
        if not path:
            path = getattr(getattr(self, "reticulum", None), "configpath", None)
        if not path or not os.path.isfile(path):
            return
        ConfigObj(path)

    def _write_reticulum_config(self, *, rollback_interfaces=None):
        try:
            if hasattr(self, "reticulum") and self.reticulum:
                self._sanitize_interfaces_section_names()
                try:
                    i2p_support.repair_interfaces_dict(
                        self._get_interfaces_section(),
                        self._get_reticulum_section(),
                    )
                except Exception as i2p_exc:
                    print(f"I2P config repair before write failed: {i2p_exc}")
                self.reticulum.config.write()
                self._verify_reticulum_config_reloadable()
                return True
            return False
        except Exception as e:
            print(f"Failed to write Reticulum config: {e}")
            if (
                rollback_interfaces is not None
                and hasattr(self, "reticulum")
                and self.reticulum
            ):
                try:
                    self.reticulum.config["interfaces"] = rollback_interfaces
                except Exception as restore_exc:
                    print(
                        "Failed to restore Reticulum interfaces after write error: "
                        f"{restore_exc}",
                    )
            return False

    def _detect_failed_autointerfaces(self):
        """Return AutoInterface section names enabled in config but not running."""
        enabled_names = []
        try:
            interfaces = self._get_interfaces_section()
        except Exception:
            return []

        if not isinstance(interfaces, dict) or not interfaces:
            return []

        for name, section in interfaces.items():
            if not isinstance(section, dict):
                continue
            if str(section.get("type", "")).strip() != "AutoInterface":
                continue
            enabled_raw = (
                str(
                    section.get("enabled") or section.get("interface_enabled") or "",
                )
                .strip()
                .lower()
            )
            if enabled_raw in ("yes", "true", "1"):
                enabled_names.append(name)

        if not enabled_names:
            return []

        try:
            live = getattr(RNS.Transport, "interfaces", None) or []
            for iface in live:
                if iface.__class__.__name__ == "AutoInterface":
                    return []
        except Exception:
            return []

        return enabled_names

    def build_user_guidance_messages(self):
        guidance = []

        recovered = consume_recovery_report(
            self._normalize_reticulum_config_dir(self.reticulum_config_dir),
        )
        if recovered:
            labels = {
                "__i2p__": "I2P interfaces",
                "__rnode__": "RNode interfaces",
            }
            recovered_label = ", ".join(labels.get(n, f"'{n}'") for n in recovered)
            guidance.append(
                {
                    "id": "startup_recovery_disabled",
                    "title": "Interfaces disabled during startup recovery",
                    "description": (
                        f"Reticulum failed to start, so {recovered_label} "
                        "was automatically disabled to let the app boot. "
                        "Check the interface settings and re-enable it once "
                        "the underlying problem is fixed."
                    ),
                    "action_route": "/interfaces",
                    "action_label": "Open Interfaces",
                    "severity": "warning",
                },
            )

        interfaces = self._get_interfaces_section()
        if len(interfaces) == 0:
            guidance.append(
                {
                    "id": "no_interfaces",
                    "title": "No Reticulum interfaces configured",
                    "description": "Add at least one Reticulum interface so MeshChat can talk to your radio or transport.",
                    "action_route": "/interfaces/add",
                    "action_label": "Add Interface",
                    "severity": "warning",
                },
            )

        failed_autointerfaces = self._detect_failed_autointerfaces()
        if failed_autointerfaces:
            failed_label = ", ".join(failed_autointerfaces)
            guidance.append(
                {
                    "id": "autointerface_bind_failed",
                    "title": "AutoInterface failed to start",
                    "description": (
                        f"AutoInterface '{failed_label}' is enabled in your "
                        "Reticulum config but did not come up at runtime. "
                        "The most common cause is a UDP port collision with "
                        "another local Reticulum application (for example "
                        "Sideband running on the same device on Android). "
                        "Open the interface and set a unique group_id, or "
                        "pick free discovery_port and data_port values, then "
                        "restart Reticulum."
                    ),
                    "action_route": "/interfaces",
                    "action_label": "Open Interfaces",
                    "severity": "warning",
                },
            )

        if (
            hasattr(self, "reticulum")
            and self.reticulum
            and not self.reticulum.transport_enabled()
        ):
            guidance.append(
                {
                    "id": "transport_disabled",
                    "title": "Transport mode is disabled",
                    "description": "Enable transport to allow MeshChat to relay traffic over your configured interfaces.",
                    "action_route": "/settings",
                    "action_label": "Open Settings",
                    "severity": "info",
                },
            )

        if not self.config.auto_announce_enabled.get():
            guidance.append(
                {
                    "id": "announce_disabled",
                    "title": "Auto announcements are turned off",
                    "description": "Automatic announces make it easier for other peers to discover you. Enable them if you want to stay visible.",
                    "action_route": "/settings",
                    "action_label": "Manage Announce Settings",
                    "severity": "info",
                },
            )

        return guidance

    # returns the latest message for the provided destination hash
    def get_conversation_latest_message(self, destination_hash: str):
        local_hash = self.identity.hash.hex()
        messages = self.message_handler.get_conversation_messages(
            local_hash,
            destination_hash,
            limit=1,
        )
        return messages[0] if messages else None

    # returns true if the conversation with the provided destination hash has any attachments
    def conversation_has_attachments(self, destination_hash: str):
        local_hash = self.identity.hash.hex()
        messages = self.message_handler.get_conversation_messages(
            local_hash,
            destination_hash,
        )
        for message in messages:
            if message_fields_have_attachments(message["fields"]):
                return True
        return False

    def search_destination_hashes_by_message(self, search_term: str):
        if search_term is None or search_term.strip() == "":
            return set()

        local_hash = self.local_lxmf_destination.hexhash
        search_term = search_term.strip()
        matches = set()

        query_results = self.message_handler.search_messages(local_hash, search_term)

        for message in query_results:
            if message["source_hash"] == local_hash:
                matches.add(message["destination_hash"])
            else:
                matches.add(message["source_hash"])

        # also check custom display names
        custom_names = (
            self.database.announces.get_announces()
        )  # Or more specific if needed
        for announce in custom_names:
            custom_name = self.database.announces.get_custom_display_name(
                announce["destination_hash"],
            )
            if custom_name and search_term.lower() in custom_name.lower():
                matches.add(announce["destination_hash"])

        return matches

    def on_new_voicemail_received(
        self,
        remote_hash,
        remote_name,
        duration,
        context=None,
    ):
        ctx = context or self.current_context
        if not ctx:
            return
        # Add system notification
        self.database.misc.add_notification(
            notification_type="telephone_voicemail",
            remote_hash=remote_hash,
            title="New Voicemail",
            content=f"New voicemail from {remote_name or remote_hash} ({duration}s)",
        )

        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "new_voicemail",
                    "remote_identity_hash": remote_hash,
                    "remote_identity_name": remote_name,
                    "duration": duration,
                    "timestamp": time.time(),
                },
            ),
        )

    # handle receiving a new audio call
    def on_incoming_telephone_call(self, caller_identity: RNS.Identity, context=None):
        ctx = context or self.current_context
        if not ctx:
            return

        telephone_manager = ctx.telephone_manager

        # Reject all calls if telephony is disabled
        if not ctx.config.telephone_enabled.get():
            if telephone_manager and hasattr(telephone_manager, "request_hangup"):
                threading.Timer(0.5, telephone_manager.request_hangup).start()
            else:
                telephone = getattr(telephone_manager, "telephone", None)
                if telephone:
                    threading.Timer(
                        0.5,
                        lambda t=telephone: t.hangup(),
                    ).start()
            return

        if telephone_manager and telephone_manager.initiation_status:
            # Outgoing dial owns the line. Reject the inbound caller so they are
            # not left ringing while we ignore the callback locally.
            print(
                "on_incoming_telephone_call: Rejecting as we are currently initiating an outgoing call.",
            )
            telephone = getattr(telephone_manager, "telephone", None)
            if telephone:
                threading.Timer(
                    0.5,
                    lambda t=telephone: t.hangup(),
                ).start()
            return

        caller_hash = caller_identity.hash.hex()

        # Check if caller is blocked
        if self.is_destination_blocked(caller_hash, context=ctx):
            print(f"Rejecting incoming call from blocked source: {caller_hash}")
            if telephone_manager and hasattr(telephone_manager, "request_hangup"):
                threading.Timer(0.5, telephone_manager.request_hangup).start()
            else:
                telephone = getattr(telephone_manager, "telephone", None)
                if telephone:
                    # Use a small delay to avoid deadlocking with LXST call_handler_lock
                    threading.Timer(
                        0.5,
                        lambda t=telephone: t.hangup(),
                    ).start()
            return

        # Check for Do Not Disturb
        if ctx.config.do_not_disturb_enabled.get():
            print(f"Rejecting incoming call due to Do Not Disturb: {caller_hash}")
            if telephone_manager and hasattr(telephone_manager, "request_hangup"):
                threading.Timer(0.5, telephone_manager.request_hangup).start()
            else:
                telephone = getattr(telephone_manager, "telephone", None)
                if telephone:
                    threading.Timer(
                        0.5,
                        lambda t=telephone: t.hangup(),
                    ).start()
            return

        # Check if only allowing calls from contacts, or blocking all from strangers
        if (
            ctx.config.telephone_allow_calls_from_contacts_only.get()
            or ctx.config.block_all_from_strangers.get()
        ):
            if not self._is_contact(caller_hash, context=ctx):
                print(f"Rejecting incoming call from non-contact: {caller_hash}")
                if telephone_manager and hasattr(telephone_manager, "request_hangup"):
                    threading.Timer(0.5, telephone_manager.request_hangup).start()
                else:
                    telephone = getattr(telephone_manager, "telephone", None)
                    if telephone:
                        threading.Timer(
                            0.5,
                            lambda t=telephone: t.hangup(),
                        ).start()
                return

        # Trigger voicemail handling
        ctx.voicemail_manager.handle_incoming_call(caller_identity)

        print(f"on_incoming_telephone_call: {caller_identity.hash.hex()}")
        ch = caller_identity.hash.hex()
        caller_name = (self.get_name_for_identity_hash(ch) or "").strip() or "Mesh"
        is_contact = self._is_contact(ch, context=ctx)
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "telephone_ringing",
                    "remote_identity_hash": ch,
                    "remote_identity_name": caller_name,
                    "is_contact": is_contact,
                },
            ),
        )

    def on_telephone_call_established(
        self,
        caller_identity: RNS.Identity,
        context=None,
    ):
        ctx = context or self.current_context
        if not ctx:
            return
        print(f"on_telephone_call_established: {caller_identity.hash.hex()}")
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "telephone_call_established",
                },
            ),
        )

    def on_telephone_call_ended(self, caller_identity: RNS.Identity, context=None):
        ctx = context or self.current_context
        if not ctx:
            return
        # Stop voicemail recording if active
        ctx.voicemail_manager.stop_recording()

        print(
            f"on_telephone_call_ended: {caller_identity.hash.hex() if caller_identity else 'Unknown'}",
        )
        try:
            self.web_audio_bridge.on_call_ended()
        except Exception as e:
            logger.exception("Error in web_audio_bridge.on_call_ended: %s", e)

        # Record call history
        if caller_identity:
            remote_identity_hash = caller_identity.hash.hex()
            remote_identity_name = self.get_name_for_identity_hash(remote_identity_hash)

            is_incoming = ctx.telephone_manager.call_is_incoming
            status_code = ctx.telephone_manager.call_status_at_end

            status_map = {
                0: "Busy",
                1: "Rejected",
                2: "Calling",
                3: "Available",
                4: "Ringing",
                5: "Connecting",
                6: "Completed",
            }
            status_text = status_map.get(status_code, f"Status {status_code}")

            duration = 0
            if ctx.telephone_manager.call_start_time:
                duration = int(time.time() - ctx.telephone_manager.call_start_time)

            ctx.database.telephone.add_call_history(
                remote_identity_hash=remote_identity_hash,
                remote_identity_name=remote_identity_name,
                is_incoming=is_incoming,
                status=status_text,
                duration_seconds=duration,
                timestamp=time.time(),
            )

            # Trigger missed call notification if it was an incoming call that ended without being established
            if is_incoming and not ctx.telephone_manager.call_was_established:
                if not self.is_destination_blocked(remote_identity_hash, context=ctx):
                    ctx.database.misc.add_notification(
                        notification_type="telephone_missed_call",
                        remote_hash=remote_identity_hash,
                        title="Missed Call",
                        content=f"You missed a call from {remote_identity_name or remote_identity_hash}",
                    )

                    if not self.incoming_call_is_policy_filtered(
                        remote_identity_hash,
                        context=ctx,
                    ):
                        AsyncUtils.run_async(
                            self.websocket_broadcast(
                                {
                                    "type": "telephone_missed_call",
                                    "remote_identity_hash": remote_identity_hash,
                                    "remote_identity_name": remote_identity_name,
                                    "timestamp": time.time(),
                                },
                            ),
                        )

        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "telephone_call_ended",
                },
            ),
        )

    def on_telephone_initiation_status(self, status, target_hash, context=None):
        ctx = context or self.current_context
        if not ctx:
            return

        target_name = None
        if target_hash:
            try:
                contact = ctx.database.contacts.get_contact_by_identity_hash(
                    target_hash,
                )
                if contact:
                    target_name = contact.name
            except Exception:
                pass

        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "telephone_initiation_status",
                    "status": status,
                    "target_hash": target_hash,
                    "target_name": target_name,
                },
            ),
        )

    def on_rrc_change(self, hub, context=None):
        """Broadcast an RRC hub state change to connected clients."""
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "rrc.change",
                    "hub_hash": hub.hub_hash.hex() if hub is not None else None,
                },
            ),
        )

    def _rrc_mention_remote_hash(self, hub_hash_hex, room):
        from meshchatx.src.backend.rrc import protocol as rrc_protocol

        return f"{hub_hash_hex}:{rrc_protocol.normalize_room(room)}"

    def _maybe_add_rrc_mention_notification(self, hub, msg, context=None):
        if hub is None or not getattr(msg, "mention", False):
            return
        if msg.kind not in ("msg", "action"):
            return
        if not msg.room:
            return
        ctx = context or self.current_context
        if ctx is None:
            return
        from meshchatx.src.backend.rrc import protocol as rrc_protocol

        room = rrc_protocol.normalize_room(msg.room)
        hub_hash = hub.hub_hash.hex()
        remote_hash = self._rrc_mention_remote_hash(hub_hash, room)
        hub_label = (
            hub.get_display_name()
            if hasattr(hub, "get_display_name")
            else (hub.name or hub_hash[:12])
        )
        nick = msg.nick if isinstance(msg.nick, str) and msg.nick else None
        if not nick and isinstance(msg.src, (bytes, bytearray)):
            nick = msg.src.hex()[:12]
        nick = nick or "Someone"
        preview = (msg.text or "").strip()
        if len(preview) > 180:
            preview = preview[:177] + "..."
        title = f"#{room} · {hub_label}"
        content = f"{nick}: {preview}" if preview else f"{nick} mentioned you"
        ctx.database.misc.dismiss_unviewed_notifications(
            notification_type="rrc_mention",
            remote_hash=remote_hash,
        )
        ctx.database.misc.add_notification(
            "rrc_mention",
            remote_hash,
            title,
            content,
        )

    def _mark_rrc_mention_notifications_viewed(self, hub_hash_hex, room, context=None):
        ctx = context or self.current_context
        if ctx is None or not room:
            return
        with contextlib.suppress(ValueError):
            ctx.database.misc.dismiss_unviewed_notifications(
                notification_type="rrc_mention",
                remote_hash=self._rrc_mention_remote_hash(hub_hash_hex, room),
            )

    def on_rrc_message(self, hub, msg, context=None):
        """Broadcast a new RRC message to connected clients."""
        with contextlib.suppress(Exception):
            self._maybe_add_rrc_mention_notification(hub, msg, context=context)
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "rrc.message",
                    "hub_hash": hub.hub_hash.hex() if hub is not None else None,
                    "room": msg.room,
                    "message": msg.to_dict(),
                    "mention": bool(getattr(msg, "mention", False)),
                },
            ),
        )

    def on_rrc_server_change(self, hub, context=None):
        """Broadcast a hosted RRC hub state change to connected clients."""
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "rrc.server.change",
                    "hub_id": hub.hub_id if hub is not None else None,
                },
            ),
        )

    def on_rnsh_change(self, session, context=None):
        """Broadcast an RNSh session state change to connected clients."""
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "rnsh.session.change",
                    "session_id": session.session_id if session is not None else None,
                },
            ),
        )

    def on_rnsh_output(self, session, chunk, context=None):
        """Broadcast RNSh output chunks to connected clients."""
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "rnsh.output",
                    "session_id": session.session_id if session is not None else None,
                    "chunk": chunk,
                },
            ),
        )

    def on_rnx_change(self, session, context=None):
        """Broadcast an RNX session state change to connected clients."""
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "rnx.session.change",
                    "session_id": session.session_id if session is not None else None,
                },
            ),
        )

    def on_rnx_output(self, session, chunk, context=None):
        """Broadcast RNX output chunks to connected clients."""
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "rnx.output",
                    "session_id": session.session_id if session is not None else None,
                    "chunk": chunk,
                },
            ),
        )

    # web server has shutdown, likely ctrl+c, but if we don't do the following, the script never exits
    async def shutdown(self, app):
        from meshchatx.src.backend.lifecycle import shutdown_progress

        progress = shutdown_progress.get_progress()
        disarm = shutdown_progress.arm_watchdog(progress.deadline_s)
        try:
            # Flush pending coalesced websocket updates before any teardown so
            # the last state changes are not dropped for connected clients.
            progress.report("websocket-flush")
            with contextlib.suppress(Exception):
                coalesce = getattr(self, "_ws_coalesce", None)
                if coalesce is not None:
                    await asyncio.wait_for(coalesce.flush_now(), timeout=2.0)

            # Always flush SQLite first. Signal handlers may have already
            # done this. It stays an early step so a later stall can never
            # cost data.
            def _flush_databases():
                from meshchatx.src.backend.lifecycle.signal_shutdown import (
                    durable_flush_all_databases,
                )

                durable_flush_all_databases(self)

            await shutdown_progress.run_step(
                progress,
                "databases",
                _flush_databases,
                timeout=6.0,
                detail="checkpoint and close",
            )

            # Ratchet writes held during an IO-pressure window must land
            # before exit or the next start misses ratchet state.
            def _flush_ratchet():
                from meshchatx.src.backend import rns_ratchet_persist

                rns_ratchet_persist.set_io_pressure(False)
                rns_ratchet_persist.flush_pending()

            await shutdown_progress.run_step(
                progress,
                "ratchet",
                _flush_ratchet,
                timeout=2.0,
            )

            # Background services are independent, so they stop in parallel.
            async def _stop_background():
                stops = []
                for ctx in list(self.contexts.values()):
                    bh = getattr(ctx, "bot_handler", None) if ctx else None
                    if bh is not None:
                        stops.append(bh.stop_all)
                if hasattr(self, "page_node_manager"):
                    stops.append(self.page_node_manager.teardown)
                if getattr(self, "_health_monitor", None) is not None:
                    stops.append(self._health_monitor.stop)
                if self._mem_diag is not None:
                    stops.append(self._mem_diag.stop)
                if stops:
                    await asyncio.gather(
                        *(asyncio.to_thread(stop) for stop in stops),
                        return_exceptions=True,
                    )

            await shutdown_progress.run_step_async(
                progress,
                "background-services",
                _stop_background,
                timeout=4.0,
            )

            # Cancel fire-and-forget propagation node request tasks before
            # context teardown: an in-flight request would otherwise touch
            # ctx.message_router after the context is gone. Tasks may live on
            # per-identity background loops, so cross-loop cancellation goes
            # through call_soon_threadsafe and the wait is bounded.
            async def _cancel_prop_tasks():
                prop_tasks = [
                    task
                    for task in self._propagation_node_request_tasks
                    if not task.done()
                ]
                if not prop_tasks:
                    return
                current_loop = asyncio.get_running_loop()
                for task in prop_tasks:
                    try:
                        task_loop = task.get_loop()
                        if task_loop is current_loop:
                            task.cancel()
                        elif task_loop.is_running():
                            task_loop.call_soon_threadsafe(task.cancel)
                    except Exception:
                        pass
                deadline = time.monotonic() + 3.0
                while time.monotonic() < deadline:
                    if all(task.done() for task in prop_tasks):
                        break
                    await asyncio.sleep(0.05)
                self._propagation_node_request_tasks.difference_update(prop_tasks)

            await shutdown_progress.run_step_async(
                progress,
                "propagation-tasks",
                _cancel_prop_tasks,
                timeout=3.5,
            )

            # Identity contexts tear down in parallel. Each owns its own
            # LXMF router and worker threads, so they do not depend on each
            # other. Teardown runs in threads because the steps block.
            async def _teardown_contexts():
                ctxs = [c for c in list(self.contexts.values()) if c is not None]
                if ctxs:
                    await asyncio.gather(
                        *(asyncio.to_thread(c.teardown) for c in ctxs),
                        return_exceptions=True,
                    )

            await shutdown_progress.run_step_async(
                progress,
                "contexts",
                _teardown_contexts,
                timeout=6.0,
                detail=f"{len(self.contexts)} identities",
            )
            self.contexts.clear()
            self.current_context = None

            # Force close websocket clients. Closes run together so one dead
            # client cannot serialize seconds of wait behind every other one.
            async def _close_ws_clients():
                clients = list(self.websocket_clients)
                if clients:
                    await asyncio.gather(
                        *(
                            client.close(code=WSCloseCode.GOING_AWAY)
                            for client in clients
                        ),
                        return_exceptions=True,
                    )

            await shutdown_progress.run_step_async(
                progress,
                "websocket-clients",
                _close_ws_clients,
                timeout=3.0,
            )

            async def _stop_webtransport_sidecar():
                state = getattr(self, "webtransport_state", None)
                if state is None:
                    return
                task = state.task
                if task is not None and not task.done():
                    task.cancel()
                    with contextlib.suppress(asyncio.CancelledError, Exception):
                        await task
                state.server_available = False
                state.task = None

            await shutdown_progress.run_step_async(
                progress,
                "webtransport-sidecar",
                _stop_webtransport_sidecar,
                timeout=2.0,
            )

            # Stop Reticulum. Interface detach and the exit handler join
            # network threads, which is where a dead link stalls, so the
            # whole block gets one bounded budget.
            def _stop_reticulum():
                try:
                    RNS.Transport.detach_interfaces()
                except Exception:
                    pass
                if hasattr(self, "reticulum") and self.reticulum:
                    try:
                        self.reticulum.exit_handler()
                    except Exception:
                        pass
                try:
                    RNS.exit()
                except Exception:
                    pass

            await shutdown_progress.run_step(
                progress,
                "network",
                _stop_reticulum,
                timeout=6.0,
                detail="detaching interfaces",
            )
            progress.report("done", "backend teardown complete")
        except asyncio.CancelledError:
            progress.report("cancelled", "teardown task was cancelled")
            raise
        except BaseException as exc:
            progress.report("teardown-error", repr(exc))
            raise
        finally:
            disarm()

    def exit_app(self, code=0):
        sys.exit(code)

    def _require_identity_context_ready(self):
        """Return an HTTP 503 response when identity/DB is not ready yet."""
        if not self.current_context or not getattr(
            self.current_context,
            "running",
            False,
        ):
            return web.json_response(
                {
                    "message": "Identity context is still starting. Retry shortly.",
                    "stage": self._startup_stage,
                    "network_ready": bool(self._network_ready),
                },
                status=503,
            )
        if self.database is None or self.message_handler is None:
            return web.json_response(
                {
                    "message": "Database is still starting. Retry shortly.",
                    "stage": self._startup_stage,
                    "network_ready": bool(self._network_ready),
                },
                status=503,
            )
        if self.local_lxmf_destination is None:
            return web.json_response(
                {
                    "message": "Local LXMF destination is still starting. Retry shortly.",
                    "stage": self._startup_stage,
                    "network_ready": bool(self._network_ready),
                },
                status=503,
            )
        return None

    def _require_rns_tool_handler(self, handler, tool_name: str):
        """Return 503 when an RNS tool handler is unavailable (e.g. mid-reload)."""
        if handler is None:
            return web.json_response(
                {
                    "message": f"{tool_name} is unavailable while the RNS stack is reloading.",
                    "stage": self._startup_stage,
                    "network_ready": bool(self._network_ready),
                },
                status=503,
            )
        reticulum = getattr(handler, "reticulum", None)
        if reticulum is None and not hasattr(self, "reticulum"):
            return web.json_response(
                {
                    "message": f"{tool_name} is unavailable while the RNS stack is reloading.",
                    "stage": self._startup_stage,
                    "network_ready": bool(self._network_ready),
                },
                status=503,
            )
        return None

    def _require_outbound_http(self, feature: str) -> None:
        if self.config:
            ensure_outbound_http_allowed(self.config, feature=feature)

    def _landlock_status_dict(self) -> dict:
        return {
            "landlock_kernel_supported": landlock_kernel_supported(),
            "landlock_abi": landlock_abi_version(),
            "landlock_requested": landlock_requested(),
            "landlock_auto_enabled": landlock_auto_enabled(),
            "landlock_disabled_by_env": landlock_disabled_by_env(),
            "landlock_active": self.landlock_active,
            "appcontainer_supported": appcontainer_supported(),
            "appcontainer_requested": appcontainer_requested(),
            "appcontainer_auto_enabled": appcontainer_auto_enabled(),
            "appcontainer_disabled_by_env": appcontainer_disabled_by_env(),
            "appcontainer_active": self.appcontainer_active,
            "fs_sandbox_active": bool(self.landlock_active or self.appcontainer_active),
            "seccomp_kernel_supported": seccomp_kernel_supported(),
            "seccomp_requested": seccomp_requested(),
            "seccomp_auto_enabled": seccomp_auto_enabled(),
            "seccomp_disabled_by_env": seccomp_disabled_by_env(),
            "seccomp_active": self.seccomp_active,
        }

    @property
    def fs_sandbox_active(self) -> bool:
        return bool(self.landlock_active or self.appcontainer_active)

    def get_routes(self):
        routes = web.RouteTableDef()
        self._define_routes(routes)
        return routes

    def _define_routes(self, routes):
        from meshchatx.src.backend.http.register import register_all_routes

        (
            bad_request_middleware,
            sqlite_unavailable_middleware,
            auth_middleware,
            mime_type_middleware,
            cache_control_middleware,
            security_middleware,
            csrf_middleware,
            ip_allowlist_middleware,
            demo_mode_middleware,
        ) = register_all_routes(routes, self)

        return (
            bad_request_middleware,
            sqlite_unavailable_middleware,
            auth_middleware,
            mime_type_middleware,
            cache_control_middleware,
            security_middleware,
            csrf_middleware,
            ip_allowlist_middleware,
            demo_mode_middleware,
        )

    def _encrypted_cookie_storage(self, use_https: bool) -> EncryptedCookieStorage:
        try:
            secret_key_bytes = base64.urlsafe_b64decode(self.session_secret_key + "===")
            if len(secret_key_bytes) < 32:
                secret_key_bytes = secret_key_bytes.ljust(32, b"\0")
            elif len(secret_key_bytes) > 32:
                secret_key_bytes = secret_key_bytes[:32]
        except Exception:
            secret_key_bytes = hashlib.sha256(
                self.session_secret_key.encode("utf-8"),
            ).digest()
        return EncryptedCookieStorage(
            secret_key_bytes,
            secure=use_https,
            httponly=True,
            samesite="Lax",
        )

    def _enforce_login_access(self, request, path: str):
        if not self.database:
            return None
        ip = _request_client_ip(request, get_trusted_proxy_cidrs(self.storage_dir))
        ua = request.headers.get("User-Agent", "") or ""
        ua_h = user_agent_hash(ua)
        id_hash = self.identity.hash.hex()
        dao = self.database.access_attempts
        trusted = dao.is_trusted(id_hash, ip, ua_h)
        now = time.time()
        if trusted:
            if (
                dao.count_login_attempts_ip_ua(
                    ip,
                    ua_h,
                    path,
                    now - WINDOW_RATE_TRUSTED_S,
                )
                >= MAX_TRUSTED_LOGIN_PER_WINDOW
            ):
                dao.insert(
                    id_hash,
                    ip,
                    ua,
                    path,
                    request.method,
                    "rate_limited",
                    "trusted_window",
                )
                return web.json_response(
                    {"error": "Too many requests. Try again later."},
                    status=429,
                )
        else:
            if (
                dao.count_login_attempts_ip(ip, path, now - WINDOW_RATE_UNTRUSTED_S)
                >= MAX_UNTRUSTED_LOGIN_PER_WINDOW
            ):
                dao.insert(
                    id_hash,
                    ip,
                    ua,
                    path,
                    request.method,
                    "rate_limited",
                    "ip_window",
                )
                return web.json_response(
                    {"error": "Too many requests. Try again later."},
                    status=429,
                )
            if (
                dao.count_lockout_failures(id_hash, ip, now - WINDOW_LOCKOUT_S)
                >= MAX_FAILED_BEFORE_LOCKOUT
            ):
                dao.insert(
                    id_hash,
                    ip,
                    ua,
                    path,
                    request.method,
                    "lockout",
                    "failures",
                )
                return web.json_response(
                    {
                        "error": "Too many failed login attempts from this address. Try again later.",
                    },
                    status=429,
                )
        return None

    def run(
        self,
        host,
        port,
        launch_browser: bool,
        enable_https: bool = True,
        extra_listen_hosts: list | None = None,
    ):
        # create route table
        routes = web.RouteTableDef()
        (
            bad_request_middleware,
            sqlite_unavailable_middleware,
            auth_middleware,
            mime_type_middleware,
            cache_control_middleware,
            security_middleware,
            csrf_middleware,
            ip_allowlist_middleware,
            demo_mode_middleware,
        ) = self._define_routes(routes)

        ssl_context = None
        use_https = enable_https
        self.listen_host = host
        self.listen_port = port
        self.use_https = use_https
        if not is_loopback_bind_host(host) and not self.auth_enabled:
            logger.warning(
                "Web UI is listening on %s:%s with authentication disabled. "
                "Anyone who can reach this address can read and send messages. "
                "Enable auth with --auth / MESHCHAT_AUTH=1, or bind to 127.0.0.1.",
                host,
                port,
            )
        if enable_https:
            custom_ssl = bool(self.ssl_cert_path and self.ssl_key_path)
            if custom_ssl:
                cert_path = os.path.abspath(self.ssl_cert_path)
                key_path = os.path.abspath(self.ssl_key_path)
            else:
                cert_dir = os.path.join(self.storage_path, "ssl")
                cert_path = os.path.join(cert_dir, "cert.pem")
                key_path = os.path.join(cert_dir, "key.pem")

            try:
                if custom_ssl:
                    if not os.path.isfile(cert_path) or not os.path.isfile(key_path):
                        msg = f"Custom SSL files not found (cert={cert_path!r}, key={key_path!r})"
                        raise FileNotFoundError(msg)
                    ssl_context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
                    ssl_context.load_cert_chain(cert_path, key_path)
                    print(
                        f"HTTPS enabled with custom certificate at {cert_path}",
                        flush=True,
                    )
                else:
                    generate_ssl_certificate(cert_path, key_path)
                    ssl_context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
                    ssl_context.load_cert_chain(cert_path, key_path)
                    print(f"HTTPS enabled with certificate at {cert_path}", flush=True)
            except Exception as e:
                if custom_ssl:
                    print(f"Failed to load custom SSL certificate: {e}")
                else:
                    print(f"Failed to generate SSL certificate: {e}")
                print("Falling back to HTTP")
                use_https = False

        # Optional extra listeners (LAN access). Loopback stays bound unless a
        # wildcard extra already covers it. HTTPS is mandatory for extras.
        self.active_listen_hosts: list[str] = []
        self.lan_extra_hosts_blocked_reason: str | None = None
        from meshchatx.src.backend.lan_access import plan_listen_hosts

        requested_extras = [
            str(h).strip() for h in (extra_listen_hosts or []) if str(h).strip()
        ]
        listen_hosts, _granted_extras, blocked_reason = plan_listen_hosts(
            host,
            requested_extras,
            https_active=bool(use_https and ssl_context),
            config=getattr(self, "config", None),
            auth_enabled=bool(self.auth_enabled),
        )
        self.lan_extra_hosts_blocked_reason = blocked_reason
        if blocked_reason is not None:
            logger.warning(
                "Extra listen hosts %s refused: %s",
                requested_extras,
                blocked_reason,
            )

        # session secret for encrypted cookies (generate once and store in shared storage)
        session_secret_path = os.path.join(self.storage_dir, "session_secret")
        self.session_secret_key = None

        if os.path.exists(session_secret_path):
            try:
                with open(session_secret_path) as f:
                    self.session_secret_key = f.read().strip()
            except Exception as e:
                print(f"Failed to read session secret from {session_secret_path}: {e}")

        if not self.session_secret_key:
            # try to migrate from current identity config if available
            if self.config is not None:
                self.session_secret_key = self.config.auth_session_secret.get()
            if not self.session_secret_key:
                self.session_secret_key = secrets.token_urlsafe(32)

            try:
                # The secret signs/encrypts session cookies. Other local users
                # must not read it (forged cookies would bypass auth).
                fd = os.open(
                    session_secret_path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600
                )
                with os.fdopen(fd, "w") as f:
                    f.write(self.session_secret_key)
            except Exception as e:
                print(f"Failed to write session secret to {session_secret_path}: {e}")

        # Tighten a preexisting loose file left by older versions.
        try:
            os.chmod(session_secret_path, 0o600)
        except OSError:
            pass

        # ensure it's also in the current config for consistency when identity is ready
        if self.config is not None:
            self.config.auth_session_secret.set(self.session_secret_key)

        # called when web app has started
        async def on_startup(app):
            # remember main event loop
            AsyncUtils.set_main_loop(asyncio.get_running_loop())

            if not self._network_ready:
                self.start_network_setup_in_background()

            # auto launch web browser
            if launch_browser:
                try:
                    protocol = "https" if use_https else "http"
                    webbrowser.open(f"{protocol}://127.0.0.1:{port}")
                except Exception:
                    print("failed to launch web browser")

            # start memory diagnostics periodic snapshot task
            if self._mem_diag and self._mem_diag.enabled:
                self._mem_diag_task = asyncio.create_task(
                    self._memory_diag_snapshot_loop()
                )

            try:
                from meshchatx.src.backend.webtransport_sidecar import (
                    try_start_webtransport_sidecar,
                )

                await try_start_webtransport_sidecar(self)
            except Exception:
                print("webtransport sidecar startup failed (non-fatal)")

            um = getattr(self, "update_manager", None)
            if um is not None:
                try:
                    um.start()
                except Exception:
                    pass

        # create and run web app
        app = web.Application(
            client_max_size=1024 * 1024 * 256,
        )  # allow large message exports with embedded attachments

        # setup session storage
        # aiohttp_session.setup must be called before other middlewares that use sessions
        setup_session(
            app,
            self._encrypted_cookie_storage(use_https),
        )

        # add other middlewares
        app.middlewares.extend(
            [
                bad_request_middleware,
                sqlite_unavailable_middleware,
                auth_middleware,
                mime_type_middleware,
                cache_control_middleware,
                security_middleware,
                csrf_middleware,
                ip_allowlist_middleware,
                demo_mode_middleware,
            ],
        )

        app.add_routes(routes)

        async def robots_txt_handler(_request):
            return web.Response(
                text="User-agent: *\nDisallow: /\n",
                content_type="text/plain; charset=utf-8",
            )

        app.router.add_get("/robots.txt", robots_txt_handler)

        # serve anything else from public folder
        # we use add_static here as it's more robust for serving directories
        public_dir = self.get_public_path()

        # Serve Reticulum docs from user-uploaded storage with a fallback to the
        # bundled offline copy shipped under <public>/reticulum-docs-bundled/current.
        # No remote network fallback exists, so users supply replacements via upload.
        async def reticulum_docs_handler(request):
            dm = self.docs_manager
            if dm is None:
                return web.json_response(
                    {"error": "Documentation unavailable"},
                    status=503,
                )
            path = request.match_info.get("filename", "manual/index.html")
            if not path:
                path = "manual/index.html"
            if path.endswith("/"):
                path += "index.html"

            resolved = dm.find_docs_file(path)
            if resolved is None:
                return web.json_response(
                    {"error": "Documentation not found"},
                    status=404,
                )
            return web.FileResponse(resolved)

        app.router.add_get("/reticulum-docs/{filename:.*}", reticulum_docs_handler)

        # Serve synced MeshChatX docs assets (markdown + images/clips) from
        # per-identity storage. Resolved lazily: the docs manager only exists
        # once an identity context starts, so add_static cannot be wired here.
        async def meshchatx_docs_handler(request):
            dm = self.docs_manager
            root = getattr(dm, "meshchatx_docs_dir", None) if dm else None
            if not root or not os.path.isdir(root):
                return web.json_response(
                    {"error": "Documentation unavailable"},
                    status=503,
                )
            filename = request.match_info.get("filename", "")
            if not filename:
                return web.json_response({"error": "Not found"}, status=404)
            try:
                resolved = resolve_under_root(
                    root, filename, strict=True, must_be_file=True
                )
            except PathJailError:
                return web.json_response({"error": "Not found"}, status=404)
            return web.FileResponse(resolved)

        app.router.add_get("/meshchatx-docs/{filename:.*}", meshchatx_docs_handler)

        mimetypes.add_type("application/wasm", ".wasm")
        if os.path.exists(public_dir):
            app.router.add_static("/", public_dir, name="static")
        else:
            print(f"Warning: Static files directory not found at {public_dir}")

        app.on_shutdown.append(
            self.shutdown,
        )  # need to force close websockets and stop reticulum now
        app.on_startup.append(on_startup)

        protocol = "https" if use_https else "http"
        print(f"Starting web server on {protocol}://{host}:{port}", flush=True)

        # Start memory diagnostics if enabled
        if self._memory_diag_enabled:
            from meshchatx.src.backend.diagnostics import MemoryDiagnostics

            self._mem_diag = MemoryDiagnostics()
            self._mem_diag.start()
            print(
                "[mem_diag] Memory diagnostics enabled. "
                "see /api/v1/diagnostics/memory for reports",
            )

        self.active_listen_hosts = (
            list(listen_hosts) if isinstance(listen_hosts, list) else [host]
        )

        if use_https and ssl_context:
            web.run_app(app, host=listen_hosts, port=port, ssl_context=ssl_context)
        else:
            web.run_app(app, host=listen_hosts, port=port)

    # auto backup loop
    async def auto_backup_loop(self, session_id, context=None):
        ctx = context or self.current_context
        if not ctx:
            return

        # wait 5 minutes before first backup
        await asyncio.sleep(300)

        while self.running and ctx.running and ctx.session_id == session_id:
            try:
                if not self.emergency:
                    logger.info(
                        "Performing scheduled auto-backup for %s...",
                        ctx.identity_hash,
                    )
                    max_count = ctx.config.backup_max_count.get()
                    await asyncio.to_thread(
                        ctx.database.backup_database,
                        ctx.storage_path,
                        max_count=max_count,
                    )
            except Exception:
                logger.exception("Auto-backup failed")

            # Sleep for 12 hours
            await asyncio.sleep(12 * 3600)

    async def local_message_retention_loop(self, session_id, context=None):
        from meshchatx.src.backend import local_message_retention as lmr

        ctx = context or self.current_context
        if not ctx:
            return
        await asyncio.sleep(lmr.LOCAL_RETENTION_STARTUP_GRACE_SECONDS)
        while self.running and ctx.running and ctx.session_id == session_id:
            try:
                if not ctx.config.local_message_auto_delete_enabled.get():
                    await asyncio.sleep(300)
                    continue
                now = time.time()
                if not interval_action_due(
                    True,
                    ctx.config.local_message_auto_delete_last_run_at.get(),
                    lmr.RETENTION_CHECK_INTERVAL_SECONDS,
                    now,
                ):
                    await asyncio.sleep(60)
                    continue
                v = ctx.config.local_message_auto_delete_value.get() or 30
                u = ctx.config.local_message_auto_delete_unit.get() or "days"
                if ctx.message_router is not None:

                    def _cancel(h):
                        try:
                            ctx.message_router.cancel_outbound(h)
                        except Exception:
                            pass

                else:
                    _cancel = None
                await asyncio.to_thread(
                    lmr.apply_local_message_retention,
                    ctx.database.messages,
                    _cancel,
                    value=int(v),
                    unit=str(u),
                    now=now,
                )
                ctx.config.local_message_auto_delete_last_run_at.set(int(now))
            except Exception as e:
                print(f"local_message_retention_loop failed: {e}")
            await asyncio.sleep(60)

    async def _send_telemetry_tracking_request(self, dest_hash, context):
        """Send one tracked-peer request independently of the polling loop."""
        try:
            await self.send_message(
                destination_hash=dest_hash,
                content="",
                commands=[{SidebandCommands.TELEMETRY_REQUEST: 0}],
                delivery_method="opportunistic",
                no_display=False,
                context=context,
            )
        except Exception as exc:
            # The attempt has already been counted. A missing path or identity
            # is exactly the unanswered case the backoff ladder exists for.
            logger.debug(
                "Telemetry request to %s failed before/during send: %s",
                dest_hash,
                exc,
            )

    async def telemetry_tracking_loop(self, session_id, context=None):
        ctx = context or self.current_context
        if not ctx:
            return

        while self.running and ctx.running and ctx.session_id == session_id:
            try:
                # Only run if telemetry is enabled globally
                if not ctx.config.telemetry_enabled.get():
                    await asyncio.sleep(60)
                    continue

                # Get all tracked peers
                tracked_peers = await asyncio.to_thread(
                    ctx.database.telemetry.get_tracked_peers,
                )
                now = time.time()

                for peer in tracked_peers:
                    dest_hash = peer["destination_hash"]
                    unanswered = peer.get("unanswered_count") or 0
                    # Peers that never answer are backed off to a daily
                    # request and then paused; a telemetry response resets
                    # the counter and re-arms them automatically.
                    if is_request_paused(unanswered):
                        continue
                    interval = effective_request_interval(
                        peer.get("interval_seconds", 60),
                        unanswered,
                        minimum_interval_seconds=telemetry_request_minimum_interval(
                            ctx.config,
                        ),
                    )
                    last_req = peer.get("last_request_at")

                    if last_req is None or now - last_req >= interval:
                        print(f"Sending telemetry request to tracked peer: {dest_hash}")
                        # Count the attempt before the network send. send_message
                        # can raise after a long path-discovery timeout for an
                        # offline peer; that is still an unanswered request and
                        # must advance the backoff/pause ladder. Sending then
                        # runs as its own task so one slow unreachable peer does
                        # not serialize the whole tracking loop behind it.
                        await asyncio.to_thread(
                            ctx.database.telemetry.mark_request_sent,
                            dest_hash,
                            now,
                        )
                        task = asyncio.create_task(
                            self._send_telemetry_tracking_request(dest_hash, ctx),
                        )
                        tasks = getattr(self, "_telemetry_request_tasks", None)
                        if not isinstance(tasks, set):
                            tasks = self._telemetry_request_tasks = set()
                        tasks.add(task)
                        task.add_done_callback(tasks.discard)

            except Exception as e:
                print(f"Telemetry tracking loop error: {e}")

            # Check every 10 seconds. If the context was stopped while peer
            # work was being scheduled, exit promptly instead of parking in
            # one final sleep for a dead identity session.
            if self.running and ctx.running and ctx.session_id == session_id:
                await asyncio.sleep(10)

    # handle announcing
    async def announce(self, context=None, force=False):
        if self.demo_mode:
            return False
        ctx = context or self.current_context
        if not ctx:
            return False

        # The periodic loop has a fifteen-minute scheduler floor, but API and
        # internal callers can invoke this method directly. Keep a send-edge
        # floor here as well. Manual user triggers may use a shorter floor via
        # force=True; automatic callers get the longer anti-burst floor.
        now = time.time()
        floor = (
            MANUAL_ANNOUNCE_MIN_INTERVAL_SECONDS
            if force
            else ANNOUNCE_SEND_MIN_INTERVAL_SECONDS
        )
        try:
            last_announced_at = ctx.config.last_announced_at.get()
            last_announced_at = (
                float(last_announced_at) if last_announced_at is not None else None
            )
        except (TypeError, ValueError):
            last_announced_at = None
        if (
            last_announced_at is not None
            and last_announced_at <= now
            and now - last_announced_at < floor
        ):
            logger.debug(
                "Skipping announce for %s: last announce %.1fs ago (floor %ss)",
                getattr(ctx, "identity_hash", "<unknown>"),
                now - last_announced_at,
                floor,
            )
            return False

        # Reserve the slot before emitting so concurrent callers cannot both
        # pass the floor check. The websocket notification below is async, but
        # the Reticulum announces themselves are synchronous.
        ctx.config.last_announced_at.set(int(now))

        # send announce for lxmf (ensuring name is updated before announcing)
        ctx.local_lxmf_destination.display_name = ctx.config.display_name.get()
        ctx.message_router.announce(destination_hash=ctx.local_lxmf_destination.hash)

        # send announce for local propagation node (if enabled)
        if ctx.config.lxmf_local_propagation_node_enabled.get():
            ctx.message_router.announce_propagation_node()

        # send announce for telephone (can be disabled to reduce unsolicited
        # incoming telephony link attempts from public lxst.telephony announces)
        if ctx.config.telephone_announce_enabled.get():
            ctx.telephone_manager.announce(display_name=ctx.config.display_name.get())

        # tell websocket clients we just announced
        await self.send_announced_to_websocket_clients(context=ctx)
        return True

    # handle syncing propagation nodes
    async def sync_propagation_nodes(self, context=None, force=False):
        ctx = context or self.current_context
        if not ctx:
            return False

        router = ctx.message_router
        if not router:
            return False

        outbound_node = router.get_outbound_propagation_node()
        if outbound_node is None:
            return False

        state = router.propagation_transfer_state
        if propagation_sync_idle_like(state):
            if state == router.PR_COMPLETE:
                with contextlib.suppress(Exception):
                    router.propagation_transfer_state = router.PR_IDLE
                    router.propagation_transfer_progress = 0.0
        elif not force:
            return False
        else:
            self.stop_propagation_node_sync(context=ctx)
            settle_deadline = time.monotonic() + 5.0
            while time.monotonic() < settle_deadline:
                if router.propagation_transfer_state == router.PR_IDLE:
                    break
                await asyncio.sleep(0.2)
            else:
                with contextlib.suppress(Exception):
                    router.propagation_transfer_state = router.PR_IDLE

        self._begin_propagation_sync_metrics(context=ctx)

        ctx.config.lxmf_preferred_propagation_node_last_synced_at.set(int(time.time()))
        local_propagation_destination = getattr(
            router,
            "propagation_destination",
            None,
        )
        local_propagation_hash = getattr(local_propagation_destination, "hash", None)
        if (
            isinstance(outbound_node, (bytes, bytearray))
            and isinstance(local_propagation_hash, (bytes, bytearray))
            and bytes(outbound_node) == bytes(local_propagation_hash)
        ):
            # Local node selected as preferred: no transport path lookup is needed.
            # Mark sync as complete immediately to avoid getting stuck in PR_PATH_REQUESTED.
            with contextlib.suppress(Exception):
                router.propagation_transfer_state = router.PR_COMPLETE
                router.propagation_transfer_progress = 1.0
                router.propagation_transfer_last_result = 0
            await self.send_config_to_websocket_clients(context=ctx)
            return True

        # Kick off the LXMF request on a worker thread. Identity.recall and link
        # setup can block on multiprocessing pipes. Running inline would stall the
        # HTTP handler and race with cancel_propagation_node_requests (EOFError).
        propagation_task = asyncio.create_task(
            self._request_propagation_node_messages(context=ctx)
        )
        tasks = getattr(self, "_propagation_node_request_tasks", None)
        if tasks is None:
            tasks = self._propagation_node_request_tasks = set()
        tasks.add(propagation_task)
        propagation_task.add_done_callback(tasks.discard)

        await self.send_config_to_websocket_clients(context=ctx)
        return True

    # helper to parse boolean from possible string or bool
    @staticmethod
    def _parse_bool(value):
        if value is None:
            return False
        if isinstance(value, str):
            return value.lower() == "true"
        return bool(value)

    # Coerce untrusted config input to int. Returns None when the value
    # cannot be converted so update_config can skip or fall back instead of
    # raising on None/strings/lists received via the websocket API.
    @staticmethod
    def _coerce_int(value):
        try:
            return int(value)
        except (TypeError, ValueError):
            return None

    @staticmethod
    def _coerce_float(value):
        try:
            return float(value)
        except (TypeError, ValueError):
            return None

    @staticmethod
    def _normalize_optional_hex_color(value):
        if value is None or value == "":
            return None
        if isinstance(value, str):
            trimmed = value.strip()
            if len(trimmed) == 7 and trimmed.startswith("#"):
                try:
                    int(trimmed[1:], 16)
                    return trimmed
                except ValueError:
                    return None
        return None

    async def update_config(self, data):
        # Wrap the payload so every `in` / get / [] probe records the key.
        # Any registered config field that no explicit handler touches is
        # applied generically at the bottom of this method — new settings
        # can no longer be silently dropped on save.
        if not isinstance(data, _TrackedConfigData):
            data = _TrackedConfigData(data or {})

        # Validate before any .set() call: config fields persist to SQLite
        # immediately, so a late ValueError would leave a partial update.
        if "oidc_issuer_url" in data:
            from meshchatx.src.backend.oidc import (
                OidcConfigError,
                validate_issuer_url,
            )

            raw_issuer = data["oidc_issuer_url"]
            if raw_issuer is not None and str(raw_issuer).strip() != "":
                try:
                    validated_issuer_url = validate_issuer_url(str(raw_issuer))
                except OidcConfigError as exc:
                    raise ValueError(f"Invalid oidc_issuer_url: {exc}") from exc
            else:
                validated_issuer_url = None

        # update display name in config
        if "display_name" in data:
            display_name = data["display_name"]
            if isinstance(display_name, str):
                display_name = display_name.strip()
            if not display_name:
                # Clearing the field means "use the default name", the same
                # fallback identity creation and switching already apply.
                # Dropping the empty value silently kept the old name while
                # the settings UI reported a save that changed nothing.
                logger.debug("display_name cleared, using the default name")
                display_name = DEFAULT_DISPLAY_NAME
            self.config.display_name.set(display_name)
            # Update identity metadata cache
            self.update_identity_metadata_cache()

        # update theme in config
        if "theme" in data and data["theme"] != "":
            theme = data["theme"]
            if theme not in ("light", "dark", "system"):
                theme = "system"
            self.config.theme.set(theme)

        if "map_coordinate_format" in data:
            fmt = str(data["map_coordinate_format"] or "wgs84").lower()
            if fmt not in ("wgs84", "utm", "mgrs", "olc"):
                fmt = "wgs84"
            self.config.map_coordinate_format.set(fmt)

        if "theme_preset" in data:
            preset = data["theme_preset"]
            if preset == "hister":
                preset = "neo_brutalist"
            if preset not in (
                "default",
                "high_contrast",
                "oled",
                "solarized",
                "nord",
                "gruvbox",
                "catppuccin",
                "dracula",
                "rose_pine",
                "forest",
                "midnight",
                "warm_paper",
                "tokyo",
                "atom_one",
                "neo_brutalist",
                "glass",
                "void",
                "custom",
            ):
                preset = "void"
            self.config.theme_preset.set(preset)

        if "ui_font_family" in data:
            val = str(data["ui_font_family"] or "system").strip()
            if val not in (
                "system",
                "noto-sans",
                "inter",
                "jetbrains-mono",
                "roboto-mono-nerd",
                "ibm-plex-sans",
                "space-grotesk",
                "custom",
            ):
                val = "system"
            self.config.ui_font_family.set(val)

        if "ui_custom_font_name" in data:
            val = str(data["ui_custom_font_name"] or "").strip()[:128]
            self.config.ui_custom_font_name.set(val or None)

        if "ui_custom_font_data" in data:
            val = str(data["ui_custom_font_data"] or "")
            if len(val) > 4 * 1024 * 1024:  # 4MB base64 cap
                val = ""
            self.config.ui_custom_font_data.set(val or None)

        if "ui_transparency" in data:
            val = self._coerce_int(data["ui_transparency"])
            if val is None:
                val = 0
            self.config.ui_transparency.set(max(0, min(100, val)))

        if "ui_glass_enabled" in data:
            self.config.ui_glass_enabled.set(
                self._parse_bool(data["ui_glass_enabled"]),
            )

        if "accent_color" in data:
            self.config.accent_color.set(
                self._normalize_optional_hex_color(data["accent_color"]),
            )

        if "custom_canvas_color" in data:
            self.config.custom_canvas_color.set(
                self._normalize_optional_hex_color(data["custom_canvas_color"]),
            )

        if "custom_surface_color" in data:
            self.config.custom_surface_color.set(
                self._normalize_optional_hex_color(data["custom_surface_color"]),
            )

        # update language in config
        if "language" in data and data["language"] != "":
            self.config.language.set(data["language"])

        # update auto announce interval
        if "auto_announce_interval_seconds" in data:
            # auto auto announce interval
            auto_announce_interval_seconds = self._coerce_int(
                data["auto_announce_interval_seconds"],
            )
            if auto_announce_interval_seconds is None:
                auto_announce_interval_seconds = (
                    self.config.auto_announce_interval_seconds.get()
                )
            if auto_announce_interval_seconds < 0:
                auto_announce_interval_seconds = 0
            if auto_announce_interval_seconds > 0 and (
                auto_announce_interval_seconds < MIN_ANNOUNCE_INTERVAL_SECONDS
            ):
                # Announces flood every interface and every peer re-broadcasts
                # them, so anything under the shared floor is a mesh wide
                # packet storm.
                logger.warning(
                    "auto_announce_interval_seconds %s is below the %ss minimum, clamping",
                    auto_announce_interval_seconds,
                    MIN_ANNOUNCE_INTERVAL_SECONDS,
                )
                auto_announce_interval_seconds = MIN_ANNOUNCE_INTERVAL_SECONDS
            self.config.auto_announce_interval_seconds.set(
                auto_announce_interval_seconds,
            )

            # enable or disable auto announce based on interval
            if auto_announce_interval_seconds > 0:
                self.config.auto_announce_enabled.set(True)
            else:
                self.config.auto_announce_enabled.set(False)

        if "auto_resend_failed_messages_when_announce_received" in data:
            value = self._parse_bool(
                data["auto_resend_failed_messages_when_announce_received"],
            )
            self.config.auto_resend_failed_messages_when_announce_received.set(value)

        if "allow_auto_resending_failed_messages_with_attachments" in data:
            value = self._parse_bool(
                data["allow_auto_resending_failed_messages_with_attachments"],
            )
            self.config.allow_auto_resending_failed_messages_with_attachments.set(value)

        if "auto_send_failed_messages_to_propagation_node" in data:
            value = self._parse_bool(
                data["auto_send_failed_messages_to_propagation_node"],
            )
            self.config.auto_send_failed_messages_to_propagation_node.set(value)

        if "delivery_helptips_enabled" in data:
            value = self._parse_bool(data["delivery_helptips_enabled"])
            self.config.delivery_helptips_enabled.set(value)

        if "lxmf_delivery_transfer_limit_in_bytes" in data:
            value = self._coerce_int(data["lxmf_delivery_transfer_limit_in_bytes"])
            if value is None:
                value = self.config.lxmf_delivery_transfer_limit_in_bytes.get()
            value = max(1000, min(value, 1000 * 1000 * 1000))
            self.config.lxmf_delivery_transfer_limit_in_bytes.set(value)
            self.message_router.delivery_per_transfer_limit = value / 1000

        if "lxmf_propagation_transfer_limit_in_bytes" in data:
            value = self._coerce_int(data["lxmf_propagation_transfer_limit_in_bytes"])
            if value is None:
                value = self.config.lxmf_propagation_transfer_limit_in_bytes.get()
            value = max(1000, min(value, 1000 * 1000 * 100))
            self.config.lxmf_propagation_transfer_limit_in_bytes.set(value)
            self.message_router.propagation_per_transfer_limit = value / 1000
            if self.config.lxmf_local_propagation_node_enabled.get():
                self._queue_config_change_announce(
                    self.current_context,
                    "propagation",
                )

        if "lxmf_propagation_sync_limit_in_bytes" in data:
            value = self._coerce_int(data["lxmf_propagation_sync_limit_in_bytes"])
            if value is None:
                value = self.config.lxmf_propagation_sync_limit_in_bytes.get()
            value = max(1000, min(value, 1000 * 1000 * 500))
            self.config.lxmf_propagation_sync_limit_in_bytes.set(value)
            self.message_router.propagation_per_sync_limit = value / 1000

        if "show_suggested_community_interfaces" in data:
            value = self._parse_bool(data["show_suggested_community_interfaces"])
            self.config.show_suggested_community_interfaces.set(value)

        _announce_int_fields = [
            ("announce_max_stored_lxmf_delivery", 1, 1_000_000),
            ("announce_max_stored_nomadnetwork_node", 1, 1_000_000),
            ("announce_max_stored_lxmf_propagation", 1, 1_000_000),
            ("announce_max_stored_map_data", 1, 1_000_000),
            ("announce_fetch_limit_lxmf_delivery", 1, 100_000),
            ("announce_fetch_limit_nomadnetwork_node", 1, 100_000),
            ("announce_fetch_limit_lxmf_propagation", 1, 100_000),
            ("announce_fetch_limit_map_data", 1, 100_000),
            ("announce_search_max_fetch", 100, 10_000),
            ("discovered_interfaces_max_return", 1, 50_000),
        ]
        for key, lo, hi in _announce_int_fields:
            if key not in data:
                continue
            val = data[key]
            if val is None or val == "":
                getattr(self.config, key).set(None)
                continue
            try:
                v = int(val)
                v = max(lo, min(hi, v))
                getattr(self.config, key).set(v)
            except (TypeError, ValueError):
                getattr(self.config, key).set(None)

        if "lxmf_preferred_propagation_node_destination_hash" in data:
            # update config value
            value = data["lxmf_preferred_propagation_node_destination_hash"]
            self.config.lxmf_preferred_propagation_node_destination_hash.set(value)

            # update active propagation node
            self.set_active_propagation_node(value)

        if "lxmf_preferred_propagation_node_auto_select" in data:
            value = self._parse_bool(
                data["lxmf_preferred_propagation_node_auto_select"],
            )
            self.config.lxmf_preferred_propagation_node_auto_select.set(value)

        # update Reticulum identity stamp value (applies to new identities)
        if "rns_identity_stamp_value" in data:
            value = self._coerce_float(data["rns_identity_stamp_value"])
            if value is None:
                value = self.config.rns_identity_stamp_value.get()
            if value is None or value < 0:
                value = 0.0
            self.config.rns_identity_stamp_value.set(value)

        # update inbound stamp cost (for direct delivery messages)
        if "lxmf_inbound_stamp_cost" in data:
            value = self._coerce_int(data["lxmf_inbound_stamp_cost"])
            if value is None:
                value = self.config.lxmf_inbound_stamp_cost.get()
            # 0 disables inbound stamps, and otherwise clamp to 1-254 (LXMF/LXMRouter)
            if value < 0:
                value = 0
            elif value >= 255:
                value = 254
            # If block strangers is active, store the desired value for later restore
            # but keep the enforced max cost active
            if self.config.block_all_from_strangers.get():
                self.config.lxmf_inbound_stamp_cost_before_block.set(value)
            else:
                self.config.lxmf_inbound_stamp_cost.set(value)
                # update the inbound stamp cost on the delivery destination
                self.message_router.set_inbound_stamp_cost(
                    self.local_lxmf_destination.hash,
                    value,
                )
                if value > 0:
                    self.message_router.enforce_stamps()
                elif hasattr(self.message_router, "ignore_stamps"):
                    self.message_router.ignore_stamps()
                # Re-announce to update the stamp cost, debounced so rapid
                # config saves collapse into one trailing wire announce.
                self._queue_config_change_announce(
                    self.current_context,
                    "lxmf_delivery",
                )

        # update propagation node stamp cost (for messages propagated through your node)
        if "lxmf_propagation_node_stamp_cost" in data:
            value = self._coerce_int(data["lxmf_propagation_node_stamp_cost"])
            if value is None:
                value = self.config.lxmf_propagation_node_stamp_cost.get()
            # validate stamp cost (must be at least 13, per LXMF minimum)
            if value < 13:
                value = 13
            elif value >= 255:
                value = 254
            self.config.lxmf_propagation_node_stamp_cost.set(value)
            # update the propagation stamp cost on the router
            self.message_router.propagation_stamp_cost = value
            # Re-announce propagation node if enabled, debounced like other
            # config-driven announces.
            if self.config.lxmf_local_propagation_node_enabled.get():
                self._queue_config_change_announce(
                    self.current_context,
                    "propagation",
                )

        if "lxmf_propagation_sequential_validation" in data:
            value = self._parse_bool(
                data["lxmf_propagation_sequential_validation"],
            )
            self.config.lxmf_propagation_sequential_validation.set(value)
            if self.message_router is not None:
                self.message_router.propagation_sequential_validation = value

        if "lxmf_propagation_static_peers_bypass_sequential" in data:
            value = self._parse_bool(
                data["lxmf_propagation_static_peers_bypass_sequential"],
            )
            self.config.lxmf_propagation_static_peers_bypass_sequential.set(value)
            if self.message_router is not None:
                self.message_router.propagation_static_peer_sequential = not value

        if "lxmf_propagation_max_inbound_syncs" in data:
            value = self._coerce_int(data["lxmf_propagation_max_inbound_syncs"])
            if value is None:
                value = self.config.lxmf_propagation_max_inbound_syncs.get()
            if value < 1:
                value = 1
            elif value > 64:
                value = 64
            self.config.lxmf_propagation_max_inbound_syncs.set(value)
            if self.message_router is not None:
                self.message_router.propagation_max_inbound_syncs = value

        # update auto sync interval
        if "lxmf_preferred_propagation_node_auto_sync_interval_seconds" in data:
            value = self._coerce_int(
                data["lxmf_preferred_propagation_node_auto_sync_interval_seconds"],
            )
            if value is None:
                value = self.config.lxmf_preferred_propagation_node_auto_sync_interval_seconds.get()
            if value < 0:
                value = 0
            if value > 0 and value < MIN_ANNOUNCE_INTERVAL_SECONDS:
                # Each sync can pull a full mailbox, so anything under the
                # shared floor turns the peer and the mesh into a transfer
                # loop.
                logger.warning(
                    "propagation auto sync interval %ss is below the %ss minimum, clamping",
                    value,
                    MIN_ANNOUNCE_INTERVAL_SECONDS,
                )
                value = MIN_ANNOUNCE_INTERVAL_SECONDS
            self.config.lxmf_preferred_propagation_node_auto_sync_interval_seconds.set(
                value,
            )

        if "lxmf_local_propagation_node_enabled" in data:
            # update config value
            value = self._parse_bool(data["lxmf_local_propagation_node_enabled"])
            self.config.lxmf_local_propagation_node_enabled.set(value)

            # enable or disable local propagation node
            self.enable_local_propagation_node(value)

        # update lxmf user icon name in config
        if "lxmf_user_icon_name" in data:
            self.config.lxmf_user_icon_name.set(data["lxmf_user_icon_name"])
            self.database.misc.clear_last_sent_icon_hashes()
            self.update_identity_metadata_cache()

        # update lxmf user icon foreground colour in config
        if "lxmf_user_icon_foreground_colour" in data:
            self.config.lxmf_user_icon_foreground_colour.set(
                data["lxmf_user_icon_foreground_colour"],
            )
            self.database.misc.clear_last_sent_icon_hashes()
            self.update_identity_metadata_cache()

        # update lxmf user icon background colour in config
        if "lxmf_user_icon_background_colour" in data:
            self.config.lxmf_user_icon_background_colour.set(
                data["lxmf_user_icon_background_colour"],
            )
            self.database.misc.clear_last_sent_icon_hashes()
            self.update_identity_metadata_cache()

        # update archiver settings
        if "page_archiver_enabled" in data:
            self.config.page_archiver_enabled.set(
                self._parse_bool(data["page_archiver_enabled"]),
            )

        if "page_archiver_max_versions" in data:
            value = self._coerce_int(data["page_archiver_max_versions"])
            if value is not None:
                self.config.page_archiver_max_versions.set(value)

        if "archives_max_storage_gb" in data:
            value = self._coerce_int(data["archives_max_storage_gb"])
            if value is not None:
                self.config.archives_max_storage_gb.set(value)

        if "backup_max_count" in data:
            try:
                value = int(data["backup_max_count"])
            except (TypeError, ValueError):
                value = self.config.backup_max_count.default_value
            value = max(1, min(value, 50))
            self.config.backup_max_count.set(value)

        # update crawler settings
        if "crawler_enabled" in data:
            self.config.crawler_enabled.set(self._parse_bool(data["crawler_enabled"]))

        if "crawler_max_retries" in data:
            try:
                value = int(data["crawler_max_retries"])
            except (TypeError, ValueError):
                value = self.config.crawler_max_retries.default_value
            self.config.crawler_max_retries.set(value)

        if "crawler_retry_delay_seconds" in data:
            try:
                value = int(data["crawler_retry_delay_seconds"])
            except (TypeError, ValueError):
                value = self.config.crawler_retry_delay_seconds.default_value
            self.config.crawler_retry_delay_seconds.set(value)

        if "crawler_max_concurrent" in data:
            try:
                value = int(data["crawler_max_concurrent"])
            except (TypeError, ValueError):
                value = self.config.crawler_max_concurrent.default_value
            self.config.crawler_max_concurrent.set(value)

        if "crawler_max_hops" in data:
            try:
                value = int(data["crawler_max_hops"])
            except (TypeError, ValueError):
                value = self.config.crawler_max_hops.default_value
            self.config.crawler_max_hops.set(max(1, min(16, value)))

        if "crawler_max_rtt_ms" in data:
            try:
                value = int(data["crawler_max_rtt_ms"])
            except (TypeError, ValueError):
                value = self.config.crawler_max_rtt_ms.default_value
            self.config.crawler_max_rtt_ms.set(max(100, min(60000, value)))

        if "crawler_max_depth" in data:
            try:
                value = int(data["crawler_max_depth"])
            except (TypeError, ValueError):
                value = self.config.crawler_max_depth.default_value
            self.config.crawler_max_depth.set(max(0, min(2, value)))

        if "crawler_max_pages_per_node" in data:
            try:
                value = int(data["crawler_max_pages_per_node"])
            except (TypeError, ValueError):
                value = self.config.crawler_max_pages_per_node.default_value
            self.config.crawler_max_pages_per_node.set(max(1, min(20, value)))

        if "crawler_requests_per_day_per_node" in data:
            try:
                value = int(data["crawler_requests_per_day_per_node"])
            except (TypeError, ValueError):
                value = self.config.crawler_requests_per_day_per_node.default_value
            self.config.crawler_requests_per_day_per_node.set(max(1, min(3, value)))

        if "crawler_refresh_days" in data:
            try:
                value = int(data["crawler_refresh_days"])
            except (TypeError, ValueError):
                value = self.config.crawler_refresh_days.default_value
            self.config.crawler_refresh_days.set(max(1, min(365, value)))

        if "auth_enabled" in data:
            value = self._parse_bool(data["auth_enabled"])
            previous_auth_enabled = self.config.auth_enabled.get()
            self.config.auth_enabled.set(value)
            if value != previous_auth_enabled:
                # Sessions minted under the previous auth posture must not
                # survive the toggle.
                self._bump_auth_session_epoch()

            # if disabling auth, also remove the password hash from config
            if not value:
                self.config.oidc_enabled.set(False)
                # Only drop the stored password when the request actually
                # turns authentication off. Env-managed OIDC can keep auth
                # enforced, and wiping the hash in that state strands the
                # admin's local credential while the endpoint still demands
                # authentication.
                if not self._oidc_ready():
                    self.config.auth_password_hash.set(None)
                    self._bump_auth_session_epoch()
                    try:
                        from meshchatx.src.backend.lan_access import (
                            load_lan_access,
                            save_lan_access,
                        )

                        lan = load_lan_access(self.storage_dir)
                        if lan.get("enabled"):
                            save_lan_access(
                                self.storage_dir,
                                enabled=False,
                                bind=lan.get("bind") or "all",
                            )
                            logger.warning(
                                "LAN access disabled because authentication was turned off. Restart the app to apply."
                            )
                    except Exception as lan_exc:
                        logger.warning("LAN access auto-disable failed: %s", lan_exc)

        if "oidc_enabled" in data:
            self.config.oidc_enabled.set(self._parse_bool(data["oidc_enabled"]))

        if "oidc_issuer_url" in data:
            self.config.oidc_issuer_url.set(validated_issuer_url)

        if "oidc_client_id" in data:
            value = data["oidc_client_id"]
            self.config.oidc_client_id.set(
                str(value).strip()
                if value is not None and str(value).strip()
                else None,
            )

        if "oidc_client_secret" in data:
            value = data["oidc_client_secret"]
            if value is None:
                self.config.oidc_client_secret.set(None)
            elif str(value) != "":
                self.config.oidc_client_secret.set(str(value))
            # Empty string means "leave unchanged": the UI never echoes the
            # stored secret, so a blank field is not a clear request.

        if "oidc_display_name" in data:
            value = data["oidc_display_name"]
            self.config.oidc_display_name.set(
                str(value).strip()
                if value is not None and str(value).strip()
                else None,
            )

        if "oidc_scopes" in data:
            value = data["oidc_scopes"]
            scopes = str(value).strip() if value is not None else ""
            if scopes and "openid" in scopes.split():
                self.config.oidc_scopes.set(scopes[:200])
            elif not scopes:
                self.config.oidc_scopes.set("openid profile email")

        if "privacy_mode_enabled" in data:
            self.config.privacy_mode_enabled.set(
                self._parse_bool(data["privacy_mode_enabled"]),
            )

        if "multi_session_warning_enabled" in data:
            self.config.multi_session_warning_enabled.set(
                self._parse_bool(data["multi_session_warning_enabled"]),
            )

        # update map settings
        if "map_offline_enabled" in data:
            self.config.map_offline_enabled.set(
                self._parse_bool(data["map_offline_enabled"]),
            )

        if "map_default_lat" in data:
            _map_lat = data["map_default_lat"]
            if _map_lat is not None:
                try:
                    _lat_f = float(_map_lat)
                except (TypeError, ValueError) as exc:
                    raise ValueError("map_default_lat must be a number") from exc
                if not -90.0 <= _lat_f <= 90.0:
                    raise ValueError("map_default_lat out of range")
            self.config.map_default_lat.set(
                str(_map_lat) if _map_lat is not None else None,
            )

        if "map_default_lon" in data:
            _map_lon = data["map_default_lon"]
            if _map_lon is not None:
                try:
                    _lon_f = float(_map_lon)
                except (TypeError, ValueError) as exc:
                    raise ValueError("map_default_lon must be a number") from exc
                if not -180.0 <= _lon_f <= 180.0:
                    raise ValueError("map_default_lon out of range")
            self.config.map_default_lon.set(
                str(_map_lon) if _map_lon is not None else None,
            )

        if "map_default_zoom" in data:
            try:
                value = int(data["map_default_zoom"])
            except (TypeError, ValueError):
                value = None
            if value is not None:
                self.config.map_default_zoom.set(value)

        if "map_mbtiles_dir" in data:
            self.config.map_mbtiles_dir.set(data["map_mbtiles_dir"])

        if "map_tile_cache_enabled" in data:
            self.config.map_tile_cache_enabled.set(
                self._parse_bool(data["map_tile_cache_enabled"]),
            )

        if "map_tile_server_url" in data:
            self.config.map_tile_server_url.set(data["map_tile_server_url"])

        if "map_nominatim_api_url" in data:
            self.config.map_nominatim_api_url.set(data["map_nominatim_api_url"])

        for overlay_key in CONFIG_CLAMPS:
            if overlay_key in data:
                try:
                    value = int(data[overlay_key])
                except (TypeError, ValueError):
                    continue
                getattr(self.config, overlay_key).set(
                    clamp_overlay_config_value(overlay_key, value),
                )

        # update location settings
        if "location_source" in data:
            self.config.location_source.set(data["location_source"])

        if "location_manual_lat" in data:
            _loc_lat = data["location_manual_lat"]
            self.config.location_manual_lat.set(
                str(_loc_lat) if _loc_lat is not None else None,
            )

        if "location_manual_lon" in data:
            _loc_lon = data["location_manual_lon"]
            self.config.location_manual_lon.set(
                str(_loc_lon) if _loc_lon is not None else None,
            )

        if "location_manual_alt" in data:
            _loc_alt = data["location_manual_alt"]
            self.config.location_manual_alt.set(
                str(_loc_alt) if _loc_alt is not None else None,
            )

        if "limited_bandwidth_enabled" in data:
            self.config.limited_bandwidth_enabled.set(
                self._parse_bool(data["limited_bandwidth_enabled"]),
            )
            self._sync_discovery_autoconnect_pause()

        if "telemetry_enabled" in data:
            self.config.telemetry_enabled.set(
                self._parse_bool(data["telemetry_enabled"]),
            )

        if "nomad_render_markdown_enabled" in data:
            self.config.nomad_render_markdown_enabled.set(
                self._parse_bool(data["nomad_render_markdown_enabled"]),
            )

        if "nomad_render_html_enabled" in data:
            self.config.nomad_render_html_enabled.set(
                self._parse_bool(data["nomad_render_html_enabled"]),
            )

        if "nomad_render_plaintext_enabled" in data:
            self.config.nomad_render_plaintext_enabled.set(
                self._parse_bool(data["nomad_render_plaintext_enabled"]),
            )

        if "nomad_micron_wasm_enabled" in data:
            self.config.nomad_micron_wasm_enabled.set(
                self._parse_bool(data["nomad_micron_wasm_enabled"]),
            )
            if not self.config.nomad_micron_wasm_enabled.get():
                self.config.nomad_micron_default_engine.set("js")

        if "nomad_micron_default_engine" in data:
            if self.config.nomad_micron_wasm_enabled.get():
                raw = str(data["nomad_micron_default_engine"] or "").strip().lower()
                self.config.nomad_micron_default_engine.set(
                    "wasm" if raw == "wasm" else "js",
                )

        if "nomad_default_page_path" in data:
            from meshchatx.src.backend.page_node import is_allowed_page_filename

            raw = data["nomad_default_page_path"]
            if raw is None or str(raw).strip() == "":
                self.config.nomad_default_page_path.set("/page/index.mu")
            else:
                s = str(raw).strip()
                if s.startswith("/page/"):
                    base = s[6:]
                    if (
                        base
                        and "/" not in base
                        and ".." not in base
                        and is_allowed_page_filename(base)
                    ):
                        self.config.nomad_default_page_path.set(s)

        if "nomad_image_loading_policy" in data:
            raw = str(data["nomad_image_loading_policy"] or "").strip().lower()
            allowed = ("never", "manual", "auto", "always")
            if raw in allowed:
                self.config.nomad_image_loading_policy.set(raw)

        if "local_message_auto_delete_enabled" in data:
            self.config.local_message_auto_delete_enabled.set(
                self._parse_bool(data["local_message_auto_delete_enabled"]),
            )
        if "message_blocklist_enabled" in data:
            self.config.message_blocklist_enabled.set(
                self._parse_bool(data["message_blocklist_enabled"]),
            )
        if (
            "local_message_auto_delete_value" in data
            or "local_message_auto_delete_unit" in data
        ):
            from meshchatx.src.backend.local_message_retention import (
                MAX_VALUE_DAYS,
                MAX_VALUE_MONTHS,
                normalize_unit,
            )

            u_str = str(
                data.get("local_message_auto_delete_unit")
                or self.config.local_message_auto_delete_unit.get()
                or "days",
            )
            u_norm = normalize_unit(u_str)
            if "local_message_auto_delete_unit" in data:
                self.config.local_message_auto_delete_unit.set(u_norm)
            v_raw = data.get(
                "local_message_auto_delete_value",
                self.config.local_message_auto_delete_value.get(),
            )
            try:
                v = int(v_raw)
            except (TypeError, ValueError):
                v = 30
            v = max(1, v)
            v = min(v, MAX_VALUE_MONTHS if u_norm == "months" else MAX_VALUE_DAYS)
            self.config.local_message_auto_delete_value.set(v)

        if "block_attachments_from_strangers" in data:
            self.config.block_attachments_from_strangers.set(
                self._parse_bool(data["block_attachments_from_strangers"]),
            )

        if "block_all_from_strangers" in data:
            new_value = self._parse_bool(data["block_all_from_strangers"])
            old_value = self.config.block_all_from_strangers.get()
            self.config.block_all_from_strangers.set(new_value)
            if new_value and not old_value:
                # Enabling block strangers: save current stamp cost and set to max
                current_cost = self.config.lxmf_inbound_stamp_cost.get()
                if not isinstance(current_cost, int):
                    current_cost = 0
                if current_cost < 0:
                    current_cost = 0
                elif current_cost > 254:
                    current_cost = 254
                self.config.lxmf_inbound_stamp_cost_before_block.set(current_cost)
                self.config.lxmf_inbound_stamp_cost.set(254)
                if self.message_router and self.local_lxmf_destination:
                    self.message_router.set_inbound_stamp_cost(
                        self.local_lxmf_destination.hash,
                        254,
                    )
                    self.message_router.enforce_stamps()
                    self._queue_config_change_announce(
                        self.current_context,
                        "lxmf_delivery",
                    )
            elif not new_value and old_value:
                # Disabling block strangers: restore previous stamp cost.
                # Zero is a valid prior cost (stamps off). Only fall back to 8
                # when no prior cost was saved (sentinel outside 0..254).
                saved = self.config.lxmf_inbound_stamp_cost_before_block.get()
                if isinstance(saved, int) and 0 <= saved <= 254:
                    restore_cost = saved
                else:
                    restore_cost = 8
                self.config.lxmf_inbound_stamp_cost.set(restore_cost)
                self.config.lxmf_inbound_stamp_cost_before_block.set(-1)
                if self.message_router and self.local_lxmf_destination:
                    self.message_router.set_inbound_stamp_cost(
                        self.local_lxmf_destination.hash,
                        restore_cost,
                    )
                    if restore_cost > 0:
                        self.message_router.enforce_stamps()
                    elif hasattr(self.message_router, "ignore_stamps"):
                        self.message_router.ignore_stamps()
                    self._queue_config_change_announce(
                        self.current_context,
                        "lxmf_delivery",
                    )
            self.sync_telephone_call_policy()

        # update flood protection settings
        if "lxmf_flood_protection_enabled" in data:
            self.config.lxmf_flood_protection_enabled.set(
                self._parse_bool(data["lxmf_flood_protection_enabled"]),
            )
        if "lxmf_flood_threshold_per_minute" in data:
            try:
                value = int(data["lxmf_flood_threshold_per_minute"])
                value = max(1, min(value, 1000))
                self.config.lxmf_flood_threshold_per_minute.set(value)
            except (TypeError, ValueError):
                pass
        if "lxmf_flood_max_stamp_cost" in data:
            try:
                value = int(data["lxmf_flood_max_stamp_cost"])
                value = max(1, min(value, 254))
                self.config.lxmf_flood_max_stamp_cost.set(value)
            except (TypeError, ValueError):
                pass
        if "lxmf_flood_cooldown_seconds" in data:
            try:
                value = int(data["lxmf_flood_cooldown_seconds"])
                value = max(30, min(value, 3600))
                self.config.lxmf_flood_cooldown_seconds.set(value)
            except (TypeError, ValueError):
                pass

        if "show_unknown_contact_banner" in data:
            self.config.show_unknown_contact_banner.set(
                self._parse_bool(data["show_unknown_contact_banner"]),
            )

        if "warn_on_stranger_links" in data:
            self.config.warn_on_stranger_links.set(
                self._parse_bool(data["warn_on_stranger_links"]),
            )

        # update banishment settings
        if "banished_effect_enabled" in data:
            self.config.banished_effect_enabled.set(
                self._parse_bool(data["banished_effect_enabled"]),
            )

        if "banished_text" in data:
            self.config.banished_text.set(data["banished_text"])

        if "banished_color" in data:
            self.config.banished_color.set(data["banished_color"])

        if "message_font_size" in data:
            try:
                value = int(data["message_font_size"])
            except (TypeError, ValueError):
                value = None
            if value is not None:
                self.config.message_font_size.set(value)

        if "messages_sidebar_position" in data:
            raw = data["messages_sidebar_position"]
            if raw is not None:
                s = str(raw).strip().lower()
                if s in ("left", "right"):
                    self.config.messages_sidebar_position.set(s)

        if "app_sidebar_layout" in data:
            raw = data["app_sidebar_layout"]
            if raw is not None:
                s = str(raw).strip().lower()
                if s in ("grouped", "classic"):
                    self.config.app_sidebar_layout.set(s)

        if "message_icon_size" in data:
            try:
                value = int(data["message_icon_size"])
            except (TypeError, ValueError):
                value = None
            if value is not None:
                value = max(12, min(value, 96))
                self.config.message_icon_size.set(value)

        if "ui_transparency" in data:
            try:
                value = int(data["ui_transparency"])
            except (TypeError, ValueError):
                value = None
            if value is not None:
                self.config.ui_transparency.set(max(0, min(value, 100)))

        if "ui_glass_enabled" in data:
            self.config.ui_glass_enabled.set(
                self._parse_bool(data["ui_glass_enabled"]),
            )

        if "live_transport_mode" in data:
            mode = str(data["live_transport_mode"] or "auto").strip().lower()
            if mode not in ("auto", "websocket", "webtransport"):
                mode = "auto"
            self.config.live_transport_mode.set(mode)

        if "webtransport_sidecar_enabled" in data:
            self.config.webtransport_sidecar_enabled.set(
                self._parse_bool(data["webtransport_sidecar_enabled"]),
            )
            try:
                from meshchatx.src.backend.webtransport_sidecar import (
                    try_start_webtransport_sidecar,
                )

                AsyncUtils.run_async(try_start_webtransport_sidecar(self))
            except Exception:
                pass

        if "messages_multi_pane_enabled" in data:
            self.config.messages_multi_pane_enabled.set(
                self._parse_bool(data["messages_multi_pane_enabled"]),
            )

        if "nomad_tabs_enabled" in data:
            self.config.nomad_tabs_enabled.set(
                self._parse_bool(data["nomad_tabs_enabled"]),
            )
        if "rrc_enabled" in data:
            self.config.rrc_enabled.set(self._parse_bool(data["rrc_enabled"]))
        if "rrc_unread_badges_enabled" in data:
            self.config.rrc_unread_badges_enabled.set(
                self._parse_bool(data["rrc_unread_badges_enabled"]),
            )

        if "message_outbound_bubble_color" in data:
            self.config.message_outbound_bubble_color.set(
                data["message_outbound_bubble_color"],
            )

        if "message_inbound_bubble_color" in data:
            self.config.message_inbound_bubble_color.set(
                data["message_inbound_bubble_color"],
            )

        if "message_failed_bubble_color" in data:
            self.config.message_failed_bubble_color.set(
                data["message_failed_bubble_color"],
            )

        if "message_waiting_bubble_color" in data:
            self.config.message_waiting_bubble_color.set(
                data["message_waiting_bubble_color"],
            )

        # update desktop settings
        if "desktop_open_calls_in_separate_window" in data:
            self.config.desktop_open_calls_in_separate_window.set(
                self._parse_bool(data["desktop_open_calls_in_separate_window"]),
            )

        if "desktop_hardware_acceleration_enabled" in data:
            enabled = self._parse_bool(data["desktop_hardware_acceleration_enabled"])
            self.config.desktop_hardware_acceleration_enabled.set(enabled)

            # write flag for the desktop shell to read on next launch
            def _update_gpu_flag():
                disable_gpu_file = os.path.join(self.storage_dir, "disable-gpu")
                if not enabled:
                    with open(disable_gpu_file, "w") as f:
                        f.write("true")
                elif os.path.exists(disable_gpu_file):
                    os.remove(disable_gpu_file)

            try:
                await asyncio.to_thread(_update_gpu_flag)
            except Exception as e:
                print(f"Failed to update GPU disable flag: {e}")

        if "blackhole_integration_enabled" in data:
            value = self._parse_bool(data["blackhole_integration_enabled"])
            self.config.blackhole_integration_enabled.set(value)

        for _k in (
            "announce_store_lxmf_delivery",
            "announce_store_lxst_telephony",
            "announce_store_nomadnetwork_node",
            "announce_store_lxmf_propagation",
            "announce_store_map_data",
        ):
            if _k in data:
                getattr(self.config, _k).set(self._parse_bool(data[_k]))

        # update csp extra sources
        if "csp_extra_connect_src" in data:
            self.config.csp_extra_connect_src.set(data["csp_extra_connect_src"])
        if "csp_extra_img_src" in data:
            self.config.csp_extra_img_src.set(data["csp_extra_img_src"])
        if "csp_extra_frame_src" in data:
            self.config.csp_extra_frame_src.set(data["csp_extra_frame_src"])
        if "csp_extra_script_src" in data:
            self.config.csp_extra_script_src.set(data["csp_extra_script_src"])
        if "csp_extra_style_src" in data:
            self.config.csp_extra_style_src.set(data["csp_extra_style_src"])

        # update voicemail settings
        if "voicemail_enabled" in data:
            self.config.voicemail_enabled.set(
                self._parse_bool(data["voicemail_enabled"]),
            )

        if "voicemail_greeting" in data:
            self.config.voicemail_greeting.set(data["voicemail_greeting"])

        if "voicemail_auto_answer_delay_seconds" in data:
            value = self._coerce_int(data["voicemail_auto_answer_delay_seconds"])
            if value is not None:
                self.config.voicemail_auto_answer_delay_seconds.set(value)

        if "voicemail_max_recording_seconds" in data:
            value = self._coerce_int(data["voicemail_max_recording_seconds"])
            if value is not None:
                self.config.voicemail_max_recording_seconds.set(value)

        if "voicemail_tts_speed" in data:
            value = self._coerce_int(data["voicemail_tts_speed"])
            if value is not None:
                self.config.voicemail_tts_speed.set(value)

        if "voicemail_tts_pitch" in data:
            value = self._coerce_int(data["voicemail_tts_pitch"])
            if value is not None:
                self.config.voicemail_tts_pitch.set(value)

        if "voicemail_tts_voice" in data:
            self.config.voicemail_tts_voice.set(data["voicemail_tts_voice"])

        if "voicemail_tts_word_gap" in data:
            value = self._coerce_int(data["voicemail_tts_word_gap"])
            if value is not None:
                self.config.voicemail_tts_word_gap.set(value)

        # update ringtone settings
        if "custom_ringtone_enabled" in data:
            self.config.custom_ringtone_enabled.set(
                self._parse_bool(data["custom_ringtone_enabled"]),
            )
        if "ringtone_preferred_id" in data:
            value = self._coerce_int(data["ringtone_preferred_id"])
            if value is not None:
                self.config.ringtone_preferred_id.set(value)
        if "ringtone_volume" in data:
            value = self._coerce_int(data["ringtone_volume"])
            if value is not None:
                self.config.ringtone_volume.set(value)

        if "notification_sound_enabled" in data:
            self.config.notification_sound_enabled.set(
                self._parse_bool(data["notification_sound_enabled"]),
            )
        if "notification_sound_preferred_id" in data:
            value = self._coerce_int(data["notification_sound_preferred_id"])
            if value is not None:
                self.config.notification_sound_preferred_id.set(value)
        if "notification_sound_volume" in data:
            value = self._coerce_int(data["notification_sound_volume"])
            if value is not None:
                self.config.notification_sound_volume.set(value)

        if "do_not_disturb_enabled" in data:
            self.config.do_not_disturb_enabled.set(
                self._parse_bool(data["do_not_disturb_enabled"]),
            )
            self.sync_telephone_call_policy()

        if "telephone_enabled" in data:
            value = self._parse_bool(data["telephone_enabled"])
            self.config.telephone_enabled.set(value)
            if (
                not value
                and self.telephone_manager
                and self.telephone_manager.telephone
            ):
                self.telephone_manager.teardown()
            elif value and self.telephone_manager:
                self.telephone_manager.init_telephone()
                self.sync_telephone_call_policy()

        if "telephone_allow_calls_from_contacts_only" in data:
            self.config.telephone_allow_calls_from_contacts_only.set(
                self._parse_bool(data["telephone_allow_calls_from_contacts_only"]),
            )
            self.sync_telephone_call_policy()

        if "telephone_announce_enabled" in data:
            self.config.telephone_announce_enabled.set(
                self._parse_bool(data["telephone_announce_enabled"]),
            )

        if "call_recording_enabled" in data:
            value = self._parse_bool(data["call_recording_enabled"])
            self.config.call_recording_enabled.set(value)
            # if a call is active, start or stop recording immediately
            if (
                self.telephone_manager
                and self.telephone_manager.telephone
                and self.telephone_manager.telephone.active_call
            ):
                if value:
                    self.telephone_manager.start_recording()
                else:
                    self.telephone_manager.stop_recording()

        if "telephone_tone_generator_enabled" in data:
            self.config.telephone_tone_generator_enabled.set(
                self._parse_bool(data["telephone_tone_generator_enabled"]),
            )

        if "telephone_tone_generator_volume" in data:
            value = self._coerce_int(data["telephone_tone_generator_volume"])
            if value is not None:
                self.config.telephone_tone_generator_volume.set(value)

        if "telephone_audio_profile_id" in data:
            profile_id = self._coerce_int(data["telephone_audio_profile_id"])
            if profile_id is None:
                profile_id = self.config.telephone_audio_profile_id.get()
            self.config.telephone_audio_profile_id.set(profile_id)
            if self.telephone_manager:
                await asyncio.to_thread(
                    self.telephone_manager.apply_preferred_profile,
                    profile_id,
                )

        if "telephone_call_mode_id" in data:
            mode_id = self._coerce_int(data["telephone_call_mode_id"])
            if mode_id is None:
                mode_id = self.config.telephone_call_mode_id.get()
            self.config.telephone_call_mode_id.set(mode_id)
            if self.telephone_manager:
                await asyncio.to_thread(
                    self.telephone_manager.apply_preferred_mode,
                    mode_id,
                )

        if "telephone_web_audio_enabled" in data:
            self.config.telephone_web_audio_enabled.set(
                self._parse_bool(data["telephone_web_audio_enabled"]),
            )

        if "telephone_web_audio_allow_fallback" in data:
            self.config.telephone_web_audio_allow_fallback.set(
                self._parse_bool(data["telephone_web_audio_allow_fallback"]),
            )

        # Generic catch-all: any registered config field sent by the client
        # that no explicit handler consumed is type-coerced and stored here.
        _apply_generic_config_fields(self.config, data)

        # send config to websocket clients
        await self.send_config_to_websocket_clients()
        if "multi_session_warning_enabled" in data:
            await self.send_active_sessions_to_websocket_clients()

    # converts nomadnetwork page variables from a string to a map
    # converts field1=123|field2=456 style strings
    # to the following map:
    # - var_field1: 123
    # - var_field2: 456
    def _own_nomad_destination_hashes(self) -> set:
        manager = getattr(self, "page_node_manager", None)
        if manager is None:
            return set()
        out = set()
        for node in getattr(manager, "nodes", {}).values():
            try:
                h = node.get_destination_hash()
            except Exception:
                h = None
            if h:
                out.add(str(h).lower())
        return out

    def archive_page(
        self,
        destination_hash: str,
        page_path: str,
        content: str,
        is_manual: bool = False,
        context=None,
    ):
        ctx = context or self.current_context
        if not ctx:
            return None
        return ctx.nomadnet_manager.archive_page(
            destination_hash,
            page_path,
            content,
            is_manual,
        )

    def get_archived_page_versions(self, destination_hash: str, page_path: str):
        return self.nomadnet_manager.get_archived_page_versions(
            destination_hash,
            page_path,
        )

    def flush_all_archived_pages(self):
        return self.nomadnet_manager.flush_all_archived_pages()

    async def _websocket_session_authorized(self, client) -> bool:
        if not self.auth_enabled:
            return True
        request = getattr(client, "_meshchatx_request", None)
        if request is None:
            request = getattr(client, "request", None)
        if request is None:
            return False
        try:
            session = await get_session(request)
        except Exception:
            return False
        identity_hash = self.identity.hash.hex() if self.identity else None
        return bool(
            session.get("authenticated", False)
            and identity_hash
            and session.get("identity_hash") == identity_hash
            and self._auth_session_epoch_valid(session),
        )

    # handle data received from websocket client
    async def on_websocket_data_received(self, client, data):
        from meshchatx.src.backend.http.ws.dispatch import dispatch_websocket_data

        await dispatch_websocket_data(self, client, data)

    def _track_rns_link_task(self, client, task: asyncio.Task) -> None:
        bucket = self._rns_link_tasks.get(client)
        if bucket is None:
            bucket = set()
            self._rns_link_tasks[client] = bucket
        bucket.add(task)
        task.add_done_callback(lambda t, c=client: self._untrack_rns_link_task(c, t))

    def _untrack_rns_link_task(self, client, task: asyncio.Task) -> None:
        bucket = self._rns_link_tasks.get(client)
        if not bucket:
            return
        bucket.discard(task)
        if not bucket:
            self._rns_link_tasks.pop(client, None)

    def _cancel_rns_link_tasks_for_client(self, client) -> None:
        bucket = self._rns_link_tasks.pop(client, None)
        if bucket:
            for task in bucket:
                if not task.done():
                    task.cancel()
        stale_keys = [k for k in self._rns_request_receipts if k[0] is client]
        for key in stale_keys:
            self._rns_request_receipts.pop(key, None)

    @staticmethod
    def _rns_link_parse_dest_aspect(data):
        dest_hex = data.get("destination_hash")
        aspect = data.get("aspect")
        if not dest_hex or not aspect:
            return None, None, "missing_destination_or_aspect"
        dest = hex_identifier_to_bytes(dest_hex if isinstance(dest_hex, str) else None)
        if dest is None or len(dest) != 16:
            return None, None, "invalid_destination_hash"
        return dest, aspect, None

    @staticmethod
    async def _rns_link_send(client, payload):
        from meshchatx.src.backend.websocket_runtime import send_str_on_client_loop

        try:
            await send_str_on_client_loop(client, json.dumps(payload))
        except Exception as e:
            print(f"rns.link reply failed: {e}")

    async def _handle_rns_link_open(self, client, data):
        request_id = data.get("request_id")
        dest_hash, aspect, err = self._rns_link_parse_dest_aspect(data)
        if err:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.open",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": err,
                },
            )
            return
        auto_identify = bool(data.get("auto_identify", False))

        def on_phase(phase):
            AsyncUtils.run_async(
                self._rns_link_send(
                    client,
                    {
                        "type": "rns.link.open",
                        "request_id": request_id,
                        "status": "phase",
                        "phase": phase,
                        "destination_hash": dest_hash.hex(),
                        "aspect": aspect,
                    },
                ),
            )

        link, identified, failure_reason = await self.rns_link_manager.open_link(
            dest_hash,
            aspect,
            auto_identify=auto_identify,
            on_phase=on_phase,
        )
        if link is None:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.open",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": failure_reason or "unknown",
                    "destination_hash": dest_hash.hex(),
                    "aspect": aspect,
                },
            )
            return
        await self._rns_link_send(
            client,
            {
                "type": "rns.link.open",
                "request_id": request_id,
                "status": "success",
                "identified": identified,
                "destination_hash": dest_hash.hex(),
                "aspect": aspect,
            },
        )

    async def _handle_rns_link_identify(self, client, data):
        request_id = data.get("request_id")
        dest_hash, aspect, err = self._rns_link_parse_dest_aspect(data)
        if err:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.identify",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": err,
                },
            )
            return
        ok, failure_reason = self.rns_link_manager.identify(dest_hash, aspect)
        await self._rns_link_send(
            client,
            {
                "type": "rns.link.identify",
                "request_id": request_id,
                "status": "success" if ok else "failure",
                "failure_reason": failure_reason,
                "destination_hash": dest_hash.hex(),
                "aspect": aspect,
            },
        )

    async def _handle_rns_link_request(self, client, data):
        import base64

        request_id = data.get("request_id")
        dest_hash, aspect, err = self._rns_link_parse_dest_aspect(data)
        if err:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.request",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": err,
                },
            )
            return
        path = data.get("path")
        if not path:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.request",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": "missing_path",
                },
            )
            return
        # data_b64 is msgpack-encoded request payload. Decode to a native value
        # so RNS.Link.request embeds it in the wire envelope correctly.
        data_b64 = data.get("data_b64")
        try:
            body_bytes = base64.b64decode(data_b64, validate=True) if data_b64 else None
        except Exception:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.request",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": "invalid_data_b64",
                },
            )
            return
        if body_bytes is None or len(body_bytes) == 0:
            link_request_data = None
        else:
            try:
                from RNS.vendor import umsgpack

                link_request_data = umsgpack.unpackb(body_bytes)
            except Exception as e:
                await self._rns_link_send(
                    client,
                    {
                        "type": "rns.link.request",
                        "request_id": request_id,
                        "status": "failure",
                        "failure_reason": f"data_msgpack_decode_failed: {e}",
                    },
                )
                return
        timeout = data.get("timeout")

        def on_phase(phase):
            AsyncUtils.run_async(
                self._rns_link_send(
                    client,
                    {
                        "type": "rns.link.request",
                        "request_id": request_id,
                        "status": "phase",
                        "phase": phase,
                        "destination_hash": dest_hash.hex(),
                        "aspect": aspect,
                    },
                ),
            )

        link, _identified, failure_reason = await self.rns_link_manager.open_link(
            dest_hash,
            aspect,
            auto_identify=False,
            on_phase=on_phase,
        )
        if link is None:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.request",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": failure_reason or "unknown",
                    "destination_hash": dest_hash.hex(),
                    "aspect": aspect,
                },
            )
            return

        def on_response(request_receipt):
            self._rns_request_receipts.pop((client, request_id), None)
            raw = request_receipt.response
            from RNS.vendor import umsgpack

            try:
                if hasattr(raw, "read") and not isinstance(raw, (bytes, bytearray)):
                    raw_to_pack = raw.read(_RNS_LINK_RESPONSE_MAX_BYTES + 1)
                    if len(raw_to_pack) > _RNS_LINK_RESPONSE_MAX_BYTES:
                        with contextlib.suppress(Exception):
                            raw.close()
                        raise ValueError("response exceeds size limit")
                else:
                    raw_to_pack = raw
                body_b64 = base64.b64encode(umsgpack.packb(raw_to_pack)).decode("ascii")
            except Exception as e:
                print(f"[rns.link.request] msgpack encode failed: {e}")
                body_b64 = ""
            AsyncUtils.run_async(
                self._rns_link_send(
                    client,
                    {
                        "type": "rns.link.request",
                        "request_id": request_id,
                        "status": "success",
                        "body_b64": body_b64,
                        "destination_hash": dest_hash.hex(),
                        "aspect": aspect,
                    },
                ),
            )

        def on_failed(_receipt=None):
            self._rns_request_receipts.pop((client, request_id), None)
            AsyncUtils.run_async(
                self._rns_link_send(
                    client,
                    {
                        "type": "rns.link.request",
                        "request_id": request_id,
                        "status": "failure",
                        "failure_reason": "request_failed",
                        "destination_hash": dest_hash.hex(),
                        "aspect": aspect,
                    },
                ),
            )

        def on_progress(receipt):
            AsyncUtils.run_async(
                self._rns_link_send(
                    client,
                    {
                        "type": "rns.link.request",
                        "request_id": request_id,
                        "status": "progress",
                        "progress": receipt.progress,
                        "destination_hash": dest_hash.hex(),
                        "aspect": aspect,
                    },
                ),
            )

        try:
            receipt = self.rns_link_manager.request(
                dest_hash,
                aspect,
                path,
                link_request_data,
                response_callback=on_response,
                failed_callback=on_failed,
                progress_callback=on_progress,
                timeout=timeout,
            )
            self._rns_request_receipts[(client, request_id)] = receipt
        except Exception as e:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.request",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": f"request_dispatch_failed: {e}",
                    "destination_hash": dest_hash.hex(),
                    "aspect": aspect,
                },
            )

    async def _handle_rns_link_send(self, client, data):
        import base64

        request_id = data.get("request_id")
        dest_hash, aspect, err = self._rns_link_parse_dest_aspect(data)
        if err:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.send",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": err,
                },
            )
            return
        payload_b64 = data.get("payload_b64", "")
        try:
            payload = (
                base64.b64decode(payload_b64, validate=True) if payload_b64 else b""
            )
        except Exception:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.send",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": "invalid_payload_b64",
                },
            )
            return
        ok, failure_reason = self.rns_link_manager.send_packet(
            dest_hash,
            aspect,
            payload,
        )
        await self._rns_link_send(
            client,
            {
                "type": "rns.link.send",
                "request_id": request_id,
                "status": "success" if ok else "failure",
                "failure_reason": failure_reason,
                "destination_hash": dest_hash.hex(),
                "aspect": aspect,
            },
        )

    async def _handle_rns_link_close(self, client, data):
        request_id = data.get("request_id")
        dest_hash, aspect, err = self._rns_link_parse_dest_aspect(data)
        if err:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.close",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": err,
                },
            )
            return
        ok = self.rns_link_manager.close(dest_hash, aspect)
        await self._rns_link_send(
            client,
            {
                "type": "rns.link.close",
                "request_id": request_id,
                "status": "success" if ok else "failure",
                "failure_reason": None if ok else "no_active_link",
                "destination_hash": dest_hash.hex(),
                "aspect": aspect,
            },
        )

    def _broadcast_to_websocket_clients(self, payload: dict) -> None:
        """Thread-safe fire-and-forget broadcast from RNS callback threads."""
        try:
            AsyncUtils.run_async(self.websocket_broadcast(payload))
        except Exception as e:
            print(f"websocket broadcast failed: {e}")

    def _on_rns_link_broadcast(self, payload: dict) -> None:
        self._broadcast_to_websocket_clients(payload)
        if payload.get("type") == "rns.link.event":
            plugin_manager = getattr(self, "plugin_manager", None)
            if plugin_manager is not None:
                plugin_manager.on_rns_link_event(payload)

    async def _websocket_broadcast_coalesced(self, payload: dict) -> None:
        await self.websocket_broadcast(payload, _skip_coalesce=True)

    async def _broadcast_websocket_message(self, data):
        """Compatibility wrapper: older call sites predating the rename."""
        await self.websocket_broadcast(data)

    async def websocket_broadcast(self, data, *, _skip_coalesce: bool = False):
        from meshchatx.src.backend.websocket_runtime import (
            WS_BROADCAST_SEND_TIMEOUT_SEC,
            client_allows_topic,
            send_str_on_client_loop,
            topic_for_type,
            touch_client_activity,
        )

        # Per-identity background loops share the meshchatx-async daemon loop
        # (IdentityContext.start_background_threads), so a broadcast awaited
        # from them lands on a foreign event loop. The broadcast lock, the
        # coalesce flush task, and the aiohttp send transports are all bound
        # to the main loop. Sending from here would interleave send_str calls
        # across loops and tear frames. Re-dispatch onto the main loop.
        main_loop = AsyncUtils.main_loop
        running_loop = asyncio.get_running_loop()
        if (
            isinstance(main_loop, asyncio.AbstractEventLoop)
            and main_loop is not running_loop
        ):
            if not main_loop.is_running():
                # Owning loop is gone (shutdown) or never came up. Falling
                # through would touch shared asyncio primitives bound to the
                # other loop and raise "bound to a different event loop".
                # No client can receive the broadcast at this point anyway.
                return
            future = asyncio.run_coroutine_threadsafe(
                self.websocket_broadcast(data, _skip_coalesce=_skip_coalesce),
                main_loop,
            )
            # Bound the wait so a loop that stops between the is_running()
            # check and scheduling cannot wedge this caller forever.
            try:
                await asyncio.wait_for(asyncio.wrap_future(future), timeout=30.0)
            except TimeoutError:
                future.cancel()
                print("websocket_broadcast: dispatch to main loop timed out")
            return

        payload_obj = None
        if isinstance(data, dict):
            payload_obj = data
        elif isinstance(data, str):
            try:
                parsed = json.loads(data)
                if isinstance(parsed, dict):
                    payload_obj = parsed
            except (TypeError, ValueError, json.JSONDecodeError):
                payload_obj = None
        elif isinstance(data, list):
            data = json.dumps(data)

        if payload_obj is not None and not _skip_coalesce:
            coalesce = getattr(self, "_ws_coalesce", None)
            if coalesce is not None and coalesce.offer(dict(payload_obj)):
                return

        if payload_obj is None and not isinstance(data, str):
            data = json.dumps(data)

        msg_type = payload_obj.get("type") if payload_obj else None
        topic = topic_for_type(msg_type if isinstance(msg_type, str) else None)

        # Serialize seq stamping, list mutation, and sends together so the
        # stamped order matches the order clients observe. Fan-out sends run
        # in parallel so one slow client does not stall every other socket.
        sessions_changed = False
        async with self._websocket_broadcast_lock:
            if payload_obj is not None:
                seq_state = getattr(self, "ws_seq_state", None)
                if seq_state is not None:
                    await seq_state.stamp(payload_obj)
                data = json.dumps(payload_obj)
            clients = list(self.websocket_clients)
            targets = [c for c in clients if client_allows_topic(c, topic)]

        async def _send_one(websocket_client):
            try:
                await send_str_on_client_loop(
                    websocket_client,
                    data,
                    timeout=WS_BROADCAST_SEND_TIMEOUT_SEC,
                )
                touch_client_activity(websocket_client)
                counters = getattr(self, "ws_counters", None)
                if counters is not None:
                    counters.msgs_out += 1
                return None
            except Exception as e:
                print(f"Failed to broadcast to websocket client: {e}")
                counters = getattr(self, "ws_counters", None)
                if counters is not None:
                    counters.broadcast_failures += 1
                    if isinstance(e, (TimeoutError, asyncio.TimeoutError)):
                        counters.slow_drops += 1
                return websocket_client

        results = await asyncio.gather(
            *[_send_one(c) for c in targets],
            return_exceptions=True,
        )
        dead = []
        for item in results:
            if isinstance(item, BaseException):
                continue
            if item is not None:
                dead.append(item)
        if dead:
            async with self._websocket_broadcast_lock:
                for client in dead:
                    try:
                        self.websocket_clients.remove(client)
                    except ValueError:
                        pass
                    if self._detach_active_session(client):
                        sessions_changed = True
            for client in dead:
                try:
                    await client.close(code=WSCloseCode.GOING_AWAY)
                except Exception:
                    pass
        if sessions_changed:
            await self.send_active_sessions_to_websocket_clients()

    async def on_websocket_binary_received(self, client, data: bytes):
        """Optional binary rns.link frames (msgpack). JSON path remains default."""
        if not getattr(client, "_meshchatx_binary_rns_link", False):
            return
        if not data or len(data) < 2:
            return
        try:
            import msgpack
        except ImportError:
            return
        try:
            decoded = msgpack.unpackb(data, raw=False)
        except Exception:
            from meshchatx.src.backend.websocket_runtime import send_ws_error

            await send_ws_error(
                client,
                message="Invalid binary frame",
                code="invalid_binary",
            )
            return
        if isinstance(decoded, dict):
            # The upgrade loop already priced this frame by type before
            # dispatch; nothing left to charge here.
            await self.on_websocket_data_received(client, decoded)

    def _detach_active_session(self, websocket_response) -> bool:
        session_id = getattr(websocket_response, "_meshchatx_session_id", None)
        if not session_id:
            return False
        try:
            delattr(websocket_response, "_meshchatx_session_id")
        except Exception:
            pass
        return self.active_sessions.remove(session_id)

    def get_active_sessions_payload(self) -> dict:
        snap = self.active_sessions.snapshot()
        warning_enabled = True
        try:
            cfg = getattr(self, "config", None)
            if cfg is not None and hasattr(cfg, "multi_session_warning_enabled"):
                warning_enabled = bool(cfg.multi_session_warning_enabled.get())
        except Exception:
            warning_enabled = True
        count = int(snap.get("count") or 0)
        sessions = list(snap.get("sessions") or [])
        return {
            "count": count,
            "sessions": sessions,
            "warning": should_warn_multi_session(count, warning_enabled, sessions),
            "warning_enabled": warning_enabled,
        }

    async def send_active_sessions_to_websocket_clients(self):
        payload = self.get_active_sessions_payload()
        payload["type"] = "app.sessions.updated"
        await self.websocket_broadcast(payload)

    # broadcasts config to all websocket clients
    async def send_config_to_websocket_clients(self, context=None, changed_keys=None):
        ctx = context or self.current_context
        if not ctx:
            return
        config_dict = self.get_config_dict(context=ctx)
        await self.websocket_broadcast(
            {
                "type": "config",
                "config": config_dict,
            },
        )
        keys = changed_keys
        if keys is None:
            keys = list(config_dict.keys()) if isinstance(config_dict, dict) else []
        await self.websocket_broadcast(
            {
                "type": "config.changed",
                "keys": keys,
            },
        )

    # broadcasts to all websocket clients that we just announced
    async def send_announced_to_websocket_clients(self, context=None):
        ctx = context or self.current_context
        if not ctx:
            return
        await self.websocket_broadcast(
            {
                "type": "announced",
                "identity_hash": ctx.identity_hash,
                "last_announced_at": ctx.config.last_announced_at.get(),
            },
        )

    async def _broadcast_blocked_destinations(self):
        try:
            blocked = self.database.misc.get_blocked_destinations()
            blocked_list = [
                {
                    "destination_hash": b["destination_hash"],
                    "created_at": b["created_at"],
                }
                for b in blocked
            ]
            await self.websocket_broadcast(
                {
                    "type": "blocked_destinations",
                    "blocked_destinations": blocked_list,
                },
            )
        except Exception as e:
            print(f"_broadcast_blocked_destinations: failed: {e}")

    # returns a dictionary of config
    def get_config_dict(self, context=None):
        from meshchatx.src.backend import oidc

        ctx = context or self.current_context
        if not ctx:
            return {}
        oidc_settings = self._oidc_settings()
        config_dict = {
            "display_name": ctx.config.display_name.get(),
            "identity_hash": ctx.identity.hash.hex(),
            "identity_public_key": ctx.identity.get_public_key().hex(),
            "lxmf_address_hash": ctx.local_lxmf_destination.hexhash,
            "telephone_address_hash": ctx.telephone_manager.telephone.destination.hexhash
            if ctx.telephone_manager.telephone
            else None,
            "is_transport_enabled": (
                self.reticulum.transport_enabled()
                if hasattr(self, "reticulum") and self.reticulum
                else False
            ),
            "auto_announce_enabled": ctx.config.auto_announce_enabled.get(),
            "auto_announce_interval_seconds": clamp_interval_floor(
                ctx.config.auto_announce_interval_seconds.get(),
            ),
            "limited_bandwidth_enabled": ctx.config.limited_bandwidth_enabled.get(),
            "last_announced_at": ctx.config.last_announced_at.get(),
            "theme": ctx.config.theme.get(),
            "map_coordinate_format": ctx.config.map_coordinate_format.get(),
            "theme_preset": ctx.config.theme_preset.get(),
            "accent_color": ctx.config.accent_color.get(),
            "custom_canvas_color": ctx.config.custom_canvas_color.get(),
            "custom_surface_color": ctx.config.custom_surface_color.get(),
            "language": ctx.config.language.get(),
            "auto_resend_failed_messages_when_announce_received": ctx.config.auto_resend_failed_messages_when_announce_received.get(),
            "allow_auto_resending_failed_messages_with_attachments": ctx.config.allow_auto_resending_failed_messages_with_attachments.get(),
            "auto_send_failed_messages_to_propagation_node": ctx.config.auto_send_failed_messages_to_propagation_node.get(),
            "delivery_helptips_enabled": ctx.config.delivery_helptips_enabled.get(),
            "show_suggested_community_interfaces": ctx.config.show_suggested_community_interfaces.get(),
            "lxmf_delivery_transfer_limit_in_bytes": ctx.config.lxmf_delivery_transfer_limit_in_bytes.get(),
            "lxmf_propagation_transfer_limit_in_bytes": ctx.config.lxmf_propagation_transfer_limit_in_bytes.get(),
            "lxmf_propagation_sync_limit_in_bytes": ctx.config.lxmf_propagation_sync_limit_in_bytes.get(),
            "lxmf_local_propagation_node_enabled": ctx.config.lxmf_local_propagation_node_enabled.get(),
            "lxmf_local_propagation_node_address_hash": getattr(
                ctx.message_router.propagation_destination, "hexhash", None
            ),
            "lxmf_preferred_propagation_node_destination_hash": ctx.config.lxmf_preferred_propagation_node_destination_hash.get(),
            "lxmf_preferred_propagation_node_auto_select": ctx.config.lxmf_preferred_propagation_node_auto_select.get(),
            "lxmf_preferred_propagation_node_auto_sync_interval_seconds": clamp_interval_floor(
                ctx.config.lxmf_preferred_propagation_node_auto_sync_interval_seconds.get(),
            ),
            "lxmf_preferred_propagation_node_last_synced_at": ctx.config.lxmf_preferred_propagation_node_last_synced_at.get(),
            "lxmf_user_icon_name": ctx.config.lxmf_user_icon_name.get(),
            "lxmf_user_icon_foreground_colour": ctx.config.lxmf_user_icon_foreground_colour.get(),
            "lxmf_user_icon_background_colour": ctx.config.lxmf_user_icon_background_colour.get(),
            "lxmf_inbound_stamp_cost": ctx.config.lxmf_inbound_stamp_cost.get(),
            "lxmf_propagation_node_stamp_cost": ctx.config.lxmf_propagation_node_stamp_cost.get(),
            "rns_identity_stamp_value": ctx.config.rns_identity_stamp_value.get(),
            "lxmf_propagation_sequential_validation": ctx.config.lxmf_propagation_sequential_validation.get(),
            "lxmf_propagation_static_peers_bypass_sequential": ctx.config.lxmf_propagation_static_peers_bypass_sequential.get(),
            "lxmf_propagation_max_inbound_syncs": ctx.config.lxmf_propagation_max_inbound_syncs.get(),
            "lxmf_flood_protection_enabled": ctx.config.lxmf_flood_protection_enabled.get(),
            "lxmf_flood_threshold_per_minute": ctx.config.lxmf_flood_threshold_per_minute.get(),
            "lxmf_flood_max_stamp_cost": ctx.config.lxmf_flood_max_stamp_cost.get(),
            "lxmf_flood_cooldown_seconds": ctx.config.lxmf_flood_cooldown_seconds.get(),
            "page_archiver_enabled": ctx.config.page_archiver_enabled.get(),
            "page_archiver_max_versions": ctx.config.page_archiver_max_versions.get(),
            "archives_max_storage_gb": ctx.config.archives_max_storage_gb.get(),
            "backup_max_count": ctx.config.backup_max_count.get(),
            "crawler_enabled": ctx.config.crawler_enabled.get(),
            "crawler_max_retries": ctx.config.crawler_max_retries.get(),
            "crawler_retry_delay_seconds": ctx.config.crawler_retry_delay_seconds.get(),
            "crawler_max_concurrent": ctx.config.crawler_max_concurrent.get(),
            "crawler_max_hops": ctx.config.crawler_max_hops.get(),
            "crawler_max_rtt_ms": ctx.config.crawler_max_rtt_ms.get(),
            "crawler_max_depth": ctx.config.crawler_max_depth.get(),
            "crawler_max_pages_per_node": ctx.config.crawler_max_pages_per_node.get(),
            "crawler_requests_per_day_per_node": ctx.config.crawler_requests_per_day_per_node.get(),
            "crawler_refresh_days": ctx.config.crawler_refresh_days.get(),
            "auth_enabled": self.auth_enabled,
            **{
                "oidc_enabled": oidc_settings.enabled,
                "oidc_ready": oidc.oidc_ready(oidc_settings),
                "oidc_env_managed": oidc_settings.env_managed,
                "oidc_issuer_url": oidc_settings.issuer,
                "oidc_client_id": oidc_settings.client_id,
                "oidc_display_name": oidc_settings.display_name,
                "oidc_scopes": oidc_settings.scopes,
                "oidc_client_secret_set": bool(oidc_settings.client_secret),
            },
            "privacy_mode_enabled": ctx.config.privacy_mode_enabled.get(),
            "multi_session_warning_enabled": ctx.config.multi_session_warning_enabled.get(),
            "voicemail_enabled": ctx.config.voicemail_enabled.get(),
            "voicemail_greeting": ctx.config.voicemail_greeting.get(),
            "voicemail_auto_answer_delay_seconds": ctx.config.voicemail_auto_answer_delay_seconds.get(),
            "voicemail_max_recording_seconds": ctx.config.voicemail_max_recording_seconds.get(),
            "voicemail_tts_speed": ctx.config.voicemail_tts_speed.get(),
            "voicemail_tts_pitch": ctx.config.voicemail_tts_pitch.get(),
            "voicemail_tts_voice": ctx.config.voicemail_tts_voice.get(),
            "voicemail_tts_word_gap": ctx.config.voicemail_tts_word_gap.get(),
            "custom_ringtone_enabled": ctx.config.custom_ringtone_enabled.get(),
            "ringtone_filename": ctx.config.ringtone_filename.get(),
            "ringtone_preferred_id": ctx.config.ringtone_preferred_id.get(),
            "ringtone_volume": ctx.config.ringtone_volume.get(),
            "notification_sound_enabled": ctx.config.notification_sound_enabled.get(),
            "notification_sound_preferred_id": ctx.config.notification_sound_preferred_id.get(),
            "notification_sound_volume": ctx.config.notification_sound_volume.get(),
            "map_offline_enabled": ctx.config.map_offline_enabled.get(),
            "map_mbtiles_dir": ctx.config.map_mbtiles_dir.get(),
            "map_tile_cache_enabled": ctx.config.map_tile_cache_enabled.get(),
            "map_default_lat": ctx.config.map_default_lat.get(),
            "map_default_lon": ctx.config.map_default_lon.get(),
            "map_default_zoom": ctx.config.map_default_zoom.get(),
            "map_tile_server_url": ctx.config.map_tile_server_url.get(),
            "map_nominatim_api_url": effective_geocoder_url(
                ctx.config.map_nominatim_api_url.get()
            ),
            "map_overlay_max_bytes": ctx.config.map_overlay_max_bytes.get(),
            "map_overlay_max_features": ctx.config.map_overlay_max_features.get(),
            "map_overlay_max_kmz_uncompressed_bytes": ctx.config.map_overlay_max_kmz_uncompressed_bytes.get(),
            "map_data_max_bytes": ctx.config.map_data_max_bytes.get(),
            "map_data_announce_enabled": ctx.config.map_data_announce_enabled.get(),
            "map_data_announce_interval": ctx.config.map_data_announce_interval.get(),
            "map_data_display_name": ctx.config.map_data_display_name.get(),
            "map_overlay_max_sources": ctx.config.map_overlay_max_sources.get(),
            "map_overlay_max_concurrent_jobs": ctx.config.map_overlay_max_concurrent_jobs.get(),
            "map_overlay_path_timeout_seconds": ctx.config.map_overlay_path_timeout_seconds.get(),
            "map_overlay_transfer_timeout_seconds": ctx.config.map_overlay_transfer_timeout_seconds.get(),
            "map_overlay_job_timeout_seconds": ctx.config.map_overlay_job_timeout_seconds.get(),
            "map_overlay_max_retries": ctx.config.map_overlay_max_retries.get(),
            "map_overlay_retry_delay_seconds": ctx.config.map_overlay_retry_delay_seconds.get(),
            "do_not_disturb_enabled": ctx.config.do_not_disturb_enabled.get(),
            "telephone_enabled": ctx.config.telephone_enabled.get(),
            "telephone_allow_calls_from_contacts_only": ctx.config.telephone_allow_calls_from_contacts_only.get(),
            "telephone_announce_enabled": ctx.config.telephone_announce_enabled.get(),
            "telephone_audio_profile_id": ctx.config.telephone_audio_profile_id.get(),
            "telephone_call_mode_id": ctx.config.telephone_call_mode_id.get(),
            "telephone_web_audio_enabled": ctx.config.telephone_web_audio_enabled.get(),
            "telephone_web_audio_allow_fallback": ctx.config.telephone_web_audio_allow_fallback.get(),
            "call_recording_enabled": ctx.config.call_recording_enabled.get(),
            "block_attachments_from_strangers": ctx.config.block_attachments_from_strangers.get(),
            "block_all_from_strangers": ctx.config.block_all_from_strangers.get(),
            "show_unknown_contact_banner": ctx.config.show_unknown_contact_banner.get(),
            "warn_on_stranger_links": ctx.config.warn_on_stranger_links.get(),
            "banished_effect_enabled": ctx.config.banished_effect_enabled.get(),
            "banished_text": ctx.config.banished_text.get(),
            "banished_color": ctx.config.banished_color.get(),
            "message_font_size": ctx.config.message_font_size.get(),
            "messages_sidebar_position": ctx.config.messages_sidebar_position.get(),
            "app_sidebar_layout": ctx.config.app_sidebar_layout.get(),
            "messages_multi_pane_enabled": ctx.config.messages_multi_pane_enabled.get(),
            "nomad_tabs_enabled": ctx.config.nomad_tabs_enabled.get(),
            "rrc_enabled": ctx.config.rrc_enabled.get(),
            "rrc_unread_badges_enabled": ctx.config.rrc_unread_badges_enabled.get(),
            "message_icon_size": ctx.config.message_icon_size.get(),
            "ui_transparency": ctx.config.ui_transparency.get(),
            "ui_glass_enabled": ctx.config.ui_glass_enabled.get(),
            "live_transport_mode": ctx.config.live_transport_mode.get(),
            "webtransport_sidecar_enabled": ctx.config.webtransport_sidecar_enabled.get(),
            "message_outbound_bubble_color": ctx.config.message_outbound_bubble_color.get(),
            "message_inbound_bubble_color": ctx.config.message_inbound_bubble_color.get(),
            "message_failed_bubble_color": ctx.config.message_failed_bubble_color.get(),
            "message_waiting_bubble_color": ctx.config.message_waiting_bubble_color.get(),
            "translation_enabled": ctx.config.translation_enabled.get(),
            "translation_default_source_lang": ctx.config.translation_default_source_lang.get(),
            "translation_default_target_lang": ctx.config.translation_default_target_lang.get(),
            "translation_models_url": ctx.config.translation_models_url.get(),
            "desktop_open_calls_in_separate_window": ctx.config.desktop_open_calls_in_separate_window.get(),
            "desktop_hardware_acceleration_enabled": ctx.config.desktop_hardware_acceleration_enabled.get(),
            "blackhole_integration_enabled": ctx.config.blackhole_integration_enabled.get(),
            "announce_store_lxmf_delivery": ctx.config.announce_store_lxmf_delivery.get(),
            "announce_store_lxst_telephony": ctx.config.announce_store_lxst_telephony.get(),
            "announce_store_nomadnetwork_node": ctx.config.announce_store_nomadnetwork_node.get(),
            "announce_store_lxmf_propagation": ctx.config.announce_store_lxmf_propagation.get(),
            "announce_store_map_data": ctx.config.announce_store_map_data.get(),
            "announce_max_stored_lxmf_delivery": ctx.config.announce_max_stored_lxmf_delivery.get(),
            "announce_max_stored_nomadnetwork_node": ctx.config.announce_max_stored_nomadnetwork_node.get(),
            "announce_max_stored_lxmf_propagation": ctx.config.announce_max_stored_lxmf_propagation.get(),
            "announce_max_stored_map_data": ctx.config.announce_max_stored_map_data.get(),
            "announce_fetch_limit_lxmf_delivery": ctx.config.announce_fetch_limit_lxmf_delivery.get(),
            "announce_fetch_limit_nomadnetwork_node": ctx.config.announce_fetch_limit_nomadnetwork_node.get(),
            "announce_fetch_limit_lxmf_propagation": ctx.config.announce_fetch_limit_lxmf_propagation.get(),
            "announce_fetch_limit_map_data": ctx.config.announce_fetch_limit_map_data.get(),
            "announce_search_max_fetch": ctx.config.announce_search_max_fetch.get(),
            "discovered_interfaces_max_return": ctx.config.discovered_interfaces_max_return.get(),
            "csp_extra_connect_src": ctx.config.csp_extra_connect_src.get(),
            "csp_extra_img_src": ctx.config.csp_extra_img_src.get(),
            "csp_extra_frame_src": ctx.config.csp_extra_frame_src.get(),
            "csp_extra_script_src": ctx.config.csp_extra_script_src.get(),
            "csp_extra_style_src": ctx.config.csp_extra_style_src.get(),
            "telephone_tone_generator_enabled": ctx.config.telephone_tone_generator_enabled.get(),
            "telephone_tone_generator_volume": ctx.config.telephone_tone_generator_volume.get(),
            "location_source": ctx.config.location_source.get(),
            "location_manual_lat": ctx.config.location_manual_lat.get(),
            "location_manual_lon": ctx.config.location_manual_lon.get(),
            "location_manual_alt": ctx.config.location_manual_alt.get(),
            "telemetry_enabled": ctx.config.telemetry_enabled.get(),
            "nomad_render_markdown_enabled": ctx.config.nomad_render_markdown_enabled.get(),
            "nomad_render_html_enabled": ctx.config.nomad_render_html_enabled.get(),
            "nomad_render_plaintext_enabled": ctx.config.nomad_render_plaintext_enabled.get(),
            "nomad_micron_wasm_enabled": ctx.config.nomad_micron_wasm_enabled.get(),
            "nomad_micron_default_engine": ctx.config.nomad_micron_default_engine.get()
            or "js",
            "nomad_default_page_path": ctx.config.nomad_default_page_path.get(),
            "nomad_image_loading_policy": ctx.config.nomad_image_loading_policy.get()
            or "manual",
            "local_message_auto_delete_enabled": ctx.config.local_message_auto_delete_enabled.get(),
            "local_message_auto_delete_value": ctx.config.local_message_auto_delete_value.get(),
            "local_message_auto_delete_unit": ctx.config.local_message_auto_delete_unit.get()
            or "days",
            "message_blocklist_enabled": ctx.config.message_blocklist_enabled.get(),
        }
        # Generic serialization: registered config fields not already in the
        # literal above are emitted with their stored values, so a new
        # setting can never be persisted but invisible to the client.
        # SERIALIZE_CONFIG_DENY keeps secrets out of the broadcast payload.
        cm = ctx.config
        for attr, field in vars(cm).items():
            if attr in config_dict or attr in SERIALIZE_CONFIG_DENY:
                continue
            if isinstance(field, (cm.StringConfig, cm.BoolConfig, cm.IntConfig)):
                config_dict[field.key] = field.get()
        return config_dict

    # try and get a name for the provided identity hash
    def get_name_for_identity_hash(self, identity_hash: str):
        id_norm = normalize_hex_identifier(identity_hash) if identity_hash else ""
        # 1. try recall identity and calculate lxmf destination hash
        identity = self.recall_identity(identity_hash)
        if identity is not None:
            # get lxmf.delivery destination hash
            lxmf_destination_hash = RNS.Destination.hash(
                identity,
                "lxmf",
                "delivery",
            ).hex()

            # use custom name if available
            custom_name = self.database.announces.get_custom_display_name(
                lxmf_destination_hash,
            )
            if custom_name is not None:
                return custom_name

            # use lxmf name if available
            lxmf_name = self.get_lxmf_conversation_name(
                lxmf_destination_hash,
                default_name=None,
            )
            if lxmf_name is not None:
                return lxmf_name

        # 2. if identity recall failed, or we couldn't find a name for the calculated hash
        # try to look up an lxmf.delivery announce with this identity_hash in the database
        lookup_hash = id_norm or identity_hash
        announces = self.database.announces.get_filtered_announces(
            aspect="lxmf.delivery",
            identity_hash=lookup_hash,
            limit=5,
        )
        if announces:
            for announce in announces:
                ann_id = announce.get("identity_hash") or ""
                if ann_id and normalize_hex_identifier(ann_id) == id_norm:
                    lxmf_destination_hash = announce["destination_hash"]

                    # check custom name for this hash
                    custom_name = self.database.announces.get_custom_display_name(
                        lxmf_destination_hash,
                    )
                    if custom_name is not None:
                        return custom_name

                    # check lxmf name from app_data
                    if announce["app_data"] is not None:
                        lxmf_name = parse_lxmf_display_name(
                            app_data_base64=announce["app_data"],
                            default_value=None,
                        )
                        if lxmf_name is not None:
                            return lxmf_name

        # couldn't find a name for this identity
        return None

    # recall identity from reticulum or database
    def get_lxmf_destination_hash_for_identity_hash(self, identity_hash: str):
        id_norm = normalize_hex_identifier(identity_hash) if identity_hash else ""
        identity = self.recall_identity(identity_hash)
        if identity is not None:
            try:
                return RNS.Destination.hash(identity, "lxmf", "delivery").hex()
            except Exception:
                pass

        if self.database is None:
            return None

        # fallback to announces
        lookup_hash = id_norm or identity_hash
        announces = self.database.announces.get_filtered_announces(
            aspect="lxmf.delivery",
            identity_hash=lookup_hash,
            limit=5,
        )
        if announces:
            for announce in announces:
                ann_id = announce.get("identity_hash") or ""
                if ann_id and normalize_hex_identifier(ann_id) == id_norm:
                    return announce["destination_hash"]
        return None

    def get_lxst_telephony_hash_for_identity_hash(self, identity_hash: str):
        id_norm = normalize_hex_identifier(identity_hash) if identity_hash else ""
        lookup_hash = id_norm or identity_hash

        if self.database is not None:
            announces = self.database.announces.get_filtered_announces(
                aspect="lxst.telephony",
                identity_hash=lookup_hash,
                limit=5,
            )
            if announces:
                for announce in announces:
                    ann_id = announce.get("identity_hash") or ""
                    if ann_id and normalize_hex_identifier(ann_id) == id_norm:
                        return announce.get("destination_hash")

        # Fallback: derive from identity if available (same identity, different aspect)
        identity = self.recall_identity(identity_hash)
        if identity is not None:
            try:
                return RNS.Destination.hash(identity, "lxst", "telephony").hex()
            except Exception:
                return None
        return None

    def recall_identity(self, hash_hex: str) -> RNS.Identity | None:
        try:
            if not hash_hex or not isinstance(hash_hex, str):
                return None

            stripped = hash_hex.strip()
            canonical = normalize_hex_identifier(stripped)

            # 1. try reticulum recall (works for both identity and destination hashes)
            hash_bytes = hex_identifier_to_bytes(stripped)
            if hash_bytes:
                identity = RNS.Identity.recall(hash_bytes)
                if identity:
                    return identity

            # 2. try database lookup
            # lookup by destination hash first
            announce = self.database.announces.get_announce_by_hash(stripped)
            if not announce and canonical:
                announce = self.database.announces.get_announce_by_hash(canonical)
            if announce:
                announce = dict(announce)

            if not announce:
                # lookup by identity hash
                search_term = canonical if len(canonical) >= 8 else stripped
                results = self.database.announces.get_filtered_announces(
                    search_term=search_term,
                )
                if results:
                    # find first one with a public key
                    for res in results:
                        res_dict = dict(res)
                        if res_dict.get("identity_public_key"):
                            announce = res_dict
                            break

            if announce and announce.get("identity_public_key"):
                public_key = base64.b64decode(announce["identity_public_key"])
                identity = self._identity_from_public_key_bytes(public_key)
                if identity is not None:
                    return identity

        except Exception as e:
            print(f"Error recalling identity for {hash_hex}: {type(e).__name__}: {e!r}")

        return None

    @staticmethod
    def _identity_from_public_key_bytes(public_key: bytes) -> RNS.Identity | None:
        """Load an RNS Identity from raw public-key bytes.

        Identity.load_public_key is documented as returning True/False, but
        current RNS releases return None on both success and failure. Treat
        a non-None identity.pub (and a computed hash) as success.
        """
        if not public_key:
            return None
        identity = RNS.Identity(create_keys=False)
        try:
            identity.load_public_key(public_key)
        except Exception:
            return None
        if getattr(identity, "pub", None) is None:
            return None
        if not getattr(identity, "hash", None):
            return None
        return identity

    # convert an lxmf message to a dictionary, for sending over websocket

    # convert database announce to a dictionary
    def _batch_convert_announces_to_api_dicts(
        self,
        results,
        aspect=None,
        include_hops=True,
    ):
        """Batch-convert announce rows using prefetched icons and custom names."""
        if not results:
            return []

        other_user_hashes = [r["destination_hash"] for r in results]
        user_icons = {}
        if other_user_hashes:
            db_icons = self.database.misc.get_user_icons(other_user_hashes)
            for icon in db_icons:
                user_icons[icon["destination_hash"]] = {
                    "icon_name": icon["icon_name"],
                    "foreground_colour": icon["foreground_colour"],
                    "background_colour": icon["background_colour"],
                }

        custom_names = {}
        lxmf_names_for_telephony = {}
        if other_user_hashes:
            db_custom_names = self.database.provider.fetchall(
                f"SELECT destination_hash, display_name FROM custom_destination_display_names WHERE destination_hash IN ({','.join(['?'] * len(other_user_hashes))})",  # nosec: BAN-B608
                other_user_hashes,
            )
            for row in db_custom_names:
                custom_names[row["destination_hash"]] = row["display_name"]

            if aspect == "lxst.telephony":
                identity_hashes = list(
                    {r["identity_hash"] for r in results if r.get("identity_hash")},
                )
                if identity_hashes:
                    lxmf_results = self.database.announces.provider.fetchall(
                        f"SELECT identity_hash, app_data FROM announces WHERE aspect = 'lxmf.delivery' AND identity_hash IN ({','.join(['?'] * len(identity_hashes))})",  # nosec: BAN-B608
                        identity_hashes,
                    )
                    for row in lxmf_results:
                        lxmf_names_for_telephony[row["identity_hash"]] = (
                            parse_lxmf_display_name(row["app_data"])
                        )

        all_announces = []
        for announce in results:
            if not isinstance(announce, dict):
                announce = dict(announce)

            display_name = None
            is_local = (
                self.current_context
                and announce["identity_hash"] == self.current_context.identity_hash
            )

            if announce["aspect"] == "lxmf.delivery":
                display_name = parse_lxmf_display_name(announce["app_data"])
            elif announce["aspect"] == "nomadnetwork.node":
                display_name = parse_nomadnetwork_node_display_name(
                    announce["app_data"],
                )
            elif announce["aspect"] == "lxst.telephony":
                display_name = parse_lxmf_display_name(announce["app_data"])
                if not display_name or display_name == "Anonymous Peer":
                    display_name = lxmf_names_for_telephony.get(
                        announce["identity_hash"],
                    )
            elif announce["aspect"] == "rrc.hub":
                display_name = rrc_protocol.display_name_from_hub_app_data(
                    announce.get("app_data"),
                )

            if not display_name or display_name == "Anonymous Peer":
                if is_local and self.current_context:
                    display_name = self.current_context.config.display_name.get()
                else:
                    display_name = (
                        self.get_name_for_identity_hash(announce["identity_hash"])
                        or "Anonymous Peer"
                    )

            hops = None
            if include_hops:
                hops = RNS.Transport.hops_to(
                    bytes.fromhex(announce["destination_hash"]),
                )

            created_at = str(announce["created_at"])
            if created_at and "+" not in created_at and "Z" not in created_at:
                created_at += "Z"
            updated_at = str(announce["updated_at"])
            if updated_at and "+" not in updated_at and "Z" not in updated_at:
                updated_at += "Z"

            all_announces.append(
                {
                    "id": announce["id"],
                    "destination_hash": announce["destination_hash"],
                    "aspect": announce["aspect"],
                    "identity_hash": announce["identity_hash"],
                    "identity_public_key": announce["identity_public_key"],
                    "app_data": announce["app_data"],
                    "hops": hops,
                    "rssi": announce["rssi"],
                    "snr": announce["snr"],
                    "quality": announce["quality"],
                    "created_at": created_at,
                    "updated_at": updated_at,
                    "display_name": display_name,
                    "custom_display_name": custom_names.get(
                        announce["destination_hash"],
                    ),
                    "lxmf_user_icon": user_icons.get(announce["destination_hash"]),
                    "contact_image": announce.get("contact_image"),
                },
            )
        return all_announces

    def convert_db_announce_to_dict(self, announce):
        # convert to dict if it's a sqlite3.Row
        if not isinstance(announce, dict):
            announce = dict(announce)

        # parse display name from announce
        display_name = None
        if announce["aspect"] == "lxmf.delivery":
            display_name = parse_lxmf_display_name(announce["app_data"])
        elif announce["aspect"] == "nomadnetwork.node":
            display_name = parse_nomadnetwork_node_display_name(
                announce["app_data"],
            )
        elif announce["aspect"] == "lxst.telephony":
            display_name = parse_lxmf_display_name(announce["app_data"])
        elif announce["aspect"] == "rrc.hub":
            display_name = rrc_protocol.display_name_from_hub_app_data(
                announce.get("app_data"),
            )

        # Try to find associated LXMF destination hash if this is a telephony announce
        lxmf_destination_hash = None
        if announce["aspect"] == "lxst.telephony" and announce.get("identity_hash"):
            # 1. Check if we already have an LXMF announce for this identity
            lxmf_announces = self.database.announces.get_filtered_announces(
                aspect="lxmf.delivery",
                search_term=announce["identity_hash"],
            )
            if lxmf_announces:
                for lxmf_a in lxmf_announces:
                    if lxmf_a["identity_hash"] == announce["identity_hash"]:
                        lxmf_destination_hash = lxmf_a["destination_hash"]
                        # Also update display name if telephony one was empty
                        if not display_name or display_name == "Anonymous Peer":
                            display_name = parse_lxmf_display_name(
                                lxmf_a["app_data"],
                            )
                        break

            # 2. If not found in announces, try to recall identity and calculate LXMF hash
            if not lxmf_destination_hash:
                try:
                    identity_hash_bytes = bytes.fromhex(announce["identity_hash"])
                    identity = RNS.Identity.recall(identity_hash_bytes)
                    if not identity and announce.get("identity_public_key"):
                        # Try to load from public key if recall failed
                        public_key = base64.b64decode(announce["identity_public_key"])
                        identity = self._identity_from_public_key_bytes(public_key)

                    if identity:
                        try:
                            lxmf_destination_hash = RNS.Destination.hash(
                                identity,
                                "lxmf",
                                "delivery",
                            ).hex()
                        except Exception:
                            pass
                except Exception:
                    pass

        if not display_name or display_name == "Anonymous Peer":
            is_local = (
                self.current_context
                and announce.get("identity_hash") == self.current_context.identity_hash
            )
            if is_local and self.current_context:
                display_name = self.current_context.config.display_name.get()
            elif announce.get("identity_hash"):
                display_name = (
                    self.get_name_for_identity_hash(announce["identity_hash"])
                    or "Anonymous Peer"
                )
            else:
                display_name = "Anonymous Peer"

        # find lxmf user icon from database
        lxmf_user_icon = None
        # Try multiple potential hashes for the icon
        icon_hashes_to_check = []
        if lxmf_destination_hash:
            icon_hashes_to_check.append(lxmf_destination_hash)
        icon_hashes_to_check.append(announce["destination_hash"])

        # ensure we don't return the user's own icon for peers
        local_hash = None
        if self.current_context and self.current_context.local_lxmf_destination:
            local_hash = self.current_context.local_lxmf_destination.hexhash

        db_lxmf_user_icon = None
        for icon_hash in icon_hashes_to_check:
            # skip if this is the user's own hash - don't return user's icon for peers
            if local_hash and icon_hash == local_hash:
                continue
            db_lxmf_user_icon = self.database.misc.get_user_icon(icon_hash)
            if db_lxmf_user_icon:
                break

        if db_lxmf_user_icon:
            lxmf_user_icon = {
                "icon_name": db_lxmf_user_icon["icon_name"],
                "foreground_colour": db_lxmf_user_icon["foreground_colour"],
                "background_colour": db_lxmf_user_icon["background_colour"],
            }

        # get current hops away
        hops = RNS.Transport.hops_to(bytes.fromhex(announce["destination_hash"]))

        # ensure created_at and updated_at have Z suffix for UTC if they don't have a timezone
        created_at = str(announce["created_at"])
        if created_at and "+" not in created_at and "Z" not in created_at:
            created_at += "Z"

        updated_at = str(announce["updated_at"])
        if updated_at and "+" not in updated_at and "Z" not in updated_at:
            updated_at += "Z"

        return {
            "id": announce["id"],
            "destination_hash": announce["destination_hash"],
            "aspect": announce["aspect"],
            "identity_hash": announce["identity_hash"],
            "identity_public_key": announce["identity_public_key"],
            "app_data": announce["app_data"],
            "hops": hops,
            "rssi": announce["rssi"],
            "snr": announce["snr"],
            "quality": announce["quality"],
            "display_name": display_name,
            "lxmf_destination_hash": lxmf_destination_hash,
            "custom_display_name": self.get_custom_destination_display_name(
                announce["destination_hash"],
            ),
            "lxmf_user_icon": lxmf_user_icon,
            "created_at": created_at,
            "updated_at": updated_at,
        }

    def build_pending_announce_dict(
        self,
        aspect,
        destination_hash,
        announced_identity,
        app_data,
        announce_packet_hash,
    ):
        """Slim announce payload for background-ingested peers.

        Matches convert_db_announce_to_dict's output for strangers without
        any SQLite lookups: unknown peers have no contact, custom name, or
        icon by definition, so those fields are always empty here.
        """
        from meshchatx.src.backend.announce_manager import (
            MAX_ANNOUNCE_APP_DATA_BYTES,
        )

        dh_hex = (
            destination_hash.hex()
            if isinstance(destination_hash, (bytes, bytearray, memoryview))
            else destination_hash
        )
        identity_hash = None
        identity_public_key = None
        if announced_identity is not None and getattr(
            announced_identity,
            "hash",
            None,
        ):
            identity_hash = announced_identity.hash.hex()
            try:
                identity_public_key = base64.b64encode(
                    announced_identity.get_public_key(),
                ).decode("utf-8")
            except Exception:
                identity_public_key = None

        app_data_b64 = None
        if (
            app_data is not None
            and isinstance(
                app_data,
                (bytes, bytearray, memoryview),
            )
            and len(app_data) <= MAX_ANNOUNCE_APP_DATA_BYTES
        ):
            app_data_b64 = base64.b64encode(bytes(app_data)).decode("utf-8")

        display_name = None
        if aspect in ("lxmf.delivery", "lxst.telephony"):
            display_name = parse_lxmf_display_name(app_data_b64)
        elif aspect == "nomadnetwork.node":
            display_name = parse_nomadnetwork_node_display_name(app_data_b64)
        elif aspect == "rrc.hub":
            display_name = rrc_protocol.display_name_from_hub_app_data(app_data_b64)

        rssi = snr = quality = None
        if announce_packet_hash and getattr(self, "reticulum", None):
            with contextlib.suppress(Exception):
                rssi = self.reticulum.get_packet_rssi(announce_packet_hash)
                snr = self.reticulum.get_packet_snr(announce_packet_hash)
                quality = self.reticulum.get_packet_q(announce_packet_hash)

        hops = None
        try:
            hops = RNS.Transport.hops_to(bytes.fromhex(dh_hex))
        except Exception:
            pass

        now = datetime.now(UTC).isoformat()
        return {
            "id": None,
            "destination_hash": dh_hex,
            "aspect": aspect,
            "identity_hash": identity_hash,
            "identity_public_key": identity_public_key,
            "app_data": app_data_b64,
            "hops": hops,
            "rssi": rssi,
            "snr": snr,
            "quality": quality,
            "display_name": display_name,
            "lxmf_destination_hash": None,
            "custom_display_name": None,
            "lxmf_user_icon": None,
            "created_at": now,
            "updated_at": now,
        }

    def _broadcast_announce_event(self, announce_dict):
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "announce",
                    "announce": announce_dict,
                },
            ),
        )

    # convert database lxmf message to a dictionary
    # updates the lxmf user icon for the provided destination hash
    def update_lxmf_user_icon(
        self,
        destination_hash: str,
        icon_name: str,
        foreground_colour: str,
        background_colour: str,
        context=None,
    ):
        ctx = context or self.current_context
        if not ctx:
            return

        # ensure we're not storing the user's own icon with a peer's hash
        # only store icons for remote peers, not for the local user
        if (
            ctx.local_lxmf_destination
            and destination_hash == ctx.local_lxmf_destination.hexhash
        ):
            print(f"skipping icon update for local user's own hash: {destination_hash}")
            return

        # log
        print(
            f"updating lxmf user icon for {destination_hash} to icon_name={icon_name}, foreground_colour={foreground_colour}, background_colour={background_colour}",
        )

        ctx.database.misc.update_lxmf_user_icon(
            destination_hash,
            icon_name,
            foreground_colour,
            background_colour,
        )

    def _related_hashes_for_contact_lookup(self, source_hash: str, context=None):
        """Collect identity/LXMF/LXST hashes that may identify the same peer."""
        ctx = context or self.current_context
        cache = getattr(ctx, "_related_hash_cache", None) if ctx is not None else None
        if cache is None and ctx is not None:
            cache = {}
            ctx._related_hash_cache = cache
        if isinstance(cache, dict):
            entry = cache.get(source_hash)
            if entry is not None and entry[0] > time.time():
                return list(entry[1])
        related = []
        seen = set()

        def add(value):
            if not value or not isinstance(value, str):
                return
            normalized = normalize_hex_identifier(value)
            if not normalized or normalized in seen:
                return
            seen.add(normalized)
            related.append(normalized)

        add(source_hash)
        if not ctx or not ctx.database:
            return related

        try:
            announce = ctx.database.announces.get_announce_by_hash(source_hash)
            if announce:
                add(announce.get("identity_hash"))
                add(announce.get("destination_hash"))
                identity_hash = announce.get("identity_hash")
                if identity_hash:
                    for other in ctx.database.announces.get_announces_by_identity_hash(
                        identity_hash,
                    ):
                        add(other.get("destination_hash"))
                        add(other.get("identity_hash"))
            else:
                for other in ctx.database.announces.get_announces_by_identity_hash(
                    source_hash,
                ):
                    add(other.get("destination_hash"))
                    add(other.get("identity_hash"))
        except Exception:
            pass

        try:
            lxmf_hash = self.get_lxmf_destination_hash_for_identity_hash(source_hash)
            add(lxmf_hash)
        except Exception:
            pass

        try:
            lxst_hash = self.get_lxst_telephony_hash_for_identity_hash(source_hash)
            add(lxst_hash)
        except Exception:
            pass

        if isinstance(cache, dict):
            if len(cache) >= _RELATED_HASH_CACHE_MAX:
                cache.clear()
            cache[source_hash] = (
                time.time() + _RELATED_HASH_CACHE_TTL_S,
                list(related),
            )
        return related

    def _resolve_contact_for_hash(self, source_hash: str, context=None):
        """Resolve a contact for an identity or destination hash.

        Contacts are often saved with an LXMF destination hash as
        remote_identity_hash (from chat UI). Incoming calls provide the
        caller's identity hash. Bridge those forms via announces and derived
        destination hashes so contacts-only call policy works.
        """
        ctx = context or self.current_context
        if not ctx or not ctx.database or not source_hash:
            return None
        try:
            related = self._related_hashes_for_contact_lookup(source_hash, context=ctx)
            return ctx.database.contacts.get_contact_by_identity_hash(
                source_hash,
                related_hashes=related,
            )
        except Exception:
            return None

    def _collect_blocked_identity_hashes(self, context=None) -> list:
        """Identity-hash bytes for LXST set_blocked from the block list."""
        ctx = context or self.current_context
        out = []
        seen = set()
        if not ctx or not ctx.database:
            return out
        try:
            blocked = ctx.database.misc.get_blocked_destinations()
        except Exception:
            return out

        for row in blocked or []:
            dest_hex = row.get("destination_hash") if isinstance(row, dict) else None
            if not dest_hex:
                continue
            candidates = [dest_hex]
            try:
                announce = ctx.database.announces.get_announce_by_hash(dest_hex)
                if announce and announce.get("identity_hash"):
                    candidates.append(announce["identity_hash"])
            except Exception:
                pass
            for candidate in candidates:
                try:
                    raw = bytes.fromhex(str(candidate))
                except Exception:
                    continue
                if len(raw) != RNS.Reticulum.TRUNCATED_HASHLENGTH // 8:
                    continue
                if raw in seen:
                    continue
                seen.add(raw)
                out.append(raw)
        return out

    def sync_telephone_call_policy(self, context=None):
        """Push contacts-only / DND / block policy into LXST Telephone.set_allowed.

        This rejects unauthorized callers before RINGING instead of relying only
        on a delayed hangup after the ringing callback.
        """
        ctx = context or self.current_context
        if not ctx or not getattr(ctx, "telephone_manager", None):
            return

        def allowed(identity_hash: bytes, policy_ctx=ctx) -> bool:
            if not isinstance(identity_hash, (bytes, bytearray)):
                return False
            caller_hex = bytes(identity_hash).hex()
            try:
                if policy_ctx.config.do_not_disturb_enabled.get():
                    return False
                if self.is_destination_blocked(caller_hex, context=policy_ctx):
                    return False
                if (
                    policy_ctx.config.telephone_allow_calls_from_contacts_only.get()
                    or policy_ctx.config.block_all_from_strangers.get()
                ) and not self._is_contact(caller_hex, context=policy_ctx):
                    return False
                return True
            except Exception as e:
                print(f"sync_telephone_call_policy allowed() error: {e}")
                return False

        try:
            ctx.telephone_manager.set_call_policy(
                allowed_fn=allowed,
                blocked_identity_hashes=self._collect_blocked_identity_hashes(
                    context=ctx,
                ),
            )
        except Exception as e:
            print(f"sync_telephone_call_policy failed: {e}")

    def _is_contact(self, source_hash: str, context=None) -> bool:
        return self._resolve_contact_for_hash(source_hash, context=context) is not None

    def _encode_pcm_wav_to_ogg_opus(self, wav_bytes: bytes) -> bytes | None:
        """Encode a WAV/PCM payload into an OGG/Opus byte string.

        Thin compatibility wrapper around
        meshchatx.src.backend.audio_codec.encode_audio_bytes_to_ogg_opus
        kept for the existing test surface.
        """
        try:
            from meshchatx.src.backend import audio_codec

            return audio_codec.encode_audio_bytes_to_ogg_opus(wav_bytes)
        except Exception as e:
            print(f"PCM->OGG/Opus encoding via LXST failed: {e}")
            return None

    def _convert_webm_opus_to_ogg(self, audio_bytes: bytes) -> bytes:
        """Convert browser-recorded audio into LXMF-compatible OGG/Opus.

        Routes everything through
        meshchatx.src.backend.audio_codec, which decodes the input
        with miniaudio (WAV/MP3/FLAC/OGG-Vorbis) or LXST (OGG/Opus) and
        re-encodes it with LXST's voice-friendly Opus profile. If decoding
        fails the original bytes are returned unchanged so the caller can
        still try to send the message.
        """
        if audio_bytes[:4] == b"OggS":
            return audio_bytes
        try:
            from meshchatx.src.backend import audio_codec

            encoded = audio_codec.encode_audio_bytes_to_ogg_opus(audio_bytes)
        except Exception as e:
            print(f"audio conversion failed: {e}")
            return audio_bytes
        if encoded is None:
            return audio_bytes
        return encoded

    def incoming_call_is_policy_filtered(self, caller_hex, context=None) -> bool:
        """True when an inbound ring must not surface in the local UI.

        Covers DND, banishment, contacts-only, and block-strangers. Missing
        caller identity is treated as filtered when a contact gate is on.
        Unexpected errors fail closed.
        """
        ctx = context or self.current_context
        if not ctx or not getattr(ctx, "config", None):
            return True
        try:
            if ctx.config.do_not_disturb_enabled.get():
                return True
            if caller_hex and self.is_destination_blocked(caller_hex, context=ctx):
                return True
            if (
                ctx.config.telephone_allow_calls_from_contacts_only.get()
                or ctx.config.block_all_from_strangers.get()
            ) and (not caller_hex or not self._is_contact(caller_hex, context=ctx)):
                return True
            return False
        except Exception as e:
            print(f"incoming_call_is_policy_filtered: {e}")
            return True

    def is_destination_blocked(
        self,
        destination_hash: str,
        context=None,
        fail_closed: bool = True,
    ) -> bool:
        """Return whether destination_hash is in the block list.

        Accepts either a destination hash or an identity hash. A block on the
        identity matches every known destination of that identity, and a block
        on any destination matches the identity. Unexpected database errors
        fail closed by default so inbound LXMF and LXST do not treat a broken
        ACL as open. Callers whose error path must never produce a false
        rejection (e.g. the pre-transfer resource policy) pass fail_closed=False.
        """
        ctx = context or self.current_context
        if not ctx or not ctx.database:
            return False
        try:
            related = self._related_hashes_for_contact_lookup(
                destination_hash,
                context=ctx,
            )
            if destination_hash and destination_hash not in related:
                related = [destination_hash, *related]
            for peer_hash in related:
                if ctx.database.misc.is_destination_blocked(peer_hash):
                    return True
            return False
        except Exception:
            return fail_closed

    def _lxmf_reticulum_enforce_block(
        self,
        destination_hash: str,
        context=None,
    ) -> None:
        """Apply Reticulum blackhole or drop_path after a peer was added to the block list."""
        ctx = context or self.current_context
        try:
            if not hasattr(self, "reticulum") or not self.reticulum:
                return
            db = getattr(ctx, "database", None) if ctx is not None else None
            if db is None:
                db = self.database
            identity_hash = None
            if db is not None:
                announce = db.announces.get_announce_by_hash(destination_hash)
                if announce and announce.get("identity_hash"):
                    identity_hash = announce["identity_hash"]
                else:
                    by_ident = db.announces.get_announces_by_identity_hash(
                        destination_hash,
                    )
                    try:
                        by_ident = list(by_ident or [])
                    except TypeError:
                        by_ident = []
                    if by_ident:
                        identity_hash = destination_hash
            target_hash = identity_hash or destination_hash
            dest_bytes = bytes.fromhex(target_hash)
            use_blackhole = True
            cfg = getattr(ctx, "config", None) if ctx is not None else None
            if cfg is None:
                cfg = self.config
            if cfg is not None:
                try:
                    use_blackhole = bool(cfg.blackhole_integration_enabled.get())
                except Exception:
                    use_blackhole = True
            if use_blackhole and hasattr(
                getattr(self, "reticulum", None), "blackhole_identity"
            ):
                reason = (
                    f"Blocked in MeshChatX (from {destination_hash})"
                    if identity_hash
                    else "Blocked in MeshChatX"
                )
                self.reticulum.blackhole_identity(dest_bytes, reason=reason)
            else:
                self.reticulum.drop_path(dest_bytes)
        except Exception as e:
            print(f"_lxmf_reticulum_enforce_block: failed: {e}")

    def _delete_contact_and_stamp_ticket(
        self,
        destination_hash: str,
        context=None,
    ) -> None:
        """Remove contact and stamp/ticket state for a blocked destination."""
        ctx = context or self.current_context
        if not ctx or not ctx.database:
            return
        try:
            contact = self._resolve_contact_for_hash(destination_hash, context=ctx)
            if contact and contact.get("id"):
                ctx.database.contacts.delete_contact(contact["id"])
        except Exception as e:
            print(f"_delete_contact_and_stamp_ticket: contact delete failed: {e}")

        try:
            # Remove stamp costs and tickets from LXMRouter
            if ctx.message_router:
                dest_bytes = bytes.fromhex(destination_hash)
                # Remove outbound stamp cost
                if hasattr(ctx.message_router, "outbound_stamp_costs"):
                    ctx.message_router.outbound_stamp_costs.pop(dest_bytes, None)
                # Remove tickets
                if hasattr(ctx.message_router, "available_tickets"):
                    ctx.message_router.available_tickets["outbound"].pop(
                        dest_bytes,
                        None,
                    )
                    ctx.message_router.available_tickets["inbound"].pop(
                        dest_bytes,
                        None,
                    )
                    ctx.message_router.available_tickets["last_deliveries"].pop(
                        dest_bytes,
                        None,
                    )
                # Persist changes
                if hasattr(ctx.message_router, "save_outbound_stamp_costs"):
                    ctx.message_router.save_outbound_stamp_costs()
                if hasattr(ctx.message_router, "save_available_tickets"):
                    ctx.message_router.save_available_tickets()
        except Exception as e:
            print(f"_delete_contact_and_stamp_ticket: stamp/ticket cleanup failed: {e}")

    def _peer_hashes_for_banishment(self, destination_hash: str, context=None) -> list:
        """Identity and destination hashes that must be blocked or unblocked together."""
        destination_hash = normalize_hex_identifier(destination_hash)
        related = self._related_hashes_for_contact_lookup(
            destination_hash,
            context=context,
        )
        hashes = []
        seen = set()
        for peer_hash in (destination_hash, *related):
            if not peer_hash or peer_hash in seen:
                continue
            if len(peer_hash) != 32:
                continue
            seen.add(peer_hash)
            hashes.append(peer_hash)
        return hashes

    def banish_lxmf_peer(self, destination_hash: str, context=None) -> None:
        """Banish a peer by identity: persist every known dest, blackhole, wipe history."""
        ctx = context or self.current_context
        if not ctx or not ctx.database:
            return
        destination_hash = normalize_hex_identifier(destination_hash)
        if not destination_hash or len(destination_hash) != 32:
            return
        hashes = self._peer_hashes_for_banishment(destination_hash, context=ctx)
        try:
            for peer_hash in hashes:
                ctx.database.misc.add_blocked_destination(peer_hash)
                self._delete_contact_and_stamp_ticket(peer_hash, context=ctx)
        except Exception as e:
            print(f"banish_lxmf_peer: failed: {e}")
            return
        if ctx.announce_manager:
            ctx.announce_manager.invalidate_peer_sets()
        self._lxmf_reticulum_enforce_block(destination_hash, context=ctx)
        handler = getattr(ctx, "message_handler", None)
        local_dest = getattr(ctx, "local_lxmf_destination", None)
        if handler is not None and local_dest is not None:
            try:
                local_hash = local_dest.hash.hex()
                for peer_hash in hashes:
                    handler.delete_conversation(local_hash, peer_hash)
            except Exception as e:
                print(f"banish_lxmf_peer: conversation delete failed: {e}")
        AsyncUtils.run_async(self._broadcast_blocked_destinations())
        self.sync_telephone_call_policy(context=ctx)

    def lift_lxmf_peer_banishment(self, destination_hash: str, context=None) -> None:
        """Lift banishment for an identity and every known destination hash."""
        ctx = context or self.current_context
        if not ctx or not ctx.database:
            return
        destination_hash = normalize_hex_identifier(destination_hash)
        if not destination_hash or len(destination_hash) != 32:
            return
        hashes = self._peer_hashes_for_banishment(destination_hash, context=ctx)
        for peer_hash in hashes:
            try:
                ctx.database.misc.delete_blocked_destination(peer_hash)
            except Exception as e:
                print(f"lift_lxmf_peer_banishment: delete {peer_hash} failed: {e}")
        if ctx.announce_manager:
            ctx.announce_manager.invalidate_peer_sets()
        try:
            if (
                hasattr(self, "reticulum")
                and self.reticulum
                and hasattr(getattr(self, "reticulum", None), "unblackhole_identity")
            ):
                seen = set()
                for peer_hash in hashes:
                    raw = hex_identifier_to_bytes(peer_hash)
                    if not raw or raw in seen:
                        continue
                    seen.add(raw)
                    try:
                        self.reticulum.unblackhole_identity(raw)
                    except Exception:
                        pass
        except Exception as e:
            print(f"Failed to unblackhole identity in Reticulum: {e}")
        AsyncUtils.run_async(self._broadcast_blocked_destinations())
        self.sync_telephone_call_policy(context=ctx)

    def check_spam_keywords(self, title: str, content: str, context=None) -> bool:
        """Return whether title/content match configured spam keywords."""
        ctx = context or self.current_context
        if not ctx or not ctx.database:
            return False
        try:
            return ctx.database.misc.check_spam_keywords(title, content)
        except Exception:
            return False

    def _config_change_announce_state(self):
        lock = getattr(self, "_config_change_announce_lock", None)
        if lock is None:
            # Tests often instantiate with __new__ rather than the full app
            # constructor; keep the helper safe on those partial objects.
            lock = threading.RLock()
            self._config_change_announce_lock = lock
            self._config_change_announce_last = {}
            self._config_change_announce_pending = {}
            self._config_change_announce_timers = {}
        return (
            lock,
            self._config_change_announce_last,
            self._config_change_announce_pending,
            self._config_change_announce_timers,
        )

    def _emit_lxmf_delivery_config_announce(self, ctx) -> None:
        if not ctx or not getattr(ctx, "running", True):
            return
        if not getattr(ctx, "message_router", None):
            return
        destination = getattr(ctx, "local_lxmf_destination", None)
        if destination is None:
            return
        destination.display_name = ctx.config.display_name.get()
        ctx.message_router.announce(destination_hash=destination.hash)

    def _emit_propagation_config_announce(self, ctx) -> None:
        if not ctx or not getattr(ctx, "running", True):
            return
        if not getattr(ctx, "message_router", None):
            return
        if ctx.config.lxmf_local_propagation_node_enabled.get():
            ctx.message_router.announce_propagation_node()

    def _flush_config_change_announce(self, key) -> None:
        lock, last, pending, timers = self._config_change_announce_state()
        with lock:
            emit = pending.pop(key, None)
            timers.pop(key, None)
            if emit is None:
                return
            last[key] = time.monotonic()
        with contextlib.suppress(Exception):
            emit()

    def _queue_config_change_announce(self, ctx, kind: str) -> None:
        """Emit or trailing-edge debounce a config-change announce.

        Stamp-cost saves are legitimate one-offs, but a settings form can save
        several controls in quick succession. The first announce goes out
        immediately; repeats inside the floor collapse into one trailing
        announce that reads the then-current router/config state instead of
        dropping the final value. A recent full app announce also counts as
        the leading edge because it already put the same destination on air.
        """
        if not ctx:
            return
        if kind == "propagation":
            emit = lambda: self._emit_propagation_config_announce(ctx)  # noqa: E731
        else:
            emit = lambda: self._emit_lxmf_delivery_config_announce(ctx)  # noqa: E731

        identity_key = str(getattr(ctx, "identity_hash", None) or "current")
        key = (identity_key, kind)
        now = time.monotonic()
        floor = float(ANNOUNCE_SEND_MIN_INTERVAL_SECONDS)
        lock, last, pending, timers = self._config_change_announce_state()

        with lock:
            last_at = last.get(key, float("-inf"))
            try:
                full_last = ctx.config.last_announced_at.get()
                if full_last is not None:
                    full_age = time.time() - float(full_last)
                    if 0 <= full_age < floor:
                        last_at = max(last_at, now - full_age)
            except (TypeError, ValueError):
                pass

            elapsed = now - last_at
            if elapsed >= floor:
                last[key] = now
                send_now = True
            else:
                pending[key] = emit
                send_now = False
                if key not in timers:
                    delay = max(0.1, floor - elapsed)
                    timer = threading.Timer(
                        delay,
                        self._flush_config_change_announce,
                        args=(key,),
                    )
                    timer.daemon = True
                    timers[key] = timer
                    timer.start()

        if send_now:
            with contextlib.suppress(Exception):
                emit()

    def _apply_lxmf_flood_stamp_cost(self, cost: int, context=None) -> None:
        """Apply the given inbound stamp cost for flood protection and re-announce."""
        ctx = context or self.current_context
        if not ctx or not ctx.message_router or not ctx.local_lxmf_destination:
            return
        cost = max(0, min(254, cost))
        if cost < 1:
            cost = 0
        ctx.config.lxmf_inbound_stamp_cost.set(cost)
        ctx.message_router.set_inbound_stamp_cost(
            ctx.local_lxmf_destination.hash,
            cost,
        )
        if cost > 0:
            ctx.message_router.enforce_stamps()
        elif hasattr(ctx.message_router, "ignore_stamps"):
            ctx.message_router.ignore_stamps()
        self._queue_config_change_announce(ctx, "lxmf_delivery")

    def _lxmf_flood_state_owner(self, ctx):
        """Object holding flood-protection state for ctx.

        Real IdentityContext objects carry their own copy so an identity
        hotswap or reload cannot inherit another identity's flood
        bookkeeping. Test doubles and legacy contexts without a real
        timestamp list share the application-level fields; the isinstance
        check keeps MagicMock contexts (which auto-vivify any attribute)
        on the app-level path.
        """
        if ctx is not None and isinstance(
            getattr(ctx, "_lxmf_incoming_timestamps", None),
            list,
        ):
            return ctx
        return self

    _LXMF_REDELIVERY_DEDUP_TTL = 3600.0
    _LXMF_REDELIVERY_DEDUP_MAX = 8192

    def _lxmf_delivery_already_seen(self, ctx, hash_hex: str) -> bool:
        """Record an inbound LXMF message hash; True on redelivery.

        LXMF can deliver the same message more than once (allow_duplicate
        retries, multi-path arrival). The DB upsert is idempotent, but
        forwarding and client broadcasts must not repeat, so callers gate
        those on this check. State lives on the same per-context owner as
        the flood timestamps and shares its lock.
        """
        if not hash_hex:
            return False
        owner = self._lxmf_flood_state_owner(ctx)
        now = time.time()
        with self._lxmf_flood_lock:
            seen = getattr(owner, "_lxmf_delivery_seen", None)
            if not isinstance(seen, dict):
                seen = {}
                owner._lxmf_delivery_seen = seen
            if hash_hex in seen:
                seen[hash_hex] = now
                return True
            if len(seen) >= self._LXMF_REDELIVERY_DEDUP_MAX:
                cutoff = now - self._LXMF_REDELIVERY_DEDUP_TTL
                for key in [k for k, ts in seen.items() if ts < cutoff]:
                    del seen[key]
                # Still full of fresh entries: evict the oldest quarter.
                # dict preserves insertion order, so the head is oldest.
                if len(seen) >= self._LXMF_REDELIVERY_DEDUP_MAX:
                    for key in list(seen)[: self._LXMF_REDELIVERY_DEDUP_MAX // 4]:
                        del seen[key]
            seen[hash_hex] = now
            return False

    def _check_lxmf_flood_protection(self, context=None) -> None:
        """Check incoming LXMF message rate and auto-adjust stamp cost if flooding."""
        ctx = context or self.current_context
        if not ctx or not ctx.config:
            return
        if not ctx.config.lxmf_flood_protection_enabled.get():
            return
        # Do not interfere when block strangers is active (it uses max stamp)
        if ctx.config.block_all_from_strangers.get():
            return

        owner = self._lxmf_flood_state_owner(ctx)
        with self._lxmf_flood_lock:
            now = time.time()
            owner._lxmf_incoming_timestamps = prune_lxmf_incoming_timestamps(
                owner._lxmf_incoming_timestamps,
                now=now,
            )
            msgs_per_minute = len(
                [t for t in owner._lxmf_incoming_timestamps if now - t <= 60.0],
            )

            threshold = ctx.config.lxmf_flood_threshold_per_minute.get()
            max_cost = ctx.config.lxmf_flood_max_stamp_cost.get()
            current_cost = ctx.config.lxmf_inbound_stamp_cost.get()
            current_cost = max(current_cost, 0)

            # Determine base cost (the normal non-flood cost)
            if owner._flood_protection_current_cost is not None:
                base_cost = owner._flood_protection_current_cost
            else:
                base_cost = current_cost

            if msgs_per_minute > threshold:
                # Flood detected: bump stamp cost
                new_cost = min(current_cost + 2, max_cost)
                if new_cost != current_cost:
                    print(
                        f"LXMF flood detected: {msgs_per_minute} msg/min "
                        f"(threshold {threshold}). Raising stamp cost from "
                        f"{current_cost} to {new_cost}.",
                    )
                    if owner._flood_protection_current_cost is None:
                        owner._flood_protection_current_cost = base_cost
                    owner._flood_protection_last_bump_time = now
                    self._apply_lxmf_flood_stamp_cost(new_cost, context=ctx)
            elif current_cost > base_cost:
                cooldown = ctx.config.lxmf_flood_cooldown_seconds.get()
                if now - owner._flood_protection_last_bump_time > cooldown:
                    # Step down by 1 toward base cost
                    new_cost = max(current_cost - 1, base_cost)
                    if new_cost != current_cost:
                        print(
                            f"LXMF flood subsided: {msgs_per_minute} msg/min. "
                            f"Lowering stamp cost from {current_cost} to {new_cost}.",
                        )
                        self._apply_lxmf_flood_stamp_cost(new_cost, context=ctx)
                    if new_cost == base_cost:
                        owner._flood_protection_current_cost = None
                        owner._flood_protection_last_bump_time = 0

    async def lxmf_flood_protection_cooldown_loop(self, session_id, context=None):
        """Background loop to step down flood protection stamp cost during quiet periods."""
        ctx = context or self.current_context
        if not ctx:
            return
        await asyncio.sleep(60)
        while self.running and ctx.running and ctx.session_id == session_id:
            try:
                self._check_lxmf_flood_protection(context=ctx)
            except Exception as e:
                print(f"lxmf_flood_protection_cooldown_loop error: {e}")
            await asyncio.sleep(30)

    def _collect_lxmf_sieve_peer_haystack(
        self,
        peer_hash: str,
        context=None,
        contact=None,
    ) -> str:
        ctx = context or self.current_context
        if not ctx or not ctx.database:
            return ""
        parts: list[str] = []
        nm = self.get_lxmf_conversation_name(peer_hash, default_name="")
        if nm:
            parts.append(str(nm))
        custom = self.get_custom_destination_display_name(peer_hash)
        if custom:
            parts.append(str(custom))
        if contact is None:
            contact = ctx.database.contacts.get_contact_by_identity_hash(peer_hash)
        if contact:
            if contact.get("name"):
                parts.append(str(contact["name"]))
            if contact.get("lxmf_address"):
                parts.append(str(contact["lxmf_address"]))
        return " ".join(parts)

    def _lxmf_sieve_message_haystack(
        self,
        message_title: str | bytes | None,
        message_content: str | bytes | None,
    ) -> str | None:
        if message_title is None and message_content is None:
            return None

        def norm(x):
            if x is None:
                return ""
            if isinstance(x, bytes):
                return x.decode("utf-8", errors="replace")
            return str(x)

        t = norm(message_title).strip()
        c = norm(message_content).strip()
        if not t and not c:
            return ""
        return f"{t} {c}".strip()

    def _evaluate_lxmf_sieve_for_peer(
        self,
        peer_hash: str,
        context=None,
        *,
        message_title=None,
        message_content=None,
    ):
        ctx = context or self.current_context
        if not ctx or not ctx.config:
            return None
        raw = ctx.config.lxmf_sieve_filters_json.get()
        rules = parse_lxmf_sieve_filters_json(raw)
        contact = ctx.database.contacts.get_contact_by_identity_hash(peer_hash)
        is_contact = bool(contact)
        haystack = self._collect_lxmf_sieve_peer_haystack(
            peer_hash,
            context=ctx,
            contact=contact,
        )
        msg_hs = self._lxmf_sieve_message_haystack(message_title, message_content)
        return first_matching_lxmf_sieve_rule(
            rules,
            haystack,
            is_contact=is_contact,
            message_haystack=msg_hs,
        )

    def _lxmf_sieve_suppresses_notifications(
        self,
        peer_hash: str,
        context=None,
        *,
        message_title=None,
        message_content=None,
    ) -> bool:
        m = self._evaluate_lxmf_sieve_for_peer(
            peer_hash,
            context=context,
            message_title=message_title,
            message_content=message_content,
        )
        if not m:
            return False
        return m.get("action") in ("hide", "ignore", "banish")

    def _lxmf_sieve_hides_peer(
        self,
        peer_hash: str,
        context=None,
        *,
        message_title=None,
        message_content=None,
    ) -> bool:
        m = self._evaluate_lxmf_sieve_for_peer(
            peer_hash,
            context=context,
            message_title=message_title,
            message_content=message_content,
        )
        return bool(m and m.get("action") == "hide")

    def _apply_lxmf_sieve_folder_rule(
        self,
        peer_hash: str,
        context=None,
        *,
        message_title=None,
        message_content=None,
    ):
        m = self._evaluate_lxmf_sieve_for_peer(
            peer_hash,
            context=context,
            message_title=message_title,
            message_content=message_content,
        )
        if not m or m.get("action") != "folder":
            return
        fid = m.get("folder_id")
        if fid is None:
            return
        try:
            fid_int = int(fid)
        except (TypeError, ValueError):
            return
        ctx = context or self.current_context
        if not ctx or not ctx.database:
            return
        try:
            ctx.database.messages.move_conversation_to_folder(peer_hash, fid_int)
        except Exception:
            pass

    def _apply_lxmf_sieve_banish_rule(
        self,
        peer_hash: str,
        context=None,
        *,
        message_title=None,
        message_content=None,
    ):
        m = self._evaluate_lxmf_sieve_for_peer(
            peer_hash,
            context=context,
            message_title=message_title,
            message_content=message_content,
        )
        if not m or m.get("action") != "banish":
            return
        self.banish_lxmf_peer(peer_hash, context=context)

    def _apply_message_blocklist_banish_rule(
        self,
        peer_hash: str,
        context=None,
        *,
        message_title=None,
        message_content=None,
    ):
        ctx = context or self.current_context
        if not ctx or not ctx.config:
            return
        if not ctx.config.message_blocklist_enabled.get():
            return
        raw = ctx.config.message_blocklist_json.get()
        blocklist = parse_message_blocklist_json(raw)
        contact = None
        is_contact = False
        if ctx.database:
            contact = ctx.database.contacts.get_contact_by_identity_hash(peer_hash)
            is_contact = bool(contact)
        haystack = self._collect_lxmf_sieve_peer_haystack(
            peer_hash,
            context=ctx,
            contact=contact,
        )
        msg_hs = self._lxmf_sieve_message_haystack(message_title, message_content)
        match = first_matching_blocklist_entry(
            blocklist,
            haystack,
            is_contact=is_contact,
            message_haystack=msg_hs,
        )
        if not match:
            return
        print(
            f"Message blocklist matched entry {match.get('entry_id')} for {peer_hash}; banishing",
        )
        self.banish_lxmf_peer(peer_hash, context=ctx)

    def on_lxmf_delivery(self, lxmf_message: LXMF.LXMessage, context=None):
        """Handle inbound LXMF delivery from Reticulum (synchronous callback)."""
        ctx = context or self.current_context
        if not ctx or not ctx.running or not ctx.database:
            logger.warning(
                "Dropping inbound LXMF delivery: context not ready "
                "(ctx=%s running=%s database=%s)",
                ctx is not None,
                getattr(ctx, "running", None) if ctx else None,
                ctx.database is not None if ctx else None,
            )
            return

        try:
            source_hash = lxmf_message.source_hash.hex()
            unverified_reason = getattr(lxmf_message, "unverified_reason", None)

            packed = getattr(lxmf_message, "packed", None)
            traffic_stats.get_meter().record(
                traffic_stats.COMPONENT_LXMF,
                rx=(
                    len(packed)
                    if packed
                    else len(lxmf_message.content or b"")
                    + len(lxmf_message.title or b"")
                    + 96
                ),
                peer=source_hash,
            )

            if unverified_reason == LXMF.LXMessage.SIGNATURE_INVALID:
                logger.warning("Invalid LXMF signature from %s, dropping", source_hash)
                return

            # check if source is blocked - reject immediately
            if self.is_destination_blocked(source_hash, context=ctx):
                print(f"Rejecting LXMF message from blocked source: {source_hash}")
                return

            # track incoming message timestamps for flood protection
            flood_owner = self._lxmf_flood_state_owner(ctx)
            with self._lxmf_flood_lock:
                flood_owner._lxmf_incoming_timestamps.append(time.time())
                flood_owner._lxmf_incoming_timestamps = prune_lxmf_incoming_timestamps(
                    flood_owner._lxmf_incoming_timestamps,
                )
            self._check_lxmf_flood_protection(context=ctx)

            if ctx.config.block_all_from_strangers.get() and not self._is_contact(
                source_hash,
                context=ctx,
            ):
                print(
                    f"Blocking entire message from stranger: {source_hash}",
                )
                return

            is_sideband_telemetry_request = False
            lxmf_fields = lxmf_message.get_fields()

            # FIELD_COMMANDS (9) is the LXMF-standard command slot.
            # Field 0x01 is FIELD_EMBEDDED_LXMS on the wire. Sideband also put
            # telemetry requests there historically, so only treat Sideband-shaped
            # entries as commands and leave packed embedded LXMs alone.
            commands = []
            if LXMF.FIELD_COMMANDS in lxmf_fields:
                commands.extend(
                    extract_sideband_command_entries(lxmf_fields[LXMF.FIELD_COMMANDS]),
                )
            embedded_field = getattr(LXMF, "FIELD_EMBEDDED_LXMS", 0x01)
            if embedded_field in lxmf_fields and embedded_field != LXMF.FIELD_COMMANDS:
                commands.extend(
                    extract_sideband_command_entries(lxmf_fields[embedded_field]),
                )

            if commands:
                for command in commands:
                    if (
                        (
                            isinstance(command, dict)
                            and (
                                SidebandCommands.TELEMETRY_REQUEST in command
                                or str(SidebandCommands.TELEMETRY_REQUEST) in command
                                or f"0x{SidebandCommands.TELEMETRY_REQUEST:02x}"
                                in command
                            )
                        )
                        or (
                            isinstance(command, (list, tuple))
                            and SidebandCommands.TELEMETRY_REQUEST in command
                        )
                        or command == SidebandCommands.TELEMETRY_REQUEST
                        or str(command) == str(SidebandCommands.TELEMETRY_REQUEST)
                    ):
                        is_sideband_telemetry_request = True
                    if (
                        isinstance(command, dict)
                        and SidebandCommands.PLUGIN_COMMAND in command
                        and lxmf_signature_validated(lxmf_message)
                    ):
                        plugin_command = command.get(SidebandCommands.PLUGIN_COMMAND)
                        if isinstance(plugin_command, bytes):
                            plugin_command = plugin_command.decode(
                                "utf-8",
                                errors="replace",
                            )
                        if isinstance(plugin_command, str) and plugin_command.strip():
                            try:
                                self.sideband_plugin_loader.handle_plugin_command(
                                    plugin_command,
                                    lxmf_message,
                                )
                            except Exception as exc:
                                print(f"Sideband plugin command failed: {exc}")

            # Respond to telemetry requests as a side effect. Do not return early:
            # spam, stranger-attachment, and drop policies must still run.
            if is_sideband_telemetry_request:
                if not ctx.config.telemetry_enabled.get():
                    print(f"Telemetry is disabled, ignoring request from {source_hash}")
                elif not lxmf_signature_validated(lxmf_message):
                    print(
                        f"Ignoring unsigned telemetry request from {source_hash}",
                    )
                else:
                    contact = ctx.database.contacts.get_contact_by_identity_hash(
                        source_hash,
                    )
                    if not contact or not contact.get("is_telemetry_trusted"):
                        print(
                            f"Telemetry request from untrusted peer {source_hash}, ignoring",
                        )
                    else:
                        lat, lon = self._resolve_location_for_telemetry()
                        if lat is not None and lon is not None:
                            print(f"Responding to telemetry request from {source_hash}")
                            self.handle_telemetry_request(source_hash)
                        else:
                            if not hasattr(self, "_telemetry_no_location_warned"):
                                self._telemetry_no_location_warned = set()
                            if source_hash not in self._telemetry_no_location_warned:
                                if len(self._telemetry_no_location_warned) >= 256:
                                    self._telemetry_no_location_warned.clear()
                                self._telemetry_no_location_warned.add(source_hash)
                                print(
                                    f"Cannot respond to telemetry request from {source_hash}: No location set. "
                                    "Set manual coordinates in Settings > Location to respond.",
                                )

            # check for spam keywords
            is_spam = False
            message_title = lxmf_message.title if hasattr(lxmf_message, "title") else ""
            message_content = (
                lxmf_message.content if hasattr(lxmf_message, "content") else ""
            )
            if isinstance(message_content, bytes):
                message_content = message_content.decode("utf-8", errors="replace")
            elif message_content is None:
                message_content = ""
            if isinstance(message_title, bytes):
                message_title = message_title.decode("utf-8", errors="replace")
            elif message_title is None:
                message_title = ""

            is_reaction_only = lxmf_is_reaction_only_delivery(
                lxmf_fields,
                message_title,
                message_content,
            )

            # check spam keywords (reaction+body must not skip spam)
            if not is_reaction_only and self.check_spam_keywords(
                message_title,
                message_content,
                context=ctx,
            ):
                is_spam = True
                print(
                    f"Marking LXMF message as spam due to keyword match: {source_hash}",
                )

            # reject attachments from blocked sources (already checked above, but double-check)
            attachments_stripped = False
            if has_attachments(lxmf_fields):
                if self.is_destination_blocked(source_hash, context=ctx):
                    print(
                        f"Rejecting LXMF message with attachments from blocked source: {source_hash}",
                    )
                    return
                # reject attachments from spam sources
                if is_spam:
                    print(
                        f"Rejecting LXMF message with attachments from spam source: {source_hash}",
                    )
                    return
                # strip attachments from strangers (non-contacts) if setting is enabled
                if (
                    ctx.config.block_attachments_from_strangers.get()
                    and not self._is_contact(source_hash, context=ctx)
                ):
                    for key in (
                        LXMF.FIELD_FILE_ATTACHMENTS,
                        LXMF.FIELD_IMAGE,
                        LXMF.FIELD_AUDIO,
                    ):
                        if key in lxmf_fields:
                            del lxmf_fields[key]
                    lxmf_message.fields = lxmf_fields
                    attachments_stripped = True
                    print(
                        f"Stripped attachments from stranger: {source_hash}",
                    )

            # upsert lxmf message to database with spam flag
            self.db_upsert_lxmf_message(
                lxmf_message,
                is_spam=is_spam,
                attachments_stripped=attachments_stripped,
                context=ctx,
            )
            self._maybe_store_path_at_send_for_lxmf(ctx, lxmf_message)

            # allow_duplicate redeliveries re-upsert idempotently above, but
            # must not re-forward or re-broadcast the same message.
            is_redelivery = self._lxmf_delivery_already_seen(
                ctx,
                _lxmf_hash_hex(getattr(lxmf_message, "hash", None)),
            )

            # handle forwarding
            if not is_redelivery and lxmf_signature_validated(lxmf_message):
                self.handle_forwarding(lxmf_message, context=ctx)

            self._apply_lxmf_sieve_folder_rule(
                source_hash,
                context=ctx,
                message_title=message_title,
                message_content=message_content,
            )
            self._apply_lxmf_sieve_banish_rule(
                source_hash,
                context=ctx,
                message_title=message_title,
                message_content=message_content,
            )
            self._apply_message_blocklist_banish_rule(
                source_hash,
                context=ctx,
                message_title=message_title,
                message_content=message_content,
            )

            # handle telemetry
            try:
                if lxmf_signature_validated(lxmf_message):
                    message_fields = lxmf_message.get_fields()

                    # Single telemetry entry
                    if LXMF.FIELD_TELEMETRY in message_fields:
                        self.process_incoming_telemetry(
                            source_hash,
                            message_fields[LXMF.FIELD_TELEMETRY],
                            lxmf_message,
                            context=ctx,
                        )

                    # Telemetry stream (multiple entries)
                    if (
                        hasattr(LXMF, "FIELD_TELEMETRY_STREAM")
                        and LXMF.FIELD_TELEMETRY_STREAM in message_fields
                    ):
                        stream = message_fields[LXMF.FIELD_TELEMETRY_STREAM]
                        if isinstance(stream, (list, tuple)):
                            sender_trusted = False
                            contact = (
                                ctx.database.contacts.get_contact_by_identity_hash(
                                    source_hash,
                                )
                            )
                            if contact and contact.get("is_telemetry_trusted"):
                                sender_trusted = True
                            # Batch the whole stream into one explicit
                            # transaction. Each process_incoming_telemetry
                            # call writes an upsert plus a trim and a
                            # tracking-counter reset, so autocommit cost a
                            # trusted stream of N entries up to 3N WAL
                            # commits. The begin/commit shape mirrors
                            # debug_logs insert_logs: when this thread is
                            # already inside a transaction we join it
                            # instead of committing a caller's unfinished
                            # work early.
                            provider = ctx.database.provider
                            already_in_transaction = provider.connection.in_transaction
                            if not already_in_transaction:
                                provider.begin()
                            try:
                                for entry in stream:
                                    if (
                                        not isinstance(entry, (list, tuple))
                                        or len(entry) < 3
                                    ):
                                        continue
                                    entry_source = normalize_lxmf_destination_hash(
                                        entry[0],
                                    )
                                    if not entry_source:
                                        continue
                                    if (
                                        entry_source != source_hash
                                        and not sender_trusted
                                    ):
                                        continue
                                    entry_timestamp = _valid_number(entry[1])
                                    if entry_timestamp is None:
                                        continue
                                    entry_data = entry[2]
                                    self.process_incoming_telemetry(
                                        entry_source,
                                        entry_data,
                                        lxmf_message,
                                        timestamp_override=int(entry_timestamp),
                                        context=ctx,
                                    )
                                if not already_in_transaction:
                                    provider.commit()
                            except Exception:
                                if not already_in_transaction:
                                    provider.rollback()
                                raise
            except Exception:
                msg_hash = getattr(lxmf_message, "hash", None)
                logger.exception(
                    "Failed to handle telemetry in LXMF message %s from %s",
                    msg_hash.hex() if isinstance(msg_hash, bytes) else msg_hash,
                    source_hash,
                )

            # update lxmf user icon if icon appearance field is available
            try:
                if lxmf_signature_validated(lxmf_message):
                    message_fields = lxmf_message.get_fields()
                    icon_appearance = parse_lxmf_icon_appearance(
                        message_fields.get(LXMF.FIELD_ICON_APPEARANCE),
                    )
                    if icon_appearance:
                        icon_name, foreground_colour, background_colour = (
                            icon_appearance
                        )

                        local_hash = (
                            ctx.local_lxmf_destination.hexhash
                            if ctx.local_lxmf_destination
                            else None
                        )
                        source_hash = lxmf_message.source_hash.hex()

                        # ignore our own icon and empty payloads to avoid overwriting peers with our appearance
                        if (
                            source_hash and local_hash and source_hash == local_hash
                        ) or (
                            not icon_name
                            or not foreground_colour
                            or not background_colour
                        ):
                            pass
                        else:
                            local_icon_name = ctx.config.lxmf_user_icon_name.get()
                            local_icon_fg = (
                                ctx.config.lxmf_user_icon_foreground_colour.get()
                            )
                            local_icon_bg = (
                                ctx.config.lxmf_user_icon_background_colour.get()
                            )

                            # if incoming icon matches our own, skip storing and clear any mistaken stored copy
                            # for now, but this will need to be updated later if two users do have the same icon
                            if (
                                local_icon_name
                                and local_icon_fg
                                and local_icon_bg
                                and icon_name == local_icon_name
                                and foreground_colour == local_icon_fg
                                and background_colour == local_icon_bg
                            ):
                                ctx.database.misc.delete_user_icon(source_hash)
                            else:
                                self.update_lxmf_user_icon(
                                    source_hash,
                                    icon_name,
                                    foreground_colour,
                                    background_colour,
                                    context=ctx,
                                )
            except Exception:
                logger.exception(
                    "failed to update lxmf user icon from lxmf message from %s",
                    source_hash,
                )

            sender_name = ctx.database.announces.get_custom_display_name(source_hash)
            if not sender_name:
                announce = ctx.database.announces.get_announce_by_hash(source_hash)
                if announce and announce["app_data"]:
                    sender_name = parse_lxmf_display_name(
                        app_data_base64=announce["app_data"],
                        default_value=None,
                    )

            if not sender_name:
                sender_name = source_hash[:8]

            msg_dict = convert_lxmf_message_to_dict(
                lxmf_message,
                include_attachments=False,
                reticulum=getattr(self, "reticulum", None),
            )
            self._merge_stored_path_fields_from_db(
                ctx,
                _lxmf_hash_hex(getattr(lxmf_message, "hash", None)),
                msg_dict,
            )

            suppress_notifications = self._lxmf_sieve_suppresses_notifications(
                source_hash,
                context=ctx,
                message_title=message_title,
                message_content=message_content,
            )

            if not is_redelivery:
                AsyncUtils.run_async(
                    self.websocket_broadcast(
                        {
                            "type": "lxmf.delivery",
                            "remote_identity_name": sender_name,
                            "lxmf_message": msg_dict,
                            "sieve_suppress_notifications": suppress_notifications,
                        },
                    ),
                )

        except Exception:
            msg_hash = getattr(lxmf_message, "hash", None)
            logger.exception(
                "lxmf_delivery error for message %s",
                msg_hash.hex() if isinstance(msg_hash, bytes) else msg_hash,
            )

    # handles lxmf message forwarding logic
    def handle_forwarding(self, lxmf_message: LXMF.LXMessage, context=None):
        try:
            ctx = context or self.current_context
            if not ctx:
                return
            if not lxmf_signature_validated(lxmf_message):
                return

            source_hash = lxmf_message.source_hash.hex()
            destination_hash = lxmf_message.destination_hash.hex()

            # extract fields for potential forwarding
            lxmf_fields = lxmf_message.get_fields()
            image_field = None
            audio_field = None
            file_attachments_field = None

            if LXMF.FIELD_IMAGE in lxmf_fields:
                parsed_image = parse_lxmf_image_field_value(
                    lxmf_fields[LXMF.FIELD_IMAGE],
                )
                if parsed_image:
                    image_field = LxmfImageField(parsed_image[0], parsed_image[1])

            if LXMF.FIELD_AUDIO in lxmf_fields:
                parsed_audio = parse_lxmf_audio_field_value(
                    lxmf_fields[LXMF.FIELD_AUDIO],
                )
                if parsed_audio:
                    audio_field = LxmfAudioField(parsed_audio[0], parsed_audio[1])

            if LXMF.FIELD_FILE_ATTACHMENTS in lxmf_fields:
                parsed_files = parse_lxmf_file_attachments_field_value(
                    lxmf_fields[LXMF.FIELD_FILE_ATTACHMENTS],
                )
                if parsed_files:
                    attachments = [
                        LxmfFileAttachment(name, data) for name, data in parsed_files
                    ]
                    file_attachments_field = LxmfFileAttachmentsField(attachments)

            app_extensions = None
            if LXMF_APP_EXTENSIONS_FIELD in lxmf_fields and isinstance(
                lxmf_fields[LXMF_APP_EXTENSIONS_FIELD],
                dict,
            ):
                app_extensions = lxmf_fields[LXMF_APP_EXTENSIONS_FIELD]

            # check if this message is for an alias identity (REPLY PATH)
            mapping = ctx.database.messages.get_forwarding_mapping(
                alias_hash=destination_hash,
            )

            if mapping:
                # this is a reply from User C to User B (alias). Forward to User A.
                print(
                    f"Forwarding reply from {source_hash} back to original sender {mapping['original_sender_hash']}",
                )
                AsyncUtils.run_async(
                    self.send_message(
                        destination_hash=mapping["original_sender_hash"],
                        content=lxmf_message.content,
                        title=lxmf_message.title
                        if hasattr(lxmf_message, "title")
                        else "",
                        image_field=image_field,
                        audio_field=audio_field,
                        file_attachments_field=file_attachments_field,
                        app_extensions=app_extensions,
                        context=ctx,
                    ),
                )
                return

            # check if this message matches a forwarding rule (FORWARD PATH)
            # we check for rules that apply to the destination of this message
            rules = ctx.database.misc.get_forwarding_rules(
                identity_hash=destination_hash,
                active_only=True,
            )

            for rule in rules:
                # check source filter if set
                if (
                    rule["source_filter_hash"]
                    and rule["source_filter_hash"] != source_hash
                ):
                    continue

                # find or create mapping for this (Source, Final Recipient) pair
                mapping = ctx.forwarding_manager.get_or_create_mapping(
                    source_hash,
                    rule["forward_to_hash"],
                    destination_hash,
                )

                # forward to User C from Alias Identity
                print(
                    f"Forwarding message from {source_hash} to {rule['forward_to_hash']} via alias {mapping['alias_hash']}",
                )
                AsyncUtils.run_async(
                    self.send_message(
                        destination_hash=rule["forward_to_hash"],
                        content=lxmf_message.content,
                        title=lxmf_message.title
                        if hasattr(lxmf_message, "title")
                        else "",
                        sender_identity_hash=mapping["alias_hash"],
                        image_field=image_field,
                        audio_field=audio_field,
                        file_attachments_field=file_attachments_field,
                        app_extensions=app_extensions,
                        context=ctx,
                    ),
                )
        except Exception as e:
            print(f"Error in handle_forwarding: {e}")
            import traceback

            traceback.print_exc()

    def _merge_stored_path_fields_from_db(self, ctx, msg_hash_hex, msg_dict):
        try:
            row = ctx.database.messages.get_lxmf_message_by_hash(msg_hash_hex)
            if not row:
                return

            def _scalar_row_value(key):
                try:
                    if hasattr(row, "get"):
                        v = row.get(key)
                    elif hasattr(row, "keys") and key in row.keys():
                        v = row[key]
                    else:
                        return None
                except Exception:
                    return None
                if isinstance(v, (bool, int, float, str)):
                    return v
                return None

            hops = _scalar_row_value("path_hops_at_send")
            if hops is not None:
                msg_dict["path_hops_at_send"] = hops
            iface = _scalar_row_value("path_interface_at_send")
            if iface is not None:
                msg_dict["path_interface_at_send"] = iface
            pfm = _scalar_row_value("path_finding_measure")
            if pfm is not None:
                msg_dict["path_finding_measure"] = pfm
            prh = _scalar_row_value("path_row_hash_hex")
            if prh is not None:
                msg_dict["path_row_hash_hex"] = prh
        except Exception:
            pass

    def _reticulum_path_hops_and_interface_to_identity(self, ctx, identity_hash_bytes):
        if not identity_hash_bytes:
            return None, None
        try:
            destination_hash = (
                identity_hash_bytes
                if isinstance(identity_hash_bytes, (bytes, bytearray))
                else bytes.fromhex(str(identity_hash_bytes))
            )
        except Exception:
            return None, None
        destination_hash_hex = destination_hash.hex()
        local_hashes: set[str] = set()
        with contextlib.suppress(Exception):
            if ctx and ctx.identity:
                local_hashes.add(ctx.identity.hash.hex())
        with contextlib.suppress(Exception):
            if self.local_lxmf_destination is not None:
                local_hashes.add(self.local_lxmf_destination.hash.hex())
        with contextlib.suppress(Exception):
            if ctx and ctx.message_router:
                pdest = ctx.message_router.propagation_destination
                if pdest is not None and getattr(pdest, "hash", None):
                    local_hashes.add(pdest.hash.hex())

        if destination_hash_hex in local_hashes:
            return 0, "Local"
        if not RNS.Transport.has_path(destination_hash):
            return None, None
        hops = RNS.Transport.hops_to(destination_hash)
        reticulum = getattr(self, "reticulum", None)
        next_hop_bytes = None
        if reticulum is not None:
            next_hop_bytes = reticulum.get_next_hop(destination_hash)
        if next_hop_bytes is None:
            return None, None
        iface = (
            reticulum.get_next_hop_if_name(destination_hash)
            if reticulum is not None
            else None
        )
        return hops, iface

    def _maybe_store_path_at_send_for_lxmf(self, ctx, lxmf_message):
        try:
            msg_hash = lxmf_message.hash.hex()
            row = ctx.database.messages.get_lxmf_message_by_hash(msg_hash)
            if not row or row.get("path_hops_at_send") is not None:
                return
            if getattr(lxmf_message, "incoming", False):
                dest_bytes = lxmf_message.source_hash
            else:
                dest_bytes = lxmf_message.destination_hash
            hops, iface = self._reticulum_path_hops_and_interface_to_identity(
                ctx,
                dest_bytes,
            )
            if hops is None:
                return
            ctx.database.messages.set_lxmf_message_path_at_send_if_unset(
                msg_hash,
                hops,
                iface,
            )
        except Exception:
            pass

    def on_lxmf_sending_state_updated(self, lxmf_message, context=None):
        ctx = context or self.current_context
        # Router callbacks can fire during/after identity teardown: a
        # stopped context must not write through its closed provider.
        if not ctx or not getattr(ctx, "running", True) or not ctx.database:
            return
        # self.reticulum is deleted and recreated by reload/recovery; a
        # callback holding an old context must not dereference the mutable
        # attribute after it is gone.
        reticulum = getattr(self, "reticulum", None)

        progress_pct = round(lxmf_message.progress * 100, 2)
        rssi = lxmf_message.rssi
        snr = lxmf_message.snr
        quality = lxmf_message.q
        if reticulum is not None:
            with contextlib.suppress(Exception):
                # The deadlined shared RPC can raise TimeoutError; missing
                # signal metrics must never skip the state update below.
                if rssi is None:
                    rssi = reticulum.get_packet_rssi(lxmf_message.hash)
                if snr is None:
                    snr = reticulum.get_packet_snr(lxmf_message.hash)
                if quality is None:
                    quality = reticulum.get_packet_q(lxmf_message.hash)

        try:
            ctx.database.messages.update_lxmf_message_state(
                message_hash=lxmf_message.hash.hex(),
                state=convert_lxmf_state_to_string(lxmf_message),
                progress=progress_pct,
                delivery_attempts=lxmf_message.delivery_attempts,
                next_delivery_attempt_at=getattr(
                    lxmf_message,
                    "next_delivery_attempt",
                    None,
                ),
                rssi=rssi,
                snr=snr,
                quality=quality,
                method=convert_lxmf_method_to_string(lxmf_message),
            )
        except Exception:
            if not getattr(ctx, "running", True):
                return
            raise
        self._maybe_store_path_at_send_for_lxmf(ctx, lxmf_message)

        msg_dict = convert_lxmf_message_to_dict(
            lxmf_message,
            include_attachments=False,
            reticulum=reticulum,
            message_router=ctx.message_router,
        )
        self._merge_stored_path_fields_from_db(ctx, lxmf_message.hash.hex(), msg_dict)

        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "lxmf_message_state_updated",
                    "lxmf_message": msg_dict,
                },
            ),
        )

    # handle delivery failed for an outbound lxmf message
    def on_lxmf_sending_failed(self, lxmf_message, context=None):
        ctx = context if context is not None else self.current_context
        # Capture before the propagation fallback rewrites desired_method:
        # only a direct or opportunistic failure says anything about the
        # recipient path.
        was_failed = (
            lxmf_message.state == LXMF.LXMessage.FAILED
            and getattr(lxmf_message, "desired_method", None)
            != LXMF.LXMessage.PROPAGATED
            and not self._lxmf_message_is_telemetry(lxmf_message)
        )
        # check if this failed message should fall back to sending via a propagation node
        if (
            lxmf_message.state == LXMF.LXMessage.FAILED
            and hasattr(lxmf_message, "try_propagation_on_fail")
            and lxmf_message.try_propagation_on_fail
        ):
            self.send_failed_message_via_propagation_node(lxmf_message, context=ctx)

        # update state
        self.on_lxmf_sending_state_updated(lxmf_message, context=ctx)

        if was_failed:
            with contextlib.suppress(Exception):
                self._refresh_stale_path_after_failed_send(
                    lxmf_message.destination_hash,
                    context=ctx,
                )

    # telemetry pings are ephemeral location updates, not a sign the
    # recipient moved, so they must not churn the path table
    @staticmethod
    def _lxmf_message_is_telemetry(lxmf_message) -> bool:
        try:
            fields = getattr(lxmf_message, "fields", None)
            if not isinstance(fields, dict):
                return False
            if LXMF.FIELD_TELEMETRY in fields:
                return True
            stream_field = getattr(LXMF, "FIELD_TELEMETRY_STREAM", None)
            if stream_field is not None and stream_field in fields:
                return True
            for command in extract_sideband_command_entries(
                fields.get(LXMF.FIELD_COMMANDS),
            ):
                if (
                    (
                        isinstance(command, dict)
                        and (
                            SidebandCommands.TELEMETRY_REQUEST in command
                            or str(SidebandCommands.TELEMETRY_REQUEST) in command
                            or f"0x{SidebandCommands.TELEMETRY_REQUEST:02x}" in command
                        )
                    )
                    or (
                        isinstance(command, (list, tuple))
                        and SidebandCommands.TELEMETRY_REQUEST in command
                    )
                    or command == SidebandCommands.TELEMETRY_REQUEST
                ):
                    return True
            return False
        except Exception:
            return False

    # a failed direct send may be stuck on a stale path table entry, so drop
    # it and let rediscovery find the peer at its new location
    def _refresh_stale_path_after_failed_send(self, destination_hash, context=None):
        if not destination_hash:
            return
        ctx = context if context is not None else self.current_context
        local = getattr(ctx, "local_lxmf_destination", None) if ctx else None
        local_hash = getattr(local, "hash", None)
        if local_hash is not None and bytes(destination_hash) == bytes(local_hash):
            return
        cooldowns = getattr(self, "_path_refresh_after_failed_send_at", None)
        if cooldowns is None:
            cooldowns = self._path_refresh_after_failed_send_at = {}
        last = cooldowns.get(bytes(destination_hash), float("-inf"))
        now = time.time()
        if now - last < _FAILED_PATH_REFRESH_COOLDOWN_S:
            return
        recent = getattr(self, "_path_refresh_after_failed_send_recent", None)
        if recent is None:
            recent = self._path_refresh_after_failed_send_recent = deque()
        while recent and now - recent[0] >= _FAILED_PATH_REFRESH_WINDOW_S:
            recent.popleft()
        if len(recent) >= _FAILED_PATH_REFRESH_MAX_PER_WINDOW:
            return
        if len(cooldowns) > 512:
            cooldowns.clear()
        cooldowns[bytes(destination_hash)] = now
        recent.append(now)
        logger.debug(
            "Failed send to %s, dropping stale path and requesting a fresh one",
            RNS.prettyhexrep(destination_hash),
        )
        if getattr(self, "reticulum", None):
            with contextlib.suppress(Exception):
                self.reticulum.drop_path(destination_hash)
        with contextlib.suppress(Exception):
            reticulum_pathfinding.request_path_rate_limited(destination_hash)

    # sends a previously failed message via a propagation node
    def send_failed_message_via_propagation_node(
        self,
        lxmf_message: LXMF.LXMessage,
        context=None,
    ):
        ctx = context or self.current_context
        if not ctx or not getattr(ctx, "running", True):
            return

        # reset internal message state
        lxmf_message.packed = None
        lxmf_message.delivery_attempts = 0
        if hasattr(lxmf_message, "next_delivery_attempt"):
            del lxmf_message.next_delivery_attempt

        # resend message
        source_hash = lxmf_message.source_hash.hex()
        router = ctx.message_router
        if (
            ctx.forwarding_manager
            and source_hash in ctx.forwarding_manager.forwarding_routers
        ):
            router = ctx.forwarding_manager.forwarding_routers[source_hash]

        # Nothing to propagate to. handle_outbound raises IOError for a
        # propagated message with no configured node.
        if router is None or router.get_outbound_propagation_node() is None:
            # Clear the fallback flag so a failed send becomes terminal;
            # otherwise the progress poller loops forever at 1 Hz.
            lxmf_message.try_propagation_on_fail = False
            return

        # this message should now be sent via a propagation node
        lxmf_message.desired_method = LXMF.LXMessage.PROPAGATED
        lxmf_message.try_propagation_on_fail = False

        # process_outbound holds outbound_processing_lock and calls the
        # failed callback on that same thread. handle_outbound waits until
        # the lock is free, so calling it here deadlocks the router.
        lock = getattr(router, "outbound_processing_lock", None)
        if isinstance(lock, threading.Lock) and lock.locked():

            def _requeue_after_outbound_unlock():
                try:
                    router.handle_outbound(lxmf_message)
                except Exception:
                    logger.exception(
                        "Propagation fallback failed to requeue message",
                    )

            threading.Thread(
                target=_requeue_after_outbound_unlock,
                name="lxmf-propagation-fallback",
                daemon=True,
            ).start()
            return

        router.handle_outbound(lxmf_message)

    # upserts the provided lxmf message to the database
    def _is_self_lxmf_destination(self, destination_hash: str, context=None) -> bool:
        """True when destination_hash refers to this identity's own LXMF peer."""
        ctx = context or self.current_context
        if not ctx or not ctx.local_lxmf_destination:
            return False
        norm_dest = normalize_hex_identifier(destination_hash)
        if not norm_dest:
            return False
        local_lxmf = normalize_hex_identifier(ctx.local_lxmf_destination.hexhash)
        if norm_dest == local_lxmf:
            return True
        if ctx.identity:
            local_id = normalize_hex_identifier(ctx.identity.hash.hex())
            if norm_dest == local_id:
                return True
        try:
            resolved = self.get_lxmf_destination_hash_for_identity_hash(norm_dest)
            if resolved and normalize_hex_identifier(resolved) == local_lxmf:
                return True
        except Exception:
            pass
        return False

    def db_upsert_lxmf_message(
        self,
        lxmf_message: LXMF.LXMessage,
        is_spam: bool = False,
        attachments_stripped: bool = False,
        context=None,
        path_finding_measure: str | None = None,
        path_row_hash_hex: str | None = None,
        state_override: str | None = None,
        method_override: str | None = None,
    ):
        ctx = context or self.current_context
        if not ctx:
            return

        # convert lxmf message to dict
        lxmf_message_dict = convert_lxmf_message_to_dict(
            lxmf_message,
            reticulum=getattr(self, "reticulum", None),
            message_router=ctx.message_router,
        )
        if state_override is not None:
            lxmf_message_dict["state"] = state_override
        if method_override is not None:
            lxmf_message_dict["method"] = method_override
        lxmf_message_dict["is_spam"] = 1 if is_spam else 0
        lxmf_message_dict["attachments_stripped"] = 1 if attachments_stripped else 0
        if path_finding_measure is not None:
            lxmf_message_dict["path_finding_measure"] = path_finding_measure
        if path_row_hash_hex is not None:
            lxmf_message_dict["path_row_hash_hex"] = path_row_hash_hex

        # calculate peer hash. Direction decides the peer rather than comparing
        # source to the main identity: outbound copies sent via forwarding
        # aliases have a different source hash but are still our messages, so
        # the peer is the destination, not the alias.
        if lxmf_message_dict.get("is_incoming"):
            lxmf_message_dict["peer_hash"] = lxmf_message_dict["source_hash"]
        else:
            lxmf_message_dict["peer_hash"] = lxmf_message_dict["destination_hash"]

        try:
            ctx.database.messages.upsert_lxmf_message(lxmf_message_dict)
        except Exception:
            message_hash = getattr(lxmf_message, "hash", None)
            hash_label = message_hash.hex() if message_hash is not None else "unknown"
            logger.exception(
                "Failed to persist inbound LXMF message %s from %s",
                hash_label,
                lxmf_message_dict.get("source_hash", "unknown"),
            )
            raise

    def _lxmf_path_wait_seconds(self):
        return reticulum_pathfinding.lxmf_path_wait_cap_seconds()

    async def _await_transport_path(self, destination_hash_bytes: bytes):
        r = self.reticulum if hasattr(self, "reticulum") else None
        return await reticulum_pathfinding.await_transport_path_for_outbound_lxmf(
            r,
            destination_hash_bytes,
        )

    # upserts the provided announce to the database
    # handle sending an lxmf message to reticulum
    async def send_message(
        self,
        destination_hash: str,
        content: str,
        image_field: LxmfImageField = None,
        audio_field: LxmfAudioField = None,
        file_attachments_field: LxmfFileAttachmentsField = None,
        telemetry_data: bytes | None = None,
        commands: list | None = None,
        delivery_method: str | None = None,
        title: str = "",
        sender_identity_hash: str | None = None,
        reply_to_hash: str | None = None,
        reply_quoted_content: str | None = None,
        reaction_to_hash: str | None = None,
        reaction_emoji: str | None = None,
        app_extensions: dict | None = None,
        no_display: bool = False,
        timestamp: float | None = None,
        context=None,
    ) -> LXMF.LXMessage:
        ctx = context or self.current_context
        if not ctx:
            raise RuntimeError("No identity context available for sending message")

        if isinstance(content, bytes):
            content_str = content.decode("utf-8", errors="replace")
        else:
            content_str = content or ""
        quoted_str = reply_quoted_content or ""
        if isinstance(title, bytes):
            title = title.decode("utf-8", errors="replace")
        title_str = title or ""
        has_standard_reaction = (
            reaction_to_hash is not None and reaction_emoji is not None
        )
        is_reaction_only = bool(
            has_standard_reaction
            and not (content_str and content_str.strip())
            and not (title_str and title_str.strip())
            and image_field is None
            and audio_field is None
            and file_attachments_field is None
            and telemetry_data is None
            and commands is None
            and reply_to_hash is None
            and not (quoted_str and quoted_str.strip()),
        )

        # convert destination hash to bytes
        try:
            destination_hash_bytes = bytes.fromhex(destination_hash)
        except (TypeError, ValueError) as exc:
            msg = "Invalid destination hash."
            raise ValueError(msg) from exc

        wants_propagated = delivery_method == "propagated"
        is_local_self = self._is_self_lxmf_destination(destination_hash, ctx)
        if is_local_self and wants_propagated:
            msg = "Propagated delivery is not available for messages to yourself."
            raise ValueError(msg)

        destination_identity = self.recall_identity(destination_hash)
        if destination_identity is None and is_local_self and ctx.identity:
            destination_identity = ctx.identity
        if destination_identity is None:
            msg = (
                "Could not recall destination identity. "
                "Wait for an announce from this peer, then try again."
            )
            raise LookupError(msg)

        delivery_hash_bytes = reticulum_pathfinding.lxmf_delivery_hash_bytes(
            destination_identity,
            destination_hash_bytes,
        )

        # Direct/opportunistic need a live peer path. Propagated needs a path to
        # the preferred propagation node (not the peer).
        prop_node_bytes = None
        if is_local_self:
            path_outcome = reticulum_pathfinding.OutboundPathOutcome(
                True,
                "local_self",
                False,
            )
        elif wants_propagated:
            router = ctx.message_router
            with contextlib.suppress(Exception):
                prop_node_bytes = (
                    router.get_outbound_propagation_node() if router else None
                )
            if (
                not isinstance(prop_node_bytes, (bytes, bytearray))
                or not prop_node_bytes
            ):
                msg = (
                    "No preferred propagation node configured. "
                    "Set one in Settings or Propagation Nodes, then try again."
                )
                raise ValueError(msg)
            prop_node_bytes = bytes(prop_node_bytes)
            local_propagation_destination = getattr(
                router,
                "propagation_destination",
                None,
            )
            local_propagation_hash = getattr(
                local_propagation_destination,
                "hash",
                None,
            )
            if (
                isinstance(local_propagation_hash, (bytes, bytearray))
                and bytes(local_propagation_hash) == prop_node_bytes
            ):
                path_outcome = reticulum_pathfinding.OutboundPathOutcome(
                    True,
                    "local_propagation_node",
                    False,
                )
            else:
                path_outcome = await self._await_transport_path(prop_node_bytes)
        else:
            # Reticulum keeps a live path table, and entries expire when peers move or links drop.
            # We cannot replay "old" paths from the app layer. Transport.request_path refreshes discovery.
            # Wait on lxmf.delivery, not an identity hash or some other aspect dest.
            path_outcome = await self._await_transport_path(delivery_hash_bytes)

        # Pathless sends are reported to the caller as a timeout, but the
        # message still gets built below so it can be persisted as failed and
        # picked up by announce-triggered auto-resend or a manual resend once
        # a path appears. Only raising here would drop the send silently.

        # create destination for recipients lxmf delivery address
        lxmf_destination = RNS.Destination(
            destination_identity,
            RNS.Destination.OUT,
            RNS.Destination.SINGLE,
            "lxmf",
            "delivery",
        )

        # determine how the user wants to send the message
        desired_delivery_method = None
        if delivery_method == "direct":
            desired_delivery_method = LXMF.LXMessage.DIRECT
        elif delivery_method == "opportunistic":
            desired_delivery_method = LXMF.LXMessage.OPPORTUNISTIC
        elif delivery_method == "propagated":
            desired_delivery_method = LXMF.LXMessage.PROPAGATED

        # determine how to send the message if the user didn't provide a method
        if desired_delivery_method is None:
            # send messages over a direct link by default
            desired_delivery_method = LXMF.LXMessage.DIRECT
            if (
                not ctx.message_router.delivery_link_available(delivery_hash_bytes)
                and RNS.Identity.current_ratchet_id(delivery_hash_bytes) is not None
            ):
                # since there's no link established to the destination, it's faster to send opportunistically
                # this is because it takes several packets to establish a link, and then we still have to send the message over it
                # oppotunistic mode will send the message in a single packet (if the message is small enough, otherwise it falls back to a direct link)
                # we will only do this if an encryption ratchet is available, so single packet delivery is more secure
                desired_delivery_method = LXMF.LXMessage.OPPORTUNISTIC

        # determine which identity to send from
        source_destination = ctx.local_lxmf_destination
        if sender_identity_hash is not None:
            if (
                ctx.forwarding_manager
                and sender_identity_hash
                in ctx.forwarding_manager.forwarding_destinations
            ):
                source_destination = ctx.forwarding_manager.forwarding_destinations[
                    sender_identity_hash
                ]
            else:
                print(
                    f"Warning: requested sender identity {sender_identity_hash} not found, using default.",
                )

        # create lxmf message
        lxmf_message = LXMF.LXMessage(
            lxmf_destination,
            source_destination,
            content,
            title=title,
            desired_method=desired_delivery_method,
        )
        # Resends pin the original timestamp so the wire payload hashes
        # identically to the first attempt and dedupes downstream instead
        # of arriving as a copy stamped at retry time.
        if isinstance(timestamp, (int, float)) and timestamp > 0:
            lxmf_message.timestamp = float(timestamp)
        # Telemetry payloads are ephemeral. Falling back to propagation burns a
        # stamp PoW round on every failed opportunistic send (the tracking loop
        # fires once a minute) and only ever delivers stale location pings.
        is_telemetry_payload = telemetry_data is not None or any(
            isinstance(command, dict) and SidebandCommands.TELEMETRY_REQUEST in command
            for command in (commands or [])
        )
        lxmf_message.try_propagation_on_fail = (
            False
            if is_telemetry_payload
            else ctx.config.auto_send_failed_messages_to_propagation_node.get()
        )

        lxmf_message.fields = {}

        if not is_reaction_only:
            lxmf_message.fields[LXMF.FIELD_RENDERER] = LXMF.RENDERER_MARKDOWN

        if self._is_contact(destination_hash, context=ctx) and not is_reaction_only:
            lxmf_message.include_ticket = True

        # add file attachments field
        if file_attachments_field is not None:
            # create array of [[file_name, file_bytes], [file_name, file_bytes], ...]
            file_attachments = [
                [file_attachment.file_name, file_attachment.file_bytes]
                for file_attachment in file_attachments_field.file_attachments
            ]

            # set field attachments field
            lxmf_message.fields[LXMF.FIELD_FILE_ATTACHMENTS] = file_attachments

        # add image field
        if image_field is not None:
            lxmf_message.fields[LXMF.FIELD_IMAGE] = [
                image_field.image_type,
                image_field.image_bytes,
            ]

        # add audio field
        if audio_field is not None:
            audio_bytes = audio_field.audio_bytes
            if audio_field.audio_mode == LXMF.AM_OPUS_OGG:
                audio_bytes = self._convert_webm_opus_to_ogg(audio_bytes)
            lxmf_message.fields[LXMF.FIELD_AUDIO] = [
                audio_field.audio_mode,
                audio_bytes,
            ]

        # add telemetry field
        if telemetry_data is not None:
            lxmf_message.fields[LXMF.FIELD_TELEMETRY] = telemetry_data

        # add commands field
        if commands is not None:
            lxmf_message.fields[LXMF.FIELD_COMMANDS] = commands

        if reply_to_hash is not None:
            lxmf_message.fields[FIELD_REPLY_TO] = bytes.fromhex(reply_to_hash)
        if reply_quoted_content is not None and reply_quoted_content:
            lxmf_message.fields[FIELD_REPLY_QUOTE] = reply_quoted_content.encode(
                "utf-8",
            )

        if has_standard_reaction:
            lxmf_message.fields[FIELD_REACTION] = build_lxmf_reaction_field(
                reaction_to_hash,
                reaction_emoji or "",
            )
        elif app_extensions is not None:
            lxmf_message.fields[LXMF_APP_EXTENSIONS_FIELD] = app_extensions

        # add icon appearance if configured and not already sent to this destination
        current_icon_hash = self.get_current_icon_hash()
        if current_icon_hash is not None and not is_reaction_only:
            last_sent_icon_hash = self.database.misc.get_last_sent_icon_hash(
                destination_hash,
            )

            if last_sent_icon_hash != current_icon_hash:
                lxmf_user_icon_name = self.config.lxmf_user_icon_name.get()
                lxmf_user_icon_foreground_colour = (
                    self.config.lxmf_user_icon_foreground_colour.get()
                )
                lxmf_user_icon_background_colour = (
                    self.config.lxmf_user_icon_background_colour.get()
                )

                lxmf_message.fields[LXMF.FIELD_ICON_APPEARANCE] = [
                    lxmf_user_icon_name,
                    ColourUtils.hex_colour_to_byte_array(
                        lxmf_user_icon_foreground_colour,
                    ),
                    ColourUtils.hex_colour_to_byte_array(
                        lxmf_user_icon_background_colour,
                    ),
                ]

                # update last sent icon hash for this destination
                ctx.database.misc.update_last_sent_icon_hash(
                    destination_hash,
                    current_icon_hash,
                )

        if is_local_self:
            lxmf_message.pack()
            lxmf_message.state = LXMF.LXMessage.DELIVERED
            lxmf_message.progress = 1.0
            local_peer = ctx.local_lxmf_destination.hexhash
            if not no_display:
                self.db_upsert_lxmf_message(
                    lxmf_message,
                    context=ctx,
                    path_finding_measure=reticulum_pathfinding.format_outbound_path_finding_measure(
                        path_outcome,
                    ),
                    path_row_hash_hex=local_peer,
                    state_override="delivered",
                    method_override="local",
                )
                ws_payload = convert_lxmf_message_to_dict(
                    lxmf_message,
                    include_attachments=False,
                    reticulum=getattr(self, "reticulum", None),
                    message_router=ctx.message_router,
                )
                ws_payload["state"] = "delivered"
                ws_payload["method"] = "local"
                ws_payload["progress"] = 100.0
                await self.websocket_broadcast(
                    {
                        "type": "lxmf_message_created",
                        "lxmf_message": ws_payload,
                    },
                )
            return lxmf_message

        if not path_outcome.path_available:
            # A late path response may have landed while the message was
            # being built. Recheck before committing to the failed state.
            path_wait_target = (
                prop_node_bytes if wants_propagated else delivery_hash_bytes
            )
            if isinstance(path_wait_target, (bytes, bytearray)) and (
                RNS.Transport.has_path(bytes(path_wait_target))
            ):
                path_outcome = reticulum_pathfinding.OutboundPathOutcome(
                    True,
                    "late_path_response",
                    False,
                )

        if not path_outcome.path_available:
            # Persist the failed outbound so the announce-triggered
            # auto-resend and manual resend can deliver it once a path
            # appears, instead of dropping it at the path gate. Reaction-only
            # payloads rebuild through send_reaction and telemetry is
            # ephemeral, so neither is stored.
            if not (no_display or is_reaction_only or is_telemetry_payload):
                lxmf_message.pack()
                lxmf_message.state = LXMF.LXMessage.FAILED
                path_row_hex = None
                if wants_propagated and isinstance(
                    prop_node_bytes,
                    (bytes, bytearray),
                ):
                    path_row_hex = bytes(prop_node_bytes).hex()
                elif isinstance(delivery_hash_bytes, (bytes, bytearray)):
                    path_row_hex = delivery_hash_bytes.hex()
                self.db_upsert_lxmf_message(
                    lxmf_message,
                    context=ctx,
                    path_finding_measure=reticulum_pathfinding.format_outbound_path_finding_measure(
                        path_outcome,
                    ),
                    path_row_hash_hex=path_row_hex,
                    state_override="failed",
                )
                await self.websocket_broadcast(
                    {
                        "type": "lxmf_message_created",
                        "lxmf_message": convert_lxmf_message_to_dict(
                            lxmf_message,
                            include_attachments=False,
                            reticulum=getattr(self, "reticulum", None),
                            message_router=ctx.message_router,
                        ),
                    },
                )
            if wants_propagated:
                msg = (
                    "No path to preferred propagation node. "
                    "Open Propagation Nodes or Path Finder, wait for a route, then try again."
                )
            else:
                msg = (
                    "No path to destination. "
                    "Use Path Finder or wait for a route, then try again."
                )
            raise TimeoutError(msg)

        # register delivery callbacks
        lxmf_message.register_delivery_callback(
            lambda msg: self.on_lxmf_sending_state_updated(msg, context=ctx),
        )
        lxmf_message.register_failed_callback(
            lambda msg: self.on_lxmf_sending_failed(msg, context=ctx),
        )

        # determine which router to use
        router = ctx.message_router
        if (
            sender_identity_hash is not None
            and ctx.forwarding_manager
            and sender_identity_hash in ctx.forwarding_manager.forwarding_routers
        ):
            router = ctx.forwarding_manager.forwarding_routers[sender_identity_hash]

        # send lxmf message to be routed to destination
        router.handle_outbound(lxmf_message)

        # upsert lxmf message to database
        if not no_display:
            path_row_hex = None
            if path_outcome.path_available:
                if wants_propagated and isinstance(prop_node_bytes, (bytes, bytearray)):
                    path_row_hex = bytes(prop_node_bytes).hex()
                else:
                    path_row_hex = delivery_hash_bytes.hex()
            self.db_upsert_lxmf_message(
                lxmf_message,
                context=ctx,
                path_finding_measure=reticulum_pathfinding.format_outbound_path_finding_measure(
                    path_outcome,
                ),
                path_row_hash_hex=path_row_hex,
            )

        # tell all websocket clients that old failed message was deleted so it can remove from ui
        if not no_display:
            await self.websocket_broadcast(
                {
                    "type": "lxmf_message_created",
                    "lxmf_message": convert_lxmf_message_to_dict(
                        lxmf_message,
                        include_attachments=False,
                        reticulum=getattr(self, "reticulum", None),
                        message_router=ctx.message_router,
                    ),
                },
            )

        # handle lxmf message progress loop without blocking or awaiting
        # otherwise other incoming websocket packets will not be processed until sending is complete
        # which results in the next message not showing up until the first message is finished
        if not no_display:
            AsyncUtils.run_async(
                self.handle_lxmf_message_progress(lxmf_message, context=ctx),
            )

        return lxmf_message

    async def send_reaction(
        self,
        destination_hash: str,
        target_message_hash: str,
        emoji: str,
        context=None,
    ) -> LXMF.LXMessage:
        ctx = context or self.current_context
        if not ctx:
            raise RuntimeError("No identity context available for sending reaction")
        return await self.send_message(
            destination_hash=destination_hash,
            content="",
            delivery_method="opportunistic",
            reaction_to_hash=target_message_hash,
            reaction_emoji=emoji,
            context=context,
        )

    # get hash of current icon appearance configuration
    def get_current_icon_hash(self, context=None):
        ctx = context or self.current_context
        if not ctx:
            return None

        name = ctx.config.lxmf_user_icon_name.get()
        fg = ctx.config.lxmf_user_icon_foreground_colour.get()
        bg = ctx.config.lxmf_user_icon_background_colour.get()

        if not all([name, fg, bg]):
            return None

        data = f"{name}|{fg}|{bg}"
        return hashlib.sha256(data.encode()).hexdigest()

    def process_incoming_telemetry(
        self,
        source_hash,
        telemetry_data,
        lxmf_message,
        timestamp_override=None,
        context=None,
    ):
        ctx = context or self.current_context
        if not ctx:
            return

        try:
            unpacked = Telemeter.from_packed(telemetry_data)
            if unpacked:
                timestamp = timestamp_override or (
                    unpacked["time"]["utc"] if "time" in unpacked else int(time.time())
                )
                # Remote-controlled timestamps: clamp to a sane window
                # around now so a peer cannot poison ordering with absurd
                # values or flood the UNIQUE(destination_hash, timestamp)
                # key space.
                now_ts = time.time()
                timestamp = min(
                    max(timestamp, now_ts - TELEMETRY_MAX_PAST_SEC),
                    now_ts + TELEMETRY_MAX_FUTURE_SEC,
                )

                # physical link info
                def _packet_metric(name):
                    try:
                        fn = getattr(getattr(self, "reticulum", None), name, None)
                        return fn(lxmf_message.hash) if fn else None
                    except Exception:
                        return None

                physical_link = {
                    "rssi": _packet_metric("get_packet_rssi"),
                    "snr": _packet_metric("get_packet_snr"),
                    "q": _packet_metric("get_packet_q"),
                }

                ctx.database.telemetry.upsert_telemetry(
                    destination_hash=source_hash,
                    timestamp=timestamp,
                    data=telemetry_data,
                    received_from=ctx.local_lxmf_destination.hexhash,
                    physical_link=physical_link,
                )
                ctx.database.telemetry.mark_response_received(source_hash)

                # broadcast telemetry update via websocket
                AsyncUtils.run_async(
                    self.websocket_broadcast(
                        {
                            "type": "lxmf.telemetry",
                            "destination_hash": source_hash,
                            "timestamp": timestamp,
                            "telemetry": unpacked,
                            "physical_link": physical_link,
                            "is_tracking": ctx.database.telemetry.is_tracking(
                                source_hash,
                            ),
                        },
                    ),
                )
        except Exception as e:
            print(f"Error processing incoming telemetry: {e}")

    def _resolve_location_for_telemetry(self):
        """Return coords for mesh telemetry auto-reply, or (None, None).

        Only explicit manual coordinates may be answered over LXMF. Browser
        geolocation is client-side only. Map default center must never be
        shipped as if it were the operator's location.
        """
        location_source = self.config.location_source.get()
        if location_source == "manual":
            lat = self.config.location_manual_lat.get()
            lon = self.config.location_manual_lon.get()
            return lat, lon
        return None, None

    def handle_telemetry_request(self, to_addr_hash: str):
        lat, lon = self._resolve_location_for_telemetry()

        if lat is None or lon is None:
            print(
                f"Cannot respond to telemetry request from {to_addr_hash}: No location set",
            )
            return

        try:
            location = {
                "latitude": float(lat),
                "longitude": float(lon),
                "altitude": 0,
                "speed": 0,
                "bearing": 0,
                "accuracy": 0,
                "last_update": int(time.time()),
            }

            telemetry_data = Telemeter.pack(location=location)

            AsyncUtils.run_async(
                self.send_message(
                    destination_hash=to_addr_hash,
                    content="",
                    telemetry_data=telemetry_data,
                    delivery_method="opportunistic",
                    no_display=False,
                ),
            )
        except Exception as e:
            print(f"Failed to respond to telemetry request: {e}")

    # updates lxmf message in database and broadcasts to websocket until it's delivered, or it fails
    async def handle_lxmf_message_progress(self, lxmf_message, context=None):
        ctx = context or self.current_context
        if not ctx:
            return

        # Dirty-check gate for the 1 Hz persistence below: an unconditional
        # update per tick costs one UPDATE plus a conversation-summary
        # rewrite per second for as long as a message is in flight (a slow
        # 5-minute outbound transfer was ~600 write transactions). The
        # websocket broadcast still runs every tick so UI progress bars
        # stay smooth; only the SQLite write is skipped when nothing
        # material changed. Loop-local on purpose: concurrent messages
        # each track their own last-persisted state, no shared state.
        last_persisted = None
        last_persist_key = None
        persist_key_since = None
        should_update_message = True
        while should_update_message:
            # The loop can outlive its identity: teardown closes the
            # context database and reload/recover can delete
            # getattr(self, "reticulum", None), so re-check liveness each iteration and
            # snapshot the instance instead of dereferencing the mutable
            # attribute mid-callback.
            if not ctx.running:
                break
            reticulum = getattr(self, "reticulum", None)
            try:
                terminal = is_lxmf_outbound_progress_terminal(lxmf_message)
                progress_pct = round(lxmf_message.progress * 100, 2)
                state = convert_lxmf_state_to_string(lxmf_message)
                delivery_attempts = lxmf_message.delivery_attempts
                next_delivery_attempt_at = getattr(
                    lxmf_message,
                    "next_delivery_attempt",
                    None,
                )
                method = convert_lxmf_method_to_string(lxmf_message)

                # Whole-percent progress floor: sub-percent movement is
                # broadcast but not persisted. State, delivery-attempt,
                # next-attempt and method changes always persist, as do
                # the first iteration and any terminal iteration.
                persist_key = (
                    state,
                    int(progress_pct),
                    delivery_attempts,
                    next_delivery_attempt_at,
                    method,
                )
                if last_persist_key is None or persist_key != last_persist_key:
                    last_persist_key = persist_key
                    persist_key_since = time.monotonic()
                elif (
                    not terminal
                    and persist_key_since is not None
                    and time.monotonic() - persist_key_since
                    >= self.LXMF_OUTBOUND_PROGRESS_STUCK_SECONDS
                ):
                    lxmf_message.state = LXMF.LXMessage.FAILED
                    terminal = True
                    state = "failed"
                if last_persisted is None or terminal or persist_key != last_persisted:
                    ctx.database.messages.update_lxmf_message_state(
                        message_hash=lxmf_message.hash.hex(),
                        state=state,
                        progress=progress_pct,
                        delivery_attempts=delivery_attempts,
                        next_delivery_attempt_at=next_delivery_attempt_at,
                        method=method,
                    )
                    last_persisted = persist_key
                self._maybe_store_path_at_send_for_lxmf(ctx, lxmf_message)

                msg_dict = convert_lxmf_message_to_dict(
                    lxmf_message,
                    include_attachments=False,
                    reticulum=reticulum,
                    message_router=ctx.message_router,
                )
                self._merge_stored_path_fields_from_db(
                    ctx,
                    lxmf_message.hash.hex(),
                    msg_dict,
                )

                await self.websocket_broadcast(
                    {
                        "type": "lxmf_message_state_updated",
                        "lxmf_message": msg_dict,
                    },
                )
            except Exception:
                # A torn-down context raises through the closed provider;
                # only keep polling while the identity is still live.
                if not ctx.running:
                    break
                raise

            # check if we should stop updating
            if is_lxmf_outbound_progress_terminal(lxmf_message):
                if terminal:
                    should_update_message = False
                # else: the transition happened mid-iteration, so this
                # iteration may have skipped the write. Loop once more
                # immediately (no sleep); the top-of-loop terminal check
                # then forces the final state to persist before exit.
            else:
                await asyncio.sleep(1)

    def _note_announce_timestamp(self) -> None:
        now = time.time()
        self.announce_timestamps.append(now)
        self.announce_timestamps = prune_announce_timestamps(
            self.announce_timestamps,
            now=now,
        )

    def on_telephone_announce_received(
        self,
        aspect,
        destination_hash,
        announced_identity,
        app_data,
        announce_packet_hash,
        context=None,
    ):
        """Handle lxst.telephony announces (synchronous Reticulum callback)."""
        ctx = context or self.current_context
        if not ctx or not ctx.running or not ctx.announce_manager or not ctx.database:
            return
        identity_hash = announced_identity.hash.hex()
        verdict = ctx.announce_manager.classify_announce(
            destination_hash,
            identity_hash,
        )
        if verdict == "blocked":
            logger.debug(
                "Dropping telephone announce from blocked source: %s",
                identity_hash,
            )
            _rns = getattr(self, "reticulum", None)
            if _rns is not None:
                _rns.drop_path(destination_hash)
            return

        if not ctx.announce_manager.is_storing_announce_for_aspect(aspect):
            return

        logger.debug(
            "Received an announce from %s for [lxst.telephony]",
            RNS.prettyhexrep(destination_hash),
        )

        # track announce timestamp
        self._note_announce_timestamp()

        if verdict == "background":
            ctx.announce_manager.upsert_announce(
                getattr(self, "reticulum", None),
                announced_identity,
                destination_hash,
                aspect,
                app_data,
                announce_packet_hash,
                defer=True,
            )
            self._broadcast_announce_event(
                self.build_pending_announce_dict(
                    aspect,
                    destination_hash,
                    announced_identity,
                    app_data,
                    announce_packet_hash,
                ),
            )
            return

        # upsert announce to database
        ctx.announce_manager.upsert_announce(
            getattr(self, "reticulum", None),
            announced_identity,
            destination_hash,
            aspect,
            app_data,
            announce_packet_hash,
        )

        # find announce from database
        announce = ctx.database.announces.get_announce_by_hash(destination_hash.hex())
        if not announce:
            return

        # send database announce to all websocket clients
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "announce",
                    "announce": self.convert_db_announce_to_dict(announce),
                },
            ),
        )

    def on_lxmf_announce_received(
        self,
        aspect,
        destination_hash,
        announced_identity,
        app_data,
        announce_packet_hash,
        context=None,
    ):
        """Handle lxmf.delivery announces (synchronous Reticulum callback)."""
        ctx = context or self.current_context
        if not ctx or not ctx.running or not ctx.announce_manager or not ctx.database:
            return

        # check if announced identity or its hash is missing
        if not announced_identity or not announced_identity.hash:
            logger.debug(
                "Dropping announce with missing identity or hash: %s",
                RNS.prettyhexrep(destination_hash),
            )
            return

        # check if source is blocked - drop announce and path if blocked
        identity_hash = announced_identity.hash.hex()
        verdict = ctx.announce_manager.classify_announce(
            destination_hash,
            identity_hash,
        )
        if verdict == "blocked":
            logger.debug(
                "Dropping announce from blocked source: %s",
                identity_hash,
            )
            _rns = getattr(self, "reticulum", None)
            if _rns is not None:
                _rns.drop_path(destination_hash)
            return

        if not ctx.announce_manager.is_storing_announce_for_aspect(aspect):
            return

        logger.debug(
            "Received an announce from %s for [lxmf.delivery]",
            RNS.prettyhexrep(destination_hash),
        )

        # track announce timestamp
        self._note_announce_timestamp()

        if verdict == "background":
            ctx.announce_manager.upsert_announce(
                getattr(self, "reticulum", None),
                announced_identity,
                destination_hash,
                aspect,
                app_data,
                announce_packet_hash,
                defer=True,
            )
            self._broadcast_announce_event(
                self.build_pending_announce_dict(
                    aspect,
                    destination_hash,
                    announced_identity,
                    app_data,
                    announce_packet_hash,
                ),
            )
            return

        # upsert announce to database
        ctx.announce_manager.upsert_announce(
            getattr(self, "reticulum", None),
            announced_identity,
            destination_hash,
            aspect,
            app_data,
            announce_packet_hash,
        )

        # find announce from database
        announce = ctx.database.announces.get_announce_by_hash(destination_hash.hex())
        if not announce:
            return

        # send database announce to all websocket clients
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "announce",
                    "announce": self.convert_db_announce_to_dict(announce),
                },
            ),
        )

        # resend all failed messages that were intended for this destination
        if ctx.config.auto_resend_failed_messages_when_announce_received.get():
            try:
                path_ready = RNS.Transport.has_path(destination_hash)
            except Exception:
                path_ready = False
            if path_ready:
                AsyncUtils.run_async(
                    self.resend_failed_messages_for_destination(
                        destination_hash.hex(),
                        context=ctx,
                    ),
                )

    def on_lxmf_propagation_announce_received(
        self,
        aspect,
        destination_hash,
        announced_identity,
        app_data,
        announce_packet_hash,
        context=None,
    ):
        """Handle lxmf.propagation announces (synchronous Reticulum callback)."""
        ctx = context or self.current_context
        if not ctx or not ctx.running or not ctx.announce_manager or not ctx.database:
            return

        if not announced_identity or not announced_identity.hash:
            logger.debug(
                "Dropping propagation announce with missing identity or hash: %s",
                RNS.prettyhexrep(destination_hash),
            )
            return

        verdict = ctx.announce_manager.classify_announce(
            destination_hash,
            getattr(announced_identity, "hash", None),
        )
        if verdict == "blocked":
            _rns = getattr(self, "reticulum", None)
            if _rns is not None:
                _rns.drop_path(destination_hash)
            return

        if not ctx.announce_manager.is_storing_announce_for_aspect(aspect):
            return

        logger.debug(
            "Received an announce from %s for [lxmf.propagation]",
            RNS.prettyhexrep(destination_hash),
        )

        # track announce timestamp
        self._note_announce_timestamp()

        if verdict == "background":
            ctx.announce_manager.upsert_announce(
                getattr(self, "reticulum", None),
                announced_identity,
                destination_hash,
                aspect,
                app_data,
                announce_packet_hash,
                defer=True,
            )
            self._broadcast_announce_event(
                self.build_pending_announce_dict(
                    aspect,
                    destination_hash,
                    announced_identity,
                    app_data,
                    announce_packet_hash,
                ),
            )
            return

        # upsert announce to database
        ctx.announce_manager.upsert_announce(
            getattr(self, "reticulum", None),
            announced_identity,
            destination_hash,
            aspect,
            app_data,
            announce_packet_hash,
        )

        # find announce from database
        announce = ctx.database.announces.get_announce_by_hash(destination_hash.hex())
        if not announce:
            return

        # send database announce to all websocket clients
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "announce",
                    "announce": self.convert_db_announce_to_dict(announce),
                },
            ),
        )

    # resends all messages that previously failed to send to the provided destination hash
    async def resend_failed_messages_for_destination(
        self,
        destination_hash: str,
        context=None,
    ):
        ctx = context or self.current_context
        if not ctx:
            return

        identity_key = ""
        try:
            if ctx.identity is not None and getattr(ctx.identity, "hash", None):
                identity_key = ctx.identity.hash.hex()
        except Exception:
            identity_key = destination_hash

        lock = self._auto_resend_coordinator.lock_for(identity_key, destination_hash)
        async with lock:
            lookup_hash = destination_hash
            try:
                resolved = self.get_lxmf_destination_hash_for_identity_hash(
                    destination_hash,
                )
                if isinstance(resolved, str) and resolved.strip():
                    lookup_hash = resolved.strip()
            except Exception:
                lookup_hash = destination_hash

            failed_messages = ctx.database.messages.get_failed_messages_for_destination(
                lookup_hash,
            )
            now = time.time()
            resent = 0
            budget_skipped = 0

            for failed_message in failed_messages:
                try:
                    message_hash = failed_message.get("hash")
                    if not message_hash:
                        continue

                    if should_skip_for_budget(
                        failed_message.get("fields"),
                        max_attempts=MAX_AUTO_RESEND_ATTEMPTS,
                    ):
                        budget_skipped += 1
                        continue

                    if ctx.database.messages.has_recent_outbound_with_content(
                        lookup_hash,
                        failed_message.get("content"),
                        within_seconds=RECENT_SAME_CONTENT_SECONDS,
                        now=now,
                    ):
                        continue

                    fields = parse_fields_dict(failed_message.get("fields"))
                    if is_feature_only_message(
                        failed_message.get("content"),
                        failed_message.get("title"),
                        fields,
                    ) and not ctx.database.messages.has_incoming_feature_message(
                        lookup_hash,
                    ):
                        # Feature-only payloads (commands, reactions,
                        # telemetry) are meaningless to peers that never
                        # sent one back; do not spend resend attempts.
                        continue

                    allow_attachments = ctx.config.allow_auto_resending_failed_messages_with_attachments.get()
                    if not allow_attachments and fields_have_attachments(fields):
                        print(
                            "Not resending failed message with attachments, as setting is disabled",
                        )
                        continue

                    claimed = (
                        ctx.database.messages.try_claim_failed_message_for_auto_resend(
                            message_hash,
                            cooldown_until=cooldown_until(
                                now,
                                seconds=AUTO_RESEND_COOLDOWN_SECONDS,
                            ),
                            now=now,
                        )
                    )
                    if not claimed:
                        continue

                    # Count the attempt before parsing fields: a malformed
                    # attachment must still spend resend budget, or it gets
                    # reclaimed forever.
                    attempt = next_attempt_count(failed_message.get("fields"))
                    ctx.database.messages.set_message_fields_json(
                        message_hash,
                        fields_with_auto_resend_count(
                            failed_message.get("fields"),
                            attempt,
                        ),
                    )

                    # parse image field
                    image_field = None
                    if "image" in fields and isinstance(fields.get("image"), dict):
                        image_field = LxmfImageField(
                            fields["image"]["image_type"],
                            base64.b64decode(fields["image"]["image_bytes"]),
                        )

                    # parse audio field
                    audio_field = None
                    if "audio" in fields and isinstance(fields.get("audio"), dict):
                        audio_field = LxmfAudioField(
                            fields["audio"]["audio_mode"],
                            base64.b64decode(fields["audio"]["audio_bytes"]),
                        )

                    # parse file attachments field
                    file_attachments_field = None
                    if "file_attachments" in fields and isinstance(
                        fields.get("file_attachments"),
                        list,
                    ):
                        file_attachments = [
                            LxmfFileAttachment(
                                file_attachment["file_name"],
                                base64.b64decode(file_attachment["file_bytes"]),
                            )
                            for file_attachment in fields["file_attachments"]
                            if isinstance(file_attachment, dict)
                        ]
                        file_attachments_field = LxmfFileAttachmentsField(
                            file_attachments,
                        )

                    # send new message with failed message content. Title
                    # and timestamp carry over so a payload that rebuilds
                    # identically keeps the original message hash and
                    # dedupes at receivers and propagation nodes.
                    new_message = await self.send_message(
                        failed_message["destination_hash"],
                        failed_message["content"],
                        image_field=image_field,
                        audio_field=audio_field,
                        file_attachments_field=file_attachments_field,
                        title=failed_message.get("title") or "",
                        timestamp=failed_message.get("timestamp"),
                        context=ctx,
                    )

                    # Only drop the old failed row after a replacement was queued.
                    if (
                        new_message is None
                        or getattr(new_message, "hash", None) is None
                    ):
                        continue

                    new_hash = new_message.hash.hex()

                    if new_hash != message_hash:
                        ctx.database.messages.delete_lxmf_message_by_hash(message_hash)

                        # tell all websocket clients that old failed message was deleted so it can remove from ui
                        await self.websocket_broadcast(
                            {
                                "type": "lxmf_message_deleted",
                                "hash": message_hash,
                            },
                        )
                    else:
                        # An identical resend carries the original hash. The
                        # upsert's terminal-state guard keeps the row marked
                        # failed, so replace it to reopen delivery tracking.
                        ctx.database.messages.delete_lxmf_message_by_hash(message_hash)
                        self.db_upsert_lxmf_message(new_message, context=ctx)

                    ctx.database.messages.set_auto_resend_count_on_message(
                        new_hash,
                        attempt,
                    )
                    resent += 1

                except Exception as e:
                    print("Error resending failed message: " + str(e))

            if resent:
                logger.debug(
                    "Auto-resend dispatched %d failed message(s) to %s",
                    resent,
                    destination_hash,
                )
            if budget_skipped:
                # Rate limited per destination so a busy announce peer does
                # not turn one stuck mailbox into a log flood.
                key = "lxmf:" + destination_hash
                last = self._auto_resend_warned_at.get(key, float("-inf"))
                if time.time() - last >= 300.0:
                    if len(self._auto_resend_warned_at) > 512:
                        self._auto_resend_warned_at.clear()
                    self._auto_resend_warned_at[key] = time.time()
                    logger.warning(
                        "Auto-resend budget exhausted for %d message(s) to %s, "
                        "manual retry required",
                        budget_skipped,
                        destination_hash,
                    )

    def on_rrc_hub_announce_received(
        self,
        aspect,
        destination_hash,
        announced_identity,
        app_data,
        announce_packet_hash,
        context=None,
    ):
        """Handle Relay Chat rrc.hub announces for hub discovery."""
        ctx = context or self.current_context
        if not ctx or not ctx.running or not ctx.announce_manager or not ctx.database:
            return
        if ctx.config and not ctx.config.rrc_enabled.get():
            return

        identity_hash = announced_identity.hash.hex()
        verdict = ctx.announce_manager.classify_announce(
            destination_hash,
            identity_hash,
        )
        if verdict == "blocked":
            logger.debug(
                "Dropping rrc.hub announce from blocked source: %s",
                identity_hash,
            )
            _rns = getattr(self, "reticulum", None)
            if _rns is not None:
                _rns.drop_path(destination_hash)
            return

        # A fresh announce proves the hub is still on the network. Let a
        # configured hub reset its reconnect backoff so recovery is quick
        # once a previously unreachable hub comes back.
        rrc = ctx.rrc_manager
        if rrc is not None and ctx is self.current_context:
            with contextlib.suppress(Exception):
                hub = rrc.find_hub_by_hex(destination_hash.hex())
                if hub is not None:
                    hub.note_hub_announce()

        if not ctx.announce_manager.is_storing_announce_for_aspect(aspect):
            return

        logger.debug(
            "Received an announce from %s for [rrc.hub]",
            RNS.prettyhexrep(destination_hash),
        )

        self._note_announce_timestamp()

        if verdict == "background":
            ctx.announce_manager.upsert_announce(
                getattr(self, "reticulum", None),
                announced_identity,
                destination_hash,
                aspect,
                app_data,
                announce_packet_hash,
                defer=True,
            )
            self._broadcast_announce_event(
                self.build_pending_announce_dict(
                    aspect,
                    destination_hash,
                    announced_identity,
                    app_data,
                    announce_packet_hash,
                ),
            )
            return

        ctx.announce_manager.upsert_announce(
            getattr(self, "reticulum", None),
            announced_identity,
            destination_hash,
            aspect,
            app_data,
            announce_packet_hash,
        )

        announce = ctx.database.announces.get_announce_by_hash(destination_hash.hex())
        if not announce:
            return

        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "announce",
                    "announce": self.convert_db_announce_to_dict(announce),
                },
            ),
        )

    def on_nomadnet_node_announce_received(
        self,
        aspect,
        destination_hash,
        announced_identity,
        app_data,
        announce_packet_hash,
        context=None,
    ):
        """Handle nomadnetwork.node announces (synchronous Reticulum callback)."""
        ctx = context or self.current_context
        if not ctx or not ctx.running or not ctx.announce_manager or not ctx.database:
            return

        # check if source is blocked - drop announce and path if blocked
        identity_hash = announced_identity.hash.hex()
        verdict = ctx.announce_manager.classify_announce(
            destination_hash,
            identity_hash,
        )
        if verdict == "blocked":
            logger.debug(
                "Dropping announce from blocked source: %s",
                identity_hash,
            )
            _rns = getattr(self, "reticulum", None)
            if _rns is not None:
                _rns.drop_path(destination_hash)
            return

        if not ctx.announce_manager.is_storing_announce_for_aspect(aspect):
            return

        logger.debug(
            "Received an announce from %s for [nomadnetwork.node]",
            RNS.prettyhexrep(destination_hash),
        )

        # track announce timestamp
        self._note_announce_timestamp()

        if verdict == "background":
            ctx.announce_manager.upsert_announce(
                getattr(self, "reticulum", None),
                announced_identity,
                destination_hash,
                aspect,
                app_data,
                announce_packet_hash,
                defer=True,
            )
            self._broadcast_announce_event(
                self.build_pending_announce_dict(
                    aspect,
                    destination_hash,
                    announced_identity,
                    app_data,
                    announce_packet_hash,
                ),
            )
            self.queue_crawler_task(
                destination_hash.hex(),
                ctx.config.nomad_default_page_path.get() or "/page/index.mu",
                context=ctx,
            )
            return

        # upsert announce to database
        ctx.announce_manager.upsert_announce(
            getattr(self, "reticulum", None),
            announced_identity,
            destination_hash,
            aspect,
            app_data,
            announce_packet_hash,
        )

        # find announce from database
        announce = ctx.database.announces.get_announce_by_hash(destination_hash.hex())
        if not announce:
            return

        # send database announce to all websocket clients
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "announce",
                    "announce": self.convert_db_announce_to_dict(announce),
                },
            ),
        )

        self.queue_crawler_task(
            destination_hash.hex(),
            ctx.config.nomad_default_page_path.get() or "/page/index.mu",
            context=ctx,
        )

    def on_map_data_announce_received(
        self,
        aspect,
        destination_hash,
        announced_identity,
        app_data,
        announce_packet_hash,
        context=None,
    ):
        """Handle map-data-v1 announces (synchronous Reticulum callback)."""
        ctx = context or self.current_context
        if not ctx or not ctx.running or not ctx.announce_manager or not ctx.database:
            return
        if not announced_identity or not announced_identity.hash:
            return
        identity_hash = announced_identity.hash.hex()
        verdict = ctx.announce_manager.classify_announce(
            destination_hash,
            identity_hash,
        )
        if verdict == "blocked":
            _rns = getattr(self, "reticulum", None)
            if _rns is not None:
                _rns.drop_path(destination_hash)
            return
        if not ctx.announce_manager.is_storing_announce_for_aspect(aspect):
            return
        logger.debug(
            "Received an announce from %s for [map-data-v1]",
            RNS.prettyhexrep(destination_hash),
        )
        self._note_announce_timestamp()
        if verdict == "background":
            ctx.announce_manager.upsert_announce(
                getattr(self, "reticulum", None),
                announced_identity,
                destination_hash,
                aspect,
                app_data,
                announce_packet_hash,
                defer=True,
            )
            self._broadcast_announce_event(
                self.build_pending_announce_dict(
                    aspect,
                    destination_hash,
                    announced_identity,
                    app_data,
                    announce_packet_hash,
                ),
            )
            return
        ctx.announce_manager.upsert_announce(
            getattr(self, "reticulum", None),
            announced_identity,
            destination_hash,
            aspect,
            app_data,
            announce_packet_hash,
        )
        announce = ctx.database.announces.get_announce_by_hash(destination_hash.hex())
        if not announce:
            return
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "announce",
                    "announce": self.convert_db_announce_to_dict(announce),
                },
            ),
        )

    def _has_running_local_page_node(self, destination_hash) -> bool:
        """Return whether the hash belongs to a running local page node."""
        for node in self.page_node_manager.nodes.values():
            if not node.running or not node.destination:
                continue
            if node.destination.hash == destination_hash:
                return True
        return False

    def _try_serve_local_page_node(
        self,
        destination_hash,
        page_path,
        request_data=None,
        link_id=None,
        remote_identity=None,
    ):
        """Serve a page from disk when the hash matches a local page node.

        Returns the page content string, or None.
        """
        for node in self.page_node_manager.nodes.values():
            if not node.running or not node.destination:
                continue
            if node.destination.hash == destination_hash:
                # Match remote dispatch: only "/page/<name>" resolves.
                # Any other prefix or nested path must fall through and
                # fail the same way an unregistered request path would.
                path = page_path
                hash_prefix = f"{destination_hash.hex()}:"
                if path.startswith(hash_prefix):
                    path = path[len(hash_prefix) :]
                page_name = path.lstrip("/")
                if not page_name.startswith("page/"):
                    return None
                page_name = page_name[len("page/") :]
                if not page_name or "/" in page_name or "\\" in page_name:
                    return None
                raw = node.serve_page_content(
                    page_name,
                    data=request_data,
                    link_id=link_id,
                    remote_identity=remote_identity,
                )
                if raw is None:
                    return None
                return raw.decode("utf-8", errors="replace")
        return None

    def _extract_page_file_links(self, page_content: str) -> set[str]:
        """Return file paths referenced by a Nomad page for image grants."""
        if not isinstance(page_content, str):
            return set()
        links = set()
        # Match "hash:/media/..." and "hash:/file/..." image links.
        pattern = re.compile(
            r"(?:[a-f0-9]{32})?:/(?:media|file)/([^\s)`\"'\\]+\.(?:webp|png|jpe?g|bmp|gif|tiff))",
            re.IGNORECASE,
        )
        for m in pattern.finditer(page_content):
            path = m.group(1)
            if not path or ".." in path:
                continue
            links.add(path)
        return links

    @staticmethod
    def _page_file_grant_key(client, *, create: bool = True):
        # CPython recycles id() once a WebSocketResponse is collected, so a
        # new socket could inherit stale grants within the TTL. Grants are
        # keyed by the random token init_client_runtime stamps at upgrade.
        # the lazy fallback covers clients that bypassed it.
        token = getattr(client, "_meshchatx_page_grant_token", None)
        if not token:
            if not create:
                return id(client)
            token = secrets.token_hex(16)
            try:
                client._meshchatx_page_grant_token = token
            except (AttributeError, TypeError):
                return id(client)
        return token

    def _register_page_file_grant(
        self,
        client,
        destination_hash: bytes,
        page_path: str,
        page_content: str,
        ttl: float = 300,
    ) -> None:
        """Remember the files a client is allowed to fetch from a page."""
        key = self._page_file_grant_key(client)
        now = time.time()
        # Prune expired entries and old clients.
        self._page_file_grants = {
            k: v for k, v in self._page_file_grants.items() if v.get("expires", 0) > now
        }
        grant = self._page_file_grants.setdefault(
            key,
            {"expires": now + ttl, "destinations": {}},
        )
        grant["expires"] = now + ttl
        destinations = grant.setdefault("destinations", {})
        # Bound per-client grant state: a crawler-scripted client must not
        # grow this dict forever within the TTL.
        while len(destinations) >= 64 and destination_hash.hex() not in destinations:
            destinations.pop(next(iter(destinations)))
        dest_pages = destinations.setdefault(destination_hash.hex(), {})
        norm_path = self._normalize_grant_page_path(destination_hash, page_path)
        while len(dest_pages) >= 64 and norm_path not in dest_pages:
            dest_pages.pop(next(iter(dest_pages)))
        dest_pages[norm_path] = self._extract_page_file_links(page_content)

    def _clear_active_downloads_for_client(self, client) -> None:
        """Cancel nomad downloads whose callbacks would hit a dead client."""
        for download_id, downloader in list(self.active_downloads.items()):
            if getattr(downloader, "_meshchatx_client", None) is not client:
                continue
            self.active_downloads.pop(download_id, None)
            cancel = getattr(downloader, "cancel", None)
            if callable(cancel):
                with contextlib.suppress(Exception):
                    cancel()

    def _clear_page_file_grants_for_client(self, client) -> None:
        """Drop all page-file grants held by a disconnected client."""
        self._page_file_grants.pop(
            self._page_file_grant_key(client, create=False),
            None,
        )

    @staticmethod
    def _normalize_grant_page_path(destination_hash: bytes, page_path: str) -> str:
        """Strip the "hash:" prefix the frontend sends inside page_path."""
        prefix = f"{destination_hash.hex()}:"
        if page_path.startswith(prefix):
            return page_path[len(prefix) :]
        return page_path

    def _check_page_file_grant(
        self,
        client,
        destination_hash: bytes,
        page_path: str,
        file_path: str,
    ) -> bool:
        """Check whether a client may fetch a file from a recently loaded page."""
        key = self._page_file_grant_key(client, create=False)
        grant = self._page_file_grants.get(key)
        if not grant or grant.get("expires", 0) <= time.time():
            return False
        by_dest = grant.get("destinations", {})
        by_page = by_dest.get(destination_hash.hex(), {}).get(
            self._normalize_grant_page_path(destination_hash, page_path)
        )
        if not by_page:
            return False
        name = file_path.lstrip("/")
        if name.startswith("media/"):
            name = name.removeprefix("media/")
        elif name.startswith("file/"):
            name = name.removeprefix("file/")
        return name in by_page

    def _try_serve_local_page_node_file(
        self,
        destination_hash,
        file_path,
        *,
        client=None,
        page_path=None,
        request_data=None,
    ):
        """Serve a file from disk when the hash matches a local page node.

        Returns (file_name, file_bytes), or None.
        """
        # Image downloads must be tied to a recently loaded page grant.
        if isinstance(request_data, dict) and request_data.get("image_id") is not None:
            if client is None or page_path is None:
                return None
            if not self._check_page_file_grant(
                client, destination_hash, page_path, file_path
            ):
                return None

        for node in self.page_node_manager.nodes.values():
            if not node.running or not node.destination:
                continue
            if node.destination.hash == destination_hash:
                # Match remote dispatch: only "/media/<name>" and
                # "/file/<name>" resolve. Any other prefix or nested path
                # must fail the same way it would on a remote node.
                path = file_path
                hash_prefix = f"{destination_hash.hex()}:"
                if path.startswith(hash_prefix):
                    path = path[len(hash_prefix) :]
                if path.startswith("/media/"):
                    return node.serve_media(path)
                file_name = path.lstrip("/")
                if not file_name.startswith("file/"):
                    return None
                file_name = file_name[len("file/") :]
                if not file_name or "/" in file_name or "\\" in file_name:
                    return None
                return node.read_hosted_file(file_name)
        return None

    def _register_local_page_node_announce(self, node):
        """Insert a synthetic announce for a local page node into the database.

        Ensures the node appears in the NomadNet announce list without RNS loopback.
        """
        ctx = self.current_context
        if not ctx or not ctx.running or not ctx.announce_manager or not ctx.database:
            return
        if not node.destination or not node.identity:
            return
        destination_hash = node.destination.hash
        aspect = "nomadnetwork.node"
        app_data = node.name.encode("utf-8")
        ctx.announce_manager.upsert_announce(
            getattr(self, "reticulum", None),
            node.identity,
            destination_hash,
            aspect,
            app_data,
            None,
            force_store=True,
        )
        announce = ctx.database.announces.get_announce_by_hash(destination_hash.hex())
        if announce:
            AsyncUtils.run_async(
                self.websocket_broadcast(
                    {
                        "type": "announce",
                        "announce": self.convert_db_announce_to_dict(announce),
                    },
                ),
            )

    # queues a crawler task for the provided destination and path
    def queue_crawler_task(
        self,
        destination_hash: str,
        page_path: str,
        context=None,
        force: bool = False,
    ):
        ctx = context or self.current_context
        if not ctx:
            return
        if limited_bandwidth_enabled(ctx.config):
            return
        crawler = getattr(ctx, "crawler_manager", None)
        if crawler and not force and not ctx.config.crawler_enabled.get():
            return
        if crawler:
            crawler.queue_if_allowed(
                destination_hash,
                page_path,
                depth=0,
                announced_recently=True,
                force=force,
            )
            return
        ctx.database.misc.upsert_crawl_task(destination_hash, page_path)

    # gets the custom display name a user has set for the provided destination hash
    def get_custom_destination_display_name(self, destination_hash: str):
        db_destination_display_name = self.database.announces.get_custom_display_name(
            destination_hash,
        )
        if db_destination_display_name is not None:
            return db_destination_display_name

        return None

    # get name to show for an lxmf conversation (from most recent announce app data)
    def get_lxmf_conversation_name(
        self,
        destination_hash,
        default_name: str | None = "Anonymous Peer",
    ):
        # Optimized to fetch only the needed announce
        lxmf_announce = self.database.announces.get_announce_by_hash(destination_hash)

        # if app data is available in database, it should be base64 encoded text that was announced
        # we will return the parsed lxmf display name as the conversation name
        announced = None
        if lxmf_announce is not None and lxmf_announce["app_data"] is not None:
            announced = parse_lxmf_display_name(
                app_data_base64=lxmf_announce["app_data"],
                default_value=None,
            )
        contact_name = None
        try:
            contact = self.database.contacts.get_contact_by_identity_hash(
                destination_hash,
            )
            if contact:
                contact_name = contact["name"]
        except Exception:
            contact_name = None
        return prefer_known_lxmf_display_name(
            announced,
            contact_name=contact_name,
            default=default_name or "Anonymous Peer",
        )

    # reads the lxmf display name from the provided base64 app data

    # returns true if the conversation has messages newer than the last read at timestamp
    def is_lxmf_conversation_unread(self, destination_hash):
        return self.database.messages.is_conversation_unread(destination_hash)

    # returns number of messages that failed to send in a conversation
    def lxmf_conversation_failed_messages_count(self, destination_hash: str):
        return self.database.messages.get_failed_messages_count(destination_hash)

    # find an interface by name
    @staticmethod
    def find_interface_by_name(name: str):
        for interface in RNS.Transport.interfaces:
            interface_name = str(interface)
            if name == interface_name:
                return interface

        return None


def _maybe_run_embedded_module():
    """Re-enter a bundled Python module from a frozen MeshChatX executable.

    Desktop builds set sys.executable to MeshChatX itself, so
    python -m … cannot be used to start tools like rnsh. Callers pass
    --meshchatx-run-module <dotted.name> followed by that module's argv.
    """
    marker = "--meshchatx-run-module"
    if len(sys.argv) < 3 or sys.argv[1] != marker:
        return False
    module_name = sys.argv[2]
    if not module_name or module_name.startswith("-"):
        print(
            f"error: {marker} requires a module name",
            file=sys.stderr,
        )
        raise SystemExit(2)
    sys.argv = [sys.argv[0], *sys.argv[3:]]
    runpy.run_module(module_name, run_name="__main__", alter_sys=True)
    return True


# class to manage config stored in database
def main():
    from meshchatx.src.backend.profile_permissions import apply_process_umask

    apply_process_umask()

    if _maybe_run_embedded_module():
        return

    # Windows: mirror Linux Landlock by supervising the real process in an
    # AppContainer when requested. The desktop shell already enters via the launcher
    # module. Skip when already inside the container or when this process is
    # the launcher supervisor (MESHCHAT_APPCONTAINER_LAUNCHER=1).
    # One-shot CLI diagnostics and backup tools run in-process so CI and
    # operators are not blocked on CreateProcess into an AppContainer.
    _oneshot_cli_flags = (
        "--self-check",
        "--reset-password",
        "--backup-db",
        "--restore-db",
        "--restore-from-snapshot",
        "--list-backups",
        "--export-backup",
        "--help",
        "-h",
        "--version",
    )
    if (
        sys.platform == "win32"
        and appcontainer_requested()
        and not is_appcontainer_child()
        and (env_str("MESHCHAT_APPCONTAINER_LAUNCHER") or "").strip()
        not in (
            "1",
            "true",
            "yes",
            "on",
        )
        and not any(flag in sys.argv for flag in _oneshot_cli_flags)
    ):
        from meshchatx.src.backend.appcontainer_launcher import run_launcher

        os.environ.update({"MESHCHAT_APPCONTAINER_LAUNCHER": "1"})
        raise SystemExit(run_launcher(sys.argv[1:]))

    # Initialize crash recovery system early to catch startup errors
    recovery = CrashRecovery()
    recovery.install()
    # Broken-pipe writes (I2P SAM keepalives, dropped TCP peers) must raise
    # EPIPE into Python, not kill the process via the default SIGPIPE action.
    from meshchatx.src.backend.lifecycle.signal_shutdown import ignore_sigpipe

    ignore_sigpipe()
    raise_nofile_soft_limit()
    install_rns_panic_containment()
    install_shared_instance_rpc_deadline()
    install_shared_instance_rpc_backlog()
    install_bounded_ratchet_persist()

    env = MeshchatEnv.load()
    parser = argparse.ArgumentParser(description="ReticulumMeshChat")
    parser.add_argument(
        "--host",
        nargs="?",
        default=env.host,
        type=str,
        help="The address the web server should listen on. Can also be set via MESHCHAT_HOST environment variable.",
    )
    parser.add_argument(
        "--port",
        nargs="?",
        default=env.port,
        type=int,
        help="The port the web server should listen on. Can also be set via MESHCHAT_PORT environment variable.",
    )
    parser.add_argument(
        "--extra-listen-host",
        action="append",
        default=[],
        type=str,
        help="Additional address the web server should listen on besides --host (repeatable). Refused unless HTTPS is active and authentication with a password is enabled.",
    )
    # If we are running from a frozen application (AppImage, EXE, etc),
    # we should default to headless mode unless explicitly requested.
    is_frozen = getattr(sys, "frozen", False)
    # env_bool keeps MESHCHAT_HEADLESS=0 able to override the frozen default.
    default_headless = env_bool("MESHCHAT_HEADLESS", is_frozen)

    parser.add_argument(
        "--headless",
        action="store_true",
        default=default_headless,
        help="Web browser will not automatically launch when this flag is passed. Can also be set via MESHCHAT_HEADLESS environment variable.",
    )
    parser.add_argument(
        "--identity-file",
        type=str,
        default=env.identity_file,
        help="Path to a Reticulum Identity file to use as your LXMF address. Can also be set via MESHCHAT_IDENTITY_FILE environment variable.",
    )
    parser.add_argument(
        "--identity-base64",
        type=str,
        default=env.identity_base64,
        help="A base64 encoded Reticulum Identity to use as your LXMF address. Can also be set via MESHCHAT_IDENTITY_BASE64 environment variable.",
    )
    parser.add_argument(
        "--identity-base32",
        type=str,
        default=env.identity_base32,
        help="A base32 encoded Reticulum Identity to use as your LXMF address. Can also be set via MESHCHAT_IDENTITY_BASE32 environment variable.",
    )
    parser.add_argument(
        "--generate-identity-file",
        type=str,
        help="Generates and saves a new Reticulum Identity to the provided file path and then exits.",
    )
    parser.add_argument(
        "--generate-identity-base64",
        action="store_true",
        help="Outputs a randomly generated Reticulum Identity as base64 and then exits.",
    )
    parser.add_argument(
        "--auto-recover",
        action="store_true",
        default=env.auto_recover,
        help="Attempt to automatically recover the SQLite database on startup before serving the app. Can also be set via MESHCHAT_AUTO_RECOVER environment variable.",
    )
    parser.add_argument(
        "--auth",
        action="store_true",
        default=env.auth,
        help="Enable basic authentication for the web interface. Can also be set via MESHCHAT_AUTH environment variable.",
    )
    parser.add_argument(
        "--demo",
        action="store_true",
        default=env.demo_mode,
        help="Public demo mode: read-only mesh and blocked API mutations. Can also be set via MESHCHAT_DEMO_MODE environment variable.",
    )
    parser.add_argument(
        "--no-https",
        action="store_true",
        default=env.no_https,
        help="Disable HTTPS and use HTTP instead. Can also be set via MESHCHAT_NO_HTTPS environment variable.",
    )
    parser.add_argument(
        "--ssl-cert",
        type=str,
        default=env.ssl_cert,
        metavar="PATH",
        help="Path to PEM TLS certificate. Use with --ssl-key (or MESHCHAT_SSL_KEY). Overrides the default identity storage ssl/cert.pem.",
    )
    parser.add_argument(
        "--ssl-key",
        type=str,
        default=env.ssl_key,
        metavar="PATH",
        help="Path to PEM TLS private key. Use with --ssl-cert (or MESHCHAT_SSL_CERT). Overrides the default identity storage ssl/key.pem.",
    )
    parser.add_argument(
        "--no-crash-recovery",
        action="store_true",
        default=env.no_crash_recovery,
        help="Disable the crash recovery and diagnostic system. Can also be set via MESHCHAT_NO_CRASH_RECOVERY environment variable.",
    )
    parser.add_argument(
        "--backup-db",
        type=str,
        help="Create a database backup zip at the given path and exit.",
    )
    parser.add_argument(
        "--list-backups",
        action="store_true",
        help="List automatic database backups in storage (JSON) and exit.",
    )
    parser.add_argument(
        "--export-backup",
        nargs="*",
        default=None,
        metavar="ARG",
        help=(
            "Export a backup and exit. One argument: write a new zip to PATH. "
            "Two arguments: copy backup NAME from storage to DEST."
        ),
    )
    parser.add_argument(
        "--restore-db",
        type=str,
        help="Restore the database from the given path (zip or db file) and exit.",
    )
    parser.add_argument(
        "--data-dir",
        type=str,
        default=env.data_dir,
        help=(
            "Portable data root: uses <dir>/storage and <dir>/.reticulum when "
            "--storage-dir and --reticulum-config-dir are not set. "
            "Can also be set via MESHCHAT_DATA_DIR."
        ),
    )
    parser.add_argument(
        "--reticulum-config-dir",
        type=str,
        default=env.reticulum_config_dir,
        help="Path to a Reticulum config directory for the RNS stack to use (e.g: ~/.reticulum). Can also be set via MESHCHAT_RETICULUM_CONFIG_DIR environment variable.",
    )
    parser.add_argument(
        "--storage-dir",
        type=str,
        default=env.storage_dir,
        help="Path to a directory for storing databases and config files (default: ./storage). Can also be set via MESHCHAT_STORAGE_DIR environment variable.",
    )
    parser.add_argument(
        "--public-dir",
        type=str,
        default=env.public_dir,
        help="Path to the directory containing the frontend static files (default: bundled public folder). Can also be set via MESHCHAT_PUBLIC_DIR environment variable.",
    )
    parser.add_argument(
        "--gitea-base-url",
        type=str,
        default=env.gitea_base_url,
        help="Base URL for Gitea instance. Can also be set via MESHCHAT_GITEA_BASE_URL environment variable.",
    )
    parser.add_argument(
        "--test-exception-message",
        type=str,
        help="Throws an exception. Used for testing the desktop error dialog",
    )
    parser.add_argument(
        "args",
        nargs=argparse.REMAINDER,
    )  # allow unknown command line args
    parser.add_argument(
        "--emergency",
        action="store_true",
        help="Start in emergency mode (no database, LXMF and peer announces only). Can also be set via MESHCHAT_EMERGENCY environment variable.",
        default=env.emergency,
    )

    parser.add_argument(
        "--rns-log-level",
        type=str,
        default=None,
        metavar="LEVEL",
        help=(
            "Reticulum (RNS) stack log level: none, critical, error, warning, notice, "
            "verbose, debug, extreme, or a numeric level. "
            "When set, overrides MESHCHAT_RNS_LOG_LEVEL."
        ),
    )

    parser.add_argument(
        "--restore-from-snapshot",
        type=str,
        help="Restore the database from a specific snapshot name or path on startup.",
        default=env.restore_snapshot,
    )

    parser.add_argument(
        "--reset-password",
        action="store_true",
        default=env.reset_password,
        help="Clear the stored password hash on startup so a new password can be set via the web UI. Can also be set via MESHCHAT_RESET_PASSWORD environment variable.",
    )

    parser.add_argument(
        "--memory-diag",
        action="store_true",
        default=env.memory_diag,
        help="Enable tracemalloc-based memory diagnostics. Can also be set via MESHCHAT_MEMORY_DIAG environment variable.",
    )

    parser.add_argument(
        "--disable-plugins",
        action="store_true",
        default=env.disable_plugins,
        help="Disable the plugin system entirely. Can also be set via MESHCHAT_DISABLE_PLUGINS environment variable.",
    )

    parser.add_argument(
        "--self-check",
        action="store_true",
        default=env.self_check,
        help="Run system self-check diagnostics on startup and then exit with 0 if all checks pass, or 1 if any fail. Can also be set via MESHCHAT_SELF_CHECK environment variable.",
    )

    args = parser.parse_args()

    ssl_cert = (args.ssl_cert or "").strip() or None
    ssl_key = (args.ssl_key or "").strip() or None
    if bool(ssl_cert) != bool(ssl_key):
        parser.error(
            "Both --ssl-cert and --ssl-key (or MESHCHAT_SSL_CERT and MESHCHAT_SSL_KEY) must be set together.",
        )

    # Disable crash recovery if requested via flag
    if args.no_crash_recovery:
        recovery.disable()

    reticulum_config_dir_explicit = bool(args.reticulum_config_dir or args.data_dir)

    args.storage_dir, args.reticulum_config_dir = resolve_meshchat_data_roots(
        data_dir=args.data_dir,
        storage_dir=args.storage_dir,
        reticulum_config_dir=args.reticulum_config_dir,
    )

    planned_storage_dir = args.storage_dir
    if not planned_storage_dir:
        # On Android, prefer user-accessible external storage
        android_external = _get_android_external_files_dir()
        if android_external:
            planned_storage_dir = android_external
        else:
            planned_storage_dir = os.path.join("storage")
    effective_storage_dir, migration_context = resolve_startup_storage(
        planned_storage_dir,
    )
    args.storage_dir = effective_storage_dir
    recovery.update_paths(
        storage_dir=effective_storage_dir,
        reticulum_config_dir=args.reticulum_config_dir,
    )

    # check if we want to test exception messages
    if args.test_exception_message is not None:
        raise Exception(args.test_exception_message)

    # util to generate reticulum identity and save to file without using rnid
    if args.generate_identity_file is not None:
        # do not overwrite existing files, otherwise user could lose existing keys
        if os.path.exists(args.generate_identity_file):
            print(
                "DANGER: the provided identity file path already exists, not overwriting!",
            )
            return

        # generate a new identity and save to provided file path
        identity = RNS.Identity(create_keys=True)
        atomic_write_bytes(
            args.generate_identity_file,
            identity.get_private_key(),
            mode=0o600,
        )

        print(
            f"A new Reticulum Identity has been saved to: {args.generate_identity_file}",
        )
        return

    # util to generate reticulum identity as base64 without using rnid
    if args.generate_identity_base64 is True:
        identity = RNS.Identity(create_keys=True)
        print(base64.b64encode(identity.get_private_key()).decode("utf-8"))
        return

    profile_was_new = False
    if args.storage_dir:
        profile_was_new = not os.path.isdir(
            os.path.join(args.storage_dir, "identities")
        ) and not os.path.exists(os.path.join(args.storage_dir, "identity"))

    identity_file_path = None

    # use provided identity, or fallback to a random one
    if args.identity_file is not None:
        identity = RNS.Identity(create_keys=False)
        identity.load(args.identity_file)
        identity_file_path = args.identity_file
        print(
            f"Reticulum Identity <{identity.hash.hex()}> has been loaded from file {args.identity_file}.",
        )
    elif args.identity_base64 is not None or args.identity_base32 is not None:
        identity = RNS.Identity(create_keys=False)
        if args.identity_base64 is not None:
            identity.load_private_key(base64.b64decode(args.identity_base64))
        else:
            try:
                identity.load_private_key(
                    base64.b32decode(args.identity_base32, casefold=True),
                )
            except Exception as exc:
                msg = f"Invalid base32 identity: {exc}"
                raise ValueError(msg) from exc
        base_storage_dir = args.storage_dir or os.path.join("storage")
        os.makedirs(base_storage_dir, exist_ok=True)
        default_identity_file = os.path.join(base_storage_dir, "identity")
        if not os.path.exists(default_identity_file):
            atomic_write_bytes(
                default_identity_file,
                identity.get_private_key(),
                mode=0o600,
            )
        identity_file_path = default_identity_file
        print(
            f"Reticulum Identity <{identity.hash.hex()}> has been loaded from provided key.",
        )
    else:
        # ensure provided storage dir exists, or the default storage dir exists
        base_storage_dir = args.storage_dir or os.path.join("storage")
        os.makedirs(base_storage_dir, exist_ok=True)

        # configure path to default identity file
        default_identity_file = os.path.join(base_storage_dir, "identity")

        # if default identity file does not exist, generate a new identity and save it
        if not os.path.exists(default_identity_file):
            identity = RNS.Identity(create_keys=True)
            atomic_write_bytes(
                default_identity_file,
                identity.get_private_key(),
                mode=0o600,
            )
            print(
                f"Reticulum Identity <{identity.hash.hex()}> has been randomly generated and saved to {default_identity_file}.",
            )

        # default identity file exists, load it
        identity = RNS.Identity(create_keys=False)
        identity.load(default_identity_file)
        identity_file_path = default_identity_file
        print(
            f"Reticulum Identity <{identity.hash.hex()}> has been loaded from file {default_identity_file}.",
        )

    # init app (allow optional one-shot backup/restore before running)
    rns_log_cli = (args.rns_log_level or "").strip() or None

    mem_check = evaluate_startup_memory(args.emergency)
    print(format_memory_log_line(mem_check), flush=True)
    if mem_check.get("message"):
        print(mem_check["message"], flush=True)
    if mem_check["action"] == "abort":
        print(
            "Startup aborted due to critically low memory. "
            "Free RAM or relaunch with --emergency.",
            file=sys.stderr,
            flush=True,
        )
        sys.exit(1)

    needs_immediate_network = bool(
        args.self_check
        or args.reset_password
        or args.backup_db
        or args.list_backups
        or args.export_backup is not None
        or args.restore_db
        or args.restore_from_snapshot,
    )
    if auth_bypass_from_env():
        print(
            "WARNING: MESHCHAT_AUTH_BYPASS=1 disables web UI authentication",
            file=sys.stderr,
            flush=True,
        )

    demo_mode = bool(args.demo)

    reticulum_meshchat = ReticulumMeshChat(
        identity,
        args.storage_dir,
        args.reticulum_config_dir,
        auto_recover=args.auto_recover,
        identity_file_path=identity_file_path,
        auth_enabled=args.auth,
        public_dir=args.public_dir,
        emergency=args.emergency,
        gitea_base_url=args.gitea_base_url,
        ssl_cert_path=ssl_cert,
        ssl_key_path=ssl_key,
        rns_loglevel=rns_log_cli,
        migration_context=migration_context,
        memory_diag_enabled=args.memory_diag,
        plugins_enabled=(not args.disable_plugins) and not demo_mode,
        defer_network_setup=not needs_immediate_network,
        headless=bool(args.headless),
        demo_mode=demo_mode,
        reticulum_config_dir_explicit=reticulum_config_dir_explicit,
        profile_was_new=profile_was_new,
    )

    # store recovery on app for wiring with identity context
    reticulum_meshchat._crash_recovery = recovery
    recovery.app = reticulum_meshchat

    # update recovery with known paths (database_path may be unset until identity setup)
    recovery.update_paths(
        storage_dir=reticulum_meshchat.storage_dir,
        database_path=reticulum_meshchat.database_path,
        public_dir=reticulum_meshchat.public_dir_override or get_file_path("public"),
        reticulum_config_dir=reticulum_meshchat.reticulum_config_dir,
    )

    if args.self_check:
        results = reticulum_meshchat.run_self_test()
        print("\n================================", flush=True)
        print("   System Self-Check Results", flush=True)
        print("================================", flush=True)

        all_passed = True
        from meshchatx.src.backend.self_check import SELF_CHECK_LABELS

        for key, name in SELF_CHECK_LABELS.items():
            check = results.get(key, {"status": "failed", "reason": "No result"})
            if check["status"] == "ok":
                print(f"[OK]     {name}", flush=True)
            elif check["status"] == "skipped":
                reason = check.get("reason") or "unavailable"
                print(f"[SKIP]   {name} - Reason: {reason}", flush=True)
            else:
                all_passed = False
                reason = check.get("reason") or "Unknown error"
                print(f"[FAILED] {name} - Reason: {reason}", flush=True)

        print("================================", flush=True)
        if all_passed:
            print("Status: SUCCESS (All checks passed)", flush=True)
            print("================================\n", flush=True)
            sys.exit(0)
        else:
            print("Status: FAILED", flush=True)
            print("================================\n", flush=True)
            sys.exit(1)

    if args.reset_password:
        if reticulum_meshchat.reset_password():
            print("Password has been reset. Set a new password via the web UI.")
        else:
            print("No password was set. Nothing to reset.")

    if args.backup_db:
        result = reticulum_meshchat.backup_database(args.backup_db)
        print(f"Backup written to {result['path']} ({result['size']} bytes)")
        return

    if args.list_backups:
        backups = reticulum_meshchat.list_database_backups()
        print(json.dumps({"backups": backups, "total": len(backups)}, indent=2))
        return

    if args.export_backup is not None:
        parts = args.export_backup
        if len(parts) == 1:
            result = reticulum_meshchat.backup_database(parts[0])
            print(f"Backup written to {result['path']} ({result['size']} bytes)")
        elif len(parts) == 2:
            result = reticulum_meshchat.export_database_backup(parts[0], parts[1])
            print(
                f"Exported {result['name']} to {result['path']} ({result['size']} bytes)",
            )
        else:
            print(
                "Usage: --export-backup PATH | --export-backup NAME DEST",
                file=sys.stderr,
            )
            sys.exit(2)
        return

    if args.restore_db:
        result = reticulum_meshchat.restore_database(args.restore_db)
        print(f"Restored database from {args.restore_db}")
        print(f"Integrity check: {result['integrity_check']}")
        return

    if args.restore_from_snapshot:
        snapshot_path = args.restore_from_snapshot
        if not os.path.exists(snapshot_path):
            # Try in identity storage snapshots
            potential_path = os.path.join(
                reticulum_meshchat.storage_path,
                "snapshots",
                snapshot_path,
            )
            if os.path.exists(potential_path):
                snapshot_path = potential_path
            elif os.path.exists(potential_path + ".zip"):
                snapshot_path = potential_path + ".zip"

        if os.path.exists(snapshot_path):
            print(f"Restoring database from snapshot: {snapshot_path}")
            result = reticulum_meshchat.restore_database(snapshot_path)
            print(
                f"Snapshot restoration complete. Integrity check: {result['integrity_check']}",
            )
            reticulum_meshchat.setup_identity(identity)
            reticulum_meshchat._mark_network_ready()
            reticulum_meshchat._finish_deferred_startup_services()
        else:
            print(f"Error: Snapshot not found at {snapshot_path}")

    enable_https = not args.no_https
    reticulum_meshchat.appcontainer_active = is_appcontainer_child()
    if reticulum_meshchat.appcontainer_active:
        apply_windows_process_mitigations()
    landlock_extra_read_roots = extra_read_roots_from_app(reticulum_meshchat)
    # Custom TLS cert/key may live outside the standard roots (for example a
    # mounted Kubernetes Secret at /tls). Grant read access to their parent
    # directories so the sandboxed process can load them in run().
    for tls_path in (
        reticulum_meshchat.ssl_cert_path,
        reticulum_meshchat.ssl_key_path,
    ):
        if tls_path:
            tls_dir = os.path.dirname(os.path.abspath(str(tls_path)))
            if tls_dir and tls_dir not in landlock_extra_read_roots:
                landlock_extra_read_roots.append(tls_dir)
    reticulum_meshchat.landlock_active = apply_landlock_sandbox(
        storage_dir=reticulum_meshchat.storage_dir,
        reticulum_config_dir=reticulum_meshchat.reticulum_config_dir,
        public_dir=reticulum_meshchat.public_dir_override or get_file_path("public"),
        log_dir=resolve_log_dir(),
        extra_read_roots=landlock_extra_read_roots,
        extra_rw_roots=collect_external_filesync_rw_roots(
            reticulum_meshchat.storage_dir,
        ),
    )
    # Apply after Landlock so landlock_* syscalls are not blocked by the filter.
    reticulum_meshchat.seccomp_active = apply_seccomp_sandbox()
    reticulum_meshchat.run(
        args.host,
        args.port,
        launch_browser=args.headless is False,
        enable_https=enable_https,
        extra_listen_hosts=args.extra_listen_host,
    )


if __name__ == "__main__":
    main()
