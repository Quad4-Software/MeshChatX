// SPDX-License-Identifier: 0BSD

import { computed } from "vue";

export function useMapPageExportEstimates(options) {
    const { selectedBbox, exportMinZoom, exportMaxZoom, lonToTileMin, lonToTileMax, latToTile, MAX_EXPORT_TILES } =
        options;

    const estimatedTiles = computed(() => {
        if (!selectedBbox.value) return 0;
        const [minLon, minLat, maxLon, maxLat] = selectedBbox.value;
        if (
            !Number.isFinite(minLon) ||
            !Number.isFinite(minLat) ||
            !Number.isFinite(maxLon) ||
            !Number.isFinite(maxLat)
        ) {
            return 0;
        }
        let total = 0;
        const minZoom = Math.max(0, Math.floor(exportMinZoom.value));
        const maxZoom = Math.max(minZoom, Math.min(22, Math.floor(exportMaxZoom.value)));
        for (let z = minZoom; z <= maxZoom; z++) {
            const n = 2 ** z;
            const lonSpan = maxLon - minLon;
            let xCount;
            const x1 = lonToTileMin(minLon, z);
            const x2 = lonToTileMax(maxLon, z);
            if (lonSpan >= 360 - 1e-9) {
                xCount = n;
            } else if (lonSpan < 0) {
                xCount = n - x1 + (x2 + 1);
            } else {
                xCount = Math.max(0, x2 - x1 + 1);
            }
            const y1 = latToTile(maxLat, z);
            const y2 = latToTile(minLat, z);
            const yCount = Math.max(0, Math.abs(y2 - y1) + 1);
            total += xCount * yCount;
        }
        return Number.isFinite(total) ? total : 0;
    });

    const exportTileLimitExceeded = computed(() => {
        return estimatedTiles.value > MAX_EXPORT_TILES;
    });

    return {
        estimatedTiles,
        exportTileLimitExceeded,
    };
}
