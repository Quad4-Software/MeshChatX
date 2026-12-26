// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";
import { useUnreadStore } from "../../js/stores/unreadStore";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../../js/constants";
import * as announcesApi from "../../js/api/announces.js";
import * as rrcApi from "../../js/api/rrc.js";
import GlobalEmitter from "../../js/GlobalEmitter";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import { DEFAULT_RRC_HUB_ICON, normalizeMdiIconName } from "../../js/mdiIconNames.js";
import { countRelayMentions } from "../../js/relayMentionCount.js";
import { unjoinedAvailableRooms } from "../../js/rrcAvailableRooms.js";
import { filterRelayMembers, filterRelayMessages } from "../../js/relayMessageSearch.js";
import { copyTextToClipboard } from "../../js/clipboardUtils.js";
import {
    buildRelayMessageTimeline,
    isRelayPeerJoinPartMessage,
    mergeRelayMessages,
    prependRelayMessageTimeline,
    relayMessageTimelineSignature,
    RELAY_MESSAGES_INITIAL_PAGE_SIZE,
} from "../../js/relayMessageTimeline.js";
import {
    DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
    clampAnnounceIntervalMinutes,
    clampHostRateLimit,
    formatUptime,
    resolveAnnounceIntervalSeconds,
    secondsToAnnounceMinutes,
} from "../../js/relay/relayChatPageHostLimits.js";
import {
    loadTranslationService,
    _relayDraftKey,
    statusTextColor,
    statusIconColor,
    hubIconName,
    hubDisplayName,
    formatUnreadBadge,
    hubTotalUnread,
    roomUnreadCount,
    canQuoteMessage,
    clearLocalHighlightFlags,
    orderedRoomsFor,
    _persistTranslateTargetLang,
    formatTime,
    renderMessageHtml,
    formatHash,
    timeAgo,
    roomTrackKey,
} from "../../js/relay/relayChatPageFormat.js";
import { NAME_COLORS, colorForHash, memberInitial } from "../../js/relay/relayNameColors.js";
import { relayNickCompletionStep } from "../../js/relay/relayNickCompletion.js";
import {
    isIgnoredRelayMessage,
    loadRelayPrefs as loadRelayPrefsFromStore,
    relayPrefsEqualIgnored,
    saveRelayPrefs,
} from "../../js/relay/relayPrefsStore.js";
import { normalizeHighlightWordInput, relayTextMatchesWords } from "../../js/relay/relayHighlights.js";
import { messageKey, isBadKeyErrorText } from "./relayMessageText.js";
import { _draftIdentityKey, isOwnRelayMessage, canDmMessageAuthor } from "./relayIdentity.js";
import { encodeRoom, composerByteLength } from "./relayComposer.js";
import { RELAY_NEAR_BOTTOM_PX } from "./relayScrollLimits.js";
import { loadRelayLayout, saveRelayLayout } from "../../js/relayLayoutStore.js";
import { applyRelayShareLink, buildRelayShareMessage, parseRelayUri } from "../../js/relayLinkUtils.js";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";
import {
    ANNOUNCE_SLIDER_POS_MAX,
    announceMinutesToSliderPos,
    announceSliderPosToMinutes,
    formatAnnounceIntervalMinutes,
    parseAnnounceIntervalMinutes,
} from "../../js/announceIntervalSliderMap.js";
import { getCurrentInstance, nextTick } from "vue";
import {
    invokeRelayChatExposedMethod,
    relayChatExposedProxy as exposedSetupState,
    relayChatInternal,
} from "./relayChatExposedBridge.js";

export function useRelayRoomChrome(options = {}) {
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
    function connectHub(...args) {
        return invokeRelayChatExposedMethod("connectHub", args);
    }
    function copyHash(...args) {
        return invokeRelayChatExposedMethod("copyHash", args);
    }
    function disconnectHub(...args) {
        return invokeRelayChatExposedMethod("disconnectHub", args);
    }
    function displayName(...args) {
        return invokeRelayChatExposedMethod("displayName", args);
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
    function leaveRoom(...args) {
        return invokeRelayChatExposedMethod("leaveRoom", args);
    }
    function openAddHub(...args) {
        return invokeRelayChatExposedMethod("openAddHub", args);
    }
    function openSettings(...args) {
        return invokeRelayChatExposedMethod("openSettings", args);
    }
    function refreshMembers(...args) {
        return invokeRelayChatExposedMethod("refreshMembers", args);
    }
    function removeHub(...args) {
        return invokeRelayChatExposedMethod("removeHub", args);
    }
    function scrollToBottom(...args) {
        return invokeRelayChatExposedMethod("scrollToBottom", args);
    }
    function selectRoom(...args) {
        return invokeRelayChatExposedMethod("selectRoom", args);
    }
    function shareHubLink(...args) {
        return invokeRelayChatExposedMethod("shareHubLink", args);
    }

    function _invalidateMessageTimelineCache() {
        messageTimelineCache.value = null;
        messageTimelineCacheSignature.value = "";
    }
    function _rebuildMessageTimelineCache() {
        messageTimelineCache.value = buildRelayMessageTimeline(messages.value, {
            hideJoinPart: hideJoinPart.value,
            unreadBeforeSeq: unreadDividerSeq.value,
        });
        messageTimelineCacheSignature.value = relayMessageTimelineSignature(messages.value);
    }
    function _prependMessageTimelineCache(prependedMessages) {
        if (!prependedMessages?.length) {
            return;
        }
        if (messageTimelineCache.value !== null) {
            messageTimelineCache.value = prependRelayMessageTimeline(messageTimelineCache.value, prependedMessages, {
                hideJoinPart: hideJoinPart.value,
                unreadBeforeSeq: unreadDividerSeq.value,
            });
            messageTimelineCacheSignature.value = relayMessageTimelineSignature(messages.value);
        } else {
            (exposedSetupState?._rebuildMessageTimelineCache ?? _rebuildMessageTimelineCache)();
        }
    }
    function _onMessagesScrollState(distanceToBottom) {
        const near = distanceToBottom <= RELAY_NEAR_BOTTOM_PX;
        relayAtBottom.value = near;
        if (near) {
            newMessagesBelow.value = 0;
        }
    }
    function _draftIdentityKey() {
        const hash = useConfigStore().config?.identity_hash || "";
        return typeof hash === "string" && hash ? hash : "_";
    }
    function _relayDraftKey(hubHash, room) {
        return `${hubHash || ""}/${room || ""}`;
    }
    // Identity captured at load/switch time wins over live config so a
    // deferred save cannot write one identity's state into another's
    // localStorage bucket.
    function _scopedIdentityKey() {
        return lastDraftIdentityKey.value || (exposedSetupState?._draftIdentityKey ?? _draftIdentityKey)();
    }
    function saveCurrentRoomDraft() {
        if (!selectedHubHash.value || !selectedRoom.value) {
            return;
        }
        saveDraft(
            (exposedSetupState?._relayDraftKey ?? _relayDraftKey)(selectedHubHash.value, selectedRoom.value),
            (exposedSetupState?._scopedIdentityKey ?? _scopedIdentityKey)()
        );
    }
    function loadRelayPrefs() {
        const key = (exposedSetupState?._scopedIdentityKey ?? _scopedIdentityKey)();
        // Lock the resolved bucket into the identity scope so deferred
        // writes keep landing in the bucket these prefs were read from.
        identityScope?.beginIdentity?.(key);
        relayPrefsLoadedKey.value = key;
        const prefs = loadRelayPrefsFromStore(key);
        ignoredPeers.value = prefs.ignored;
        highlightWords.value = prefs.highlightWords;
        hideJoinPart.value = prefs.hideJoinPart === true;
        showDuplicateCount.value = prefs.showDuplicateCount !== false;
    }
    function persistRelayPrefs() {
        saveRelayPrefs((exposedSetupState?._scopedIdentityKey ?? _scopedIdentityKey)(), {
            ignored: ignoredPeers.value,
            highlightWords: highlightWords.value,
            hideJoinPart: hideJoinPart.value,
            showDuplicateCount: showDuplicateCount.value,
        });
    }
    function isHiddenPresenceMessage(msg) {
        return hideJoinPart.value && isRelayPeerJoinPartMessage(msg);
    }
    function setHideJoinPart(value) {
        hideJoinPart.value = value === true;
        (exposedSetupState?.persistRelayPrefs ?? persistRelayPrefs)();
        (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
    }
    function showDupCount(msg) {
        return showDuplicateCount.value === true && Number(msg?.dup_count) > 1;
    }
    function setShowDuplicateCount(value) {
        showDuplicateCount.value = value !== false;
        (exposedSetupState?.persistRelayPrefs ?? persistRelayPrefs)();
    }
    function isOwnRelayMessage(msg) {
        const own = useConfigStore().config?.identity_hash;
        return Boolean(own && typeof msg?.src === "string" && msg.src.toLowerCase() === String(own).toLowerCase());
    }
    function isIgnoredMsg(msg) {
        return isIgnoredRelayMessage(msg, ignoredPeers.value, useConfigStore().config?.identity_hash || "");
    }
    function isIgnoredAuthor(msg) {
        if (!msg) {
            return false;
        }
        return ignoredPeers.value.some((entry) => relayPrefsEqualIgnored(entry, msg));
    }
    function canIgnoreMessageAuthor(msg) {
        if (!msg || (msg.kind !== "msg" && msg.kind !== "action")) {
            return false;
        }
        if ((exposedSetupState?.isOwnRelayMessage ?? isOwnRelayMessage)(msg)) {
            return false;
        }
        return Boolean(
            (typeof msg.src === "string" && msg.src.trim()) || (exposedSetupState?.displayName ?? displayName)(msg)
        );
    }
    function purgeIgnoredMessages() {
        const kept = messages.value.filter((m) => !(exposedSetupState?.isIgnoredMsg ?? isIgnoredMsg)(m));
        if (kept.length !== messages.value.length) {
            messages.value = kept;
            (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
        }
    }
    async function toggleIgnoreFromMenu() {
        const msg = messageMenu.value.msg;
        (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
        if (!(exposedSetupState?.canIgnoreMessageAuthor ?? canIgnoreMessageAuthor)(msg)) {
            return;
        }
        const name = (exposedSetupState?.displayName ?? displayName)(msg);
        if ((exposedSetupState?.isIgnoredAuthor ?? isIgnoredAuthor)(msg)) {
            await (exposedSetupState?.removeIgnoredPeerForMessage ?? removeIgnoredPeerForMessage)(msg);
            return;
        }
        const entry = {
            hash: typeof msg.src === "string" ? msg.src.trim().toLowerCase() : "",
            name: typeof msg.nick === "string" && msg.nick.trim() ? msg.nick.trim() : name,
        };
        const dupe = ignoredPeers.value.some(
            (p) =>
                (entry.hash && p.hash === entry.hash) ||
                (entry.name && p.name.toLowerCase() === entry.name.toLowerCase())
        );
        if (!dupe) {
            ignoredPeers.value = [...ignoredPeers.value, entry];
            (exposedSetupState?.persistRelayPrefs ?? persistRelayPrefs)();
        }
        (exposedSetupState?.purgeIgnoredMessages ?? purgeIgnoredMessages)();
        ToastUtils.info(t("relay_chat.ignore_added", { name }));
    }
    async function removeIgnoredPeerForMessage(msg) {
        const name = (exposedSetupState?.displayName ?? displayName)(msg);
        ignoredPeers.value = ignoredPeers.value.filter((p) => !relayPrefsEqualIgnored(p, msg));
        (exposedSetupState?.persistRelayPrefs ?? persistRelayPrefs)();
        ToastUtils.info(t("relay_chat.ignore_removed", { name }));
        await (exposedSetupState?.softResyncOpenRoom ?? softResyncOpenRoom)();
    }
    async function removeIgnoredPeer(peer) {
        ignoredPeers.value = ignoredPeers.value.filter((p) => p !== peer);
        (exposedSetupState?.persistRelayPrefs ?? persistRelayPrefs)();
        await (exposedSetupState?.softResyncOpenRoom ?? softResyncOpenRoom)();
    }
    function openChatPrefs() {
        highlightWordDraft.value = "";
        showChatPrefs.value = true;
    }
    function addHighlightWord() {
        const word = normalizeHighlightWordInput(highlightWordDraft.value);
        if (!word) {
            return;
        }
        const exists = highlightWords.value.some((w) => w.toLowerCase() === word.toLowerCase());
        if (!exists) {
            highlightWords.value = [...highlightWords.value, word];
            (exposedSetupState?.persistRelayPrefs ?? persistRelayPrefs)();
            (exposedSetupState?.refreshHighlightFlags ?? refreshHighlightFlags)();
        }
        highlightWordDraft.value = "";
    }
    function removeHighlightWord(word) {
        highlightWords.value = highlightWords.value.filter((w) => w !== word);
        (exposedSetupState?.persistRelayPrefs ?? persistRelayPrefs)();
        (exposedSetupState?.refreshHighlightFlags ?? refreshHighlightFlags)();
    }
    function matchesHighlightWords(text) {
        return relayTextMatchesWords(text, highlightWords.value);
    }
    function applyLocalHighlightFlags(msgs) {
        if (!highlightWords.value.length || !Array.isArray(msgs)) {
            return;
        }
        for (const msg of msgs) {
            if (!msg || (msg.kind !== "msg" && msg.kind !== "action") || msg.mention) {
                continue;
            }
            if (
                (exposedSetupState?.isOwnRelayMessage ?? isOwnRelayMessage)(msg) ||
                (exposedSetupState?.isIgnoredMsg ?? isIgnoredMsg)(msg)
            ) {
                continue;
            }
            if ((exposedSetupState?.matchesHighlightWords ?? matchesHighlightWords)(msg.text)) {
                msg.mention = true;
                // Track locally set flags so removing a word can undo them
                // without touching server-side mention flags.
                msg.localMention = true;
            }
        }
    }
    function clearLocalHighlightFlags(msgs) {
        if (!Array.isArray(msgs)) {
            return;
        }
        for (const msg of msgs) {
            if (msg?.localMention) {
                msg.mention = false;
                delete msg.localMention;
            }
        }
    }
    function refreshHighlightFlags() {
        (exposedSetupState?.clearLocalHighlightFlags ?? clearLocalHighlightFlags)(messages.value);
        (exposedSetupState?.applyLocalHighlightFlags ?? applyLocalHighlightFlags)(messages.value);
    }
    function shouldBumpRoomMention(msg) {
        if (!msg || (msg.kind !== "msg" && msg.kind !== "action") || msg.mention) {
            return false;
        }
        if (
            (exposedSetupState?.isOwnRelayMessage ?? isOwnRelayMessage)(msg) ||
            (exposedSetupState?.isIgnoredMsg ?? isIgnoredMsg)(msg)
        ) {
            return false;
        }
        return (exposedSetupState?.matchesHighlightWords ?? matchesHighlightWords)(msg.text);
    }
    function flagLocalRoomMention(hubHash, room) {
        if (!hubHash || !room) {
            return;
        }
        let rooms = localMentionRooms.value.get(hubHash);
        if (!rooms) {
            rooms = new Set();
            localMentionRooms.value.set(hubHash, rooms);
        }
        rooms.add(room);
        (exposedSetupState?.applyLocalMentionRooms ?? applyLocalMentionRooms)();
    }
    function applyLocalMentionRooms() {
        // Custom highlight words are client-side, so the server never sets
        // mention_rooms for them. Reapply our local flags after every hub
        // refresh or the next fetchHubs response would silently drop them.
        for (const [hubHash, rooms] of localMentionRooms.value) {
            const hub = hubs.value.find((h) => h.hub_hash === hubHash);
            if (!hub) {
                continue;
            }
            if (!Array.isArray(hub.mention_rooms)) {
                hub.mention_rooms = [];
            }
            for (const room of rooms) {
                if (!hub.mention_rooms.includes(room)) {
                    hub.mention_rooms = [...hub.mention_rooms, room];
                }
            }
        }
        (exposedSetupState?.updateUnreadBadge ?? updateUnreadBadge)();
    }
    function clearLocalRoomMentionFlag(hubHash, room) {
        const rooms = localMentionRooms.value.get(hubHash);
        if (rooms) {
            rooms.delete(room);
            if (rooms.size === 0) {
                localMentionRooms.value.delete(hubHash);
            }
        }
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
    function hostedHubUptimeSeconds(hub) {
        void hostUptimeTick.value;
        if (!hub?.running) {
            return 0;
        }
        const base = Number(hub.uptime_seconds);
        if (!Number.isFinite(base) || base < 0) {
            return 0;
        }
        if (!hostUptimeAnchorMs.value) {
            return Math.floor(base);
        }
        return Math.floor(base + (Date.now() - hostUptimeAnchorMs.value) / 1000);
    }
    function formatUptime(seconds) {
        if (seconds == null || seconds < 0) {
            return "-";
        }
        let s = Math.floor(seconds);
        if (s < 60) {
            return `${s}s`;
        }
        if (s < 3600) {
            return `${Math.floor(s / 60)}m`;
        }
        if (s < 86400) {
            return `${Math.floor(s / 3600)}h`;
        }
        if (s < 30 * 86400) {
            return `${Math.floor(s / 86400)}d`;
        }
        const yearSec = 365 * 86400;
        const monthSec = 30 * 86400;
        const years = Math.floor(s / yearSec);
        s -= years * yearSec;
        const months = Math.floor(s / monthSec);
        s -= months * monthSec;
        const days = Math.floor(s / 86400);
        const parts = [];
        if (years) {
            parts.push(`${years}y`);
        }
        if (months) {
            parts.push(`${months}mo`);
        }
        if (days) {
            parts.push(`${days}d`);
        }
        return parts.length ? parts.join(" ") : "0d";
    }
    function onCreateAnnounceIntervalSlider(event) {
        const minutes = announceSliderPosToMinutes(event?.target?.value);
        createHubForm.value.announce_interval_seconds = minutes * 60;
        createAnnounceIntervalDraft.value = null;
    }
    function onCreateAnnounceIntervalFocus() {
        createAnnounceIntervalDraft.value = formatAnnounceIntervalMinutes(createAnnounceIntervalMinutes.value);
    }
    function onCreateAnnounceIntervalInput(event) {
        const raw = String(event?.target?.value ?? "");
        createAnnounceIntervalDraft.value = raw;
        if (raw.trim() === "") {
            return;
        }
        const minutes = parseAnnounceIntervalMinutes(raw);
        if (minutes != null) {
            createHubForm.value.announce_interval_seconds = clampAnnounceIntervalMinutes(minutes) * 60;
        }
    }
    function onCreateAnnounceIntervalBlur() {
        const parsed = parseAnnounceIntervalMinutes(createAnnounceIntervalDraft.value);
        const minutes = clampAnnounceIntervalMinutes(parsed ?? createAnnounceIntervalMinutes.value);
        createHubForm.value.announce_interval_seconds = minutes * 60;
        createAnnounceIntervalDraft.value = null;
    }
    function onHostAnnounceIntervalSlider(event) {
        const minutes = announceSliderPosToMinutes(event?.target?.value);
        hostHubSettingsForm.value.announce_interval_seconds = minutes * 60;
        hostAnnounceIntervalDraft.value = null;
    }
    function onHostAnnounceIntervalFocus() {
        hostAnnounceIntervalDraft.value = formatAnnounceIntervalMinutes(hostAnnounceIntervalMinutes.value);
    }
    function onHostAnnounceIntervalInput(event) {
        const raw = String(event?.target?.value ?? "");
        hostAnnounceIntervalDraft.value = raw;
        if (raw.trim() === "") {
            return;
        }
        const minutes = parseAnnounceIntervalMinutes(raw);
        if (minutes != null) {
            hostHubSettingsForm.value.announce_interval_seconds = clampAnnounceIntervalMinutes(minutes) * 60;
        }
    }
    function onHostAnnounceIntervalBlur() {
        const parsed = parseAnnounceIntervalMinutes(hostAnnounceIntervalDraft.value);
        const minutes = clampAnnounceIntervalMinutes(parsed ?? hostAnnounceIntervalMinutes.value);
        hostHubSettingsForm.value.announce_interval_seconds = minutes * 60;
        hostAnnounceIntervalDraft.value = null;
    }
    function openHostHubSettings(hub) {
        hostHubSettingsId.value = hub.id;
        hostHubSettingsForm.value = {
            name: hub.name || "",
            announce: hub.announce !== false,
            announce_interval_seconds: resolveAnnounceIntervalSeconds(hub.announce_interval_seconds),
            rate_limit_msgs_per_minute: clampHostRateLimit(hub.rate_limit_msgs_per_minute),
        };
        hostAnnounceIntervalDraft.value = null;
        showHostHubSettings.value = true;
    }
    async function saveHostHubSettings() {
        if (!hostHubSettingsId.value) {
            return;
        }
        try {
            await window.api.patch(apiPath(`/rrc/servers/${hostHubSettingsId.value}`), {
                name: hostHubSettingsForm.value.name.trim() || undefined,
                announce: hostHubSettingsForm.value.announce,
                announce_interval_seconds: hostHubSettingsForm.value.announce_interval_seconds,
                rate_limit_msgs_per_minute: clampHostRateLimit(hostHubSettingsForm.value.rate_limit_msgs_per_minute),
            });
            showHostHubSettings.value = false;
            ToastUtils.success(t("relay_chat.settings_saved"));
            await (exposedSetupState?.fetchServers ?? fetchServers)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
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
    function openSidebarContextMenu(event, { hub = null, room = null }) {
        if (!shouldOpenCustomContextMenu(event)) {
            return;
        }
        if (event && typeof event.preventDefault === "function") {
            event.preventDefault();
        }
        sidebarMenu.value = {
            show: true,
            x: event.clientX,
            y: event.clientY,
            hub,
            room,
        };
        (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
    }
    function closeSidebarMenu() {
        sidebarMenu.value.show = false;
    }
    function openMessageContextMenu(event, msg) {
        if (!msg || msg.kind === "system" || msg.kind === "notice" || msg.kind === "error") {
            return;
        }
        if (event && !shouldOpenCustomContextMenu(event)) {
            return;
        }
        if (event && typeof event.preventDefault === "function") {
            event.preventDefault();
        }
        messageMenu.value = {
            show: true,
            x: event.clientX,
            y: event.clientY,
            msg,
        };
        (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
    }
    function closeMessageMenu() {
        messageMenu.value.show = false;
    }
    function openAddHubFromMenu() {
        (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
        (exposedSetupState?.openAddHub ?? openAddHub)();
    }
    function focusJoinRoomFromMenu() {
        const hub = sidebarMenu.value.hub;
        (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
        if (!hub) {
            return;
        }
        (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(hub.hub_hash);
        expandedHubs.value[hub.hub_hash] = true;
        nextTick(() => {
            getCurrentInstance()?.proxy?.$el?.querySelector?.(`input[data-rrc-join-name="${hub.hub_hash}"]`)?.focus();
        });
    }
    function connectHubFromMenu() {
        const hub = sidebarMenu.value.hub;
        (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
        if (hub) {
            (exposedSetupState?.connectHub ?? connectHub)(hub);
        }
    }
    function disconnectHubFromMenu() {
        const hub = sidebarMenu.value.hub;
        (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
        if (hub) {
            (exposedSetupState?.disconnectHub ?? disconnectHub)(hub);
        }
    }
    function openSettingsFromMenu() {
        const hub = sidebarMenu.value.hub;
        (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
        if (hub) {
            (exposedSetupState?.openSettings ?? openSettings)(hub);
        }
    }
    function copyHubAddressFromMenu() {
        const hub = sidebarMenu.value.hub;
        (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
        if (hub?.hub_hash) {
            (exposedSetupState?.copyHash ?? copyHash)(hub.hub_hash);
        }
    }
    function shareHubFromMenu() {
        const hub = sidebarMenu.value.hub;
        const room = sidebarMenu.value.room;
        (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
        if (!hub) {
            return;
        }
        (exposedSetupState?.shareHubLink ?? shareHubLink)({
            hub_hash: hub.hub_hash,
            name: (exposedSetupState?.hubDisplayName ?? hubDisplayName)(hub),
            room: room || "",
            aspect: hub.dest_name || "",
        });
    }
    async function leaveRoomFromMenu() {
        const hub = sidebarMenu.value.hub;
        const room = sidebarMenu.value.room;
        (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
        if (!hub || !room) {
            return;
        }
        if (selectedHubHash.value === hub.hub_hash && selectedRoom.value === room) {
            await (exposedSetupState?.leaveRoom ?? leaveRoom)();
            return;
        }
        const confirmed = await DialogUtils.confirmCustom(t("relay_chat.leave_room_confirm"));
        if (!confirmed) {
            return;
        }
        removedRoomKeys.value[(exposedSetupState?.roomTrackKey ?? roomTrackKey)(hub.hub_hash, room)] = true;
        try {
            await window.api.delete(
                apiPath(`/rrc/hubs/${hub.hub_hash}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(room)}`)
            );
            ToastUtils.success(t("relay_chat.left_room"));
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        } catch (e) {
            delete removedRoomKeys.value[(exposedSetupState?.roomTrackKey ?? roomTrackKey)(hub.hub_hash, room)];
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    function removeHubFromMenu() {
        const hub = sidebarMenu.value.hub;
        (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
        if (hub) {
            (exposedSetupState?.removeHub ?? removeHub)(hub);
        }
    }

    return {
        _invalidateMessageTimelineCache,
        _rebuildMessageTimelineCache,
        _prependMessageTimelineCache,
        _onMessagesScrollState,
        _draftIdentityKey,
        _relayDraftKey,
        _scopedIdentityKey,
        saveCurrentRoomDraft,
        loadRelayPrefs,
        persistRelayPrefs,
        isHiddenPresenceMessage,
        setHideJoinPart,
        showDupCount,
        setShowDuplicateCount,
        isOwnRelayMessage,
        isIgnoredMsg,
        isIgnoredAuthor,
        canIgnoreMessageAuthor,
        purgeIgnoredMessages,
        openChatPrefs,
        addHighlightWord,
        removeHighlightWord,
        matchesHighlightWords,
        applyLocalHighlightFlags,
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
        openMessageContextMenu,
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
    };
}
