// SPDX-License-Identifier: 0BSD

import { Network } from "vis-network";
import ToastUtils from "../../js/ToastUtils";
import { useTranslateUi } from "../../js/localeLoader.js";
import { canUseVisualiserWebGL, createVisualiserWebGLEngine } from "../../js/networkVisualiserWebGLEngine.js";
import {
    loadVisualiserDisplayPrefs,
    normalizeVisualiserViewMode,
    persistVisualiserRenderer,
    persistVisualiserViewMode,
} from "../../js/settings/settingsVisualiserPrefs.js";
import { resolveVisualiserIsDark } from "./networkVisualiserRuntime.js";
import { VIZ_EDGE_SMOOTH } from "./networkVisualiserLimits.js";
import { layoutSpringLength, settleLayout, warmVisualiserWasm } from "../../js/networkVisualiserPerf.js";

export function useNetworkGraphRenderer(options = {}, runtime = {}) {
    const t = useTranslateUi();
    const {
        instance,
        getRouter,
        webglCanvas,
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
        announces,
        conversations,
        config,
        restartAutoReloadInterval,
    } = options;

    function resolveExposedFn(name, fallback) {
        const exposed = runtime.getExposedSetupState()?.[name];
        if (typeof exposed === "function") {
            return exposed;
        }
        if (typeof fallback === "function") {
            return fallback;
        }
        return null;
    }

    function manualUpdate(...args) {
        const fn = resolveExposedFn("manualUpdate", runtime.getManualUpdate?.() ?? options.manualUpdate);
        return fn?.(...args);
    }

    function processVisualization(...args) {
        const fn = resolveExposedFn(
            "processVisualization",
            runtime.getProcessVisualization?.() ?? options.processVisualization
        );
        return fn?.(...args);
    }

    function scheduleUpdateLOD(...args) {
        const fn = resolveExposedFn("scheduleUpdateLOD", runtime.getScheduleUpdateLOD?.() ?? options.scheduleUpdateLOD);
        return fn?.(...args);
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
        await (runtime.getExposedSetupState()?.init ?? init)({ skipWarm: true });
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
        if (runtime.isVizUnmounted()) {
            return;
        }
        const preferred = preferredRenderer.value || loadVisualiserDisplayPrefs().renderer || "auto";

        if (preferred === "vis") {
            await initVisNetwork();
            return;
        }

        const started = await tryStartWebGL();
        if (runtime.isVizUnmounted()) {
            destroyActiveRenderer();
            return;
        }
        if (started) {
            await (runtime.getExposedSetupState()?.manualUpdate ?? manualUpdate)();
            if (runtime.isVizUnmounted()) {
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
            .then(() =>
                (runtime.getExposedSetupState()?.processVisualization ?? processVisualization)({ silent: true })
            )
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
        if (runtime.isVizUnmounted() || !container) {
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

        await (runtime.getExposedSetupState()?.manualUpdate ?? manualUpdate)();

        // auto reload (interval respects battery saver)
        restartAutoReloadInterval();
    }

    return {
        syncVisualiserDisplayPrefs,
        onPreferredRendererChange,
        onViewModeChange,
        destroyActiveRenderer,
        reinitRenderer,
        tryStartWebGL,
        refreshPhysicsEnabled,
        snapshotNetworkPositions,
        resettleLayoutFromNetwork,
        init,
        onWebGLSceneFailure,
        onWebGLNodeActivate,
        openAnnounceDestination,
        onWebGLHover,
        initVisNetwork,
    };
}
