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
import { getMdiIconPath, loadMdiCatalog, subscribeMdiCatalog } from "../../js/mdiIconNames.js";
import { serializeFeatures } from "../../js/map/mapFeatureSerialize.js";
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
import { useMapTilesBasemap } from "./useMapTilesBasemap.js";
import { useMapTilesBasemapUrl } from "./useMapTilesBasemapUrl.js";
import { useMapTilesMbtiles } from "./useMapTilesMbtiles.js";
import { useMapTilesRouteView } from "./useMapTilesRouteView.js";

const DEFAULT_OSM_RASTER = DEFAULT_TILE_SERVER_URL;
const OFFLINE_MB_TILES_URL = apiPath("/map/tiles/{z}/{x}/{y}.png");
const OFFLINE_TRANSPARENT_TILE_PNG =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const MAX_EXPORT_TILES = 200000;

const WORLD_MBTILES_BBOX = [-180, -85.051129, 180, 85.051129];

const MAP_FEATURE_HIT_TOLERANCE = 15;

export function useMapTiles(options = {}) {
    const {
        announceListenBusy,
        announceListenEnabled,
        arrowElement,
        arrowPath,
        arrowStyle,
        arrowSvgHeight,
        arrowSvgWidth,
        attachDrawPersistence,
        attributionMount,
        basemapRenderer,
        basemapRendererModes,
        bearingFirstMapCoord,
        bearingFromGps,
        bearingGpsMapCoord,
        bearingPreviewFeature,
        cachingEnabled,
        canEditSelectedDrawFeature,
        checkOfflineMap,
        clearMeasurementOverlay,
        closeContextMenu,
        clusterMarkersEnabled,
        config,
        contextMenuCoord,
        contextMenuCoordRows,
        contextMenuFeature,
        contextMenuPos,
        conversationOptions,
        coordinateFormat,
        createClusterStyle,
        createMarkerStyle,
        currentCenter,
        currentZoom,
        cursorCoords,
        discoveredLoading,
        discoveredMarkers,
        discoveredTypeFilter,
        discoveredTypes,
        discoveredVisible,
        dismissTileConnectivityBanner,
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
        fetchTelemetryMarkers,
        fileInput,
        filteredDiscoveredMarkers,
        finalizeMeasurementOverlay,
        formattedDisplayCoords,
        geoWasmEpoch,
        getDiscoveredIconName,
        getMdiPath,
        getRoute,
        getRouter,
        handleBearingClick,
        handleMapClick,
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
        isClickFromDrawFeatureInfo,
        isDarkRasterBasemap,
        isDrawing,
        isExportMode,
        isExporting,
        isLoadingDrawings,
        isMapDropTarget,
        isMapInfoFeature,
        isMapLoaded,
        isMapToolsOpen,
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
        mapDiscoveredNodes,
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
        onMarkerClick,
        openCluster,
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
        setTileServer,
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
        styleCache,
        switchToOfflineFromTileBanner,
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
        updateMarkers,
        useTabToolbar,
        sharedPmtilesState,
        exposedSetupState,
        onContextMenu,
        handleGlobalClick,
        handleMapPointerMove,
    } = options;

    let reloadInterval = null;
    let _prefetchTimer = null;
    let _saveStateTimer = null;
    let _pendingSaveResolvers = null;
    let _mapBooted = false;
    let _moveEndAttached = false;
    let _pluginMapProviderId = null;
    let _persistedDrawings = null;
    let _unmounted = null;
    let stopMdiCatalog = null;

    function startTelemetryReloadInterval() {
        if (reloadInterval) {
            clearInterval(reloadInterval);
            reloadInterval = null;
        }
        if (documentIsHidden()) {
            return;
        }
        reloadInterval = setInterval(() => {
            if (documentIsHidden()) {
                clearInterval(reloadInterval);
                reloadInterval = null;
                return;
            }
            if (shouldPollTelemetry()) {
                fetchTelemetryMarkers();
            }
        }, MAP_TELEMETRY_MS);
    }

    function onWebsocketReconnected() {
        if (shouldPollTelemetry()) {
            fetchTelemetryMarkers();
        }
    }

    function shouldPollTelemetry() {
        return shouldPollKeepAliveEmbedded(props.embedded, props.isActiveTab);
    }

    function syncMapNorthIndicatorFromViewRotation() {
        if (!map.value) {
            return;
        }
        const view = map.value.getView();
        if (!view || typeof view.getRotation !== "function") {
            return;
        }
        mapViewRotationRad.value = view.getRotation();
    }

    function flushPendingMapStateSave() {
        if (_saveStateTimer) {
            clearTimeout(_saveStateTimer);
            _saveStateTimer = null;
        }
        if (!_pendingSaveResolvers || _pendingSaveResolvers.length === 0) {
            return;
        }
        const pending = _pendingSaveResolvers.slice();
        _pendingSaveResolvers = [];
        saveMapStateImmediate().then(
            () => pending.forEach((p) => p.resolve()),
            (e) => pending.forEach((p) => p.reject(e))
        );
    }

    function saveMapState() {
        if (!_pendingSaveResolvers) {
            _pendingSaveResolvers = [];
        }
        return new Promise((resolve, reject) => {
            _pendingSaveResolvers.push({ resolve, reject });
            if (_saveStateTimer) clearTimeout(_saveStateTimer);
            _saveStateTimer = setTimeout(async () => {
                const pending = _pendingSaveResolvers.slice();
                _pendingSaveResolvers = [];
                _saveStateTimer = null;
                try {
                    await saveMapStateImmediate();
                    pending.forEach((p) => p.resolve());
                } catch (e) {
                    pending.forEach((p) => p.reject(e));
                }
            }, 150);
        });
    }

    async function saveMapStateImmediate() {
        try {
            let drawings = null;
            if (drawSource.value) {
                const format = new GeoJSON();
                const features = serializeFeatures(drawSource.value.getFeatures());
                drawings = format.writeFeatures(features, {
                    dataProjection: "EPSG:4326",
                    featureProjection: "EPSG:3857",
                });
            }
            const state = JSON.parse(
                JSON.stringify({
                    center: currentCenter.value,
                    zoom: currentZoom.value,
                    offlineEnabled: offlineEnabled.value,
                    tileServerUrl: tileServerUrl.value,
                    drawings: drawings,
                    telemetry: telemetryList.value,
                })
            );
            await TileCache.setMapState(mapStateKey.value, state);
        } catch (e) {
            console.error("Failed to save map state", e);
        }
    }

    async function getConfig() {
        try {
            const response = await window.api.get(apiPath("/config"));
            config.value = response.data.config;
            offlineEnabled.value = config.value.map_offline_enabled;
            announceListenEnabled.value = Boolean(config.value.announce_store_map_data);
            cachingEnabled.value =
                config.value.map_tile_cache_enabled !== undefined ? config.value.map_tile_cache_enabled : true;
            mbtilesDir.value = config.value.map_mbtiles_dir || "";
            const fmt = normalizeCoordinateFormat(config.value.map_coordinate_format);
            coordinateFormat.value = fmt;
            if (config.value.map_tile_server_url) {
                tileServerUrl.value = config.value.map_tile_server_url;
            }
            if (config.value.map_nominatim_api_url) {
                nominatimApiUrl.value = effectiveGeocoderBase(config.value.map_nominatim_api_url);
            }
        } catch (e) {
            console.error("Failed to load config", e);
        }
    }

    async function onCoordinateFormatChange() {
        const fmt = normalizeCoordinateFormat(coordinateFormat.value);
        coordinateFormat.value = fmt;
        if (fmt !== "wgs84") {
            await refreshGeoWasmEpoch();
        }
        try {
            await window.api.patch(apiPath("/config"), { map_coordinate_format: fmt });
            if (config.value) {
                config.value.map_coordinate_format = fmt;
            }
        } catch (e) {
            console.error("Failed to save coordinate format", e);
        }
    }

    async function refreshGeoWasmEpoch() {
        const ready = await ensureGeoCoordsReady();
        geoWasmEpoch.value += 1;
        logGeoFallbackInfoOnce();
        return ready;
    }

    async function bootMap() {
        if (_mapBooted) {
            return;
        }
        if (props.embedded && !props.isActiveTab) {
            return;
        }
        _mapBooted = true;
        try {
            await initMap();
        } catch (e) {
            _mapBooted = false;
            console.error("Map initialization failed", e);
            return;
        }
        try {
            await loadMdiCatalog();
        } catch (e) {
            console.error("MDI catalog load failed", e);
        }
        if (!stopMdiCatalog) {
            stopMdiCatalog = subscribeMdiCatalog(() => {
                updateMarkers();
            });
        }
        if (telemetryList.value.length > 0) {
            updateMarkers();
        }
        if (_persistedDrawings && drawSource.value) {
            try {
                const features = readGeoJsonToFeatures(_persistedDrawings, "EPSG:3857");
                drawSource.value.addFeatures(features);
                rebuildMeasurementOverlays();
            } catch (e) {
                console.error("Failed to restore persisted drawings", e);
            }
            _persistedDrawings = null;
        }
        attachMapMoveEndListener();
        applyMapViewFromRoute();
    }

    function attachMapMoveEndListener() {
        if (!map.value || _moveEndAttached) {
            return;
        }
        _moveEndAttached = true;
        map.value.on("moveend", () => {
            const view = map.value.getView();
            // toLonLat and getZoom can return null or NaN, so keep
            // the last good values and never render garbage.
            const c = view && typeof view.getCenter === "function" ? toLonLat(view.getCenter()) : null;
            if (Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
                currentCenter.value = c;
            }
            const z = view && typeof view.getZoom === "function" ? view.getZoom() : null;
            if (Number.isFinite(z)) {
                currentZoom.value = z;
            }
            saveMapState();
            updateMarkers();
            scheduleTilePrefetch();
        });
    }

    function scheduleTilePrefetch() {
        if (_prefetchTimer) {
            clearTimeout(_prefetchTimer);
        }
        _prefetchTimer = setTimeout(() => {
            _prefetchTimer = null;
            prefetchViewportRing();
        }, 400);
    }

    async function prefetchViewportRing() {
        if (offlineEnabled.value || !cachingEnabled.value || !map.value) {
            return;
        }
        const url = (tileServerUrl.value || DEFAULT_OSM_RASTER).trim();
        if (!url.includes("{z}") || isOpenFreeMapStyleUrl(url)) {
            return;
        }
        const tiles = neighborTileCoords(currentCenter.value[0], currentCenter.value[1], currentZoom.value, 1);
        for (const t of tiles) {
            const src = expandTileUrl(url, t.z, t.x, t.y);
            if (!src) {
                continue;
            }
            try {
                const cached = await TileCache.getTile(src);
                if (cached) {
                    continue;
                }
                const result = await fetchTileBlobWithRetry(src, { credentials: "omit" }, {});
                if (result.ok) {
                    await TileCache.setTile(src, result.blob);
                }
            } catch {
                /* ignore prefetch failures */
            }
        }
    }

    async function initMap() {
        const parsedLat = parseFloat(config.value?.map_default_lat || 0);
        const parsedLon = parseFloat(config.value?.map_default_lon || 0);
        const parsedZoom = parseInt(config.value?.map_default_zoom || 2, 10);
        // Reject stored junk (e.g. non-numeric strings) instead of
        // seeding the view with NaN.
        const defaultLat = Number.isFinite(parsedLat) ? parsedLat : 0;
        const defaultLon = Number.isFinite(parsedLon) ? parsedLon : 0;
        const defaultZoom = Number.isFinite(parsedZoom) ? parsedZoom : 2;

        // Use saved state if available, otherwise use defaults
        const startCenter =
            currentCenter.value[0] !== 0 || currentCenter.value[1] !== 0
                ? fromLonLat(currentCenter.value)
                : fromLonLat([defaultLon, defaultLat]);
        const startZoom = currentZoom.value !== 2 ? currentZoom.value : defaultZoom;

        const baseLayer = await buildBaseMapLayer();
        // The component may have unmounted while the base layer awaited.
        if (_unmounted || !mapContainer.value) {
            return;
        }
        if (baseLayer && typeof baseLayer.once === "function") {
            // WebGL context creation or a context loss at runtime renders
            // the MapLibre layer blank. Rebuild once on the CPU path.
            baseLayer.once("maplibre-init-error", async () => {
                try {
                    assignForcedBasemapRenderer("cpu");
                    if (map.value) {
                        map.value.removeLayer(baseLayer);
                        const fallback = await buildBaseMapLayer();
                        map.value.getLayers().insertAt(0, fallback);
                    }
                } catch (e) {
                    console.warn("CPU basemap fallback after WebGL failure failed", e);
                }
            });
        }
        const mapPixelRatio = Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2);
        map.value = new OlMap({
            target: mapContainer.value,
            layers: [baseLayer],
            view: new View({
                center: startCenter,
                zoom: startZoom,
            }),
            controls: defaultControls({
                attributionOptions: {
                    collapsible: true,
                    ...(attributionMount.value ? { target: attributionMount.value } : {}),
                },
                rotate: false,
            }),
            pixelRatio: mapPixelRatio,
            maxTilesLoading: 48,
        });
        // Test/debug handle so e2e specs can drive the view directly.
        window.__mcxMap = map.value;

        const mapView = map.value.getView();
        if (mapView && typeof mapView.on === "function" && typeof mapView.getRotation === "function") {
            mapView.on("change:rotation", syncMapNorthIndicatorFromViewRotation);
            syncMapNorthIndicatorFromViewRotation();
        }

        // setup drawing layer
        drawSource.value = new VectorSource();
        drawLayer.value = new VectorLayer({
            source: drawSource.value,
            updateWhileAnimating: false,
            updateWhileInteracting: false,
            style: (feature, resolution) => {
                const own = feature.getStyle();
                if (own != null) {
                    if (typeof own === "function") {
                        return own(feature, resolution);
                    }
                    return own;
                }
                const fromProps = styleFromMcxProperties(feature);
                if (fromProps) {
                    return fromProps;
                }
                const type = feature.get("type");
                const geometry = feature.getGeometry();
                const geomType = geometry ? geometry.getType() : null;

                if (type === "note" || geomType === "Point") {
                    const isNote = type === "note";
                    return createMarkerStyle({
                        iconColor: DEFAULT_PEER_GLYPH,
                        bgColor: isNote ? "#d97706" : "#2563eb",
                        label: isNote && feature.get("note") ? "Note" : "",
                        isStale: false,
                        iconPath: isNote
                            ? "M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zM6 20V4h7v5h5v11H6z"
                            : null,
                        showLabel: Boolean(isNote && feature.get("note")),
                    });
                }
                return new Style({
                    fill: new Fill({
                        color: "rgba(59, 130, 246, 0.2)",
                    }),
                    stroke: new Stroke({
                        color: "#3b82f6",
                        width: 3,
                    }),
                    image: new CircleStyle({
                        radius: 7,
                        fill: new Fill({
                            color: "#3b82f6",
                        }),
                    }),
                });
            },
            zIndex: 50,
        });
        map.value.addLayer(drawLayer.value);
        attachDrawPersistence();

        noteOverlay.value = new Overlay({
            element: noteOverlayElement.value,
            autoPan: {
                animation: {
                    duration: 250,
                },
            },
        });
        map.value.addOverlay(noteOverlay.value);

        drawFeatureInfoOverlay.value = new Overlay({
            element: drawFeatureInfoElement.value,
            offset: [0, -10],
            positioning: "bottom-center",
            stopEvent: true,
        });
        map.value.addOverlay(drawFeatureInfoOverlay.value);

        modify.value = new Modify({ source: drawSource.value });
        modify.value.on("modifystart", (e) => {
            const feats = (e.features && e.features.getArray()) || select.value.getFeatures().getArray();
            feats.forEach((f) => clearMeasurementOverlay(f));
        });
        modify.value.on("modifyend", (e) => {
            const feats = (e.features && e.features.getArray()) || select.value.getFeatures().getArray();
            feats.forEach((f) => finalizeMeasurementOverlay(f));
            saveMapState();
            syncDrawFeatureInfoOverlay();
        });
        map.value.addInteraction(modify.value);

        select.value = new Select({
            layers: [drawLayer.value],
            hitTolerance: MAP_FEATURE_HIT_TOLERANCE,
            style: null, // Keep original feature style
        });
        select.value.on("select", (e) => {
            const picked = e.selected[0];
            drawFeatureInfoEditing.value = false;
            selectedFeature.value = picked ? markRaw(picked) : null;
            syncDrawFeatureInfoOverlay();
        });
        map.value.addInteraction(select.value);

        translate.value = new Translate({
            features: select.value.getFeatures(),
            layers: [drawLayer.value], // Only move drawing layer items, not telemetry
        });
        translate.value.on("translateend", (e) => {
            const feats = (e.features && e.features.getArray()) || select.value.getFeatures().getArray();
            feats.forEach((f) => finalizeMeasurementOverlay(f));
            saveMapState();
            syncDrawFeatureInfoOverlay();
        });
        map.value.addInteraction(translate.value);

        // Default to Select tool
        drawType.value = "Select";
        select.value.setActive(true);
        translate.value.setActive(true);
        modify.value.setActive(true);

        snap.value = new Snap({ source: drawSource.value });
        map.value.addInteraction(snap.value);

        // Right-click context menu
        map.value.getViewport().addEventListener("contextmenu", onContextMenu);

        // setup history layer (trail)
        historySource.value = new VectorSource();
        historyLayer.value = new VectorLayer({
            source: historySource.value,
            style: new Style({
                stroke: new Stroke({
                    color: "rgba(234, 179, 8, 0.6)", // yellow-500 light
                    width: 3,
                    lineDash: [10, 10], // dashed trail
                }),
            }),
            zIndex: 40,
        });
        map.value.addLayer(historyLayer.value);

        // setup telemetry markers
        markerSource.value = new VectorSource();
        markerLayer.value = new VectorLayer({
            source: markerSource.value,
            updateWhileAnimating: false,
            updateWhileInteracting: false,
            style: (feature) => {
                const isHovered = hoveredMarker.value === feature;

                if (feature.get("cluster")) {
                    const style = createClusterStyle(feature.get("clusterCount") || 0, isHovered);
                    const z = isHovered ? 1000 : 200;
                    if (Array.isArray(style)) {
                        for (const s of style) s.setZIndex(z);
                    } else {
                        style.setZIndex(z);
                    }
                    return style;
                }

                const scale = isHovered ? BADGE_SCALE_HOVER : BADGE_SCALE_NORMAL;
                const zIndex = isHovered ? 1000 : 100;
                const zoom = map.value?.getView?.()?.getZoom?.();
                const selectedHash = selectedMarker.value?.telemetry?.destination_hash;
                const t = feature.get("telemetry");
                const peer = feature.get("peer");
                const disc = feature.get("discovered");
                const isSelected = Boolean(
                    (t && selectedHash && t.destination_hash === selectedHash) ||
                    (disc && selectedMarker.value?.discovered && selectedMarker.value.discovered === disc)
                );
                const showLabel = shouldShowMarkerLabel({
                    zoom,
                    hovered: isHovered,
                    selected: isSelected,
                });

                let displayName = "";
                let isStale = false;
                let iconColor = DEFAULT_PEER_GLYPH;
                let bgColor = DEFAULT_PEER_FACE;
                let iconPath = null;

                if (t) {
                    displayName = peer?.display_name || t.destination_hash.substring(0, 8);
                    const now = Date.now();
                    const updatedAt = t.updated_at
                        ? new Date(t.updated_at).getTime()
                        : t.timestamp
                          ? t.timestamp * 1000
                          : now;
                    isStale = now - updatedAt > 10 * 60 * 1000;

                    if (peer?.lxmf_user_icon) {
                        iconColor = peer.lxmf_user_icon.foreground_colour || iconColor;
                        bgColor = peer.lxmf_user_icon.background_colour || bgColor;
                        if (peer.lxmf_user_icon.icon_name) {
                            iconPath = getMdiPath(peer.lxmf_user_icon.icon_name);
                        }
                    }
                } else if (disc) {
                    displayName = disc.name;
                    iconColor = DEFAULT_PEER_GLYPH;
                    bgColor = DEFAULT_DISCOVERED_FACE;
                    iconPath = getMdiPath(getDiscoveredIconName(disc));
                } else if (feature === queryMarker.value) {
                    displayName = "Search Result";
                    iconColor = DEFAULT_PEER_GLYPH;
                    bgColor = "#dc2626";
                }

                const style = createMarkerStyle({
                    iconColor,
                    bgColor,
                    label: displayName,
                    isStale,
                    iconPath,
                    scale,
                    isTracking: t ? t.is_tracking : false,
                    showLabel,
                });
                style.setZIndex(zIndex);
                return style;
            },
            zIndex: 100,
        });
        map.value.addLayer(markerLayer.value);

        map.value.on("pointermove", handleMapPointerMove);
        map.value.on("click", (evt) => {
            if (isClickFromDrawFeatureInfo(evt)) {
                return;
            }
            if (isBearingMode.value) {
                handleBearingClick(evt);
                closeContextMenu();
                return;
            }
            handleMapClick(evt);
            mapDrawingToolbar.value?.collapseMobile?.();
            closeContextMenu();
            const feature = map.value.forEachFeatureAtPixel(evt.pixel, (f) => f, {
                hitTolerance: MAP_FEATURE_HIT_TOLERANCE,
            });
            if (feature && feature.get("cluster")) {
                openCluster(feature);
            } else if (feature && (feature.get("telemetry") || feature.get("discovered"))) {
                onMarkerClick(feature);
                selectedCluster.value = null;
            } else {
                selectedMarker.value = null;
                selectedCluster.value = null;
                if (feature && isMapInfoFeature(feature)) {
                    drawFeatureInfoEditing.value = false;
                    selectedFeature.value = markRaw(feature);
                    syncDrawFeatureInfoOverlay();
                } else if (!feature) {
                    selectedFeature.value = null;
                    drawFeatureInfoEditing.value = false;
                    syncDrawFeatureInfoOverlay();
                }
            }

            // Deselect drawing if clicking empty space
            if (!feature && select.value) {
                select.value.getFeatures().clear();
                selectedFeature.value = null;
                syncDrawFeatureInfoOverlay();
            }
        });

        currentCenter.value = [defaultLon, defaultLat];
        currentZoom.value = defaultZoom;

        // Setup dragBox for export
        dragBox.value = new DragBox({
            condition: () => isExportMode.value,
        });

        dragBox.value.on("boxend", () => {
            const extent = dragBox.value.getGeometry().getExtent();
            const min = toLonLat([extent[0], extent[1]]);
            const max = toLonLat([extent[2], extent[3]]);
            selectedBbox.value = [min[0], min[1], max[0], max[1]];
            exportMinZoom.value = Math.floor(map.value.getView().getZoom());
            exportMaxZoom.value = Math.min(exportMinZoom.value + 3, 18);
        });

        map.value.addInteraction(dragBox.value);
        await nextTick();
        if (_unmounted || !map.value || !mapContainer.value) {
            return;
        }
        if (scaleLineMount.value) {
            map.value.addControl(
                new ScaleLine({
                    target: scaleLineMount.value,
                    units: "metric",
                })
            );
        }
        isMapLoaded.value = true;

        _pluginMapProviderId =
            props.embedded && props.tabStorageId
                ? `embedded:${props.tabStorageId}`
                : `standalone:${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6)}`;
        registerMapProvider({
            id: _pluginMapProviderId,
            map: map.value,
            isActive: () => !props.embedded || Boolean(props.isActiveTab),
            toLonLat,
            fromLonLat,
            createPluginLayer: () => {
                const source = new VectorSource();
                const layer = new VectorLayer({
                    source,
                    zIndex: 46,
                    opacity: 0.95,
                });
                return { layer, source };
            },
            parsePluginGeoJson: (text) => readGeoJsonToFeatures(text, "EPSG:3857"),
        });

        // Close context menu when clicking elsewhere
        document.addEventListener("click", handleGlobalClick);
    }

    const mapTilesMbtiles = useMapTilesMbtiles(options);
    const {
        loadMBTilesList,
        setActiveMBTiles,
        triggerMbtilesUpload,
        restoreStarterTiles,
        deleteMBTiles,
        saveMBTilesDir,
        onSaveMbtilesDirFromPanel,
    } = mapTilesMbtiles;

    const mapTilesRouteView = useMapTilesRouteView(options);
    const {
        applyExportRegionPreset,
        applyLayersFromRouteString,
        applyMapViewFromRoute,
        layersTagForShare,
        openPingModalFromMapCenter,
    } = mapTilesRouteView;

    const basemapUrlApi = useMapTilesBasemapUrl({
        ...options,
        KNOWN_DEFAULT_BASEMAP_URLS,
    });
    const {
        isLocalUrl,
        isDefaultOnlineUrl,
        checkApiConnection,
        isOpenFreeMapStyleUrl,
        isKnownDefaultBasemapUrl,
        resolveRasterTileUrl,
        getOnboardingAnchorEl,
        usesOfflinePmtiles,
        usesOfflineMbtilesRaster,
        offlineMbtilesZoomRange,
    } = basemapUrlApi;

    function clearTelemetryReloadInterval() {
        if (reloadInterval) {
            clearInterval(reloadInterval);
            reloadInterval = null;
        }
    }

    function disposeMapTilesTimers() {
        if (stopMdiCatalog) {
            stopMdiCatalog();
            stopMdiCatalog = null;
        }
        clearTelemetryReloadInterval();
        if (_prefetchTimer) {
            clearTimeout(_prefetchTimer);
            _prefetchTimer = null;
        }
        if (_saveStateTimer) {
            clearTimeout(_saveStateTimer);
            _saveStateTimer = null;
        }
        flushPendingMapStateSave();
    }

    function setMapUnmounted() {
        _unmounted = true;
    }

    function getPersistedDrawingsSlot() {
        return _persistedDrawings;
    }

    function setPersistedDrawingsSlot(v) {
        _persistedDrawings = v;
    }

    function clearPluginMapProviderRegistration(unregisterMapProviderFn) {
        if (_pluginMapProviderId) {
            unregisterMapProviderFn(_pluginMapProviderId);
            _pluginMapProviderId = null;
        }
    }

    const basemapApi = useMapTilesBasemap({
        ...options,
        usesOfflinePmtiles,
        usesOfflineMbtilesRaster,
        offlineMbtilesZoomRange,
        resolveRasterTileUrl,
        isOpenFreeMapStyleUrl,
        isKnownDefaultBasemapUrl,
        isLocalUrl,
        isDefaultOnlineUrl,
    });
    const { assignForcedBasemapRenderer, ...basemapExports } = basemapApi;
    const { buildBaseMapLayer } = basemapApi;

    const mapTilesApi = {
        startTelemetryReloadInterval,
        onWebsocketReconnected,
        shouldPollTelemetry,
        syncMapNorthIndicatorFromViewRotation,
        flushPendingMapStateSave,
        saveMapState,
        saveMapStateImmediate,
        getConfig,
        onCoordinateFormatChange,
        refreshGeoWasmEpoch,
        loadMBTilesList,
        setActiveMBTiles,
        triggerMbtilesUpload,
        restoreStarterTiles,
        deleteMBTiles,
        saveMBTilesDir,
        onSaveMbtilesDirFromPanel,
        bootMap,
        attachMapMoveEndListener,
        scheduleTilePrefetch,
        prefetchViewportRing,
        initMap,
        applyExportRegionPreset,
        applyLayersFromRouteString,
        applyMapViewFromRoute,
        layersTagForShare,
        openPingModalFromMapCenter,
        isLocalUrl,
        isDefaultOnlineUrl,
        checkApiConnection,
        isOpenFreeMapStyleUrl,
        isKnownDefaultBasemapUrl,
        resolveRasterTileUrl,
        getOnboardingAnchorEl,
        usesOfflinePmtiles,
        usesOfflineMbtilesRaster,
        offlineMbtilesZoomRange,
        clearTelemetryReloadInterval,
        disposeMapTilesTimers,
        setMapUnmounted,
        getPersistedDrawingsSlot,
        setPersistedDrawingsSlot,
        clearPluginMapProviderRegistration,
    };
    Object.defineProperty(mapTilesApi, "_mapBooted", {
        enumerable: true,
        get() {
            return _mapBooted;
        },
    });
    Object.defineProperty(mapTilesApi, "_unmounted", {
        enumerable: true,
        get() {
            return _unmounted;
        },
    });
    return { ...mapTilesApi, ...basemapExports };
}
