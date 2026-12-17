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
import { useConversationActionsInfo } from "./useConversationActionsInfo.js";

export function useConversationActionsTail(options = {}) {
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

    const actionsInfo = useConversationActionsInfo(options);
    const { addFilesToMessage } = actionsInfo;

    async function cancelSendingMessage(chatItem) {
        const lxmfMessage = chatItem?.lxmf_message;
        const lxmfMessageHash = lxmfMessage?.hash;
        if (!lxmfMessageHash) {
            return;
        }

        chatItem.is_actions_expanded = false;
        messageContextMenu.show = false;

        const cancelMatch = {
            pendingHash: _isPendingOutboundHash(lxmfMessageHash) ? lxmfMessageHash : null,
            messageHash: !_isPendingOutboundHash(lxmfMessageHash) ? lxmfMessageHash : null,
            cancelKey: _outboundPendingMatchKey(lxmfMessage),
        };
        conversationLive._outboundQueue.cancelJob(cancelMatch);

        if (_isPendingOutboundHash(lxmfMessageHash)) {
            removePendingOutboundPlaceholder(lxmfMessageHash);
            return;
        }

        if (!canCancelOutboundSend(chatItem)) {
            return;
        }

        try {
            const response = await window.api.post(apiPath(`/lxmf-messages/${lxmfMessageHash}/cancel`));
            const updated = response.data.lxmf_message;
            if (updated) {
                onLxmfMessageUpdated(updated);
            }
        } catch (e) {
            const message = e.response?.data?.message ?? "failed to cancel message";
            DialogUtils.alert(message);
            console.log(e);
        }
    }

    async function retrySendingMessage(chatItem) {
        const hash = chatItem.lxmf_message.hash;

        if (!_isPendingOutboundHash(hash)) {
            // server-backed items: attachments were stripped from the
            // stored fields blob sent to the UI, so the backend must
            // rebuild them from the original message row
            try {
                const response = await window.api.post(apiPath(`/lxmf-messages/${hash}/resend`));
                chatItems.value = chatItems.value.filter((item) => {
                    return !_hexEqual(item.lxmf_message?.hash, hash);
                });
                if (!isLxmfMessageInUi(response.data.lxmf_message.hash)) {
                    _pushChatItem({
                        type: "lxmf_message",
                        lxmf_message: normalizeLxmfMessage(response.data.lxmf_message, true),
                        is_outbound: true,
                    });
                }
                _invalidateDisplayGroupsCache();
                scrollMessagesToBottom();
            } catch (e) {
                const message = e.response?.data?.message || t("messages.failed_send_message");
                DialogUtils.alert(message);
                console.log(e);
            }
            return;
        }

        const storedJob = conversationLive._outboundJobsByPendingHash.get(hash);
        if (!storedJob) {
            // The placeholder only carries preview fields, never the real
            // attachment bytes. Without the original job there is nothing
            // honest to resend, so keep the bubble and explain.
            DialogUtils.alert(t("messages.retry_unavailable"));
            return;
        }
        if (conversationLive._retryingPendingHashes.has(hash)) {
            return;
        }
        conversationLive._retryingPendingHashes.add(hash);
        try {
            const retryJob = {
                destinationHash: storedJob.destinationHash,
                deliveryMethod: storedJob.deliveryMethod,
                text: storedJob.text,
                fields: { ...(storedJob.fields || {}) },
                images: (storedJob.images || []).map((image) => ({ ...image })),
                imagePreviewUrls: [...(storedJob.imagePreviewUrls || [])],
                replyToHash: storedJob.replyToHash,
                replyQuotedContent: storedJob.replyQuotedContent,
                myLxmfAddressHash: storedJob.myLxmfAddressHash,
                canOptimisticPending: storedJob.canOptimisticPending,
                cancelKey: storedJob.cancelKey,
                cancelled: false,
                dropped: false,
                messageHash: null,
                pendingHash: null,
            };
            conversationLive._outboundQueue.enqueue(retryJob);
            // The replacement is queued, so the failed bubble can go.
            conversationLive._outboundJobsByPendingHash.delete(hash);
            await deleteChatItem(chatItem, false);
            scrollMessagesToBottom();
        } finally {
            conversationLive._retryingPendingHashes.delete(hash);
        }
    }

    async function retryAllFailedOrCancelledMessages() {
        const failedItems = selectedPeerChatItems.value.filter(
            (item) => item.is_outbound && ["failed", "cancelled"].includes(item.lxmf_message?.state)
        );
        if (failedItems.length === 0) return;

        if (!(await DialogUtils.confirm(t("messages.retry_failed_confirm", { count: failedItems.length })))) {
            return;
        }

        for (const item of failedItems) {
            await retrySendingMessage(item);
        }
    }

    function locationSettingsToastAction() {
        return {
            label: t("common.configure"),
            handler: () => resolveRouter().push({ name: "settings", query: { section: "location" } }),
        };
    }

    async function shareLocation() {
        const toastKey = "location_share";
        try {
            if (props.config?.location_source === "disabled") {
                ToastUtils.show(t("messages.location_disabled"), "error", 8000, toastKey, {
                    label: t("common.configure"),
                    handler: () => resolveRouter().push({ name: "settings", query: { section: "location" } }),
                });
                return;
            }

            if (props.config?.location_source === "manual") {
                const lat = parseFloat(props.config.location_manual_lat);
                const lon = parseFloat(props.config.location_manual_lon);
                const alt = parseFloat(props.config.location_manual_alt);

                if (isNaN(lat) || isNaN(lon)) {
                    ToastUtils.error("Invalid manual coordinates in settings", 5000, toastKey);
                    return;
                }

                newMessageTelemetry.value = {
                    latitude: lat,
                    longitude: lon,
                    altitude: isNaN(alt) ? 0 : alt,
                    speed: 0,
                    bearing: 0,
                    accuracy: 0,
                    last_update: Math.floor(Date.now() / 1000),
                };
                sendMessage();
                ToastUtils.success(t("messages.location_sent"), 3000, toastKey);
                return;
            }

            if (props.config?.location_source === "android") {
                if (!isAndroidLocationSupported()) {
                    ToastUtils.show(
                        t("messages.location_android_unavailable"),
                        "error",
                        8000,
                        toastKey,
                        locationSettingsToastAction()
                    );
                    return;
                }
                ToastUtils.loading(t("messages.fetching_location"), 0, toastKey);
                try {
                    const pos = await getAndroidPosition();
                    newMessageTelemetry.value = {
                        latitude: pos.latitude,
                        longitude: pos.longitude,
                        altitude: pos.altitude || 0,
                        speed: (pos.speed || 0) * 3.6, // m/s to km/h
                        bearing: pos.bearing || 0,
                        accuracy: pos.accuracy || 0,
                        last_update: Math.floor(pos.time ? pos.time / 1000 : Date.now() / 1000),
                    };
                    sendMessage();
                    ToastUtils.success(t("messages.location_sent"), 3000, toastKey);
                } catch (err) {
                    const key =
                        err?.code === "permission_denied"
                            ? "messages.location_permission_denied"
                            : err?.code === "location_disabled"
                              ? "messages.location_service_off"
                              : "messages.location_failed";
                    ToastUtils.show(t(key), "error", 8000, toastKey, locationSettingsToastAction());
                }
                return;
            }

            if (!navigator.geolocation) {
                DialogUtils.alert(t("map.geolocation_not_supported"));
                return;
            }

            ToastUtils.loading(t("messages.fetching_location"), 0, toastKey);

            navigator.geolocation.getCurrentPosition(
                (position) => {
                    newMessageTelemetry.value = {
                        latitude: position.coords.latitude,
                        longitude: position.coords.longitude,
                        altitude: position.coords.altitude || 0,
                        speed: (position.coords.speed || 0) * 3.6, // m/s to km/h
                        bearing: position.coords.heading || 0,
                        accuracy: position.coords.accuracy || 0,
                        last_update: Math.floor(Date.now() / 1000),
                    };
                    sendMessage();
                    ToastUtils.success(t("messages.location_sent"), 3000, toastKey);
                },
                () => {
                    ToastUtils.show(
                        t("messages.location_failed"),
                        "error",
                        8000,
                        toastKey,
                        locationSettingsToastAction()
                    );
                },
                {
                    enableHighAccuracy: true,
                    timeout: 30000,
                    maximumAge: 0,
                }
            );
        } catch (e) {
            console.log(e);
            ToastUtils.error(`Error: ${e.message}`, 5000, toastKey);
        }
    }

    async function requestLocation() {
        try {
            if (!props.selectedPeer) return;

            // Send a telemetry request command
            await window.api.post(apiPath("/lxmf-messages/send"), {
                lxmf_message: {
                    destination_hash: props.selectedPeer.destination_hash,
                    content: "",
                    fields: {
                        commands: [{ "0x01": Math.floor(Date.now() / 1000) }],
                    },
                },
            });

            ToastUtils.success(t("messages.location_request_sent"));
        } catch (e) {
            console.log(e);
            ToastUtils.error(t("messages.failed_send_location_request"));
        }
    }

    function normalizeSidebandCommandKey(key) {
        return normalizeSidebandCommandKeyHelper(key);
    }

    function onComposerSendClick() {
        if (pendingSendAsCommandOrRequest.value) {
            void sendCommandOrRequest();
            return;
        }
        void sendMessage();
    }

    function toggleLocationActionMenu() {
        showLocationActionMenu.value = !showLocationActionMenu.value;
    }

    function closeLocationActionMenu() {
        showLocationActionMenu.value = false;
    }

    function toggleMobileAttachmentMenu() {
        showMobileAttachmentMenu.value = !showMobileAttachmentMenu.value;
        if (!showMobileAttachmentMenu.value) {
            mobileImageQualityOpen.value = false;
        }
    }

    function closeMobileAttachmentMenu() {
        showMobileAttachmentMenu.value = false;
        mobileImageQualityOpen.value = false;
    }

    function onMobileAttachImageQuality(quality) {
        closeMobileAttachmentMenu();
        addImageButton.value?.addImage(quality);
    }

    function onMobileAttachVideo() {
        closeMobileAttachmentMenu();
        videoInput.value?.click();
    }

    function onMobileAttachFiles() {
        closeMobileAttachmentMenu();
        addFilesToMessage();
    }

    function onMobileShareLocation() {
        closeMobileAttachmentMenu();
        selectSendLocation();
    }

    function onMobileRequestLocation() {
        closeMobileAttachmentMenu();
        selectRequestLocation();
    }

    function onMobileTranslate() {
        closeMobileAttachmentMenu();
        toggleComposeTranslateTargetBar();
    }

    async function selectSendLocation() {
        closeLocationActionMenu();
        await shareLocation();
    }

    async function selectRequestLocation() {
        closeLocationActionMenu();
        await requestLocation();
    }

    function enableNextSendAsCommandOrRequest() {
        pendingSendAsCommandOrRequest.value = true;
    }

    async function sendCommandOrRequest() {
        try {
            if (!props.selectedPeer) return;
            const commands = parseCommandOrRequestText(newMessageText.value);
            await window.api.post(apiPath("/lxmf-messages/send"), {
                lxmf_message: {
                    destination_hash: props.selectedPeer.destination_hash,
                    content: "",
                    fields: { commands },
                },
            });
            newMessageText.value = "";
            pendingSendAsCommandOrRequest.value = false;
            ToastUtils.success("Command or request sent");
        } catch (e) {
            console.log(e);
            ToastUtils.error(`Failed to send command/request: ${e.message}`);
        }
    }

    function viewLocationOnMap(location) {
        // navigate to map and center on location
        resolveRouter().push({
            name: "map",
            query: {
                lat: location.latitude,
                lon: location.longitude,
                zoom: 15,
            },
        });
    }

    function openMapShareFromParsed(parsed) {
        if (!parsed) {
            return;
        }
        const query = {
            lat: String(parsed.lat),
            lon: String(parsed.lon),
            zoom: String(parsed.zoom),
        };
        if (parsed.layers) {
            query.layers = parsed.layers;
        }
        if (parsed.label) {
            query.label = parsed.label;
        }
        resolveRouter().push({
            name: "map",
            query,
        });
    }

    async function copyMapShareUri(uri) {
        if (!uri) {
            return;
        }
        const ok = await copyTextToClipboard(uri);
        if (ok) {
            ToastUtils.success(t("messages.map_link_copied"));
        } else {
            ToastUtils.error(t("messages.clipboard_write_unavailable"));
        }
    }

    async function openRelayShareFromParsed(parsed) {
        if (!parsed) {
            return;
        }
        if (useConfigStore().config?.rrc_enabled === false) {
            ToastUtils.warning(t("messages.relay_link_disabled"));
            return;
        }
        try {
            const result = await applyRelayShareLink(parsed);
            await resolveRouter().push({
                name: "relay-chat",
                query: {
                    hub: result.hub_hash,
                    ...(result.room ? { room: result.room } : {}),
                },
            });
            ToastUtils.success(t("messages.relay_link_opened"));
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("messages.relay_link_failed"));
        }
    }

    async function copyRelayShareUri(uri) {
        if (!uri) {
            return;
        }
        const ok = await copyTextToClipboard(uri);
        if (ok) {
            ToastUtils.success(t("messages.relay_link_copied"));
        } else {
            ToastUtils.error(t("messages.clipboard_write_unavailable"));
        }
    }

    function isTelemetryOnly(msg) {
        return isTelemetryOnlyMessage(msg);
    }

    function hasRenderableContent(msg) {
        return messageHasRenderableContent(msg);
    }

    function hasFileAttachments(msg) {
        return messageHasFileAttachments(msg);
    }

    function hasMessageBubble(chatItem) {
        return computeHasMessageBubble(chatItem, (item) => shouldHideAutoImageCaption(item));
    }

    function isFileOnlyMessage(chatItem) {
        return computeIsFileOnlyMessage(chatItem, (item) => shouldHideAutoImageCaption(item));
    }

    function isImageOnlyMessage(chatItem) {
        return computeIsImageOnlyMessage(chatItem, (item) => shouldHideAutoImageCaption(item));
    }

    async function toggleTracking() {
        if (!props.selectedPeer) return;
        const hash = props.selectedPeer.destination_hash;
        try {
            const response = await window.api.post(apiPath(`/telemetry/tracking/${hash}/toggle`), {
                is_tracking: !props.selectedPeer.is_tracking,
            });
            // Emit event to parent to update peer status
            emit("update-peer-tracking", {
                destination_hash: hash,
                is_tracking: response.data.is_tracking,
            });
            ToastUtils.success(response.data.is_tracking ? t("map.tracking_enabled") : t("map.tracking_disabled"));
        } catch (e) {
            console.error("Failed to toggle tracking", e);
            ToastUtils.error(t("map.failed_update_tracking"));
        }
    }

    return {
        ...actionsInfo,
        cancelSendingMessage,
        retrySendingMessage,
        retryAllFailedOrCancelledMessages,
        locationSettingsToastAction,
        shareLocation,
        requestLocation,
        normalizeSidebandCommandKey,
        onComposerSendClick,
        toggleLocationActionMenu,
        closeLocationActionMenu,
        toggleMobileAttachmentMenu,
        closeMobileAttachmentMenu,
        onMobileAttachImageQuality,
        onMobileAttachVideo,
        onMobileAttachFiles,
        onMobileShareLocation,
        onMobileRequestLocation,
        onMobileTranslate,
        selectSendLocation,
        selectRequestLocation,
        enableNextSendAsCommandOrRequest,
        sendCommandOrRequest,
        viewLocationOnMap,
        openMapShareFromParsed,
        copyMapShareUri,
        openRelayShareFromParsed,
        copyRelayShareUri,
        isTelemetryOnly,
        hasRenderableContent,
        hasFileAttachments,
        hasMessageBubble,
        isFileOnlyMessage,
        isImageOnlyMessage,
        toggleTracking,
    };
}
