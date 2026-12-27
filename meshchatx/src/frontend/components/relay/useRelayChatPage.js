// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";
import { useUnreadStore } from "../../js/stores/unreadStore";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import {
    ANNOUNCE_INTERVAL_MAX_MINUTES,
    ANNOUNCE_INTERVAL_MIN_MINUTES,
    apiPath,
    DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
    EMITTER_EVENTS,
    STORAGE_KEYS,
    WS_EVENTS,
} from "../../js/constants";
import * as announcesApi from "../../js/api/announces.js";
import * as rrcApi from "../../js/api/rrc.js";
import GlobalEmitter from "../../js/GlobalEmitter";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import Utils from "../../js/Utils";
import { countRelayMentions } from "../../js/relayMentionCount.js";
import { unjoinedAvailableRooms } from "../../js/rrcAvailableRooms.js";
import { filterRelayMessages } from "../../js/relayMessageSearch.js";
import { copyTextToClipboard } from "../../js/clipboardUtils.js";
import {
    buildRelayMessageTimeline,
    isRelayPeerJoinPartMessage,
    mergeRelayMessages,
    relayMessageKey,
    prependRelayMessageTimeline,
    relayMessageTimelineSignature,
    RELAY_MESSAGES_INITIAL_PAGE_SIZE,
} from "../../js/relayMessageTimeline.js";
import { createRelayChatPageSelfProxy } from "../../js/relay/relayChatPageSelfProxy.js";
import { useRelayMessageTimeline } from "../../js/relay/useRelayMessageTimeline.js";
import { useMessageDrafts } from "../../js/messages/useMessageDrafts.js";
import { relayNickCompletionStep } from "../../js/relay/relayNickCompletion.js";
import {
    isIgnoredRelayMessage,
    loadRelayPrefs as loadRelayPrefsFromStore,
    relayPrefsEqualIgnored,
    saveRelayPrefs,
    setRelayPrefsErrorHandler,
} from "../../js/relay/relayPrefsStore.js";
import { normalizeHighlightWordInput, relayTextMatchesWords } from "../../js/relay/relayHighlights.js";
import { loadRelayLayout, saveRelayLayout } from "../../js/relayLayoutStore.js";
import { loadFeatureSidebarCollapsed, saveFeatureSidebarCollapsed } from "../../js/browserLayoutStore.js";
import { RELAY_HOST_MODAL_OVERLAY, RELAY_HOST_MODAL_PANEL_COMPACT } from "../../js/relayHostModalClasses.js";
import { applyRelayShareLink, buildRelayShareMessage, parseRelayUri } from "../../js/relayLinkUtils.js";
import { handleRichHtmlLinkClick } from "../../js/NomadRichHtmlLinks.js";
import MarkdownRenderer from "../../js/MarkdownRenderer.js";
import { hasRelayMicron, renderRelayMicronHtml, stripRelayMicron } from "../../js/relay/relayMicron.js";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";
import {
    ANNOUNCE_SLIDER_POS_MAX,
    announceMinutesToSliderPos,
    announceSliderPosToMinutes,
    formatAnnounceIntervalMinutes,
    parseAnnounceIntervalMinutes,
} from "../../js/announceIntervalSliderMap.js";
import {
    contentFingerprint,
    getCachedTranslation,
    putCachedTranslation,
} from "../../js/translation/messageTranslationCache.js";
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick, onBeforeMount, getCurrentInstance } from "vue";
import { useTranslateUi } from "../../js/localeLoader.js";
import { onBeforeRouteLeave } from "vue-router";
import { relayChatInternal, setRelayChatExposedSetupState } from "./relayChatExposedBridge.js";
import { useRelayRoomChrome } from "./useRelayRoomChrome.js";
import { useRelayTranslation } from "./useRelayTranslation.js";
import { useRelayRoomSession } from "./useRelayRoomSession.js";
import { useRelayPageComputeds } from "./useRelayPageComputeds.js";
import {
    BTN_PRIMARY,
    BTN_SECONDARY,
    BTN_ICON,
    BTN_ICON_SM,
    BTN_DANGER,
    BTN_DANGER_SM,
    NAME_COLORS,
    ICON_ONLY_TAB_IDS,
    RELAY_NEAR_BOTTOM_PX,
    resolveAnnounceIntervalSeconds,
    clampAnnounceIntervalMinutes,
    secondsToAnnounceMinutes,
    HOST_RATE_LIMIT_MIN,
    HOST_RATE_LIMIT_MAX,
    HOST_RATE_LIMIT_DEFAULT,
    clampHostRateLimit,
    loadTranslationService,
    translationServiceModulePromise,
} from "./relayChatPageConstants.js";
import { buildRelayComposableOptions } from "./relayComposableOptions.js";

export function useRelayChatPage(props) {
    const t = useTranslateUi();
    const instance = getCurrentInstance();
    function resolveRoute() {
        return instance?.proxy?.$route ?? { query: {}, meta: {}, name: undefined };
    }
    function resolveRouter() {
        return instance?.proxy?.$router;
    }

    let exposedSetupState = null;
    let _suppressRelayLayoutPersist = true;

    const relayConversationPaneRef = ref(null);
    function relayConversationChildRef(name) {
        return computed(() => relayConversationPaneRef.value?.[name] ?? null);
    }
    const composerInput = relayConversationChildRef("composerInput");
    const composerOverlay = relayConversationChildRef("composerOverlay");
    const messageListVirtual = relayConversationChildRef("messageListVirtual");
    const messageList = relayConversationChildRef("messageList");

    const btnPrimary = ref(BTN_PRIMARY);
    const btnSecondary = ref(BTN_SECONDARY);
    const btnIcon = ref(BTN_ICON);
    const btnIconSm = ref(BTN_ICON_SM);
    const btnDanger = ref(BTN_DANGER);
    const btnDangerSm = ref(BTN_DANGER_SM);
    const tabs = ref([
        { id: "chat", label: "relay_chat.tab_connect", icon: "forum" },
        { id: "discovery", label: "relay_chat.tab_discovery", icon: "radar" },
        { id: "host", label: "relay_chat.tab_host", icon: "server-network" },
        { id: "bots", label: "relay_chat.tab_bots", icon: "robot" },
        { id: "search", label: "relay_chat.tab_search", icon: "magnify" },
    ]);
    const view = ref("chat");
    const tabOrder = ref(null);
    const dragTabIndex = ref(null);
    const dragOverTabIndex = ref(null);
    const discovered = ref([]);
    const discoverySearch = ref("");
    const discoverySearchTimer = ref(null);
    const discoveryLoading = ref(false);
    const serverHubs = ref([]);
    const roomForms = ref({});
    const announceSliderPosMax = ref(ANNOUNCE_SLIDER_POS_MAX);
    const showCreateHub = ref(false);
    const createHubForm = ref({
        name: "",
        greeting: "",
        announce: true,
        announce_interval_seconds: DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
    });
    const createAnnounceIntervalDraft = ref(null);
    const showHostHubSettings = ref(false);
    const hostHubSettingsId = ref(null);
    const hostHubSettingsForm = ref({
        name: "",
        announce: true,
        announce_interval_seconds: DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
    });
    const hostAnnounceIntervalDraft = ref(null);
    const hubs = ref([]);
    const selectedHubHash = ref(null);
    const selectedRoom = ref(null);
    const expandedHubs = ref({});
    const availableRoomsExpanded = ref({});
    const availableRoomsRefreshing = ref({});
    const hostUptimeTick = ref(0);
    const hostUptimeAnchorMs = ref(0);
    const hostUptimeTimer = ref(null);
    const relaySidebarCollapsed = ref(loadFeatureSidebarCollapsed("relayChat") ?? false);
    const relaySidebarWidthPx = ref(null);
    const relaySidebarDragging = ref(false);
    const smUp = ref(false);
    const smMq = ref(null);
    const showMembers = ref(false);
    const showSearch = ref(false);
    const messageSearch = ref("");
    const membersSearch = ref("");
    const memberDmLoadingHash = ref(null);
    const dragHubIndex = ref(null);
    const dragRoomHubHash = ref(null);
    const dragRoomIndex = ref(null);
    const sidebarMenu = ref({
        show: false,
        x: 0,
        y: 0,
        hub: null,
        room: null,
    });
    const messageMenu = ref({
        show: false,
        x: 0,
        y: 0,
        msg: null,
    });
    const translationPacks = ref([]);
    const messageTranslations = ref({});
    const translateTargetBarOpen = ref(false);
    const translateTargetModalValue = ref("");
    const translateTargetModalContext = ref(null);
    const isTranslateTargetModalWorking = ref(false);
    const isTranslatingComposer = ref(false);
    const relayTranslateAuto = ref(false);
    const bubbleTranslateBarIgnoreOutsideUntil = ref(0);
    const members = ref([]);
    const composer = ref("");
    const replyTarget = ref(null);
    const sending = ref(false);
    const composerOverlayHeight = ref(72);
    const relayAtBottom = ref(true);
    const newMessagesBelow = ref(0);
    const nickCycle = ref(null);
    const deliveryFailToasted = ref(new Set());
    const unreadDividerSeq = ref(null);
    const ignoredPeers = ref([]);
    const highlightWords = ref([]);
    const hideJoinPart = ref(false);
    const showDuplicateCount = ref(true);
    const relayPrefsLoadedKey = ref("");
    const unwatchRelayIdentity = ref(null);
    const applyingOptionsToAllHubs = ref(false);
    const localMentionRooms = ref(new Map());
    const showChatPrefs = ref(false);
    const highlightWordDraft = ref("");
    const joinRoomForms = ref({});
    const removedHubHashes = ref({});
    const removedRoomKeys = ref({});
    const hubsLoaded = ref(false);
    const badKeyPromptInFlight = ref(null);
    const showAddHub = ref(false);
    const addHubAdvancedOpen = ref(false);
    const addHubForm = ref({
        hub_hash: "",
        name: "",
        dest_name: "",
    });
    const showSettings = ref(false);
    const showIconPicker = ref(false);
    const settingsHubHash = ref(null);
    const settingsForm = ref({
        auto_reconnect: true,
        auto_list: true,
        auto_who: false,
        nick: "",
        custom_name: "",
        default_name: "",
        has_custom_name: false,
        hub_icon: null,
    });
    const hostModeration = ref({
        hub: null,
        tab: "rooms",
        room: null,
    });

    let _invalidateMessageTimelineCache;
    let _rebuildMessageTimelineCache;
    let _prependMessageTimelineCache;
    let _onMessagesScrollState;
    let selectRoom;
    let isIgnoredMsg;
    let applyLocalHighlightFlags;
    let onRelayOlderMessages;
    let getMessagesScrollElement;

    const {
        messages,
        messageTimelineCache,
        messageTimelineCacheSignature,
        hasMorePrevious,
        isLoadingPrevious,
        loadPreviousInFlight,
        roomSelectSequence,
        expandedPresenceGroups,
        tailTrimmed,
        reloadingLatest,
        messageTimeline,
        oldestLoadedSeq,
        loadPreviousMessages,
        pushLiveMessage,
        onMessagesScroll,
        timelineEntryKey,
        isPresenceGroupExpanded,
        togglePresenceGroup,
        formatPresenceGroupSummary,
    } = useRelayMessageTimeline({
        getSelectedHubHash: () => selectedHubHash.value,
        getSelectedRoom: () => selectedRoom.value,
        getMessagesScrollElement: () => (exposedSetupState?.getMessagesScrollElement ?? getMessagesScrollElement)(),
        encodeRoom: (room) => (exposedSetupState?.encodeRoom ?? encodeRoom)(room),
        prependTimelineCache: (msgs) =>
            (exposedSetupState?._prependMessageTimelineCache ?? _prependMessageTimelineCache)(msgs),
        reloadLatest: () => (exposedSetupState?.selectRoom ?? selectRoom)(selectedHubHash.value, selectedRoom.value),
        excludeMessage: (msg) => (exposedSetupState?.isIgnoredMsg ?? isIgnoredMsg)(msg),
        decorateMessages: (msgs) => (exposedSetupState?.applyLocalHighlightFlags ?? applyLocalHighlightFlags)(msgs),
        buildTimelineOptions: () => ({
            hideJoinPart: hideJoinPart.value === true,
            unreadBeforeSeq: unreadDividerSeq.value ?? null,
        }),
        onScrollState: (_el, distanceToBottom) =>
            (exposedSetupState?._onMessagesScrollState ?? _onMessagesScrollState)(distanceToBottom),
        onOlderPage: (msgs) => (exposedSetupState?.onRelayOlderMessages ?? onRelayOlderMessages)(msgs),
        t: (...args) => t(...args),
    });

    const { lastDraftIdentityKey, loadDraft, saveDraft, identityScope } = useMessageDrafts({
        getIdentityKey: () => (exposedSetupState?._draftIdentityKey ?? _draftIdentityKey)(),
        getNewMessageText: () => composer.value ?? "",
        setDraftText: (text) => {
            composer.value = text;
        },
        onError: () => ToastUtils.warning(t("app.sync_error_generic")),
    });

    const relayChatPageSelf = createRelayChatPageSelfProxy(
        () => exposedSetupState ?? instance?.setupState ?? null,
        () => instance?.exposed ?? null,
        () => instance?.proxy ?? null
    );

    const {
        orderedTabs,
        rrcEnabled,
        composerByteLimit,
        composerChromeStyle,
        composerContentPad,
        scrollFabBottom,
        showUnreadBadges,
        isPopoutMode,
        canModerateSelectedHub,
        botsKnownHubs,
        effectiveSidebarCollapsed,
        selectedHub,
        settingsHub,
        hostModerationHub,
        settingsHubIconPreview,
        createAnnounceIntervalMinutes,
        createAnnounceIntervalSliderPos,
        createAnnounceIntervalMinutesShown,
        createAnnounceIntervalLabel,
        hostAnnounceIntervalMinutes,
        hostAnnounceIntervalSliderPos,
        hostAnnounceIntervalMinutesShown,
        hostAnnounceIntervalLabel,
        translateTargetSelectOptions,
        useVirtualMessageList,
        filteredOnlineMembers,
        filteredOfflineMembers,
        onlineMembers,
        offlineMembers,
    } = useRelayPageComputeds({
        tabOrder,
        tabs,
        composerOverlayHeight,
        resolveRoute,
        serverHubs,
        hubs,
        selectedHubHash,
        relaySidebarCollapsed,
        smUp,
        settingsHubHash,
        settingsForm,
        hostModeration,
        createHubForm,
        createAnnounceIntervalDraft,
        hostHubSettingsForm,
        hostAnnounceIntervalDraft,
        translationPacks,
        messageTimeline,
        members,
        membersSearch,
        showMembers,
        messages,
        secondsToAnnounceMinutes,
        announceMinutesToSliderPos,
        formatAnnounceIntervalMinutes,
    });
    const composerByteCount = computed(() => {
        return (exposedSetupState?.composerByteLength ?? composerByteLength)(composer.value);
    });
    const composerByteWarning = computed(() => {
        return composerByteCount.value > composerByteLimit.value * 0.8;
    });
    const settingsHubStatusIconClass = computed(() => {
        const status = settingsHub.value?.status ?? 0;
        return (exposedSetupState?.statusIconColor ?? statusIconColor)(status);
    });
    const searchResults = computed(() => {
        return filterRelayMessages(messages.value, messageSearch.value, (msg) =>
            (exposedSetupState?.displayName ?? displayName)(msg)
        );
    });
    function canQuoteMessage(msg) {
        return Boolean(msg && typeof msg.text === "string" && msg.text.trim());
    }

    const relayComposableOptions = buildRelayComposableOptions({
        props,
        t,
        instance,
        resolveRoute,
        resolveRouter,
        composerInput,
        composerOverlay,
        messageListVirtual,
        messageList,
        btnPrimary,
        btnSecondary,
        btnIcon,
        btnIconSm,
        btnDanger,
        btnDangerSm,
        tabs,
        view,
        tabOrder,
        dragTabIndex,
        dragOverTabIndex,
        discovered,
        discoverySearch,
        discoverySearchTimer,
        discoveryLoading,
        serverHubs,
        roomForms,
        announceSliderPosMax,
        showCreateHub,
        createHubForm,
        createAnnounceIntervalDraft,
        showHostHubSettings,
        hostHubSettingsId,
        hostHubSettingsForm,
        hostAnnounceIntervalDraft,
        hubs,
        selectedHubHash,
        selectedRoom,
        expandedHubs,
        availableRoomsExpanded,
        availableRoomsRefreshing,
        hostUptimeTick,
        hostUptimeAnchorMs,
        hostUptimeTimer,
        relaySidebarCollapsed,
        relaySidebarWidthPx,
        relaySidebarDragging,
        smUp,
        smMq,
        showMembers,
        showSearch,
        messageSearch,
        membersSearch,
        memberDmLoadingHash,
        dragHubIndex,
        dragRoomHubHash,
        dragRoomIndex,
        sidebarMenu,
        messageMenu,
        translationPacks,
        messageTranslations,
        translateTargetBarOpen,
        translateTargetModalValue,
        translateTargetModalContext,
        isTranslateTargetModalWorking,
        isTranslatingComposer,
        relayTranslateAuto,
        bubbleTranslateBarIgnoreOutsideUntil,
        members,
        composer,
        replyTarget,
        sending,
        composerOverlayHeight,
        relayAtBottom,
        newMessagesBelow,
        nickCycle,
        deliveryFailToasted,
        unreadDividerSeq,
        ignoredPeers,
        highlightWords,
        hideJoinPart,
        showDuplicateCount,
        relayPrefsLoadedKey,
        unwatchRelayIdentity,
        applyingOptionsToAllHubs,
        localMentionRooms,
        showChatPrefs,
        highlightWordDraft,
        joinRoomForms,
        removedHubHashes,
        removedRoomKeys,
        hubsLoaded,
        badKeyPromptInFlight,
        showAddHub,
        addHubAdvancedOpen,
        addHubForm,
        showSettings,
        showIconPicker,
        settingsHubHash,
        settingsForm,
        settingsHub,
        hostModeration,
        messages,
        messageTimelineCache,
        messageTimelineCacheSignature,
        hasMorePrevious,
        isLoadingPrevious,
        loadPreviousInFlight,
        roomSelectSequence,
        expandedPresenceGroups,
        tailTrimmed,
        reloadingLatest,
        messageTimeline,
        oldestLoadedSeq,
        loadPreviousMessages,
        pushLiveMessage,
        onMessagesScroll,
        timelineEntryKey,
        isPresenceGroupExpanded,
        togglePresenceGroup,
        formatPresenceGroupSummary,
        lastDraftIdentityKey,
        loadDraft,
        saveDraft,
        identityScope,
        selectedHub,
        isPopoutMode,
        useVirtualMessageList,
        translateTargetSelectOptions,
        composerByteLimit,
    });

    const __relayBindings = {
        ...useRelayRoomChrome(relayComposableOptions),
        ...useRelayTranslation(relayComposableOptions),
        ...useRelayRoomSession(relayComposableOptions),
    };

    _invalidateMessageTimelineCache = __relayBindings._invalidateMessageTimelineCache;
    _rebuildMessageTimelineCache = __relayBindings._rebuildMessageTimelineCache;
    _prependMessageTimelineCache = __relayBindings._prependMessageTimelineCache;
    _onMessagesScrollState = __relayBindings._onMessagesScrollState;
    selectRoom = __relayBindings.selectRoom;
    isIgnoredMsg = __relayBindings.isIgnoredMsg;
    applyLocalHighlightFlags = __relayBindings.applyLocalHighlightFlags;
    onRelayOlderMessages = __relayBindings.onRelayOlderMessages;
    getMessagesScrollElement = __relayBindings.getMessagesScrollElement;
    const {
        _draftIdentityKey,
        _relayDraftKey,
        _scopedIdentityKey,
        saveCurrentRoomDraft,
        loadRelayPrefs,
        persistRelayPrefs,
        setHideJoinPart,
        setShowDuplicateCount,
        isOwnRelayMessage,
        isIgnoredAuthor,
        canIgnoreMessageAuthor,
        purgeIgnoredMessages,
        openChatPrefs,
        addHighlightWord,
        removeHighlightWord,
        matchesHighlightWords,
        clearLocalHighlightFlags,
        refreshHighlightFlags,
        shouldBumpRoomMention,
        flagLocalRoomMention,
        applyLocalMentionRooms,
        clearLocalRoomMentionFlag,
        onIdentitySwitched,
        selectView,
        onTabDragStart,
        onTabDragOver,
        onTabDrop,
        onTabDragEnd,
        persistRelayLayout,
        restoreRelayLayout,
        selectDefaultRoom,
        orderedRoomsFor,
        availableRoomsFor,
        onCollapsedHubClick,
        _setSelectedHub,
        isExpanded,
        toggleHub,
        isAvailableRoomsExpanded,
        toggleAvailableRooms,
        isRefreshingAvailableRooms,
        hostedHubUptimeSeconds,
        formatUptime,
        onCreateAnnounceIntervalSlider,
        onCreateAnnounceIntervalFocus,
        onCreateAnnounceIntervalInput,
        onCreateAnnounceIntervalBlur,
        onHostAnnounceIntervalSlider,
        onHostAnnounceIntervalFocus,
        onHostAnnounceIntervalInput,
        onHostAnnounceIntervalBlur,
        openHostHubSettings,
        hasCapability,
        onSidebarResizeStart,
        statusLabel,
        statusTextColor,
        statusIconColor,
        hubIconName,
        hubDisplayName,
        formatUnreadBadge,
        hubTotalUnread,
        roomUnreadCount,
        updateUnreadBadge,
        onSmMqChange,
        onHubDragStart,
        onHubDragOver,
        onRoomDragStart,
        onRoomDragOver,
        onRoomDragEnd,
        openSidebarContextMenu,
        closeSidebarMenu,
        closeMessageMenu,
        openAddHubFromMenu,
        focusJoinRoomFromMenu,
        connectHubFromMenu,
        disconnectHubFromMenu,
        openSettingsFromMenu,
        copyHubAddressFromMenu,
        shareHubFromMenu,
        removeHubFromMenu,
        toggleIgnoreFromMenu,
        removeIgnoredPeerForMessage,
        removeIgnoredPeer,
        onWebsocketReconnected,
        softResyncOpenRoom,
        refreshAvailableRooms,
        saveHostHubSettings,
        onHubDrop,
        onRoomDrop,
        leaveRoomFromMenu,
        canMentionMessageAuthor,
        replyWithQuoteFromMenu,
        mentionUserFromMenu,
        copyMessageFromMenu,
        canDmMessageAuthor,
        copyAuthorHashFromMenu,
        _relayTranslationCacheScope,
        _relayTranslatePrefsKey,
        _readRelayTranslatePrefs,
        _persistRelayTranslatePrefs,
        _persistTranslateTargetLang,
        canTranslateRelayMessage,
        defaultRelayTranslatePair,
        closeRelayTranslateBar,
        onRelayTranslateBarClickOutside,
        openRelayTranslateFromMenu,
        autoTranslateLoadedRelay,
        _maybeAutoTranslateRelay,
        relayMessageTranslation,
        kickUserFromMenu,
        banUserFromMenu,
        insertMention,
        popoutChannel,
        applyPopoutRoute,
        applyRouteQuery,
        messageKey,
        scrollToMessage,
        displayName,
        colorForHash,
        nameStyle,
        memberInitial,
        memberAvatarStyle,
        onMemberContextMenu,
        formatTime,
        formatHash,
        timeAgo,
        encodeRoom,
        scheduleHubRefresh,
        scheduleRoomReadMark,
        openSearchResult,
        onBackFromRoom,
        restoreViewAfterRoomClose,
        dmUserFromMenu,
        loadTranslationPacks,
        hydrateRelayTranslationsFromCache,
        toggleRelayComposeTranslate,
        confirmRelayTranslate,
        applyRelayComposeTranslation,
        applyRelayMessageTranslation,
        sendModerationCommand,
        copyMemberHash,
        openMemberDm,
        openRelayRoomLink,
        openGeoOnMap,
        fetchHubs,
        clearLocalRoomUnread,
        roomTrackKey,
        isHubGone,
        isRoomGone,
        bindComposerOverlayObserver,
        scrollToBottom,
        composerByteLength,
        adjustComposerHeight,
        onComposerKeydown,
        buildQuotePrefix,
        truncateToBytes,
        joinRoomForm,
        isBadKeyErrorText,
        openAddHub,
        openSettings,
        openIconPicker,
        onHubIconPicked,
        isHubAdded,
        nodeName,
        onDiscoverySearch,
        upsertDiscovered,
        openDiscovered,
        openCreateHub,
        openHostModeration,
        closeHostModeration,
        copyHash,
        onRrcChange,
        onRrcMessage,
        onRrcServerChange,
        onAnnounceEvent,
        markRoomRead,
        refreshMembers,
        sendMessage,
        joinRoom,
        joinAvailableRoom,
        promptForRoomKey,
        handleBadKeyError,
        joinRoomByName,
        leaveRoom,
        clearMessages,
        connectHub,
        disconnectHub,
        addHub,
        removeHub,
        saveSettings,
        applyOptionsToAllHubs,
        fetchDiscovered,
        refreshDiscovered,
        addFromDiscovery,
        fetchServers,
        createServerHub,
        deleteServerHub,
        startServerHub,
        stopServerHub,
        announceServerHub,
        shareHubLink,
        joinHostedAsClient,
        leaveHostedAsClient,
    } = __relayBindings;
    watch(relaySidebarCollapsed, (collapsed) => {
        saveFeatureSidebarCollapsed("relayChat", collapsed);
        (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
    });
    watch(selectedHubHash, () => {
        messageTranslations.value = {};
        (exposedSetupState?.closeRelayTranslateBar ?? closeRelayTranslateBar)(true);
        (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
        nextTick(() => (exposedSetupState?.bindComposerOverlayObserver ?? bindComposerOverlayObserver)());
    });
    watch(selectedRoom, () => {
        messageTranslations.value = {};
        (exposedSetupState?.closeRelayTranslateBar ?? closeRelayTranslateBar)(true);
        (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
        nextTick(() => (exposedSetupState?.bindComposerOverlayObserver ?? bindComposerOverlayObserver)());
    });
    watch(view, () => {
        (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
    });
    watch(composer, () => {
        nextTick(() => (exposedSetupState?.adjustComposerHeight ?? adjustComposerHeight)());
    });

    onBeforeMount(() => {
        exposedSetupState = getCurrentInstance()?.setupState ?? null;
        setRelayChatExposedSetupState(relayChatPageSelf);
        // Holds layout writes until restoreRelayLayout has read the saved
        // layout. Without this, mount time auto-selection persists an empty
        // layout over the saved one before the restore reads it.
        _suppressRelayLayoutPersist = true;
        relayChatInternal._suppressRelayLayoutPersist = true;
        setRelayPrefsErrorHandler(() => ToastUtils.warning(t("app.sync_error_generic")));
    });

    onMounted(() => {
        exposedSetupState = getCurrentInstance()?.setupState ?? null;
        setRelayChatExposedSetupState(relayChatPageSelf);

        onWsEvent(WS_EVENTS.RRC_CHANGE, onRrcChange);
        onWsEvent(WS_EVENTS.RRC_MESSAGE, onRrcMessage);
        onWsEvent(WS_EVENTS.RRC_SERVER_CHANGE, onRrcServerChange);
        onWsEvent(WS_EVENTS.ANNOUNCE, onAnnounceEvent);
        GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
        GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
        smMq.value = window.matchMedia("(min-width: 640px)");
        smUp.value = smMq.value.matches;
        smMq.value.addEventListener("change", onSmMqChange);
        hostUptimeAnchorMs.value = Date.now();
        hostUptimeTimer.value = window.setInterval(() => {
            if (view.value === "host" && serverHubs.value.some((h) => h.running)) {
                hostUptimeTick.value += 1;
            }
        }, 1000);
        if (typeof ResizeObserver !== "undefined") {
            relayChatInternal._composerOverlayObserver = new ResizeObserver((entries) => {
                const el = entries[0] && entries[0].target;
                if (el) {
                    composerOverlayHeight.value = el.offsetHeight;
                }
            });
            (exposedSetupState?.bindComposerOverlayObserver ?? bindComposerOverlayObserver)();
        }
        fetchHubs()
            .then(() => {
                try {
                    restoreRelayLayout();
                } finally {
                    applyPopoutRoute();
                    applyRouteQuery();
                }
            })
            .catch(() => {})
            .finally(() => {
                _suppressRelayLayoutPersist = false;
                relayChatInternal._suppressRelayLayoutPersist = false;
            });
        (exposedSetupState?.fetchServers ?? fetchServers)();
        if (!isPopoutMode.value) {
            (exposedSetupState?.fetchDiscovered ?? fetchDiscovered)();
        }
        (exposedSetupState?.loadTranslationPacks ?? loadTranslationPacks)();
        (exposedSetupState?.loadRelayPrefs ?? loadRelayPrefs)();
        // Config (and its identity_hash) arrives after mount on slow loads.
        // Prefs loaded under the "_" fallback bucket must be re-read under the
        // real identity once it is known, or saved toggles never apply.
        unwatchRelayIdentity.value = watch(
            () => useConfigStore().config?.identity_hash || "",
            (hash) => {
                // Only re-scope when the initial load fell back to "_". A
                // mid-session hash change while scoped to a real identity is
                // handled by onIdentitySwitched. Re-beginning here would let a
                // deferred write jump buckets.
                if (!hash || relayPrefsLoadedKey.value !== "_") {
                    return;
                }
                // Prefs toggled before the identity was known live under "_".
                // Carry them into the real bucket only when it has none yet,
                // so an existing identity's prefs are never overwritten.
                const fallback = loadRelayPrefsFromStore("_");
                const real = loadRelayPrefsFromStore(hash);
                const realEmpty =
                    real.ignored.length === 0 &&
                    real.highlightWords.length === 0 &&
                    !real.hideJoinPart &&
                    real.showDuplicateCount !== false;
                const fallbackHasPrefs =
                    fallback.ignored.length > 0 ||
                    fallback.highlightWords.length > 0 ||
                    fallback.hideJoinPart ||
                    fallback.showDuplicateCount === false;
                identityScope?.beginIdentity?.(hash);
                if (realEmpty && fallbackHasPrefs) {
                    saveRelayPrefs(hash, fallback);
                }
                (exposedSetupState?.loadRelayPrefs ?? loadRelayPrefs)();
                // The real bucket can differ from what "_" loaded: purge
                // newly ignored peers and re-filter presence in any open room.
                (exposedSetupState?.purgeIgnoredMessages ?? purgeIgnoredMessages)();
                (exposedSetupState?.refreshHighlightFlags ?? refreshHighlightFlags)();
                (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
            }
        );
    });

    onBeforeUnmount(() => {
        (exposedSetupState?.saveCurrentRoomDraft ?? saveCurrentRoomDraft)();
        if (relayChatInternal._composerOverlayObserver) {
            relayChatInternal._composerOverlayObserver.disconnect();
            relayChatInternal._composerOverlayObserver = null;
        }
        offWsEvent(WS_EVENTS.RRC_CHANGE, onRrcChange);
        offWsEvent(WS_EVENTS.RRC_MESSAGE, onRrcMessage);
        offWsEvent(WS_EVENTS.RRC_SERVER_CHANGE, onRrcServerChange);
        offWsEvent(WS_EVENTS.ANNOUNCE, onAnnounceEvent);
        GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
        GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
        if (discoverySearchTimer.value) {
            clearTimeout(discoverySearchTimer.value);
        }
        if (relayChatInternal._hubRefreshTimer) {
            clearTimeout(relayChatInternal._hubRefreshTimer);
            relayChatInternal._hubRefreshTimer = null;
        }
        if (relayChatInternal._readMarkTimers) {
            for (const timer of relayChatInternal._readMarkTimers.values()) {
                clearTimeout(timer);
            }
            relayChatInternal._readMarkTimers.clear();
        }
        if (hostUptimeTimer.value) {
            clearInterval(hostUptimeTimer.value);
            hostUptimeTimer.value = null;
        }
        if (smMq.value) {
            smMq.value.removeEventListener("change", onSmMqChange);
        }
        if (unwatchRelayIdentity.value) {
            unwatchRelayIdentity.value();
            unwatchRelayIdentity.value = null;
        }
        // Leaving the page must stop treating the last room as "viewed" so new
        // mentions while away can bump unread again.
        window.api.post(apiPath("/rrc/active/clear")).catch(() => {});
    });
    onBeforeRouteLeave((to, from, next) => {
        (exposedSetupState?.saveCurrentRoomDraft ?? saveCurrentRoomDraft)();
        (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
        next();
    });

    return {
        translationServiceModulePromise,
        loadTranslationService,
        BTN_PRIMARY,
        BTN_SECONDARY,
        BTN_ICON,
        BTN_ICON_SM,
        BTN_DANGER,
        BTN_DANGER_SM,
        NAME_COLORS,
        ICON_ONLY_TAB_IDS,
        DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
        ANNOUNCE_INTERVAL_MIN_MINUTES,
        ANNOUNCE_INTERVAL_MAX_MINUTES,
        RELAY_NEAR_BOTTOM_PX,
        resolveAnnounceIntervalSeconds,
        clampAnnounceIntervalMinutes,
        secondsToAnnounceMinutes,
        HOST_RATE_LIMIT_MIN,
        HOST_RATE_LIMIT_MAX,
        HOST_RATE_LIMIT_DEFAULT,
        clampHostRateLimit,
        t,
        instance,
        resolveRoute,
        resolveRouter,
        exposedSetupState,
        _suppressRelayLayoutPersist,
        relayConversationPaneRef,
        relayConversationChildRef,
        composerInput,
        composerOverlay,
        messageListVirtual,
        messageList,
        btnPrimary,
        btnSecondary,
        btnIcon,
        btnIconSm,
        btnDanger,
        btnDangerSm,
        tabs,
        view,
        tabOrder,
        dragTabIndex,
        dragOverTabIndex,
        discovered,
        discoverySearch,
        discoverySearchTimer,
        discoveryLoading,
        serverHubs,
        roomForms,
        announceSliderPosMax,
        showCreateHub,
        createHubForm,
        createAnnounceIntervalDraft,
        showHostHubSettings,
        hostHubSettingsId,
        hostHubSettingsForm,
        hostAnnounceIntervalDraft,
        hubs,
        selectedHubHash,
        selectedRoom,
        expandedHubs,
        availableRoomsExpanded,
        availableRoomsRefreshing,
        hostUptimeTick,
        hostUptimeAnchorMs,
        hostUptimeTimer,
        relaySidebarCollapsed,
        relaySidebarWidthPx,
        relaySidebarDragging,
        smUp,
        smMq,
        showMembers,
        showSearch,
        messageSearch,
        membersSearch,
        memberDmLoadingHash,
        dragHubIndex,
        dragRoomHubHash,
        dragRoomIndex,
        sidebarMenu,
        messageMenu,
        translationPacks,
        messageTranslations,
        translateTargetBarOpen,
        translateTargetModalValue,
        translateTargetModalContext,
        isTranslateTargetModalWorking,
        isTranslatingComposer,
        relayTranslateAuto,
        bubbleTranslateBarIgnoreOutsideUntil,
        members,
        composer,
        replyTarget,
        sending,
        composerOverlayHeight,
        relayAtBottom,
        newMessagesBelow,
        nickCycle,
        deliveryFailToasted,
        unreadDividerSeq,
        ignoredPeers,
        highlightWords,
        hideJoinPart,
        showDuplicateCount,
        relayPrefsLoadedKey,
        unwatchRelayIdentity,
        applyingOptionsToAllHubs,
        localMentionRooms,
        showChatPrefs,
        highlightWordDraft,
        joinRoomForms,
        removedHubHashes,
        removedRoomKeys,
        hubsLoaded,
        badKeyPromptInFlight,
        showAddHub,
        addHubAdvancedOpen,
        addHubForm,
        showSettings,
        showIconPicker,
        settingsHubHash,
        settingsForm,
        hostModeration,
        _invalidateMessageTimelineCache,
        _rebuildMessageTimelineCache,
        _prependMessageTimelineCache,
        _onMessagesScrollState,
        selectRoom,
        isIgnoredMsg,
        applyLocalHighlightFlags,
        onRelayOlderMessages,
        getMessagesScrollElement,
        relayChatPageSelf,
        composerByteCount,
        composerByteWarning,
        settingsHubStatusIconClass,
        searchResults,
        canQuoteMessage,
        relayComposableOptions,
        __relayBindings,
        messages,
        messageTimelineCache,
        messageTimelineCacheSignature,
        hasMorePrevious,
        isLoadingPrevious,
        loadPreviousInFlight,
        roomSelectSequence,
        expandedPresenceGroups,
        tailTrimmed,
        reloadingLatest,
        messageTimeline,
        oldestLoadedSeq,
        loadPreviousMessages,
        pushLiveMessage,
        onMessagesScroll,
        timelineEntryKey,
        isPresenceGroupExpanded,
        togglePresenceGroup,
        formatPresenceGroupSummary,
        lastDraftIdentityKey,
        loadDraft,
        saveDraft,
        identityScope,
        orderedTabs,
        rrcEnabled,
        composerByteLimit,
        composerChromeStyle,
        composerContentPad,
        scrollFabBottom,
        showUnreadBadges,
        isPopoutMode,
        canModerateSelectedHub,
        botsKnownHubs,
        effectiveSidebarCollapsed,
        selectedHub,
        settingsHub,
        hostModerationHub,
        settingsHubIconPreview,
        createAnnounceIntervalMinutes,
        createAnnounceIntervalSliderPos,
        createAnnounceIntervalMinutesShown,
        createAnnounceIntervalLabel,
        hostAnnounceIntervalMinutes,
        hostAnnounceIntervalSliderPos,
        hostAnnounceIntervalMinutesShown,
        hostAnnounceIntervalLabel,
        translateTargetSelectOptions,
        useVirtualMessageList,
        filteredOnlineMembers,
        filteredOfflineMembers,
        onlineMembers,
        offlineMembers,
        _draftIdentityKey,
        _relayDraftKey,
        _scopedIdentityKey,
        saveCurrentRoomDraft,
        loadRelayPrefs,
        persistRelayPrefs,
        setHideJoinPart,
        setShowDuplicateCount,
        isOwnRelayMessage,
        isIgnoredAuthor,
        canIgnoreMessageAuthor,
        purgeIgnoredMessages,
        openChatPrefs,
        addHighlightWord,
        removeHighlightWord,
        matchesHighlightWords,
        clearLocalHighlightFlags,
        refreshHighlightFlags,
        shouldBumpRoomMention,
        flagLocalRoomMention,
        applyLocalMentionRooms,
        clearLocalRoomMentionFlag,
        onIdentitySwitched,
        selectView,
        onTabDragStart,
        onTabDragOver,
        onTabDrop,
        onTabDragEnd,
        persistRelayLayout,
        restoreRelayLayout,
        selectDefaultRoom,
        orderedRoomsFor,
        availableRoomsFor,
        onCollapsedHubClick,
        _setSelectedHub,
        isExpanded,
        toggleHub,
        isAvailableRoomsExpanded,
        toggleAvailableRooms,
        isRefreshingAvailableRooms,
        hostedHubUptimeSeconds,
        formatUptime,
        onCreateAnnounceIntervalSlider,
        onCreateAnnounceIntervalFocus,
        onCreateAnnounceIntervalInput,
        onCreateAnnounceIntervalBlur,
        onHostAnnounceIntervalSlider,
        onHostAnnounceIntervalFocus,
        onHostAnnounceIntervalInput,
        onHostAnnounceIntervalBlur,
        openHostHubSettings,
        hasCapability,
        onSidebarResizeStart,
        statusLabel,
        statusTextColor,
        statusIconColor,
        hubIconName,
        hubDisplayName,
        formatUnreadBadge,
        hubTotalUnread,
        roomUnreadCount,
        updateUnreadBadge,
        onSmMqChange,
        onHubDragStart,
        onHubDragOver,
        onRoomDragStart,
        onRoomDragOver,
        onRoomDragEnd,
        openSidebarContextMenu,
        closeSidebarMenu,
        closeMessageMenu,
        openAddHubFromMenu,
        focusJoinRoomFromMenu,
        connectHubFromMenu,
        disconnectHubFromMenu,
        openSettingsFromMenu,
        copyHubAddressFromMenu,
        shareHubFromMenu,
        removeHubFromMenu,
        toggleIgnoreFromMenu,
        removeIgnoredPeerForMessage,
        removeIgnoredPeer,
        onWebsocketReconnected,
        softResyncOpenRoom,
        refreshAvailableRooms,
        saveHostHubSettings,
        onHubDrop,
        onRoomDrop,
        leaveRoomFromMenu,
        canMentionMessageAuthor,
        replyWithQuoteFromMenu,
        mentionUserFromMenu,
        copyMessageFromMenu,
        canDmMessageAuthor,
        copyAuthorHashFromMenu,
        _relayTranslationCacheScope,
        _relayTranslatePrefsKey,
        _readRelayTranslatePrefs,
        _persistRelayTranslatePrefs,
        _persistTranslateTargetLang,
        canTranslateRelayMessage,
        defaultRelayTranslatePair,
        closeRelayTranslateBar,
        onRelayTranslateBarClickOutside,
        openRelayTranslateFromMenu,
        autoTranslateLoadedRelay,
        _maybeAutoTranslateRelay,
        relayMessageTranslation,
        kickUserFromMenu,
        banUserFromMenu,
        insertMention,
        popoutChannel,
        applyPopoutRoute,
        applyRouteQuery,
        messageKey,
        scrollToMessage,
        displayName,
        colorForHash,
        nameStyle,
        memberInitial,
        memberAvatarStyle,
        onMemberContextMenu,
        formatTime,
        formatHash,
        timeAgo,
        encodeRoom,
        scheduleHubRefresh,
        scheduleRoomReadMark,
        openSearchResult,
        onBackFromRoom,
        restoreViewAfterRoomClose,
        dmUserFromMenu,
        loadTranslationPacks,
        hydrateRelayTranslationsFromCache,
        toggleRelayComposeTranslate,
        confirmRelayTranslate,
        applyRelayComposeTranslation,
        applyRelayMessageTranslation,
        sendModerationCommand,
        copyMemberHash,
        openMemberDm,
        openRelayRoomLink,
        openGeoOnMap,
        fetchHubs,
        clearLocalRoomUnread,
        roomTrackKey,
        isHubGone,
        isRoomGone,
        bindComposerOverlayObserver,
        scrollToBottom,
        composerByteLength,
        adjustComposerHeight,
        onComposerKeydown,
        buildQuotePrefix,
        truncateToBytes,
        joinRoomForm,
        isBadKeyErrorText,
        openAddHub,
        openSettings,
        openIconPicker,
        onHubIconPicked,
        isHubAdded,
        nodeName,
        onDiscoverySearch,
        upsertDiscovered,
        openDiscovered,
        openCreateHub,
        openHostModeration,
        closeHostModeration,
        copyHash,
        onRrcChange,
        onRrcMessage,
        onRrcServerChange,
        onAnnounceEvent,
        markRoomRead,
        refreshMembers,
        sendMessage,
        joinRoom,
        joinAvailableRoom,
        promptForRoomKey,
        handleBadKeyError,
        joinRoomByName,
        leaveRoom,
        clearMessages,
        connectHub,
        disconnectHub,
        addHub,
        removeHub,
        saveSettings,
        applyOptionsToAllHubs,
        fetchDiscovered,
        refreshDiscovered,
        addFromDiscovery,
        fetchServers,
        createServerHub,
        deleteServerHub,
        startServerHub,
        stopServerHub,
        announceServerHub,
        shareHubLink,
        joinHostedAsClient,
        leaveHostedAsClient,
    };
}
