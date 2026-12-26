<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div class="flex-1 h-full min-w-0 relative dark:bg-sem-surface overflow-hidden">
        <NetworkCanvasHost :renderer-mode="rendererMode" />
        <!-- WebGL + WASM scene (preferred when available) -->
        <canvas
            id="network-webgl"
            ref="webglCanvas"
            class="w-full h-full absolute inset-0"
            :class="{ hidden: rendererMode !== 'webgl' }"
        ></canvas>
        <NetworkHoverTooltip :renderer-mode="rendererMode" :hover-tooltip="hoverTooltip" />

        <NetworkVisualiserLoadingOverlay
            :is-loading="isLoading"
            :loading-status="loadingStatus"
            :total-nodes-to-load="totalNodesToLoad"
            :loaded-nodes-count="loadedNodesCount"
            :current-batch="currentBatch"
            :total-batches="totalBatches"
            @cancel="stopLoading"
        />

        <NetworkVisualiserToolbar
            :is-showing-controls="isShowingControls"
            :is-updating="isUpdating"
            :is-loading="isLoading"
            :auto-reload="autoReload"
            :enable-physics="enablePhysics"
            :hop-max-filter="hopMaxFilter"
            :node-count="displayNodeCount"
            :edge-count="displayEdgeCount"
            :online-interface-count="onlineInterfaces.length"
            :offline-interface-count="offlineInterfaces.length"
            :search-query="searchQuery"
            :preferred-renderer="preferredRenderer"
            :engine-mode="engineMode"
            :view-mode="viewMode"
            :fps="fps"
            @update:is-showing-controls="isShowingControls = $event"
            @update:auto-reload="autoReload = $event"
            @update:enable-physics="enablePhysics = $event"
            @update:hop-max-filter="onUserHopMaxFilterChange"
            @update:search-query="searchQuery = $event"
            @update:preferred-renderer="onPreferredRendererChange"
            @update:view-mode="onViewModeChange"
            @manual-update="manualUpdate"
        />
        <NetworkVisualiserLegend
            :show-discovered-interfaces="showDiscoveredInterfaces"
            :discovered-count="discoveredInterfaces.length"
        />
    </div>
</template>

<script setup>
import {
    ref,
    reactive,
    computed,
    watch,
    onMounted,
    onBeforeUnmount,
    nextTick,
    toRefs,
    markRaw,
    getCurrentInstance,
} from "vue";
import { useNetworkStore } from "../../js/stores/networkStore";
import { useVisualiserIconQueue } from "../../js/network/useVisualiserIconQueue.js";
import { useNetworkGraph } from "./useNetworkGraph.js";

import "vis-network/styles/vis-network.css";
import { DataSet } from "vis-data";
import GlobalEmitter from "../../js/GlobalEmitter";
import NetworkHoverTooltip from "./NetworkHoverTooltip.vue";
import NetworkCanvasHost from "./NetworkCanvasHost.vue";
import NetworkVisualiserLoadingOverlay from "./internal/NetworkVisualiserLoadingOverlay.vue";
import NetworkVisualiserToolbar from "./internal/NetworkVisualiserToolbar.vue";
import NetworkVisualiserLegend from "./internal/NetworkVisualiserLegend.vue";
import {
    nodeColor,
    pathHopCount,
    isDirectPathHop,
    directEdgeColor,
    multiHopEdgeColor,
    interfaceDisplayLabel,
    getNodeLODProps,
} from "./networkVisualiserStyle.js";
import {
    readStoredHopMaxFilter,
    writeStoredHopMaxFilter,
    yieldToMain,
    pickAdaptiveChunkSize,
    pickStablePosition,
    getMdiIconSvg,
    resolveVisualiserIsDark,
} from "./networkVisualiserRuntime.js";
import { VIZ_EDGE_SMOOTH } from "./networkVisualiserLimits.js";
import {
    ANNOUNCE_HASH_CHUNK_SIZE,
    VIZ_ANNOUNCE_ASPECTS,
    VIZ_ANNOUNCE_SOFT_CAP,
    VIZ_PATH_TABLE_SOFT_CAP,
    pathHashesWithinHopFilter,
    pickAdaptiveFetchConcurrency,
    warmVisualiserWasm,
} from "../../js/networkVisualiserPerf.js";
import { isVisualiserWasmReady } from "../../js/VisualiserWasmLoader.js";
import { noteVisibilityEdge, takeVisibleResume } from "../../js/idlePower.js";
import { saveVisualiserCache } from "../../js/networkVisualiserCache.js";
import {
    BATTERY_SAVER_CHANGED_EVENT,
    effectiveVisualiserReloadMs,
    loadBatterySaverPrefs,
    saveBatterySaverPrefs,
} from "../../js/settings/batterySaverPrefs.js";
import {
    loadVisualiserDisplayPrefs,
    normalizeVisualiserViewMode,
    persistVisualiserAutoReload,
    persistVisualiserLiveLayout,
    VISUALISER_DISPLAY_PREFS_CHANGED,
} from "../../js/settings/settingsVisualiserPrefs.js";
import { EMITTER_EVENTS } from "../../js/constants";
import * as announcesApi from "../../js/api/announces.js";
import * as configApi from "../../js/api/config.js";
import * as interfaceStatsApi from "../../js/api/interfaceStats.js";
import * as lxmfApi from "../../js/api/lxmf.js";
import * as pathTableApi from "../../js/api/pathTable.js";
import * as reticulumApi from "../../js/api/reticulum.js";

defineOptions({ name: "NetworkVisualiser" });

const instance = getCurrentInstance();

function getRouter() {
    return instance?.proxy?.$router;
}

let _visualiserPrefsHandler = null;
let _identitySwitchedHandler = null;
let _batterySaverPrefsHandler = null;
let _websocketReconnectedHandler = null;
let _liveTransportReadyWatch = null;
let _themeObserver = null;
let _visualiserVis = { hidden: false };
let _visualiserResume = { last: null };
let _visibilityHandler = null;
let exposedSetupState = null;

const webglCanvas = ref(null);

const displayPrefs = loadVisualiserDisplayPrefs();
const state = reactive({
    reticulumLogoPath: "/assets/images/reticulum_logo_512.png",
    config: null,
    autoReload: displayPrefs.autoReload,
    reloadInterval: null,
    isShowingControls: true,
    isUpdating: false,
    isLoading: false,
    enablePhysics: displayPrefs.enablePhysics,
    preferredRenderer: displayPrefs.renderer || "auto",
    viewMode: normalizeVisualiserViewMode(displayPrefs.viewMode),
    showDisabledInterfaces: displayPrefs.showDisabledInterfaces,
    showDiscoveredInterfaces: displayPrefs.showDiscoveredInterfaces,
    loadingStatus: "Initializing...",
    loadedNodesCount: 0,
    totalNodesToLoad: 0,
    currentBatch: 0,
    totalBatches: 0,

    interfaces: [],
    discoveredInterfaces: [],
    discoveredActive: [],
    pathTable: [],
    announces: {},
    conversations: {},

    network: null,
    webglEngine: null,
    rendererMode: "vis",
    graphNodeCount: 0,
    graphEdgeCount: 0,
    hoverTooltip: null,
    nodes: markRaw(new DataSet()),
    edges: markRaw(new DataSet()),

    pageSize: 1000,
    searchQuery: "",
    hopMaxFilter: readStoredHopMaxFilter(),
    hopFilterDebounceTimer: null,
    searchDebounceTimer: null,
    abortController: new AbortController(),
    didDisableStabilization: false,
    vizChunkSize: pickAdaptiveChunkSize(),
    pathFetchConcurrency: pickAdaptiveFetchConcurrency(),
    lodRafId: null,
    vizRunGeneration: 0,
    updateSeq: 0,
    physicsPausedForDrag: false,
    engineMode: "checking",
    fps: 0,
    fpsIntervalId: null,
    fpsFrames: 0,
    physicsPausedForHidden: false,
    cachedPositions: {},
    resetCameraOnNextGraph: false,
    batterySaverPrefs: loadBatterySaverPrefs(),
    suppressLiveLayoutPersist: false,
    suppressAutoReloadPersist: false,
});

const {
    reticulumLogoPath,
    config,
    autoReload,
    reloadInterval,
    isShowingControls,
    isUpdating,
    isLoading,
    enablePhysics,
    preferredRenderer,
    viewMode,
    showDisabledInterfaces,
    showDiscoveredInterfaces,
    loadingStatus,
    loadedNodesCount,
    totalNodesToLoad,
    currentBatch,
    totalBatches,
    interfaces,
    discoveredInterfaces,
    discoveredActive,
    pathTable,
    announces,
    conversations,
    network,
    webglEngine,
    rendererMode,
    graphNodeCount,
    graphEdgeCount,
    hoverTooltip,
    nodes,
    edges,
    pageSize,
    searchQuery,
    hopMaxFilter,
    hopFilterDebounceTimer,
    searchDebounceTimer,
    abortController,
    didDisableStabilization,
    vizChunkSize,
    pathFetchConcurrency,
    lodRafId,
    vizRunGeneration,
    updateSeq,
    physicsPausedForDrag,
    engineMode,
    fps,
    fpsIntervalId,
    fpsFrames,
    physicsPausedForHidden,
    cachedPositions,
    resetCameraOnNextGraph,
    batterySaverPrefs,
    suppressLiveLayoutPersist,
    suppressAutoReloadPersist,
} = toRefs(state);

const onlineInterfaces = computed(() => {
    return interfaces.value.filter((i) => i.status);
});

const offlineInterfaces = computed(() => {
    return interfaces.value.filter((i) => !i.status);
});

const hopFilterMax = computed(() => {
    return hopMaxFilter.value;
});

const displayNodeCount = computed(() => {
    if (rendererMode.value === "webgl") return graphNodeCount.value;
    return nodes.value.length;
});

const displayEdgeCount = computed(() => {
    if (rendererMode.value === "webgl") return graphEdgeCount.value;
    return edges.value.length;
});

const hasRenderer = computed(() => {
    return Boolean(network.value || webglEngine.value);
});

function applyBatterySaverVisualiserPrefs() {
    const prefs = batterySaverPrefs.value || loadBatterySaverPrefs();
    if (!prefs.enabled) {
        return;
    }
    if (prefs.disableVisualiserDiscovery) {
        showDiscoveredInterfaces.value = false;
    }
    if (prefs.hideOfflineInterfaces) {
        showDisabledInterfaces.value = false;
    }
    if (prefs.disableVisualiserLiveLayout) {
        // Session override only. Do not overwrite the stored Live Layout pref.
        suppressLiveLayoutPersist.value = true;
        enablePhysics.value = false;
        suppressLiveLayoutPersist.value = false;
    }
    if (prefs.visualiserReloadSeconds === 0) {
        suppressAutoReloadPersist.value = true;
        autoReload.value = false;
        suppressAutoReloadPersist.value = false;
    }
}

function resolveEngineMode() {
    warmVisualiserWasm()
        .then((ok) => {
            if (rendererMode.value === "webgl") {
                engineMode.value = "webgl";
                return;
            }
            engineMode.value = ok && isVisualiserWasmReady() ? "wasm" : "fallback";
        })
        .catch(() => {
            if (rendererMode.value === "webgl") {
                engineMode.value = "webgl";
                return;
            }
            engineMode.value = "fallback";
        });
}

function startFpsMeter() {
    stopFpsMeter();
    if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
    }
    fpsFrames.value = 0;
    fpsIntervalId.value = setInterval(() => {
        fps.value = fpsFrames.value;
        fpsFrames.value = 0;
        if (engineMode.value === "checking") {
            if (rendererMode.value === "webgl") {
                engineMode.value = "webgl";
            } else if (isVisualiserWasmReady()) {
                engineMode.value = "wasm";
            }
        }
    }, 1000);
}

function stopFpsMeter() {
    if (fpsIntervalId.value != null) {
        clearInterval(fpsIntervalId.value);
        fpsIntervalId.value = null;
    }
}

function snapshotNodePositions() {
    if (webglEngine.value) {
        const snap = webglEngine.value.getPositions() || {};
        const out = {};
        for (const [id, p] of Object.entries(snap)) {
            if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
                out[id] = { x: p.x, y: p.y };
            }
        }
        return out;
    }
    const out = {};
    if (!network.value || typeof network.value.getPositions !== "function") {
        return out;
    }
    const ids = nodes.value.getIds();
    const snap = network.value.getPositions(ids);
    if (!snap) return out;
    for (const id of ids) {
        const p = snap[id];
        if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
            out[id] = { x: p.x, y: p.y };
        }
    }
    return out;
}

async function persistVisualiserCache() {
    const identityHash = config.value?.identity_hash;
    if (!identityHash) return;
    const pathTableSnapshot = pathTable.value;
    const announcesSnapshot = announces.value;
    const positions = { ...cachedPositions.value, ...snapshotNodePositions() };
    cachedPositions.value = positions;
    await saveVisualiserCache({
        identityHash,
        pathTable: pathTableSnapshot,
        announces: announcesSnapshot,
        positions,
        pathSoftCap: VIZ_PATH_TABLE_SOFT_CAP,
        announceSoftCap: VIZ_ANNOUNCE_SOFT_CAP,
    });
}

function onUserHopMaxFilterChange(v) {
    hopMaxFilter.value = v;
    writeStoredHopMaxFilter(v);
}

async function getInterfaceStats() {
    try {
        const response = await interfaceStatsApi.listInterfaceStats({
            signal: abortController.value.signal,
        });
        interfaces.value = response.data.interface_stats?.interfaces ?? [];
    } catch (e) {
        if (window.api?.isCancel?.(e)) return;
        console.error("Failed to fetch interface stats", e);
    }
}

async function getDiscoveredInterfaces() {
    try {
        const response = await reticulumApi.listDiscoveredInterfaces({
            signal: abortController.value.signal,
        });
        discoveredInterfaces.value = response.data?.interfaces ?? [];
        discoveredActive.value = response.data?.active ?? [];
    } catch (e) {
        if (window.api?.isCancel?.(e)) return;
    }
}

async function getPathTableBatch(destinationHashes = null) {
    pathTable.value = [];
    try {
        loadingStatus.value = "Loading paths...";
        if (destinationHashes && destinationHashes.length > 0) {
            const resp = await pathTableApi.postPathTable(
                { destination_hashes: destinationHashes },
                {
                    signal: abortController.value.signal,
                }
            );
            pathTable.value.push(...resp.data.path_table);
        } else {
            const firstResp = await pathTableApi.getPathTable({
                params: { limit: pageSize.value, offset: 0 },
                signal: abortController.value.signal,
            });
            pathTable.value.push(...firstResp.data.path_table);
            const totalCount = firstResp.data.total_count;
            const softCap = VIZ_PATH_TABLE_SOFT_CAP;
            if (totalCount > pageSize.value) {
                const concurrency = pathFetchConcurrency.value;
                for (let offset = pageSize.value; offset < totalCount; offset += pageSize.value * concurrency) {
                    if (abortController.value.signal.aborted) return;
                    if (pathTable.value.length >= softCap) {
                        loadingStatus.value = `Loading paths (capped at ${softCap} / ${totalCount})`;
                        break;
                    }
                    const chunk = [];
                    for (let i = 0; i < concurrency && offset + i * pageSize.value < totalCount; i++) {
                        chunk.push(offset + i * pageSize.value);
                    }
                    const promises = chunk.map((o) =>
                        pathTableApi.getPathTable({
                            params: { limit: pageSize.value, offset: o },
                            signal: abortController.value.signal,
                        })
                    );
                    const responses = await Promise.all(promises);
                    for (const r of responses) {
                        const rows = r.data.path_table || [];
                        const room = softCap - pathTable.value.length;
                        if (room <= 0) break;
                        pathTable.value.push(...rows.slice(0, room));
                    }
                    loadingStatus.value = `Loading paths (${pathTable.value.length} / ${totalCount})`;
                }
            }
        }
    } catch (e) {
        if (window.api?.isCancel?.(e)) return;
        console.error("Failed to fetch path table batch", e);
    }
}

async function fetchAnnouncesForHashes(hashes) {
    if (!Array.isArray(hashes) || hashes.length === 0) {
        return;
    }
    const concurrency = pathFetchConcurrency.value;
    for (let i = 0; i < hashes.length; i += ANNOUNCE_HASH_CHUNK_SIZE * concurrency) {
        if (abortController.value.signal.aborted) return;
        const offsets = [];
        for (let j = 0; j < concurrency && i + j * ANNOUNCE_HASH_CHUNK_SIZE < hashes.length; j++) {
            offsets.push(i + j * ANNOUNCE_HASH_CHUNK_SIZE);
        }
        const promises = offsets.map((start) => {
            const chunk = hashes.slice(start, start + ANNOUNCE_HASH_CHUNK_SIZE);
            return announcesApi.postQuery(
                {
                    destination_hashes: chunk,
                    aspects: VIZ_ANNOUNCE_ASPECTS,
                },
                { signal: abortController.value.signal }
            );
        });
        let responses;
        try {
            responses = await Promise.all(promises);
        } catch (e) {
            if (abortController.value.signal.aborted || window.api?.isCancel?.(e)) return;
            console.error("Failed to fetch announce chunk", e);
            continue;
        }
        for (const resp of responses) {
            for (const announce of resp.data?.announces || []) {
                if (announce?.destination_hash) {
                    announces.value[announce.destination_hash] = announce;
                }
            }
        }
        loadingStatus.value = `Loading announces (${Object.keys(announces.value).length})`;
    }
}

async function ensureAnnouncesForPathHashes({ reset = false } = {}) {
    const needed = pathHashesWithinHopFilter(pathTable.value, hopMaxFilter.value);
    if (reset) {
        announces.value = {};
    }
    const missing = needed.filter((hash) => !announces.value[hash]);
    if (missing.length > 0) {
        loadingStatus.value = "Loading announces...";
        await fetchAnnouncesForHashes(missing);
    }
    if (needed.length > 0) {
        const neededSet = new Set(needed);
        for (const hash of Object.keys(announces.value)) {
            if (!neededSet.has(hash)) {
                delete announces.value[hash];
            }
        }
    }
    const announceKeys = Object.keys(announces.value);
    if (announceKeys.length > VIZ_ANNOUNCE_SOFT_CAP) {
        const neededSet = new Set(needed);
        const extras = announceKeys.filter((hash) => !neededSet.has(hash));
        const overflow = announceKeys.length - VIZ_ANNOUNCE_SOFT_CAP;
        for (const hash of extras.slice(0, overflow)) {
            delete announces.value[hash];
        }
    }
}

async function getConfig() {
    try {
        const response = await configApi.getConfig({
            signal: abortController.value.signal,
        });
        config.value = response.data.config;
    } catch (e) {
        if (window.api?.isCancel?.(e)) return;
        console.error("Failed to fetch config", e);
    }
}

async function getConversations() {
    try {
        const response = await lxmfApi.listConversations({
            signal: abortController.value.signal,
            params: { limit: 2000 },
        });
        conversations.value = {};
        for (const conversation of response.data.conversations) {
            conversations.value[conversation.destination_hash] = conversation;
        }
    } catch (e) {
        if (window.api?.isCancel?.(e)) return;
        console.error("Failed to fetch conversations", e);
    }
}

let createIconImageImpl = async () => null;
let restartAutoReloadIntervalFn = () => {};

const iconQueueApi = useVisualiserIconQueue({
    getAbortSignal: () => abortController.value?.signal,
    getNodes: () => nodes.value,
    getWebglEngine: () => webglEngine.value,
    createIconImage: (iconName, fg, bg, size) =>
        (exposedSetupState?.createIconImage ?? createIconImageImpl)(iconName, fg, bg, size),
    yieldToMain,
});

const { iconCache, iconQueue, iconQueueGeneration, currentLOD, scheduleIconQueue, runIconQueue } = iconQueueApi;

const {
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
    stopLoading,
    manualUpdate,
    onAutoReload,
    scheduleUpdateLOD,
    updateLOD,
    visibleLabelIds,
    pathTableInterfaceNames,
    update,
    processVisualization,
} = useNetworkGraph({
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
    restartAutoReloadInterval: () => restartAutoReloadIntervalFn(),
    getConfig,
    getInterfaceStats,
    getConversations,
    getDiscoveredInterfaces,
    getPathTableBatch,
    ensureAnnouncesForPathHashes,
    persistVisualiserCache,
    scheduleIconQueue,
});

createIconImageImpl = createIconImage;

function restartAutoReloadInterval() {
    clearInterval(reloadInterval.value);
    reloadInterval.value = null;
    let ms = effectiveVisualiserReloadMs(15000, batterySaverPrefs.value || loadBatterySaverPrefs());
    if (ms == null) {
        return;
    }
    if (useNetworkStore().liveTransportReady === true) {
        ms = Math.max(ms, 30000);
    }
    reloadInterval.value = setInterval(onAutoReload, ms);
}
restartAutoReloadIntervalFn = restartAutoReloadInterval;

function onIdentitySwitched() {
    vizRunGeneration.value += 1;
    iconQueueGeneration.value += 1;
    iconQueue.value = [];
    if (abortController.value) {
        abortController.value.abort();
    }
    abortController.value = new AbortController();
    cachedPositions.value = {};
    pathTable.value = [];
    announces.value = {};
    conversations.value = {};
    interfaces.value = [];
    discoveredInterfaces.value = [];
    discoveredActive.value = [];
    graphNodeCount.value = 0;
    graphEdgeCount.value = 0;
    config.value = null;
    if (webglEngine.value) {
        try {
            webglEngine.value.setGraph([], []);
        } catch {
            /* engine may already be torn down */
        }
    }
    try {
        nodes.value.clear();
        edges.value.clear();
    } catch {
        /* DataSet may already be destroyed */
    }
    void (exposedSetupState?.manualUpdate ?? manualUpdate)();
}

watch(autoReload, (val) => {
    if (!suppressAutoReloadPersist.value) {
        persistVisualiserAutoReload(val === true, { emit: false });
    }
    if (val) {
        if (displayNodeCount.value > 0) {
            void (exposedSetupState?.onAutoReload ?? onAutoReload)();
        } else {
            void (exposedSetupState?.manualUpdate ?? manualUpdate)();
        }
    }
    (exposedSetupState?.restartAutoReloadInterval ?? restartAutoReloadInterval)();
});

watch(enablePhysics, (val) => {
    if (!suppressLiveLayoutPersist.value) {
        persistVisualiserLiveLayout(val === true, { emit: false });
        if (val === true) {
            const prefs = loadBatterySaverPrefs();
            if (prefs.enabled && prefs.disableVisualiserLiveLayout) {
                batterySaverPrefs.value = saveBatterySaverPrefs({
                    disableVisualiserLiveLayout: false,
                });
            }
        }
    }
    (exposedSetupState?.refreshPhysicsEnabled ?? refreshPhysicsEnabled)();
});

watch(searchQuery, () => {
    if (searchDebounceTimer.value) clearTimeout(searchDebounceTimer.value);
    searchDebounceTimer.value = setTimeout(() => {
        searchDebounceTimer.value = null;
        (exposedSetupState?.processVisualization ?? processVisualization)();
    }, 120);
});

watch(hopMaxFilter, () => {
    if (hopFilterDebounceTimer.value) clearTimeout(hopFilterDebounceTimer.value);
    hopFilterDebounceTimer.value = setTimeout(async () => {
        hopFilterDebounceTimer.value = null;
        try {
            await (exposedSetupState?.ensureAnnouncesForPathHashes ?? ensureAnnouncesForPathHashes)();
            (exposedSetupState?.processVisualization ?? processVisualization)();
        } catch (e) {
            console.error("Failed to refresh announces for hop filter", e);
        }
    }, 80);
});

onMounted(() => {
    const setupState = getCurrentInstance()?.setupState ?? null;
    exposedSetupState = setupState;
    setExposedSetupState(setupState);
    const isMobile = window.innerWidth < 640;
    if (isMobile) {
        isShowingControls.value = false;
    }

    _visualiserPrefsHandler = async () => {
        const prevRenderer = preferredRenderer.value;
        const prevDisabled = showDisabledInterfaces.value;
        const prevDiscovered = showDiscoveredInterfaces.value;
        const prevViewMode = viewMode.value;
        syncVisualiserDisplayPrefs();
        applyBatterySaverVisualiserPrefs();
        webglEngine.value?.setViewMode?.(viewMode.value);
        if (preferredRenderer.value !== prevRenderer) {
            await (exposedSetupState?.reinitRenderer ?? reinitRenderer)();
            return;
        }
        if (viewMode.value !== prevViewMode && hasRenderer.value) {
            resetCameraOnNextGraph.value = true;
            refreshPhysicsEnabled({ skipSnapshot: true });
            (exposedSetupState?.processVisualization ?? processVisualization)();
            return;
        }
        const filtersChanged =
            showDisabledInterfaces.value !== prevDisabled || showDiscoveredInterfaces.value !== prevDiscovered;
        if (filtersChanged && hasRenderer.value) {
            (exposedSetupState?.processVisualization ?? processVisualization)();
        }
    };
    GlobalEmitter.on(VISUALISER_DISPLAY_PREFS_CHANGED, _visualiserPrefsHandler);

    _identitySwitchedHandler = () => {
        (exposedSetupState?.onIdentitySwitched ?? onIdentitySwitched)();
    };
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, _identitySwitchedHandler);

    _batterySaverPrefsHandler = (prefs) => {
        batterySaverPrefs.value = prefs || loadBatterySaverPrefs();
        applyBatterySaverVisualiserPrefs();
        (exposedSetupState?.restartAutoReloadInterval ?? restartAutoReloadInterval)();
        if (hasRenderer.value) {
            (exposedSetupState?.processVisualization ?? processVisualization)();
        }
    };
    GlobalEmitter.on(BATTERY_SAVER_CHANGED_EVENT, _batterySaverPrefsHandler);

    _websocketReconnectedHandler = () => {
        void (exposedSetupState?.onAutoReload ?? onAutoReload)();
    };
    GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, _websocketReconnectedHandler);

    _liveTransportReadyWatch = watch(
        () => useNetworkStore().liveTransportReady,
        () => {
            (exposedSetupState?.restartAutoReloadInterval ?? restartAutoReloadInterval)();
        }
    );

    if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
        _themeObserver = new MutationObserver(() => {
            webglEngine.value?.requestRedraw?.();
        });
        _themeObserver.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ["class"],
        });
    }

    syncVisualiserDisplayPrefs();
    applyBatterySaverVisualiserPrefs();
    resolveEngineMode();
    startFpsMeter();
    if (typeof document !== "undefined") {
        _visualiserVis = { hidden: document.visibilityState === "hidden" };
        _visualiserResume = { last: null };
        _visibilityHandler = () => {
            const edge = noteVisibilityEdge(_visualiserVis, document.visibilityState === "hidden");
            if (!edge.changed) {
                return;
            }
            if (edge.becameHidden) {
                stopFpsMeter();
                webglEngine.value?.setPageActive?.(false);
                clearInterval(reloadInterval.value);
                reloadInterval.value = null;
                if (network.value && enablePhysics.value) {
                    network.value.setOptions({
                        physics: { enabled: false },
                        edges: { smooth: VIZ_EDGE_SMOOTH },
                    });
                    physicsPausedForHidden.value = true;
                }
                return;
            }
            startFpsMeter();
            webglEngine.value?.setPageActive?.(true);
            if (physicsPausedForHidden.value && enablePhysics.value && network.value) {
                network.value.setOptions({
                    physics: { enabled: true },
                    edges: { smooth: VIZ_EDGE_SMOOTH },
                });
                physicsPausedForHidden.value = false;
            }
            (exposedSetupState?.restartAutoReloadInterval ?? restartAutoReloadInterval)();
            if (autoReload.value && takeVisibleResume(_visualiserResume)) {
                void (exposedSetupState?.onAutoReload ?? onAutoReload)();
            }
        };
        document.addEventListener("visibilitychange", _visibilityHandler);
    }
    nextTick(() => {
        (exposedSetupState?.init ?? init)();
    });
});

onBeforeUnmount(() => {
    markVizUnmounted();
    if (abortController.value) {
        abortController.value.abort();
    }
    iconQueue.value = [];
    iconQueueGeneration.value += 1;
    if (_visualiserPrefsHandler) {
        GlobalEmitter.off(VISUALISER_DISPLAY_PREFS_CHANGED, _visualiserPrefsHandler);
    }
    if (_identitySwitchedHandler) {
        GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, _identitySwitchedHandler);
    }
    if (_batterySaverPrefsHandler) {
        GlobalEmitter.off(BATTERY_SAVER_CHANGED_EVENT, _batterySaverPrefsHandler);
    }
    if (_websocketReconnectedHandler) {
        GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, _websocketReconnectedHandler);
        _websocketReconnectedHandler = null;
    }
    if (typeof _liveTransportReadyWatch === "function") {
        _liveTransportReadyWatch();
        _liveTransportReadyWatch = null;
    }
    if (_themeObserver) {
        _themeObserver.disconnect();
        _themeObserver = null;
    }
    if (_visibilityHandler && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", _visibilityHandler);
        _visibilityHandler = null;
    }
    clearInterval(reloadInterval.value);
    if (hopFilterDebounceTimer.value) {
        clearTimeout(hopFilterDebounceTimer.value);
        hopFilterDebounceTimer.value = null;
    }
    if (searchDebounceTimer.value) {
        clearTimeout(searchDebounceTimer.value);
        searchDebounceTimer.value = null;
    }
    if (lodRafId.value != null) {
        cancelAnimationFrame(lodRafId.value);
        lodRafId.value = null;
    }
    stopFpsMeter();
    if (webglEngine.value) {
        if (typeof webglEngine.value.destroy === "function") {
            webglEngine.value.destroy();
        }
        webglEngine.value = null;
    }
    if (network.value) {
        if (typeof network.value.destroy === "function") {
            network.value.destroy();
        }
        network.value = null;
    }
    // Clear icon cache to free memory
    const revokedUrls = new Set();
    const keys = Object.keys(iconCache.value);
    for (const key of keys) {
        const url = iconCache.value[key];
        if (url && url.startsWith("blob:") && !revokedUrls.has(url)) {
            URL.revokeObjectURL(url);
            revokedUrls.add(url);
        }
        delete iconCache.value[key];
    }
    iconCache.value = {};
    pathTable.value = [];
    announces.value = {};
    conversations.value = {};
    try {
        nodes.value.clear();
        edges.value.clear();
    } catch {
        /* DataSet may already be destroyed with the network */
    }
});

defineExpose({
    reticulumLogoPath,
    config,
    autoReload,
    reloadInterval,
    isShowingControls,
    isUpdating,
    isLoading,
    enablePhysics,
    preferredRenderer,
    viewMode,
    showDisabledInterfaces,
    showDiscoveredInterfaces,
    loadingStatus,
    loadedNodesCount,
    totalNodesToLoad,
    currentBatch,
    totalBatches,
    interfaces,
    discoveredInterfaces,
    discoveredActive,
    pathTable,
    announces,
    conversations,
    network,
    webglEngine,
    rendererMode,
    graphNodeCount,
    graphEdgeCount,
    hoverTooltip,
    nodes,
    edges,
    pageSize,
    searchQuery,
    hopMaxFilter,
    hopFilterDebounceTimer,
    searchDebounceTimer,
    abortController,
    didDisableStabilization,
    vizChunkSize,
    pathFetchConcurrency,
    lodRafId,
    vizRunGeneration,
    updateSeq,
    physicsPausedForDrag,
    engineMode,
    fps,
    fpsIntervalId,
    fpsFrames,
    physicsPausedForHidden,
    cachedPositions,
    resetCameraOnNextGraph,
    batterySaverPrefs,
    suppressLiveLayoutPersist,
    suppressAutoReloadPersist,
    resolveVisualiserIsDark,
    applyBatterySaverVisualiserPrefs,
    restartAutoReloadInterval,
    resolveEngineMode,
    startFpsMeter,
    stopFpsMeter,
    snapshotNodePositions,
    onIdentitySwitched,
    onUserHopMaxFilterChange,
    canvasToIconUrl,
    getMdiIconSvg,
    syncVisualiserDisplayPrefs,
    onViewModeChange,
    destroyActiveRenderer,
    refreshPhysicsEnabled,
    snapshotNetworkPositions,
    resettleLayoutFromNetwork,
    pickStablePosition,
    onWebGLSceneFailure,
    onWebGLNodeActivate,
    openAnnounceDestination,
    onWebGLHover,
    stopLoading,
    init,
    update,
    manualUpdate,
    onAutoReload,
    processVisualization,
    createIconImage,
    runIconQueue,
    scheduleIconQueue,
    iconCache,
    iconQueue,
    iconQueueGeneration,
    currentLOD,
    scheduleUpdateLOD,
    updateLOD,
    visibleLabelIds,
    nodeColor,
    pathHopCount,
    isDirectPathHop,
    directEdgeColor,
    multiHopEdgeColor,
    interfaceDisplayLabel,
    pathTableInterfaceNames,
    getNodeLODProps,
    onlineInterfaces,
    offlineInterfaces,
    hopFilterMax,
    displayNodeCount,
    displayEdgeCount,
    hasRenderer,
});
</script>

<style>
.vis-network:focus {
    outline: none;
}

.vis-tooltip {
    color: #f4f4f5 !important;
    background: rgba(9, 9, 11, 0.92) !important;
    border: 1px solid rgba(63, 63, 70, 0.5) !important;
    border-radius: 12px !important;
    padding: 12px 16px !important;
    font-size: 13px !important;
    font-weight: 500 !important;
    font-style: normal !important;
    font-family:
        system-ui,
        -apple-system,
        "Segoe UI",
        sans-serif !important;
    line-height: 1.5 !important;
    pointer-events: none !important;
}

#network,
#network-webgl {
    background-color: #f8fafc;
    background-image: radial-gradient(#e2e8f0 1px, transparent 1px);
    background-size: 32px 32px;
}

.dark #network,
.dark #network-webgl {
    background-color: #09090b;
    background-image: radial-gradient(#18181b 1px, transparent 1px);
    background-size: 32px 32px;
}

#network-webgl,
.network-webgl-labels {
    image-rendering: auto;
}

.network-webgl-labels {
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
}
</style>
