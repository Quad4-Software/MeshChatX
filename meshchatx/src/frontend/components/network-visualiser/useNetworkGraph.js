// SPDX-License-Identifier: 0BSD

import { loadVisualiserCache } from "../../js/networkVisualiserCache.js";
import { warmVisualiserWasm } from "../../js/networkVisualiserPerf.js";
import { useNetworkGraphLod } from "./useNetworkGraphLod.js";
import { useNetworkGraphIcons } from "./useNetworkGraphIcons.js";
import { useNetworkGraphRenderer } from "./useNetworkGraphRenderer.js";
import { useNetworkGraphProcess } from "./useNetworkGraphProcess.js";

export function useNetworkGraph(options = {}) {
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

    const runtime = {
        getExposedSetupState: () => exposedSetupState,
        isVizUnmounted: () => _vizUnmounted,
        getScheduleUpdateLOD: () => graphLodApi?.scheduleUpdateLOD,
        getManualUpdate: () => graphLodApi?.manualUpdate,
        getProcessVisualization: () => graphProcess?.processVisualization,
    };
    let graphLodApi = null;

    const graphRenderer = useNetworkGraphRenderer(options, runtime);
    const {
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
    } = graphRenderer;

    const graphProcess = useNetworkGraphProcess(options, runtime);
    const { processVisualization, pathTableInterfaceNames } = graphProcess;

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

    const graphIcons = useNetworkGraphIcons({
        iconCache,
        abortController,
    });
    const { createIconImage, canvasToIconUrl } = graphIcons;

    graphLodApi = useNetworkGraphLod({
        ...options,
        getExposedSetupState: () => exposedSetupState,
        scheduleIconQueue,
        update,
    });
    const { stopLoading, manualUpdate, onAutoReload, scheduleUpdateLOD, updateLOD, visibleLabelIds } = graphLodApi;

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
