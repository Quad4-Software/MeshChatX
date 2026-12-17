# SPDX-License-Identifier: 0BSD AND MIT

import argparse  # noqa: F401
import asyncio
import atexit
import base64  # noqa: F401
import configparser
import contextlib
import fnmatch
import gc
import json  # noqa: F401
import logging
import os
import re
import runpy
import signal
import socket
import sys
import threading
import time
import traceback
from typing import ClassVar

import LXMF as LXMF
import psutil
import RNS
from aiohttp import web  # noqa: F401
from aiohttp_session import get_session as get_session

from meshchatx.android_push_bridge import (
    _get_android_external_files_dir,  # noqa: F401
)
from meshchatx.android_push_bridge import _is_chaquopy_android as _is_chaquopy_android
from meshchatx.src.backend import reticulum_pathfinding as reticulum_pathfinding
from meshchatx.src.backend.active_sessions import (
    ActiveSessionTracker,  # noqa: F401
)
from meshchatx.src.backend.appcontainer_sandbox import (
    appcontainer_requested,  # noqa: F401
    apply_windows_process_mitigations,  # noqa: F401
    is_appcontainer_child,  # noqa: F401
)
from meshchatx.src.backend.async_utils import (
    AsyncUtils,  # noqa: F401
)
from meshchatx.src.backend.auth_page_hint import auth_page_hint_from_env  # noqa: F401
from meshchatx.src.backend.auto_resend_guard import (
    AutoResendCoordinator,  # noqa: F401
)
from meshchatx.src.backend.constants import (
    ANNOUNCE_SEND_MIN_INTERVAL_SECONDS as ANNOUNCE_SEND_MIN_INTERVAL_SECONDS,
)
from meshchatx.src.backend.constants import (
    API_V1_PREFIX,
)
from meshchatx.src.backend.demo_mode import (
    auth_bypass_from_env,  # noqa: F401
)
from meshchatx.src.backend.identity_context import IdentityContext  # noqa: F401
from meshchatx.src.backend.identity_manager import IdentityManager  # noqa: F401
from meshchatx.src.backend.landlock_sandbox import (
    apply_landlock_sandbox,  # noqa: F401
    extra_read_roots_from_app,  # noqa: F401
)
from meshchatx.src.backend.legacy_migrator import (
    resolve_startup_storage,  # noqa: F401
)
from meshchatx.src.backend.lxmf_utils import (
    convert_lxmf_message_to_dict as convert_lxmf_message_to_dict,
)
from meshchatx.src.backend.lxmf_utils import (
    convert_lxmf_method_to_string as convert_lxmf_method_to_string,
)
from meshchatx.src.backend.lxmf_utils import (
    convert_lxmf_state_to_string as convert_lxmf_state_to_string,
)
from meshchatx.src.backend.memory_pressure import (
    MemoryPressureManager,  # noqa: F401
)
from meshchatx.src.backend.meshchat_about import (
    ReticulumMeshChatAboutMixin,
)
from meshchatx.src.backend.meshchat_announce_api import (
    ReticulumMeshChatAnnounceApiMixin,
)
from meshchatx.src.backend.meshchat_announce_ingress import (
    ReticulumMeshChatAnnounceIngressMixin,
)
from meshchatx.src.backend.meshchat_auth_session import (
    ReticulumMeshChatAuthSessionMixin,
)
from meshchatx.src.backend.meshchat_background_loops import (
    ReticulumMeshChatBackgroundLoopsMixin,
)
from meshchatx.src.backend.meshchat_config_update import (
    GENERIC_CONFIG_DENY as GENERIC_CONFIG_DENY,
)
from meshchatx.src.backend.meshchat_config_update import (
    ReticulumMeshChatConfigUpdateMixin,
)
from meshchatx.src.backend.meshchat_config_update import (
    _apply_generic_config_fields as _apply_generic_config_fields,
)
from meshchatx.src.backend.meshchat_config_update import (
    _TrackedConfigData as _TrackedConfigData,
)
from meshchatx.src.backend.meshchat_context_properties import (
    ReticulumMeshChatContextPropertiesMixin,
)
from meshchatx.src.backend.meshchat_conversation_query import (
    ReticulumMeshChatConversationQueryMixin,
)
from meshchatx.src.backend.meshchat_database_admin import (
    ReticulumMeshChatDatabaseAdminMixin,
)
from meshchatx.src.backend.meshchat_discovery import (
    ReticulumMeshChatDiscoveryMixin,
)
from meshchatx.src.backend.meshchat_hot_reload import (
    ReticulumMeshChatHotReloadMixin,
)
from meshchatx.src.backend.meshchat_http_lifecycle import (
    ReticulumMeshChatHttpLifecycleMixin,
)
from meshchatx.src.backend.meshchat_identity_admin import (
    ReticulumMeshChatIdentityAdminMixin,
)
from meshchatx.src.backend.meshchat_identity_lifecycle import (
    ReticulumMeshChatIdentityLifecycleMixin,
)
from meshchatx.src.backend.meshchat_init import (
    ReticulumMeshChatInitMixin,
)
from meshchatx.src.backend.meshchat_lxmf_delivery import (
    ReticulumMeshChatLxmfDeliveryMixin,
)
from meshchatx.src.backend.meshchat_lxmf_policy import (
    ReticulumMeshChatLxmfPolicyMixin,
)
from meshchatx.src.backend.meshchat_lxmf_sieve import (
    ReticulumMeshChatLxmfSieveMixin,
)
from meshchatx.src.backend.meshchat_maintenance_loops import (
    ReticulumMeshChatMaintenanceLoopsMixin,
)
from meshchatx.src.backend.meshchat_page_serve import (
    ReticulumMeshChatPageServeMixin,
)
from meshchatx.src.backend.meshchat_paths import (
    ReticulumMeshChatPathsMixin,
)
from meshchatx.src.backend.meshchat_propagation import (
    ReticulumMeshChatPropagationMixin,
)
from meshchatx.src.backend.meshchat_realtime_callbacks import (
    ReticulumMeshChatRealtimeCallbacksMixin,
)
from meshchatx.src.backend.meshchat_reticulum_config import (
    ReticulumMeshChatReticulumConfigMixin,
)
from meshchatx.src.backend.meshchat_rns_link import (
    ReticulumMeshChatRnsLinkMixin,
)
from meshchatx.src.backend.meshchat_runtime_helpers import (
    ReticulumMeshChatRuntimeHelpersMixin,
)
from meshchatx.src.backend.meshchat_self_check import (
    ReticulumMeshChatSelfCheckMixin,
)
from meshchatx.src.backend.meshchat_startup import (
    ReticulumMeshChatStartupMixin,
)
from meshchatx.src.backend.meshchat_utils import (
    normalize_identity_storage_hash,
)
from meshchatx.src.backend.meshchat_websocket import (
    ReticulumMeshChatWebsocketMixin,
)
from meshchatx.src.backend.nomadnet_downloader import (
    clear_all_nomadnet_cached_links,
)
from meshchatx.src.backend.page_node_manager import PageNodeManager  # noqa: F401
from meshchatx.src.backend.persistent_log_handler import memory_log_handler
from meshchatx.src.backend.plugin_manager import PluginManager  # noqa: F401
from meshchatx.src.backend.recovery import (
    CrashRecovery,  # noqa: F401
    evaluate_startup_memory,  # noqa: F401
    format_memory_log_line,  # noqa: F401
)
from meshchatx.src.backend.rns_filesync_handler import (
    collect_external_filesync_rw_roots,  # noqa: F401
)
from meshchatx.src.backend.rns_link_manager import (
    RnsLinkManager,  # noqa: F401
    clear_all_cached_links,
)
from meshchatx.src.backend.rns_ratchet_persist import (
    install_bounded_ratchet_persist,  # noqa: F401
    raise_nofile_soft_limit,  # noqa: F401
)
from meshchatx.src.backend.rns_startup_recovery import (
    create_reticulum_with_recovery,
    install_rns_panic_containment,  # noqa: F401
    install_shared_instance_rpc_backlog,  # noqa: F401
    install_shared_instance_rpc_deadline,  # noqa: F401
)
from meshchatx.src.backend.safe_rotating_file_handler import SafeRotatingFileHandler
from meshchatx.src.backend.seccomp_sandbox import (
    apply_seccomp_sandbox,  # noqa: F401
)
from meshchatx.src.backend.sideband_plugin_loader import SidebandPluginLoader  # noqa: F401
from meshchatx.src.backend.telemetry_utils import Telemeter as Telemeter
from meshchatx.src.backend.web_audio_proxy import LazyWebAudioBridge  # noqa: F401
from meshchatx.src.env_config import MeshchatEnv  # noqa: F401
from meshchatx.src.env_utils import env_bool, env_str
from meshchatx.src.path_utils import (
    atomic_write_bytes,
    get_file_path,  # noqa: F401
    resolve_log_dir,
    resolve_meshchat_data_roots,  # noqa: F401
)
from meshchatx.src.path_utils import request_client_ip as _request_client_ip  # noqa: F401
from meshchatx.src.ssl_self_signed import (
    generate_ssl_certificate as generate_ssl_certificate,
)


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


class ReticulumMeshChat(
    ReticulumMeshChatInitMixin,
    ReticulumMeshChatLxmfDeliveryMixin,
    ReticulumMeshChatLxmfPolicyMixin,
    ReticulumMeshChatLxmfSieveMixin,
    ReticulumMeshChatPageServeMixin,
    ReticulumMeshChatAnnounceIngressMixin,
    ReticulumMeshChatPropagationMixin,
    ReticulumMeshChatSelfCheckMixin,
    ReticulumMeshChatConversationQueryMixin,
    ReticulumMeshChatPathsMixin,
    ReticulumMeshChatDatabaseAdminMixin,
    ReticulumMeshChatAuthSessionMixin,
    ReticulumMeshChatStartupMixin,
    ReticulumMeshChatIdentityLifecycleMixin,
    ReticulumMeshChatIdentityAdminMixin,
    ReticulumMeshChatAboutMixin,
    ReticulumMeshChatDiscoveryMixin,
    ReticulumMeshChatBackgroundLoopsMixin,
    ReticulumMeshChatReticulumConfigMixin,
    ReticulumMeshChatRealtimeCallbacksMixin,
    ReticulumMeshChatWebsocketMixin,
    ReticulumMeshChatRnsLinkMixin,
    ReticulumMeshChatAnnounceApiMixin,
    ReticulumMeshChatHttpLifecycleMixin,
    ReticulumMeshChatMaintenanceLoopsMixin,
    ReticulumMeshChatConfigUpdateMixin,
    ReticulumMeshChatContextPropertiesMixin,
    ReticulumMeshChatHotReloadMixin,
    ReticulumMeshChatRuntimeHelpersMixin,
):
    DEFAULT_AUTOCONNECT_DISCOVERED_INTERFACES = 3
    # Upper bound for autoconnect_discovered_interfaces. RNS 1.6.1 clamps the
    # option to 12 unless the config opts out, so matching it here avoids the
    # app accepting values Reticulum silently ignores.
    MAX_AUTOCONNECT_DISCOVERED_INTERFACES = 12
    # Mesh send with no status change for this long is treated as stuck.
    LXMF_OUTBOUND_PROGRESS_STUCK_SECONDS = 30 * 60
    _LXMF_REDELIVERY_DEDUP_TTL = 3600.0
    _LXMF_REDELIVERY_DEDUP_MAX = 8192

    _reload_instance_suffix_re = re.compile(r"-reload-(\d+)-(\d+)$")
    _meshchat_reload_pid_max = 4_194_304
    _meshchat_reload_epoch_min = 1_577_836_800
    _meshchat_reload_epoch_max = 4_102_444_800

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

    def _repair_reticulum_instance_name_corruption(self):
        """Rewrite persisted instance_name if hot-reload suffixes were left on disk."""
        raw = self._read_reticulum_instance_name()
        if not raw:
            return
        cleaned = ReticulumMeshChat._strip_reload_instance_suffix(raw)
        if cleaned == raw or cleaned is None:
            return
        self._write_reticulum_instance_name(cleaned)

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

    # helper to parse boolean from possible string or bool

    # converts nomadnetwork page variables from a string to a map
    # converts field1=123|field2=456 style strings
    # to the following map:
    # - var_field1: 123
    # - var_field2: 456

    # convert an lxmf message to a dictionary, for sending over websocket

    # convert database lxmf message to a dictionary
    # updates the lxmf user icon for the provided destination hash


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


from meshchatx.src.backend.meshchat_main import main as main  # noqa: E402

if __name__ == "__main__":
    main()
