// SPDX-License-Identifier: 0BSD

import { reactive } from "vue";
import WebSocketConnection from "../WebSocketConnection";
import DownloadUtils from "../DownloadUtils";
import AndroidDownloadBridge from "../AndroidDownloadBridge";
import Utils from "../Utils";
import GlobalEmitter from "../GlobalEmitter";
import { EMITTER_EVENTS, WS_EVENTS } from "../constants";
import { onWsEvent, offWsEvent } from "../registries/wsEventRegistry";
import { translateUi } from "../localeLoader";
import ToastUtils from "../ToastUtils";

// User file downloads live here, not on a browser tab. Closing a tab
// leaves them running and the file is still saved when the transfer ends.
// Page loads and inline images stay on the tab and are cancelled with it.

const BUFFER_MAX_BYTES = 16 * 1024 * 1024;
const FINISHED_CAP = 30;
const RETIRED_IDS_CAP = 100;
const TRACKED_CANCEL_IDS_CAP = 200;
const ETA_MIN_PROGRESS = 0.01;
const ETA_MIN_ELAPSED_S = 1;

const nomadDownloads = reactive({
    items: [],
    now: Date.now(),
    menuNonce: 0,
});

const chunkBuffers = new Map();
const pendingSaves = new Map();
const cancelOnStart = new Set();
const abandonDownloadIds = new Set();
const retiredDownloadIds = new Set();

let requestSeq = 0;
let itemSeq = 0;
let listening = false;
let clockTimer = null;

function isActiveStatus(status) {
    return status === "downloading" || status === "queued";
}

function fileNameFromPath(filePath) {
    const clean = String(filePath || "").split("`")[0];
    const base = clean.split("/").filter(Boolean).pop();
    return base || "download";
}

function dataKeyOf(data) {
    if (data == null || data === "") {
        return "";
    }
    if (typeof data === "string") {
        return data;
    }
    try {
        return JSON.stringify(data);
    } catch {
        return "";
    }
}

function transferKey(item) {
    return `${item.isPrivate ? "1" : "0"}:${item.destinationHash}:${item.filePath}:${item.dataKey}`;
}

function sendCancel(downloadId, requestId) {
    if (downloadId == null) {
        return;
    }
    const payload = {
        type: "nomadnet.download.cancel",
        download_id: downloadId,
    };
    if (requestId != null) {
        payload.request_id = requestId;
    }
    try {
        WebSocketConnection.send(JSON.stringify(payload));
    } catch (e) {
        console.error(e);
    }
}

function addBoundedSetEntry(set, value, cap) {
    if (value == null) {
        return;
    }
    const key = String(value);
    if (set.has(key)) {
        set.delete(key);
    }
    set.add(key);
    while (set.size > cap) {
        const oldest = set.values().next().value;
        set.delete(oldest);
    }
}

function rememberRetired(downloadId) {
    addBoundedSetEntry(retiredDownloadIds, downloadId, RETIRED_IDS_CAP);
}

function ensureClock() {
    if (clockTimer != null) {
        return;
    }
    if (typeof document !== "undefined" && document.hidden) {
        return;
    }
    if (!nomadDownloads.items.some((item) => isActiveStatus(item.status))) {
        return;
    }
    clockTimer = setInterval(() => {
        nomadDownloads.now = Date.now();
    }, 1000);
    if (typeof clockTimer.unref === "function") {
        clockTimer.unref();
    }
}

function stopClockIfIdle() {
    if (nomadDownloads.items.some((item) => isActiveStatus(item.status))) {
        return;
    }
    if (clockTimer != null) {
        clearInterval(clockTimer);
        clockTimer = null;
    }
}

function onDownloadClockVisibility() {
    if (typeof document !== "undefined" && document.hidden) {
        if (clockTimer != null) {
            clearInterval(clockTimer);
            clockTimer = null;
        }
        return;
    }
    ensureClock();
}

if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onDownloadClockVisibility);
}

function trimFinished() {
    const finished = nomadDownloads.items.filter((item) => !isActiveStatus(item.status));
    const extra = finished.length - FINISHED_CAP;
    if (extra <= 0) {
        return;
    }
    const drop = new Set(finished.slice(-extra).map((item) => item.id));
    nomadDownloads.items = nomadDownloads.items.filter((item) => !drop.has(item.id));
    for (const id of drop) {
        pendingSaves.delete(id);
    }
}

function failureText(reason) {
    const known = {
        websocket_not_connected: "nomadnet.websocket_not_connected",
        file_not_found: "nomadnet.download_file_not_found",
        file_too_large: "nomadnet.download_file_too_large",
        request_failed: "nomadnet.download_request_failed",
        save_failed: "nomadnet.download_save_failed",
        identity_switched: "nomadnet.download_identity_switched",
    };
    if (reason && known[reason]) {
        return translateUi(known[reason]);
    }
    return reason || translateUi("nomadnet.download_failed");
}

function endAndroidSession(downloadId) {
    AndroidDownloadBridge.sessionEnd(downloadId);
}

function updateEstimate(item, now) {
    const elapsed = (now - item.startedAt) / 1000;
    const progress = Number(item.progress) || 0;
    if (item.bytesTotal > 0 && progress > 0 && elapsed >= 0.5) {
        item.bytesPerSecond = (item.bytesTotal * Math.min(1, progress)) / elapsed;
    } else if (item.bytesReceived > 0 && elapsed >= 0.5) {
        item.bytesPerSecond = item.bytesReceived / elapsed;
    } else {
        item.bytesPerSecond = null;
    }
    if (progress >= ETA_MIN_PROGRESS && progress < 1 && elapsed >= ETA_MIN_ELAPSED_S) {
        const instant = (elapsed * (1 - progress)) / progress;
        let previous = item.etaSeconds;
        if (previous != null && item.etaUpdatedAt != null) {
            previous = Math.max(0, previous - (now - item.etaUpdatedAt) / 1000);
        }
        item.etaSeconds = previous == null ? instant : previous * 0.65 + instant * 0.35;
        item.etaUpdatedAt = now;
    } else if (progress >= 1) {
        item.etaSeconds = 0;
        item.etaUpdatedAt = now;
    } else {
        item.etaSeconds = null;
        item.etaUpdatedAt = null;
    }
}

function applyByteStats(item, body) {
    const total = Number(body?.bytes_total);
    if (Number.isFinite(total) && total > 0) {
        item.bytesTotal = total;
    }
    const received = Number(body?.bytes_received);
    if (Number.isFinite(received) && received >= 0) {
        item.bytesReceived = received;
    } else if (item.bytesTotal > 0) {
        item.bytesReceived = Math.round(item.bytesTotal * (Number(item.progress) || 0));
    }
}

function decodeBase64ToBytes(base64) {
    try {
        const binary = atob(base64 || "");
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return bytes;
    } catch {
        return null;
    }
}

function appendChunk(downloadId, chunkPayload) {
    if (downloadId == null) {
        return "invalid";
    }
    const key = String(downloadId);
    const chunk = decodeBase64ToBytes(chunkPayload?.chunk_b64);
    if (!chunk) {
        chunkBuffers.delete(key);
        return "invalid";
    }
    const entry = chunkBuffers.get(key) || { chunks: [], bytes: 0 };
    if (entry.bytes + chunk.length > BUFFER_MAX_BYTES) {
        chunkBuffers.delete(key);
        return "too_large";
    }
    entry.chunks.push(chunk);
    entry.bytes += chunk.length;
    chunkBuffers.set(key, entry);
    return "ok";
}

function consumeChunksAsBase64(downloadId) {
    const key = String(downloadId);
    const entry = chunkBuffers.get(key);
    chunkBuffers.delete(key);
    const chunks = entry?.chunks || [];
    const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const merged = new Uint8Array(totalLength);
    let offset = 0;
    for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.length;
    }
    return Utils.arrayBufferToBase64(merged);
}

function buildPayload(item) {
    const payload = {
        type: "nomadnet.file.download",
        request_id: item.requestId,
        nomadnet_file_download: {
            destination_hash: item.destinationHash,
            file_path: item.filePath,
            private: Boolean(item.isPrivate),
        },
    };
    if (item.requestData != null) {
        payload.nomadnet_file_download.data = item.requestData;
    }
    return JSON.stringify(payload);
}

function dispatchPayload(item) {
    item.payload = buildPayload(item);
    const sent = WebSocketConnection.send(item.payload);
    item.sent = Boolean(sent);
    if (!sent) {
        failItem(item, "websocket_not_connected");
        return false;
    }
    item.status = "downloading";
    ensureClock();
    return true;
}

function failItem(item, reason, options = {}) {
    if (!item || item.status === "complete" || item.status === "cancelled") {
        return;
    }
    item.status = "failed";
    item.failureReason = reason || "request_failed";
    item.bytesPerSecond = null;
    item.etaSeconds = null;
    item.etaUpdatedAt = null;
    item.finishedAt = Date.now();
    item.updatedAt = item.finishedAt;
    if (item.downloadId != null) {
        chunkBuffers.delete(String(item.downloadId));
        AndroidDownloadBridge.notifyFailed(item.downloadId, item.fileName);
        endAndroidSession(item.downloadId);
    }
    stopClockIfIdle();
    if (!options.silent) {
        ToastUtils.error(
            translateUi("nomadnet.download_failed_reason", {
                reason: failureText(item.failureReason),
            })
        );
    }
}

function completeItem(item, fileName, fileBytesBase64, downloadId) {
    const name = fileName || item.fileName || "download";
    item.fileName = name;
    item.progress = 1;
    item.updatedAt = Date.now();
    try {
        DownloadUtils.downloadFromBase64(name, fileBytesBase64 || "", { downloadId });
    } catch (e) {
        console.error(e);
        pendingSaves.set(item.id, {
            fileName: name,
            fileBytesBase64: fileBytesBase64 || "",
            downloadId,
        });
        failItem(item, "save_failed");
        return;
    }
    pendingSaves.delete(item.id);
    item.status = "complete";
    item.failureReason = null;
    item.etaSeconds = 0;
    item.finishedAt = Date.now();
    if (item.bytesTotal > 0 && item.startedAt) {
        const elapsed = (item.finishedAt - item.startedAt) / 1000;
        if (elapsed > 0) {
            item.bytesPerSecond = item.bytesTotal / elapsed;
        }
    }
    endAndroidSession(downloadId);
    stopClockIfIdle();
}

function eventRequestId(json) {
    const body = json?.nomadnet_file_download || {};
    return json?.request_id ?? body.request_id ?? body.data?.request_id ?? null;
}

function findActiveItem(requestId, downloadId) {
    if (downloadId != null && retiredDownloadIds.has(String(downloadId))) {
        return null;
    }
    return (
        nomadDownloads.items.find((item) => {
            if (!isActiveStatus(item.status)) {
                return false;
            }
            if (requestId != null && item.requestId != null && String(item.requestId) === String(requestId)) {
                return true;
            }
            if (downloadId != null && item.downloadId != null && String(item.downloadId) === String(downloadId)) {
                return true;
            }
            return false;
        }) || null
    );
}

function findCancelledItem(requestId) {
    if (requestId == null) {
        return null;
    }
    return (
        nomadDownloads.items.find(
            (item) =>
                item.status === "cancelled" && item.requestId != null && String(item.requestId) === String(requestId)
        ) || null
    );
}

function onFileEvent(json) {
    const body = json?.nomadnet_file_download;
    if (!body) {
        return;
    }
    const downloadId = json.download_id;
    const requestId = eventRequestId(json);
    const status = body.status;

    if (requestId != null && cancelOnStart.has(String(requestId))) {
        if ((status === "started" || status === "progress" || status === "chunk") && downloadId != null) {
            addBoundedSetEntry(abandonDownloadIds, downloadId, TRACKED_CANCEL_IDS_CAP);
            sendCancel(downloadId, requestId);
        }
        if (status === "started" || status === "success" || status === "failure") {
            cancelOnStart.delete(String(requestId));
        }
        return;
    }

    if (downloadId != null && abandonDownloadIds.has(String(downloadId))) {
        return;
    }

    const cancelled = findCancelledItem(requestId);
    if (cancelled && (status === "started" || status === "progress" || status === "chunk") && downloadId != null) {
        sendCancel(downloadId, requestId);
        return;
    }

    const item = findActiveItem(requestId, downloadId);
    if (!item) {
        return;
    }

    if (status === "chunk") {
        const chunkStatus = appendChunk(downloadId, body);
        if (chunkStatus !== "ok") {
            rememberRetired(downloadId);
            sendCancel(downloadId, item.requestId);
            if (downloadId != null) {
                chunkBuffers.delete(String(downloadId));
            }
            failItem(item, chunkStatus === "too_large" ? "file_too_large" : "request_failed");
            return;
        }
        if (Number(body.total) > 0) {
            item.bytesTotal = Number(body.total);
            const buffered = chunkBuffers.get(String(downloadId))?.bytes || 0;
            const rawOffset = Number(body.offset);
            const safeOffset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
            item.bytesReceived = Math.min(item.bytesTotal, safeOffset + buffered);
        }
        item.updatedAt = Date.now();
        return;
    }

    if (status === "started") {
        if (item.downloadId != null && String(item.downloadId) !== String(downloadId)) {
            sendCancel(downloadId, requestId);
            return;
        }
        item.downloadId = downloadId;
        item.status = "downloading";
        item.updatedAt = Date.now();
        AndroidDownloadBridge.sessionStart(downloadId);
        AndroidDownloadBridge.notifyProgress(downloadId, item.fileName, 0);
        return;
    }

    if (status === "phase") {
        item.phase = body.load_phase || null;
        item.updatedAt = Date.now();
        return;
    }

    if (status === "progress") {
        if (item.downloadId != null && downloadId != null && String(item.downloadId) !== String(downloadId)) {
            return;
        }
        if (item.downloadId == null && downloadId != null) {
            item.downloadId = downloadId;
        }
        let progress = Number(body.progress);
        if (!Number.isFinite(progress)) {
            progress = 0;
        }
        if (progress > 1) {
            progress = progress <= 100 ? progress / 100 : 1;
        }
        item.progress = Math.max(0, Math.min(1, progress));
        item.status = "downloading";
        applyByteStats(item, body);
        item.phase = null;
        item.updatedAt = Date.now();
        updateEstimate(item, item.updatedAt);
        AndroidDownloadBridge.notifyProgress(downloadId, item.fileName, item.progress * 100);
        return;
    }

    if (status === "success") {
        if (item.downloadId != null && downloadId != null && String(item.downloadId) !== String(downloadId)) {
            return;
        }
        let bytes = body.file_bytes;
        if (body.chunked) {
            bytes = consumeChunksAsBase64(downloadId);
        }
        if (body.file_name) {
            item.fileName = body.file_name;
        }
        if (Number(body.total) > 0) {
            item.bytesTotal = Number(body.total);
        }
        completeItem(item, item.fileName, bytes, downloadId);
        return;
    }

    if (status === "failure") {
        if (item.downloadId != null && downloadId != null && String(item.downloadId) !== String(downloadId)) {
            return;
        }
        chunkBuffers.delete(String(downloadId));
        failItem(item, body.failure_reason || "request_failed");
    }
}

function onCancelled(json) {
    const downloadId = json?.download_id;
    if (downloadId == null) {
        return;
    }
    abandonDownloadIds.delete(String(downloadId));
    chunkBuffers.delete(String(downloadId));
    const item = nomadDownloads.items.find(
        (entry) => entry.downloadId != null && String(entry.downloadId) === String(downloadId)
    );
    if (!item || !isActiveStatus(item.status)) {
        return;
    }
    item.status = "cancelled";
    item.failureReason = null;
    item.bytesPerSecond = null;
    item.etaSeconds = null;
    item.finishedAt = Date.now();
    item.updatedAt = item.finishedAt;
    AndroidDownloadBridge.cancelNotification(downloadId);
    endAndroidSession(downloadId);
    stopClockIfIdle();
}

function onWsError(json) {
    const requestId = json?.request_id;
    if (requestId == null) {
        return;
    }
    const item = nomadDownloads.items.find(
        (entry) =>
            isActiveStatus(entry.status) && entry.requestId != null && String(entry.requestId) === String(requestId)
    );
    if (!item) {
        return;
    }
    failItem(item, json.message || "request_failed");
}

function resendInFlight() {
    for (const item of nomadDownloads.items) {
        if (!isActiveStatus(item.status) || !item.sent || typeof item.payload !== "string") {
            continue;
        }
        if (item.downloadId != null) {
            rememberRetired(item.downloadId);
            sendCancel(item.downloadId, item.requestId);
            AndroidDownloadBridge.cancelNotification(item.downloadId);
            endAndroidSession(item.downloadId);
            chunkBuffers.delete(String(item.downloadId));
            item.downloadId = null;
        }
        if (!WebSocketConnection.send(item.payload)) {
            failItem(item, "websocket_not_connected");
        }
    }
}

function onIdentitySwitched() {
    const active = nomadDownloads.items.filter((item) => isActiveStatus(item.status));
    for (const item of active) {
        if (item.downloadId != null) {
            rememberRetired(item.downloadId);
            sendCancel(item.downloadId, item.requestId);
            chunkBuffers.delete(String(item.downloadId));
        }
        failItem(item, "identity_switched", { silent: true });
    }
    if (active.length > 0) {
        ToastUtils.info(translateUi("nomadnet.download_identity_switched"));
    }
}

function ensureListening() {
    if (listening) {
        return;
    }
    listening = true;
    onWsEvent(WS_EVENTS.NOMADNET_FILE_DOWNLOAD, onFileEvent);
    onWsEvent(WS_EVENTS.NOMADNET_DOWNLOAD_CANCELLED, onCancelled);
    onWsEvent(WS_EVENTS.ERROR, onWsError);
    GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, resendInFlight);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
}

function stopListening() {
    if (!listening) {
        return;
    }
    listening = false;
    offWsEvent(WS_EVENTS.NOMADNET_FILE_DOWNLOAD, onFileEvent);
    offWsEvent(WS_EVENTS.NOMADNET_DOWNLOAD_CANCELLED, onCancelled);
    offWsEvent(WS_EVENTS.ERROR, onWsError);
    GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, resendInFlight);
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
}

function nomadDownloadsOwnsEvent(json) {
    const downloadId = json?.download_id;
    const requestId = eventRequestId(json);
    if (requestId != null && cancelOnStart.has(String(requestId))) {
        return true;
    }
    if (downloadId != null && abandonDownloadIds.has(String(downloadId))) {
        return true;
    }
    if (downloadId != null && retiredDownloadIds.has(String(downloadId))) {
        return true;
    }
    return nomadDownloads.items.some((item) => {
        if (requestId != null && item.requestId != null && String(item.requestId) === String(requestId)) {
            return true;
        }
        if (downloadId != null && item.downloadId != null && String(item.downloadId) === String(downloadId)) {
            return true;
        }
        return false;
    });
}

function startNomadDownload({ destinationHash, filePath, data = null, isPrivate = false } = {}) {
    ensureListening();
    const hash = String(destinationHash || "")
        .trim()
        .toLowerCase();
    const path = String(filePath || "");
    const keyData = dataKeyOf(data);
    const draft = {
        destinationHash: hash,
        filePath: path,
        dataKey: keyData,
        isPrivate: Boolean(isPrivate),
    };
    const existing = nomadDownloads.items.find((item) => transferKey(item) === transferKey(draft));
    if (existing && isActiveStatus(existing.status)) {
        nomadDownloads.menuNonce += 1;
        return { id: existing.id, alreadyRunning: true };
    }
    if (existing && (existing.status === "failed" || existing.status === "cancelled")) {
        restartItem(existing, data);
        return { id: existing.id, alreadyRunning: false };
    }

    const now = Date.now();
    const item = {
        id: `dl-${++itemSeq}`,
        destinationHash: hash,
        filePath: path,
        dataKey: keyData,
        requestData: data != null ? data : null,
        isPrivate: Boolean(isPrivate),
        fileName: fileNameFromPath(path),
        status: "queued",
        progress: 0,
        bytesTotal: null,
        bytesReceived: null,
        bytesPerSecond: null,
        etaSeconds: null,
        etaUpdatedAt: null,
        phase: null,
        failureReason: null,
        downloadId: null,
        requestId: `nd-${++requestSeq}`,
        payload: null,
        sent: false,
        startedAt: now,
        updatedAt: now,
        finishedAt: null,
    };
    nomadDownloads.items.unshift(item);
    trimFinished();
    dispatchPayload(item);
    return { id: item.id, alreadyRunning: false };
}

function restartItem(item, data) {
    if (item.downloadId != null) {
        rememberRetired(item.downloadId);
        sendCancel(item.downloadId, item.requestId);
        chunkBuffers.delete(String(item.downloadId));
        AndroidDownloadBridge.cancelNotification(item.downloadId);
        endAndroidSession(item.downloadId);
    }
    pendingSaves.delete(item.id);
    const now = Date.now();
    item.requestData = data != null ? data : item.requestData;
    item.dataKey = dataKeyOf(item.requestData);
    item.requestId = `nd-${++requestSeq}`;
    item.downloadId = null;
    item.status = "queued";
    item.progress = 0;
    item.bytesTotal = null;
    item.bytesReceived = null;
    item.bytesPerSecond = null;
    item.etaSeconds = null;
    item.etaUpdatedAt = null;
    item.phase = null;
    item.failureReason = null;
    item.startedAt = now;
    item.updatedAt = now;
    item.finishedAt = null;
    item.sent = false;
    const index = nomadDownloads.items.findIndex((entry) => entry.id === item.id);
    if (index > 0) {
        nomadDownloads.items.splice(index, 1);
        nomadDownloads.items.unshift(item);
    }
    dispatchPayload(item);
}

function cancelNomadDownload(id) {
    const item = nomadDownloads.items.find((entry) => entry.id === id);
    if (!item || !isActiveStatus(item.status)) {
        return;
    }
    item.status = "cancelled";
    item.bytesPerSecond = null;
    item.etaSeconds = null;
    item.finishedAt = Date.now();
    item.updatedAt = item.finishedAt;
    if (item.downloadId != null) {
        rememberRetired(item.downloadId);
        sendCancel(item.downloadId, item.requestId);
        chunkBuffers.delete(String(item.downloadId));
        AndroidDownloadBridge.cancelNotification(item.downloadId);
        endAndroidSession(item.downloadId);
    }
    stopClockIfIdle();
}

function retryNomadDownload(id) {
    const item = nomadDownloads.items.find((entry) => entry.id === id);
    if (!item || isActiveStatus(item.status) || item.status === "complete") {
        return;
    }
    const pending = pendingSaves.get(id);
    if (pending && item.failureReason === "save_failed") {
        try {
            DownloadUtils.downloadFromBase64(pending.fileName, pending.fileBytesBase64, {
                downloadId: pending.downloadId,
            });
            pendingSaves.delete(id);
            item.status = "complete";
            item.failureReason = null;
            item.progress = 1;
            item.finishedAt = Date.now();
            item.updatedAt = item.finishedAt;
            return;
        } catch (e) {
            console.error(e);
            failItem(item, "save_failed");
            return;
        }
    }
    restartItem(item, item.requestData);
}

function dismissNomadDownload(id) {
    const item = nomadDownloads.items.find((entry) => entry.id === id);
    if (!item || isActiveStatus(item.status)) {
        return;
    }
    pendingSaves.delete(id);
    nomadDownloads.items = nomadDownloads.items.filter((entry) => entry.id !== id);
}

function clearFinishedNomadDownloads() {
    const finished = nomadDownloads.items.filter((item) => !isActiveStatus(item.status));
    for (const item of finished) {
        pendingSaves.delete(item.id);
    }
    nomadDownloads.items = nomadDownloads.items.filter((item) => isActiveStatus(item.status));
}

function requestNomadDownloadsMenu() {
    nomadDownloads.menuNonce += 1;
}

function abandonNomadDownload(requestId, downloadId) {
    ensureListening();
    if (downloadId != null) {
        addBoundedSetEntry(abandonDownloadIds, downloadId, TRACKED_CANCEL_IDS_CAP);
        sendCancel(downloadId, requestId);
        return;
    }
    if (requestId != null) {
        addBoundedSetEntry(cancelOnStart, requestId, TRACKED_CANCEL_IDS_CAP);
    }
}

function formatDownloadEta(totalSeconds) {
    const seconds = Math.max(0, Math.round(Number(totalSeconds) || 0));
    if (!Number.isFinite(seconds)) {
        return "";
    }
    if (seconds < 60) {
        return `${seconds}s`;
    }
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) {
        const rem = seconds % 60;
        return rem ? `${minutes}m ${rem}s` : `${minutes}m`;
    }
    const hours = Math.floor(minutes / 60);
    const remMin = minutes % 60;
    return remMin ? `${hours}h ${remMin}m` : `${hours}h`;
}

function displayDownloadEta(item, now = Date.now()) {
    if (!item || !isActiveStatus(item.status)) {
        return null;
    }
    if (item.etaSeconds == null || item.etaUpdatedAt == null) {
        return null;
    }
    const remain = item.etaSeconds - (now - item.etaUpdatedAt) / 1000;
    if (!Number.isFinite(remain)) {
        return null;
    }
    return Math.max(0, remain);
}

function resetNomadDownloadsForTests() {
    stopListening();
    if (clockTimer != null) {
        clearInterval(clockTimer);
        clockTimer = null;
    }
    nomadDownloads.items = [];
    nomadDownloads.now = Date.now();
    nomadDownloads.menuNonce = 0;
    chunkBuffers.clear();
    pendingSaves.clear();
    cancelOnStart.clear();
    abandonDownloadIds.clear();
    retiredDownloadIds.clear();
}

export {
    nomadDownloads,
    startNomadDownload,
    cancelNomadDownload,
    retryNomadDownload,
    dismissNomadDownload,
    clearFinishedNomadDownloads,
    requestNomadDownloadsMenu,
    abandonNomadDownload,
    nomadDownloadsOwnsEvent,
    formatDownloadEta,
    displayDownloadEta,
    resetNomadDownloadsForTests,
};
