// SPDX-License-Identifier: 0BSD

import { nextTick } from "vue";
import Feature from "ol/Feature";
import Point from "ol/geom/Point";
import { LineString } from "ol/geom";
import { fromLonLat, toLonLat } from "ol/proj";
import {
    extend as extendExtent,
    extendCoordinate,
    createEmpty as createEmptyExtent,
    isEmpty as isExtentEmpty,
} from "ol/extent";
import { gridClusterCandidates } from "./internal/clusterUtils.js";
import {
    dedupeDiscoveredMapNodes as dedupeDiscoveredMapNodesHelper,
    dedupeTelemetryMarkersForMap as dedupeTelemetryMarkersForMapHelper,
} from "./internal/mapDedupe.js";
import { BADGE_SCALE_NORMAL, getCachedClusterStyle, getCachedPeerBadgeStyle } from "./internal/markerStyles.js";
import {
    extentDiagonal as computeExtentDiagonal,
    buildClusterItems as buildClusterItemsHelper,
} from "./internal/clusterUtils.js";
import { getDiscoveredIconName as getDiscoveredIconNameHelper } from "./internal/discoveredIcons.js";
import ToastUtils from "../../js/ToastUtils";
import DialogUtils from "../../js/DialogUtils";
import { apiPath } from "../../js/constants";
import { getAndroidPosition } from "../../js/androidLocation.js";
import { writeFeaturesToGeoJson } from "../../js/mapExchange/geoJsonCodec.js";
import { writeFeaturesToKml } from "../../js/mapExchange/kmlCodec.js";
import { writeFeaturesToKmzBlob } from "../../js/mapExchange/kmzCodec.js";
import { writeFeaturesToGpx } from "../../js/mapExchange/gpxCodec.js";
import { isValidLatLon } from "../../js/mapGeoCoords.js";
import { getMdiIconPath } from "../../js/mdiIconNames.js";

const MAP_FEATURE_HIT_TOLERANCE = 15;

export function useMapDrawingsExport(options = {}) {
    const {
        clusterMarkersEnabled,
        config,
        discoveredLoading,
        discoveredMarkers,
        discoveredVisible,
        drawSource,
        filteredDiscoveredMarkers,
        getRouter,
        hasVectorDrawFeatures,
        historySource,
        hoveredMarker,
        map,
        markerSource,
        peers,
        queryMarker,
        savedDrawings,
        selectedCluster,
        selectedMarker,
        serializeFeatures,
        styleCache,
        t,
        telemetryList,
    } = options;

    let _markerFeaturesByKey = null;

    function exportVectorGeoJson() {
        if (!drawSource.value || !hasVectorDrawFeatures.value) {
            return;
        }
        const raw = drawSource.value.getFeatures();
        const features = serializeFeatures(raw);
        const text = writeFeaturesToGeoJson(features, "EPSG:3857");
        const name = `meshchatx-drawings-${new Date().toISOString().slice(0, 10)}.geojson`;
        downloadTextFile(name, text, "application/geo+json");
        ToastUtils.success(t("map.vector_export_ok"));
    }

    function exportVectorKml() {
        if (!drawSource.value || !hasVectorDrawFeatures.value) {
            return;
        }
        const raw = drawSource.value.getFeatures();
        const features = serializeFeatures(raw);
        const text = writeFeaturesToKml(features, "EPSG:3857");
        const name = `meshchatx-drawings-${new Date().toISOString().slice(0, 10)}.kml`;
        downloadTextFile(name, text, "application/vnd.google-earth.kml+xml");
        ToastUtils.success(t("map.vector_export_ok"));
    }

    async function exportVectorKmz() {
        if (!drawSource.value || !hasVectorDrawFeatures.value) {
            return;
        }
        const raw = drawSource.value.getFeatures();
        const features = serializeFeatures(raw);
        try {
            const blob = await writeFeaturesToKmzBlob(features, "EPSG:3857");
            const name = `meshchatx-drawings-${new Date().toISOString().slice(0, 10)}.kmz`;
            downloadBlobFile(name, blob, "application/vnd.google-earth.kmz");
            ToastUtils.success(t("map.vector_export_ok"));
        } catch (e) {
            console.error(e);
            ToastUtils.error(t("map.vector_import_failed"));
        }
    }

    function exportVectorGpx() {
        if (!drawSource.value || !hasVectorDrawFeatures.value) {
            return;
        }
        const raw = drawSource.value.getFeatures();
        const features = serializeFeatures(raw);
        const text = writeFeaturesToGpx(features, "EPSG:3857");
        const name = `meshchatx-drawings-${new Date().toISOString().slice(0, 10)}.gpx`;
        downloadTextFile(name, text, "application/gpx+xml");
        ToastUtils.success(t("map.vector_export_ok"));
    }

    function downloadBlobFile(filename, blob, mime) {
        const b = new Blob([blob], { type: mime });
        const url = URL.createObjectURL(b);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.rel = "noopener";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    function downloadTextFile(filename, text, mime) {
        const blob = new Blob([text], { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.rel = "noopener";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    async function deleteDrawing(drawing) {
        if (!(await DialogUtils.confirm(t("map.delete_drawing_confirm", { name: drawing.name })))) return;
        try {
            await window.api.delete(apiPath(`/map/drawings/${drawing.id}`));
            savedDrawings.value = savedDrawings.value.filter((d) => d.id !== drawing.id);
            ToastUtils.success(t("map.deleted"));
        } catch {
            ToastUtils.error(t("map.failed_delete"));
        }
    }

    async function goToMyLocation() {
        if (config.value?.location_source === "disabled") {
            ToastUtils.warning(t("map.location_not_determined"));
            return;
        }
        // Priority 1: Use manual location if configured
        if (config.value?.location_source === "manual") {
            const lat = parseFloat(config.value.location_manual_lat);
            const lon = parseFloat(config.value.location_manual_lon);
            if (!isNaN(lat) && !isNaN(lon)) {
                map.value.getView().animate({
                    center: fromLonLat([lon, lat]),
                    zoom: 15,
                    duration: 1000,
                });
                return;
            }
        }

        // Priority 2: Use telemetry data if available for our LXMF or identity hash
        if (config.value && (config.value.lxmf_address_hash || config.value.identity_hash)) {
            const myHashes = new Set(
                [config.value.lxmf_address_hash, config.value.identity_hash]
                    .filter(Boolean)
                    .map((h) => String(h).toLowerCase())
            );
            const myTelemetry = telemetryList.value.find((t) =>
                myHashes.has(String(t.destination_hash || "").toLowerCase())
            );
            if (myTelemetry && myTelemetry.telemetry?.location) {
                const loc = myTelemetry.telemetry.location;
                map.value.getView().animate({
                    center: fromLonLat([loc.longitude, loc.latitude]),
                    zoom: 15,
                    duration: 1000,
                });
                return;
            }
        }

        // Priority 3: Use native Android GPS via the WebView bridge
        if (config.value?.location_source === "android") {
            try {
                const pos = await getAndroidPosition();
                if (!map.value) {
                    return;
                }
                map.value.getView().animate({
                    center: fromLonLat([pos.longitude, pos.latitude]),
                    zoom: 15,
                    duration: 1000,
                });
            } catch {
                ToastUtils.warning(t("map.location_not_determined"));
            }
            return;
        }

        // Priority 4: Use browser geolocation if online or available
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    if (!map.value) {
                        return;
                    }
                    map.value.getView().animate({
                        center: fromLonLat([pos.coords.longitude, pos.coords.latitude]),
                        zoom: 15,
                        duration: 1000,
                    });
                },
                (err) => {
                    console.error("Geolocation failed", err);
                    ToastUtils.warning(t("map.location_not_determined"));
                }
            );
        } else {
            ToastUtils.warning(t("map.geolocation_not_supported"));
        }
    }

    async function fetchTelemetryMarkers() {
        if (!window.api) return;
        try {
            const response = await window.api.get(apiPath("/telemetry/peers"));
            telemetryList.value = response.data.telemetry;
            updateMarkers();
        } catch (e) {
            console.error("Failed to fetch telemetry", e);
        }
    }

    function dedupeTelemetryMarkersForMap(telemetryList) {
        return dedupeTelemetryMarkersForMapHelper(telemetryList, peers.value || {});
    }

    function dedupeDiscoveredMapNodes(nodes) {
        return dedupeDiscoveredMapNodesHelper(nodes);
    }

    function updateMarkers() {
        if (!markerSource.value || !map.value) return;
        const byKey = _markerFeaturesByKey || (_markerFeaturesByKey = new Map());
        const seen = new Set();
        const candidates = [];

        for (const t of dedupeTelemetryMarkersForMap(telemetryList.value)) {
            const loc = t.telemetry?.location;
            if (!loc || !isValidLatLon(loc.latitude, loc.longitude)) continue;
            const coord = fromLonLat([loc.longitude, loc.latitude]);
            const key = `t:${t.destination_hash}`;
            let feature = byKey.get(key);
            if (!feature) {
                feature = new Feature({
                    geometry: new Point(coord),
                    telemetry: t,
                    peer: peers.value[t.destination_hash],
                    originalCoord: coord,
                });
                byKey.set(key, feature);
            } else {
                feature.set("telemetry", t);
                feature.set("peer", peers.value[t.destination_hash]);
                feature.set("originalCoord", coord);
                const geom = feature.getGeometry();
                if (geom && typeof geom.setCoordinates === "function") {
                    geom.setCoordinates(coord);
                } else {
                    feature.setGeometry(new Point(coord));
                }
            }
            seen.add(key);
            candidates.push({ feature, coord, clusterable: true, key });
        }

        if (filteredDiscoveredMarkers.value && filteredDiscoveredMarkers.value.length > 0) {
            for (const feature of filteredDiscoveredMarkers.value) {
                const coord = feature.get("originalCoord") || feature.getGeometry().getCoordinates();
                if (!feature.get("originalCoord")) feature.set("originalCoord", coord);
                const disc = feature.get("discovered") || {};
                const key = `d:${disc.interface || disc.via || disc.name || coord.join(",")}`;
                byKey.set(key, feature);
                seen.add(key);
                candidates.push({ feature, coord, clusterable: true, key });
            }
        }

        for (const key of [...byKey.keys()]) {
            if (!seen.has(key)) {
                const stale = byKey.get(key);
                if (stale && typeof markerSource.value.removeFeature === "function") {
                    try {
                        markerSource.value.removeFeature(stale);
                    } catch {
                        /* already gone */
                    }
                }
                byKey.delete(key);
            }
        }

        const view = map.value.getView();
        const resolution = view && typeof view.getResolution === "function" ? view.getResolution() : 1;
        const safeResolution = Number.isFinite(resolution) && resolution > 0 ? resolution : 1;
        const clusterPixelDistance = 38;
        const clusterCoordDistance = clusterPixelDistance * safeResolution;
        const groups = clusterMarkersEnabled.value
            ? gridClusterCandidates(candidates, clusterCoordDistance)
            : candidates.map((c) => [c]);

        const keep = new Set();
        const toAdd = [];
        for (const groupItems of groups) {
            if (!groupItems.length) continue;
            if (groupItems.length === 1) {
                const seed = groupItems[0];
                const feature = seed.feature;
                const originalCoord = feature.get("originalCoord") || seed.coord;
                const geom = feature.getGeometry();
                if (geom && typeof geom.setCoordinates === "function") {
                    geom.setCoordinates(originalCoord);
                } else {
                    feature.setGeometry(new Point(originalCoord));
                }
                keep.add(feature);
                toAdd.push(feature);
                continue;
            }
            let cx = 0;
            let cy = 0;
            for (const item of groupItems) {
                cx += item.coord[0];
                cy += item.coord[1];
            }
            cx /= groupItems.length;
            cy /= groupItems.length;
            const clusterFeature = new Feature({
                geometry: new Point([cx, cy]),
                cluster: true,
                clusterCount: groupItems.length,
                clusterItems: groupItems.map((g) => g.feature),
                originalCoord: [cx, cy],
            });
            keep.add(clusterFeature);
            toAdd.push(clusterFeature);
        }

        if (queryMarker.value) {
            const coord = queryMarker.value.get("originalCoord") || queryMarker.value.getGeometry().getCoordinates();
            if (!queryMarker.value.get("originalCoord")) queryMarker.value.set("originalCoord", coord);
            queryMarker.value.setGeometry(new Point(coord));
            keep.add(queryMarker.value);
            toAdd.push(queryMarker.value);
        }

        const existing = typeof markerSource.value.getFeatures === "function" ? markerSource.value.getFeatures() : [];
        for (const f of existing) {
            if (!keep.has(f) && typeof markerSource.value.removeFeature === "function") {
                markerSource.value.removeFeature(f);
            }
        }
        const existingSet = new Set(existing);
        for (const f of toAdd) {
            if (!existingSet.has(f)) {
                markerSource.value.addFeature(f);
            }
        }
    }

    function createClusterStyle(count, isHovered) {
        return getCachedClusterStyle(styleCache.value, {
            count,
            hovered: Boolean(isHovered),
        });
    }

    function buildClusterItems(feature) {
        return buildClusterItemsHelper(feature);
    }

    function openCluster(feature) {
        if (!feature) return;
        const items = buildClusterItems(feature);
        selectedMarker.value = null;
        selectedCluster.value = {
            count: items.length || feature.get("clusterCount") || 0,
            items,
        };
        zoomToCluster(feature);
    }

    function closeClusterPanel() {
        selectedCluster.value = null;
    }

    function selectClusterItem(item) {
        if (!item || !item.feature) return;
        const view = map.value ? map.value.getView() : null;
        const coord = item.coord;
        if (view && coord && Array.isArray(coord) && coord.length >= 2) {
            const currentZoom = (typeof view.getZoom === "function" && view.getZoom()) || 12;
            if (typeof view.animate === "function") {
                view.animate({
                    center: coord,
                    zoom: Math.min(currentZoom + 2, 19),
                    duration: 300,
                });
            }
        }
        onMarkerClick(item.feature);
        selectedCluster.value = null;
    }

    function extentDiagonal(extent) {
        return computeExtentDiagonal(extent);
    }

    function zoomToCluster(feature) {
        if (!feature || !map.value) return;
        const items = feature.get("clusterItems") || [];
        if (items.length === 0) return;

        const view = map.value.getView();
        const currentZoom = (typeof view.getZoom === "function" && view.getZoom()) || 12;
        const viewMaxZoom = typeof view.getMaxZoom === "function" ? view.getMaxZoom() : 19;
        const safeMaxZoom = Number.isFinite(viewMaxZoom) ? viewMaxZoom : 19;

        const extent = createEmptyExtent();
        const coords = [];
        for (const item of items) {
            const coord =
                item.get("originalCoord") ||
                (typeof item.getGeometry === "function" && item.getGeometry()
                    ? item.getGeometry().getCoordinates()
                    : null);
            if (coord && Array.isArray(coord) && coord.length >= 2) {
                coords.push(coord);
                extendCoordinate(extent, coord);
            }
        }

        if (coords.length === 0) return;

        const resolution = typeof view.getResolution === "function" ? view.getResolution() : 1;
        const safeResolution = Number.isFinite(resolution) && resolution > 0 ? resolution : 1;
        const diagonal = extentDiagonal(extent);
        const isDegenerate = isExtentEmpty(extent) || diagonal <= safeResolution;

        if (isDegenerate) {
            let cx = 0;
            let cy = 0;
            for (const c of coords) {
                cx += c[0];
                cy += c[1];
            }
            cx /= coords.length;
            cy /= coords.length;
            const targetZoom = Math.min(currentZoom + 4, safeMaxZoom);
            if (typeof view.animate === "function") {
                view.animate({ center: [cx, cy], zoom: targetZoom, duration: 400 });
            } else {
                if (typeof view.setCenter === "function") view.setCenter([cx, cy]);
                if (typeof view.setZoom === "function") view.setZoom(targetZoom);
            }
            return;
        }

        if (typeof view.fit === "function") {
            view.fit(extent, {
                padding: [80, 80, 80, 80],
                maxZoom: Math.min(currentZoom + 3, safeMaxZoom),
                duration: 400,
            });
        }

        nextTick(() => {
            const newZoom = (typeof view.getZoom === "function" && view.getZoom()) || currentZoom;
            if (newZoom <= currentZoom + 0.01) {
                const targetZoom = Math.min(currentZoom + 1, safeMaxZoom);
                if (typeof view.animate === "function") {
                    view.animate({ zoom: targetZoom, duration: 250 });
                } else if (typeof view.setZoom === "function") {
                    view.setZoom(targetZoom);
                }
            }
        });
    }

    function createMarkerStyle({
        iconColor,
        bgColor,
        label,
        isStale,
        iconPath,
        scale = BADGE_SCALE_NORMAL,
        isTracking = false,
        showLabel = true,
    }) {
        return getCachedPeerBadgeStyle(styleCache.value, {
            iconColor,
            bgColor,
            label,
            isStale,
            iconPath,
            scale,
            isTracking,
            showLabel,
        });
    }

    function onMarkerClick(feature) {
        selectedMarker.value = {
            telemetry: feature.get("telemetry"),
            peer: feature.get("peer"),
            discovered: feature.get("discovered"),
        };

        // draw path for telemetry markers
        if (selectedMarker.value.telemetry) {
            drawTelemetryPath(selectedMarker.value.telemetry.destination_hash);
        } else {
            clearTelemetryPath();
        }
    }

    async function drawTelemetryPath(hash) {
        clearTelemetryPath();
        try {
            const response = await window.api.get(apiPath(`/telemetry/history/${hash}?limit=50`));
            const history = response.data.telemetry;
            if (!history || history.length < 2) return;

            // collect coordinates
            const coords = [];
            for (const entry of history) {
                const loc = entry.telemetry?.location;
                if (loc && isValidLatLon(loc.latitude, loc.longitude)) {
                    coords.push(fromLonLat([Number(loc.longitude), Number(loc.latitude)]));
                }
            }

            if (coords.length < 2) return;

            // create line feature
            const line = new LineString(coords);
            const feature = new Feature({
                geometry: line,
                type: "history_trail",
            });

            if (historySource.value) {
                historySource.value.addFeature(feature);
            }
        } catch (e) {
            console.error("Failed to draw telemetry path", e);
        }
    }

    function clearTelemetryPath() {
        if (historySource.value) {
            historySource.value.clear();
        }
    }

    function onLxmfTelemetry(json) {
        if (!json || typeof json.destination_hash !== "string" || !json.destination_hash) {
            return;
        }
        // Find and update or add to telemetryList
        const index = telemetryList.value.findIndex((t) => t.destination_hash === json.destination_hash);
        const oldEntry = index !== -1 ? telemetryList.value[index] : null;
        const entry = {
            destination_hash: json.destination_hash,
            timestamp: json.timestamp,
            telemetry: json.telemetry,
            updated_at: new Date().toISOString(),
            is_tracking: json.is_tracking !== undefined ? json.is_tracking : oldEntry ? oldEntry.is_tracking : false,
            physical_link: json.physical_link || oldEntry?.physical_link,
        };

        if (index !== -1) {
            telemetryList.value.splice(index, 1, entry);
        } else {
            telemetryList.value.push(entry);
        }

        // Show notification for tracked peers
        if (entry.telemetry?.location) {
            const peer = peers.value[json.destination_hash];
            const name = peer?.display_name || json.destination_hash.substring(0, 8);
            const isTracked = telemetryList.value.find(
                (t) => t.destination_hash === json.destination_hash
            )?.is_tracking;
            const lat = Number(entry.telemetry.location?.latitude);
            const lon = Number(entry.telemetry.location?.longitude);

            if (isTracked && Number.isFinite(lat) && Number.isFinite(lon)) {
                ToastUtils.info(`Live update: ${name} is at ${lat.toFixed(4)}, ${lon.toFixed(4)}`);
            }

            // Update trail if this marker is currently selected
            if (selectedMarker.value?.telemetry?.destination_hash === json.destination_hash) {
                drawTelemetryPath(json.destination_hash);
            }
        }

        updateMarkers();
    }

    function formatTimestamp(ts) {
        return new Date(ts * 1000).toLocaleString();
    }

    function getMdiPath(iconName) {
        if (!iconName) return null;
        const path = getMdiIconPath(iconName);
        return path || null;
    }

    function openChat(hash) {
        getRouter().push({
            name: "messages",
            params: { destinationHash: hash },
        });
    }

    async function toggleTracking(hash) {
        try {
            const response = await window.api.post(apiPath(`/telemetry/tracking/${hash}/toggle`), {
                is_tracking: selectedMarker.value.telemetry.is_tracking ? false : true,
            });
            if (selectedMarker.value && selectedMarker.value.telemetry.destination_hash === hash) {
                selectedMarker.value.telemetry.is_tracking = response.data.is_tracking;
            }
            // Also update in telemetryList
            const t = telemetryList.value.find((t) => t.destination_hash === hash);
            if (t) t.is_tracking = response.data.is_tracking;

            ToastUtils.success(response.data.is_tracking ? t("map.tracking_enabled") : t("map.tracking_disabled"));
        } catch (e) {
            console.error("Failed to toggle tracking", e);
            ToastUtils.error(t("map.failed_update_tracking"));
        }
    }

    async function toggleDiscoveredNodes() {
        if (discoveredVisible.value) {
            hideDiscoveredNodes();
            return;
        }
        await mapDiscoveredNodes();
    }

    function hideDiscoveredNodes() {
        discoveredMarkers.value = [];
        discoveredVisible.value = false;
        if (selectedMarker.value?.discovered) {
            selectedMarker.value = null;
            clearTelemetryPath();
        }
        updateMarkers();
    }

    function getDiscoveredIconName(node) {
        return getDiscoveredIconNameHelper(node);
    }

    async function mapDiscoveredNodes(options = {}) {
        const skipFit = options.skipFit === true;
        const silent = options.silent === true;
        if (!silent) {
            discoveredLoading.value = true;
        }
        try {
            const response = await window.api.get(apiPath("/reticulum/discovered-interfaces"));
            const discovered = response.data?.interfaces ?? [];
            const nodesWithLoc = discovered.filter((n) => isValidLatLon(n.latitude, n.longitude));
            const nodesDeduped = dedupeDiscoveredMapNodes(nodesWithLoc);

            if (nodesDeduped.length === 0) {
                if (!silent) {
                    ToastUtils.info(t("map.no_nodes_location"));
                }
                return;
            }

            const extent = createEmptyExtent();
            discoveredMarkers.value = [];

            const CHUNK = 250;
            for (let i = 0; i < nodesDeduped.length; i += CHUNK) {
                for (const node of nodesDeduped.slice(i, i + CHUNK)) {
                    const coord = fromLonLat([node.longitude, node.latitude]);
                    extendExtent(extent, coord);

                    const feature = new Feature({
                        geometry: new Point(coord),
                        originalCoord: coord,
                        discovered: node,
                    });
                    discoveredMarkers.value.push(feature);
                }
                if (i + CHUNK < nodesDeduped.length) {
                    await new Promise((resolve) => setTimeout(resolve, 0));
                }
            }

            discoveredVisible.value = true;
            updateMarkers();

            if (!skipFit && !isExtentEmpty(extent)) {
                map.value.getView().fit(extent, {
                    padding: [100, 100, 100, 100],
                    maxZoom: 12,
                    duration: 1000,
                });
            }

            if (!silent) {
                ToastUtils.success(`Mapped ${nodesDeduped.length} discovered nodes`);
            }
        } catch (e) {
            console.error("Failed to map discovered nodes", e);
            if (!silent) {
                ToastUtils.error(t("map.failed_fetch_nodes"));
            }
        } finally {
            discoveredLoading.value = false;
        }
    }

    function openMapPopout() {
        const url = `${window.location.origin}${window.location.pathname}#/popout/map`;
        window.open(url, "_blank", "width=960,height=720,noopener");
    }

    return {
        exportVectorGeoJson,
        exportVectorKml,
        exportVectorKmz,
        exportVectorGpx,
        downloadBlobFile,
        downloadTextFile,
        deleteDrawing,
        goToMyLocation,
        fetchTelemetryMarkers,
        dedupeTelemetryMarkersForMap,
        dedupeDiscoveredMapNodes,
        updateMarkers,
        createClusterStyle,
        buildClusterItems,
        openCluster,
        closeClusterPanel,
        selectClusterItem,
        extentDiagonal,
        zoomToCluster,
        createMarkerStyle,
        onMarkerClick,
        drawTelemetryPath,
        clearTelemetryPath,
        onLxmfTelemetry,
        formatTimestamp,
        getMdiPath,
        openChat,
        toggleTracking,
        toggleDiscoveredNodes,
        hideDiscoveredNodes,
        getDiscoveredIconName,
        mapDiscoveredNodes,
        openMapPopout,
    };
}
