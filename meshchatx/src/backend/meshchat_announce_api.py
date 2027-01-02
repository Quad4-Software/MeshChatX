# SPDX-License-Identifier: 0BSD AND MIT

import base64
import contextlib
from datetime import UTC, datetime

import RNS

from meshchatx.src.backend.async_utils import AsyncUtils
from meshchatx.src.backend.config_manager import effective_geocoder_url
from meshchatx.src.backend.meshchat_config_update import SERIALIZE_CONFIG_DENY
from meshchatx.src.backend.meshchat_utils import (
    clamp_interval_floor,
    hex_identifier_to_bytes,
    normalize_hex_identifier,
    parse_lxmf_display_name,
    parse_nomadnetwork_node_display_name,
)
from meshchatx.src.backend.rrc import protocol as rrc_protocol
from meshchatx.src.backend.websocket_runtime import app_has_ws_topic_subscribers


class ReticulumMeshChatAnnounceApiMixin:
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
            "auth_env_managed": bool(getattr(self, "auth_enabled_initial", False)),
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
                if not identity:
                    # The hash can name an identity rather than a destination;
                    # destination-only recall misses those.
                    identity = RNS.Identity.recall(hash_bytes, from_identity_hash=True)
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
                    identity = RNS.Identity.recall(
                        identity_hash_bytes, from_identity_hash=True
                    )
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
        if not app_has_ws_topic_subscribers(self, "announce"):
            return
        AsyncUtils.run_async(
            self.websocket_broadcast(
                {
                    "type": "announce",
                    "announce": announce_dict,
                },
            ),
        )
