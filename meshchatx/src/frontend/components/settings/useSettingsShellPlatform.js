// SPDX-License-Identifier: 0BSD

import ToastUtils from "../../js/ToastUtils";
import DialogUtils from "../../js/DialogUtils";
import DesktopUtils from "../../js/DesktopUtils";
import AndroidBridge from "../../js/rnode/AndroidBridge";
import { apiPath } from "../../js/constants";
import {
    loadVisualiserDisplayPrefs,
    normalizeVisualiserViewMode,
    persistVisualiserShowDisabled,
    persistVisualiserShowDiscovered,
    persistVisualiserRenderer,
    persistVisualiserViewMode,
} from "../../js/settings/settingsVisualiserPrefs";

export function useSettingsShellPlatform(options = {}) {
    const {
        t,
        desktopCloseSettings,
        showWindowsScreenSecurity,
        screenSecurityEnabled,
        screenSecuritySaving,
        visualiserShowDisabledInterfaces,
        visualiserShowDiscoveredInterfaces,
        visualiserRenderer,
        visualiserViewMode,
        trustedTelemetryPeers,
        androidShellPrivacy,
        androidRemoteBackendUrl,
        androidEffectiveBackendUrl,
        androidRemoteBackendActive,
        isMeshChatXAndroid,
    } = options;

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

    return {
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
        shareAndroidApk,
        loadAndroidShellPrivacy,
        applyAndroidRemoteBackend,
        clearAndroidRemoteBackend,
        saveAndroidBlockScreenshots,
        saveAndroidClearClipboardOnBackground,
    };
}
