# SPDX-License-Identifier: 0BSD AND MIT


import contextlib
import gc
import os
import sys

import bcrypt
import RNS

from meshchatx.src.backend.demo_mode import demo_auth_password_from_env
from meshchatx.src.backend.meshchat_app_collaborator import (
    AppBoundCollaborator,
    get_collaborator,
)
from meshchatx.src.backend.meshchat_rns_bootstrap import (
    _create_reticulum_instance,
    _resolve_rns_loglevel,
    _restore_rns_console_logging_after_reticulum_init,
)
from meshchatx.src.backend.meshchat_utils import normalize_identity_storage_hash
from meshchatx.src.backend.page_node_manager import snapshot_page_nodes
from meshchatx.src.backend.persistent_log_handler import memory_log_handler
from meshchatx.src.backend.recovery import HealthMonitor

# Live identity contexts kept after keep_alive switches. The active
# context is never evicted. Oldest unused contexts are torn down first.
MAX_KEEP_ALIVE_CONTEXTS = 4


class IdentityLifecycle(AppBoundCollaborator):
    def _touch_identity_context(self, identity_hash: str) -> None:
        ctx = self.contexts.pop(identity_hash, None)
        if ctx is not None:
            self.contexts[identity_hash] = ctx

    def _evict_excess_keep_alive_contexts(self) -> None:
        while len(self.contexts) > MAX_KEEP_ALIVE_CONTEXTS:
            victim_hash = None
            for identity_hash, ctx in self.contexts.items():
                if ctx is self.current_context:
                    continue
                victim_hash = identity_hash
                break
            if victim_hash is None:
                return
            victim = self.contexts.pop(victim_hash)
            with contextlib.suppress(Exception):
                victim.teardown()
            metrics = getattr(self, "_propagation_sync_metrics", None)
            if isinstance(metrics, dict):
                metrics.pop(victim_hash, None)
            self._drop_auto_resend_locks(victim_hash)

    def setup_identity(self, identity: RNS.Identity):
        IdentityContext = sys.modules["meshchatx.meshchat"].IdentityContext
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
                self._touch_identity_context(identity_hash)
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
                self._evict_excess_keep_alive_contexts()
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

        for node in snapshot_page_nodes(self.page_node_manager):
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
        self._evict_excess_keep_alive_contexts()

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
            for node in snapshot_page_nodes(self.page_node_manager):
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
        meshchat_mod = sys.modules["meshchatx.meshchat"]
        meshchat_mod.clear_all_cached_links()
        meshchat_mod.clear_all_nomadnet_cached_links()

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
            if not self.contexts:
                monitor = getattr(self, "_health_monitor", None)
                if monitor is not None:
                    with contextlib.suppress(Exception):
                        monitor.stop()
                    self._health_monitor = None
            gc.collect()


class ReticulumMeshChatIdentityLifecycleMixin:
    def _touch_identity_context(self, identity_hash: str) -> None:
        collab = get_collaborator(self, "identity_lifecycle", IdentityLifecycle)
        return IdentityLifecycle._touch_identity_context(collab, identity_hash)

    def _evict_excess_keep_alive_contexts(self) -> None:
        collab = get_collaborator(self, "identity_lifecycle", IdentityLifecycle)
        return IdentityLifecycle._evict_excess_keep_alive_contexts(collab)

    def setup_identity(self, identity: RNS.Identity):
        collab = get_collaborator(self, "identity_lifecycle", IdentityLifecycle)
        return IdentityLifecycle.setup_identity(collab, identity)

    def _apply_demo_mode_runtime(self) -> None:
        collab = get_collaborator(self, "identity_lifecycle", IdentityLifecycle)
        return IdentityLifecycle._apply_demo_mode_runtime(collab)

    def _finish_deferred_startup_services(self) -> None:
        collab = get_collaborator(self, "identity_lifecycle", IdentityLifecycle)
        return IdentityLifecycle._finish_deferred_startup_services(collab)

    def _start_deferred_reticulum_services(self) -> None:
        collab = get_collaborator(self, "identity_lifecycle", IdentityLifecycle)
        return IdentityLifecycle._start_deferred_reticulum_services(collab)

    def _checkpoint_and_close(self):
        collab = get_collaborator(self, "identity_lifecycle", IdentityLifecycle)
        return IdentityLifecycle._checkpoint_and_close(collab)

    def _get_identity_bytes(self) -> bytes:
        collab = get_collaborator(self, "identity_lifecycle", IdentityLifecycle)
        return IdentityLifecycle._get_identity_bytes(collab)

    def cleanup_rns_state_for_identity(self, identity_hash):
        collab = get_collaborator(self, "identity_lifecycle", IdentityLifecycle)
        return IdentityLifecycle.cleanup_rns_state_for_identity(collab, identity_hash)

    def _clear_mesh_link_caches(self):
        collab = get_collaborator(self, "identity_lifecycle", IdentityLifecycle)
        return IdentityLifecycle._clear_mesh_link_caches(collab)

    def _drop_auto_resend_locks(self, identity_hash: str | None) -> None:
        collab = get_collaborator(self, "identity_lifecycle", IdentityLifecycle)
        return IdentityLifecycle._drop_auto_resend_locks(collab, identity_hash)

    def teardown_identity(self):
        collab = get_collaborator(self, "identity_lifecycle", IdentityLifecycle)
        return IdentityLifecycle.teardown_identity(collab)
