// SPDX-License-Identifier: 0BSD

import ToastUtils from "../../js/ToastUtils";
import Utils from "../../js/Utils";
import { abandonNomadDownload } from "../../js/nomadnet/nomadDownloadsManager.js";
import { getNomadImageDataUrl, sanitizeImagePolicy } from "../../js/nomadnet/nomadPageFormat.js";
import { useConfigStore } from "../../js/stores/configStore";
import { getNomadImageCacheKey } from "./nomadFormat.js";

export function useNomadImages(options = {}) {
    let exposedSetupState;
    let downloadNomadNetFile;
    let dropNomadImageFileCallback;
    let parseNomadnetworkUrl;

    const {
        props,
        t,
        crashTab,
        selectedNode,
        nodePagePath,
        currentFileDownloadId,
        nomadnetPageDownloadCallbacks,
        nomadnetFileDownloadCallbacks,
        crashTabImages,
        nomadImageCache,
        nomadImageDownloadCallbacks,
        nomadImagePerNodePolicies,
    } = options;

    function __syncBindings(o = options) {
        exposedSetupState = o.exposedSetupState;
        downloadNomadNetFile = o.downloadNomadNetFile;
        dropNomadImageFileCallback = o.dropNomadImageFileCallback;
        parseNomadnetworkUrl = o.parseNomadnetworkUrl;
    }
    __syncBindings();

    function getNomadImagePolicy(destinationHash) {
        const perNode = destinationHash ? nomadImagePerNodePolicies.value[destinationHash] : null;
        const safePerNode = sanitizeImagePolicy(perNode);
        if (safePerNode) {
            return safePerNode;
        }
        const global = useConfigStore().config?.nomad_image_loading_policy;
        const safeGlobal = sanitizeImagePolicy(global);
        return safeGlobal || "manual";
    }

    function cancelStaleImageDownloads() {
        for (const key of Object.keys(nomadImageDownloadCallbacks.value)) {
            const context = nomadImageDownloadCallbacks.value[key];
            if (context) {
                abandonNomadDownload(context.requestId, context.downloadId);
                if (currentFileDownloadId.value != null && currentFileDownloadId.value === context.downloadId) {
                    currentFileDownloadId.value = null;
                }
                // The image download also registered a file-callback
                // entry. A late started event for it would hijack
                // currentFileDownloadId from a real download.
                dropNomadImageFileCallback(context);
            }
            delete nomadImageDownloadCallbacks.value[key];
        }
    }

    function resolveNomadImageDestination(imageUrl, imagePath) {
        const raw = (imagePath || imageUrl || "").trim();
        const parsed = parseNomadnetworkUrl(raw);
        const destinationHash = (parsed?.destination_hash || selectedNode.value?.destination_hash || "").toLowerCase();
        let filePath = (parsed?.path || "").trim();
        const backtickIndex = filePath.indexOf("`");
        if (backtickIndex >= 0) {
            filePath = filePath.substring(0, backtickIndex);
        }
        if (!/^[a-f0-9]{32}$/.test(destinationHash)) {
            return {
                destinationHash: "",
                filePath: "",
            };
        }
        const cleanFilePath = filePath.startsWith("/") ? filePath.slice(1) : filePath;
        if (!cleanFilePath.startsWith("media/") && !cleanFilePath.startsWith("file/")) {
            return {
                destinationHash: "",
                filePath: "",
            };
        }
        if (cleanFilePath.startsWith("media/")) {
            if (!/\.(webp|png|jpe?g|bmp|gif|tiff)$/i.test(cleanFilePath)) {
                return {
                    destinationHash: "",
                    filePath: "",
                };
            }
        } else if (cleanFilePath.startsWith("file/")) {
            if (!/\.(webp|png|jpe?g|bmp|gif|tiff)$/i.test(cleanFilePath)) {
                return {
                    destinationHash: "",
                    filePath: "",
                };
            }
        }
        // Reject obvious traversal or dangerous characters.
        if (
            cleanFilePath.includes("..") ||
            [...cleanFilePath].some((ch) => ch.charCodeAt(0) < 32 || '<>"|?*'.includes(ch))
        ) {
            return {
                destinationHash: "",
                filePath: "",
            };
        }
        return {
            destinationHash,
            filePath,
        };
    }

    function setNomadImageCacheEntry(cacheKey, value) {
        if (props.isPrivate || !cacheKey) {
            return;
        }
        // Simple LRU: if over 64 entries, delete the oldest.
        const maxEntries = 64;
        if (nomadImageCache.value.size >= maxEntries && !nomadImageCache.value.has(cacheKey)) {
            const firstKey = nomadImageCache.value.keys().next().value;
            nomadImageCache.value.delete(firstKey);
        }
        nomadImageCache.value.set(cacheKey, value);
    }

    function clearNomadImageState() {
        cancelStaleImageDownloads();
        nomadImageCache.value.clear();
        crashTabImages.value = [];
    }

    function scheduleImageLoads() {
        for (let i = 0; i < crashTabImages.value.length; i++) {
            const image = crashTabImages.value[i];
            if (!image) {
                continue;
            }
            const { destinationHash } = resolveNomadImageDestination(image.url, image.path);
            const policy = getNomadImagePolicy(destinationHash);
            if (policy === "auto" || policy === "always") {
                loadNomadImage(image, i);
            } else if (policy === "never") {
                (exposedSetupState?.setCrashTabImage ?? setCrashTabImage)(i, "error", {
                    reason: t("nomadnet.image_policy_never"),
                });
            }
        }
    }

    function setCrashTabImage(index, state, payload = {}) {
        if (crashTab.value && typeof crashTab.value.setImage === "function") {
            crashTab.value.setImage(index, state, payload);
        }
    }

    function loadNomadImage(image, index) {
        if (!image || (!image.url && !image.path)) {
            return;
        }
        const { destinationHash, filePath } = resolveNomadImageDestination(image.url, image.path);
        if (!destinationHash || !filePath) {
            (exposedSetupState?.setCrashTabImage ?? setCrashTabImage)(index, "error", {
                reason: t("nomadnet.image_invalid_url"),
            });
            return;
        }
        const cacheKey = getNomadImageCacheKey(destinationHash, filePath);
        const cached = nomadImageCache.value.get(cacheKey);
        if (cached) {
            (exposedSetupState?.setCrashTabImage ?? setCrashTabImage)(index, "loaded", {
                dataUrl: cached.dataUrl,
                actualSize: cached.size,
            });
            return;
        }
        const existing = nomadImageDownloadCallbacks.value[index];
        if (existing) {
            return;
        }
        (exposedSetupState?.setCrashTabImage ?? setCrashTabImage)(index, "loading");
        const requestId = generateNomadImageRequestId();
        const data = {
            image_id: index,
            request_id: requestId,
            page_path: nodePagePath.value || "",
            // Upstream /media handlers reject requests without a key field;
            // null is accepted, a micron k= value fills it when present.
            key: image.key || null,
        };
        if (image.profile) {
            data.image_profile = image.profile;
        }
        const context = {
            destinationHash,
            filePath,
            requestId,
            downloadId: null,
            onSuccessCallback: (fileName, fileBytes) => onNomadImageDownloadSuccess(index, fileName, fileBytes),
            onFailureCallback: (reason) => onNomadImageDownloadFailure(index, reason),
            onProgressCallback: (progress) => onNomadImageDownloadProgress(index, progress),
        };
        nomadImageDownloadCallbacks.value[index] = context;
        downloadNomadNetFile(
            destinationHash,
            filePath,
            data,
            context.onSuccessCallback,
            context.onFailureCallback,
            context.onProgressCallback
        );
    }

    function generateNomadImageRequestId() {
        return `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
    }

    function onWsErrorEvent(json) {
        const requestId = json?.request_id;
        if (requestId == null) {
            return;
        }
        const reason = json.message || t("nomadnet.image_load_failed");
        for (const key of Object.keys(nomadImageDownloadCallbacks.value)) {
            const context = nomadImageDownloadCallbacks.value[key];
            if (context && String(context.requestId) === String(requestId)) {
                onNomadImageDownloadFailure(Number(key), reason);
            }
        }
        for (const map of [nomadnetFileDownloadCallbacks.value, nomadnetPageDownloadCallbacks.value]) {
            for (const key of Object.keys(map || {})) {
                const entry = map[key];
                if (entry && entry.requestId != null && String(entry.requestId) === String(requestId)) {
                    entry.cancelPendingSend?.();
                    entry.onFailureCallback?.(reason);
                    delete map[key];
                }
            }
        }
    }

    function ownsNomadImageDownloadEvent(eventData, index) {
        const context = nomadImageDownloadCallbacks.value[index];
        if (!context) {
            return false;
        }
        const eventRequestId = eventData.request_id ?? eventData.data?.request_id;
        if (eventRequestId != null && String(eventRequestId) !== String(context.requestId)) {
            return false;
        }
        if (
            eventData.download_id != null &&
            context.downloadId != null &&
            Number(eventData.download_id) !== Number(context.downloadId)
        ) {
            return false;
        }
        if (eventData.destination_hash && eventData.destination_hash !== context.destinationHash) {
            return false;
        }
        if (eventData.file_path && eventData.file_path !== context.filePath) {
            return false;
        }
        return true;
    }

    function onNomadImageDownloadSuccess(imageId, fileName, fileBytes) {
        const entry = nomadImageDownloadCallbacks.value[imageId];
        if (!entry) {
            return;
        }
        delete nomadImageDownloadCallbacks.value[imageId];
        dropNomadImageFileCallback(entry);
        const image = crashTabImages.value[imageId];
        if (!image) {
            return;
        }
        const { destinationHash, filePath } = entry;
        const cacheKey = getNomadImageCacheKey(destinationHash, filePath);
        const dataUrl = getNomadImageDataUrl(fileBytes);
        const actualSize = Utils.formatBytes(fileBytes ? Math.ceil(fileBytes.length * 0.75) : 0);
        if (!props.isPrivate) {
            setNomadImageCacheEntry(cacheKey, {
                dataUrl,
                size: actualSize,
            });
        }
        (exposedSetupState?.setCrashTabImage ?? setCrashTabImage)(imageId, "loaded", {
            dataUrl,
            actualSize,
        });
    }

    function onNomadImageDownloadFailure(imageId, reason) {
        const entry = nomadImageDownloadCallbacks.value[imageId];
        if (entry) {
            delete nomadImageDownloadCallbacks.value[imageId];
            dropNomadImageFileCallback(entry);
        }
        (exposedSetupState?.setCrashTabImage ?? setCrashTabImage)(imageId, "error", {
            reason: reason || t("nomadnet.image_load_failed"),
        });
    }

    function onNomadImageDownloadProgress(imageId, progress) {
        (exposedSetupState?.setCrashTabImage ?? setCrashTabImage)(imageId, "loading", {
            progress,
        });
    }
    return {
        getNomadImagePolicy,
        cancelStaleImageDownloads,
        resolveNomadImageDestination,
        setNomadImageCacheEntry,
        clearNomadImageState,
        scheduleImageLoads,
        setCrashTabImage,
        loadNomadImage,
        generateNomadImageRequestId,
        onWsErrorEvent,
        ownsNomadImageDownloadEvent,
        onNomadImageDownloadSuccess,
        onNomadImageDownloadFailure,
        onNomadImageDownloadProgress,
        __syncBindings,
    };
}
