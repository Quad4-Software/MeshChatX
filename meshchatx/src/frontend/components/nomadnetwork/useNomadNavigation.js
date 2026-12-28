// SPDX-License-Identifier: 0BSD

import DialogUtils from "../../js/DialogUtils";
import DownloadUtils from "../../js/DownloadUtils";
import LinkUtils from "../../js/LinkUtils";
import MicronParser from "../../js/MicronParser";
import ToastUtils from "../../js/ToastUtils";
import Utils from "../../js/Utils";
import WebSocketConnection from "../../js/WebSocketConnection";
import LiveTransport from "../../js/liveTransport.js";
import { renderNomadPageByPath } from "../../js/NomadPageRenderer";
import { apiPath } from "../../js/constants";
import { openAppContextMenuUnlessTextSelection } from "../../js/contextMenuUtils.js";
import { getNomadDisplayMode, setNomadDisplayMode } from "../../js/nomadDisplayMode.js";
import {
    NAV_PULL_MAX_PX,
    NAV_PULL_TRIGGER_PX,
    NAV_SWIPE_BACK_MAX_PX,
    NAV_SWIPE_BACK_TRIGGER_PX,
    NAV_SWIPE_EDGE_PX,
    computeNavPullDistance,
    computeNavSwipeBackDistance,
    isNavSwipeBackMotion,
} from "../../js/nomadNavGestures.js";
import { resolveFavouriteUpsertDisplayName } from "../../js/nomadUnknownNodeName.js";
import {
    abandonNomadDownload,
    displayDownloadEta,
    formatDownloadEta,
    nomadDownloads,
    startNomadDownload,
} from "../../js/nomadnet/nomadDownloadsManager.js";
import { captureHistoryPosition } from "../../js/nomadnet/nomadHistoryBack.js";
import {
    getNomadnetFileDownloadCallbackKey,
    getNomadnetPageDownloadCallbackKey,
    isFailedPageContent,
} from "../../js/nomadnet/nomadPageFormat.js";
import { getDestinationPath, runDestinationPathFinder } from "../../js/reticulumPathfinding.js";
import { nextTick } from "vue";
import { useNomadNavigationUrl } from "./useNomadNavigationUrl.js";
import { useNomadNavigationGestures } from "./useNomadNavigationGestures.js";
import { useNomadStandaloneMenus } from "./useNomadStandaloneMenus.js";
import { useNomadArchives } from "./useNomadArchives.js";
import { useNomadPageTransfers } from "./useNomadPageTransfers.js";

export function useNomadNavigation(options = {}) {
    let exposedSetupState;
    let _startedWithDestination;
    let addFavourite;
    let applyPageDownloadCancelledUi;
    let cancelStaleImageDownloads;
    let clearPartials;
    let emitOpenNode;
    let getFavourites;
    let isCancelledPageContent;
    let isFavourite;
    let loadNodePage;
    let ownsNomadPageDownloadEvent;
    let removeFavourite;
    let resolveNodeForHash;
    let shouldOpenInNewTab;
    let defaultNodePagePath;
    let isPopoutMode;
    let nomadMicronWasmActive;
    let nomadRenderOptions;
    let nomadRenderedShellFullBleed;

    const {
        props,
        emit,
        t,
        currentRoute,
        currentRouter,
        nomadPageRoot,
        nodeViewerRoot,
        archiveAnchorDesktop,
        archiveAnchorMobile,
        crashTab,
        nodes,
        resolveNomadBrowserTabActions,
        selectedNode,
        selectedNodePath,
        favourites,
        isLoadingNodePage,
        isShowingNodePageSource,
        nomadDisplayMode,
        nodePageRequestSequence,
        nodePagePath,
        nodePagePathUrlInput,
        emptyNomadUrlInput,
        nodePageContent,
        nodePageProgress,
        nodePageLoadPhase,
        pageLoadStartedAt,
        nodePagePathHistory,
        historyPosition,
        currentPageDownloadId,
        pendingNomadPageCancelWithoutId,
        pageRenderAborted,
        nomadRequestSeq,
        archiveDownloadSeq,
        pageDownloadIds,
        currentFileDownloadId,
        nomadnetPageDownloadCallbacks,
        nomadnetFileDownloadCallbacks,
        pageArchives,
        isArchiveDropdownOpen,
        archiveDropdownStyle,
        navTouchStartX,
        navTouchStartY,
        navTouchStartScrollTop,
        navSwipeEdgeActive,
        navSwipeBackDistance,
        navPullDistance,
        isLoadingArchives,
        hasArchivesForCurrentPage,
        isShowingArchivedVersion,
        archivedAt,
        pagePartials,
        crashTabImages,
        nomadImageDownloadCallbacks,
        isCrashTabRendering,
        pathfinderInProgress,
        pendingLoadLatestArchive,
        standaloneContextMenu,
    } = options;

    let nomadMenus = null;
    let nomadArchives = null;
    let nomadTransfers = null;

    function __syncBindings(o = options) {
        exposedSetupState = o.exposedSetupState;
        _startedWithDestination = o._startedWithDestination;
        addFavourite = o.addFavourite;
        applyPageDownloadCancelledUi = o.applyPageDownloadCancelledUi;
        cancelStaleImageDownloads = o.cancelStaleImageDownloads;
        clearPartials = o.clearPartials;
        emitOpenNode = o.emitOpenNode;
        getFavourites = o.getFavourites;
        isCancelledPageContent = o.isCancelledPageContent;
        isFavourite = o.isFavourite;
        loadNodePage = o.loadNodePage;
        ownsNomadPageDownloadEvent = o.ownsNomadPageDownloadEvent;
        removeFavourite = o.removeFavourite;
        resolveNodeForHash = o.resolveNodeForHash;
        shouldOpenInNewTab = o.shouldOpenInNewTab;
        defaultNodePagePath = o.defaultNodePagePath;
        isPopoutMode = o.isPopoutMode;
        nomadMicronWasmActive = o.nomadMicronWasmActive;
        nomadRenderOptions = o.nomadRenderOptions;
        nomadRenderedShellFullBleed = o.nomadRenderedShellFullBleed;
        if (nomadMenus) {
            nomadMenus.__syncBindings(o);
            nomadArchives.__syncBindings(o);
            nomadTransfers.__syncBindings(o);
        }
    }
    __syncBindings();

    nomadMenus = useNomadStandaloneMenus(options);
    Object.assign(options, nomadMenus);
    nomadArchives = useNomadArchives(options);
    Object.assign(options, nomadArchives);
    nomadTransfers = useNomadPageTransfers(options);
    Object.assign(options, nomadTransfers);

    function cancelPageDownload() {
        return nomadTransfers.cancelPageDownload();
    }
    function fetchArchives() {
        return nomadArchives.fetchArchives();
    }
    function loadArchivedPage(archiveId) {
        return nomadArchives.loadArchivedPage(archiveId);
    }

    function renderPageContent(path, content) {
        // Used for partials and tests. Full page paint runs in NomadCrashTab.
        if (!isShowingNodePageSource.value) {
            const [pagePathWithoutData] = path.split("`");
            return renderNomadPageByPath(
                pagePathWithoutData,
                content,
                pagePartials.value,
                MicronParser,
                nomadRenderOptions.value
            );
        }
        return String(content ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    function cancelCrashTabRender() {
        const crashTab = crashTab.value;
        if (crashTab && typeof crashTab.abortRender === "function") {
            crashTab.abortRender();
        }
        isCrashTabRendering.value = false;
    }

    function cancelPageBusy() {
        if (isLoadingNodePage.value) {
            cancelPageDownload();
            return;
        }
        if (isCrashTabRendering.value) {
            cancelCrashTabRender();
        }
    }

    function onCrashTabRenderStarted() {
        isCrashTabRendering.value = true;
    }

    function onCrashTabRenderDone() {
        isCrashTabRendering.value = false;
        ToastUtils.dismiss("nomad-crash-tab-hung");
    }

    function beginCrashTabRenderWait() {
        if (
            nodePageContent.value &&
            !isFailedPageContent(nodePageContent.value) &&
            !isCancelledPageContent(nodePageContent.value)
        ) {
            isCrashTabRendering.value = true;
        }
    }

    function onCrashTabAborted() {
        isCrashTabRendering.value = false;
        pageRenderAborted.value = true;
        ToastUtils.dismiss("nomad-crash-tab-hung");
        ToastUtils.info(t("nomadnet.crash_tab_render_cancelled"));
    }

    function retryCrashTabRender() {
        pageRenderAborted.value = false;
        isCrashTabRendering.value = true;
        ToastUtils.dismiss("nomad-crash-tab-hung");
    }

    function onNomadDisplayModeChanged(event) {
        nomadDisplayMode.value = (event && event.detail) || getNomadDisplayMode();
    }

    function toggleNomadDisplayMode() {
        nomadDisplayMode.value = setNomadDisplayMode(nomadDisplayMode.value === "fit" ? "scroll" : "fit");
    }

    function toggleNodePageSource() {
        isShowingNodePageSource.value = !isShowingNodePageSource.value;
    }

    function showPageSource() {
        if (!nodePagePath.value) {
            ToastUtils.warning(t("nomadnet.view_source_unavailable"));
            return false;
        }
        isShowingNodePageSource.value = true;
        return true;
    }

    async function reloadNodePage() {
        // reload current node page without adding to history and without using cache
        (exposedSetupState?.onNodePageUrlClick ?? onNodePageUrlClick)(nodePagePath.value, null, false, false);
    }

    async function runPathFinderQuickRequest() {
        const hash = selectedNode.value?.destination_hash;
        if (!hash || pathfinderInProgress.value) return;
        pathfinderInProgress.value = true;
        try {
            await runDestinationPathFinder(window.api, hash, "quick");
            ToastUtils.success(t("nomadnet.path_finder_request_sent"));
            await (exposedSetupState?.reloadNodePage ?? reloadNodePage)();
        } catch (e) {
            console.error("path finder quick request failed", e);
            ToastUtils.error(t("nomadnet.path_finder_failed"));
        } finally {
            pathfinderInProgress.value = false;
        }
    }

    async function runPathFinderForceFind() {
        const hash = selectedNode.value?.destination_hash;
        if (!hash || pathfinderInProgress.value) return;
        pathfinderInProgress.value = true;
        try {
            const { path } = await runDestinationPathFinder(window.api, hash, "force", {
                forceTimeout: 15,
            });
            if (path) {
                ToastUtils.success(t("nomadnet.path_finder_found"));
                await (exposedSetupState?.reloadNodePage ?? reloadNodePage)();
            } else {
                ToastUtils.error(t("nomadnet.path_finder_not_found"));
            }
        } catch (e) {
            console.error("path finder force find failed", e);
            ToastUtils.error(t("nomadnet.path_finder_failed"));
        } finally {
            pathfinderInProgress.value = false;
        }
    }

    async function runPathFinderDropAndRequest() {
        const hash = selectedNode.value?.destination_hash;
        if (!hash || pathfinderInProgress.value) return;
        pathfinderInProgress.value = true;
        try {
            await runDestinationPathFinder(window.api, hash, "drop_then_request", {
                onDropPathError: (e) => console.warn("drop-path failed (continuing)", e),
            });
            ToastUtils.success(t("nomadnet.path_finder_dropped_and_requested"));
            await (exposedSetupState?.reloadNodePage ?? reloadNodePage)();
        } catch (e) {
            console.error("path finder drop+request failed", e);
            ToastUtils.error(t("nomadnet.path_finder_failed"));
        } finally {
            pathfinderInProgress.value = false;
        }
    }

    function loadLatestArchiveSnapshot() {
        if (props.isPrivate) {
            return;
        }
        if (pageArchives.value && pageArchives.value.length > 0) {
            loadArchivedPage(pageArchives.value[0].id);
            return;
        }
        pendingLoadLatestArchive.value = true;
        fetchArchives();
        ToastUtils.info(t("nomadnet.path_finder_archive_loading"));
    }

    async function loadPreviousNodePage() {
        // get the previous path from history, or do nothing
        const previousNodePagePath = nodePagePathHistory.value.pop();
        if (!previousNodePagePath) {
            return;
        }

        // load the page
        (exposedSetupState?.onNodePageUrlClick ?? onNodePageUrlClick)(previousNodePagePath, null, null, true);
    }

    function rememberHistoryPosition() {
        historyPosition.value = captureHistoryPosition(historyPosition.value);
    }

    function hasNomadBackTarget() {
        if (nodePagePathHistory.value.length > 0) {
            return true;
        }
        if (selectedNode.value) {
            return true;
        }
        return Boolean((props.destinationHash || "").trim());
    }

    function consumeNomadBack() {
        if (nodePagePathHistory.value.length > 0) {
            (exposedSetupState?.loadPreviousNodePage ?? loadPreviousNodePage)();
            return;
        }
        returnToNomadAnnounces();
    }

    function returnToNomadAnnounces() {
        // The close button drops a tab that was opened on a node. System
        // back should land on the announce list instead.
        const startedOnNode = _startedWithDestination;
        _startedWithDestination = false;
        onCloseNodeViewer();
        _startedWithDestination = startedOnNode;
    }
    const nomadUrlNavigation = useNomadNavigationUrl({
        ...options,
        getExposedSetupState: () => exposedSetupState,
        getDefaultNodePagePath: () => defaultNodePagePath,
        getResolveNodeForHash: () => resolveNodeForHash,
        getIsPopoutMode: () => isPopoutMode,
        loadNodePage,
    });
    const { parseNomadnetworkUrl, onNodePageUrlClick } = nomadUrlNavigation;
    Object.assign(options, { parseNomadnetworkUrl, onNodePageUrlClick });
    nomadMenus.__syncBindings(options);
    nomadArchives.__syncBindings(options);
    nomadTransfers.__syncBindings(options);

    function onNodeClick(node) {
        const hash = node?.destination_hash;
        const resolved = hash ? resolveNodeForHash(hash) : node;
        const title =
            resolved?.custom_display_name ||
            resolved?.display_name ||
            node?.custom_display_name ||
            node?.display_name ||
            null;
        if (shouldOpenInNewTab(hash, {})) {
            emitOpenNode(hash, defaultNodePagePath.value, title, {
                activate: true,
            });
            return;
        }
        selectedNode.value = resolved || node;
        const pagePath =
            typeof defaultNodePagePath?.value === "string" && defaultNodePagePath.value
                ? defaultNodePagePath.value
                : "/page/index.mu";
        (exposedSetupState?.loadNodePage ?? loadNodePage)(hash, pagePath);
    }

    async function onRenameFavourite(favourite) {
        // ask user for new display name
        const displayName = await DialogUtils.prompt(t("nomadnet.rename_favourite"));
        if (displayName == null) {
            return;
        }
        const trimmed = typeof displayName === "string" ? displayName.trim() : "";
        if (!trimmed) {
            return;
        }
        try {
            // rename on server
            await window.api.post(apiPath(`/favourites/${favourite.destination_hash}/rename`), {
                display_name: trimmed,
            });

            // reload favourites
            await getFavourites();
            const dh = favourite.destination_hash;
            if (nodes.value[dh]) {
                nodes.value[dh] = {
                    ...nodes.value[dh],
                    custom_display_name: trimmed,
                    display_name: trimmed,
                };
            }
            if (selectedNode.value?.destination_hash === dh) {
                selectedNode.value = {
                    ...selectedNode.value,
                    custom_display_name: trimmed,
                    display_name: trimmed,
                };
            }
        } catch (e) {
            console.log(e);
            ToastUtils.error(t("nomadnet.failed_rename_favourite"));
        }
    }

    async function onRemoveFavourite(favourite) {
        // ask user to confirm
        if (!(await DialogUtils.confirm(t("nomadnet.remove_favourite_confirm")))) {
            return;
        }
        removeFavourite(favourite);
    }

    function onCloseNodeViewer() {
        // clear selected node
        selectedNode.value = null;
        if (props.embedded) {
            if (_startedWithDestination) {
                emit("close-tab");
                return;
            }
            // A browse tab keeps its list context. Emitting navigate with
            // an empty hash resets the tab state instead of destroying it.
            emit("navigate", {
                destinationHash: "",
                pagePath: "",
                title: "",
            });
            return;
        }
        if (isPopoutMode.value) {
            window.close();
            return;
        }

        // update current route
        const routeName = isPopoutMode.value ? "nomadnetwork-popout" : "nomadnetwork";
        const routeOptions = {
            name: routeName,
        };
        if (!isPopoutMode.value && currentRoute()?.query) {
            routeOptions.query = {
                ...currentRoute().query,
            };
        }
        currentRouter().replace(routeOptions);
    }

    let pathRequest = 0;

    async function getNodePath(destinationHash) {
        if (selectedNode.value?.destination_hash !== destinationHash) return;
        const request = ++pathRequest;
        selectedNodePath.value = null;
        try {
            const response = await getDestinationPath(window.api, destinationHash, {});
            if (request !== pathRequest || selectedNode.value?.destination_hash !== destinationHash) return;
            selectedNodePath.value = response.data.path;
        } catch (e) {
            console.log(e);
        }
    }

    async function identify(destinationHash) {
        await toggleIdentifyOnConnect(destinationHash);
    }

    async function toggleIdentifyOnConnect(destinationHash) {
        if (props.isPrivate) {
            ToastUtils.info(t("nomadnet.private_browsing_hint"));
            return;
        }
        if (!destinationHash) {
            return;
        }
        const currentlyOn = favourites.value.some(
            (favourite) => favourite.destination_hash === destinationHash && Boolean(favourite.identify_on_connect)
        );
        const enable = !currentlyOn;
        try {
            if (enable) {
                if (!(await DialogUtils.confirm(t("nomadnet.identify_confirm")))) {
                    return;
                }
            }
            const node = selectedNode.value?.destination_hash === destinationHash ? selectedNode.value : null;
            const existing = favourites.value.find((favourite) => favourite.destination_hash === destinationHash);
            const displayName = resolveFavouriteUpsertDisplayName(
                node ||
                    existing || {
                        destination_hash: destinationHash,
                    },
                existing,
                t("nomadnet.unknown_node")
            );
            await window.api.post(apiPath(`/favourites/${destinationHash}/identify-on-connect`), {
                enabled: enable,
                display_name: displayName,
                aspect: "nomadnetwork.node",
            });
            await getFavourites();
            if (enable) {
                (exposedSetupState?.reloadNodePage ?? reloadNodePage)();
            }
        } catch (e) {
            ToastUtils.error(e.response?.data?.message ?? t("nomadnet.identify_on_connect_failed"));
        }
    }

    const nomadGestures = useNomadNavigationGestures({
        ...options,
        getExposedSetupState: () => exposedSetupState,
        loadPreviousNodePage,
        reloadNodePage,
    });
    const {
        onNodeContainerTouchStart,
        onNodeContainerTouchMove,
        onNodeContainerTouchEnd,
        onNodeContainerTouchCancel,
        finishNavGesture,
        resetNavGestureState,
        onCrashTabNavGesture,
        applyFrameNavGestureProgress,
    } = nomadGestures;

    return {
        renderPageContent,
        cancelCrashTabRender,
        cancelPageBusy,
        onCrashTabRenderStarted,
        onCrashTabRenderDone,
        beginCrashTabRenderWait,
        onCrashTabAborted,
        retryCrashTabRender,
        onNomadDisplayModeChanged,
        toggleNomadDisplayMode,
        toggleNodePageSource,
        showPageSource,
        toggleFavouriteFromContext: nomadMenus.toggleFavouriteFromContext,
        downloadPageToDisk: nomadMenus.downloadPageToDisk,
        onPageContextMenu: nomadMenus.onPageContextMenu,
        onCrashTabContextMenu: nomadMenus.onCrashTabContextMenu,
        openStandaloneContextMenu: nomadMenus.openStandaloneContextMenu,
        closeStandaloneContextMenu: nomadMenus.closeStandaloneContextMenu,
        runStandaloneContextAction: nomadMenus.runStandaloneContextAction,
        onStandaloneContextViewSource: nomadMenus.onStandaloneContextViewSource,
        onStandaloneContextReload: nomadMenus.onStandaloneContextReload,
        onStandaloneContextFavorite: nomadMenus.onStandaloneContextFavorite,
        onStandaloneContextDownloadPage: nomadMenus.onStandaloneContextDownloadPage,
        reloadNodePage,
        runPathFinderQuickRequest,
        runPathFinderForceFind,
        runPathFinderDropAndRequest,
        loadLatestArchiveSnapshot,
        loadPreviousNodePage,
        rememberHistoryPosition,
        hasNomadBackTarget,
        consumeNomadBack,
        returnToNomadAnnounces,
        parseNomadnetworkUrl,
        onNodePageUrlClick,
        onNodeClick,
        onRenameFavourite,
        onRemoveFavourite,
        onCloseNodeViewer,
        toggleArchiveDropdown: nomadArchives.toggleArchiveDropdown,
        positionArchiveDropdown: nomadArchives.positionArchiveDropdown,
        onNodeContainerTouchStart,
        onNodeContainerTouchMove,
        onNodeContainerTouchEnd,
        onNodeContainerTouchCancel,
        finishNavGesture,
        resetNavGestureState,
        onCrashTabNavGesture,
        applyFrameNavGestureProgress,
        fetchArchives: nomadArchives.fetchArchives,
        loadArchivedPage: nomadArchives.loadArchivedPage,
        manualArchive: nomadArchives.manualArchive,
        getNodePath,
        identify,
        toggleIdentifyOnConnect,
        downloadNomadNetFile: nomadTransfers.downloadNomadNetFile,
        downloadNomadNetPage: nomadTransfers.downloadNomadNetPage,
        cancelPageDownload: nomadTransfers.cancelPageDownload,
        retireNomadPageDownloadEntry: nomadTransfers.retireNomadPageDownloadEntry,
        purgeDownloadCallbacksForId: nomadTransfers.purgeDownloadCallbacksForId,
        dropNomadImageFileCallback: nomadTransfers.dropNomadImageFileCallback,
        downloadPhaseLabel: nomadTransfers.downloadPhaseLabel,
        downloadEtaLabel: nomadTransfers.downloadEtaLabel,
        releasePageOwnedFileTransfers: nomadTransfers.releasePageOwnedFileTransfers,
        __syncBindings,
    };
}
