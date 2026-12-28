// SPDX-License-Identifier: 0BSD

import { getCurrentInstance, onBeforeMount, onBeforeUnmount, onMounted, watch } from "vue";
import { onBeforeRouteLeave } from "vue-router";
import { useConfigStore } from "../../js/stores/configStore";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import { apiPath, EMITTER_EVENTS, WS_EVENTS } from "../../js/constants";
import GlobalEmitter from "../../js/GlobalEmitter";
import ToastUtils from "../../js/ToastUtils";
import {
    loadRelayPrefs as loadRelayPrefsFromStore,
    saveRelayPrefs,
    setRelayPrefsErrorHandler,
} from "../../js/relay/relayPrefsStore.js";
import { relayChatInternal, setRelayChatExposedSetupState } from "./relayChatExposedBridge.js";

export function bindRelayChatPageLifecycle(ctx) {
    const {
        t,
        relayChatPageSelf,
        onRrcChange,
        onRrcMessage,
        onRrcServerChange,
        onAnnounceEvent,
        onIdentitySwitched,
        onWebsocketReconnected,
        smMq,
        smUp,
        onSmMqChange,
        hostUptimeAnchorMs,
        hostUptimeTimer,
        view,
        serverHubs,
        hostUptimeTick,
        composerOverlayHeight,
        bindComposerOverlayObserver,
        fetchHubs,
        restoreRelayLayout,
        applyPopoutRoute,
        applyRouteQuery,
        fetchServers,
        isPopoutMode,
        fetchDiscovered,
        loadTranslationPacks,
        loadRelayPrefs,
        relayPrefsLoadedKey,
        identityScope,
        unwatchRelayIdentity,
        purgeIgnoredMessages,
        refreshHighlightFlags,
        _invalidateMessageTimelineCache,
        saveCurrentRoomDraft,
        persistRelayLayout,
        discoverySearchTimer,
    } = ctx;

    onBeforeMount(() => {
        ctx.exposedSetupState = getCurrentInstance()?.setupState ?? null;
        setRelayChatExposedSetupState(relayChatPageSelf);
        // Holds layout writes until restoreRelayLayout has read the saved
        // layout. Without this, mount time auto-selection persists an empty
        // layout over the saved one before the restore reads it.
        ctx.setSuppressRelayLayoutPersist(true);
        relayChatInternal._suppressRelayLayoutPersist = true;
        setRelayPrefsErrorHandler(() => ToastUtils.warning(t("app.sync_error_generic")));
    });

    onMounted(() => {
        ctx.exposedSetupState = getCurrentInstance()?.setupState ?? null;
        setRelayChatExposedSetupState(relayChatPageSelf);
        const exposedSetupState = ctx.exposedSetupState;

        onWsEvent(WS_EVENTS.RRC_CHANGE, onRrcChange);
        onWsEvent(WS_EVENTS.RRC_MESSAGE, onRrcMessage);
        onWsEvent(WS_EVENTS.RRC_SERVER_CHANGE, onRrcServerChange);
        onWsEvent(WS_EVENTS.ANNOUNCE, onAnnounceEvent);
        GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
        GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
        smMq.value = window.matchMedia("(min-width: 640px)");
        smUp.value = smMq.value.matches;
        smMq.value.addEventListener("change", onSmMqChange);
        hostUptimeAnchorMs.value = Date.now();
        hostUptimeTimer.value = window.setInterval(() => {
            if (view.value === "host" && serverHubs.value.some((h) => h.running)) {
                hostUptimeTick.value += 1;
            }
        }, 1000);
        if (typeof ResizeObserver !== "undefined") {
            relayChatInternal._composerOverlayObserver = new ResizeObserver((entries) => {
                const el = entries[0] && entries[0].target;
                if (el) {
                    composerOverlayHeight.value = el.offsetHeight;
                }
            });
            (exposedSetupState?.bindComposerOverlayObserver ?? bindComposerOverlayObserver)();
        }
        fetchHubs()
            .then(() => {
                try {
                    restoreRelayLayout();
                } finally {
                    applyPopoutRoute();
                    applyRouteQuery();
                }
            })
            .catch(() => {})
            .finally(() => {
                ctx.setSuppressRelayLayoutPersist(false);
                relayChatInternal._suppressRelayLayoutPersist = false;
            });
        (exposedSetupState?.fetchServers ?? fetchServers)();
        if (!isPopoutMode.value) {
            (exposedSetupState?.fetchDiscovered ?? fetchDiscovered)();
        }
        (exposedSetupState?.loadTranslationPacks ?? loadTranslationPacks)();
        (exposedSetupState?.loadRelayPrefs ?? loadRelayPrefs)();
        // Config (and its identity_hash) arrives after mount on slow loads.
        // Prefs loaded under the "_" fallback bucket must be re-read under the
        // real identity once it is known, or saved toggles never apply.
        unwatchRelayIdentity.value = watch(
            () => useConfigStore().config?.identity_hash || "",
            (hash) => {
                // Only re-scope when the initial load fell back to "_". A
                // mid-session hash change while scoped to a real identity is
                // handled by onIdentitySwitched. Re-beginning here would let a
                // deferred write jump buckets.
                if (!hash || relayPrefsLoadedKey.value !== "_") {
                    return;
                }
                // Prefs toggled before the identity was known live under "_".
                // Carry them into the real bucket only when it has none yet,
                // so an existing identity's prefs are never overwritten.
                const fallback = loadRelayPrefsFromStore("_");
                const real = loadRelayPrefsFromStore(hash);
                const realEmpty =
                    real.ignored.length === 0 &&
                    real.highlightWords.length === 0 &&
                    !real.hideJoinPart &&
                    real.showDuplicateCount !== false;
                const fallbackHasPrefs =
                    fallback.ignored.length > 0 ||
                    fallback.highlightWords.length > 0 ||
                    fallback.hideJoinPart ||
                    fallback.showDuplicateCount === false;
                identityScope?.beginIdentity?.(hash);
                if (realEmpty && fallbackHasPrefs) {
                    saveRelayPrefs(hash, fallback);
                }
                (exposedSetupState?.loadRelayPrefs ?? loadRelayPrefs)();
                // The real bucket can differ from what "_" loaded: purge
                // newly ignored peers and re-filter presence in any open room.
                (exposedSetupState?.purgeIgnoredMessages ?? purgeIgnoredMessages)();
                (exposedSetupState?.refreshHighlightFlags ?? refreshHighlightFlags)();
                (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
            }
        );
    });

    onBeforeUnmount(() => {
        const exposedSetupState = ctx.exposedSetupState;
        (exposedSetupState?.saveCurrentRoomDraft ?? saveCurrentRoomDraft)();
        if (relayChatInternal._composerOverlayObserver) {
            relayChatInternal._composerOverlayObserver.disconnect();
            relayChatInternal._composerOverlayObserver = null;
        }
        offWsEvent(WS_EVENTS.RRC_CHANGE, onRrcChange);
        offWsEvent(WS_EVENTS.RRC_MESSAGE, onRrcMessage);
        offWsEvent(WS_EVENTS.RRC_SERVER_CHANGE, onRrcServerChange);
        offWsEvent(WS_EVENTS.ANNOUNCE, onAnnounceEvent);
        GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
        GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
        if (discoverySearchTimer.value) {
            clearTimeout(discoverySearchTimer.value);
        }
        if (relayChatInternal._hubRefreshTimer) {
            clearTimeout(relayChatInternal._hubRefreshTimer);
            relayChatInternal._hubRefreshTimer = null;
        }
        if (relayChatInternal._readMarkTimers) {
            for (const timer of relayChatInternal._readMarkTimers.values()) {
                clearTimeout(timer);
            }
            relayChatInternal._readMarkTimers.clear();
        }
        if (hostUptimeTimer.value) {
            clearInterval(hostUptimeTimer.value);
            hostUptimeTimer.value = null;
        }
        if (smMq.value) {
            smMq.value.removeEventListener("change", onSmMqChange);
        }
        if (unwatchRelayIdentity.value) {
            unwatchRelayIdentity.value();
            unwatchRelayIdentity.value = null;
        }
        // Leaving the page must stop treating the last room as "viewed" so new
        // mentions while away can bump unread again.
        window.api.post(apiPath("/rrc/active/clear")).catch(() => {});
    });
    onBeforeRouteLeave((to, from, next) => {
        const exposedSetupState = ctx.exposedSetupState;
        (exposedSetupState?.saveCurrentRoomDraft ?? saveCurrentRoomDraft)();
        (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
        next();
    });
}
