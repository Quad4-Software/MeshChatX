# SPDX-License-Identifier: 0BSD AND MIT


import logging
import os
import threading
import time
import traceback
from typing import cast

import RNS

from meshchatx.src.backend import i2p_support
from meshchatx.src.backend.android_rns_perf import (
    _is_android,
    install_android_rns_trim_patch,
)
from meshchatx.src.backend.async_utils import AsyncUtils
from meshchatx.src.backend.limited_bandwidth import (
    limited_bandwidth_enabled,
    read_stored_limited_bandwidth_enabled,
)
from meshchatx.src.backend.meshchat_app_collaborator import AppCollaborator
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

if _is_android():
    try:
        install_android_rns_trim_patch()
    except Exception as exc:
        logger.debug("Android RNS trim patch skipped: %s", exc)


class Startup(AppCollaborator):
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
        config_dir = self.app._normalize_reticulum_config_dir(
            self.app.reticulum_config_dir,
        )
        self.app.reticulum_config_dir = config_dir
        if not materialize:
            return
        if not getattr(self.app, "_reticulum_instance_name_startup_repair_done", False):
            self.app._repair_reticulum_instance_name_corruption()
            self.app._reticulum_instance_name_startup_repair_done = True
        config_path = os.path.join(config_dir, "config")
        if not os.path.isfile(config_path):
            if not os.path.isdir(config_dir):
                os.makedirs(config_dir, exist_ok=True)
            self.app._write_rns_reticulum_default_config_file(config_path)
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
                    write_default=self.app._write_rns_reticulum_default_config_file,
                )
                if not reticulum_config_has_required_sections(config_path):
                    self.app._write_rns_reticulum_default_config_file(config_path)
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
        previous = getattr(self.app, "_startup_stage", None)
        self.app._startup_stage = stage
        if error is not None:
            self.app._startup_error = error
        # Same stage can be set from both the network-setup wrapper and
        # setup_identity. Only log transitions to keep console noise down.
        if previous != stage or error is not None:
            print(f"Startup stage: {stage}", flush=True)

    def _mark_network_ready(self) -> None:
        self.app._network_ready = True
        self.app._network_degraded = False
        self.app._ui_ready = True
        self.app._startup_stage = "ready"
        self.app._startup_error = None
        self.app._rns_recovery_actions = []
        self.app._network_ready_event.set()
        self.app._schedule_reticulum_signal_handlers()

    def _mark_network_degraded(self, error: str) -> None:
        """Keep HTTP/UI alive when the mesh stack cannot start."""
        self.app._network_ready = False
        self.app._network_degraded = True
        self.app._ui_ready = True
        self.app._startup_stage = "failed"
        self.app._startup_error = error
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
        config = self.app.sideband_plugin_loader.get_config()
        should_run = bool(config.get("service_plugins_enabled"))
        if should_run and not self.app._sideband_telemetry_running:
            self.app._sideband_telemetry_running = True

            def telemetry_job():
                while self.app._sideband_telemetry_running:
                    try:
                        self.app.sideband_plugin_loader.update_telemetry()
                    except Exception:
                        pass
                    time.sleep(60)

            self.app._sideband_telemetry_thread = threading.Thread(
                target=telemetry_job,
                daemon=True,
                name="sideband-plugin-telemetry",
            )
            self.app._sideband_telemetry_thread.start()
        elif not should_run:
            self.app._sideband_telemetry_running = False

    def reticulum_config_choice_state(self) -> dict:
        from meshchatx.src.backend.reticulum_config_choice import private_config_dir

        return {
            "required": bool(self.app._reticulum_config_choice_required),
            "system_dir": self.app._reticulum_config_choice_system_dir,
            "private_dir": private_config_dir(self.app.storage_dir),
            "modes": ["private", "copy", "shared"],
        }

    def apply_reticulum_config_choice(self, mode) -> str:
        if not self.app._reticulum_config_choice_required:
            raise ValueError("Reticulum config choice is not required")
        from meshchatx.src.backend.reticulum_config_choice import apply_choice

        resolved = apply_choice(
            mode,
            self.app.storage_dir,
            self.app._reticulum_config_choice_system_dir,
        )
        self.app.reticulum_config_dir = self.app._normalize_reticulum_config_dir(
            resolved
        )
        self.app._reticulum_config_choice_required = False
        self.app._reticulum_config_choice_event.set()
        recovery_obj = getattr(self.app, "_crash_recovery", None)
        if recovery_obj is not None:
            recovery_obj.update_paths(
                reticulum_config_dir=self.app.reticulum_config_dir
            )
        self.app._set_startup_stage("starting")
        return self.app.reticulum_config_dir

    def _startup_status_payload(self) -> dict:
        demo_fields = {
            "demo_mode": self.app.demo_mode,
            "auth_page_hint": self.app.auth_page_hint,
        }
        if self.app._startup_stage == "failed" or self.app._startup_error:
            payload = {
                "status": "failed",
                "stage": "failed",
                "version": app_version,
                "network_ready": False,
                "network_degraded": True,
                "ui_ready": True,
                "listen_host": self.app.listen_host,
                "listen_port": self.app.listen_port,
                "https_enabled": self.app.use_https,
                "is_loopback_bind": is_loopback_bind_host(self.app.listen_host),
                "plugins_enabled": self.app.plugins_enabled,
                "first_startup": bool(getattr(self.app, "_first_startup", False)),
                **demo_fields,
                **self.app._landlock_status_dict(),
                "webtransport": self.app._webtransport_status_dict(),
            }
            if self.app._startup_error:
                payload["error"] = self.app._startup_error
            if self.app._rns_recovery_actions:
                payload["recovery_actions"] = list(self.app._rns_recovery_actions)
            return payload
        ready = bool(self.app._network_ready) and bool(
            self.app.current_context and self.app.current_context.running,
        )
        stage = "ready" if ready else (self.app._startup_stage or "starting")
        return {
            "status": "ok" if ready else "starting",
            "stage": stage,
            "version": app_version,
            "network_ready": ready,
            "network_degraded": False,
            "ui_ready": True if ready else bool(self.app._ui_ready),
            "listen_host": self.app.listen_host,
            "listen_port": self.app.listen_port,
            "https_enabled": self.app.use_https,
            "is_loopback_bind": is_loopback_bind_host(self.app.listen_host),
            "plugins_enabled": self.app.plugins_enabled,
            "first_startup": bool(getattr(self.app, "_first_startup", False)),
            **demo_fields,
            **self.app._landlock_status_dict(),
            "webtransport": self.app._webtransport_status_dict(),
        }

    def _webtransport_status_dict(self) -> dict:
        state = getattr(self.app, "webtransport_state", None)
        if state is None:
            from meshchatx.src.backend.webtransport_sidecar import (
                WebTransportSidecarState,
            )

            state = WebTransportSidecarState()
            self.app.webtransport_state = state
        return state.status_dict()

    def wait_until_network_ready(self, timeout: float | None = None) -> bool:
        if (
            self.app._network_ready
            and self.app.current_context
            and self.app.current_context.running
        ):
            return True
        return self.app._network_ready_event.wait(timeout)

    def start_network_setup_in_background(
        self,
        identity: RNS.Identity | None = None,
    ) -> None:
        pending = identity if identity is not None else self.app._pending_identity
        if pending is None:
            raise RuntimeError("No identity available for network setup")
        self.app._pending_identity = pending
        if (
            self.app._network_ready
            and self.app.current_context
            and self.app.current_context.running
        ):
            return
        with self.app._network_setup_lock:
            if (
                self.app._network_setup_thread
                and self.app._network_setup_thread.is_alive()
            ):
                return
            self.app._set_startup_stage("starting")
            thread = threading.Thread(
                target=self.app._run_network_setup,
                name="meshchatx-network-setup",
                daemon=True,
            )
            self.app._network_setup_thread = thread
            thread.start()

    def _run_network_setup(self) -> None:
        identity = self.app._pending_identity
        if identity is None:
            self.app._set_startup_stage(
                "failed", "No identity available for network setup"
            )
            return
        try:
            if self.app._reticulum_config_choice_required:
                self.app._set_startup_stage("config_choice")
                self.app._reticulum_config_choice_event.wait()
            self.app.setup_identity(identity)
            if self.app.config is not None and getattr(
                self.app, "session_secret_key", None
            ):
                try:
                    self.app.config.auth_session_secret.set(self.app.session_secret_key)
                except Exception as exc:
                    print(f"Failed to persist session secret into config: {exc}")
            self.app._mark_network_ready()
            self.app._finish_deferred_startup_services()
            print("Network stack ready", flush=True)
            if self.app.websocket_clients:
                try:
                    AsyncUtils.run_async(
                        self.app.websocket_broadcast(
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
            self.app._mark_network_degraded(str(exc))
            if self.app.websocket_clients:
                try:
                    AsyncUtils.run_async(
                        self.app.websocket_broadcast(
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
        ctx = self.app.current_context
        if (
            ctx is not None
            and getattr(ctx, "identity_hash", None) == identity_hash
            and getattr(ctx, "config", None) is not None
        ):
            return limited_bandwidth_enabled(ctx.config)
        database_path = os.path.join(
            self.app.storage_dir,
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
            if subject is None and self.app.current_context is not None:
                subject = self.app.current_context.identity
            enabled = (
                self.app._limited_bandwidth_enabled_for_identity(subject)
                if subject is not None
                else False
            )
            set_discovery_autoconnect_paused(enabled)
        except Exception as exc:
            logger.debug("Could not apply limited-bandwidth discovery gate: %s", exc)
