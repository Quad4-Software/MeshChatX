// SPDX-License-Identifier: 0BSD

import ToastUtils from "../../js/ToastUtils";
import { invokeRelayChatExposedMethod, relayChatExposedProxy as exposedSetupState } from "./relayChatExposedBridge.js";

export function useRelayRoomSessionEvents(options = {}) {
    const {
        props,
        t,
        instance,
        resolveRoute,
        resolveRouter,
        messages,
        messageList,
        messageListVirtual,
        composerInput,
        composerOverlay,
        composerOverlayHeight,
        composerByteLimit,
        hubs,
        hubsLoaded,
        selectedHub,
        selectedHubHash,
        selectedRoom,
        members,
        composer,
        replyTarget,
        sending,
        nickCycle,
        relayAtBottom,
        newMessagesBelow,
        joinRoomForms,
        removedHubHashes,
        removedRoomKeys,
        badKeyPromptInFlight,
        useVirtualMessageList,
        pushLiveMessage,
        deliveryFailToasted,
        highlightWords,
        expandedHubs,
        view,
        serverHubs,
        roomForms,
        discovered,
        discoverySearch,
        discoverySearchTimer,
        discoveryLoading,
        showAddHub,
        addHubAdvancedOpen,
        addHubForm,
        showSettings,
        settingsHubHash,
        settingsForm,
        settingsHub,
        showIconPicker,
        applyingOptionsToAllHubs,
        hostModeration,
        hostUptimeAnchorMs,
        hostUptimeTick,
        createHubForm,
        showCreateHub,
        createAnnounceIntervalDraft,
        saveDraft,
        loadDraft,
    } = options;
    function _invalidateMessageTimelineCache(...args) {
        return invokeRelayChatExposedMethod("_invalidateMessageTimelineCache", args);
    }
    function _maybeAutoTranslateRelay(...args) {
        return invokeRelayChatExposedMethod("_maybeAutoTranslateRelay", args);
    }
    function applyLocalHighlightFlags(...args) {
        return invokeRelayChatExposedMethod("applyLocalHighlightFlags", args);
    }
    function fetchHubs(...args) {
        return invokeRelayChatExposedMethod("fetchHubs", args);
    }
    function flagLocalRoomMention(...args) {
        return invokeRelayChatExposedMethod("flagLocalRoomMention", args);
    }
    function isIgnoredMsg(...args) {
        return invokeRelayChatExposedMethod("isIgnoredMsg", args);
    }
    function scheduleHubRefresh(...args) {
        return invokeRelayChatExposedMethod("scheduleHubRefresh", args);
    }
    function scheduleRoomReadMark(...args) {
        return invokeRelayChatExposedMethod("scheduleRoomReadMark", args);
    }
    function shouldBumpRoomMention(...args) {
        return invokeRelayChatExposedMethod("shouldBumpRoomMention", args);
    }
    function refreshMembers(...args) {
        return invokeRelayChatExposedMethod("refreshMembers", args);
    }
    function scrollToBottom(...args) {
        return invokeRelayChatExposedMethod("scrollToBottom", args);
    }
    function isBadKeyErrorText(...args) {
        return invokeRelayChatExposedMethod("isBadKeyErrorText", args);
    }
    function handleBadKeyError(...args) {
        return invokeRelayChatExposedMethod("handleBadKeyError", args);
    }
    function fetchServers(...args) {
        return invokeRelayChatExposedMethod("fetchServers", args);
    }
    function upsertDiscovered(...args) {
        return invokeRelayChatExposedMethod("upsertDiscovered", args);
    }

    function onRrcChange() {
        (exposedSetupState?.fetchHubs ?? fetchHubs)();
    }
    function onRrcMessage(json) {
        if (
            json.message &&
            json.message.kind === "error" &&
            (exposedSetupState?.isBadKeyErrorText ?? isBadKeyErrorText)(json.message.text)
        ) {
            (exposedSetupState?.handleBadKeyError ?? handleBadKeyError)(
                json.hub_hash,
                json.room || json.message.room,
                json.message.text
            );
        }
        if (json.message && json.message.delivery === "failed") {
            // One toast per message: re-pushes of the same seq must not
            // stack notifications on top of the in-line hint.
            // Key on the envelope id so a retried message that fails
            // again still warns. seq stays constant across retries.
            const key = `df-${json.hub_hash}-${json.room}-${json.message.mid || json.message.seq}`;
            if (!deliveryFailToasted.value.has(key)) {
                deliveryFailToasted.value.add(key);
                ToastUtils.warning(t("relay_chat.delivery_failed_toast"));
            }
        }
        if (json.hub_hash === selectedHubHash.value && json.room === selectedRoom.value && json.message) {
            const ignored = (exposedSetupState?.isIgnoredMsg ?? isIgnoredMsg)(json.message);
            if (!ignored && highlightWords.value.length) {
                (exposedSetupState?.applyLocalHighlightFlags ?? applyLocalHighlightFlags)([json.message]);
            }
            if (!ignored && pushLiveMessage(json.message)) {
                (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
                (exposedSetupState?._maybeAutoTranslateRelay ?? _maybeAutoTranslateRelay)(json.message);
                if (relayAtBottom.value) {
                    (exposedSetupState?.scrollToBottom ?? scrollToBottom)();
                } else if (json.message.kind === "msg" || json.message.kind === "action") {
                    newMessagesBelow.value += 1;
                }
            }
            if (json.message.kind === "system" || json.message.kind === "notice") {
                (exposedSetupState?.refreshMembers ?? refreshMembers)();
            }
            // Chat is already open: dismiss unread/mention badge without waiting
            // for a later hub list refresh race. Delivery-state re-pushes
            // carry no new content, so skip the POST for those. Both the
            // read mark and any hub refresh are throttled: a busy room
            // must not turn every inbound message into REST calls.
            if (!json.message.delivery) {
                (exposedSetupState?.scheduleRoomReadMark ?? scheduleRoomReadMark)(json.hub_hash, json.room);
            }
        } else if (
            json.message &&
            (json.message.kind === "msg" || json.message.kind === "action") &&
            !json.message.delivery
        ) {
            // delivery re-pushes carry a delivery field for own messages,
            // they are state updates on an existing entry, never toasts.
            const ignored = (exposedSetupState?.isIgnoredMsg ?? isIgnoredMsg)(json.message);
            const bump = !ignored && (exposedSetupState?.shouldBumpRoomMention ?? shouldBumpRoomMention)(json.message);
            if (!ignored) {
                const onRelayPage =
                    resolveRoute()?.name === "relay-chat" || resolveRoute()?.name === "relay-chat-popout";
                if (!onRelayPage || json.hub_hash !== selectedHubHash.value || json.room !== selectedRoom.value) {
                    ToastUtils.info(t("relay_chat.new_message_toast", { room: json.room || "" }));
                }
            }
            if (bump) {
                (exposedSetupState?.flagLocalRoomMention ?? flagLocalRoomMention)(json.hub_hash, json.room);
            }
            (exposedSetupState?.scheduleHubRefresh ?? scheduleHubRefresh)();
        } else {
            (exposedSetupState?.scheduleHubRefresh ?? scheduleHubRefresh)();
        }
    }
    function onRrcServerChange() {
        (exposedSetupState?.fetchServers ?? fetchServers)();
    }
    function onAnnounceEvent(json) {
        if (json.announce && json.announce.aspect === "rrc.hub") {
            (exposedSetupState?.upsertDiscovered ?? upsertDiscovered)(json.announce);
        }
    }
    function onWebsocketMessage(message) {
        let json;
        try {
            if (
                message &&
                typeof message === "object" &&
                typeof message.type === "string" &&
                message.data === undefined
            ) {
                json = message;
            } else {
                const raw = typeof message === "string" ? message : message?.data;
                json = typeof raw === "string" ? JSON.parse(raw) : message;
            }
        } catch {
            return;
        }
        if (!json || typeof json !== "object" || typeof json.type !== "string") {
            return;
        }
        switch (json.type) {
            case "rrc.change":
                return (exposedSetupState?.onRrcChange ?? onRrcChange)(json);
            case "rrc.message":
                return (exposedSetupState?.onRrcMessage ?? onRrcMessage)(json);
            case "rrc.server.change":
                return (exposedSetupState?.onRrcServerChange ?? onRrcServerChange)(json);
            case "announce":
                return (exposedSetupState?.onAnnounceEvent ?? onAnnounceEvent)(json);
            default:
                break;
        }
    }

    return {
        onRrcChange,
        onRrcMessage,
        onRrcServerChange,
        onAnnounceEvent,
        onWebsocketMessage,
    };
}
