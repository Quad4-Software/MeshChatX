// SPDX-License-Identifier: 0BSD

import { normalizeHighlightWordInput, relayTextMatchesWords } from "../../js/relay/relayHighlights.js";

export function useRelayRoomChromeHighlight(options = {}) {
    const {
        exposedSetupState,
        highlightWordDraft,
        showChatPrefs,
        highlightWords,
        messages,
        localMentionRooms,
        hubs,
        persistRelayPrefs,
        isOwnRelayMessage,
        isIgnoredMsg,
        displayName,
        updateUnreadBadge,
    } = options;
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

    return {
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
    };
}
