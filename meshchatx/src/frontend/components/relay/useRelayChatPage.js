// SPDX-License-Identifier: 0BSD

import ToastUtils from "../../js/ToastUtils";
import { filterRelayMessages } from "../../js/relayMessageSearch.js";
import { createRelayChatPageSelfProxy } from "../../js/relay/relayChatPageSelfProxy.js";
import { useRelayMessageTimeline } from "../../js/relay/useRelayMessageTimeline.js";
import { useMessageDrafts } from "../../js/messages/useMessageDrafts.js";
import { saveFeatureSidebarCollapsed } from "../../js/browserLayoutStore.js";
import { announceMinutesToSliderPos, formatAnnounceIntervalMinutes } from "../../js/announceIntervalSliderMap.js";
import { computed, watch, nextTick, getCurrentInstance } from "vue";
import { useTranslateUi } from "../../js/localeLoader.js";
import { useRelayRoomChrome } from "./useRelayRoomChrome.js";
import { useRelayTranslation } from "./useRelayTranslation.js";
import { useRelayRoomSession } from "./useRelayRoomSession.js";
import { useRelayPageComputeds } from "./useRelayPageComputeds.js";
import { ICON_ONLY_TAB_IDS, secondsToAnnounceMinutes } from "./relayChatPageConstants.js";
import { buildRelayComposableOptions } from "./relayComposableOptions.js";
import { useRelayChatPageState } from "./useRelayChatPageState.js";
import { bindRelayChatPageLifecycle } from "./useRelayChatPageLifecycle.js";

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

    const {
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
    } = useRelayChatPageState();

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
        persistRelayLayout,
        closeRelayTranslateBar,
        bindComposerOverlayObserver,
        adjustComposerHeight,
        onRrcChange,
        onRrcMessage,
        onRrcServerChange,
        onAnnounceEvent,
        onIdentitySwitched,
        onWebsocketReconnected,
        onSmMqChange,
        fetchHubs,
        restoreRelayLayout,
        applyPopoutRoute,
        applyRouteQuery,
        fetchServers,
        fetchDiscovered,
        loadTranslationPacks,
        loadRelayPrefs,
        purgeIgnoredMessages,
        refreshHighlightFlags,
        saveCurrentRoomDraft,
        closeHostModeration,
        _draftIdentityKey,
        encodeRoom,
        composerByteLength,
        statusIconColor,
        displayName,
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

    bindRelayChatPageLifecycle({
        get exposedSetupState() {
            return exposedSetupState;
        },
        set exposedSetupState(value) {
            exposedSetupState = value;
        },
        setSuppressRelayLayoutPersist(value) {
            _suppressRelayLayoutPersist = value;
        },
        t,
        relayChatPageSelf,
        onRrcChange,
        onRrcMessage,
        onRrcServerChange,
        onAnnounceEvent,
        onIdentitySwitched,
        onWebsocketReconnected,
        smMq,
        smUp,
        onSmMqChange,
        hostUptimeAnchorMs,
        hostUptimeTimer,
        view,
        serverHubs,
        hostUptimeTick,
        composerOverlayHeight,
        bindComposerOverlayObserver,
        fetchHubs,
        restoreRelayLayout,
        applyPopoutRoute,
        applyRouteQuery,
        fetchServers,
        isPopoutMode,
        fetchDiscovered,
        loadTranslationPacks,
        loadRelayPrefs,
        relayPrefsLoadedKey,
        identityScope,
        unwatchRelayIdentity,
        purgeIgnoredMessages,
        refreshHighlightFlags,
        _invalidateMessageTimelineCache,
        saveCurrentRoomDraft,
        persistRelayLayout,
        discoverySearchTimer,
    });

    return {
        t,
        instance,
        relayConversationPaneRef,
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
        relayChatPageSelf,
        composerByteCount,
        composerByteWarning,
        settingsHubStatusIconClass,
        searchResults,
        canQuoteMessage,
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
        ICON_ONLY_TAB_IDS,
        ...__relayBindings,
    };
}
