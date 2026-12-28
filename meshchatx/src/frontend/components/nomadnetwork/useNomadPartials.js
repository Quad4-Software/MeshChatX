// SPDX-License-Identifier: 0BSD

import MicronParser from "../../js/MicronParser";
import { isolateNomadLinksInHtml, resolveNomadPageShellBackground } from "../../js/NomadPageRenderer";
import { nextTick } from "vue";

export function useNomadPartials(options = {}) {
    let exposedSetupState;
    let downloadNomadNetPage;
    let refreshMultilineExpansion;
    let scheduleProcessPartials;
    let nomadMicronWasmActive;
    let nomadRenderedShellFullBleed;
    let loadNomadImage;
    let scheduleImageLoads;
    let cancelStaleImageDownloads;

    const {
        emit,
        t,
        nomadPageRoot,
        crashTab,
        selectedNode,
        isShowingNodePageSource,
        nodePagePath,
        nodePageContent,
        nomadnetPageDownloadCallbacks,
        pagePartials,
        loadedPartialIds,
        partialIdsByKey,
        partialRefreshByKey,
        partialRefreshTimers,
        crashTabPartials,
        crashTabImages,
        pageShellBackground,
    } = options;

    function __syncBindings(o = options) {
        exposedSetupState = o.exposedSetupState;
        downloadNomadNetPage = o.downloadNomadNetPage;
        refreshMultilineExpansion = o.refreshMultilineExpansion;
        scheduleProcessPartials = o.scheduleProcessPartials;
        nomadMicronWasmActive = o.nomadMicronWasmActive;
        nomadRenderedShellFullBleed = o.nomadRenderedShellFullBleed;
        loadNomadImage = o.loadNomadImage;
        scheduleImageLoads = o.scheduleImageLoads;
        cancelStaleImageDownloads = o.cancelStaleImageDownloads;
    }
    __syncBindings();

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
    return {
        clearPartials,
        cancelPendingNomadPageSends,
        processPartials,
        syncPageShellBackground,
        onCrashTabShellBackground,
        onCrashTabPartials,
        onCrashTabImages,
        onCrashTabImagesAdded,
        onCrashTabImageAction,
        __syncBindings,
    };
}
