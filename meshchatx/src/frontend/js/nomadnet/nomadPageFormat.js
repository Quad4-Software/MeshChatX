// SPDX-License-Identifier: 0BSD

import Utils from "../Utils";

const NOMAD_DOWNLOAD_BUFFER_MAX_BYTES = 16 * 1024 * 1024;

export function formatShortDuration(ms) {
    if (ms == null || ms < 0) {
        return "";
    }
    if (ms < 1000) {
        return `${Math.round(ms)} ms`;
    }
    const s = ms / 1000;
    if (s < 60) {
        return s < 10 ? `${s.toFixed(1)} s` : `${Math.round(s)} s`;
    }
    const m = Math.floor(s / 60);
    const rs = Math.round(s - m * 60);
    return `${m}m ${rs}s`;
}

export function isFailedPageContent(content) {
    if (content == null) {
        return false;
    }
    if (content === "request_failed") {
        return true;
    }
    if (typeof content !== "string") {
        return false;
    }
    return content.startsWith("Failed loading page:");
}

export function detectNomadImageMimeFromBase64(fileBytes) {
    if (typeof fileBytes !== "string" || fileBytes.length === 0) {
        return "image/webp";
    }
    const needed = 24;
    const chars = Math.ceil((needed / 3) * 4);
    let prefix = fileBytes.slice(0, chars);
    while (prefix.length % 4 !== 0) {
        prefix += "=";
    }
    try {
        const raw = atob(prefix);
        const bytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) {
            bytes[i] = raw.charCodeAt(i);
        }
        if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) {
            return "image/gif";
        }
        if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
            return "image/png";
        }
        if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) {
            return "image/jpeg";
        }
        if (bytes.length >= 4 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
            return "image/bmp";
        }
        if (
            bytes.length >= 12 &&
            bytes[0] === 0x52 &&
            bytes[1] === 0x49 &&
            bytes[2] === 0x46 &&
            bytes[3] === 0x46 &&
            bytes[8] === 0x57 &&
            bytes[9] === 0x45 &&
            bytes[10] === 0x42 &&
            bytes[11] === 0x50
        ) {
            return "image/webp";
        }
        if (
            bytes.length >= 4 &&
            ((bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
                (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a))
        ) {
            return "image/tiff";
        }
    } catch {
        return "image/webp";
    }
    return "image/webp";
}

export function getNomadImageDataUrl(fileBytes) {
    if (!fileBytes) {
        return null;
    }
    const mime = detectNomadImageMimeFromBase64(fileBytes);
    return `data:${mime};base64,${fileBytes}`;
}

export function sanitizeImagePolicy(value) {
    const policy = String(value || "")
        .trim()
        .toLowerCase();
    if (["never", "manual", "auto", "always"].includes(policy)) {
        return policy;
    }
    return null;
}

export function nomadDownloadFileName(nomadnetFileDownload) {
    const fromName = nomadnetFileDownload?.file_name;
    if (typeof fromName === "string" && fromName) {
        return fromName;
    }
    const path = nomadnetFileDownload?.file_path;
    if (typeof path === "string" && path) {
        return path.split("/").pop() || path;
    }
    return "download";
}

export function decodeBase64ToBytes(base64) {
    const binary = atob(base64 || "");
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

export function consumeDownloadChunkBytes(chunkBuffers, downloadId) {
    const entry = chunkBuffers[downloadId];
    delete chunkBuffers[downloadId];
    const chunks = entry?.chunks || [];
    const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const merged = new Uint8Array(totalLength);
    let offset = 0;
    for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.length;
    }
    return merged;
}

export function formatDate(dateStr) {
    if (!dateStr) return "Unknown Date";
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return "Invalid Date";
    return date.toLocaleString();
}

export function getNomadnetPageDownloadCallbackKey(destinationHash, pagePath) {
    return `${destinationHash}:${pagePath}`;
}

export function getNomadnetFileDownloadCallbackKey(destinationHash, filePath) {
    return `${destinationHash}:${filePath}`;
}

export function appendDownloadChunk(chunkBuffers, downloadId, chunkPayload) {
    if (downloadId == null) {
        return;
    }
    const entry = chunkBuffers[downloadId] || {
        chunks: [],
        bytes: 0,
    };
    const chunk = decodeBase64ToBytes(chunkPayload.chunk_b64);
    if (entry.bytes + chunk.length > NOMAD_DOWNLOAD_BUFFER_MAX_BYTES) {
        // Over the backend payload cap: drop the buffered chunks so a
        // hostile or orphaned transfer cannot grow memory unbounded.
        delete chunkBuffers[downloadId];
        return;
    }
    entry.chunks.push(chunk);
    entry.bytes += chunk.length;
    chunkBuffers[downloadId] = entry;
}

export function consumeDownloadChunksAsText(chunkBuffers, downloadId) {
    return new TextDecoder("utf-8").decode(consumeDownloadChunkBytes(chunkBuffers, downloadId));
}

export function consumeDownloadChunksAsBase64(chunkBuffers, downloadId) {
    return Utils.arrayBufferToBase64(consumeDownloadChunkBytes(chunkBuffers, downloadId));
}

export function getLinkNavOptions(event) {
    const modifierClick = event.ctrlKey || event.metaKey;
    const middleClick = event.button === 1;
    return {
        forceNewTab: modifierClick || middleClick,
        activate: !modifierClick && !middleClick,
    };
}

export function getHashPopoutValue() {
    const hash = window.location.hash || "";
    const match = hash.match(/popout=([^&]+)/);
    return match ? decodeURIComponent(match[1]) : null;
}
