// SPDX-License-Identifier: 0BSD

import Utils from "../../js/Utils";
import ToastUtils from "../../js/ToastUtils";
import { readTextFromClipboard } from "../../js/clipboardUtils.js";
import { applyAppearanceTheme } from "../../theme/themeEngine.js";
import { normalizeUiLocaleCode, setLocale } from "../../js/localeLoader.js";
import {
    sanitizeColorConfigFields as normalizeConfigColors,
    patchServerConfig,
} from "../../js/settings/settingsConfigService";
import {
    incomingDeliveryBytesFromCustom,
    incomingDeliveryBytesFromPresetKey,
    syncIncomingDeliveryFieldsFromBytes,
} from "../../js/settings/incomingDeliveryLimit";
import { mbToBytes } from "../../js/settings/settingsByteFormat.js";
import { normalizeRetentionValue } from "../../js/localMessageRetention";
import { isMicronWasmBundled } from "../../js/MicronWasmLoader.js";
import { getMicronWasmRuntimeOverride } from "../../js/MicronWasmRuntimeOverride.js";
import { getEffectiveMicronWasmReleaseLabel } from "../../js/micronWasmVersion.js";

export function useSettingsAppearanceHandlers(options = {}) {
    const {
        t,
        config,
        resolveComponentI18n,
        replaceConfigState,
        lxmfIncomingDeliveryPreset,
        lxmfIncomingDeliveryCustomAmount,
        lxmfIncomingDeliveryCustomUnit,
        lxmfPropagationTransferLimitInputMb,
        lxmfPropagationSyncLimitInputMb,
        lastRememberedInboundStampCost,
        micronWasmReleaseLabel,
        micronWasmReleaseIsOverride,
        updateConfig,
        queueConfigSave,
        cancelConfigSave,
        syncLxmfTransferLimitInputs,
    } = options;

    async function resetAppearanceDefaults() {
        config.theme = "system";
        config.theme_preset = "default";
        config.accent_color = null;
        config.custom_canvas_color = null;
        config.custom_surface_color = null;
        config.messages_sidebar_position = "left";
        config.app_sidebar_layout = "grouped";
        config.message_font_size = 14;
        config.message_icon_size = 28;
        config.ui_transparency = 0;
        config.ui_glass_enabled = true;
        config.message_outbound_bubble_color = "#4f46e5";
        config.message_inbound_bubble_color = null;
        config.message_failed_bubble_color = "#ef4444";
        config.message_waiting_bubble_color = "#e5e7eb";
        applyAppearanceTheme(config);
        await updateConfig(
            {
                theme: "system",
                theme_preset: "default",
                accent_color: null,
                custom_canvas_color: null,
                custom_surface_color: null,
                messages_sidebar_position: "left",
                app_sidebar_layout: "grouped",
                message_font_size: 14,
                message_icon_size: 28,
                ui_transparency: 0,
                ui_glass_enabled: true,
                message_outbound_bubble_color: "#4f46e5",
                message_inbound_bubble_color: null,
                message_failed_bubble_color: "#ef4444",
                message_waiting_bubble_color: "#e5e7eb",
            },
            "appearance"
        );
    }

    async function onMessageBubbleColorChange(type) {
        const timeoutKey = `message_${type}_bubble_color`;
        queueConfigSave(
            timeoutKey,
            async () => {
                const configKey = `message_${type}_bubble_color`;
                await updateConfig(
                    {
                        [configKey]: config[configKey],
                    },
                    configKey
                );
            },
            1000
        );
    }

    async function onLanguageSectionChange(language) {
        config.language = language;
        await onLanguageChange();
    }

    async function onLanguageChange() {
        const code = normalizeUiLocaleCode(config.language);
        config.language = code;
        await setLocale(resolveComponentI18n(), code);
        await updateConfig(
            {
                language: code,
            },
            "language"
        );
    }

    async function onAutoResendFailedMessagesWhenAnnounceReceivedChangeWrapper(value) {
        config.auto_resend_failed_messages_when_announce_received = value;
        await onAutoResendFailedMessagesWhenAnnounceReceivedChange();
    }

    async function onDeliveryHelptipsEnabledChangeWrapper(value) {
        config.delivery_helptips_enabled = value;
        await onDeliveryHelptipsEnabledChange();
    }

    async function onDeliveryHelptipsEnabledChange() {
        await updateConfig(
            {
                delivery_helptips_enabled: config.delivery_helptips_enabled,
            },
            "delivery_helptips"
        );
    }

    async function onAutoResendFailedMessagesWhenAnnounceReceivedChange() {
        await updateConfig(
            {
                auto_resend_failed_messages_when_announce_received:
                    config.auto_resend_failed_messages_when_announce_received,
            },
            "auto_resend"
        );
    }

    async function onAllowAutoResendingFailedMessagesWithAttachmentsChangeWrapper(value) {
        config.allow_auto_resending_failed_messages_with_attachments = value;
        await onAllowAutoResendingFailedMessagesWithAttachmentsChange();
    }

    async function onAllowAutoResendingFailedMessagesWithAttachmentsChange() {
        await updateConfig(
            {
                allow_auto_resending_failed_messages_with_attachments:
                    config.allow_auto_resending_failed_messages_with_attachments,
            },
            "retry_attachments"
        );
    }

    async function onAutoSendFailedMessagesToPropagationNodeChangeWrapper(value) {
        config.auto_send_failed_messages_to_propagation_node = value;
        await onAutoSendFailedMessagesToPropagationNodeChange();
    }

    async function onAutoSendFailedMessagesToPropagationNodeChange() {
        await updateConfig(
            {
                auto_send_failed_messages_to_propagation_node: config.auto_send_failed_messages_to_propagation_node,
            },
            "auto_fallback"
        );
    }

    async function onShowSuggestedCommunityInterfacesChangeWrapper(value) {
        config.show_suggested_community_interfaces = value;
        await onShowSuggestedCommunityInterfacesChange();
    }

    async function onShowSuggestedCommunityInterfacesChange() {
        await updateConfig(
            {
                show_suggested_community_interfaces: config.show_suggested_community_interfaces,
            },
            "community_interfaces"
        );
    }

    async function onLxmfPreferredPropagationNodeDestinationHashChange() {
        queueConfigSave(
            "preferred_node",
            async () => {
                await savePreferredPropagationNodeHash(false);
            },
            1000,
            ["lxmf_preferred_propagation_node_destination_hash"]
        );
    }

    function onPreferredPropagationNodePaste(event) {
        const text = event.clipboardData?.getData("text") || "";
        const parsed = Utils.parseDestinationHash(text);
        if (!parsed) {
            return;
        }
        event.preventDefault();
        config.lxmf_preferred_propagation_node_destination_hash = parsed;
        savePreferredPropagationNodeHash(true);
    }

    async function pastePreferredPropagationNodeHash() {
        const result = await readTextFromClipboard();
        if (!result.ok) {
            ToastUtils.error(t("messages.failed_read_clipboard"));
            return;
        }
        const parsed = Utils.parseDestinationHash(result.text);
        if (!parsed) {
            ToastUtils.error(t("tools.propagation_nodes.invalid_hash"));
            return;
        }
        config.lxmf_preferred_propagation_node_destination_hash = parsed;
        await savePreferredPropagationNodeHash(true);
    }

    async function clearPreferredPropagationNodeHash() {
        config.lxmf_preferred_propagation_node_destination_hash = "";
        await savePreferredPropagationNodeHash(true);
    }

    async function savePreferredPropagationNodeHash(showInvalidToast) {
        cancelConfigSave("preferred_node");
        const raw = config.lxmf_preferred_propagation_node_destination_hash;
        const trimmed = (raw || "").toString().trim();
        if (!trimmed) {
            await updateConfig(
                {
                    lxmf_preferred_propagation_node_destination_hash: null,
                },
                "preferred_node"
            );
            return;
        }
        const parsed = Utils.parseDestinationHash(trimmed);
        if (!parsed) {
            if (showInvalidToast) {
                ToastUtils.error(t("tools.propagation_nodes.invalid_hash"));
            }
            return;
        }
        config.lxmf_preferred_propagation_node_destination_hash = parsed;
        const patch = {
            lxmf_preferred_propagation_node_destination_hash: parsed,
        };
        if (config.lxmf_preferred_propagation_node_auto_select) {
            patch.lxmf_preferred_propagation_node_auto_select = false;
            config.lxmf_preferred_propagation_node_auto_select = false;
        }
        await updateConfig(patch, "preferred_node");
    }

    async function onLxmfPreferredPropagationNodeAutoSelectChange() {
        await updateConfig(
            {
                lxmf_preferred_propagation_node_auto_select: config.lxmf_preferred_propagation_node_auto_select,
            },
            "auto_select_node"
        );
    }

    async function onLxmfLocalPropagationNodeEnabledChangeWrapper(value) {
        config.lxmf_local_propagation_node_enabled = value;
        await onLxmfLocalPropagationNodeEnabledChange();
    }

    async function onLxmfLocalPropagationNodeEnabledChange() {
        await updateConfig(
            {
                lxmf_local_propagation_node_enabled: config.lxmf_local_propagation_node_enabled,
            },
            "local_node"
        );
    }

    async function onLxmfPreferredPropagationNodeAutoSyncIntervalSecondsChange() {
        await updateConfig(
            {
                lxmf_preferred_propagation_node_auto_sync_interval_seconds:
                    config.lxmf_preferred_propagation_node_auto_sync_interval_seconds,
            },
            "auto_sync"
        );
    }

    async function onLxmfIncomingDeliveryPresetChange() {
        if (lxmfIncomingDeliveryPreset.value === "custom") {
            const incoming = syncIncomingDeliveryFieldsFromBytes(config.lxmf_delivery_transfer_limit_in_bytes);
            lxmfIncomingDeliveryCustomAmount.value = incoming.customAmount;
            lxmfIncomingDeliveryCustomUnit.value = incoming.customUnit;
            return;
        }
        const bytes = incomingDeliveryBytesFromPresetKey(lxmfIncomingDeliveryPreset.value);
        if (bytes == null) {
            return;
        }
        await updateConfig(
            {
                lxmf_delivery_transfer_limit_in_bytes: bytes,
            },
            "incoming_message_size"
        );
    }

    async function onLxmfIncomingDeliveryCustomChange() {
        if (lxmfIncomingDeliveryPreset.value !== "custom") {
            return;
        }
        queueConfigSave(
            "delivery_transfer_limit",
            async () => {
                await updateConfig({
                    lxmf_delivery_transfer_limit_in_bytes: incomingDeliveryBytesFromCustom(
                        lxmfIncomingDeliveryCustomAmount.value,
                        lxmfIncomingDeliveryCustomUnit.value
                    ),
                });
            },
            1000,
            ["lxmf_delivery_transfer_limit_in_bytes"]
        );
    }

    async function onLxmfPropagationTransferLimitChange() {
        queueConfigSave(
            "propagation_transfer_limit",
            async () => {
                await updateConfig({
                    lxmf_propagation_transfer_limit_in_bytes: mbToBytes(lxmfPropagationTransferLimitInputMb.value),
                });
            },
            1000,
            ["lxmf_propagation_transfer_limit_in_bytes"]
        );
    }

    async function onLxmfPropagationSyncLimitChange() {
        queueConfigSave(
            "propagation_sync_limit",
            async () => {
                await updateConfig({
                    lxmf_propagation_sync_limit_in_bytes: mbToBytes(lxmfPropagationSyncLimitInputMb.value),
                });
            },
            1000,
            ["lxmf_propagation_sync_limit_in_bytes"]
        );
    }

    async function onInboundStampsEnabledChange(enabled) {
        if (!enabled) {
            const cur = Number(config.lxmf_inbound_stamp_cost);
            if (cur > 0) {
                lastRememberedInboundStampCost.value = Math.min(254, cur);
            }
            config.lxmf_inbound_stamp_cost = 0;
            await updateConfig(
                {
                    lxmf_inbound_stamp_cost: 0,
                },
                "inbound_stamp_cost_label"
            );
            return;
        }
        const restore = Math.min(254, Math.max(1, Number(lastRememberedInboundStampCost.value) || 8));
        config.lxmf_inbound_stamp_cost = restore;
        await updateConfig(
            {
                lxmf_inbound_stamp_cost: restore,
            },
            "inbound_stamp_cost_label"
        );
    }

    async function onLxmfInboundStampCostChange() {
        queueConfigSave(
            "inbound_stamp",
            async () => {
                let cost = Number(config.lxmf_inbound_stamp_cost);
                if (!cost || cost < 1) {
                    cost = 8;
                    config.lxmf_inbound_stamp_cost = cost;
                } else if (cost > 254) {
                    cost = 254;
                    config.lxmf_inbound_stamp_cost = cost;
                }
                lastRememberedInboundStampCost.value = cost;
                await updateConfig(
                    {
                        lxmf_inbound_stamp_cost: cost,
                    },
                    "inbound_stamp_cost_label"
                );
            },
            1000,
            ["lxmf_inbound_stamp_cost"]
        );
    }

    async function onLxmfPropagationNodeStampCostChange() {
        queueConfigSave(
            "propagation_stamp",
            async () => {
                await updateConfig(
                    {
                        lxmf_propagation_node_stamp_cost: config.lxmf_propagation_node_stamp_cost,
                    },
                    "propagation_stamp_cost_label"
                );
            },
            1000,
            ["lxmf_propagation_node_stamp_cost"]
        );
    }

    async function onLxmfPropagationSequentialValidationChange(value) {
        await updateConfig({
            lxmf_propagation_sequential_validation: value,
        });
    }

    async function onLxmfPropagationStaticPeersBypassChange(value) {
        await updateConfig({
            lxmf_propagation_static_peers_bypass_sequential: value,
        });
    }

    async function onLxmfPropagationMaxInboundSyncsChange() {
        queueConfigSave(
            "propagation_max_inbound_syncs",
            async () => {
                let v = Number(config.lxmf_propagation_max_inbound_syncs);
                if (!v || v < 1) v = 1;
                else if (v > 64) v = 64;
                config.lxmf_propagation_max_inbound_syncs = v;
                await updateConfig({
                    lxmf_propagation_max_inbound_syncs: v,
                });
            },
            1000,
            ["lxmf_propagation_max_inbound_syncs"]
        );
    }

    async function onLxmfFloodProtectionEnabledChange(value) {
        await updateConfig({
            lxmf_flood_protection_enabled: value,
        });
    }

    async function onLxmfFloodThresholdChange() {
        queueConfigSave(
            "flood_threshold",
            async () => {
                let v = Number(config.lxmf_flood_threshold_per_minute);
                if (!v || v < 1) v = 30;
                else if (v > 1000) v = 1000;
                config.lxmf_flood_threshold_per_minute = v;
                await updateConfig({
                    lxmf_flood_threshold_per_minute: v,
                });
            },
            1000,
            ["lxmf_flood_threshold_per_minute"]
        );
    }

    async function onLxmfFloodMaxStampCostChange() {
        queueConfigSave(
            "flood_max_cost",
            async () => {
                let v = Number(config.lxmf_flood_max_stamp_cost);
                if (!v || v < 1) v = 24;
                else if (v > 254) v = 254;
                config.lxmf_flood_max_stamp_cost = v;
                await updateConfig({
                    lxmf_flood_max_stamp_cost: v,
                });
            },
            1000,
            ["lxmf_flood_max_stamp_cost"]
        );
    }

    async function onLxmfFloodCooldownChange() {
        queueConfigSave(
            "flood_cooldown",
            async () => {
                let v = Number(config.lxmf_flood_cooldown_seconds);
                if (!v || v < 30) v = 30;
                else if (v > 3600) v = 3600;
                config.lxmf_flood_cooldown_seconds = v;
                await updateConfig({
                    lxmf_flood_cooldown_seconds: v,
                });
            },
            1000,
            ["lxmf_flood_cooldown_seconds"]
        );
    }

    async function onPageArchiverEnabledChangeWrapper(value) {
        config.page_archiver_enabled = value;
        await updateConfig(
            {
                page_archiver_enabled: config.page_archiver_enabled,
            },
            "page_archiver"
        );
    }

    async function onPageArchiverConfigChange() {
        queueConfigSave(
            "page_archiver",
            async () => {
                await updateConfig(
                    {
                        page_archiver_max_versions: config.page_archiver_max_versions,
                        archives_max_storage_gb: config.archives_max_storage_gb,
                    },
                    "page_archiver"
                );
            },
            1000,
            ["page_archiver_max_versions", "archives_max_storage_gb"]
        );
    }

    async function onNomadRendererMarkdownToggle(value) {
        config.nomad_render_markdown_enabled = value;
        await updateConfig(
            {
                nomad_render_markdown_enabled: config.nomad_render_markdown_enabled,
            },
            null
        );
    }

    async function onNomadRendererHtmlToggle(value) {
        config.nomad_render_html_enabled = value;
        await updateConfig(
            {
                nomad_render_html_enabled: config.nomad_render_html_enabled,
            },
            null
        );
    }

    async function onNomadRendererPlaintextToggle(value) {
        config.nomad_render_plaintext_enabled = value;
        await updateConfig(
            {
                nomad_render_plaintext_enabled: config.nomad_render_plaintext_enabled,
            },
            null
        );
    }

    async function onNomadMicronWasmToggle(value) {
        const prev = config.nomad_micron_wasm_enabled;
        config.nomad_micron_wasm_enabled = value;
        try {
            const newConfig = await patchServerConfig({ nomad_micron_wasm_enabled: value }, window.api);
            replaceConfigState(newConfig);
            normalizeConfigColors(config);
            syncLxmfTransferLimitInputs();
        } catch (e) {
            config.nomad_micron_wasm_enabled = prev;
            ToastUtils.error(t("common.save_failed"));
            console.log(e);
        }
    }

    async function onNomadMicronDefaultEngineSelect(ev) {
        const v = ev.target.value === "wasm" ? "wasm" : "js";
        const prev = config.nomad_micron_default_engine === "wasm" ? "wasm" : "js";
        if (v === prev) {
            return;
        }
        try {
            const newConfig = await patchServerConfig({ nomad_micron_default_engine: v }, window.api);
            replaceConfigState(newConfig);
            normalizeConfigColors(config);
            syncLxmfTransferLimitInputs();
        } catch (e) {
            ev.target.value = prev;
            ToastUtils.error(t("common.save_failed"));
            console.log(e);
        }
    }

    function onMicronWasmOverrideSaved() {
        refreshMicronWasmReleaseInfo();
    }

    async function refreshMicronWasmReleaseInfo() {
        if (!isMicronWasmBundled()) {
            micronWasmReleaseLabel.value = null;
            micronWasmReleaseIsOverride.value = false;
            return;
        }
        micronWasmReleaseLabel.value = await getEffectiveMicronWasmReleaseLabel();
        try {
            const override = await getMicronWasmRuntimeOverride();
            micronWasmReleaseIsOverride.value = Boolean(override?.wasmBytes);
        } catch {
            micronWasmReleaseIsOverride.value = false;
        }
    }

    async function onNomadDefaultPagePathChange() {
        await updateConfig(
            {
                nomad_default_page_path: config.nomad_default_page_path,
            },
            null
        );
    }

    async function onNomadImageLoadingPolicyChange() {
        if (!config) {
            return;
        }
        const policy = String(config.nomad_image_loading_policy || "manual");
        const allowed = ["never", "manual", "auto", "always"];
        const safePolicy = allowed.includes(policy) ? policy : "manual";
        config.nomad_image_loading_policy = safePolicy;
        await updateConfig(
            {
                nomad_image_loading_policy: safePolicy,
            },
            null
        );
    }

    async function onStrangerAttachmentBlockChange(value) {
        if (!config) return;
        config.block_attachments_from_strangers = value;
        await updateConfig({ block_attachments_from_strangers: value }, "stranger_protection");
    }

    async function onBlockAllFromStrangersChange(value) {
        if (!config) return;
        config.block_all_from_strangers = value;
        await updateConfig({ block_all_from_strangers: value }, "stranger_protection");
    }

    async function onShowUnknownContactBannerChange(value) {
        if (!config) return;
        config.show_unknown_contact_banner = value;
        await updateConfig({ show_unknown_contact_banner: value }, "stranger_protection");
    }

    async function onWarnOnStrangerLinksChange(value) {
        if (!config) return;
        config.warn_on_stranger_links = value;
        await updateConfig({ warn_on_stranger_links: value }, "stranger_protection");
    }

    async function onLocalMessageAutoDeleteEnabledChange(value) {
        config.local_message_auto_delete_enabled = value;
        await updateConfig({ local_message_auto_delete_enabled: value }, "privacy_data");
    }

    function onLocalMessageAutoDeleteParamsChange() {
        queueConfigSave(
            "localMessageAutoDelete",
            async () => {
                const { value: v, unit: u } = normalizeRetentionValue(
                    config.local_message_auto_delete_value,
                    config.local_message_auto_delete_unit
                );
                config.local_message_auto_delete_value = v;
                config.local_message_auto_delete_unit = u;
                await updateConfig(
                    {
                        local_message_auto_delete_value: v,
                        local_message_auto_delete_unit: u,
                    },
                    "privacy_data"
                );
            },
            400,
            ["local_message_auto_delete_value", "local_message_auto_delete_unit"]
        );
    }

    async function onBanishedEffectEnabledChange(value) {
        config.banished_effect_enabled = value;
        await updateConfig(
            {
                banished_effect_enabled: value,
            },
            "banishment"
        );
    }

    function onBanishedTextChange(value) {
        config.banished_text = value;
        onBanishedConfigChange();
    }

    function onBanishedColorChange(value) {
        config.banished_color = value;
        onBanishedConfigChange();
    }

    async function onBanishedConfigChange() {
        queueConfigSave(
            "banished",
            async () => {
                await updateConfig(
                    {
                        banished_text: config.banished_text,
                        banished_color: config.banished_color,
                    },
                    "banishment"
                );
            },
            1000,
            ["banished_text", "banished_color"]
        );
    }

    async function onCrawlerEnabledChange(value) {
        await updateConfig(
            {
                crawler_enabled: value,
            },
            "smart_crawler"
        );
    }

    async function onCrawlerConfigChange() {
        queueConfigSave(
            "crawler",
            async () => {
                await updateConfig(
                    {
                        crawler_max_retries: config.crawler_max_retries,
                        crawler_retry_delay_seconds: config.crawler_retry_delay_seconds,
                        crawler_max_concurrent: config.crawler_max_concurrent,
                        crawler_max_hops: config.crawler_max_hops,
                        crawler_max_rtt_ms: config.crawler_max_rtt_ms,
                        crawler_max_depth: config.crawler_max_depth,
                        crawler_max_pages_per_node: config.crawler_max_pages_per_node,
                        crawler_requests_per_day_per_node: config.crawler_requests_per_day_per_node,
                        crawler_refresh_days: config.crawler_refresh_days,
                    },
                    "smart_crawler"
                );
            },
            1000,
            [
                "crawler_max_retries",
                "crawler_retry_delay_seconds",
                "crawler_max_concurrent",
                "crawler_max_hops",
                "crawler_max_rtt_ms",
                "crawler_max_depth",
                "crawler_max_pages_per_node",
                "crawler_requests_per_day_per_node",
                "crawler_refresh_days",
            ]
        );
    }

    return {
        resetAppearanceDefaults,
        onMessageBubbleColorChange,
        onLanguageSectionChange,
        onLanguageChange,
        onAutoResendFailedMessagesWhenAnnounceReceivedChangeWrapper,
        onDeliveryHelptipsEnabledChangeWrapper,
        onDeliveryHelptipsEnabledChange,
        onAutoResendFailedMessagesWhenAnnounceReceivedChange,
        onAllowAutoResendingFailedMessagesWithAttachmentsChangeWrapper,
        onAllowAutoResendingFailedMessagesWithAttachmentsChange,
        onAutoSendFailedMessagesToPropagationNodeChangeWrapper,
        onAutoSendFailedMessagesToPropagationNodeChange,
        onShowSuggestedCommunityInterfacesChangeWrapper,
        onShowSuggestedCommunityInterfacesChange,
        onLxmfPreferredPropagationNodeDestinationHashChange,
        onPreferredPropagationNodePaste,
        pastePreferredPropagationNodeHash,
        clearPreferredPropagationNodeHash,
        savePreferredPropagationNodeHash,
        onLxmfPreferredPropagationNodeAutoSelectChange,
        onLxmfLocalPropagationNodeEnabledChangeWrapper,
        onLxmfLocalPropagationNodeEnabledChange,
        onLxmfPreferredPropagationNodeAutoSyncIntervalSecondsChange,
        onLxmfIncomingDeliveryPresetChange,
        onLxmfIncomingDeliveryCustomChange,
        onLxmfPropagationTransferLimitChange,
        onLxmfPropagationSyncLimitChange,
        onInboundStampsEnabledChange,
        onLxmfInboundStampCostChange,
        onLxmfPropagationNodeStampCostChange,
        onLxmfPropagationSequentialValidationChange,
        onLxmfPropagationStaticPeersBypassChange,
        onLxmfPropagationMaxInboundSyncsChange,
        onLxmfFloodProtectionEnabledChange,
        onLxmfFloodThresholdChange,
        onLxmfFloodMaxStampCostChange,
        onLxmfFloodCooldownChange,
        onPageArchiverEnabledChangeWrapper,
        onPageArchiverConfigChange,
        onNomadRendererMarkdownToggle,
        onNomadRendererHtmlToggle,
        onNomadRendererPlaintextToggle,
        onNomadMicronWasmToggle,
        onNomadMicronDefaultEngineSelect,
        onMicronWasmOverrideSaved,
        refreshMicronWasmReleaseInfo,
        onNomadDefaultPagePathChange,
        onNomadImageLoadingPolicyChange,
        onStrangerAttachmentBlockChange,
        onBlockAllFromStrangersChange,
        onShowUnknownContactBannerChange,
        onWarnOnStrangerLinksChange,
        onLocalMessageAutoDeleteEnabledChange,
        onLocalMessageAutoDeleteParamsChange,
        onBanishedEffectEnabledChange,
        onBanishedTextChange,
        onBanishedColorChange,
        onBanishedConfigChange,
        onCrawlerEnabledChange,
        onCrawlerConfigChange,
    };
}
