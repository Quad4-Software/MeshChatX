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
    }
    __syncBindings();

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

    async function toggleFavouriteFromContext() {
        if (props.isPrivate) {
            ToastUtils.info(t("nomadnet.private_browsing_hint"));
            return false;
        }
        if (!selectedNode.value?.destination_hash) {
            ToastUtils.warning(t("nomadnet.context_menu_page_unavailable"));
            return false;
        }
        const wasFavourite = isFavourite(selectedNode.value.destination_hash);
        const ok = wasFavourite ? await removeFavourite(selectedNode.value) : await addFavourite(selectedNode.value);
        if (!ok) {
            ToastUtils.error(t("nomadnet.context_menu_favourite_failed"));
            return false;
        }
        ToastUtils.success(wasFavourite ? t("nomadnet.favourite_removed") : t("nomadnet.favourite_added"));
        return true;
    }

    async function downloadPageToDisk() {
        if (
            !nodePageContent.value ||
            !nodePagePath.value ||
            isFailedPageContent(nodePageContent.value) ||
            isCancelledPageContent(nodePageContent.value)
        ) {
            ToastUtils.warning(t("nomadnet.download_page_unavailable"));
            return false;
        }
        const parsed = parseNomadnetworkUrl(nodePagePath.value);
        // parsed.path may carry backtick field data (`key=val`); the
        // download filename must come from the path portion only.
        const pathPart = String(parsed?.path || nodePagePath.value || "").split("`")[0];
        const segments = pathPart.split("/").filter(Boolean);
        const filename = segments.length > 0 ? segments[segments.length - 1] : "nomad-page.txt";
        try {
            const blob = new Blob([nodePageContent.value], {
                type: "text/plain;charset=utf-8",
            });
            await DownloadUtils.downloadFile(filename, blob);
            ToastUtils.success(t("nomadnet.download_page_started"));
            return true;
        } catch (error) {
            console.error("nomad page download failed", error);
            ToastUtils.error(t("nomadnet.download_page_failed"));
            return false;
        }
    }

    function onPageContextMenu(event) {
        openAppContextMenuUnlessTextSelection(
            event,
            (ev) => {
                if (props.embedded && resolveNomadBrowserTabActions()) {
                    resolveNomadBrowserTabActions().openContextMenu(ev);
                    return;
                }
                openStandaloneContextMenu(ev);
            },
            {
                touchPrefersNative: true,
            }
        );
    }

    function onCrashTabContextMenu(coords) {
        const ev = {
            clientX: coords.clientX,
            clientY: coords.clientY,
        };
        if (props.embedded && resolveNomadBrowserTabActions()) {
            resolveNomadBrowserTabActions().openContextMenu(ev);
            return;
        }
        openStandaloneContextMenu(ev);
    }

    function openStandaloneContextMenu(event) {
        standaloneContextMenu.value = {
            show: true,
            justOpened: true,
            x: event.clientX,
            y: event.clientY,
        };
        setTimeout(() => {
            standaloneContextMenu.value.justOpened = false;
        }, 50);
    }

    function closeStandaloneContextMenu() {
        standaloneContextMenu.value.show = false;
    }

    async function runStandaloneContextAction(actionFn) {
        try {
            await actionFn();
        } catch (error) {
            console.error("nomad page context menu action failed", error);
            ToastUtils.error(t("nomadnet.context_menu_action_failed"));
        } finally {
            closeStandaloneContextMenu();
        }
    }

    function onStandaloneContextViewSource() {
        runStandaloneContextAction(() => showPageSource());
    }

    function onStandaloneContextReload() {
        runStandaloneContextAction(() => (exposedSetupState?.reloadNodePage ?? reloadNodePage)());
    }

    function onStandaloneContextFavorite() {
        runStandaloneContextAction(() => toggleFavouriteFromContext());
    }

    function onStandaloneContextDownloadPage() {
        runStandaloneContextAction(() => downloadPageToDisk());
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

    function parseNomadnetworkUrl(url) {
        if (typeof url !== "string" || url === "") {
            return null;
        }
        // parse relative urls
        if (url.startsWith(":")) {
            // remove leading ":"
            var path = url.substring(1);

            // if page path is empty we should load default page path
            if (path === "") {
                path = defaultNodePagePath.value;
            }
            const queryIndex = path.indexOf("?");
            return {
                destination_hash: null,
                // node hash was not in provided url
                path: queryIndex >= 0 ? path.substring(0, queryIndex) : path,
                query: queryIndex >= 0 ? path.substring(queryIndex + 1) : null,
            };
        }

        // parse absolute urls such as 00000000000000000000000000000000:/page/index.mu
        if (url.includes(":")) {
            // parse destination hash and url
            const [destinationHash, ...relativeUrl] = url.split(":");

            // ensure destination is expected length and hex encoded
            if (/^[a-fA-F0-9]{32}$/.test(destinationHash)) {
                const joined = relativeUrl.join(":");
                const queryIndex = joined.indexOf("?");
                return {
                    // The backend echoes hashes lowercase; uppercase input
                    // would miss every download callback key.
                    destination_hash: destinationHash.toLowerCase(),
                    path: queryIndex >= 0 ? joined.substring(0, queryIndex) : joined,
                    query: queryIndex >= 0 ? joined.substring(queryIndex + 1) : null,
                };
            }
        }

        // parse relative page/file urls (e.g. /file/artifact`g=reticulum|r=lxmf)
        if (url.startsWith("/page/") || url.startsWith("/file/")) {
            const queryIndex = url.indexOf("?");
            return {
                destination_hash: null,
                path: queryIndex >= 0 ? url.substring(0, queryIndex) : url,
                query: queryIndex >= 0 ? url.substring(queryIndex + 1) : null,
            };
        }

        // parse node id only
        if (/^[a-fA-F0-9]{32}$/.test(url)) {
            return {
                destination_hash: url.toLowerCase(),
                path: defaultNodePagePath.value,
                query: null,
            };
        }

        // unsupported url
        return null;
    }

    async function onNodePageUrlClick(url, options = null, addToHistory = true, useCache = false, navOptions = {}) {
        let fieldData = [];
        if (options && typeof options === "object" && !Array.isArray(options)) {
            useCache = false;
            fieldData = options;
        } else if (options === "*") {
            useCache = false; // we want to send another request with the field data
            // Scope to this tab only. Inactive tabs stay mounted with v-show.
            const inputs = nomadPageRoot.value.querySelectorAll(".nodeContainer input, .nodeContainer textarea");
            const inputValues = {};
            for (const input of inputs) {
                if (input.type === "radio" || input.type === "checkbox") {
                    // Only add if the input is checked
                    if (input.checked) {
                        inputValues[input.name] = input.value;
                    }
                } else {
                    // For other input types, just get the value
                    inputValues[input.name || input.id || input.type] = input.value;
                }
            }
            fieldData = inputValues;
        } else if (options !== null && options !== "") {
            useCache = false;
            // split options into an array of names
            const validNames = options.split("|");

            // Select inputs within this tab's container only
            const inputs = nomadPageRoot.value.querySelectorAll(".nodeContainer input, .nodeContainer textarea");
            const inputValues = {};

            // Filter inputs by name and handle their values
            for (const input of inputs) {
                if (validNames.includes(input.name)) {
                    if (input.type === "radio" || input.type === "checkbox") {
                        // Only add if the input is checked
                        if (input.checked) {
                            inputValues[input.name] = input.value;
                        }
                    } else {
                        // For other input types, just get the value
                        inputValues[input.name] = input.value;
                    }
                }
            }
            fieldData = inputValues;
        }
        const httpHref = typeof url === "string" ? LinkUtils.httpUrlHrefOrNull(url.trim()) : null;
        if (httpHref) {
            window.open(httpHref, "_blank", "noopener,noreferrer");
            return;
        }

        // lxmf urls should open the conversation (not a Nomad node tab)
        const urlTrimmed = typeof url === "string" ? url.trim() : "";
        const normalizedLxmf = Utils.normalizeMeshchatHashHex(urlTrimmed);
        const lxmfLower = urlTrimmed.toLowerCase();
        if (normalizedLxmf.length === 32 && (lxmfLower.startsWith("lxmf@") || lxmfLower.startsWith("lxmf://"))) {
            const destinationHash = normalizedLxmf;
            const routeName = isPopoutMode.value ? "messages-popout" : "messages";
            await currentRouter().push({
                name: routeName,
                params: {
                    destinationHash: destinationHash,
                },
            });
            return;
        }

        // attempt to parse url
        const parsedUrl = parseNomadnetworkUrl(url);
        if (parsedUrl != null) {
            // reset archive states
            isShowingArchivedVersion.value = false;
            archivedAt.value = null;
            hasArchivesForCurrentPage.value = false;
            pageArchives.value = [];
            isArchiveDropdownOpen.value = false;

            // use parsed destination hash, or fallback to selected node destination hash
            const destinationHash = parsedUrl.destination_hash || selectedNode.value?.destination_hash || null;
            if (!destinationHash) {
                ToastUtils.warning(t("nomadnet.select_node_to_browse"));
                return;
            }

            // download file into the shared downloads manager so it
            // survives this tab closing
            if (parsedUrl.path.startsWith("/file/") || parsedUrl.path.startsWith("/media/")) {
                let filePath = parsedUrl.path;
                let fileData = parsedUrl.query;
                const pathBacktickIndex = filePath.indexOf("`");
                if (pathBacktickIndex >= 0) {
                    fileData = filePath.substring(pathBacktickIndex + 1);
                    filePath = filePath.substring(0, pathBacktickIndex);
                }
                const started = startNomadDownload({
                    destinationHash,
                    filePath,
                    data: fileData,
                    isPrivate: Boolean(props.isPrivate),
                });
                if (started?.id && !pageDownloadIds.value.includes(started.id)) {
                    pageDownloadIds.value.push(started.id);
                }
                if (started?.alreadyRunning) {
                    ToastUtils.info(t("nomadnet.download_already_running"));
                }
                emptyNomadUrlInput.value = "";
                return;
            }

            // update selected node, so relative urls work correctly when returned by the new node
            selectedNode.value = resolveNodeForHash(destinationHash);

            // navigate to node page
            emptyNomadUrlInput.value = "";
            (exposedSetupState?.loadNodePage ?? loadNodePage)(
                destinationHash,
                parsedUrl.path,
                fieldData,
                addToHistory,
                useCache,
                navOptions
            );
            return;
        }

        // unsupported url
        ToastUtils.warning(t("nomadnet.unsupported_url") + url);
    }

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
        (exposedSetupState?.loadNodePage ?? loadNodePage)(hash, defaultNodePagePath.value);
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

    function onNodeContainerTouchStart(e) {
        const touch = e.touches[0];
        if (!touch) {
            return;
        }
        const el = e.currentTarget;
        navTouchStartX.value = touch.clientX;
        navTouchStartY.value = touch.clientY;
        navTouchStartScrollTop.value = el.scrollTop;
        navSwipeEdgeActive.value = touch.clientX - el.getBoundingClientRect().left <= NAV_SWIPE_EDGE_PX;
        navSwipeBackDistance.value = 0;
        navPullDistance.value = 0;
    }

    function onNodeContainerTouchMove(e) {
        const touch = e.touches[0];
        if (!touch) {
            return;
        }
        const dx = touch.clientX - navTouchStartX.value;
        const dy = touch.clientY - navTouchStartY.value;
        if (navSwipeEdgeActive.value && isNavSwipeBackMotion(dx, dy) && nodePagePathHistory.value.length > 0) {
            navSwipeBackDistance.value = computeNavSwipeBackDistance(dx, dy);
            navPullDistance.value = 0;
            return;
        }
        // Reversing direction mid-gesture must cancel a swipe that had
        // already armed, otherwise touchend fires on a stale distance.
        navSwipeBackDistance.value = 0;
        const el = e.currentTarget;
        navPullDistance.value = computeNavPullDistance(dx, dy, navTouchStartScrollTop.value, el.scrollTop);
    }

    function onNodeContainerTouchEnd() {
        finishNavGesture(navSwipeBackDistance.value, navPullDistance.value);
    }

    function onNodeContainerTouchCancel() {
        // An interrupted gesture (alert, gesture conflict) is not a
        // completed swipe or pull, so it must not trigger either action.
        resetNavGestureState();
    }

    function finishNavGesture(swipeDistance, pullDistance) {
        const goBack = swipeDistance >= NAV_SWIPE_BACK_TRIGGER_PX && nodePagePathHistory.value.length > 0;
        const refresh = !goBack && pullDistance >= NAV_PULL_TRIGGER_PX;
        resetNavGestureState();
        if (goBack) {
            (exposedSetupState?.loadPreviousNodePage ?? loadPreviousNodePage)();
        } else if (refresh) {
            (exposedSetupState?.reloadNodePage ?? reloadNodePage)();
        }
    }

    function resetNavGestureState() {
        navSwipeEdgeActive.value = false;
        navSwipeBackDistance.value = 0;
        navPullDistance.value = 0;
    }

    function onCrashTabNavGesture(gesture) {
        if (!gesture || typeof gesture !== "object") {
            return;
        }
        if (!props.isActive) {
            return;
        }
        const kind = gesture.kind;
        if (kind !== "swipe-back" && kind !== "pull") {
            return;
        }
        const distance = Number(gesture.distance) || 0;
        if (gesture.phase === "progress") {
            applyFrameNavGestureProgress(kind, distance);
            return;
        }
        if (gesture.phase === "end") {
            finishNavGesture(kind === "swipe-back" ? distance : 0, kind === "pull" ? distance : 0);
            return;
        }
        if (gesture.phase === "cancel") {
            resetNavGestureState();
        }
    }

    function applyFrameNavGestureProgress(kind, distance) {
        if (kind === "swipe-back") {
            // Mirror the container path: without history the edge swipe
            // shows no feedback at all.
            navSwipeEdgeActive.value = true;
            navSwipeBackDistance.value =
                nodePagePathHistory.value.length > 0 ? Math.min(distance, NAV_SWIPE_BACK_MAX_PX) : 0;
            if (navSwipeBackDistance.value > 0) {
                navPullDistance.value = 0;
            }
            return;
        }
        navPullDistance.value = Math.min(distance, NAV_PULL_MAX_PX);
        if (navPullDistance.value > 0) {
            navSwipeBackDistance.value = 0;
        }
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
        toggleFavouriteFromContext,
        downloadPageToDisk,
        onPageContextMenu,
        onCrashTabContextMenu,
        openStandaloneContextMenu,
        closeStandaloneContextMenu,
        runStandaloneContextAction,
        onStandaloneContextViewSource,
        onStandaloneContextReload,
        onStandaloneContextFavorite,
        onStandaloneContextDownloadPage,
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
        toggleArchiveDropdown,
        positionArchiveDropdown,
        onNodeContainerTouchStart,
        onNodeContainerTouchMove,
        onNodeContainerTouchEnd,
        onNodeContainerTouchCancel,
        finishNavGesture,
        resetNavGestureState,
        onCrashTabNavGesture,
        applyFrameNavGestureProgress,
        fetchArchives,
        loadArchivedPage,
        manualArchive,
        getNodePath,
        identify,
        toggleIdentifyOnConnect,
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
