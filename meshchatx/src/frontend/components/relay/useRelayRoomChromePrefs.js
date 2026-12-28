// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";
import ToastUtils from "../../js/ToastUtils";
import {
    buildRelayMessageTimeline,
    isRelayPeerJoinPartMessage,
    prependRelayMessageTimeline,
    relayMessageTimelineSignature,
} from "../../js/relayMessageTimeline.js";
import {
    isIgnoredRelayMessage,
    loadRelayPrefs as loadRelayPrefsFromStore,
    relayPrefsEqualIgnored,
    saveRelayPrefs,
} from "../../js/relay/relayPrefsStore.js";
import { RELAY_NEAR_BOTTOM_PX } from "./relayScrollLimits.js";
import { invokeRelayChatExposedMethod, relayChatExposedProxy as exposedSetupState } from "./relayChatExposedBridge.js";

export function useRelayRoomChromePrefs(options = {}) {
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
    function displayName(...args) {
        return invokeRelayChatExposedMethod("displayName", args);
    }
    function softResyncOpenRoom(...args) {
        return invokeRelayChatExposedMethod("softResyncOpenRoom", args);
    }
    function closeMessageMenu(...args) {
        return invokeRelayChatExposedMethod("closeMessageMenu", args);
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
        toggleIgnoreFromMenu,
        removeIgnoredPeerForMessage,
        removeIgnoredPeer,
    };
}
