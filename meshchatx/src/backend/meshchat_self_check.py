# SPDX-License-Identifier: 0BSD AND MIT


import contextlib
import os
import shutil
import time

from meshchatx.src.backend.reticulum_config_guard import (
    reticulum_config_has_required_sections,
)
from meshchatx.src.env_utils import env_str


class ReticulumMeshChatSelfCheckMixin:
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
