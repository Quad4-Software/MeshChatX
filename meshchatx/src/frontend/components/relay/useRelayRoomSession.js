// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";
import { apiPath } from "../../js/constants";
import * as announcesApi from "../../js/api/announces.js";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import { DEFAULT_RRC_HUB_ICON, normalizeMdiIconName } from "../../js/mdiIconNames.js";
import {
    DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
    clampAnnounceIntervalMinutes,
    clampHostRateLimit,
    formatUptime,
    resolveAnnounceIntervalSeconds,
    secondsToAnnounceMinutes,
} from "../../js/relay/relayChatPageHostLimits.js";
import { _relayDraftKey, orderedRoomsFor, formatHash, roomTrackKey } from "../../js/relay/relayChatPageFormat.js";
import { messageKey, isBadKeyErrorText } from "./relayMessageText.js";
import { isOwnRelayMessage } from "./relayIdentity.js";
import { encodeRoom, composerByteLength } from "./relayComposer.js";
import { relayNickCompletionStep } from "../../js/relay/relayNickCompletion.js";
import { applyRelayShareLink, buildRelayShareMessage } from "../../js/relayLinkUtils.js";
import {
    ANNOUNCE_SLIDER_POS_MAX,
    announceMinutesToSliderPos,
    announceSliderPosToMinutes,
    formatAnnounceIntervalMinutes,
    parseAnnounceIntervalMinutes,
} from "../../js/announceIntervalSliderMap.js";
import { nextTick } from "vue";
import {
    invokeRelayChatExposedMethod,
    relayChatExposedProxy as exposedSetupState,
    relayChatInternal,
} from "./relayChatExposedBridge.js";

export function useRelayRoomSession(options = {}) {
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
    function _setSelectedHub(...args) {
        return invokeRelayChatExposedMethod("_setSelectedHub", args);
    }
    function applyLocalHighlightFlags(...args) {
        return invokeRelayChatExposedMethod("applyLocalHighlightFlags", args);
    }
    function clearLocalRoomMentionFlag(...args) {
        return invokeRelayChatExposedMethod("clearLocalRoomMentionFlag", args);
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
    function restoreViewAfterRoomClose(...args) {
        return invokeRelayChatExposedMethod("restoreViewAfterRoomClose", args);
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
    function updateUnreadBadge(...args) {
        return invokeRelayChatExposedMethod("updateUnreadBadge", args);
    }

    function clearLocalRoomUnread(hubHash, room) {
        (exposedSetupState?.clearLocalRoomMentionFlag ?? clearLocalRoomMentionFlag)(hubHash, room);
        const hub = hubs.value.find((h) => h.hub_hash === hubHash);
        if (!hub) {
            return;
        }
        if (Array.isArray(hub.mention_rooms)) {
            hub.mention_rooms = hub.mention_rooms.filter((r) => r !== room);
        }
        if (Array.isArray(hub.unread_rooms)) {
            hub.unread_rooms = hub.unread_rooms.filter((r) => r !== room);
        }
        if (hub.unread_counts && typeof hub.unread_counts === "object") {
            const next = { ...hub.unread_counts };
            delete next[room];
            hub.unread_counts = next;
        }
        if (typeof hub.total_unread === "number") {
            hub.total_unread = Object.values(hub.unread_counts || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);
        }
        (exposedSetupState?.updateUnreadBadge ?? updateUnreadBadge)();
    }
    async function markRoomRead(hubHash, room, { refreshHubs = false } = {}) {
        if (!hubHash || !room) {
            return;
        }
        (exposedSetupState?.clearLocalRoomUnread ?? clearLocalRoomUnread)(hubHash, room);
        if (!(exposedSetupState?.isRoomGone ?? isRoomGone)(hubHash, room)) {
            try {
                await window.api.post(
                    apiPath(`/rrc/hubs/${hubHash}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(room)}/read`)
                );
            } catch {
                // GET messages already marks active/read on the server. Ignore duplicate failures.
            }
        }
        if (refreshHubs) {
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
            // Keep dismiss sticky if a concurrent hubs fetch still had the old unread.
            (exposedSetupState?.clearLocalRoomUnread ?? clearLocalRoomUnread)(hubHash, room);
        } else {
            (exposedSetupState?.updateUnreadBadge ?? updateUnreadBadge)();
        }
    }
    function getMessagesScrollElement() {
        return messageList.value ?? null;
    }
    // Rooms and hubs are deleted on the server while in-flight websocket
    // events can still reference them. Tombstones recorded at delete time
    // keep those stale callbacks from issuing requests that 404.
    function roomTrackKey(hubHash, room) {
        return `${hubHash}:${String(room || "")
            .trim()
            .toLowerCase()}`;
    }
    function isHubGone(hubHash) {
        if (!hubHash) {
            return true;
        }
        if (removedHubHashes.value[hubHash]) {
            return true;
        }
        return hubsLoaded.value && !hubs.value.some((h) => h.hub_hash === hubHash);
    }
    function isRoomGone(hubHash, room) {
        if ((exposedSetupState?.isHubGone ?? isHubGone)(hubHash)) {
            return true;
        }
        if (removedRoomKeys.value[(exposedSetupState?.roomTrackKey ?? roomTrackKey)(hubHash, room)]) {
            return true;
        }
        const hub = hubs.value.find((h) => h.hub_hash === hubHash);
        if (!hub || !Array.isArray(hub.known_rooms)) {
            return false;
        }
        return !hub.known_rooms.includes(
            String(room || "")
                .trim()
                .toLowerCase()
        );
    }
    async function refreshMembers() {
        const hubHash = selectedHubHash.value;
        const room = selectedRoom.value;
        if (!hubHash || !room || (exposedSetupState?.isRoomGone ?? isRoomGone)(hubHash, room)) {
            return;
        }
        try {
            const response = await window.api.get(
                apiPath(`/rrc/hubs/${hubHash}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(room)}/messages`)
            );
            // The user may have switched rooms while this was in flight,
            // only the still-selected room may write the sidebar roster.
            if (selectedHubHash.value !== hubHash || selectedRoom.value !== room) {
                return;
            }
            members.value = response.data?.members || [];
        } catch {
            // ignore member refresh failures
        }
    }
    function bindComposerOverlayObserver() {
        const el = composerOverlay.value;
        if (!relayChatInternal._composerOverlayObserver) {
            return;
        }
        relayChatInternal._composerOverlayObserver.disconnect();
        if (!el) {
            return;
        }
        relayChatInternal._composerOverlayObserver.observe(el);
        composerOverlayHeight.value = el.offsetHeight || composerOverlayHeight.value;
    }
    function scrollToBottom() {
        relayAtBottom.value = true;
        newMessagesBelow.value = 0;
        nextTick(() => {
            if (useVirtualMessageList.value && messageListVirtual.value) {
                messageListVirtual.value.scrollToBottom();
                return;
            }
            const el = messageList.value;
            if (el) {
                el.scrollTop = el.scrollHeight;
            }
        });
    }
    function composerByteLength(text) {
        return new TextEncoder().encode(text || "").length;
    }
    function adjustComposerHeight() {
        const el = composerInput.value;
        if (!el) {
            return;
        }
        el.style.height = "auto";
        el.style.height = Math.min(el.scrollHeight, 160) + "px";
        const overlay = composerOverlay.value;
        if (overlay) {
            composerOverlayHeight.value = overlay.offsetHeight || composerOverlayHeight.value;
        }
    }
    function onComposerKeydown(event) {
        // Escape clears a pending reply quote before anything else.
        if (event.key === "Escape" && replyTarget.value) {
            replyTarget.value = null;
            event.preventDefault();
            return;
        }
        // Arrow-up on an empty composer recalls the last message the local
        // identity sent in this room, the IRC/Discord "fix a typo" move.
        if (event.key === "ArrowUp" && !composer.value) {
            const ownHash = useConfigStore().config?.identity_hash || "";
            const own = [...messages.value]
                .reverse()
                .find(
                    (m) =>
                        (m.kind === "msg" || m.kind === "action") &&
                        m.src === ownHash &&
                        typeof m.text === "string" &&
                        m.text
                );
            if (own) {
                event.preventDefault();
                composer.value = (own.kind === "action" ? "/me " : "") + own.text;
                nextTick(() => {
                    const el = event.target;
                    if (el && typeof el.setSelectionRange === "function") {
                        const end = el.value.length;
                        el.setSelectionRange(end, end);
                    }
                });
            }
            return;
        }
        if (event.key !== "Tab") {
            if (event.key !== "Shift") {
                nickCycle.value = null;
            }
            return;
        }
        event.preventDefault();
        const el = event.target;
        // The caret indexes the DOM value. Prefer it so a stale v-model
        // sync cannot complete against a different string than the one
        // the caret points into.
        const text = typeof el?.value === "string" ? el.value : composer.value;
        const caret = typeof el?.selectionStart === "number" ? el.selectionStart : text.length;
        const names = members.value.map((m) => m?.name).filter(Boolean);
        const step = relayNickCompletionStep({
            text,
            caret,
            names,
            cycle: nickCycle.value,
            backwards: event.shiftKey,
        });
        if (!step) {
            nickCycle.value = null;
            return;
        }
        composer.value = step.text;
        nickCycle.value = step.cycle;
        nextTick(() => {
            if (el && typeof el.setSelectionRange === "function") {
                el.setSelectionRange(step.caret, step.caret);
            }
        });
    }
    function buildQuotePrefix(reply, replyBytes = 0) {
        if (!reply) {
            return "";
        }
        // Quote each line of the original so multi-line bodies render as
        // one blockquote. Reserve room for the user's own text so the
        // wire payload stays under the hub byte limit.
        const limit = composerByteLimit.value - replyBytes;
        let quoted = String(reply.text || "").trim();
        if (!quoted || limit <= 0) {
            return "";
        }
        const build = (body) =>
            `> ${reply.author}: ${body
                .split("\n")
                .filter((l) => l.trim())
                .join("\n> ")}\n\n`;
        let prefix = build(quoted);
        while (quoted && (exposedSetupState?.composerByteLength ?? composerByteLength)(prefix) > limit) {
            const overflow = (exposedSetupState?.composerByteLength ?? composerByteLength)(prefix) - limit;
            const ellipsisBytes = (exposedSetupState?.composerByteLength ?? composerByteLength)("…");
            quoted =
                (exposedSetupState?.truncateToBytes ?? truncateToBytes)(
                    quoted,
                    Math.max(
                        0,
                        (exposedSetupState?.composerByteLength ?? composerByteLength)(quoted) - overflow - ellipsisBytes
                    )
                ) + "…";
            prefix = build(quoted);
            if (
                (exposedSetupState?.composerByteLength ?? composerByteLength)(prefix) > limit &&
                !quoted.replace("…", "")
            ) {
                return "";
            }
        }
        return (exposedSetupState?.composerByteLength ?? composerByteLength)(prefix) <= limit ? prefix : "";
    }
    function truncateToBytes(text, limit) {
        let out = "";
        for (const ch of text) {
            if ((exposedSetupState?.composerByteLength ?? composerByteLength)(out + ch) > limit) {
                break;
            }
            out += ch;
        }
        return out;
    }
    async function sendMessage() {
        // Guard first: Enter and the send button both call this, and a
        // second press before sending flips true posts a second mid to
        // the hub.
        if (sending.value) {
            return;
        }
        const text = composer.value.trim();
        if (!text || !selectedHub.value || !selectedRoom.value) {
            return;
        }
        const reply = replyTarget.value;
        const isAction = text.startsWith("/me ");
        const wireText = isAction
            ? text.slice(4)
            : (exposedSetupState?.buildQuotePrefix ?? buildQuotePrefix)(
                  reply,
                  (exposedSetupState?.composerByteLength ?? composerByteLength)(text)
              ) + text;
        const payload = isAction ? { text: wireText, action: true } : { text: wireText };
        sending.value = true;
        const sentRoom = selectedRoom.value;
        const sentHub = selectedHubHash.value;
        const sentIdentity = useConfigStore().config?.identity_hash || "";
        // Clear before the await so text typed while the request is in
        // flight is not wiped when it resolves. Restore on failure.
        composer.value = "";
        replyTarget.value = null;
        nickCycle.value = null;
        try {
            await window.api.post(
                apiPath(
                    `/rrc/hubs/${sentHub}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(sentRoom)}/messages`
                ),
                payload
            );
            saveDraft((exposedSetupState?._relayDraftKey ?? _relayDraftKey)(sentHub, sentRoom));
        } catch (e) {
            const sameSession =
                selectedHubHash.value === sentHub &&
                selectedRoom.value === sentRoom &&
                (useConfigStore().config?.identity_hash || "") === sentIdentity;
            if (sameSession && !composer.value) {
                composer.value = text;
                if (reply && !replyTarget.value) {
                    replyTarget.value = reply;
                }
            }
            ToastUtils.error(e.response?.data?.message || t("relay_chat.send_failed"));
        } finally {
            sending.value = false;
        }
    }
    async function retryRelayMessage(msg) {
        const hubHash = selectedHubHash.value;
        const room = msg?.room || selectedRoom.value;
        const seq = msg?.seq;
        if (!hubHash || !room || seq == null || msg?.delivery !== "failed") {
            return;
        }
        try {
            await window.api.post(
                apiPath(
                    `/rrc/hubs/${hubHash}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(room)}/messages/${seq}/retry`
                ),
                {}
            );
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.send_failed"));
        }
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
    async function connectHub(hub) {
        try {
            await window.api.post(apiPath(`/rrc/hubs/${hub.hub_hash}/connect`));
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    async function disconnectHub(hub) {
        try {
            await window.api.post(apiPath(`/rrc/hubs/${hub.hub_hash}/disconnect`));
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    function openAddHub() {
        addHubForm.value = { hub_hash: "", name: "", dest_name: "" };
        addHubAdvancedOpen.value = false;
        showAddHub.value = true;
    }
    async function addHub() {
        const hubHash = addHubForm.value.hub_hash.trim();
        if (!hubHash) {
            ToastUtils.warning(t("relay_chat.invalid_hub_hash"));
            return;
        }
        try {
            const response = await window.api.post(apiPath("/rrc/hubs"), {
                hub_hash: hubHash,
                name: addHubForm.value.name.trim() || undefined,
                dest_name: addHubForm.value.dest_name.trim() || undefined,
                connect: true,
            });
            showAddHub.value = false;
            ToastUtils.success(t("relay_chat.hub_added"));
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
            const added = response.data?.hub;
            if (added) {
                (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(added.hub_hash);
                expandedHubs.value[added.hub_hash] = true;
            }
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.invalid_hub_hash"));
        }
    }
    async function removeHub(hub) {
        const confirmed = await DialogUtils.confirm(t("relay_chat.remove_hub_confirm"));
        if (!confirmed) {
            return;
        }
        removedHubHashes.value[hub.hub_hash] = true;
        try {
            await window.api.delete(apiPath(`/rrc/hubs/${hub.hub_hash}`));
            if (selectedHubHash.value === hub.hub_hash) {
                (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(null);
            }
            ToastUtils.success(t("relay_chat.hub_removed"));
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        } catch (e) {
            delete removedHubHashes.value[hub.hub_hash];
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    function openSettings(hub) {
        settingsHubHash.value = hub.hub_hash;
        const defaultName = hub.hub_name_announced || hub.name || "";
        settingsForm.value = {
            auto_reconnect: hub.auto_reconnect !== false,
            auto_list: !!hub.auto_list,
            auto_who: !!hub.auto_who,
            nick: hub.nick_override || "",
            custom_name: hub.custom_name || "",
            default_name: defaultName,
            has_custom_name: Boolean(hub.custom_name),
            hub_icon: normalizeMdiIconName(hub.hub_icon),
        };
        showSettings.value = true;
    }
    function openIconPicker() {
        showIconPicker.value = true;
    }
    function onHubIconPicked(iconName) {
        settingsForm.value.hub_icon = normalizeMdiIconName(iconName);
    }
    async function saveSettings() {
        try {
            const payload = {
                auto_reconnect: settingsForm.value.auto_reconnect,
                auto_list: settingsForm.value.auto_list,
                auto_who: settingsForm.value.auto_who,
                nick: settingsForm.value.nick,
            };
            const trimmed = (settingsForm.value.custom_name || "").trim();
            if (!trimmed && settingsForm.value.has_custom_name) {
                payload.revert_custom_name = true;
            } else if (trimmed) {
                payload.custom_name = trimmed;
            }
            const icon = normalizeMdiIconName(settingsForm.value.hub_icon);
            const hadIcon = Boolean(settingsHub.value?.hub_icon);
            if (!icon && hadIcon) {
                payload.revert_hub_icon = true;
            } else if (icon) {
                payload.hub_icon = icon;
            }
            await window.api.patch(apiPath(`/rrc/hubs/${settingsHubHash.value}`), payload);
            showSettings.value = false;
            ToastUtils.success(t("relay_chat.settings_saved"));
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    async function applyOptionsToAllHubs() {
        if (applyingOptionsToAllHubs.value) {
            return;
        }
        applyingOptionsToAllHubs.value = true;
        try {
            await window.api.post(apiPath("/rrc/hubs/options"), {
                auto_reconnect: settingsForm.value.auto_reconnect,
                auto_list: settingsForm.value.auto_list,
                auto_who: settingsForm.value.auto_who,
            });
            ToastUtils.success(t("relay_chat.auto_options_applied_all_hubs"));
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        } finally {
            applyingOptionsToAllHubs.value = false;
        }
    }
    function isHubAdded(destinationHash) {
        return hubs.value.some((hub) => hub.hub_hash === destinationHash);
    }
    function nodeName(node) {
        if (node.custom_display_name) {
            return node.custom_display_name;
        }
        if (node.display_name && node.display_name !== "Anonymous Peer") {
            return node.display_name;
        }
        return (exposedSetupState?.formatHash ?? formatHash)(node.destination_hash);
    }
    async function fetchDiscovered() {
        const seq = ++relayChatInternal._discoveredFetchSeq;
        const identityHash = useConfigStore().config?.identity_hash || "";
        try {
            const response = await announcesApi.listAnnounces({
                params: {
                    aspect: "rrc.hub",
                    limit: 200,
                    search: discoverySearch.value || undefined,
                },
            });
            if (seq !== relayChatInternal._discoveredFetchSeq) {
                return;
            }
            const currentIdentity = useConfigStore().config?.identity_hash || "";
            if (identityHash && currentIdentity && identityHash !== currentIdentity) {
                return;
            }
            discovered.value = response.data?.announces || [];
        } catch {
            if (seq !== relayChatInternal._discoveredFetchSeq) {
                return;
            }
            const currentIdentity = useConfigStore().config?.identity_hash || "";
            if (identityHash && currentIdentity && identityHash !== currentIdentity) {
                return;
            }
            discovered.value = [];
        }
    }
    async function refreshDiscovered() {
        discoveryLoading.value = true;
        try {
            await (exposedSetupState?.fetchDiscovered ?? fetchDiscovered)();
            ToastUtils.info(t("relay_chat.discovery_refreshed") + " (" + discovered.value.length + ")");
        } finally {
            discoveryLoading.value = false;
        }
    }
    function onDiscoverySearch() {
        if (discoverySearchTimer.value) {
            clearTimeout(discoverySearchTimer.value);
        }
        discoverySearchTimer.value = setTimeout(() => {
            (exposedSetupState?.fetchDiscovered ?? fetchDiscovered)();
        }, 300);
    }
    function upsertDiscovered(announce) {
        const index = discovered.value.findIndex((n) => n.destination_hash === announce.destination_hash);
        if (index >= 0) {
            discovered.value.splice(index, 1, announce);
        } else {
            discovered.value.unshift(announce);
        }
    }
    async function addFromDiscovery(node) {
        try {
            const response = await window.api.post(apiPath("/rrc/hubs"), {
                hub_hash: node.destination_hash,
                name: (exposedSetupState?.nodeName ?? nodeName)(node),
                dest_name: "rrc.hub",
                connect: true,
            });
            ToastUtils.success("relay_chat.discovery_added");
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
            const added = response.data?.hub;
            if (added) {
                (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(added.hub_hash);
                expandedHubs.value[added.hub_hash] = true;
            }
            // Stay on the discovery view so several hubs can be added in
            // a row. the row button flips to Open once the hub is added.
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    function openDiscovered(node) {
        (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(node.destination_hash);
        expandedHubs.value[node.destination_hash] = true;
        view.value = "chat";
    }
    function selectHostView() {
        view.value = "host";
        (exposedSetupState?.fetchServers ?? fetchServers)();
    }
    async function fetchServers() {
        const seq = ++relayChatInternal._serversFetchSeq;
        const identityHash = useConfigStore().config?.identity_hash || "";
        try {
            const response = await window.api.get(apiPath("/rrc/servers"));
            if (seq !== relayChatInternal._serversFetchSeq) {
                return;
            }
            const currentIdentity = useConfigStore().config?.identity_hash || "";
            if (identityHash && currentIdentity && identityHash !== currentIdentity) {
                return;
            }
            const hubs = response.data?.hubs || [];
            for (const hub of hubs) {
                if (!roomForms.value[hub.id]) {
                    roomForms.value[hub.id] = { name: "", topic: "", private: false };
                }
            }
            serverHubs.value = hubs;
            hostUptimeAnchorMs.value = Date.now();
            hostUptimeTick.value = 0;
        } catch {
            // relay chat hosting may be unavailable for this identity
        }
    }
    function openCreateHub() {
        createHubForm.value = {
            name: "",
            greeting: "",
            announce: true,
            announce_interval_seconds: DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
        };
        createAnnounceIntervalDraft.value = null;
        showCreateHub.value = true;
    }
    async function createServerHub() {
        try {
            await window.api.post(apiPath("/rrc/servers"), {
                name: createHubForm.value.name.trim() || undefined,
                greeting: createHubForm.value.greeting.trim() || undefined,
                announce: createHubForm.value.announce,
                announce_interval_seconds: createHubForm.value.announce_interval_seconds,
            });
            showCreateHub.value = false;
            ToastUtils.success(t("relay_chat.host_hub_created"));
            await (exposedSetupState?.fetchServers ?? fetchServers)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    async function deleteServerHub(hub) {
        const confirmed = await DialogUtils.confirm(t("relay_chat.host_delete_hub_confirm"));
        if (!confirmed) {
            return;
        }
        try {
            await window.api.delete(apiPath(`/rrc/servers/${hub.id}`));
            ToastUtils.success(t("relay_chat.host_hub_deleted"));
            await (exposedSetupState?.fetchServers ?? fetchServers)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    async function startServerHub(hub) {
        try {
            await window.api.post(apiPath(`/rrc/servers/${hub.id}/start`));
            await (exposedSetupState?.fetchServers ?? fetchServers)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    async function stopServerHub(hub) {
        try {
            await window.api.post(apiPath(`/rrc/servers/${hub.id}/stop`));
            await (exposedSetupState?.fetchServers ?? fetchServers)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    async function announceServerHub(hub) {
        try {
            await window.api.post(apiPath(`/rrc/servers/${hub.id}/announce`));
            ToastUtils.success(t("relay_chat.host_announced"));
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    async function createRoom(hub) {
        const form = roomForms.value[hub.id] || {};
        const name = (form.name || "").trim();
        if (!name) {
            ToastUtils.warning(t("relay_chat.room_required"));
            return;
        }
        try {
            await window.api.post(apiPath(`/rrc/servers/${hub.id}/rooms`), {
                name,
                topic: (form.topic || "").trim() || undefined,
                private: !!form.private,
            });
            roomForms.value[hub.id] = { name: "", topic: "", private: false };
            ToastUtils.success(t("relay_chat.host_room_created"));
            await (exposedSetupState?.fetchServers ?? fetchServers)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    async function deleteRoom(hub, room) {
        const confirmed = await DialogUtils.confirm(t("relay_chat.host_delete_room_confirm"));
        if (!confirmed) {
            return;
        }
        try {
            await window.api.delete(
                apiPath(`/rrc/servers/${hub.id}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(room)}`)
            );
            ToastUtils.success(t("relay_chat.host_room_deleted"));
            await (exposedSetupState?.fetchServers ?? fetchServers)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    function openHostModeration(hub, { tab = "rooms", room = null } = {}) {
        if (!hub) {
            return;
        }
        if (tab === "members" && !hub.running) {
            ToastUtils.warning(t("relay_chat.host_hub_not_running"));
            return;
        }
        hostModeration.value = {
            hub,
            tab: tab === "members" ? "members" : "rooms",
            room: room || null,
        };
    }
    function closeHostModeration() {
        hostModeration.value = {
            hub: null,
            tab: "rooms",
            room: null,
        };
    }
    function copyHash(hash) {
        if (!hash) {
            return;
        }
        try {
            navigator.clipboard.writeText(hash);
            ToastUtils.success(t("relay_chat.hash_copied"));
        } catch {
            // clipboard may be unavailable
        }
    }
    async function shareHubLink({ hub_hash, name = "", room = "", aspect = "" } = {}) {
        const text = buildRelayShareMessage({
            hub: hub_hash,
            name,
            room,
            aspect,
        });
        if (!text) {
            ToastUtils.error(t("relay_chat.action_failed"));
            return;
        }
        try {
            await navigator.clipboard.writeText(text);
            ToastUtils.success(t("relay_chat.share_copied"));
        } catch {
            ToastUtils.error(t("relay_chat.action_failed"));
        }
    }
    async function joinHostedAsClient(hub) {
        if (!hub?.dest_hash) {
            return;
        }
        try {
            const response = await window.api.post(apiPath("/rrc/hubs"), {
                hub_hash: hub.dest_hash,
                name: hub.name || undefined,
                dest_name: "rrc.hub",
                connect: true,
            });
            ToastUtils.success(t("relay_chat.host_joined_as_client"));
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
            const added = response.data?.hub;
            if (added) {
                (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(added.hub_hash);
                expandedHubs.value[added.hub_hash] = true;
            } else {
                (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(hub.dest_hash);
                expandedHubs.value[hub.dest_hash] = true;
            }
            view.value = "chat";
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    async function leaveHostedAsClient(hub) {
        if (!hub?.dest_hash) {
            return;
        }
        const clientHub = hubs.value.find((h) => h.hub_hash === hub.dest_hash);
        if (!clientHub) {
            return;
        }
        await (exposedSetupState?.removeHub ?? removeHub)(clientHub);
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
        clearLocalRoomUnread,
        getMessagesScrollElement,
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
        selectHostView,
        openCreateHub,
        openHostModeration,
        closeHostModeration,
        copyHash,
        onRrcChange,
        onRrcMessage,
        onRrcServerChange,
        onAnnounceEvent,
        onWebsocketMessage,
        markRoomRead,
        refreshMembers,
        sendMessage,
        retryRelayMessage,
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
        createRoom,
        deleteRoom,
        shareHubLink,
        joinHostedAsClient,
        leaveHostedAsClient,
    };
}
