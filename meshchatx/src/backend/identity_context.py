# SPDX-License-Identifier: 0BSD

import contextlib
import gc
import os
import threading
from typing import TYPE_CHECKING

import RNS

if TYPE_CHECKING:
    from meshchatx.meshchat import ReticulumMeshChat

from meshchatx.src.backend.announce_handler import AnnounceHandler
from meshchatx.src.backend.announce_ingress import want_destination_type
from meshchatx.src.backend.announce_manager import AnnounceManager
from meshchatx.src.backend.archiver_manager import ArchiverManager
from meshchatx.src.backend.auto_propagation_manager import AutoPropagationManager
from meshchatx.src.backend.bot_handler import BotHandler
from meshchatx.src.backend.community_interfaces import CommunityInterfacesManager
from meshchatx.src.backend.config_manager import ConfigManager
from meshchatx.src.backend.crawler_manager import CrawlerManager
from meshchatx.src.backend.database import Database, merge_health_issues
from meshchatx.src.backend.docs_manager import DocsManager
from meshchatx.src.backend.forwarding_manager import ForwardingManager
from meshchatx.src.backend.integrity_manager import (
    CriticalIntegrityError,
    IntegrityManager,
    select_critical_integrity_issues,
)
from meshchatx.src.backend.lxmf_inbound_policy import (
    install_lxmf_inbound_delivery_policy,
)
from meshchatx.src.backend.map_data_manager import MapDataManager
from meshchatx.src.backend.map_manager import MapManager
from meshchatx.src.backend.map_overlay_manager import MapOverlayManager
from meshchatx.src.backend.meshchat_utils import create_lxmf_router
from meshchatx.src.backend.message_handler import MessageHandler
from meshchatx.src.backend.nomadnet_utils import NomadNetworkManager
from meshchatx.src.backend.repository_server_manager import RepositoryServerManager
from meshchatx.src.backend.ringtone_manager import RingtoneManager
from meshchatx.src.backend.rncp_handler import RNCPHandler
from meshchatx.src.backend.rnpath_handler import RNPathHandler
from meshchatx.src.backend.rnpath_trace_handler import RNPathTraceHandler
from meshchatx.src.backend.rnprobe_handler import RNProbeHandler
from meshchatx.src.backend.rns_filesync_handler import RnsFilesyncHandler
from meshchatx.src.backend.rnsh_manager import RNSHManager
from meshchatx.src.backend.rnstatus_handler import RNStatusHandler
from meshchatx.src.backend.rnx_manager import RNXManager
from meshchatx.src.backend.rrc import RRCManager, RRCServerManager
from meshchatx.src.backend.telephone_manager import TelephoneManager
from meshchatx.src.backend.voicemail_manager import VoicemailManager
from meshchatx.src.path_utils import atomic_write_bytes


class IdentityContext:
    DEFERRED_SETUP_TEARDOWN_WAIT_S = 30

    def __init__(self, identity: RNS.Identity, app: "ReticulumMeshChat"):
        self.identity = identity
        self.app = app
        self.identity_hash = identity.hash.hex()

        # Storage paths
        self.storage_path = os.path.join(
            app.storage_dir,
            "identities",
            self.identity_hash,
        )
        os.makedirs(self.storage_path, exist_ok=True)

        self.database_path = os.path.join(self.storage_path, "database.db")
        self.lxmf_router_path = os.path.join(self.storage_path, "lxmf_router")

        # Identity backup. A zero-length file is treated as missing: it
        # self-heals from the live identity's private key instead of
        # leaving a permanently broken backup behind.
        identity_backup_file = os.path.join(self.storage_path, "identity")
        try:
            backup_size = os.path.getsize(identity_backup_file)
        except OSError:
            backup_size = -1
        backup_missing = backup_size <= 0
        if backup_missing:
            private_key = identity.get_private_key()
            if not private_key:
                msg = "identity has no private key"
                raise ValueError(msg)
            atomic_write_bytes(identity_backup_file, private_key, mode=0o600)

        # Session ID for this specific context instance
        if not hasattr(app, "_identity_session_id_counter"):
            app._identity_session_id_counter = 0
        app._identity_session_id_counter += 1
        self.session_id = app._identity_session_id_counter

        # Initialized state
        self.database = None
        self.config = None
        self.message_handler = None
        self.announce_manager = None
        self.archiver_manager = None
        self.crawler_manager = None
        self.map_manager = None
        self.map_overlay_manager = None
        self.map_data_manager = None
        self.docs_manager = None
        self.repository_server_manager = None
        self.nomadnet_manager = None
        self.message_router = None
        self.telephone_manager = None
        self.voicemail_manager = None
        self.ringtone_manager = None
        self.notification_sound_manager = None
        self.auto_propagation_manager = None
        self.rncp_handler = None
        self.rns_filesync_handler = None
        self.rnsh_manager = None
        self.rnx_manager = None
        self.rnstatus_handler = None
        self.rnpath_handler = None
        self.rnpath_trace_handler = None
        self.rnprobe_handler = None
        self.bot_handler = None
        self.rrc_manager = None
        self.rrc_server_manager = None
        self.forwarding_manager = None
        self.community_interfaces_manager = None
        self.local_lxmf_destination = None
        self.announce_handlers = []
        app_version = None
        with contextlib.suppress(Exception):
            version = app.get_app_version()
            if isinstance(version, str):
                app_version = version
        self.integrity_manager = IntegrityManager(
            self.storage_path,
            self.database_path,
            self.identity_hash,
            trust_dir=os.path.join(app.storage_dir, "integrity"),
            app_version=app_version,
        )

        self.running = False
        self._deferred_setup_done = False
        self._deferred_setup_lock = threading.Lock()
        self._periodic_futures = []
        self._deferred_setup_in_progress = False
        self._deferred_setup_finished = threading.Event()
        self._deferred_setup_finished.set()

        # LXMF flood-protection state is per identity: inbound timestamps
        # and the negotiated stamp-cost bookkeeping must not bleed across
        # an identity hotswap or reload into a different identity's
        # router. The app falls back to its own attributes for contexts
        # that predate this field (test doubles).
        self._lxmf_incoming_timestamps = []
        self._flood_protection_current_cost = None
        self._flood_protection_last_bump_time = 0

    def _rrc_name_for_identity_hash(self, identity_hash):
        try:
            if isinstance(identity_hash, (bytes, bytearray)):
                identity_hash = bytes(identity_hash).hex()
            return self.app.get_name_for_identity_hash(identity_hash)
        except Exception:
            return None

    def _rncp_emit_receive_completed(self, payload):
        try:
            from meshchatx.src.backend.async_utils import AsyncUtils

            AsyncUtils.run_async(
                self.app._broadcast_websocket_message(
                    {"type": "rncp.receive.completed", **payload},
                ),
            )
        except Exception:
            pass

    def _filesync_emit(self, message):
        try:
            from meshchatx.src.backend.async_utils import AsyncUtils

            AsyncUtils.run_async(self.app._broadcast_websocket_message(message))
        except Exception:
            pass

    def setup(self):
        """Initialize core messaging identity state.

        Secondary tools (RN*, bots, RRC connect, docs populate, map overlays)
        are started by setup_deferred_services() after network_ready so the UI
        and LXMF path become available sooner.
        """
        print(f"Setting up Identity Context for {self.identity_hash}...")

        # 0. Clear any previous integrity and database health issues on the app
        self.app.integrity_issues = []
        self.app.database_health_issues = []
        self._deferred_setup_done = False
        self._deferred_setup_in_progress = False
        self._deferred_setup_finished.set()

        # 1. Cleanup RNS state for this identity if any lingers
        self.app.cleanup_rns_state_for_identity(self.identity.hash)

        # 2. Initialize Database
        if getattr(self.app, "emergency", False):
            print("EMERGENCY MODE ENABLED: Using in-memory database.")
            self.database = Database(":memory:")
        else:
            self.database = Database(self.database_path)
            self.database.provider.on_unrecoverable = self.app._database_unrecoverable

        # Critical integrity only at boot (full walk deferred)
        if not getattr(self.app, "emergency", False):
            is_ok, issues = self.integrity_manager.check_integrity(critical_only=True)
            if not is_ok:
                print(
                    f"INTEGRITY WARNING for {self.identity_hash}: {', '.join(issues)}",
                )
                if not hasattr(self.app, "integrity_issues"):
                    self.app.integrity_issues = []
                self.app.integrity_issues.extend(issues)
                critical = select_critical_integrity_issues(issues)
                if critical:
                    raise CriticalIntegrityError(
                        "Critical integrity failure: " + "; ".join(critical),
                    )

        try:
            self.database.initialize()
            self.database._tune_sqlite_pragmas()
        except Exception as exc:
            if not self.app.auto_recover and not getattr(self.app, "emergency", False):
                raise
            print(
                f"Database initialization failed for {self.identity_hash}, attempting recovery: {exc}",
            )
            if not getattr(self.app, "emergency", False):
                self.app._run_startup_auto_recovery()
                self.database.initialize()
                self.database._tune_sqlite_pragmas()

        if self.app is not None and getattr(self.app, "demo_mode", False):
            try:
                from meshchatx.src.backend.demo_seed import seed_demo_database

                if seed_demo_database(self.app, self.database):
                    print("Demo fixture seeded: announces and conversations.")
            except Exception as exc:
                print(f"Demo fixture seed skipped: {exc}")

        # 3. Initialize Config and core managers
        self.config = ConfigManager(self.database)

        if (
            hasattr(self.app, "gitea_base_url_override")
            and self.app.gitea_base_url_override
        ):
            self.config.gitea_base_url.set(self.app.gitea_base_url_override)

        self.message_handler = MessageHandler(self.database)
        self.announce_manager = AnnounceManager(
            self.database,
            self.config,
            related_hashes_resolver=lambda h: (
                self.app._related_hashes_for_contact_lookup(
                    h,
                    context=self,
                )
            ),
            is_blocked_resolver=lambda h: self.app.is_destination_blocked(
                h,
                context=self,
            ),
        )
        self.announce_manager.start()
        self.archiver_manager = ArchiverManager(self.database)
        self.crawler_manager = CrawlerManager(self.database, self.config)
        self.map_manager = MapManager(self.config, self.app.storage_dir)
        try:
            self.map_manager.ensure_starter_mbtiles()
        except Exception as e:
            RNS.log(
                f"IdentityContext: starter MBTiles seed failed: {e}", RNS.LOG_WARNING
            )
        self.map_overlay_manager = None
        self.map_data_manager = None
        self.docs_manager = DocsManager(
            self.config,
            self.app.get_public_path(),
            project_root=os.path.dirname(
                os.path.dirname(
                    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                ),
            ),
            storage_dir=self.storage_path,
            populate=False,
        )
        self.repository_server_manager = RepositoryServerManager(
            self.storage_path,
            public_dir=self.app.get_public_path(),
            config=self.config,
        )
        self.nomadnet_manager = NomadNetworkManager(
            self.config,
            self.archiver_manager,
            self.database,
        )

        self.database.messages.mark_stuck_messages_as_failed()

        if not getattr(self.app, "emergency", False):
            db_issues = self.database.check_db_health_at_open(
                self.storage_path,
                quick=True,
            )
            if db_issues:
                self.app.database_health_issues = db_issues
                print(
                    f"Database health check for {self.identity_hash}: {', '.join(db_issues)}",
                )

        # 4. Initialize LXMF Router
        propagation_stamp_cost = self.config.lxmf_propagation_node_stamp_cost.get()
        max_inbound_syncs = self.config.lxmf_propagation_max_inbound_syncs.get()
        if not isinstance(max_inbound_syncs, int) or max_inbound_syncs < 1:
            max_inbound_syncs = 3
        sequential_validation = bool(
            self.config.lxmf_propagation_sequential_validation.get(),
        )
        static_sequential = not bool(
            self.config.lxmf_propagation_static_peers_bypass_sequential.get(),
        )
        self.message_router = create_lxmf_router(
            identity=self.identity,
            storagepath=self.lxmf_router_path,
            propagation_cost=propagation_stamp_cost,
            max_inbound_syncs=max_inbound_syncs,
            sequential_validation=sequential_validation,
            static_sequential=static_sequential,
        )
        self.message_router.PROCESSING_INTERVAL = 1
        self.message_router.delivery_per_transfer_limit = (
            self.config.lxmf_delivery_transfer_limit_in_bytes.get() / 1000
        )
        self.message_router.propagation_per_transfer_limit = (
            self.config.lxmf_propagation_transfer_limit_in_bytes.get() / 1000
        )
        self.message_router.propagation_per_sync_limit = (
            self.config.lxmf_propagation_sync_limit_in_bytes.get() / 1000
        )

        inbound_stamp_cost = self.config.lxmf_inbound_stamp_cost.get()
        if (
            self.config.block_all_from_strangers.get()
            and isinstance(inbound_stamp_cost, int)
            and inbound_stamp_cost < 254
        ):
            inbound_stamp_cost = 254
            self.config.lxmf_inbound_stamp_cost.set(254)
        self.local_lxmf_destination = self.message_router.register_delivery_identity(
            identity=self.identity,
            display_name=self.config.display_name.get(),
            stamp_cost=inbound_stamp_cost,
        )
        # Announce stamp cost alone does not drop invalid stamps. Enforce when
        # a non-zero inbound cost is configured so flood/inbound controls work.
        if isinstance(inbound_stamp_cost, int) and inbound_stamp_cost > 0:
            self.message_router.enforce_stamps()
        elif hasattr(self.message_router, "ignore_stamps"):
            self.message_router.ignore_stamps()

        self.forwarding_manager = ForwardingManager(
            self.database,
            self.lxmf_router_path,
            lambda msg: self.app.on_lxmf_delivery(msg, context=self),
            config=self.config,
            inbound_policy_installer=lambda router: (
                install_lxmf_inbound_delivery_policy(
                    router,
                    self.app,
                    lambda: self,
                )
            ),
        )
        self.forwarding_manager.load_aliases()

        install_lxmf_inbound_delivery_policy(
            self.message_router,
            self.app,
            lambda: self,
        )

        self.message_router.register_delivery_callback(
            lambda msg: self.app.on_lxmf_delivery(msg, context=self),
        )

        with contextlib.suppress(Exception):
            preferred_node = (
                self.config.lxmf_preferred_propagation_node_destination_hash.get()
            )
            if preferred_node:
                self.app.set_active_propagation_node(preferred_node, context=self)

        with contextlib.suppress(Exception):
            if self.config.lxmf_local_propagation_node_enabled.get():
                self.app.enable_local_propagation_node(True, context=self)

        # Telephone is part of core UX (calls overlay).

        identity = self.identity
        if identity is None:
            msg = "identity is required for manager setup"
            raise RuntimeError(msg)
        self.telephone_manager = TelephoneManager(
            identity,
            config_manager=self.config,
            storage_dir=self.storage_path,
            db=self.database,
        )
        self.telephone_manager.web_audio_required = bool(
            getattr(self.app, "web_audio_required", lambda: False)(),
        )
        self.telephone_manager.get_name_for_identity_hash = (
            self.app.get_name_for_identity_hash
        )
        self.telephone_manager.on_initiation_status_callback = lambda status, target: (
            self.app.on_telephone_initiation_status(
                status,
                target,
                context=self,
            )
        )
        self.telephone_manager.register_ringing_callback(
            lambda call: self.app.on_incoming_telephone_call(call, context=self),
        )
        self.telephone_manager.register_established_callback(
            lambda call: self.app.on_telephone_call_established(call, context=self),
        )
        self.telephone_manager.register_ended_callback(
            lambda call: self.app.on_telephone_call_ended(call, context=self),
        )

        if not getattr(self.app, "emergency", False):
            # Telephony must not take down mesh startup. Android may ship an
            # older LXST without duplex helpers, and audio backends can fail
            # while LXMF/RNS remain usable.
            try:
                self.telephone_manager.init_telephone()
                with contextlib.suppress(Exception):
                    self.app.sync_telephone_call_policy(context=self)
            except Exception as exc:
                print(f"Telephone init failed (mesh continues): {exc}", flush=True)

        self.voicemail_manager = VoicemailManager(
            db=self.database,
            config=self.config,
            telephone_manager=self.telephone_manager,
            storage_dir=self.storage_path,
        )
        self.voicemail_manager.get_name_for_identity_hash = (
            self.app.get_name_for_identity_hash
        )
        self.voicemail_manager.on_new_voicemail_callback = (
            lambda remote_hash, remote_name, duration: (
                self.app.on_new_voicemail_received(
                    remote_hash,
                    remote_name,
                    duration,
                    context=self,
                )
            )
        )

        self.ringtone_manager = RingtoneManager(
            config=self.config,
            storage_dir=self.storage_path,
        )

        self.notification_sound_manager = RingtoneManager(
            config=self.config,
            storage_dir=self.storage_path,
            asset_subdir="notification_sounds",
            filename_prefix="notification",
        )

        self.community_interfaces_manager = CommunityInterfacesManager(
            public_override_path=self.app.get_public_path("community_interfaces.json"),
        )

        self.auto_propagation_manager = AutoPropagationManager(
            app=self.app,
            context=self,
        )

        # Tool handlers stay None until deferred setup finishes.
        self.rncp_handler = None
        self.rns_filesync_handler = None
        self.rnsh_manager = None
        self.rnx_manager = None
        self.rnstatus_handler = None
        self.rnpath_handler = None
        self.rnpath_trace_handler = None
        self.rnprobe_handler = None
        self.bot_handler = None
        self.rrc_manager = None
        self.rrc_server_manager = None

        self.register_announce_handlers()

        self.running = True
        self.start_background_threads()

        print(f"Identity Context for {self.identity_hash} core is now running.")

    def setup_deferred_services(self):
        """Finish non-critical managers after network_ready.

        Idempotent and teardown-safe: concurrent callers share one run, and
        teardown waits for an in-flight run so handlers are not resurrected
        after the context is stopped.
        """
        if not self.running:
            return
        with self._deferred_setup_lock:
            if self._deferred_setup_done or self._deferred_setup_in_progress:
                return
            if not self.running:
                return
            self._deferred_setup_in_progress = True
            self._deferred_setup_finished.clear()

        try:
            if not self.running:
                return
            print(f"Deferred setup for Identity Context {self.identity_hash}...")
            self._run_deferred_services_body()
            if self.running:
                with self._deferred_setup_lock:
                    self._deferred_setup_done = True
                print(
                    f"Identity Context for {self.identity_hash} deferred setup complete.",
                )
                # Startup allocations survive to steady state, so move them
                # out of the set the cyclic GC walks on every collection.
                gc.freeze()
            else:
                print(
                    f"Deferred setup aborted for torn-down identity {self.identity_hash}",
                )
        finally:
            with self._deferred_setup_lock:
                self._deferred_setup_in_progress = False
                self._deferred_setup_finished.set()

    def _deferred_still_active(self) -> bool:
        return bool(self.running)

    @staticmethod
    def _discard_deferred_value(value) -> None:
        if value is None:
            return
        for method_name in ("shutdown", "teardown", "stop", "cleanup"):
            method = getattr(value, method_name, None)
            if callable(method):
                with contextlib.suppress(Exception):
                    method()
                return

    def _set_if_running(self, name: str, value) -> bool:
        with self._deferred_setup_lock:
            if not self.running:
                self._discard_deferred_value(value)
                return False
            setattr(self, name, value)
            return True

    def _run_deferred_services_body(self):
        if not self._deferred_still_active():
            return

        try:
            if not self._deferred_still_active():
                return
            overlay = MapOverlayManager(
                self.config,
                self.database,
                self.storage_path,
                reticulum_config_dir=getattr(self.app, "reticulum_config_dir", None),
                identity=self.identity,
                reticulum=getattr(self.app, "reticulum", None),
            )
            if not self._set_if_running("map_overlay_manager", overlay):
                return
            try:
                overlay.start_scheduler()
            except Exception:
                pass
            data_mgr = MapDataManager(
                self.config,
                self.database,
                self.storage_path,
                self.identity,
                reticulum=getattr(self.app, "reticulum", None),
                link_manager_getter=lambda: getattr(self.app, "rns_link_manager", None),
                overlay_manager_getter=lambda: self.map_overlay_manager,
            )
            if not self._set_if_running("map_data_manager", data_mgr):
                return
            try:
                data_mgr.start()
            except Exception as exc:
                print(f"Failed to start map data manager: {exc}")
        except Exception as exc:
            print(f"Failed to start map overlay manager: {exc}")

        try:
            if self.docs_manager is not None and self._deferred_still_active():
                self.docs_manager.ensure_meshchatx_docs_populated()
        except Exception as exc:
            print(f"Failed to populate docs: {exc}")

        if not self._deferred_still_active():
            return

        try:
            rncp = RNCPHandler(
                reticulum_instance=getattr(self.app, "reticulum", None),
                identity=self.identity,
                storage_dir=self.app.storage_dir,
            )
            rncp.on_receive_completed = self._rncp_emit_receive_completed
            if not self._set_if_running("rncp_handler", rncp):
                return
            if not self._deferred_still_active():
                return
            filesync = RnsFilesyncHandler(
                reticulum_instance=getattr(self.app, "reticulum", None),
                identity=self.identity,
                storage_dir=self.storage_path,
                emit_callback=self._filesync_emit,
            )
            if not self._set_if_running("rns_filesync_handler", filesync):
                return
            rnsh = RNSHManager(
                storage_dir=self.storage_path,
                reticulum_config_dir=getattr(self.app, "reticulum_config_dir", None),
            )
            rnsh.set_change_callback(
                lambda session: self.app.on_rnsh_change(session, context=self),
            )
            rnsh.set_output_callback(
                lambda session, chunk: self.app.on_rnsh_output(
                    session,
                    chunk,
                    context=self,
                ),
            )
            if not self._set_if_running("rnsh_manager", rnsh):
                return
            try:
                rnsh.load()
            except Exception as exc:
                print(f"Failed to load RNSH sessions for {self.identity_hash}: {exc}")
            if not self._deferred_still_active():
                return
            rnx = RNXManager(
                storage_dir=self.storage_path,
                reticulum_config_dir=getattr(self.app, "reticulum_config_dir", None),
            )
            rnx.set_change_callback(
                lambda session: self.app.on_rnx_change(session, context=self),
            )
            rnx.set_output_callback(
                lambda session, chunk: self.app.on_rnx_output(
                    session,
                    chunk,
                    context=self,
                ),
            )
            if not self._set_if_running("rnx_manager", rnx):
                return
            try:
                rnx.load()
            except Exception as exc:
                print(f"Failed to load RNX sessions for {self.identity_hash}: {exc}")
            status = RNStatusHandler(
                reticulum_instance=getattr(self.app, "reticulum", None),
            )
            if not self._set_if_running("rnstatus_handler", status):
                return
            path_handler = RNPathHandler(
                reticulum_instance=getattr(self.app, "reticulum", None),
            )
            if not self._set_if_running("rnpath_handler", path_handler):
                return
            trace = RNPathTraceHandler(
                reticulum_instance=getattr(self.app, "reticulum", None),
                identity=self.identity,
            )
            if not self._set_if_running("rnpath_trace_handler", trace):
                return
            probe = RNProbeHandler(
                reticulum_instance=getattr(self.app, "reticulum", None),
                identity=self.identity,
            )
            if not self._set_if_running("rnprobe_handler", probe):
                return

            bots = BotHandler(
                identity_path=self.storage_path,
                config_manager=self.config,
                default_reticulum_config_dir=getattr(
                    self.app,
                    "reticulum_config_dir",
                    None,
                ),
            )
            if not self._set_if_running("bot_handler", bots):
                return
            try:
                bots.restore_enabled_bots()
            except Exception as exc:
                print(f"Failed to restore bots: {exc}")
        except Exception as exc:
            print(f"Failed deferred tool manager setup: {exc}")

        if not self._deferred_still_active():
            return

        try:
            rrc_enabled = self.config.rrc_enabled.get() if self.config else True
            if rrc_enabled:
                rrc = RRCManager(
                    identity=self.identity,
                    storage_dir=self.storage_path,
                    get_nickname=lambda: (
                        self.config.display_name.get() if self.config else None
                    ),
                    get_name_for_identity_hash=self._rrc_name_for_identity_hash,
                    database=self.database,
                )
                rrc.set_change_callback(
                    lambda hub: self.app.on_rrc_change(hub, context=self),
                )
                rrc.set_message_callback(
                    lambda hub, msg: self.app.on_rrc_message(hub, msg, context=self),
                )
                if not self._set_if_running("rrc_manager", rrc):
                    return
                try:
                    rrc.load()
                except Exception as exc:
                    print(f"Failed to load RRC hubs for {self.identity_hash}: {exc}")

                server = RRCServerManager(
                    storage_dir=self.storage_path,
                    owner_identity=self.identity.hash,
                )
                server.set_change_callback(
                    lambda hub: self.app.on_rrc_server_change(hub, context=self),
                )
                if not self._set_if_running("rrc_server_manager", server):
                    return
                rrc.set_server_manager(server)
                try:
                    server.load()
                except Exception as exc:
                    print(
                        f"Failed to load RRC hub servers for {self.identity_hash}: {exc}",
                    )

                try:
                    rrc.connect_auto_reconnect_hubs()
                except Exception as exc:
                    print(
                        f"Failed to auto-connect RRC hubs for {self.identity_hash}: {exc}",
                    )
            else:
                self._set_if_running("rrc_manager", None)
                self._set_if_running("rrc_server_manager", None)
        except Exception as exc:
            print(f"Failed deferred RRC setup: {exc}")

        if not self._deferred_still_active():
            return

        if not getattr(self.app, "emergency", False):
            try:
                is_ok, issues = self.integrity_manager.check_integrity(live=True)
                if not is_ok:
                    print(
                        f"INTEGRITY WARNING (deferred) for {self.identity_hash}: {', '.join(issues)}",
                    )
                    if not hasattr(self.app, "integrity_issues"):
                        self.app.integrity_issues = []
                    for issue in issues:
                        if issue not in self.app.integrity_issues:
                            self.app.integrity_issues.append(issue)
                # First run establishes the baseline here. Later runs only
                # re-baseline at clean shutdown or explicit acknowledge so
                # flagged issues are never silently blessed mid-session.
                if (
                    self._deferred_still_active()
                    and self.integrity_manager.baseline_pending
                    and not select_critical_integrity_issues(
                        self.integrity_manager.issues,
                    )
                ):
                    self.integrity_manager.save_manifest(reason="initial")
            except Exception as exc:
                print(f"Failed deferred integrity pass: {exc}")

            try:
                if not self._deferred_still_active():
                    return
                full_db_issues = self.database.check_db_health_at_open(
                    self.storage_path,
                    quick=False,
                )
                if full_db_issues:
                    existing = list(
                        getattr(self.app, "database_health_issues", []) or [],
                    )
                    self.app.database_health_issues = merge_health_issues(
                        existing,
                        full_db_issues,
                    )
            except Exception as exc:
                print(f"Failed deferred DB health check: {exc}")

    def start_background_threads(self):
        from meshchatx.src.backend.async_utils import AsyncUtils

        # All per-identity periodic loops share the meshchatx-async loop
        # instead of each running asyncio.run on a dedicated thread.
        def spawn(coroutine):
            with self._deferred_setup_lock:
                if not self.running:
                    coroutine.close()
                    return
                self._periodic_futures.append(AsyncUtils.spawn_background(coroutine))

        # auto announce loop
        spawn(self.app.announce_loop(self.session_id, context=self))

        # auto syncing propagation nodes
        spawn(self.app.announce_sync_propagation_nodes(self.session_id, context=self))

        # crawler loop
        spawn(self.app.crawler_loop(self.session_id, context=self))

        # auto backup loop
        spawn(self.app.auto_backup_loop(self.session_id, context=self))

        # telemetry tracking loop
        spawn(self.app.telemetry_tracking_loop(self.session_id, context=self))

        # local (device-only) message age retention
        spawn(self.app.local_message_retention_loop(self.session_id, context=self))

        # LXMF flood protection cooldown
        spawn(
            self.app.lxmf_flood_protection_cooldown_loop(
                self.session_id,
                context=self,
            ),
        )

        # auto propagation node selection
        spawn(self.auto_propagation_manager._run())

    def register_announce_handlers(self):
        handlers = [
            AnnounceHandler(
                "lxst.telephony",
                lambda aspect, dh, ai, ad, aph: self.app.on_telephone_announce_received(
                    aspect,
                    dh,
                    ai,
                    ad,
                    aph,
                    context=self,
                ),
            ),
            AnnounceHandler(
                "lxmf.delivery",
                lambda aspect, dh, ai, ad, aph: self.app.on_lxmf_announce_received(
                    aspect,
                    dh,
                    ai,
                    ad,
                    aph,
                    context=self,
                ),
            ),
            AnnounceHandler(
                "lxmf.propagation",
                lambda aspect, dh, ai, ad, aph: (
                    self.app.on_lxmf_propagation_announce_received(
                        aspect,
                        dh,
                        ai,
                        ad,
                        aph,
                        context=self,
                    )
                ),
            ),
            AnnounceHandler(
                "nomadnetwork.node",
                lambda aspect, dh, ai, ad, aph: (
                    self.app.on_nomadnet_node_announce_received(
                        aspect,
                        dh,
                        ai,
                        ad,
                        aph,
                        context=self,
                    )
                ),
            ),
            AnnounceHandler(
                "map-data-v1",
                lambda aspect, dh, ai, ad, aph: self.app.on_map_data_announce_received(
                    aspect,
                    dh,
                    ai,
                    ad,
                    aph,
                    context=self,
                ),
            ),
            *(
                [
                    AnnounceHandler(
                        "rrc.hub",
                        lambda aspect, dh, ai, ad, aph: (
                            self.app.on_rrc_hub_announce_received(
                                aspect,
                                dh,
                                ai,
                                ad,
                                aph,
                                context=self,
                            )
                        ),
                    ),
                ]
                if self.config and self.config.rrc_enabled.get()
                else []
            ),
        ]
        for handler in handlers:
            want_destination_type(handler.aspect_filter)
            RNS.Transport.register_announce_handler(handler)
            self.announce_handlers.append(handler)

    def stop_periodic_tasks(self):
        """Stop identity work before closing its database or managers."""
        with self._deferred_setup_lock:
            self.running = False
            futures = getattr(self, "_periodic_futures", [])
            self._periodic_futures = []
        for future in futures:
            if hasattr(future, "cancel"):
                future.cancel()

    def teardown(self):
        print(f"Tearing down Identity Context for {self.identity_hash}...")
        self.stop_periodic_tasks()
        # Let an in-flight deferred setup notice running=False and exit before
        # we null managers it may still be assigning.
        finished = getattr(self, "_deferred_setup_finished", None)
        wait_s = getattr(self, "DEFERRED_SETUP_TEARDOWN_WAIT_S", 30)
        if finished is not None and not finished.wait(timeout=wait_s):
            print(
                f"Timed out waiting for deferred setup during teardown of {self.identity_hash}",
            )
        if self.auto_propagation_manager:
            self.auto_propagation_manager.stop()
            self.auto_propagation_manager = None

        if self.bot_handler:
            try:
                self.bot_handler.stop_all()
            except Exception as e:
                print(f"Error while stopping bots for {self.identity_hash}: {e}")
            self.bot_handler = None

        # 1. Deregister announce handlers
        for handler in self.announce_handlers:
            with contextlib.suppress(Exception):
                RNS.Transport.deregister_announce_handler(handler)
        self.announce_handlers = []

        if self.rrc_manager:
            try:
                self.rrc_manager.set_change_callback(None)
                self.rrc_manager.set_message_callback(None)
                self.rrc_manager.shutdown()
            except Exception as e:
                print(
                    f"Error tearing down RRC manager for {self.identity_hash}: {e}",
                )
            self.rrc_manager = None

        if self.rrc_server_manager:
            try:
                self.rrc_server_manager.set_change_callback(None)
                self.rrc_server_manager.shutdown()
            except Exception as e:
                print(
                    f"Error tearing down RRC hub servers for {self.identity_hash}: {e}",
                )
            self.rrc_server_manager = None

        if self.rnsh_manager:
            try:
                self.rnsh_manager.set_change_callback(None)
                self.rnsh_manager.set_output_callback(None)
                self.rnsh_manager.shutdown()
            except Exception as e:
                print(
                    f"Error tearing down RNSH manager for {self.identity_hash}: {e}",
                )
            self.rnsh_manager = None

        if self.rnx_manager:
            try:
                self.rnx_manager.set_change_callback(None)
                self.rnx_manager.set_output_callback(None)
                self.rnx_manager.shutdown()
            except Exception as e:
                print(
                    f"Error tearing down RNX manager for {self.identity_hash}: {e}",
                )
            self.rnx_manager = None

        if self.forwarding_manager:
            try:
                self.forwarding_manager.teardown()
            except Exception as e:
                print(
                    f"Error tearing down forwarding manager for {self.identity_hash}: {e}",
                )
            self.forwarding_manager = None

        # 2. Cleanup RNS destinations and links
        try:
            if self.rncp_handler:
                with contextlib.suppress(Exception):
                    self.rncp_handler.teardown_receive_destination()
                self.rncp_handler = None

            if self.rns_filesync_handler:
                with contextlib.suppress(Exception):
                    self.rns_filesync_handler.teardown()
                self.rns_filesync_handler = None

            self.rnstatus_handler = None
            self.rnpath_handler = None
            self.rnpath_trace_handler = None
            self.rnprobe_handler = None

            if self.message_router:
                # Break cycles in mocks/objects
                if hasattr(self.message_router, "register_delivery_callback"):
                    with contextlib.suppress(Exception):
                        self.message_router.register_delivery_callback(None)

                if hasattr(self.message_router, "delivery_destinations"):
                    for dest_hash in list(
                        self.message_router.delivery_destinations.keys(),
                    ):
                        dest = self.message_router.delivery_destinations[dest_hash]
                        RNS.Transport.deregister_destination(dest)

                if (
                    hasattr(self.message_router, "propagation_destination")
                    and self.message_router.propagation_destination
                ):
                    RNS.Transport.deregister_destination(
                        self.message_router.propagation_destination,
                    )

            if self.telephone_manager and self.telephone_manager.telephone:
                if (
                    hasattr(self.telephone_manager.telephone, "destination")
                    and self.telephone_manager.telephone.destination
                ):
                    RNS.Transport.deregister_destination(
                        self.telephone_manager.telephone.destination,
                    )

            self.app.cleanup_rns_state_for_identity(self.identity.hash)
        except Exception as e:
            print(f"Error during RNS cleanup for {self.identity_hash}: {e}")

        # 3. Stop LXMF Router jobs
        if self.message_router:
            try:
                self.message_router.jobs = lambda: None
                if hasattr(self.message_router, "exit_handler"):
                    self.message_router.exit_handler()

                # Give LXMF/RNS a moment to finish any final disk writes
                import time

                time.sleep(1.0)
            except Exception as e:
                print(
                    f"Error while tearing down LXMRouter for {self.identity_hash}: {e}",
                )
            self.message_router = None

        # 4. Stop telephone and voicemail
        if self.telephone_manager:
            try:
                # Clear callbacks to break reference cycles
                self.telephone_manager.on_initiation_status_callback = None
                self.telephone_manager.get_name_for_identity_hash = None

                self.telephone_manager.teardown()
            except Exception as e:
                print(
                    f"Error while tearing down telephone for {self.identity_hash}: {e}",
                )
            self.telephone_manager = None

        if self.voicemail_manager:
            with contextlib.suppress(Exception):
                self.voicemail_manager.on_new_voicemail_callback = None
                self.voicemail_manager.get_name_for_identity_hash = None
            self.voicemail_manager = None

        if self.message_handler:
            self.message_handler = None

        if self.announce_manager:
            try:
                self.announce_manager.stop()
            except Exception as e:
                print(
                    f"Error while stopping announce journal for {self.identity_hash}: {e}",
                )
            self.announce_manager = None

        if self.archiver_manager:
            self.archiver_manager = None

        if self.crawler_manager:
            self.crawler_manager = None

        if self.map_overlay_manager:
            try:
                self.map_overlay_manager.cleanup()
            except Exception:
                pass
            self.map_overlay_manager = None
        if self.map_data_manager:
            try:
                self.map_data_manager.stop()
            except Exception:
                pass
            self.map_data_manager = None
        if self.map_manager:
            self.map_manager = None

        if self.docs_manager:
            self.docs_manager = None

        if self.repository_server_manager:
            with contextlib.suppress(Exception):
                self.repository_server_manager.stop_http_server()
            self.repository_server_manager = None

        if self.nomadnet_manager:
            self.nomadnet_manager = None

        self.ringtone_manager = None
        self.notification_sound_manager = None
        self.community_interfaces_manager = None

        if self.database:
            db_path = self.database_path
            try:
                # Flush WAL before any close-time health scans so a second
                # Ctrl+C cannot SIGKILL an uncheckpointed database.
                self.database.durable_shutdown()
            except Exception as e:
                print(
                    f"Error closing database during teardown for {self.identity_hash}: {e}",
                )

            try:
                if not getattr(self.app, "emergency", False) and db_path:
                    # Handles are closed. Probe via a fresh SQLite connection so
                    # we do not revive the shutdown provider mid-teardown.
                    import sqlite3

                    conn = sqlite3.connect(db_path)
                    try:
                        row = conn.execute("PRAGMA quick_check").fetchone()
                        if not row or row[0] != "ok":
                            print(
                                f"Database health at close for {self.identity_hash}: "
                                f"Database integrity check failed: {row[0] if row else 'no result'}",
                            )
                    finally:
                        conn.close()
            except Exception as e:
                print(
                    f"Error checking database health after close for {self.identity_hash}: {e}",
                )

            # Save integrity manifest AFTER closing to capture final stable state.
            # Unacknowledged critical findings keep the old baseline so they
            # are detected again at next startup instead of being blessed.
            if self.integrity_manager and not getattr(self.app, "emergency", False):
                if select_critical_integrity_issues(self.integrity_manager.issues):
                    print(
                        "Skipping integrity baseline update: "
                        "unacknowledged critical issues",
                    )
                else:
                    self.integrity_manager.save_manifest(reason="shutdown")
            self.database = None
            if db_path:
                try:
                    from meshchatx.src.backend.database.provider import (
                        DatabaseProvider,
                    )

                    DatabaseProvider.drop_instance(db_path)
                except Exception:
                    pass

        if self.config:
            self.config = None

        if self.integrity_manager:
            self.integrity_manager = None

        if self.local_lxmf_destination:
            self.local_lxmf_destination = None

        # Final break of the largest cycle
        self.app = None
        self.identity = None

        print(f"Identity Context for {self.identity_hash} torn down.")
