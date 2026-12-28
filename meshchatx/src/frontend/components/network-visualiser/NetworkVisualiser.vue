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
import { useNetworkVisualiser } from "./useNetworkVisualiser.js";
import { resolveVisualiserIsDark } from "./networkVisualiserRuntime.js";
import NetworkHoverTooltip from "./NetworkHoverTooltip.vue";
import NetworkCanvasHost from "./NetworkCanvasHost.vue";
import NetworkVisualiserLoadingOverlay from "./internal/NetworkVisualiserLoadingOverlay.vue";
import NetworkVisualiserToolbar from "./internal/NetworkVisualiserToolbar.vue";
import NetworkVisualiserLegend from "./internal/NetworkVisualiserLegend.vue";
import * as lxmfApi from "../../js/api/lxmf.js";

defineOptions({ name: "NetworkVisualiser" });

const page = useNetworkVisualiser({ getConversations });

async function getConversations() {
    try {
        const response = await lxmfApi.listConversations({
            signal: page.abortController.value.signal,
            params: { limit: 2000 },
        });
        page.conversations.value = {};
        for (const conversation of response.data.conversations) {
            page.conversations.value[conversation.destination_hash] = conversation;
        }
    } catch (e) {
        if (window.api?.isCancel?.(e)) return;
        console.error("Failed to fetch conversations", e);
    }
}
const {
    onUserHopMaxFilterChange,
    webglCanvas,
    onlineInterfaces,
    offlineInterfaces,
    displayNodeCount,
    displayEdgeCount,
    autoReload,
    isShowingControls,
    isUpdating,
    isLoading,
    enablePhysics,
    preferredRenderer,
    viewMode,
    showDiscoveredInterfaces,
    loadingStatus,
    loadedNodesCount,
    totalNodesToLoad,
    currentBatch,
    totalBatches,
    interfaces,
    discoveredInterfaces,
    network,
    rendererMode,
    hoverTooltip,
    nodes,
    searchQuery,
    hopMaxFilter,
    engineMode,
    fps,
    onPreferredRendererChange,
    onViewModeChange,
    stopLoading,
    manualUpdate,
    update,
    abortController,
    announces,
    cachedPositions,
    config,
    conversations,
    createIconImage,
    currentLOD,
    discoveredActive,
    edges,
    ensureAnnouncesForPathHashes,
    getConfig,
    getConversations: pageGetConversations,
    getDiscoveredInterfaces,
    getInterfaceStats,
    getPathTableBatch,
    graphEdgeCount,
    graphNodeCount,
    hasRenderer,
    iconCache,
    iconQueue,
    iconQueueGeneration,
    iconQueueRunning,
    init,
    onAutoReload,
    onIdentitySwitched,
    pageSize,
    pathTable,
    persistVisualiserCache,
    processVisualization,
    runIconQueue,
    scheduleIconQueue,
    showDisabledInterfaces,
    updateLOD,
    webglEngine,
} = page;

void pageGetConversations;
void resolveVisualiserIsDark;

defineExpose({
    reticulumLogoPath: page.reticulumLogoPath,
    config: page.config,
    autoReload: page.autoReload,
    reloadInterval: page.reloadInterval,
    isShowingControls: page.isShowingControls,
    isUpdating: page.isUpdating,
    isLoading: page.isLoading,
    enablePhysics: page.enablePhysics,
    preferredRenderer: page.preferredRenderer,
    viewMode: page.viewMode,
    showDisabledInterfaces: page.showDisabledInterfaces,
    showDiscoveredInterfaces: page.showDiscoveredInterfaces,
    loadingStatus: page.loadingStatus,
    loadedNodesCount: page.loadedNodesCount,
    totalNodesToLoad: page.totalNodesToLoad,
    currentBatch: page.currentBatch,
    totalBatches: page.totalBatches,
    interfaces: page.interfaces,
    discoveredInterfaces: page.discoveredInterfaces,
    discoveredActive: page.discoveredActive,
    pathTable: page.pathTable,
    announces: page.announces,
    conversations: page.conversations,
    network: page.network,
    webglEngine: page.webglEngine,
    rendererMode: page.rendererMode,
    graphNodeCount: page.graphNodeCount,
    graphEdgeCount: page.graphEdgeCount,
    hoverTooltip: page.hoverTooltip,
    nodes: page.nodes,
    edges: page.edges,
    pageSize: page.pageSize,
    searchQuery: page.searchQuery,
    hopMaxFilter: page.hopMaxFilter,
    hopFilterDebounceTimer: page.hopFilterDebounceTimer,
    searchDebounceTimer: page.searchDebounceTimer,
    abortController: page.abortController,
    didDisableStabilization: page.didDisableStabilization,
    vizChunkSize: page.vizChunkSize,
    pathFetchConcurrency: page.pathFetchConcurrency,
    lodRafId: page.lodRafId,
    vizRunGeneration: page.vizRunGeneration,
    updateSeq: page.updateSeq,
    physicsPausedForDrag: page.physicsPausedForDrag,
    engineMode: page.engineMode,
    fps: page.fps,
    fpsIntervalId: page.fpsIntervalId,
    fpsFrames: page.fpsFrames,
    physicsPausedForHidden: page.physicsPausedForHidden,
    cachedPositions: page.cachedPositions,
    resetCameraOnNextGraph: page.resetCameraOnNextGraph,
    batterySaverPrefs: page.batterySaverPrefs,
    suppressLiveLayoutPersist: page.suppressLiveLayoutPersist,
    suppressAutoReloadPersist: page.suppressAutoReloadPersist,
    resolveVisualiserIsDark,
    applyBatterySaverVisualiserPrefs: page.applyBatterySaverVisualiserPrefs,
    restartAutoReloadInterval: page.restartAutoReloadInterval,
    resolveEngineMode: page.resolveEngineMode,
    startFpsMeter: page.startFpsMeter,
    stopFpsMeter: page.stopFpsMeter,
    snapshotNodePositions: page.snapshotNodePositions,
    onIdentitySwitched: page.onIdentitySwitched,
    onUserHopMaxFilterChange: page.onUserHopMaxFilterChange,
    canvasToIconUrl: page.canvasToIconUrl,
    getMdiIconSvg: page.getMdiIconSvg,
    syncVisualiserDisplayPrefs: page.syncVisualiserDisplayPrefs,
    onViewModeChange: page.onViewModeChange,
    destroyActiveRenderer: page.destroyActiveRenderer,
    refreshPhysicsEnabled: page.refreshPhysicsEnabled,
    snapshotNetworkPositions: page.snapshotNetworkPositions,
    resettleLayoutFromNetwork: page.resettleLayoutFromNetwork,
    pickStablePosition: page.pickStablePosition,
    onWebGLSceneFailure: page.onWebGLSceneFailure,
    onWebGLNodeActivate: page.onWebGLNodeActivate,
    openAnnounceDestination: page.openAnnounceDestination,
    onWebGLHover: page.onWebGLHover,
    stopLoading: page.stopLoading,
    init: page.init,
    update: page.update,
    manualUpdate: page.manualUpdate,
    onAutoReload: page.onAutoReload,
    processVisualization: page.processVisualization,
    createIconImage: page.createIconImage,
    runIconQueue: page.runIconQueue,
    scheduleIconQueue: page.scheduleIconQueue,
    iconCache: page.iconCache,
    iconQueue: page.iconQueue,
    iconQueueGeneration: page.iconQueueGeneration,
    iconQueueRunning: page.iconQueueRunning,
    currentLOD: page.currentLOD,
    scheduleUpdateLOD: page.scheduleUpdateLOD,
    updateLOD: page.updateLOD,
    visibleLabelIds: page.visibleLabelIds,
    nodeColor: page.nodeColor,
    pathHopCount: page.pathHopCount,
    isDirectPathHop: page.isDirectPathHop,
    directEdgeColor: page.directEdgeColor,
    multiHopEdgeColor: page.multiHopEdgeColor,
    interfaceDisplayLabel: page.interfaceDisplayLabel,
    pathTableInterfaceNames: page.pathTableInterfaceNames,
    getNodeLODProps: page.getNodeLODProps,
    onlineInterfaces: page.onlineInterfaces,
    offlineInterfaces: page.offlineInterfaces,
    hopFilterMax: page.hopFilterMax,
    displayNodeCount: page.displayNodeCount,
    displayEdgeCount: page.displayEdgeCount,
    hasRenderer: page.hasRenderer,
    getConfig: page.getConfig,
    getInterfaceStats: page.getInterfaceStats,
    getConversations,
    getDiscoveredInterfaces: page.getDiscoveredInterfaces,
    getPathTableBatch: page.getPathTableBatch,
    ensureAnnouncesForPathHashes: page.ensureAnnouncesForPathHashes,
    persistVisualiserCache: page.persistVisualiserCache,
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
