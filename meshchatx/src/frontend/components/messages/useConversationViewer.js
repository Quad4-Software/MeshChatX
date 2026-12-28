// SPDX-License-Identifier: 0BSD AND MIT

import ToastUtils from "../../js/ToastUtils";
import { useImageModal } from "../../js/messages/useImageModal.js";
import { useAudioAttachment } from "../../js/messages/useAudioAttachment.js";
import { useMessageDrafts } from "../../js/messages/useMessageDrafts.js";
import { usePaperIngest } from "../../js/messages/usePaperIngest.js";
import MarkdownRenderer from "../../js/MarkdownRenderer";
import { nextTick } from "vue";
import { useConversationPageComputeds } from "./useConversationPageComputeds.js";
import { buildConversationComposableOptions } from "./conversationComposableOptions.js";
import { registerConversationLifecycle } from "./conversationLifecycle.js";
import { useConversationLateComputeds } from "./useConversationLateComputeds.js";
import {
    messageMarkdownFontSizePx,
    messageMarkdownSingleEmoji,
    parseCommandOrRequestText,
    registerConversationPeerWatches,
    registerConversationTailWatches,
    installConversationFlowWatch,
} from "./conversationPageWatches.js";
import { createConversationBubbleModel } from "./conversationBubbleModel.js";
import { finishConversationViewerSetup } from "./conversationViewerSetupFinish.js";
import { createConversationViewerState } from "./conversationViewerState.js";
import { useConversationChatComputeds } from "./conversationViewerChatComputeds.js";
import { installConversationViewerBridge } from "./conversationViewerBridgeInstall.js";
import { diffFreshInboundKeys } from "./messageListVirtual.js";
import { collectImageFilesFromDataTransfer } from "./conversationMessageHelpers.js";
import { lxmfContactResolvedIcon } from "./lxmf/contactDisplay.js";
import { normalizeLxmfMessage } from "./lxmf/normalize.js";

export function useConversationViewer(props, emit) {
    const state = createConversationViewerState();
    const conversationLive = {};
    const conversationBridge = {};
    const conversationSpiable = {
        call(name, fallback, ...args) {
            return fallback.apply(undefined, args);
        },
    };

    const __useImageModal = useImageModal({
        onOpened: () => state.imageModal.value?.focusOverlay?.(),
        onDownload: (chatItem) => conversationBridge.downloadMessageImage(chatItem),
        onCopyToClipboard: (chatItem) => conversationBridge.copyMessageImageToClipboard(chatItem),
    });
    const __useAudioAttachment = useAudioAttachment({
        t: state.t,
        isMeshChatXAndroid: () => conversationBridge.isMeshChatXAndroid(),
        androidNativeWavAttachmentAllowed: () => conversationBridge.androidNativeWavAttachmentAllowed(),
        isUnmounted: () => Boolean(conversationLive._unmounted),
    });
    const __useMessageDrafts = useMessageDrafts({
        getIdentityKey: () => conversationBridge._draftIdentityKey(),
        getNewMessageText: () => state.newMessageText.value ?? "",
        setDraftText: (text) => {
            state.newMessageText.value = text;
            nextTick(() => conversationBridge.adjustTextareaHeight());
        },
        onError: () => ToastUtils.warning(state.t("app.sync_error_generic")),
    });
    const __usePaperIngest = usePaperIngest({
        getIdentityKey: () => conversationBridge._draftIdentityKey(),
        t: state.t,
    });

    const plugins = {
        ...__useImageModal,
        ...__useAudioAttachment,
        ...__useMessageDrafts,
        ...__usePaperIngest,
        __useImageModal,
        __useAudioAttachment,
        __useMessageDrafts,
        __usePaperIngest,
    };

    const pageComputeds = useConversationPageComputeds({
        activeStickerPackId: state.activeStickerPackId,
        composerOverlayHeight: state.composerOverlayHeight,
        contacts: state.contacts,
        contactsSearch: state.contactsSearch,
        keyboardInsetPx: state.keyboardInsetPx,
        newMessageDeliveryMethod: state.newMessageDeliveryMethod,
        peerHeaderCompact: state.peerHeaderCompact,
        peerPathSnapshot: state.peerPathSnapshot,
        propagationSyncResult: state.propagationSyncResult,
        propagationSyncState: state.propagationSyncState,
        props,
        rawMessageData: state.rawMessageData,
        reactionPickerPos: state.reactionPickerPos,
        t: state.t,
        userStickers: state.userStickers,
        windowWidth: state.windowWidth,
    });
    Object.assign(state, pageComputeds);

    const lateComputeds = useConversationLateComputeds({
        pendingSendAsCommandOrRequest: state.pendingSendAsCommandOrRequest,
        props,
        newMessageText: state.newMessageText,
        newMessageImages: state.newMessageImages,
        newMessageAudio: plugins.newMessageAudio,
        newMessageFiles: state.newMessageFiles,
        newMessageTelemetry: state.newMessageTelemetry,
        isGeneratingPaperMessage: state.isGeneratingPaperMessage,
        chatItems: state.chatItems,
        translatorLanguages: state.translatorLanguages,
    });

    const chatComputeds = useConversationChatComputeds(state, conversationBridge, props);

    const conversationComposableOptions = buildConversationComposableOptions(conversationBridge, {
        _outboundJobsByPendingHash: state.slots._outboundJobsByPendingHash,
        _unmounted: state.slots._unmounted,
        autoScrollOnNewMessage: state.autoScrollOnNewMessage,
        chatItems: state.chatItems,
        contacts: state.contacts,
        emit,
        isDownloadingAudio: state.isDownloadingAudio,
        lxmfMessageAudioAttachmentCache: state.lxmfMessageAudioAttachmentCache,
        messageContextMenu: state.messageContextMenu,
        messageInput: state.messageInput,
        messagesScroll: state.messagesScroll,
        messagesViewportReady: state.messagesViewportReady,
        now: state.now,
        peerPathLoading: state.peerPathLoading,
        peerPathSnapshot: state.peerPathSnapshot,
        peerPathWarming: state.peerPathWarming,
        props,
        replyingTo: state.replyingTo,
        selectedPeerChatItems: chatComputeds.selectedPeerChatItems,
        selectedPeerLxmfStampInfo: state.selectedPeerLxmfStampInfo,
        selectedPeerSignalMetrics: state.selectedPeerSignalMetrics,
        sendStatusUiMs: state.sendStatusUiMs,
        t: state.t,
        _outboundQueue: state.slots._outboundQueue,
        hasTranslator: state.hasTranslator,
        initialLoadActive: state.initialLoadActive,
        isStrangerPeer: state.isStrangerPeer,
        isTranslatingMessage: state.isTranslatingMessage,
        lastDraftIdentityKey: plugins.lastDraftIdentityKey,
        messageBubbleTranslation: state.messageBubbleTranslation,
        newMessageFiles: state.newMessageFiles,
        newMessageImageUrls: state.newMessageImageUrls,
        newMessageImages: state.newMessageImages,
        newMessageTelemetry: state.newMessageTelemetry,
        newMessageText: state.newMessageText,
        resolveRouter: state.resolveRouter,
        saveDraft: plugins.saveDraft,
    });

    installConversationViewerBridge({
        state,
        conversationLive,
        conversationBridge,
        conversationComposableOptions,
        conversationSpiable,
        chatComputeds,
        lateComputeds,
        pageComputeds,
        plugins,
        parseCommandOrRequestText,
    });

    state.slots.sendStatusUiMs = Date.now();
    state.sendStatusUiMs.value = Date.now();
    plugins.lastDraftIdentityKey.value = conversationBridge._draftIdentityKey();

    registerConversationPeerWatches({
        props,
        getParsedItems: conversationBridge.getParsedItems,
        shouldHideAutoImageCaption: conversationBridge.shouldHideAutoImageCaption,
        messageBubbleTranslation: state.messageBubbleTranslation,
        cancelAutoLoadAudioAttachments: conversationBridge.cancelAutoLoadAudioAttachments,
        saveDraft: plugins.saveDraft,
        lastDraftIdentityKey: plugins.lastDraftIdentityKey,
        _draftIdentityKey: conversationBridge._draftIdentityKey,
        teardownPeerHeaderResizeObserver: conversationBridge.teardownPeerHeaderResizeObserver,
        disconnectOpenConversationScrollObserver: conversationBridge.disconnectOpenConversationScrollObserver,
        scrollBottomGen: state.scrollBottomGen,
        lxmfMessagesRequestSequence: state.lxmfMessagesRequestSequence,
        lxmfMessagesResyncSequence: state.lxmfMessagesResyncSequence,
        initialLoadSequence: state.initialLoadSequence,
        conversationLive,
        clearAudioAttachmentCache: conversationBridge.clearAudioAttachmentCache,
        autoScrollOnNewMessage: state.autoScrollOnNewMessage,
        messagesViewportReady: state.messagesViewportReady,
        peerHeaderCompact: state.peerHeaderCompact,
        checkIfSelectedPeerBlocked: conversationBridge.checkIfSelectedPeerBlocked,
        strangerBannerDismissed: state.strangerBannerDismissed,
        checkIfStrangerPeer: conversationBridge.checkIfStrangerPeer,
        prevScrollWantedLoadPrevious: state.prevScrollWantedLoadPrevious,
        initialLoad: conversationBridge.initialLoad,
        resetStaleConversationScrollSurface: conversationBridge.resetStaleConversationScrollSurface,
        bindComposerOverlayObserver: conversationBridge.bindComposerOverlayObserver,
        loadDraft: plugins.loadDraft,
        setupPeerHeaderResizeObserver: conversationBridge.setupPeerHeaderResizeObserver,
        useVirtualMessageList: chatComputeds.useVirtualMessageList,
        initialLoadActive: state.initialLoadActive,
    });
    const { onSelectedPeerChatDisplayGroupsOldestFirstAugmentedWatch } = installConversationFlowWatch({
        conversationBridge,
        props,
        _freshInboundFlowTimers: state.slots._freshInboundFlowTimers,
        freshInboundFlowKeys: state.freshInboundFlowKeys,
        clearFreshInboundFlowTimers: conversationBridge.clearFreshInboundFlowTimers,
        diffFreshInboundKeys,
        selectedPeerChatDisplayGroupsOldestFirstAugmented:
            chatComputeds.selectedPeerChatDisplayGroupsOldestFirstAugmented,
    });
    registerConversationTailWatches({
        showTelemetryInChat: state.showTelemetryInChat,
        _invalidateDisplayGroupsCache: conversationBridge._invalidateDisplayGroupsCache,
        newMessageText: state.newMessageText,
        adjustTextareaHeight: conversationBridge.adjustTextareaHeight,
        props,
        checkTranslator: conversationBridge.checkTranslator,
        blockedDestinations: pageComputeds.blockedDestinations,
        checkIfSelectedPeerBlocked: conversationBridge.checkIfSelectedPeerBlocked,
        selectedPeerChatItems: chatComputeds.selectedPeerChatItems,
        _displayGroupsCacheSignature: conversationBridge._displayGroupsCacheSignature,
        displayGroupsNewestFirst: state.displayGroupsNewestFirst,
        displayGroupsCacheSignature: state.displayGroupsCacheSignature,
        _buildDisplayGroupsNewestFirst: conversationBridge._buildDisplayGroupsNewestFirst,
        displayGroupsCachePeerItemCount: state.displayGroupsCachePeerItemCount,
        processAudioForSelectedPeerChatItems: conversationBridge.processAudioForSelectedPeerChatItems,
        _scheduleOutboundSendStatusTick: conversationBridge._scheduleOutboundSendStatusTick,
    });

    void collectImageFilesFromDataTransfer;
    void lxmfContactResolvedIcon;
    void normalizeLxmfMessage;

    registerConversationLifecycle({
        conversationSpiable,
        ownerInstance: state.ownerInstance,
        updateTimer: state.updateTimer,
        now: state.now,
        onAnnounceEvent: conversationBridge.onAnnounceEvent,
        onLxmfDeliveryEvent: conversationBridge.onLxmfDeliveryEvent,
        onLxmfMessageCreatedEvent: conversationBridge.onLxmfMessageCreatedEvent,
        onLxmfMessageStateUpdatedEvent: conversationBridge.onLxmfMessageStateUpdatedEvent,
        onLxmfMessageDeletedEvent: conversationBridge.onLxmfMessageDeletedEvent,
        onGeneratePaperUriResultEvent: conversationBridge.onGeneratePaperUriResultEvent,
        onLxmIngestUriResultEvent: plugins.onLxmIngestUriResultEvent,
        onComposeNewMessageEvent: conversationBridge.onComposeNewMessageEvent,
        onContactUpdatedForBanner: conversationBridge.onContactUpdatedForBanner,
        onIdentitySwitched: conversationBridge.onIdentitySwitched,
        onWebsocketReconnected: conversationBridge.onWebsocketReconnected,
        onPropagationSyncState: conversationBridge.onPropagationSyncState,
        reloadIngestedPaperMessageHashes: plugins.reloadIngestedPaperMessageHashes,
        conversationLive,
        composerOverlayHeight: state.composerOverlayHeight,
        bindComposerOverlayObserver: conversationBridge.bindComposerOverlayObserver,
        checkTranslator: conversationBridge.checkTranslator,
        fetchContacts: conversationBridge.fetchContacts,
        propagationStatusInterval: state.propagationStatusInterval,
        _scheduleOutboundSendStatusTick: conversationBridge._scheduleOutboundSendStatusTick,
        sendStatusTickInterval: state.sendStatusTickInterval,
        loadUserStickers: conversationBridge.loadUserStickers,
        windowWidth: state.windowWidth,
        updateKeyboardInset: conversationBridge.updateKeyboardInset,
        scrollBottomGen: state.scrollBottomGen,
        paperGenerateTimeout: state.paperGenerateTimeout,
        clearFreshInboundFlowTimers: conversationBridge.clearFreshInboundFlowTimers,
        _cleanupReactionPickerDrag: conversationBridge._cleanupReactionPickerDrag,
        closeReactionPicker: conversationBridge.closeReactionPicker,
        teardownPeerHeaderResizeObserver: conversationBridge.teardownPeerHeaderResizeObserver,
        props,
        saveDraft: plugins.saveDraft,
        lastDraftIdentityKey: plugins.lastDraftIdentityKey,
        _draftIdentityKey: conversationBridge._draftIdentityKey,
        disconnectOpenConversationScrollObserver: conversationBridge.disconnectOpenConversationScrollObserver,
        cancelAutoLoadAudioAttachments: conversationBridge.cancelAutoLoadAudioAttachments,
        clearAudioAttachmentCache: conversationBridge.clearAudioAttachmentCache,
        revokeNewMessageAudioPreview: plugins.revokeNewMessageAudioPreview,
        stopRecordingAudioAttachment: plugins.stopRecordingAudioAttachment,
    });

    const { setBubbleMessageShowOriginal, bubbleViewModel } = createConversationBubbleModel({
        messageBubbleTranslation: state.messageBubbleTranslation,
        messageMarkdownSingleEmoji,
        isMessageBodyTooLargeForDisplay: conversationBridge.isMessageBodyTooLargeForDisplay,
        MarkdownRenderer,
    });
    Object.defineProperty(conversationBridge, "_freshInboundFlowTimers", {
        enumerable: true,
        get() {
            return state.slots._freshInboundFlowTimers;
        },
    });
    Object.defineProperty(conversationBridge, "$refs", {
        enumerable: true,
        get() {
            return state.instance?.proxy?.$refs;
        },
    });

    return finishConversationViewerSetup({
        ...state,
        ...pageComputeds,
        ...lateComputeds,
        ...chatComputeds,
        ...plugins,
        props,
        conversationBridge,
        conversationLive,
        conversationComposableOptions,
        conversationSpiable,
        messageMarkdownFontSizePx,
        messageMarkdownSingleEmoji,
        parseCommandOrRequestText,
        onSelectedPeerChatDisplayGroupsOldestFirstAugmentedWatch,
        setBubbleMessageShowOriginal,
        bubbleViewModel,
        onWindowResize: state.slots.onWindowResize,
        _outboundQueue: state.slots._outboundQueue,
        _outboundJobsByPendingHash: state.slots._outboundJobsByPendingHash,
        _retryingPendingHashes: state.slots._retryingPendingHashes,
        _freshInboundFlowTimers: state.slots._freshInboundFlowTimers,
        close: conversationBridge.close,
        closeReactionPicker: conversationBridge.closeReactionPicker,
        lxmfContactResolvedIcon: conversationBridge.lxmfContactResolvedIcon,
        lxmfDeliveryDestinationHexFromContact: conversationBridge.lxmfDeliveryDestinationHexFromContact,
        downloadMessageImage: conversationBridge.downloadMessageImage,
        copyMessageImageToClipboard: conversationBridge.copyMessageImageToClipboard,
    });
}
