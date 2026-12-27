// SPDX-License-Identifier: 0BSD

import { lodLevelFromScale, computeLodUpdates } from "../../js/networkVisualiserPerf.js";
import { declutterLabelBoxes } from "../../js/networkVisualiserPerf.js";
import { VIZ_EDGE_SMOOTH } from "./networkVisualiserLimits.js";

export function useNetworkGraphLod(options = {}) {
    const {
        vizRunGeneration,
        updateSeq,
        iconQueueGeneration,
        iconQueue,
        abortController,
        network,
        physicsPausedForDrag,
        enablePhysics,
        isLoading,
        isUpdating,
        totalNodesToLoad,
        loadedNodesCount,
        currentBatch,
        totalBatches,
        graphNodeCount,
        graphEdgeCount,
        getExposedSetupState,
        scheduleIconQueue,
        update,
        lodRafId,
        currentLOD,
        nodes,
        pathTable,
        autoReload,
    } = options;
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
        // A fresh controller comes from (getExposedSetupState()?.update ?? update)() so the next run works.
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
            await (getExposedSetupState()?.update ?? update)({ silent: false });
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
            await (getExposedSetupState()?.update ?? update)({ silent: true });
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
            (getExposedSetupState()?.scheduleIconQueue ?? scheduleIconQueue)();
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

    return {
        stopLoading,
        manualUpdate,
        onAutoReload,
        scheduleUpdateLOD,
        updateLOD,
        visibleLabelIds,
    };
}
