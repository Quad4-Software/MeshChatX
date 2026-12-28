// SPDX-License-Identifier: 0BSD

import { useUnreadStore } from "../../js/stores/unreadStore";
import { apiPath } from "../../js/constants";
import * as rrcApi from "../../js/api/rrc.js";
import ToastUtils from "../../js/ToastUtils";
import { unjoinedAvailableRooms } from "../../js/rrcAvailableRooms.js";
import { mergeRelayMessages, RELAY_MESSAGES_INITIAL_PAGE_SIZE } from "../../js/relayMessageTimeline.js";
import { encodeRoom } from "./relayComposer.js";
import { loadRelayLayout, saveRelayLayout } from "../../js/relayLayoutStore.js";
import {
    invokeRelayChatExposedMethod,
    relayChatExposedProxy as exposedSetupState,
    relayChatInternal,
} from "./relayChatExposedBridge.js";

export function useRelayRoomChromeLayout(options = {}) {
    const {
        props,
        t,
        instance,
        resolveRoute,
        resolveRouter,
        messages,
        messageTimelineCache,
        messageTimelineCacheSignature,
        hasMorePrevious,
        roomSelectSequence,
        expandedPresenceGroups,
        lastDraftIdentityKey,
        saveDraft,
        identityScope,
        ignoredPeers,
        highlightWords,
        hideJoinPart,
        showDuplicateCount,
        relayPrefsLoadedKey,
        localMentionRooms,
        hubs,
        selectedHubHash,
        selectedRoom,
        members,
        composer,
        nickCycle,
        relayAtBottom,
        newMessagesBelow,
        expandedHubs,
        availableRoomsExpanded,
        availableRoomsRefreshing,
        sidebarMenu,
        messageMenu,
        joinRoomForms,
        removedHubHashes,
        removedRoomKeys,
        hubsLoaded,
        badKeyPromptInFlight,
        roomForms,
        showMembers,
        showSearch,
        membersSearch,
        messageSearch,
        showAddHub,
        showCreateHub,
        showHostHubSettings,
        hostHubSettingsId,
        showSettings,
        settingsHubHash,
        showChatPrefs,
        showIconPicker,
        hostModeration,
        view,
        tabOrder,
        relaySidebarCollapsed,
        relaySidebarWidthPx,
        dragTabIndex,
        dragOverTabIndex,
        orderedTabs,
        discovered,
        serverHubs,
        createHubForm,
        createAnnounceIntervalDraft,
        hostHubSettingsForm,
        hostAnnounceIntervalDraft,
        dragHubIndex,
        dragRoomHubHash,
        dragRoomIndex,
        smMq,
        smUp,
        relaySidebarDragging,
        settingsForm,
        addHubForm,
        hostUptimeTick,
        hostUptimeAnchorMs,
        createAnnounceIntervalMinutes,
        hostAnnounceIntervalMinutes,
        highlightWordDraft,
        messageTranslations,
        unreadDividerSeq,
        isPopoutMode,
    } = options;
    function closeHostModeration(...args) {
        return invokeRelayChatExposedMethod("closeHostModeration", args);
    }
    function fetchDiscovered(...args) {
        return invokeRelayChatExposedMethod("fetchDiscovered", args);
    }
    function fetchHubs(...args) {
        return invokeRelayChatExposedMethod("fetchHubs", args);
    }
    function fetchServers(...args) {
        return invokeRelayChatExposedMethod("fetchServers", args);
    }
    function isRoomGone(...args) {
        return invokeRelayChatExposedMethod("isRoomGone", args);
    }
    function refreshMembers(...args) {
        return invokeRelayChatExposedMethod("refreshMembers", args);
    }
    function scrollToBottom(...args) {
        return invokeRelayChatExposedMethod("scrollToBottom", args);
    }
    function selectRoom(...args) {
        return invokeRelayChatExposedMethod("selectRoom", args);
    }
    function _invalidateMessageTimelineCache(...args) {
        return invokeRelayChatExposedMethod("_invalidateMessageTimelineCache", args);
    }
    function _rebuildMessageTimelineCache(...args) {
        return invokeRelayChatExposedMethod("_rebuildMessageTimelineCache", args);
    }
    function applyLocalHighlightFlags(...args) {
        return invokeRelayChatExposedMethod("applyLocalHighlightFlags", args);
    }
    function _draftIdentityKey(...args) {
        return invokeRelayChatExposedMethod("_draftIdentityKey", args);
    }
    function _scopedIdentityKey(...args) {
        return invokeRelayChatExposedMethod("_scopedIdentityKey", args);
    }
    function saveCurrentRoomDraft(...args) {
        return invokeRelayChatExposedMethod("saveCurrentRoomDraft", args);
    }
    function loadRelayPrefs(...args) {
        return invokeRelayChatExposedMethod("loadRelayPrefs", args);
    }
    function isIgnoredMsg(...args) {
        return invokeRelayChatExposedMethod("isIgnoredMsg", args);
    }
    function closeSidebarMenu(...args) {
        return invokeRelayChatExposedMethod("closeSidebarMenu", args);
    }
    function closeMessageMenu(...args) {
        return invokeRelayChatExposedMethod("closeMessageMenu", args);
    }

    function onIdentitySwitched(json) {
        // Invalidate in-flight selectRoom/softResync work first so a stale
        // response cannot merge old-identity messages, POST a read receipt
        // as the new identity, or overwrite the saved layout.
        roomSelectSequence.value += 1;
        relayChatInternal._hubsFetchSeq += 1;
        relayChatInternal._serversFetchSeq += 1;
        relayChatInternal._discoveredFetchSeq += 1;
        (exposedSetupState?.saveCurrentRoomDraft ?? saveCurrentRoomDraft)();
        lastDraftIdentityKey.value =
            typeof json?.identity_hash === "string" && json.identity_hash
                ? json.identity_hash
                : (exposedSetupState?._draftIdentityKey ?? _draftIdentityKey)();
        hubs.value = [];
        serverHubs.value = [];
        discovered.value = [];
        messages.value = [];
        (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
        members.value = [];
        selectedHubHash.value = null;
        selectedRoom.value = null;
        relayChatInternal._viewBeforeRoomOpen = null;
        messageTranslations.value = {};
        composer.value = "";
        nickCycle.value = null;
        relayAtBottom.value = true;
        newMessagesBelow.value = 0;
        localMentionRooms.value = new Map();
        (exposedSetupState?.loadRelayPrefs ?? loadRelayPrefs)();
        expandedHubs.value = {};
        availableRoomsExpanded.value = {};
        availableRoomsRefreshing.value = {};
        expandedPresenceGroups.value = {};
        // Modal, menu, and form state still points at the old
        // identity's hubs and rooms. Close it all so nothing acts on
        // stale ids.
        sidebarMenu.value = { show: false, x: 0, y: 0, hub: null, room: null };
        messageMenu.value = { show: false, x: 0, y: 0, msg: null };
        joinRoomForms.value = {};
        removedHubHashes.value = {};
        removedRoomKeys.value = {};
        hubsLoaded.value = false;
        badKeyPromptInFlight.value = null;
        roomForms.value = {};
        showMembers.value = false;
        showSearch.value = false;
        membersSearch.value = "";
        messageSearch.value = "";
        showAddHub.value = false;
        showCreateHub.value = false;
        showHostHubSettings.value = false;
        hostHubSettingsId.value = null;
        showSettings.value = false;
        settingsHubHash.value = null;
        showChatPrefs.value = false;
        showIconPicker.value = false;
        hostModeration.value = { hub: null, tab: "rooms", room: null };
        useUnreadStore().relayChatUnreadCount = 0;
        // The null writes above queue watcher persists that would
        // overwrite the stored layout with an empty one. Layout
        // persist is scoped per identity now. Suppress it until the
        // teardown watchers have flushed.
        relayChatInternal._suppressRelayLayoutPersist = true;
        (exposedSetupState?.fetchHubs ?? fetchHubs)().then(() => {
            try {
                (exposedSetupState?.restoreRelayLayout ?? restoreRelayLayout)();
            } finally {
                relayChatInternal._suppressRelayLayoutPersist = false;
            }
        });
        (exposedSetupState?.fetchServers ?? fetchServers)();
        if (!isPopoutMode.value) {
            (exposedSetupState?.fetchDiscovered ?? fetchDiscovered)();
        }
    }
    async function onWebsocketReconnected() {
        await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        await (exposedSetupState?.fetchServers ?? fetchServers)();
        if (!isPopoutMode.value) {
            await (exposedSetupState?.fetchDiscovered ?? fetchDiscovered)();
        }
        if (selectedHubHash.value && selectedRoom.value) {
            await (exposedSetupState?.softResyncOpenRoom ?? softResyncOpenRoom)();
        }
    }
    async function softResyncOpenRoom() {
        const hubHash = selectedHubHash.value;
        const room = selectedRoom.value;
        if (!hubHash || !room || (exposedSetupState?.isRoomGone ?? isRoomGone)(hubHash, room)) {
            return;
        }
        const seq = roomSelectSequence.value;
        try {
            const response = await rrcApi.getHubsRoomsMessages(
                hubHash,
                (exposedSetupState?.encodeRoom ?? encodeRoom)(room),
                {
                    params: { limit: RELAY_MESSAGES_INITIAL_PAGE_SIZE },
                }
            );
            if (seq !== roomSelectSequence.value || hubHash !== selectedHubHash.value || room !== selectedRoom.value) {
                return;
            }
            const loaded = (response.data?.messages || []).filter(
                (m) => !(exposedSetupState?.isIgnoredMsg ?? isIgnoredMsg)(m)
            );
            // Existing messages must be the base: older pages already
            // loaded sit before the newest page, and merge appends
            // extras at the end. Reversing the args scrambles the room.
            messages.value = mergeRelayMessages(messages.value, loaded);
            (exposedSetupState?.applyLocalHighlightFlags ?? applyLocalHighlightFlags)(messages.value);
            (exposedSetupState?._rebuildMessageTimelineCache ?? _rebuildMessageTimelineCache)();
            if (Array.isArray(response.data?.members)) {
                members.value = response.data.members;
            } else {
                await (exposedSetupState?.refreshMembers ?? refreshMembers)();
            }
            if (typeof response.data?.has_more === "boolean") {
                hasMorePrevious.value = Boolean(response.data.has_more);
            }
            (exposedSetupState?.scrollToBottom ?? scrollToBottom)();
        } catch {
            // best-effort REST catch-up after live gap
        }
    }
    function selectView(nextView) {
        if (nextView !== "host") {
            (exposedSetupState?.closeHostModeration ?? closeHostModeration)();
        }
        view.value = nextView;
        (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
        if (nextView === "discovery") {
            (exposedSetupState?.fetchDiscovered ?? fetchDiscovered)();
        } else if (nextView === "host") {
            (exposedSetupState?.fetchServers ?? fetchServers)();
        }
    }
    function onTabDragStart(index, event) {
        dragTabIndex.value = index;
        if (event?.dataTransfer) {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", String(index));
        }
    }
    function onTabDragOver(index) {
        if (dragTabIndex.value == null) {
            return;
        }
        dragOverTabIndex.value = index;
    }
    function onTabDrop(index) {
        if (dragTabIndex.value == null || index === dragTabIndex.value) {
            return;
        }
        const order = orderedTabs.value.map((t) => t.id);
        const [moved] = order.splice(dragTabIndex.value, 1);
        order.splice(index, 0, moved);
        tabOrder.value = order;
        (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
        (exposedSetupState?.onTabDragEnd ?? onTabDragEnd)();
    }
    function onTabDragEnd() {
        dragTabIndex.value = null;
        dragOverTabIndex.value = null;
    }
    function persistRelayLayout() {
        if (isPopoutMode.value || relayChatInternal._suppressRelayLayoutPersist) {
            return;
        }
        saveRelayLayout((exposedSetupState?._scopedIdentityKey ?? _scopedIdentityKey)(), {
            view: view.value,
            selectedHubHash: selectedHubHash.value,
            selectedRoom: selectedRoom.value,
            expandedHubs: { ...expandedHubs.value },
            availableRoomsExpanded: { ...availableRoomsExpanded.value },
            relaySidebarCollapsed: relaySidebarCollapsed.value,
            relaySidebarWidthPx: relaySidebarWidthPx.value,
            tabOrder: tabOrder.value,
        });
    }
    function restoreRelayLayout() {
        if (isPopoutMode.value) {
            return;
        }
        const saved = loadRelayLayout((exposedSetupState?._scopedIdentityKey ?? _scopedIdentityKey)());
        if (!saved) {
            (exposedSetupState?.selectDefaultRoom ?? selectDefaultRoom)();
            return;
        }
        if (["chat", "discovery", "host", "bots", "search"].includes(saved.view)) {
            view.value = saved.view;
        }
        if (typeof saved.relaySidebarCollapsed === "boolean") {
            relaySidebarCollapsed.value = saved.relaySidebarCollapsed;
        }
        if (typeof saved.relaySidebarWidthPx === "number" && saved.relaySidebarWidthPx > 0) {
            relaySidebarWidthPx.value = saved.relaySidebarWidthPx;
        }
        if (Array.isArray(saved.tabOrder)) {
            tabOrder.value = saved.tabOrder;
        }
        if (saved.expandedHubs && typeof saved.expandedHubs === "object") {
            expandedHubs.value = { ...saved.expandedHubs };
        }
        if (saved.availableRoomsExpanded && typeof saved.availableRoomsExpanded === "object") {
            availableRoomsExpanded.value = { ...saved.availableRoomsExpanded };
        }
        if (saved.selectedHubHash && hubs.value.some((h) => h.hub_hash === saved.selectedHubHash)) {
            (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(saved.selectedHubHash);
            expandedHubs.value[saved.selectedHubHash] = true;
            const hub = hubs.value.find((h) => h.hub_hash === saved.selectedHubHash);
            const rooms = hub ? (exposedSetupState?.orderedRoomsFor ?? orderedRoomsFor)(hub) : [];
            if (saved.selectedRoom && rooms.includes(saved.selectedRoom)) {
                (exposedSetupState?.selectRoom ?? selectRoom)(saved.selectedHubHash, saved.selectedRoom);
            } else if (rooms.length > 0) {
                (exposedSetupState?.selectRoom ?? selectRoom)(saved.selectedHubHash, rooms[0]);
            }
        } else {
            (exposedSetupState?.selectDefaultRoom ?? selectDefaultRoom)();
        }
    }
    function selectDefaultRoom() {
        // Land on the first room of the selected hub so a fresh layout
        // (or one whose hub is gone) opens a usable view instead of an
        // empty pane.
        if (selectedRoom.value) {
            return;
        }
        const hub = hubs.value.find((h) => h.hub_hash === selectedHubHash.value) || hubs.value[0];
        if (!hub) {
            return;
        }
        const rooms = (exposedSetupState?.orderedRoomsFor ?? orderedRoomsFor)(hub);
        if (rooms.length === 0) {
            return;
        }
        (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(hub.hub_hash);
        expandedHubs.value[hub.hub_hash] = true;
        (exposedSetupState?.selectRoom ?? selectRoom)(hub.hub_hash, rooms[0]);
    }
    function orderedRoomsFor(hub) {
        if (!hub || !Array.isArray(hub.known_rooms)) {
            return [];
        }
        return hub.known_rooms;
    }
    function availableRoomsFor(hub) {
        return unjoinedAvailableRooms(
            hub?.available_rooms,
            (exposedSetupState?.orderedRoomsFor ?? orderedRoomsFor)(hub),
            hub?.available_keyed_rooms
        );
    }
    function onCollapsedHubClick(hub) {
        const rooms = (exposedSetupState?.orderedRoomsFor ?? orderedRoomsFor)(hub);
        (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(hub.hub_hash);
        expandedHubs.value[hub.hub_hash] = true;
        if (rooms.length > 0) {
            (exposedSetupState?.selectRoom ?? selectRoom)(hub.hub_hash, rooms[0]);
        }
    }
    // Every hub assignment goes through here so a hub switch always
    // closes the open room: messages and members belong to the old
    // hub, and sendMessage would otherwise post into a same-named
    // room on the new hub. The draft is saved under the old hub/room
    // key before the hash moves.
    function _setSelectedHub(hubHash) {
        if (hubHash === selectedHubHash.value) {
            return;
        }
        (exposedSetupState?.saveCurrentRoomDraft ?? saveCurrentRoomDraft)();
        selectedHubHash.value = hubHash;
        selectedRoom.value = null;
        messages.value = [];
        (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
        members.value = [];
        hasMorePrevious.value = false;
        expandedPresenceGroups.value = {};
        composer.value = "";
        nickCycle.value = null;
        relayAtBottom.value = true;
        newMessagesBelow.value = 0;
        (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
        (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
    }
    function isExpanded(hubHash) {
        return !!expandedHubs.value[hubHash];
    }
    function toggleHub(hubHash) {
        (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(hubHash);
        expandedHubs.value[hubHash] = !expandedHubs.value[hubHash];
        (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
    }
    function isAvailableRoomsExpanded(hubHash) {
        return availableRoomsExpanded.value[hubHash] !== false;
    }
    function toggleAvailableRooms(hubHash) {
        availableRoomsExpanded.value[hubHash] = !(
            exposedSetupState?.isAvailableRoomsExpanded ?? isAvailableRoomsExpanded
        )(hubHash);
        (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
    }
    function isRefreshingAvailableRooms(hubHash) {
        return !!availableRoomsRefreshing.value[hubHash];
    }
    async function refreshAvailableRooms(hub) {
        if (
            !hub?.hub_hash ||
            !hub.connected ||
            (exposedSetupState?.isRefreshingAvailableRooms ?? isRefreshingAvailableRooms)(hub.hub_hash)
        ) {
            return;
        }
        availableRoomsRefreshing.value = {
            ...availableRoomsRefreshing.value,
            [hub.hub_hash]: true,
        };
        try {
            await window.api.post(apiPath(`/rrc/hubs/${hub.hub_hash}/rooms/list`));
            ToastUtils.info(t("relay_chat.rooms_list_requested"));
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        } finally {
            const next = { ...availableRoomsRefreshing.value };
            delete next[hub.hub_hash];
            availableRoomsRefreshing.value = next;
        }
    }

    return {
        onIdentitySwitched,
        onWebsocketReconnected,
        softResyncOpenRoom,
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
        refreshAvailableRooms,
    };
}
