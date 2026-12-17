// SPDX-License-Identifier: 0BSD

import {
    extentDiagonal as computeExtentDiagonal,
    buildClusterItems as buildClusterItemsHelper,
} from "./internal/clusterUtils.js";
import { getDiscoveredIconName as getDiscoveredIconNameHelper } from "./internal/discoveredIcons.js";
import { dedupeDiscoveredMapNodes as dedupeDiscoveredMapNodesHelper } from "./internal/mapDedupe.js";

function isMbtilesFile(file) {
    const name = (file?.name || "").toLowerCase();
    return Boolean(name.endsWith(".mbtiles") || name.endsWith(".pmtiles"));
}

function dedupeDiscoveredMapNodes(nodes) {
    return dedupeDiscoveredMapNodesHelper(nodes);
}

function buildClusterItems(feature) {
    return buildClusterItemsHelper(feature);
}

function extentDiagonal(extent) {
    return computeExtentDiagonal(extent);
}

function formatTimestamp(ts) {
    return new Date(ts * 1000).toLocaleString();
}

function getDiscoveredIconName(node) {
    return getDiscoveredIconNameHelper(node);
}

export {
    isMbtilesFile,
    dedupeDiscoveredMapNodes,
    buildClusterItems,
    extentDiagonal,
    formatTimestamp,
    getDiscoveredIconName,
};
