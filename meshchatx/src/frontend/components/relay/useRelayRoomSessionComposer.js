// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";
import { apiPath } from "../../js/constants";
import ToastUtils from "../../js/ToastUtils";
import { _relayDraftKey } from "../../js/relay/relayChatPageFormat.js";
import { encodeRoom } from "./relayComposer.js";
import { relayNickCompletionStep } from "../../js/relay/relayNickCompletion.js";
import { nextTick } from "vue";
import {
    invokeRelayChatExposedMethod,
    relayChatExposedProxy as exposedSetupState,
    relayChatInternal,
} from "./relayChatExposedBridge.js";

export function useRelayRoomSessionComposer(options = {}) {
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
    function clearLocalRoomMentionFlag(...args) {
        return invokeRelayChatExposedMethod("clearLocalRoomMentionFlag", args);
    }
    function fetchHubs(...args) {
        return invokeRelayChatExposedMethod("fetchHubs", args);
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

    return {
        clearLocalRoomUnread,
        markRoomRead,
        getMessagesScrollElement,
        roomTrackKey,
        isHubGone,
        isRoomGone,
        refreshMembers,
        bindComposerOverlayObserver,
        scrollToBottom,
        composerByteLength,
        adjustComposerHeight,
        onComposerKeydown,
        buildQuotePrefix,
        truncateToBytes,
        sendMessage,
        retryRelayMessage,
    };
}
