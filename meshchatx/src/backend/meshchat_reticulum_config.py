# SPDX-License-Identifier: 0BSD AND MIT

import copy
import os

import RNS

from meshchatx.src.backend import i2p_support
from meshchatx.src.backend.interface_editor import InterfaceEditor
from meshchatx.src.backend.rns_startup_recovery import consume_recovery_report


class ReticulumMeshChatReticulumConfigMixin:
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
                            values[key] = None if value is None else int(value)
                        except (TypeError, ValueError):
                            values[key] = None
                    else:
                        try:
                            values[key] = None if value is None else float(value)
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
