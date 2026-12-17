// SPDX-License-Identifier: 0BSD

import { STORAGE_KEYS } from "../constants";
import Utils from "../Utils";
import MarkdownRenderer from "../MarkdownRenderer.js";
import { hasRelayMicron, renderRelayMicronHtml, stripRelayMicron } from "./relayMicron.js";
import { DEFAULT_RRC_HUB_ICON, normalizeMdiIconName } from "../mdiIconNames.js";

let translationServiceModulePromise = null;
function loadTranslationService() {
    if (!translationServiceModulePromise) {
        translationServiceModulePromise = import("../TranslationService.js").catch((err) => {
            translationServiceModulePromise = null;
            throw err;
        });
    }
    return translationServiceModulePromise;
}

function _relayDraftKey(hubHash, room) {
    return `${hubHash || ""}/${room || ""}`;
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

function canQuoteMessage(msg) {
    return Boolean(msg && typeof msg.text === "string" && msg.text.trim());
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

function orderedRoomsFor(hub) {
    if (!hub || !Array.isArray(hub.known_rooms)) {
        return [];
    }
    return hub.known_rooms;
}

function _persistTranslateTargetLang(pair) {
    const pairNorm = String(pair || "")
        .toLowerCase()
        .slice(0, 4);
    if (pairNorm.length < 4) {
        return;
    }
    try {
        localStorage.setItem(STORAGE_KEYS.TRANSLATE_TARGET_LANG, pairNorm);
    } catch {
        /* empty */
    }
}

function formatTime(ts) {
    if (!ts) {
        return "";
    }
    try {
        return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch {
        return "";
    }
}

function renderMessageHtml(text, { stripMicron = false } = {}) {
    // Bodies carrying NomadNet's ¦-form Micron tags render as Micron,
    // like NomadNet does; everything else keeps the Markdown path.
    if (hasRelayMicron(text)) {
        if (stripMicron) {
            return MarkdownRenderer.renderBasic(stripRelayMicron(text));
        }
        return renderRelayMicronHtml(text);
    }
    return MarkdownRenderer.renderBasic(text);
}

function formatHash(hash) {
    if (!hash) {
        return "-";
    }
    return Utils.formatDestinationHash(hash);
}

function timeAgo(datetime) {
    return Utils.formatTimeAgoForI18n(datetime);
}

function roomTrackKey(hubHash, room) {
    return `${hubHash}:${String(room || "")
        .trim()
        .toLowerCase()}`;
}

// Below md these render icon-only so the tab bar never scrolls
// horizontally on phones.
const ICON_ONLY_TAB_IDS = new Set(["bots", "search"]);

export {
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
    ICON_ONLY_TAB_IDS,
};
