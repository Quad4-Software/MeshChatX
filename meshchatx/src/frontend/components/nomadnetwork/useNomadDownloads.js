// SPDX-License-Identifier: 0BSD

import AndroidDownloadBridge from "../../js/AndroidDownloadBridge";
import MicronParser from "../../js/MicronParser";
import ToastUtils from "../../js/ToastUtils";
import WebSocketConnection from "../../js/WebSocketConnection";
import { isMicronWasmBundled } from "../../js/MicronWasmLoader";
import { handleRichHtmlLinkClick } from "../../js/NomadRichHtmlLinks.js";
import { nomadDownloadsOwnsEvent } from "../../js/nomadnet/nomadDownloadsManager.js";
import {
    appendDownloadChunk,
    consumeDownloadChunksAsBase64,
    consumeDownloadChunksAsText,
    getLinkNavOptions,
    getNomadnetFileDownloadCallbackKey,
    getNomadnetPageDownloadCallbackKey,
    nomadDownloadFileName,
} from "../../js/nomadnet/nomadPageFormat.js";
import { patchServerConfig } from "../../js/settings/settingsConfigService";
import { useConfigStore } from "../../js/stores/configStore";
import { useIdentityStore } from "../../js/stores/identityStore";
import { nextTick } from "vue";

export function useNomadDownloads(options = {}) {
    let exposedSetupState;
    let processPartials;
    let beginCrashTabRenderWait;
    let loadArchivedPage;
    let fetchArchives;
    let onNodePageUrlClick;
    let ownsNomadImageDownloadEvent;
    let purgeDownloadCallbacksForId;
    let cancelPageDownload;
    let defaultNodePagePath;
    let isPopoutMode;
    let nomadMicronWasmActive;
    let nomadRenderOptions;
    let nomadRenderedShellFullBleed;
    let nodePagePathIsMicronMu;

    const {
        props,
        emit,
        t,
        isRouteActive,
        currentRouter,
        nomadPageRoot,
        crashTab,
        updateNodeFromAnnounce,
        selectedNode,
        isLoadingNodePage,
        isShowingNodePageSource,
        nodePagePath,
        nodePagePathUrlInput,
        nodePageContent,
        nodePageProgress,
        nodePageLoadPhase,
        pageLoadStartedAt,
        lastPageLoadDurationMs,
        lastPageContentBytes,
        currentPageDownloadId,
        pendingNomadPageCancelWithoutId,
        pageRenderAborted,
        currentFileDownloadId,
        nomadnetPageDownloadCallbacks,
        nomadnetFileDownloadCallbacks,
        nomadPageDownloadChunkBuffers,
        nomadFileDownloadChunkBuffers,
        pageArchives,
        isLoadingArchives,
        hasArchivesForCurrentPage,
        isShowingArchivedVersion,
        archivedAt,
        isSelectedNodeBlocked,
        processPartialsRaf,
        nomadImageDownloadCallbacks,
        isCrashTabRendering,
        multilineCleanup,
        multilineHintVisible,
        pendingLoadLatestArchive,
    } = options;

    function __syncBindings(o = options) {
        exposedSetupState = o.exposedSetupState;
        processPartials = o.processPartials;
        beginCrashTabRenderWait = o.beginCrashTabRenderWait;
        loadArchivedPage = o.loadArchivedPage;
        fetchArchives = o.fetchArchives;
        onNodePageUrlClick = o.onNodePageUrlClick;
        ownsNomadImageDownloadEvent = o.ownsNomadImageDownloadEvent;
        purgeDownloadCallbacksForId = o.purgeDownloadCallbacksForId;
        cancelPageDownload = o.cancelPageDownload;
        defaultNodePagePath = o.defaultNodePagePath;
        isPopoutMode = o.isPopoutMode;
        nomadMicronWasmActive = o.nomadMicronWasmActive;
        nomadRenderOptions = o.nomadRenderOptions;
        nomadRenderedShellFullBleed = o.nomadRenderedShellFullBleed;
        nodePagePathIsMicronMu = o.nodePagePathIsMicronMu;
    }
    __syncBindings();

    function ownsNomadPageDownloadEvent(nomadnetPageDownload, downloadId) {
        const responsePagePath = `${nomadnetPageDownload.destination_hash}:${nomadnetPageDownload.page_path}`;
        const callbackKey = getNomadnetPageDownloadCallbackKey(
            nomadnetPageDownload.destination_hash,
            nomadnetPageDownload.page_path
        );
        if (nomadnetPageDownloadCallbacks.value[callbackKey]) {
            return true;
        }
        if (currentPageDownloadId.value !== null && currentPageDownloadId.value === downloadId) {
            return true;
        }
        if (!nodePagePath.value || nodePagePath.value !== responsePagePath) {
            return false;
        }
        if (isLoadingNodePage.value) {
            return true;
        }
        return !props.embedded || props.isActive;
    }

    function ownsNomadFileDownloadEvent(nomadnetFileDownload, downloadId) {
        const callbackKey = getNomadnetFileDownloadCallbackKey(
            nomadnetFileDownload.destination_hash,
            nomadnetFileDownload.file_path
        );
        if (nomadnetFileDownloadCallbacks.value[callbackKey]) {
            return true;
        }
        if (currentFileDownloadId.value !== null && currentFileDownloadId.value === downloadId) {
            return true;
        }
        const imageId = nomadnetFileDownload.data?.image_id;
        if (imageId != null && nomadImageDownloadCallbacks.value[imageId]) {
            return true;
        }
        return !props.embedded || props.isActive;
    }

    function isCancelledPageContent(content) {
        if (content == null || typeof content !== "string") {
            return false;
        }
        if (content === "page_download_cancelled") {
            return true;
        }
        try {
            return content === t("nomadnet.page_download_cancelled");
        } catch {
            return false;
        }
    }

    function applyPageDownloadCancelledUi() {
        pageRenderAborted.value = false;
        isCrashTabRendering.value = false;
        isLoadingNodePage.value = false;
        nodePageLoadPhase.value = null;
        nodePageProgress.value = 0;
        nodePageContent.value = "page_download_cancelled";
    }

    async function applyNomadMicronDefaultEngine(engine) {
        if (!isMicronWasmBundled()) {
            return;
        }
        if (!useConfigStore().config?.nomad_micron_wasm_enabled) {
            return;
        }
        const next = engine === "wasm" ? "wasm" : "js";
        if ((useConfigStore().config?.nomad_micron_default_engine || "js") === next) {
            return;
        }
        try {
            const cfg = await patchServerConfig(
                {
                    nomad_micron_default_engine: next,
                },
                window.api
            );
            useConfigStore().mergeConfig(cfg);
            if (nodePageContent.value && nodePagePathIsMicronMu.value) {
                const content = nodePageContent.value;
                nodePageContent.value = null;
                nextTick(() => {
                    nodePageContent.value = content;
                    beginCrashTabRenderWait();
                });
            }
        } catch (e) {
            console.error("Failed to update Micron default engine", e);
            ToastUtils.error(t("nomadnet.renderer_setting_failed"));
        }
    }

    function scheduleProcessPartials() {
        if (processPartialsRaf.value != null) {
            cancelAnimationFrame(processPartialsRaf.value);
        }
        processPartialsRaf.value = requestAnimationFrame(() => {
            processPartialsRaf.value = null;
            processPartials();
        });
    }

    function teardownMultilineExpansion() {
        if (typeof multilineCleanup.value === "function") {
            try {
                multilineCleanup.value();
            } catch (e) {
                console.warn("nomadnet: multiline cleanup failed", e);
            }
        }
        multilineCleanup.value = null;
        multilineHintVisible.value = false;
    }

    function refreshMultilineExpansion() {
        teardownMultilineExpansion();
        if (isShowingNodePageSource.value) return;
        if (nomadMicronWasmActive.value) return;
        const path = nodePagePath.value || "";
        const [pagePathWithoutData] = path.split("`");
        if (!pagePathWithoutData.toLowerCase().endsWith(".mu")) return;
        const container = nomadPageRoot.value?.querySelector?.(".nodeContainer");
        if (!container) return;
        const onArmed = (e) => {
            e.detail?.element?.classList?.add("Mu-armed");
            multilineHintVisible.value = true;
        };
        const onDisarmed = (e) => {
            e.detail?.element?.classList?.remove("Mu-armed");
            multilineHintVisible.value = false;
        };
        const onExpanded = (e) => {
            e.detail?.element?.classList?.add("Mu-multiline");
            multilineHintVisible.value = false;
        };
        container.addEventListener("micron-multiline-armed", onArmed);
        container.addEventListener("micron-multiline-disarmed", onDisarmed);
        container.addEventListener("micron-field-multiline-enabled", onExpanded);
        const detach = MicronParser.enableDoubleEnterMultiline(container, {
            windowMs: 500,
            rows: 4,
        });
        multilineCleanup.value = () => {
            container.removeEventListener("micron-multiline-armed", onArmed);
            container.removeEventListener("micron-multiline-disarmed", onDisarmed);
            container.removeEventListener("micron-field-multiline-enabled", onExpanded);
            if (typeof detach === "function") detach();
        };
    }

    function openNomadnetPopout() {
        if (props.isPrivate || !selectedNode.value) {
            return;
        }
        const destinationHash = selectedNode.value.destination_hash || "";
        const encodedHash = encodeURIComponent(destinationHash);
        const url = `${window.location.origin}${window.location.pathname}#/popout/nomadnetwork/${encodedHash}`;
        window.open(url, "_blank", "width=1100,height=800,noopener");
    }

    async function openNomadPageTranslation() {
        // The rendered page lives in the sandboxed crash-tab frame, so
        // ask it for text over postMessage. The .nodeContainer fallback
        // covers non-frame content such as the plain shell states.
        let text = "";
        try {
            const crashTab = crashTab.value;
            if (crashTab && typeof crashTab.getPageText === "function") {
                text = (await crashTab.getPageText()) || "";
            }
        } catch {
            text = "";
        }
        if (!text.trim()) {
            const container = nomadPageRoot.value?.querySelector?.(".nodeContainer");
            text = container ? container.innerText?.trim() : "";
        }
        if (!text.trim()) {
            ToastUtils.info(t("nomadnet.no_page_text_to_translate"));
            return;
        }
        text = text.trim();
        const maxLen = 2000;
        const snippet = text.length > maxLen ? `${text.slice(0, maxLen)}...` : text;
        const encoded = encodeURIComponent(snippet);
        const url = `${window.location.origin}${window.location.pathname}#/translator?text=${encoded}`;
        window.open(url, "_blank", "noopener");
    }

    function checkIfSelectedNodeBlocked() {
        if (!selectedNode.value) {
            isSelectedNodeBlocked.value = false;
            return;
        }
        const identityHash = selectedNode.value.identity_hash || selectedNode.value.destination_hash;
        isSelectedNodeBlocked.value = useIdentityStore().blockedDestinations.some(
            (b) => b.destination_hash === identityHash
        );
    }

    function shouldOpenInNewTab(destinationHash, navOptions = {}) {
        if (!props.embedded || !props.tabsEnabled) {
            return false;
        }
        if (navOptions.forceNewTab) {
            return true;
        }
        if (!destinationHash || !props.destinationHash) {
            return false;
        }
        return destinationHash !== props.destinationHash;
    }

    function emitOpenNode(destinationHash, pagePath, title = null, navOptions = {}) {
        emit("open-node", {
            destinationHash,
            pagePath,
            title,
            activate: navOptions.activate !== false,
            forceNewTab: navOptions.forceNewTab === true,
        });
    }

    function onElementClick(event) {
        handleRichHtmlLinkClick(event, {
            onNomadUrl: (url) => {
                (exposedSetupState?.onNodePageUrlClick ?? onNodePageUrlClick)(
                    url,
                    null,
                    true,
                    false,
                    getLinkNavOptions(event)
                );
            },
            onLxmfAddress: (address) => {
                const routeName = isPopoutMode.value ? "messages-popout" : "messages";
                currentRouter().push({
                    name: routeName,
                    params: {
                        destinationHash: address,
                    },
                });
            },
            onOpenNode: (destination, fields) => {
                (exposedSetupState?.onNodePageUrlClick ?? onNodePageUrlClick)(
                    destination,
                    fields,
                    true,
                    false,
                    getLinkNavOptions(event)
                );
            },
        });
    }

    function nomadAnnounceIngestionActive() {
        if (props?.isActive === false) {
            return false;
        }
        if (isRouteActive && isRouteActive.value === false) {
            return false;
        }
        return true;
    }

    function onNomadAnnounceEvent(json) {
        if (!nomadAnnounceIngestionActive()) {
            return;
        }
        if (json?.announce?.aspect === "nomadnetwork.node") {
            (exposedSetupState?.updateNodeFromAnnounce ?? updateNodeFromAnnounce)(json.announce);
        }
    }

    async function onWebsocketMessage(message) {
        const raw = typeof message === "string" ? message : message?.data;
        const json = typeof raw === "string" ? JSON.parse(raw) : message;
        await _handleNomadWsPayload(json);
    }

    async function onNomadPageDownloadEvent(json) {
        await _handleNomadWsPayload({
            ...json,
            type: "nomadnet.page.download",
        });
    }

    async function onNomadFileDownloadEvent(json) {
        await _handleNomadWsPayload({
            ...json,
            type: "nomadnet.file.download",
        });
    }

    function onNomadDownloadCancelledEvent(json) {
        return _handleNomadWsPayload({
            ...json,
            type: "nomadnet.download.cancelled",
        });
    }

    function onNomadPageArchivesEvent(json) {
        return _handleNomadWsPayload({
            ...json,
            type: "nomadnet.page.archives",
        });
    }

    function onNomadPageArchiveAddedEvent(json) {
        return _handleNomadWsPayload({
            ...json,
            type: "nomadnet.page.archive.added",
        });
    }

    async function _handleNomadWsPayload(json) {
        switch (json.type) {
            case "announce": {
                if (!nomadAnnounceIngestionActive()) {
                    break;
                }
                const aspect = json?.announce?.aspect;
                if (aspect === "nomadnetwork.node") {
                    (exposedSetupState?.updateNodeFromAnnounce ?? updateNodeFromAnnounce)(json.announce);
                }
                break;
            }
            case "nomadnet.page.download": {
                let nomadnetPageDownload = json.nomadnet_page_download;
                const downloadId = json.download_id;
                if (!ownsNomadPageDownloadEvent(nomadnetPageDownload, downloadId)) {
                    break;
                }
                if (nomadnetPageDownload.status === "chunk") {
                    appendDownloadChunk(nomadPageDownloadChunkBuffers.value, downloadId, nomadnetPageDownload);
                    break;
                }
                if (nomadnetPageDownload.status === "success" && nomadnetPageDownload.chunked) {
                    nomadnetPageDownload = {
                        ...nomadnetPageDownload,
                        page_content: consumeDownloadChunksAsText(nomadPageDownloadChunkBuffers.value, downloadId),
                    };
                }
                const responsePagePath = `${nomadnetPageDownload.destination_hash}:${nomadnetPageDownload.page_path}`;
                if (nomadnetPageDownload.status === "success" && nomadnetPageDownload.is_archived_version) {
                    if (downloadId !== currentPageDownloadId.value) {
                        // Reply to a superseded or foreign archive load.
                        return;
                    }
                    nodePagePath.value = responsePagePath;
                    nodePagePathUrlInput.value = responsePagePath;
                    isShowingArchivedVersion.value = true;
                    archivedAt.value = nomadnetPageDownload.archived_at;
                    nodePageContent.value = nomadnetPageDownload.page_content;
                    nodePageProgress.value = 100;
                    isLoadingNodePage.value = false;
                    beginCrashTabRenderWait();
                    nodePageLoadPhase.value = null;
                    currentPageDownloadId.value = null;
                    {
                        const pc = nomadnetPageDownload.page_content || "";
                        lastPageLoadDurationMs.value =
                            pageLoadStartedAt.value != null ? Date.now() - pageLoadStartedAt.value : 0;
                        lastPageContentBytes.value = new TextEncoder().encode(pc).length;
                    }
                    fetchArchives();
                    return;
                }
                if (
                    nomadnetPageDownload.status === "failure" &&
                    isLoadingNodePage.value &&
                    currentPageDownloadId.value === downloadId &&
                    !nomadnetPageDownloadCallbacks.value[
                        getNomadnetPageDownloadCallbackKey(
                            nomadnetPageDownload.destination_hash,
                            nomadnetPageDownload.page_path
                        )
                    ]?.onFailureCallback
                ) {
                    delete nomadPageDownloadChunkBuffers.value[downloadId];
                    isLoadingNodePage.value = false;
                    nodePageLoadPhase.value = null;
                    currentPageDownloadId.value = null;
                    nodePageProgress.value = 0;
                    ToastUtils.error(t("nomadnet.failed_to_load_page"));
                    nodePageContent.value = `Failed loading page: ${nomadnetPageDownload.failure_reason || "archive not found"}`;
                    return;
                }

                // ignore response if it's for a different page than currently requested/viewed
                // but allow responses for partial pages (they have registered callbacks)
                if (nodePagePath.value && responsePagePath !== nodePagePath.value) {
                    const callbackKey = getNomadnetPageDownloadCallbackKey(
                        nomadnetPageDownload.destination_hash,
                        nomadnetPageDownload.page_path
                    );
                    if (!nomadnetPageDownloadCallbacks.value[callbackKey]) {
                        return;
                    }
                }
                if (nomadnetPageDownload.status === "started") {
                    const startedCallbackKey = getNomadnetPageDownloadCallbackKey(
                        nomadnetPageDownload.destination_hash,
                        nomadnetPageDownload.page_path
                    );
                    const startedCallback = nomadnetPageDownloadCallbacks.value[startedCallbackKey];
                    const eventRequestId = json.request_id ?? nomadnetPageDownload.request_id;
                    if (!startedCallback) {
                        // The entry was removed before this transfer was
                        // tagged (cancelPageDownload with no download id).
                        // Cancel the orphaned backend transfer, but only
                        // for the page this instance is showing: started
                        // events are broadcast to every tab.
                        if (
                            pendingNomadPageCancelWithoutId.value &&
                            nodePagePath.value &&
                            responsePagePath === nodePagePath.value
                        ) {
                            pendingNomadPageCancelWithoutId.value = false;
                            WebSocketConnection.send(
                                JSON.stringify({
                                    type: "nomadnet.download.cancel",
                                    download_id: downloadId,
                                })
                            );
                        }
                        break;
                    }
                    if (startedCallback.cancelled) {
                        // Tombstone left for a sent-but-untagged request
                        // that was cancelled or replaced. This started is
                        // the orphaned transfer, so cancel it.
                        pendingNomadPageCancelWithoutId.value = false;
                        delete nomadnetPageDownloadCallbacks.value[startedCallbackKey];
                        WebSocketConnection.send(
                            JSON.stringify({
                                type: "nomadnet.download.cancel",
                                download_id: downloadId,
                            })
                        );
                        return;
                    }
                    if (
                        startedCallback.requestId != null &&
                        eventRequestId != null &&
                        String(startedCallback.requestId) !== String(eventRequestId)
                    ) {
                        // Started belongs to a request this key replaced.
                        // Its backend transfer is orphaned. Cancel it
                        // instead of tagging the new entry.
                        WebSocketConnection.send(
                            JSON.stringify({
                                type: "nomadnet.download.cancel",
                                download_id: downloadId,
                            })
                        );
                        return;
                    }
                    if (pendingNomadPageCancelWithoutId.value && startedCallback.primary) {
                        pendingNomadPageCancelWithoutId.value = false;
                        // Drop the entry rather than tagging it: a later
                        // started event for a replacement backend download
                        // must not resurrect a page the user cancelled.
                        startedCallback.cancelPendingSend?.();
                        delete nomadnetPageDownloadCallbacks.value[startedCallbackKey];
                        WebSocketConnection.send(
                            JSON.stringify({
                                type: "nomadnet.download.cancel",
                                download_id: downloadId,
                            })
                        );
                        return;
                    }
                    if (startedCallback.downloadId != null && startedCallback.downloadId !== downloadId) {
                        // Backend restarted this transfer after the entry
                        // was already tagged: stale attempt, cancel it.
                        WebSocketConnection.send(
                            JSON.stringify({
                                type: "nomadnet.download.cancel",
                                download_id: downloadId,
                            })
                        );
                        return;
                    }
                    // Tag the entry so a later cancelled event can purge it.
                    startedCallback.downloadId = downloadId;
                    // Partials must not steal currentPageDownloadId from the main page load.
                    if (startedCallback.primary) {
                        currentPageDownloadId.value = downloadId;
                    }
                    return;
                }
                if (nomadnetPageDownload.status === "phase") {
                    if (currentPageDownloadId.value !== downloadId) {
                        return;
                    }
                    if (nodePagePath.value && responsePagePath !== nodePagePath.value) {
                        return;
                    }
                    nodePageLoadPhase.value = nomadnetPageDownload.load_phase || null;
                    return;
                }

                // find download callbacks
                const callbackKey = getNomadnetPageDownloadCallbackKey(
                    nomadnetPageDownload.destination_hash,
                    nomadnetPageDownload.page_path
                );
                const nomadnetPageDownloadCallback = nomadnetPageDownloadCallbacks.value[callbackKey];

                // if no callback found for other statuses, return
                if (!nomadnetPageDownloadCallback) {
                    return;
                }
                if (nomadnetPageDownloadCallback.cancelled && downloadId !== currentPageDownloadId.value) {
                    // Tombstone for a sent-but-untagged request that was
                    // cancelled. Terminal events retire it. Progress means
                    // the transfer still runs and needs a cancel.
                    pendingNomadPageCancelWithoutId.value = false;
                    delete nomadnetPageDownloadCallbacks.value[callbackKey];
                    if (nomadnetPageDownload.status === "progress") {
                        WebSocketConnection.send(
                            JSON.stringify({
                                type: "nomadnet.download.cancel",
                                download_id: downloadId,
                            })
                        );
                    }
                    return;
                }

                // Drop events from a transfer this key replaced. Page
                // events echo the request_id we sent, and a tagged entry
                // must see its own download id.
                const pageEventRequestId = json.request_id ?? nomadnetPageDownload.request_id;
                if (
                    (nomadnetPageDownloadCallback.requestId != null &&
                        pageEventRequestId != null &&
                        String(nomadnetPageDownloadCallback.requestId) !== String(pageEventRequestId)) ||
                    (nomadnetPageDownloadCallback.downloadId != null &&
                        nomadnetPageDownloadCallback.downloadId !== downloadId)
                ) {
                    return;
                }

                // handle success
                if (nomadnetPageDownload.status === "success") {
                    if (nomadnetPageDownloadCallback.onSuccessCallback) {
                        nomadnetPageDownloadCallback.onSuccessCallback(nomadnetPageDownload.page_content);
                    }
                    delete nomadnetPageDownloadCallbacks.value[callbackKey];
                    if (currentPageDownloadId.value === downloadId) {
                        currentPageDownloadId.value = null;
                    }
                    return;
                }

                // handle failure
                if (nomadnetPageDownload.status === "failure" && nomadnetPageDownloadCallback.onFailureCallback) {
                    hasArchivesForCurrentPage.value = props.isPrivate ? false : nomadnetPageDownload.has_archives;
                    nomadnetPageDownloadCallback.onFailureCallback(nomadnetPageDownload.failure_reason);
                    delete nomadnetPageDownloadCallbacks.value[callbackKey];
                    delete nomadPageDownloadChunkBuffers.value[downloadId];
                    if (currentPageDownloadId.value === downloadId) {
                        currentPageDownloadId.value = null;
                    }
                    return;
                }

                // handle progress
                if (nomadnetPageDownload.status === "progress" && nomadnetPageDownloadCallback.onProgressCallback) {
                    nomadnetPageDownloadCallback.onProgressCallback(nomadnetPageDownload.progress);
                    return;
                }
                break;
            }
            case "nomadnet.file.download": {
                let nomadnetFileDownload = json.nomadnet_file_download;
                const downloadId = json.download_id;
                if (nomadDownloadsOwnsEvent(json)) {
                    break;
                }
                if (!ownsNomadFileDownloadEvent(nomadnetFileDownload, downloadId)) {
                    break;
                }
                if (nomadnetFileDownload.status === "chunk") {
                    appendDownloadChunk(nomadFileDownloadChunkBuffers.value, downloadId, nomadnetFileDownload);
                    break;
                }
                if (nomadnetFileDownload.status === "success" && nomadnetFileDownload.chunked) {
                    nomadnetFileDownload = {
                        ...nomadnetFileDownload,
                        file_bytes: consumeDownloadChunksAsBase64(nomadFileDownloadChunkBuffers.value, downloadId),
                    };
                }
                const imageId = nomadnetFileDownload.data?.image_id;
                if (imageId != null && nomadImageDownloadCallbacks.value[imageId]) {
                    const imageCallback = nomadImageDownloadCallbacks.value[imageId];
                    if (!ownsNomadImageDownloadEvent(nomadnetFileDownload, imageId)) {
                        return;
                    }
                    if (nomadnetFileDownload.status === "started") {
                        imageCallback.downloadId = downloadId;
                        return;
                    }
                    if (nomadnetFileDownload.status === "success" && imageCallback.onSuccessCallback) {
                        imageCallback.onSuccessCallback(
                            nomadnetFileDownload.file_name,
                            nomadnetFileDownload.file_bytes
                        );
                        delete nomadImageDownloadCallbacks.value[imageId];
                        return;
                    }
                    if (nomadnetFileDownload.status === "failure" && imageCallback.onFailureCallback) {
                        imageCallback.onFailureCallback(nomadnetFileDownload.failure_reason);
                        delete nomadImageDownloadCallbacks.value[imageId];
                        delete nomadFileDownloadChunkBuffers.value[downloadId];
                        return;
                    }
                    if (nomadnetFileDownload.status === "progress" && imageCallback.onProgressCallback) {
                        imageCallback.onProgressCallback(nomadnetFileDownload.progress);
                        return;
                    }
                }
                if (nomadnetFileDownload.status === "started") {
                    const fileCallbackKey = getNomadnetFileDownloadCallbackKey(
                        nomadnetFileDownload.destination_hash,
                        nomadnetFileDownload.file_path
                    );
                    const fileEntry = nomadnetFileDownloadCallbacks.value[fileCallbackKey];
                    if (!fileEntry) {
                        break;
                    }
                    const fileEventRequestId =
                        json.request_id ?? nomadnetFileDownload.request_id ?? nomadnetFileDownload.data?.request_id;
                    if (
                        (fileEntry.requestId != null &&
                            fileEventRequestId != null &&
                            String(fileEntry.requestId) !== String(fileEventRequestId)) ||
                        (fileEntry.downloadId != null && fileEntry.downloadId !== downloadId)
                    ) {
                        // Started belongs to a transfer this key replaced
                        // or to an older backend attempt. Cancel it so it
                        // cannot clobber the live download id.
                        WebSocketConnection.send(
                            JSON.stringify({
                                type: "nomadnet.download.cancel",
                                download_id: downloadId,
                            })
                        );
                        return;
                    }
                    fileEntry.downloadId = downloadId;
                    currentFileDownloadId.value = downloadId;
                    AndroidDownloadBridge.sessionStart(downloadId);
                    AndroidDownloadBridge.notifyProgress(downloadId, nomadDownloadFileName(nomadnetFileDownload), 0);
                    return;
                }

                // find download callbacks
                const fileCallbackKey = getNomadnetFileDownloadCallbackKey(
                    nomadnetFileDownload.destination_hash,
                    nomadnetFileDownload.file_path
                );
                const nomadnetFileDownloadCallback = nomadnetFileDownloadCallbacks.value[fileCallbackKey];
                if (!nomadnetFileDownloadCallback) {
                    return;
                }

                // Drop events from a transfer this key replaced. File
                // events echo the request_id we sent, and a tagged entry
                // must see its own download id.
                const fileResultRequestId =
                    json.request_id ?? nomadnetFileDownload.request_id ?? nomadnetFileDownload.data?.request_id;
                if (
                    (nomadnetFileDownloadCallback.requestId != null &&
                        fileResultRequestId != null &&
                        String(nomadnetFileDownloadCallback.requestId) !== String(fileResultRequestId)) ||
                    (nomadnetFileDownloadCallback.downloadId != null &&
                        nomadnetFileDownloadCallback.downloadId !== downloadId)
                ) {
                    return;
                }

                // handle success
                if (nomadnetFileDownload.status === "success" && nomadnetFileDownloadCallback.onSuccessCallback) {
                    nomadnetFileDownloadCallback.onSuccessCallback(
                        nomadnetFileDownload.file_name,
                        nomadnetFileDownload.file_bytes,
                        downloadId
                    );
                    AndroidDownloadBridge.sessionEnd(downloadId);
                    delete nomadnetFileDownloadCallbacks.value[fileCallbackKey];
                    if (currentFileDownloadId.value === downloadId) {
                        currentFileDownloadId.value = null;
                    }
                    return;
                }

                // handle failure
                if (nomadnetFileDownload.status === "failure" && nomadnetFileDownloadCallback.onFailureCallback) {
                    AndroidDownloadBridge.notifyFailed(downloadId, nomadDownloadFileName(nomadnetFileDownload));
                    AndroidDownloadBridge.sessionEnd(downloadId);
                    nomadnetFileDownloadCallback.onFailureCallback(nomadnetFileDownload.failure_reason);
                    delete nomadnetFileDownloadCallbacks.value[fileCallbackKey];
                    delete nomadFileDownloadChunkBuffers.value[downloadId];
                    if (currentFileDownloadId.value === downloadId) {
                        currentFileDownloadId.value = null;
                    }
                    return;
                }

                // handle progress
                if (nomadnetFileDownload.status === "progress" && nomadnetFileDownloadCallback.onProgressCallback) {
                    nomadnetFileDownloadCallback.onProgressCallback(nomadnetFileDownload.progress);
                    AndroidDownloadBridge.notifyProgress(
                        downloadId,
                        nomadDownloadFileName(nomadnetFileDownload),
                        nomadnetFileDownload.progress * 100
                    );
                    return;
                }
                break;
            }
            case "nomadnet.download.cancelled": {
                // handle download cancellation
                const downloadId = json.download_id;
                delete nomadPageDownloadChunkBuffers.value[downloadId];
                delete nomadFileDownloadChunkBuffers.value[downloadId];
                if (nomadDownloadsOwnsEvent(json)) {
                    break;
                }
                purgeDownloadCallbacksForId(downloadId);
                AndroidDownloadBridge.cancelNotification(downloadId);
                AndroidDownloadBridge.sessionEnd(downloadId);

                // clear page download if it matches
                if (currentPageDownloadId.value === downloadId) {
                    currentPageDownloadId.value = null;
                    pendingNomadPageCancelWithoutId.value = false;
                    applyPageDownloadCancelledUi();
                } else if (isCancelledPageContent(nodePageContent.value)) {
                    pendingNomadPageCancelWithoutId.value = false;
                }

                // clear file download if it matches
                if (currentFileDownloadId.value === downloadId) {
                    currentFileDownloadId.value = null;
                }
                break;
            }
            case "nomadnet.page.archives": {
                const currentRelativePath = nodePagePath.value?.includes(":")
                    ? nodePagePath.value.split(":").slice(1).join(":")
                    : nodePagePath.value;
                if (
                    selectedNode.value &&
                    json.destination_hash === selectedNode.value.destination_hash &&
                    (json.page_path === nodePagePath.value || json.page_path === currentRelativePath)
                ) {
                    pageArchives.value = json.archives;
                    isLoadingArchives.value = false;
                    if (pendingLoadLatestArchive.value) {
                        pendingLoadLatestArchive.value = false;
                        if (pageArchives.value.length > 0) {
                            loadArchivedPage(pageArchives.value[0].id);
                        } else {
                            ToastUtils.info(t("nomadnet.no_archives_for_this_page"));
                        }
                    }
                }
                break;
            }
            case "nomadnet.page.archive.added": {
                const currentRelativePath = nodePagePath.value?.includes(":")
                    ? nodePagePath.value.split(":").slice(1).join(":")
                    : nodePagePath.value;
                if (
                    selectedNode.value &&
                    json.destination_hash === selectedNode.value.destination_hash &&
                    (json.page_path === nodePagePath.value || json.page_path === currentRelativePath)
                ) {
                    ToastUtils.success(t("nomadnet.page_archived_successfully"));
                    fetchArchives();
                }
                break;
            }
        }
    }

    return {
        ownsNomadPageDownloadEvent,
        ownsNomadFileDownloadEvent,
        isCancelledPageContent,
        applyPageDownloadCancelledUi,
        applyNomadMicronDefaultEngine,
        scheduleProcessPartials,
        teardownMultilineExpansion,
        refreshMultilineExpansion,
        openNomadnetPopout,
        openNomadPageTranslation,
        checkIfSelectedNodeBlocked,
        shouldOpenInNewTab,
        emitOpenNode,
        onElementClick,
        onNomadAnnounceEvent,
        onWebsocketMessage,
        onNomadPageDownloadEvent,
        onNomadFileDownloadEvent,
        onNomadDownloadCancelledEvent,
        onNomadPageArchivesEvent,
        onNomadPageArchiveAddedEvent,
        _handleNomadWsPayload,
        __syncBindings,
    };
}
