// SPDX-License-Identifier: 0BSD

import GlobalEmitter from "../../js/GlobalEmitter";
import {
    isOpportunisticDeferredDelivery as isOpportunisticDeferredDeliveryStatus,
    lxmfStateWouldRegress,
    outboundBubbleStatusIconName as resolveOutboundBubbleStatusIconName,
    outboundBubbleStatusTitleKey as resolveOutboundBubbleStatusTitleKey,
} from "../../js/outboundMessageStatus.js";
import { uuidv4 } from "../../libs/uuid.js";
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
import { diffFreshInboundKeys, displayGroupsOldestFirst, MIN_VIRTUAL_DISPLAY_GROUPS } from "./messageListVirtual.js";
import DialogUtils from "../../js/DialogUtils";
import {
    fetchPeerPathSnapshot,
    normalizePathSnapshot,
    pathNeedsRefresh,
    runDestinationPathFinder,
    warmPathIfNeeded,
} from "../../js/reticulumPathfinding.js";
import WebSocketConnection from "../../js/WebSocketConnection";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import AddAudioButton from "./composer/AddAudioButton.vue";
import { fromNow } from "../../libs/datetime.js";
import { createOutboundQueue } from "../../js/outboundSendQueue";
import { normalizeLxmfMessage as normalizeLxmfMessageHelper } from "./conversationForwarders.js";
import { nextTick } from "vue";
import ToastUtils from "../../js/ToastUtils";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../../js/constants";
import { useConversationComposeSend } from "./useConversationComposeSend.js";

export function useConversationCompose(options = {}) {
    const {
        conversationLive,
        OPEN_CONVERSATION_SCROLL_FOLLOW_MS,
        SCROLL_SETTLE_MAX_PASSES,
        _bubbleTranslateSourcePreview,
        _buildDisplayGroupsNewestFirst,
        _cancelOutboundByHash,
        _displayGroupsCacheSignature,
        _draftIdentityKey,
        _enqueueOutboundFromCompose,
        _executeOutboundSendJob,
        _freshInboundFlowTimers,
        _hexRelativeLuminance,
        _hexToRgb,
        _invalidateDisplayGroupsCache,
        _maybeAutoTranslateIncoming,
        _maybeShowDeliveryHelptips,
        _messageTranslationCacheScope,
        _peerTranslatePrefsKey,
        _persistPeerTranslatePrefs,
        _persistTranslateTargetLang,
        _pushChatItem,
        _readPeerTranslatePrefs,
        _readSavedTranslateTargetLang,
        _rebuildDisplayGroupsCache,
        _scheduleOutboundSendStatusTick,
        _shouldTickOutboundSendStatusUi,
        _trimChatWindowTail,
        addContact,
        addFilesToMessage,
        addGifFromLibrary,
        addNewLine,
        addStickerFromLibrary,
        addStrangerAsContact,
        adjustTextareaHeight,
        androidNativeWavAttachmentAllowed,
        applyBubbleMessageTranslation,
        applyComposeTranslation,
        attachPastedOrDroppedImageFiles,
        autoScrollOnNewMessage,
        autoTranslateLoadedInbound,
        base64ByteLength,
        base64ToArrayBuffer,
        bindComposerOverlayObserver,
        bubbleMessageBodyFontSizePx,
        buildOutboundJobSnapshot,
        canCancelOutboundSend,
        canSaveMessageImageAsGif,
        canShowCachedBubbleTranslation,
        canTranslateMessageBubbleFromMenu,
        cancelSendingMessage,
        chatItems,
        checkIfSelectedPeerBlocked,
        checkIfStrangerPeer,
        checkTranslator,
        clearAudioAttachmentCache,
        clearComposeAfterEnqueue,
        clearFileInput,
        close,
        closeLocationActionMenu,
        closeMobileAttachmentMenu,
        closeTranslateTargetModal,
        collectImageFilesFromDataTransfer,
        composeAttachmentExceedsDirectDeliveryLimit,
        composeOutboundPayloadByteSize,
        composeSourceLangForTranslate,
        confirmTranslateTargetModal,
        contacts,
        conversationOpenPinUntil,
        copyHash,
        copyMapShareUri,
        copyMessageImageToClipboard,
        copyMyAddress,
        copyRelayShareUri,
        decodeLxmfAudioFieldToBlobUrl,
        decodeOpusAudioToBlobUrl,
        defaultBubbleTranslateTargetForModal,
        defaultTranslateTargetForModal,
        deleteChatItem,
        downloadFileFromBase64,
        downloadLxmfFileAttachment,
        downloadMessageImage,
        emit,
        enableNextSendAsCommandOrRequest,
        ensureComposeWithinOutboundLimits,
        fetchContacts,
        findConversation,
        focusComposeInput,
        formatBase64Bytes,
        formatBytes,
        formatDateDividerLabel,
        formatDestinationHash,
        formatTimeAgo,
        generatePaperMessageFromComposition,
        getMessageInfoLines,
        getMessagesScrollElement,
        getParsedItems,
        gifImageUrl,
        handleComposeAddress,
        handleComposeInputDown,
        handleComposeInputUp,
        handleMessageClick,
        hasFileAttachments,
        hasMessageBubble,
        hasRenderableContent,
        hydrateBubbleTranslationsFromCache,
        imageGroupGalleryUrls,
        initialLoad,
        insertEmojiAtCaret,
        isDownloadingAudio,
        isFileOnlyMessage,
        isImageOnlyMessage,
        isMeshChatXAndroid,
        isOpportunisticDeferredDelivery,
        isOutboundPendingForUi,
        isOutboundResendable,
        isOutboundSendEscalated,
        isOutboundSendingBusy,
        isRawMessageModalOpen,
        isSelfLxmfDestination,
        isTelemetryOnly,
        isThemeOutboundBubble,
        loadPrevious,
        loadTranslationService,
        loadUserGifs,
        loadUserStickers,
        locationSettingsToastAction,
        lxmfContactResolvedIcon,
        lxmfDeliveryDestinationHexFromContact,
        lxmfMessageAudioAttachmentCache,
        markConversationAsRead,
        messageContextMenu,
        messageInput,
        messageListVirtual,
        messagesScroll,
        messagesViewportReady,
        mimeToGifType,
        mimeToStickerType,
        normalizeSidebandCommandKey,
        normalizedLocaleCode,
        notifyImageSaved,
        now,
        onAnnounceEvent,
        onComposeEnterPressed,
        onComposeInputBlur,
        onComposeNewMessageEvent,
        onComposeSubmit,
        onComposerImageDragLeave,
        onComposerImageDragOver,
        onComposerImageDrop,
        onComposerSendClick,
        onContactUpdatedForBanner,
        onEmojiPickerClick,
        onEnterPressed,
        onFileInputChange,
        onGeneratePaperUriResultEvent,
        onGifPanelDragLeave,
        onGifPanelDragOver,
        onGifPanelDrop,
        onGifUploadInputChange,
        onGifsTabSelected,
        onIdentitySwitched,
        onImageSelected,
        onLxmfDeliveryEvent,
        onLxmfMessageCreatedEvent,
        onLxmfMessageDeletedEvent,
        onLxmfMessageStateUpdatedEvent,
        onMessagePaste,
        onMessagesScroll,
        onMobileAttachFiles,
        onMobileAttachImageQuality,
        onMobileAttachVideo,
        onMobileRequestLocation,
        onMobileShareLocation,
        onMobileTranslate,
        onPropagationSyncState,
        onShiftEnterPressed,
        onStartCall,
        onStickerPanelDragLeave,
        onStickerPanelDragOver,
        onStickerPanelDrop,
        onStickerPickerClickOutside,
        onStickerUploadInputChange,
        onTranslateTargetBarClickOutside,
        onWebsocketReconnected,
        openBubbleTranslateFromContextMenu,
        openConversationPopout,
        openConversationScrollObserver,
        openGeoOnMap,
        openImage,
        openLXMFAddress,
        openMapShareFromParsed,
        openRelayShareFromParsed,
        openShareContactModal,
        outboundAttachmentCaptionClass,
        outboundBubbleDeliveredIconClass,
        outboundBubbleFailedTitle,
        outboundBubbleFooterTimeClass,
        outboundBubblePendingCheckIconClass,
        outboundBubbleSentCheckIconClass,
        outboundBubbleStatusHoverTitle,
        outboundBubbleSurfaceClass,
        outboundEmbeddedCardClass,
        outboundEmbeddedSecondaryTextClass,
        outboundExpandedActionsShellClass,
        outboundMessageMenuButtonClass,
        outboundMessageMenuButtonHoverClass,
        outboundReplySnippetTitleClass,
        outboundSendingStatusIconClass,
        pasteFromClipboard,
        peerPathLoading,
        peerPathRequestSequence,
        peerPathSnapshot,
        peerPathWarming,
        processAudioForSelectedPeerChatItems,
        props,
        rawMessageData,
        reactionDragCleanup,
        reactionDragState,
        reactionPickerChatItem,
        reactionPickerPanel,
        reactionPickerPos,
        reactionSendInFlight,
        refuseComposeAttachmentOverDirectDeliveryLimit,
        rememberAudioAttachment,
        removeFileAttachment,
        removeImageAttachment,
        renderMarkdown,
        replyingTo,
        requestLocation,
        resolveMessageImageBlob,
        retryAllFailedOrCancelledMessages,
        retrySendingMessage,
        runPathFinderDropAndRequest,
        runPathFinderForceFind,
        runPathFinderQuickRequest,
        saveMessageImageToGifs,
        saveMessageImageToStickers,
        scrollBottomGen,
        selectComposeSuggestion,
        selectRequestLocation,
        selectSendLocation,
        selectedPeerChatItems,
        selectedPeerLxmfStampInfo,
        selectedPeerSignalMetrics,
        sendCommandOrRequest,
        sendMessage,
        sendStatusUiMs,
        setupPeerHeaderResizeObserver,
        shareAsPaperMessage,
        shareContact,
        shareLocation,
        showRichOutboundPendingUi,
        softResyncOpenConversation,
        stickerImageUrl,
        stickerTypeMaxBytes,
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
        updateKeyboardInset,
        updatePropagationNodeStatus,
        uploadGifFiles,
        uploadStickerImageFiles,
        useVirtualMessageList,
        viewLocationOnMap,
        waitingBubbleBorderForHex,
        warmPathToPeer,
    } = options;

    const composeSend = useConversationComposeSend({
        ...options,
        normalizeLxmfMessage,
        _hexEqual,
        isLxmfMessageInUi,
        scrollMessagesToBottom,
    });
    const {
        _isPendingOutboundHash,
        reconcileOutboundPendingPlaceholders,
        pendingOutboundImageSrc,
        autoLoadAudioAttachments,
        removeAllPendingOutboundPlaceholdersForPeer,
        showOutboundTransferProgress,
    } = composeSend;

    function normalizeLxmfMessage(msg, isOutbound) {
        return normalizeLxmfMessageHelper(msg, isOutbound);
    }

    function _hexEqual(a, b) {
        return (a || "").toLowerCase() === (b || "").toLowerCase();
    }

    function onLxmfMessageReceived(lxmfMessage) {
        if (!_hexEqual(lxmfMessage.source_hash, props.selectedPeer?.destination_hash)) {
            return;
        }

        if (lxmfMessage.is_reaction && lxmfMessage.reaction_to) {
            applyIncomingReaction(lxmfMessage);
            return;
        }

        // Delivery events and resync merges can repeat a message that is
        // already rendered. Pushing it again would duplicate the bubble.
        if (lxmfMessage.hash && isLxmfMessageInUi(lxmfMessage.hash)) {
            onLxmfMessageUpdated(lxmfMessage);
            return;
        }

        const pushedItem = {
            type: "lxmf_message",
            is_outbound: false,
            lxmf_message: normalizeLxmfMessage(lxmfMessage, false),
        };
        _pushChatItem(pushedItem);
        _invalidateDisplayGroupsCache();
        _maybeAutoTranslateIncoming(pushedItem);

        const conversation = findConversation(props.selectedPeer.destination_hash);
        const target = conversation || props.selectedPeer;
        if (target) {
            _scheduleMarkSelectedPeerRead(target);
        }

        if (autoScrollOnNewMessage.value) {
            scrollMessagesToBottom();
        }

        autoLoadAudioAttachments();
    }

    function _scheduleMarkSelectedPeerRead(target) {
        // Force mark even when local is_unread is still false. Delivery bumps the
        // nav badge from the server before the conversation list refreshes.
        // A resync merges messages in one synchronous pass, so queueing on a
        // microtask collapses the burst into a single POST.
        conversationLive._markReadTarget = target;
        if (conversationLive._markReadQueued) {
            return;
        }
        conversationLive._markReadQueued = true;
        void Promise.resolve().then(() => {
            conversationLive._markReadQueued = false;
            const pendingTarget = conversationLive._markReadTarget;
            conversationLive._markReadTarget = null;
            if (pendingTarget && !conversationLive._unmounted) {
                markConversationAsRead(pendingTarget, { force: true });
            }
        });
    }

    function onLxmfMessageCreated(lxmfMessage) {
        if (!_hexEqual(lxmfMessage.destination_hash, props.selectedPeer?.destination_hash)) {
            return;
        }

        if (lxmfMessage?.is_reaction && lxmfMessage.reaction_to) {
            applyIncomingReaction(lxmfMessage);
            return;
        }

        removeAllPendingOutboundPlaceholdersForPeer(lxmfMessage.destination_hash, lxmfMessage);
        reconcileOutboundPendingPlaceholders(lxmfMessage);

        if (!isLxmfMessageInUi(lxmfMessage.hash)) {
            _pushChatItem({
                type: "lxmf_message",
                lxmf_message: normalizeLxmfMessage(lxmfMessage, true),
                is_outbound: true,
            });
            _invalidateDisplayGroupsCache();
        }

        autoLoadAudioAttachments();
    }

    function onLxmfMessageUpdated(lxmfMessage) {
        const lxmfMessageHash = lxmfMessage.hash;
        const chatItemIndex = chatItems.value.findIndex((chatItem) =>
            _hexEqual(chatItem.lxmf_message?.hash, lxmfMessageHash)
        );
        if (chatItemIndex === -1) {
            return;
        }

        const chatItem = chatItems.value[chatItemIndex];
        const prev = chatItem.lxmf_message;
        const prevState = prev?.state;
        const merged = { ...prev, ...lxmfMessage };
        if (lxmfStateWouldRegress(prevState, merged.state)) {
            merged.state = prevState;
        }
        if (!Object.prototype.hasOwnProperty.call(lxmfMessage, "_pendingPathfinding")) {
            delete merged._pendingPathfinding;
        }
        chatItems.value[chatItemIndex] = {
            ...chatItem,
            lxmf_message: merged,
        };
        _invalidateDisplayGroupsCache();

        if (merged.state === "failed" && prevState !== "failed" && !isOpportunisticDeferredDeliveryStatus(merged)) {
            const peerHash = merged.destination_hash || props.selectedPeer?.destination_hash;
            if (peerHash) {
                _maybeShowDeliveryHelptips(peerHash, "delivery_failed");
            }
        }

        const hadTransferProgress = showOutboundTransferProgress(prev);
        const hasTransferProgress = showOutboundTransferProgress(merged);
        if (!hadTransferProgress && hasTransferProgress && autoScrollOnNewMessage.value) {
            nextTick(() => {
                scrollMessagesToBottom();
            });
        }
    }

    function onLxmfMessageDeleted(hash) {
        if (hash) {
            chatItems.value = chatItems.value.filter((item) => {
                return !_hexEqual(item.lxmf_message?.hash, hash);
            });
            _invalidateDisplayGroupsCache();
        }
    }

    function applyPeerPathSnapshot(snapshot, hash) {
        if (!_hexEqual(props.selectedPeer?.destination_hash, hash)) {
            return;
        }
        peerPathSnapshot.value = snapshot ?? normalizePathSnapshot(null);
    }

    async function refreshPeerPath(options = {}) {
        const hash = options.hash ?? props.selectedPeer?.destination_hash;
        if (!hash) {
            return null;
        }

        const warm = options.warm === true;
        const seq = ++peerPathRequestSequence.value;
        peerPathLoading.value = true;

        try {
            let snapshot = await fetchPeerPathSnapshot(window.api, hash);
            if (seq !== peerPathRequestSequence.value) {
                return null;
            }
            applyPeerPathSnapshot(snapshot, hash);

            if (warm) {
                const { requested } = await warmPathIfNeeded(window.api, hash, snapshot);
                if (requested) {
                    if (seq !== peerPathRequestSequence.value) {
                        return snapshot;
                    }
                    peerPathWarming.value = true;
                    snapshot = await fetchPeerPathSnapshot(window.api, hash);
                    if (seq === peerPathRequestSequence.value) {
                        applyPeerPathSnapshot(snapshot, hash);
                    }
                }
            }

            return snapshot;
        } catch (e) {
            console.log(e);
            if (seq === peerPathRequestSequence.value) {
                applyPeerPathSnapshot(null, hash);
            }
            return null;
        } finally {
            if (seq === peerPathRequestSequence.value) {
                peerPathLoading.value = false;
                peerPathWarming.value = false;
            }
        }
    }

    async function getPeerPath() {
        await refreshPeerPath({ warm: false });
    }

    async function getPeerLxmfStampInfo() {
        const peerHash = props.selectedPeer?.destination_hash;
        if (peerHash) {
            try {
                // get lxmf stamp info
                const response = await window.api.get(apiPath(`/destination/${peerHash}/lxmf-stamp-info`));
                if (props.selectedPeer?.destination_hash !== peerHash) {
                    return;
                }

                // update ui
                selectedPeerLxmfStampInfo.value = response.data.lxmf_stamp_info;
            } catch (e) {
                console.log(e);
                if (props.selectedPeer?.destination_hash !== peerHash) {
                    return;
                }

                // clear previous stamp info
                selectedPeerLxmfStampInfo.value = null;
            }
        }
    }

    async function getPeerSignalMetrics() {
        const peerHash = props.selectedPeer?.destination_hash;
        if (peerHash) {
            try {
                // get signal metrics
                const response = await window.api.get(apiPath(`/destination/${peerHash}/signal-metrics`));
                if (props.selectedPeer?.destination_hash !== peerHash) {
                    return;
                }

                // update ui
                selectedPeerSignalMetrics.value = response.data.signal_metrics;
            } catch (e) {
                console.log(e);
                if (props.selectedPeer?.destination_hash !== peerHash) {
                    return;
                }

                // clear previous signal metrics
                selectedPeerSignalMetrics.value = null;
            }
        }
    }

    function onDestinationPathClick(path) {
        const snapshot = peerPathSnapshot.value;
        const parts = [`${path.hops} ${path.hops === 1 ? "hop" : "hops"} away via ${path.next_hop_interface}`];
        if (snapshot?.path_stale) {
            parts.push(t("messages.path_stale_hint"));
        }
        if (snapshot?.path_unresponsive) {
            parts.push(t("messages.path_unresponsive_hint"));
        }
        DialogUtils.alert(parts.join("\n\n"));
    }

    function onStampInfoClick(stampInfo) {
        const stampCost = stampInfo.stamp_cost;
        const outboundTicketExpiry = stampInfo.outbound_ticket_expiry;

        // determine estimated time to generate a stamp
        var estimatedTimeForStamp;
        if (stampCost >= 24) {
            estimatedTimeForStamp = "several hours";
        } else if (stampCost >= 20) {
            estimatedTimeForStamp = "more than an hour";
        } else if (stampCost >= 18) {
            estimatedTimeForStamp = "~5 minutes";
        } else if (stampCost >= 17) {
            estimatedTimeForStamp = "a few minutes";
        } else if (stampCost >= 16) {
            estimatedTimeForStamp = "~1 minute";
        } else if (stampCost >= 13) {
            estimatedTimeForStamp = "~30 seconds";
        } else if (stampCost >= 9) {
            estimatedTimeForStamp = "~10 seconds";
        } else if (stampCost >= 1) {
            estimatedTimeForStamp = "a few seconds";
        } else {
            estimatedTimeForStamp = "0 seconds";
        }

        // check if we have an outbound ticket available
        if (outboundTicketExpiry != null) {
            estimatedTimeForStamp = `instant (ticket expires ${fromNow(outboundTicketExpiry * 1000)})`;
        }

        DialogUtils.alert(
            `This peer has enabled stamp security.\n\nYour device must have a ticket, or solve an automated proof of work task each time you send them a message.\n\nTime per message: ${estimatedTimeForStamp}`
        );
    }

    function onSignalMetricsClick(signalMetrics) {
        DialogUtils.alert(
            [
                `Signal Quality: ${signalMetrics.quality ?? "???"}%`,
                `RSSI: ${signalMetrics.rssi ?? "???"}dBm`,
                `SNR: ${signalMetrics.snr ?? "???"}dB`,
            ].join("\n")
        );
    }

    function resetStaleConversationScrollSurface() {
        resetMessagesScrollSurface(messagesScroll.value ?? null);
    }

    function clearFreshInboundFlowTimers() {
        for (const id of _freshInboundFlowTimers) {
            clearTimeout(id);
        }
        _freshInboundFlowTimers.clear();
    }

    function disconnectOpenConversationScrollObserver() {
        if (openConversationScrollObserver.value) {
            try {
                openConversationScrollObserver.value.disconnect();
            } catch {
                /* ignore */
            }
            openConversationScrollObserver.value = null;
        }
        if (conversationLive._openConversationScrollPinTimer) {
            clearTimeout(conversationLive._openConversationScrollPinTimer);
            conversationLive._openConversationScrollPinTimer = null;
        }
        conversationOpenPinUntil.value = 0;
    }

    function cancelPendingScrollToBottom() {
        scrollBottomGen.value += 1;
        disconnectOpenConversationScrollObserver();
    }

    function _startOpenConversationScrollPin(gen, stale) {
        disconnectOpenConversationScrollObserver();
        if (!autoScrollOnNewMessage.value || stale()) {
            return;
        }
        const container = messagesScroll.value;
        const observed = container?.firstElementChild;
        if (!observed || typeof ResizeObserver === "undefined") {
            return;
        }
        conversationOpenPinUntil.value = Date.now() + OPEN_CONVERSATION_SCROLL_FOLLOW_MS;

        const pinExpired = () =>
            stale() || Date.now() > conversationOpenPinUntil.value || !autoScrollOnNewMessage.value;

        const pumpPinScroll = () => {
            if (pinExpired()) {
                return false;
            }
            const c = messagesScroll.value;
            if (!c) {
                return true;
            }
            try {
                if (useVirtualMessageList.value && messageListVirtual.value) {
                    messageListVirtual.value.scrollToBottom();
                }
                scrollContainerToBottom(c);
            } catch (e) {
                console.error(e);
            }
            return true;
        };

        const ro = new ResizeObserver(() => {
            if (!pumpPinScroll()) {
                disconnectOpenConversationScrollObserver();
            }
        });
        openConversationScrollObserver.value = ro;
        ro.observe(observed);
        pumpPinScroll();

        const follow = () => {
            if (!pumpPinScroll()) {
                disconnectOpenConversationScrollObserver();
                return;
            }
            conversationLive._openConversationScrollPinTimer = setTimeout(follow, 100);
        };
        conversationLive._openConversationScrollPinTimer = setTimeout(follow, 100);
    }

    function scrollMessagesToBottom(options) {
        const pinAfter = options && options.pinAfter === true;
        // Explicit bottom requests (open settle, send, FAB) re-enable follow mode.
        autoScrollOnNewMessage.value = true;
        scrollBottomGen.value += 1;
        const gen = scrollBottomGen.value;
        const stale = () => gen !== scrollBottomGen.value;
        const userLeftBottom = () => !autoScrollOnNewMessage.value;

        const pump = () => {
            if (stale() || userLeftBottom()) {
                return;
            }
            const container = messagesScroll.value;
            if (!container) {
                return;
            }
            try {
                if (useVirtualMessageList.value && messageListVirtual.value) {
                    messageListVirtual.value.scrollToBottom();
                }
                scrollContainerToBottom(container);
            } catch (e) {
                console.error(e);
            }
        };

        nextTick(() => {
            if (stale() || userLeftBottom()) {
                messagesViewportReady.value = true;
                return;
            }
            nextTick(() => {
                if (stale() || userLeftBottom()) {
                    messagesViewportReady.value = true;
                    return;
                }
                const container = messagesScroll.value;
                if (!container) {
                    messagesViewportReady.value = true;
                    return;
                }
                const hasItems = selectedPeerChatItems.value.length > 0;
                if (!hasItems) {
                    pump();
                    requestAnimationFrame(() => {
                        if (stale() || userLeftBottom()) {
                            messagesViewportReady.value = true;
                            return;
                        }
                        messagesViewportReady.value = true;
                        if (pinAfter) {
                            _startOpenConversationScrollPin(gen, stale);
                        }
                    });
                    return;
                }

                let passes = 0;
                const settle = () => {
                    if (stale() || userLeftBottom()) {
                        messagesViewportReady.value = true;
                        return;
                    }
                    pump();
                    passes++;
                    const trustNear = canTrustScrollNearBottomHeuristic(container);
                    if ((trustNear && isNearBottom(container)) || passes >= SCROLL_SETTLE_MAX_PASSES) {
                        messagesViewportReady.value = true;
                        if (pinAfter && !userLeftBottom() && !stale()) {
                            _startOpenConversationScrollPin(gen, stale);
                        }
                    } else {
                        requestAnimationFrame(settle);
                    }
                };
                pump();
                requestAnimationFrame(settle);
            });
        });
    }

    function isLxmfMessageInUi(hash) {
        return chatItems.value.findIndex((chatItem) => _hexEqual(chatItem.lxmf_message?.hash, hash)) !== -1;
    }

    async function getCustomDisplayName() {
        const peerHash = props.selectedPeer?.destination_hash;
        if (peerHash) {
            try {
                // get custom display name
                const response = await window.api.get(apiPath(`/destination/${peerHash}/custom-display-name`));
                if (props.selectedPeer?.destination_hash !== peerHash) {
                    return;
                }

                // update ui
                emit("update:selectedPeer", {
                    ...props.selectedPeer,
                    custom_display_name: response.data.custom_display_name,
                });
            } catch (error) {
                console.log(error);
            }
        }
    }

    async function updateCustomDisplayName() {
        if (!props.selectedPeer) {
            return;
        }

        const displayName = await DialogUtils.prompt(t("messages.enter_display_name"));
        if (displayName == null) {
            return;
        }

        try {
            await window.api.post(
                apiPath(`/destination/${props.selectedPeer.destination_hash}/custom-display-name/update`),
                {
                    display_name: displayName,
                }
            );

            if (displayName.length > 0) {
                try {
                    const checkResp = await window.api.get(
                        apiPath(`/telephone/contacts/check/${props.selectedPeer.destination_hash}`)
                    );
                    const contactId = checkResp.data?.contact?.id;
                    if (contactId) {
                        await window.api.patch(apiPath(`/telephone/contacts/${contactId}`), { name: displayName });
                    }
                } catch {
                    // non-critical
                }
            }

            await getCustomDisplayName();
            emit("reload-conversations");
        } catch (error) {
            console.log(error);
            DialogUtils.alert(t("messages.failed_update_display_name"));
        }
    }

    function onConversationDeleted() {
        emit("reload-conversations");
        emit("close");
    }

    async function onBanishHeaderClick() {
        if (!props.selectedPeer) return;
        if (!(await DialogUtils.confirm(t("messages.banish_confirm")))) {
            return;
        }
        try {
            await window.api.post(apiPath("/blocked-destinations"), {
                destination_hash: props.selectedPeer.destination_hash,
            });
            GlobalEmitter.emit(EMITTER_EVENTS.BLOCK_STATUS_CHANGED);
            DialogUtils.alert(t("messages.user_banished"));
        } catch (e) {
            DialogUtils.alert(t("messages.failed_banish_user"));
            console.error(e);
        }
    }

    async function liftBanishmentFromMessageMenu() {
        if (!props.selectedPeer?.destination_hash) {
            messageContextMenu.show = false;
            return;
        }
        try {
            await window.api.delete(apiPath(`/blocked-destinations/${props.selectedPeer.destination_hash}`));
            GlobalEmitter.emit(EMITTER_EVENTS.BLOCK_STATUS_CHANGED);
            DialogUtils.alert(t("banishment.banishment_lifted"));
        } catch (e) {
            DialogUtils.alert(t("banishment.failed_lift_banishment"));
            console.error(e);
        }
        messageContextMenu.show = false;
    }

    function onChatItemClick(chatItem) {
        if (!chatItem.is_actions_expanded) {
            chatItem.is_actions_expanded = true;
        } else {
            chatItem.is_actions_expanded = false;
        }
    }

    function onOutboundImageClick(chatItem) {
        if (canCancelOutboundSend(chatItem)) {
            onChatItemClick(chatItem);
            return;
        }
        const src = pendingOutboundImageSrc(chatItem);
        if (src) {
            openImage(src, null, [chatItem]);
        }
    }

    function copyableMessagePlainText(chatItem) {
        const raw = chatItem?.lxmf_message?.content;
        if (typeof raw !== "string") {
            return "";
        }
        const t = raw.trim();
        return t.length > 0 ? t : "";
    }

    async function copyMessageFromContextMenu(chatItem) {
        const text = copyableMessagePlainText(chatItem);
        if (!text) {
            return;
        }
        const ok = await copyTextToClipboard(text);
        if (ok) {
            ToastUtils.success(t("messages.message_copied"));
            messageContextMenu.show = false;
        } else {
            ToastUtils.error(t("messages.clipboard_write_unavailable"));
        }
    }

    function isMessageBodyTooLargeForDisplay(chatItem) {
        return isStringTooLargeForInlineDisplay(chatItem?.lxmf_message?.content);
    }

    function messageBodyCharCount(chatItem) {
        const c = chatItem?.lxmf_message?.content;
        return typeof c === "string" ? c.length : 0;
    }

    async function copyOversizedMessageBody(chatItem) {
        const text = copyableMessagePlainText(chatItem);
        if (!text) {
            return;
        }
        const ok = await copyTextToClipboard(text);
        if (ok) {
            ToastUtils.success(t("messages.oversized_body_copied"));
        } else {
            ToastUtils.error(t("messages.clipboard_write_unavailable"));
        }
    }

    async function copyRawMessageModalContent() {
        const c = rawMessageData.value?.content;
        if (typeof c !== "string" || c.length === 0) {
            return;
        }
        const ok = await copyTextToClipboard(c);
        if (ok) {
            ToastUtils.success(t("messages.oversized_body_copied"));
        } else {
            ToastUtils.error(t("messages.clipboard_write_unavailable"));
        }
    }

    function replyToMessage(chatItem) {
        replyingTo.value = chatItem;
        messageContextMenu.show = false;
        chatItem.is_actions_expanded = false;
        // focus the input
        nextTick(() => {
            const textarea = messageInput.value;
            if (textarea) {
                textarea.focus();
            }
        });
    }

    function cancelReply() {
        replyingTo.value = null;
    }

    function scrollToMessage(hash) {
        const index = chatItems.value.findIndex((item) => item.lxmf_message?.hash === hash);
        if (index === -1) {
            DialogUtils.alert(t("messages.message_not_found_in_cache"));
            return;
        }
        const el = document.getElementById(`message-${hash}`);
        if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "center" });
            el.classList.add("ring-2", "ring-sem-focus", "ring-offset-2");
            setTimeout(() => {
                el.classList.remove("ring-2", "ring-sem-focus", "ring-offset-2");
            }, 2000);
            return;
        }
        if (useVirtualMessageList.value && messageListVirtual.value) {
            messageListVirtual.value.scrollToMessageHash(hash);
            nextTick(() => {
                requestAnimationFrame(() => {
                    const el2 = document.getElementById(`message-${hash}`);
                    if (el2) {
                        el2.classList.add("ring-2", "ring-sem-focus", "ring-offset-2");
                        setTimeout(() => {
                            el2.classList.remove("ring-2", "ring-sem-focus", "ring-offset-2");
                        }, 2000);
                    }
                });
            });
            return;
        }
        DialogUtils.alert(t("messages.message_not_found_in_cache"));
    }

    function getRepliedMessage(hash) {
        const item = chatItems.value.find((i) => i.lxmf_message?.hash === hash);
        return item ? item.lxmf_message : null;
    }

    function reactionReactorLabel(senderHex) {
        try {
            if (senderHex == null || senderHex === "") {
                return "";
            }
            const hex = String(senderHex).toLowerCase();
            if (props.myLxmfAddressHash && hex === String(props.myLxmfAddressHash).toLowerCase()) {
                return t("messages.reaction_you");
            }
            if (
                props.selectedPeer?.destination_hash &&
                hex === String(props.selectedPeer.destination_hash).toLowerCase()
            ) {
                return (
                    props.selectedPeer.custom_display_name ??
                    props.selectedPeer.display_name ??
                    formatDestinationHash(hex)
                );
            }
            const conv = (props.conversations || []).find(
                (c) => c?.destination_hash && String(c.destination_hash).toLowerCase() === hex
            );
            if (conv) {
                return conv.custom_display_name ?? conv.display_name ?? formatDestinationHash(hex);
            }
            return formatDestinationHash(hex);
        } catch (e) {
            console.error(e);
            return "";
        }
    }

    function applyIncomingReaction(lxmfMessage) {
        try {
            if (!lxmfMessage || typeof lxmfMessage !== "object") {
                return;
            }
            const reactionTo = lxmfMessage.reaction_to;
            if (!reactionTo) {
                return;
            }
            const target = chatItems.value.find((i) => _hexEqual(i?.lxmf_message?.hash, reactionTo));
            if (!target?.lxmf_message) {
                return;
            }
            if (!Array.isArray(target.lxmf_message.reactions)) {
                target.lxmf_message.reactions = [];
            }
            const sender = String(lxmfMessage.reaction_sender || lxmfMessage.source_hash || "");
            const emoji = typeof lxmfMessage.reaction_emoji === "string" ? lxmfMessage.reaction_emoji : "";
            if (!emoji) {
                return;
            }
            const senderKey = sender.toLowerCase();
            const dup = target.lxmf_message.reactions.some(
                (r) => String(r?.sender || "").toLowerCase() === senderKey && r?.emoji === emoji
            );
            if (dup) {
                const existing = target.lxmf_message.reactions.find(
                    (r) => String(r?.sender || "").toLowerCase() === senderKey && r?.emoji === emoji
                );
                if (existing && !existing.reactionHash && lxmfMessage.hash) {
                    existing.reactionHash = lxmfMessage.hash;
                }
                return;
            }
            target.lxmf_message.reactions.push({
                emoji,
                sender,
                reactionHash: lxmfMessage.hash || null,
            });
        } catch (e) {
            console.error(e);
        }
    }

    function openReactionPicker(chatItem) {
        if (!chatItem?.lxmf_message?.hash) {
            return;
        }
        _cleanupReactionPickerDrag();
        reactionPickerPos.value = null;
        reactionPickerChatItem.value = chatItem;
    }

    function closeReactionPicker() {
        _cleanupReactionPickerDrag();
        reactionPickerChatItem.value = null;
        reactionPickerPos.value = null;
        reactionDragState.value = null;
    }

    function _cleanupReactionPickerDrag() {
        if (typeof reactionDragCleanup.value === "function") {
            try {
                reactionDragCleanup.value();
            } catch (e) {
                console.error(e);
            }
        }
        reactionDragCleanup.value = null;
        reactionDragState.value = null;
    }

    function onReactionPickerDragStart(e) {
        try {
            const evt = e?.touches?.[0] || e?.changedTouches?.[0] || e;
            const panel = reactionPickerPanel.value;
            if (!evt || !panel || typeof panel.getBoundingClientRect !== "function") {
                return;
            }
            if (typeof evt.clientX !== "number" || typeof evt.clientY !== "number") {
                return;
            }
            _cleanupReactionPickerDrag();
            const rect = panel.getBoundingClientRect();
            const dragState = {
                startX: evt.clientX,
                startY: evt.clientY,
                originX: rect.left,
                originY: rect.top,
            };
            reactionDragState.value = dragState;
            const onMove = (me) => {
                try {
                    if (!reactionDragState.value) {
                        return;
                    }
                    const mv = me?.touches?.[0] || me?.changedTouches?.[0] || me;
                    if (!mv || typeof mv.clientX !== "number" || typeof mv.clientY !== "number") {
                        return;
                    }
                    const dx = mv.clientX - reactionDragState.value.startX;
                    const dy = mv.clientY - reactionDragState.value.startY;
                    const panelEl = reactionPickerPanel.value;
                    if (!panelEl || typeof panelEl.getBoundingClientRect !== "function") {
                        return;
                    }
                    const pr = panelEl.getBoundingClientRect();
                    const nx = reactionDragState.value.originX + dx;
                    const ny = reactionDragState.value.originY + dy;
                    const { left, top } = clampFloatingToViewport(nx, ny, pr.width, pr.height);
                    reactionPickerPos.value = { x: left, y: top };
                    if (me?.cancelable && typeof me.preventDefault === "function") {
                        me.preventDefault();
                    }
                } catch (moveErr) {
                    console.error(moveErr);
                }
            };
            const onUp = () => {
                _cleanupReactionPickerDrag();
            };
            document.addEventListener("mousemove", onMove);
            document.addEventListener("mouseup", onUp);
            document.addEventListener("touchmove", onMove, { passive: false });
            document.addEventListener("touchend", onUp);
            document.addEventListener("touchcancel", onUp);
            reactionDragCleanup.value = () => {
                document.removeEventListener("mousemove", onMove);
                document.removeEventListener("mouseup", onUp);
                document.removeEventListener("touchmove", onMove);
                document.removeEventListener("touchend", onUp);
                document.removeEventListener("touchcancel", onUp);
                reactionDragState.value = null;
                reactionDragCleanup.value = null;
            };
        } catch (e) {
            console.error(e);
            _cleanupReactionPickerDrag();
        }
    }

    function onReactionPickerEmojiClick(event) {
        try {
            const emoji = event?.detail?.unicode;
            if (!emoji || typeof emoji !== "string" || !reactionPickerChatItem.value) {
                return;
            }
            const chatItem = reactionPickerChatItem.value;
            closeReactionPicker();
            void sendReactionEmojiFromMenu(chatItem, emoji);
        } catch (e) {
            console.error(e);
            closeReactionPicker();
        }
    }

    async function sendReactionEmojiFromMenu(chatItem, emoji) {
        try {
            messageContextMenu.show = false;
            closeReactionPicker();
            if (!chatItem?.lxmf_message || typeof emoji !== "string" || !emoji) {
                return;
            }
            const hash = chatItem.lxmf_message.hash;
            const destinationHash = props.selectedPeer?.destination_hash;
            if (!hash || !destinationHash) {
                return;
            }
            const flightKey = `${String(hash).toLowerCase()}:${emoji}`;
            if (reactionSendInFlight.value === flightKey) {
                return;
            }
            reactionSendInFlight.value = flightKey;
            const identityKey = _draftIdentityKey();
            const identityGeneration = conversationLive._identityGeneration || 0;
            try {
                const response = await window.api.post(apiPath("/lxmf-messages/reactions"), {
                    destination_hash: destinationHash,
                    target_message_hash: hash,
                    emoji,
                });
                if (
                    conversationLive._unmounted ||
                    (conversationLive._identityGeneration || 0) !== identityGeneration ||
                    _draftIdentityKey() !== identityKey ||
                    !_hexEqual(props.selectedPeer?.destination_hash, destinationHash)
                ) {
                    return;
                }
                const sender = props.myLxmfAddressHash || "";
                if (!Array.isArray(chatItem.lxmf_message.reactions)) {
                    chatItem.lxmf_message.reactions = [];
                }
                const senderKey = String(sender).toLowerCase();
                const existing = chatItem.lxmf_message.reactions.find(
                    (r) => String(r?.sender || "").toLowerCase() === senderKey && r?.emoji === emoji
                );
                const reactionHash = response?.data?.lxmf_message?.hash || null;
                if (existing) {
                    if (!existing.reactionHash && reactionHash) {
                        existing.reactionHash = reactionHash;
                    }
                } else {
                    chatItem.lxmf_message.reactions.push({
                        emoji,
                        sender,
                        reactionHash,
                    });
                }
                if (response?.data?.lxmf_message?.is_reaction) {
                    applyIncomingReaction(response.data.lxmf_message);
                }
            } finally {
                if (reactionSendInFlight.value === flightKey) {
                    reactionSendInFlight.value = null;
                }
            }
        } catch (e) {
            console.error(e);
            try {
                ToastUtils.error(t("messages.reaction_send_failed"));
            } catch (toastErr) {
                console.error(toastErr);
            }
        }
    }

    function onMessageContextMenu(event, chatItem, openedFromBubble = false) {
        // Long-press text selection on Android fires contextmenu after the
        // word is highlighted. Do not steal Copy for the app message menu.
        if (event && !shouldOpenCustomContextMenu(event)) {
            return;
        }
        if (event && typeof event.preventDefault === "function") {
            event.preventDefault();
        }
        if (event && typeof event.stopPropagation === "function") {
            event.stopPropagation();
        }

        messageContextMenu.chatItem = chatItem;
        messageContextMenu.openedFromBubble = openedFromBubble;
        messageContextMenu.justOpened = true;
        messageContextMenu.show = true;

        nextTick(() => {
            const menuWidth = 200;
            const menuHeight = 280;

            let x = event?.clientX ?? 0;
            let y = event?.clientY ?? 0;

            if (x + menuWidth > window.innerWidth) {
                x = window.innerWidth - menuWidth - 10;
            }
            if (y + menuHeight > window.innerHeight) {
                y = window.innerHeight - menuHeight - 10;
            }

            messageContextMenu.x = x;
            messageContextMenu.y = y;
            setTimeout(() => {
                messageContextMenu.justOpened = false;
            }, 50);
        });
    }

    async function showRawMessage(chatItem) {
        const lxmfMessage = chatItem?.lxmf_message;
        if (!lxmfMessage) {
            return;
        }
        const base = { ...lxmfMessage };
        // Open immediately with local data. The paper URI is optional and
        // must not block the modal behind a retried/slow request.
        rawMessageData.value = { ...base };
        isRawMessageModalOpen.value = true;
        const hash = lxmfMessage.hash;
        // Paper URIs sign as the sender, so inbound messages can never
        // produce one. The flag is unreliable on event payloads, so also
        // bail when the chat item or source hash says the peer sent it.
        const src = (lxmfMessage.source_hash || "").toLowerCase();
        const mine = (props.myLxmfAddressHash || "").toLowerCase();
        if (
            !hash ||
            _isPendingOutboundHash(hash) ||
            lxmfMessage.is_incoming ||
            chatItem.is_outbound === false ||
            (src && mine && src !== mine)
        ) {
            return;
        }
        try {
            const r = await window.api.get(apiPath(`/lxmf-messages/${hash}/uri`));
            const rawUri = r.data?.uri ?? null;
            if (rawUri && isRawMessageModalOpen.value && rawMessageData.value?.hash === hash) {
                rawMessageData.value = { ...rawMessageData.value, raw_uri: rawUri };
            }
        } catch {
            // URI stays absent. Raw view still works without it.
        }
    }

    conversationLive._outboundQueue = createOutboundQueue((job) => _executeOutboundSendJob(job));
    conversationLive._outboundJobsByPendingHash = new Map();
    conversationLive._retryingPendingHashes = new Set();
    return {
        ...composeSend,
        normalizeLxmfMessage,
        _hexEqual,
        onLxmfMessageReceived,
        _scheduleMarkSelectedPeerRead,
        onLxmfMessageCreated,
        onLxmfMessageUpdated,
        onLxmfMessageDeleted,
        applyPeerPathSnapshot,
        refreshPeerPath,
        getPeerPath,
        getPeerLxmfStampInfo,
        getPeerSignalMetrics,
        onDestinationPathClick,
        onStampInfoClick,
        onSignalMetricsClick,
        resetStaleConversationScrollSurface,
        clearFreshInboundFlowTimers,
        disconnectOpenConversationScrollObserver,
        cancelPendingScrollToBottom,
        _startOpenConversationScrollPin,
        scrollMessagesToBottom,
        isLxmfMessageInUi,
        getCustomDisplayName,
        updateCustomDisplayName,
        onConversationDeleted,
        onBanishHeaderClick,
        liftBanishmentFromMessageMenu,
        onChatItemClick,
        onOutboundImageClick,
        copyableMessagePlainText,
        copyMessageFromContextMenu,
        isMessageBodyTooLargeForDisplay,
        messageBodyCharCount,
        copyOversizedMessageBody,
        copyRawMessageModalContent,
        replyToMessage,
        cancelReply,
        scrollToMessage,
        getRepliedMessage,
        reactionReactorLabel,
        applyIncomingReaction,
        openReactionPicker,
        closeReactionPicker,
        _cleanupReactionPickerDrag,
        onReactionPickerDragStart,
        onReactionPickerEmojiClick,
        sendReactionEmojiFromMenu,
        onMessageContextMenu,
        showRawMessage,
        get _markReadQueued() {
            return conversationLive._markReadQueued;
        },
        get _markReadTarget() {
            return conversationLive._markReadTarget;
        },
        get _openConversationScrollPinTimer() {
            return conversationLive._openConversationScrollPinTimer;
        },
        get _outboundJobsByPendingHash() {
            return conversationLive._outboundJobsByPendingHash;
        },
        get _outboundQueue() {
            return conversationLive._outboundQueue;
        },
        get _retryingPendingHashes() {
            return conversationLive._retryingPendingHashes;
        },
    };
}
