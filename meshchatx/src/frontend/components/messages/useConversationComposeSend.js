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
import { normalizeLxmfMessage as normalizeLxmfMessageHelper } from "./conversationForwarders.js";
import { nextTick } from "vue";
import ToastUtils from "../../js/ToastUtils";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../../js/constants";

export function useConversationComposeSend(options = {}) {
    let _audioLoadTimer;
    let _audioLoadIdle;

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
        _hexEqual,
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
        isLxmfMessageInUi,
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
        normalizeLxmfMessage,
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
        scrollMessagesToBottom,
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

    function audioAttachmentWorkIsStale(peerHash, audioEpoch) {
        return (
            conversationLive._unmounted ||
            (conversationLive._audioEpoch || 0) !== audioEpoch ||
            !_hexEqual(props.selectedPeer?.destination_hash, peerHash)
        );
    }

    function revokeStaleAudioUrl(objectUrl) {
        if (typeof objectUrl === "string" && objectUrl.startsWith("blob:")) {
            try {
                URL.revokeObjectURL(objectUrl);
            } catch {
                /* ignore */
            }
        }
    }

    async function downloadAndDecodeAudio(chatItem) {
        if (isDownloadingAudio[chatItem.lxmf_message.hash]) return;

        const peerHash = props.selectedPeer?.destination_hash;
        const audioEpoch = conversationLive._audioEpoch || 0;
        isDownloadingAudio[chatItem.lxmf_message.hash] = true;
        try {
            // fetch audio bytes from api
            const response = await lxmfMessagesApi.getAttachmentAudio(chatItem.lxmf_message.hash, {
                responseType: "arraybuffer",
            });
            if (audioAttachmentWorkIsStale(peerHash, audioEpoch)) {
                return;
            }
            const audioBytes = response.data; // this will be an ArrayBuffer

            // ensure we have the bytes
            if (!audioBytes) {
                throw new Error("No audio bytes received");
            }

            // decode audio to blob url
            // note: decodeLxmfAudioFieldToBlobUrl expects a field object with audio_mode and audio_bytes
            const audioField = {
                audio_mode: chatItem.lxmf_message.fields.audio.audio_mode,
                audio_bytes: audioBytes,
            };

            const objectUrl = await decodeLxmfAudioFieldToBlobUrl(audioField);
            if (audioAttachmentWorkIsStale(peerHash, audioEpoch)) {
                revokeStaleAudioUrl(objectUrl);
                return;
            }
            if (objectUrl) {
                rememberAudioAttachment(chatItem.lxmf_message.hash, objectUrl);
            }
        } catch (e) {
            if (audioAttachmentWorkIsStale(peerHash, audioEpoch)) {
                return;
            }
            console.error("Failed to download or decode audio:", e);
            DialogUtils.alert(t("messages.failed_load_audio"));
        } finally {
            delete isDownloadingAudio[chatItem.lxmf_message.hash];
        }
    }

    function autoLoadAudioAttachments(items = null) {
        const scanItems = Array.isArray(items) ? items : chatItems.value;
        const pending = scanItems.filter(
            (chatItem) =>
                chatItem.lxmf_message.fields?.audio &&
                !lxmfMessageAudioAttachmentCache[chatItem.lxmf_message.hash] &&
                !isDownloadingAudio[chatItem.lxmf_message.hash]
        );
        // Fetch and decode in small idle chunks so opening a thread does not
        // burst a full page of audio downloads onto the main thread/network.
        cancelAutoLoadAudioAttachments();
        const runChunk = () => {
            _audioLoadTimer = null;
            const chunk = pending.splice(0, 2);
            for (const chatItem of chunk) {
                downloadAndDecodeAudio(chatItem);
            }
            if (pending.length > 0) {
                schedule();
            }
        };
        const schedule = () => {
            if (typeof requestIdleCallback === "function") {
                _audioLoadIdle = requestIdleCallback(runChunk, { timeout: 1500 });
                _audioLoadTimer = "idle";
            } else {
                _audioLoadTimer = setTimeout(runChunk, 60);
            }
        };
        if (pending.length > 0) {
            schedule();
        }
    }

    function cancelAutoLoadAudioAttachments() {
        if (_audioLoadTimer === "idle" && typeof cancelIdleCallback === "function") {
            cancelIdleCallback(_audioLoadIdle);
        } else if (typeof _audioLoadTimer === "number") {
            clearTimeout(_audioLoadTimer);
        }
        _audioLoadTimer = null;
        _audioLoadIdle = null;
    }

    function formatAttachmentSize(attachment, type) {
        if (attachment[`${type}_size`] !== undefined && attachment[`${type}_size`] !== null) {
            return formatBytes(attachment[`${type}_size`]);
        }
        if (attachment[`${type}_bytes`]) {
            return formatBase64Bytes(attachment[`${type}_bytes`]);
        }
        return "0 B";
    }

    function canMergeImageIntoImageStrip(chatItem) {
        const m = chatItem.lxmf_message;
        if (m.is_spam) return false;
        if (["cancelled", "failed", "rejected"].includes(m.state)) return false;
        if (!m.fields?.image) return false;
        if (m.reply_to_hash) return false;
        const c = (m.content || "").trim();
        if (c && !isLikelyMultiImagePlaceholderCaption(c)) return false;
        if (m.fields?.audio) return false;
        if (m.fields?.file_attachments?.length) return false;
        if (m.fields?.telemetry) return false;
        if (m.fields?.telemetry_stream) return false;
        if (m.fields?.commands?.length) return false;
        return true;
    }

    function isLikelyMultiImagePlaceholderCaption(text) {
        if (!text || text.includes("\n") || text.includes("\r")) return false;
        if (text.length > 240) return false;
        if (/[\\/]/.test(text)) return false;
        if (/[<>[\]{}]/.test(text)) return false;
        return /^[\w.\- ()#@%&!+,;=']+\.(png|jpe?g|gif|webp|bmp|heif|heic|avif|svg|ico)$/i.test(text.trim());
    }

    function shouldHideAutoImageCaption(chatItem) {
        const m = chatItem.lxmf_message;
        if (!m.fields?.image) return false;
        return isLikelyMultiImagePlaceholderCaption((m.content || "").trim());
    }

    function imageGroupSortedChron(items) {
        return [...items].sort((a, b) => {
            const ta = a.lxmf_message.timestamp ?? 0;
            const tb = b.lxmf_message.timestamp ?? 0;
            return ta - tb;
        });
    }

    function lxmfImageUrl(hash) {
        return apiPath(`/lxmf-messages/attachment/${hash}/image`);
    }

    function lxmfDataUrlFromOutboundJobImage(img) {
        if (!img?.image_bytes || typeof img.image_bytes !== "string") {
            return null;
        }
        const raw = (img.image_type || "png").toLowerCase().replace(/^image\//, "");
        let mime;
        if (raw === "jpg" || raw === "jpeg") {
            mime = "image/jpeg";
        } else if (raw === "png" || raw === "gif" || raw === "webp" || raw === "bmp") {
            mime = `image/${raw}`;
        } else if (raw === "webm") {
            mime = "video/webm";
        } else {
            return null;
        }
        return `data:${mime};base64,${img.image_bytes}`;
    }

    function pendingOutboundImageSrc(chatItem) {
        const prev = chatItem.lxmf_message?.fields?.image?._preview_url;
        if (prev) {
            return prev;
        }
        const h = chatItem.lxmf_message?.hash;
        if (typeof h === "string" && h.startsWith("pending-")) {
            return "";
        }
        return lxmfImageUrl(h);
    }

    function _isPendingOutboundHash(hash) {
        return typeof hash === "string" && hash.startsWith("pending-");
    }

    function _outboundPendingMatchKey(lxmfMessage) {
        if (!lxmfMessage) {
            return null;
        }
        const dest = (lxmfMessage.destination_hash || "").toLowerCase();
        const content = (lxmfMessage.content || "").trim();
        const reply = (lxmfMessage.reply_to_hash || "").toLowerCase();
        const image = lxmfMessage.fields?.image;
        let media = "";
        if (image && typeof image === "object") {
            media = `img:${image.image_type || ""}:${image.image_size || 0}`;
        }
        return `${dest}|${reply}|${content}|${media}`;
    }

    function _outboundPendingAlreadySatisfied(pendingMessage) {
        const pendingKey = _outboundPendingMatchKey(pendingMessage);
        if (!pendingKey) {
            return false;
        }
        return chatItems.value.some((item) => {
            if (!item.is_outbound) {
                return false;
            }
            const hash = item.lxmf_message?.hash;
            if (_isPendingOutboundHash(hash)) {
                return false;
            }
            return _outboundPendingMatchKey(item.lxmf_message) === pendingKey;
        });
    }

    function _hideRedundantOutboundPendingItems(items) {
        const realKeys = new Set();
        for (const item of items) {
            if (!item.is_outbound) {
                continue;
            }
            const hash = item.lxmf_message?.hash;
            if (_isPendingOutboundHash(hash)) {
                continue;
            }
            const key = _outboundPendingMatchKey(item.lxmf_message);
            if (key) {
                realKeys.add(key);
            }
        }
        return items.filter((item) => {
            if (!item.is_outbound) {
                return true;
            }
            const hash = item.lxmf_message?.hash;
            if (!_isPendingOutboundHash(hash)) {
                return true;
            }
            const key = _outboundPendingMatchKey(item.lxmf_message);
            return !key || !realKeys.has(key);
        });
    }

    function reconcileOutboundPendingPlaceholders(knownRealMessage) {
        const realKeys = new Set();
        if (knownRealMessage) {
            const key = _outboundPendingMatchKey(knownRealMessage);
            if (key) {
                realKeys.add(key);
            }
        }
        for (const item of chatItems.value) {
            if (!item.is_outbound) {
                continue;
            }
            const hash = item.lxmf_message?.hash;
            if (_isPendingOutboundHash(hash)) {
                continue;
            }
            const key = _outboundPendingMatchKey(item.lxmf_message);
            if (key) {
                realKeys.add(key);
            }
        }
        if (realKeys.size === 0) {
            return;
        }
        chatItems.value = chatItems.value.filter((item) => {
            if (!item.is_outbound) {
                return true;
            }
            const hash = item.lxmf_message?.hash;
            if (!_isPendingOutboundHash(hash)) {
                return true;
            }
            const key = _outboundPendingMatchKey(item.lxmf_message);
            return !key || !realKeys.has(key);
        });
        _invalidateDisplayGroupsCache();
    }

    function removePendingOutboundPlaceholder(hash) {
        if (!hash) {
            return;
        }
        conversationLive._outboundJobsByPendingHash.delete(hash);
        chatItems.value = chatItems.value.filter((item) => !_hexEqual(item.lxmf_message?.hash, hash));
        _invalidateDisplayGroupsCache();
    }

    function _failPendingOutboundPlaceholder(job, error) {
        let hash = job?.pendingHash;
        if (!job) {
            return;
        }
        const item = hash
            ? chatItems.value.find((chatItem) => chatItem.is_outbound && _hexEqual(chatItem.lxmf_message?.hash, hash))
            : null;
        if (!item?.lxmf_message) {
            if (hash) {
                // The bubble existed but is gone, for example the user
                // deleted it mid-send. Respect that and drop the job.
                removePendingOutboundPlaceholder(hash);
                return;
            }
            // Non-optimistic jobs (multi image, audio, files) never had a
            // sending bubble. Create the failed bubble now so the send is
            // not silently lost and retry can re-run the stored job.
            hash = `pending-${uuidv4()}`;
            job.pendingHash = hash;
            conversationLive._outboundJobsByPendingHash.set(hash, job);
            const pendingFields = {};
            if (job.images?.length > 0) {
                const previewUrl = job.imagePreviewUrls?.[0] || lxmfDataUrlFromOutboundJobImage(job.images[0]);
                pendingFields.image = {
                    image_type: job.images[0].image_type,
                    image_size: job.images[0].image_size,
                    _preview_url: previewUrl,
                };
            }
            const failedMessage = {
                hash,
                content: job.text,
                state: "failed",
                progress: 0,
                created_at: new Date().toISOString(),
                timestamp: Date.now() / 1000,
                destination_hash: job.destinationHash,
                source_hash: job.myLxmfAddressHash,
                method: job.deliveryMethod || "unknown",
                fields: Object.keys(pendingFields).length > 0 ? pendingFields : undefined,
                reply_to_hash: job.replyToHash,
                _pendingPathfinding: false,
            };
            const detail = error?.response?.data?.message || error?.message;
            if (detail) {
                failedMessage._send_error = String(detail);
            }
            _pushChatItem({
                type: "lxmf_message",
                lxmf_message: failedMessage,
                is_outbound: true,
            });
            _invalidateDisplayGroupsCache();
            nextTick(() => {
                scrollMessagesToBottom();
            });
            return;
        }
        const method = job?.deliveryMethod || item.lxmf_message.method || "unknown";
        item.lxmf_message.state = "failed";
        item.lxmf_message.method = method;
        item.lxmf_message.progress = 0;
        item.lxmf_message._pendingPathfinding = false;
        const detail = error?.response?.data?.message || error?.message;
        if (detail) {
            item.lxmf_message._send_error = String(detail);
        }
        _invalidateDisplayGroupsCache();
    }

    function removeAllPendingOutboundPlaceholdersForPeer(destinationHash, matchMessage = null) {
        if (!destinationHash) {
            return;
        }
        // When a real message is given only its own placeholder is removed.
        // Other in-flight sends for this peer must keep their bubble so a
        // later failure can still mark it failed and offer retry.
        const matchKey = matchMessage ? _outboundPendingMatchKey(matchMessage) : null;
        chatItems.value = chatItems.value.filter((item) => {
            const h = item.lxmf_message?.hash;
            if (
                item.is_outbound &&
                _isPendingOutboundHash(h) &&
                _hexEqual(item.lxmf_message?.destination_hash, destinationHash)
            ) {
                if (matchMessage) {
                    const key = _outboundPendingMatchKey(item.lxmf_message);
                    if (!key || key !== matchKey) {
                        return true;
                    }
                }
                conversationLive._outboundJobsByPendingHash.delete(h);
                return false;
            }
            return true;
        });
        _invalidateDisplayGroupsCache();
    }

    function removeFirstPendingOutboundPlaceholderForPeer(destinationHash) {
        removeAllPendingOutboundPlaceholdersForPeer(destinationHash);
    }

    function _absorbOutboundSendResponse(job, lxmfMessage) {
        removePendingOutboundPlaceholder(job?.pendingHash);
        if (job?.destinationHash && lxmfMessage) {
            removeAllPendingOutboundPlaceholdersForPeer(job.destinationHash, lxmfMessage);
        }
        reconcileOutboundPendingPlaceholders(lxmfMessage);
        if (lxmfMessage?.hash && !isLxmfMessageInUi(lxmfMessage.hash)) {
            _pushChatItem({
                type: "lxmf_message",
                lxmf_message: normalizeLxmfMessage(lxmfMessage, true),
                is_outbound: true,
            });
            _invalidateDisplayGroupsCache();
        }
    }

    function showOutboundTransferProgress(lxmfMessage) {
        if (!useConfigStore().outboundTransferProgressEnabled) {
            return false;
        }
        return outboundTransferProgressPercent(lxmfMessage) !== null;
    }

    function outboundTransferProgressPercent(lxmfMessage) {
        if (!lxmfMessage || lxmfMessage._pendingPathfinding) {
            return null;
        }
        const progress = Number(lxmfMessage.progress ?? 0);
        const state = lxmfMessage.state;
        if (state === "sending") {
            return Math.min(100, Math.max(0, Math.round(progress)));
        }
        if (progress > 0 && ["outbound", "generating"].includes(state)) {
            return Math.min(100, Math.max(0, Math.round(progress)));
        }
        return null;
    }

    function outboundSendingProgressLabel(lxmfMessage) {
        const pct = outboundTransferProgressPercent(lxmfMessage);
        return pct === null ? null : `${pct}%`;
    }

    function outboundTransferElapsedSeconds(lxmfMessage, chatItem) {
        void sendStatusUiMs.value;
        const createdAt = chatItem?.created_at || lxmfMessage?.created_at;
        if (!createdAt) {
            return 0;
        }
        const createdMs = new Date(createdAt).getTime();
        if (!createdMs) {
            return 0;
        }
        return Math.max(0, Math.floor((sendStatusUiMs.value - createdMs) / 1000));
    }

    function outboundTransferSpeedBytesPerSecond(lxmfMessage, chatItem) {
        const progress = Number(lxmfMessage?.progress ?? 0);
        const totalBytes = Utils.lxmfMessageTransferTotalBytes(lxmfMessage, (value) => base64ByteLength(value));
        const elapsedSeconds = outboundTransferElapsedSeconds(lxmfMessage, chatItem);
        if (totalBytes <= 0 || progress <= 0 || elapsedSeconds <= 0) {
            return 0;
        }
        const transferredBytes = (progress / 100) * totalBytes;
        return transferredBytes / elapsedSeconds;
    }

    function outboundTransferHopsLabel(lxmfMessage) {
        const hops = lxmfMessage?.path_hops_at_send;
        if (hops == null) {
            return null;
        }
        const count = Number(hops);
        if (!Number.isFinite(count)) {
            return null;
        }
        if (count === 1) {
            return t("messages.transfer_progress_hop_one");
        }
        return t("messages.transfer_progress_hops", { count });
    }

    function outboundTransferStatsLabel(lxmfMessage, chatItem) {
        void useConfigStore().outboundTransferProgressEnabled;
        if (!showOutboundTransferProgress(lxmfMessage)) {
            return null;
        }
        const bytesPerSecond = outboundTransferSpeedBytesPerSecond(lxmfMessage, chatItem);
        const parts = [Utils.formatBytesPerSecond(bytesPerSecond)];
        const hopsLabel = outboundTransferHopsLabel(lxmfMessage);
        if (hopsLabel) {
            parts.push(hopsLabel);
        }
        parts.push(Utils.formatCountupDuration(outboundTransferElapsedSeconds(lxmfMessage, chatItem)));
        return parts.join(" · ");
    }

    function outboundSendingStatusTooltip(lxmfMessage) {
        if (!lxmfMessage) {
            return "";
        }
        const synthetic = { is_outbound: true, lxmf_message: lxmfMessage };
        if (!showRichOutboundPendingUi(synthetic)) {
            return t("messages.sending_ellipsis");
        }
        if (lxmfMessage._pendingPathfinding) {
            return t("messages.outbound_pathfinding_tooltip");
        }
        if (lxmfMessage.solving_stamps) {
            return t("messages.outbound_solving_stamps");
        }
        if (lxmfMessage.method === "propagated") {
            if (lxmfMessage.state === "sending" && (lxmfMessage.progress ?? 0) > 0) {
                return t("messages.outbound_pending_propagation_with_progress", {
                    progress: Number(lxmfMessage.progress).toFixed(0),
                });
            }
            if (["sending", "outbound", "generating"].includes(lxmfMessage.state)) {
                return t("messages.outbound_pending_propagation");
            }
        }
        if (lxmfMessage.state === "generating") {
            return t("messages.outbound_preparing_message");
        }
        if (lxmfMessage.state === "sending" && (lxmfMessage.progress ?? 0) > 0) {
            return t("messages.outbound_sending_with_progress", {
                progress: Number(lxmfMessage.progress).toFixed(0),
            });
        }
        if (lxmfMessage.state === "sending") {
            return t("messages.sending_ellipsis");
        }
        return t("messages.outbound_pending");
    }

    function outboundSentStatusTitle(lxmfMessage) {
        return outboundBubbleStatusTitle(lxmfMessage);
    }

    function outboundBubbleStatusIconName(lxmfMessage) {
        return resolveOutboundBubbleStatusIconName(lxmfMessage);
    }

    function outboundBubbleStatusTitle(lxmfMessage) {
        const key = resolveOutboundBubbleStatusTitleKey(lxmfMessage);
        return key ? t(key) : "";
    }

    function isOutboundWaitingBubble(chatItem) {
        return Boolean(chatItem?.is_outbound && chatItem?.lxmf_message?._pendingPathfinding);
    }

    function pickTextColorForBubbleBackground(hex) {
        const lum = _hexRelativeLuminance(hex);
        if (lum == null) {
            return "#111827";
        }
        return lum > 0.45 ? "#111827" : "#ffffff";
    }

    return {
        downloadAndDecodeAudio,
        autoLoadAudioAttachments,
        cancelAutoLoadAudioAttachments,
        formatAttachmentSize,
        canMergeImageIntoImageStrip,
        isLikelyMultiImagePlaceholderCaption,
        shouldHideAutoImageCaption,
        imageGroupSortedChron,
        lxmfImageUrl,
        lxmfDataUrlFromOutboundJobImage,
        pendingOutboundImageSrc,
        _isPendingOutboundHash,
        _outboundPendingMatchKey,
        _outboundPendingAlreadySatisfied,
        _hideRedundantOutboundPendingItems,
        reconcileOutboundPendingPlaceholders,
        removePendingOutboundPlaceholder,
        _failPendingOutboundPlaceholder,
        removeAllPendingOutboundPlaceholdersForPeer,
        removeFirstPendingOutboundPlaceholderForPeer,
        _absorbOutboundSendResponse,
        showOutboundTransferProgress,
        outboundTransferProgressPercent,
        outboundSendingProgressLabel,
        outboundTransferElapsedSeconds,
        outboundTransferSpeedBytesPerSecond,
        outboundTransferHopsLabel,
        outboundTransferStatsLabel,
        outboundSendingStatusTooltip,
        outboundSentStatusTitle,
        outboundBubbleStatusIconName,
        outboundBubbleStatusTitle,
        isOutboundWaitingBubble,
        pickTextColorForBubbleBackground,
    };
}
