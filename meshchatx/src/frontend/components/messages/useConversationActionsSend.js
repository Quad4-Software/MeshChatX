// SPDX-License-Identifier: 0BSD

import GlobalEmitter from "../../js/GlobalEmitter";
import { showDeliveryHelptips } from "../../js/HelptipUtils.js";
import { shouldShowDeliveryHelptips } from "../../js/helptipPolicy.js";
import { documentIsHidden } from "../../js/idlePower.js";
import {
    lxmfContactResolvedIcon as lxmfContactResolvedIconHelper,
    lxmfDeliveryDestinationHexFromContact as lxmfDeliveryDestinationHexFromContactHelper,
} from "./lxmf/contactDisplay.js";
import MarkdownRenderer from "../../js/MarkdownRenderer";
import { applyRelayShareLink, findRelayUriInContent, parseRelayUri } from "../../js/relayLinkUtils.js";
import {
    isOpportunisticDeferredDelivery as isOpportunisticDeferredDeliveryStatus,
    lxmfStateWouldRegress,
    outboundBubbleStatusIconName as resolveOutboundBubbleStatusIconName,
    outboundBubbleStatusTitleKey as resolveOutboundBubbleStatusTitleKey,
} from "../../js/outboundMessageStatus.js";
import { uuidv4 } from "../../libs/uuid.js";
import {
    contentFingerprint,
    getCachedTranslation,
    putCachedTranslation,
} from "../../js/translation/messageTranslationCache.js";
import * as lxmfMessagesApi from "../../js/api/lxmfMessages.js";

import { useConfigStore } from "../../js/stores/configStore";
import { useUnreadStore } from "../../js/stores/unreadStore";
import { useIdentityStore } from "../../js/stores/identityStore";
import Utils from "../../js/Utils";
import { copyTextToClipboard, copyImageBlobToClipboard, readTextFromClipboard } from "../../js/clipboardUtils.js";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";
import { MESSAGE_BODY_MAX_DISPLAY_CHARS, isStringTooLargeForInlineDisplay } from "../../js/messageDisplayLimits.js";
import {
    MAX_CODEC2_DECODED_RAW_BYTES,
    MAX_CODEC2_ENCODED_BYTES,
    MAX_CODEC2_WAV_BYTES,
    MAX_OPUS_ATTACHMENT_BYTES,
    assertByteLengthAtMost,
} from "../../js/codec2DecodeLimits.js";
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
import { nextTick } from "vue";
import ToastUtils from "../../js/ToastUtils";
import { handleRichHtmlLinkClick } from "../../js/NomadRichHtmlLinks.js";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../../js/constants";

export function useConversationActionsSend(options = {}) {
    let _sendMessageChain;

    const {
        conversationLive,
        LXMF_DIRECT_DELIVERY_TRANSFER_LIMIT_BYTES,
        SEND_OVERSIZED_CONFIRM_BYTES,
        _absorbOutboundSendResponse,
        _bubbleTranslateSourcePreview,
        _buildDisplayGroupsNewestFirst,
        _cleanupReactionPickerDrag,
        _displayGroupsCacheSignature,
        _draftIdentityKey,
        _failPendingOutboundPlaceholder,
        _hexEqual,
        _hideRedundantOutboundPendingItems,
        _invalidateDisplayGroupsCache,
        _isPendingOutboundHash,
        _maybeAutoTranslateIncoming,
        _maybeShowDeliveryHelptips,
        _messageTranslationCacheScope,
        _outboundPendingAlreadySatisfied,
        _outboundPendingMatchKey,
        _peerTranslatePrefsKey,
        _persistPeerTranslatePrefs,
        _pushChatItem,
        _readPeerTranslatePrefs,
        _rebuildDisplayGroupsCache,
        _scheduleMarkSelectedPeerRead,
        _startOpenConversationScrollPin,
        _trimChatWindowTail,
        addContact,
        addFilesToMessage,
        addGifFromLibrary,
        addNewLine,
        addStickerFromLibrary,
        addStrangerAsContact,
        adjustTextareaHeight,
        applyComposeTranslation,
        applyIncomingReaction,
        applyPeerPathSnapshot,
        attachPastedOrDroppedImageFiles,
        autoLoadAudioAttachments,
        autoTranslateLoadedInbound,
        base64ByteLength,
        bubbleMessageBodyFontSizePx,
        canMergeImageIntoImageStrip,
        canSaveMessageImageAsGif,
        canSendMessage,
        canTranslateMessageBubbleFromMenu,
        cancelAutoLoadAudioAttachments,
        cancelPendingScrollToBottom,
        cancelReply,
        cancelSendingMessage,
        chatItems,
        checkIfSelectedPeerBlocked,
        checkIfStrangerPeer,
        checkTranslator,
        clearFileInput,
        clearFreshInboundFlowTimers,
        close,
        closeLocationActionMenu,
        closeMobileAttachmentMenu,
        closeReactionPicker,
        closeTranslateTargetModal,
        collectImageFilesFromDataTransfer,
        composeSourceLangForTranslate,
        composerOverlay,
        composerOverlayHeight,
        confirmTranslateTargetModal,
        contacts,
        conversationPeerHeader,
        copyHash,
        copyMapShareUri,
        copyMessageFromContextMenu,
        copyOversizedMessageBody,
        copyRawMessageModalContent,
        copyRelayShareUri,
        copyableMessagePlainText,
        defaultBubbleTranslateTargetForModal,
        defaultTranslateTargetForModal,
        deliveryHelptipCache,
        disconnectOpenConversationScrollObserver,
        downloadAndDecodeAudio,
        emit,
        enableNextSendAsCommandOrRequest,
        findConversation,
        formatAttachmentSize,
        formatBase64Bytes,
        formatBytes,
        formatDateDividerLabel,
        formatDestinationHash,
        formatTimeAgo,
        generatePaperMessageFromComposition,
        getCustomDisplayName,
        getMessageInfoLines,
        getMessagesScrollElement,
        getParsedItems,
        getPeerLxmfStampInfo,
        getPeerPath,
        getPeerSignalMetrics,
        getRepliedMessage,
        gifImageUrl,
        handleComposeAddress,
        handleComposeInputDown,
        handleComposeInputUp,
        hasFileAttachments,
        hasMessageBubble,
        hasRenderableContent,
        hasTranslator,
        hydrateBubbleTranslationsFromCache,
        imageGroupSortedChron,
        initialLoad,
        insertEmojiAtCaret,
        isFileOnlyMessage,
        isImageOnlyMessage,
        isLikelyMultiImagePlaceholderCaption,
        isLxmfMessageInUi,
        isMessageBodyTooLargeForDisplay,
        isOutboundWaitingBubble,
        isPaperMessageModalOpen,
        isShareContactModalOpen,
        isStrangerPeer,
        isTelemetryOnly,
        keyboardInsetPx,
        lastDraftIdentityKey,
        liftBanishmentFromMessageMenu,
        loadPrevious,
        loadUserGifs,
        loadUserStickers,
        locationSettingsToastAction,
        lxmfAudioModeToCodec2ModeMap,
        lxmfDataUrlFromOutboundJobImage,
        lxmfImageUrl,
        lxmfMessageAudioAttachmentCache,
        lxmfMessageAudioAttachmentOrder,
        markConversationAsRead,
        messageBodyCharCount,
        messageBubbleTranslation,
        messageContextMenu,
        mimeToGifType,
        mimeToStickerType,
        newMessageAudio,
        newMessageDeliveryMethod,
        newMessageFiles,
        newMessageImageUrls,
        newMessageImages,
        newMessageTelemetry,
        newMessageText,
        normalizeLxmfMessage,
        normalizeSidebandCommandKey,
        now,
        onAnnounceEvent,
        onBanishHeaderClick,
        onChatItemClick,
        onComposeEnterPressed,
        onComposeInputBlur,
        onComposeNewMessageEvent,
        onComposeSubmit,
        onComposerImageDragLeave,
        onComposerImageDragOver,
        onComposerImageDrop,
        onComposerSendClick,
        onContactUpdatedForBanner,
        onConversationDeleted,
        onDestinationPathClick,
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
        onLxmfMessageCreated,
        onLxmfMessageCreatedEvent,
        onLxmfMessageDeleted,
        onLxmfMessageDeletedEvent,
        onLxmfMessageReceived,
        onLxmfMessageStateUpdatedEvent,
        onLxmfMessageUpdated,
        onMessageContextMenu,
        onMessagePaste,
        onMessagesScroll,
        onMobileAttachFiles,
        onMobileAttachImageQuality,
        onMobileAttachVideo,
        onMobileRequestLocation,
        onMobileShareLocation,
        onMobileTranslate,
        onOutboundImageClick,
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
        onWebsocketReconnected,
        openBubbleTranslateFromContextMenu,
        openConversationPopout,
        openLXMFAddress,
        openMapShareFromParsed,
        openReactionPicker,
        openRelayShareFromParsed,
        outboundBubbleStatusIconName,
        outboundBubbleStatusTitle,
        outboundSendingProgressLabel,
        outboundSendingStatusTooltip,
        outboundSentStatusTitle,
        outboundTransferElapsedSeconds,
        outboundTransferHopsLabel,
        outboundTransferProgressPercent,
        outboundTransferSpeedBytesPerSecond,
        outboundTransferStatsLabel,
        paperMessageHash,
        pasteFromClipboard,
        pathfinderInProgress,
        peerHeaderCompact,
        peerHeaderResizeObserver,
        peerPathSnapshot,
        pendingOutboundImageSrc,
        pickTextColorForBubbleBackground,
        propagationNodeStatus,
        propagationSyncResult,
        propagationSyncState,
        props,
        reactionReactorLabel,
        reconcileOutboundPendingPlaceholders,
        refreshPeerPath,
        removeAllPendingOutboundPlaceholdersForPeer,
        removeFileAttachment,
        removeFirstPendingOutboundPlaceholderForPeer,
        removeImageAttachment,
        removePendingOutboundPlaceholder,
        replyToMessage,
        replyingTo,
        requestLocation,
        resetStaleConversationScrollSurface,
        resolveRoute,
        resolveRouter,
        retryAllFailedOrCancelledMessages,
        retrySendingMessage,
        revokeNewMessageAudioPreview,
        saveDraft,
        saveMessageImageToGifs,
        saveMessageImageToStickers,
        scrollMessagesToBottom,
        scrollToMessage,
        selectComposeSuggestion,
        selectRequestLocation,
        selectSendLocation,
        selectedPeerChatItems,
        sendCommandOrRequest,
        sendReactionEmojiFromMenu,
        sendStatusTickInterval,
        sendStatusUiMs,
        shareLocation,
        shouldHideAutoImageCaption,
        showOutboundTransferProgress,
        showRawMessage,
        softResyncOpenConversation,
        stickerImageUrl,
        stickerTypeMaxBytes,
        t,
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
        uploadGifFiles,
        uploadStickerImageFiles,
        usesThemeOutboundBubbleColor,
        viewLocationOnMap,
        warnOnStrangerLinksEnabled,
    } = options;

    async function deleteChatItem(chatItem, shouldConfirm = true) {
        try {
            // ask user to confirm deleting message
            if (shouldConfirm && !(await DialogUtils.confirm(t("messages.delete_message_confirm")))) {
                return;
            }

            // make sure it's an lxmf message
            if (chatItem.type !== "lxmf_message") {
                return;
            }

            // delete lxmf message from server
            const hash = chatItem.lxmf_message.hash;
            if (!_isPendingOutboundHash(hash)) {
                await window.api.delete(apiPath(`/lxmf-messages/${hash}`));
            }

            conversationLive._outboundJobsByPendingHash.delete(hash);
            // remove lxmf message from chat items using hash, as other pending items might not have an id yet
            chatItems.value = chatItems.value.filter((item) => {
                return !_hexEqual(item.lxmf_message?.hash, hash);
            });
            _invalidateDisplayGroupsCache();
        } catch {
            // do nothing if failed to delete message
        }
    }

    async function openShareContactModal() {
        try {
            const response = await window.api.get(apiPath("/telephone/contacts"));
            contacts.value = response.data?.contacts ?? (Array.isArray(response.data) ? response.data : []);

            if (contacts.value.length === 0) {
                ToastUtils.info(t("messages.no_contacts_telephone"));
                return;
            }

            isShareContactModalOpen.value = true;
        } catch (e) {
            console.error(e);
            ToastUtils.error(t("messages.failed_load_contacts"));
        }
    }

    function shareContact(contact) {
        let sharedString = `Contact: ${contact.name} <${contact.remote_identity_hash}>`;
        if (contact.lxmf_address) sharedString += ` [LXMF: ${contact.lxmf_address}]`;
        if (contact.lxst_address) sharedString += ` [LXST: ${contact.lxst_address}]`;
        const icon = lxmfContactResolvedIcon(contact);
        if (icon.iconName) {
            // Hex colours only. Anything else is dropped rather than sent.
            const hex = (v) => (/^#[0-9a-f]{3,8}$/i.test(String(v || "").trim()) ? String(v).trim() : "");
            const fg = hex(icon.foreground);
            const bg = hex(icon.background);
            sharedString += ` [ICON: ${icon.iconName}${fg ? `;${fg}` : ""}${bg ? `;${bg}` : ""}]`;
        }
        newMessageText.value = sharedString;
        isShareContactModalOpen.value = false;
        sendMessage();
    }

    function lxmfDeliveryDestinationHexFromContact(contact) {
        return lxmfDeliveryDestinationHexFromContactHelper(contact);
    }

    function lxmfContactResolvedIcon(contact) {
        return lxmfContactResolvedIconHelper(contact, props.conversations);
    }

    function shareAsPaperMessage(chatItem) {
        paperMessageHash.value = chatItem.lxmf_message.hash;
        isPaperMessageModalOpen.value = true;
    }

    function clearComposeAfterEnqueue() {
        newMessageText.value = "";
        if (props.selectedPeer) {
            saveDraft(props.selectedPeer.destination_hash, lastDraftIdentityKey.value || _draftIdentityKey());
        }
        newMessageImages.value = [];
        newMessageImageUrls.value = [];
        revokeNewMessageAudioPreview();
        newMessageAudio.value = null;
        newMessageTelemetry.value = null;
        newMessageFiles.value = [];
        clearFileInput();
        replyingTo.value = null;
    }

    function composeOutboundPayloadByteSize() {
        let total = (newMessageText.value || "").length;
        for (const file of newMessageFiles.value) {
            total += file?.size ?? 0;
        }
        for (const image of newMessageImages.value) {
            total += image?.size ?? 0;
        }
        if (newMessageAudio.value?.audio_blob) {
            total += newMessageAudio.value.audio_blob.size ?? 0;
        }
        return total;
    }

    function composeAttachmentExceedsDirectDeliveryLimit(byteSize) {
        return (byteSize ?? 0) > LXMF_DIRECT_DELIVERY_TRANSFER_LIMIT_BYTES;
    }

    async function refuseComposeAttachmentOverDirectDeliveryLimit(byteSize) {
        if (!composeAttachmentExceedsDirectDeliveryLimit(byteSize)) {
            return false;
        }
        await DialogUtils.alert(
            t("messages.send_exceeds_delivery_limit", {
                max: formatBytes(LXMF_DIRECT_DELIVERY_TRANSFER_LIMIT_BYTES),
            })
        );
        return true;
    }

    async function ensureComposeWithinOutboundLimits() {
        const totalMessageSize = composeOutboundPayloadByteSize();
        if (totalMessageSize > LXMF_DIRECT_DELIVERY_TRANSFER_LIMIT_BYTES) {
            await DialogUtils.alert(
                t("messages.send_exceeds_delivery_limit", {
                    max: formatBytes(LXMF_DIRECT_DELIVERY_TRANSFER_LIMIT_BYTES),
                })
            );
            return false;
        }
        if (totalMessageSize > SEND_OVERSIZED_CONFIRM_BYTES) {
            if (
                !(await DialogUtils.confirm(
                    t("messages.send_oversized_confirm", { size: formatBytes(totalMessageSize) })
                ))
            ) {
                return false;
            }
        }
        return true;
    }

    async function buildOutboundJobSnapshot() {
        const destinationHash = props.selectedPeer.destination_hash;
        const deliveryMethod = newMessageDeliveryMethod.value;
        const text = newMessageText.value;
        const replyToHash = replyingTo.value?.lxmf_message?.hash || null;
        const replyQuotedContent =
            (replyingTo.value && getRepliedMessage(replyingTo.value.lxmf_message?.hash)?.content) || null;

        if (!(await ensureComposeWithinOutboundLimits())) {
            return null;
        }

        const fields = {};

        if (newMessageTelemetry.value) {
            fields["telemetry"] = newMessageTelemetry.value;
        }

        if (newMessageFiles.value.length > 0) {
            const fileAttachments = [];
            for (const file of newMessageFiles.value) {
                fileAttachments.push({
                    file_name: file.name,
                    file_size: file.size,
                    file_bytes: Utils.arrayBufferToBase64(await file.arrayBuffer()),
                });
            }
            fields["file_attachments"] = fileAttachments;
        }

        const images = [];
        if (newMessageImages.value.length > 0) {
            for (const image of newMessageImages.value) {
                images.push({
                    image_type: image.type.replace("image/", ""),
                    image_size: image.size,
                    image_bytes: Utils.arrayBufferToBase64(await image.arrayBuffer()),
                    name: image.name,
                });
            }
        }

        if (newMessageAudio.value) {
            fields["audio"] = {
                audio_mode: newMessageAudio.value.audio_mode,
                audio_size: newMessageAudio.value.audio_blob?.size ?? 0,
                audio_bytes: Utils.arrayBufferToBase64(await newMessageAudio.value.audio_blob.arrayBuffer()),
            };
        }

        const canOptimisticPending =
            newMessageFiles.value.length === 0 &&
            newMessageAudio.value == null &&
            newMessageTelemetry.value == null &&
            newMessageImages.value.length <= 1;

        return {
            destinationHash,
            deliveryMethod,
            text,
            fields,
            images,
            imagePreviewUrls: [...newMessageImageUrls.value],
            replyToHash,
            replyQuotedContent,
            myLxmfAddressHash: props.myLxmfAddressHash,
            canOptimisticPending,
            cancelKey: _outboundPendingMatchKey({
                destination_hash: destinationHash,
                content: text,
                reply_to_hash: replyToHash,
                fields,
            }),
        };
    }

    async function sendMessage() {
        if (!canSendMessage.value) {
            return;
        }
        if (!props.selectedPeer) {
            return;
        }
        // Pin the peer this send was started for. A queued click must not
        // snapshot a cleared composer or a different peer's restored draft.
        const composePeerHash = props.selectedPeer.destination_hash;
        _sendMessageChain = (_sendMessageChain || Promise.resolve()).then(() =>
            _enqueueOutboundFromCompose(composePeerHash)
        );
        await _sendMessageChain;
    }

    function isSelfLxmfDestination(peerHash) {
        if (!peerHash || typeof peerHash !== "string") {
            return false;
        }
        const mine = (props.myLxmfAddressHash || "").toLowerCase();
        const identity = (props.config?.identity_hash || "").toLowerCase();
        const peer = peerHash.toLowerCase();
        return (mine && peer === mine) || (identity && peer === identity);
    }

    async function _enqueueOutboundFromCompose(composePeerHash) {
        try {
            // Silently drop queued sends whose composer was cleared or
            // whose peer changed while they waited behind an earlier send.
            if (
                !composePeerHash ||
                !_hexEqual(props.selectedPeer?.destination_hash, composePeerHash) ||
                !canSendMessage.value
            ) {
                return;
            }
            const job = await buildOutboundJobSnapshot();
            if (!job) {
                return;
            }
            // The snapshot awaits file/image/audio reads. Bail if the peer
            // changed while they were in flight so jobs never mix peers.
            if (!_hexEqual(props.selectedPeer?.destination_hash, composePeerHash)) {
                return;
            }
            conversationLive._outboundQueue.enqueue(job);
            if (isSelfLxmfDestination(job.destinationHash)) {
                ToastUtils.info(t("messages.self_notes_toast"));
            }
            emit("outbound-compose-enqueued", {
                peerHash: job.destinationHash,
                previewText: job.text,
                title: "",
                fields: job.fields || {},
                pendingHash: job.pendingHash,
            });
            clearComposeAfterEnqueue();
            nextTick(() => {
                adjustTextareaHeight();
                scrollMessagesToBottom();
            });
        } catch (e) {
            console.error(e);
            const msg = e?.response?.data?.message ?? e?.message ?? "failed to prepare message";
            DialogUtils.alert(msg);
        }
    }

    async function _executeOutboundSendJob(job) {
        try {
            if (job.cancelled || job.dropped || conversationLive._unmounted) {
                return;
            }
            job.pendingHash = null;
            if (job.canOptimisticPending) {
                const pendingHash = `pending-${uuidv4()}`;
                job.pendingHash = pendingHash;
                conversationLive._outboundJobsByPendingHash.set(pendingHash, job);
                const pendingFields = {};
                if (job.images.length > 0) {
                    const previewUrl = job.imagePreviewUrls[0] || lxmfDataUrlFromOutboundJobImage(job.images[0]);
                    pendingFields.image = {
                        image_type: job.images[0].image_type,
                        image_size: job.images[0].image_size,
                        _preview_url: previewUrl,
                    };
                }
                const needsPathfinding = pathNeedsRefresh(peerPathSnapshot.value);
                const pendingMessage = {
                    hash: pendingHash,
                    content: job.text,
                    state: "sending",
                    progress: 0,
                    created_at: new Date().toISOString(),
                    timestamp: Date.now() / 1000,
                    destination_hash: job.destinationHash,
                    source_hash: job.myLxmfAddressHash,
                    fields: Object.keys(pendingFields).length > 0 ? pendingFields : undefined,
                    reply_to_hash: job.replyToHash,
                    _pendingPathfinding: needsPathfinding,
                };
                if (!_outboundPendingAlreadySatisfied(pendingMessage)) {
                    _pushChatItem({
                        type: "lxmf_message",
                        lxmf_message: pendingMessage,
                        is_outbound: true,
                    });
                    _invalidateDisplayGroupsCache();
                }
                nextTick(() => {
                    scrollMessagesToBottom();
                });
            }

            if (job.cancelled || job.dropped) {
                removePendingOutboundPlaceholder(job.pendingHash);
                return;
            }

            const outboundJobAborted = () => job.cancelled || job.dropped || conversationLive._unmounted;

            // Warm a stale/missing path before the blocking backend path wait.
            // Propagated delivery needs the preferred propagation node path.
            if (job.deliveryMethod === "propagated") {
                const propHash = useConfigStore().config?.lxmf_preferred_propagation_node_destination_hash;
                if (propHash && typeof propHash === "string" && propHash.length === 32) {
                    try {
                        await warmPathIfNeeded(window.api, propHash, null);
                    } catch (pathError) {
                        console.error(pathError);
                    }
                    if (outboundJobAborted()) {
                        removePendingOutboundPlaceholder(job.pendingHash);
                        return;
                    }
                }
            } else {
                try {
                    await warmPathIfNeeded(window.api, job.destinationHash, peerPathSnapshot.value);
                    if (outboundJobAborted()) {
                        removePendingOutboundPlaceholder(job.pendingHash);
                        return;
                    }
                    await refreshPeerPath({ warm: false });
                } catch (pathError) {
                    console.error(pathError);
                }
                if (outboundJobAborted()) {
                    removePendingOutboundPlaceholder(job.pendingHash);
                    return;
                }
            }

            if (outboundJobAborted()) {
                removePendingOutboundPlaceholder(job.pendingHash);
                return;
            }

            if (job.images.length === 0) {
                const response = await window.api.post(apiPath("/lxmf-messages/send"), {
                    delivery_method: job.deliveryMethod,
                    lxmf_message: {
                        destination_hash: job.destinationHash,
                        content: job.text,
                        reply_to_hash: job.replyToHash,
                        reply_quoted_content: job.replyQuotedContent || null,
                        fields: job.fields,
                    },
                });

                if (job.cancelled) {
                    await _cancelOutboundByHash(response.data.lxmf_message.hash);
                    removePendingOutboundPlaceholder(job.pendingHash);
                    return;
                }
                if (job.dropped || conversationLive._unmounted) {
                    // The view went away mid-send. The backend already
                    // accepted the message so it must not be cancelled.
                    return;
                }
                job.messageHash = response.data.lxmf_message.hash;
                _absorbOutboundSendResponse(job, response.data.lxmf_message);
            } else {
                const firstImage = job.images[0];
                const firstFields = {
                    ...job.fields,
                    image: { image_type: firstImage.image_type, image_bytes: firstImage.image_bytes },
                };

                const response = await window.api.post(apiPath("/lxmf-messages/send"), {
                    delivery_method: job.deliveryMethod,
                    lxmf_message: {
                        destination_hash: job.destinationHash,
                        content: job.text,
                        reply_to_hash: job.replyToHash,
                        reply_quoted_content: job.replyQuotedContent || null,
                        fields: firstFields,
                    },
                });

                if (job.cancelled) {
                    await _cancelOutboundByHash(response.data.lxmf_message.hash);
                    removePendingOutboundPlaceholder(job.pendingHash);
                    return;
                }
                if (job.dropped || conversationLive._unmounted) {
                    // Accepted by the backend. Leave it sent.
                    return;
                }
                job.messageHash = response.data.lxmf_message.hash;
                _absorbOutboundSendResponse(job, response.data.lxmf_message);

                for (let i = 1; i < job.images.length; i++) {
                    if (job.cancelled || job.dropped || conversationLive._unmounted) {
                        break;
                    }
                    const image = job.images[i];
                    const subsequentFields = {
                        image: { image_type: image.image_type, image_bytes: image.image_bytes },
                    };

                    try {
                        const subResponse = await window.api.post(apiPath("/lxmf-messages/send"), {
                            delivery_method: job.deliveryMethod,
                            lxmf_message: {
                                destination_hash: job.destinationHash,
                                content: "",
                                fields: subsequentFields,
                            },
                        });

                        if (!isLxmfMessageInUi(subResponse.data.lxmf_message.hash)) {
                            _pushChatItem({
                                type: "lxmf_message",
                                lxmf_message: normalizeLxmfMessage(subResponse.data.lxmf_message, true),
                                is_outbound: true,
                            });
                            _invalidateDisplayGroupsCache();
                        }
                    } catch (subError) {
                        console.error(`Failed to send image ${i + 1}:`, subError);
                        // Surface the lost image as a retryable failed
                        // bubble instead of a toast that forgets it. The
                        // synthetic single image job carries the bytes so
                        // retry can re-send them.
                        const failedImageJob = {
                            destinationHash: job.destinationHash,
                            deliveryMethod: job.deliveryMethod,
                            text: "",
                            fields: {},
                            images: [{ ...image }],
                            imagePreviewUrls: job.imagePreviewUrls?.[i] ? [job.imagePreviewUrls[i]] : [],
                            replyToHash: null,
                            replyQuotedContent: null,
                            myLxmfAddressHash: job.myLxmfAddressHash,
                            canOptimisticPending: false,
                            cancelKey: null,
                            cancelled: false,
                            dropped: false,
                            messageHash: null,
                            pendingHash: null,
                        };
                        _failPendingOutboundPlaceholder(failedImageJob, subError);
                    }
                }
            }

            scrollMessagesToBottom();
            refreshPeerPath({ warm: false });
        } catch (e) {
            _failPendingOutboundPlaceholder(job, e);
            const message = e.response?.data?.message || t("messages.failed_send_message");
            DialogUtils.alert(message);
            await _maybeShowDeliveryHelptips(job.destinationHash, "send_failed", {
                diagnostics: e.response?.data?.diagnostics,
                status: e.response?.status,
                message,
            });
            console.log(e);
        }
    }

    async function _cancelOutboundByHash(messageHash) {
        if (!messageHash || _isPendingOutboundHash(messageHash)) {
            return;
        }
        try {
            const response = await window.api.post(apiPath(`/lxmf-messages/${messageHash}/cancel`));
            const lxmfMessage = response.data.lxmf_message;
            if (lxmfMessage) {
                onLxmfMessageUpdated(lxmfMessage);
            }
        } catch (e) {
            console.error(e);
        }
    }

    return {
        deleteChatItem,
        openShareContactModal,
        shareContact,
        lxmfDeliveryDestinationHexFromContact,
        lxmfContactResolvedIcon,
        shareAsPaperMessage,
        clearComposeAfterEnqueue,
        composeOutboundPayloadByteSize,
        composeAttachmentExceedsDirectDeliveryLimit,
        refuseComposeAttachmentOverDirectDeliveryLimit,
        ensureComposeWithinOutboundLimits,
        buildOutboundJobSnapshot,
        sendMessage,
        isSelfLxmfDestination,
        _enqueueOutboundFromCompose,
        _executeOutboundSendJob,
        _cancelOutboundByHash,
        get _sendMessageChain() {
            return _sendMessageChain;
        },
    };
}
