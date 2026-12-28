// SPDX-License-Identifier: 0BSD

import { apiPath } from "../../js/constants";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import { _relayDraftKey } from "../../js/relay/relayChatPageFormat.js";
import { encodeRoom } from "./relayComposer.js";
import { invokeRelayChatExposedMethod, relayChatExposedProxy as exposedSetupState } from "./relayChatExposedBridge.js";

export function useRelayRoomSessionJoin(options = {}) {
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
    function fetchHubs(...args) {
        return invokeRelayChatExposedMethod("fetchHubs", args);
    }
    function restoreViewAfterRoomClose(...args) {
        return invokeRelayChatExposedMethod("restoreViewAfterRoomClose", args);
    }
    function roomTrackKey(...args) {
        return invokeRelayChatExposedMethod("roomTrackKey", args);
    }

    function joinRoomForm(hub) {
        const hubHash = hub?.hub_hash || "";
        if (!joinRoomForms.value[hubHash]) {
            joinRoomForms.value[hubHash] = { name: "", key: "" };
        }
        return joinRoomForms.value[hubHash];
    }
    async function joinRoom(hub) {
        const form = (exposedSetupState?.joinRoomForm ?? joinRoomForm)(hub);
        const room = (form.name || "").trim();
        if (!room) {
            ToastUtils.warning(t("relay_chat.room_required"));
            return;
        }
        const key = (form.key || "").trim() || null;
        const joined = await (exposedSetupState?.joinRoomByName ?? joinRoomByName)(hub, room, { key });
        if (joined) {
            joinRoomForms.value[hub.hub_hash] = { name: "", key: "" };
        }
    }
    async function joinAvailableRoom(hub, room) {
        const roomName = String(room || "").trim();
        if (!hub || !roomName) {
            return;
        }
        const stored = Array.isArray(hub.stored_key_rooms) && hub.stored_key_rooms.includes(roomName);
        const keyed = Array.isArray(hub.available_keyed_rooms) && hub.available_keyed_rooms.includes(roomName);
        if (stored || !keyed) {
            await (exposedSetupState?.joinRoomByName ?? joinRoomByName)(hub, roomName);
            return;
        }
        const entered = await DialogUtils.prompt(t("relay_chat.room_key_prompt", { room: roomName }), "", {
            inputType: "password",
        });
        if (entered == null) {
            return;
        }
        const key = String(entered).trim();
        if (!key) {
            ToastUtils.warning(t("relay_chat.host_room_key_required"));
            return;
        }
        await (exposedSetupState?.joinRoomByName ?? joinRoomByName)(hub, roomName, { key });
    }
    function isBadKeyErrorText(text) {
        if (typeof text !== "string") {
            return false;
        }
        const lowered = text.trim().toLowerCase();
        // Match backend: require "bad key" so mode hints like "enable +k" do not wipe storage.
        return lowered.includes("bad key (+k)") || lowered.includes("bad key");
    }
    async function promptForRoomKey(room) {
        const entered = await DialogUtils.prompt(t("relay_chat.room_key_prompt", { room: room || "" }), "", {
            inputType: "password",
        });
        if (entered == null) {
            return null;
        }
        const key = String(entered).trim();
        return key || null;
    }
    async function handleBadKeyError(hubHash, room, messageText) {
        const roomName = (room || "").trim().toLowerCase();
        if (!hubHash || !roomName) {
            ToastUtils.error(messageText || t("relay_chat.bad_key"));
            return;
        }
        const flightKey = `${hubHash}:${roomName}`;
        if (badKeyPromptInFlight.value === flightKey) {
            return;
        }
        badKeyPromptInFlight.value = flightKey;
        try {
            ToastUtils.warning(t("relay_chat.bad_key"));
            const hub = hubs.value.find((h) => h.hub_hash === hubHash);
            if (!hub) {
                return;
            }
            try {
                await window.api.delete(
                    apiPath(`/rrc/hubs/${hubHash}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(roomName)}/key`)
                );
            } catch {
                // Stored key may already be gone after the hub ERROR path.
            }
            const key = await (exposedSetupState?.promptForRoomKey ?? promptForRoomKey)(roomName);
            if (!key) {
                return;
            }
            await (exposedSetupState?.joinRoomByName ?? joinRoomByName)(hub, roomName, { key, prompted: true });
        } finally {
            if (badKeyPromptInFlight.value === flightKey) {
                badKeyPromptInFlight.value = null;
            }
        }
    }
    async function joinRoomByName(hub, room, { key = null, prompted = false } = {}) {
        try {
            const payload = { room, remember: true };
            if (key) {
                payload.key = key;
            }
            await window.api.post(apiPath(`/rrc/hubs/${hub.hub_hash}/rooms`), payload);
            if (hub.connected || hub.status === 2) {
                ToastUtils.info(t("relay_chat.join_requested"));
            } else {
                ToastUtils.success(t("relay_chat.joined_room"));
            }
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
            return true;
        } catch (e) {
            const message = e.response?.data?.message || t("relay_chat.action_failed");
            if (!prompted && (exposedSetupState?.isBadKeyErrorText ?? isBadKeyErrorText)(message)) {
                await (exposedSetupState?.handleBadKeyError ?? handleBadKeyError)(hub.hub_hash, room, message);
                return false;
            }
            ToastUtils.error(message);
            return false;
        }
    }
    async function leaveRoom() {
        if (!selectedHub.value || !selectedRoom.value) {
            return;
        }
        const confirmed = await DialogUtils.confirmCustom(t("relay_chat.leave_room_confirm"));
        if (!confirmed) {
            return;
        }
        const room = selectedRoom.value;
        const draftHub = selectedHubHash.value;
        removedRoomKeys.value[(exposedSetupState?.roomTrackKey ?? roomTrackKey)(draftHub, room)] = true;
        try {
            await window.api.delete(
                apiPath(
                    `/rrc/hubs/${selectedHubHash.value}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(room)}`
                )
            );
            // A left room is gone for good, so its draft goes with it.
            composer.value = "";
            saveDraft((exposedSetupState?._relayDraftKey ?? _relayDraftKey)(draftHub, room));
            selectedRoom.value = null;
            (exposedSetupState?.restoreViewAfterRoomClose ?? restoreViewAfterRoomClose)();
            messages.value = [];
            (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
            members.value = [];
            ToastUtils.success(t("relay_chat.left_room"));
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        } catch (e) {
            delete removedRoomKeys.value[(exposedSetupState?.roomTrackKey ?? roomTrackKey)(draftHub, room)];
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    async function clearMessages() {
        if (!selectedHub.value || !selectedRoom.value) {
            return;
        }
        const confirmed = await DialogUtils.confirm(t("relay_chat.clear_messages_confirm"));
        if (!confirmed) {
            return;
        }
        try {
            await window.api.delete(
                apiPath(
                    `/rrc/hubs/${selectedHubHash.value}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(selectedRoom.value)}/messages`
                )
            );
            messages.value = [];
            (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
            ToastUtils.success(t("relay_chat.messages_cleared"));
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }

    return {
        joinRoomForm,
        joinRoom,
        joinAvailableRoom,
        isBadKeyErrorText,
        promptForRoomKey,
        handleBadKeyError,
        joinRoomByName,
        leaveRoom,
        clearMessages,
    };
}
