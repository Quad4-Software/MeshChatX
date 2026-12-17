// SPDX-License-Identifier: 0BSD

import { computed } from "vue";
import { apiPath } from "../../js/constants";
import { getAllSettingsSectionKeywords } from "../../js/registries/settingsSectionRegistry";
import { isMicronWasmBundled } from "../../js/MicronWasmLoader.js";
import { isAndroidLocationSupported } from "../../js/androidLocation.js";
import { getSettingsTab, SETTINGS_TABS, settingsTabHasVisibleSections } from "../../js/settings/settingsTabs.js";

export function useSettingsPageComputeds(options) {
    const {
        t,
        config,
        searchQuery,
        searchTabFilter,
        settingsMode,
        activeSettingsTab,
        settingsSearchMatchedKeys,
        settingsSearchActive,
    } = options;

    const sectionKeywords = computed(() => {
        return getAllSettingsSectionKeywords();
    });
    const micronWasmBundledInBuild = computed(() => {
        return isMicronWasmBundled();
    });
    const oidcRedirectUri = computed(() => {
        return window.location.origin + apiPath("/auth/oidc/callback");
    });
    const effectiveSettingsTab = computed(() => {
        if (settingsMode.value === "simple") {
            const tab = getSettingsTab(activeSettingsTab.value);
            if (!settingsTabHasVisibleSections(tab, "simple")) {
                const first = SETTINGS_TABS.find((t) => settingsTabHasVisibleSections(t, "simple"));
                if (first) {
                    return first.id;
                }
            }
        }
        return activeSettingsTab.value;
    });
    const settingsSearchMatchCounts = computed(() => {
        /** @type {Record<string, number>} */
        const counts = {};
        const matched = settingsSearchMatchedKeys.value;
        for (const tab of SETTINGS_TABS) {
            counts[tab.id] = matched ? tab.sections.filter((sectionKey) => matched.has(sectionKey)).length : 0;
        }
        return counts;
    });
    const settingsSearchMatchTotal = computed(() => {
        return settingsSearchMatchedKeys.value ? settingsSearchMatchedKeys.value.size : 0;
    });
    const hasSearchResults = computed(() => {
        if (!settingsSearchActive.value) return true;
        return settingsSearchMatchTotal.value > 0;
    });
    const settingsNavActiveTab = computed(() => {
        if (settingsSearchActive.value) {
            const filter = searchTabFilter.value;
            if (filter && settingsSearchMatchCounts.value[filter] > 0) {
                return filter;
            }
            return "";
        }
        return effectiveSettingsTab.value;
    });
    const safeConfig = computed(() => {
        if (!config) {
            return {
                display_name: "",
                identity_hash: "",
                lxmf_address_hash: "",
                theme: "system",
                is_transport_enabled: false,
                location_source: "disabled",
                location_manual_lat: "0.0",
                location_manual_lon: "0.0",
                location_manual_alt: "0.0",
            };
        }
        return config;
    });
    const previewTextStyle = computed(() => {
        const size = config?.message_font_size || 14;
        return { "font-size": `${size}px` };
    });
    const messageIconPreviewStyle = computed(() => {
        const size = Number(config?.message_icon_size) || 28;
        return {
            width: `${size}px`,
            height: `${size}px`,
            minWidth: `${size}px`,
            minHeight: `${size}px`,
            transition: "width 120ms linear, height 120ms linear",
        };
    });
    const inboundStampsEnabled = computed(() => {
        const c = config?.lxmf_inbound_stamp_cost;
        return (typeof c === "number" ? c : Number(c) || 0) > 0;
    });
    const mapOverlayLimitFields = computed(() => {
        return [
            {
                key: "map_overlay_max_bytes",
                labelKey: "app.map_overlay_max_bytes",
                min: 65536,
                max: 67108864,
            },
            {
                key: "map_overlay_max_features",
                labelKey: "app.map_overlay_max_features",
                min: 100,
                max: 500000,
            },
            {
                key: "map_overlay_max_kmz_uncompressed_bytes",
                labelKey: "app.map_overlay_max_kmz_uncompressed_bytes",
                min: 262144,
                max: 134217728,
            },
            {
                key: "map_overlay_max_sources",
                labelKey: "app.map_overlay_max_sources",
                min: 1,
                max: 256,
            },
            {
                key: "map_overlay_max_concurrent_jobs",
                labelKey: "app.map_overlay_max_concurrent_jobs",
                min: 1,
                max: 8,
            },
            {
                key: "map_overlay_path_timeout_seconds",
                labelKey: "app.map_overlay_path_timeout_seconds",
                min: 5,
                max: 300,
            },
            {
                key: "map_overlay_transfer_timeout_seconds",
                labelKey: "app.map_overlay_transfer_timeout_seconds",
                min: 15,
                max: 600,
            },
            {
                key: "map_overlay_job_timeout_seconds",
                labelKey: "app.map_overlay_job_timeout_seconds",
                min: 30,
                max: 1800,
            },
            {
                key: "map_overlay_max_retries",
                labelKey: "app.map_overlay_max_retries",
                min: 0,
                max: 10,
            },
            {
                key: "map_overlay_retry_delay_seconds",
                labelKey: "app.map_overlay_retry_delay_seconds",
                min: 1,
                max: 120,
            },
        ];
    });
    const isMeshChatXAndroid = computed(() => {
        return (
            typeof window !== "undefined" &&
            window.MeshChatXAndroid &&
            typeof window.MeshChatXAndroid.getPlatform === "function" &&
            window.MeshChatXAndroid.getPlatform() === "android"
        );
    });
    const isAndroidLocationSourceAvailable = computed(() => {
        return isAndroidLocationSupported();
    });

    return {
        sectionKeywords,
        micronWasmBundledInBuild,
        oidcRedirectUri,
        effectiveSettingsTab,
        settingsNavActiveTab,
        settingsSearchMatchCounts,
        settingsSearchMatchTotal,
        hasSearchResults,
        safeConfig,
        previewTextStyle,
        messageIconPreviewStyle,
        inboundStampsEnabled,
        mapOverlayLimitFields,
        isMeshChatXAndroid,
        isAndroidLocationSourceAvailable,
    };
}
