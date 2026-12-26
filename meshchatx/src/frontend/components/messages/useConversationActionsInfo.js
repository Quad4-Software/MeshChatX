// SPDX-License-Identifier: 0BSD

import GlobalEmitter from "../../js/GlobalEmitter";
import NotificationUtils from "../../js/NotificationUtils";
import {
    normalizeLxmfMessage as normalizeLxmfMessageHelper,
    normalizeSidebandCommandKey as normalizeSidebandCommandKeyHelper,
} from "./lxmf/normalize.js";
import { getAndroidPosition, isAndroidLocationSupported } from "../../js/androidLocation.js";
import { applyRelayShareLink, findRelayUriInContent, parseRelayUri } from "../../js/relayLinkUtils.js";
import * as gifsApi from "../../js/api/gifs.js";
import * as lxmfMessagesApi from "../../js/api/lxmfMessages.js";
import * as stickersApi from "../../js/api/stickers.js";
import { getUiI18n, useTranslateUi } from "../../js/localeLoader.js";
import { computed, getCurrentInstance } from "vue";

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
import WebSocketConnection from "../../js/WebSocketConnection";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import AddAudioButton from "./composer/AddAudioButton.vue";
import { nextTick } from "vue";
import ToastUtils from "../../js/ToastUtils";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../../js/constants";

export function useConversationActionsInfo(options = {}) {
    const {
        conversationLive,
        _absorbOutboundSendResponse,
        _bubbleTranslateSourcePreview,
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
        _maybeAutoTranslateIncoming,
        _maybeShowDeliveryHelptips,
        _messageTranslationCacheScope,
        _outboundPendingAlreadySatisfied,
        _outboundPendingMatchKey,
        _peerTranslatePrefsKey,
        _persistPeerTranslatePrefs,
        _persistTranslateTargetLang,
        _pushChatItem,
        _readPeerTranslatePrefs,
        _readSavedTranslateTargetLang,
        _rebuildDisplayGroupsCache,
        _scheduleMarkSelectedPeerRead,
        _scheduleOutboundSendStatusTick,
        _shouldTickOutboundSendStatusUi,
        _startOpenConversationScrollPin,
        _trimChatWindowTail,
        activeStickerPackId,
        addContact,
        addImageButton,
        addStrangerAsContact,
        adjustTextareaHeight,
        androidNativeWavAttachmentAllowed,
        applyBubbleMessageTranslation,
        applyComposeTranslation,
        applyIncomingReaction,
        applyPeerPathSnapshot,
        autoLoadAudioAttachments,
        autoTranslateLoadedInbound,
        base64ToArrayBuffer,
        bindComposerOverlayObserver,
        bubbleMessageBodyFontSizePx,
        buildOutboundJobSnapshot,
        canCancelOutboundSend,
        canMergeImageIntoImageStrip,
        canShowCachedBubbleTranslation,
        canTranslateMessageBubbleFromMenu,
        cancelAutoLoadAudioAttachments,
        cancelPendingScrollToBottom,
        cancelReply,
        chatItems,
        checkIfSelectedPeerBlocked,
        checkIfStrangerPeer,
        checkTranslator,
        clearAudioAttachmentCache,
        clearComposeAfterEnqueue,
        clearFreshInboundFlowTimers,
        close,
        closeReactionPicker,
        closeTranslateTargetModal,
        composeAttachmentExceedsDirectDeliveryLimit,
        composeOutboundPayloadByteSize,
        composeSourceLangForTranslate,
        composerImageDropActive,
        confirmTranslateTargetModal,
        copyMessageFromContextMenu,
        copyMessageImageToClipboard,
        copyMyAddress,
        copyOversizedMessageBody,
        copyRawMessageModalContent,
        copyableMessagePlainText,
        decodeLxmfAudioFieldToBlobUrl,
        decodeOpusAudioToBlobUrl,
        defaultBubbleTranslateTargetForModal,
        defaultTranslateTargetForModal,
        deleteChatItem,
        disconnectOpenConversationScrollObserver,
        downloadAndDecodeAudio,
        downloadFileFromBase64,
        downloadLxmfFileAttachment,
        downloadMessageImage,
        emit,
        emojiStickerTab,
        ensureComposeWithinOutboundLimits,
        expandedMessageInfo,
        fetchContacts,
        fileInput,
        focusComposeInput,
        formatAttachmentSize,
        generatePaperMessageFromComposition,
        getCustomDisplayName,
        getMessagesScrollElement,
        getParsedItems,
        getPeerLxmfStampInfo,
        getPeerPath,
        getPeerSignalMetrics,
        getRepliedMessage,
        gifDropActive,
        gifUploadInput,
        handleComposeAddress,
        handleComposeInputDown,
        handleComposeInputUp,
        handleMessageClick,
        hydrateBubbleTranslationsFromCache,
        imageGroupGalleryUrls,
        imageGroupSortedChron,
        initialLoad,
        isGifUploading,
        isLikelyMultiImagePlaceholderCaption,
        isLxmfMessageInUi,
        isMeshChatXAndroid,
        isMessageBodyTooLargeForDisplay,
        isMobile,
        isOpportunisticDeferredDelivery,
        isOutboundPendingForUi,
        isOutboundResendable,
        isOutboundSendEscalated,
        isOutboundSendingBusy,
        isOutboundWaitingBubble,
        isSelfLxmfDestination,
        isStickerPickerOpen,
        isStickerUploading,
        isThemeOutboundBubble,
        isTranslatingMessage,
        liftBanishmentFromMessageMenu,
        loadPrevious,
        loadTranslationService,
        lxmfContactResolvedIcon,
        lxmfDataUrlFromOutboundJobImage,
        lxmfDeliveryDestinationHexFromContact,
        lxmfImageUrl,
        messageBodyCharCount,
        messageContextMenu,
        messageInput,
        mobileImageQualityOpen,
        newMessageFiles,
        newMessageImageUrls,
        newMessageImages,
        newMessageTelemetry,
        newMessageText,
        normalizeLxmfMessage,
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
        onContactUpdatedForBanner,
        onConversationDeleted,
        onDestinationPathClick,
        onGeneratePaperUriResultEvent,
        onIdentitySwitched,
        onLxmfDeliveryEvent,
        onLxmfMessageCreated,
        onLxmfMessageCreatedEvent,
        onLxmfMessageDeleted,
        onLxmfMessageDeletedEvent,
        onLxmfMessageReceived,
        onLxmfMessageStateUpdatedEvent,
        onLxmfMessageUpdated,
        onMessageContextMenu,
        onMessagesScroll,
        onOutboundImageClick,
        onPropagationSyncState,
        onReactionPickerDragStart,
        onReactionPickerEmojiClick,
        onSignalMetricsClick,
        onStampInfoClick,
        onTranslateTargetBarClickOutside,
        onWebsocketReconnected,
        openBubbleTranslateFromContextMenu,
        openGeoOnMap,
        openLXMFAddress,
        openReactionPicker,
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
        ownerInstance,
        pendingOutboundImageSrc,
        pendingSendAsCommandOrRequest,
        parseCommandOrRequestText,
        pickTextColorForBubbleBackground,
        processAudioForSelectedPeerChatItems,
        props,
        reactionReactorLabel,
        reconcileOutboundPendingPlaceholders,
        refreshPeerPath,
        refuseComposeAttachmentOverDirectDeliveryLimit,
        rememberAudioAttachment,
        removeAllPendingOutboundPlaceholdersForPeer,
        removeFirstPendingOutboundPlaceholderForPeer,
        removePendingOutboundPlaceholder,
        renderMarkdown,
        replyToMessage,
        resetStaleConversationScrollSurface,
        resolveMessageImageBlob,
        resolveRouter,
        runPathFinderDropAndRequest,
        runPathFinderForceFind,
        runPathFinderQuickRequest,
        scrollMessagesToBottom,
        scrollToMessage,
        selectComposeSuggestion,
        selectedPeerChatItems,
        sendMessage,
        sendReactionEmojiFromMenu,
        setupPeerHeaderResizeObserver,
        shareAsPaperMessage,
        shareContact,
        shouldHideAutoImageCaption,
        showLocationActionMenu,
        showMobileAttachmentMenu,
        showOutboundTransferProgress,
        showRawMessage,
        showRichOutboundPendingUi,
        softResyncOpenConversation,
        stickerDropActive,
        stickerUploadInput,
        syncPropagationNode,
        t,
        teardownPeerHeaderResizeObserver,
        toggleComposeTranslateTargetBar,
        translateMessage,
        updateCustomDisplayName,
        updateKeyboardInset,
        updatePropagationNodeStatus,
        userGifs,
        userStickerPacks,
        userStickers,
        videoInput,
        waitingBubbleBorderForHex,
        warmPathToPeer,
    } = options;

    function formatTimeAgo(datetimeString) {
        // Using now.value ensures the computed value updates when the timer ticks
        return now.value ? Utils.formatTimeAgo(datetimeString) : Utils.formatTimeAgo(datetimeString);
    }

    function formatDateDividerLabel(dayKey) {
        if (!dayKey || typeof dayKey !== "string") {
            return "";
        }
        const p = dayKey.split("-").map((x) => parseInt(x, 10));
        if (p.length !== 3 || p.some((n) => Number.isNaN(n))) {
            return dayKey;
        }
        const d = new Date(p[0], p[1] - 1, p[2]);
        if (Number.isNaN(d.getTime())) {
            return dayKey;
        }
        const startOf = (dt) => {
            const x = new Date(dt);
            x.setHours(0, 0, 0, 0);
            return x.getTime();
        };
        const today = new Date();
        if (startOf(d) === startOf(today)) {
            return t("messages.date_divider_today");
        }
        const y = new Date(today);
        y.setDate(y.getDate() - 1);
        if (startOf(d) === startOf(y)) {
            return t("messages.date_divider_yesterday");
        }
        try {
            const loc = typeof getUiI18n()?.locale === "string" ? getUiI18n().locale : "en";
            return new Intl.DateTimeFormat(loc, {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
            }).format(d);
        } catch {
            return dayKey;
        }
    }

    function formatDestinationHash(hash) {
        return Utils.formatDestinationHash(hash);
    }

    async function copyHash(hash) {
        const ok = await copyTextToClipboard(hash);
        if (ok) {
            ToastUtils.success(t("messages.hash_copied"));
        } else {
            ToastUtils.error(t("messages.clipboard_write_unavailable"));
        }
    }

    function formatBytes(bytes) {
        return Utils.formatBytes(bytes);
    }

    function base64ByteLength(base64String) {
        if (!base64String) {
            return 0;
        }
        const padding = (base64String.match(/=+$/) || [""])[0].length;
        return Math.floor((base64String.length * 3) / 4) - padding;
    }

    function formatBase64Bytes(base64String) {
        return formatBytes(base64ByteLength(base64String));
    }

    function openConversationPopout() {
        if (!props.selectedPeer) return;
        const destinationHash = props.selectedPeer.destination_hash || "";
        const encodedHash = encodeURIComponent(destinationHash);
        const url = `${window.location.origin}${window.location.pathname}#/popout/messages/${encodedHash}`;
        window.open(url, "_blank", "width=960,height=720,noopener");
    }

    async function onStartCall() {
        try {
            await window.api.post(apiPath(`/telephone/call/${props.selectedPeer.destination_hash}`));
        } catch (e) {
            const message = e.response?.data?.message ?? t("call.failed_to_initiate_call");
            DialogUtils.alert(message);
        }
    }

    function collectImageFilesFromDataTransfer(dt) {
        return collectImagesFromDataTransfer(dt);
    }

    function attachPastedOrDroppedImageFiles(imageBlobs, idPrefix) {
        const t = Date.now();
        imageBlobs.forEach((file, idx) => {
            let f = file;
            const ext = (file.type.split("/")[1] || "png").replace("jpeg", "jpg");
            if (!file.name || file.name === "image.png" || file.name === "image.jpeg") {
                f = new File([file], `${idPrefix}-${t}-${idx}.${ext}`, { type: file.type });
            }
            onImageSelected(f);
        });
    }

    function onMessagePaste(event) {
        const imageBlobs = extractClipboardImageFiles(event);
        if (imageBlobs.length === 0) {
            return;
        }
        event.preventDefault();
        attachPastedOrDroppedImageFiles(imageBlobs, "paste");
    }

    function onComposerImageDragOver(event) {
        event.preventDefault();
        if (isTranslatingMessage.value) {
            return;
        }
        if (event.dataTransfer) {
            event.dataTransfer.dropEffect = "copy";
        }
        composerImageDropActive.value = true;
    }

    function onComposerImageDragLeave(event) {
        const el = event.currentTarget;
        if (el && event.relatedTarget && el.contains(event.relatedTarget)) {
            return;
        }
        composerImageDropActive.value = false;
    }

    function onComposerImageDrop(event) {
        composerImageDropActive.value = false;
        if (isTranslatingMessage.value) {
            return;
        }
        const dt = event.dataTransfer;
        const imageFiles = collectImageFilesFromDataTransfer(dt);
        if (imageFiles.length === 0) {
            return;
        }
        attachPastedOrDroppedImageFiles(imageFiles, "drop");
    }

    async function pasteFromClipboard() {
        const result = await readTextFromClipboard();
        if (!result.ok) {
            if (result.code === "insecure_context") {
                ToastUtils.error(t("messages.clipboard_read_requires_secure_context"));
            } else {
                ToastUtils.error(t("messages.failed_read_clipboard"));
            }
            return;
        }
        const text = result.text;
        if (!text) {
            return;
        }
        const input = messageInput.value;
        if (!input) {
            return;
        }
        const start = input.selectionStart;
        const end = input.selectionEnd;
        const currentText = newMessageText.value || "";
        newMessageText.value = currentText.substring(0, start) + text + currentText.substring(end);

        nextTick(() => {
            input.focus();
            const newCursorPos = start + text.length;
            input.setSelectionRange(newCursorPos, newCursorPos);
            input.style.height = "auto";
            input.style.height = Math.min(input.scrollHeight, 200) + "px";
        });
    }

    async function onFileInputChange(event) {
        const selectedFiles = Array.from(event.target.files || []);
        for (const file of selectedFiles) {
            if (await refuseComposeAttachmentOverDirectDeliveryLimit(file?.size)) {
                continue;
            }
            const looksLikeImage =
                file?.type?.startsWith("image/") ||
                /\.(png|jpe?g|gif|webp|bmp|svg|avif|heic|heif)$/i.test(file?.name || "");
            if (looksLikeImage) {
                onImageSelected(file);
            } else {
                newMessageFiles.value.push(file);
            }
        }
        event.target.value = null;
    }

    function clearFileInput() {
        if (fileInput.value) {
            fileInput.value.value = null;
        }
    }

    async function removeImageAttachment(index) {
        // remove image
        newMessageImages.value.splice(index, 1);
        newMessageImageUrls.value.splice(index, 1);
    }

    function onImageSelected(imageBlob) {
        if (composeAttachmentExceedsDirectDeliveryLimit(imageBlob?.size)) {
            void refuseComposeAttachmentOverDirectDeliveryLimit(imageBlob?.size);
            return;
        }
        // update selected file
        const index = newMessageImages.value.length;
        newMessageImages.value.push(imageBlob);

        // update image url when file is read
        const fileReader = new FileReader();
        fileReader.onload = (event) => {
            newMessageImageUrls.value[index] = event.target.result;
        };

        // convert image to data url
        fileReader.readAsDataURL(imageBlob);
    }

    function onStickerPickerClickOutside() {
        isStickerPickerOpen.value = false;
        stickerDropActive.value = false;
        gifDropActive.value = false;
    }

    function toggleStickerPicker() {
        if (!isStickerPickerOpen.value) {
            loadUserStickers();
            emojiStickerTab.value = "emoji";
        }
        isStickerPickerOpen.value = !isStickerPickerOpen.value;
    }

    function onEmojiPickerClick(event) {
        const unicode = event?.detail?.unicode;
        if (unicode) {
            insertEmojiAtCaret(unicode);
        }
    }

    function insertEmojiAtCaret(emoji) {
        const ta = messageInput.value;
        const text = newMessageText.value ?? "";
        if (!ta || typeof ta.selectionStart !== "number") {
            newMessageText.value = text + emoji;
            return;
        }
        const start = ta.selectionStart;
        const end = ta.selectionEnd ?? start;
        newMessageText.value = text.slice(0, start) + emoji + text.slice(end);
        nextTick(() => {
            const el = messageInput.value;
            if (!el) {
                return;
            }
            el.focus();
            const pos = start + emoji.length;
            el.setSelectionRange(pos, pos);
        });
    }

    async function loadUserStickers() {
        try {
            const r = await window.api.get(apiPath("/stickers"));
            userStickers.value = r.data?.stickers ?? [];
        } catch {
            userStickers.value = [];
        }
        try {
            const r = await window.api.get(apiPath("/sticker-packs"));
            userStickerPacks.value = r.data?.packs ?? [];
        } catch {
            userStickerPacks.value = [];
        }
    }

    function stickerImageUrl(stickerId) {
        return apiPath(`/stickers/${stickerId}/image`);
    }

    function onStickerPanelDragOver(event) {
        event.preventDefault();
        if (event.dataTransfer) {
            event.dataTransfer.dropEffect = "copy";
        }
        stickerDropActive.value = true;
    }

    function onStickerPanelDragLeave(event) {
        const el = event.currentTarget;
        if (el && event.relatedTarget && el.contains(event.relatedTarget)) {
            return;
        }
        stickerDropActive.value = false;
    }

    function onStickerPanelDrop(event) {
        event.preventDefault();
        stickerDropActive.value = false;
        const files = event.dataTransfer?.files;
        if (files?.length) {
            uploadStickerImageFiles(files);
        }
    }

    function triggerStickerUploadInput() {
        const input = (getCurrentInstance() ?? ownerInstance)?.proxy?.stickerUploadInput.value;
        if (input) input.click();
    }

    function onStickerUploadInputChange(event) {
        const files = event.target.files;
        if (files?.length) {
            uploadStickerImageFiles(files);
        }
        event.target.value = "";
    }

    function mimeToStickerType(mime, name = "") {
        const m = (mime || "").toLowerCase().split(";")[0].trim();
        const map = {
            "image/png": "png",
            "image/jpeg": "jpeg",
            "image/jpg": "jpeg",
            "image/gif": "gif",
            "image/webp": "webp",
            "image/bmp": "bmp",
            "image/x-ms-bmp": "bmp",
            "video/webm": "webm",
            "application/x-tgsticker": "tgs",
        };
        if (map[m]) {
            return map[m];
        }
        const ext = (name.split(".").pop() || "").toLowerCase();
        const extMap = {
            png: "png",
            jpg: "jpeg",
            jpeg: "jpeg",
            gif: "gif",
            webp: "webp",
            bmp: "bmp",
            webm: "webm",
            tgs: "tgs",
        };
        return extMap[ext] || null;
    }

    function stickerTypeMaxBytes(type) {
        if (type === "tgs") return 64 * 1024;
        if (type === "webm") return 256 * 1024;
        return 512 * 1024;
    }

    async function uploadStickerImageFiles(fileList) {
        const files = Array.from(fileList || []).filter((f) => f && f.size > 0);
        if (files.length === 0) {
            return;
        }
        isStickerUploading.value = true;
        let added = 0;
        let dup = 0;
        let failed = 0;
        try {
            for (const file of files) {
                const imageType = mimeToStickerType(file.type, file.name);
                if (!imageType) {
                    ToastUtils.error(t("stickers.unsupported_type"));
                    failed++;
                    continue;
                }
                if (file.size > stickerTypeMaxBytes(imageType)) {
                    ToastUtils.error(t("stickers.file_too_large"));
                    failed++;
                    continue;
                }
                try {
                    const buf = await file.arrayBuffer();
                    const imageBytes = Utils.arrayBufferToBase64(buf);
                    const payload = {
                        image_bytes: imageBytes,
                        image_type: imageType,
                        name: null,
                    };
                    if (imageType === "tgs" || imageType === "webm") {
                        payload.strict = true;
                    }
                    if (activeStickerPackId.value !== null) {
                        payload.pack_id = activeStickerPackId.value;
                    }
                    await window.api.post(apiPath("/stickers"), payload);
                    added++;
                } catch (e) {
                    const err = e?.response?.data?.error;
                    if (err === "duplicate_sticker") {
                        dup++;
                    } else {
                        failed++;
                        console.error(e);
                    }
                }
            }
            await loadUserStickers();
            if (added > 0) {
                ToastUtils.success(t("stickers.uploaded_count", { count: added }));
            }
            if (dup > 0 && added === 0 && failed === 0) {
                ToastUtils.info(t("stickers.duplicate"));
            } else if (dup > 0 && added > 0) {
                ToastUtils.info(t("stickers.duplicate"));
            }
            if (failed > 0 && added === 0 && dup === 0) {
                ToastUtils.error(t("stickers.save_failed"));
            }
        } finally {
            isStickerUploading.value = false;
        }
    }

    async function addStickerFromLibrary(sticker) {
        try {
            const res = await stickersApi.getImage(sticker.id, {
                responseType: "blob",
            });
            const blob = res.data;
            const ext = sticker.image_type === "jpeg" ? "jpg" : sticker.image_type;
            const mime = blob.type || `image/${sticker.image_type}`;
            const file = new File([blob], `sticker-${sticker.id}.${ext}`, { type: mime });
            onImageSelected(file);
            isStickerPickerOpen.value = false;
        } catch (e) {
            console.error(e);
            ToastUtils.error(t("stickers.save_failed"));
        }
    }

    async function saveMessageImageToStickers(chatItem) {
        messageContextMenu.show = false;
        const msg = chatItem.lxmf_message;
        const img = msg.fields?.image;
        if (!img) {
            return;
        }
        let b64 = img.image_bytes;
        if (!b64) {
            try {
                const res = await lxmfMessagesApi.getAttachmentImage(msg.hash, {
                    responseType: "arraybuffer",
                });
                b64 = Utils.arrayBufferToBase64(res.data);
            } catch (e) {
                console.error(e);
                ToastUtils.error(t("stickers.save_failed"));
                return;
            }
        }
        const imageType = String(img.image_type || "png").replace(/^image\//, "");
        try {
            await window.api.post(apiPath("/stickers"), {
                image_bytes: b64,
                image_type: imageType,
                source_message_hash: msg.hash,
                name: null,
            });
            ToastUtils.success(t("stickers.saved"));
            await loadUserStickers();
        } catch (e) {
            const err = e?.response?.data?.error;
            if (err === "duplicate_sticker") {
                ToastUtils.info(t("stickers.duplicate"));
            } else {
                ToastUtils.error(t("stickers.save_failed"));
            }
        }
    }

    function onGifsTabSelected() {
        emojiStickerTab.value = "gifs";
        loadUserGifs();
    }

    async function loadUserGifs() {
        try {
            const r = await window.api.get(apiPath("/gifs"));
            userGifs.value = r.data?.gifs ?? [];
        } catch {
            userGifs.value = [];
        }
    }

    function gifImageUrl(gifId) {
        return apiPath(`/gifs/${gifId}/image`);
    }

    function onGifPanelDragOver(event) {
        event.preventDefault();
        if (event.dataTransfer) {
            event.dataTransfer.dropEffect = "copy";
        }
        gifDropActive.value = true;
    }

    function onGifPanelDragLeave(event) {
        const el = event.currentTarget;
        if (el && event.relatedTarget && el.contains(event.relatedTarget)) {
            return;
        }
        gifDropActive.value = false;
    }

    function onGifPanelDrop(event) {
        event.preventDefault();
        gifDropActive.value = false;
        const files = event.dataTransfer?.files;
        if (files?.length) {
            uploadGifFiles(files);
        }
    }

    function triggerGifUploadInput() {
        const input = (getCurrentInstance() ?? ownerInstance)?.proxy?.gifUploadInput.value;
        if (input) input.click();
    }

    function onGifUploadInputChange(event) {
        const files = event.target.files;
        if (files?.length) {
            uploadGifFiles(files);
        }
        event.target.value = "";
    }

    function mimeToGifType(mime, name = "") {
        const m = (mime || "").toLowerCase().split(";")[0].trim();
        const map = {
            "image/gif": "gif",
            "image/webp": "webp",
        };
        if (map[m]) {
            return map[m];
        }
        const ext = (name.split(".").pop() || "").toLowerCase();
        const extMap = { gif: "gif", webp: "webp" };
        return extMap[ext] || null;
    }

    async function uploadGifFiles(fileList) {
        const maxBytes = 5 * 1024 * 1024;
        const files = Array.from(fileList || []).filter((f) => f && f.size > 0);
        if (files.length === 0) {
            return;
        }
        isGifUploading.value = true;
        let added = 0;
        let dup = 0;
        let failed = 0;
        try {
            for (const file of files) {
                if (file.size > maxBytes) {
                    ToastUtils.error(t("gifs.file_too_large"));
                    failed++;
                    continue;
                }
                const imageType = mimeToGifType(file.type, file.name);
                if (!imageType) {
                    ToastUtils.error(t("gifs.unsupported_type"));
                    failed++;
                    continue;
                }
                try {
                    const buf = await file.arrayBuffer();
                    const imageBytes = Utils.arrayBufferToBase64(buf);
                    await window.api.post(apiPath("/gifs"), {
                        image_bytes: imageBytes,
                        image_type: imageType,
                        name: null,
                    });
                    added++;
                } catch (e) {
                    const err = e?.response?.data?.error;
                    if (err === "duplicate_gif") {
                        dup++;
                    } else {
                        failed++;
                        console.error(e);
                    }
                }
            }
            await loadUserGifs();
            if (added > 0) {
                ToastUtils.success(t("gifs.uploaded_count", { count: added }));
            }
            if (dup > 0 && added === 0 && failed === 0) {
                ToastUtils.info(t("gifs.duplicate"));
            } else if (dup > 0 && added > 0) {
                ToastUtils.info(t("gifs.duplicate"));
            }
            if (failed > 0 && added === 0 && dup === 0) {
                ToastUtils.error(t("gifs.save_failed"));
            }
        } finally {
            isGifUploading.value = false;
        }
    }

    async function addGifFromLibrary(gif) {
        try {
            const res = await gifsApi.getImage(gif.id, {
                responseType: "blob",
            });
            const blob = res.data;
            const ext = gif.image_type;
            const mime = blob.type || `image/${gif.image_type}`;
            const file = new File([blob], `gif-${gif.id}.${ext}`, { type: mime });
            onImageSelected(file);
            isStickerPickerOpen.value = false;
            window.api.post(apiPath(`/gifs/${gif.id}/use`)).catch(() => {});
            const idx = userGifs.value.findIndex((g) => g.id === gif.id);
            if (idx >= 0) {
                const updated = { ...userGifs.value[idx], usage_count: (userGifs.value[idx].usage_count || 0) + 1 };
                userGifs.value.splice(idx, 1);
                let inserted = false;
                for (let i = 0; i < userGifs.value.length; i++) {
                    if ((userGifs.value[i].usage_count || 0) <= updated.usage_count) {
                        userGifs.value.splice(i, 0, updated);
                        inserted = true;
                        break;
                    }
                }
                if (!inserted) userGifs.value.push(updated);
            }
        } catch (e) {
            console.error(e);
            ToastUtils.error(t("gifs.save_failed"));
        }
    }

    function canSaveMessageImageAsGif(chatItem) {
        const img = chatItem?.lxmf_message?.fields?.image;
        if (!img) return false;
        const t = String(img.image_type || "")
            .toLowerCase()
            .replace(/^image\//, "");
        return t === "gif" || t === "webp";
    }

    async function saveMessageImageToGifs(chatItem) {
        messageContextMenu.show = false;
        const msg = chatItem.lxmf_message;
        const img = msg.fields?.image;
        if (!img) {
            return;
        }
        let b64 = img.image_bytes;
        if (!b64) {
            try {
                const res = await lxmfMessagesApi.getAttachmentImage(msg.hash, {
                    responseType: "arraybuffer",
                });
                b64 = Utils.arrayBufferToBase64(res.data);
            } catch (e) {
                console.error(e);
                ToastUtils.error(t("gifs.save_failed"));
                return;
            }
        }
        const imageType = String(img.image_type || "gif").replace(/^image\//, "");
        try {
            await window.api.post(apiPath("/gifs"), {
                image_bytes: b64,
                image_type: imageType,
                source_message_hash: msg.hash,
                name: null,
            });
            ToastUtils.success(t("gifs.saved"));
            await loadUserGifs();
        } catch (e) {
            const err = e?.response?.data?.error;
            if (err === "duplicate_gif") {
                ToastUtils.info(t("gifs.duplicate"));
            } else {
                ToastUtils.error(t("gifs.save_failed"));
            }
        }
    }

    function removeFileAttachment(file) {
        newMessageFiles.value = newMessageFiles.value.filter((newMessageFile) => {
            return newMessageFile !== file;
        });
    }

    function addNewLine() {
        // get cursor position for message input
        const input = messageInput.value;
        const cursorPosition = input.selectionStart;

        // insert a newline character after the cursor position
        const text = newMessageText.value;
        newMessageText.value = text.slice(0, cursorPosition) + "\n" + text.slice(cursorPosition);

        // move cursor to the position after the added newline
        const newCursorPosition = cursorPosition + 1;
        nextTick(() => {
            input.selectionStart = newCursorPosition;
            input.selectionEnd = newCursorPosition;
        });
    }

    function onEnterPressed() {
        // add new line on mobile
        if (isMobile.value) {
            addNewLine();
            return;
        }

        // send message on desktop
        sendMessage();
    }

    function onShiftEnterPressed() {
        addNewLine();
    }

    function addFilesToMessage() {
        fileInput.value?.click();
    }

    function findConversation(destinationHash) {
        return props.conversations.find((conversation) => {
            return conversation.destination_hash === destinationHash;
        });
    }

    async function markConversationAsRead(conversation, { force = false } = {}) {
        if (!conversation?.destination_hash) {
            return;
        }

        const wasUnread = conversation.is_unread === true;
        if (!wasUnread && !force) {
            return;
        }

        const identityKey = _draftIdentityKey();
        const identityGeneration = conversationLive._identityGeneration || 0;

        // Optimistic UI update, and roll back if the server call fails.
        conversation.is_unread = false;

        try {
            await window.api.post(apiPath(`/lxmf/conversations/${conversation.destination_hash}/mark-as-read`));
            if (
                conversationLive._unmounted ||
                (conversationLive._identityGeneration || 0) !== identityGeneration ||
                _draftIdentityKey() !== identityKey
            ) {
                return;
            }
            GlobalEmitter.emit(EMITTER_EVENTS.NOTIFICATIONS_CHANGED);
            NotificationUtils.clearMessageNotifications(conversation.destination_hash);
            if (wasUnread && useUnreadStore().unreadConversationsCount > 0) {
                useUnreadStore().unreadConversationsCount -= 1;
            }
        } catch (e) {
            if (
                conversationLive._unmounted ||
                (conversationLive._identityGeneration || 0) !== identityGeneration ||
                _draftIdentityKey() !== identityKey
            ) {
                return;
            }
            conversation.is_unread = wasUnread;
            console.log(e);
        }
    }

    function toggleSentMessageInfo(messageHash) {
        if (expandedMessageInfo.value === messageHash) {
            expandedMessageInfo.value = null;
        } else {
            expandedMessageInfo.value = messageHash;
        }
    }

    function toggleReceivedMessageInfo(messageHash) {
        if (expandedMessageInfo.value === messageHash) {
            expandedMessageInfo.value = null;
        } else {
            expandedMessageInfo.value = messageHash;
        }
    }

    function getMessageInfoLines(lxmfMessage, isOutbound) {
        const lines = [];

        if (isOutbound) {
            lines.push(`Created: ${Utils.convertUnixMillisToLocalDateTimeString(lxmfMessage.timestamp * 1000)}`);
        } else {
            lines.push(`Sent: ${Utils.convertUnixMillisToLocalDateTimeString(lxmfMessage.timestamp * 1000)}`);
            lines.push(`Received: ${Utils.convertDateTimeToLocalDateTimeString(new Date(lxmfMessage.created_at))}`);
        }

        lines.push(`Method: ${lxmfMessage.method ?? "unknown"}`);

        if (lxmfMessage.fields?.audio) {
            let audioSize = lxmfMessage.fields.audio.audio_size ?? 0;
            if (!audioSize && lxmfMessage.fields.audio.audio_bytes) {
                try {
                    audioSize = atob(lxmfMessage.fields.audio.audio_bytes).length;
                } catch {
                    audioSize = 0;
                }
            }
            if (audioSize > 0) lines.push(`Audio Attachment: ${formatBytes(audioSize)}`);
        }

        if (lxmfMessage.fields?.image) {
            let imageSize = lxmfMessage.fields.image.image_size ?? 0;
            if (!imageSize && lxmfMessage.fields.image.image_bytes) {
                try {
                    imageSize = atob(lxmfMessage.fields.image.image_bytes).length;
                } catch {
                    imageSize = 0;
                }
            }
            if (imageSize > 0) lines.push(`Image Attachment: ${formatBytes(imageSize)}`);
        }

        if (lxmfMessage.fields?.file_attachments) {
            let filesLength = 0;
            const fileAttachments = lxmfMessage.fields.file_attachments;
            if (Array.isArray(fileAttachments)) {
                for (const fileAttachment of fileAttachments) {
                    let fileBytesLength = fileAttachment?.file_size ?? null;
                    if (fileBytesLength == null) {
                        fileBytesLength = 0;
                        if (fileAttachment?.file_bytes) {
                            try {
                                fileBytesLength = atob(fileAttachment.file_bytes).length;
                            } catch {
                                fileBytesLength = 0;
                            }
                        }
                    }
                    const size = Number(fileBytesLength);
                    filesLength += Number.isFinite(size) ? size : 0;
                }
            }
            if (filesLength > 0) lines.push(`File Attachments: ${formatBytes(filesLength)}`);
        }

        if (!isOutbound) {
            if (lxmfMessage.quality != null) {
                lines.push(`Signal Quality: ${lxmfMessage.quality}%`);
            }
            if (lxmfMessage.rssi != null) {
                lines.push(`RSSI: ${lxmfMessage.rssi}dBm`);
            }
            if (lxmfMessage.snr != null) {
                lines.push(`SNR: ${lxmfMessage.snr}dB`);
            }
        }

        return lines;
    }

    return {
        formatTimeAgo,
        formatDateDividerLabel,
        formatDestinationHash,
        copyHash,
        formatBytes,
        base64ByteLength,
        formatBase64Bytes,
        openConversationPopout,
        onStartCall,
        collectImageFilesFromDataTransfer,
        attachPastedOrDroppedImageFiles,
        onMessagePaste,
        onComposerImageDragOver,
        onComposerImageDragLeave,
        onComposerImageDrop,
        pasteFromClipboard,
        onFileInputChange,
        clearFileInput,
        removeImageAttachment,
        onImageSelected,
        onStickerPickerClickOutside,
        toggleStickerPicker,
        onEmojiPickerClick,
        insertEmojiAtCaret,
        loadUserStickers,
        stickerImageUrl,
        onStickerPanelDragOver,
        onStickerPanelDragLeave,
        onStickerPanelDrop,
        triggerStickerUploadInput,
        onStickerUploadInputChange,
        mimeToStickerType,
        stickerTypeMaxBytes,
        uploadStickerImageFiles,
        addStickerFromLibrary,
        saveMessageImageToStickers,
        onGifsTabSelected,
        loadUserGifs,
        gifImageUrl,
        onGifPanelDragOver,
        onGifPanelDragLeave,
        onGifPanelDrop,
        triggerGifUploadInput,
        onGifUploadInputChange,
        mimeToGifType,
        uploadGifFiles,
        addGifFromLibrary,
        canSaveMessageImageAsGif,
        saveMessageImageToGifs,
        removeFileAttachment,
        addNewLine,
        onEnterPressed,
        onShiftEnterPressed,
        addFilesToMessage,
        findConversation,
        markConversationAsRead,
        toggleSentMessageInfo,
        toggleReceivedMessageInfo,
        getMessageInfoLines,
    };
}
