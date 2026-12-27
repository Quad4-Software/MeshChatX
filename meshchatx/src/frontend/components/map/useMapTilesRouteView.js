// SPDX-License-Identifier: 0BSD

import Feature from "ol/Feature";
import Point from "ol/geom/Point";
import { fromLonLat, toLonLat } from "ol/proj";
import { isValidLatLon } from "../../js/mapGeoCoords.js";
import { DEFAULT_PEER_GLYPH } from "./internal/markerStyles.js";

export function useMapTilesRouteView(options = {}) {
    const {
        createMarkerStyle,
        discoveredVisible,
        exportMaxZoom,
        exportMinZoom,
        getRoute,
        map,
        mapDiscoveredNodes,
        markerSource,
        openPingModalAt,
        queryMarker,
        selectedBbox,
    } = options;

    function applyExportRegionPreset(preset) {
        if (!preset || !preset.bbox) {
            return;
        }
        selectedBbox.value = preset.bbox.slice();
        exportMinZoom.value = preset.minZoom;
        exportMaxZoom.value = preset.maxZoom;
    }

    function applyLayersFromRouteString(layersStr) {
        if (!layersStr || typeof layersStr !== "string") {
            return;
        }
        const parts = layersStr
            .split(",")
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean);
        if (parts.includes("discovered")) {
            mapDiscoveredNodes({ skipFit: true, silent: true });
        }
    }

    function applyMapViewFromRoute() {
        if (!map.value || !markerSource.value) {
            return;
        }
        const q = getRoute().query || {};
        const latRaw = q.lat;
        const lonRaw = q.lon;
        if (latRaw == null || lonRaw == null || latRaw === "" || lonRaw === "") {
            if (q.layers) {
                applyLayersFromRouteString(String(q.layers));
            }
            return;
        }
        const lat = parseFloat(latRaw);
        const lon = parseFloat(lonRaw);
        const zRaw = q.zoom != null && q.zoom !== "" ? q.zoom : q.z;
        let zoom = parseFloat(zRaw != null && zRaw !== "" ? zRaw : "15");
        if (!Number.isFinite(zoom)) {
            zoom = 15;
        }
        zoom = Math.max(0, Math.min(22, zoom));
        const label = (q.label != null && String(q.label)) || "Target";

        if (!isValidLatLon(lat, lon)) {
            return;
        }

        if (queryMarker.value) {
            markerSource.value.removeFeature(queryMarker.value);
            queryMarker.value = null;
        }

        map.value.getView().setCenter(fromLonLat([lon, lat]));
        map.value.getView().setZoom(zoom);

        const feature = new Feature({
            geometry: new Point(fromLonLat([lon, lat])),
            originalCoord: fromLonLat([lon, lat]),
        });
        feature.setStyle(
            createMarkerStyle({
                iconColor: DEFAULT_PEER_GLYPH,
                bgColor: "#2563eb",
                label: String(label),
                isStale: false,
                iconPath: null,
                showLabel: true,
            })
        );
        queryMarker.value = feature;
        markerSource.value.addFeature(feature);

        if (q.layers) {
            applyLayersFromRouteString(String(q.layers));
        }
    }

    function layersTagForShare() {
        return discoveredVisible.value ? "discovered" : "";
    }

    function openPingModalFromMapCenter() {
        if (!map.value) {
            return;
        }
        const view = map.value.getView();
        const c = toLonLat(view.getCenter());
        openPingModalAt(c[1], c[0], view.getZoom());
    }

    return {
        applyExportRegionPreset,
        applyLayersFromRouteString,
        applyMapViewFromRoute,
        layersTagForShare,
        openPingModalFromMapCenter,
    };
}
