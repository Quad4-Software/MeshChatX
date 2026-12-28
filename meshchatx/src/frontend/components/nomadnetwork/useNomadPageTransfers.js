// SPDX-License-Identifier: 0BSD

import ToastUtils from "../../js/ToastUtils";
import WebSocketConnection from "../../js/WebSocketConnection";
import LiveTransport from "../../js/liveTransport.js";
import {
    abandonNomadDownload,
    displayDownloadEta,
    formatDownloadEta,
    nomadDownloads,
    startNomadDownload,
} from "../../js/nomadnet/nomadDownloadsManager.js";
import {
    getNomadnetFileDownloadCallbackKey,
    getNomadnetPageDownloadCallbackKey,
    isFailedPageContent,
} from "../../js/nomadnet/nomadPageFormat.js";

export function useNomadPageTransfers(options = {}) {
    let exposedSetupState;
    let cancelCrashTabRender;
    let applyPageDownloadCancelledUi;
    let parseNomadnetworkUrl;

    const {
        props,
        t,
        selectedNode,
        isLoadingNodePage,
        nodePageRequestSequence,
        nodePagePath,
        nodePageContent,
        nodePageLoadPhase,
        currentPageDownloadId,
        pendingNomadPageCancelWithoutId,
        nomadRequestSeq,
        currentFileDownloadId,
        nomadnetPageDownloadCallbacks,
        nomadnetFileDownloadCallbacks,
        nomadImageDownloadCallbacks,
    } = options;

    function __syncBindings(o = options) {
        exposedSetupState = o.exposedSetupState;
        cancelCrashTabRender = o.cancelCrashTabRender;
        applyPageDownloadCancelledUi = o.applyPageDownloadCancelledUi;
        parseNomadnetworkUrl = o.parseNomadnetworkUrl;
    }
    __syncBindings();

    function downloadNomadNetFile(
        destinationHash,
        filePath,
        data,
        onSuccessCallback,
        onFailureCallback,
        onProgressCallback
    ) {
        try {
            // set callbacks for nomadnet filePath download
            const callbackKey = getNomadnetFileDownloadCallbackKey(destinationHash, filePath);
            const previous = nomadnetFileDownloadCallbacks.value[callbackKey];
            // The replaced entry may have an in-flight backend transfer;
            // cancel it or its late events can tag or fail the
            // replacement download.
            if (previous && previous.downloadId != null) {
                WebSocketConnection.send(
                    JSON.stringify({
                        type: "nomadnet.download.cancel",
                        download_id: previous.downloadId,
                    })
                );
                if (currentFileDownloadId.value === previous.downloadId) {
                    currentFileDownloadId.value = null;
                }
            }
            // The backend echoes request_id on every event for this
            // transfer, letting the handlers drop events from a
            // superseded request for the same file.
            const requestId = data && data.request_id != null ? data.request_id : `nf-${++nomadRequestSeq.value}`;
            const entry = {
                onSuccessCallback: onSuccessCallback,
                onFailureCallback: onFailureCallback,
                onProgressCallback: onProgressCallback,
                requestId: requestId,
            };
            nomadnetFileDownloadCallbacks.value[callbackKey] = entry;

            // ask reticulum to download file from nomadnet
            const payload = {
                type: "nomadnet.file.download",
                request_id: requestId,
                nomadnet_file_download: {
                    destination_hash: destinationHash,
                    file_path: filePath,
                    private: Boolean(props.isPrivate),
                },
            };
            if (data != null) {
                payload.nomadnet_file_download.data = data;
            }
            const payloadStr = JSON.stringify(payload);
            if (!WebSocketConnection.send(payloadStr)) {
                delete nomadnetFileDownloadCallbacks.value[callbackKey];
                if (onFailureCallback) {
                    onFailureCallback(t("nomadnet.websocket_not_connected"));
                }
            } else {
                // kept so resendInFlightNomadDownloads() can re-issue
                // this request after a websocket reconnect
                entry.payload = payloadStr;
                entry.sent = true;
            }
        } catch (e) {
            console.error(e);
        }
    }

    function downloadNomadNetPage(
        destinationHash,
        pagePath,
        fieldData,
        onSuccessCallback,
        onFailureCallback,
        onProgressCallback,
        options = {}
    ) {
        const primary = options.primary === true;
        const callbackKey = getNomadnetPageDownloadCallbackKey(destinationHash, pagePath);
        const previous = nomadnetPageDownloadCallbacks.value[callbackKey];
        if (previous && typeof previous.cancelPendingSend === "function") {
            previous.cancelPendingSend();
        }
        // The replaced entry may have an in-flight backend transfer;
        // cancel it or its late events can tag or fail the replacement
        // download.
        if (previous && previous.downloadId != null) {
            WebSocketConnection.send(
                JSON.stringify({
                    type: "nomadnet.download.cancel",
                    download_id: previous.downloadId,
                })
            );
            if (currentPageDownloadId.value === previous.downloadId) {
                currentPageDownloadId.value = null;
            }
        }

        // The backend echoes request_id on every event for this
        // transfer, letting the handlers drop events from a superseded
        // request for the same page.
        const requestId = `np-${++nomadRequestSeq.value}`;
        const payload = JSON.stringify({
            type: "nomadnet.page.download",
            request_id: requestId,
            nomadnet_page_download: {
                destination_hash: destinationHash,
                page_path: pagePath,
                field_data: fieldData,
                private: Boolean(props.isPrivate),
            },
        });
        let pendingTimer = null;
        let onWsRetry = null;
        let pendingCancelled = false;
        const requestToken = Symbol("nomad-page-download");
        const cancelPendingSend = () => {
            pendingCancelled = true;
            if (pendingTimer != null) {
                clearTimeout(pendingTimer);
                pendingTimer = null;
            }
            if (onWsRetry) {
                LiveTransport.off("connected", onWsRetry);
                LiveTransport.off("ready", onWsRetry);
                onWsRetry = null;
            }
        };
        const entry = {
            onSuccessCallback: onSuccessCallback,
            onFailureCallback: onFailureCallback,
            onProgressCallback: onProgressCallback,
            primary,
            requestId,
            requestToken,
            cancelPendingSend,
        };
        nomadnetPageDownloadCallbacks.value[callbackKey] = entry;
        const isCurrentEntry = () => {
            const current = nomadnetPageDownloadCallbacks.value[callbackKey];
            return Boolean(current) && current.requestToken === requestToken && !pendingCancelled;
        };
        const failNotConnected = () => {
            const stillCurrent = nomadnetPageDownloadCallbacks.value[callbackKey]?.requestToken === requestToken;
            cancelPendingSend();
            if (!stillCurrent) {
                return;
            }
            delete nomadnetPageDownloadCallbacks.value[callbackKey];
            const reason = typeof t === "function" ? t("nomadnet.websocket_not_connected") : "websocket_not_connected";
            if (onFailureCallback) {
                onFailureCallback(reason);
                return;
            }
            if (primary && isLoadingNodePage.value) {
                isLoadingNodePage.value = false;
                nodePageLoadPhase.value = null;
                currentPageDownloadId.value = null;
                nodePageContent.value = `Failed loading page: ${reason}`;
                ToastUtils.error(t("nomadnet.failed_to_load_page"));
            }
        };
        const trySend = () => {
            if (WebSocketConnection.send(payload)) {
                // kept so resendInFlightNomadDownloads() can re-issue
                // this request after a websocket reconnect
                entry.payload = payload;
                entry.sent = true;
                cancelPendingSend();
                return true;
            }
            return false;
        };
        try {
            if (trySend()) {
                return;
            }
            // Bootstrap / reconnect race: queue until the socket is usable.
            onWsRetry = () => {
                if (!isCurrentEntry()) {
                    cancelPendingSend();
                    return;
                }
                if (!trySend()) {
                    failNotConnected();
                }
            };
            LiveTransport.on("connected", onWsRetry);
            LiveTransport.on("ready", onWsRetry);
            pendingTimer = setTimeout(() => {
                pendingTimer = null;
                if (!isCurrentEntry()) {
                    cancelPendingSend();
                    return;
                }
                if (typeof LiveTransport.isOpen === "function" && LiveTransport.isOpen()) {
                    onWsRetry();
                    return;
                }
                failNotConnected();
            }, 20000);
        } catch (e) {
            console.error(e);
            failNotConnected();
        }
    }

    function cancelPageDownload() {
        if (!isLoadingNodePage.value && currentPageDownloadId.value === null) {
            cancelCrashTabRender();
            return;
        }
        const downloadId = currentPageDownloadId.value;
        const parsed = parseNomadnetworkUrl(nodePagePath.value || "");
        const dh = parsed?.destination_hash || selectedNode.value?.destination_hash;
        const pathPart = parsed?.path;
        if (dh && pathPart) {
            const key = getNomadnetPageDownloadCallbackKey(dh, pathPart);
            retireNomadPageDownloadEntry(key);
        }
        nodePageRequestSequence.value += 1;
        if (downloadId !== null) {
            pendingNomadPageCancelWithoutId.value = false;
            currentPageDownloadId.value = null;
            purgeDownloadCallbacksForId(downloadId);
            WebSocketConnection.send(
                JSON.stringify({
                    type: "nomadnet.download.cancel",
                    download_id: downloadId,
                })
            );
        } else {
            pendingNomadPageCancelWithoutId.value = true;
        }
        applyPageDownloadCancelledUi();
    }

    function retireNomadPageDownloadEntry(key) {
        const entry = nomadnetPageDownloadCallbacks.value[key];
        if (!entry) {
            return;
        }
        entry.cancelPendingSend?.();
        if (entry.sent && entry.downloadId == null) {
            nomadnetPageDownloadCallbacks.value[key] = {
                cancelled: true,
            };
        } else {
            delete nomadnetPageDownloadCallbacks.value[key];
        }
    }

    function purgeDownloadCallbacksForId(downloadId) {
        if (downloadId == null) {
            return;
        }
        for (const map of [
            nomadnetPageDownloadCallbacks.value,
            nomadnetFileDownloadCallbacks.value,
            nomadImageDownloadCallbacks.value,
        ]) {
            for (const [key, entry] of Object.entries(map || {})) {
                if (entry && entry.downloadId === downloadId) {
                    entry.cancelPendingSend?.();
                    delete map[key];
                    if (map === nomadImageDownloadCallbacks.value) {
                        dropNomadImageFileCallback(entry);
                    }
                }
            }
        }
    }

    function dropNomadImageFileCallback(context) {
        if (!context) {
            return;
        }
        const fileKey = getNomadnetFileDownloadCallbackKey(context.destinationHash, context.filePath);
        const fileEntry = nomadnetFileDownloadCallbacks.value[fileKey];
        if (fileEntry && (fileEntry.requestId == null || fileEntry.requestId === context.requestId)) {
            delete nomadnetFileDownloadCallbacks.value[fileKey];
        }
    }

    function downloadPhaseLabel(phase) {
        if (phase === "finding_path") {
            return t("nomadnet.load_phase_finding_path");
        }
        if (phase === "establishing_link") {
            return t("nomadnet.load_phase_establishing_link");
        }
        if (phase === "requesting_page") {
            return t("nomadnet.download_phase_requesting");
        }
        if (phase === "transferring") {
            return t("nomadnet.download_phase_transferring");
        }
        return "";
    }

    function downloadEtaLabel(item) {
        const eta = displayDownloadEta(item, nomadDownloads.now);
        if (eta == null) {
            return downloadPhaseLabel(item?.phase) || t("nomadnet.download_time_unknown");
        }
        return t("nomadnet.download_time_left", {
            time: formatDownloadEta(eta),
        });
    }

    function releasePageOwnedFileTransfers() {
        for (const entry of Object.values(nomadnetFileDownloadCallbacks.value || {})) {
            if (!entry || entry.cancelled) {
                continue;
            }
            if (entry.sent || entry.downloadId != null) {
                abandonNomadDownload(entry.requestId, entry.downloadId);
            }
        }
        nomadnetFileDownloadCallbacks.value = {};
        currentFileDownloadId.value = null;
    }
    return {
        downloadNomadNetFile,
        downloadNomadNetPage,
        cancelPageDownload,
        retireNomadPageDownloadEntry,
        purgeDownloadCallbacksForId,
        dropNomadImageFileCallback,
        downloadPhaseLabel,
        downloadEtaLabel,
        releasePageOwnedFileTransfers,
        __syncBindings,
    };
}
