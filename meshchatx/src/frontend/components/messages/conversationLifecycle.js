// SPDX-License-Identifier: 0BSD

import { getCurrentInstance, onBeforeUnmount, onMounted } from "vue";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import GlobalEmitter from "../../js/GlobalEmitter";
import { documentIsHidden } from "../../js/idlePower.js";
import { EMITTER_EVENTS, WS_EVENTS } from "../../js/constants";

/**
 * Resolve a ConversationViewer handler from the proxy, setupState, defineExpose,
 * or the composable fallback. A non-function on setupState falls through.
 * setupState is checked before defineExpose so a test spy on the live binding wins.
 */
export function callConversationSpiable(ownerInstance, exposedSetupState, name, fallback, ...args) {
    const vm = ownerInstance?.proxy;
    if (vm && typeof vm[name] === "function") {
        return vm[name](...args);
    }
    const fromState = exposedSetupState?.[name];
    if (typeof fromState === "function") {
        return fromState.apply(exposedSetupState, args);
    }
    const exposed = ownerInstance?.exposed;
    if (exposed && typeof exposed[name] === "function") {
        return exposed[name](...args);
    }
    if (typeof fallback === "function") {
        return fallback(...args);
    }
    return undefined;
}

export function registerConversationLifecycle(options) {
    let exposedSetupState = null;
    let _onWindowResize;
    let _onSendStatusVisibility;

    const {
        ownerInstance,
        updateTimer,
        now,
        onAnnounceEvent,
        onLxmfDeliveryEvent,
        onLxmfMessageCreatedEvent,
        onLxmfMessageStateUpdatedEvent,
        onLxmfMessageDeletedEvent,
        onGeneratePaperUriResultEvent,
        onLxmIngestUriResultEvent,
        onComposeNewMessageEvent,
        onContactUpdatedForBanner,
        onIdentitySwitched,
        onWebsocketReconnected,
        onPropagationSyncState,
        reloadIngestedPaperMessageHashes,
        conversationLive,
        composerOverlayHeight,
        bindComposerOverlayObserver,
        checkTranslator,
        fetchContacts,
        propagationStatusInterval,
        _scheduleOutboundSendStatusTick,
        sendStatusTickInterval,
        loadUserStickers,
        windowWidth,
        updateKeyboardInset,
        scrollBottomGen,
        paperGenerateTimeout,
        clearFreshInboundFlowTimers,
        _cleanupReactionPickerDrag,
        closeReactionPicker,
        teardownPeerHeaderResizeObserver,
        props,
        saveDraft,
        lastDraftIdentityKey,
        _draftIdentityKey,
        disconnectOpenConversationScrollObserver,
        cancelAutoLoadAudioAttachments,
        clearAudioAttachmentCache,
        revokeNewMessageAudioPreview,
        stopRecordingAudioAttachment,
        conversationSpiable,
    } = options;

    function callSpiable(name, fallback, ...args) {
        return callConversationSpiable(ownerInstance, exposedSetupState, name, fallback, ...args);
    }
    conversationSpiable.call = callSpiable;

    onMounted(() => {
        exposedSetupState = ownerInstance?.setupState ?? getCurrentInstance()?.setupState ?? null;
        updateTimer.value = setInterval(() => {
            now.value = Date.now();
        }, 30000); // Update every 30 seconds

        // listen for websocket events
        onWsEvent(WS_EVENTS.ANNOUNCE, onAnnounceEvent);
        onWsEvent(WS_EVENTS.LXMF_DELIVERY, onLxmfDeliveryEvent);
        onWsEvent(WS_EVENTS.LXMF_MESSAGE_CREATED, onLxmfMessageCreatedEvent);
        onWsEvent(WS_EVENTS.LXMF_MESSAGE_STATE_UPDATED, onLxmfMessageStateUpdatedEvent);
        onWsEvent(WS_EVENTS.LXMF_MESSAGE_DELETED, onLxmfMessageDeletedEvent);
        onWsEvent(WS_EVENTS.LXM_GENERATE_PAPER_URI_RESULT, onGeneratePaperUriResultEvent);
        onWsEvent(WS_EVENTS.LXM_INGEST_URI_RESULT, onLxmIngestUriResultEvent);

        // listen for compose new message event
        GlobalEmitter.on(EMITTER_EVENTS.COMPOSE_NEW_MESSAGE, onComposeNewMessageEvent);

        // listen for contact updates to refresh stranger banner
        GlobalEmitter.on(EMITTER_EVENTS.CONTACT_UPDATED, onContactUpdatedForBanner);

        GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);

        GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);

        GlobalEmitter.on(EMITTER_EVENTS.PROPAGATION_SYNC_STATE, onPropagationSyncState);

        reloadIngestedPaperMessageHashes();

        // Track the floating composer height so the message list keeps enough
        // bottom padding for it.
        if (typeof ResizeObserver !== "undefined") {
            conversationLive._composerOverlayObserver = new ResizeObserver((entries) => {
                const el = entries[0] && entries[0].target;
                if (el) {
                    composerOverlayHeight.value = el.offsetHeight;
                }
            });
            bindComposerOverlayObserver();
        }

        // check translator
        checkTranslator();

        // fetch contacts for suggestions
        fetchContacts();

        // Propagation sync chrome lives in App, and this page only triggers it.
        propagationStatusInterval.value = null;

        _scheduleOutboundSendStatusTick();
        _onSendStatusVisibility = () => {
            if (documentIsHidden()) {
                if (sendStatusTickInterval.value) {
                    clearInterval(sendStatusTickInterval.value);
                    sendStatusTickInterval.value = null;
                }
                return;
            }
            _scheduleOutboundSendStatusTick();
        };
        if (typeof document !== "undefined") {
            document.addEventListener("visibilitychange", _onSendStatusVisibility);
        }
        loadUserStickers();

        _onWindowResize = () => {
            windowWidth.value = window.innerWidth;
            updateKeyboardInset();
        };
        window.addEventListener("resize", _onWindowResize);
        conversationLive._visualViewport = typeof window !== "undefined" ? window.visualViewport : null;
        if (conversationLive._visualViewport) {
            conversationLive._visualViewport.addEventListener("resize", _onWindowResize);
            conversationLive._visualViewport.addEventListener("scroll", _onWindowResize);
        }
        updateKeyboardInset();
    });

    onBeforeUnmount(() => {
        scrollBottomGen.value += 1;
        if (conversationLive._composerOverlayObserver) {
            conversationLive._composerOverlayObserver.disconnect();
            conversationLive._composerOverlayObserver = null;
        }
        clearTimeout(paperGenerateTimeout.value);
        clearFreshInboundFlowTimers();
        _cleanupReactionPickerDrag();
        closeReactionPicker();
        teardownPeerHeaderResizeObserver();
        if (props.selectedPeer) {
            saveDraft(props.selectedPeer.destination_hash, lastDraftIdentityKey.value || _draftIdentityKey());
        }
        if (_onWindowResize) {
            window.removeEventListener("resize", _onWindowResize);
            if (conversationLive._visualViewport) {
                conversationLive._visualViewport.removeEventListener("resize", _onWindowResize);
                conversationLive._visualViewport.removeEventListener("scroll", _onWindowResize);
                conversationLive._visualViewport = null;
            }
            _onWindowResize = null;
        }
        if (updateTimer.value) {
            clearInterval(updateTimer.value);
        }
        if (_onSendStatusVisibility && typeof document !== "undefined") {
            document.removeEventListener("visibilitychange", _onSendStatusVisibility);
            _onSendStatusVisibility = null;
        }
        if (sendStatusTickInterval.value) {
            clearInterval(sendStatusTickInterval.value);
            sendStatusTickInterval.value = null;
        }
        // stop listening for websocket events
        offWsEvent(WS_EVENTS.ANNOUNCE, onAnnounceEvent);
        offWsEvent(WS_EVENTS.LXMF_DELIVERY, onLxmfDeliveryEvent);
        offWsEvent(WS_EVENTS.LXMF_MESSAGE_CREATED, onLxmfMessageCreatedEvent);
        offWsEvent(WS_EVENTS.LXMF_MESSAGE_STATE_UPDATED, onLxmfMessageStateUpdatedEvent);
        offWsEvent(WS_EVENTS.LXMF_MESSAGE_DELETED, onLxmfMessageDeletedEvent);
        offWsEvent(WS_EVENTS.LXM_GENERATE_PAPER_URI_RESULT, onGeneratePaperUriResultEvent);
        offWsEvent(WS_EVENTS.LXM_INGEST_URI_RESULT, onLxmIngestUriResultEvent);
        GlobalEmitter.off(EMITTER_EVENTS.COMPOSE_NEW_MESSAGE, onComposeNewMessageEvent);
        GlobalEmitter.off(EMITTER_EVENTS.CONTACT_UPDATED, onContactUpdatedForBanner);
        GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
        GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
        GlobalEmitter.off(EMITTER_EVENTS.PROPAGATION_SYNC_STATE, onPropagationSyncState);
        if (propagationStatusInterval.value) {
            clearInterval(propagationStatusInterval.value);
        }
        disconnectOpenConversationScrollObserver();
        cancelAutoLoadAudioAttachments();
        conversationLive._markReadTarget = null;
        conversationLive._unmounted = true;
        conversationLive._audioEpoch = (conversationLive._audioEpoch || 0) + 1;
        clearTimeout(conversationLive._composeBlurTimeout);
        conversationLive._composeBlurTimeout = null;
        clearTimeout(conversationLive._deliveryMetricsTimer);
        conversationLive._deliveryMetricsTimer = null;
        callSpiable("clearAudioAttachmentCache", clearAudioAttachmentCache);
        revokeNewMessageAudioPreview();
        if (conversationLive._outboundJobsByPendingHash) {
            conversationLive._outboundJobsByPendingHash.clear();
        }
        conversationLive._outboundQueue?.clear();
        // Stop the recorder and release the mic. The resulting preview URL is
        // revoked once the stop settles, even when the stop itself fails.
        void Promise.resolve(stopRecordingAudioAttachment())
            .catch((e) => console.error(e))
            .finally(() => revokeNewMessageAudioPreview());
    });
}
