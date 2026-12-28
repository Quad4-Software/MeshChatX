// SPDX-License-Identifier: 0BSD

import ToastUtils from "../../js/ToastUtils";
import WebSocketConnection from "../../js/WebSocketConnection";
import { nextTick } from "vue";
import { getNomadnetPageDownloadCallbackKey } from "../../js/nomadnet/nomadPageFormat.js";

export function useNomadArchives(options = {}) {
    let exposedSetupState;
    let cancelStaleImageDownloads;
    let clearPartials;
    let loadNodePage;
    let ownsNomadPageDownloadEvent;
    let parseNomadnetworkUrl;
    let retireNomadPageDownloadEntry;
    let purgeDownloadCallbacksForId;

    const {
        props,
        t,
        nodeViewerRoot,
        archiveAnchorDesktop,
        archiveAnchorMobile,
        selectedNode,
        isLoadingNodePage,
        nodePageRequestSequence,
        nodePagePath,
        nodePagePathUrlInput,
        nodePageContent,
        nodePageProgress,
        nodePageLoadPhase,
        pageLoadStartedAt,
        currentPageDownloadId,
        pendingNomadPageCancelWithoutId,
        pageRenderAborted,
        archiveDownloadSeq,
        pageArchives,
        isArchiveDropdownOpen,
        archiveDropdownStyle,
        isLoadingArchives,
        isShowingArchivedVersion,
        archivedAt,
        crashTabImages,
        isCrashTabRendering,
    } = options;

    function __syncBindings(o = options) {
        exposedSetupState = o.exposedSetupState;
        cancelStaleImageDownloads = o.cancelStaleImageDownloads;
        clearPartials = o.clearPartials;
        loadNodePage = o.loadNodePage;
        ownsNomadPageDownloadEvent = o.ownsNomadPageDownloadEvent;
        parseNomadnetworkUrl = o.parseNomadnetworkUrl;
        retireNomadPageDownloadEntry = o.retireNomadPageDownloadEntry;
        purgeDownloadCallbacksForId = o.purgeDownloadCallbacksForId;
    }
    __syncBindings();

    function toggleArchiveDropdown() {
        isArchiveDropdownOpen.value = !isArchiveDropdownOpen.value;
        if (isArchiveDropdownOpen.value) {
            fetchArchives();
            nextTick(() => positionArchiveDropdown());
        }
    }

    function positionArchiveDropdown() {
        const viewer = nodeViewerRoot.value;
        const anchor = [archiveAnchorMobile.value, archiveAnchorDesktop.value].find(
            (el) => el && el.offsetParent !== null
        );
        if (!viewer || !anchor) {
            return;
        }
        const viewerRect = viewer.getBoundingClientRect();
        const anchorRect = anchor.getBoundingClientRect();
        archiveDropdownStyle.value = {
            top: `${anchorRect.bottom - viewerRect.top + 8}px`,
            right: `${Math.max(8, viewerRect.right - anchorRect.right)}px`,
        };
    }

    function fetchArchives() {
        if (props.isPrivate) {
            pageArchives.value = [];
            isLoadingArchives.value = false;
            return;
        }
        if (!selectedNode.value || !nodePagePath.value) return;
        const parsed = parseNomadnetworkUrl(nodePagePath.value);
        if (!parsed) return;
        isLoadingArchives.value = true;
        const sent = WebSocketConnection.send(
            JSON.stringify({
                type: "nomadnet.page.archives.get",
                destination_hash: selectedNode.value.destination_hash,
                page_path: parsed.path,
            })
        );
        if (!sent) {
            isLoadingArchives.value = false;
        }
    }

    function loadArchivedPage(archiveId) {
        if (props.isPrivate) {
            return;
        }
        isArchiveDropdownOpen.value = false;

        // Same teardown as loadNodePage so an in-flight page load cannot
        // overwrite the archived content, and partial refresh timers do
        // not keep arming mesh downloads into the archived frame.
        nodePageRequestSequence.value += 1;
        pendingNomadPageCancelWithoutId.value = false;
        pageRenderAborted.value = false;
        isCrashTabRendering.value = false;
        clearPartials();
        cancelStaleImageDownloads();
        crashTabImages.value = [];
        const parsedCurrent = parseNomadnetworkUrl(nodePagePath.value || "");
        const currentDh = parsedCurrent?.destination_hash || selectedNode.value?.destination_hash;
        const currentPath = parsedCurrent?.path;
        if (currentDh && currentPath) {
            retireNomadPageDownloadEntry(getNomadnetPageDownloadCallbackKey(currentDh, currentPath));
        }
        const previousDownloadId = currentPageDownloadId.value;
        if (previousDownloadId !== null) {
            currentPageDownloadId.value = null;
            purgeDownloadCallbacksForId(previousDownloadId);
            WebSocketConnection.send(
                JSON.stringify({
                    type: "nomadnet.download.cancel",
                    download_id: previousDownloadId,
                })
            );
        }
        isLoadingNodePage.value = true;
        isShowingArchivedVersion.value = false;
        archivedAt.value = null;
        nodePageProgress.value = 0;
        pageLoadStartedAt.value = Date.now();
        nodePageLoadPhase.value = null;
        const archive = pageArchives.value.find((a) => a.id === archiveId);
        if (archive) {
            nodePagePath.value = `${archive.destination_hash}:${archive.page_path}`;
            nodePagePathUrlInput.value = nodePagePath.value;
        }

        // Own the reply even when the local archive list is empty or stale.
        // Without this, ownsNomadPageDownloadEvent rejects path-mismatched
        // archive payloads and isLoadingNodePage stays true forever.
        archiveDownloadSeq.value += 1;
        const downloadId = -archiveDownloadSeq.value;
        currentPageDownloadId.value = downloadId;
        const sent = WebSocketConnection.send(
            JSON.stringify({
                type: "nomadnet.page.archive.load",
                archive_id: archiveId,
                download_id: downloadId,
            })
        );
        if (sent === false) {
            isLoadingNodePage.value = false;
            nodePageLoadPhase.value = null;
            currentPageDownloadId.value = null;
            ToastUtils.error(t("nomadnet.tab_restore_failed"));
        }
    }

    function manualArchive() {
        if (props.isPrivate) {
            ToastUtils.info(t("nomadnet.private_browsing_hint"));
            return;
        }
        if (!selectedNode.value || !nodePagePath.value || !nodePageContent.value) return;
        ToastUtils.info(t("nomadnet.archiving_page"));
        const parsed = parseNomadnetworkUrl(nodePagePath.value);
        if (!parsed) return;
        WebSocketConnection.send(
            JSON.stringify({
                type: "nomadnet.page.archive.add",
                destination_hash: selectedNode.value.destination_hash,
                page_path: parsed.path,
                content: nodePageContent.value,
            })
        );
    }

    return {
        toggleArchiveDropdown,
        positionArchiveDropdown,
        fetchArchives,
        loadArchivedPage,
        manualArchive,
        __syncBindings,
    };
}
