// SPDX-License-Identifier: 0BSD

import LinkUtils from "../../js/LinkUtils";
import MicronParser from "../../js/MicronParser";
import ToastUtils from "../../js/ToastUtils";
import Utils from "../../js/Utils";
import * as announcesApi from "../../js/api/announces.js";
import * as favouritesApi from "../../js/api/favourites.js";
import { isolateNomadLinksInHtml, resolveNomadPageShellBackground } from "../../js/NomadPageRenderer";
import { apiPath } from "../../js/constants";
import { recordNomadVisit } from "../../js/nomadHistory";
import { isUnknownNodeDisplayName, resolveFavouriteUpsertDisplayName } from "../../js/nomadUnknownNodeName.js";
import { abandonNomadDownload } from "../../js/nomadnet/nomadDownloadsManager.js";
import { getNomadImageDataUrl, sanitizeImagePolicy } from "../../js/nomadnet/nomadPageFormat.js";
import { useConfigStore } from "../../js/stores/configStore";
import { getNomadImageCacheKey } from "./nomadFormat.js";
import { NODE_PAGE_CACHE_MAX, NODE_PAGE_HISTORY_MAX } from "./nomadPageLimits.js";
import { nextTick } from "vue";
import { useNomadFavourites } from "./useNomadFavourites.js";
import { useNomadPartials } from "./useNomadPartials.js";
import { useNomadImages } from "./useNomadImages.js";

export function useNomadPageContent(options = {}) {
    let exposedSetupState;
    let beginCrashTabRenderWait;
    let downloadNomadNetFile;
    let downloadNomadNetPage;
    let dropNomadImageFileCallback;
    let emitOpenNode;
    let fetchArchives;
    let getNodePath;
    let onNodePageUrlClick;
    let parseNomadnetworkUrl;
    let refreshMultilineExpansion;
    let scheduleProcessPartials;
    let shouldOpenInNewTab;
    let defaultNodePagePath;
    let isPopoutMode;
    let nomadMicronWasmActive;
    let nomadRenderOptions;
    let nomadRenderedShellFullBleed;
    let nomadFavourites = null;
    let nomadPartials = null;
    let nomadImages = null;
    let clearPartials;
    let cancelStaleImageDownloads;

    const {
        props,
        emit,
        t,
        currentRoute,
        currentRouter,
        nomadPageRoot,
        crashTab,
        nodes,
        updateNodeFromAnnounce,
        nodeDetailAbortController,
        selectedNode,
        favourites,
        isLoadingNodePage,
        isShowingNodePageSource,
        nodePageRequestSequence,
        nodePagePath,
        nodePagePathUrlInput,
        nodePageContent,
        nodePageProgress,
        nodePageLoadPhase,
        pageLoadStartedAt,
        lastPageLoadDurationMs,
        lastPageContentBytes,
        nodePagePathHistory,
        nodePageCache,
        pendingNomadPageCancelWithoutId,
        pageRenderAborted,
        currentFileDownloadId,
        nomadnetPageDownloadCallbacks,
        nomadnetFileDownloadCallbacks,
        pageArchives,
        isShowingArchivedVersion,
        archivedAt,
        pagePartials,
        loadedPartialIds,
        partialIdsByKey,
        partialRefreshByKey,
        partialRefreshTimers,
        crashTabPartials,
        crashTabImages,
        nomadImageCache,
        nomadImageDownloadCallbacks,
        nomadImagePerNodePolicies,
        isCrashTabRendering,
        pageShellBackground,
    } = options;

    function __syncBindings(o = options) {
        exposedSetupState = o.exposedSetupState;
        beginCrashTabRenderWait = o.beginCrashTabRenderWait;
        downloadNomadNetFile = o.downloadNomadNetFile;
        downloadNomadNetPage = o.downloadNomadNetPage;
        dropNomadImageFileCallback = o.dropNomadImageFileCallback;
        emitOpenNode = o.emitOpenNode;
        fetchArchives = o.fetchArchives;
        getNodePath = o.getNodePath;
        onNodePageUrlClick = o.onNodePageUrlClick;
        parseNomadnetworkUrl = o.parseNomadnetworkUrl;
        refreshMultilineExpansion = o.refreshMultilineExpansion;
        scheduleProcessPartials = o.scheduleProcessPartials;
        shouldOpenInNewTab = o.shouldOpenInNewTab;
        defaultNodePagePath = o.defaultNodePagePath;
        isPopoutMode = o.isPopoutMode;
        nomadMicronWasmActive = o.nomadMicronWasmActive;
        nomadRenderOptions = o.nomadRenderOptions;
        nomadRenderedShellFullBleed = o.nomadRenderedShellFullBleed;
        if (nomadFavourites) {
            nomadFavourites.__syncBindings(o);
            nomadPartials.__syncBindings(o);
            nomadImages.__syncBindings(o);
            clearPartials = nomadPartials.clearPartials;
            cancelStaleImageDownloads = nomadImages.cancelStaleImageDownloads;
        }
    }
    __syncBindings();

    nomadFavourites = useNomadFavourites(options);
    Object.assign(options, nomadFavourites);
    nomadPartials = useNomadPartials(options);
    Object.assign(options, nomadPartials);
    nomadImages = useNomadImages(options);
    Object.assign(options, nomadImages);
    clearPartials = nomadPartials.clearPartials;
    cancelStaleImageDownloads = nomadImages.cancelStaleImageDownloads;

    async function loadNodePage(
        destinationHash,
        pagePath,
        fieldData = null,
        addToHistory = true,
        loadFromCache = true,
        navOptions = {}
    ) {
        // The backend echoes destination_hash lowercase in every download
        // event; normalize once here so route params and tab state cannot
        // desync the callback keys.
        destinationHash = (destinationHash || "").toLowerCase();
        if (shouldOpenInNewTab(destinationHash, navOptions)) {
            emitOpenNode(
                destinationHash,
                pagePath,
                selectedNode.value?.custom_display_name || selectedNode.value?.display_name || null,
                navOptions
            );
            return;
        }

        // update current route (skipped while embedded, as the browser shell owns routing)
        if (props.embedded) {
            emit("navigate", {
                destinationHash: destinationHash,
                pagePath: pagePath,
                title: selectedNode.value?.custom_display_name || selectedNode.value?.display_name || null,
            });
        } else if (!props.isPrivate) {
            const routeName = isPopoutMode.value ? "nomadnetwork-popout" : "nomadnetwork";
            const routeOptions = {
                name: routeName,
                params: {
                    destinationHash: destinationHash,
                },
            };
            if (!isPopoutMode.value && currentRoute()?.query) {
                routeOptions.query = {
                    ...currentRoute().query,
                };
            }
            currentRouter().replace(routeOptions);
        } else if (currentRoute()?.params?.destinationHash || currentRoute()?.query?.path) {
            // Private non-embedded: strip any leaked hash/path from the URL bar.
            const routeName = isPopoutMode.value ? "nomadnetwork-popout" : "nomadnetwork";
            const routeOptions = {
                name: routeName,
                params: {},
            };
            if (!isPopoutMode.value && currentRoute()?.query) {
                routeOptions.query = {
                    ...currentRoute().query,
                };
                delete routeOptions.query.path;
                delete routeOptions.query.archive_id;
                delete routeOptions.query.newTab;
            }
            currentRouter().replace(routeOptions);
        }

        // get new sequence for this page load
        const seq = ++nodePageRequestSequence.value;
        pendingNomadPageCancelWithoutId.value = false;
        pageRenderAborted.value = false;
        isCrashTabRendering.value = false;

        // get previous page path
        const previousNodePagePath = nodePagePath.value;

        // update ui
        isLoadingNodePage.value = true;
        isShowingArchivedVersion.value = false;
        archivedAt.value = null;
        nodePagePath.value = `${destinationHash}:${pagePath}`;
        recordNomadVisit(
            destinationHash,
            pagePath,
            selectedNode.value?.custom_display_name || selectedNode.value?.display_name || null,
            props.isPrivate
        );
        nodePageContent.value = null;
        pageArchives.value = [];
        nodePageProgress.value = 0;
        nodePageLoadPhase.value = null;
        pageLoadStartedAt.value = Date.now();
        lastPageLoadDurationMs.value = null;
        lastPageContentBytes.value = null;
        clearPartials();
        // In-flight image downloads belong to the previous page. Cancel
        // them so their events cannot write into this page's image slots.
        cancelStaleImageDownloads();
        crashTabImages.value = [];

        // update url bar
        nodePagePathUrlInput.value = nodePagePath.value;

        // update node path
        getNodePath(destinationHash);

        // add to previous page to history if we are not loading that previous page
        if (addToHistory && previousNodePagePath != null && previousNodePagePath !== nodePagePath.value) {
            nodePagePathHistory.value.push(previousNodePagePath);
            // Cap history so long sessions do not grow it without bound.
            if (nodePagePathHistory.value.length > NODE_PAGE_HISTORY_MAX) {
                nodePagePathHistory.value.splice(0, nodePagePathHistory.value.length - NODE_PAGE_HISTORY_MAX);
            }
        }

        // check if we can load this page from the cache (never in private browse)
        if (loadFromCache && !props.isPrivate) {
            // load from cache
            const nodePagePathCacheKey = `${destinationHash}:${pagePath}`;
            const cachedNodePageContent = nodePageCache.value[nodePagePathCacheKey];
            if (cachedNodePageContent != null) {
                // refresh recency for the LRU bound
                delete nodePageCache.value[nodePagePathCacheKey];
                nodePageCache.value[nodePagePathCacheKey] = cachedNodePageContent;
            }

            // if page is cache, we can just return it now
            if (cachedNodePageContent != null) {
                nodePageContent.value = cachedNodePageContent;
                isLoadingNodePage.value = false;
                beginCrashTabRenderWait();
                nodePageLoadPhase.value = null;
                lastPageLoadDurationMs.value = 0;
                lastPageContentBytes.value = new TextEncoder().encode(cachedNodePageContent).length;
                fetchArchives();
                return;
            }
        }
        (exposedSetupState?.downloadNomadNetPage ?? downloadNomadNetPage)(
            destinationHash,
            pagePath,
            fieldData,
            (pageContent) => {
                // do nothing if callback is for a previous request
                if (seq !== nodePageRequestSequence.value) {
                    return;
                }

                // update page content
                nodePageContent.value = pageContent;

                // update cache (never for private browse)
                if (!props.isPrivate) {
                    const nodePagePathCacheKey = `${destinationHash}:${pagePath}`;
                    nodePageCache.value[nodePagePathCacheKey] = nodePageContent.value;
                    const cacheKeys = Object.keys(nodePageCache.value);
                    for (let i = 0; i <= cacheKeys.length - NODE_PAGE_CACHE_MAX; i++) {
                        delete nodePageCache.value[cacheKeys[i]];
                    }
                }

                // update status
                isLoadingNodePage.value = false;
                beginCrashTabRenderWait();
                nodePageLoadPhase.value = null;
                if (pageLoadStartedAt.value != null) {
                    lastPageLoadDurationMs.value = Date.now() - pageLoadStartedAt.value;
                }
                lastPageContentBytes.value = new TextEncoder().encode(pageContent).length;

                // update node path
                getNodePath(destinationHash);

                // check if this page has archives
                fetchArchives();
            },
            (failureReason) => {
                // do nothing if callback is for a previous request
                if (seq !== nodePageRequestSequence.value) {
                    return;
                }

                // update page content
                nodePageContent.value = `Failed loading page: ${failureReason}`;
                isLoadingNodePage.value = false;
                nodePageLoadPhase.value = null;
                lastPageLoadDurationMs.value = null;
                lastPageContentBytes.value = null;

                // update node path
                getNodePath(destinationHash);
            },
            (progress) => {
                // do nothing if callback is for a previous request
                if (seq !== nodePageRequestSequence.value) {
                    return;
                }

                // update page content
                nodePageProgress.value = Math.round(progress * 100);
            },
            {
                primary: true,
            }
        );
    }

    function onCrashTabHung() {
        // If the user has already navigated away, the crash tab should not
        // fire a warning that appears on a different page. Only warn when
        // this page is still active.
        if (!props.isActive) {
            isCrashTabRendering.value = false;
            return;
        }
        isCrashTabRendering.value = false;
        ToastUtils.warning(t("nomadnet.crash_tab_hung_toast"), 5000, "nomad-crash-tab-hung");
    }

    function onCrashTabNavigate(payload) {
        if (!payload || !payload.kind) {
            return;
        }
        const navOptions = {
            forceNewTab: payload.ctrlKey || payload.metaKey || payload.button === 1,
            activate: !(payload.ctrlKey || payload.metaKey || payload.button === 1),
        };
        if (payload.kind === "nomad") {
            (exposedSetupState?.onNodePageUrlClick ?? onNodePageUrlClick)(payload.url, null, true, false, navOptions);
            return;
        }
        if (payload.kind === "lxmf") {
            const address = payload.url;
            if (!address || !/^[a-fA-F0-9]{32}$/.test(address)) {
                return;
            }
            const routeName = isPopoutMode.value ? "messages-popout" : "messages";
            currentRouter().push({
                name: routeName,
                params: {
                    destinationHash: address,
                },
            });
            return;
        }
        if (payload.kind === "http") {
            const httpHref = LinkUtils.httpUrlHrefOrNull(String(payload.url || "").trim());
            if (httpHref) {
                window.open(httpHref, "_blank", "noopener,noreferrer");
            }
            return;
        }
        if (payload.kind === "openNode") {
            const destination = payload.url;
            if (!destination) {
                return;
            }
            const fields = payload.fields;
            const fieldSpec = payload.fieldSpec;
            if (fields && typeof fields === "object") {
                (exposedSetupState?.onNodePageUrlClick ?? onNodePageUrlClick)(
                    destination,
                    fields,
                    true,
                    false,
                    navOptions
                );
            } else {
                (exposedSetupState?.onNodePageUrlClick ?? onNodePageUrlClick)(
                    destination,
                    fieldSpec,
                    true,
                    false,
                    navOptions
                );
            }
        }
    }

    return {
        onDestinationPathClick: nomadFavourites.onDestinationPathClick,
        getFavourites: nomadFavourites.getFavourites,
        isUnknownNodeName: nomadFavourites.isUnknownNodeName,
        resolveNodeForHash: nomadFavourites.resolveNodeForHash,
        isFavourite: nomadFavourites.isFavourite,
        identifiesOnConnect: nomadFavourites.identifiesOnConnect,
        addFavourite: nomadFavourites.addFavourite,
        removeFavourite: nomadFavourites.removeFavourite,
        onBulkRemoveFavourites: nomadFavourites.onBulkRemoveFavourites,
        onBulkAddFavouritesFromAnnounces: nomadFavourites.onBulkAddFavouritesFromAnnounces,
        getNomadnetworkNodeAnnounce: nomadFavourites.getNomadnetworkNodeAnnounce,
        loadNodePage,
        clearPartials: nomadPartials.clearPartials,
        cancelPendingNomadPageSends: nomadPartials.cancelPendingNomadPageSends,
        processPartials: nomadPartials.processPartials,
        syncPageShellBackground: nomadPartials.syncPageShellBackground,
        onCrashTabShellBackground: nomadPartials.onCrashTabShellBackground,
        onCrashTabPartials: nomadPartials.onCrashTabPartials,
        onCrashTabImages: nomadPartials.onCrashTabImages,
        onCrashTabImagesAdded: nomadPartials.onCrashTabImagesAdded,
        onCrashTabImageAction: nomadPartials.onCrashTabImageAction,
        getNomadImagePolicy: nomadImages.getNomadImagePolicy,
        cancelStaleImageDownloads: nomadImages.cancelStaleImageDownloads,
        resolveNomadImageDestination: nomadImages.resolveNomadImageDestination,
        setNomadImageCacheEntry: nomadImages.setNomadImageCacheEntry,
        clearNomadImageState: nomadImages.clearNomadImageState,
        scheduleImageLoads: nomadImages.scheduleImageLoads,
        setCrashTabImage: nomadImages.setCrashTabImage,
        loadNomadImage: nomadImages.loadNomadImage,
        generateNomadImageRequestId: nomadImages.generateNomadImageRequestId,
        onWsErrorEvent: nomadImages.onWsErrorEvent,
        ownsNomadImageDownloadEvent: nomadImages.ownsNomadImageDownloadEvent,
        onNomadImageDownloadSuccess: nomadImages.onNomadImageDownloadSuccess,
        onNomadImageDownloadFailure: nomadImages.onNomadImageDownloadFailure,
        onNomadImageDownloadProgress: nomadImages.onNomadImageDownloadProgress,
        onCrashTabHung,
        onCrashTabNavigate,
        __syncBindings,
    };
}
