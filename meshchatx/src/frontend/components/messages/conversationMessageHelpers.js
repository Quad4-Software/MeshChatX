/**
 * Pure helpers for LXMF message display predicates and clipboard/drag image extraction.
 */

import { STORAGE_KEYS } from "../../js/constants";
import { isStringTooLargeForInlineDisplay } from "../../js/messageDisplayLimits.js";
import { messageSentTimestampMs } from "../../js/messageTimestampGrouping.js";

/**
 * @param {object} msg
 * @returns {boolean}
 */
export function hasFileAttachments(msg) {
    const files = msg?.fields?.file_attachments;
    return Array.isArray(files) && files.length > 0;
}

/**
 * @param {object} msg
 * @returns {boolean}
 */
export function isTelemetryOnly(msg) {
    const hasContent = msg.content && msg.content.trim() !== "";
    const hasAttachments = msg.fields?.image || msg.fields?.audio || hasFileAttachments(msg);
    const hasTelemetry = msg.fields?.telemetry || msg.fields?.telemetry_stream;
    const hasCommands = Array.isArray(msg.fields?.commands) && msg.fields.commands.some((c) => c["0x01"]);

    return !hasContent && !hasAttachments && !!(hasTelemetry || hasCommands);
}

/**
 * @param {object} msg
 * @returns {boolean}
 */
export function hasRenderableContent(msg) {
    if (msg.content && msg.content.trim() !== "") return true;
    if (msg.fields?.image) return true;
    if (msg.fields?.audio) return true;
    if (hasFileAttachments(msg)) return true;
    if (msg.fields?.telemetry || msg.fields?.telemetry_stream) return true;
    if (Array.isArray(msg.fields?.commands) && msg.fields.commands.some((c) => c["0x01"] || c["1"] || c["0x1"]))
        return true;
    return false;
}

/**
 * @param {object} chatItem
 * @param {(item: object) => boolean} shouldHideAutoImageCaption
 * @returns {boolean}
 */
export function isFileOnlyMessage(chatItem, shouldHideAutoImageCaption) {
    const msg = chatItem.lxmf_message;
    if (!hasFileAttachments(msg)) return false;
    if (msg.fields?.image || msg.fields?.audio) return false;
    const content = (msg.content || "").trim();
    if (content && !shouldHideAutoImageCaption(chatItem)) return false;
    if (msg.reply_to_hash) return false;
    if (msg.fields?.telemetry || msg.fields?.telemetry_stream) return false;
    if (Array.isArray(msg.fields?.commands) && msg.fields.commands.some((c) => c["0x01"] || c["1"] || c["0x1"]))
        return false;
    return true;
}

/**
 * @param {object} chatItem
 * @param {(item: object) => boolean} shouldHideAutoImageCaption
 * @returns {boolean}
 */
export function hasMessageBubble(chatItem, shouldHideAutoImageCaption) {
    if (!chatItem?.lxmf_message) {
        return false;
    }
    if (isImageOnlyMessage(chatItem, shouldHideAutoImageCaption)) {
        return false;
    }
    return hasRenderableContent(chatItem.lxmf_message);
}

/**
 * @param {object} chatItem
 * @param {(item: object) => boolean} shouldHideAutoImageCaption
 * @returns {boolean}
 */
export function isImageOnlyMessage(chatItem, shouldHideAutoImageCaption) {
    const msg = chatItem.lxmf_message;
    if (!msg.fields?.image) return false;
    if (msg.fields?.audio || hasFileAttachments(msg)) return false;
    const content = (msg.content || "").trim();
    if (content && !shouldHideAutoImageCaption(chatItem)) return false;
    if (msg.reply_to_hash) return false;
    if (msg.fields?.telemetry || msg.fields?.telemetry_stream) return false;
    if (Array.isArray(msg.fields?.commands) && msg.fields.commands.some((c) => c["0x01"] || c["1"] || c["0x1"]))
        return false;
    return true;
}

function canMergeImageIntoImageStrip(chatItem) {
    const m = chatItem.lxmf_message;
    if (m.is_spam) return false;
    if (["cancelled", "failed", "rejected"].includes(m.state)) return false;
    if (!m.fields?.image) return false;
    if (m.reply_to_hash) return false;
    const c = (m.content || "").trim();
    if (c && !isLikelyMultiImagePlaceholderCaption(c)) return false;
    if (m.fields?.audio) return false;
    if (m.fields?.file_attachments?.length) return false;
    if (m.fields?.telemetry) return false;
    if (m.fields?.telemetry_stream) return false;
    if (m.fields?.commands?.length) return false;
    return true;
}

function isLikelyMultiImagePlaceholderCaption(text) {
    if (!text || text.includes("\n") || text.includes("\r")) return false;
    if (text.length > 240) return false;
    if (/[\\/]/.test(text)) return false;
    if (/[<>[\]{}]/.test(text)) return false;
    return /^[\w.\- ()#@%&!+,;=']+\.(png|jpe?g|gif|webp|bmp|heif|heic|avif|svg|ico)$/i.test(text.trim());
}

function shouldHideAutoImageCaption(chatItem) {
    const m = chatItem.lxmf_message;
    if (!m.fields?.image) return false;
    return isLikelyMultiImagePlaceholderCaption((m.content || "").trim());
}

function imageGroupSortedChron(items) {
    return [...items].sort((a, b) => {
        const ta = a.lxmf_message.timestamp ?? 0;
        const tb = b.lxmf_message.timestamp ?? 0;
        return ta - tb;
    });
}

function _isPendingOutboundHash(hash) {
    return typeof hash === "string" && hash.startsWith("pending-");
}

function isOutboundWaitingBubble(chatItem) {
    return Boolean(chatItem?.is_outbound && chatItem?.lxmf_message?._pendingPathfinding);
}

function isOutboundSendingBusy(chatItem) {
    const m = chatItem?.lxmf_message;
    if (!chatItem?.is_outbound || !m) {
        return false;
    }
    return ["outbound", "sending", "generating"].includes(m.state);
}

function isOutboundPendingForUi(chatItem) {
    const m = chatItem?.lxmf_message;
    if (!chatItem?.is_outbound || !m) {
        return false;
    }
    if (m._pendingPathfinding) {
        return true;
    }
    return ["outbound", "sending", "generating"].includes(m.state);
}

function canCancelOutboundSend(chatItem) {
    if (!chatItem?.is_outbound || !chatItem.lxmf_message?.hash) {
        return false;
    }
    if (_isPendingOutboundHash(chatItem.lxmf_message.hash)) {
        return true;
    }
    return isOutboundPendingForUi(chatItem);
}

export {
    canMergeImageIntoImageStrip,
    isLikelyMultiImagePlaceholderCaption,
    shouldHideAutoImageCaption,
    imageGroupSortedChron,
    _isPendingOutboundHash,
    isOutboundWaitingBubble,
    isOutboundSendingBusy,
    isOutboundPendingForUi,
    canCancelOutboundSend,
};

/**
 * @param {DataTransfer | null | undefined} dt
 * @returns {File[]}
 */
export function collectImageFilesFromDataTransfer(dt) {
    if (!dt) {
        return [];
    }
    const out = [];
    const seen = new Set();
    const pushIfImage = (f) => {
        if (!f?.type?.startsWith("image/")) {
            return;
        }
        const k = `${f.name}:${f.size}:${f.lastModified}`;
        if (seen.has(k)) {
            return;
        }
        seen.add(k);
        out.push(f);
    };
    if (dt.files?.length) {
        for (let i = 0; i < dt.files.length; i++) {
            pushIfImage(dt.files[i]);
        }
        if (out.length > 0) {
            return out;
        }
    }
    if (dt.items?.length) {
        for (let i = 0; i < dt.items.length; i++) {
            const item = dt.items[i];
            if (item.kind === "file" && item.type?.startsWith("image/")) {
                const f = item.getAsFile();
                pushIfImage(f);
            }
        }
    }
    return out;
}

/**
 * @param {ClipboardEvent} event
 * @returns {File[]}
 */
export function extractClipboardImageFiles(event) {
    const cd = event.clipboardData;
    if (!cd?.items?.length) {
        return [];
    }
    const imageBlobs = [];
    for (let i = 0; i < cd.items.length; i++) {
        const item = cd.items[i];
        if (item.kind === "file" && item.type.startsWith("image/")) {
            const f = item.getAsFile();
            if (f) {
                imageBlobs.push(f);
            }
        }
    }
    return imageBlobs;
}

export function isOutboundResendable(chatItem) {
    const m = chatItem?.lxmf_message;
    if (!chatItem?.is_outbound || !m) {
        return false;
    }
    const state = m.state;
    if (["delivered", "rejected"].includes(state)) {
        return false;
    }
    if (["failed", "cancelled"].includes(state)) {
        return true;
    }
    // Undelivered rows that stopped moving: live objects get retried
    // by LXMF, but a dead row (lost receipt, restarted backend, or a
    // demoted state) sits in a progress state forever with no
    // recourse. Show retry once the message is old enough to be stale.
    const ts = typeof m.timestamp === "number" ? m.timestamp * 1000 : Date.parse(m.created_at ?? "");
    return ts > 0 && Date.now() - ts > 5 * 60 * 1000;
}

export function mimeToStickerType(mime, name = "") {
    const m = (mime || "").toLowerCase().split(";")[0].trim();
    const map = {
        "image/png": "png",
        "image/jpeg": "jpeg",
        "image/jpg": "jpeg",
        "image/gif": "gif",
        "image/webp": "webp",
        "image/bmp": "bmp",
        "image/x-ms-bmp": "bmp",
        "video/webm": "webm",
        "application/x-tgsticker": "tgs",
    };
    if (map[m]) {
        return map[m];
    }
    const ext = (name.split(".").pop() || "").toLowerCase();
    const extMap = {
        png: "png",
        jpg: "jpeg",
        jpeg: "jpeg",
        gif: "gif",
        webp: "webp",
        bmp: "bmp",
        webm: "webm",
        tgs: "tgs",
    };
    return extMap[ext] || null;
}

export function stickerTypeMaxBytes(type) {
    if (type === "tgs") return 64 * 1024;
    if (type === "webm") return 256 * 1024;
    return 512 * 1024;
}

let translationServiceModulePromise = null;
export function loadTranslationService() {
    if (!translationServiceModulePromise) {
        translationServiceModulePromise = import("../../js/TranslationService.js").catch((err) => {
            translationServiceModulePromise = null;
            throw err;
        });
    }
    return translationServiceModulePromise;
}

export function lxmfDataUrlFromOutboundJobImage(img) {
    if (!img?.image_bytes || typeof img.image_bytes !== "string") {
        return null;
    }
    const raw = (img.image_type || "png").toLowerCase().replace(/^image\//, "");
    let mime;
    if (raw === "jpg" || raw === "jpeg") {
        mime = "image/jpeg";
    } else if (raw === "png" || raw === "gif" || raw === "webp" || raw === "bmp") {
        mime = `image/${raw}`;
    } else if (raw === "webm") {
        mime = "video/webm";
    } else {
        return null;
    }
    return `data:${mime};base64,${img.image_bytes}`;
}

export function outboundTransferProgressPercent(lxmfMessage) {
    if (!lxmfMessage || lxmfMessage._pendingPathfinding) {
        return null;
    }
    const progress = Number(lxmfMessage.progress ?? 0);
    const state = lxmfMessage.state;
    if (state === "sending") {
        return Math.min(100, Math.max(0, Math.round(progress)));
    }
    if (progress > 0 && ["outbound", "generating"].includes(state)) {
        return Math.min(100, Math.max(0, Math.round(progress)));
    }
    return null;
}

export function outboundSendingProgressLabel(lxmfMessage) {
    const pct = outboundTransferProgressPercent(lxmfMessage);
    return pct === null ? null : `${pct}%`;
}

export function androidNativeWavAttachmentAllowed() {
    const b = window.MeshChatXAndroid;
    if (!b || typeof b.startNativeWavAttachment !== "function") {
        return false;
    }
    if (typeof b.isNativeWavAttachmentAvailable === "function") {
        return b.isNativeWavAttachmentAvailable() === true;
    }
    if (typeof b.isNativePcmAudioAvailable === "function") {
        return b.isNativePcmAudioAvailable() === true;
    }
    return true;
}

export function normalizedLocaleCode(loc) {
    if (loc == null) {
        return "en";
    }
    const s = String(loc);
    const t = s.split(/[-_]/)[0] || s;
    const c = t.toLowerCase();
    if (c.length < 2) {
        return "en";
    }
    return c.slice(0, 2);
}

export function _readSavedTranslateTargetLang() {
    let v;
    try {
        v =
            localStorage.getItem(STORAGE_KEYS.TRANSLATE_TARGET_LANG) ||
            localStorage.getItem(STORAGE_KEYS.COMPOSE_TRANSLATE_TARGET_LANG);
    } catch {
        v = null;
    }
    if (!v) {
        return null;
    }
    return String(v).toLowerCase().slice(0, 8);
}

export function _persistTranslateTargetLang(targetLang) {
    const t = String(targetLang || "")
        .toLowerCase()
        .slice(0, 8);
    if (!t) {
        return;
    }
    try {
        localStorage.setItem(STORAGE_KEYS.TRANSLATE_TARGET_LANG, t);
        localStorage.setItem(STORAGE_KEYS.COMPOSE_TRANSLATE_TARGET_LANG, t);
    } catch {
        /* empty */
    }
}

export function _outboundPendingMatchKey(lxmfMessage) {
    if (!lxmfMessage) {
        return null;
    }
    const dest = (lxmfMessage.destination_hash || "").toLowerCase();
    const content = (lxmfMessage.content || "").trim();
    const reply = (lxmfMessage.reply_to_hash || "").toLowerCase();
    const image = lxmfMessage.fields?.image;
    let media = "";
    if (image && typeof image === "object") {
        media = `img:${image.image_type || ""}:${image.image_size || 0}`;
    }
    return `${dest}|${reply}|${content}|${media}`;
}

export function mimeToGifType(mime, name = "") {
    const m = (mime || "").toLowerCase().split(";")[0].trim();
    const map = {
        "image/gif": "gif",
        "image/webp": "webp",
    };
    if (map[m]) {
        return map[m];
    }
    const ext = (name.split(".").pop() || "").toLowerCase();
    const extMap = { gif: "gif", webp: "webp" };
    return extMap[ext] || null;
}

export function onChatItemClick(chatItem) {
    if (!chatItem.is_actions_expanded) {
        chatItem.is_actions_expanded = true;
    } else {
        chatItem.is_actions_expanded = false;
    }
}

export function copyableMessagePlainText(chatItem) {
    const raw = chatItem?.lxmf_message?.content;
    if (typeof raw !== "string") {
        return "";
    }
    const t = raw.trim();
    return t.length > 0 ? t : "";
}

export function isMessageBodyTooLargeForDisplay(chatItem) {
    return isStringTooLargeForInlineDisplay(chatItem?.lxmf_message?.content);
}

export function messageBodyCharCount(chatItem) {
    const c = chatItem?.lxmf_message?.content;
    return typeof c === "string" ? c.length : 0;
}

export function canSaveMessageImageAsGif(chatItem) {
    const img = chatItem?.lxmf_message?.fields?.image;
    if (!img) return false;
    const t = String(img.image_type || "")
        .toLowerCase()
        .replace(/^image\//, "");
    return t === "gif" || t === "webp";
}

/**
 * Total order over chat items by sent time, then arrival id, then hash.
 * @param {object} a
 * @param {object} b
 * @returns {number}
 */
export function compareChatItemsBySentOrder(a, b) {
    const ma = a?.type === "lxmf_message" ? a.lxmf_message : a?.lxmf_message || a;
    const mb = b?.type === "lxmf_message" ? b.lxmf_message : b?.lxmf_message || b;
    const diff = messageSentTimestampMs(ma) - messageSentTimestampMs(mb);
    if (diff !== 0) {
        return diff;
    }
    const idA = typeof ma?.id === "number" ? ma.id : Number.MAX_SAFE_INTEGER;
    const idB = typeof mb?.id === "number" ? mb.id : Number.MAX_SAFE_INTEGER;
    if (idA !== idB) {
        return idA - idB;
    }
    return String(ma?.hash || "").localeCompare(String(mb?.hash || ""));
}

/**
 * Composite pagination cursor for one message row, or null when the row has
 * no usable server id.
 * @param {object} msg
 * @returns {{ timestamp: number, id: number } | null}
 */
export function messageCursorForRow(msg) {
    if (!Number.isSafeInteger(msg?.id)) {
        return null;
    }
    return {
        timestamp: typeof msg?.timestamp === "number" && Number.isFinite(msg.timestamp) ? msg.timestamp : 0,
        id: msg.id,
    };
}

/**
 * Compare (timestamp, id) cursors ascending.
 * @param {{ timestamp: number, id: number }} a
 * @param {{ timestamp: number, id: number }} b
 * @returns {number}
 */
export function compareMessageCursors(a, b) {
    if (a.timestamp !== b.timestamp) {
        return a.timestamp - b.timestamp;
    }
    return a.id - b.id;
}
