// SPDX-License-Identifier: 0BSD AND MIT

import { computed, getCurrentInstance, onBeforeUnmount, onMounted, shallowRef, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useConfigStore } from "../../js/stores/configStore";
import Utils from "../../js/Utils";
import { copyValue } from "./settingsCopyValue.js";
import {
    onDetailedOutboundSendStatusChange,
    onOutboundTransferProgressEnabledChange,
    onMessageTimestampGroupingChange,
} from "./settingsDisplayToggles.js";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import GlobalEmitter from "../../js/GlobalEmitter";
import { getUiI18n } from "../../js/localeLoader.js";
import { useSettingsShellHandlers } from "./useSettingsShellHandlers.js";
import { useSettingsAppearanceHandlers } from "./useSettingsAppearanceHandlers.js";
import { useSettingsDataHandlers } from "./useSettingsDataHandlers.js";
import { useMessageAgePurge } from "../../js/settings/useMessageAgePurge.js";
import { useSelfTest } from "../../js/settings/useSelfTest.js";
import { useBatterySaver } from "../../js/settings/useBatterySaver.js";
import { useReticulumInstance } from "../../js/settings/useReticulumInstance.js";
import { bytesToMb, mbToBytes, formatByteSize } from "../../js/settings/settingsByteFormat.js";
import { matchesSettingSearch, matchesSettingSearchFuzzy, normalizeSearchString } from "../../js/settingsSearchUtils";
import { ALL_SETTINGS_SECTIONS } from "../../js/settings/settingsTabs.js";
import { EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../../js/constants";
import { MICRON_WASM_OVERRIDE_CHANGED_EVENT } from "../../js/micronWasmVersion.js";
import {
    UPDATE_SYSTEM_ROLLOUT,
    getKeyboardShortcuts,
    normalizeNomadnetFavouritesLayoutShape,
    parseNomadnetFavouritesImportData,
    sectionAvailable,
} from "../../js/settings/settingsPageFormat.js";
import { useTranslateUi } from "../../js/localeLoader.js";
import { useSettingsPageComputeds } from "./useSettingsPageComputeds.js";
import { useSettingsPageState } from "./useSettingsPageState.js";

export function useSettingsPage() {
    const formatSecondsAgoForI18n = Utils.formatSecondsAgoForI18n;

    const instance = getCurrentInstance();
    const ownerInstance = instance;
    const exposeI18n = shallowRef(null);
    function resolveComponentI18n() {
        const inst = getCurrentInstance() ?? ownerInstance;
        return exposeI18n.value ?? inst?.proxy?.$i18n ?? getUiI18n();
    }
    const injectedRouter = useRouter();
    const injectedRoute = useRoute();
    function resolveRouter() {
        return instance?.proxy?.$router ?? injectedRouter;
    }
    function resolveRoute() {
        return instance?.proxy?.$route ?? injectedRoute ?? { query: {}, params: {}, meta: {} };
    }
    const configStore = useConfigStore();
    const t = useTranslateUi();
    const {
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
    } = useSettingsPageState();

    const __useMessageAgePurge = useMessageAgePurge({ t });
    const {
        messageAgePurgeMode,
        messageAgePurgeDays,
        messageAgePurgeBeforeDate,
        messageAgePurgePreviewCount,
        messageAgePurgePreviewLoading,
        messageAgePurgeBusy,
        messageAgeFilterParams,
        refreshMessageAgePurgePreview,
        exportOldMessagesArchive,
        purgeOldMessages,
    } = __useMessageAgePurge;
    const __useSelfTest = useSelfTest({ t });
    const {
        selfTestRunning,
        selfTestResults,
        selfTestExpandedReasons,
        isSelfTestReasonExpanded,
        toggleSelfTestReason,
        runSelfTest,
        selfTestChecks,
        allSelfTestChecksPassed,
    } = __useSelfTest;
    const __useBatterySaver = useBatterySaver({ t });
    const {
        batterySaver,
        batteryInterfaceRows,
        batteryBitrateBusy,
        loadBatterySaverPrefsFromStorage,
        loadBatteryInterfaceRows,
        patchBatterySaver,
        onBatterySaverEnabledChange,
        onBatteryBitrateLimitChange,
        applyBatteryBitrateLimitsNow,
        restoreBatteryBitrateLimitsNow,
    } = __useBatterySaver;
    const __useReticulumInstance = useReticulumInstance({
        t,
        getRpcKeyVisible: () => rpcKeyVisible.value,
    });
    const {
        reticulumInstance,
        reticulumInstanceSaving,
        remoteManagementAllowedText,
        settingsMgmtIdentityPath,
        settingsMgmtIdentityHash,
        loadReticulumInstanceSettings,
        patchReticulumInstance,
        onShareInstanceChange,
        onLocalHopsDeltaChange,
        onRespondToProbesChange,
        onEnableRemoteManagementChange,
        saveRemoteManagementAllowed,
        onSettingsMgmtIdentityHash,
        onSharedInstanceTypeChange,
        onInstanceNameChange,
        onTuningChange,
        copyRpcConfigSnippet,
        displayedRpcConfigSnippet,
    } = __useReticulumInstance;

    const settingsSearchActive = computed(() => {
        return normalizeSearchString(searchQuery.value).length > 0;
    });
    const settingsSearchDisplay = computed(() => {
        return normalizeSearchString(searchQuery.value) || searchQuery.value;
    });
    const settingsSearchMatchedKeys = computed(() => {
        if (!settingsSearchActive.value) {
            return null;
        }
        const translate = (key) => t(key);
        const strict = ALL_SETTINGS_SECTIONS.filter(
            (key) =>
                sectionAvailable(key) && matchesSettingSearch(sectionSearchTexts(key), translate, searchQuery.value)
        );
        if (strict.length > 0) {
            return new Set(strict);
        }
        return new Set(
            ALL_SETTINGS_SECTIONS.filter(
                (key) =>
                    sectionAvailable(key) &&
                    matchesSettingSearchFuzzy(sectionSearchTexts(key), translate, searchQuery.value)
            )
        );
    });
    const {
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
    } = useSettingsPageComputeds({
        t,
        config,
        searchQuery,
        searchTabFilter,
        settingsMode,
        activeSettingsTab,
        settingsSearchActive,
        settingsSearchMatchedKeys,
    });

    const settingsMaintenanceLoaders = {
        loadStickerCount: null,
        loadGifCount: null,
    };

    const settingsShellApi = useSettingsShellHandlers({
        ownerInstance,
        resolveRoute,
        resolveRouter,
        replaceConfigState,
        t,
        config,
        serverSecurity,
        exposureAckFirewall,
        exposureAckVpn,
        desktopCloseSettings,
        showWindowsScreenSecurity,
        screenSecurityEnabled,
        screenSecuritySaving,
        visualiserShowDisabledInterfaces,
        visualiserShowDiscoveredInterfaces,
        visualiserRenderer,
        visualiserViewMode,
        trustedTelemetryPeers,
        searchQuery,
        searchTabFilter,
        settingsMode,
        activeSettingsTab,
        shortcuts,
        reloadingRns,
        reloadRnsStatusMessage,
        androidShellPrivacy,
        androidRemoteBackendUrl,
        androidEffectiveBackendUrl,
        androidRemoteBackendActive,
        lxmfIncomingDeliveryPreset,
        lxmfIncomingDeliveryCustomAmount,
        lxmfIncomingDeliveryCustomUnit,
        lxmfPropagationTransferLimitInputMb,
        lxmfPropagationSyncLimitInputMb,
        lastRememberedInboundStampCost,
        sectionKeywords,
        settingsSearchActive,
        settingsSearchMatchedKeys,
        settingsSearchMatchCounts,
        effectiveSettingsTab,
        isMeshChatXAndroid,
        mapOverlayLimitFields,
        loadBatteryInterfaceRows,
        loadReticulumInstanceSettings,
        loadStickerCount: () => settingsMaintenanceLoaders.loadStickerCount?.(),
        loadGifCount: () => settingsMaintenanceLoaders.loadGifCount?.(),
    });
    const {
        saveTimeouts,
        onIdentitySwitched,
        loadDesktopCloseSettings,
        loadScreenSecuritySettings,
        loadVisualiserDisplayPrefsFromStorage,
        getTrustedTelemetryPeers,
        onSettingsSearchHotkey,
        loadAndroidShellPrivacy,
        sectionSearchTexts,
        applyRouteTarget,
        onConfigEvent,
        onKeyboardShortcutsEvent,
        onReloadStatusEvent,
        getConfig,
        loadExposureAcknowledgements,
        getServerSecurity,
        flushPendingConfigSaves,
        configPreservingPendingSaves,
        updateConfig,
        queueConfigSave,
        cancelConfigSave,
        syncLxmfTransferLimitInputs,
    } = settingsShellApi;

    const settingsAppearanceApi = useSettingsAppearanceHandlers({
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
    });
    const { refreshMicronWasmReleaseInfo } = settingsAppearanceApi;

    const settingsDataApi = useSettingsDataHandlers({
        ownerInstance,
        resolveRouter,
        replaceConfigState,
        t,
        config,
        serverSecurity,
        oidcClientSecret,
        oidcSecretDirty,
        oidcSecretClear,
        reloadingRns,
        reloadRnsStatusMessage,
        stickerCount,
        stickerImportReplaceDuplicates,
        gifCount,
        gifImportReplaceDuplicates,
        configPreservingPendingSaves,
        loadReticulumInstanceSettings,
        updateConfig,
        queueConfigSave,
        getConfig,
    });
    const {
        clearMessages,
        clearDuplicateMessages,
        clearAnnounces,
        clearNomadnetFavorites,
        clearLxmfIcons,
        clearStickers,
        loadStickerCount,
        clearGifs,
        loadGifCount,
        clearArchives,
        clearReticulumDocs,
        clearPathTable,
    } = settingsDataApi;

    const maintenanceActions = computed(() => {
        return [
            {
                key: "messages",
                icon: "forum-remove-outline",
                title: "maintenance.clear_messages",
                desc: "maintenance.clear_messages_desc",
                handler: clearMessages,
            },
            {
                key: "duplicates",
                icon: "content-duplicate",
                title: "maintenance.clear_duplicates",
                desc: "maintenance.clear_duplicates_desc",
                handler: clearDuplicateMessages,
            },
            {
                key: "announces",
                icon: "broadcast-off",
                title: "maintenance.clear_announces",
                desc: "maintenance.clear_announces_desc",
                handler: clearAnnounces,
            },
            {
                key: "nomadnet_favs",
                icon: "bookmark-remove",
                title: "maintenance.clear_nomadnet_favs",
                desc: "maintenance.clear_nomadnet_favs_desc",
                handler: clearNomadnetFavorites,
            },
            {
                key: "lxmf_icons",
                icon: "account-off",
                title: "maintenance.clear_lxmf_icons",
                desc: "maintenance.clear_lxmf_icons_desc",
                handler: clearLxmfIcons,
            },
            {
                key: "stickers",
                icon: "emoticon-outline",
                title: "maintenance.clear_stickers",
                desc: "maintenance.clear_stickers_desc",
                handler: clearStickers,
            },
            {
                key: "gifs",
                icon: "file-gif-box",
                title: "maintenance.clear_gifs",
                desc: "maintenance.clear_gifs_desc",
                handler: clearGifs,
            },
            {
                key: "archives",
                icon: "delete-sweep",
                title: "maintenance.clear_archives",
                desc: "maintenance.clear_archives_desc",
                handler: clearArchives,
            },
            {
                key: "reticulum_docs",
                icon: "book-remove",
                title: "maintenance.clear_reticulum_docs",
                desc: "maintenance.clear_reticulum_docs_desc",
                handler: clearReticulumDocs,
            },
            {
                key: "path_table",
                icon: "map-marker-remove",
                title: "maintenance.clear_path_table",
                desc: "maintenance.clear_path_table_desc",
                handler: clearPathTable,
            },
        ];
    });

    settingsMaintenanceLoaders.loadStickerCount = loadStickerCount;
    settingsMaintenanceLoaders.loadGifCount = loadGifCount;

    watch(
        () => resolveRoute().query,
        () => {
            applyRouteTarget();
        }
    );

    onMounted(() => {
        // listen for websocket events
        onWsEvent(WS_EVENTS.CONFIG, onConfigEvent);
        onWsEvent(WS_EVENTS.KEYBOARD_SHORTCUTS, onKeyboardShortcutsEvent);
        onWsEvent(WS_EVENTS.RETICULUM_RELOAD_STATUS, onReloadStatusEvent);
        GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
        GlobalEmitter.on(MICRON_WASM_OVERRIDE_CHANGED_EVENT, refreshMicronWasmReleaseInfo);
        window.addEventListener("keydown", onSettingsSearchHotkey);

        getConfig();
        refreshMicronWasmReleaseInfo();
        getServerSecurity();
        loadExposureAcknowledgements();
        getTrustedTelemetryPeers();
        loadStickerCount();
        loadGifCount();
        loadVisualiserDisplayPrefsFromStorage();
        loadBatterySaverPrefsFromStorage();
        loadBatteryInterfaceRows();
        loadDesktopCloseSettings();
        loadScreenSecuritySettings();
        loadReticulumInstanceSettings();
        loadAndroidShellPrivacy();
        try {
            const savedMode = localStorage.getItem(STORAGE_KEYS.SETTINGS_MODE);
            if (savedMode === "simple" || savedMode === "advanced") {
                settingsMode.value = savedMode;
            }
        } catch {
            /* ignore */
        }
        applyRouteTarget();
    });

    onBeforeUnmount(() => {
        // stop listening for websocket events
        offWsEvent(WS_EVENTS.CONFIG, onConfigEvent);
        offWsEvent(WS_EVENTS.KEYBOARD_SHORTCUTS, onKeyboardShortcutsEvent);
        offWsEvent(WS_EVENTS.RETICULUM_RELOAD_STATUS, onReloadStatusEvent);
        GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
        GlobalEmitter.off(MICRON_WASM_OVERRIDE_CHANGED_EVENT, refreshMicronWasmReleaseInfo);
        window.removeEventListener("keydown", onSettingsSearchHotkey);
        // Fire any pending debounced saves instead of dropping the last
        // edits made before leaving the page.
        flushPendingConfigSaves();
    });

    return {
        formatSecondsAgoForI18n,
        instance,
        exposeI18n,
        configStore,
        t,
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
        messageAgePurgeMode,
        messageAgePurgeDays,
        messageAgePurgeBeforeDate,
        messageAgePurgePreviewCount,
        messageAgePurgePreviewLoading,
        messageAgePurgeBusy,
        messageAgeFilterParams,
        refreshMessageAgePurgePreview,
        exportOldMessagesArchive,
        purgeOldMessages,
        selfTestRunning,
        selfTestResults,
        selfTestExpandedReasons,
        isSelfTestReasonExpanded,
        toggleSelfTestReason,
        runSelfTest,
        selfTestChecks,
        allSelfTestChecksPassed,
        batterySaver,
        batteryInterfaceRows,
        batteryBitrateBusy,
        loadBatterySaverPrefsFromStorage,
        loadBatteryInterfaceRows,
        patchBatterySaver,
        onBatterySaverEnabledChange,
        onBatteryBitrateLimitChange,
        applyBatteryBitrateLimitsNow,
        restoreBatteryBitrateLimitsNow,
        reticulumInstance,
        reticulumInstanceSaving,
        remoteManagementAllowedText,
        settingsMgmtIdentityPath,
        settingsMgmtIdentityHash,
        loadReticulumInstanceSettings,
        patchReticulumInstance,
        onShareInstanceChange,
        onLocalHopsDeltaChange,
        onRespondToProbesChange,
        onEnableRemoteManagementChange,
        saveRemoteManagementAllowed,
        onSettingsMgmtIdentityHash,
        onSharedInstanceTypeChange,
        onInstanceNameChange,
        onTuningChange,
        copyRpcConfigSnippet,
        displayedRpcConfigSnippet,
        settingsSearchActive,
        settingsSearchDisplay,
        settingsSearchMatchedKeys,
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
        settingsShellApi,
        settingsAppearanceApi,
        settingsDataApi,
        maintenanceActions,
        copyValue,
        bytesToMb,
        mbToBytes,
        formatByteSize,
        getKeyboardShortcuts,
        normalizeNomadnetFavouritesLayoutShape,
        parseNomadnetFavouritesImportData,
        sectionAvailable,
        UPDATE_SYSTEM_ROLLOUT,
        onDetailedOutboundSendStatusChange,
        onOutboundTransferProgressEnabledChange,
        onMessageTimestampGroupingChange,
        ...settingsShellApi,
        ...settingsAppearanceApi,
        ...settingsDataApi,
    };
}
