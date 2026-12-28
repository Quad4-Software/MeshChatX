// SPDX-License-Identifier: 0BSD

import { computed, ref } from "vue";
import { ANNOUNCE_SLIDER_POS_MAX } from "../../js/announceIntervalSliderMap.js";
import { DEFAULT_ANNOUNCE_INTERVAL_SECONDS } from "../../js/constants";
import { loadFeatureSidebarCollapsed } from "../../js/browserLayoutStore.js";
import {
    BTN_PRIMARY,
    BTN_SECONDARY,
    BTN_ICON,
    BTN_ICON_SM,
    BTN_DANGER,
    BTN_DANGER_SM,
} from "./relayChatPageConstants.js";

export function useRelayChatPageState() {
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

    return {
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
    };
}
