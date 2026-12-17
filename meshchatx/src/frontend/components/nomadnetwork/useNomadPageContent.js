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
    }
    __syncBindings();

    function onDestinationPathClick(path) {
        ToastUtils.info(
            `${path.hops} ${path.hops === 1 ? t("app.hop") : t("app.hops_plural")} away via ${path.next_hop_interface}`
        );
    }

    async function getFavourites() {
        try {
            const response = await favouritesApi.listFavourites({
                params: {
                    aspect: "nomadnetwork.node",
                },
            });
            favourites.value = response.data.favourites;
        } catch (e) {
            // do nothing if failed to load favourites
            console.log(e);
        }
    }

    function isUnknownNodeName(name) {
        return isUnknownNodeDisplayName(name, t("nomadnet.unknown_node"));
    }

    function resolveNodeForHash(destinationHash) {
        const hash = (destinationHash || "").trim();
        if (!hash) {
            return null;
        }
        const cached = nodes.value[hash];
        const favourite = favourites.value.find((f) => f.destination_hash === hash);
        const favouriteName = favourite?.custom_display_name || favourite?.display_name || "";
        if (cached) {
            const cachedName = cached.custom_display_name || cached.display_name || "";
            if (isUnknownNodeName(cachedName) && favouriteName && !isUnknownNodeName(favouriteName)) {
                return {
                    ...cached,
                    display_name: favouriteName,
                    custom_display_name: favourite?.custom_display_name || favouriteName,
                };
            }
            return cached;
        }
        if (favouriteName && !isUnknownNodeName(favouriteName)) {
            return {
                ...favourite,
                display_name: favouriteName,
                aspect: favourite.aspect || "nomadnetwork.node",
            };
        }
        const selectedHash = selectedNode.value?.destination_hash;
        if (selectedHash && Object.is(selectedHash, hash)) {
            const existingName = selectedNode.value.custom_display_name || selectedNode.value.display_name;
            if (existingName && !isUnknownNodeName(existingName)) {
                return selectedNode.value;
            }
        }
        return {
            destination_hash: hash,
            display_name: t("nomadnet.unknown_node"),
            aspect: "nomadnetwork.node",
        };
    }

    function isFavourite(destinationHash) {
        return (
            favourites.value.find((favourite) => {
                return favourite.destination_hash === destinationHash;
            }) != null
        );
    }

    function identifiesOnConnect(destinationHash) {
        const favourite = favourites.value.find((f) => f.destination_hash === destinationHash);
        return Boolean(favourite?.identify_on_connect);
    }

    async function addFavourite(node) {
        if (props.isPrivate) {
            return false;
        }
        try {
            const existing = favourites.value.find((favourite) => favourite.destination_hash === node.destination_hash);
            const displayName = resolveFavouriteUpsertDisplayName(node, existing, t("nomadnet.unknown_node"));
            await window.api.post(apiPath("/favourites/add"), {
                destination_hash: node.destination_hash,
                display_name: displayName,
                aspect: "nomadnetwork.node",
            });
            await getFavourites();
            return true;
        } catch (e) {
            console.log(e);
            return false;
        }
    }

    async function removeFavourite(node) {
        if (props.isPrivate) {
            return false;
        }
        try {
            await window.api.delete(apiPath(`/favourites/${node.destination_hash}`));
            await getFavourites();
            return true;
        } catch (e) {
            console.log(e);
            return false;
        }
    }

    async function onBulkRemoveFavourites(hashes) {
        if (!Array.isArray(hashes) || hashes.length === 0) {
            return;
        }
        let removed = 0;
        for (const h of hashes) {
            try {
                await window.api.delete(apiPath(`/favourites/${h}`));
                removed += 1;
            } catch (e) {
                console.log(e);
            }
        }
        await getFavourites();
        if (removed > 0) {
            ToastUtils.success(
                t("nomadnet.bulk_remove_favourites_done", {
                    count: removed,
                })
            );
        }
    }

    async function onBulkAddFavouritesFromAnnounces(nodes) {
        if (!Array.isArray(nodes) || nodes.length === 0) {
            return;
        }
        let added = 0;
        for (const node of nodes) {
            if (isFavourite(node.destination_hash)) {
                continue;
            }
            try {
                const displayName = resolveFavouriteUpsertDisplayName(node, null, t("nomadnet.unknown_node"));
                await window.api.post(apiPath("/favourites/add"), {
                    destination_hash: node.destination_hash,
                    display_name: displayName,
                    aspect: "nomadnetwork.node",
                });
                added += 1;
            } catch (e) {
                console.log(e);
            }
        }
        await getFavourites();
        if (added > 0) {
            ToastUtils.success(
                t("nomadnet.bulk_add_favourites_done", {
                    count: added,
                })
            );
        }
    }

    async function getNomadnetworkNodeAnnounce(destinationHash) {
        try {
            if (nodeDetailAbortController.value) {
                nodeDetailAbortController.value.abort();
            }
            nodeDetailAbortController.value = new AbortController();
            const response = await announcesApi.listAnnounces({
                params: {
                    destination_hash: destinationHash,
                    limit: 1,
                },
                signal: nodeDetailAbortController.value.signal,
            });
            const nodeAnnounces = response.data.announces;
            for (const nodeAnnounce of nodeAnnounces) {
                (exposedSetupState?.updateNodeFromAnnounce ?? updateNodeFromAnnounce)(nodeAnnounce);
            }
        } catch (e) {
            if (window.api.isCancel?.(e)) return;
            console.log(e);
        }
    }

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

    function clearPartials() {
        Object.values(partialRefreshTimers.value).forEach((t) => clearTimeout(t));
        partialRefreshTimers.value = {};
        pagePartials.value = {};
        loadedPartialIds.value = {};
        partialIdsByKey.value = {};
        partialRefreshByKey.value = {};
        cancelPendingNomadPageSends();
    }

    function cancelPendingNomadPageSends() {
        const callbacks = nomadnetPageDownloadCallbacks.value || {};
        for (const key of Object.keys(callbacks)) {
            const entry = callbacks[key];
            if (entry && typeof entry.cancelPendingSend === "function") {
                entry.cancelPendingSend();
            }
        }
    }

    function processPartials() {
        if (!selectedNode.value || !nodePagePath.value || !nodePageContent.value || isShowingNodePageSource.value)
            return;
        const [pagePathWithoutData] = nodePagePath.value.split("`");
        if (!pagePathWithoutData.endsWith(".mu")) return;
        if (!nodePageContent.value.includes("`{")) {
            return;
        }
        const placeholders = crashTabPartials.value || [];
        if (placeholders.length === 0) return;

        // Hostile pages can emit many partials / 1s refresh loops. Cap fan-out
        // and floor refresh so browsing cannot coerce unbounded mesh traffic.
        const MAX_PARTIAL_PLACEHOLDERS = 32;
        const MAX_PARTIAL_FETCHES_PER_PASS = 8;
        const MIN_PARTIAL_REFRESH_SEC = 5;
        const idsByKey = {};
        const refreshByKey = {};
        const needLoad = new Set();
        const fieldsByKey = {};
        let seenPlaceholders = 0;
        placeholders.forEach((el) => {
            if (seenPlaceholders >= MAX_PARTIAL_PLACEHOLDERS) {
                return;
            }
            seenPlaceholders += 1;
            const id = el.id;
            const dest = el.dest;
            const path = el.path;
            const refreshAttr = el.refresh;
            let refresh = refreshAttr ? parseInt(refreshAttr, 10) : null;
            if (Number.isFinite(refresh) && refresh > 0) {
                refresh = Math.max(refresh, MIN_PARTIAL_REFRESH_SEC);
            } else {
                refresh = null;
            }
            const fieldsStr = el.fields;
            const key = dest + ":" + path;
            if (!idsByKey[key]) idsByKey[key] = [];
            idsByKey[key].push({
                id,
                refresh,
            });
            if (refresh != null && refresh > 0) {
                refreshByKey[key] = Math.min(refreshByKey[key] ?? Infinity, refresh);
            }
            if (fieldsStr && !fieldsByKey[key]) {
                const fieldData = {};
                for (const part of fieldsStr.split("|")) {
                    const eq = part.indexOf("=");
                    if (eq > 0) {
                        let name = part.slice(0, eq);
                        if (name.startsWith("field_")) name = name.slice(6);
                        fieldData[name] = part.slice(eq + 1);
                    }
                }
                fieldsByKey[key] = fieldData;
            }
            if (!loadedPartialIds.value[id]) needLoad.add(key);
        });
        partialIdsByKey.value = idsByKey;
        partialRefreshByKey.value = refreshByKey;
        const micronOpts = {
            useWasm: nomadMicronWasmActive.value,
            isPartial: true,
        };
        const muParser = new MicronParser();
        const updatePartialDom = (html, ids) => {
            const crashTabEl = crashTab.value;
            if (!crashTabEl || typeof crashTabEl.setPartialHtml !== "function") {
                return;
            }
            for (const { id } of ids) {
                if (id) {
                    crashTabEl.setPartialHtml(id, html);
                }
            }
        };
        let fetchBudget = MAX_PARTIAL_FETCHES_PER_PASS;
        needLoad.forEach((key) => {
            if (fetchBudget <= 0) {
                return;
            }
            fetchBudget -= 1;
            const colon = key.indexOf(":");
            const dest = key.slice(0, colon);
            const path = colon >= 0 ? key.slice(colon + 1) : "";
            const fields = fieldsByKey[key] || [];
            (exposedSetupState?.downloadNomadNetPage ?? downloadNomadNetPage)(
                dest,
                path,
                fields,
                (pageContent) => {
                    let html = muParser.convertMicronToHtml(pageContent, {}, micronOpts);
                    html = isolateNomadLinksInHtml(html, dest);
                    const ids = partialIdsByKey.value[key];
                    if (ids) {
                        updatePartialDom(html, ids);
                        for (const { id } of ids) {
                            if (id) {
                                loadedPartialIds.value[id] = true;
                            }
                        }
                        nextTick(() => scheduleProcessPartials());
                    }
                    const refreshSec = partialRefreshByKey.value[key];
                    if (refreshSec != null && refreshSec > 0) {
                        const scheduleRefresh = () => {
                            partialRefreshTimers.value[key] = setTimeout(() => {
                                (exposedSetupState?.downloadNomadNetPage ?? downloadNomadNetPage)(
                                    dest,
                                    path,
                                    fields,
                                    (content) => {
                                        const idList = partialIdsByKey.value[key];
                                        // Navigating away clears partialIdsByKey. Without
                                        // this gate the timer chain re-arms forever for a
                                        // page the user already left.
                                        if (!idList) {
                                            delete partialRefreshTimers.value[key];
                                            return;
                                        }
                                        let h = muParser.convertMicronToHtml(content, {}, micronOpts);
                                        h = isolateNomadLinksInHtml(h, dest);
                                        updatePartialDom(h, idList);
                                        for (const { id } of idList) {
                                            if (id) {
                                                loadedPartialIds.value[id] = true;
                                            }
                                        }
                                        nextTick(() => scheduleProcessPartials());
                                        scheduleRefresh();
                                    }
                                );
                            }, refreshSec * 1000);
                        };
                        scheduleRefresh();
                    }
                },
                () => {}
            );
        });
    }

    function syncPageShellBackground() {
        if (!nomadRenderedShellFullBleed.value) {
            pageShellBackground.value = null;
            return;
        }
        // Crash-tab content lives in an opaque iframe. Background comes from
        // the shell-background postMessage, not DOM probing in the parent.
        if (crashTab.value) {
            return;
        }
        const container = nomadPageRoot.value?.querySelector?.(".nodeContainer");
        if (!container) {
            pageShellBackground.value = null;
            return;
        }
        const root = container.querySelector(".nomad-html-root");
        pageShellBackground.value = root ? resolveNomadPageShellBackground(root) : null;
    }

    function onCrashTabShellBackground(background) {
        if (!nomadRenderedShellFullBleed.value) {
            return;
        }
        pageShellBackground.value = background || null;
    }

    function onCrashTabPartials(partials) {
        crashTabPartials.value = Array.isArray(partials) ? partials : [];
        scheduleProcessPartials();
        nextTick(() => {
            refreshMultilineExpansion();
            syncPageShellBackground();
        });
    }

    function onCrashTabImages(images) {
        crashTabImages.value = Array.isArray(images) ? images : [];
        cancelStaleImageDownloads();
        scheduleImageLoads();
    }

    function onCrashTabImagesAdded(images) {
        // Images injected by set-partial arrive with absolute indexes
        // past the render-done list; merge by index so earlier entries
        // (and any removed ones) keep their positions.
        if (!Array.isArray(images)) {
            return;
        }
        for (const image of images) {
            if (image && Number.isInteger(image.index)) {
                crashTabImages.value[image.index] = image;
            }
        }
        scheduleImageLoads();
    }

    function onCrashTabImageAction(payload) {
        if (!payload) {
            return;
        }
        if (payload.action === "view") {
            const dataUrl = String(payload.dataUrl || "");
            if (/^data:image\/(webp|png|jpeg|jpg|gif|bmp|svg\+xml);base64,/i.test(dataUrl)) {
                window.open(dataUrl, "_blank", "noopener,noreferrer");
            }
            return;
        }
        if (payload.action !== "load") {
            return;
        }
        const image = crashTabImages.value[payload.index];
        if (!image) {
            return;
        }
        loadNomadImage(image, payload.index);
    }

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
        onDestinationPathClick,
        getFavourites,
        isUnknownNodeName,
        resolveNodeForHash,
        isFavourite,
        identifiesOnConnect,
        addFavourite,
        removeFavourite,
        onBulkRemoveFavourites,
        onBulkAddFavouritesFromAnnounces,
        getNomadnetworkNodeAnnounce,
        loadNodePage,
        clearPartials,
        cancelPendingNomadPageSends,
        processPartials,
        syncPageShellBackground,
        onCrashTabShellBackground,
        onCrashTabPartials,
        onCrashTabImages,
        onCrashTabImagesAdded,
        onCrashTabImageAction,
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
        onCrashTabHung,
        onCrashTabNavigate,
        __syncBindings,
    };
}
