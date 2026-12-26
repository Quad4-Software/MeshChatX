// SPDX-License-Identifier: 0BSD

import { getCurrentInstance, nextTick, reactive } from "vue";
import Utils from "../../js/Utils";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import KeyboardShortcuts from "../../js/KeyboardShortcuts";
import DesktopUtils from "../../js/DesktopUtils";
import AndroidBridge from "../../js/rnode/AndroidBridge";
import { applyAppearanceTheme } from "../../theme/themeEngine.js";
import { apiPath, STORAGE_KEYS } from "../../js/constants";
import {
    numOrNull,
    sanitizeColorConfigFields as normalizeConfigColors,
    fetchMergedConfig,
    patchServerConfig,
    publishPatchedConfig,
} from "../../js/settings/settingsConfigService";
import {
    loadVisualiserDisplayPrefs,
    normalizeVisualiserViewMode,
    persistVisualiserShowDisabled,
    persistVisualiserShowDiscovered,
    persistVisualiserRenderer,
    persistVisualiserViewMode,
} from "../../js/settings/settingsVisualiserPrefs";
import { syncIncomingDeliveryFieldsFromBytes } from "../../js/settings/incomingDeliveryLimit";
import { bytesToMb } from "../../js/settings/settingsByteFormat.js";
import { matchesSettingSearch, normalizeSearchString } from "../../js/settingsSearchUtils";
import {
    getSettingsTab,
    isAdvancedSettingsSection,
    normalizeSettingsTabId,
    SETTINGS_TABS,
    settingsSectionBelongsToTab,
    settingsSectionSearchExtras,
    settingsTabHasVisibleSections,
} from "../../js/settings/settingsTabs.js";
import { getKeyboardShortcuts, sectionAvailable } from "../../js/settings/settingsPageFormat.js";

export function useSettingsShellHandlers(options = {}) {
    const {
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
        loadStickerCount,
        loadGifCount,
    } = options;

    const saveTimeouts = reactive({});
    let configLoadSeq = 0;

    function onIdentitySwitched() {
        // Debounced saves read config at fire time. Letting them
        // run now would PATCH the new identity with the old one's
        // values.
        configLoadSeq += 1;
        cancelPendingConfigSaves();
        getConfig();
        getServerSecurity();
        getTrustedTelemetryPeers();
        loadStickerCount();
        loadGifCount();
        loadBatteryInterfaceRows();
        loadReticulumInstanceSettings();
        loadAndroidShellPrivacy();
    }

    function onLiveTransportModeChange(value) {
        const mode = ["auto", "websocket", "webtransport"].includes(value) ? value : "auto";
        config.live_transport_mode = mode;
        updateConfig({ live_transport_mode: mode }, "live_transport_mode");
    }

    function onWebtransportSidecarChange(value) {
        const enabled = value === true;
        config.webtransport_sidecar_enabled = enabled;
        updateConfig({ webtransport_sidecar_enabled: enabled }, "webtransport_sidecar_enabled");
    }

    async function loadDesktopCloseSettings() {
        if (!DesktopUtils.isDesktop()) {
            return;
        }
        try {
            const settings = await DesktopUtils.getCloseSettings();
            if (settings && typeof settings === "object") {
                Object.assign(desktopCloseSettings, {
                    closeBehavior: settings.closeBehavior || "ask",
                    trayEnabled: settings.trayEnabled !== false,
                });
            }
        } catch (e) {
            console.log(e);
        }
    }

    async function loadScreenSecuritySettings() {
        showWindowsScreenSecurity.value =
            typeof DesktopUtils.isWindowsDesktop === "function" && DesktopUtils.isWindowsDesktop();
        if (!showWindowsScreenSecurity.value) {
            return;
        }
        try {
            const settings = await DesktopUtils.getScreenSecuritySettings();
            screenSecurityEnabled.value = settings?.enabled === true;
        } catch (e) {
            console.log(e);
        }
    }

    async function onScreenSecurityChange(value) {
        if (screenSecuritySaving.value) {
            return;
        }
        screenSecuritySaving.value = true;
        const enabled = value === true;
        try {
            if (!enabled) {
                const confirmed = await DialogUtils.confirm(t("app.screen_security_disable_confirm"));
                if (!confirmed) {
                    screenSecurityEnabled.value = true;
                    return;
                }
            }
            const settings = await DesktopUtils.setScreenSecurityEnabled(enabled);
            screenSecurityEnabled.value = settings?.enabled === true;
            ToastUtils.success(
                screenSecurityEnabled.value
                    ? t("app.screen_security_enabled_toast")
                    : t("app.screen_security_disabled_toast")
            );
        } catch (e) {
            console.log(e);
            screenSecurityEnabled.value = !enabled;
            ToastUtils.error(t("common.save_failed"));
        } finally {
            screenSecuritySaving.value = false;
        }
    }

    async function onDesktopTrayEnabledChange(value) {
        desktopCloseSettings.trayEnabled = value === true;
        try {
            const settings = await DesktopUtils.setCloseSettings({
                trayEnabled: desktopCloseSettings.trayEnabled,
            });
            if (settings && typeof settings === "object") {
                Object.assign(desktopCloseSettings, {
                    closeBehavior: settings.closeBehavior || desktopCloseSettings.closeBehavior,
                    trayEnabled: settings.trayEnabled !== false,
                });
            }
        } catch (e) {
            console.log(e);
            ToastUtils.error(t("common.save_failed"));
        }
    }

    async function onDesktopCloseBehaviorChange(value) {
        if (typeof value === "string" && value) {
            desktopCloseSettings.closeBehavior = value;
        }
        try {
            const settings = await DesktopUtils.setCloseSettings({
                closeBehavior: desktopCloseSettings.closeBehavior,
            });
            if (settings && typeof settings === "object") {
                Object.assign(desktopCloseSettings, {
                    closeBehavior: settings.closeBehavior || desktopCloseSettings.closeBehavior,
                    trayEnabled: settings.trayEnabled !== false,
                });
            }
        } catch (e) {
            console.log(e);
            ToastUtils.error(t("common.save_failed"));
        }
    }

    function loadVisualiserDisplayPrefsFromStorage() {
        const p = loadVisualiserDisplayPrefs();
        visualiserShowDisabledInterfaces.value = p.showDisabledInterfaces;
        visualiserShowDiscoveredInterfaces.value = p.showDiscoveredInterfaces;
        visualiserRenderer.value = p.renderer || "auto";
        visualiserViewMode.value = normalizeVisualiserViewMode(p.viewMode);
    }

    function onVisualiserShowDisabledChange(val) {
        visualiserShowDisabledInterfaces.value = val;
        persistVisualiserShowDisabled(val);
    }

    function onVisualiserShowDiscoveredChange(val) {
        visualiserShowDiscoveredInterfaces.value = val;
        persistVisualiserShowDiscovered(val);
    }

    function onVisualiserRendererChange() {
        persistVisualiserRenderer(visualiserRenderer.value);
    }

    function onVisualiserViewModeChange() {
        persistVisualiserViewMode(visualiserViewMode.value);
    }

    async function getTrustedTelemetryPeers() {
        try {
            const response = await window.api.get(apiPath("/telemetry/trusted-peers"));
            trustedTelemetryPeers.value = response.data.trusted_peers;
        } catch (e) {
            console.error("Failed to fetch trusted telemetry peers", e);
        }
    }

    async function revokeTelemetryTrust(peer) {
        try {
            await window.api.patch(apiPath(`/telephone/contacts/${peer.id}`), {
                is_telemetry_trusted: false,
            });
            getTrustedTelemetryPeers();
            ToastUtils.success(t("app.telemetry_trust_revoked", { name: peer.name }));
        } catch (e) {
            ToastUtils.error(t("app.telemetry_trust_failed"));
            console.error(e);
        }
    }

    function onSettingsSearchInput(e) {
        const el = e?.target;
        if (!el || el.tagName !== "INPUT") return;
        searchQuery.value = el.value;
        if (!normalizeSearchString(searchQuery.value)) {
            searchTabFilter.value = null;
        }
    }

    function onSettingsSearchCompositionEnd(e) {
        const el = e?.target;
        if (!el || el.tagName !== "INPUT") return;
        searchQuery.value = el.value;
    }

    function clearSettingsSearch() {
        searchQuery.value = "";
        searchTabFilter.value = null;
    }

    function onSettingsSearchHotkey(e) {
        if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
        const active = document.activeElement;
        const inField =
            active && (["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName) || active.isContentEditable);
        if (inField) return;
        e.preventDefault();
        const input = (getCurrentInstance() ?? ownerInstance)?.proxy?.$refs.settingsSearchInput;
        if (input && typeof input.focus === "function") {
            input.focus();
            if (typeof input.select === "function") {
                input.select();
            }
        }
    }

    function onSettingsNavSelect(tabId) {
        if (settingsSearchActive.value) {
            searchTabFilter.value = searchTabFilter.value === tabId ? null : tabId;
            return;
        }
        selectSettingsTab(tabId);
    }

    function sectionSearchTexts(sectionKey) {
        const keywords = sectionKeywords.value[sectionKey] || [];
        return [...keywords, ...settingsSectionSearchExtras(sectionKey)];
    }

    function sectionMatchesQuery(sectionKey) {
        if (!sectionAvailable(sectionKey)) return false;
        const matched = settingsSearchMatchedKeys.value;
        if (!matched) return true;
        return matched.has(sectionKey);
    }

    function shareAndroidApk() {
        const bridge = new AndroidBridge();
        if (!bridge.shareApk()) {
            ToastUtils.error(t("settings.share_apk_failed"));
        }
    }

    function loadAndroidShellPrivacy() {
        if (!isMeshChatXAndroid.value) {
            return;
        }
        const bridge = new AndroidBridge();
        Object.assign(androidShellPrivacy, {
            blockScreenshots: bridge.getBlockScreenshots(),
            clearClipboardOnBackground: bridge.getClearClipboardOnBackground(),
        });
        androidRemoteBackendUrl.value = bridge.getRemoteBackendUrl() || "";
        androidEffectiveBackendUrl.value = bridge.getEffectiveBackendUrl() || "";
        androidRemoteBackendActive.value = bridge.isRemoteBackend() === true;
    }

    function applyAndroidRemoteBackend() {
        const bridge = new AndroidBridge();
        const draft = (androidRemoteBackendUrl.value || "").trim();
        const result = bridge.setRemoteBackendUrlAndRestart(draft);
        if (result === "invalid") {
            ToastUtils.error(t("settings.android_remote_backend_invalid"));
            return;
        }
        if (result === "unsupported") {
            ToastUtils.error(t("settings.android_privacy_save_failed"));
            return;
        }
        if (result === "unchanged") {
            ToastUtils.info(t("settings.android_remote_backend_unchanged"));
            return;
        }
        ToastUtils.success(t("settings.android_remote_backend_restarting"));
    }

    function clearAndroidRemoteBackend() {
        androidRemoteBackendUrl.value = "";
        const bridge = new AndroidBridge();
        const result = bridge.setRemoteBackendUrlAndRestart("");
        if (result === "unsupported") {
            ToastUtils.error(t("settings.android_privacy_save_failed"));
            return;
        }
        if (result === "unchanged") {
            ToastUtils.info(t("settings.android_remote_backend_already_local"));
            return;
        }
        ToastUtils.success(t("settings.android_remote_backend_restarting"));
    }

    function saveAndroidBlockScreenshots() {
        const bridge = new AndroidBridge();
        const enabled = Boolean(androidShellPrivacy.blockScreenshots);
        if (!bridge.setBlockScreenshots(enabled)) {
            androidShellPrivacy.blockScreenshots = !enabled;
            ToastUtils.error(t("settings.android_privacy_save_failed"));
            return;
        }
        ToastUtils.success(
            enabled ? t("settings.android_block_screenshots_on") : t("settings.android_block_screenshots_off")
        );
    }

    function saveAndroidClearClipboardOnBackground() {
        const bridge = new AndroidBridge();
        const enabled = Boolean(androidShellPrivacy.clearClipboardOnBackground);
        if (!bridge.setClearClipboardOnBackground(enabled)) {
            androidShellPrivacy.clearClipboardOnBackground = !enabled;
            ToastUtils.error(t("settings.android_privacy_save_failed"));
            return;
        }
        ToastUtils.success(
            enabled
                ? t("settings.android_clear_clipboard_on_background_on")
                : t("settings.android_clear_clipboard_on_background_off")
        );
    }

    function matchesSearch(...texts) {
        return matchesSettingSearch(texts, (k) => t(k), searchQuery.value);
    }

    function showSection(sectionKey) {
        if (!sectionAvailable(sectionKey)) {
            return false;
        }
        if (settingsSearchActive.value) {
            if (!sectionMatchesQuery(sectionKey)) {
                return false;
            }
            const filter = searchTabFilter.value;
            if (filter && settingsSearchMatchCounts.value[filter] > 0) {
                return settingsSectionBelongsToTab(sectionKey, filter);
            }
            return true;
        }
        if (settingsMode.value === "simple" && isAdvancedSettingsSection(sectionKey)) {
            return false;
        }
        const tab = SETTINGS_TABS.find((entry) => entry.id === effectiveSettingsTab.value);
        return Boolean(tab && tab.sections.includes(sectionKey));
    }

    function applyRouteTarget() {
        const requestedSection = resolveRoute()?.query?.section;
        const requestedTab = resolveRoute()?.query?.tab;
        if (typeof requestedSection === "string" && requestedSection) {
            const tab = SETTINGS_TABS.find((entry) => entry.sections.includes(requestedSection));
            if (tab) {
                selectSettingsTab(tab.id);
            }
            nextTick(() => {
                const el = document.querySelector(`[data-settings-section="${requestedSection}"]`);
                if (el && typeof el.scrollIntoView === "function") {
                    el.scrollIntoView({ behavior: "smooth", block: "start" });
                }
            });
            return;
        }
        if (typeof requestedTab === "string" && requestedTab) {
            selectSettingsTab(requestedTab);
        }
    }

    function selectSettingsTab(tabId) {
        const normalized = normalizeSettingsTabId(tabId);
        // Programmatic selection of an all-advanced tab while in simple
        // mode promotes to advanced so the request is not silently dropped.
        if (
            settingsMode.value === "simple" &&
            !settingsSearchActive.value &&
            !settingsTabHasVisibleSections(getSettingsTab(normalized), "simple")
        ) {
            onSettingsModeChange("advanced");
        }
        activeSettingsTab.value = normalized;
    }

    function onSettingsModeChange(mode) {
        settingsMode.value = mode === "simple" ? "simple" : "advanced";
        try {
            localStorage.setItem(STORAGE_KEYS.SETTINGS_MODE, settingsMode.value);
        } catch {
            /* ignore */
        }
    }

    function onConfigEvent(json) {
        if (json.config) {
            const merged = { ...config, ...json.config };
            // Keep fields whose debounced save is still pending so an
            // in-flight edit is not reverted mid-debounce.
            for (const key of pendingConfigSaveKeys()) {
                if (config && key in config) {
                    merged[key] = config[key];
                }
            }
            replaceConfigState(merged);
            sanitizeColorConfigFields();
            syncLxmfTransferLimitInputs();
        }
    }

    function onKeyboardShortcutsEvent(json) {
        shortcuts.value = json.shortcuts;
    }

    function onReloadStatusEvent(json) {
        const message = json.message || t("app.reloading_rns");
        reloadRnsStatusMessage.value = message;
        reloadingRns.value = json.in_progress !== false;
        const toastKey = "settings-rns-reload";
        if (json.level === "error") {
            ToastUtils.dismiss(toastKey);
            ToastUtils.error(message, 7000);
        } else if (json.level === "success") {
            ToastUtils.dismiss(toastKey);
            ToastUtils.success(message, 5000);
        } else {
            ToastUtils.info(message, 2500, toastKey);
        }
    }

    function onWebsocketMessage(message) {
        let json;
        try {
            if (
                message &&
                typeof message === "object" &&
                typeof message.type === "string" &&
                message.data === undefined
            ) {
                json = message;
            } else {
                const raw = typeof message === "string" ? message : message?.data;
                json = typeof raw === "string" ? JSON.parse(raw) : message;
            }
        } catch {
            return;
        }
        if (!json || typeof json !== "object" || typeof json.type !== "string") {
            return;
        }
        switch (json.type) {
            case "config":
                return onConfigEvent(json);
            case "keyboard_shortcuts":
                return onKeyboardShortcutsEvent(json);
            case "reticulum_reload_status":
                return onReloadStatusEvent(json);
            default:
                break;
        }
    }

    async function getConfig() {
        const seq = ++configLoadSeq;
        const identityHash = typeof config?.identity_hash === "string" ? config.identity_hash : "";
        try {
            const merged = await fetchMergedConfig(window.api, config);
            if (seq !== configLoadSeq) {
                return;
            }
            const currentIdentity = typeof config?.identity_hash === "string" ? config.identity_hash : "";
            if (identityHash && currentIdentity && identityHash !== currentIdentity) {
                return;
            }
            if (merged) {
                replaceConfigState(configPreservingPendingSaves(merged));
                normalizeConfigColors(config);
                syncLxmfTransferLimitInputs();
                const inbound = Number(config.lxmf_inbound_stamp_cost);
                if (inbound > 0) {
                    lastRememberedInboundStampCost.value = Math.min(254, inbound);
                }
            }
            getKeyboardShortcuts();
        } catch (e) {
            console.log(e);
        }
    }

    function loadExposureAcknowledgements() {
        try {
            exposureAckFirewall.value = localStorage.getItem(STORAGE_KEYS.EXPOSURE_ACK_FIREWALL) === "1";
            exposureAckVpn.value = localStorage.getItem(STORAGE_KEYS.EXPOSURE_ACK_VPN) === "1";
        } catch {
            exposureAckFirewall.value = false;
            exposureAckVpn.value = false;
        }
    }

    function persistExposureAcknowledgements() {
        try {
            localStorage.setItem(STORAGE_KEYS.EXPOSURE_ACK_FIREWALL, exposureAckFirewall.value ? "1" : "0");
            localStorage.setItem(STORAGE_KEYS.EXPOSURE_ACK_VPN, exposureAckVpn.value ? "1" : "0");
        } catch {
            // ignore storage failures
        }
    }

    async function getServerSecurity() {
        try {
            const response = await window.api.get(apiPath("/server/security"));
            Object.assign(serverSecurity, response.data);
        } catch (e) {
            console.log(e);
        }
    }

    async function onPrivacyModeChange(value) {
        await updateConfig({ privacy_mode_enabled: value }, "privacy_mode_enabled");
    }

    async function onMultiSessionWarningChange(value) {
        await updateConfig({ multi_session_warning_enabled: value }, "multi_session_warning_enabled");
    }

    function onWebUiAllowlistChange() {
        queueConfigSave(
            "webUiAllowlist",
            async () => {
                try {
                    const response = await window.api.patch(apiPath("/server/security"), {
                        web_ui_ip_allowlist: serverSecurity.web_ui_ip_allowlist,
                    });
                    Object.assign(serverSecurity, response.data);
                    ToastUtils.success(t("app.setting_auto_saved", { label: t("app.web_ui_ip_allowlist") }));
                } catch (e) {
                    ToastUtils.error(t("common.save_failed"));
                    console.log(e);
                }
            },
            800,
            []
        );
    }

    function getShortcutKeys(action) {
        const shortcut = shortcuts.value.find((s) => s.action === action);
        if (shortcut) return shortcut.keys;

        // Fallback to default
        const def = KeyboardShortcuts.getDefaultShortcuts().find((s) => s.action === action);
        return def ? def.keys : [];
    }

    async function saveShortcut(action, keys) {
        await KeyboardShortcuts.saveShortcut(action, keys);
        ToastUtils.success(t("settings.shortcut_saved"));
    }

    async function deleteShortcut(action) {
        await KeyboardShortcuts.deleteShortcut(action);
        ToastUtils.success(t("settings.shortcut_deleted"));
    }

    function queueConfigSave(key, run, delay, configKeys = null) {
        cancelConfigSave(key);
        const entry = { timer: null, run, configKeys: configKeys || [key] };
        entry.timer = setTimeout(() => {
            if (saveTimeouts[key] === entry) {
                saveTimeouts[key] = null;
            }
            run();
        }, delay);
        saveTimeouts[key] = entry;
    }

    function cancelConfigSave(key) {
        const entry = saveTimeouts[key];
        if (entry) {
            clearTimeout(entry.timer);
            saveTimeouts[key] = null;
        }
    }

    function cancelPendingConfigSaves() {
        for (const key of Object.keys(saveTimeouts)) {
            cancelConfigSave(key);
        }
    }

    function flushPendingConfigSaves() {
        for (const key of Object.keys(saveTimeouts)) {
            const entry = saveTimeouts[key];
            if (!entry) {
                continue;
            }
            clearTimeout(entry.timer);
            saveTimeouts[key] = null;
            // Fire the pending save now instead of silently dropping
            // the last edits made before leaving the page.
            Promise.resolve()
                .then(() => entry.run())
                .catch((e) => console.log(e));
        }
    }

    function pendingConfigSaveKeys() {
        const keys = new Set();
        for (const entry of Object.values(saveTimeouts)) {
            if (!entry) {
                continue;
            }
            for (const k of entry.configKeys || []) {
                keys.add(k);
            }
        }
        return keys;
    }

    function configPreservingPendingSaves(next) {
        if (!next || typeof next !== "object") {
            return next;
        }
        const pending = pendingConfigSaveKeys();
        if (pending.size === 0) {
            return next;
        }
        const merged = { ...next };
        for (const key of pending) {
            if (config && key in config) {
                merged[key] = config[key];
            }
        }
        return merged;
    }

    async function onLimitedBandwidthEnabledChange(value) {
        config.limited_bandwidth_enabled = value === true;
        await updateConfig({ limited_bandwidth_enabled: config.limited_bandwidth_enabled }, "limited_bandwidth");
    }

    async function updateConfig(configPatch, label = null) {
        try {
            const newConfig = await patchServerConfig(configPatch, window.api);
            publishPatchedConfig(newConfig);
            replaceConfigState(configPreservingPendingSaves(newConfig));
            normalizeConfigColors(config);
            syncLxmfTransferLimitInputs();
            if (label) {
                ToastUtils.success(t("app.setting_auto_saved", { label: t(`app.${label}`) }));
            }
        } catch (e) {
            const detail = e?.response?.data?.error || e?.response?.data?.message;
            ToastUtils.error(detail || t("common.save_failed"));
            console.log(e);
            try {
                const fresh = await fetchMergedConfig(window.api, config);
                if (fresh) {
                    for (const key of Object.keys(configPatch)) {
                        if (key in fresh) {
                            config[key] = fresh[key];
                        }
                    }
                }
            } catch {
                // keep local state if the resync fetch also fails
            }
        }
    }

    async function onMapOverlayLimitChange(key) {
        const field = mapOverlayLimitFields.value.find((f) => f.key === key);
        let value = Number(config[key]);
        if (!Number.isFinite(value)) {
            return;
        }
        if (field) {
            value = Math.max(field.min, Math.min(field.max, Math.trunc(value)));
            config[key] = value;
        }
        await updateConfig({ [key]: value }, key);
    }

    function syncLxmfTransferLimitInputs() {
        const incoming = syncIncomingDeliveryFieldsFromBytes(config.lxmf_delivery_transfer_limit_in_bytes);
        lxmfIncomingDeliveryPreset.value = incoming.preset;
        lxmfIncomingDeliveryCustomAmount.value = incoming.customAmount;
        lxmfIncomingDeliveryCustomUnit.value = incoming.customUnit;
        lxmfPropagationTransferLimitInputMb.value = bytesToMb(config.lxmf_propagation_transfer_limit_in_bytes);
        lxmfPropagationSyncLimitInputMb.value = bytesToMb(config.lxmf_propagation_sync_limit_in_bytes);
    }

    function sanitizeColorConfigFields() {
        if (!config) return;
        normalizeConfigColors(config);
    }

    async function onAnnounceLimitsChange() {
        const c = config;
        await updateConfig(
            {
                announce_max_stored_lxmf_delivery: numOrNull(c.announce_max_stored_lxmf_delivery),
                announce_max_stored_nomadnetwork_node: numOrNull(c.announce_max_stored_nomadnetwork_node),
                announce_max_stored_lxmf_propagation: numOrNull(c.announce_max_stored_lxmf_propagation),
                announce_max_stored_map_data: numOrNull(c.announce_max_stored_map_data),
                announce_fetch_limit_lxmf_delivery: numOrNull(c.announce_fetch_limit_lxmf_delivery),
                announce_fetch_limit_nomadnetwork_node: numOrNull(c.announce_fetch_limit_nomadnetwork_node),
                announce_fetch_limit_lxmf_propagation: numOrNull(c.announce_fetch_limit_lxmf_propagation),
                announce_fetch_limit_map_data: numOrNull(c.announce_fetch_limit_map_data),
                announce_search_max_fetch: numOrNull(c.announce_search_max_fetch),
                discovered_interfaces_max_return: numOrNull(c.discovered_interfaces_max_return),
            },
            "announce_limits"
        );
    }

    async function onAnnounceStoreToggle(key, value) {
        config[key] = value;
        await updateConfig({ [key]: value }, key);
    }

    async function onThemeChange() {
        applyAppearanceTheme(config);
        await updateConfig(
            {
                theme: config.theme,
            },
            "theme"
        );
    }

    async function onThemePresetChange() {
        applyAppearanceTheme(config);
        await updateConfig(
            {
                theme_preset: config.theme_preset,
            },
            "theme_preset"
        );
    }

    function onAccentColorChange() {
        queueConfigSave(
            "accent_color",
            async () => {
                applyAppearanceTheme(config);
                await updateConfig(
                    {
                        accent_color: config.accent_color,
                    },
                    "accent_color"
                );
            },
            600
        );
    }

    function onCustomCanvasColorChange() {
        queueConfigSave(
            "custom_canvas_color",
            async () => {
                applyAppearanceTheme(config);
                await updateConfig(
                    {
                        custom_canvas_color: config.custom_canvas_color,
                    },
                    "custom_canvas_color"
                );
            },
            600
        );
    }

    function onCustomSurfaceColorChange() {
        queueConfigSave(
            "custom_surface_color",
            async () => {
                applyAppearanceTheme(config);
                await updateConfig(
                    {
                        custom_surface_color: config.custom_surface_color,
                    },
                    "custom_surface_color"
                );
            },
            600
        );
    }

    async function onMessagesSidebarPositionChange() {
        const v = config.messages_sidebar_position === "right" ? "right" : "left";
        config.messages_sidebar_position = v;
        await updateConfig(
            {
                messages_sidebar_position: v,
            },
            "messages_sidebar_position"
        );
    }

    async function onAppSidebarLayoutChange() {
        const v = config.app_sidebar_layout === "classic" ? "classic" : "grouped";
        config.app_sidebar_layout = v;
        await updateConfig(
            {
                app_sidebar_layout: v,
            },
            "app_sidebar_layout"
        );
    }

    async function onMessageFontSizeChange() {
        queueConfigSave(
            "message_font_size",
            async () => {
                await updateConfig(
                    {
                        message_font_size: config.message_font_size,
                    },
                    "message_font_size"
                );
            },
            1000
        );
    }

    async function onDisplayNameChange() {
        if (!String(config.display_name ?? "").trim()) {
            // An empty field is a step towards typing a new name. Saving
            // it would bounce the saved name back into the field and
            // report a save that changed nothing.
            cancelConfigSave("display_name");
            return;
        }
        queueConfigSave(
            "display_name",
            async () => {
                await updateConfig(
                    {
                        display_name: config.display_name,
                    },
                    "display_name"
                );
            },
            600
        );
    }

    async function onDisplayNameBlur() {
        if (String(config.display_name ?? "").trim()) {
            return;
        }
        // Leaving the field empty restores the saved name and says so,
        // instead of silently reverting after a claimed save.
        await getConfig();
        ToastUtils.info(t("app.display_name_required"));
    }

    async function onMessageIconSizeChange() {
        queueConfigSave(
            "message_icon_size",
            async () => {
                await updateConfig(
                    {
                        message_icon_size: config.message_icon_size,
                    },
                    "message_icon_size"
                );
            },
            1000
        );
    }

    function onUiTransparencyChange() {
        queueConfigSave(
            "ui_transparency",
            async () => {
                const n = Number(config.ui_transparency);
                const v = Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0;
                config.ui_transparency = v;
                await updateConfig(
                    {
                        ui_transparency: v,
                    },
                    "ui_transparency"
                );
            },
            400
        );
    }

    async function onUiGlassEnabledChange() {
        await updateConfig(
            {
                ui_glass_enabled: config.ui_glass_enabled,
            },
            "ui_glass_enabled"
        );
    }

    async function onMessagesMultiPaneEnabledChange() {
        await updateConfig(
            {
                messages_multi_pane_enabled: config.messages_multi_pane_enabled,
            },
            "messages_multi_pane_enabled"
        );
    }

    async function onNomadTabsEnabledChange() {
        await updateConfig(
            {
                nomad_tabs_enabled: config.nomad_tabs_enabled,
            },
            "nomad_tabs_enabled"
        );
    }

    async function onNomadPrivateTabsEnabledChange() {
        await updateConfig(
            {
                nomad_private_tabs_enabled: config.nomad_private_tabs_enabled,
            },
            "nomad_private_tabs_enabled"
        );
    }

    async function onNomadHistoryEnabledChange() {
        await updateConfig(
            {
                nomad_history_enabled: config.nomad_history_enabled,
            },
            "nomad_history_enabled"
        );
    }

    async function onUiFontFamilyChange() {
        await updateConfig(
            {
                ui_font_family: config.ui_font_family,
            },
            "ui_font_family"
        );
    }

    async function onUiCustomFontChange(payload) {
        if (!payload || typeof payload !== "object") return;
        const patch = {};
        if (typeof payload.ui_font_family === "string") patch.ui_font_family = payload.ui_font_family;
        if (typeof payload.ui_custom_font_name === "string") patch.ui_custom_font_name = payload.ui_custom_font_name;
        if (typeof payload.ui_custom_font_data === "string") patch.ui_custom_font_data = payload.ui_custom_font_data;
        if (Object.keys(patch).length) {
            Object.assign(config, patch);
            await updateConfig(patch, "ui_font_family");
        }
    }

    async function onRrcEnabledChange() {
        await updateConfig(
            {
                rrc_enabled: config.rrc_enabled,
            },
            "rrc_enabled"
        );
    }

    async function onRrcUnreadBadgesEnabledChange() {
        await updateConfig(
            {
                rrc_unread_badges_enabled: config.rrc_unread_badges_enabled,
            },
            "rrc_unread_badges_enabled"
        );
    }

    return {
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
    };
}
