<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <ConversationViewerLayout
        ref="conversationViewerLayout"
        v-model:is-telemetry-history-modal-open="isTelemetryHistoryModalOpen"
        v-model:show-telemetry-in-chat="showTelemetryInChat"
        v-model:contacts-search="contactsSearch"
        v-model:is-share-contact-modal-open="isShareContactModalOpen"
        v-model:stranger-banner-dismissed="strangerBannerDismissed"
        v-model:new-message-text="newMessageText"
        v-model:mobile-image-quality-open="mobileImageQualityOpen"
        v-model:emoji-sticker-tab="emojiStickerTab"
        v-model:active-sticker-pack-id="activeStickerPackId"
        v-model:translate-target-modal-value="translateTargetModalValue"
        v-model:new-message-delivery-method="newMessageDeliveryMethod"
        v-model:compose-address="composeAddress"
        v-model:is-compose-input-focused="isComposeInputFocused"
        v-model:peer-translate-auto="peerTranslateAuto"
        v-model:is-paper-message-modal-open="isPaperMessageModalOpen"
        v-model:is-paper-message-result-modal-open="isPaperMessageResultModalOpen"
        v-model:generated-paper-message-uri="generatedPaperMessageUri"
        v-model:is-raw-message-modal-open="isRawMessageModalOpen"
        :selected-peer="selectedPeer"
        :config-store="configStore"
        :is-selected-peer-blocked="isSelectedPeerBlocked"
        :compact-peer-actions="compactPeerActions"
        :has-failed-or-cancelled-messages="hasFailedOrCancelledMessages"
        :message-icon-style="messageIconStyle"
        :selected-peer-path="selectedPeerPath"
        :peer-path-snapshot="peerPathSnapshot"
        :peer-path-loading="peerPathLoading"
        :peer-path-warming="peerPathWarming"
        :selected-peer-signal-metrics="selectedPeerSignalMetrics"
        :selected-peer-lxmf-stamp-info="selectedPeerLxmfStampInfo"
        :pathfinder-in-progress="pathfinderInProgress"
        :update-custom-display-name="conversationBridge.updateCustomDisplayName"
        :copy-hash="conversationBridge.copyHash"
        :on-destination-path-click="conversationBridge.onDestinationPathClick"
        :on-signal-metrics-click="conversationBridge.onSignalMetricsClick"
        :on-stamp-info-click="conversationBridge.onStampInfoClick"
        :run-path-finder-quick-request="conversationBridge.runPathFinderQuickRequest"
        :run-path-finder-force-find="conversationBridge.runPathFinderForceFind"
        :run-path-finder-drop-and-request="conversationBridge.runPathFinderDropAndRequest"
        :on-conversation-deleted="conversationBridge.onConversationDeleted"
        :open-conversation-popout="conversationBridge.openConversationPopout"
        :retry-all-failed-or-cancelled-messages="conversationBridge.retryAllFailedOrCancelledMessages"
        :on-start-call="conversationBridge.onStartCall"
        :open-share-contact-modal="conversationBridge.openShareContactModal"
        :close="close"
        :selected-peer-telemetry-items="selectedPeerTelemetryItems"
        :format-time-ago="conversationBridge.formatTimeAgo"
        :telemetry-modal-gradient-suffix="telemetryModalGradientSuffix"
        :view-location-on-map="conversationBridge.viewLocationOnMap"
        :filtered-contacts="filteredContacts"
        :lxmf-contact-resolved-icon="lxmfContactResolvedIcon"
        :lxmf-delivery-destination-hex-from-contact="lxmfDeliveryDestinationHexFromContact"
        :share-contact="conversationBridge.shareContact"
        :composer-image-drop-active="composerImageDropActive"
        :on-composer-image-drag-over="conversationBridge.onComposerImageDragOver"
        :on-composer-image-drag-leave="conversationBridge.onComposerImageDragLeave"
        :on-composer-image-drop="conversationBridge.onComposerImageDrop"
        :is-stranger-peer="isStrangerPeer"
        :show-unknown-contact-banner="showUnknownContactBanner"
        :add-stranger-as-contact="conversationBridge.addStrangerAsContact"
        :use-virtual-message-list="useVirtualMessageList"
        :messages-viewport-ready="messagesViewportReady"
        :on-messages-scroll="conversationBridge.onMessagesScroll"
        :selected-peer-chat-items="selectedPeerChatItems"
        :composer-content-pad="composerContentPad"
        :is-loading-previous="isLoadingPrevious"
        :has-more-previous="hasMorePrevious"
        :load-previous="conversationBridge.loadPrevious"
        :selected-peer-chat-display-groups-oldest-first-augmented="selectedPeerChatDisplayGroupsOldestFirstAugmented"
        :conversation-viewer-self="conversationViewerSelf"
        :fresh-inbound-flow-keys="freshInboundFlowKeys"
        :get-messages-scroll-element="conversationBridge.getMessagesScrollElement"
        :reaction-picker-chat-item="reactionPickerChatItem"
        :close-reaction-picker="closeReactionPicker"
        :reaction-picker-style="reactionPickerStyle"
        :on-reaction-picker-drag-start="conversationBridge.onReactionPickerDragStart"
        :emoji-picker-data-url="emojiPickerDataUrl"
        :emoji-picker-theme-class="emojiPickerThemeClass"
        :on-reaction-picker-emoji-click="conversationBridge.onReactionPickerEmojiClick"
        :auto-scroll-on-new-message="autoScrollOnNewMessage"
        :scroll-fab-bottom="scrollFabBottom"
        :scroll-messages-to-bottom="conversationBridge.scrollMessagesToBottom"
        :composer-chrome-style="composerChromeStyle"
        :new-message-images="newMessageImages"
        :new-message-image-urls="newMessageImageUrls"
        :new-message-audio="newMessageAudio"
        :new-message-files="newMessageFiles"
        :format-bytes="conversationBridge.formatBytes"
        :open-image="openImage"
        :remove-image-attachment="conversationBridge.removeImageAttachment"
        :remove-audio-attachment="removeAudioAttachment"
        :remove-file-attachment="conversationBridge.removeFileAttachment"
        :on-sticker-picker-click-outside="conversationBridge.onStickerPickerClickOutside"
        :close-mobile-attachment-menu="conversationBridge.closeMobileAttachmentMenu"
        :toggle-mobile-attachment-menu="conversationBridge.toggleMobileAttachmentMenu"
        :show-mobile-attachment-menu="showMobileAttachmentMenu"
        :on-mobile-attach-image-quality="conversationBridge.onMobileAttachImageQuality"
        :on-mobile-attach-video="conversationBridge.onMobileAttachVideo"
        :on-mobile-share-location="conversationBridge.onMobileShareLocation"
        :on-mobile-request-location="conversationBridge.onMobileRequestLocation"
        :on-mobile-attach-files="conversationBridge.onMobileAttachFiles"
        :on-mobile-translate="conversationBridge.onMobileTranslate"
        :has-translator="hasTranslator"
        :is-translating-message="isTranslatingMessage"
        :compose-input-placeholder="composeInputPlaceholder"
        :on-enter-pressed="conversationBridge.onEnterPressed"
        :on-shift-enter-pressed="conversationBridge.onShiftEnterPressed"
        :on-message-paste="conversationBridge.onMessagePaste"
        :is-recording-audio-attachment="isRecordingAudioAttachment"
        :start-recording-audio-attachment="startRecordingAudioAttachment"
        :stop-recording-audio-attachment="stopRecordingAudioAttachment"
        :audio-attachment-recording-duration="audioAttachmentRecordingDuration"
        :toggle-sticker-picker="conversationBridge.toggleStickerPicker"
        :is-sticker-picker-open="isStickerPickerOpen"
        :sticker-drop-active="stickerDropActive"
        :gif-drop-active="gifDropActive"
        :on-emoji-picker-click="conversationBridge.onEmojiPickerClick"
        :on-sticker-panel-drag-over="conversationBridge.onStickerPanelDragOver"
        :on-sticker-panel-drag-leave="conversationBridge.onStickerPanelDragLeave"
        :on-sticker-panel-drop="conversationBridge.onStickerPanelDrop"
        :on-sticker-upload-input-change="conversationBridge.onStickerUploadInputChange"
        :user-sticker-packs="userStickerPacks"
        :visible-stickers="visibleStickers"
        :sticker-image-url="conversationBridge.stickerImageUrl"
        :add-sticker-from-library="conversationBridge.addStickerFromLibrary"
        :is-sticker-uploading="isStickerUploading"
        :trigger-sticker-upload-input="conversationBridge.triggerStickerUploadInput"
        :on-gifs-tab-selected="conversationBridge.onGifsTabSelected"
        :on-gif-panel-drag-over="conversationBridge.onGifPanelDragOver"
        :on-gif-panel-drag-leave="conversationBridge.onGifPanelDragLeave"
        :on-gif-panel-drop="conversationBridge.onGifPanelDrop"
        :on-gif-upload-input-change="conversationBridge.onGifUploadInputChange"
        :user-gifs="userGifs"
        :gif-image-url="conversationBridge.gifImageUrl"
        :add-gif-from-library="conversationBridge.addGifFromLibrary"
        :is-gif-uploading="isGifUploading"
        :trigger-gif-upload-input="conversationBridge.triggerGifUploadInput"
        :can-send-message="canSendMessage"
        :can-generate-paper-message="canGeneratePaperMessage"
        :send-message-pathfinding-tooltip="sendMessagePathfindingTooltip"
        :on-composer-send-click="conversationBridge.onComposerSendClick"
        :enable-next-send-as-command-or-request="conversationBridge.enableNextSendAsCommandOrRequest"
        :generate-paper-message-from-composition="conversationBridge.generatePaperMessageFromComposition"
        :replying-to="replyingTo"
        :cancel-reply="conversationBridge.cancelReply"
        :translate-target-bar-open="translateTargetBarOpen"
        :translate-target-modal-context="translateTargetModalContext"
        :translate-target-select-options="translateTargetSelectOptions"
        :is-translate-target-modal-working="isTranslateTargetModalWorking"
        :confirm-translate-target-modal="conversationBridge.confirmTranslateTargetModal"
        :close-translate-target-modal="conversationBridge.closeTranslateTargetModal"
        :on-image-selected="conversationBridge.onImageSelected"
        :on-file-input-change="conversationBridge.onFileInputChange"
        :message-context-menu="messageContextMenu"
        :lxmf-reaction-emojis="lxmfReactionEmojis"
        :reply-to-message="conversationBridge.replyToMessage"
        :copyable-message-plain-text="conversationBridge.copyableMessagePlainText"
        :copy-message-from-context-menu="conversationBridge.copyMessageFromContextMenu"
        :can-translate-message-bubble-from-menu="conversationBridge.canTranslateMessageBubbleFromMenu"
        :open-bubble-translate-from-context-menu="conversationBridge.openBubbleTranslateFromContextMenu"
        :send-reaction-emoji-from-menu="conversationBridge.sendReactionEmojiFromMenu"
        :open-reaction-picker="conversationBridge.openReactionPicker"
        :show-raw-message="conversationBridge.showRawMessage"
        :download-message-image="downloadMessageImage"
        :copy-message-image-to-clipboard="copyMessageImageToClipboard"
        :save-message-image-to-stickers="conversationBridge.saveMessageImageToStickers"
        :can-save-message-image-as-gif="conversationBridge.canSaveMessageImageAsGif"
        :save-message-image-to-gifs="conversationBridge.saveMessageImageToGifs"
        :can-cancel-outbound-send="conversationBridge.canCancelOutboundSend"
        :cancel-sending-message="conversationBridge.cancelSendingMessage"
        :is-outbound-resendable="conversationBridge.isOutboundResendable"
        :retry-sending-message="conversationBridge.retrySendingMessage"
        :lift-banishment-from-message-menu="conversationBridge.liftBanishmentFromMessageMenu"
        :delete-chat-item="conversationBridge.deleteChatItem"
        :focus-compose-input="conversationBridge.focusComposeInput"
        :sync-propagation-node="conversationBridge.syncPropagationNode"
        :propagation-sync-overlay-icon="propagationSyncOverlayIcon"
        :is-syncing-propagation-node="isSyncingPropagationNode"
        :propagation-sync-result="propagationSyncResult"
        :copy-my-address="conversationBridge.copyMyAddress"
        :latest-conversations="latestConversations"
        :on-compose-enter-pressed="conversationBridge.onComposeEnterPressed"
        :handle-compose-input-up="conversationBridge.handleComposeInputUp"
        :handle-compose-input-down="conversationBridge.handleComposeInputDown"
        :on-compose-input-blur="conversationBridge.onComposeInputBlur"
        :compose-suggestions="composeSuggestions"
        :selected-compose-suggestion-index="selectedComposeSuggestionIndex"
        :select-compose-suggestion="conversationBridge.selectComposeSuggestion"
        :format-destination-hash="conversationBridge.formatDestinationHash"
        :image-modal-url="imageModalUrl"
        :image-modal-gallery="imageModalGallery"
        :image-modal-index="imageModalIndex"
        :close-image-modal="closeImageModal"
        :image-modal-navigate="imageModalNavigate"
        :download-image-modal-current="downloadImageModalCurrent"
        :on-image-modal-context-menu="onImageModalContextMenu"
        :image-modal-context-menu="imageModalContextMenu"
        :copy-image-modal-current-to-clipboard="copyImageModalCurrentToClipboard"
        :paper-message-hash="paperMessageHash"
        :on-translate-target-bar-click-outside="conversationBridge.onTranslateTargetBarClickOutside"
        :raw-message-data="rawMessageData"
        :raw-message-has-stored-path="rawMessageHasStoredPath"
        :is-raw-message-body-oversized="isRawMessageBodyOversized"
        :raw-message-body-char-count="rawMessageBodyCharCount"
        :raw-message-json-preview-pretty="rawMessageJsonPreviewPretty"
        :copy-raw-message-modal-content="conversationBridge.copyRawMessageModalContent"
        @update:selected-peer="emit('update:selectedPeer', $event)"
    />
</template>

<script setup>
import { useConfigStore } from "../../js/stores/configStore";
import { useUnreadStore } from "../../js/stores/unreadStore";
import Utils from "../../js/Utils";
import { copyTextToClipboard, copyImageBlobToClipboard, readTextFromClipboard } from "../../js/clipboardUtils.js";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";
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
import { fromNow } from "../../libs/datetime.js";

const SCROLL_SETTLE_MAX_PASSES = 24;
const OPEN_CONVERSATION_SCROLL_FOLLOW_MS = 4000;
const LXMF_DIRECT_DELIVERY_TRANSFER_LIMIT_BYTES = 10 * 1000 * 1000;
const SEND_OVERSIZED_CONFIRM_BYTES = 1000 * 900;
// Bounds the in-memory window during deep scroll-back. Tail items are dropped
// and refetched when the user scrolls back to the newest edge.
const MAX_CHAT_ITEMS = 2000;

import ToastUtils from "../../js/ToastUtils";
import { showDeliveryHelptips } from "../../js/HelptipUtils.js";
import { shouldShowDeliveryHelptips } from "../../js/helptipPolicy.js";
import NotificationUtils from "../../js/NotificationUtils";
import {
    lxmfContactResolvedIcon as lxmfContactResolvedIconHelper,
    lxmfDeliveryDestinationHexFromContact as lxmfDeliveryDestinationHexFromContactHelper,
} from "./lxmf/contactDisplay.js";
import {
    normalizeLxmfMessage as normalizeLxmfMessageHelper,
    normalizeSidebandCommandKey as normalizeSidebandCommandKeyHelper,
} from "./lxmf/normalize.js";
import MarkdownRenderer from "../../js/MarkdownRenderer";
import { handleRichHtmlLinkClick } from "../../js/NomadRichHtmlLinks.js";
import { findMapUriInContent, mapLinkKindFromMessage, parseMeshchatMapUri } from "../../js/mapLinkUtils.js";
import { getAndroidPosition, isAndroidLocationSupported } from "../../js/androidLocation.js";
import { applyRelayShareLink, findRelayUriInContent, parseRelayUri } from "../../js/relayLinkUtils.js";
import { LXMF_REACTION_EMOJIS, mergeLxmfReactionRowsIntoMessages } from "../../js/lxmfReactions";
import { createOutboundQueue } from "../../js/outboundSendQueue";
import { useImageModal } from "../../js/messages/useImageModal.js";
import { useAudioAttachment } from "../../js/messages/useAudioAttachment.js";
import { useMessageDrafts } from "../../js/messages/useMessageDrafts.js";
import { usePaperIngest } from "../../js/messages/usePaperIngest.js";
import {
    isOpportunisticDeferredDelivery as isOpportunisticDeferredDeliveryStatus,
    lxmfStateWouldRegress,
    outboundBubbleStatusIconName as resolveOutboundBubbleStatusIconName,
    outboundBubbleStatusTitleKey as resolveOutboundBubbleStatusTitleKey,
} from "../../js/outboundMessageStatus.js";
import emojiPickerEnDataUrl from "emoji-picker-element-data/en/emojibase/data.json?url";
import { uuidv4 } from "../../libs/uuid.js";
import {
    contentFingerprint,
    getCachedTranslation,
    putCachedTranslation,
} from "../../js/translation/messageTranslationCache.js";
import { apiPath, STORAGE_KEYS } from "../../js/constants";
import { createRelayChatPageSelfProxy } from "../../js/relay/relayChatPageSelfProxy.js";
import * as gifsApi from "../../js/api/gifs.js";
import * as lxmfMessagesApi from "../../js/api/lxmfMessages.js";
import * as stickersApi from "../../js/api/stickers.js";
import { getUiI18n, useTranslateUi } from "../../js/localeLoader.js";
import { computed, getCurrentInstance, nextTick, reactive, ref, watch } from "vue";

let translationServiceModulePromise = null;
import { useConversationActionsTail } from "./useConversationActionsTail.js";
import { useConversationActions } from "./useConversationActions.js";
import { useConversationCompose } from "./useConversationCompose.js";
import { useConversationPageComputeds } from "./useConversationPageComputeds.js";
import { useConversationScroll } from "./useConversationScroll.js";
import { useConversationTranslate } from "./useConversationTranslate.js";
import { buildConversationComposableOptions } from "./conversationComposableOptions.js";
import { buildConversationViewerExpose } from "./conversationViewerExpose.js";
import ConversationViewerLayout from "./ConversationViewerLayout.vue";
import { installConversationDomRefSync } from "./conversationDomRefs.js";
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
defineOptions({ name: "ConversationViewer" });
const props = defineProps({
    config: {
        type: Object,
        required: false,
        default: null,
    },
    myLxmfAddressHash: {
        type: String,
        required: false,
        default: "",
    },
    selectedPeer: {
        default: null,
        validator(value) {
            return value == null || (typeof value === "object" && !Array.isArray(value));
        },
    },
    conversations: {
        type: Array,
        required: true,
    },
});
const emit = defineEmits([
    "close",
    "reload-conversations",
    "update:selectedPeer",
    "update-peer-tracking",
    "outbound-compose-enqueued",
]);
let _outboundQueue = undefined;
let _outboundJobsByPendingHash = undefined;
let _retryingPendingHashes;
let _freshInboundFlowTimers = new Set();
let _composerOverlayObserver = undefined;
let _visualViewport = undefined;
let _markReadTarget = undefined;
let _unmounted = undefined;
let _paintedFirstPageFromCache = undefined;
let _sendMessageChain = undefined;
let _openConversationScrollPinTimer = undefined;
let _markReadQueued = undefined;
let _audioDecodeInFlight = undefined;
let _audioLoadIdle = undefined;
let _audioLoadTimer = undefined;
let _chatHeadTrimQueued = undefined;

const instance = getCurrentInstance();
const ownerInstance = instance;
function resolveRouter() {
    return (getCurrentInstance() ?? ownerInstance)?.proxy?.$router;
}
function resolveRoute() {
    return (getCurrentInstance() ?? ownerInstance)?.proxy?.$route;
}
const configStore = useConfigStore();
const t = useTranslateUi();
const conversationViewerLayout = ref(null);
const conversationPeerHeader = ref(null);
const composeInput = ref(null);
const videoInput = ref(null);
const fileInput = ref(null);
const addImageButton = ref(null);
const gifUploadInput = ref(null);
const stickerUploadInput = ref(null);
const messageInput = ref(null);
const messagesScroll = ref(null);
const messageListVirtual = ref(null);
const reactionPickerPanel = ref(null);
const composerOverlay = ref(null);
const conversationComposer = ref(null);
const conversationChatItems = ref(null);
const conversationNoPeer = ref(null);
const conversationImageModalHost = ref(null);
const imageModal = ref(null);

const { syncComposerDomRefs } = installConversationDomRefSync({
    conversationViewerLayout,
    conversationPeerHeader,
    conversationComposer,
    fileInput,
    videoInput,
    reactionPickerPanel,
    conversationChatItems,
    conversationNoPeer,
    conversationImageModalHost,
    messagesScroll,
    messageListVirtual,
    composeInput,
    imageModal,
    messageInput,
    composerOverlay,
    stickerUploadInput,
    gifUploadInput,
    addImageButton,
});
const peerPathSnapshot = ref(null);
const deliveryHelptipCache = reactive({});
const peerPathLoading = ref(false);
const peerPathWarming = ref(false);
const peerPathRequestSequence = ref(0);
const selectedPeerLxmfStampInfo = ref(null);
const selectedPeerSignalMetrics = ref(null);
const pathfinderInProgress = ref(false);
const lxmfMessagesRequestSequence = ref(0);
const lxmfMessagesResyncSequence = ref(0);
const initialLoadSequence = ref(0);
const chatItems = ref([]);
const displayGroupsNewestFirst = ref(null);
const displayGroupsCachePeerItemCount = ref(-1);
const displayGroupsCacheSignature = ref("");
const isLoadingPrevious = ref(false);
const loadPreviousInFlight = ref(0);
const hasMorePrevious = ref(true);
const chatWindowTailTrimmed = ref(false);
const freshInboundFlowKeys = ref(new Set());
const newMessageDeliveryMethod = ref(null);
const newMessageText = ref("");
const newMessageImages = ref([]);
const newMessageImageUrls = ref([]);
const newMessageTelemetry = ref(null);
const newMessageFiles = ref([]);
const pendingSendAsCommandOrRequest = ref(false);
const showLocationActionMenu = ref(false);
const showMobileAttachmentMenu = ref(false);
const mobileImageQualityOpen = ref(false);
const isTranslatingMessage = ref(false);
const autoScrollOnNewMessage = ref(true);
const composeAddress = ref("");
const isComposeInputFocused = ref(false);
const selectedComposeSuggestionIndex = ref(-1);
const isShareContactModalOpen = ref(false);
const contacts = ref([]);
const contactsSearch = ref("");
const lxmfMessageAudioAttachmentCache = reactive({});
const lxmfMessageAudioAttachmentOrder = ref([]);
const isDownloadingAudio = reactive({});
const expandedMessageInfo = ref(null);
const isSelectedPeerBlocked = ref(false);
const isStrangerPeer = ref(false);
const strangerBannerDismissed = ref(false);
const isGeneratingPaperMessage = ref(false);
const paperGenerateTimeout = ref(null);
const generatedPaperMessageUri = ref(null);
const isPaperMessageResultModalOpen = ref(false);
const lxmfAudioModeToCodec2ModeMap = reactive({
    // https://github.com/markqvist/LXMF/blob/master/LXMF/LXMF.py#L21
    0x01: "450PWB", // AM_CODEC2_450PWB
    0x02: "450", // AM_CODEC2_450
    0x03: "700C", // AM_CODEC2_700C
    0x04: "1200", // AM_CODEC2_1200
    0x05: "1300", // AM_CODEC2_1300
    0x06: "1400", // AM_CODEC2_1400
    0x07: "1600", // AM_CODEC2_1600
    0x08: "2400", // AM_CODEC2_2400
    0x09: "3200", // AM_CODEC2_3200
});
const isPaperMessageModalOpen = ref(false);
const paperMessageHash = ref(null);
const isRawMessageModalOpen = ref(false);
const rawMessageData = ref(null);
const hasTranslator = ref(false);
const translatorLanguages = ref([]);
const translateTargetBarOpen = ref(false);
const peerTranslateAuto = ref(false);
const translateTargetModalValue = ref("en");
const translateTargetModalContext = ref(null);
const isTranslateTargetModalWorking = ref(false);
const bubbleTranslateBarIgnoreOutsideUntil = ref(0);
const messageBubbleTranslation = reactive({});
const propagationNodeStatus = ref(null);
const propagationSyncResult = ref(null);
const propagationSyncState = ref(null);
const propagationStatusInterval = ref(null);
const showTelemetryInChat = ref(false);
const isTelemetryHistoryModalOpen = ref(false);
const replyingTo = ref(null);
const messageContextMenu = reactive({
    show: false,
    x: 0,
    y: 0,
    chatItem: null,
    justOpened: false,
    openedFromBubble: false,
});
const lxmfReactionEmojis = ref(LXMF_REACTION_EMOJIS);
const reactionPickerChatItem = ref(null);
const reactionPickerPos = ref(null);
const reactionDragState = ref(null);
const reactionDragCleanup = ref(null);
const reactionSendInFlight = ref(null);
const userStickers = ref([]);
const userStickerPacks = ref([]);
const activeStickerPackId = ref(null);
const isStickerPickerOpen = ref(false);
const emojiStickerTab = ref("emoji");
const emojiPickerDataUrl = ref(emojiPickerEnDataUrl);
const stickerDropActive = ref(false);
const composerImageDropActive = ref(false);
const isStickerUploading = ref(false);
const userGifs = ref([]);
const gifDropActive = ref(false);
const isGifUploading = ref(false);
const now = ref(Date.now());
const updateTimer = ref(null);
const sendStatusUiMs = ref(Date.now());
const sendStatusTickInterval = ref(null);
const windowWidth = ref(typeof window !== "undefined" ? window.innerWidth : 1024);
const keyboardInsetPx = ref(0);
const composerOverlayHeight = ref(72);
const peerHeaderCompact = ref(false);
const peerHeaderResizeObserver = ref(null);
const scrollBottomGen = ref(0);
const prevScrollWantedLoadPrevious = ref(false);
const initialLoadActive = ref(false);
const messagesViewportReady = ref(true);
const openConversationScrollObserver = ref(null);
const conversationOpenPinUntil = ref(0);
let onWindowResize = null;

const __useImageModal = useImageModal({
    onOpened: () => imageModal.value?.focusOverlay?.(),
    onDownload: (chatItem) => downloadMessageImage(chatItem),
    onCopyToClipboard: (chatItem) => copyMessageImageToClipboard(chatItem),
});
const {
    imageModalUrl,
    imageModalGallery,
    imageModalGalleryChatItems,
    imageModalChatItem,
    imageModalIndex,
    openImage,
    closeImageModal,
    imageModalActiveChatItem,
    onImageModalContextMenu,
    downloadImageModalCurrent,
    copyImageModalCurrentToClipboard,
    imageModalNavigate,
    imageModalContextMenu,
} = __useImageModal;
const __useAudioAttachment = useAudioAttachment({
    t,
    isMeshChatXAndroid: () => isMeshChatXAndroid(),
    androidNativeWavAttachmentAllowed: () => androidNativeWavAttachmentAllowed(),
    isUnmounted: () => Boolean(conversationLive._unmounted),
});
const {
    newMessageAudio,
    isRecordingAudioAttachment,
    audioAttachmentMicrophoneRecorder,
    audioAttachmentMicrophoneRecorderCodec,
    audioAttachmentRecordingStartedAt,
    audioAttachmentRecordingDuration,
    audioAttachmentRecordingTimer,
    androidNativeOpusAttachment,
    startRecordingAudioAttachment,
    stopRecordingAudioAttachment,
    revokeNewMessageAudioPreview,
    removeAudioAttachment,
    buildAudioRecordingFailureMessage,
} = __useAudioAttachment;
const __useMessageDrafts = useMessageDrafts({
    getIdentityKey: () => _draftIdentityKey(),
    getNewMessageText: () => newMessageText.value ?? "",
    setDraftText: (text) => {
        newMessageText.value = text;
        nextTick(() => adjustTextareaHeight());
    },
    onError: () => ToastUtils.warning(t("app.sync_error_generic")),
});
const { lastDraftIdentityKey, identityScope, loadDraft, saveDraft } = __useMessageDrafts;
const __usePaperIngest = usePaperIngest({
    getIdentityKey: () => _draftIdentityKey(),
    t,
});
const {
    pendingPaperIngestMessageHash,
    pendingPaperIngests,
    ingestedPaperMessageHashes,
    reloadIngestedPaperMessageHashes,
    isPaperMessageIngested,
    ingestPaperMessage,
    onLxmIngestUriResultEvent,
} = __usePaperIngest;

const {
    visibleStickers,
    compactPeerActions,
    selectedPeerPath,
    compactSendLayout,
    emojiPickerThemeClass,
    reactionPickerStyle,
    isRawMessageBodyOversized,
    rawMessageBodyCharCount,
    rawMessageJsonPreviewPretty,
    rawMessageHasStoredPath,
    usesThemeOutboundBubbleColor,
    usesThemeFailedBubbleColor,
    usesThemeWaitingBubbleColor,
    messageIconStyle,
    sendMessagePathfindingTooltip,
    composeInputPlaceholder,
    composerChromeStyle,
    composerContentPad,
    scrollFabBottom,
    propagationSyncOverlayIcon,
    isSyncingPropagationNode,
    blockedDestinations,
    showUnknownContactBanner,
    warnOnStrangerLinksEnabled,
    filteredContacts,
    isMobile,
    latestConversations,
} = useConversationPageComputeds({
    activeStickerPackId,
    composerOverlayHeight,
    contacts,
    contactsSearch,
    keyboardInsetPx,
    newMessageDeliveryMethod,
    peerHeaderCompact,
    peerPathSnapshot,
    propagationSyncResult,
    propagationSyncState,
    props,
    rawMessageData,
    reactionPickerPos,
    t,
    userStickers,
    windowWidth,
});
const bubbleStyles = computed(() => {
    void useConfigStore().detailedOutboundSendStatus;
    void useConfigStore().messageTimestampGroupingEnabled;
    void sendStatusUiMs.value;
    void usesThemeOutboundBubbleColor.value;
    void usesThemeFailedBubbleColor.value;
    void usesThemeWaitingBubbleColor.value;
    void useConfigStore().config?.theme;
    const useThemeOutbound = usesThemeOutboundBubbleColor.value;
    return (chatItem) => {
        const styles = {};
        const cfg = useConfigStore().config;
        const m = chatItem.lxmf_message;
        const isFailed = ["cancelled", "failed"].includes(m.state);

        if (isFailed) {
            if (usesThemeFailedBubbleColor.value) {
                styles["background-color"] = "var(--mc-bubble-failed)";
                styles["color"] = "var(--mc-bubble-failed-text)";
            } else {
                const color = cfg?.message_failed_bubble_color || "#ef4444";
                styles["background-color"] = color;
                styles["color"] = "#ffffff";
            }
        } else if (chatItem.is_outbound) {
            if (chatItem.lxmf_message?._pendingPathfinding) {
                if (usesThemeWaitingBubbleColor.value) {
                    styles["background-color"] = "var(--mc-bubble-waiting)";
                    styles["color"] = "var(--mc-bubble-waiting-text)";
                    styles["border"] = "1px solid var(--mc-border)";
                    return styles;
                }
                const raw = cfg?.message_waiting_bubble_color;
                let hex = raw != null && String(raw).trim() !== "" ? String(raw).trim() : "#e5e7eb";
                if (cfg?.theme === "dark" && /^#e5e7eb$/i.test(hex)) {
                    hex = "#3f3f46";
                }
                styles["background-color"] = hex;
                styles["color"] = pickTextColorForBubbleBackground(hex);
                styles["border"] = waitingBubbleBorderForHex(hex);
                return styles;
            }
            if (useThemeOutbound) {
                return {};
            }
            const color = cfg?.message_outbound_bubble_color || "#4f46e5";
            styles["background-color"] = color;
            styles["color"] = "#ffffff";
        } else if (cfg?.message_inbound_bubble_color) {
            styles["background-color"] = cfg.message_inbound_bubble_color;
        }

        return styles;
    };
});
const composeSuggestions = computed(() => {
    if (!isComposeInputFocused.value) return [];

    const search = composeAddress.value.toLowerCase().trim();
    const suggestions = [];
    const seenHashes = new Set();

    // 1. Check contacts
    contacts.value.forEach((c) => {
        const hash = lxmfDeliveryDestinationHexFromContact(c);
        if (!hash || seenHashes.has(hash)) {
            return;
        }
        const name = c?.name || "";
        if (!search || name.toLowerCase().includes(search) || String(hash).toLowerCase().includes(search)) {
            suggestions.push({
                name: name,
                hash: hash,
                type: "contact",
                icon: "account",
            });
            seenHashes.add(hash);
        }
    });

    // 2. Check recent conversations
    props.conversations.forEach((c) => {
        const hash = c?.destination_hash;
        if (!hash || seenHashes.has(hash)) {
            return;
        }
        const name = c?.custom_display_name ?? c?.display_name ?? "";
        if (!search || String(name).toLowerCase().includes(search) || String(hash).toLowerCase().includes(search)) {
            suggestions.push({
                name: name,
                hash: hash,
                type: "recent",
                icon: "history",
            });
            seenHashes.add(hash);
        }
    });

    return suggestions.slice(0, 10);
});
const {
    canSendMessage,
    canGeneratePaperMessage,
    oldestMessageId,
    telemetryModalGradientSuffix,
    translateTargetSelectOptions,
} = useConversationLateComputeds({
    pendingSendAsCommandOrRequest,
    props,
    newMessageText,
    newMessageImages,
    newMessageAudio,
    newMessageFiles,
    newMessageTelemetry,
    isGeneratingPaperMessage,
    chatItems,
    translatorLanguages,
});
const selectedPeerChatItems = computed(() => {
    // get all chat items related to the selected peer
    if (props.selectedPeer) {
        const peer = (props.selectedPeer.destination_hash || "").toLowerCase();
        const items = chatItems.value.filter((chatItem) => {
            if (chatItem.type === "lxmf_message") {
                const src = (chatItem.lxmf_message.source_hash || "").toLowerCase();
                const dst = (chatItem.lxmf_message.destination_hash || "").toLowerCase();
                const isFromSelectedPeer = src === peer;
                const isToSelectedPeer = dst === peer;

                if (!(isFromSelectedPeer || isToSelectedPeer)) return false;

                // filter telemetry if disabled
                if (!showTelemetryInChat.value && isTelemetryOnly(chatItem.lxmf_message)) {
                    return false;
                }

                if (chatItem.lxmf_message.is_reaction) {
                    return false;
                }

                if (!hasRenderableContent(chatItem.lxmf_message)) {
                    return false;
                }

                return true;
            }

            return false;
        });
        return _hideRedundantOutboundPendingItems(items);
    }

    // no peer, so no chat items!
    return [];
});
const selectedPeerTelemetryItems = computed(() => {
    if (!props.selectedPeer) return [];
    const peer = (props.selectedPeer.destination_hash || "").toLowerCase();
    return chatItems.value
        .filter((chatItem) => {
            if (chatItem.type === "lxmf_message") {
                const src = (chatItem.lxmf_message.source_hash || "").toLowerCase();
                const dst = (chatItem.lxmf_message.destination_hash || "").toLowerCase();
                const isFromSelectedPeer = src === peer;
                const isToSelectedPeer = dst === peer;

                if (!(isFromSelectedPeer || isToSelectedPeer)) return false;

                return isTelemetryOnly(chatItem.lxmf_message);
            }
            return false;
        })
        .reverse();
});
const selectedPeerChatDisplayGroups = computed(() => {
    if (displayGroupsNewestFirst.value !== null) {
        return displayGroupsNewestFirst.value;
    }
    return _buildDisplayGroupsNewestFirst(selectedPeerChatItems.value);
});
const selectedPeerChatDisplayGroupsOldestFirst = computed(() => {
    return displayGroupsOldestFirst(selectedPeerChatDisplayGroups.value);
});
const selectedPeerChatDisplayGroupsOldestFirstAugmented = computed(() => {
    void useConfigStore().messageTimestampGroupingEnabled;
    const base = selectedPeerChatDisplayGroupsOldestFirst.value;
    if (!useConfigStore().messageTimestampGroupingEnabled) {
        return buildTimestampGroupedOldestFirst(base, { groupingEnabled: false });
    }
    return buildTimestampGroupedOldestFirst(base);
});
const selectedPeerChatDisplayGroupsNewestFirstAugmented = computed(() => {
    const a = selectedPeerChatDisplayGroupsOldestFirstAugmented.value;
    if (!a?.length) {
        return [];
    }
    return a.slice().reverse();
});
const conversationViewerSelf = createRelayChatPageSelfProxy(
    () => ownerInstance?.setupState ?? null,
    () => ownerInstance?.exposed ?? null,
    () => ownerInstance?.proxy ?? null,
    () => props
);
const useVirtualMessageList = computed(() => {
    const n = selectedPeerChatDisplayGroups.value.length;
    if (n < MIN_VIRTUAL_DISPLAY_GROUPS) {
        return false;
    }
    return useConfigStore().config?.message_list_virtualization !== false;
});
const hasFailedOrCancelledMessages = computed(() => {
    return selectedPeerChatItems.value.some(
        (item) => item.is_outbound && ["failed", "cancelled"].includes(item.lxmf_message?.state)
    );
});

const conversationLive = {};

const conversationBridge = {};

const conversationComposableOptions = buildConversationComposableOptions(conversationBridge, {
    _outboundJobsByPendingHash,
    _unmounted,
    autoScrollOnNewMessage,
    chatItems,
    contacts,
    emit,
    isDownloadingAudio,
    lxmfMessageAudioAttachmentCache,
    messageContextMenu,
    messageInput,
    messagesScroll,
    messagesViewportReady,
    now,
    peerPathLoading,
    peerPathSnapshot,
    peerPathWarming,
    props,
    replyingTo,
    selectedPeerChatItems,
    selectedPeerLxmfStampInfo,
    selectedPeerSignalMetrics,
    sendStatusUiMs,
    t,
    _outboundQueue,
    hasTranslator,
    initialLoadActive,
    isStrangerPeer,
    isTranslatingMessage,
    lastDraftIdentityKey,
    messageBubbleTranslation,
    newMessageFiles,
    newMessageImageUrls,
    newMessageImages,
    newMessageTelemetry,
    newMessageText,
    resolveRouter,
    saveDraft,
});

Object.assign(
    conversationBridge,
    useConversationTranslate({
        conversationLive,
        ...conversationComposableOptions,
        bubbleTranslateBarIgnoreOutsideUntil,
        isTranslateTargetModalWorking,
        peerTranslateAuto,
        translateTargetBarOpen,
        translateTargetModalContext,
        translateTargetModalValue,
        translateTargetSelectOptions,
        translatorLanguages,
    })
);

const conversationSpiable = {
    call(name, fallback, ...args) {
        return fallback.apply(undefined, args);
    },
};

Object.assign(
    conversationBridge,
    useConversationScroll({
        conversationLive,
        ...conversationComposableOptions,
        MAX_CHAT_ITEMS,
        _chatHeadTrimQueued,
        _paintedFirstPageFromCache,
        blockedDestinations,
        callSpiable: (...args) => conversationSpiable.call(...args),
        canGeneratePaperMessage,
        chatWindowTailTrimmed,
        composeAddress,
        composeInput,
        composeSuggestions,
        displayGroupsCachePeerItemCount,
        displayGroupsCacheSignature,
        displayGroupsNewestFirst,
        generatedPaperMessageUri,
        hasMorePrevious,
        isComposeInputFocused,
        isGeneratingPaperMessage,
        isLoadingPrevious,
        isPaperMessageResultModalOpen,
        isSelectedPeerBlocked,
        loadDraft,
        loadPreviousInFlight,
        lxmfMessagesRequestSequence,
        lxmfMessagesResyncSequence,
        initialLoadSequence,
        oldestMessageId,
        paperGenerateTimeout,
        pendingPaperIngestMessageHash,
        pendingPaperIngests,
        prevScrollWantedLoadPrevious,
        reloadIngestedPaperMessageHashes,
        selectedComposeSuggestionIndex,
        strangerBannerDismissed,
    })
);

{
    const _adjustTextareaHeight = conversationBridge.adjustTextareaHeight;
    conversationBridge.adjustTextareaHeight = () => {
        syncComposerDomRefs();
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
        _audioLoadIdle,
        _audioLoadTimer,
        _freshInboundFlowTimers,
        _markReadQueued,
        _markReadTarget,
        _openConversationScrollPinTimer,
        conversationOpenPinUntil,
        isRawMessageModalOpen,
        messageListVirtual,
        openConversationScrollObserver,
        openImage,
        peerPathRequestSequence,
        rawMessageData,
        reactionDragCleanup,
        reactionDragState,
        reactionPickerChatItem,
        reactionPickerPanel,
        reactionPickerPos,
        reactionSendInFlight,
        scrollBottomGen,
        useVirtualMessageList,
    })
);
_outboundQueue = conversationLive._outboundQueue;
_outboundJobsByPendingHash = conversationLive._outboundJobsByPendingHash;
_retryingPendingHashes = conversationLive._retryingPendingHashes;

Object.assign(
    conversationBridge,
    useConversationActions({
        conversationLive,
        ...conversationComposableOptions,
        LXMF_DIRECT_DELIVERY_TRANSFER_LIMIT_BYTES,
        SEND_OVERSIZED_CONFIRM_BYTES,
        _audioDecodeInFlight,
        _composerOverlayObserver,
        _sendMessageChain,
        _visualViewport,
        canSendMessage,
        composerOverlay,
        composerOverlayHeight,
        conversationPeerHeader,
        deliveryHelptipCache,
        isPaperMessageModalOpen,
        isShareContactModalOpen,
        keyboardInsetPx,
        lxmfAudioModeToCodec2ModeMap,
        lxmfMessageAudioAttachmentOrder,
        newMessageAudio,
        newMessageDeliveryMethod,
        paperMessageHash,
        pathfinderInProgress,
        peerHeaderCompact,
        peerHeaderResizeObserver,
        propagationNodeStatus,
        propagationSyncResult,
        propagationSyncState,
        resolveRoute,
        revokeNewMessageAudioPreview,
        sendStatusTickInterval,
        translationServiceModulePromise,
        usesThemeOutboundBubbleColor,
        warnOnStrangerLinksEnabled,
    })
);

{
    const _bindComposerOverlayObserver = conversationBridge.bindComposerOverlayObserver;
    conversationBridge.bindComposerOverlayObserver = () => {
        syncComposerDomRefs();
        return _bindComposerOverlayObserver();
    };
}

Object.assign(
    conversationBridge,
    useConversationActionsTail({
        conversationLive,
        ...conversationComposableOptions,
        parseCommandOrRequestText,
        _retryingPendingHashes,
        activeStickerPackId,
        addImageButton,
        composerImageDropActive,
        emojiStickerTab,
        expandedMessageInfo,
        fileInput,
        gifDropActive,
        gifUploadInput,
        isGifUploading,
        isMobile,
        isStickerPickerOpen,
        isStickerUploading,
        mobileImageQualityOpen,
        ownerInstance,
        pendingSendAsCommandOrRequest,
        showLocationActionMenu,
        showMobileAttachmentMenu,
        stickerDropActive,
        stickerUploadInput,
        userGifs,
        userStickerPacks,
        userStickers,
        videoInput,
    })
);

const {
    checkTranslator,
    adjustTextareaHeight,
    checkIfSelectedPeerBlocked,
    onContactUpdatedForBanner,
    checkIfStrangerPeer,
    _draftIdentityKey,
    onIdentitySwitched,
    close,
    _buildDisplayGroupsNewestFirst,
    _displayGroupsCacheSignature,
    _invalidateDisplayGroupsCache,
    initialLoad,
    getParsedItems,
    onAnnounceEvent,
    onWebsocketReconnected,
    onLxmfDeliveryEvent,
    onLxmfMessageCreatedEvent,
    onLxmfMessageStateUpdatedEvent,
    onLxmfMessageDeletedEvent,
    onGeneratePaperUriResultEvent,
    onComposeNewMessageEvent,
    normalizeLxmfMessage,
    resetStaleConversationScrollSurface,
    clearFreshInboundFlowTimers,
    disconnectOpenConversationScrollObserver,
    isMessageBodyTooLargeForDisplay,
    closeReactionPicker,
    _cleanupReactionPickerDrag,
    cancelAutoLoadAudioAttachments,
    shouldHideAutoImageCaption,
    _hideRedundantOutboundPendingItems,
    outboundBubbleStatusIconName,
    pickTextColorForBubbleBackground,
    updateKeyboardInset,
    clearAudioAttachmentCache,
    isMeshChatXAndroid,
    androidNativeWavAttachmentAllowed,
    setupPeerHeaderResizeObserver,
    teardownPeerHeaderResizeObserver,
    bindComposerOverlayObserver,
    onPropagationSyncState,
    fetchContacts,
    waitingBubbleBorderForHex,
    _scheduleOutboundSendStatusTick,
    isOpportunisticDeferredDelivery,
    downloadMessageImage,
    copyMessageImageToClipboard,
    processAudioForSelectedPeerChatItems,
    lxmfDeliveryDestinationHexFromContact,
    lxmfContactResolvedIcon,
    normalizeSidebandCommandKey,
    isTelemetryOnly,
    hasRenderableContent,
    hasFileAttachments,
    hasMessageBubble,
    isFileOnlyMessage,
    isImageOnlyMessage,
    collectImageFilesFromDataTransfer,
    loadUserStickers,
} = conversationBridge;

(() => {
    sendStatusUiMs.value = Date.now();
    lastDraftIdentityKey.value = _draftIdentityKey();
})();

registerConversationPeerWatches({
    props,
    getParsedItems,
    shouldHideAutoImageCaption,
    messageBubbleTranslation,
    cancelAutoLoadAudioAttachments,
    saveDraft,
    lastDraftIdentityKey,
    _draftIdentityKey,
    teardownPeerHeaderResizeObserver,
    disconnectOpenConversationScrollObserver,
    scrollBottomGen,
    lxmfMessagesRequestSequence,
    lxmfMessagesResyncSequence,
    initialLoadSequence,
    conversationLive,
    clearAudioAttachmentCache,
    autoScrollOnNewMessage,
    messagesViewportReady,
    peerHeaderCompact,
    checkIfSelectedPeerBlocked,
    strangerBannerDismissed,
    checkIfStrangerPeer,
    prevScrollWantedLoadPrevious,
    initialLoad,
    resetStaleConversationScrollSurface,
    bindComposerOverlayObserver,
    loadDraft,
    setupPeerHeaderResizeObserver,
    useVirtualMessageList,
    initialLoadActive,
});
const { onSelectedPeerChatDisplayGroupsOldestFirstAugmentedWatch } = installConversationFlowWatch({
    conversationBridge,
    props,
    _freshInboundFlowTimers,
    freshInboundFlowKeys,
    clearFreshInboundFlowTimers,
    diffFreshInboundKeys,
    selectedPeerChatDisplayGroupsOldestFirstAugmented,
});
registerConversationTailWatches({
    showTelemetryInChat,
    _invalidateDisplayGroupsCache,
    newMessageText,
    adjustTextareaHeight,
    props,
    checkTranslator,
    blockedDestinations,
    checkIfSelectedPeerBlocked,
    selectedPeerChatItems,
    _displayGroupsCacheSignature,
    displayGroupsNewestFirst,
    displayGroupsCacheSignature,
    _buildDisplayGroupsNewestFirst,
    displayGroupsCachePeerItemCount,
    processAudioForSelectedPeerChatItems,
    _scheduleOutboundSendStatusTick,
});

registerConversationLifecycle({
    conversationSpiable,
    ownerInstance,
    updateTimer,
    now,
    onAnnounceEvent,
    onLxmfDeliveryEvent,
    onLxmfMessageCreatedEvent,
    onLxmfMessageStateUpdatedEvent,
    onLxmfMessageDeletedEvent,
    onGeneratePaperUriResultEvent,
    onLxmIngestUriResultEvent,
    onComposeNewMessageEvent,
    onContactUpdatedForBanner,
    onIdentitySwitched,
    onWebsocketReconnected,
    onPropagationSyncState,
    reloadIngestedPaperMessageHashes,
    conversationLive,
    composerOverlayHeight,
    bindComposerOverlayObserver,
    checkTranslator,
    fetchContacts,
    propagationStatusInterval,
    _scheduleOutboundSendStatusTick,
    sendStatusTickInterval,
    loadUserStickers,
    windowWidth,
    updateKeyboardInset,
    scrollBottomGen,
    paperGenerateTimeout,
    clearFreshInboundFlowTimers,
    _cleanupReactionPickerDrag,
    closeReactionPicker,
    teardownPeerHeaderResizeObserver,
    props,
    saveDraft,
    lastDraftIdentityKey,
    _draftIdentityKey,
    disconnectOpenConversationScrollObserver,
    cancelAutoLoadAudioAttachments,
    clearAudioAttachmentCache,
    revokeNewMessageAudioPreview,
    stopRecordingAudioAttachment,
});

const { setBubbleMessageShowOriginal, bubbleViewModel } = createConversationBubbleModel({
    messageBubbleTranslation,
    messageMarkdownSingleEmoji,
    isMessageBodyTooLargeForDisplay,
    MarkdownRenderer,
});
Object.defineProperty(conversationBridge, "_freshInboundFlowTimers", {
    enumerable: true,
    get() {
        return _freshInboundFlowTimers;
    },
});
Object.defineProperty(conversationBridge, "$refs", {
    enumerable: true,
    get() {
        return instance?.proxy?.$refs;
    },
});

defineExpose(
    buildConversationViewerExpose(conversationBridge, {
        _outboundJobsByPendingHash,
        _outboundQueue,
        activeStickerPackId,
        androidNativeOpusAttachment,
        audioAttachmentMicrophoneRecorder,
        audioAttachmentMicrophoneRecorderCodec,
        audioAttachmentRecordingDuration,
        audioAttachmentRecordingStartedAt,
        audioAttachmentRecordingTimer,
        autoScrollOnNewMessage,
        blockedDestinations,
        bubbleStyles,
        bubbleTranslateBarIgnoreOutsideUntil,
        bubbleViewModel,
        buildAudioRecordingFailureMessage,
        canGeneratePaperMessage,
        canSendMessage,
        chatItems,
        chatWindowTailTrimmed,
        closeImageModal,
        compactPeerActions,
        compactSendLayout,
        composeAddress,
        composeInputPlaceholder,
        composeSuggestions,
        composerChromeStyle,
        composerContentPad,
        composerImageDropActive,
        composerOverlayHeight,
        configStore,
        contacts,
        contactsSearch,
        conversationOpenPinUntil,
        conversationViewerSelf,
        copyImageModalCurrentToClipboard,
        deliveryHelptipCache,
        displayGroupsCachePeerItemCount,
        displayGroupsCacheSignature,
        displayGroupsNewestFirst,
        downloadImageModalCurrent,
        emojiPickerDataUrl,
        emojiPickerThemeClass,
        emojiStickerTab,
        expandedMessageInfo,
        filteredContacts,
        freshInboundFlowKeys,
        generatedPaperMessageUri,
        gifDropActive,
        hasFailedOrCancelledMessages,
        hasMorePrevious,
        hasTranslator,
        imageModalActiveChatItem,
        imageModalChatItem,
        imageModalGallery,
        imageModalGalleryChatItems,
        imageModalIndex,
        imageModalNavigate,
        imageModalUrl,
        ingestPaperMessage,
        ingestedPaperMessageHashes,
        initialLoadActive,
        isComposeInputFocused,
        isDownloadingAudio,
        isGeneratingPaperMessage,
        isGifUploading,
        isLoadingPrevious,
        isMobile,
        isPaperMessageIngested,
        isPaperMessageModalOpen,
        isPaperMessageResultModalOpen,
        isRawMessageBodyOversized,
        isRawMessageModalOpen,
        isRecordingAudioAttachment,
        isSelectedPeerBlocked,
        isShareContactModalOpen,
        isStickerPickerOpen,
        isStickerUploading,
        isStrangerPeer,
        isSyncingPropagationNode,
        isTelemetryHistoryModalOpen,
        isTranslateTargetModalWorking,
        isTranslatingMessage,
        keyboardInsetPx,
        lastDraftIdentityKey,
        latestConversations,
        loadDraft,
        loadPreviousInFlight,
        lxmfAudioModeToCodec2ModeMap,
        lxmfMessageAudioAttachmentCache,
        lxmfMessageAudioAttachmentOrder,
        lxmfMessagesRequestSequence,
        lxmfMessagesResyncSequence,
        initialLoadSequence,
        lxmfReactionEmojis,
        messageBubbleTranslation,
        messageContextMenu,
        messageIconStyle,
        messageMarkdownFontSizePx,
        messageMarkdownSingleEmoji,
        messagesViewportReady,
        mobileImageQualityOpen,
        newMessageAudio,
        newMessageDeliveryMethod,
        newMessageFiles,
        newMessageImageUrls,
        newMessageImages,
        newMessageTelemetry,
        newMessageText,
        now,
        oldestMessageId,
        onImageModalContextMenu,
        onLxmIngestUriResultEvent,
        onWindowResize,
        openConversationScrollObserver,
        openImage,
        paperGenerateTimeout,
        paperMessageHash,
        parseCommandOrRequestText,
        pathfinderInProgress,
        peerHeaderCompact,
        peerHeaderResizeObserver,
        peerPathLoading,
        peerPathRequestSequence,
        peerPathSnapshot,
        peerPathWarming,
        peerTranslateAuto,
        pendingPaperIngestMessageHash,
        pendingPaperIngests,
        pendingSendAsCommandOrRequest,
        prevScrollWantedLoadPrevious,
        propagationNodeStatus,
        propagationStatusInterval,
        propagationSyncOverlayIcon,
        propagationSyncResult,
        propagationSyncState,
        rawMessageBodyCharCount,
        rawMessageData,
        rawMessageHasStoredPath,
        rawMessageJsonPreviewPretty,
        reactionDragCleanup,
        reactionDragState,
        reactionPickerChatItem,
        reactionPickerPos,
        reactionPickerStyle,
        reactionSendInFlight,
        reloadIngestedPaperMessageHashes,
        removeAudioAttachment,
        replyingTo,
        revokeNewMessageAudioPreview,
        saveDraft,
        identityScope,
        scrollBottomGen,
        scrollFabBottom,
        selectedComposeSuggestionIndex,
        selectedPeerChatDisplayGroups,
        selectedPeerChatDisplayGroupsNewestFirstAugmented,
        selectedPeerChatDisplayGroupsOldestFirst,
        selectedPeerChatDisplayGroupsOldestFirstAugmented,
        selectedPeerChatItems,
        selectedPeerLxmfStampInfo,
        selectedPeerPath,
        selectedPeerSignalMetrics,
        selectedPeerTelemetryItems,
        sendMessagePathfindingTooltip,
        sendStatusTickInterval,
        sendStatusUiMs,
        setBubbleMessageShowOriginal,
        showLocationActionMenu,
        showMobileAttachmentMenu,
        showTelemetryInChat,
        showUnknownContactBanner,
        startRecordingAudioAttachment,
        stickerDropActive,
        stopRecordingAudioAttachment,
        strangerBannerDismissed,
        telemetryModalGradientSuffix,
        translateTargetBarOpen,
        translateTargetModalContext,
        translateTargetModalValue,
        translateTargetSelectOptions,
        translatorLanguages,
        updateTimer,
        useVirtualMessageList,
        userGifs,
        userStickerPacks,
        userStickers,
        usesThemeFailedBubbleColor,
        usesThemeOutboundBubbleColor,
        usesThemeWaitingBubbleColor,
        visibleStickers,
        warnOnStrangerLinksEnabled,
        windowWidth,
        onSelectedPeerChatDisplayGroupsOldestFirstAugmentedWatch,
    })
);
</script>
