# SPDX-License-Identifier: 0BSD AND MIT

import asyncio
import logging
import os

from meshchatx.src.backend.async_utils import AsyncUtils
from meshchatx.src.backend.constants import (
    DEFAULT_DISPLAY_NAME,
    MIN_ANNOUNCE_INTERVAL_SECONDS,
)
from meshchatx.src.backend.map_overlay_manager import (
    CONFIG_CLAMPS,
    clamp_overlay_config_value,
)

logger = logging.getLogger("meshchatx")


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


class ReticulumMeshChatConfigUpdateMixin:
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
            if value:
                manager = getattr(
                    self.current_context,
                    "auto_propagation_manager",
                    None,
                )
                trigger = getattr(manager, "trigger_check", None)
                if callable(trigger):
                    trigger()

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
            previous_effective_auth = self.auth_enabled
            self.config.auth_enabled.set(value)
            if self.auth_enabled != previous_effective_auth:
                # Sessions minted under the previous auth posture must not
                # survive the toggle. When --auth / MESHCHAT_AUTH=true or
                # env-managed OIDC keeps runtime auth enforced, the effective
                # posture never changed and the admin session stays valid.
                self._bump_auth_session_epoch()

            # if disabling auth, also remove the password hash from config
            if not value:
                self.config.oidc_enabled.set(False)
                # Only drop the stored password when the request actually
                # turns authentication off. Env-managed OIDC can keep auth
                # enforced, and wiping the hash in that state strands the
                # admin's local credential while the endpoint still demands
                # authentication.
                if not self._oidc_ready() and not bool(
                    getattr(self, "auth_enabled_initial", False)
                ):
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
                v = 30 if v_raw is None else int(v_raw)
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
