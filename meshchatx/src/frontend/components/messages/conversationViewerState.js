// SPDX-License-Identifier: 0BSD AND MIT

import { getCurrentInstance, reactive, ref } from "vue";
import { useConfigStore } from "../../js/stores/configStore";
import { LXMF_REACTION_EMOJIS } from "../../js/lxmfReactions";
import emojiPickerEnDataUrl from "emoji-picker-element-data/en/emojibase/data.json?url";
import { useTranslateUi } from "../../js/localeLoader.js";
import { installConversationDomRefSync } from "./conversationDomRefs.js";

export function createConversationViewerState() {
    const slots = {
        _outboundQueue: undefined,
        _outboundJobsByPendingHash: undefined,
        _retryingPendingHashes: undefined,
        _freshInboundFlowTimers: new Set(),
        _composerOverlayObserver: undefined,
        _visualViewport: undefined,
        _markReadTarget: undefined,
        _unmounted: undefined,
        _paintedFirstPageFromCache: undefined,
        _sendMessageChain: undefined,
        _openConversationScrollPinTimer: undefined,
        _markReadQueued: undefined,
        _audioDecodeInFlight: undefined,
        _audioLoadIdle: undefined,
        _audioLoadTimer: undefined,
        _chatHeadTrimQueued: undefined,
        onWindowResize: null,
    };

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
        0x01: "450PWB",
        0x02: "450",
        0x03: "700C",
        0x04: "1200",
        0x05: "1300",
        0x06: "1400",
        0x07: "1600",
        0x08: "2400",
        0x09: "3200",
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

    return {
        slots,
        instance,
        ownerInstance,
        resolveRouter,
        resolveRoute,
        configStore,
        t,
        conversationViewerLayout,
        conversationPeerHeader,
        composeInput,
        videoInput,
        fileInput,
        addImageButton,
        gifUploadInput,
        stickerUploadInput,
        messageInput,
        messagesScroll,
        messageListVirtual,
        reactionPickerPanel,
        composerOverlay,
        conversationComposer,
        conversationChatItems,
        conversationNoPeer,
        conversationImageModalHost,
        imageModal,
        syncComposerDomRefs,
        peerPathSnapshot,
        deliveryHelptipCache,
        peerPathLoading,
        peerPathWarming,
        peerPathRequestSequence,
        selectedPeerLxmfStampInfo,
        selectedPeerSignalMetrics,
        pathfinderInProgress,
        lxmfMessagesRequestSequence,
        lxmfMessagesResyncSequence,
        initialLoadSequence,
        chatItems,
        displayGroupsNewestFirst,
        displayGroupsCachePeerItemCount,
        displayGroupsCacheSignature,
        isLoadingPrevious,
        loadPreviousInFlight,
        hasMorePrevious,
        chatWindowTailTrimmed,
        freshInboundFlowKeys,
        newMessageDeliveryMethod,
        newMessageText,
        newMessageImages,
        newMessageImageUrls,
        newMessageTelemetry,
        newMessageFiles,
        pendingSendAsCommandOrRequest,
        showLocationActionMenu,
        showMobileAttachmentMenu,
        mobileImageQualityOpen,
        isTranslatingMessage,
        autoScrollOnNewMessage,
        composeAddress,
        isComposeInputFocused,
        selectedComposeSuggestionIndex,
        isShareContactModalOpen,
        contacts,
        contactsSearch,
        lxmfMessageAudioAttachmentCache,
        lxmfMessageAudioAttachmentOrder,
        isDownloadingAudio,
        expandedMessageInfo,
        isSelectedPeerBlocked,
        isStrangerPeer,
        strangerBannerDismissed,
        isGeneratingPaperMessage,
        paperGenerateTimeout,
        generatedPaperMessageUri,
        isPaperMessageResultModalOpen,
        lxmfAudioModeToCodec2ModeMap,
        isPaperMessageModalOpen,
        paperMessageHash,
        isRawMessageModalOpen,
        rawMessageData,
        hasTranslator,
        translatorLanguages,
        translateTargetBarOpen,
        peerTranslateAuto,
        translateTargetModalValue,
        translateTargetModalContext,
        isTranslateTargetModalWorking,
        bubbleTranslateBarIgnoreOutsideUntil,
        messageBubbleTranslation,
        propagationNodeStatus,
        propagationSyncResult,
        propagationSyncState,
        propagationStatusInterval,
        showTelemetryInChat,
        isTelemetryHistoryModalOpen,
        replyingTo,
        messageContextMenu,
        lxmfReactionEmojis,
        reactionPickerChatItem,
        reactionPickerPos,
        reactionDragState,
        reactionDragCleanup,
        reactionSendInFlight,
        userStickers,
        userStickerPacks,
        activeStickerPackId,
        isStickerPickerOpen,
        emojiStickerTab,
        emojiPickerDataUrl,
        stickerDropActive,
        composerImageDropActive,
        isStickerUploading,
        userGifs,
        gifDropActive,
        isGifUploading,
        now,
        updateTimer,
        sendStatusUiMs,
        sendStatusTickInterval,
        windowWidth,
        keyboardInsetPx,
        composerOverlayHeight,
        peerHeaderCompact,
        peerHeaderResizeObserver,
        scrollBottomGen,
        prevScrollWantedLoadPrevious,
        initialLoadActive,
        messagesViewportReady,
        openConversationScrollObserver,
        conversationOpenPinUntil,
    };
}
