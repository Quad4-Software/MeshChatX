# SPDX-License-Identifier: 0BSD

import asyncio
import os
import threading

import psutil
import RNS
from aiohttp import web

from meshchatx.src.backend.active_sessions import (
    ActiveSessionTracker,
)
from meshchatx.src.backend.auth_page_hint import auth_page_hint_from_env
from meshchatx.src.backend.auto_resend_guard import (
    AutoResendCoordinator,
)
from meshchatx.src.backend.identity_context import IdentityContext
from meshchatx.src.backend.identity_manager import IdentityManager
from meshchatx.src.backend.memory_pressure import (
    MemoryPressureManager,
)
from meshchatx.src.backend.page_node_manager import PageNodeManager
from meshchatx.src.backend.persistent_log_handler import memory_log_handler
from meshchatx.src.backend.plugin_manager import PluginManager
from meshchatx.src.backend.rns_link_manager import (
    RnsLinkManager,
)
from meshchatx.src.backend.sideband_plugin_loader import SidebandPluginLoader
from meshchatx.src.backend.web_audio_proxy import LazyWebAudioBridge
from meshchatx.src.env_utils import env_bool


class ReticulumMeshChatInitMixin:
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
        # Tests patch this name on meshchatx.meshchat.
        import meshchatx.meshchat as meshchat_mod

        AsyncUtils = meshchat_mod.AsyncUtils
        from meshchatx.src.backend.meshchat_app_collaborator import (
            attach_meshchat_collaborators,
        )

        attach_meshchat_collaborators(self)
        self.running = True
        self._first_startup: bool = (
            bool(profile_was_new) if profile_was_new is not None else False
        )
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
        self.auth_enabled_initial = bool(auth_enabled)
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
