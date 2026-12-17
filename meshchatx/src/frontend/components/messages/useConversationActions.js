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
import { useConversationActionsSend } from "./useConversationActionsSend.js";

export function useConversationActions(options = {}) {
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

    const actionsSend = useConversationActionsSend({
        ...options,
        _maybeShowDeliveryHelptips,
    });

    let _audioDecodeInFlight;
    let translationServiceModulePromise = null;

    function loadTranslationService() {
        if (!translationServiceModulePromise) {
            translationServiceModulePromise = import("../../js/TranslationService.js").catch((err) => {
                translationServiceModulePromise = null;
                throw err;
            });
        }
        return translationServiceModulePromise;
    }

    function updateKeyboardInset() {
        const vv = conversationLive._visualViewport;
        if (!vv || typeof window === "undefined") {
            keyboardInsetPx.value = 0;
            return;
        }
        const inset = Math.round(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
        keyboardInsetPx.value = inset > 48 ? inset : 0;
    }

    function clearAudioAttachmentCache() {
        const cache = lxmfMessageAudioAttachmentCache || {};
        for (const url of Object.values(cache)) {
            if (typeof url === "string" && url.startsWith("blob:")) {
                try {
                    URL.revokeObjectURL(url);
                } catch {
                    /* ignore */
                }
            }
        }
        for (const key of Object.keys(lxmfMessageAudioAttachmentCache)) {
            delete lxmfMessageAudioAttachmentCache[key];
        }
        lxmfMessageAudioAttachmentOrder.value = [];
    }

    function rememberAudioAttachment(hash, objectUrl) {
        if (!hash || !objectUrl) {
            return;
        }
        const maxEntries = 50;
        const cache = lxmfMessageAudioAttachmentCache;
        const order = lxmfMessageAudioAttachmentOrder.value;
        if (cache[hash] && cache[hash] !== objectUrl) {
            try {
                URL.revokeObjectURL(cache[hash]);
            } catch {
                /* ignore */
            }
        }
        cache[hash] = objectUrl;
        const existing = order.indexOf(hash);
        if (existing >= 0) {
            order.splice(existing, 1);
        }
        order.push(hash);
        while (order.length > maxEntries) {
            const evictHash = order.shift();
            const evictUrl = cache[evictHash];
            delete cache[evictHash];
            if (typeof evictUrl === "string" && evictUrl.startsWith("blob:")) {
                try {
                    URL.revokeObjectURL(evictUrl);
                } catch {
                    /* ignore */
                }
            }
        }
    }

    function isMeshChatXAndroid() {
        return (
            window.MeshChatXAndroid &&
            typeof window.MeshChatXAndroid.getPlatform === "function" &&
            window.MeshChatXAndroid.getPlatform() === "android"
        );
    }

    function androidNativeWavAttachmentAllowed() {
        const b = window.MeshChatXAndroid;
        if (!b || typeof b.startNativeWavAttachment !== "function") {
            return false;
        }
        if (typeof b.isNativeWavAttachmentAvailable === "function") {
            return b.isNativeWavAttachmentAvailable() === true;
        }
        if (typeof b.isNativePcmAudioAvailable === "function") {
            return b.isNativePcmAudioAvailable() === true;
        }
        return true;
    }

    function setupPeerHeaderResizeObserver() {
        teardownPeerHeaderResizeObserver();
        const root = conversationPeerHeader.value;
        const el = root && root.$el ? root.$el : root;
        if (!el || typeof ResizeObserver === "undefined") {
            return;
        }
        const threshold = 820;
        const apply = (width) => {
            peerHeaderCompact.value = width > 0 && width < threshold;
        };
        peerHeaderResizeObserver.value = new ResizeObserver((entries) => {
            const w = entries[0]?.contentRect?.width ?? 0;
            apply(w);
        });
        peerHeaderResizeObserver.value.observe(el);
        apply(el.clientWidth);
    }

    function teardownPeerHeaderResizeObserver() {
        if (peerHeaderResizeObserver.value) {
            peerHeaderResizeObserver.value.disconnect();
            peerHeaderResizeObserver.value = null;
        }
    }

    function bindComposerOverlayObserver() {
        const el = composerOverlay.value;
        if (!el || !conversationLive._composerOverlayObserver) {
            return;
        }
        conversationLive._composerOverlayObserver.disconnect();
        conversationLive._composerOverlayObserver.observe(el);
        composerOverlayHeight.value = el.offsetHeight || composerOverlayHeight.value;
    }

    function renderMarkdown(text) {
        return MarkdownRenderer.render(text);
    }

    async function handleMessageClick(event) {
        const hex32 = /^[a-fA-F0-9]{32}$/;
        const routeName = resolveRoute().meta.isPopout ? "nomadnetwork-popout" : "nomadnetwork";
        handleRichHtmlLinkClick(event, {
            onNomadUrl: (url) => {
                const [hash, ...pathParts] = url.split(":");
                const path = pathParts.join(":");
                if (!hex32.test(hash)) {
                    return;
                }
                resolveRouter().push({
                    name: routeName,
                    params: { destinationHash: hash },
                    query: { path: path },
                });
            },
            onLxmfAddress: (address) => {
                resolveRouter().push({
                    name: "messages",
                    params: { destinationHash: address },
                });
            },
            openExternalHttp: async (safeHttp) => {
                if (isStrangerPeer.value && warnOnStrangerLinksEnabled.value) {
                    const proceed = await DialogUtils.confirm(
                        t("messages.stranger_link_open_confirm", { url: safeHttp })
                    );
                    if (!proceed) {
                        return;
                    }
                }
                window.open(safeHttp, "_blank", "noopener,noreferrer");
            },
            onGeo: (geoText) => {
                openGeoOnMap(geoText);
            },
            onRrcUrl: (uri) => {
                openRelayShareFromParsed(parseRelayUri(uri));
            },
        });
    }

    async function openGeoOnMap(geoText) {
        try {
            const { resolveGeoText } = await import("../../js/geoLinkify.js");
            const point = await resolveGeoText(geoText);
            if (!point) {
                ToastUtils.error(t("map.geo_parse_failed"));
                return;
            }
            resolveRouter().push({
                name: "map",
                query: {
                    lat: point.lat.toFixed(6),
                    lon: point.lon.toFixed(6),
                    zoom: "12",
                    label: String(geoText).trim(),
                },
            });
        } catch {
            ToastUtils.error(t("map.geo_parse_failed"));
        }
    }

    async function updatePropagationNodeStatus() {
        try {
            const response = await window.api.get(apiPath("/lxmf/propagation-node/status"));
            propagationNodeStatus.value = response.data.propagation_node_status;
        } catch {
            // do nothing on error
        }
    }

    function onPropagationSyncState(payload) {
        propagationSyncState.value = payload?.syncing ? "syncing" : null;
        propagationSyncResult.value = payload?.result ?? null;
    }

    async function syncPropagationNode() {
        GlobalEmitter.emit(EMITTER_EVENTS.SYNC_PROPAGATION_NODE);
    }

    async function copyMyAddress() {
        const ok = await copyTextToClipboard(props.myLxmfAddressHash);
        if (ok) {
            ToastUtils.success(t("messages.address_copied"));
        } else {
            ToastUtils.error(t("messages.clipboard_write_unavailable"));
        }
    }

    function focusComposeInput() {
        nextTick(() => {
            const input = document.getElementById("compose-input");
            if (input) {
                input.focus();
            }
        });
    }

    async function fetchContacts() {
        try {
            const response = await window.api.get(apiPath("/telephone/contacts"));
            contacts.value = response.data?.contacts ?? (Array.isArray(response.data) ? response.data : []);
        } catch (e) {
            console.log("Failed to fetch contacts:", e);
        }
    }

    function normalizedLocaleCode(loc) {
        if (loc == null) {
            return "en";
        }
        const s = String(loc);
        const t = s.split(/[-_]/)[0] || s;
        const c = t.toLowerCase();
        if (c.length < 2) {
            return "en";
        }
        return c.slice(0, 2);
    }

    function _readSavedTranslateTargetLang() {
        let v;
        try {
            v =
                localStorage.getItem(STORAGE_KEYS.TRANSLATE_TARGET_LANG) ||
                localStorage.getItem(STORAGE_KEYS.COMPOSE_TRANSLATE_TARGET_LANG);
        } catch {
            v = null;
        }
        if (!v) {
            return null;
        }
        return String(v).toLowerCase().slice(0, 8);
    }

    function _persistTranslateTargetLang(targetLang) {
        const t = String(targetLang || "")
            .toLowerCase()
            .slice(0, 8);
        if (!t) {
            return;
        }
        try {
            localStorage.setItem(STORAGE_KEYS.TRANSLATE_TARGET_LANG, t);
            localStorage.setItem(STORAGE_KEYS.COMPOSE_TRANSLATE_TARGET_LANG, t);
        } catch {
            /* empty */
        }
    }

    function canShowCachedBubbleTranslation(chatItem) {
        if (!chatItem || chatItem.lxmf_message?.is_reaction) {
            return false;
        }
        const t = copyableMessagePlainText(chatItem);
        if (!t) {
            return false;
        }
        if (isMessageBodyTooLargeForDisplay(chatItem)) {
            return false;
        }
        return true;
    }

    async function applyBubbleMessageTranslation(chatItem, targetPair, options = {}) {
        const hash = chatItem?.lxmf_message?.hash;
        const text = copyableMessagePlainText(chatItem);
        if (!hash || !text) {
            return;
        }
        if (!hasTranslator.value) {
            return;
        }
        const pair = String(targetPair).toLowerCase().slice(0, 4);
        const source = pair.slice(0, 2);
        const target = pair.slice(2, 4);
        const scope = _messageTranslationCacheScope();
        const contentFp = contentFingerprint(text);
        if (scope) {
            const cached = await getCachedTranslation({
                scope,
                messageHash: hash,
                pair,
                contentFp,
            });
            if (cached?.translatedText) {
                messageBubbleTranslation[hash] = {
                    loading: false,
                    showOriginal: false,
                    translatedText: cached.translatedText,
                    resolvedSourceLang: cached.resolvedSourceLang || source,
                    targetLang: cached.targetLang || target,
                    source: "",
                };
                return;
            }
        }
        messageBubbleTranslation[hash] = {
            loading: true,
            showOriginal: false,
            translatedText: "",
            resolvedSourceLang: source,
            targetLang: target,
            source: "",
        };
        try {
            const TranslationService = await loadTranslationService();
            const result = await TranslationService.translate({
                from: source,
                to: target,
                text,
            });
            const translatedText = result?.target?.text || "";
            messageBubbleTranslation[hash] = {
                loading: false,
                showOriginal: false,
                translatedText,
                resolvedSourceLang: source,
                targetLang: target,
                source: "",
            };
            if (scope && translatedText) {
                await putCachedTranslation({
                    scope,
                    messageHash: hash,
                    pair,
                    contentFp,
                    translatedText,
                    targetLang: target,
                    resolvedSourceLang: source,
                });
            }
        } catch (e) {
            delete messageBubbleTranslation[hash];
            console.error("Translation failed:", e);
            if (!options.silent) {
                ToastUtils.error(t("messages.translation_failed"));
            }
        }
    }

    function _hexToRgb(hex) {
        const s = String(hex ?? "")
            .trim()
            .replace(/^#/, "");
        if (s.length !== 6 || !/^[0-9a-fA-F]{6}$/.test(s)) {
            return null;
        }
        return {
            r: parseInt(s.slice(0, 2), 16),
            g: parseInt(s.slice(2, 4), 16),
            b: parseInt(s.slice(4, 6), 16),
        };
    }

    function _hexRelativeLuminance(hex) {
        const rgb = _hexToRgb(hex);
        if (!rgb) {
            return null;
        }
        const toLinear = (c) => {
            const x = c / 255;
            return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
        };
        const R = toLinear(rgb.r);
        const G = toLinear(rgb.g);
        const B = toLinear(rgb.b);
        return 0.2126 * R + 0.7152 * G + 0.0722 * B;
    }

    function waitingBubbleBorderForHex(hex) {
        const lum = _hexRelativeLuminance(hex);
        if (lum == null) {
            return "1px solid rgba(15, 23, 42, 0.12)";
        }
        return lum > 0.45 ? "1px solid rgba(15, 23, 42, 0.12)" : "1px solid rgba(255, 255, 255, 0.14)";
    }

    function isOutboundSendingBusy(chatItem) {
        const m = chatItem?.lxmf_message;
        if (!chatItem?.is_outbound || !m) {
            return false;
        }
        return ["outbound", "sending", "generating"].includes(m.state);
    }

    function isOutboundPendingForUi(chatItem) {
        const m = chatItem?.lxmf_message;
        if (!chatItem?.is_outbound || !m) {
            return false;
        }
        if (m._pendingPathfinding) {
            return true;
        }
        return ["outbound", "sending", "generating"].includes(m.state);
    }

    function canCancelOutboundSend(chatItem) {
        if (!chatItem?.is_outbound || !chatItem.lxmf_message?.hash) {
            return false;
        }
        if (_isPendingOutboundHash(chatItem.lxmf_message.hash)) {
            return true;
        }
        return isOutboundPendingForUi(chatItem);
    }

    function isOutboundResendable(chatItem) {
        const m = chatItem?.lxmf_message;
        if (!chatItem?.is_outbound || !m) {
            return false;
        }
        const state = m.state;
        if (["delivered", "rejected"].includes(state)) {
            return false;
        }
        if (["failed", "cancelled"].includes(state)) {
            return true;
        }
        // Undelivered rows that stopped moving: live objects get retried
        // by LXMF, but a dead row (lost receipt, restarted backend, or a
        // demoted state) sits in a progress state forever with no
        // recourse. Show retry once the message is old enough to be stale.
        const ts = typeof m.timestamp === "number" ? m.timestamp * 1000 : Date.parse(m.created_at ?? "");
        return ts > 0 && Date.now() - ts > 5 * 60 * 1000;
    }

    function isOutboundSendEscalated(chatItem) {
        const m = chatItem?.lxmf_message;
        if (!chatItem?.is_outbound || !m) {
            return false;
        }
        if (!isOutboundPendingForUi(chatItem)) {
            return false;
        }
        const created = m.created_at ? new Date(m.created_at).getTime() : 0;
        if (!created) {
            return false;
        }
        return sendStatusUiMs.value - created >= 3000;
    }

    function showRichOutboundPendingUi(chatItem) {
        if (useConfigStore().detailedOutboundSendStatus) {
            return true;
        }
        return isOutboundSendEscalated(chatItem);
    }

    function _shouldTickOutboundSendStatusUi() {
        return selectedPeerChatItems.value.some((item) => isOutboundPendingForUi(item));
    }

    function _scheduleOutboundSendStatusTick() {
        if (sendStatusTickInterval.value) {
            clearInterval(sendStatusTickInterval.value);
            sendStatusTickInterval.value = null;
        }
        if (!_shouldTickOutboundSendStatusUi() || documentIsHidden()) {
            return;
        }
        sendStatusUiMs.value = Date.now();
        sendStatusTickInterval.value = setInterval(() => {
            sendStatusUiMs.value = Date.now();
        }, 1000);
    }

    function isThemeOutboundBubble(chatItem) {
        if (!chatItem?.is_outbound) {
            return false;
        }
        const st = chatItem.lxmf_message?.state;
        if (["cancelled", "failed"].includes(st)) {
            return false;
        }
        return usesThemeOutboundBubbleColor.value;
    }

    function outboundBubbleSurfaceClass(chatItem) {
        if (!chatItem?.is_outbound) {
            return "";
        }
        if (["cancelled", "failed"].includes(chatItem.lxmf_message.state)) {
            return "";
        }
        if (chatItem.lxmf_message.is_spam) {
            return "";
        }
        if (chatItem.lxmf_message?._pendingPathfinding) {
            return "";
        }
        if (!usesThemeOutboundBubbleColor.value) {
            return "shadow-xs";
        }
        return "shadow-xs bg-sem-bubble-outbound/10 text-sem-fg border border-sem-bubble-outbound/25 dark:bg-sem-bubble-outbound/15";
    }

    function outboundBubbleFooterTimeClass(chatItem) {
        if (!chatItem.is_outbound) {
            return "text-sem-fg-muted";
        }
        if (isOutboundWaitingBubble(chatItem)) {
            return "text-sem-fg-muted";
        }
        if (isThemeOutboundBubble(chatItem)) {
            return "text-sem-bubble-outbound";
        }
        return "text-white";
    }

    function outboundSendingStatusIconClass(chatItem) {
        if (isOutboundWaitingBubble(chatItem)) {
            return "text-sem-fg-muted";
        }
        if (isThemeOutboundBubble(chatItem)) {
            return "text-sem-bubble-outbound";
        }
        return "text-white";
    }

    function outboundReplySnippetTitleClass(chatItem) {
        if (!chatItem.is_outbound) {
            return "text-sem-info/80";
        }
        if (isOutboundWaitingBubble(chatItem)) {
            return "text-sem-fg";
        }
        if (isThemeOutboundBubble(chatItem)) {
            return "text-sem-bubble-outbound";
        }
        return "text-white/80";
    }

    function outboundAttachmentCaptionClass(chatItem) {
        if (!chatItem.is_outbound) {
            return "text-sem-fg-muted";
        }
        if (isOutboundWaitingBubble(chatItem)) {
            return "text-sem-fg-muted";
        }
        if (isThemeOutboundBubble(chatItem)) {
            return "text-sem-bubble-outbound";
        }
        return "text-white";
    }

    function outboundBubbleDeliveredIconClass(chatItem) {
        if (isThemeOutboundBubble(chatItem)) {
            return "text-sem-bubble-outbound";
        }
        return "text-white/85";
    }

    function outboundBubbleSentCheckIconClass(chatItem) {
        if (isThemeOutboundBubble(chatItem)) {
            return "text-sem-bubble-outbound";
        }
        return "text-white";
    }

    function outboundBubblePendingCheckIconClass(chatItem) {
        if (isThemeOutboundBubble(chatItem)) {
            return "text-sem-bubble-outbound opacity-50";
        }
        return "text-white opacity-50";
    }

    function outboundEmbeddedCardClass(chatItem) {
        if (!chatItem?.is_outbound) {
            return "";
        }
        if (isThemeOutboundBubble(chatItem)) {
            return "bg-sem-bubble-outbound/10 text-sem-fg border-sem-bubble-outbound/30 hover:bg-sem-bubble-outbound/15";
        }
        return "bg-sem-surface/20 text-white border-white/20 hover:bg-sem-surface/30";
    }

    function outboundEmbeddedSecondaryTextClass(chatItem) {
        if (!chatItem?.is_outbound) {
            return "";
        }
        if (isThemeOutboundBubble(chatItem)) {
            return "text-sem-bubble-outbound/75";
        }
        return "text-white/60";
    }

    function outboundExpandedActionsShellClass(chatItem) {
        if (!chatItem?.is_outbound) {
            return "border-sem-border bg-sem-surface-muted";
        }
        if (isThemeOutboundBubble(chatItem)) {
            return "border-sem-bubble-outbound/20 bg-sem-bubble-outbound/5";
        }
        return "border-white/20 bg-sem-surface/10";
    }

    function outboundMessageMenuButtonClass(chatItem) {
        if (!chatItem?.is_outbound) {
            return "text-sem-fg-muted hover:text-sem-fg";
        }
        if (isThemeOutboundBubble(chatItem)) {
            return "text-sem-bubble-outbound";
        }
        return "text-white/90 hover:text-white";
    }

    function outboundMessageMenuButtonHoverClass(chatItem) {
        if (!chatItem?.is_outbound) {
            return "hover:bg-sem-surface-muted hover:bg-sem-surface-muted";
        }
        if (isThemeOutboundBubble(chatItem)) {
            return "hover:bg-sem-bubble-outbound/10";
        }
        return "hover:bg-sem-surface/20";
    }

    function outboundBubbleStatusHoverTitle(lxmfMessage) {
        if (!lxmfMessage) {
            return "";
        }
        const synthetic = { is_outbound: true, lxmf_message: lxmfMessage };
        if (!showRichOutboundPendingUi(synthetic)) {
            return t("messages.sending_ellipsis");
        }
        if (lxmfMessage._pendingPathfinding) {
            return t("messages.outbound_pathfinding_short");
        }
        if (lxmfMessage.solving_stamps) {
            return t("messages.outbound_solving_stamps_short");
        }
        if (lxmfMessage.state === "generating") {
            return t("messages.outbound_preparing_message_short");
        }
        if (lxmfMessage.state === "sending" && (lxmfMessage.progress ?? 0) > 0) {
            return t("messages.outbound_sending_with_progress", {
                progress: Number(lxmfMessage.progress).toFixed(0),
            });
        }
        if (lxmfMessage.state === "sending") {
            return t("messages.outbound_sending_short");
        }
        if (lxmfMessage.state === "outbound") {
            if (lxmfMessage.method === "propagated") {
                return t("messages.outbound_pending_propagation");
            }
            return t("messages.outbound_outbound_short");
        }
        return outboundSendingStatusTooltip(lxmfMessage);
    }

    function outboundBubbleFailedTitle(lxmfMessage) {
        if (!lxmfMessage) {
            return "";
        }
        if (lxmfMessage.state === "rejected") {
            return "Rejected";
        }
        if (lxmfMessage.state === "cancelled") {
            return "Cancelled";
        }
        if (lxmfMessage.method === "opportunistic") {
            return t("messages.opportunistic_deferred_tooltip");
        }
        const peerHash = lxmfMessage?.destination_hash || props.selectedPeer?.destination_hash;
        const cached = peerHash ? deliveryHelptipCache[(peerHash || "").toLowerCase()] : null;
        if (cached?.firstTipLine) {
            return cached.firstTipLine;
        }
        return t("messages.failed_waiting_announce_tooltip");
    }

    async function _maybeShowDeliveryHelptips(peerHash, failureKind, options = {}) {
        const cfg = props.config ?? useConfigStore().config;
        if (!shouldShowDeliveryHelptips(cfg)) {
            return;
        }
        try {
            const result = await showDeliveryHelptips({
                api: window.api,
                peerHash,
                failureKind,
                diagnostics: options.diagnostics,
                status: options.status,
                message: options.message,
                config: cfg,
                i18n: (key, params) => t(key, params),
            });
            if (result?.firstTipLine && peerHash) {
                deliveryHelptipCache[peerHash.toLowerCase()] = result;
            }
        } catch (e) {
            console.log(e);
        }
    }

    function isOpportunisticDeferredDelivery(lxmfMessage) {
        return isOpportunisticDeferredDeliveryStatus(lxmfMessage);
    }

    async function warmPathToPeer() {
        await refreshPeerPath({ warm: true });
    }

    async function runPathFinderQuickRequest() {
        const hash = props.selectedPeer?.destination_hash;
        if (!hash || pathfinderInProgress.value) {
            return;
        }
        pathfinderInProgress.value = true;
        try {
            let snapshot = peerPathSnapshot.value;
            if (!snapshot) {
                snapshot = await fetchPeerPathSnapshot(window.api, hash);
                applyPeerPathSnapshot(snapshot, hash);
            }
            if (!pathNeedsRefresh(snapshot)) {
                ToastUtils.info(t("messages.path_already_available"));
                return;
            }
            await runDestinationPathFinder(window.api, hash, "quick");
            ToastUtils.success(t("nomadnet.path_finder_request_sent"));
            await refreshPeerPath({ warm: false });
        } catch (e) {
            console.error("path finder quick request failed", e);
            ToastUtils.error(t("nomadnet.path_finder_failed"));
        } finally {
            pathfinderInProgress.value = false;
        }
    }

    async function runPathFinderForceFind() {
        const hash = props.selectedPeer?.destination_hash;
        if (!hash || pathfinderInProgress.value) {
            return;
        }
        pathfinderInProgress.value = true;
        try {
            const { path } = await runDestinationPathFinder(window.api, hash, "force", {
                forceTimeout: 15,
            });
            if (path) {
                ToastUtils.success(t("nomadnet.path_finder_found"));
                applyPeerPathSnapshot(
                    normalizePathSnapshot({ path, path_stale: false, path_unresponsive: false }),
                    hash
                );
            } else {
                ToastUtils.error(t("nomadnet.path_finder_not_found"));
                await refreshPeerPath({ warm: false });
            }
        } catch (e) {
            console.error("path finder force find failed", e);
            ToastUtils.error(t("nomadnet.path_finder_failed"));
        } finally {
            pathfinderInProgress.value = false;
        }
    }

    async function runPathFinderDropAndRequest() {
        const hash = props.selectedPeer?.destination_hash;
        if (!hash || pathfinderInProgress.value) {
            return;
        }
        pathfinderInProgress.value = true;
        try {
            await runDestinationPathFinder(window.api, hash, "drop_then_request", {
                onDropPathError: (e) => console.warn("drop-path failed (continuing)", e),
            });
            ToastUtils.success(t("nomadnet.path_finder_dropped_and_requested"));
            await refreshPeerPath({ warm: false });
        } catch (e) {
            console.error("path finder drop+request failed", e);
            ToastUtils.error(t("nomadnet.path_finder_failed"));
        } finally {
            pathfinderInProgress.value = false;
        }
    }

    function imageGroupGalleryUrls(items) {
        return imageGroupSortedChron(items).map((it) => lxmfImageUrl(it.lxmf_message.hash));
    }

    async function downloadFileFromBase64(fileName, fileBytesBase64) {
        DownloadUtils.downloadFromBase64(fileName, fileBytesBase64);
    }

    async function downloadLxmfFileAttachment(chatItem, fileIndex) {
        const msg = chatItem?.lxmf_message;
        const attachments = msg?.fields?.file_attachments;
        if (!msg?.hash || !Array.isArray(attachments) || fileIndex < 0 || fileIndex >= attachments.length) {
            return;
        }
        const attachment = attachments[fileIndex];
        const fileName = attachment.file_name || "download";
        try {
            const response = await lxmfMessagesApi.getAttachmentFile(msg.hash, {
                params: { file_index: fileIndex },
                responseType: "arraybuffer",
            });
            await DownloadUtils.downloadFromApiResponse(response, fileName);
        } catch (e) {
            console.error(e);
            ToastUtils.error(t("common.error"));
        }
    }

    function notifyImageSaved(fileName, saved) {
        const path = saved && typeof saved.path === "string" ? saved.path : "";
        const message = path
            ? t("messages.image_saved_to", { name: fileName, path })
            : t("messages.image_saved", { name: fileName });
        const action =
            path && typeof window.desktop?.showPathInFolder === "function"
                ? {
                      label: t("rncp.show_in_folder"),
                      handler: () => {
                          window.desktop.showPathInFolder(path);
                      },
                  }
                : null;
        ToastUtils.show(message, "success", 8000, null, action);
    }

    async function downloadMessageImage(chatItem) {
        messageContextMenu.show = false;
        const msg = chatItem?.lxmf_message;
        const img = msg?.fields?.image;
        if (!msg?.hash || !img) {
            return;
        }
        const rawType = String(img.image_type || "png")
            .replace(/^image\//, "")
            .toLowerCase();
        const ext = rawType === "jpeg" ? "jpg" : rawType || "png";
        const fileName = `image-${msg.hash.slice(0, 8)}.${ext}`;
        try {
            let saved;
            if (img.image_bytes) {
                saved = await DownloadUtils.downloadFromBase64(fileName, img.image_bytes);
            } else {
                const response = await lxmfMessagesApi.getAttachmentImage(msg.hash, {
                    responseType: "arraybuffer",
                });
                saved = await DownloadUtils.downloadFromApiResponse(response, fileName);
            }
            notifyImageSaved(fileName, saved);
        } catch (e) {
            console.error(e);
            ToastUtils.error(t("common.error"));
        }
    }

    async function resolveMessageImageBlob(chatItem) {
        const msg = chatItem?.lxmf_message;
        const img = msg?.fields?.image;
        if (!msg?.hash || !img) {
            return null;
        }
        const rawType = String(img.image_type || "png")
            .replace(/^image\//, "")
            .toLowerCase();
        const mimeExt = rawType === "jpg" ? "jpeg" : rawType || "png";
        const mime = `image/${mimeExt}`;
        if (img.image_bytes) {
            const bytes = base64ToArrayBuffer(img.image_bytes);
            return new Blob([bytes], { type: mime });
        }
        const response = await lxmfMessagesApi.getAttachmentImage(msg.hash, {
            responseType: "arraybuffer",
        });
        const headerType = response?.headers?.["content-type"] || response?.headers?.["Content-Type"];
        const type =
            typeof headerType === "string" && headerType.startsWith("image/") ? headerType.split(";")[0] : mime;
        return new Blob([response.data], { type });
    }

    async function copyMessageImageToClipboard(chatItem) {
        messageContextMenu.show = false;
        try {
            const blob = await resolveMessageImageBlob(chatItem);
            if (!blob) {
                return;
            }
            const ok = await copyImageBlobToClipboard(blob);
            if (!ok) {
                ToastUtils.error(t("messages.clipboard_write_unavailable"));
                return;
            }
            ToastUtils.success(t("messages.image_copied_to_clipboard"));
        } catch (e) {
            console.error(e);
            ToastUtils.error(t("common.error"));
        }
    }

    async function processAudioForSelectedPeerChatItems() {
        if (!_audioDecodeInFlight) {
            _audioDecodeInFlight = new Set();
        }
        for (const chatItem of selectedPeerChatItems.value) {
            const hash = chatItem.lxmf_message?.hash;
            // skip if no audio, or if audio bytes are missing (must be downloaded manually)
            if (!chatItem.lxmf_message?.fields?.audio || !chatItem.lxmf_message.fields.audio.audio_bytes) {
                continue;
            }

            // skip if audio already cached or another run is decoding it
            if (lxmfMessageAudioAttachmentCache[hash] || _audioDecodeInFlight.has(hash)) {
                continue;
            }

            // decode audio to blob url
            _audioDecodeInFlight.add(hash);
            try {
                const objectUrl = await decodeLxmfAudioFieldToBlobUrl(chatItem.lxmf_message.fields.audio);
                if (!objectUrl) {
                    continue;
                }

                rememberAudioAttachment(hash, objectUrl);
            } finally {
                _audioDecodeInFlight.delete(hash);
            }
        }
    }

    async function decodeLxmfAudioFieldToBlobUrl(audioField) {
        try {
            // get audio mode and audio bytes from audio field
            const audioMode = audioField.audio_mode;
            const audioBytes = audioField.audio_bytes;

            // handle opus: AM_OPUS_OGG
            if (audioMode === 0x10) {
                return decodeOpusAudioToBlobUrl(audioField.audio_bytes);
            }

            // determine codec2 mode, or skip if unknown
            const codecMode = lxmfAudioModeToCodec2ModeMap[audioMode];
            if (!codecMode) {
                console.log("unsupported audio mode: " + audioMode);
                return null;
            }

            // convert to uint8 array
            let encoded;
            if (typeof audioBytes === "string") {
                encoded = base64ToArrayBuffer(audioBytes);
            } else {
                encoded = new Uint8Array(audioBytes);
            }
            encoded = assertByteLengthAtMost(encoded, MAX_CODEC2_ENCODED_BYTES);

            // decode codec2 audio
            const decoded = assertByteLengthAtMost(
                await Codec2Lib.runDecode(codecMode, encoded),
                MAX_CODEC2_DECODED_RAW_BYTES
            );

            // convert decoded codec2 to wav audio
            const wavAudio = assertByteLengthAtMost(await Codec2Lib.rawToWav(decoded), MAX_CODEC2_WAV_BYTES);

            // create blob from wav audio
            const blob = new Blob([wavAudio], {
                type: "audio/wav",
            });

            // create object url for blob
            return URL.createObjectURL(blob);
        } catch (e) {
            // failed to decode lxmf audio field
            console.log(e);
            return null;
        }
    }

    async function decodeOpusAudioToBlobUrl(audioBytes) {
        try {
            // convert to uint8 array
            let opusAudioBytes;
            if (typeof audioBytes === "string") {
                opusAudioBytes = base64ToArrayBuffer(audioBytes);
            } else {
                opusAudioBytes = new Uint8Array(audioBytes);
            }
            opusAudioBytes = assertByteLengthAtMost(opusAudioBytes, MAX_OPUS_ATTACHMENT_BYTES);

            // create blob from opus audio
            const blob = new Blob([opusAudioBytes], {
                type: "audio/opus",
            });

            // create object url for blob
            return URL.createObjectURL(blob);
        } catch (e) {
            // failed to decode opus audio
            console.log(e);
            return null;
        }
    }

    function base64ToArrayBuffer(base64) {
        return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    }

    return {
        ...actionsSend,
        loadTranslationService,
        updateKeyboardInset,
        clearAudioAttachmentCache,
        rememberAudioAttachment,
        isMeshChatXAndroid,
        androidNativeWavAttachmentAllowed,
        setupPeerHeaderResizeObserver,
        teardownPeerHeaderResizeObserver,
        bindComposerOverlayObserver,
        renderMarkdown,
        handleMessageClick,
        openGeoOnMap,
        updatePropagationNodeStatus,
        onPropagationSyncState,
        syncPropagationNode,
        copyMyAddress,
        focusComposeInput,
        fetchContacts,
        normalizedLocaleCode,
        _readSavedTranslateTargetLang,
        _persistTranslateTargetLang,
        canShowCachedBubbleTranslation,
        applyBubbleMessageTranslation,
        _hexToRgb,
        _hexRelativeLuminance,
        waitingBubbleBorderForHex,
        isOutboundSendingBusy,
        isOutboundPendingForUi,
        canCancelOutboundSend,
        isOutboundResendable,
        isOutboundSendEscalated,
        showRichOutboundPendingUi,
        _shouldTickOutboundSendStatusUi,
        _scheduleOutboundSendStatusTick,
        isThemeOutboundBubble,
        outboundBubbleSurfaceClass,
        outboundBubbleFooterTimeClass,
        outboundSendingStatusIconClass,
        outboundReplySnippetTitleClass,
        outboundAttachmentCaptionClass,
        outboundBubbleDeliveredIconClass,
        outboundBubbleSentCheckIconClass,
        outboundBubblePendingCheckIconClass,
        outboundEmbeddedCardClass,
        outboundEmbeddedSecondaryTextClass,
        outboundExpandedActionsShellClass,
        outboundMessageMenuButtonClass,
        outboundMessageMenuButtonHoverClass,
        outboundBubbleStatusHoverTitle,
        outboundBubbleFailedTitle,
        _maybeShowDeliveryHelptips,
        isOpportunisticDeferredDelivery,
        warmPathToPeer,
        runPathFinderQuickRequest,
        runPathFinderForceFind,
        runPathFinderDropAndRequest,
        imageGroupGalleryUrls,
        downloadFileFromBase64,
        downloadLxmfFileAttachment,
        notifyImageSaved,
        downloadMessageImage,
        resolveMessageImageBlob,
        copyMessageImageToClipboard,
        processAudioForSelectedPeerChatItems,
        decodeLxmfAudioFieldToBlobUrl,
        decodeOpusAudioToBlobUrl,
        base64ToArrayBuffer,
        get _audioDecodeInFlight() {
            return _audioDecodeInFlight;
        },
    };
}
