// SPDX-License-Identifier: 0BSD

import { watch } from "vue";
import { useAuthStore } from "../../js/stores/authStore";
import { useNetworkStore } from "../../js/stores/networkStore";
import { useConfigStore } from "../../js/stores/configStore";
import { useInterfaceChangesStore } from "../../js/stores/interfaceChangesStore.js";
import { useUnreadStore } from "../../js/stores/unreadStore";
import { useIdentityStore } from "../../js/stores/identityStore";
import LiveTransport from "../../js/liveTransport.js";
import { installWsLiveSync } from "../../js/wsLiveSync.js";
import { getKeyboardShortcuts } from "../../js/app/appLiveRequests.js";
import { applyAuthStatusToStores, fetchAuthStatus } from "../../js/authSessionSync.js";
import { countRelayMentions } from "../../js/relayMentionCount.js";
import { isRetryableHttpError } from "../../js/httpRetry.js";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../../js/constants";
import * as notificationsApi from "../../js/api/notifications.js";
import NotificationUtils from "../../js/NotificationUtils";
import NotificationSoundUtils from "../../js/NotificationSoundUtils";
import {
    deliverySourceHash,
    isUserFacingLxmfDeliveryMessage,
    shouldPlayMessageSound,
    shouldShowOsMessageNotification,
} from "../../js/notificationPolicy.js";
import { listOpenDestinationHashes } from "../../js/activeConversationStore.js";
import ToastUtils from "../../js/ToastUtils";
import { handleHealthWarningPayload } from "../../js/healthMemoryWarning.js";
import { getBlockedDestinations, onToastDismissedShell } from "./appShellActions.js";
import {
    beginLatest,
    documentIsHidden,
    isLatest,
    noteVisibilityEdge,
    runSingleFlight,
    shellPollPlan,
    takeVisibleResume,
} from "../../js/idlePower.js";
import { startClientHeapMemoryWatch, stopClientHeapMemoryWatch } from "../../js/app/shellHeapWatch.js";
import {
    showDatabaseHealthIssuesToastIfNeeded,
    resetDatabaseHealthWarningState,
} from "../../js/databaseHealthWarning.js";
import { fetchCsrfToken } from "../../js/csrfToken.js";
import KeyboardShortcuts from "../../js/KeyboardShortcuts";
import DesktopUtils from "../../js/DesktopUtils";
import { isDatabaseRecoveryError, recoveryLocationForNetworkError } from "../../js/networkRecovery.js";
import { handleLxmIngestUriResult } from "../../js/ingestUriResultNavigation.js";
import {
    applyBackgroundPollInterval,
    BATTERY_SAVER_CHANGED_EVENT,
    loadBatterySaverPrefs,
} from "../../js/settings/batterySaverPrefs.js";
import { dismissLanBindNoAuthBanner, dismissInsecureRemoteAccessBanner } from "../../js/lanBindWarning.js";
import { clearMessagePanes } from "../../js/browserLayoutStore";
import { micronStorage } from "../../js/MicronStorage";
import { applyAppearanceTheme } from "../../theme/themeEngine.js";
import { applyFontConfig } from "../../js/fontLoader.js";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import { shouldShowMultiSessionToast } from "../../js/activeSessions.js";
import DialogUtils from "../../js/DialogUtils";
import { pendingConfigSet } from "./appPendingConfigSet.js";

export function useAppShellLifecycle(options = {}) {
    const {
        reloadInterval,
        appInfoInterval,
        unreadCountInterval,
        liveTransportReady,
        wsLiveSyncHandle,
        lastAnnouncedTick,
        isSwitchingIdentity,
        shellRunning,
        config,
        displayName,
        appInfo,
        lanBindNoAuthBannerDismissed,
        insecureRemoteAccessBannerDismissed,
        activeCall,
        initiationStatus,
        initiationTargetHash,
        initiationTargetName,
        ringtonePlayer,
        backendRestarting,
        networkRecovering,
        databaseAutoRecovering,
        identitySwitchDedupeHash,
        identitySwitchDedupeAt,
        shellWsHandlerCleanups,
        multiSessionWarningActive,
        skipChangelogAfterTutorial,
        systemPrefersDark,
        rrcEnabled,
        route,
        router,
        t,
        changelogModal,
        tutorialModal,
        androidStorageUpgradePrompt,
        postInstallPromptHost,
        toneGenerator,
        getAppInfo,
        getConfig,
        openLxmfQr,
        sendAnnounce,
        applyAnnouncedEvent,
        syncPropagationNode,
        maybeShowChannelPrompt,
        handleKeyboardShortcut,
        updateTelephoneStatus,
        updatePropagationNodeStatus,
        updateRingtonePlayer,
        playRingtone,
        stopRingtone,
        onWsShellDisconnected,
        onWsShellConnected,
        onWsShellReady,
        resetWsDisconnectBanner,
        telephoneFlight,
    } = options;

    let _shellAuthWatchStop;
    let _meshWaitStarted;
    let _shellVis;
    let _shellResume;
    let _shellVisibilityHandler;
    let _unreadCountTimeout;
    let _relayUnreadCountTimeout;
    let _identitySwitchingTimeout;

    function startShellAuthWatch() {
        if (typeof _shellAuthWatchStop === "function") {
            _shellAuthWatchStop();
        }
        _shellAuthWatchStop = watch(
            () => [
                useAuthStore().authSessionResolved,
                useAuthStore().authEnabled,
                useAuthStore().authenticated,
                route?.name,
            ],
            () => applyShellAuthState(),
            {
                immediate: true,
            }
        );
    }

    function applyShellAuthState() {
        if (!useAuthStore().authSessionResolved) {
            return;
        }
        const needShell = !useAuthStore().authEnabled || (useAuthStore().authenticated && route.name !== "auth");
        if (needShell && !shellRunning.value) {
            if (
                useNetworkStore().networkStarting &&
                !useNetworkStore().networkReady &&
                !useNetworkStore().networkDegraded
            ) {
                waitForMeshThenStartShell();
                return;
            }
            startShell();
        } else if (!needShell && shellRunning.value) {
            stopShell();
        }
    }

    function waitForMeshThenStartShell() {
        if (_meshWaitStarted) {
            return;
        }
        _meshWaitStarted = true;
        const stopWatch = watch(
            () => [
                useNetworkStore().networkReady,
                useNetworkStore().networkDegraded,
                useNetworkStore().networkStarting,
            ],
            () => {
                if (
                    useNetworkStore().networkReady ||
                    useNetworkStore().networkDegraded ||
                    !useNetworkStore().networkStarting
                ) {
                    stopWatch();
                    _meshWaitStarted = false;
                    if (!shellRunning.value) {
                        applyShellAuthState();
                    }
                }
            },
            {
                immediate: true,
            }
        );
    }

    function startShell() {
        if (shellRunning.value) {
            return;
        }
        shellRunning.value = true;
        wsLiveSyncHandle.value = installWsLiveSync({
            connection: LiveTransport,
            onNeedsResync: async () => {
                await resyncShellAfterWebsocketReconnect();
            },
        });
        LiveTransport.on("disconnected", onWsShellDisconnected);
        LiveTransport.on("connected", onWsShellConnected);
        LiveTransport.on("ready", onLiveTransportReady);
        LiveTransport.on("queue_expired", onLiveQueueExpired);
        LiveTransport.on("transport_fallback", onTransportFallback);
        void bootstrapLiveTransport();
        registerShellWsHandlers();
        startClientHeapMemoryWatch();
        GlobalEmitter.on(EMITTER_EVENTS.TOAST_DISMISSED, onToastDismissedShell);
        GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHING_START, onIdentitySwitchingStartShell);
        GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHING_ABORT, onIdentitySwitchingAbortShell);
        GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED_APPLY, onIdentitySwitchedApplyShell);
        GlobalEmitter.on(EMITTER_EVENTS.SYNC_PROPAGATION_NODE, onSyncPropagationNodeShell);
        GlobalEmitter.on(EMITTER_EVENTS.CONFIG_UPDATED, onConfigUpdatedExternally);
        GlobalEmitter.on(EMITTER_EVENTS.KEYBOARD_SHORTCUT, onKeyboardShortcutShell);
        GlobalEmitter.on(EMITTER_EVENTS.BLOCK_STATUS_CHANGED, onBlockStatusChangedShell);
        GlobalEmitter.on(EMITTER_EVENTS.SHOW_CHANGELOG, onShowChangelogShell);
        GlobalEmitter.on(EMITTER_EVENTS.SHOW_TUTORIAL, onShowTutorialShell);
        GlobalEmitter.on(EMITTER_EVENTS.TUTORIAL_FINISHED, onTutorialFinishedShell);
        GlobalEmitter.on(EMITTER_EVENTS.CHANGELOG_CLOSED, onChangelogClosedShell);
        GlobalEmitter.on(EMITTER_EVENTS.NOTIFICATIONS_CHANGED, updateUnreadConversationsCount);
        GlobalEmitter.on("open-lxmf-qr", openLxmfQr);
        GlobalEmitter.on("send-announce", sendAnnounce);
        getAppInfo();
        getConfig();
        getBlockedDestinations();
        getKeyboardShortcuts();
        updateRingtonePlayer();
        updateTelephoneStatus();
        updatePropagationNodeStatus();
        GlobalEmitter.on(BATTERY_SAVER_CHANGED_EVENT, onBatterySaverPrefsChangedShell);
        _shellVis = {
            hidden: documentIsHidden(),
        };
        _shellResume = {
            last: null,
        };
        telephoneFlight._telephoneLatest = {
            seq: 0,
        };
        telephoneFlight._telephoneFlight = {
            busy: false,
            again: false,
        };
        if (!_shellVisibilityHandler && typeof document !== "undefined") {
            _shellVisibilityHandler = () => onShellDocumentVisibilityChange();
            document.addEventListener("visibilitychange", _shellVisibilityHandler);
        }
        startShellPollIntervals();
        updateUnreadConversationsCount();
        updateRelayChatUnreadCount();
    }

    async function bootstrapLiveTransport() {
        try {
            const status = await window.api.get(apiPath("/status"));
            const wt = status?.data?.webtransport || {};
            const mode = config.value?.live_transport_mode || "auto";
            LiveTransport.configure({
                mode,
                webtransport: wt,
            });
        } catch {
            LiveTransport.configure({
                mode: config.value?.live_transport_mode || "auto",
                webtransport: {
                    server_available: false,
                },
            });
        }
        await LiveTransport.connect();
    }

    function onLiveTransportReady() {
        liveTransportReady.value = true;
        useNetworkStore().liveTransportReady = true;
        startShellPollIntervals();
        onWsShellReady();
    }

    function onLiveQueueExpired() {
        ToastUtils.warning(t("app.live_queue_expired"));
    }

    function onTransportFallback() {
        ToastUtils.warning(t("app.live_transport_fallback_websocket"));
    }

    function onShellDocumentVisibilityChange() {
        if (!shellRunning.value) {
            return;
        }
        if (!_shellVis) {
            _shellVis = {
                hidden: false,
            };
        }
        const edge = noteVisibilityEdge(_shellVis, documentIsHidden());
        if (!edge.changed) {
            return;
        }
        startShellPollIntervals();
        startClientHeapMemoryWatch();
        if (!edge.becameVisible) {
            return;
        }
        if (!_shellResume) {
            _shellResume = {
                last: null,
            };
        }
        if (!takeVisibleResume(_shellResume)) {
            return;
        }
        updateTelephoneStatus();
        updatePropagationNodeStatus();
        updateUnreadConversationsCount();
        updateRelayChatUnreadCount();
        getAppInfo();
        lastAnnouncedTick.value += 1;
    }

    function startShellPollIntervals() {
        clearInterval(reloadInterval.value);
        clearInterval(appInfoInterval.value);
        clearInterval(unreadCountInterval.value);
        reloadInterval.value = null;
        appInfoInterval.value = null;
        unreadCountInterval.value = null;
        if (!shellRunning.value) {
            return;
        }
        const prefs = loadBatterySaverPrefs();
        const plan = shellPollPlan({
            liveReady: liveTransportReady.value === true,
            documentHidden: documentIsHidden(),
            callActive: activeCall.value != null,
        });
        if (plan.telephoneMs != null) {
            reloadInterval.value = setInterval(
                () => {
                    if (!telephoneFlight._telephoneFlight) {
                        telephoneFlight._telephoneFlight = {
                            busy: false,
                            again: false,
                        };
                    }
                    void runSingleFlight(telephoneFlight._telephoneFlight, () => pollShellTelephoneOnce());
                },
                applyBackgroundPollInterval(plan.telephoneMs, prefs)
            );
        }
        if (plan.appInfoMs != null) {
            appInfoInterval.value = setInterval(
                () => {
                    getAppInfo();
                },
                applyBackgroundPollInterval(plan.appInfoMs, prefs)
            );
        }
        if (plan.unreadMs != null) {
            unreadCountInterval.value = setInterval(
                () => {
                    updateUnreadConversationsCount();
                    updateRelayChatUnreadCount();
                },
                applyBackgroundPollInterval(plan.unreadMs, prefs)
            );
        }
    }

    async function pollShellTelephoneOnce() {
        if (!shellRunning.value) {
            return;
        }
        await updateTelephoneStatus();
        if (!shellRunning.value) {
            return;
        }
        await updatePropagationNodeStatus();
        if (!shellRunning.value) {
            return;
        }
        lastAnnouncedTick.value += 1;
        if (documentIsHidden() && activeCall.value == null) {
            startShellPollIntervals();
            startClientHeapMemoryWatch();
        }
    }

    function onBatterySaverPrefsChangedShell() {
        if (shellRunning.value) {
            startShellPollIntervals();
        }
    }

    function stopShell() {
        if (!shellRunning.value) {
            return;
        }
        shellRunning.value = false;
        stopClientHeapMemoryWatch();
        if (_shellVisibilityHandler && typeof document !== "undefined") {
            document.removeEventListener("visibilitychange", _shellVisibilityHandler);
            _shellVisibilityHandler = null;
        }
        GlobalEmitter.off(EMITTER_EVENTS.TOAST_DISMISSED, onToastDismissedShell);
        clearInterval(reloadInterval.value);
        reloadInterval.value = null;
        clearInterval(appInfoInterval.value);
        appInfoInterval.value = null;
        clearInterval(unreadCountInterval.value);
        unreadCountInterval.value = null;
        if (_unreadCountTimeout) {
            clearTimeout(_unreadCountTimeout);
            _unreadCountTimeout = null;
        }
        if (_relayUnreadCountTimeout) {
            clearTimeout(_relayUnreadCountTimeout);
            _relayUnreadCountTimeout = null;
        }
        if (_identitySwitchingTimeout) {
            clearTimeout(_identitySwitchingTimeout);
            _identitySwitchingTimeout = null;
        }
        GlobalEmitter.off(BATTERY_SAVER_CHANGED_EVENT, onBatterySaverPrefsChangedShell);
        LiveTransport.off("disconnected", onWsShellDisconnected);
        LiveTransport.off("connected", onWsShellConnected);
        LiveTransport.off("ready", onLiveTransportReady);
        LiveTransport.off("queue_expired", onLiveQueueExpired);
        LiveTransport.off("transport_fallback", onTransportFallback);
        if (wsLiveSyncHandle.value) {
            wsLiveSyncHandle.value.dispose();
            wsLiveSyncHandle.value = null;
        }
        unregisterShellWsHandlers();
        GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHING_START, onIdentitySwitchingStartShell);
        GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHING_ABORT, onIdentitySwitchingAbortShell);
        GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED_APPLY, onIdentitySwitchedApplyShell);
        GlobalEmitter.off(EMITTER_EVENTS.SYNC_PROPAGATION_NODE, onSyncPropagationNodeShell);
        GlobalEmitter.off(EMITTER_EVENTS.CONFIG_UPDATED, onConfigUpdatedExternally);
        GlobalEmitter.off(EMITTER_EVENTS.KEYBOARD_SHORTCUT, onKeyboardShortcutShell);
        GlobalEmitter.off(EMITTER_EVENTS.BLOCK_STATUS_CHANGED, onBlockStatusChangedShell);
        GlobalEmitter.off(EMITTER_EVENTS.SHOW_CHANGELOG, onShowChangelogShell);
        GlobalEmitter.off(EMITTER_EVENTS.SHOW_TUTORIAL, onShowTutorialShell);
        GlobalEmitter.off(EMITTER_EVENTS.TUTORIAL_FINISHED, onTutorialFinishedShell);
        GlobalEmitter.off(EMITTER_EVENTS.CHANGELOG_CLOSED, onChangelogClosedShell);
        GlobalEmitter.off(EMITTER_EVENTS.NOTIFICATIONS_CHANGED, updateUnreadConversationsCount);
        GlobalEmitter.off("open-lxmf-qr", openLxmfQr);
        GlobalEmitter.off("send-announce", sendAnnounce);
        resetWsDisconnectBanner();
        backendRestarting.value = false;
        liveTransportReady.value = false;
        useNetworkStore().liveTransportReady = false;
        LiveTransport.destroy();
    }

    async function onRestartBackend() {
        if (!window.desktop?.restartBackend) {
            return;
        }
        backendRestarting.value = true;
        try {
            const result = await window.desktop.restartBackend();
            if (!result?.ok) {
                ToastUtils.error(result?.error || t("app.restart_backend_failed"));
                return;
            }
            ToastUtils.info(t("app.restart_backend_started"));
        } catch {
            ToastUtils.error(t("app.restart_backend_failed"));
        } finally {
            backendRestarting.value = false;
        }
    }

    function onOpenInterfacesForRecovery() {
        router.push({
            name: "interfaces",
        });
    }

    function onOpenSettingsForRecovery() {
        router.push({
            name: "settings",
        });
    }

    function onDismissLanBindNoAuthBanner() {
        dismissLanBindNoAuthBanner();
        lanBindNoAuthBannerDismissed.value = true;
    }

    function onDismissInsecureRemoteAccessBanner() {
        dismissInsecureRemoteAccessBanner();
        insecureRemoteAccessBannerDismissed.value = true;
    }

    function onOpenBackupsForRecovery() {
        router.push({
            name: "about",
            hash: "#about-database-backups",
        });
    }

    async function onAutoRecoverDatabase() {
        if (databaseAutoRecovering.value) {
            return;
        }
        if (!(await DialogUtils.confirm(t("about.auto_recover_confirm")))) {
            return;
        }
        databaseAutoRecovering.value = true;
        try {
            const response = await window.api.post(apiPath("/database/auto-recover"), {
                relaunch: true,
            });
            const strategy = response.data?.strategy;
            const msg = response.data?.message;
            if (strategy === "restore_backup") {
                ToastUtils.success(msg || t("about.auto_recover_backup"));
                if (response.data?.requires_relaunch) {
                    return;
                }
            } else if (strategy === "sqlite_recovery") {
                ToastUtils.success(msg || t("about.recovery_complete"));
                await onRecoverNetwork();
            } else {
                ToastUtils.error(msg || t("about.auto_recover_failed"));
            }
        } catch (e) {
            const err = e.response?.data?.message || e.response?.data?.error || t("about.auto_recover_failed");
            ToastUtils.error(err);
        } finally {
            databaseAutoRecovering.value = false;
        }
    }

    function maybeNavigateNetworkRecovery() {
        if (!useNetworkStore().networkDegraded || route?.name === "auth") {
            return;
        }
        const loc = recoveryLocationForNetworkError(useNetworkStore().networkDegradedError);
        if (!loc) {
            return;
        }
        if (loc.name === "about" && route?.name === "about" && route?.hash === "#about-database-backups") {
            return;
        }
        router.push(loc).catch(() => {});
    }

    async function onRecoverNetwork() {
        if (networkRecovering.value) {
            return;
        }
        networkRecovering.value = true;
        try {
            const response = await window.api.post(apiPath("/reticulum/recover"), {});
            if (response.data?.status?.network_ready) {
                useNetworkStore().networkDegraded = false;
                useNetworkStore().networkDegradedError = null;
                useNetworkStore().networkStarting = false;
                useNetworkStore().networkReady = true;
                ToastUtils.success(response.data.message || t("app.network_recovered"));
                return;
            }
            const err = response.data?.error || response.data?.message || t("app.network_recover_failed");
            useNetworkStore().networkDegradedError = err;
            ToastUtils.error(err);
        } catch (e) {
            const err = e.response?.data?.error || e.response?.data?.message || t("app.network_recover_failed");
            useNetworkStore().networkDegradedError = err;
            ToastUtils.error(err);
        } finally {
            networkRecovering.value = false;
        }
    }

    async function onViewBackendCrashReport() {
        if (!window.desktop?.openBackendCrashReport) {
            return;
        }
        try {
            const result = await window.desktop.openBackendCrashReport();
            if (!result?.ok) {
                ToastUtils.error(result?.error || t("app.view_backend_logs_failed"));
            }
        } catch {
            ToastUtils.error(t("app.view_backend_logs_failed"));
        }
    }

    async function resyncShellAfterWebsocketReconnect() {
        const failed = [];
        const step = async (name, fn) => {
            try {
                await fn();
            } catch {
                failed.push(name);
            }
        };
        await step("authStatus", async () => {
            const status = await fetchAuthStatus(window.api);
            applyAuthStatusToStores(status);
        });
        await step("csrfToken", () => fetchCsrfToken(window.api));
        await step("appInfo", () => getAppInfo());
        await step("config", () => getConfig());
        await step("blockedDestinations", () => getBlockedDestinations());
        await step("keyboardShortcuts", () => getKeyboardShortcuts());
        await step("ringtone", () => updateRingtonePlayer());
        await step("telephoneStatus", () => updateTelephoneStatus());
        await step("propagationStatus", () => updatePropagationNodeStatus());
        if (failed.length) {
            console.warn(`resync after websocket reconnect: failed steps: ${failed.join(", ")}`);
        }
        GlobalEmitter.emit(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, {
            degraded: failed.length > 0,
            failed,
        });
    }

    function onIdentitySwitchingStartShell() {
        isSwitchingIdentity.value = true;
        if (_identitySwitchingTimeout) {
            clearTimeout(_identitySwitchingTimeout);
        }
        _identitySwitchingTimeout = setTimeout(() => {
            _identitySwitchingTimeout = null;
            if (isSwitchingIdentity.value) {
                isSwitchingIdentity.value = false;
            }
        }, 45000);
    }

    function onIdentitySwitchingAbortShell() {
        isSwitchingIdentity.value = false;
    }

    function onIdentitySwitchedApplyShell(payload) {
        applyIdentitySwitched(payload).catch(() => {});
    }

    async function applyIdentitySwitched(json) {
        const hash = json?.identity_hash;
        const endSwitchUi = (aborted = false) => {
            isSwitchingIdentity.value = false;
            if (aborted) {
                GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHING_ABORT);
            }
        };
        if (hash == null || hash === "") {
            endSwitchUi(true);
            return;
        }
        const now = Date.now();
        if (identitySwitchDedupeHash.value === hash && now - identitySwitchDedupeAt.value < 10000) {
            endSwitchUi(false);
            return;
        }
        identitySwitchDedupeHash.value = hash;
        identitySwitchDedupeAt.value = now;
        try {
            if (json?.requires_reauth && useAuthStore().authEnabled) {
                ToastUtils.info(t("identities.sign_in_after_switch"));
                useAuthStore().authenticated = false;
                try {
                    await fetchCsrfToken(window.api);
                } catch {
                    // Next mutating request will refresh CSRF when auth completes.
                }
                if (route?.name !== "auth") {
                    router.push("/auth");
                }
                endSwitchUi(true);
                return;
            }
            ToastUtils.success(t("identities.switched"));
            resetDatabaseHealthWarningState();
            if (wsLiveSyncHandle.value) {
                wsLiveSyncHandle.value.clearCursor();
            }
            useUnreadStore().unreadConversationsCount = 0;
            useUnreadStore().missedCallsCount = 0;
            useUnreadStore().relayChatUnreadCount = 0;
            useIdentityStore().blockedDestinations = [];
            // Config merges keep stale keys from the old identity, and a
            // pending interface-reload banner belongs to the old one too.
            useConfigStore().resetConfig();
            useInterfaceChangesStore().$reset();

            // Drop device-global UI caches that must not follow the new identity.
            clearMessagePanes();
            try {
                if (typeof window !== "undefined" && window.localStorage) {
                    window.localStorage.removeItem(STORAGE_KEYS.MICRON_EDITOR_CONTENT);
                }
            } catch {
                // ignore
            }
            try {
                await micronStorage.clearAll();
            } catch {
                // ignore
            }
            await getConfig();
            await updateRingtonePlayer();
            await getAppInfo();
            await getBlockedDestinations();
            updateTelephoneStatus();
            updateUnreadConversationsCount();
            updateRelayChatUnreadCount();
            GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, json);
        } catch (e) {
            console.error("applyIdentitySwitched failed", e);
            ToastUtils.error(t("identities.failed_switch"));
            endSwitchUi(true);
            return;
        }
        endSwitchUi(false);
    }

    function onSyncPropagationNodeShell() {
        syncPropagationNode();
    }

    function onKeyboardShortcutShell(action) {
        handleKeyboardShortcut(action);
    }

    function onBlockStatusChangedShell() {
        getBlockedDestinations();
    }

    function onShowChangelogShell() {
        changelogModal.value?.show();
    }

    function onShowTutorialShell() {
        skipChangelogAfterTutorial.value = false;
        tutorialModal.value?.show();
    }

    function onTutorialFinishedShell() {
        skipChangelogAfterTutorial.value = true;
    }

    function onChangelogClosedShell() {
        maybeShowChannelPrompt();
    }

    function maybeShowAndroidStorageUpgrade() {
        const prompt = androidStorageUpgradePrompt.value;
        if (!prompt || typeof prompt.showUpgrade !== "function") {
            return false;
        }
        return prompt.showUpgrade();
    }

    async function maybeShowPostInstallPrompt() {
        const host = postInstallPromptHost.value;
        if (!host || typeof host.showNext !== "function") {
            return false;
        }
        return host.showNext();
    }

    function onAndroidStorageUpgradeCompleted() {
        // prompt handles restart when user copies to external storage
    }

    function currentShellIdentityHash() {
        const hash = useConfigStore().config?.identity_hash;
        return typeof hash === "string" ? hash : "";
    }

    function updateUnreadConversationsCount() {
        if (_unreadCountTimeout) {
            clearTimeout(_unreadCountTimeout);
        }
        const identityAtSchedule = currentShellIdentityHash();
        _unreadCountTimeout = setTimeout(async () => {
            const identityAtFetch = currentShellIdentityHash();
            if (identityAtFetch !== identityAtSchedule) {
                return;
            }
            try {
                const response = await notificationsApi.listNotifications({
                    params: {
                        unread: true,
                        limit: 1,
                    },
                });
                if (currentShellIdentityHash() !== identityAtFetch) {
                    return;
                }
                useUnreadStore().unreadConversationsCount = response.data?.lxmf_total_unread_count ?? 0;
            } catch (e) {
                if (!isRetryableHttpError(e)) {
                    console.error("Failed to update unread conversations count", e);
                }
            }
        }, 300);
    }

    function updateRelayChatUnreadCount() {
        if (!rrcEnabled.value) {
            useUnreadStore().relayChatUnreadCount = 0;
            return;
        }
        if (_relayUnreadCountTimeout) {
            clearTimeout(_relayUnreadCountTimeout);
        }
        _relayUnreadCountTimeout = setTimeout(async () => {
            try {
                const response = await window.api.get(apiPath("/rrc/hubs"));
                const hubs = response.data?.hubs || [];
                useUnreadStore().relayChatUnreadCount = countRelayMentions(hubs);
            } catch (e) {
                if (!isRetryableHttpError(e)) {
                    console.error("Failed to update relay chat mention count", e);
                }
            }
        }, 300);
    }

    function onConfigUpdatedExternally(newConfig) {
        if (!newConfig || typeof newConfig !== "object") {
            return;
        }
        useConfigStore().mergeConfig(newConfig);
        config.value = newConfig;
        displayName.value = newConfig.display_name;
    }

    function applyAppearanceThemeFromConfig(config) {
        applyAppearanceTheme(config, {
            prefersDark: systemPrefersDark.value,
        });
        applyFontConfig(config);
    }

    function applyShellAppearance() {
        if (typeof document === "undefined") {
            return;
        }
        const glassOn = config.value?.ui_glass_enabled !== false;
        document.documentElement.dataset.uiGlass = glassOn ? "1" : "0";
    }

    function registerShellWsHandlers() {
        unregisterShellWsHandlers();
        const handlers = getShellWsHandlers();
        for (const [type, handler] of Object.entries(handlers)) {
            const bound = (payload) => handler(payload);
            onWsEvent(type, bound);
            shellWsHandlerCleanups.value.push(() => offWsEvent(type, bound));
        }
    }

    function handleActiveSessionsUpdated(json) {
        const count = Number(json?.count ?? 0);
        const warningEnabled =
            json?.warning_enabled !== undefined
                ? json.warning_enabled !== false
                : config.value?.multi_session_warning_enabled !== false;
        const decision = shouldShowMultiSessionToast(
            count,
            warningEnabled,
            multiSessionWarningActive.value,
            json?.sessions
        );
        multiSessionWarningActive.value = decision.warned;
        if (decision.show) {
            ToastUtils.warning(
                t("app.multi_session_warning", {
                    count,
                })
            );
        }
    }

    function unregisterShellWsHandlers() {
        for (const cleanup of shellWsHandlerCleanups.value) {
            cleanup();
        }
        shellWsHandlerCleanups.value = [];
    }

    function getShellWsHandlers() {
        return {
            error: (json) => {
                const code = json?.code;
                if (code === "auth_required") {
                    useAuthStore().authenticated = false;
                    if (route?.name !== "auth") {
                        router.push("/auth");
                    }
                    ToastUtils.error(t("app.live_auth_required"));
                    return;
                }
                if (code === "rate_limited") {
                    ToastUtils.warning(json?.message || t("app.live_rate_limited"));
                    return;
                }
                if (code === "config_set_failed") {
                    ToastUtils.error(t("common.save_failed"));
                    return;
                }
                if (json?.message) {
                    ToastUtils.warning(String(json.message));
                }
            },
            "config.set": (json) => {
                if (json?.status === "success" && json?.request_id && pendingConfigSet.current) {
                    const pending = pendingConfigSet.current;
                    if (pending.requestId === json.request_id) {
                        pending.resolve(true);
                        pendingConfigSet.current = null;
                    }
                }
            },
            [WS_EVENTS.CONFIG]: (json) => {
                const next = json?.config;
                if (next && typeof next === "object") {
                    useConfigStore().mergeConfig(next);
                    config.value = next;
                    displayName.value = next.display_name;
                    LiveTransport.configure({
                        mode: next.live_transport_mode || "auto",
                    });
                }
            },
            [WS_EVENTS.APP_SESSIONS_UPDATED]: (json) => {
                handleActiveSessionsUpdated(json);
            },
            [WS_EVENTS.KEYBOARD_SHORTCUTS]: (json) => {
                KeyboardShortcuts.setShortcuts(json.shortcuts);
            },
            announced: (json) => {
                applyAnnouncedEvent(json);
            },
            telephone_ringing: (json) => {
                if (config.value?.do_not_disturb_enabled) {
                    return;
                }
                if (
                    (config.value?.telephone_allow_calls_from_contacts_only ||
                        config.value?.block_all_from_strangers) &&
                    !json.is_contact
                ) {
                    return;
                }
                if (initiationStatus.value) {
                    return;
                }
                NotificationUtils.showIncomingCallNotification(json.remote_identity_name || json.remote_identity_hash);
                updateTelephoneStatus();
                playRingtone();
            },
            telephone_missed_call: (json) => {
                NotificationUtils.showMissedCallNotification(json.remote_identity_name || json.remote_identity_hash);
                updateTelephoneStatus();
            },
            telephone_initiation_status: (json) => {
                initiationStatus.value = json.status;
                initiationTargetHash.value = json.target_hash;
                initiationTargetName.value = json.target_name;
                if (initiationStatus.value === "Ringing...") {
                    if (config.value?.telephone_tone_generator_enabled) {
                        toneGenerator.value.setVolume(config.value.telephone_tone_generator_volume);
                        toneGenerator.value.playRingback();
                    }
                } else if (initiationStatus.value === null) {
                    toneGenerator.value.stop();
                }
            },
            new_voicemail: (json) => {
                NotificationUtils.showNewVoicemailNotification(json.remote_identity_name || json.remote_identity_hash);
                updateTelephoneStatus();
            },
            telephone_call_established: () => {
                stopRingtone();
                ringtonePlayer.value = null;
                toneGenerator.value.stop();
                NotificationUtils.cancelIncomingCallNotification();
                updateTelephoneStatus();
                // Ensure CallPage is mounted so Android native audio / web
                // audio can attach after answer from overlay or notification.
                if (route?.name !== "call" || route?.query?.tab !== "phone") {
                    router.push({
                        name: "call",
                        query: {
                            tab: "phone",
                        },
                    });
                }
            },
            telephone_call_ended: async () => {
                stopRingtone();
                NotificationUtils.cancelIncomingCallNotification();
                ringtonePlayer.value = null;
                if (config.value?.telephone_tone_generator_enabled) {
                    toneGenerator.value.setVolume(config.value.telephone_tone_generator_volume);
                    toneGenerator.value.playBusyTone();
                }
                await updateTelephoneStatus({
                    forceHistoryRefresh: true,
                });
            },
            blocked_destinations: (json) => {
                useIdentityStore().blockedDestinations = json.blocked_destinations || [];
            },
            [WS_EVENTS.RRC_MESSAGE]: (json) => {
                if (json.mention || json.message?.mention) {
                    updateRelayChatUnreadCount();
                }
            },
            [WS_EVENTS.RRC_CHANGE]: () => {
                updateRelayChatUnreadCount();
            },
            [WS_EVENTS.LXMF_DELIVERY]: async (json) => {
                if (json.sieve_suppress_notifications) {
                    return;
                }
                const lxmfMessage = json.lxmf_message;
                const isIncoming = lxmfMessage?.is_incoming === true;
                const userFacing = isUserFacingLxmfDeliveryMessage(lxmfMessage);
                const sourceHash = deliverySourceHash(json);
                const openHashes = listOpenDestinationHashes();
                const sourceOpen = openHashes.includes(String(sourceHash || "").toLowerCase());
                // Minimized desktop windows often keep hasFocus true while
                // visibilityState is hidden. Require both for "in foreground".
                const hasFocus =
                    typeof document !== "undefined"
                        ? document.visibilityState !== "hidden" && document.hasFocus()
                        : true;
                const policyBase = {
                    isIncoming,
                    sieveSuppress: Boolean(json.sieve_suppress_notifications),
                    dnd: Boolean(config.value?.do_not_disturb_enabled),
                    hasFocus,
                    openDestinationHashes: openHashes,
                    sourceHash,
                    userFacing,
                };

                // DND suppresses OS notifications and sound only. Unread badge must
                // still refresh so the Messages nav does not freeze while DND is on.
                if (isIncoming && userFacing && !sourceOpen) {
                    updateUnreadConversationsCount();
                }
                let playedNotificationSound = false;
                if (shouldPlayMessageSound(policyBase)) {
                    playedNotificationSound = await NotificationSoundUtils.play(config.value);
                }
                if (shouldShowOsMessageNotification(policyBase)) {
                    NotificationUtils.showNewMessageNotification(
                        json.remote_identity_name,
                        lxmfMessage?.content || lxmfMessage?.title || "",
                        playedNotificationSound,
                        sourceHash
                    );
                }
            },
            [WS_EVENTS.LXM_INGEST_URI_RESULT]: async (json) => {
                const handled = await handleLxmIngestUriResult(json, {
                    router: router,
                    toast: ToastUtils,
                });
                if (handled) {
                    return;
                }
                if (json.status === "success") {
                    ToastUtils.success(json.message);
                } else if (json.status === "error") {
                    ToastUtils.error(json.message);
                } else if (json.status === "warning") {
                    ToastUtils.warning(json.message);
                } else {
                    ToastUtils.info(json.message);
                }
            },
            database_health_warning: (json) => {
                showDatabaseHealthIssuesToastIfNeeded(json.issues, ToastUtils);
            },
            health_warning: (json) => {
                handleHealthWarningPayload(json, ToastUtils);
            },
            identity_switched: async (json) => {
                await applyIdentitySwitched(json);
            },
            [WS_EVENTS.RNCP_RECEIVE_COMPLETED]: (json) => {
                if (route?.name !== "rncp") {
                    const detail =
                        json.status === "completed" && json.saved_path
                            ? json.saved_path
                            : json.error || json.status || "";
                    if (json.status === "completed") {
                        ToastUtils.success(`${t("rncp.received_file")}${detail ? ": " + detail : ""}`);
                        if (DesktopUtils.isDesktop()) {
                            DesktopUtils.showNotification(t("rncp.received_file"), detail || "");
                        }
                    } else {
                        ToastUtils.error(`${t("rncp.receive_failed")}${detail ? ": " + detail : ""}`);
                    }
                }
            },
        };
    }

    function clearShellAuthWatch() {
        if (typeof _shellAuthWatchStop === "function") {
            _shellAuthWatchStop();
            _shellAuthWatchStop = null;
        }
    }

    return {
        startShellAuthWatch,
        stopShell,
        startShellPollIntervals,
        resyncShellAfterWebsocketReconnect,
        maybeNavigateNetworkRecovery,
        onRestartBackend,
        onOpenInterfacesForRecovery,
        onOpenSettingsForRecovery,
        onDismissLanBindNoAuthBanner,
        onDismissInsecureRemoteAccessBanner,
        onOpenBackupsForRecovery,
        onAutoRecoverDatabase,
        onRecoverNetwork,
        onViewBackendCrashReport,
        onAndroidStorageUpgradeCompleted,
        applyAppearanceThemeFromConfig,
        applyShellAppearance,
        maybeShowAndroidStorageUpgrade,
        maybeShowPostInstallPrompt,
        clearShellAuthWatch,
        applyIdentitySwitched,
        handleActiveSessionsUpdated,
        getShellWsHandlers,
        onIdentitySwitchedApplyShell,
        onIdentitySwitchingAbortShell,
    };
}
