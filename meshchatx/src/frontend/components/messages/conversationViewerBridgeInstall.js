// SPDX-License-Identifier: 0BSD AND MIT

import { useConversationActionsTail } from "./useConversationActionsTail.js";
import { useConversationActions } from "./useConversationActions.js";
import { useConversationCompose } from "./useConversationCompose.js";
import { useConversationScroll } from "./useConversationScroll.js";
import { useConversationTranslate } from "./useConversationTranslate.js";

const SCROLL_SETTLE_MAX_PASSES = 24;
const OPEN_CONVERSATION_SCROLL_FOLLOW_MS = 4000;
const LXMF_DIRECT_DELIVERY_TRANSFER_LIMIT_BYTES = 10 * 1000 * 1000;
const SEND_OVERSIZED_CONFIRM_BYTES = 1000 * 900;
const MAX_CHAT_ITEMS = 2000;
let translationServiceModulePromise = null;

export function installConversationViewerBridge(ctx) {
    const {
        state,
        conversationLive,
        conversationBridge,
        conversationComposableOptions,
        conversationSpiable,
        chatComputeds,
        lateComputeds,
        pageComputeds,
        plugins,
    } = ctx;

    Object.assign(
        conversationBridge,
        useConversationTranslate({
            conversationLive,
            ...conversationComposableOptions,
            bubbleTranslateBarIgnoreOutsideUntil: state.bubbleTranslateBarIgnoreOutsideUntil,
            isTranslateTargetModalWorking: state.isTranslateTargetModalWorking,
            peerTranslateAuto: state.peerTranslateAuto,
            translateTargetBarOpen: state.translateTargetBarOpen,
            translateTargetModalContext: state.translateTargetModalContext,
            translateTargetModalValue: state.translateTargetModalValue,
            translateTargetSelectOptions: lateComputeds.translateTargetSelectOptions,
            translatorLanguages: state.translatorLanguages,
        })
    );

    Object.assign(
        conversationBridge,
        useConversationScroll({
            conversationLive,
            ...conversationComposableOptions,
            MAX_CHAT_ITEMS,
            _chatHeadTrimQueued: state.slots._chatHeadTrimQueued,
            _paintedFirstPageFromCache: state.slots._paintedFirstPageFromCache,
            blockedDestinations: pageComputeds.blockedDestinations,
            callSpiable: (...args) => conversationSpiable.call(...args),
            canGeneratePaperMessage: lateComputeds.canGeneratePaperMessage,
            chatWindowTailTrimmed: state.chatWindowTailTrimmed,
            composeAddress: state.composeAddress,
            composeInput: state.composeInput,
            composeSuggestions: chatComputeds.composeSuggestions,
            displayGroupsCachePeerItemCount: state.displayGroupsCachePeerItemCount,
            displayGroupsCacheSignature: state.displayGroupsCacheSignature,
            displayGroupsNewestFirst: state.displayGroupsNewestFirst,
            generatedPaperMessageUri: state.generatedPaperMessageUri,
            hasMorePrevious: state.hasMorePrevious,
            isComposeInputFocused: state.isComposeInputFocused,
            isGeneratingPaperMessage: state.isGeneratingPaperMessage,
            isLoadingPrevious: state.isLoadingPrevious,
            isPaperMessageResultModalOpen: state.isPaperMessageResultModalOpen,
            isSelectedPeerBlocked: state.isSelectedPeerBlocked,
            loadDraft: plugins.loadDraft,
            loadPreviousInFlight: state.loadPreviousInFlight,
            lxmfMessagesRequestSequence: state.lxmfMessagesRequestSequence,
            lxmfMessagesResyncSequence: state.lxmfMessagesResyncSequence,
            initialLoadSequence: state.initialLoadSequence,
            oldestMessageCursor: lateComputeds.oldestMessageCursor,
            oldestMessageId: lateComputeds.oldestMessageId,
            paperGenerateTimeout: state.paperGenerateTimeout,
            pendingPaperIngestMessageHash: plugins.pendingPaperIngestMessageHash,
            pendingPaperIngests: plugins.pendingPaperIngests,
            prevScrollWantedLoadPrevious: state.prevScrollWantedLoadPrevious,
            reloadIngestedPaperMessageHashes: plugins.reloadIngestedPaperMessageHashes,
            selectedComposeSuggestionIndex: state.selectedComposeSuggestionIndex,
            strangerBannerDismissed: state.strangerBannerDismissed,
        })
    );

    {
        const _adjustTextareaHeight = conversationBridge.adjustTextareaHeight;
        conversationBridge.adjustTextareaHeight = () => {
            state.syncComposerDomRefs();
            return _adjustTextareaHeight();
        };
    }

    Object.assign(
        conversationBridge,
        useConversationCompose({
            conversationLive,
            ...conversationComposableOptions,
            OPEN_CONVERSATION_SCROLL_FOLLOW_MS,
            SCROLL_SETTLE_MAX_PASSES,
            _audioLoadIdle: state.slots._audioLoadIdle,
            _audioLoadTimer: state.slots._audioLoadTimer,
            _freshInboundFlowTimers: state.slots._freshInboundFlowTimers,
            _markReadQueued: state.slots._markReadQueued,
            _markReadTarget: state.slots._markReadTarget,
            _openConversationScrollPinTimer: state.slots._openConversationScrollPinTimer,
            conversationOpenPinUntil: state.conversationOpenPinUntil,
            isRawMessageModalOpen: state.isRawMessageModalOpen,
            messageListVirtual: state.messageListVirtual,
            openConversationScrollObserver: state.openConversationScrollObserver,
            openImage: plugins.openImage,
            peerPathRequestSequence: state.peerPathRequestSequence,
            rawMessageData: state.rawMessageData,
            reactionDragCleanup: state.reactionDragCleanup,
            reactionDragState: state.reactionDragState,
            reactionPickerChatItem: state.reactionPickerChatItem,
            reactionPickerPanel: state.reactionPickerPanel,
            reactionPickerPos: state.reactionPickerPos,
            reactionSendInFlight: state.reactionSendInFlight,
            scrollBottomGen: state.scrollBottomGen,
            useVirtualMessageList: chatComputeds.useVirtualMessageList,
        })
    );
    state.slots._outboundQueue = conversationLive._outboundQueue;
    state.slots._outboundJobsByPendingHash = conversationLive._outboundJobsByPendingHash;
    state.slots._retryingPendingHashes = conversationLive._retryingPendingHashes;

    Object.assign(
        conversationBridge,
        useConversationActions({
            conversationLive,
            ...conversationComposableOptions,
            LXMF_DIRECT_DELIVERY_TRANSFER_LIMIT_BYTES,
            SEND_OVERSIZED_CONFIRM_BYTES,
            _audioDecodeInFlight: state.slots._audioDecodeInFlight,
            _composerOverlayObserver: state.slots._composerOverlayObserver,
            _sendMessageChain: state.slots._sendMessageChain,
            _visualViewport: state.slots._visualViewport,
            canSendMessage: lateComputeds.canSendMessage,
            composerOverlay: state.composerOverlay,
            composerOverlayHeight: state.composerOverlayHeight,
            conversationPeerHeader: state.conversationPeerHeader,
            deliveryHelptipCache: state.deliveryHelptipCache,
            isPaperMessageModalOpen: state.isPaperMessageModalOpen,
            isShareContactModalOpen: state.isShareContactModalOpen,
            keyboardInsetPx: state.keyboardInsetPx,
            lxmfAudioModeToCodec2ModeMap: state.lxmfAudioModeToCodec2ModeMap,
            lxmfMessageAudioAttachmentOrder: state.lxmfMessageAudioAttachmentOrder,
            newMessageAudio: plugins.newMessageAudio,
            newMessageDeliveryMethod: state.newMessageDeliveryMethod,
            paperMessageHash: state.paperMessageHash,
            pathfinderInProgress: state.pathfinderInProgress,
            peerHeaderCompact: state.peerHeaderCompact,
            peerHeaderResizeObserver: state.peerHeaderResizeObserver,
            propagationNodeStatus: state.propagationNodeStatus,
            propagationSyncResult: state.propagationSyncResult,
            propagationSyncState: state.propagationSyncState,
            resolveRoute: state.resolveRoute,
            revokeNewMessageAudioPreview: plugins.revokeNewMessageAudioPreview,
            sendStatusTickInterval: state.sendStatusTickInterval,
            translationServiceModulePromise,
            usesThemeOutboundBubbleColor: pageComputeds.usesThemeOutboundBubbleColor,
            warnOnStrangerLinksEnabled: pageComputeds.warnOnStrangerLinksEnabled,
        })
    );

    {
        const _bindComposerOverlayObserver = conversationBridge.bindComposerOverlayObserver;
        conversationBridge.bindComposerOverlayObserver = () => {
            state.syncComposerDomRefs();
            return _bindComposerOverlayObserver();
        };
    }

    Object.assign(
        conversationBridge,
        useConversationActionsTail({
            conversationLive,
            ...conversationComposableOptions,
            parseCommandOrRequestText: ctx.parseCommandOrRequestText,
            _retryingPendingHashes: state.slots._retryingPendingHashes,
            activeStickerPackId: state.activeStickerPackId,
            addImageButton: state.addImageButton,
            composerImageDropActive: state.composerImageDropActive,
            emojiStickerTab: state.emojiStickerTab,
            expandedMessageInfo: state.expandedMessageInfo,
            fileInput: state.fileInput,
            gifDropActive: state.gifDropActive,
            gifUploadInput: state.gifUploadInput,
            isGifUploading: state.isGifUploading,
            isMobile: pageComputeds.isMobile,
            isStickerPickerOpen: state.isStickerPickerOpen,
            isStickerUploading: state.isStickerUploading,
            mobileImageQualityOpen: state.mobileImageQualityOpen,
            ownerInstance: state.ownerInstance,
            pendingSendAsCommandOrRequest: state.pendingSendAsCommandOrRequest,
            showLocationActionMenu: state.showLocationActionMenu,
            showMobileAttachmentMenu: state.showMobileAttachmentMenu,
            stickerDropActive: state.stickerDropActive,
            stickerUploadInput: state.stickerUploadInput,
            userGifs: state.userGifs,
            userStickerPacks: state.userStickerPacks,
            userStickers: state.userStickers,
            videoInput: state.videoInput,
        })
    );
}
