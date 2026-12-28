// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";
import { useUnreadStore } from "../../js/stores/unreadStore";
import { apiPath } from "../../js/constants";
import ToastUtils from "../../js/ToastUtils";
import { DEFAULT_RRC_HUB_ICON, normalizeMdiIconName } from "../../js/mdiIconNames.js";
import { countRelayMentions } from "../../js/relayMentionCount.js";
import { getCurrentInstance } from "vue";
import { invokeRelayChatExposedMethod, relayChatExposedProxy as exposedSetupState } from "./relayChatExposedBridge.js";

export function useRelayRoomChromeSidebar(options = {}) {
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
    function fetchHubs(...args) {
        return invokeRelayChatExposedMethod("fetchHubs", args);
    }
    function persistRelayLayout(...args) {
        return invokeRelayChatExposedMethod("persistRelayLayout", args);
    }
    function orderedRoomsFor(...args) {
        return invokeRelayChatExposedMethod("orderedRoomsFor", args);
    }

    function hasCapability(name) {
        return useConfigStore().hasCapability(name);
    }
    function onSidebarResizeStart(e) {
        const startX = e.touches ? e.touches[0].clientX : e.clientX;
        const startWidth =
            relaySidebarWidthPx.value ||
            getCurrentInstance()?.proxy?.$el?.querySelector(".flex-col.shrink-0")?.offsetWidth ||
            288;
        relaySidebarDragging.value = true;

        const onMove = (ev) => {
            const x = ev.touches ? ev.touches[0].clientX : ev.clientX;
            const next = Math.max(200, Math.min(600, startWidth + (x - startX)));
            relaySidebarWidthPx.value = Math.round(next);
        };
        const onEnd = () => {
            relaySidebarDragging.value = false;
            (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
            window.removeEventListener("mousemove", onMove);
            window.removeEventListener("mouseup", onEnd);
            window.removeEventListener("touchmove", onMove);
            window.removeEventListener("touchend", onEnd);
        };
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onEnd);
        window.addEventListener("touchmove", onMove);
        window.addEventListener("touchend", onEnd);
        e.preventDefault();
    }
    function statusLabel(status) {
        switch (status) {
            case 1:
                return t("relay_chat.status_connecting");
            case 2:
                return t("relay_chat.status_connected");
            case 3:
                return t("relay_chat.status_failed");
            default:
                return t("relay_chat.status_disconnected");
        }
    }
    function statusTextColor(status) {
        if (status === 2) {
            return "text-sem-success";
        }
        if (status === 3) {
            return "text-sem-danger";
        }
        return "text-sem-fg-muted";
    }
    function statusIconColor(status) {
        if (status === 2) {
            return "text-sem-success";
        }
        if (status === 1) {
            return "text-sem-warning";
        }
        return "text-sem-danger";
    }
    function hubIconName(hub) {
        if (!hub) {
            return DEFAULT_RRC_HUB_ICON;
        }
        return normalizeMdiIconName(hub.hub_icon) || DEFAULT_RRC_HUB_ICON;
    }
    function hubDisplayName(hub) {
        if (!hub) {
            return "";
        }
        if (hub.display_name) {
            return hub.display_name;
        }
        return hub.name || "";
    }
    function formatUnreadBadge(count) {
        const n = Number(count) || 0;
        if (n <= 0) {
            return "";
        }
        if (n >= 1000) {
            return "999+";
        }
        return String(n);
    }
    function hubTotalUnread(hub) {
        if (typeof hub.total_unread === "number") {
            return hub.total_unread;
        }
        const counts = hub.unread_counts;
        if (counts && typeof counts === "object") {
            return Object.values(counts).reduce((a, b) => a + (Number(b) || 0), 0);
        }
        return hub.unread_rooms ? hub.unread_rooms.length : 0;
    }
    function roomUnreadCount(hub, room) {
        const counts = hub.unread_counts;
        if (counts && typeof counts === "object" && counts[room] != null) {
            return Number(counts[room]) || 0;
        }
        if (hub.unread_rooms && hub.unread_rooms.includes(room)) {
            return 1;
        }
        return 0;
    }
    function updateUnreadBadge() {
        useUnreadStore().relayChatUnreadCount = countRelayMentions(hubs.value);
    }
    function onSmMqChange() {
        smUp.value = smMq.value.matches;
    }
    function onHubDragStart(index, event) {
        dragHubIndex.value = index;
        if (event.dataTransfer) {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", String(index));
        }
    }
    function onHubDragOver(index) {
        if (dragHubIndex.value === null || dragHubIndex.value === index) {
            return;
        }
        const hubs = [...hubs.value];
        const [moved] = hubs.splice(dragHubIndex.value, 1);
        hubs.splice(index, 0, moved);
        hubs.value = hubs;
        dragHubIndex.value = index;
    }
    async function onHubDrop() {
        dragHubIndex.value = null;
        try {
            await window.api.put(apiPath("/rrc/hubs/order"), {
                hub_hashes: hubs.value.map((h) => h.hub_hash),
            });
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        }
    }
    function onRoomDragStart(hub, roomIndex, event) {
        if ((exposedSetupState?.orderedRoomsFor ?? orderedRoomsFor)(hub).length <= 1) {
            return;
        }
        dragRoomHubHash.value = hub.hub_hash;
        dragRoomIndex.value = roomIndex;
        if (event.dataTransfer) {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", String(roomIndex));
        }
    }
    function onRoomDragOver(hub, roomIndex) {
        if (dragRoomHubHash.value !== hub.hub_hash || dragRoomIndex.value === null) {
            return;
        }
        if (dragRoomIndex.value === roomIndex) {
            return;
        }
        const rooms = [...orderedRoomsFor(hub)];
        const [moved] = rooms.splice(dragRoomIndex.value, 1);
        rooms.splice(roomIndex, 0, moved);
        hub.known_rooms = rooms;
        dragRoomIndex.value = roomIndex;
    }
    async function onRoomDrop(hub) {
        if (dragRoomHubHash.value !== hub.hub_hash) {
            return;
        }
        (exposedSetupState?.onRoomDragEnd ?? onRoomDragEnd)();
        try {
            await window.api.put(apiPath(`/rrc/hubs/${hub.hub_hash}/rooms/order`), {
                room_names: (exposedSetupState?.orderedRoomsFor ?? orderedRoomsFor)(hub),
            });
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        }
    }
    function onRoomDragEnd() {
        dragRoomHubHash.value = null;
        dragRoomIndex.value = null;
    }
    function closeSidebarMenu() {
        sidebarMenu.value.show = false;
    }
    function closeMessageMenu() {
        messageMenu.value.show = false;
    }

    return {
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
        onHubDrop,
        onRoomDragStart,
        onRoomDragOver,
        onRoomDrop,
        onRoomDragEnd,
        closeSidebarMenu,
        closeMessageMenu,
    };
}
