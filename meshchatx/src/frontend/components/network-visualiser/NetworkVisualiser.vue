<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div class="flex-1 h-full min-w-0 relative dark:bg-sem-surface overflow-hidden">
        <!-- vis-network fallback canvas host -->
        <div id="network" class="w-full h-full" :class="{ hidden: rendererMode === 'webgl' }"></div>
        <!-- WebGL + WASM scene (preferred when available) -->
        <canvas
            id="network-webgl"
            ref="webglCanvas"
            class="w-full h-full absolute inset-0"
            :class="{ hidden: rendererMode !== 'webgl' }"
        ></canvas>
        <div
            v-if="rendererMode === 'webgl' && hoverTooltip"
            class="pointer-events-none absolute z-20 max-w-xs rounded-xl border border-zinc-600/50 bg-sem-surface px-3 py-2 text-xs font-medium text-sem-fg shadow-lg whitespace-pre-line"
            :style="{ left: `${hoverTooltip.x + 12}px`, top: `${hoverTooltip.y + 12}px` }"
        >
            {{ hoverTooltip.text }}
        </div>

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
import { useConfigStore } from "../../js/stores/configStore";
import { useVisualiserIconQueue } from "../../js/network/useVisualiserIconQueue.js";

import "vis-network/styles/vis-network.css";
import { Network } from "vis-network";
import { DataSet } from "vis-data";
import { getMdiIconPath } from "../../js/mdiIconNames.js";
import Utils from "../../js/Utils";
import GlobalEmitter from "../../js/GlobalEmitter";
import NetworkVisualiserLoadingOverlay from "./internal/NetworkVisualiserLoadingOverlay.vue";
import NetworkVisualiserToolbar from "./internal/NetworkVisualiserToolbar.vue";
import NetworkVisualiserLegend from "./internal/NetworkVisualiserLegend.vue";
import {
    ANNOUNCE_HASH_CHUNK_SIZE,
    VIZ_ANNOUNCE_ASPECTS,
    VIZ_ANNOUNCE_SOFT_CAP,
    VIZ_PATH_TABLE_SOFT_CAP,
    buildFullGraph,
    computeLodUpdates,
    declutterLabelBoxes,
    hashposXY,
    lodLevelFromScale,
    pathHashesWithinHopFilter,
    layoutSpringLength,
    pickAdaptiveFetchConcurrency,
    settleLayout,
    warmVisualiserWasm,
} from "../../js/networkVisualiserPerf.js";
import { isVisualiserWasmReady } from "../../js/VisualiserWasmLoader.js";
import { canUseVisualiserWebGL, createVisualiserWebGLEngine } from "../../js/networkVisualiserWebGLEngine.js";
import { noteVisibilityEdge, takeVisibleResume } from "../../js/idlePower.js";
import { loadVisualiserCache, saveVisualiserCache } from "../../js/networkVisualiserCache.js";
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
    persistVisualiserRenderer,
    persistVisualiserViewMode,
    VISUALISER_DISPLAY_PREFS_CHANGED,
} from "../../js/settings/settingsVisualiserPrefs.js";
import ToastUtils from "../../js/ToastUtils";
import { EMITTER_EVENTS } from "../../js/constants";
import { useTranslateUi } from "../../js/localeLoader.js";
import * as announcesApi from "../../js/api/announces.js";
import * as configApi from "../../js/api/config.js";
import * as interfaceStatsApi from "../../js/api/interfaceStats.js";
import * as lxmfApi from "../../js/api/lxmf.js";
import * as pathTableApi from "../../js/api/pathTable.js";
import * as reticulumApi from "../../js/api/reticulum.js";

const HOP_MAX_FILTER_STORAGE_KEY = "meshchatx.visualiser.maxHops";

function readStoredHopMaxFilter() {
    if (typeof localStorage === "undefined") return 4;
    try {
        const raw = localStorage.getItem(HOP_MAX_FILTER_STORAGE_KEY);
        if (raw === null || raw === "") return 4;
        const v = JSON.parse(raw);
        if (v === null) return null;
        if (typeof v === "number" && Number.isFinite(v)) {
            return Math.max(0, Math.min(128, Math.round(v)));
        }
    } catch {
        return 4;
    }
    return 4;
}

function writeStoredHopMaxFilter(v) {
    if (typeof localStorage === "undefined") return;
    try {
        localStorage.setItem(HOP_MAX_FILTER_STORAGE_KEY, JSON.stringify(v));
    } catch {
        return;
    }
}

/*
 * Yields control back to the browser so it can paint, dispatch input events,
 * and run other tasks. Prefers the prioritized task scheduler when available
 * (Chromium 94+) and falls back to a zero-delay timer everywhere
 * else. setTimeout(0) is intentionally used over Promise.resolve() because
 * microtasks do not give the renderer a chance to repaint.
 */
function yieldToMain() {
    if (typeof window !== "undefined" && window.scheduler) {
        if (typeof window.scheduler.yield === "function") {
            return window.scheduler.yield();
        }
        if (typeof window.scheduler.postTask === "function") {
            return new Promise((resolve) => {
                window.scheduler.postTask(resolve, { priority: "user-blocking" });
            });
        }
    }
    return new Promise((resolve) => setTimeout(resolve, 0));
}

/*
 * Pick a visualisation chunk size that scales down on weak hardware. ARM SBCs
 * commonly report 4 logical cores. Phones/SoCs frequently report 2. Desktop
 * uses large chunks (fewer DataSet updates / yields) so wall-clock build time
 * stays competitive with upstream's single-pass update.
 */
function pickAdaptiveChunkSize() {
    const cores = (typeof navigator !== "undefined" && navigator.hardwareConcurrency) || 4;
    if (cores <= 2) return 60;
    if (cores <= 4) return 120;
    if (cores <= 6) return 250;
    return 500;
}

/* Skip event-loop yields when the path table is small enough for one paint. */
const VIZ_SYNC_PATH_THRESHOLD = 180;

/*
 * Straight edges ({ enabled: false } object, never the boolean false). Boolean
 * smooth breaks vis-network 9.x on later setOptions(). "continuous" curves
 * recompute every drag frame and are too heavy once the graph is large.
 */
const VIZ_EDGE_SMOOTH = { enabled: false };

defineOptions({ name: "NetworkVisualiser" });

const t = useTranslateUi();
const instance = getCurrentInstance();

function getRouter() {
    return instance?.proxy?.$router;
}

let _vizUnmounted = false;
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

const iconQueueApi = useVisualiserIconQueue({
    getAbortSignal: () => abortController.value?.signal,
    getNodes: () => nodes.value,
    getWebglEngine: () => webglEngine.value,
    createIconImage: (iconName, fg, bg, size) =>
        (exposedSetupState?.createIconImage ?? createIconImage)(iconName, fg, bg, size),
    yieldToMain,
});

const { iconCache, iconQueue, iconQueueGeneration, currentLOD, scheduleIconQueue, runIconQueue } = iconQueueApi;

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

function resolveVisualiserIsDark() {
    const theme = useConfigStore().config?.theme;
    if (theme === "light") {
        return false;
    }
    if (theme === "dark") {
        return true;
    }
    if (typeof document !== "undefined") {
        return document.documentElement.classList.contains("dark");
    }
    return false;
}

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

async function createIconImage(iconName, foregroundColor, backgroundColor, size = 64) {
    const cacheKey = `${iconName}-${foregroundColor}-${backgroundColor}-${size}`;
    if (iconCache.value[cacheKey]) {
        return iconCache.value[cacheKey];
    }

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
        const innerShadow = ctx.createRadialGradient(size / 2, size / 2, size / 2 - 10, size / 2, size / 2, size / 2);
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

function getMdiIconSvg(iconName, foregroundColor) {
    const iconPath = getMdiIconPath(iconName);

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="${foregroundColor}" d="${iconPath}"/></svg>`;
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

function pickStablePosition(id, posById, initialFn) {
    const prev = posById[id];
    if (prev && Number.isFinite(prev.x) && Number.isFinite(prev.y)) {
        return { x: prev.x, y: prev.y };
    }
    const v = initialFn();
    posById[id] = { x: v.x, y: v.y };
    return v;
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

function nodeColor(border, background) {
    return {
        border,
        background,
        highlight: { border, background },
        hover: { border, background },
    };
}

function pathHopCount(hops) {
    const n = Number(hops);
    return Number.isFinite(n) ? n : null;
}

function isDirectPathHop(hops) {
    return pathHopCount(hops) === 1;
}

function directEdgeColor(isDarkMode) {
    return {
        color: isDarkMode ? "#34d399" : "#10b981",
        opacity: 1,
    };
}

function multiHopEdgeColor(isDarkMode) {
    return {
        color: isDarkMode ? "#60a5fa" : "#3b82f6",
        opacity: 0.5,
    };
}

function interfaceDisplayLabel(name) {
    if (!name) return "Interface";
    const bracket = name.match(/\[([^\]]+)\]/);
    if (bracket) return bracket[1];
    if (name.length > 28) return `${name.slice(0, 25)}...`;
    return name;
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

function getNodeLODProps(node, lod) {
    const isDarkMode = document.documentElement.classList.contains("dark");
    const fontColor = isDarkMode ? "#ffffff" : "#000000";
    const blueBorder = "#3b82f6";
    const blueBg = isDarkMode ? "#1e40af" : "#eff6ff";

    if (lod === "low") {
        const isInterface = node.group === "interface";
        const baseColor = isInterface && node.color ? node.color : nodeColor(blueBorder, blueBg);
        return {
            id: node.id,
            shape: "dot",
            size: node.id === "me" ? 15 : 10,
            font: { size: 0 },
            color: baseColor,
        };
    } else if (lod === "medium") {
        const props = {
            id: node.id,
            shape: node._originalShape || "circularImage",
            size: node._originalSize || (node.id === "me" ? 50 : 25),
            font: { size: 0 },
        };
        // Low LOD stamps a generic blue over node.color. Hand back
        // the semantic color stashed at build time.
        const semantic = node._originalColor || node.color;
        if (semantic) props.color = semantic;
        return props;
    } else {
        const props = {
            id: node.id,
            shape: node._originalShape || "circularImage",
            size: node._originalSize || (node.id === "me" ? 50 : 25),
            font: { size: node.id === "me" ? 16 : 11, color: fontColor },
        };
        const semantic = node._originalColor || node.color;
        if (semantic) props.color = semantic;
        return props;
    }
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
            if (!matchesSearch(discLabel) && !matchesSearch(disc.reachable_on) && !matchesSearch(disc.transport_id)) {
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
        silent && network.value && enablePhysics.value && !physicsPausedForDrag.value && (lowFps || applyLimit > 1000);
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
    exposedSetupState = getCurrentInstance()?.setupState ?? null;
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
    _vizUnmounted = true;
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
        webglEngine.value.destroy();
        webglEngine.value = null;
    }
    if (network.value) {
        network.value.destroy();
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
