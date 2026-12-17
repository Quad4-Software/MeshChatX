// SPDX-License-Identifier: 0BSD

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
import { useTranslateUi } from "../../js/localeLoader.js";
import { useConfigStore } from "../../js/stores/configStore";

import "ol/ol.css";
import "../../js/mapVectorWebFonts.js";
import { apply as applyMapboxStyle } from "ol-mapbox-style";
import { buildLocalPmtilesBaseMapLayer, buildPlanetPmtilesBaseMapLayer } from "../../js/mapPmtilesBasemap.js";
import { buildMaplibreLocalPmtilesBaseMapLayer, buildMaplibrePlanetBaseMapLayer } from "../../js/mapMaplibreBasemap.js";
import {
    detectWebglSupport,
    getBasemapRendererSetting,
    setBasemapRendererSetting,
    resolveBasemapRenderer,
    MAP_BASEMAP_MODES,
} from "../../js/mapRenderCapability.js";
import OlMap from "ol/Map";
import View from "ol/View";
import LayerGroup from "ol/layer/Group";
import TileLayer from "ol/layer/Tile";
import VectorLayer from "ol/layer/Vector";
import XYZ from "ol/source/XYZ";
import TileState from "ol/TileState";
import VectorSource from "ol/source/Vector";
import Feature from "ol/Feature";
import Point from "ol/geom/Point";
import { getMdiIconPath } from "../../js/mdiIconNames.js";
import { Style, Fill, Stroke, Circle as CircleStyle } from "ol/style";
import { shared as olIconCache } from "ol/style/IconImageCache";
import { fromLonLat, toLonLat, transformExtent } from "ol/proj";
import { defaults as defaultControls } from "ol/control";
import ScaleLine from "ol/control/ScaleLine";
import DragBox from "ol/interaction/DragBox";
import Draw from "ol/interaction/Draw";
import Modify from "ol/interaction/Modify";
import Snap from "ol/interaction/Snap";
import Select from "ol/interaction/Select";
import Translate from "ol/interaction/Translate";
import { getArea, getLength } from "ol/sphere";
import { LineString, Polygon, Circle } from "ol/geom";
import { fromCircle } from "ol/geom/Polygon";
import { unByKey } from "ol/Observable";
import Overlay from "ol/Overlay";
import GeoJSON from "ol/format/GeoJSON";
import {
    extend as extendExtent,
    extendCoordinate,
    createEmpty as createEmptyExtent,
    isEmpty as isExtentEmpty,
} from "ol/extent";
import {
    extentDiagonal as computeExtentDiagonal,
    buildClusterItems as buildClusterItemsHelper,
    gridClusterCandidates,
} from "./internal/clusterUtils.js";
import { shouldPollKeepAliveEmbedded } from "../../js/keepAlivePoll.js";
import { MAP_TELEMETRY_MS, documentIsHidden, noteVisibilityEdge, takeVisibleResume } from "../../js/idlePower.js";
import { registerMapProvider, unregisterMapProvider } from "../../js/plugins/pluginMapBridge.js";
import { getDiscoveredIconName as getDiscoveredIconNameHelper } from "./internal/discoveredIcons.js";
import {
    dedupeDiscoveredMapNodes as dedupeDiscoveredMapNodesHelper,
    dedupeTelemetryMarkersForMap as dedupeTelemetryMarkersForMapHelper,
} from "./internal/mapDedupe.js";
import {
    BADGE_SCALE_HOVER,
    BADGE_SCALE_NORMAL,
    DEFAULT_DISCOVERED_FACE,
    DEFAULT_PEER_FACE,
    DEFAULT_PEER_GLYPH,
    getCachedClusterStyle,
    getCachedPeerBadgeStyle,
    shouldShowMarkerLabel,
} from "./internal/markerStyles.js";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ContextMenuItem from "../contextmenu/ContextMenuItem.vue";
import ContextMenuPanel from "../contextmenu/ContextMenuPanel.vue";
import ContextMenuDivider from "../contextmenu/ContextMenuDivider.vue";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";
import DOMPurify from "dompurify";
import ToastUtils from "../../js/ToastUtils";
import DialogUtils from "../../js/DialogUtils";
import TileCache from "../../js/TileCache";
import { mapViewStateKey } from "../../js/mapStateKeys.js";
import GlobalEmitter from "../../js/GlobalEmitter";
import { publishPatchedConfig } from "../../js/settings/settingsConfigService.js";
import {
    COORD_FORMATS,
    ensureGeoCoordsReady,
    formatCoordinate,
    isValidLatLon,
    normalizeCoordinateFormat,
    parseCoordinateQuery,
    logGeoFallbackInfoOnce,
} from "../../js/mapGeoCoords.js";
import {
    attributionForTileUrl,
    detectRasterTileProviderId,
    nextRasterTileProviderId,
    TILE_PROVIDER_URLS,
    DEFAULT_TILE_SERVER_URL,
    PLANET_PM_TILES_URL,
    KNOWN_DEFAULT_BASEMAP_URLS,
} from "../../js/mapTileProviders.js";
import {
    fetchTileBlobWithRetry,
    fetchJsonWithRetry,
    buildGeocoderSearchUrl,
    buildGeocoderReverseUrl,
    parseGeocoderResponse,
    effectiveGeocoderBase,
    DEFAULT_GEOCODER_BASE_URL,
    neighborTileCoords,
    expandTileUrl,
    ResolvedTileJSON,
    NOMINATIM_FETCH_TIMEOUT_MS,
    NOMINATIM_FETCH_RETRIES,
    NOMINATIM_FETCH_RETRY_BASE_DELAY_MS,
} from "../../js/mapTileNetwork";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../../js/constants";
import MapClusterPanel from "./internal/MapClusterPanel.vue";
import MapMarkerPanel from "./internal/MapMarkerPanel.vue";
import MapDrawingToolbar from "./internal/MapDrawingToolbar.vue";
import MapBearingInstructions from "./internal/MapBearingInstructions.vue";
import MapSearchBar from "./internal/MapSearchBar.vue";
import MapExportInstructions from "./internal/MapExportInstructions.vue";
import MapExportConfigPanel from "./internal/MapExportConfigPanel.vue";
import MapExportProgressPanel from "./internal/MapExportProgressPanel.vue";
import MapLoadingOverlay from "./internal/MapLoadingOverlay.vue";
import MapSidePanel from "./internal/MapSidePanel.vue";
import MapSaveDrawingModal from "./internal/MapSaveDrawingModal.vue";
import MapLoadDrawingModal from "./internal/MapLoadDrawingModal.vue";
import MapMobileNoteModal from "./internal/MapMobileNoteModal.vue";
import { getAndroidPosition } from "../../js/androidLocation.js";
import { readGeoJsonToFeatures, writeFeaturesToGeoJson } from "../../js/mapExchange/geoJsonCodec.js";
import { readKmlToFeatures, writeFeaturesToKml } from "../../js/mapExchange/kmlCodec.js";
import { readKmzToFeatures, writeFeaturesToKmzBlob } from "../../js/mapExchange/kmzCodec.js";
import { readGpxToFeatures, writeFeaturesToGpx } from "../../js/mapExchange/gpxCodec.js";
import {
    applyFeatureMetadataEdits,
    getDrawFeatureMetadataPayload,
    getFeatureAnchorCoordinate,
    splitTextWithLinks,
} from "../../js/mapExchange/metadataUtils.js";
import { styleFromMcxProperties } from "../../js/mapExchange/styleFromProperties.js";
import { computeSegmentMetrics, buildBearingOverlayHtml, buildBearingLiveTooltipHtml } from "../../js/mapGeodesy.js";
import { isLocalMapServiceUrl } from "../../js/mapLocalUrl.js";
import * as lxmfApi from "../../js/api/lxmf.js";
import { useMapPing } from "../../js/map/useMapPing.js";
import { useMapDrawingsExport } from "./useMapDrawingsExport.js";

const DEFAULT_OSM_RASTER = DEFAULT_TILE_SERVER_URL;
const OFFLINE_MB_TILES_URL = apiPath("/map/tiles/{z}/{x}/{y}.png");
const OFFLINE_TRANSPARENT_TILE_PNG =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const MAX_EXPORT_TILES = 200000;

const WORLD_MBTILES_BBOX = [-180, -85.051129, 180, 85.051129];

const MAP_FEATURE_HIT_TOLERANCE = 15;

export function useMapDrawings(options = {}) {
    const {
        announceListenBusy,
        announceListenEnabled,
        arrowElement,
        arrowPath,
        arrowStyle,
        arrowSvgHeight,
        arrowSvgWidth,
        attributionMount,
        basemapRenderer,
        basemapRendererModes,
        bearingFirstMapCoord,
        bearingFromGps,
        bearingGpsMapCoord,
        bearingPreviewFeature,
        cachingEnabled,
        canEditSelectedDrawFeature,
        cleanupMeasureTooltip,
        closeNoteEditor,
        clusterMarkersEnabled,
        config,
        contextMenuCoord,
        contextMenuCoordRows,
        contextMenuFeature,
        contextMenuPos,
        conversationOptions,
        coordinateFormat,
        currentCenter,
        currentZoom,
        cursorCoords,
        discoveredLoading,
        discoveredMarkers,
        discoveredTypeFilter,
        discoveredTypes,
        discoveredVisible,
        displayCoords,
        dragBox,
        draw,
        drawFeatureDescriptionSanitized,
        drawFeatureEditDescription,
        drawFeatureEditName,
        drawFeatureInfoEditing,
        drawFeatureInfoElement,
        drawFeatureInfoOverlay,
        drawFeatureInfoPayload,
        drawLayer,
        drawSource,
        drawType,
        drawingTools,
        editingFeature,
        emit,
        estimatedTiles,
        exportId,
        exportInterval,
        exportMaxZoom,
        exportMinZoom,
        exportRegionPresets,
        exportStatus,
        exportTileLimitExceeded,
        fileInput,
        filteredDiscoveredMarkers,
        finalizeMeasurementOverlay,
        formattedDisplayCoords,
        geoWasmEpoch,
        getRoute,
        getRouter,
        hasOfflineMap,
        hasVectorDrawFeatures,
        helpTooltip,
        helpTooltipElement,
        historyLayer,
        historySource,
        hoveredFeature,
        hoveredMarker,
        instance,
        isBearingMode,
        isDarkRasterBasemap,
        isDrawing,
        isExportMode,
        isExporting,
        isLoadingDrawings,
        isMapDropTarget,
        isMapLoaded,
        isMapToolsOpen,
        isMbtilesFile,
        isMeasuring,
        isMiniChatOpen,
        isMobileScreen,
        isMobileSearchOpen,
        isPopoutMode,
        isSearchFocused,
        isSearching,
        isSettingsOpen,
        isUploading,
        map,
        mapContainer,
        mapDrawingToolbar,
        mapPingSummary,
        mapStateKey,
        mapToolsButton,
        mapViewOverlayRoot,
        mapViewRotationRad,
        markerLayer,
        markerSource,
        mbtilesDir,
        mbtilesList,
        measureTooltip,
        measureTooltipElement,
        measurementOverlays,
        metadata,
        modify,
        newDrawingName,
        nominatimApiUrl,
        northIndicatorRotateStyle,
        noteOverlay,
        noteOverlayElement,
        noteText,
        offlineEnabled,
        openPingModalAt,
        peers,
        pingDestinationHash,
        popoutRouteType,
        props,
        queryMarker,
        rebuildMeasurementOverlays,
        remoteOverlayLayers,
        remoteOverlayLoadGeneration,
        saveDrawingModal,
        saveMapState,
        savedDrawings,
        scaleLineMount,
        searchContainer,
        searchError,
        searchGeneration,
        searchQuery,
        searchResults,
        searchTimeout,
        select,
        selectedBbox,
        selectedCluster,
        selectedFeature,
        selectedMarker,
        sendMapPing,
        settingsPanel,
        settingsPanelDrag,
        settingsPanelHeader,
        settingsPanelPos,
        showContextMenu,
        showLoadDrawingModal,
        showMapPingModal,
        showMapToolbar,
        showMetadataBadge,
        showNoteModal,
        showOnboardingTooltip,
        showSaveDrawingModal,
        showTileConnectivityBanner,
        sketch,
        snap,
        startEditingNote,
        styleCache,
        syncDrawFeatureInfoOverlay,
        t,
        telemetryList,
        tileConnectivityBannerTimer,
        tileErrorCount,
        tileFailoverInProgress,
        tileProvidersAttempted,
        tileServerUrl,
        tooltipElement,
        tooltipStyle,
        trackedPeers,
        translate,
        uploadMbtilesFile,
        serializeFeatures,
        useTabToolbar,
    } = options;

    function handleMapClick(evt) {
        if (isDrawing.value || isMeasuring.value || isBearingMode.value) return;

        const pixel = map.value.getEventPixel(evt.originalEvent);
        const feature = map.value.forEachFeatureAtPixel(pixel, (f) => f, {
            layerFilter: (l) => l === drawLayer.value,
            hitTolerance: MAP_FEATURE_HIT_TOLERANCE,
        });

        if (feature && feature.get("type") === "note") {
            startEditingNote(feature);
        } else {
            closeNoteEditor();
        }
    }

    function stopDrawing() {
        stopBearingMode();
        if (draw.value) {
            map.value.removeInteraction(draw.value);
            draw.value = null;
        }
        if (select.value) select.value.setActive(true);
        if (translate.value) translate.value.setActive(true);
        if (modify.value) modify.value.setActive(true);
        drawType.value = null;
        isDrawing.value = false;
        stopMeasuring();
    }

    async function clearDrawings() {
        if (!(await DialogUtils.confirm(t("map.clear_drawings_confirm")))) {
            return;
        }
        drawSource.value.clear();
        if (select.value) {
            select.value.getFeatures().clear();
        }
        selectedFeature.value = null;
        syncDrawFeatureInfoOverlay();
        const overlays = map.value.getOverlays().getArray();
        for (let i = overlays.length - 1; i >= 0; i--) {
            const overlay = overlays[i];
            if (overlay.get("isMeasureTooltip")) {
                map.value.removeOverlay(overlay);
            }
        }
        saveMapState();
    }

    function toggleMeasure() {
        if (!map.value) return;
        if (isMeasuring.value) {
            stopMeasuring();
            drawType.value = null;
            return;
        }

        stopDrawing();
        isMeasuring.value = true;
        drawType.value = "LineString";

        createMeasureTooltip();
        createHelpTooltip();

        draw.value = new Draw({
            source: drawSource.value,
            type: "LineString",
            style: new Style({
                fill: new Fill({
                    color: "rgba(255, 255, 255, 0.2)",
                }),
                stroke: new Stroke({
                    color: "rgba(0, 0, 0, 0.5)",
                    lineDash: [10, 10],
                    width: 2,
                }),
                image: new CircleStyle({
                    radius: 5,
                    stroke: new Stroke({
                        color: "rgba(0, 0, 0, 0.7)",
                    }),
                    fill: new Fill({
                        color: "rgba(255, 255, 255, 0.2)",
                    }),
                }),
            }),
        });
        map.value.addInteraction(draw.value);

        let listener;
        draw.value.on("drawstart", (evt) => {
            sketch.value = evt.feature;
            let tooltipCoord = evt.coordinate;

            listener = sketch.value.getGeometry().on("change", (evt) => {
                const geom = evt.target;
                let output;
                if (geom instanceof Polygon) {
                    output = formatArea(geom);
                    tooltipCoord = geom.getInteriorPoint().getCoordinates();
                } else if (geom instanceof LineString) {
                    output = formatLength(geom);
                    tooltipCoord = geom.getLastCoordinate();
                }
                measureTooltipElement.value.innerHTML = output;
                measureTooltip.value.setPosition(tooltipCoord);
            });
        });

        draw.value.on("drawend", () => {
            measureTooltipElement.value.className = "ol-tooltip ol-tooltip-static";
            measureTooltip.value.setOffset([0, -7]);
            sketch.value = null;
            measureTooltipElement.value = null;
            createMeasureTooltip();
            unByKey(listener);
        });

        map.value.on("pointermove", pointerMoveHandler);
    }

    function stopMeasuring() {
        isMeasuring.value = false;
        if (draw.value && map.value) {
            map.value.removeInteraction(draw.value);
            draw.value = null;
        }
        if (map.value) {
            map.value.un("pointermove", pointerMoveHandler);
        }
        if (helpTooltip.value && map.value) {
            map.value.removeOverlay(helpTooltip.value);
            helpTooltip.value = null;
        }
        sketch.value = null;
    }

    function pointerMoveHandler(evt) {
        if (evt.dragging) return;
        let helpMsg = "Click to start drawing";
        if (sketch.value) {
            helpMsg = "Click to continue drawing, double-click to finish";
        }
        helpTooltipElement.value.innerHTML = helpMsg;
        helpTooltip.value.setPosition(evt.coordinate);
        helpTooltipElement.value.classList.remove("hidden");
    }

    function stopBearingMode() {
        if (!isBearingMode.value) {
            return;
        }
        removeBearingPreview();
        cleanupBearingTooltips();
        isBearingMode.value = false;
        bearingFromGps.value = false;
        bearingGpsMapCoord.value = null;
        bearingFirstMapCoord.value = null;
        if (drawType.value === "Bearing") {
            drawType.value = null;
        }
        if (select.value) {
            select.value.setActive(true);
        }
        if (translate.value) {
            translate.value.setActive(true);
        }
        if (modify.value) {
            modify.value.setActive(true);
        }
    }

    function cleanupBearingTooltips() {
        cleanupMeasureTooltip();
        if (helpTooltip.value && map.value) {
            map.value.removeOverlay(helpTooltip.value);
            helpTooltip.value = null;
        }
        helpTooltipElement.value = null;
    }

    function setupBearingTooltips() {
        if (!map.value) {
            return;
        }
        cleanupBearingTooltips();
        createHelpTooltip();
        createMeasureTooltip();
        if (helpTooltipElement.value) {
            helpTooltipElement.value.classList.remove("hidden");
        }
    }

    function toggleBearingMode() {
        if (!map.value) {
            return;
        }
        if (isBearingMode.value) {
            stopBearingMode();
            return;
        }
        stopDrawing();
        isMeasuring.value = false;
        bearingFromGps.value = false;
        bearingGpsMapCoord.value = null;
        bearingFirstMapCoord.value = null;
        isBearingMode.value = true;
        drawType.value = "Bearing";
        if (select.value) {
            select.value.setActive(false);
        }
        if (translate.value) {
            translate.value.setActive(false);
        }
        if (modify.value) {
            modify.value.setActive(false);
        }
        setupBearingTooltips();
    }

    async function resolveMyLocationWgs84() {
        if (config.value?.location_source === "disabled") {
            return null;
        }
        if (config.value?.location_source === "manual") {
            const lat = parseFloat(config.value.location_manual_lat);
            const lon = parseFloat(config.value.location_manual_lon);
            if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
                return { lon, lat };
            }
        }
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
                if (loc.longitude != null && loc.latitude != null) {
                    return { lon: loc.longitude, lat: loc.latitude };
                }
            }
        }
        if (config.value?.location_source === "android") {
            try {
                const pos = await getAndroidPosition();
                return { lon: pos.longitude, lat: pos.latitude };
            } catch {
                return null;
            }
        }
        if (!navigator.geolocation) {
            return null;
        }
        return new Promise((resolve) => {
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    resolve({ lon: pos.coords.longitude, lat: pos.coords.latitude });
                },
                () => resolve(null),
                { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
            );
        });
    }

    async function startBearingFromMyLocation() {
        if (!map.value) {
            return;
        }
        const loc = await resolveMyLocationWgs84();
        // the map may have been torn down while the lookup was in flight
        if (!map.value) {
            return;
        }
        if (!loc) {
            ToastUtils.warning(t("map.location_not_determined"));
            return;
        }
        stopDrawing();
        bearingFirstMapCoord.value = null;
        removeBearingPreview();
        isBearingMode.value = true;
        bearingFromGps.value = true;
        bearingGpsMapCoord.value = fromLonLat([loc.lon, loc.lat]);
        drawType.value = "Bearing";
        if (select.value) {
            select.value.setActive(false);
        }
        if (translate.value) {
            translate.value.setActive(false);
        }
        if (modify.value) {
            modify.value.setActive(false);
        }
        setupBearingTooltips();
    }

    function handleBearingClick(evt) {
        const coord = evt.coordinate;
        if (bearingFromGps.value && bearingGpsMapCoord.value) {
            finishBearingSegment(bearingGpsMapCoord.value, coord);
            return;
        }
        if (!bearingFirstMapCoord.value) {
            bearingFirstMapCoord.value = coord;
            return;
        }
        finishBearingSegment(bearingFirstMapCoord.value, coord);
    }

    function finishBearingSegment(startMapCoord, endMapCoord) {
        if (!map.value || !drawSource.value) {
            return;
        }
        const ll0 = toLonLat(startMapCoord);
        const ll1 = toLonLat(endMapCoord);
        const metrics = computeSegmentMetrics(ll0[0], ll0[1], ll1[0], ll1[1]);
        removeBearingPreview();
        const line = new LineString([startMapCoord, endMapCoord]);
        const feature = new Feature({
            geometry: line,
            type: "draw",
            segmentKind: "bearing",
            bearingMetrics: metrics,
        });
        drawSource.value.addFeature(feature);
        finalizeMeasurementOverlay(feature);
        stopBearingMode();
        if (select.value) {
            select.value.setActive(true);
        }
        if (translate.value) {
            translate.value.setActive(true);
        }
        if (modify.value) {
            modify.value.setActive(true);
        }
        setTimeout(() => saveMapState(), 100);
    }

    function removeBearingPreview() {
        if (bearingPreviewFeature.value && drawSource.value) {
            drawSource.value.removeFeature(bearingPreviewFeature.value);
        }
        bearingPreviewFeature.value = null;
    }

    function ensureBearingPreviewLine(endMapCoord) {
        if (!drawSource.value) {
            return;
        }
        const origin = bearingFromGps.value ? bearingGpsMapCoord.value : bearingFirstMapCoord.value;
        if (!origin) {
            return;
        }
        if (!bearingPreviewFeature.value) {
            const f = new Feature({
                geometry: new LineString([origin, endMapCoord]),
                type: "draw",
                bearingPreview: true,
            });
            f.setStyle(
                new Style({
                    stroke: new Stroke({
                        color: "rgba(13, 148, 136, 0.85)",
                        width: 2,
                        lineDash: [8, 6],
                    }),
                })
            );
            drawSource.value.addFeature(f);
            bearingPreviewFeature.value = f;
        } else {
            /** @type {import("ol/geom/LineString").default} */ (
                bearingPreviewFeature.value.getGeometry()
            ).setCoordinates([origin, endMapCoord]);
        }
    }

    function updateBearingPointerUi(evt) {
        const origin = bearingFromGps.value ? bearingGpsMapCoord.value : bearingFirstMapCoord.value;
        if (helpTooltip.value && helpTooltipElement.value) {
            const msg = !origin ? t("map.bearing_help_first") : t("map.bearing_help_drag");
            helpTooltipElement.value.textContent = msg;
            helpTooltip.value.setPosition(evt.coordinate);
            helpTooltipElement.value.classList.remove("hidden");
        }
        if (!origin) {
            return;
        }
        ensureBearingPreviewLine(evt.coordinate);
        const ll0 = toLonLat(origin);
        const ll1 = toLonLat(evt.coordinate);
        const metrics = computeSegmentMetrics(ll0[0], ll0[1], ll1[0], ll1[1]);
        if (!measureTooltipElement.value || !measureTooltip.value) {
            createMeasureTooltip();
        }
        if (measureTooltipElement.value && measureTooltip.value) {
            measureTooltipElement.value.className = "ol-tooltip ol-tooltip-measure";
            measureTooltipElement.value.innerHTML = buildBearingLiveTooltipHtml(metrics, (k) => t(k));
            measureTooltip.value.setPosition(evt.coordinate);
        }
    }

    function formatLength(line) {
        const length = getLength(line);
        let output;
        let imperialOutput;

        // Metric
        if (length > 100) {
            output = Math.round((length / 1000) * 100) / 100 + " km";
        } else {
            output = Math.round(length * 100) / 100 + " m";
        }

        // Imperial
        const feet = length * 3.28084;
        if (feet > 5280) {
            const miles = length * 0.000621371;
            imperialOutput = Math.round(miles * 100) / 100 + " mi";
        } else {
            imperialOutput = Math.round(feet * 100) / 100 + " ft";
        }

        return `${output}<br/><span class="text-[10px] opacity-80">${imperialOutput}</span>`;
    }

    function formatArea(polygon) {
        const area = getArea(polygon);
        let output;
        let imperialOutput;

        // Metric
        if (area > 10000) {
            output = Math.round((area / 1000000) * 100) / 100 + " km²";
        } else {
            output = Math.round(area * 100) / 100 + " m²";
        }

        // Imperial
        const sqFeet = area * 10.7639;
        if (sqFeet > 27878400) {
            // > 1 sq mile
            const sqMiles = area * 0.000000386102;
            imperialOutput = Math.round(sqMiles * 100) / 100 + " mi²";
        } else {
            imperialOutput = Math.round(sqFeet * 100) / 100 + " ft²";
        }

        return `${output}<br/><span class="text-[10px] opacity-80">${imperialOutput}</span>`;
    }

    function createHelpTooltip() {
        if (!map.value) return;
        if (helpTooltipElement.value && helpTooltipElement.value.parentNode) {
            helpTooltipElement.value.parentNode.removeChild(helpTooltipElement.value);
        }
        helpTooltipElement.value = document.createElement("div");
        helpTooltipElement.value.className = "ol-tooltip hidden";
        helpTooltip.value = new Overlay({
            element: helpTooltipElement.value,
            offset: [15, 0],
            positioning: "center-left",
        });
        map.value.addOverlay(helpTooltip.value);
    }

    function createMeasureTooltip() {
        if (!map.value) return;
        measureTooltipElement.value = document.createElement("div");
        measureTooltipElement.value.className = "ol-tooltip ol-tooltip-measure";
        measureTooltip.value = new Overlay({
            element: measureTooltipElement.value,
            offset: [0, -15],
            positioning: "bottom-center",
            stopEvent: false,
            insertFirst: false,
        });
        measureTooltip.value.set("isMeasureTooltip", true);
        map.value.addOverlay(measureTooltip.value);
    }

    async function openLoadDrawingModal() {
        showLoadDrawingModal.value = true;
        isLoadingDrawings.value = true;
        try {
            const response = await window.api.get(apiPath("/map/drawings"));
            savedDrawings.value = response.data.drawings;
        } catch {
            ToastUtils.error(t("map.failed_load_drawings"));
        } finally {
            isLoadingDrawings.value = false;
        }
    }

    async function saveDrawing() {
        if (!newDrawingName.value.trim()) return;
        if (!drawSource.value) {
            ToastUtils.error(t("map.not_initialized"));
            return;
        }

        const format = new GeoJSON();
        const features = serializeFeatures(drawSource.value.getFeatures());
        const json = format.writeFeatures(features, {
            dataProjection: "EPSG:4326",
            featureProjection: "EPSG:3857",
        });

        try {
            await window.api.post(apiPath("/map/drawings"), {
                name: newDrawingName.value,
                data: json,
            });
            ToastUtils.success(t("map.drawing_saved"));
            showSaveDrawingModal.value = false;
            newDrawingName.value = "";
        } catch {
            ToastUtils.error(t("map.failed_save_drawing"));
        }
    }

    async function loadDrawing(drawing) {
        const features = readGeoJsonToFeatures(drawing.data, "EPSG:3857");
        drawSource.value.clear();
        if (select.value) {
            select.value.getFeatures().clear();
        }
        selectedFeature.value = null;
        syncDrawFeatureInfoOverlay();
        drawSource.value.addFeatures(features);
        rebuildMeasurementOverlays();
        await saveMapState();
        showLoadDrawingModal.value = false;
        ToastUtils.success(`Loaded "${drawing.name}"`);
    }

    function onVectorExchangeImport({ features, merge }) {
        if (!drawSource.value || !features?.length) {
            ToastUtils.warning(t("map.vector_import_empty"));
            return;
        }
        if (!merge) {
            drawSource.value.clear();
            if (select.value) {
                select.value.getFeatures().clear();
            }
            selectedFeature.value = null;
            syncDrawFeatureInfoOverlay();
        }
        for (const f of features) {
            if (f.get("type") == null || f.get("type") === "") {
                f.set("type", "draw");
            }
        }
        drawSource.value.addFeatures(features);
        rebuildMeasurementOverlays();
        saveMapState();
        ToastUtils.success(t("map.vector_import_ok", { count: features.length }));
    }

    function onVectorExchangeImportError() {
        ToastUtils.error(t("map.vector_import_failed"));
    }

    function onRemoteOverlayError(err) {
        console.error(err);
        ToastUtils.error(t("map.remote_overlays_error"));
    }

    async function onRemoteOverlaysChanged(overlays) {
        if (!map.value) {
            return;
        }
        const gen = ++remoteOverlayLoadGeneration.value;
        const list = Array.isArray(overlays) ? overlays : [];
        const keep = new Set(list.map((o) => String(o.id)));
        for (const id of Object.keys(remoteOverlayLayers.value)) {
            if (!keep.has(id)) {
                removeRemoteOverlayLayer(id);
            }
        }
        for (const overlay of list) {
            if (gen !== remoteOverlayLoadGeneration.value) {
                return;
            }
            const id = String(overlay.id);
            const visible = Boolean(overlay.visible);
            if (overlay.status !== "ready" || !overlay.format) {
                const existing = remoteOverlayLayers.value[id];
                if (existing?.layer) {
                    existing.layer.setVisible(false);
                }
                continue;
            }
            try {
                await ensureRemoteOverlayLayer(overlay);
                if (gen !== remoteOverlayLoadGeneration.value) {
                    removeRemoteOverlayLayer(id);
                    return;
                }
                const entry = remoteOverlayLayers.value[id];
                if (entry?.layer) {
                    entry.layer.setVisible(visible);
                }
            } catch (e) {
                console.error(e);
            }
        }
    }

    function removeRemoteOverlayLayer(id) {
        const entry = remoteOverlayLayers.value[id];
        if (!entry) {
            return;
        }
        if (map.value && entry.layer) {
            map.value.removeLayer(entry.layer);
        }
        delete remoteOverlayLayers.value[id];
    }

    async function ensureRemoteOverlayLayer(overlay) {
        const id = String(overlay.id);
        const contentRes = await fetch(apiPath(`/map/overlays/${overlay.id}/content`), {
            credentials: "same-origin",
        });
        if (!contentRes.ok) {
            throw new Error(`overlay content ${contentRes.status}`);
        }
        let features;
        const fmt = overlay.format;
        if (fmt === "kmz") {
            const buf = await contentRes.arrayBuffer();
            features = await readKmzToFeatures(buf, "EPSG:3857");
        } else {
            const text = await contentRes.text();
            if (fmt === "kml") {
                features = readKmlToFeatures(text, "EPSG:3857");
            } else {
                features = readGeoJsonToFeatures(text, "EPSG:3857");
            }
        }
        for (const f of features) {
            f.set("type", "remote_overlay");
            f.set("overlay_id", overlay.id);
        }
        let entry = remoteOverlayLayers.value[id];
        if (!entry) {
            const source = new VectorSource();
            const layer = new VectorLayer({
                source,
                zIndex: 45,
                opacity: 0.95,
            });
            map.value.addLayer(layer);
            entry = { source, layer, sha: overlay.content_sha256 };
            remoteOverlayLayers.value[id] = entry;
        }
        entry.source.clear();
        entry.source.addFeatures(features);
        entry.sha = overlay.content_sha256;
    }

    async function onRemoteOverlayExport({ id, format }) {
        try {
            const res = await fetch(apiPath(`/map/overlays/${id}/export?format=${encodeURIComponent(format)}`), {
                credentials: "same-origin",
            });
            if (!res.ok) {
                throw new Error(`export ${res.status}`);
            }
            const blob = await res.blob();
            const cd = res.headers.get("Content-Disposition") || "";
            const match = /filename="([^"]+)"/.exec(cd);
            const name = match?.[1] || `overlay-${id}.${format}`;
            downloadBlobFile(name, blob, blob.type || "application/octet-stream");
            ToastUtils.success(t("map.remote_overlays_export_ok"));
        } catch (e) {
            console.error(e);
            ToastUtils.error(t("map.remote_overlays_export_failed"));
        }
    }

    async function onRemoteOverlayCopyToDrawings(overlay) {
        if (!drawSource.value || !overlay?.id) {
            return;
        }
        try {
            const contentRes = await fetch(apiPath(`/map/overlays/${overlay.id}/content`), {
                credentials: "same-origin",
            });
            if (!contentRes.ok) {
                throw new Error(`overlay content ${contentRes.status}`);
            }
            let features = [];
            const fmt = overlay.format;
            if (fmt === "kmz") {
                const buf = await contentRes.arrayBuffer();
                features = await readKmzToFeatures(buf, "EPSG:3857");
            } else {
                const text = await contentRes.text();
                if (fmt === "kml") {
                    features = readKmlToFeatures(text, "EPSG:3857");
                } else {
                    features = readGeoJsonToFeatures(text, "EPSG:3857");
                }
            }
            for (const f of features) {
                f.set("type", "draw");
                f.unset("overlay_id");
            }
            drawSource.value.addFeatures(features);
            rebuildMeasurementOverlays();
            saveMapState();
            ToastUtils.success(t("map.remote_overlays_copied"));
        } catch (e) {
            console.error(e);
            ToastUtils.error(t("map.remote_overlays_error"));
        }
    }

    function onMapDragOver(ev) {
        if (ev.dataTransfer && ev.dataTransfer.types.includes("Files")) {
            isMapDropTarget.value = true;
        }
    }

    function onMapDragLeave() {
        isMapDropTarget.value = false;
    }

    async function onMapDrop(ev) {
        isMapDropTarget.value = false;
        const files = Array.from(ev.dataTransfer?.files || []);
        if (!files.length) return;

        const mbtilesFiles = files.filter((f) => isMbtilesFile(f));
        const geoFiles = files.filter((f) => {
            const name = f.name.toLowerCase();
            return (
                name.endsWith(".geojson") ||
                name.endsWith(".json") ||
                name.endsWith(".kml") ||
                name.endsWith(".kmz") ||
                name.endsWith(".gpx")
            );
        });
        if (!mbtilesFiles.length && !geoFiles.length) {
            ToastUtils.warning(t("map.drop_no_supported_files"));
            return;
        }

        for (const file of mbtilesFiles) {
            await uploadMbtilesFile(file);
        }

        for (const file of geoFiles) {
            try {
                const name = file.name.toLowerCase();
                let features = [];
                if (name.endsWith(".kmz")) {
                    const buf = await readFileArrayBuffer(file);
                    features = await readKmzToFeatures(buf, "EPSG:3857");
                } else if (name.endsWith(".kml")) {
                    const text = await readFileText(file);
                    features = readKmlToFeatures(text, "EPSG:3857");
                } else if (name.endsWith(".gpx")) {
                    const text = await readFileText(file);
                    features = readGpxToFeatures(text, "EPSG:3857");
                } else {
                    const text = await readFileText(file);
                    if (!looksLikeGeoJsonText(text)) {
                        ToastUtils.warning(t("map.drop_no_supported_files"));
                        continue;
                    }
                    features = readGeoJsonToFeatures(text, "EPSG:3857");
                }
                onVectorExchangeImport({ features, merge: true });
            } catch (e) {
                console.error("Map drop import failed:", e);
                ToastUtils.error(t("map.vector_import_failed") + ` - ${file.name}`);
            }
        }
    }

    function looksLikeGeoJsonText(text) {
        try {
            const obj = JSON.parse(String(text || ""));
            if (!obj || typeof obj !== "object") {
                return false;
            }
            const t = obj.type;
            return (
                t === "FeatureCollection" ||
                t === "Feature" ||
                t === "Point" ||
                t === "MultiPoint" ||
                t === "LineString" ||
                t === "MultiLineString" ||
                t === "Polygon" ||
                t === "MultiPolygon" ||
                t === "GeometryCollection"
            );
        } catch {
            return false;
        }
    }

    function readFileText(file) {
        return new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result || ""));
            r.onerror = () => reject(new Error("read failed"));
            r.readAsText(file);
        });
    }

    function readFileArrayBuffer(file) {
        return new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(/** @type {ArrayBuffer} */ (r.result));
            r.onerror = () => reject(new Error("read failed"));
            r.readAsArrayBuffer(file);
        });
    }

    const exportApi = useMapDrawingsExport(options);
    const { downloadBlobFile } = exportApi;

    return {
        ...exportApi,
        handleMapClick,
        stopDrawing,
        clearDrawings,
        toggleMeasure,
        stopMeasuring,
        pointerMoveHandler,
        stopBearingMode,
        cleanupBearingTooltips,
        setupBearingTooltips,
        toggleBearingMode,
        resolveMyLocationWgs84,
        startBearingFromMyLocation,
        handleBearingClick,
        finishBearingSegment,
        removeBearingPreview,
        ensureBearingPreviewLine,
        updateBearingPointerUi,
        formatLength,
        formatArea,
        createHelpTooltip,
        createMeasureTooltip,
        openLoadDrawingModal,
        saveDrawing,
        loadDrawing,
        onVectorExchangeImport,
        onVectorExchangeImportError,
        onRemoteOverlayError,
        onRemoteOverlaysChanged,
        removeRemoteOverlayLayer,
        ensureRemoteOverlayLayer,
        onRemoteOverlayExport,
        onRemoteOverlayCopyToDrawings,
        onMapDragOver,
        onMapDragLeave,
        onMapDrop,
        looksLikeGeoJsonText,
        readFileText,
        readFileArrayBuffer,
    };
}
