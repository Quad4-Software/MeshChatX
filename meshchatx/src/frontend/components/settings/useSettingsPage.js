// SPDX-License-Identifier: 0BSD AND MIT

import {
    computed,
    getCurrentInstance,
    nextTick,
    onBeforeUnmount,
    onMounted,
    reactive,
    ref,
    shallowRef,
    watch,
} from "vue";
import { useRoute, useRouter } from "vue-router";
import { useConfigStore } from "../../js/stores/configStore";
import Utils from "../../js/Utils";
import WebSocketConnection from "../../js/WebSocketConnection";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import { copyValue } from "./settingsCopyValue.js";
import {
    onDetailedOutboundSendStatusChange,
    onOutboundTransferProgressEnabledChange,
    onMessageTimestampGroupingChange,
} from "./settingsDisplayToggles.js";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import { readTextFromClipboard } from "../../js/clipboardUtils.js";
import { importMessagesFromFile } from "../../js/messageImport";
import DownloadUtils from "../../js/DownloadUtils";
import GlobalEmitter from "../../js/GlobalEmitter";
import KeyboardShortcuts from "../../js/KeyboardShortcuts";
import DesktopUtils from "../../js/DesktopUtils";
import AndroidBridge from "../../js/rnode/AndroidBridge";
import {
    numOrNull,
    sanitizeColorConfigFields as normalizeConfigColors,
    fetchMergedConfig,
    patchServerConfig,
    publishPatchedConfig,
} from "../../js/settings/settingsConfigService";
import { applyAppearanceTheme } from "../../theme/themeEngine.js";
import { getUiI18n, normalizeUiLocaleCode, setLocale } from "../../js/localeLoader.js";
import { useSettingsShellHandlers } from "./useSettingsShellHandlers.js";
import { useSettingsAppearanceHandlers } from "./useSettingsAppearanceHandlers.js";
import { useSettingsDataHandlers } from "./useSettingsDataHandlers.js";
import { applyTransportMode } from "../../js/settings/settingsTransportService";
import * as maintenanceClient from "../../js/settings/settingsMaintenanceClient";
import { useMessageAgePurge } from "../../js/settings/useMessageAgePurge.js";
import { useSelfTest } from "../../js/settings/useSelfTest.js";
import { useBatterySaver } from "../../js/settings/useBatterySaver.js";
import { useReticulumInstance } from "../../js/settings/useReticulumInstance.js";
import {
    loadVisualiserDisplayPrefs,
    normalizeVisualiserViewMode,
    persistVisualiserShowDisabled,
    persistVisualiserShowDiscovered,
    persistVisualiserRenderer,
    persistVisualiserViewMode,
} from "../../js/settings/settingsVisualiserPrefs";
import {
    incomingDeliveryBytesFromCustom,
    incomingDeliveryBytesFromPresetKey,
    syncIncomingDeliveryFieldsFromBytes,
} from "../../js/settings/incomingDeliveryLimit";
import { bytesToMb, mbToBytes, formatByteSize } from "../../js/settings/settingsByteFormat.js";
import { normalizeRetentionValue } from "../../js/localMessageRetention";
import { matchesSettingSearch, matchesSettingSearchFuzzy, normalizeSearchString } from "../../js/settingsSearchUtils";
import {
    ALL_SETTINGS_SECTIONS,
    DEFAULT_SETTINGS_TAB,
    isAdvancedSettingsSection,
    normalizeSettingsTabId,
    settingsSectionBelongsToTab,
    settingsSectionSearchExtras,
} from "../../js/settings/settingsTabs.js";
import { EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../../js/constants";
import { getMicronWasmRuntimeOverride } from "../../js/MicronWasmRuntimeOverride.js";
import { getEffectiveMicronWasmReleaseLabel, MICRON_WASM_OVERRIDE_CHANGED_EVENT } from "../../js/micronWasmVersion.js";
import { loadNomadFavouritesLayout, saveNomadFavouritesLayout } from "../../js/nomadFavouritesLayoutStore.js";
import {
    UPDATE_SYSTEM_ROLLOUT,
    getKeyboardShortcuts,
    normalizeNomadnetFavouritesLayoutShape,
    parseNomadnetFavouritesImportData,
    sectionAvailable,
} from "../../js/settings/settingsPageFormat.js";
import { useTranslateUi } from "../../js/localeLoader.js";
import { useSettingsPageComputeds } from "./useSettingsPageComputeds.js";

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
    const settingsSearchInput = ref(null);
    const importFile = ref(null);
    const importFolderFile = ref(null);
    const nomadnetFavouritesImportFile = ref(null);
    const shortcutsExpanded = ref(typeof window !== "undefined" ? window.innerWidth >= 1024 : true);
    const config = reactive({
        display_name: "",
        identity_hash: "",
        lxmf_address_hash: "",
        theme: "system",
        theme_preset: "default",
        accent_color: null,
        custom_canvas_color: null,
        custom_surface_color: null,
        is_transport_enabled: false,
        auto_resend_failed_messages_when_announce_received: null,
        allow_auto_resending_failed_messages_with_attachments: null,
        auto_send_failed_messages_to_propagation_node: null,
        delivery_helptips_enabled: true,
        show_suggested_community_interfaces: null,
        lxmf_delivery_transfer_limit_in_bytes: 1000 * 1000 * 10,
        lxmf_propagation_transfer_limit_in_bytes: 1000 * 256,
        lxmf_propagation_sync_limit_in_bytes: 1000 * 10240,
        lxmf_local_propagation_node_enabled: null,
        lxmf_propagation_sequential_validation: true,
        lxmf_propagation_static_peers_bypass_sequential: true,
        lxmf_propagation_max_inbound_syncs: 3,
        lxmf_preferred_propagation_node_destination_hash: null,
        lxmf_preferred_propagation_node_auto_select: null,
        archives_max_storage_gb: 1,
        backup_max_count: 5,
        block_attachments_from_strangers: true,
        block_all_from_strangers: false,
        show_unknown_contact_banner: true,
        warn_on_stranger_links: true,
        banished_effect_enabled: true,
        banished_text: "BANISHED",
        banished_color: "#dc2626",
        blackhole_integration_enabled: true,
        announce_store_lxmf_delivery: true,
        announce_store_lxst_telephony: true,
        announce_store_nomadnetwork_node: true,
        announce_store_lxmf_propagation: true,
        announce_store_map_data: false,
        announce_max_stored_lxmf_delivery: 1000,
        announce_max_stored_nomadnetwork_node: 1000,
        announce_max_stored_lxmf_propagation: 1000,
        announce_max_stored_map_data: 1000,
        announce_fetch_limit_lxmf_delivery: 500,
        announce_fetch_limit_nomadnetwork_node: 500,
        announce_fetch_limit_lxmf_propagation: 500,
        announce_fetch_limit_map_data: 500,
        announce_search_max_fetch: 2000,
        discovered_interfaces_max_return: 500,
        message_font_size: 14,
        messages_sidebar_position: "left",
        messages_multi_pane_enabled: true,
        nomad_tabs_enabled: true,
        nomad_private_tabs_enabled: true,
        nomad_history_enabled: true,
        rrc_enabled: true,
        rrc_unread_badges_enabled: true,
        message_icon_size: 28,
        ui_transparency: 0,
        ui_glass_enabled: true,
        live_transport_mode: "auto",
        webtransport_sidecar_enabled: false,
        message_outbound_bubble_color: "#4f46e5",
        message_inbound_bubble_color: null,
        message_failed_bubble_color: "#ef4444",
        message_waiting_bubble_color: "#e5e7eb",
        telephone_tone_generator_enabled: true,
        telephone_tone_generator_volume: 50,
        location_source: "disabled",
        location_manual_lat: "0.0",
        location_manual_lon: "0.0",
        location_manual_alt: "0.0",
        map_default_lat: "0.0",
        map_default_lon: "0.0",
        map_default_zoom: 2,
        map_tile_server_url: "https://s3.quad4.io/pmtiles/planet.pmtiles",
        map_nominatim_api_url: "https://geocoder.quad4.io",
        map_offline_enabled: true,
        map_tile_cache_enabled: true,
        map_coordinate_format: "wgs84",
        map_overlay_max_bytes: 8 * 1024 * 1024,
        map_overlay_max_features: 50000,
        map_overlay_max_kmz_uncompressed_bytes: 16 * 1024 * 1024,
        map_overlay_max_sources: 64,
        map_overlay_max_concurrent_jobs: 2,
        map_overlay_path_timeout_seconds: 30,
        map_overlay_transfer_timeout_seconds: 120,
        map_overlay_job_timeout_seconds: 300,
        map_overlay_max_retries: 3,
        map_overlay_retry_delay_seconds: 2,
        telemetry_enabled: false,
        limited_bandwidth_enabled: false,
        gitea_base_url: "",
        csp_extra_connect_src: "",
        csp_extra_img_src: "",
        csp_extra_frame_src: "",
        csp_extra_script_src: "",
        csp_extra_style_src: "",
        nomad_render_markdown_enabled: true,
        nomad_render_html_enabled: true,
        nomad_render_plaintext_enabled: true,
        nomad_micron_wasm_enabled: true,
        nomad_micron_default_engine: "js",
        nomad_default_page_path: "/page/index.mu",
        local_message_auto_delete_enabled: false,
        local_message_auto_delete_value: 30,
        local_message_auto_delete_unit: "days",
        privacy_mode_enabled: false,
        multi_session_warning_enabled: true,
        translation_models_url: "https://s3.quad4.io/firefox-models",
    });
    const serverSecurity = reactive({
        listen_host: null,
        listen_port: null,
        https_enabled: true,
        is_loopback_bind: true,
        web_ui_ip_allowlist: "",
        auth_enabled: false,
        landlock_requested: false,
        landlock_active: false,
        landlock_kernel_supported: false,
        landlock_auto_enabled: false,
        landlock_disabled_by_env: false,
        appcontainer_requested: false,
        appcontainer_active: false,
        appcontainer_supported: false,
        appcontainer_auto_enabled: false,
        appcontainer_disabled_by_env: false,
        seccomp_requested: false,
        seccomp_active: false,
        seccomp_kernel_supported: false,
        seccomp_auto_enabled: false,
        seccomp_disabled_by_env: false,
    });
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
        onLiveTransportModeChange,
        onWebtransportSidecarChange,
        loadDesktopCloseSettings,
        loadScreenSecuritySettings,
        onScreenSecurityChange,
        onDesktopTrayEnabledChange,
        onDesktopCloseBehaviorChange,
        loadVisualiserDisplayPrefsFromStorage,
        onVisualiserShowDisabledChange,
        onVisualiserShowDiscoveredChange,
        onVisualiserRendererChange,
        onVisualiserViewModeChange,
        getTrustedTelemetryPeers,
        revokeTelemetryTrust,
        onSettingsSearchInput,
        onSettingsSearchCompositionEnd,
        clearSettingsSearch,
        onSettingsSearchHotkey,
        onSettingsNavSelect,
        sectionSearchTexts,
        sectionMatchesQuery,
        shareAndroidApk,
        loadAndroidShellPrivacy,
        applyAndroidRemoteBackend,
        clearAndroidRemoteBackend,
        saveAndroidBlockScreenshots,
        saveAndroidClearClipboardOnBackground,
        matchesSearch,
        showSection,
        applyRouteTarget,
        selectSettingsTab,
        onSettingsModeChange,
        onConfigEvent,
        onKeyboardShortcutsEvent,
        onReloadStatusEvent,
        onWebsocketMessage,
        getConfig,
        loadExposureAcknowledgements,
        persistExposureAcknowledgements,
        getServerSecurity,
        onPrivacyModeChange,
        onMultiSessionWarningChange,
        onWebUiAllowlistChange,
        getShortcutKeys,
        saveShortcut,
        deleteShortcut,
        queueConfigSave,
        cancelConfigSave,
        cancelPendingConfigSaves,
        flushPendingConfigSaves,
        pendingConfigSaveKeys,
        configPreservingPendingSaves,
        onLimitedBandwidthEnabledChange,
        updateConfig,
        onMapOverlayLimitChange,
        syncLxmfTransferLimitInputs,
        sanitizeColorConfigFields,
        onAnnounceLimitsChange,
        onAnnounceStoreToggle,
        onThemeChange,
        onThemePresetChange,
        onAccentColorChange,
        onCustomCanvasColorChange,
        onCustomSurfaceColorChange,
        onMessagesSidebarPositionChange,
        onAppSidebarLayoutChange,
        onMessageFontSizeChange,
        onDisplayNameChange,
        onDisplayNameBlur,
        onMessageIconSizeChange,
        onUiTransparencyChange,
        onUiGlassEnabledChange,
        onMessagesMultiPaneEnabledChange,
        onNomadTabsEnabledChange,
        onNomadPrivateTabsEnabledChange,
        onNomadHistoryEnabledChange,
        onUiFontFamilyChange,
        onUiCustomFontChange,
        onRrcEnabledChange,
        onRrcUnreadBadgesEnabledChange,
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
    const {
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
    } = settingsAppearanceApi;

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
        onTelephoneEnabledChange,
        onDesktopOpenCallsInSeparateWindowChange,
        onDesktopHardwareAccelerationEnabledChange,
        onAuthEnabledChange,
        onOidcEnabledChange,
        onOidcSecretChange,
        clearOidcSecret,
        onOidcConfigChange,
        onGiteaConfigChange,
        onCspConfigChange,
        onBackupConfigChange,
        flushArchivedPages,
        onIsTransportEnabledChangeWrapper,
        onIsTransportEnabledChange,
        reloadRns,
        clearMessages,
        clearDuplicateMessages,
        clearAnnounces,
        clearNomadnetFavorites,
        clearLxmfIcons,
        clearStickers,
        loadStickerCount,
        exportStickers,
        importStickers,
        clearGifs,
        loadGifCount,
        exportGifs,
        importGifs,
        clearArchives,
        clearReticulumDocs,
        clearPathTable,
        exportMessages,
        triggerImport,
        importMessages,
        exportFolders,
        triggerFolderImport,
        importFolders,
        mergeNomadnetFavouritesSectionImport,
        exportNomadnetFavouritesLayout,
        triggerNomadnetFavouritesImport,
        importNomadnetFavouritesLayoutFile,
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
        ownerInstance,
        exposeI18n,
        resolveComponentI18n,
        injectedRouter,
        injectedRoute,
        resolveRouter,
        resolveRoute,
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
        replaceConfigState,
        __useMessageAgePurge,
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
        __useSelfTest,
        selfTestRunning,
        selfTestResults,
        selfTestExpandedReasons,
        isSelfTestReasonExpanded,
        toggleSelfTestReason,
        runSelfTest,
        selfTestChecks,
        allSelfTestChecksPassed,
        __useBatterySaver,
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
        __useReticulumInstance,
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
        settingsMaintenanceLoaders,
        settingsShellApi,
        saveTimeouts,
        onIdentitySwitched,
        onLiveTransportModeChange,
        onWebtransportSidecarChange,
        loadDesktopCloseSettings,
        loadScreenSecuritySettings,
        onScreenSecurityChange,
        onDesktopTrayEnabledChange,
        onDesktopCloseBehaviorChange,
        loadVisualiserDisplayPrefsFromStorage,
        onVisualiserShowDisabledChange,
        onVisualiserShowDiscoveredChange,
        onVisualiserRendererChange,
        onVisualiserViewModeChange,
        getTrustedTelemetryPeers,
        revokeTelemetryTrust,
        onSettingsSearchInput,
        onSettingsSearchCompositionEnd,
        clearSettingsSearch,
        onSettingsSearchHotkey,
        onSettingsNavSelect,
        sectionSearchTexts,
        sectionMatchesQuery,
        shareAndroidApk,
        loadAndroidShellPrivacy,
        applyAndroidRemoteBackend,
        clearAndroidRemoteBackend,
        saveAndroidBlockScreenshots,
        saveAndroidClearClipboardOnBackground,
        matchesSearch,
        showSection,
        applyRouteTarget,
        selectSettingsTab,
        onSettingsModeChange,
        onConfigEvent,
        onKeyboardShortcutsEvent,
        onReloadStatusEvent,
        onWebsocketMessage,
        getConfig,
        loadExposureAcknowledgements,
        persistExposureAcknowledgements,
        getServerSecurity,
        onPrivacyModeChange,
        onMultiSessionWarningChange,
        onWebUiAllowlistChange,
        getShortcutKeys,
        saveShortcut,
        deleteShortcut,
        queueConfigSave,
        cancelConfigSave,
        cancelPendingConfigSaves,
        flushPendingConfigSaves,
        pendingConfigSaveKeys,
        configPreservingPendingSaves,
        onLimitedBandwidthEnabledChange,
        updateConfig,
        onMapOverlayLimitChange,
        syncLxmfTransferLimitInputs,
        sanitizeColorConfigFields,
        onAnnounceLimitsChange,
        onAnnounceStoreToggle,
        onThemeChange,
        onThemePresetChange,
        onAccentColorChange,
        onCustomCanvasColorChange,
        onCustomSurfaceColorChange,
        onMessagesSidebarPositionChange,
        onAppSidebarLayoutChange,
        onMessageFontSizeChange,
        onDisplayNameChange,
        onDisplayNameBlur,
        onMessageIconSizeChange,
        onUiTransparencyChange,
        onUiGlassEnabledChange,
        onMessagesMultiPaneEnabledChange,
        onNomadTabsEnabledChange,
        onNomadPrivateTabsEnabledChange,
        onNomadHistoryEnabledChange,
        onUiFontFamilyChange,
        onUiCustomFontChange,
        onRrcEnabledChange,
        onRrcUnreadBadgesEnabledChange,
        settingsAppearanceApi,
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
        settingsDataApi,
        onTelephoneEnabledChange,
        onDesktopOpenCallsInSeparateWindowChange,
        onDesktopHardwareAccelerationEnabledChange,
        onAuthEnabledChange,
        onOidcEnabledChange,
        onOidcSecretChange,
        clearOidcSecret,
        onOidcConfigChange,
        onGiteaConfigChange,
        onCspConfigChange,
        onBackupConfigChange,
        flushArchivedPages,
        onIsTransportEnabledChangeWrapper,
        onIsTransportEnabledChange,
        reloadRns,
        clearMessages,
        clearDuplicateMessages,
        clearAnnounces,
        clearNomadnetFavorites,
        clearLxmfIcons,
        clearStickers,
        loadStickerCount,
        exportStickers,
        importStickers,
        clearGifs,
        loadGifCount,
        exportGifs,
        importGifs,
        clearArchives,
        clearReticulumDocs,
        clearPathTable,
        exportMessages,
        triggerImport,
        importMessages,
        exportFolders,
        triggerFolderImport,
        importFolders,
        mergeNomadnetFavouritesSectionImport,
        exportNomadnetFavouritesLayout,
        triggerNomadnetFavouritesImport,
        importNomadnetFavouritesLayoutFile,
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
    };
}
