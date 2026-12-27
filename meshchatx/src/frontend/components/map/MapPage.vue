<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col h-full w-full bg-sem-surface overflow-hidden">
        <!-- Title only for standalone / pop-out (embedded tabs already name the map) -->
        <div
            v-if="!embedded"
            class="flex items-center gap-2 px-3 py-2 sm:px-4 border-b border-sem-border bg-sem-surface backdrop-blur-sm z-10 relative"
        >
            <MaterialDesignIcon icon-name="map" class="size-6 text-sem-info shrink-0" />
            <h1 class="min-w-0 truncate text-lg sm:text-xl font-black text-sem-fg">
                {{ tabTitle || $t("map.title") }}
            </h1>
        </div>

        <!-- Controls: teleports into the tab strip on wide embedded layouts -->
        <MapToolbar
            v-if="showMapToolbar"
            ref="mapToolbarComponent"
            v-model:search-query="searchQuery"
            v-model:discovered-type-filter="discoveredTypeFilter"
            v-model:is-search-focused="isSearchFocused"
            v-model:is-map-tools-open="isMapToolsOpen"
            v-model:is-settings-open="isSettingsOpen"
            :use-tab-toolbar="useTabToolbar"
            :search-results="searchResults"
            :search-error="searchError"
            :is-searching="isSearching"
            :is-mobile-screen="isMobileScreen"
            :offline-enabled="offlineEnabled"
            :on-search-input="onSearchInput"
            :perform-search="performSearch"
            :clear-search="clearSearch"
            :select-search-result="selectSearchResult"
            :on-file-selected="onFileSelected"
            :discovered-visible="discoveredVisible"
            :discovered-loading="discoveredLoading"
            :toggle-discovered-nodes="toggleDiscoveredNodes"
            :discovered-types="discoveredTypes"
            :update-markers="updateMarkers"
            :toggle-offline="toggleOffline"
            :is-popout-mode="isPopoutMode"
            :open-map-popout="openMapPopout"
            :is-mobile-search-open="isMobileSearchOpen"
            :toggle-mobile-search="toggleMobileSearch"
        />

        <!-- map container (h-full so absolute overlays can use max-h-full / inset height) -->
        <MapViewport
            ref="mapViewportComponent"
            v-model:search-query="searchQuery"
            v-model:note-text="noteText"
            v-model:draw-feature-edit-name="drawFeatureEditName"
            v-model:draw-feature-edit-description="drawFeatureEditDescription"
            v-model:export-min-zoom="exportMinZoom"
            v-model:export-max-zoom="exportMaxZoom"
            v-model:coordinate-format="coordinateFormat"
            v-model:is-settings-open="isSettingsOpen"
            v-model:cluster-markers-enabled="clusterMarkersEnabled"
            v-model:tile-server-url="tileServerUrl"
            v-model:nominatim-api-url="nominatimApiUrl"
            v-model:is-map-tools-open="isMapToolsOpen"
            v-model:selected-marker="selectedMarker"
            v-model:is-mini-chat-open="isMiniChatOpen"
            v-model:export-status="exportStatus"
            v-model:show-save-drawing-modal="showSaveDrawingModal"
            v-model:show-map-ping-modal="showMapPingModal"
            v-model:ping-destination-hash="pingDestinationHash"
            v-model:is-search-focused="isSearchFocused"
            :is-mobile-screen="isMobileScreen"
            :drawing-tools="drawingTools"
            :draw-type="drawType"
            :is-measuring="isMeasuring"
            :is-bearing-mode="isBearingMode"
            :bearing-from-gps="bearingFromGps"
            :is-export-mode="isExportMode"
            :selected-feature="selectedFeature"
            :toggle-draw="toggleDraw"
            :toggle-measure="toggleMeasure"
            :toggle-bearing-mode="toggleBearingMode"
            :clear-drawings="clearDrawings"
            :start-editing-note="startEditingNote"
            :delete-selected-feature="deleteSelectedFeature"
            :open-load-drawing-modal="openLoadDrawingModal"
            :go-to-my-location="goToMyLocation"
            :bearing-first-map-coord="bearingFirstMapCoord"
            :start-bearing-from-my-location="startBearingFromMyLocation"
            :is-mobile-search-open="isMobileSearchOpen"
            :search-results="searchResults"
            :search-error="searchError"
            :is-searching="isSearching"
            :offline-enabled="offlineEnabled"
            :on-search-input="onSearchInput"
            :perform-search="performSearch"
            :clear-search="clearSearch"
            :select-search-result="selectSearchResult"
            :on-map-drag-over="onMapDragOver"
            :on-map-drag-leave="onMapDragLeave"
            :on-map-drop="onMapDrop"
            :is-map-drop-target="isMapDropTarget"
            :hovered-feature="hoveredFeature"
            :editing-feature="editingFeature"
            :map="map"
            :close-note-editor="closeNoteEditor"
            :delete-note="deleteNote"
            :save-note="saveNote"
            :draw-feature-info-payload="drawFeatureInfoPayload"
            :draw-feature-info-editing="drawFeatureInfoEditing"
            :can-edit-selected-draw-feature="canEditSelectedDrawFeature"
            :draw-feature-description-sanitized="drawFeatureDescriptionSanitized"
            :split-text-with-links="splitTextWithLinks"
            :clear-draw-feature-selection="clearDrawFeatureSelection"
            :start-draw-feature-info-edit="startDrawFeatureInfoEdit"
            :cancel-draw-feature-info-edit="cancelDrawFeatureInfoEdit"
            :save-draw-feature-info-edit="saveDrawFeatureInfoEdit"
            :show-context-menu="showContextMenu"
            :context-menu-pos="contextMenuPos"
            :context-menu-feature="contextMenuFeature"
            :context-menu-coord-rows="contextMenuCoordRows"
            :close-context-menu="closeContextMenu"
            :is-editable-draw-feature="isEditableDrawFeature"
            :context-select-feature="contextSelectFeature"
            :context-edit-feature-info="contextEditFeatureInfo"
            :context-add-note="contextAddNote"
            :context-delete-feature="contextDeleteFeature"
            :context-copy-coords="contextCopyCoords"
            :context-ping-here="contextPingHere"
            :context-clear-map="contextClearMap"
            :context-copy-coord-format="contextCopyCoordFormat"
            :is-map-loaded="isMapLoaded"
            :has-offline-map="hasOfflineMap"
            :restore-starter-tiles="restoreStarterTiles"
            :trigger-mbtiles-upload="triggerMbtilesUpload"
            :toggle-offline="toggleOffline"
            :selected-cluster="selectedCluster"
            :close-cluster-panel="closeClusterPanel"
            :select-cluster-item="selectClusterItem"
            :export-region-presets="exportRegionPresets"
            :apply-export-region-preset="applyExportRegionPreset"
            :selected-bbox="selectedBbox"
            :estimated-tiles="estimatedTiles"
            :is-exporting="isExporting"
            :export-tile-limit-exceeded="exportTileLimitExceeded"
            :cancel-export="cancelExport"
            :start-export="startExport"
            :export-id="exportId"
            :cancel-active-export="cancelActiveExport"
            :is-uploading="isUploading"
            :map-ping-summary="mapPingSummary"
            :conversation-options="conversationOptions"
            :send-map-ping="sendMapPing"
            :is-dark-raster-basemap="isDarkRasterBasemap"
            :show-metadata-badge="showMetadataBadge"
            :metadata="metadata"
            :north-indicator-rotate-style="northIndicatorRotateStyle"
            :display-coords="displayCoords"
            :formatted-display-coords="formattedDisplayCoords"
            :on-coordinate-format-change="onCoordinateFormatChange"
            :settings-panel-pos="settingsPanelPos"
            :on-settings-panel-pointer-down="onSettingsPanelPointerDown"
            :on-settings-panel-pointer-move="onSettingsPanelPointerMove"
            :on-settings-panel-pointer-up="onSettingsPanelPointerUp"
            :set-as-default-view="setAsDefaultView"
            :basemap-renderer-modes="basemapRendererModes"
            :basemap-renderer="basemapRenderer"
            :set-tile-server="setTileServer"
            :set-basemap-renderer="setBasemapRenderer"
            :save-tile-server-url="saveTileServerUrl"
            :save-nominatim-api-url="saveNominatimApiUrl"
            :tracked-peers="trackedPeers"
            :peers="peers"
            :toggle-tracking="toggleTracking"
            :current-zoom="currentZoom"
            :current-center="currentCenter"
            :geo-wasm-epoch="geoWasmEpoch"
            :draw-source="drawSource"
            :has-vector-draw-features="hasVectorDrawFeatures"
            :caching-enabled="cachingEnabled"
            :mbtiles-list="mbtilesList"
            :mbtiles-dir="mbtilesDir"
            :announce-listen-enabled="announceListenEnabled"
            :announce-listen-busy="announceListenBusy"
            :on-remote-overlays-changed="onRemoteOverlaysChanged"
            :on-vector-exchange-import="onVectorExchangeImport"
            :on-vector-exchange-import-error="onVectorExchangeImportError"
            :export-vector-geo-json="exportVectorGeoJson"
            :export-vector-kml="exportVectorKml"
            :export-vector-kmz="exportVectorKmz"
            :export-vector-gpx="exportVectorGpx"
            :on-remote-overlay-export="onRemoteOverlayExport"
            :on-remote-overlay-copy-to-drawings="onRemoteOverlayCopyToDrawings"
            :on-remote-overlay-error="onRemoteOverlayError"
            :on-toggle-announce-listen="onToggleAnnounceListen"
            :toggle-caching="toggleCaching"
            :set-active-m-b-tiles="setActiveMBTiles"
            :delete-m-b-tiles="deleteMBTiles"
            :on-save-mbtiles-dir-from-panel="onSaveMbtilesDirFromPanel"
            :clear-cache="clearCache"
            :toggle-export-mode="toggleExportMode"
            :show-tile-connectivity-banner="showTileConnectivityBanner"
            :retry-map-tiles="retryMapTiles"
            :switch-to-offline-from-tile-banner="switchToOfflineFromTileBanner"
            :dismiss-tile-connectivity-banner="dismissTileConnectivityBanner"
            :show-onboarding-tooltip="showOnboardingTooltip"
            :dismiss-onboarding-tooltip="dismissOnboardingTooltip"
            :tooltip-style="tooltipStyle"
            :arrow-path="arrowPath"
            :arrow-style="arrowStyle"
            :arrow-svg-width="arrowSvgWidth"
            :arrow-svg-height="arrowSvgHeight"
        />

        <!-- save drawing modal -->
        <MapSaveDrawingModal
            ref="saveDrawingModal"
            :show="showSaveDrawingModal"
            :name="newDrawingName"
            @update:name="newDrawingName = $event"
            @close="showSaveDrawingModal = false"
            @save="saveDrawing"
        />

        <!-- load drawing modal -->
        <MapLoadDrawingModal
            :show="showLoadDrawingModal"
            :loading="isLoadingDrawings"
            :drawings="savedDrawings"
            @close="showLoadDrawingModal = false"
            @load="loadDrawing"
            @delete="deleteDrawing"
        />

        <!-- mobile note modal -->
        <MapMobileNoteModal
            :show="showNoteModal"
            :text="noteText"
            @update:text="noteText = $event"
            @close="closeNoteEditor"
            @save="saveNote"
            @delete="deleteNote"
        />
    </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, toRefs, markRaw, getCurrentInstance } from "vue";
import { useTranslateUi } from "../../js/localeLoader.js";

import "ol/ol.css";
import "../../js/mapVectorWebFonts.js";
import { apply as applyMapboxStyle } from "ol-mapbox-style";
import { buildLocalPmtilesBaseMapLayer, buildPlanetPmtilesBaseMapLayer } from "../../js/mapPmtilesBasemap.js";
import { buildMaplibreLocalPmtilesBaseMapLayer, buildMaplibrePlanetBaseMapLayer } from "../../js/mapMaplibreBasemap.js";
import { detectWebglSupport, setBasemapRendererSetting, resolveBasemapRenderer } from "../../js/mapRenderCapability.js";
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
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";
import MapViewport from "./MapViewport.vue";
import ToastUtils from "../../js/ToastUtils";
import DialogUtils from "../../js/DialogUtils";
import TileCache from "../../js/TileCache";
import GlobalEmitter from "../../js/GlobalEmitter";
import { publishPatchedConfig } from "../../js/settings/settingsConfigService.js";
import {
    ensureGeoCoordsReady,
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
    KNOWN_DEFAULT_BASEMAP_URLS,
} from "../../js/mapTileProviders.js";
import {
    fetchTileBlobWithRetry,
    fetchJsonWithRetry,
    buildGeocoderSearchUrl,
    buildGeocoderReverseUrl,
    parseGeocoderResponse,
    effectiveGeocoderBase,
    neighborTileCoords,
    expandTileUrl,
    ResolvedTileJSON,
    NOMINATIM_FETCH_TIMEOUT_MS,
    NOMINATIM_FETCH_RETRIES,
    NOMINATIM_FETCH_RETRY_BASE_DELAY_MS,
} from "../../js/mapTileNetwork";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../../js/constants";
import MapToolbar from "./MapToolbar.vue";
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
    purifyMapFeatureDescription,
    splitTextWithLinks,
} from "../../js/mapExchange/metadataUtils.js";
import { styleFromMcxProperties } from "../../js/mapExchange/styleFromProperties.js";
import { computeSegmentMetrics, buildBearingOverlayHtml, buildBearingLiveTooltipHtml } from "../../js/mapGeodesy.js";
import { isLocalMapServiceUrl } from "../../js/mapLocalUrl.js";
import * as lxmfApi from "../../js/api/lxmf.js";
import { useMapPing } from "../../js/map/useMapPing.js";
import { useMapTiles } from "./useMapTiles.js";
import { useMapInteraction } from "./useMapInteraction.js";
import { useMapDrawings } from "./useMapDrawings.js";
import { buildMapPageExpose } from "./mapPageExpose.js";
import { createMapPageState } from "./createMapPageState.js";
import { useMapPageComputeds } from "./useMapPageComputeds.js";
import { installMapPageDomRefSync, registerMapPageWatches } from "./mapPageDomRefs.js";
import { useMapPageExportEstimates } from "./useMapPageExportEstimates.js";
import { buildMapPageComposableOptions } from "./mapPageComposableOptions.js";
import { useMapPageLifecycle } from "./useMapPageLifecycle.js";
import { buildMapPageExposeExtras } from "./mapPageExposeBindings.js";

const DEFAULT_OSM_RASTER = DEFAULT_TILE_SERVER_URL;
const OFFLINE_MB_TILES_URL = apiPath("/map/tiles/{z}/{x}/{y}.png");
const OFFLINE_TRANSPARENT_TILE_PNG =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const MAX_EXPORT_TILES = 200000;

const MAP_FEATURE_HIT_TOLERANCE = 15;

defineOptions({ name: "MapPage" });

const props = defineProps({
    embedded: {
        type: Boolean,
        default: false,
    },
    tabStorageId: {
        type: String,
        default: "",
    },
    tabTitle: {
        type: String,
        default: "",
    },
    isActiveTab: {
        type: Boolean,
        default: true,
    },
});

const emit = defineEmits(["update-title"]);

const t = useTranslateUi();
const instance = getCurrentInstance();

function getRoute() {
    return instance?.proxy?.$route ?? { query: {}, name: undefined, meta: {} };
}

function getRouter() {
    return instance?.proxy?.$router;
}

let exposedSetupState = null;
let onConfigUpdatedExternally = null;

function setExposedSetupState(value) {
    exposedSetupState = value;
}

function setOnConfigUpdatedExternally(handler) {
    onConfigUpdatedExternally = handler;
}

function getOnConfigUpdatedExternally() {
    return onConfigUpdatedExternally;
}

const exposedSetupStateProxy = new Proxy(
    {},
    {
        get(_target, prop) {
            if (exposedSetupState == null) {
                return undefined;
            }
            return exposedSetupState[prop];
        },
    }
);

const sharedPmtilesState = {
    _offlinePmtilesHeader: null,
    _offlineBoundsFitted: false,
};

const fileInput = ref(null);
const mapToolsButton = ref(null);
const mapToolbarComponent = ref(null);
const mapViewportComponent = ref(null);
const mapViewOverlayRoot = ref(null);
const mapDrawingToolbar = ref(null);
const searchContainer = ref(null);
const mapContainer = ref(null);
const mapNoteOverlay = ref(null);
const noteOverlayElement = ref(null);
const drawFeatureInfoElement = ref(null);
const scaleLineMount = ref(null);
const attributionMount = ref(null);
const settingsPanel = ref(null);
const settingsPanelHeader = ref(null);
const tooltipElement = ref(null);
const arrowElement = ref(null);
const saveDrawingModal = ref(null);
const mapSettingsPanelComponent = ref(null);
const mapOnboardingTooltipComponent = ref(null);

const mapPingReturn = useMapPing({
    t: (key) => t(key),
    getLayers: () => layersTagForShare(),
});

const state = createMapPageState();

const {
    map,
    showMapToolbar,
    useTabToolbar,
    offlineEnabled,
    hasOfflineMap,
    metadata,
    isUploading,
    isMapDropTarget,
    isSettingsOpen,
    isMapToolsOpen,
    clusterMarkersEnabled,
    settingsPanelPos,
    settingsPanelDrag,
    currentCenter,
    currentZoom,
    cursorCoords,
    coordinateFormat,
    geoWasmEpoch,
    config,
    peers,
    telemetryList,
    markerSource,
    markerLayer,
    historySource,
    historyLayer,
    selectedMarker,
    selectedCluster,
    isMiniChatOpen,
    queryMarker,
    discoveredMarkers,
    discoveredVisible,
    discoveredLoading,
    discoveredTypeFilter,
    cachingEnabled,
    tileServerUrl,
    basemapRenderer,
    basemapRendererModes,
    searchQuery,
    searchResults,
    isSearching,
    searchGeneration,
    isSearchFocused,
    searchError,
    nominatimApiUrl,
    searchTimeout,
    isExportMode,
    dragBox,
    selectedBbox,
    exportMinZoom,
    exportMaxZoom,
    isExporting,
    exportId,
    exportStatus,
    exportInterval,
    showOnboardingTooltip,
    tooltipStyle,
    arrowStyle,
    arrowPath,
    arrowSvgWidth,
    arrowSvgHeight,
    isMobileScreen,
    isMobileSearchOpen,
    mapViewRotationRad,
    mbtilesList,
    mbtilesDir,
    isMapLoaded,
    tileErrorCount,
    tileProvidersAttempted,
    tileFailoverInProgress,
    showTileConnectivityBanner,
    tileConnectivityBannerTimer,
    remoteOverlayLayers,
    remoteOverlayLoadGeneration,
    draw,
    modify,
    snap,
    drawSource,
    drawLayer,
    drawType,
    isDrawing,
    drawingTools,
    isMeasuring,
    isBearingMode,
    bearingFromGps,
    bearingGpsMapCoord,
    bearingFirstMapCoord,
    bearingPreviewFeature,
    sketch,
    helpTooltipElement,
    helpTooltip,
    measureTooltipElement,
    measureTooltip,
    measurementOverlays,
    savedDrawings,
    editingFeature,
    noteText,
    hoveredFeature,
    hoveredMarker,
    noteOverlay,
    drawFeatureInfoOverlay,
    drawFeatureInfoPayload,
    drawFeatureInfoEditing,
    drawFeatureEditName,
    drawFeatureEditDescription,
    announceListenEnabled,
    announceListenBusy,
    showNoteModal,
    showSaveDrawingModal,
    newDrawingName,
    isLoadingDrawings,
    showLoadDrawingModal,
    styleCache,
    selectedFeature,
    select,
    translate,
    showContextMenu,
    contextMenuPos,
    contextMenuFeature,
    contextMenuCoord,
    exportRegionPresets,
} = toRefs(state);

function getHashPopoutValue() {
    const hash = window.location.hash || "";
    const match = hash.match(/popout=([^&]+)/);
    return match ? decodeURIComponent(match[1]) : null;
}

const {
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
} = useMapPageComputeds({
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
});

const mapBridge = {};
function mapBridgeFn(name) {
    return (...args) => mapBridge[name](...args);
}

const lonToTileMin = mapBridgeFn("lonToTileMin");
const lonToTileMax = mapBridgeFn("lonToTileMax");
const latToTile = mapBridgeFn("latToTile");

const { estimatedTiles, exportTileLimitExceeded } = useMapPageExportEstimates({
    selectedBbox,
    exportMinZoom,
    exportMaxZoom,
    lonToTileMin,
    lonToTileMax,
    latToTile,
    MAX_EXPORT_TILES,
});

const mapComposableOptions = buildMapPageComposableOptions({
    props,
    emit,
    t,
    instance,
    getRoute,
    getRouter,
    mapStateKey,
    discoveredTypes,
    filteredDiscoveredMarkers,
    showMetadataBadge,
    popoutRouteType,
    isDarkRasterBasemap,
    isPopoutMode,
    trackedPeers,
    estimatedTiles,
    displayCoords,
    formattedDisplayCoords,
    northIndicatorRotateStyle,
    contextMenuCoordRows,
    hasVectorDrawFeatures,
    exportTileLimitExceeded,
    conversationOptions,
    fileInput,
    mapToolsButton,
    mapViewOverlayRoot,
    mapDrawingToolbar,
    searchContainer,
    mapContainer,
    noteOverlayElement,
    drawFeatureInfoElement,
    scaleLineMount,
    attributionMount,
    settingsPanel,
    settingsPanelHeader,
    tooltipElement,
    saveDrawingModal,
    arrowElement,
    state,
    mapPingReturn,
    sharedPmtilesState,
    exposedSetupStateProxy,
});

const mapDrawingsApi = useMapDrawings({
    ...mapComposableOptions,
    saveMapState: mapBridgeFn("saveMapState"),
    cleanupMeasureTooltip: mapBridgeFn("cleanupMeasureTooltip"),
    closeNoteEditor: mapBridgeFn("closeNoteEditor"),
    finalizeMeasurementOverlay: mapBridgeFn("finalizeMeasurementOverlay"),
    rebuildMeasurementOverlays: mapBridgeFn("rebuildMeasurementOverlays"),
    startEditingNote: mapBridgeFn("startEditingNote"),
    syncDrawFeatureInfoOverlay: mapBridgeFn("syncDrawFeatureInfoOverlay"),
    uploadMbtilesFile: mapBridgeFn("uploadMbtilesFile"),
    serializeFeatures: mapBridgeFn("serializeFeatures"),
    isMbtilesFile: mapBridgeFn("isMbtilesFile"),
});

const mapInteractionApi = useMapInteraction({
    ...mapComposableOptions,
    buildBaseMapLayer: mapBridgeFn("buildBaseMapLayer"),
    getOnboardingAnchorEl: mapBridgeFn("getOnboardingAnchorEl"),
    loadMBTilesList: mapBridgeFn("loadMBTilesList"),
    saveMapState: mapBridgeFn("saveMapState"),
    setActiveMBTiles: mapBridgeFn("setActiveMBTiles"),
    clearDrawings: mapBridgeFn("clearDrawings"),
    createMeasureTooltip: mapBridgeFn("createMeasureTooltip"),
    stopBearingMode: mapBridgeFn("stopBearingMode"),
    stopDrawing: mapBridgeFn("stopDrawing"),
    updateBearingPointerUi: mapBridgeFn("updateBearingPointerUi"),
    isLocalUrl: mapBridgeFn("isLocalUrl"),
    isDefaultOnlineUrl: mapBridgeFn("isDefaultOnlineUrl"),
    isKnownDefaultBasemapUrl: mapBridgeFn("isKnownDefaultBasemapUrl"),
    checkApiConnection: mapBridgeFn("checkApiConnection"),
    formatLength: mapBridgeFn("formatLength"),
    formatArea: mapBridgeFn("formatArea"),
});

const mapTilesApi = useMapTiles({
    ...mapComposableOptions,
    attachDrawPersistence: mapBridgeFn("attachDrawPersistence"),
    checkOfflineMap: mapBridgeFn("checkOfflineMap"),
    clearMeasurementOverlay: mapBridgeFn("clearMeasurementOverlay"),
    closeContextMenu: mapBridgeFn("closeContextMenu"),
    dismissTileConnectivityBanner: mapBridgeFn("dismissTileConnectivityBanner"),
    finalizeMeasurementOverlay: mapBridgeFn("finalizeMeasurementOverlay"),
    isClickFromDrawFeatureInfo: mapBridgeFn("isClickFromDrawFeatureInfo"),
    isMapInfoFeature: mapBridgeFn("isMapInfoFeature"),
    rebuildMeasurementOverlays: mapBridgeFn("rebuildMeasurementOverlays"),
    setTileServer: mapBridgeFn("setTileServer"),
    switchToOfflineFromTileBanner: mapBridgeFn("switchToOfflineFromTileBanner"),
    syncDrawFeatureInfoOverlay: mapBridgeFn("syncDrawFeatureInfoOverlay"),
    createClusterStyle: mapBridgeFn("createClusterStyle"),
    createMarkerStyle: mapBridgeFn("createMarkerStyle"),
    fetchTelemetryMarkers: mapBridgeFn("fetchTelemetryMarkers"),
    handleBearingClick: mapBridgeFn("handleBearingClick"),
    handleMapClick: mapBridgeFn("handleMapClick"),
    mapDiscoveredNodes: mapBridgeFn("mapDiscoveredNodes"),
    onMarkerClick: mapBridgeFn("onMarkerClick"),
    openCluster: mapBridgeFn("openCluster"),
    updateMarkers: mapBridgeFn("updateMarkers"),
    onContextMenu: mapBridgeFn("onContextMenu"),
    handleGlobalClick: mapBridgeFn("handleGlobalClick"),
    handleMapPointerMove: mapBridgeFn("handleMapPointerMove"),
    getMdiPath: mapBridgeFn("getMdiPath"),
    getDiscoveredIconName: mapBridgeFn("getDiscoveredIconName"),
});

Object.assign(mapBridge, mapDrawingsApi, mapInteractionApi, mapTilesApi);

const { syncMapOnboardingTooltipDomRefs } = installMapPageDomRefSync({
    mapTilesApi,
    mapToolbarComponent,
    mapViewportComponent,
    mapNoteOverlay,
    fileInput,
    mapToolsButton,
    mapViewOverlayRoot,
    mapDrawingToolbar,
    searchContainer,
    mapContainer,
    scaleLineMount,
    attributionMount,
    mapSettingsPanelComponent,
    mapOnboardingTooltipComponent,
    noteOverlayElement,
    drawFeatureInfoElement,
    settingsPanel,
    settingsPanelHeader,
    tooltipElement,
    arrowElement,
    isSettingsOpen,
    showOnboardingTooltip,
});

const {
    startTelemetryReloadInterval,
    onWebsocketReconnected,
    shouldPollTelemetry,
    syncMapNorthIndicatorFromViewRotation,
    flushPendingMapStateSave,
    saveMapState,
    getConfig,
    onCoordinateFormatChange,
    refreshGeoWasmEpoch,
    loadMBTilesList,
    setActiveMBTiles,
    triggerMbtilesUpload,
    restoreStarterTiles,
    deleteMBTiles,
    onSaveMbtilesDirFromPanel,
    bootMap,
    attachMapMoveEndListener,
    applyExportRegionPreset,
    applyMapViewFromRoute,
    layersTagForShare,
    isLocalUrl,
    isDefaultOnlineUrl,
    checkApiConnection,
    isKnownDefaultBasemapUrl,
    getOnboardingAnchorEl,
    buildBaseMapLayer,
    clearTelemetryReloadInterval,
    disposeMapTilesTimers,
    setMapUnmounted,
    setPersistedDrawingsSlot,
    clearPluginMapProviderRegistration,
} = mapTilesApi;

const {
    dismissTileConnectivityBanner,
    retryMapTiles,
    switchToOfflineFromTileBanner,
    checkOfflineMap,
    toggleOffline,
    toggleCaching,
    toggleExportMode,
    cancelExport,
    cancelActiveExport,
    startExport,
    onFileSelected,
    isMbtilesFile,
    uploadMbtilesFile,
    setAsDefaultView,
    clearCache,
    saveTileServerUrl,
    setBasemapRenderer,
    setTileServer,
    saveNominatimApiUrl,
    checkOnboardingTooltip,
    dismissOnboardingTooltip,
    onSearchInput,
    performSearch,
    selectSearchResult,
    clearSearch,
    checkScreenSize,
    clampSettingsPanelIntoView,
    onSettingsPanelPointerDown,
    onSettingsPanelPointerMove,
    onSettingsPanelPointerUp,
    toggleMobileSearch,
    fetchPeers,
    attachDrawPersistence,
    deleteSelectedFeature,
    clearDrawFeatureSelection,
    isClickFromDrawFeatureInfo,
    isEditableDrawFeature,
    isMapInfoFeature,
    startDrawFeatureInfoEdit,
    cancelDrawFeatureInfoEdit,
    saveDrawFeatureInfoEdit,
    contextEditFeatureInfo,
    onToggleAnnounceListen,
    syncDrawFeatureInfoOverlay,
    toggleDraw,
    startEditingNote,
    saveNote,
    closeNoteEditor,
    deleteNote,
    cleanupMeasureTooltip,
    clearMeasurementOverlay,
    finalizeMeasurementOverlay,
    rebuildMeasurementOverlays,
    serializeFeatures,
    onContextMenu,
    closeContextMenu,
    contextSelectFeature,
    contextDeleteFeature,
    onDeleteKey,
    contextAddNote,
    contextCopyCoords,
    contextCopyCoordFormat,
    contextPingHere,
    contextClearMap,
    handleGlobalClick,
    handleMapPointerMove,
    disposeMapInteractionPointers,
} = mapInteractionApi;

const {
    handleMapClick,
    stopDrawing,
    clearDrawings,
    toggleMeasure,
    stopBearingMode,
    toggleBearingMode,
    startBearingFromMyLocation,
    handleBearingClick,
    updateBearingPointerUi,
    formatLength,
    formatArea,
    createMeasureTooltip,
    openLoadDrawingModal,
    saveDrawing,
    loadDrawing,
    onVectorExchangeImport,
    onVectorExchangeImportError,
    onRemoteOverlayError,
    onRemoteOverlaysChanged,
    removeRemoteOverlayLayer,
    onRemoteOverlayExport,
    onRemoteOverlayCopyToDrawings,
    onMapDragOver,
    onMapDragLeave,
    onMapDrop,
    exportVectorGeoJson,
    exportVectorKml,
    exportVectorKmz,
    exportVectorGpx,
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
    createMarkerStyle,
    onMarkerClick,
    onLxmfTelemetry,
    getMdiPath,
    toggleTracking,
    toggleDiscoveredNodes,
    getDiscoveredIconName,
    mapDiscoveredNodes,
    openMapPopout,
    resolveMyLocationWgs84,
} = mapDrawingsApi;

const drawFeatureDescriptionSanitized = computed(() => {
    const p = drawFeatureInfoPayload.value;
    if (!p || !p.description?.trim() || !p.descriptionIsHtml) {
        return "";
    }
    return purifyMapFeatureDescription(p.description);
});

const canEditSelectedDrawFeature = computed(() => {
    return isEditableDrawFeature(selectedFeature.value);
});

registerMapPageWatches({
    isSettingsOpen,
    clampSettingsPanelIntoView,
    selectedMarker,
    isMiniChatOpen,
    markerLayer,
    showSaveDrawingModal,
    saveDrawingModal,
    getRoute,
    props,
    map,
    markerSource,
    applyMapViewFromRoute,
    bootMap,
    clusterMarkersEnabled,
    updateMarkers,
});

useMapPageLifecycle({
    setExposedSetupState,
    getOnConfigUpdatedExternally,
    setOnConfigUpdatedExternally,
    getConfig,
    refreshGeoWasmEpoch,
    mapStateKey,
    currentCenter,
    currentZoom,
    offlineEnabled,
    telemetryList,
    setPersistedDrawingsSlot,
    bootMap,
    checkOfflineMap,
    loadMBTilesList,
    fetchPeers,
    fetchTelemetryMarkers,
    getRoute,
    mapDiscoveredNodes,
    onLxmfTelemetry,
    announceListenEnabled,
    config,
    coordinateFormat,
    applyMapViewFromRoute,
    attachMapMoveEndListener,
    syncMapOnboardingTooltipDomRefs,
    checkOnboardingTooltip,
    checkScreenSize,
    onDeleteKey,
    startTelemetryReloadInterval,
    onWebsocketReconnected,
    flushPendingMapStateSave,
    clearTelemetryReloadInterval,
    shouldPollTelemetry,
    setMapUnmounted,
    map,
    onContextMenu,
    handleGlobalClick,
    disposeMapTilesTimers,
    exportInterval,
    searchTimeout,
    tileConnectivityBannerTimer,
    disposeMapInteractionPointers,
    settingsPanelDrag,
    clearPluginMapProviderRegistration,
    settingsPanel,
    remoteOverlayLayers,
    removeRemoteOverlayLayer,
    syncMapNorthIndicatorFromViewRotation,
});

const { showMapPingModal, pingDestinationHash, mapPingSummary, openPingModalAt, sendMapPing } = mapPingReturn;

defineExpose(
    buildMapPageExpose(
        {
            mapTilesApi,
            mapInteractionApi,
            mapDrawingsApi,
        },
        buildMapPageExposeExtras({
            state,
            getHashPopoutValue,
            discoveredTypes,
            filteredDiscoveredMarkers,
            showMetadataBadge,
            mapStateKey,
            popoutRouteType,
            isDarkRasterBasemap,
            isPopoutMode,
            trackedPeers,
            estimatedTiles,
            displayCoords,
            formattedDisplayCoords,
            northIndicatorRotateStyle,
            contextMenuCoordRows,
            hasVectorDrawFeatures,
            exportTileLimitExceeded,
            conversationOptions,
            drawFeatureDescriptionSanitized,
            canEditSelectedDrawFeature,
        })
    )
);
</script>

<style scoped src="./mapPage.css"></style>
