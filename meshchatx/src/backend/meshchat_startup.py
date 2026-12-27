# SPDX-License-Identifier: 0BSD AND MIT


import logging
import os
import threading
import time
import traceback
from typing import cast

import RNS

from meshchatx.src.backend import i2p_support
from meshchatx.src.backend.async_utils import AsyncUtils
from meshchatx.src.backend.limited_bandwidth import (
    limited_bandwidth_enabled,
    read_stored_limited_bandwidth_enabled,
)
from meshchatx.src.backend.meshchat_app_collaborator import (
    AppBoundCollaborator,
    get_collaborator,
)
from meshchatx.src.backend.meshchat_rns_bootstrap import (
    _install_reticulum_signal_handlers,
)
from meshchatx.src.backend.reticulum_config_guard import (
    ensure_safe_reticulum_runtime_flags,
    repair_unparseable_reticulum_config,
    reticulum_config_has_required_sections,
)
from meshchatx.src.path_utils import is_loopback_bind_host
from meshchatx.src.version import __version__ as app_version

logger = logging.getLogger("meshchatx")


class Startup(AppBoundCollaborator):
    @staticmethod
    def _disable_rnode_interfaces_on_android(config_path: str) -> bool:
        """Disable enabled RNode* interfaces in Reticulum config (Android recovery helper)."""
        # Tests patch this name on meshchatx.meshchat.
        import meshchatx.meshchat as meshchat_mod

        if not meshchat_mod._is_chaquopy_android():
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
                reticulum = cast(dict, cfg["reticulum"])
                reticulum.pop("default_bootstrap_only", None)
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


class ReticulumMeshChatStartupMixin:
    @staticmethod
    def _disable_rnode_interfaces_on_android(config_path: str) -> bool:
        return Startup._disable_rnode_interfaces_on_android(config_path)

    def _ensure_reticulum_config(self, materialize: bool = True):
        collab = get_collaborator(self, "startup", Startup)
        return Startup._ensure_reticulum_config(collab, materialize)

    def _set_startup_stage(self, stage: str, error: str | None = None) -> None:
        collab = get_collaborator(self, "startup", Startup)
        return Startup._set_startup_stage(collab, stage, error)

    def _mark_network_ready(self) -> None:
        collab = get_collaborator(self, "startup", Startup)
        return Startup._mark_network_ready(collab)

    def _mark_network_degraded(self, error: str) -> None:
        collab = get_collaborator(self, "startup", Startup)
        return Startup._mark_network_degraded(collab, error)

    def _schedule_reticulum_signal_handlers(self) -> None:
        collab = get_collaborator(self, "startup", Startup)
        return Startup._schedule_reticulum_signal_handlers(collab)

    def _ensure_sideband_telemetry_loop(self) -> None:
        collab = get_collaborator(self, "startup", Startup)
        return Startup._ensure_sideband_telemetry_loop(collab)

    def reticulum_config_choice_state(self) -> dict:
        collab = get_collaborator(self, "startup", Startup)
        return Startup.reticulum_config_choice_state(collab)

    def apply_reticulum_config_choice(self, mode) -> str:
        collab = get_collaborator(self, "startup", Startup)
        return Startup.apply_reticulum_config_choice(collab, mode)

    def _startup_status_payload(self) -> dict:
        collab = get_collaborator(self, "startup", Startup)
        return Startup._startup_status_payload(collab)

    def _webtransport_status_dict(self) -> dict:
        collab = get_collaborator(self, "startup", Startup)
        return Startup._webtransport_status_dict(collab)

    def wait_until_network_ready(self, timeout: float | None = None) -> bool:
        collab = get_collaborator(self, "startup", Startup)
        return Startup.wait_until_network_ready(collab, timeout)

    def start_network_setup_in_background(
        self, identity: RNS.Identity | None = None
    ) -> None:
        collab = get_collaborator(self, "startup", Startup)
        return Startup.start_network_setup_in_background(collab, identity)

    def _run_network_setup(self) -> None:
        collab = get_collaborator(self, "startup", Startup)
        return Startup._run_network_setup(collab)

    def _limited_bandwidth_enabled_for_identity(self, identity: RNS.Identity) -> bool:
        collab = get_collaborator(self, "startup", Startup)
        return Startup._limited_bandwidth_enabled_for_identity(collab, identity)

    def _sync_discovery_autoconnect_pause(self, identity: RNS.Identity | None = None):
        collab = get_collaborator(self, "startup", Startup)
        return Startup._sync_discovery_autoconnect_pause(collab, identity)
