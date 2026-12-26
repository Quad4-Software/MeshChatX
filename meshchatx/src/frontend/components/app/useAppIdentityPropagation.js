// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import { copyValue } from "../../js/app/appClipboard.js";
import { showDatabaseHealthIssuesToastIfNeeded } from "../../js/databaseHealthWarning.js";
import { shouldShowChannelPrompt } from "../../js/releaseChannel.js";
import { postRequestPath } from "../../js/reticulumPathfinding.js";
import LiveTransport from "../../js/liveTransport.js";
import { patchServerConfig } from "../../js/settings/settingsConfigService.js";
import { normalizeUiLocaleCode, setLocale } from "../../js/localeLoader.js";
import { IDENTITY_SAVE_DEBOUNCE_MS } from "./appIdentityTiming.js";
import { pendingConfigSet } from "./appPendingConfigSet.js";

export function useAppIdentityPropagation(options = {}) {
    const {
        config,
        appInfo,
        bootVersionSignature,
        hasCheckedForModals,
        skipChangelogAfterTutorial,
        tutorialModal,
        changelogModal,
        channelPromptModal,
        displayName,
        identitySaveTimer,
        lxmfQrDataUrl,
        showLxmfQr,
        propagationNodeStatus,
        propagationSyncResult,
        userInitiatedPropagationSync,
        inboundDeliveryCount,
        isSyncingPropagationNode,
        isDarkTheme,
        router,
        t,
        i18n,
        maybeShowAndroidStorageUpgrade,
        maybeShowPostInstallPrompt,
        updatePropagationNodeStatus,
    } = options;

    let _isPropagationSyncPolling;
    let _propagationSyncPollTimer;
    let _propagationSyncResultTimer;

    async function getAppInfo() {
        try {
            const response = await window.api.get(apiPath("/app/info"));
            const info = response.data.app_info;
            // A backend restart into a different build leaves cached shell
            // assets stale. Reload once rather than run a mixed-version UI.
            const signature = info ? `${info.version || ""}|${info.git_commit || ""}` : "";
            if (signature && bootVersionSignature.value == null) {
                bootVersionSignature.value = signature;
            } else if (signature && signature !== bootVersionSignature.value) {
                if (!sessionStorage.getItem("meshchatx.version_reload")) {
                    sessionStorage.setItem("meshchatx.version_reload", "1");
                    window.location.reload();
                    return;
                }
            }
            appInfo.value = info;

            // Gate features that need a newer backend - hide/disable UI
            // for capabilities absent from older backends.
            if (info) {
                useConfigStore().backendCapabilities = info.capabilities || {};
                useConfigStore().backendApiVersion = info.api_version ?? 1;
            }
            showDatabaseHealthIssuesToastIfNeeded(appInfo.value.database_health_issues, ToastUtils);

            // check URL params for modal triggers
            const urlParams = new URLSearchParams(window.location.search);
            if (urlParams.has("show-guide")) {
                tutorialModal.value.show();
                // remove param from URL
                urlParams.delete("show-guide");
                const newUrl = window.location.pathname + (urlParams.toString() ? `?${urlParams.toString()}` : "");
                window.history.replaceState({}, "", newUrl);
            } else if (urlParams.has("changelog")) {
                if (!tutorialModal.value?.visible) {
                    changelogModal.value.show();
                }
                // remove param from URL
                urlParams.delete("changelog");
                const newUrl = window.location.pathname + (urlParams.toString() ? `?${urlParams.toString()}` : "");
                window.history.replaceState({}, "", newUrl);
            } else if (!hasCheckedForModals.value) {
                // check if we should show tutorial or changelog (only on first load)
                hasCheckedForModals.value = true;
                if (appInfo.value && !appInfo.value.tutorial_seen) {
                    tutorialModal.value.show();
                } else if (maybeShowAndroidStorageUpgrade()) {
                    // upgrade prompt for existing internal-storage installs
                } else if (await maybeShowPostInstallPrompt()) {
                    // registry prompts for existing users (bump revision to re-show)
                } else if (
                    appInfo.value &&
                    !skipChangelogAfterTutorial.value &&
                    appInfo.value.changelog_seen_version !== "999.999.999" &&
                    appInfo.value.changelog_seen_version !== appInfo.value.version
                ) {
                    // never stack the changelog over a tutorial that is
                    // already on screen. It wins the next check instead
                    if (tutorialModal.value?.visible) {
                        return;
                    }
                    // show changelog if version changed and not silenced forever
                    changelogModal.value.show();
                } else if (maybeShowChannelPrompt()) {
                    // Testing/Beta one-time prompt after changelog
                }
            }
        } catch (e) {
            // do nothing if failed to load app info
            console.log(e);
        }
    }

    function maybeShowChannelPrompt() {
        if (!shouldShowChannelPrompt(appInfo.value)) {
            return false;
        }
        const modal = channelPromptModal.value;
        if (!modal || typeof modal.show !== "function") {
            return false;
        }
        return modal.show(appInfo.value) === true;
    }

    async function getConfig() {
        try {
            const response = await window.api.get(apiPath("/config"));
            const next = response.data?.config;
            if (next && typeof next === "object") {
                useConfigStore().mergeConfig(next);
                config.value = next;
                displayName.value = next.display_name;
            }
        } catch (e) {
            // do nothing if failed to load config
            console.log(e);
        }
    }

    function applyAnnouncedEvent(json) {
        const identityHash = typeof json?.identity_hash === "string" ? json.identity_hash : "";
        if (identityHash && config.value?.identity_hash && identityHash !== config.value.identity_hash) {
            return;
        }
        const raw = json?.last_announced_at;
        if (raw != null && raw !== "") {
            const ts = Number(raw);
            if (config.value && Number.isFinite(ts)) {
                useConfigStore().mergeConfig({
                    last_announced_at: ts,
                });
                config.value = {
                    ...config.value,
                    last_announced_at: ts,
                };
                return;
            }
        }
        getConfig();
    }

    async function sendAnnounce() {
        try {
            await window.api.post(apiPath("/announce"));
            ToastUtils.success(t("app.announce_sent"));
        } catch (e) {
            ToastUtils.error(t("app.failed_announce"));
            console.log(e);
        }
        await getConfig();
    }

    async function openLxmfQr() {
        if (!config.value?.lxmf_address_hash) return;
        try {
            const uri = getMyIdentityUri();
            const qrcode = await import("qrcode");
            const QRCode = qrcode.default ?? qrcode;
            lxmfQrDataUrl.value = await QRCode.toDataURL(uri, {
                margin: 1,
                scale: 6,
            });
            showLxmfQr.value = true;
        } catch {
            ToastUtils.error(t("common.error"));
        }
    }

    function getMyIdentityUri() {
        if (!config.value?.lxmf_address_hash) return null;
        const publicKey = config.value?.identity_public_key;
        // Bare hash when the pubkey is unknown: lxmf:// is not accepted
        // by every LXMF client, while the 32-hex form is.
        return publicKey ? `lxma://${config.value.lxmf_address_hash}:${publicKey}` : config.value.lxmf_address_hash;
    }

    async function copyIdentityUri() {
        const uri = getMyIdentityUri();
        if (!uri) return;
        await copyValue(uri, "Identity URI");
    }

    async function updateConfig(config, label = null) {
        try {
            if (window.api?.patch) {
                const next = await patchServerConfig(config, window.api);
                useConfigStore().mergeConfig(next);
                config.value = {
                    ...config.value,
                    ...next,
                };
            } else {
                const requestId = `cfg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
                const ok = await new Promise((resolve) => {
                    const timer = setTimeout(() => {
                        if (pendingConfigSet.current?.requestId === requestId) {
                            pendingConfigSet.current = null;
                        }
                        resolve(false);
                    }, 8000);
                    pendingConfigSet.current = {
                        requestId,
                        resolve: (value) => {
                            clearTimeout(timer);
                            resolve(value);
                        },
                    };
                    LiveTransport.sendQueued(
                        JSON.stringify({
                            type: "config.set",
                            config: config,
                            request_id: requestId,
                        })
                    );
                });
                if (!ok) {
                    throw new Error("config.set failed or timed out");
                }
                useConfigStore().mergeConfig(config);
                config.value = {
                    ...config.value,
                    ...config,
                };
            }
            if (label) {
                ToastUtils.success(
                    t("app.setting_auto_saved", {
                        label: t(`app.${label.toLowerCase().replace(/ /g, "_")}`),
                    })
                );
            }
        } catch (e) {
            console.error(e);
            if (label) {
                ToastUtils.error(t("common.save_failed"));
            }
        }
    }

    function onDisplayNameUpdate(value) {
        displayName.value = value;
        if (!String(value ?? "").trim()) {
            // An empty field is a step towards typing a new name. Saving
            // it would report a save that changed nothing.
            if (identitySaveTimer.value != null) {
                clearTimeout(identitySaveTimer.value);
                identitySaveTimer.value = null;
            }
            return;
        }
        scheduleIdentitySave();
    }

    function scheduleIdentitySave() {
        if (identitySaveTimer.value != null) {
            clearTimeout(identitySaveTimer.value);
        }
        identitySaveTimer.value = setTimeout(() => {
            identitySaveTimer.value = null;
            void saveIdentitySettings();
        }, IDENTITY_SAVE_DEBOUNCE_MS);
    }

    function flushIdentitySave() {
        if (identitySaveTimer.value != null) {
            clearTimeout(identitySaveTimer.value);
            identitySaveTimer.value = null;
        }
        if (!String(displayName.value ?? "").trim()) {
            // Leaving the field empty restores the saved name and says
            // so, instead of silently reverting after a claimed save.
            displayName.value = config.value?.display_name ?? "";
            ToastUtils.info(t("app.display_name_required"));
            return;
        }
        void saveIdentitySettings();
    }

    async function saveIdentitySettings() {
        const nextName = displayName.value;
        const currentName = config.value?.display_name ?? "";
        if (String(nextName) === String(currentName)) {
            return;
        }
        if (!String(nextName ?? "").trim()) {
            return;
        }
        await updateConfig(
            {
                display_name: nextName,
            },
            "display_name_placeholder"
        );
    }

    async function onAnnounceIntervalSecondsChange() {
        await updateConfig(
            {
                auto_announce_interval_seconds: config.value.auto_announce_interval_seconds,
            },
            "announce_interval"
        );
    }

    async function onAnnounceIntervalChange(seconds) {
        if (!config.value) {
            return;
        }
        config.value.auto_announce_interval_seconds = seconds;
        await onAnnounceIntervalSecondsChange();
    }

    async function toggleTheme() {
        if (!config.value) {
            return;
        }
        const nextTheme = isDarkTheme.value ? "light" : "dark";
        config.value.theme = nextTheme;
        await updateConfig(
            {
                theme: nextTheme,
            },
            "theme"
        );
    }

    async function applyLocale(langCode) {
        if (!langCode) {
            return;
        }
        const ok = await setLocale(i18n, langCode);
        if (!ok) {
            await setLocale(i18n, "en");
        }
    }

    async function onLanguageChange(langCode) {
        const code = normalizeUiLocaleCode(langCode);
        // Switch UI first so a slow or failed PATCH cannot leave the shell stuck on English.
        await applyLocale(code);
        await updateConfig(
            {
                language: code,
            },
            "language"
        );
    }

    async function composeNewMessage() {
        // go to messages route
        await router.push({
            name: "messages",
        });

        // emit global event handled by MessagesPage
        GlobalEmitter.emit(EMITTER_EVENTS.COMPOSE_NEW_MESSAGE);
    }

    function emitPropagationSyncState() {
        GlobalEmitter.emit(EMITTER_EVENTS.PROPAGATION_SYNC_STATE, {
            syncing: isSyncingPropagationNode.value,
            result: propagationSyncResult.value,
        });
    }

    function markPropagationSyncResult(result) {
        propagationSyncResult.value = result;
        if (_propagationSyncResultTimer != null) {
            clearTimeout(_propagationSyncResultTimer);
        }
        _propagationSyncResultTimer = setTimeout(() => {
            propagationSyncResult.value = null;
            _propagationSyncResultTimer = null;
            emitPropagationSyncState();
        }, 8000);
        emitPropagationSyncState();
    }

    async function syncPropagationNode() {
        const propagationSyncToastKey = "propagation-sync-status";
        // ask to stop syncing if already syncing
        if (isSyncingPropagationNode.value) {
            if (await DialogUtils.confirm(t("app.stop_sync_confirm"))) {
                await stopSyncingPropagationNode();
            }
            return;
        }
        userInitiatedPropagationSync.value = true;

        // request sync
        try {
            const preferredHash = config.value?.lxmf_preferred_propagation_node_destination_hash;
            if (preferredHash) {
                // Best-effort path priming. /sync also requests a path.
                // Do not abort sync if this POST fails (stale CSRF / brief offline
                // after a backgrounded web tab).
                try {
                    await postRequestPath(window.api, preferredHash);
                } catch {
                    // continue to sync
                }
            }
            await window.api.post(apiPath("/lxmf/propagation-node/sync"));
        } catch (e) {
            userInitiatedPropagationSync.value = false;
            markPropagationSyncResult("error");
            const errorMessage = e.response?.data?.message ?? e.response?.data?.error ?? t("app.sync_error_generic");
            if (e.response?.data?.code === "propagation_node_not_configured") {
                ToastUtils.show(errorMessage, "error", 8000, "propagation-node-not-configured", {
                    label: t("common.configure"),
                    handler: () =>
                        router.push({
                            name: "propagation-nodes",
                        }),
                });
            } else {
                ToastUtils.error(errorMessage);
            }
            return;
        }
        await updatePropagationNodeStatus();

        // Guard to prevent overlapping poll calls
        _isPropagationSyncPolling = false;
        const pollStartedAt = Date.now();
        const propagationSyncPollTimeoutMs = 120000;
        const poll = async () => {
            if (_isPropagationSyncPolling) return;
            _isPropagationSyncPolling = true;
            try {
                await updatePropagationNodeStatus();
                if (isSyncingPropagationNode.value) {
                    if (Date.now() - pollStartedAt > propagationSyncPollTimeoutMs) {
                        if (_propagationSyncPollTimer != null) {
                            clearInterval(_propagationSyncPollTimer);
                            _propagationSyncPollTimer = null;
                        }
                        await stopSyncingPropagationNode();
                        userInitiatedPropagationSync.value = false;
                        markPropagationSyncResult("error");
                        ToastUtils.error(
                            t("app.sync_error", {
                                status: propagationSyncStatusLabel("path_timeout"),
                            })
                        );
                        return;
                    }
                    ToastUtils.loading(propagationSyncLiveToastMessage(), 0, propagationSyncToastKey);
                    return;
                }
                if (_propagationSyncPollTimer != null) {
                    clearInterval(_propagationSyncPollTimer);
                    _propagationSyncPollTimer = null;
                }
                userInitiatedPropagationSync.value = false;
                ToastUtils.dismiss(propagationSyncToastKey);
                const status = propagationNodeStatus.value?.state;
                const messagesReceived = propagationNodeStatus.value?.messages_received ?? 0;
                const messagesStored = propagationNodeStatus.value?.messages_stored ?? 0;
                const deliveryConfirmations = propagationNodeStatus.value?.delivery_confirmations ?? 0;
                const messagesHidden = propagationNodeStatus.value?.messages_hidden ?? 0;
                if (status === "complete" || status === "idle") {
                    markPropagationSyncResult("success");
                    const base = t("app.sync_complete", {
                        count: messagesReceived,
                    });
                    const details = `${messagesStored} stored, ${deliveryConfirmations} confirmations, ${messagesHidden} hidden`;
                    ToastUtils.success(`${base} (${details})`);
                } else {
                    markPropagationSyncResult("error");
                    ToastUtils.error(
                        t("app.sync_error", {
                            status: propagationSyncStatusLabel(status),
                        })
                    );
                }
            } finally {
                _isPropagationSyncPolling = false;
            }
        };
        if (isSyncingPropagationNode.value) {
            ToastUtils.loading(propagationSyncLiveToastMessage(), 0, propagationSyncToastKey);
            emitPropagationSyncState();
            _propagationSyncPollTimer = setInterval(poll, 500);
        } else {
            userInitiatedPropagationSync.value = false;
        }
        await poll();
    }

    function propagationSyncStatusLabel(state) {
        if (state == null || state === "") {
            return t("app.propagation_sync_state.unknown");
        }
        const key = `app.propagation_sync_state.${state}`;
        const translated = t(key);
        return translated !== key ? translated : t("app.propagation_sync_state.unknown");
    }

    function propagationSyncLiveToastMessage() {
        const status = propagationNodeStatus.value?.state ?? "unknown";
        const progress = Math.round(propagationNodeStatus.value?.progress ?? 0);
        return t("app.propagation_sync_live", {
            status: propagationSyncStatusLabel(status),
            progress,
        });
    }

    async function stopSyncingPropagationNode() {
        const propagationSyncToastKey = "propagation-sync-status";
        try {
            await window.api.post(apiPath("/lxmf/propagation-node/stop-sync"));
        } catch {
            // do nothing on error
        }
        if (_propagationSyncPollTimer != null) {
            clearInterval(_propagationSyncPollTimer);
            _propagationSyncPollTimer = null;
        }
        // Clear the polling guard flag
        _isPropagationSyncPolling = false;
        userInitiatedPropagationSync.value = false;
        ToastUtils.dismiss(propagationSyncToastKey);
        await updatePropagationNodeStatus();
    }

    async function cancelInboundDeliveries() {
        const count = inboundDeliveryCount.value;
        if (count <= 0) {
            return;
        }
        if (
            !(await DialogUtils.confirm(
                t("app.cancel_inbound_confirm", {
                    count,
                })
            ))
        ) {
            return;
        }
        try {
            const response = await window.api.post(apiPath("/lxmf/propagation-node/cancel-inbound"), {});
            const cancelled = response?.data?.cancelled ?? 0;
            ToastUtils.success(
                t("app.cancel_inbound_done", {
                    count: cancelled,
                })
            );
            if (response?.data?.inbound_deliveries) {
                propagationNodeStatus.value = {
                    ...(propagationNodeStatus.value || {}),
                    inbound_delivery_count: response.data.inbound_delivery_count ?? 0,
                    inbound_deliveries: response.data.inbound_deliveries,
                };
            } else {
                await updatePropagationNodeStatus();
            }
        } catch (e) {
            ToastUtils.error(e.response?.data?.message ?? t("app.cancel_inbound_failed"));
        }
    }

    function teardownPropagationSyncPolling() {
        if (_propagationSyncPollTimer != null) {
            clearInterval(_propagationSyncPollTimer);
            _propagationSyncPollTimer = null;
        }
        _isPropagationSyncPolling = false;
    }

    return {
        getAppInfo,
        maybeShowChannelPrompt,
        getConfig,
        applyAnnouncedEvent,
        sendAnnounce,
        openLxmfQr,
        getMyIdentityUri,
        copyIdentityUri,
        updateConfig,
        onDisplayNameUpdate,
        scheduleIdentitySave,
        flushIdentitySave,
        saveIdentitySettings,
        onAnnounceIntervalSecondsChange,
        onAnnounceIntervalChange,
        toggleTheme,
        applyLocale,
        onLanguageChange,
        composeNewMessage,
        emitPropagationSyncState,
        markPropagationSyncResult,
        syncPropagationNode,
        propagationSyncStatusLabel,
        propagationSyncLiveToastMessage,
        stopSyncingPropagationNode,
        cancelInboundDeliveries,
        teardownPropagationSyncPolling,
    };
}
