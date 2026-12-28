// SPDX-License-Identifier: 0BSD AND MIT

import { reactive, ref } from "vue";
import { DEFAULT_SETTINGS_TAB } from "../../js/settings/settingsTabs.js";
import { createDefaultSettingsConfig, createDefaultServerSecurity } from "./settingsPageDefaults.js";

export function useSettingsPageState() {
    const settingsSearchInput = ref(null);
    const importFile = ref(null);
    const importFolderFile = ref(null);
    const nomadnetFavouritesImportFile = ref(null);
    const shortcutsExpanded = ref(typeof window !== "undefined" ? window.innerWidth >= 1024 : true);
    const config = reactive(createDefaultSettingsConfig());
    const serverSecurity = reactive(createDefaultServerSecurity());
    const exposureAckFirewall = ref(false);
    const exposureAckVpn = ref(false);
    const oidcClientSecret = ref("");
    const oidcSecretDirty = ref(false);
    const oidcSecretClear = ref(false);
    const lxmfIncomingDeliveryPreset = ref("10mb");
    const lxmfIncomingDeliveryCustomAmount = ref(10);
    const lxmfIncomingDeliveryCustomUnit = ref("mb");
    const lxmfPropagationTransferLimitInputMb = ref(0.256);
    const lxmfPropagationSyncLimitInputMb = ref(10.24);
    const lastRememberedInboundStampCost = ref(8);
    const shortcuts = ref([]);
    const reloadingRns = ref(false);
    const reloadRnsStatusMessage = ref("");
    const searchQuery = ref("");
    const searchTabFilter = ref(null);
    const settingsMode = ref("simple");
    const activeSettingsTab = ref(DEFAULT_SETTINGS_TAB);
    const micronWasmUpdateModalOpen = ref(false);
    const micronWasmReleaseLabel = ref(null);
    const micronWasmReleaseIsOverride = ref(false);
    const trustedTelemetryPeers = ref([]);
    const stickerCount = ref(0);
    const stickerImportReplaceDuplicates = ref(false);
    const gifCount = ref(0);
    const gifImportReplaceDuplicates = ref(false);
    const visualiserShowDisabledInterfaces = ref(false);
    const visualiserShowDiscoveredInterfaces = ref(false);
    const visualiserRenderer = ref("auto");
    const visualiserViewMode = ref("flat");
    const rpcKeyVisible = ref(false);
    const desktopCloseSettings = reactive({
        closeBehavior: "ask",
        trayEnabled: true,
    });
    const screenSecurityEnabled = ref(false);
    const screenSecuritySaving = ref(false);
    const showWindowsScreenSecurity = ref(false);
    const androidShellPrivacy = reactive({
        blockScreenshots: false,
        clearClipboardOnBackground: false,
    });
    const androidRemoteBackendUrl = ref("");
    const androidEffectiveBackendUrl = ref("");
    const androidRemoteBackendActive = ref(false);
    let onWindowResize = null;

    function replaceConfigState(next) {
        const source = next && typeof next === "object" ? next : {};
        for (const key of Object.keys(config)) {
            delete config[key];
        }
        Object.assign(config, source);
    }

    return {
        settingsSearchInput,
        importFile,
        importFolderFile,
        nomadnetFavouritesImportFile,
        shortcutsExpanded,
        config,
        serverSecurity,
        exposureAckFirewall,
        exposureAckVpn,
        oidcClientSecret,
        oidcSecretDirty,
        oidcSecretClear,
        lxmfIncomingDeliveryPreset,
        lxmfIncomingDeliveryCustomAmount,
        lxmfIncomingDeliveryCustomUnit,
        lxmfPropagationTransferLimitInputMb,
        lxmfPropagationSyncLimitInputMb,
        lastRememberedInboundStampCost,
        shortcuts,
        reloadingRns,
        reloadRnsStatusMessage,
        searchQuery,
        searchTabFilter,
        settingsMode,
        activeSettingsTab,
        micronWasmUpdateModalOpen,
        micronWasmReleaseLabel,
        micronWasmReleaseIsOverride,
        trustedTelemetryPeers,
        stickerCount,
        stickerImportReplaceDuplicates,
        gifCount,
        gifImportReplaceDuplicates,
        visualiserShowDisabledInterfaces,
        visualiserShowDiscoveredInterfaces,
        visualiserRenderer,
        visualiserViewMode,
        rpcKeyVisible,
        desktopCloseSettings,
        screenSecurityEnabled,
        screenSecuritySaving,
        showWindowsScreenSecurity,
        androidShellPrivacy,
        androidRemoteBackendUrl,
        androidEffectiveBackendUrl,
        androidRemoteBackendActive,
        onWindowResize,
        replaceConfigState,
    };
}
