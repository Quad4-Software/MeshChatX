// SPDX-License-Identifier: 0BSD

import { reactive } from "vue";
import { getBasemapRendererSetting, MAP_BASEMAP_MODES } from "../../js/mapRenderCapability.js";
import { PLANET_PM_TILES_URL } from "../../js/mapTileProviders.js";
import { DEFAULT_GEOCODER_BASE_URL } from "../../js/mapTileNetwork";
import { WORLD_MBTILES_BBOX } from "./mapPageConstants.js";

export function createMapPageState() {
    return reactive({
        map: null,
        showMapToolbar: true,
        useTabToolbar: false,
        offlineEnabled: true,
        hasOfflineMap: false,
        metadata: null,
        isUploading: false,
        isMapDropTarget: false,
        isSettingsOpen: false,
        isMapToolsOpen: false,
        clusterMarkersEnabled: true,
        settingsPanelPos: null,
        settingsPanelDrag: null,
        currentCenter: [0, 0],
        currentZoom: 2,
        cursorCoords: null,
        coordinateFormat: "wgs84",
        geoWasmEpoch: 0,
        config: null,
        peers: {},

        // telemetry
        telemetryList: [],
        markerSource: null,
        markerLayer: null,
        historySource: null,
        historyLayer: null,
        selectedMarker: null,
        selectedCluster: null,
        isMiniChatOpen: false,
        queryMarker: null,
        discoveredMarkers: [],
        discoveredVisible: false,
        discoveredLoading: false,
        discoveredTypeFilter: "",

        // caching
        cachingEnabled: true,

        // tile server
        tileServerUrl: PLANET_PM_TILES_URL,
        basemapRenderer: getBasemapRendererSetting(),
        basemapRendererModes: MAP_BASEMAP_MODES,

        // search
        searchQuery: "",
        searchResults: [],
        isSearching: false,
        searchGeneration: 0,
        isSearchFocused: false,
        searchError: null,
        nominatimApiUrl: DEFAULT_GEOCODER_BASE_URL,
        searchTimeout: null,

        // export mode
        isExportMode: false,
        dragBox: null,
        selectedBbox: null,
        exportMinZoom: 0,
        exportMaxZoom: 10,
        isExporting: false,
        exportId: null,
        exportStatus: null,
        exportInterval: null,

        // onboarding
        showOnboardingTooltip: false,
        tooltipStyle: {},
        arrowStyle: {},
        arrowPath: null,
        arrowSvgWidth: 200,
        arrowSvgHeight: 200,
        isMobileScreen: false,
        isMobileSearchOpen: false,
        mapViewRotationRad: 0,

        // MBTiles management
        mbtilesList: [],
        mbtilesDir: "",
        isMapLoaded: false,
        tileErrorCount: 0,
        tileProvidersAttempted: [],
        tileFailoverInProgress: false,
        showTileConnectivityBanner: false,
        tileConnectivityBannerTimer: null,

        // remote overlay layers (id -> { source, layer })
        remoteOverlayLayers: {},
        remoteOverlayLoadGeneration: 0,

        // drawing tools
        draw: null,
        modify: null,
        snap: null,
        drawSource: null,
        drawLayer: null,
        drawType: null, // 'Point', 'LineString', 'Polygon', 'Circle' or null
        isDrawing: false,
        drawingTools: [
            { type: "Select", icon: "cursor-default" },
            { type: "Point", icon: "map-marker-plus" },
            { type: "LineString", icon: "vector-line" },
            { type: "Polygon", icon: "vector-polygon" },
            { type: "Circle", icon: "circle-outline" },
        ],

        // measurement
        isMeasuring: false,
        isBearingMode: false,
        bearingFromGps: false,
        bearingGpsMapCoord: null,
        bearingFirstMapCoord: null,
        bearingPreviewFeature: null,
        sketch: null,
        helpTooltipElement: null,
        helpTooltip: null,
        measureTooltipElement: null,
        measureTooltip: null,
        measurementOverlays: [],

        // drawing storage
        savedDrawings: [],

        // note editing
        editingFeature: null,
        noteText: "",
        hoveredFeature: null,
        hoveredMarker: null,
        noteOverlay: null,
        drawFeatureInfoOverlay: null,
        drawFeatureInfoPayload: null,
        drawFeatureInfoEditing: false,
        drawFeatureEditName: "",
        drawFeatureEditDescription: "",
        announceListenEnabled: false,
        announceListenBusy: false,
        showNoteModal: false,
        showSaveDrawingModal: false,
        newDrawingName: "",
        isLoadingDrawings: false,
        showLoadDrawingModal: false,
        styleCache: {},
        selectedFeature: null,
        select: null,
        translate: null,
        // context menu
        showContextMenu: false,
        contextMenuPos: { x: 0, y: 0 },
        contextMenuFeature: null,
        contextMenuCoord: null,

        exportRegionPresets: [
            { id: "world", bbox: WORLD_MBTILES_BBOX.slice(), minZoom: 0, maxZoom: 4 },
            { id: "europe", bbox: [-12, 35, 40, 72], minZoom: 0, maxZoom: 10 },
            { id: "north_america", bbox: [-170, 15, -50, 72], minZoom: 0, maxZoom: 10 },
            { id: "south_america", bbox: [-82, -56, -34, 14], minZoom: 0, maxZoom: 10 },
            { id: "africa", bbox: [-20, -36, 52, 38], minZoom: 0, maxZoom: 10 },
            { id: "asia", bbox: [25, -12, 145, 55], minZoom: 0, maxZoom: 10 },
            { id: "oceania", bbox: [110, -48, 179, 0], minZoom: 0, maxZoom: 10 },
        ],
    });
}
