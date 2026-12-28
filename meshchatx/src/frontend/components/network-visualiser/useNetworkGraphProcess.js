// SPDX-License-Identifier: 0BSD

import Utils from "../../js/Utils";
import { loadBatterySaverPrefs } from "../../js/settings/batterySaverPrefs.js";
import { nodeColor, directEdgeColor, getNodeLODProps, interfaceDisplayLabel } from "./networkVisualiserStyle.js";
import { yieldToMain, pickStablePosition, resolveVisualiserIsDark } from "./networkVisualiserRuntime.js";
import { VIZ_EDGE_SMOOTH, VIZ_SYNC_PATH_THRESHOLD } from "./networkVisualiserLimits.js";
import {
    VIZ_ANNOUNCE_ASPECTS,
    buildFullGraph,
    hashposXY,
    layoutSpringLength,
    settleLayout,
} from "../../js/networkVisualiserPerf.js";
import { isVisualiserWasmReady } from "../../js/VisualiserWasmLoader.js";

export function useNetworkGraphProcess(options = {}, runtime = {}) {
    const {
        iconCache,
        abortController,
        showDisabledInterfaces,
        showDiscoveredInterfaces,
        enablePhysics,
        network,
        nodes,
        edges,
        rendererMode,
        webglEngine,
        fps,
        physicsPausedForDrag,
        cachedPositions,
        vizRunGeneration,
        iconQueueGeneration,
        iconQueue,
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
        didDisableStabilization,
        vizChunkSize,
        graphNodeCount,
        graphEdgeCount,
        resetCameraOnNextGraph,
        batterySaverPrefs,
        scheduleIconQueue,
    } = options;

    function pathTableInterfaceNames() {
        const names = new Set();
        for (const entry of pathTable.value) {
            if (!entry?.interface || entry.hops == null) continue;
            if (hopFilterMax.value != null && entry.hops > hopFilterMax.value) continue;
            names.add(entry.interface);
        }
        return names;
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
            (runtime.getExposedSetupState()?.scheduleIconQueue ?? scheduleIconQueue)();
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
        (runtime.getExposedSetupState()?.scheduleIconQueue ?? scheduleIconQueue)();
    }

    return {
        processVisualization,
        pathTableInterfaceNames,
    };
}
