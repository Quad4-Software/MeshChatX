// SPDX-License-Identifier: 0BSD

import { computed } from "vue";
import { useConfigStore } from "../../js/stores/configStore";
import { mapViewStateKey } from "../../js/mapStateKeys.js";
import { COORD_FORMATS, formatCoordinate } from "../../js/mapGeoCoords.js";

export function useMapPageComputeds(options) {
    const {
        props,
        config,
        discoveredMarkers,
        discoveredTypeFilter,
        metadata,
        getRoute,
        getHashPopoutValue,
        tileServerUrl,
        telemetryList,
        cursorCoords,
        currentCenter,
        geoWasmEpoch,
        coordinateFormat,
        mapViewRotationRad,
        contextMenuCoord,
        drawSource,
        peers,
    } = options;

    const discoveredTypes = computed(() => {
        const types = new Set();
        for (const f of discoveredMarkers.value) {
            const t = f.get("discovered")?.type;
            if (t) types.add(t);
        }
        return [...types].sort();
    });

    const filteredDiscoveredMarkers = computed(() => {
        if (!discoveredTypeFilter.value) {
            return discoveredMarkers.value;
        }
        return discoveredMarkers.value.filter((f) => (f.get("discovered")?.type || "") === discoveredTypeFilter.value);
    });

    const showMetadataBadge = computed(() => {
        if (!metadata.value || !metadata.value.name) {
            return false;
        }
        if (metadata.value.name.startsWith("Map Export")) {
            return false;
        }
        const path = String(metadata.value.path || "");
        return !path.endsWith("starter_world.mbtiles");
    });

    const mapStateKey = computed(() => {
        const identityHash = config.value?.identity_hash || useConfigStore().config?.identity_hash || null;
        return mapViewStateKey(identityHash, props.tabStorageId || null);
    });

    const popoutRouteType = computed(() => {
        if (getRoute()?.meta?.popoutType) {
            return getRoute().meta.popoutType;
        }
        return getRoute()?.query?.popout ?? getHashPopoutValue();
    });

    const isDarkRasterBasemap = computed(() => {
        const u = (tileServerUrl.value || "").toLowerCase();
        return u.includes("dark_all");
    });

    const isPopoutMode = computed(() => {
        return popoutRouteType.value === "map";
    });

    const trackedPeers = computed(() => {
        return (telemetryList.value || []).filter((t) => t.is_tracking);
    });

    const displayCoords = computed(() => {
        const c = cursorCoords.value || currentCenter.value;
        if (Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
            return c;
        }
        return null;
    });

    const formattedDisplayCoords = computed(() => {
        void geoWasmEpoch.value;
        const c = displayCoords.value;
        if (!c) {
            return "--";
        }
        const [lon, lat] = c;
        const res = formatCoordinate(lon, lat, coordinateFormat.value, {
            hasRef: true,
            refLat: currentCenter.value?.[1] || 0,
            refLon: currentCenter.value?.[0] || 0,
        });
        return res?.text || `${Number(lat).toFixed(6)}, ${Number(lon).toFixed(6)}`;
    });

    const northIndicatorRotateStyle = computed(() => {
        const r = mapViewRotationRad.value || 0;
        return {
            transform: `rotate(${-r}rad)`,
            transformOrigin: "center center",
        };
    });

    const contextMenuCoordRows = computed(() => {
        if (!contextMenuCoord.value) {
            return [];
        }
        const [lon, lat] = contextMenuCoord.value;
        const refLat = currentCenter.value?.[1] || lat;
        const refLon = currentCenter.value?.[0] || lon;
        return COORD_FORMATS.map((fmt) => {
            const formatted = formatCoordinate(lon, lat, fmt, {
                hasRef: true,
                refLat,
                refLon,
            });
            const label = fmt === "olc" ? "Plus Code" : fmt.toUpperCase();
            return {
                format: fmt,
                label,
                text: formatted?.text || "",
            };
        });
    });

    const hasVectorDrawFeatures = computed(() => {
        return Boolean(drawSource.value && drawSource.value.getFeatures().length > 0);
    });

    const conversationOptions = computed(() => {
        const out = [];
        for (const c of Object.values(peers.value || {})) {
            const hash = c.destination_hash;
            if (!hash) {
                continue;
            }
            const name = (c.display_name || "").trim();
            const label = name ? `${name} (${hash.substring(0, 8)}…)` : hash;
            out.push({ hash, label });
        }
        out.sort((a, b) => a.label.localeCompare(b.label));
        return out;
    });

    return {
        discoveredTypes,
        filteredDiscoveredMarkers,
        showMetadataBadge,
        mapStateKey,
        popoutRouteType,
        isDarkRasterBasemap,
        isPopoutMode,
        trackedPeers,
        displayCoords,
        formattedDisplayCoords,
        northIndicatorRotateStyle,
        contextMenuCoordRows,
        hasVectorDrawFeatures,
        conversationOptions,
    };
}
