// SPDX-License-Identifier: 0BSD

import {
    contentFingerprint,
    getCachedTranslation,
    putCachedTranslation,
} from "../../js/translation/messageTranslationCache.js";
import { getUiI18n, useTranslateUi } from "../../js/localeLoader.js";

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
import ConversationPeerHeader from "./ConversationPeerHeader.vue";
import ConversationMessageEntry from "./ConversationMessageEntry.vue";
import ConversationMessageListVirtual from "./ConversationMessageListVirtual.vue";
import Skeleton from "../Skeleton.vue";
import { diffFreshInboundKeys, displayGroupsOldestFirst, MIN_VIRTUAL_DISPLAY_GROUPS } from "./messageListVirtual.js";
import DialogUtils from "../../js/DialogUtils";
import WebSocketConnection from "../../js/WebSocketConnection";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import AddAudioButton from "./composer/AddAudioButton.vue";
import { nextTick } from "vue";
import ToastUtils from "../../js/ToastUtils";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../../js/constants";

export function useConversationTranslate(options = {}) {
    const {
        conversationLive,
        _absorbOutboundSendResponse,
        _buildDisplayGroupsNewestFirst,
        _cancelOutboundByHash,
        _cleanupReactionPickerDrag,
        _displayGroupsCacheSignature,
        _draftIdentityKey,
        _enqueueOutboundFromCompose,
        _executeOutboundSendJob,
        _failPendingOutboundPlaceholder,
        _hexEqual,
        _hexRelativeLuminance,
        _hexToRgb,
        _hideRedundantOutboundPendingItems,
        _invalidateDisplayGroupsCache,
        _isPendingOutboundHash,
        _maybeShowDeliveryHelptips,
        _outboundPendingAlreadySatisfied,
        _outboundPendingMatchKey,
        _persistTranslateTargetLang,
        _pushChatItem,
        _readSavedTranslateTargetLang,
        _rebuildDisplayGroupsCache,
        _scheduleMarkSelectedPeerRead,
        _scheduleOutboundSendStatusTick,
        _shouldTickOutboundSendStatusUi,
        _startOpenConversationScrollPin,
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
        applyIncomingReaction,
        applyPeerPathSnapshot,
        attachPastedOrDroppedImageFiles,
        autoLoadAudioAttachments,
        base64ByteLength,
        base64ToArrayBuffer,
        bindComposerOverlayObserver,
        bubbleTranslateBarIgnoreOutsideUntil,
        buildOutboundJobSnapshot,
        canCancelOutboundSend,
        canMergeImageIntoImageStrip,
        canSaveMessageImageAsGif,
        canShowCachedBubbleTranslation,
        cancelAutoLoadAudioAttachments,
        cancelPendingScrollToBottom,
        cancelReply,
        cancelSendingMessage,
        chatItems,
        checkIfSelectedPeerBlocked,
        checkIfStrangerPeer,
        clearAudioAttachmentCache,
        clearComposeAfterEnqueue,
        clearFileInput,
        clearFreshInboundFlowTimers,
        close,
        closeLocationActionMenu,
        closeMobileAttachmentMenu,
        closeReactionPicker,
        collectImageFilesFromDataTransfer,
        composeAttachmentExceedsDirectDeliveryLimit,
        composeOutboundPayloadByteSize,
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
        deleteChatItem,
        disconnectOpenConversationScrollObserver,
        downloadAndDecodeAudio,
        downloadFileFromBase64,
        downloadLxmfFileAttachment,
        downloadMessageImage,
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
        handleMessageClick,
        hasFileAttachments,
        hasMessageBubble,
        hasRenderableContent,
        hasTranslator,
        imageGroupGalleryUrls,
        imageGroupSortedChron,
        initialLoad,
        initialLoadActive,
        insertEmojiAtCaret,
        isFileOnlyMessage,
        isImageOnlyMessage,
        isLikelyMultiImagePlaceholderCaption,
        isLxmfMessageInUi,
        isMeshChatXAndroid,
        isMessageBodyTooLargeForDisplay,
        isOpportunisticDeferredDelivery,
        isOutboundPendingForUi,
        isOutboundResendable,
        isOutboundSendEscalated,
        isOutboundSendingBusy,
        isOutboundWaitingBubble,
        isSelfLxmfDestination,
        isTelemetryOnly,
        isThemeOutboundBubble,
        isTranslateTargetModalWorking,
        isTranslatingMessage,
        liftBanishmentFromMessageMenu,
        loadPrevious,
        loadTranslationService,
        loadUserGifs,
        loadUserStickers,
        locationSettingsToastAction,
        lxmfContactResolvedIcon,
        lxmfDataUrlFromOutboundJobImage,
        lxmfDeliveryDestinationHexFromContact,
        lxmfImageUrl,
        markConversationAsRead,
        messageBodyCharCount,
        messageBubbleTranslation,
        messageContextMenu,
        mimeToGifType,
        mimeToStickerType,
        newMessageText,
        normalizeLxmfMessage,
        normalizeSidebandCommandKey,
        normalizedLocaleCode,
        notifyImageSaved,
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
        onWebsocketReconnected,
        openConversationPopout,
        openGeoOnMap,
        openLXMFAddress,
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
        pasteFromClipboard,
        peerTranslateAuto,
        pendingOutboundImageSrc,
        pickTextColorForBubbleBackground,
        processAudioForSelectedPeerChatItems,
        props,
        reactionReactorLabel,
        reconcileOutboundPendingPlaceholders,
        refreshPeerPath,
        refuseComposeAttachmentOverDirectDeliveryLimit,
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
        saveMessageImageToGifs,
        saveMessageImageToStickers,
        scrollMessagesToBottom,
        scrollToMessage,
        selectComposeSuggestion,
        selectRequestLocation,
        selectSendLocation,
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
        softResyncOpenConversation,
        stickerImageUrl,
        stickerTypeMaxBytes,
        syncPropagationNode,
        t,
        teardownPeerHeaderResizeObserver,
        toggleLocationActionMenu,
        toggleMobileAttachmentMenu,
        toggleReceivedMessageInfo,
        toggleSentMessageInfo,
        toggleStickerPicker,
        toggleTracking,
        translateTargetBarOpen,
        translateTargetModalContext,
        translateTargetModalValue,
        translateTargetSelectOptions,
        translatorLanguages,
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

    async function checkTranslator() {
        try {
            const TranslationService = await loadTranslationService();
            const packs = await TranslationService.listPacks();
            translatorLanguages.value = packs.map((p) => ({
                code: p.pair,
                from: p.from,
                to: p.to,
            }));
            const hadTranslator = hasTranslator.value;
            hasTranslator.value = translatorLanguages.value.length > 0;
            if (!hadTranslator && hasTranslator.value && props.selectedPeer && !initialLoadActive.value) {
                await hydrateBubbleTranslationsFromCache();
                autoTranslateLoadedInbound();
            }
        } catch (e) {
            console.log("Failed to check translator:", e);
            hasTranslator.value = false;
            translatorLanguages.value = [];
        }
    }

    function composeSourceLangForTranslate() {
        return normalizedLocaleCode(props.config?.language || getUiI18n().locale) || "en";
    }

    function _messageTranslationCacheScope() {
        const identity = _draftIdentityKey();
        const peer = props.selectedPeer?.destination_hash;
        if (!peer) {
            return "";
        }
        return `${identity}|${String(peer).toLowerCase()}`;
    }

    async function hydrateBubbleTranslationsFromCache(items = null) {
        const prefs = _readPeerTranslatePrefs();
        const pair = prefs?.pair;
        if (!pair) {
            return;
        }
        const scope = _messageTranslationCacheScope();
        if (!scope) {
            return;
        }
        const list = Array.isArray(items) ? items : chatItems.value;
        const pending = [];
        for (const item of list) {
            if (item.is_outbound || !canShowCachedBubbleTranslation(item)) {
                continue;
            }
            const hash = item.lxmf_message?.hash;
            if (!hash || messageBubbleTranslation[hash]) {
                continue;
            }
            const plain = copyableMessagePlainText(item);
            if (!plain) {
                continue;
            }
            pending.push({ hash, contentFp: contentFingerprint(plain) });
        }
        const batchSize = 24;
        const pairNorm = String(pair).toLowerCase().slice(0, 4);
        for (let i = 0; i < pending.length; i += batchSize) {
            if (_messageTranslationCacheScope() !== scope) {
                return;
            }
            const chunk = pending.slice(i, i + batchSize);
            const results = await Promise.all(
                chunk.map(async (row) => ({
                    hash: row.hash,
                    cached: await getCachedTranslation({
                        scope,
                        messageHash: row.hash,
                        pair,
                        contentFp: row.contentFp,
                    }),
                }))
            );
            if (_messageTranslationCacheScope() !== scope) {
                return;
            }
            for (const { hash, cached } of results) {
                if (!cached?.translatedText || messageBubbleTranslation[hash]) {
                    continue;
                }
                messageBubbleTranslation[hash] = {
                    loading: false,
                    showOriginal: false,
                    translatedText: cached.translatedText,
                    resolvedSourceLang: cached.resolvedSourceLang || pairNorm.slice(0, 2),
                    targetLang: cached.targetLang || pairNorm.slice(2, 4),
                    source: "",
                };
            }
        }
    }

    function _peerTranslatePrefsKey() {
        const h = props.selectedPeer?.destination_hash;
        return h ? STORAGE_KEYS.PEER_TRANSLATE_PREFS_PREFIX + String(h).toLowerCase() : null;
    }

    function _readPeerTranslatePrefs() {
        const key = _peerTranslatePrefsKey();
        if (!key) {
            return null;
        }
        try {
            const parsed = JSON.parse(localStorage.getItem(key) || "null");
            if (parsed && typeof parsed === "object") {
                return {
                    pair:
                        String(parsed.pair || "")
                            .toLowerCase()
                            .slice(0, 4) || null,
                    auto: parsed.auto === true,
                };
            }
        } catch {
            /* empty */
        }
        return null;
    }

    function _persistPeerTranslatePrefs(pair, auto) {
        const key = _peerTranslatePrefsKey();
        const pairNorm = String(pair || "")
            .toLowerCase()
            .slice(0, 4);
        if (!key || !pairNorm) {
            return;
        }
        try {
            localStorage.setItem(key, JSON.stringify({ pair: pairNorm, auto: auto === true }));
        } catch {
            /* empty */
        }
    }

    function defaultTranslateTargetForModal() {
        const opts = translateTargetSelectOptions.value;
        if (!opts.length) {
            return "en";
        }
        const fromStorage = _readSavedTranslateTargetLang();
        if (fromStorage && opts.some((o) => o.value === fromStorage)) {
            return fromStorage;
        }
        return opts[0].value;
    }

    function defaultBubbleTranslateTargetForModal() {
        const opts = translateTargetSelectOptions.value;
        const prefs = _readPeerTranslatePrefs();
        if (prefs?.pair && opts.some((o) => o.value === prefs.pair)) {
            return prefs.pair;
        }
        return defaultTranslateTargetForModal();
    }

    function _maybeAutoTranslateIncoming(chatItem) {
        const prefs = _readPeerTranslatePrefs();
        if (!prefs?.auto || !prefs.pair || !hasTranslator.value) {
            return;
        }
        if (!canTranslateMessageBubbleFromMenu(chatItem)) {
            return;
        }
        void applyBubbleMessageTranslation(chatItem, prefs.pair, { silent: true });
    }

    function autoTranslateLoadedInbound() {
        const prefs = _readPeerTranslatePrefs();
        if (!prefs?.auto || !prefs.pair || !hasTranslator.value) {
            return;
        }
        // Bounded burst: translate the newest inbound bubbles only so a
        // long history does not queue hundreds of pack requests on open.
        const pending = chatItems.value
            .filter(
                (i) =>
                    !i.is_outbound &&
                    canTranslateMessageBubbleFromMenu(i) &&
                    !messageBubbleTranslation[i.lxmf_message?.hash]
            )
            .slice(-15);
        for (const item of pending) {
            void applyBubbleMessageTranslation(item, prefs.pair, { silent: true });
        }
    }

    function _bubbleTranslateSourcePreview() {
        return normalizedLocaleCode(props.config?.language || getUiI18n().locale) || "en";
    }

    function onTranslateTargetBarClickOutside() {
        if (isTranslateTargetModalWorking.value) {
            return;
        }
        const now = typeof performance !== "undefined" ? performance.now() : Date.now();
        if (now < bubbleTranslateBarIgnoreOutsideUntil.value) {
            return;
        }
        if (translateTargetModalContext.value?.type === "bubble") {
            closeTranslateTargetModal();
        }
    }

    async function toggleComposeTranslateTargetBar() {
        if (translateTargetBarOpen.value && translateTargetModalContext.value?.type === "compose") {
            closeTranslateTargetModal();
            return;
        }
        if (!newMessageText.value?.trim() || isTranslatingMessage.value) {
            return;
        }
        if (!translatorLanguages.value || translatorLanguages.value.length === 0) {
            await checkTranslator();
        }
        translateTargetModalContext.value = { type: "compose" };
        translateTargetModalValue.value = defaultTranslateTargetForModal();
        translateTargetBarOpen.value = true;
    }

    function openBubbleTranslateFromContextMenu() {
        const chatItem = messageContextMenu.chatItem;
        messageContextMenu.show = false;
        if (!chatItem || !canTranslateMessageBubbleFromMenu(chatItem)) {
            return;
        }
        const doOpen = async () => {
            if (!translatorLanguages.value || translatorLanguages.value.length === 0) {
                await checkTranslator();
            }
            if (!canTranslateMessageBubbleFromMenu(chatItem)) {
                return;
            }
            const t = typeof performance !== "undefined" ? performance.now() : Date.now();
            bubbleTranslateBarIgnoreOutsideUntil.value = t + 500;
            translateTargetModalContext.value = { type: "bubble", chatItem };
            translateTargetModalValue.value = defaultBubbleTranslateTargetForModal();
            peerTranslateAuto.value = _readPeerTranslatePrefs()?.auto === true;
            translateTargetBarOpen.value = true;
        };
        queueMicrotask(() => {
            void doOpen();
        });
    }

    function closeTranslateTargetModal() {
        if (isTranslateTargetModalWorking.value) {
            return;
        }
        translateTargetBarOpen.value = false;
        translateTargetModalContext.value = null;
    }

    async function confirmTranslateTargetModal() {
        if (isTranslateTargetModalWorking.value || !translateTargetSelectOptions.value.length) {
            return;
        }
        const targetLang = translateTargetModalValue.value;
        const ctx = translateTargetModalContext.value;
        if (!ctx) {
            return;
        }
        isTranslateTargetModalWorking.value = true;
        try {
            _persistTranslateTargetLang(targetLang);
            if (ctx.type === "compose") {
                await applyComposeTranslation(targetLang);
            } else if (ctx.type === "bubble" && ctx.chatItem) {
                await applyBubbleMessageTranslation(ctx.chatItem, targetLang);
                _persistPeerTranslatePrefs(targetLang, peerTranslateAuto.value);
                if (peerTranslateAuto.value) {
                    autoTranslateLoadedInbound();
                }
            }
            translateTargetBarOpen.value = false;
            translateTargetModalContext.value = null;
        } catch (e) {
            console.error(e);
        } finally {
            isTranslateTargetModalWorking.value = false;
        }
    }

    function canTranslateMessageBubbleFromMenu(chatItem) {
        return hasTranslator.value && canShowCachedBubbleTranslation(chatItem);
    }

    async function applyComposeTranslation(targetPair) {
        if (!newMessageText.value?.trim()) {
            return;
        }
        if (!hasTranslator.value) {
            return;
        }
        const pair = String(targetPair).toLowerCase().slice(0, 4);
        const source = pair.slice(0, 2);
        const target = pair.slice(2, 4);
        const peerHash = props.selectedPeer?.destination_hash || "";
        const identityKey = _draftIdentityKey();
        const identityGeneration = conversationLive?._identityGeneration || 0;
        const sourceText = newMessageText.value;
        isTranslatingMessage.value = true;
        try {
            const TranslationService = await loadTranslationService();
            const result = await TranslationService.translate({
                from: source,
                to: target,
                text: sourceText,
            });
            if (
                conversationLive?._unmounted ||
                (conversationLive?._identityGeneration || 0) !== identityGeneration ||
                _draftIdentityKey() !== identityKey ||
                (props.selectedPeer?.destination_hash || "") !== peerHash ||
                newMessageText.value !== sourceText
            ) {
                return;
            }
            if (result?.target?.text) {
                newMessageText.value = result.target.text;
                nextTick(() => {
                    adjustTextareaHeight();
                });
            }
        } catch (e) {
            console.error("Translation failed:", e);
            ToastUtils.error(t("messages.translation_failed"));
            throw e;
        } finally {
            isTranslatingMessage.value = false;
        }
    }

    function bubbleMessageBodyFontSizePx(vm) {
        const base = Number(props.config?.message_font_size) || 14;
        if (vm && vm.singleEmoji) {
            return Math.round(base * 2.75);
        }
        return base;
    }

    async function translateMessage() {
        translateTargetModalValue.value = defaultTranslateTargetForModal();
        await applyComposeTranslation(translateTargetModalValue.value);
    }

    return {
        checkTranslator,
        composeSourceLangForTranslate,
        _messageTranslationCacheScope,
        hydrateBubbleTranslationsFromCache,
        _peerTranslatePrefsKey,
        _readPeerTranslatePrefs,
        _persistPeerTranslatePrefs,
        defaultTranslateTargetForModal,
        defaultBubbleTranslateTargetForModal,
        _maybeAutoTranslateIncoming,
        autoTranslateLoadedInbound,
        _bubbleTranslateSourcePreview,
        onTranslateTargetBarClickOutside,
        toggleComposeTranslateTargetBar,
        openBubbleTranslateFromContextMenu,
        closeTranslateTargetModal,
        confirmTranslateTargetModal,
        canTranslateMessageBubbleFromMenu,
        applyComposeTranslation,
        bubbleMessageBodyFontSizePx,
        translateMessage,
    };
}
