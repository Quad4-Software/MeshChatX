// SPDX-License-Identifier: 0BSD

import { Network } from "vis-network";
import Utils from "../../js/Utils";
import ToastUtils from "../../js/ToastUtils";
import { useTranslateUi } from "../../js/localeLoader.js";
import { isVisualiserWasmReady } from "../../js/VisualiserWasmLoader.js";
import { canUseVisualiserWebGL, createVisualiserWebGLEngine } from "../../js/networkVisualiserWebGLEngine.js";
import { loadVisualiserCache } from "../../js/networkVisualiserCache.js";
import { loadBatterySaverPrefs } from "../../js/settings/batterySaverPrefs.js";
import {
    loadVisualiserDisplayPrefs,
    normalizeVisualiserViewMode,
    persistVisualiserRenderer,
    persistVisualiserViewMode,
} from "../../js/settings/settingsVisualiserPrefs.js";
import { nodeColor, directEdgeColor, getNodeLODProps, interfaceDisplayLabel } from "./networkVisualiserStyle.js";
import { yieldToMain, pickStablePosition, getMdiIconSvg, resolveVisualiserIsDark } from "./networkVisualiserRuntime.js";
import { loadMdiCatalog } from "../../js/mdiIconNames.js";
import { VIZ_EDGE_SMOOTH, VIZ_SYNC_PATH_THRESHOLD } from "./networkVisualiserLimits.js";
import {
    VIZ_ANNOUNCE_ASPECTS,
    buildFullGraph,
    computeLodUpdates,
    declutterLabelBoxes,
    hashposXY,
    lodLevelFromScale,
    layoutSpringLength,
    settleLayout,
    warmVisualiserWasm,
} from "../../js/networkVisualiserPerf.js";

export function useNetworkGraph(options = {}) {
    const t = useTranslateUi();

    const {
        instance,
        getRouter,
        webglCanvas,
        iconCache,
        abortController,
        showDisabledInterfaces,
        showDiscoveredInterfaces,
        enablePhysics,
        autoReload,
        preferredRenderer,
        viewMode,
        hoverTooltip,
        network,
        nodes,
        edges,
        rendererMode,
        webglEngine,
        fpsFrames,
        engineMode,
        physicsPausedForDrag,
        cachedPositions,
        vizRunGeneration,
        updateSeq,
        iconQueueGeneration,
        iconQueue,
        isLoading,
        isUpdating,
        lodRafId,
        currentLOD,
        loadingStatus,
        loadedNodesCount,
        totalNodesToLoad,
        currentBatch,
        totalBatches,
        pathTable,
        announces,
        conversations,
        interfaces,
        discoveredInterfaces,
        discoveredActive,
        config,
        reticulumLogoPath,
        searchQuery,
        hopFilterMax,
        displayNodeCount,
        didDisableStabilization,
        vizChunkSize,
        graphNodeCount,
        graphEdgeCount,
        resetCameraOnNextGraph,
        batterySaverPrefs,
        fps,
        restartAutoReloadInterval,
        getConfig,
        getInterfaceStats,
        getConversations,
        getDiscoveredInterfaces,
        getPathTableBatch,
        ensureAnnouncesForPathHashes,
        persistVisualiserCache,
        scheduleIconQueue,
    } = options;

    let exposedSetupState = null;
    let _vizUnmounted = false;

    function setExposedSetupState(state) {
        exposedSetupState = state;
    }

    function markVizUnmounted() {
        _vizUnmounted = true;
    }

    async function createIconImage(iconName, foregroundColor, backgroundColor, size = 64) {
        const cacheKey = `${iconName}-${foregroundColor}-${backgroundColor}-${size}`;
        if (iconCache.value[cacheKey]) {
            return iconCache.value[cacheKey];
        }
        await loadMdiCatalog().catch(() => null);

        // Limit cache size to 500 icons (approx 15-20MB max)
        const cacheKeys = Object.keys(iconCache.value);
        if (cacheKeys.length >= 500) {
            // simple FIFO eviction
            const oldKey = cacheKeys[0];
            const oldUrl = iconCache.value[oldKey];
            if (oldUrl && oldUrl.startsWith("blob:")) {
                // Check if any other keys use this URL before revoking
                const stillUsed = Object.values(iconCache.value).some(
                    (u, i) => u === oldUrl && Object.keys(iconCache.value)[i] !== oldKey
                );
                if (!stillUsed) {
                    URL.revokeObjectURL(oldUrl);
                }
            }
            delete iconCache.value[oldKey];
        }

        return new Promise((resolve) => {
            const canvas = document.createElement("canvas");
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext("2d", { alpha: true });

            // draw background circle with subtle gradient
            const gradient = ctx.createLinearGradient(0, 0, 0, size);
            gradient.addColorStop(0, backgroundColor);
            gradient.addColorStop(1, backgroundColor);

            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(size / 2, size / 2, size / 2 - 2, 0, 2 * Math.PI);
            ctx.fill();

            // Add subtle inner shadow for depth
            const innerShadow = ctx.createRadialGradient(
                size / 2,
                size / 2,
                size / 2 - 10,
                size / 2,
                size / 2,
                size / 2
            );
            innerShadow.addColorStop(0, "rgba(0,0,0,0)");
            innerShadow.addColorStop(1, "rgba(0,0,0,0.15)");
            ctx.fillStyle = innerShadow;
            ctx.fill();

            // Add a glass highlight on top
            const highlight = ctx.createLinearGradient(0, 0, 0, size);
            highlight.addColorStop(0, "rgba(255,255,255,0.25)");
            highlight.addColorStop(0.5, "rgba(255,255,255,0)");
            ctx.fillStyle = highlight;
            ctx.beginPath();
            ctx.arc(size / 2, size / 2, size / 2 - 4, 0, 2 * Math.PI);
            ctx.fill();

            // stroke
            ctx.strokeStyle = "rgba(255,255,255,0.2)";
            ctx.lineWidth = 2;
            ctx.stroke();

            // load MDI icon SVG
            const iconSvg = getMdiIconSvg(iconName, foregroundColor);
            const img = new Image();
            const svgBlob = new Blob([iconSvg], { type: "image/svg+xml" });
            const url = URL.createObjectURL(svgBlob);
            img.onload = () => {
                if (abortController.value.signal.aborted) {
                    URL.revokeObjectURL(url);
                    resolve(null);
                    return;
                }
                // Draw a subtle shadow for the icon itself
                ctx.shadowColor = "rgba(0,0,0,0.2)";
                ctx.shadowBlur = 4;
                ctx.shadowOffsetX = 0;
                ctx.shadowOffsetY = 2;

                ctx.drawImage(img, size * 0.22, size * 0.22, size * 0.56, size * 0.56);

                // Reset shadow for next operations
                ctx.shadowColor = "transparent";
                ctx.shadowBlur = 0;
                ctx.shadowOffsetX = 0;
                ctx.shadowOffsetY = 0;

                URL.revokeObjectURL(url);
                canvasToIconUrl(canvas, cacheKey, resolve);
            };
            img.onerror = () => {
                if (abortController.value.signal.aborted) {
                    URL.revokeObjectURL(url);
                    resolve(null);
                    return;
                }
                URL.revokeObjectURL(url);
                canvasToIconUrl(canvas, cacheKey, resolve);
            };
            img.src = url;
        });
    }

    function canvasToIconUrl(canvas, cacheKey, resolve) {
        // toBlob can yield null (empty or tainted canvas) and
        // createObjectURL can throw. Resolving null keeps the icon queue
        // from stalling on a promise that never settles.
        canvas.toBlob((blob) => {
            try {
                if (!blob) {
                    resolve(null);
                    return;
                }
                const blobUrl = URL.createObjectURL(blob);
                iconCache.value[cacheKey] = blobUrl;
                resolve(blobUrl);
            } catch {
                resolve(null);
            }
        }, "image/png");
    }

    function syncVisualiserDisplayPrefs() {
        const p = loadVisualiserDisplayPrefs();
        showDisabledInterfaces.value = p.showDisabledInterfaces;
        showDiscoveredInterfaces.value = p.showDiscoveredInterfaces;
        enablePhysics.value = p.enablePhysics;
        autoReload.value = p.autoReload;
        preferredRenderer.value = p.renderer || "auto";
        viewMode.value = normalizeVisualiserViewMode(p.viewMode);
    }

    async function onPreferredRendererChange(next) {
        const normalized = next === "webgl" || next === "vis" || next === "auto" ? next : "auto";
        if (normalized === preferredRenderer.value) return;
        preferredRenderer.value = normalized;
        persistVisualiserRenderer(normalized, { emit: false });
        await reinitRenderer();
    }

    function onViewModeChange(next) {
        const normalized = normalizeVisualiserViewMode(next);
        if (normalized === viewMode.value) return;
        viewMode.value = normalized;
        persistVisualiserViewMode(normalized, { emit: false });
        webglEngine.value?.setViewMode?.(normalized);
    }

    function destroyActiveRenderer() {
        hoverTooltip.value = null;
        if (webglEngine.value) {
            webglEngine.value.destroy();
            webglEngine.value = null;
        }
        if (network.value) {
            network.value.destroy();
            network.value = null;
        }
        try {
            nodes.value.clear();
            edges.value.clear();
        } catch {
            /* ignore */
        }
        rendererMode.value = "vis";
    }

    async function reinitRenderer() {
        destroyActiveRenderer();
        await (exposedSetupState?.init ?? init)({ skipWarm: true });
    }

    async function tryStartWebGL() {
        const canvas = webglCanvas.value;
        if (!canvas || !canUseVisualiserWebGL()) {
            return false;
        }
        try {
            webglEngine.value = createVisualiserWebGLEngine(canvas, {
                getLiveLayout: () => enablePhysics.value === true,
                isDark: () => resolveVisualiserIsDark(),
                onFrame: () => {
                    fpsFrames.value += 1;
                },
                onNodeActivate: (id, meta) => onWebGLNodeActivate(id, meta),
                onHover: (id, meta, x, y) => onWebGLHover(id, meta, x, y),
                onSceneFailure: (err) => onWebGLSceneFailure(err),
            });
            webglEngine.value.setViewMode(viewMode.value);
            rendererMode.value = "webgl";
            engineMode.value = "webgl";
            return true;
        } catch (e) {
            console.warn("WebGL visualiser failed:", e);
            if (webglEngine.value) {
                webglEngine.value.destroy();
                webglEngine.value = null;
            }
            rendererMode.value = "vis";
            return false;
        }
    }

    function refreshPhysicsEnabled(options = {}) {
        const skipSnapshot = options.skipSnapshot === true;
        if (webglEngine.value) {
            webglEngine.value.setLiveLayout(enablePhysics.value);
            if (!enablePhysics.value && !skipSnapshot) {
                const snap = webglEngine.value.getPositions() || {};
                cachedPositions.value = { ...cachedPositions.value, ...snap };
            }
            return;
        }
        if (!network.value) return;
        if (physicsPausedForDrag.value) return;
        // Freeze current coordinates before stopping the solver so peers
        // stay where the live layout left them.
        if (!enablePhysics.value && !skipSnapshot) {
            snapshotNetworkPositions();
        }
        network.value.setOptions({
            physics: { enabled: enablePhysics.value },
            edges: { smooth: VIZ_EDGE_SMOOTH },
        });
    }

    function snapshotNetworkPositions() {
        if (!network.value || typeof network.value.getPositions !== "function") return;
        const ids = nodes.value.getIds();
        if (!ids.length) return;
        const snap = network.value.getPositions(ids) || {};
        const updates = [];
        for (const id of ids) {
            const p = snap[id];
            if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
                cachedPositions.value[id] = { x: p.x, y: p.y };
                updates.push({ id, x: p.x, y: p.y });
            }
        }
        if (updates.length > 0) {
            nodes.value.update(updates);
        }
    }

    function resettleLayoutFromNetwork() {
        if (!network.value || typeof network.value.getPositions !== "function") return;
        const ids = nodes.value.getIds();
        if (!ids.length) return;
        const snap = network.value.getPositions(ids) || {};
        const layoutNodes = [];
        for (const id of ids) {
            const node = nodes.value.get(id);
            const p = snap[id] || {};
            layoutNodes.push({
                id,
                x: Number.isFinite(p.x) ? p.x : node?.x || 0,
                y: Number.isFinite(p.y) ? p.y : node?.y || 0,
                mass: id === "me" ? 4 : node?.group === "interface" ? 2.5 : 1,
                fixed: id === "me",
                radius: Number.isFinite(node?.size) ? node.size : 22,
            });
        }
        const layoutEdges = edges.value.get().map((e) => ({
            from: e.from,
            to: e.to,
            length: layoutSpringLength(e.width),
        }));
        const settled = settleLayout({ nodes: layoutNodes, edges: layoutEdges, iterations: 0 });
        const positions = settled?.positions || {};
        const updates = [];
        for (const id of ids) {
            const p = positions[id];
            if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
                updates.push({ id, x: p.x, y: p.y });
                cachedPositions.value[id] = { x: p.x, y: p.y };
            }
        }
        if (updates.length > 0) {
            nodes.value.update(updates);
        }
        if (enablePhysics.value) {
            refreshPhysicsEnabled();
        }
    }

    async function init(opts = {}) {
        if (!opts.skipWarm) {
            await warmVisualiserWasm();
        }
        // The wasm warm and each engine await span the route change when
        // a page visit is short. Renderer or interval work after unmount
        // would orphan a live graph and its listeners.
        if (_vizUnmounted) {
            return;
        }
        const preferred = preferredRenderer.value || loadVisualiserDisplayPrefs().renderer || "auto";

        if (preferred === "vis") {
            await initVisNetwork();
            return;
        }

        const started = await tryStartWebGL();
        if (_vizUnmounted) {
            destroyActiveRenderer();
            return;
        }
        if (started) {
            await (exposedSetupState?.manualUpdate ?? manualUpdate)();
            if (_vizUnmounted) {
                return;
            }
            restartAutoReloadInterval();
            return;
        }

        if (preferred === "webgl") {
            ToastUtils.warning(t("visualiser.renderer_webgl_unavailable"));
        }
        await initVisNetwork();
    }

    function onWebGLSceneFailure(err) {
        if (rendererMode.value !== "webgl") return;
        console.warn("WebGL scene failed, falling back to vis-network:", err);
        destroyActiveRenderer();
        if (preferredRenderer.value === "webgl") {
            ToastUtils.warning(t("visualiser.renderer_webgl_unavailable"));
        }
        initVisNetwork()
            .then(() => (exposedSetupState?.processVisualization ?? processVisualization)({ silent: true }))
            .catch((e) => console.warn("vis-network fallback failed:", e));
    }

    function onWebGLNodeActivate(id, meta) {
        const announce = meta?.announce;
        if (!announce) return;
        openAnnounceDestination(announce, id);
    }

    function openAnnounceDestination(announce, fallbackHash = "") {
        if (!announce) return;
        const destinationHash = (announce.destination_hash || announce.destinationHash || fallbackHash || "")
            .toString()
            .trim();
        if (!destinationHash) return;

        if (announce.aspect === "lxmf.delivery") {
            getRouter().push({
                name: "messages",
                params: { destinationHash },
            });
            return;
        }
        if (announce.aspect === "nomadnetwork.node") {
            // Navigate directly. Do not rely on nomad-open-node: that listener
            // only exists while NomadNetworkBrowser is mounted (keep-alive).
            getRouter()
                .push({
                    name: "nomadnetwork",
                    params: { destinationHash },
                    query: { newTab: "1" },
                })
                .catch(() => {});
        }
    }

    function onWebGLHover(id, meta, x, y) {
        if (!id || !meta) {
            hoverTooltip.value = null;
            return;
        }
        const text = meta.title || meta.label || id;
        hoverTooltip.value = { x, y, text };
    }

    async function initVisNetwork() {
        const container = instance?.proxy?.$el?.querySelector("#network") ?? null;
        if (_vizUnmounted || !container) {
            return;
        }
        const isDarkMode = document.documentElement.classList.contains("dark");
        rendererMode.value = "vis";

        network.value = new Network(
            container,
            {
                nodes: nodes.value,
                edges: edges.value,
            },
            {
                interaction: {
                    tooltipDelay: 100,
                    hover: true,
                    // Hide edges while dragging/zooming, which is the biggest win vs upstream
                    // for large graphs (upstream redraws every edge every frame).
                    hideEdgesOnDrag: true,
                    hideEdgesOnZoom: true,
                },
                layout: {
                    randomSeed: 42,
                    improvedLayout: false, // faster for large networks
                },
                physics: {
                    enabled: enablePhysics.value,
                    solver: "barnesHut",
                    barnesHut: {
                        // Match upstream gravity, as avoidOverlap is O(n) per tick
                        // and is the main reason we felt slower than MeshChat.
                        gravitationalConstant: -3500,
                        springConstant: 0.03,
                        springLength: 200,
                        damping: 0.55,
                        avoidOverlap: 0,
                        theta: 0.6,
                    },
                    stabilization: {
                        enabled: true,
                        iterations: 80,
                        updateInterval: 50,
                    },
                    maxVelocity: 22,
                    minVelocity: 1.2,
                    timestep: 0.35,
                },
                nodes: {
                    borderWidth: 2,
                    borderWidthSelected: 4,
                    color: {
                        border: "#3b82f6",
                        background: isDarkMode ? "#1e40af" : "#eff6ff",
                        highlight: { border: "#3b82f6", background: isDarkMode ? "#2563eb" : "#dbeafe" },
                        hover: { border: "#3b82f6", background: isDarkMode ? "#2563eb" : "#dbeafe" },
                    },
                    font: {
                        face: "Inter, system-ui, sans-serif",
                        strokeWidth: 3,
                        strokeColor: isDarkMode ? "rgba(9, 9, 11, 0.95)" : "rgba(255, 255, 255, 0.95)",
                    },
                    // Canvas shadows are by far the most expensive per-node
                    // operation in vis-network. Disable globally, as the borders
                    // and circular-image rendering remain visually distinct.
                    shadow: false,
                },
                edges: {
                    smooth: VIZ_EDGE_SMOOTH,
                    selectionWidth: 2,
                    hoverWidth: 1.5,
                    color: {
                        opacity: 0.6,
                    },
                },
            }
        );

        network.value.on("doubleClick", (params) => {
            const clickedNodeId = params.nodes[0];
            if (!clickedNodeId) return;

            const node = nodes.value.get(clickedNodeId);
            if (!node || !node._announce) return;

            openAnnounceDestination(node._announce, clickedNodeId);
        });

        refreshPhysicsEnabled();

        network.value.on("dragStart", () => {
            if (!enablePhysics.value || !network.value || physicsPausedForDrag.value) return;
            physicsPausedForDrag.value = true;
            network.value.setOptions({
                physics: { enabled: false },
                edges: { smooth: VIZ_EDGE_SMOOTH },
            });
        });
        network.value.on("dragEnd", () => {
            if (!physicsPausedForDrag.value || !network.value) return;
            physicsPausedForDrag.value = false;
            network.value.setOptions({
                physics: { enabled: enablePhysics.value },
                edges: { smooth: VIZ_EDGE_SMOOTH },
            });
        });

        network.value.on("zoom", () => {
            scheduleUpdateLOD();
        });

        await (exposedSetupState?.manualUpdate ?? manualUpdate)();

        // auto reload (interval respects battery saver)
        restartAutoReloadInterval();
    }

    function stopLoading() {
        // Invalidate the running update: generation bump closes every
        // isCurrentRun() gate, and the abort rejects in-flight fetches.
        vizRunGeneration.value += 1;
        updateSeq.value += 1;
        iconQueueGeneration.value += 1;
        iconQueue.value = [];
        if (abortController.value) {
            abortController.value.abort();
        }
        // The paused-physics restore in processVisualization is gated on
        // the run id, so a stopped run would leave physics off. Freeze the
        // partial graph instead of letting it drift with no settle pass.
        if (network.value && typeof network.value.stopSimulation === "function") {
            network.value.stopSimulation();
            network.value.setOptions({
                physics: { enabled: false },
                edges: { smooth: VIZ_EDGE_SMOOTH },
            });
        }
        // A fresh controller comes from (exposedSetupState?.update ?? update)() so the next run works.
        isLoading.value = false;
        isUpdating.value = false;
        totalNodesToLoad.value = 0;
        loadedNodesCount.value = 0;
        currentBatch.value = 0;
        totalBatches.value = 0;
    }

    async function manualUpdate() {
        if (isLoading.value || isUpdating.value) return;
        isLoading.value = true;
        isUpdating.value = true;
        const seq = ++updateSeq.value;
        try {
            await (exposedSetupState?.update ?? update)({ silent: false });
        } finally {
            // A superseded run must not clear the flags of a newer one.
            if (seq === updateSeq.value) {
                isLoading.value = false;
                isUpdating.value = false;
            }
        }
    }

    async function onAutoReload() {
        if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
        if (!autoReload.value || isUpdating.value || isLoading.value) return;
        isUpdating.value = true;
        const seq = ++updateSeq.value;
        try {
            await (exposedSetupState?.update ?? update)({ silent: true });
        } finally {
            if (seq === updateSeq.value) {
                isUpdating.value = false;
            }
        }
    }

    function scheduleUpdateLOD() {
        if (lodRafId.value != null) {
            cancelAnimationFrame(lodRafId.value);
        }
        lodRafId.value = requestAnimationFrame(() => {
            lodRafId.value = null;
            updateLOD();
        });
    }

    function updateLOD() {
        if (!network.value) return;
        if (typeof network.value.getScale !== "function") return;
        const scale = network.value.getScale();
        const newLOD = lodLevelFromScale(scale);
        const lodChanged = currentLOD.value !== newLOD;
        currentLOD.value = newLOD;

        // At high zoom, keep only labels that fit without overlapping so
        // dense clusters stay readable instead of stacking into a wall of
        // names. Recomputed on every zoom change, not just band crossings.
        const labelAllow = newLOD === "high" ? visibleLabelIds(scale) : null;
        if (!lodChanged && !labelAllow) return;

        // Only mutate nodes whose LOD props actually change (avoids O(N)
        // DataSet churn + full redraw when zooming across thresholds).
        const isDarkMode = document.documentElement.classList.contains("dark");
        const updates = computeLodUpdates(nodes.value.get(), newLOD, isDarkMode, labelAllow);
        if (updates.length > 0) {
            nodes.value.update(updates);
        }

        if (newLOD === "high" && iconQueue.value.length > 0) {
            (exposedSetupState?.scheduleIconQueue ?? scheduleIconQueue)();
        }
    }

    function visibleLabelIds(scale) {
        if (!network.value) return null;
        if (typeof network.value.getPositions !== "function" || typeof network.value.canvasToDOM !== "function") {
            return null;
        }
        const all = nodes.value.get();
        if (!all.length) return null;
        const positions = network.value.getPositions();
        if (!positions) return null;
        const hopsById = {};
        for (const entry of pathTable.value) {
            if (entry?.hash && entry.hops != null) hopsById[entry.hash] = entry.hops;
        }
        const items = [];
        for (const n of all) {
            const label = n?.originalLabel ?? n?.label;
            if (!n?.id || !label) continue;
            const p = positions[n.id];
            if (!p) continue;
            const dom = network.value.canvasToDOM(p);
            const fontSize = n.id === "me" ? 16 : 11;
            // vis-network scales label font by camera zoom, so the
            // collision boxes must scale too or they under-cover at
            // high zoom and overlapping labels pass the test.
            items.push({
                id: n.id,
                sx: dom.x,
                sy: dom.y + (Number(n.size) || 10) * scale + 4 + fontSize * 0.6 * scale,
                w: String(label).length * fontSize * 0.56 * scale,
                h: fontSize * 1.35 * scale,
                pri:
                    n.id === "me"
                        ? 0
                        : n.group === "interface" || n.group === "discovered"
                          ? 2
                          : hopsById[n.id] === 1
                            ? 3
                            : 4,
            });
        }
        items.sort((a, b) => a.pri - b.pri);
        return declutterLabelBoxes(items, 4);
    }

    function pathTableInterfaceNames() {
        const names = new Set();
        for (const entry of pathTable.value) {
            if (!entry?.interface || entry.hops == null) continue;
            if (hopFilterMax.value != null && entry.hops > hopFilterMax.value) continue;
            names.add(entry.interface);
        }
        return names;
    }

    async function update(options = {}) {
        if (abortController.value.signal.aborted) {
            // The previous run was stopped before it finished. Give this
            // run a live signal. The stale run is fenced off by the run id.
            abortController.value = new AbortController();
        }
        const silent = options.silent === true;
        const alreadyPainted = displayNodeCount.value > 0;

        if (!silent) {
            loadingStatus.value = "Fetching basic info...";
            currentBatch.value = 0;
            totalBatches.value = 0;
        }

        await getConfig();
        if (abortController.value.signal.aborted) return;

        const identityHash = config.value?.identity_hash;
        /*
         * Cold open only: restore IndexedDB cache for a fast first paint.
         * Auto-refresh must not reload cache (would overwrite live path data
         * and rebuild the graph twice, which looks like a UI reset).
         */
        let paintedFromCache = false;
        if (identityHash && !alreadyPainted) {
            const cached = await loadVisualiserCache(identityHash);
            if (cached?.pathTable?.length) {
                pathTable.value = cached.pathTable;
                announces.value = { ...(cached.announces || {}) };
                cachedPositions.value = { ...(cached.positions || {}) };
                paintedFromCache = true;
            }
        }

        await Promise.all([getInterfaceStats(), getConversations(), getDiscoveredInterfaces()]);
        if (abortController.value.signal.aborted) return;

        if (!silent && paintedFromCache && pathTable.value.length > 0) {
            loadingStatus.value = "Restoring cached graph...";
            await (exposedSetupState?.processVisualization ?? processVisualization)({ silent: false });
            if (abortController.value.signal.aborted) return;
        }

        if (!silent) {
            loadingStatus.value = "Fetching network data...";
        }
        await getPathTableBatch();
        if (abortController.value.signal.aborted) return;
        /*
         * Keep cached announces for known hashes and only fetch missing ones
         * so reopen stays fast while still picking up newly seen nodes.
         */
        await ensureAnnouncesForPathHashes({ reset: false });
        if (abortController.value.signal.aborted) return;

        await (exposedSetupState?.processVisualization ?? processVisualization)({ silent });
        if (abortController.value.signal.aborted) return;
        await persistVisualiserCache();
    }

    async function processVisualization(options = {}) {
        const silent = options.silent === true;
        await new Promise((r) => {
            requestAnimationFrame(r);
        });
        if (abortController.value.signal.aborted) return;

        const runId = ++vizRunGeneration.value;

        if (!silent) {
            loadingStatus.value = "Processing visualization...";
        }

        /*
         * Invalidate any in-flight icon-generation work. Each call to
         * processVisualization gets a new generation token. Queued items
         * carrying an older token are dropped when consumed so we do not
         * paint canvases for nodes that no longer exist.
         */
        iconQueueGeneration.value += 1;
        iconQueue.value = [];

        /*
         * Pause vis-network physics for the bulk update. WASM may settle
         * starting positions, then Live Layout re-enables JS physics so the
         * graph keeps moving without requiring a drag.
         * Silent auto-refresh keeps physics running so existing nodes do not jump.
         */
        const physicsWasOn = network.value && enablePhysics.value;
        const pausePhysics = Boolean(network.value && !silent);
        if (pausePhysics) {
            network.value.setOptions({
                physics: { enabled: false },
                edges: { smooth: VIZ_EDGE_SMOOTH },
            });
        }

        try {
            await _processVisualizationGraph(runId, { silent });
        } finally {
            if (runId === vizRunGeneration.value) {
                if (webglEngine.value) {
                    webglEngine.value.setLiveLayout(enablePhysics.value);
                    webglEngine.value.requestRedraw();
                }
                if (network.value && !didDisableStabilization.value) {
                    didDisableStabilization.value = true;
                    network.value.setOptions({
                        physics: { stabilization: { enabled: false } },
                        edges: { smooth: VIZ_EDGE_SMOOTH },
                    });
                }
                if (pausePhysics && network.value && !physicsPausedForDrag.value) {
                    network.value.setOptions({
                        physics: { enabled: Boolean(physicsWasOn || enablePhysics.value) },
                        edges: { smooth: VIZ_EDGE_SMOOTH },
                    });
                }
                if (network.value && typeof network.value.redraw === "function") {
                    network.value.redraw();
                }
            }
        }
    }

    async function _processVisualizationGraph(runId, options = {}) {
        const silent = options.silent === true;
        const isCurrentRun = () => runId === vizRunGeneration.value && !abortController.value.signal.aborted;
        const processedNodeIds = new Set();
        const processedEdgeIds = new Set();

        const posById = {};
        for (const [id, p] of Object.entries(cachedPositions.value || {})) {
            if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
                posById[id] = { x: p.x, y: p.y };
            }
        }
        const existingNodeIds = nodes.value.getIds();
        if (webglEngine.value) {
            const snap = webglEngine.value.getPositions() || {};
            for (const [id, p] of Object.entries(snap)) {
                if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
                    posById[id] = { x: p.x, y: p.y };
                }
            }
        } else if (network.value) {
            const snap = network.value.getPositions(existingNodeIds);
            if (snap) {
                for (const id of existingNodeIds) {
                    const p = snap[id];
                    if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
                        posById[id] = { x: p.x, y: p.y };
                    }
                }
            }
        }

        const isDarkMode = document.documentElement.classList.contains("dark");
        totalNodesToLoad.value = pathTable.value.length;
        loadedNodesCount.value = 0;
        if (!silent) {
            loadingStatus.value = "Building graph...";
        }

        const announcePayload = {};
        for (const [hash, announce] of Object.entries(announces.value || {})) {
            if (!announce) continue;
            announcePayload[hash] = {
                destination_hash: announce.destination_hash,
                aspect: announce.aspect,
                display_name: announce.display_name,
                custom_display_name: announce.custom_display_name,
                identity_hash: announce.identity_hash,
                last_seen: announce.updated_at
                    ? Utils.convertDateTimeToLocalDateTimeString(new Date(announce.updated_at))
                    : "",
            };
        }
        const conversationPayload = {};
        for (const [hash, conv] of Object.entries(conversations.value || {})) {
            if (!conv?.lxmf_user_icon) continue;
            conversationPayload[hash] = { lxmf_user_icon: conv.lxmf_user_icon };
        }

        const searchLower = searchQuery.value.toLowerCase();
        const matchesSearch = (text) => !searchQuery.value || (text && text.toLowerCase().includes(searchLower));

        const interfacesPayload = [];
        for (const entry of interfaces.value) {
            if (!showDisabledInterfaces.value && !entry.status) continue;
            let label = entry.interface_name ?? entry.name;
            if (entry.type === "LocalServerInterface" || entry.parent_interface_name != null) {
                label = entry.name;
            }
            if (!matchesSearch(label) && !matchesSearch(entry.name)) continue;
            interfacesPayload.push({
                name: entry.name,
                label,
                title: `${entry.name}\nState: ${entry.status ? "Online" : "Offline"}\nBitrate: ${Utils.formatBitsPerSecond(entry.bitrate)}\nTX: ${Utils.formatBytes(entry.txb)}\nRX: ${Utils.formatBytes(entry.rxb)}`,
                online: !!entry.status,
            });
        }

        const saver = batterySaverPrefs.value || loadBatterySaverPrefs();
        if (
            saver.enabled &&
            saver.maxVisualiserInterfaces > 0 &&
            interfacesPayload.length > saver.maxVisualiserInterfaces
        ) {
            interfacesPayload.sort((a, b) => Number(b.online) - Number(a.online));
            interfacesPayload.length = saver.maxVisualiserInterfaces;
        }

        const seenIface = new Set(interfacesPayload.map((i) => i.name));
        const pathOnlyPayload = [];
        for (const name of pathTableInterfaceNames()) {
            if (seenIface.has(name)) continue;
            if (!matchesSearch(name) && !matchesSearch(interfaceDisplayLabel(name))) continue;
            pathOnlyPayload.push({
                name,
                label: interfaceDisplayLabel(name),
                title: `${name}\nState: Active (path table)\nUsed as next-hop for known routes`,
                online: true,
            });
        }

        const discoveredPayload = [];
        if (showDiscoveredInterfaces.value) {
            const activeEndpoints = new Set();
            for (const a of discoveredActive.value) {
                const aHost = a.target_host || a.remote || a.listen_ip;
                const aPort = a.target_port || a.listen_port;
                if (aHost && aPort != null) activeEndpoints.add(`${aHost}:${aPort}`);
            }
            for (const disc of discoveredInterfaces.value) {
                const discId = `discovered~${disc.discovery_hash || disc.name}`;
                const discLabel = disc.name || disc.reachable_on || "Unknown";
                if (
                    !matchesSearch(discLabel) &&
                    !matchesSearch(disc.reachable_on) &&
                    !matchesSearch(disc.transport_id)
                ) {
                    continue;
                }
                const isConnected =
                    disc.reachable_on != null &&
                    disc.port != null &&
                    activeEndpoints.has(`${disc.reachable_on}:${disc.port}`);
                discoveredPayload.push({
                    id: discId,
                    label: discLabel,
                    title: `Discovered: ${discLabel}\nType: ${disc.type || "Unknown"}\nHops: ${disc.hops ?? "?"}\nStatus: ${isConnected ? "Connected" : disc.status || "Available"}${disc.reachable_on ? `\nAddress: ${disc.reachable_on}:${disc.port}` : ""}`,
                    connected: isConnected,
                    hops: disc.hops ?? null,
                    reachable_on: disc.reachable_on ?? null,
                    transport_id: disc.transport_id ?? null,
                });
            }
        }

        const meLabel = config.value?.display_name ?? "Local Node";
        const fullReq = {
            me_label: meLabel,
            me_title: `Local Node: ${meLabel}\nIdentity: ${config.value?.identity_hash ?? "Unknown"}`,
            me_image: reticulumLogoPath.value,
            identity_hash: config.value?.identity_hash ?? "",
            interfaces: interfacesPayload,
            path_only_interfaces: pathOnlyPayload,
            discovered: discoveredPayload,
            path_table: pathTable.value,
            announces: announcePayload,
            conversations: conversationPayload,
            icon_cache: iconCache.value,
            positions: posById,
            hop_max: hopFilterMax.value,
            search: searchQuery.value,
            dark_mode: isDarkMode,
            lod: currentLOD.value,
            aspects: VIZ_ANNOUNCE_ASPECTS,
            queue_icons: currentLOD.value !== "low",
            icon_generation: iconQueueGeneration.value,
            show_discovered: showDiscoveredInterfaces.value,
        };

        // WASM emits the whole graph. The JS fallback only emits path
        // nodes, so me/ifaces/discovered are synthesized below.
        const graph = buildFullGraph(fullReq);
        if (!isCurrentRun()) return;

        let graphNodes = Array.isArray(graph.nodes) ? graph.nodes : [];
        let graphEdges = Array.isArray(graph.edges) ? graph.edges : [];

        // When WASM full-graph is unavailable, synthesize me/ifaces/discovered in JS.
        // Mirrors visualiser-wasm internal/graph/full.go BuildFullGraph.
        if (!isVisualiserWasmReady()) {
            const localNodes = [];
            const localEdges = [];
            let meAdded = false;
            if (matchesSearch(meLabel) || matchesSearch(config.value?.identity_hash)) {
                const mp = pickStablePosition("me", posById, () => ({ x: 0, y: 0 }));
                let meNode = {
                    id: "me",
                    group: "me",
                    size: 50,
                    _originalSize: 50,
                    shape: "circularImage",
                    _originalShape: "circularImage",
                    image: reticulumLogoPath.value,
                    label: meLabel,
                    title: fullReq.me_title,
                    color: nodeColor("#3b82f6", isDarkMode ? "#1e40af" : "#eff6ff"),
                    font: { color: isDarkMode ? "#ffffff" : "#000000", size: 16, bold: true },
                    x: mp.x,
                    y: mp.y,
                };
                meNode = {
                    ...meNode,
                    _originalColor: meNode.color,
                    ...getNodeLODProps(meNode, currentLOD.value),
                };
                localNodes.push(meNode);
                meAdded = true;
            }
            // New interfaces spread on a circle like the WASM builder.
            const ifaceRadius = 210;
            interfacesPayload.forEach((entry, j) => {
                const angle = (j / interfacesPayload.length) * Math.PI * 2;
                const pos = pickStablePosition(entry.name, posById, () => ({
                    x: Math.cos(angle) * ifaceRadius,
                    y: Math.sin(angle) * ifaceRadius,
                }));
                let n = {
                    id: entry.name,
                    group: "interface",
                    label: entry.label,
                    title: entry.title,
                    size: 35,
                    _originalSize: 35,
                    shape: "circularImage",
                    _originalShape: "circularImage",
                    image: entry.online
                        ? "/assets/images/network-visualiser/interface_connected.png"
                        : "/assets/images/network-visualiser/interface_disconnected.png",
                    color: entry.online
                        ? nodeColor("#10b981", isDarkMode ? "#064e3b" : "#ecfdf5")
                        : nodeColor("#ef4444", isDarkMode ? "#7f1d1d" : "#fef2f2"),
                    font: { color: isDarkMode ? "#ffffff" : "#000000", size: 12, bold: true },
                    x: pos.x,
                    y: pos.y,
                };
                n = { ...n, _originalColor: n.color, ...getNodeLODProps(n, currentLOD.value) };
                localNodes.push(n);
                if (meAdded) {
                    localEdges.push({
                        id: `me~${entry.name}`,
                        from: "me",
                        to: entry.name,
                        color: entry.online
                            ? directEdgeColor(isDarkMode)
                            : { color: isDarkMode ? "#f87171" : "#ef4444", opacity: 1 },
                        width: 3,
                        hidden: false,
                    });
                }
            });
            pathOnlyPayload.forEach((entry, j) => {
                const angle = (j / pathOnlyPayload.length) * Math.PI * 2;
                const pos = pickStablePosition(entry.name, posById, () => ({
                    x: Math.cos(angle) * ifaceRadius,
                    y: Math.sin(angle) * ifaceRadius,
                }));
                let n = {
                    id: entry.name,
                    group: "interface",
                    label: entry.label,
                    title: entry.title,
                    size: 35,
                    _originalSize: 35,
                    shape: "circularImage",
                    _originalShape: "circularImage",
                    image: "/assets/images/network-visualiser/interface_connected.png",
                    color: nodeColor("#10b981", isDarkMode ? "#064e3b" : "#ecfdf5"),
                    font: { color: isDarkMode ? "#ffffff" : "#000000", size: 12, bold: true },
                    x: pos.x,
                    y: pos.y,
                };
                n = { ...n, _originalColor: n.color, ...getNodeLODProps(n, currentLOD.value) };
                localNodes.push(n);
                if (meAdded) {
                    localEdges.push({
                        id: `me~${entry.name}`,
                        from: "me",
                        to: entry.name,
                        color: directEdgeColor(isDarkMode),
                        width: 3,
                        hidden: false,
                    });
                }
            });
            if (showDiscoveredInterfaces.value) {
                const hopMax = hopFilterMax.value;
                for (const disc of discoveredPayload) {
                    if (hopMax != null && disc.hops != null && disc.hops > hopMax) continue;
                    if (
                        !matchesSearch(disc.label) &&
                        !matchesSearch(disc.reachable_on) &&
                        !matchesSearch(disc.transport_id)
                    ) {
                        continue;
                    }
                    const pos = pickStablePosition(disc.id, posById, () => hashposXY(disc.id, 560, 240));
                    let n = {
                        id: disc.id,
                        group: "discovered",
                        label: disc.label,
                        title: disc.title,
                        size: 25,
                        _originalSize: 25,
                        shape: "circularImage",
                        _originalShape: "circularImage",
                        image: disc.connected
                            ? "/assets/images/network-visualiser/interface_connected.png"
                            : "/assets/images/network-visualiser/interface_disconnected.png",
                        color: disc.connected
                            ? nodeColor("#06b6d4", isDarkMode ? "#164e63" : "#ecfeff")
                            : nodeColor("#64748b", isDarkMode ? "#1e293b" : "#f1f5f9"),
                        font: { color: isDarkMode ? "#ffffff" : "#000000", size: 10 },
                        x: pos.x,
                        y: pos.y,
                    };
                    n = { ...n, _originalColor: n.color, ...getNodeLODProps(n, currentLOD.value) };
                    localNodes.push(n);
                    if (meAdded) {
                        localEdges.push({
                            id: `me~${disc.id}`,
                            from: "me",
                            to: disc.id,
                            color: { color: isDarkMode ? "#155e75" : "#06b6d4", opacity: 0.35 },
                            width: 1,
                            hidden: false,
                        });
                    }
                }
            }
            graphNodes = [...localNodes, ...graphNodes];
            graphEdges = [...localEdges, ...graphEdges];
            // Path edges can point at interface nodes the search filter
            // dropped. Drop them before the layout edge list is built.
            const mergedNodeIds = new Set();
            for (const n of graphNodes) {
                if (n?.id) mergedNodeIds.add(n.id);
            }
            graphEdges = graphEdges.filter((e) => e && mergedNodeIds.has(e.from) && mergedNodeIds.has(e.to));
            graph.layout_nodes = graphNodes.map((n) => ({
                id: n.id,
                x: n.x,
                y: n.y,
                mass: n.group === "me" ? 4 : n.group === "interface" ? 2.5 : n.group === "discovered" ? 1.2 : 1,
                fixed: n.id === "me",
                radius: Number.isFinite(n.size) ? n.size : 22,
            }));
            graph.layout_edges = graphEdges.map((e) => ({
                from: e.from,
                to: e.to,
                length: layoutSpringLength(e.width),
            }));
        }
        // Path edges can point at interface nodes the search filter
        // dropped. A dangling endpoint breaks vis-network updates and
        // skews the WebGL edge count, so drop those edges here.
        const graphNodeIds = new Set();
        for (const n of graphNodes) {
            if (n?.id) graphNodeIds.add(n.id);
        }
        graphEdges = graphEdges.filter((e) => e && graphNodeIds.has(e.from) && graphNodeIds.has(e.to));
        for (const node of graphNodes) {
            node.fixed = node.id === "me";
        }

        if (!silent) {
            loadingStatus.value = "Settling layout...";
        }
        const layoutNodes = Array.isArray(graph.layout_nodes) ? graph.layout_nodes : [];
        const layoutEdges = Array.isArray(graph.layout_edges) ? graph.layout_edges : [];
        /*
         * Place only nodes that still lack coordinates. Existing nodes stay
         * fixed so auto-refresh spawns newcomers without resetting the map.
         */
        const missingIds = new Set();
        for (const n of layoutNodes) {
            const p = posById[n.id];
            if (!(p && Number.isFinite(p.x) && Number.isFinite(p.y))) {
                missingIds.add(n.id);
            }
        }
        const shouldSettle = missingIds.size > 0 && isVisualiserWasmReady();
        if (shouldSettle) {
            const settleNodes = layoutNodes.map((n) => ({
                ...n,
                fixed: Boolean(n.fixed) || !missingIds.has(n.id),
            }));
            const settled = settleLayout({
                nodes: settleNodes,
                edges: layoutEdges,
                iterations: 0,
            });
            const positions = settled?.positions || {};
            for (const node of graphNodes) {
                if (!missingIds.has(node.id)) continue;
                const p = positions[node.id];
                if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
                    node.x = p.x;
                    node.y = p.y;
                    posById[node.id] = { x: p.x, y: p.y };
                }
            }
            cachedPositions.value = { ...cachedPositions.value, ...posById };
        }
        if (!isCurrentRun()) return;

        for (const node of graphNodes) {
            const announce = announces.value[node.id];
            if (announce) node._announce = announce;
        }
        if (Array.isArray(graph.icon_queue) && graph.icon_queue.length > 0) {
            iconQueue.value.push(...graph.icon_queue);
        }
        for (const node of graphNodes) {
            if (node?.id) processedNodeIds.add(node.id);
        }
        for (const edge of graphEdges) {
            if (edge?.id) processedEdgeIds.add(edge.id);
        }

        const chunkSize = vizChunkSize.value;
        totalBatches.value = Math.max(1, Math.ceil(Math.max(graphNodes.length, graphEdges.length) / chunkSize));
        currentBatch.value = 0;

        if (webglEngine.value && rendererMode.value === "webgl") {
            if (!silent) {
                loadingStatus.value = "Uploading scene...";
            }
            const resetCamera = resetCameraOnNextGraph.value === true;
            resetCameraOnNextGraph.value = false;
            webglEngine.value.setGraph(graphNodes, graphEdges, { preserveCamera: !resetCamera });
            const counts = webglEngine.value.getCounts();
            graphNodeCount.value = counts.nodes;
            graphEdgeCount.value = counts.edges;
            const snap = webglEngine.value.getPositions() || {};
            cachedPositions.value = { ...cachedPositions.value, ...snap };
            loadedNodesCount.value = pathTable.value.length;
            totalNodesToLoad.value = 0;
            loadedNodesCount.value = 0;
            currentBatch.value = 0;
            totalBatches.value = 0;
            (exposedSetupState?.scheduleIconQueue ?? scheduleIconQueue)();
            return;
        }

        const applyLimit = Math.max(graphNodes.length, graphEdges.length);
        /*
         * Silent auto-refresh normally keeps Live Layout running so nodes do
         * not jump. When the device is already struggling (measured fps low)
         * or the batch is large, running barnesHut per DataSet update turns
         * into the 1-2 fps freeze users report. Pause the solver for the
         * apply, then restore it, and shrink the chunk size so each batch
         * fits a frame instead of stalling the whole graph.
         */
        const lowFps = fps.value > 0 && fps.value < 20;
        const pauseSilentPhysics =
            silent &&
            network.value &&
            enablePhysics.value &&
            !physicsPausedForDrag.value &&
            (lowFps || applyLimit > 1000);
        if (pauseSilentPhysics) {
            network.value.setOptions({
                physics: { enabled: false },
                edges: { smooth: VIZ_EDGE_SMOOTH },
            });
        }
        let adaptiveChunk = chunkSize;
        try {
            for (let i = 0; i < applyLimit; i += adaptiveChunk) {
                if (!isCurrentRun()) return;
                currentBatch.value++;
                const batchNodes = graphNodes.slice(i, i + adaptiveChunk);
                const batchEdges = graphEdges.slice(i, i + adaptiveChunk);
                const t0 = performance.now();
                if (batchNodes.length > 0) nodes.value.update(batchNodes);
                if (batchEdges.length > 0) edges.value.update(batchEdges);
                const elapsed = performance.now() - t0;
                if (elapsed > 40 && adaptiveChunk > 30) {
                    adaptiveChunk = Math.max(30, Math.floor(adaptiveChunk / 2));
                } else if (elapsed < 12 && adaptiveChunk < chunkSize) {
                    adaptiveChunk = Math.min(chunkSize, adaptiveChunk * 2);
                }
                loadedNodesCount.value = Math.min(pathTable.value.length, i + adaptiveChunk);
                if (!silent) {
                    loadingStatus.value = `Processing Batch ${currentBatch.value} / ${totalBatches.value}...`;
                }
                if (pathTable.value.length > VIZ_SYNC_PATH_THRESHOLD || elapsed > 8) {
                    await yieldToMain();
                }
            }
        } finally {
            if (pauseSilentPhysics && network.value && !physicsPausedForDrag.value) {
                network.value.setOptions({
                    physics: { enabled: enablePhysics.value },
                    edges: { smooth: VIZ_EDGE_SMOOTH },
                });
            }
        }
        if (!isCurrentRun()) return;

        const nodesToRemove = nodes.value.getIds().filter((id) => !processedNodeIds.has(id));
        if (nodesToRemove.length > 0) nodes.value.remove(nodesToRemove);
        const edgesToRemove = edges.value.getIds().filter((id) => !processedEdgeIds.has(id));
        if (edgesToRemove.length > 0) edges.value.remove(edgesToRemove);

        if (resetCameraOnNextGraph.value) {
            resetCameraOnNextGraph.value = false;
            network.value?.fit?.();
        }

        graphNodeCount.value = nodes.value.length;
        graphEdgeCount.value = edges.value.length;
        totalNodesToLoad.value = 0;
        loadedNodesCount.value = 0;
        currentBatch.value = 0;
        totalBatches.value = 0;
        (exposedSetupState?.scheduleIconQueue ?? scheduleIconQueue)();
    }

    return {
        setExposedSetupState,
        markVizUnmounted,
        createIconImage,
        canvasToIconUrl,
        syncVisualiserDisplayPrefs,
        onPreferredRendererChange,
        onViewModeChange,
        destroyActiveRenderer,
        reinitRenderer,
        refreshPhysicsEnabled,
        snapshotNetworkPositions,
        resettleLayoutFromNetwork,
        init,
        onWebGLSceneFailure,
        onWebGLNodeActivate,
        openAnnounceDestination,
        onWebGLHover,
        initVisNetwork,
        stopLoading,
        manualUpdate,
        onAutoReload,
        scheduleUpdateLOD,
        updateLOD,
        visibleLabelIds,
        pathTableInterfaceNames,
        update,
        processVisualization,
    };
}
