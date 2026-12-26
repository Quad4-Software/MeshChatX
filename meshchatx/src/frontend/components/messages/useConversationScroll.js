// SPDX-License-Identifier: 0BSD

import GlobalEmitter from "../../js/GlobalEmitter";
import { documentIsHidden } from "../../js/idlePower.js";
import { applyRelayShareLink, findRelayUriInContent, parseRelayUri } from "../../js/relayLinkUtils.js";
import { LXMF_REACTION_EMOJIS, mergeLxmfReactionRowsIntoMessages } from "../../js/lxmfReactions";
import * as lxmfMessagesApi from "../../js/api/lxmfMessages.js";

import { useConfigStore } from "../../js/stores/configStore";
import { useUnreadStore } from "../../js/stores/unreadStore";
import { useIdentityStore } from "../../js/stores/identityStore";
import Utils from "../../js/Utils";
import { copyTextToClipboard, copyImageBlobToClipboard, readTextFromClipboard } from "../../js/clipboardUtils.js";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";
import { MESSAGE_BODY_MAX_DISPLAY_CHARS, isStringTooLargeForInlineDisplay } from "../../js/messageDisplayLimits.js";
import { buildTimestampGroupedOldestFirst } from "../../js/messageTimestampGrouping.js";
import DownloadUtils from "../../js/DownloadUtils";
import { clampFloatingToViewport } from "../../js/clampFloatingToViewport.js";
import {
    canTrustScrollNearBottomHeuristic,
    isNearBottom,
    resetMessagesScrollSurface,
    scrollContainerToBottom,
    shouldLoadPreviousMessages,
} from "./conversationScroll.js";
import {
    isTelemetryOnly as isTelemetryOnlyMessage,
    hasRenderableContent as messageHasRenderableContent,
    hasFileAttachments as messageHasFileAttachments,
    hasMessageBubble as computeHasMessageBubble,
    isFileOnlyMessage as computeIsFileOnlyMessage,
    isImageOnlyMessage as computeIsImageOnlyMessage,
    collectImageFilesFromDataTransfer as collectImagesFromDataTransfer,
    extractClipboardImageFiles,
} from "./conversationMessageHelpers.js";
import ConversationPeerHeader from "./ConversationPeerHeader.vue";
import ConversationMessageEntry from "./ConversationMessageEntry.vue";
import ConversationMessageListVirtual from "./ConversationMessageListVirtual.vue";
import Skeleton from "../Skeleton.vue";
import {
    clearConversationPrefetchCache,
    stashConversationFirstPage,
    takeConversationPrefetch,
} from "../../js/conversationPrefetch.js";
import { diffFreshInboundKeys, displayGroupsOldestFirst, MIN_VIRTUAL_DISPLAY_GROUPS } from "./messageListVirtual.js";
import {
    buildDisplayGroupsNewestFirst,
    prependDisplayGroupsNewestFirst,
    CONVERSATION_MESSAGES_PAGE_SIZE,
} from "./conversationDisplayGroups.js";
import DialogUtils from "../../js/DialogUtils";
import WebSocketConnection from "../../js/WebSocketConnection";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import AddAudioButton from "./composer/AddAudioButton.vue";
import { nextTick } from "vue";
import ToastUtils from "../../js/ToastUtils";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../../js/constants";
import { findMapUriInContent, mapLinkKindFromMessage, parseMeshchatMapUri } from "../../js/mapLinkUtils.js";

export function useConversationScroll(options = {}) {
    let _paintedFirstPageFromCache;
    let _chatHeadTrimQueued;
    let _conversationsByHashSource = null;
    let _conversationsByHash = null;

    const {
        conversationLive,
        MAX_CHAT_ITEMS,
        _absorbOutboundSendResponse,
        _bubbleTranslateSourcePreview,
        _cancelOutboundByHash,
        _cleanupReactionPickerDrag,
        _enqueueOutboundFromCompose,
        _executeOutboundSendJob,
        _failPendingOutboundPlaceholder,
        _hexEqual,
        _hexRelativeLuminance,
        _hexToRgb,
        _hideRedundantOutboundPendingItems,
        _isPendingOutboundHash,
        _maybeAutoTranslateIncoming,
        _maybeShowDeliveryHelptips,
        _messageTranslationCacheScope,
        _outboundPendingAlreadySatisfied,
        _outboundPendingMatchKey,
        _peerTranslatePrefsKey,
        _persistPeerTranslatePrefs,
        _persistTranslateTargetLang,
        _readPeerTranslatePrefs,
        _readSavedTranslateTargetLang,
        _scheduleMarkSelectedPeerRead,
        _scheduleOutboundSendStatusTick,
        _shouldTickOutboundSendStatusUi,
        _startOpenConversationScrollPin,
        addFilesToMessage,
        addGifFromLibrary,
        addNewLine,
        addStickerFromLibrary,
        androidNativeWavAttachmentAllowed,
        applyBubbleMessageTranslation,
        applyComposeTranslation,
        applyIncomingReaction,
        applyPeerPathSnapshot,
        attachPastedOrDroppedImageFiles,
        autoLoadAudioAttachments,
        autoScrollOnNewMessage,
        autoTranslateLoadedInbound,
        base64ByteLength,
        base64ToArrayBuffer,
        bindComposerOverlayObserver,
        blockedDestinations,
        bubbleMessageBodyFontSizePx,
        buildOutboundJobSnapshot,
        callSpiable,
        canCancelOutboundSend,
        canGeneratePaperMessage,
        canMergeImageIntoImageStrip,
        canSaveMessageImageAsGif,
        canShowCachedBubbleTranslation,
        canTranslateMessageBubbleFromMenu,
        cancelAutoLoadAudioAttachments,
        cancelPendingScrollToBottom,
        cancelReply,
        cancelSendingMessage,
        chatItems,
        chatWindowTailTrimmed,
        checkTranslator,
        clearAudioAttachmentCache,
        clearComposeAfterEnqueue,
        clearFileInput,
        clearFreshInboundFlowTimers,
        closeLocationActionMenu,
        closeMobileAttachmentMenu,
        closeReactionPicker,
        closeTranslateTargetModal,
        collectImageFilesFromDataTransfer,
        composeAddress,
        composeAttachmentExceedsDirectDeliveryLimit,
        composeInput,
        composeOutboundPayloadByteSize,
        composeSourceLangForTranslate,
        composeSuggestions,
        confirmTranslateTargetModal,
        contacts,
        copyHash,
        copyMapShareUri,
        copyMessageFromContextMenu,
        copyMessageImageToClipboard,
        copyMyAddress,
        copyOversizedMessageBody,
        copyRawMessageModalContent,
        copyRelayShareUri,
        copyableMessagePlainText,
        decodeLxmfAudioFieldToBlobUrl,
        decodeOpusAudioToBlobUrl,
        defaultBubbleTranslateTargetForModal,
        defaultTranslateTargetForModal,
        deleteChatItem,
        disconnectOpenConversationScrollObserver,
        displayGroupsCachePeerItemCount,
        displayGroupsCacheSignature,
        displayGroupsNewestFirst,
        downloadAndDecodeAudio,
        downloadFileFromBase64,
        downloadLxmfFileAttachment,
        downloadMessageImage,
        emit,
        enableNextSendAsCommandOrRequest,
        ensureComposeWithinOutboundLimits,
        fetchContacts,
        findConversation,
        focusComposeInput,
        formatAttachmentSize,
        formatBase64Bytes,
        formatBytes,
        formatDateDividerLabel,
        formatDestinationHash,
        formatTimeAgo,
        generatedPaperMessageUri,
        getCustomDisplayName,
        getMessageInfoLines,
        getPeerLxmfStampInfo,
        getPeerPath,
        getPeerSignalMetrics,
        getRepliedMessage,
        gifImageUrl,
        handleMessageClick,
        hasFileAttachments,
        hasMessageBubble,
        hasMorePrevious,
        hasRenderableContent,
        hydrateBubbleTranslationsFromCache,
        imageGroupGalleryUrls,
        imageGroupSortedChron,
        initialLoadActive,
        insertEmojiAtCaret,
        isComposeInputFocused,
        isDownloadingAudio,
        isFileOnlyMessage,
        isGeneratingPaperMessage,
        isImageOnlyMessage,
        isLikelyMultiImagePlaceholderCaption,
        isLoadingPrevious,
        isLxmfMessageInUi,
        isMeshChatXAndroid,
        isMessageBodyTooLargeForDisplay,
        isOpportunisticDeferredDelivery,
        isOutboundPendingForUi,
        isOutboundResendable,
        isOutboundSendEscalated,
        isOutboundSendingBusy,
        isOutboundWaitingBubble,
        isPaperMessageResultModalOpen,
        isSelectedPeerBlocked,
        isSelfLxmfDestination,
        isStrangerPeer,
        isTelemetryOnly,
        isThemeOutboundBubble,
        lastDraftIdentityKey,
        liftBanishmentFromMessageMenu,
        loadDraft,
        loadPreviousInFlight,
        loadTranslationService,
        loadUserGifs,
        loadUserStickers,
        locationSettingsToastAction,
        lxmfContactResolvedIcon,
        lxmfDataUrlFromOutboundJobImage,
        lxmfDeliveryDestinationHexFromContact,
        lxmfImageUrl,
        lxmfMessagesRequestSequence,
        lxmfMessagesResyncSequence,
        initialLoadSequence,
        markConversationAsRead,
        messageBodyCharCount,
        messageBubbleTranslation,
        messageInput,
        messagesScroll,
        messagesViewportReady,
        mimeToGifType,
        mimeToStickerType,
        newMessageText,
        normalizeLxmfMessage,
        normalizeSidebandCommandKey,
        normalizedLocaleCode,
        notifyImageSaved,
        now,
        oldestMessageId,
        onBanishHeaderClick,
        onChatItemClick,
        onComposerImageDragLeave,
        onComposerImageDragOver,
        onComposerImageDrop,
        onComposerSendClick,
        onConversationDeleted,
        onDestinationPathClick,
        onEmojiPickerClick,
        onEnterPressed,
        onFileInputChange,
        onGifPanelDragLeave,
        onGifPanelDragOver,
        onGifPanelDrop,
        onGifUploadInputChange,
        onGifsTabSelected,
        onImageSelected,
        onLxmfMessageCreated,
        onLxmfMessageDeleted,
        onLxmfMessageReceived,
        onLxmfMessageUpdated,
        onMessageContextMenu,
        onMessagePaste,
        onMobileAttachFiles,
        onMobileAttachImageQuality,
        onMobileAttachVideo,
        onMobileRequestLocation,
        onMobileShareLocation,
        onMobileTranslate,
        onOutboundImageClick,
        onPropagationSyncState,
        onReactionPickerDragStart,
        onReactionPickerEmojiClick,
        onShiftEnterPressed,
        onSignalMetricsClick,
        onStampInfoClick,
        onStartCall,
        onStickerPanelDragLeave,
        onStickerPanelDragOver,
        onStickerPanelDrop,
        onStickerPickerClickOutside,
        onStickerUploadInputChange,
        onTranslateTargetBarClickOutside,
        openBubbleTranslateFromContextMenu,
        openConversationPopout,
        openGeoOnMap,
        openMapShareFromParsed,
        openReactionPicker,
        openRelayShareFromParsed,
        openShareContactModal,
        outboundAttachmentCaptionClass,
        outboundBubbleDeliveredIconClass,
        outboundBubbleFailedTitle,
        outboundBubbleFooterTimeClass,
        outboundBubblePendingCheckIconClass,
        outboundBubbleSentCheckIconClass,
        outboundBubbleStatusHoverTitle,
        outboundBubbleStatusIconName,
        outboundBubbleStatusTitle,
        outboundBubbleSurfaceClass,
        outboundEmbeddedCardClass,
        outboundEmbeddedSecondaryTextClass,
        outboundExpandedActionsShellClass,
        outboundMessageMenuButtonClass,
        outboundMessageMenuButtonHoverClass,
        outboundReplySnippetTitleClass,
        outboundSendingProgressLabel,
        outboundSendingStatusIconClass,
        outboundSendingStatusTooltip,
        outboundSentStatusTitle,
        outboundTransferElapsedSeconds,
        outboundTransferHopsLabel,
        outboundTransferProgressPercent,
        outboundTransferSpeedBytesPerSecond,
        outboundTransferStatsLabel,
        paperGenerateTimeout,
        pasteFromClipboard,
        peerPathLoading,
        peerPathSnapshot,
        peerPathWarming,
        pendingOutboundImageSrc,
        pendingPaperIngestMessageHash,
        pendingPaperIngests,
        pickTextColorForBubbleBackground,
        prevScrollWantedLoadPrevious,
        processAudioForSelectedPeerChatItems,
        props,
        reactionReactorLabel,
        reconcileOutboundPendingPlaceholders,
        refreshPeerPath,
        refuseComposeAttachmentOverDirectDeliveryLimit,
        reloadIngestedPaperMessageHashes,
        rememberAudioAttachment,
        removeAllPendingOutboundPlaceholdersForPeer,
        removeFileAttachment,
        removeFirstPendingOutboundPlaceholderForPeer,
        removeImageAttachment,
        removePendingOutboundPlaceholder,
        renderMarkdown,
        replyToMessage,
        requestLocation,
        resetStaleConversationScrollSurface,
        resolveMessageImageBlob,
        retryAllFailedOrCancelledMessages,
        retrySendingMessage,
        runPathFinderDropAndRequest,
        runPathFinderForceFind,
        runPathFinderQuickRequest,
        saveDraft,
        saveMessageImageToGifs,
        saveMessageImageToStickers,
        scrollMessagesToBottom,
        scrollToMessage,
        selectRequestLocation,
        selectSendLocation,
        selectedComposeSuggestionIndex,
        selectedPeerChatItems,
        selectedPeerLxmfStampInfo,
        selectedPeerSignalMetrics,
        sendCommandOrRequest,
        sendMessage,
        sendReactionEmojiFromMenu,
        setupPeerHeaderResizeObserver,
        shareAsPaperMessage,
        shareContact,
        shareLocation,
        shouldHideAutoImageCaption,
        showOutboundTransferProgress,
        showRawMessage,
        showRichOutboundPendingUi,
        stickerImageUrl,
        stickerTypeMaxBytes,
        strangerBannerDismissed,
        syncPropagationNode,
        t,
        teardownPeerHeaderResizeObserver,
        toggleComposeTranslateTargetBar,
        toggleLocationActionMenu,
        toggleMobileAttachmentMenu,
        toggleReceivedMessageInfo,
        toggleSentMessageInfo,
        toggleStickerPicker,
        toggleTracking,
        translateMessage,
        triggerGifUploadInput,
        triggerStickerUploadInput,
        updateCustomDisplayName,
        updateKeyboardInset,
        updatePropagationNodeStatus,
        uploadGifFiles,
        uploadStickerImageFiles,
        viewLocationOnMap,
        waitingBubbleBorderForHex,
        warmPathToPeer,
    } = options;

    function adjustTextareaHeight() {
        const textarea = messageInput.value;
        if (textarea) {
            textarea.style.height = "auto";
            textarea.style.height = Math.min(textarea.scrollHeight, 200) + "px";
        }
    }

    function checkIfSelectedPeerBlocked() {
        if (!props.selectedPeer) {
            isSelectedPeerBlocked.value = false;
            return;
        }
        isSelectedPeerBlocked.value = useIdentityStore().blockedDestinations.some(
            (b) => b.destination_hash === props.selectedPeer.destination_hash
        );
    }

    function onContactUpdatedForBanner(data) {
        if (props.selectedPeer?.destination_hash === data?.remote_identity_hash) {
            isStrangerPeer.value = false;
            strangerBannerDismissed.value = true;
        }
    }

    async function checkIfStrangerPeer() {
        if (!props.selectedPeer) {
            isStrangerPeer.value = false;
            return;
        }
        if (props.selectedPeer.is_contact || props.selectedPeer.contact_image) {
            isStrangerPeer.value = false;
            return;
        }
        const peerHash = props.selectedPeer.destination_hash;
        try {
            const response = await window.api.get(apiPath(`/telephone/contacts/check/${peerHash}`));
            // The peer can switch while the check is in flight.
            if (props.selectedPeer?.destination_hash !== peerHash) {
                return;
            }
            isStrangerPeer.value = !response.data.is_contact;
        } catch {
            if (props.selectedPeer?.destination_hash === peerHash) {
                isStrangerPeer.value = !props.selectedPeer.is_contact && !props.selectedPeer.contact_image;
            }
        }
    }

    async function addStrangerAsContact() {
        if (!props.selectedPeer) return;
        const displayName = props.selectedPeer.custom_display_name ?? props.selectedPeer.display_name ?? "Unknown";
        const hash = props.selectedPeer.destination_hash;
        try {
            const checkResponse = await window.api.get(apiPath(`/telephone/contacts/check/${hash}`));
            if (checkResponse.data?.is_contact || checkResponse.data?.contact?.id) {
                isStrangerPeer.value = false;
                strangerBannerDismissed.value = true;
                return;
            }

            await window.api.post(apiPath("/telephone/contacts"), {
                name: displayName,
                lxmf_address: hash,
                remote_identity_hash: props.selectedPeer.identity_hash || undefined,
            });
            isStrangerPeer.value = false;
            strangerBannerDismissed.value = true;
            GlobalEmitter.emit(EMITTER_EVENTS.CONTACT_UPDATED, {
                remote_identity_hash: props.selectedPeer.identity_hash || hash,
            });
            emit("reload-conversations");
            ToastUtils.success(t("contacts.contact_added"));
        } catch (e) {
            console.error("Failed to add contact:", e);
            ToastUtils.error(e.response?.data?.message || t("messages.failed_add_contact"));
        }
    }

    function _draftIdentityKey() {
        const hash = props.config?.identity_hash || props.myLxmfAddressHash || "";
        return typeof hash === "string" && hash ? hash : "_";
    }

    function onIdentitySwitched(json) {
        const dest = props.selectedPeer?.destination_hash;
        const previousKey = lastDraftIdentityKey.value || _draftIdentityKey();
        const nextKey =
            typeof json?.identity_hash === "string" && json.identity_hash ? json.identity_hash : _draftIdentityKey();
        if (dest) {
            saveDraft(dest, previousKey);
        }
        lxmfMessagesRequestSequence.value += 1;
        if (lxmfMessagesResyncSequence) {
            lxmfMessagesResyncSequence.value += 1;
        }
        if (initialLoadSequence) {
            initialLoadSequence.value += 1;
        }
        conversationLive._identityGeneration = (conversationLive._identityGeneration || 0) + 1;
        conversationLive._audioEpoch = (conversationLive._audioEpoch || 0) + 1;
        conversationLive._paperGeneratePending = false;
        conversationLive._paperGenerateDestination = null;
        isGeneratingPaperMessage.value = false;
        isPaperMessageResultModalOpen.value = false;
        generatedPaperMessageUri.value = null;
        clearTimeout(paperGenerateTimeout.value);
        if (conversationLive._deliveryMetricsTimer) {
            clearTimeout(conversationLive._deliveryMetricsTimer);
            conversationLive._deliveryMetricsTimer = null;
        }
        // Queued sends were composed under the old identity. Dropping them
        // keeps a pending job from transmitting as the new identity.
        conversationLive._outboundQueue?.clear();
        chatItems.value = [];
        displayGroupsNewestFirst.value = null;
        for (const key of Object.keys(messageBubbleTranslation)) {
            delete messageBubbleTranslation[key];
        }
        callSpiable("clearAudioAttachmentCache", clearAudioAttachmentCache);
        clearConversationPrefetchCache();
        lastDraftIdentityKey.value = nextKey;
        pendingPaperIngestMessageHash.value = null;
        pendingPaperIngests.value = {};
        reloadIngestedPaperMessageHashes();
        if (props.selectedPeer) {
            loadDraft(dest, nextKey);
            callSpiable("initialLoad", initialLoad);
        }
    }

    function close() {
        emit("close");
    }

    function _buildDisplayGroupsNewestFirst(items) {
        return buildDisplayGroupsNewestFirst(items, (item) => canMergeImageIntoImageStrip(item));
    }

    function _displayGroupsCacheSignature(items) {
        if (!items?.length) {
            return "";
        }
        return items
            .map((item) => {
                const m = item?.lxmf_message;
                const hash = m?.hash || "";
                const state = m?.state || "";
                const outbound = item?.is_outbound ? "1" : "0";
                const image = m?.fields?.image ? "1" : "0";
                return `${hash}\u241f${state}\u241f${outbound}\u241f${image}`;
            })
            .join("\u241e");
    }

    function _invalidateDisplayGroupsCache() {
        displayGroupsNewestFirst.value = null;
        displayGroupsCachePeerItemCount.value = -1;
        displayGroupsCacheSignature.value = "";
    }

    function _rebuildDisplayGroupsCache() {
        const items = selectedPeerChatItems.value;
        displayGroupsNewestFirst.value = _buildDisplayGroupsNewestFirst(items);
        displayGroupsCacheSignature.value = _displayGroupsCacheSignature(items);
        displayGroupsCachePeerItemCount.value = items.length;
    }

    function getMessagesScrollElement() {
        return messagesScroll.value ?? null;
    }

    function onMessagesScroll(event) {
        const element = event.target;
        const nearBottom = isNearBottom(element);
        autoScrollOnNewMessage.value = nearBottom;
        if (!nearBottom) {
            // Cancel open-conversation settle/pin. Attachment image decode and paper-message
            // card growth fire ResizeObserver during the pin window and were yanking scroll
            // back to the newest edge (often an image) after the user left the bottom.
            cancelPendingScrollToBottom();
        }

        const wantLoad = shouldLoadPreviousMessages(element);
        if (wantLoad && !prevScrollWantedLoadPrevious.value) {
            loadPrevious();
        }
        prevScrollWantedLoadPrevious.value = wantLoad;

        // A trimmed tail means the loaded window no longer reaches the newest
        // message. Re-anchor on the latest page once the user scrolls back down.
        if (nearBottom && chatWindowTailTrimmed.value && !initialLoadActive.value && !isLoadingPrevious.value) {
            callSpiable("initialLoad", initialLoad);
        }
    }

    function initialLoadIsStale(loadSeq, peerHash) {
        if (conversationLive._unmounted) {
            return true;
        }
        if (initialLoadSequence && loadSeq !== initialLoadSequence.value) {
            return true;
        }
        return !_hexEqual(props.selectedPeer?.destination_hash, peerHash);
    }

    async function initialLoad() {
        const loadSeq = initialLoadSequence ? ++initialLoadSequence.value : 0;
        const peerHash = props.selectedPeer?.destination_hash || "";
        initialLoadActive.value = true;
        messagesViewportReady.value = false;
        chatItems.value = [];
        displayGroupsNewestFirst.value = null;
        for (const key of Object.keys(messageBubbleTranslation)) {
            delete messageBubbleTranslation[key];
        }
        for (const key of Object.keys(isDownloadingAudio)) {
            delete isDownloadingAudio[key];
        }
        hasMorePrevious.value = true;
        chatWindowTailTrimmed.value = false;
        peerPathSnapshot.value = null;
        peerPathLoading.value = false;
        peerPathWarming.value = false;
        selectedPeerLxmfStampInfo.value = null;
        selectedPeerSignalMetrics.value = null;
        if (!props.selectedPeer) {
            if (!initialLoadIsStale(loadSeq, peerHash)) {
                initialLoadActive.value = false;
                messagesViewportReady.value = true;
            }
            return;
        }

        await nextTick();
        if (initialLoadIsStale(loadSeq, peerHash)) {
            return;
        }
        resetStaleConversationScrollSurface();

        refreshPeerPath({ warm: true });
        getPeerLxmfStampInfo();
        getPeerSignalMetrics();

        // Force mark on open. Restored pane peers are slim objects without is_unread,
        // so a non-force call skips and leaves the thread unread until re-click.
        markConversationAsRead(props.selectedPeer, { force: true });

        await loadPrevious();
        if (initialLoadIsStale(loadSeq, peerHash)) {
            return;
        }
        reconcileOutboundPendingPlaceholders();

        // A stashed or hover-prefetched first page can be older than the
        // server state (messages sent or received while the pane was
        // closed never reached this viewer). Merge anything newer now.
        if (_paintedFirstPageFromCache) {
            _paintedFirstPageFromCache = false;
            softResyncOpenConversation();
        }

        await nextTick();
        if (initialLoadIsStale(loadSeq, peerHash)) {
            return;
        }
        await nextTick();
        if (initialLoadIsStale(loadSeq, peerHash)) {
            return;
        }
        await new Promise((resolve) => {
            requestAnimationFrame(() => resolve());
        });
        if (initialLoadIsStale(loadSeq, peerHash)) {
            return;
        }

        initialLoadActive.value = false;
        scrollMessagesToBottom({ pinAfter: true });

        autoLoadAudioAttachments(chatItems.value);
        await hydrateBubbleTranslationsFromCache();
        if (initialLoadIsStale(loadSeq, peerHash)) {
            return;
        }
        autoTranslateLoadedInbound();
    }

    async function loadPrevious() {
        // Pagination requests must not overlap. Initial page loads (empty thread) must still run
        // if a previous peer's fetch or a scroll load left isLoadingPrevious true, otherwise
        // initialLoad clears chatItems and loadPrevious returns without fetching (empty UI).
        if (isLoadingPrevious.value && oldestMessageId.value != null) {
            return;
        }
        if (!hasMorePrevious.value && chatItems.value.length > 0) {
            return;
        }

        // Pin the peer hash for this request: a peer switch mid-flight
        // must not read the new peer's composer or stash under its hash.
        const peerHash = props.selectedPeer?.destination_hash;
        if (!peerHash) {
            return;
        }

        loadPreviousInFlight.value += 1;
        isLoadingPrevious.value = true;

        try {
            const seq = ++lxmfMessagesRequestSequence.value;

            const pageSize = CONVERSATION_MESSAGES_PAGE_SIZE;
            // First page may have been warmed by a sidebar hover/focus prefetch.
            const prefetched = oldestMessageId.value == null ? takeConversationPrefetch(peerHash) : null;
            let response = prefetched ? await prefetched : null;
            const paintedFromCache = Boolean(prefetched && response);
            if (!response) {
                response = await lxmfMessagesApi.getConversation(peerHash, {
                    params: {
                        count: pageSize,
                        order: "desc",
                        after_id: oldestMessageId.value,
                    },
                });
            }

            if (seq !== lxmfMessagesRequestSequence.value) {
                return;
            }

            // Keep the newest page warm so re-opening this peer paints
            // instantly. Live resync merges anything newer afterwards.
            // Cached pages are not restashed here: that would renew the
            // stale TTL. softResyncOpenConversation stashes the fresh page.
            if (oldestMessageId.value == null && !paintedFromCache) {
                stashConversationFirstPage(peerHash, response.data);
            }
            if (paintedFromCache) {
                _paintedFirstPageFromCache = true;
            }

            const pageChatItems = [];
            const rawList = response.data?.lxmf_messages;
            const lxmfMessages = mergeLxmfReactionRowsIntoMessages(
                Array.isArray(rawList) ? rawList : [],
                chatItems.value.map((c) => c?.lxmf_message)
            );
            const myHash = (props.myLxmfAddressHash || "").toLowerCase();
            for (const lxmfMessage of lxmfMessages) {
                const src = (lxmfMessage.source_hash || "").toLowerCase();
                pageChatItems.push({
                    type: "lxmf_message",
                    is_outbound: myHash !== "" && myHash === src,
                    lxmf_message: lxmfMessage,
                });
            }

            const scrollEl = messagesScroll.value;
            const paging = chatItems.value.length > 0;
            const needsAnchor = scrollEl && paging && oldestMessageId.value != null;

            if (needsAnchor) {
                scrollEl.style.overflowY = "hidden";
            }

            const prevScrollHeight = scrollEl ? scrollEl.scrollHeight : 0;
            const prevScrollTop = scrollEl ? scrollEl.scrollTop : 0;

            const seenHashes = new Set(
                chatItems.value.map((c) => c.lxmf_message?.hash).filter((h) => h != null && h !== "")
            );
            const toPrepend = [];
            for (const chatItem of pageChatItems) {
                const h = chatItem.lxmf_message?.hash;
                if (h && seenHashes.has(h)) {
                    continue;
                }
                if (h) {
                    seenHashes.add(h);
                }
                toPrepend.push(chatItem);
            }

            if (toPrepend.length > 0) {
                toPrepend.reverse();
                const prevPeerItems = selectedPeerChatItems.value.slice();
                chatItems.value = toPrepend.concat(chatItems.value);
                const allPeerItems = selectedPeerChatItems.value;
                const newPeerItems = allPeerItems.slice(0, allPeerItems.length - prevPeerItems.length);
                if (displayGroupsNewestFirst.value !== null && prevPeerItems.length > 0) {
                    displayGroupsNewestFirst.value = prependDisplayGroupsNewestFirst(
                        displayGroupsNewestFirst.value,
                        newPeerItems,
                        (item) => canMergeImageIntoImageStrip(item)
                    );
                    displayGroupsCachePeerItemCount.value = allPeerItems.length;
                    displayGroupsCacheSignature.value = _displayGroupsCacheSignature(allPeerItems);
                } else {
                    _rebuildDisplayGroupsCache();
                }
            }

            if (paging && toPrepend.length > 0) {
                await hydrateBubbleTranslationsFromCache(toPrepend);
            }

            if (needsAnchor) {
                nextTick(() => {
                    const newScrollHeight = scrollEl.scrollHeight;
                    const delta = newScrollHeight - prevScrollHeight;
                    scrollEl.scrollTop = prevScrollTop + delta;
                    scrollEl.style.overflowY = "";
                    _trimChatWindowTail();
                });
            } else {
                nextTick(() => _trimChatWindowTail());
            }

            if (!Array.isArray(rawList) || rawList.length < pageSize) {
                hasMorePrevious.value = false;
            } else if (toPrepend.length === 0 && pageChatItems.length > 0) {
                // API returned a full page but every row was already in the UI (hash dedupe).
                // Continuing would repeat the same request forever.
                hasMorePrevious.value = false;
            }

            autoLoadAudioAttachments(toPrepend);
        } catch {
            // A failed request says nothing about whether older messages exist.
            return;
        } finally {
            loadPreviousInFlight.value = Math.max(0, loadPreviousInFlight.value - 1);
            isLoadingPrevious.value = loadPreviousInFlight.value > 0;
        }
    }

    function _pushChatItem(chatItem) {
        chatItems.value.push(chatItem);
        if (chatItems.value.length <= MAX_CHAT_ITEMS || _chatHeadTrimQueued) {
            return;
        }
        _chatHeadTrimQueued = true;
        const scrollEl = messagesScroll.value;
        const trimNow = () => {
            _chatHeadTrimQueued = false;
            // Compute the drop live: pushes landing in the same tick must
            // not each schedule a splice against a stale length, or a
            // burst removes far more than the overflow.
            const drop = chatItems.value.length - MAX_CHAT_ITEMS;
            if (drop <= 0) {
                return;
            }
            hasMorePrevious.value = true;
            if (!scrollEl) {
                chatItems.value.splice(0, drop);
                _invalidateDisplayGroupsCache();
                return;
            }
            const prevScrollHeight = scrollEl.scrollHeight;
            const prevScrollTop = scrollEl.scrollTop;
            chatItems.value.splice(0, drop);
            _invalidateDisplayGroupsCache();
            nextTick(() => {
                scrollEl.scrollTop = Math.max(0, prevScrollTop - (prevScrollHeight - scrollEl.scrollHeight));
            });
        };
        if (!scrollEl) {
            trimNow();
            return;
        }
        nextTick(trimNow);
    }

    function _trimChatWindowTail() {
        if (chatItems.value.length <= MAX_CHAT_ITEMS) {
            return;
        }
        chatItems.value.splice(MAX_CHAT_ITEMS);
        chatWindowTailTrimmed.value = true;
        _invalidateDisplayGroupsCache();
    }

    function getParsedItems(chatItem) {
        const content = chatItem.lxmf_message.content;
        if (!content) return null;

        const items = {
            contact: null,
            paperMessage: null,
            mapLink: null,
        };

        // Parse contact: Contact: ivan <ca314c30b27eacec5f6ca6ac504e94c9> [LXMF: ...] [LXST: ...]
        const contactMatch = content.match(
            // eslint-disable-next-line security/detect-unsafe-regex -- bounded pattern, single-line contact header
            /^Contact:\s+(.+?)\s+<([a-fA-F0-9]{32})>(?:\s+\[LXMF:\s+([a-fA-F0-9]{32})\])?(?:\s+\[LXST:\s+([a-fA-F0-9]{32})\])?(?:\s+\[ICON:\s*([a-zA-Z0-9_-]+)(?:;(#?[0-9a-fA-F]{3,8}))?(?:;(#?[0-9a-fA-F]{3,8}))?\])?/i
        );
        if (contactMatch) {
            const contactHash = contactMatch[2];
            const lxmfAddress = contactMatch[3];
            const lxstAddress = contactMatch[4];
            const embeddedIcon = contactMatch[5]
                ? {
                      icon_name: contactMatch[5],
                      foreground_colour: contactMatch[6] || "",
                      background_colour: contactMatch[7] || "",
                  }
                : null;

            if (_conversationsByHashSource !== props.conversations) {
                _conversationsByHash = new Map();
                for (const conversation of props.conversations || []) {
                    if (conversation?.destination_hash) {
                        _conversationsByHash.set(conversation.destination_hash, conversation);
                    }
                }
                _conversationsByHashSource = props.conversations;
            }
            const existing =
                _conversationsByHash.get(contactHash) ||
                _conversationsByHash.get(lxmfAddress) ||
                _conversationsByHash.get(lxstAddress);

            items.contact = {
                name: contactMatch[1],
                hash: contactHash,
                lxmf_address: lxmfAddress,
                lxst_address: lxstAddress,
                custom_image: existing?.contact_image,
                lxmf_user_icon: existing?.lxmf_user_icon || embeddedIcon,
            };
            // if the message is only the contact payload, hide the raw text
            // so it does not render above the contact card.
            if (content.trim() === contactMatch[0].trim()) {
                items.isOnlyContact = true;
            }
        }

        // Parse paper message link
        const paperMatch = content.match(/(lxm|lxmf):\/\/[a-zA-Z0-9+/=._-]+/i);
        if (paperMatch) {
            items.paperMessage = paperMatch[0];
            // if content is only the paper message, or it already contains the detected text,
            // we'll hide the raw content div to avoid double rendering.
            const trimmedContent = content.trim();
            if (trimmedContent === items.paperMessage || trimmedContent.includes("Paper Message detected")) {
                items.isOnlyPaperMessage = true;
            }
        }

        const mapUri = findMapUriInContent(content);
        if (mapUri && !items.paperMessage) {
            const parsed = parseMeshchatMapUri(mapUri);
            if (parsed) {
                const kind = mapLinkKindFromMessage(content, parsed);
                let t = content.trim().replace(mapUri, "").trim();
                t = t
                    .replace(/^MeshChatX\s+map\s+ping:\s*/i, "")
                    .replace(/^MeshChatX\s+map:\s*/i, "")
                    .trim();
                items.mapLink = { uri: mapUri, parsed, kind };
                if (t === "") {
                    items.isOnlyMapLink = true;
                }
            }
        }

        const relayUri = findRelayUriInContent(content);
        if (relayUri && !items.paperMessage && !items.mapLink) {
            const parsed = parseRelayUri(relayUri);
            if (parsed) {
                let t = content.trim().replace(relayUri, "").trim();
                t = t
                    .replace(/^MeshChatX\s+relay\s+room:\s*/i, "")
                    .replace(/^MeshChatX\s+relay:\s*/i, "")
                    .trim();
                items.relayLink = { uri: relayUri, parsed };
                if (t === "") {
                    items.isOnlyRelayLink = true;
                }
            }
        }

        return items;
    }

    async function addContact(name, hash, lxmf_address = null, lxst_address = null, icon = null) {
        try {
            // Check if contact already exists
            const checkResponse = await window.api.get(apiPath(`/telephone/contacts/check/${hash}`));
            if (checkResponse.data?.is_contact || checkResponse.data?.contact?.id) {
                ToastUtils.info(`${name} is already in your contacts`);
                return;
            }

            await window.api.post(apiPath("/telephone/contacts"), {
                name: name,
                remote_identity_hash: hash,
                lxmf_address: lxmf_address,
                lxst_address: lxst_address,
                icon: icon,
            });
            ToastUtils.success(`Added ${name} to contacts`);
        } catch (e) {
            console.error(e);
            ToastUtils.error(t("messages.failed_add_contact"));
        }
    }

    async function generatePaperMessageFromComposition() {
        if (!canGeneratePaperMessage.value) return;

        isGeneratingPaperMessage.value = true;
        const destinationHash = props.selectedPeer.destination_hash;
        conversationLive._paperGeneratePending = true;
        conversationLive._paperGenerateDestination = destinationHash;
        const sent = WebSocketConnection.send(
            JSON.stringify({
                type: "lxm.generate_paper_uri",
                destination_hash: destinationHash,
                content: newMessageText.value,
            })
        );
        if (!sent) {
            isGeneratingPaperMessage.value = false;
            conversationLive._paperGeneratePending = false;
            conversationLive._paperGenerateDestination = null;
            ToastUtils.error(t("messages.failed_generate_paper_uri"));
            return;
        }
        // The backend sends no result for invalid requests, so do not
        // leave the flag set forever if the reply never arrives.
        clearTimeout(paperGenerateTimeout.value);
        paperGenerateTimeout.value = setTimeout(() => {
            isGeneratingPaperMessage.value = false;
            conversationLive._paperGeneratePending = false;
            conversationLive._paperGenerateDestination = null;
        }, 30000);
    }

    async function onAnnounceEvent(json) {
        // update stamp info and signal metrics if an announce is received from the selected peer
        if (json.announce.destination_hash === props.selectedPeer?.destination_hash) {
            await refreshPeerPath({ warm: true });
            await getPeerLxmfStampInfo();
            await getPeerSignalMetrics();
        }
    }

    async function onWebsocketReconnected() {
        if (!props.selectedPeer?.destination_hash) {
            return;
        }
        await softResyncOpenConversation();
        await refreshPeerPath({ warm: false });
        await getPeerSignalMetrics();
        await getPeerLxmfStampInfo();
    }

    async function softResyncOpenConversation() {
        const peerHash = props.selectedPeer?.destination_hash;
        if (!peerHash) {
            return;
        }
        try {
            const seq = lxmfMessagesResyncSequence
                ? ++lxmfMessagesResyncSequence.value
                : ++lxmfMessagesRequestSequence.value;
            const pageSize = CONVERSATION_MESSAGES_PAGE_SIZE;
            const tip = selectedPeerChatItems.value.reduce((latest, item) => {
                const id = item.lxmf_message?.id;
                return Number.isSafeInteger(id) && id > latest ? id : latest;
            }, 0);
            const rawList = [];
            let afterId;
            let firstPage;
            while (true) {
                const params = { count: pageSize, order: "desc" };
                if (afterId != null) params.after_id = afterId;
                const { data } = await lxmfMessagesApi.getConversation(peerHash, { params });
                if (
                    (lxmfMessagesResyncSequence
                        ? seq !== lxmfMessagesResyncSequence.value
                        : seq !== lxmfMessagesRequestSequence.value) ||
                    !_hexEqual(props.selectedPeer?.destination_hash, peerHash)
                ) {
                    return;
                }
                const rows = data?.lxmf_messages;
                if (!Array.isArray(rows)) return;
                firstPage ??= data;
                rawList.push(...rows);
                if (rows.length < pageSize) break;
                if (!tip || rawList.length >= MAX_CHAT_ITEMS) {
                    hasMorePrevious.value = true;
                    break;
                }
                const cursor = rows.at(-1)?.id;
                if (!Number.isSafeInteger(cursor) || cursor >= afterId) return;
                if (cursor <= tip) break;
                afterId = cursor;
            }
            stashConversationFirstPage(peerHash, firstPage);
            const lxmfMessages = mergeLxmfReactionRowsIntoMessages(
                rawList,
                chatItems.value.map((c) => c?.lxmf_message)
            );
            const myHash = (props.myLxmfAddressHash || "").toLowerCase();
            let added = false;
            // API returns newest-first. Apply oldest-first so append order stays chronological.
            for (let i = lxmfMessages.length - 1; i >= 0; i--) {
                const lxmfMessage = lxmfMessages[i];
                if (!lxmfMessage?.hash) {
                    continue;
                }
                if (lxmfMessage.is_reaction && lxmfMessage.reaction_to) {
                    applyIncomingReaction(lxmfMessage);
                    continue;
                }
                if (isLxmfMessageInUi(lxmfMessage.hash)) {
                    onLxmfMessageUpdated(lxmfMessage);
                    continue;
                }
                if (tip && lxmfMessage.id <= tip) continue;
                const src = (lxmfMessage.source_hash || "").toLowerCase();
                const isOutbound = myHash !== "" && myHash === src;
                if (isOutbound) {
                    onLxmfMessageCreated(lxmfMessage);
                } else {
                    onLxmfMessageReceived(lxmfMessage);
                }
                added = true;
            }
            reconcileOutboundPendingPlaceholders();
            if (added && autoScrollOnNewMessage.value) {
                scrollMessagesToBottom();
            }
        } catch {
            // REST resync is best-effort. Next delivery/WS event will catch up.
        }
    }

    function scheduleDeliveryPathAndMetricsRefresh({ metrics = true } = {}) {
        const peerHash = props.selectedPeer?.destination_hash;
        if (!peerHash) {
            return;
        }
        conversationLive._deliveryMetricsPeer = peerHash;
        conversationLive._deliveryMetricsWanted = conversationLive._deliveryMetricsWanted || metrics;
        if (conversationLive._deliveryMetricsTimer) {
            clearTimeout(conversationLive._deliveryMetricsTimer);
        }
        conversationLive._deliveryMetricsTimer = setTimeout(() => {
            conversationLive._deliveryMetricsTimer = null;
            const wantedMetrics = conversationLive._deliveryMetricsWanted;
            conversationLive._deliveryMetricsWanted = false;
            if (
                conversationLive._unmounted ||
                !_hexEqual(props.selectedPeer?.destination_hash, conversationLive._deliveryMetricsPeer)
            ) {
                return;
            }
            refreshPeerPath({ warm: false });
            if (wantedMetrics) {
                getPeerSignalMetrics();
            }
        }, 500);
    }

    async function onLxmfDeliveryEvent(json) {
        onLxmfMessageReceived(json.lxmf_message);
        if (documentIsHidden()) {
            return;
        }
        scheduleDeliveryPathAndMetricsRefresh({ metrics: true });
    }

    async function onLxmfMessageCreatedEvent(json) {
        onLxmfMessageCreated(json.lxmf_message);
        scheduleDeliveryPathAndMetricsRefresh({ metrics: false });
    }

    function onLxmfMessageStateUpdatedEvent(json) {
        onLxmfMessageUpdated(json.lxmf_message);
    }

    function onLxmfMessageDeletedEvent(json) {
        onLxmfMessageDeleted(json.hash);
    }

    function onGeneratePaperUriResultEvent(json) {
        isGeneratingPaperMessage.value = false;
        clearTimeout(paperGenerateTimeout.value);
        const pendingDest = conversationLive._paperGenerateDestination;
        const hadPending = conversationLive._paperGeneratePending === true;
        conversationLive._paperGeneratePending = false;
        conversationLive._paperGenerateDestination = null;
        if (!hadPending || !pendingDest) {
            return;
        }
        if (!_hexEqual(props.selectedPeer?.destination_hash, pendingDest)) {
            return;
        }
        if (json?.destination_hash && !_hexEqual(json.destination_hash, pendingDest)) {
            return;
        }
        if (json.status === "success") {
            generatedPaperMessageUri.value = json.uri;
            isPaperMessageResultModalOpen.value = true;
        } else {
            ToastUtils.error(json.message);
        }
    }

    function openLXMFAddress() {
        GlobalEmitter.emit(EMITTER_EVENTS.COMPOSE_NEW_MESSAGE);
    }

    function onComposeNewMessageEvent(destinationHash) {
        if (!props.selectedPeer && !destinationHash) {
            nextTick(() => {
                const composeInput = document.getElementById("compose-input");
                if (composeInput) {
                    composeInput.focus();
                }
            });
        }
    }

    async function onComposeSubmit() {
        if (!composeAddress.value || composeAddress.value.trim() === "") {
            return;
        }
        let destinationHash = composeAddress.value.trim();
        composeAddress.value = "";
        await handleComposeAddress(destinationHash);
    }

    function onComposeEnterPressed() {
        if (
            selectedComposeSuggestionIndex.value >= 0 &&
            selectedComposeSuggestionIndex.value < composeSuggestions.value.length
        ) {
            const suggestion = composeSuggestions.value[selectedComposeSuggestionIndex.value];
            selectComposeSuggestion(suggestion);
        } else {
            onComposeSubmit();
        }
    }

    function handleComposeInputUp() {
        if (composeSuggestions.value.length > 0) {
            if (selectedComposeSuggestionIndex.value > 0) {
                selectedComposeSuggestionIndex.value--;
            } else {
                selectedComposeSuggestionIndex.value = composeSuggestions.value.length - 1;
            }
        }
    }

    function handleComposeInputDown() {
        if (composeSuggestions.value.length > 0) {
            if (selectedComposeSuggestionIndex.value < composeSuggestions.value.length - 1) {
                selectedComposeSuggestionIndex.value++;
            } else {
                selectedComposeSuggestionIndex.value = 0;
            }
        }
    }

    function selectComposeSuggestion(suggestion) {
        composeAddress.value = suggestion.hash;
        isComposeInputFocused.value = false;
        selectedComposeSuggestionIndex.value = -1;
        onComposeSubmit();
    }

    function onComposeInputBlur() {
        // Delay blur to allow mousedown on suggestions
        clearTimeout(conversationLive._composeBlurTimeout);
        conversationLive._composeBlurTimeout = setTimeout(() => {
            conversationLive._composeBlurTimeout = null;
            isComposeInputFocused.value = false;
            selectedComposeSuggestionIndex.value = -1;
        }, 200);
    }

    async function handleComposeAddress(destinationHash) {
        destinationHash = Utils.normalizeMeshchatHashHex(destinationHash);
        if (destinationHash.length !== 32) {
            DialogUtils.alert(t("common.invalid_address"));
            return;
        }
        GlobalEmitter.emit(EMITTER_EVENTS.COMPOSE_NEW_MESSAGE, destinationHash);
    }

    return {
        adjustTextareaHeight,
        checkIfSelectedPeerBlocked,
        onContactUpdatedForBanner,
        checkIfStrangerPeer,
        addStrangerAsContact,
        _draftIdentityKey,
        onIdentitySwitched,
        close,
        _buildDisplayGroupsNewestFirst,
        _displayGroupsCacheSignature,
        _invalidateDisplayGroupsCache,
        _rebuildDisplayGroupsCache,
        getMessagesScrollElement,
        onMessagesScroll,
        initialLoad,
        loadPrevious,
        _pushChatItem,
        _trimChatWindowTail,
        getParsedItems,
        addContact,
        generatePaperMessageFromComposition,
        onAnnounceEvent,
        onWebsocketReconnected,
        softResyncOpenConversation,
        onLxmfDeliveryEvent,
        onLxmfMessageCreatedEvent,
        onLxmfMessageStateUpdatedEvent,
        onLxmfMessageDeletedEvent,
        onGeneratePaperUriResultEvent,
        openLXMFAddress,
        onComposeNewMessageEvent,
        onComposeSubmit,
        onComposeEnterPressed,
        handleComposeInputUp,
        handleComposeInputDown,
        selectComposeSuggestion,
        onComposeInputBlur,
        handleComposeAddress,
    };
}
