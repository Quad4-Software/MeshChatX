import AndroidDownloadBridge from "./AndroidDownloadBridge";

// Above this size the Android save uses the chunked bridge so the payload
// never crosses JNI as one giant base64 string.
const ANDROID_CHUNKED_SAVE_MIN_BYTES = 4 * 1024 * 1024;
const ANDROID_BLOB_CHUNK_BYTES = 768 * 1024;
// Base64 chars per chunk, kept a multiple of 4 so slices decode independently.
const ANDROID_B64_CHUNK_CHARS = 1024 * 1024;

function isAndroidSaveBridge() {
    return (
        typeof window !== "undefined" &&
        window.MeshChatXAndroid != null &&
        typeof window.MeshChatXAndroid.saveDownload === "function"
    );
}

// Raw bytes per desktop chunk. Kept divisible by 3 so each piece is valid
// base64 on its own, and under the bridge 4 MiB decoded limit.
const DESKTOP_RAW_CHUNK_BYTES = 3 * 1024 * 1024;

function isDesktopSaveBridge() {
    return (
        typeof window !== "undefined" &&
        window.desktop != null &&
        typeof window.desktop.downloadBegin === "function" &&
        typeof window.desktop.downloadChunk === "function" &&
        typeof window.desktop.downloadEnd === "function"
    );
}

class DownloadUtils {
    static sanitizeDownloadFilename(filename, defaultFilename = "download") {
        let name = filename == null ? "" : String(filename);
        // eslint-disable-next-line no-control-regex -- strip CR/LF/NUL and bidi overrides from peer-provided names
        name = name.replace(/[\r\n\x00\u202A-\u202E\u2066-\u2069]/g, "").trim();
        // Drop path segments from naive Content-Disposition or peer-provided names.
        name = name.split(/[/\\]/).pop() || "";
        name = name.replace(/[. ]+$/g, "");
        if (!name || name === "." || name === "..") {
            return defaultFilename;
        }
        const stem = name.includes(".") ? name.slice(0, name.lastIndexOf(".")) : name;
        if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(stem)) {
            return defaultFilename;
        }
        return name;
    }

    static parseFilenameFromContentDisposition(header, defaultFilename) {
        if (!header || typeof header !== "string") {
            return defaultFilename;
        }
        const star = header.match(/filename\*=UTF-8''([^;\s]+)/i);
        if (star?.[1]) {
            try {
                return DownloadUtils.sanitizeDownloadFilename(decodeURIComponent(star[1]), defaultFilename);
            } catch {
                // fall through
            }
        }
        const plain = header.match(/filename="?([^";\n]+)"?/i);
        if (plain?.[1]) {
            return DownloadUtils.sanitizeDownloadFilename(plain[1].trim(), defaultFilename);
        }
        return defaultFilename;
    }

    static headerValue(headers, name) {
        if (!headers) {
            return undefined;
        }
        if (typeof headers.get === "function") {
            const fromGet = headers.get(name);
            return fromGet == null || fromGet === "" ? undefined : fromGet;
        }
        const lower = String(name).toLowerCase();
        for (const key of Object.keys(headers)) {
            if (String(key).toLowerCase() === lower) {
                return headers[key];
            }
        }
        return undefined;
    }

    static async downloadFromApiResponse(response, defaultFilename, options) {
        const headers = response?.headers || {};
        const cd = DownloadUtils.headerValue(headers, "content-disposition");
        const filename = DownloadUtils.parseFilenameFromContentDisposition(cd, defaultFilename);
        const type = DownloadUtils.headerValue(headers, "content-type") || "application/octet-stream";
        const blob = new Blob([response.data], { type });
        return DownloadUtils.downloadFile(filename, blob, options);
    }

    // Desktop WebKit drops anchor downloads. Stream the bytes through the
    // shell bridge into Downloads/MeshChatX and return the saved path.
    static async _desktopSaveBlob(safeName, blob) {
        const desktop = window.desktop;
        const begin = await desktop.downloadBegin(safeName, blob.size || 0);
        if (!begin || begin.ok === false || !begin.id) {
            throw new Error(begin?.error || "download failed");
        }
        const id = begin.id;
        try {
            for (let offset = 0; offset < blob.size; offset += DESKTOP_RAW_CHUNK_BYTES) {
                const b64 = await DownloadUtils._blobToBase64(blob.slice(offset, offset + DESKTOP_RAW_CHUNK_BYTES));
                const chunk = await desktop.downloadChunk(id, b64);
                if (!chunk || chunk.ok === false) {
                    throw new Error(chunk?.error || "download failed");
                }
            }
            const end = await desktop.downloadEnd(id);
            if (!end || end.ok === false) {
                throw new Error(end?.error || "download failed");
            }
            return { filename: safeName, path: end.path || begin.path || "" };
        } catch (e) {
            try {
                await desktop.downloadAbort?.(id);
            } catch {
                // best effort cleanup
            }
            throw e;
        }
    }

    static _blobToBase64(blob) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
                const s = reader.result;
                if (typeof s !== "string") {
                    reject(new Error("readAsDataURL failed"));
                    return;
                }
                const comma = s.indexOf(",");
                resolve(comma >= 0 ? s.slice(comma + 1) : s);
            };
            reader.onerror = () => reject(reader.error || new Error("read failed"));
            reader.readAsDataURL(blob);
        });
    }

    static _triggerBrowserDownload(filename, objectUrl) {
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = filename;
        link.style.display = "none";
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
    }

    static async _androidSaveBlob(safeName, blob, downloadId) {
        const bridge = window.MeshChatXAndroid;
        if (AndroidDownloadBridge.supportsChunkedSave() && blob.size > ANDROID_CHUNKED_SAVE_MIN_BYTES) {
            const saveId = bridge.saveDownloadBegin(safeName);
            if (saveId) {
                try {
                    for (let offset = 0; offset < blob.size; offset += ANDROID_BLOB_CHUNK_BYTES) {
                        const b64 = await DownloadUtils._blobToBase64(
                            blob.slice(offset, offset + ANDROID_BLOB_CHUNK_BYTES)
                        );
                        if (!bridge.saveDownloadAppend(saveId, b64)) {
                            throw new Error("saveDownloadAppend failed");
                        }
                    }
                    const finished =
                        downloadId != null && typeof bridge.saveDownloadFinishWithId === "function"
                            ? bridge.saveDownloadFinishWithId(saveId, String(downloadId))
                            : bridge.saveDownloadFinish(saveId);
                    if (!finished) {
                        throw new Error("saveDownloadFinish failed");
                    }
                    return;
                } catch (e) {
                    try {
                        bridge.saveDownloadAbort?.(saveId);
                    } catch {
                        // best effort cleanup
                    }
                    throw e;
                }
            }
        }
        const b64 = await DownloadUtils._blobToBase64(blob);
        if (downloadId != null && typeof bridge.saveDownloadWithId === "function") {
            bridge.saveDownloadWithId(String(downloadId), safeName, b64);
        } else {
            bridge.saveDownload(safeName, b64);
        }
    }

    static _androidSaveBase64(safeName, fileBytesBase64, downloadId) {
        const bridge = window.MeshChatXAndroid;
        if (AndroidDownloadBridge.supportsChunkedSave() && fileBytesBase64.length > ANDROID_CHUNKED_SAVE_MIN_BYTES) {
            const saveId = bridge.saveDownloadBegin(safeName);
            if (saveId) {
                try {
                    for (let offset = 0; offset < fileBytesBase64.length; offset += ANDROID_B64_CHUNK_CHARS) {
                        if (
                            !bridge.saveDownloadAppend(
                                saveId,
                                fileBytesBase64.slice(offset, offset + ANDROID_B64_CHUNK_CHARS)
                            )
                        ) {
                            throw new Error("saveDownloadAppend failed");
                        }
                    }
                    const finished =
                        downloadId != null && typeof bridge.saveDownloadFinishWithId === "function"
                            ? bridge.saveDownloadFinishWithId(saveId, String(downloadId))
                            : bridge.saveDownloadFinish(saveId);
                    if (!finished) {
                        throw new Error("saveDownloadFinish failed");
                    }
                    return;
                } catch (e) {
                    try {
                        bridge.saveDownloadAbort?.(saveId);
                    } catch {
                        // best effort cleanup
                    }
                    throw e;
                }
            }
        }
        if (downloadId != null && typeof bridge.saveDownloadWithId === "function") {
            bridge.saveDownloadWithId(String(downloadId), safeName, fileBytesBase64);
        } else {
            bridge.saveDownload(safeName, fileBytesBase64);
        }
    }

    static downloadFromBase64(filename, fileBytesBase64, options) {
        const safeName = DownloadUtils.sanitizeDownloadFilename(filename, "download");
        if (isAndroidSaveBridge()) {
            DownloadUtils._androidSaveBase64(safeName, fileBytesBase64, options?.downloadId);
            return { filename: safeName };
        }
        let byteCharacters;
        try {
            byteCharacters = atob(fileBytesBase64);
        } catch {
            throw new Error("invalid_base64");
        }
        if (isDesktopSaveBridge()) {
            const byteNumbers = new Array(byteCharacters.length);
            for (let i = 0; i < byteCharacters.length; i++) {
                byteNumbers[i] = byteCharacters.charCodeAt(i);
            }
            const blob = new Blob([new Uint8Array(byteNumbers)]);
            return DownloadUtils._desktopSaveBlob(safeName, blob);
        }
        const byteNumbers = new Array(byteCharacters.length);
        for (let i = 0; i < byteCharacters.length; i++) {
            byteNumbers[i] = byteCharacters.charCodeAt(i);
        }
        const byteArray = new Uint8Array(byteNumbers);
        const blob = new Blob([byteArray]);
        const objectUrl = URL.createObjectURL(blob);
        DownloadUtils._triggerBrowserDownload(safeName, objectUrl);
        return { filename: safeName };
    }

    static async downloadFile(filename, blob, options) {
        const safeName = DownloadUtils.sanitizeDownloadFilename(filename, "download");
        if (isAndroidSaveBridge()) {
            await DownloadUtils._androidSaveBlob(safeName, blob, options?.downloadId);
            return { filename: safeName };
        }
        if (isDesktopSaveBridge()) {
            return DownloadUtils._desktopSaveBlob(safeName, blob);
        }
        const objectUrl = URL.createObjectURL(blob);
        DownloadUtils._triggerBrowserDownload(safeName, objectUrl);
        return { filename: safeName };
    }
}

export default DownloadUtils;
