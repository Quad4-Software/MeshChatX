<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div ref="mapViewOverlayRoot" class="relative flex-1 min-h-0 h-full">
        <MapDrawingToolbar
            ref="mapDrawingToolbar"
            :is-mobile="isMobileScreen"
            :tools="drawingTools"
            :draw-type="drawType"
            :measuring="isMeasuring"
            :bearing-mode="isBearingMode"
            :bearing-from-gps="bearingFromGps"
            :export-mode="isExportMode"
            :selected-feature="selectedFeature"
            @toggle-draw="toggleDraw"
            @toggle-measure="toggleMeasure"
            @toggle-bearing="toggleBearingMode"
            @clear="clearDrawings"
            @edit-note="startEditingNote"
            @delete-feature="deleteSelectedFeature"
            @save="showSaveDrawingModal = true"
            @load="openLoadDrawingModal"
            @locate="goToMyLocation"
        />

        <MapBearingInstructions
            v-if="isBearingMode"
            :from-gps-active="bearingFromGps"
            :awaiting-second-tap="bearingFromGps || !!bearingFirstMapCoord"
            @use-my-location="startBearingFromMyLocation"
        />

        <div v-show="isMobileSearchOpen" ref="searchContainer" class="absolute left-14 right-4 top-2 z-30 sm:hidden">
            <MapSearchBar
                v-model="searchQuery"
                :results="searchResults"
                :error="searchError"
                :searching="isSearching"
                :show-results="isSearchFocused"
                :outside-dismiss="isMobileScreen && isMobileSearchOpen"
                :placeholder="offlineEnabled ? $t('map.search_placeholder_offline') : $t('map.search_placeholder')"
                @input="onSearchInput"
                @search="performSearch"
                @clear="clearSearch"
                @focus="isSearchFocused = true"
                @blur="isSearchFocused = false"
                @select="selectSearchResult"
            />
        </div>

        <div
            ref="mapContainer"
            class="absolute inset-0"
            :class="{ 'cursor-crosshair': isExportMode }"
            @dragover.prevent="onMapDragOver"
            @dragleave="onMapDragLeave"
            @drop.prevent="onMapDrop"
        ></div>

        <!-- Drag-and-drop file indicator -->
        <div
            v-if="isMapDropTarget"
            class="absolute inset-0 z-40 flex flex-col items-center justify-center bg-sem-warning/15 backdrop-blur-sm border-4 border-sem-accent border-dashed m-4 rounded-2xl pointer-events-none transition-opacity"
        >
            <MaterialDesignIcon icon-name="map-plus" class="w-16 h-16 text-sem-accent mb-4" />
            <h3 class="text-lg font-bold text-sem-info">{{ $t("map.drop_geo_files") }}</h3>
            <p class="text-sm text-sem-accent mt-1">{{ $t("map.drop_map_files_hint") }}</p>
        </div>

        <!-- note hover tooltip -->
        <div
            v-if="
                hoveredFeature &&
                (hoveredFeature.get('note') ||
                    (hoveredFeature.get('telemetry') && hoveredFeature.get('telemetry').note)) &&
                !editingFeature
            "
            class="absolute pointer-events-none z-50 bg-sem-surface dark:bg-sem-surface backdrop-blur-sm border border-sem-border rounded-lg shadow-xl p-2 text-sm text-sem-fg max-w-xs transform -translate-x-1/2 -translate-y-full mb-4"
            :style="{
                left: map.getPixelFromCoordinate(hoveredFeature.getGeometry().getCoordinates())[0] + 'px',
                top: map.getPixelFromCoordinate(hoveredFeature.getGeometry().getCoordinates())[1] + 'px',
            }"
        >
            <div class="font-bold flex items-center gap-1 mb-1 text-sem-warning">
                <MaterialDesignIcon icon-name="note-text" class="size-4" />
                <span>{{
                    hoveredFeature.get("telemetry") ? hoveredFeature.get("peer")?.display_name || "Peer" : "Note"
                }}</span>
            </div>
            <div class="whitespace-pre-wrap wrap-break-word">
                {{ hoveredFeature.get("note") || hoveredFeature.get("telemetry")?.note }}
            </div>
        </div>

        <MapNoteOverlay
            ref="mapNoteOverlay"
            v-model:note-text="noteText"
            v-model:draw-feature-edit-name="drawFeatureEditName"
            v-model:draw-feature-edit-description="drawFeatureEditDescription"
            :editing-feature="editingFeature"
            :is-mobile-screen="isMobileScreen"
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
        />

        <!-- context menu -->
        <MapContextMenu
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
        />

        <MapLoadingSkeleton :is-map-loaded="isMapLoaded" />

        <MapOfflineEmptyState
            :offline-enabled="offlineEnabled"
            :is-map-loaded="isMapLoaded"
            :has-offline-map="hasOfflineMap"
            :restore-starter-tiles="restoreStarterTiles"
            :trigger-mbtiles-upload="triggerMbtilesUpload"
            :toggle-offline="toggleOffline"
        />

        <MapMarkerPanel
            v-if="selectedMarker"
            :marker="selectedMarker"
            :mini-chat-open="isMiniChatOpen"
            :coordinate-format="coordinateFormat"
            :geo-wasm-epoch="geoWasmEpoch"
            :ref-lon="currentCenter?.[0] || 0"
            :ref-lat="currentCenter?.[1] || 0"
            @close="selectedMarker = null"
            @toggle-tracking="toggleTracking"
            @toggle-mini-chat="isMiniChatOpen = !isMiniChatOpen"
        />

        <MapClusterPanel
            v-if="selectedCluster && !selectedMarker"
            :cluster="selectedCluster"
            @close="closeClusterPanel"
            @select="selectClusterItem"
        />

        <MapExportInstructions
            v-if="isExportMode && !selectedBbox"
            :presets="exportRegionPresets"
            @select-preset="applyExportRegionPreset"
        />

        <MapExportConfigPanel
            v-if="isExportMode && selectedBbox"
            v-model:min-zoom="exportMinZoom"
            v-model:max-zoom="exportMaxZoom"
            :estimated-tiles="estimatedTiles"
            :exporting="isExporting"
            :tile-limit-exceeded="exportTileLimitExceeded"
            @cancel="cancelExport"
            @start="startExport"
        />

        <MapExportProgressPanel
            v-if="exportStatus"
            :status="exportStatus"
            :export-id="exportId"
            @dismiss="exportStatus = null"
            @cancel="cancelActiveExport"
            @show-offline-maps="isSettingsOpen = true"
        />

        <MapLoadingOverlay v-if="isUploading" />

        <div
            v-if="showMapPingModal"
            class="fixed inset-0 z-200 flex items-center justify-center bg-black/40 p-4"
            role="dialog"
            aria-modal="true"
            @click.self="showMapPingModal = false"
        >
            <div class="bg-sem-surface rounded-xl shadow-2xl max-w-md w-full p-4 border border-sem-border text-sem-fg">
                <div class="flex items-center justify-between mb-3">
                    <h3 class="font-bold text-lg">{{ $t("map.ping_modal_title") }}</h3>
                    <button
                        type="button"
                        class="p-1 rounded-lg hover:bg-sem-surface-muted"
                        @click="showMapPingModal = false"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-5" />
                    </button>
                </div>
                <p class="text-xs text-sem-fg-muted mb-2">
                    {{ mapPingSummary }}
                </p>
                <label class="block text-[10px] font-bold text-sem-fg-muted uppercase mb-1">{{
                    $t("map.ping_destination")
                }}</label>
                <select
                    v-model="pingDestinationHash"
                    class="w-full mb-2 bg-sem-surface border border-sem-border rounded-lg px-3 py-2 text-sm text-sem-fg"
                >
                    <option value="">{{ $t("map.ping_pick_conversation") }}</option>
                    <option v-for="p in conversationOptions" :key="p.hash" :value="p.hash">
                        {{ p.label }}
                    </option>
                </select>
                <button
                    type="button"
                    class="w-full py-2 mb-3 text-sm font-bold bg-sem-info hover:bg-sem-action-primary text-sem-action-primary-text rounded-lg"
                    :disabled="!pingDestinationHash"
                    @click="sendMapPing"
                >
                    {{ $t("map.ping_send") }}
                </button>
                <button
                    type="button"
                    class="w-full py-2 text-sm font-semibold bg-sem-surface-muted rounded-lg"
                    @click="showMapPingModal = false"
                >
                    {{ $t("common.cancel") }}
                </button>
            </div>
        </div>

        <!-- bottom-right chrome row: scale line sits left of the attribution chip so they can never overlap. On small screens only the attribution shows, above the zoom pill -->
        <div
            class="absolute bottom-4 right-4 z-10 flex items-end justify-end gap-2 pointer-events-none max-sm:bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] max-sm:right-3"
        >
            <div
                v-show="!isMobileScreen"
                ref="scaleLineMount"
                class="ol-scale-line-host pointer-events-auto min-w-[120px] max-w-[min(55vw,14rem)]"
                :class="{ 'ol-scale-line-host--dark-basemap': isDarkRasterBasemap }"
            ></div>
            <div
                ref="attributionMount"
                class="ol-attribution-mount pointer-events-auto min-w-0 max-sm:max-w-[34vw]"
            ></div>
        </div>

        <!-- map info overlay (north + metadata + coords) -->
        <MapInfoOverlay
            v-model:coordinate-format="coordinateFormat"
            :show-metadata-badge="showMetadataBadge"
            :metadata="metadata"
            :north-indicator-rotate-style="northIndicatorRotateStyle"
            :display-coords="displayCoords"
            :formatted-display-coords="formattedDisplayCoords"
            :on-coordinate-format-change="onCoordinateFormatChange"
        />

        <MapSettingsPanel
            ref="mapSettingsPanelComponent"
            v-model:is-settings-open="isSettingsOpen"
            v-model:cluster-markers-enabled="clusterMarkersEnabled"
            v-model:tile-server-url="tileServerUrl"
            v-model:nominatim-api-url="nominatimApiUrl"
            :settings-panel-pos="settingsPanelPos"
            :is-mobile-screen="isMobileScreen"
            :on-settings-panel-pointer-down="onSettingsPanelPointerDown"
            :on-settings-panel-pointer-move="onSettingsPanelPointerMove"
            :on-settings-panel-pointer-up="onSettingsPanelPointerUp"
            :set-as-default-view="setAsDefaultView"
            :offline-enabled="offlineEnabled"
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
            :coordinate-format="coordinateFormat"
            :display-coords="displayCoords"
            :formatted-display-coords="formattedDisplayCoords"
        />

        <MapToolsPanel
            v-model:is-map-tools-open="isMapToolsOpen"
            :is-mobile-screen="isMobileScreen"
            :map="map"
            :draw-source="drawSource"
            :has-vector-draw-features="hasVectorDrawFeatures"
            :offline-enabled="offlineEnabled"
            :caching-enabled="cachingEnabled"
            :mbtiles-list="mbtilesList"
            :mbtiles-dir="mbtilesDir"
            :has-offline-map="hasOfflineMap"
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
            :toggle-offline="toggleOffline"
            :toggle-caching="toggleCaching"
            :trigger-mbtiles-upload="triggerMbtilesUpload"
            :set-active-m-b-tiles="setActiveMBTiles"
            :delete-m-b-tiles="deleteMBTiles"
            :on-save-mbtiles-dir-from-panel="onSaveMbtilesDirFromPanel"
            :clear-cache="clearCache"
            :toggle-export-mode="toggleExportMode"
            :restore-starter-tiles="restoreStarterTiles"
        />

        <MapTileConnectivityBanner
            v-model:is-settings-open="isSettingsOpen"
            :offline-enabled="offlineEnabled"
            :show-tile-connectivity-banner="showTileConnectivityBanner"
            :has-offline-map="hasOfflineMap"
            :retry-map-tiles="retryMapTiles"
            :switch-to-offline-from-tile-banner="switchToOfflineFromTileBanner"
            :dismiss-tile-connectivity-banner="dismissTileConnectivityBanner"
        />

        <MapOnboardingTooltip
            ref="mapOnboardingTooltipComponent"
            :show-onboarding-tooltip="showOnboardingTooltip"
            :dismiss-onboarding-tooltip="dismissOnboardingTooltip"
            :tooltip-style="tooltipStyle"
            :arrow-path="arrowPath"
            :is-mobile-screen="isMobileScreen"
            :arrow-style="arrowStyle"
            :arrow-svg-width="arrowSvgWidth"
            :arrow-svg-height="arrowSvgHeight"
        />
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { ref } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import MapContextMenu from "./MapContextMenu.vue";
import MapInfoOverlay from "./MapInfoOverlay.vue";
import MapSettingsPanel from "./MapSettingsPanel.vue";
import MapTileConnectivityBanner from "./MapTileConnectivityBanner.vue";
import MapOnboardingTooltip from "./MapOnboardingTooltip.vue";
import MapClusterPanel from "./internal/MapClusterPanel.vue";
import MapMarkerPanel from "./internal/MapMarkerPanel.vue";
import MapDrawingToolbar from "./internal/MapDrawingToolbar.vue";
import MapBearingInstructions from "./internal/MapBearingInstructions.vue";
import MapSearchBar from "./internal/MapSearchBar.vue";
import MapExportInstructions from "./internal/MapExportInstructions.vue";
import MapExportConfigPanel from "./internal/MapExportConfigPanel.vue";
import MapExportProgressPanel from "./internal/MapExportProgressPanel.vue";
import MapLoadingOverlay from "./internal/MapLoadingOverlay.vue";
import MapToolsPanel from "./MapToolsPanel.vue";
import MapLoadingSkeleton from "./MapLoadingSkeleton.vue";
import MapNoteOverlay from "./MapNoteOverlay.vue";
import MapOfflineEmptyState from "./MapOfflineEmptyState.vue";

const searchQuery = defineModel("searchQuery", { default: "" });
const noteText = defineModel("noteText", { default: "" });
const drawFeatureEditName = defineModel("drawFeatureEditName", { default: "" });
const drawFeatureEditDescription = defineModel("drawFeatureEditDescription", { default: "" });
const exportMinZoom = defineModel("exportMinZoom", { default: 0 });
const exportMaxZoom = defineModel("exportMaxZoom", { default: 0 });
const coordinateFormat = defineModel("coordinateFormat", { default: "wgs84" });
const isSettingsOpen = defineModel("isSettingsOpen", { default: false });
const clusterMarkersEnabled = defineModel("clusterMarkersEnabled", { default: false });
const tileServerUrl = defineModel("tileServerUrl", { default: "" });
const nominatimApiUrl = defineModel("nominatimApiUrl", { default: "" });
const isMapToolsOpen = defineModel("isMapToolsOpen", { default: false });
const selectedMarker = defineModel("selectedMarker", { default: null });
const isMiniChatOpen = defineModel("isMiniChatOpen", { default: false });
const exportStatus = defineModel("exportStatus", { default: null });
const showSaveDrawingModal = defineModel("showSaveDrawingModal", { default: false });
const showMapPingModal = defineModel("showMapPingModal", { default: false });
const pingDestinationHash = defineModel("pingDestinationHash", { default: "" });
const isSearchFocused = defineModel("isSearchFocused", { default: false });

defineProps({
    isMobileScreen: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    drawingTools: {
        validator: (value) => value == null || Array.isArray(value),
    },
    drawType: {
        validator: (value) => value == null || typeof value === "string",
    },
    isMeasuring: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    isBearingMode: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    bearingFromGps: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    isExportMode: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    selectedFeature: {
        validator: (value) => value == null || typeof value === "object",
    },
    toggleDraw: {
        validator: (value) => typeof value === "function",
    },
    toggleMeasure: {
        validator: (value) => typeof value === "function",
    },
    toggleBearingMode: {
        validator: (value) => typeof value === "function",
    },
    clearDrawings: {
        validator: (value) => typeof value === "function",
    },
    startEditingNote: {
        validator: (value) => typeof value === "function",
    },
    deleteSelectedFeature: {
        validator: (value) => typeof value === "function",
    },
    openLoadDrawingModal: {
        validator: (value) => typeof value === "function",
    },
    goToMyLocation: {
        validator: (value) => typeof value === "function",
    },
    bearingFirstMapCoord: {
        validator: (value) => value == null || Array.isArray(value),
    },
    startBearingFromMyLocation: {
        validator: (value) => typeof value === "function",
    },
    isMobileSearchOpen: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    searchResults: {
        validator: (value) => value == null || Array.isArray(value),
    },
    searchError: {
        validator: (value) => value == null || typeof value === "string",
    },
    isSearching: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    offlineEnabled: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    onSearchInput: {
        validator: (value) => typeof value === "function",
    },
    performSearch: {
        validator: (value) => typeof value === "function",
    },
    clearSearch: {
        validator: (value) => typeof value === "function",
    },
    selectSearchResult: {
        validator: (value) => typeof value === "function",
    },
    onMapDragOver: {
        validator: (value) => typeof value === "function",
    },
    onMapDragLeave: {
        validator: (value) => typeof value === "function",
    },
    onMapDrop: {
        validator: (value) => typeof value === "function",
    },
    isMapDropTarget: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    hoveredFeature: {
        validator: (value) => value == null || typeof value === "object",
    },
    editingFeature: {
        validator: (value) => value == null || typeof value === "object",
    },
    map: {
        validator: (value) => value == null || typeof value === "object",
    },
    closeNoteEditor: {
        validator: (value) => typeof value === "function",
    },
    deleteNote: {
        validator: (value) => typeof value === "function",
    },
    saveNote: {
        validator: (value) => typeof value === "function",
    },
    drawFeatureInfoPayload: {
        validator: (value) => value == null || typeof value === "object",
    },
    drawFeatureInfoEditing: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    canEditSelectedDrawFeature: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    drawFeatureDescriptionSanitized: {
        validator: (value) => value == null || typeof value === "string",
    },
    splitTextWithLinks: {
        validator: (value) => typeof value === "function",
    },
    clearDrawFeatureSelection: {
        validator: (value) => typeof value === "function",
    },
    startDrawFeatureInfoEdit: {
        validator: (value) => typeof value === "function",
    },
    cancelDrawFeatureInfoEdit: {
        validator: (value) => typeof value === "function",
    },
    saveDrawFeatureInfoEdit: {
        validator: (value) => typeof value === "function",
    },
    showContextMenu: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    contextMenuPos: {
        validator: (value) => value == null || typeof value === "object",
    },
    contextMenuFeature: {
        validator: (value) => value == null || typeof value === "object",
    },
    contextMenuCoordRows: {
        validator: (value) => value == null || Array.isArray(value),
    },
    closeContextMenu: {
        validator: (value) => typeof value === "function",
    },
    isEditableDrawFeature: {
        validator: (value) => typeof value === "function",
    },
    contextSelectFeature: {
        validator: (value) => typeof value === "function",
    },
    contextEditFeatureInfo: {
        validator: (value) => typeof value === "function",
    },
    contextAddNote: {
        validator: (value) => typeof value === "function",
    },
    contextDeleteFeature: {
        validator: (value) => typeof value === "function",
    },
    contextCopyCoords: {
        validator: (value) => typeof value === "function",
    },
    contextPingHere: {
        validator: (value) => typeof value === "function",
    },
    contextClearMap: {
        validator: (value) => typeof value === "function",
    },
    contextCopyCoordFormat: {
        validator: (value) => typeof value === "function",
    },
    isMapLoaded: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    hasOfflineMap: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    restoreStarterTiles: {
        validator: (value) => typeof value === "function",
    },
    triggerMbtilesUpload: {
        validator: (value) => typeof value === "function",
    },
    toggleOffline: {
        validator: (value) => typeof value === "function",
    },
    selectedCluster: {
        validator: (value) => value == null || typeof value === "object",
    },
    closeClusterPanel: {
        validator: (value) => typeof value === "function",
    },
    selectClusterItem: {
        validator: (value) => typeof value === "function",
    },
    exportRegionPresets: {
        validator: (value) => value == null || Array.isArray(value),
    },
    applyExportRegionPreset: {
        validator: (value) => typeof value === "function",
    },
    selectedBbox: {
        validator: (value) => value == null || Array.isArray(value),
    },
    estimatedTiles: {
        validator: (value) => value == null || typeof value === "number",
    },
    isExporting: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    exportTileLimitExceeded: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    cancelExport: {
        validator: (value) => typeof value === "function",
    },
    startExport: {
        validator: (value) => typeof value === "function",
    },
    exportId: {
        validator: (value) => value == null || typeof value === "string",
    },
    cancelActiveExport: {
        validator: (value) => typeof value === "function",
    },
    isUploading: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    mapPingSummary: {
        validator: (value) => value == null || typeof value === "string",
    },
    conversationOptions: {
        validator: (value) => value == null || Array.isArray(value),
    },
    sendMapPing: {
        validator: (value) => typeof value === "function",
    },
    isDarkRasterBasemap: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    showMetadataBadge: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    metadata: {
        validator: (value) => value == null || typeof value === "object",
    },
    northIndicatorRotateStyle: {
        validator: (value) => value == null || typeof value === "object",
    },
    displayCoords: {
        validator: (value) => value == null || Array.isArray(value),
    },
    formattedDisplayCoords: {
        validator: (value) => value == null || typeof value === "string",
    },
    onCoordinateFormatChange: {
        validator: (value) => typeof value === "function",
    },
    settingsPanelPos: {
        validator: (value) => value == null || typeof value === "object",
    },
    onSettingsPanelPointerDown: {
        validator: (value) => typeof value === "function",
    },
    onSettingsPanelPointerMove: {
        validator: (value) => typeof value === "function",
    },
    onSettingsPanelPointerUp: {
        validator: (value) => typeof value === "function",
    },
    setAsDefaultView: {
        validator: (value) => typeof value === "function",
    },
    basemapRendererModes: {
        validator: (value) => value == null || typeof value === "object",
    },
    basemapRenderer: {
        validator: (value) => value == null || typeof value === "string",
    },
    setTileServer: {
        validator: (value) => typeof value === "function",
    },
    setBasemapRenderer: {
        validator: (value) => typeof value === "function",
    },
    saveTileServerUrl: {
        validator: (value) => typeof value === "function",
    },
    saveNominatimApiUrl: {
        validator: (value) => typeof value === "function",
    },
    trackedPeers: {
        validator: (value) => value == null || Array.isArray(value),
    },
    peers: {
        validator: (value) => value == null || typeof value === "object",
    },
    toggleTracking: {
        validator: (value) => typeof value === "function",
    },
    currentZoom: {
        validator: (value) => value == null || typeof value === "number",
    },
    currentCenter: {
        validator: (value) => value == null || Array.isArray(value),
    },
    geoWasmEpoch: {
        validator: (value) => value == null || typeof value === "number",
    },
    drawSource: {
        validator: (value) => value == null || typeof value === "object",
    },
    hasVectorDrawFeatures: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    cachingEnabled: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    mbtilesList: {
        validator: (value) => value == null || Array.isArray(value),
    },
    mbtilesDir: {
        validator: (value) => value == null || typeof value === "string",
    },
    announceListenEnabled: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    announceListenBusy: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    onRemoteOverlaysChanged: {
        validator: (value) => typeof value === "function",
    },
    onVectorExchangeImport: {
        validator: (value) => typeof value === "function",
    },
    onVectorExchangeImportError: {
        validator: (value) => typeof value === "function",
    },
    exportVectorGeoJson: {
        validator: (value) => typeof value === "function",
    },
    exportVectorKml: {
        validator: (value) => typeof value === "function",
    },
    exportVectorKmz: {
        validator: (value) => typeof value === "function",
    },
    exportVectorGpx: {
        validator: (value) => typeof value === "function",
    },
    onRemoteOverlayExport: {
        validator: (value) => typeof value === "function",
    },
    onRemoteOverlayCopyToDrawings: {
        validator: (value) => typeof value === "function",
    },
    onRemoteOverlayError: {
        validator: (value) => typeof value === "function",
    },
    onToggleAnnounceListen: {
        validator: (value) => typeof value === "function",
    },
    toggleCaching: {
        validator: (value) => typeof value === "function",
    },
    setActiveMBTiles: {
        validator: (value) => typeof value === "function",
    },
    deleteMBTiles: {
        validator: (value) => typeof value === "function",
    },
    onSaveMbtilesDirFromPanel: {
        validator: (value) => typeof value === "function",
    },
    clearCache: {
        validator: (value) => typeof value === "function",
    },
    toggleExportMode: {
        validator: (value) => typeof value === "function",
    },
    showTileConnectivityBanner: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    retryMapTiles: {
        validator: (value) => typeof value === "function",
    },
    switchToOfflineFromTileBanner: {
        validator: (value) => typeof value === "function",
    },
    dismissTileConnectivityBanner: {
        validator: (value) => typeof value === "function",
    },
    showOnboardingTooltip: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    dismissOnboardingTooltip: {
        validator: (value) => typeof value === "function",
    },
    tooltipStyle: {
        validator: (value) => value == null || typeof value === "object",
    },
    arrowPath: {
        validator: (value) => value == null || typeof value === "string",
    },
    arrowStyle: {
        validator: (value) => value == null || typeof value === "object",
    },
    arrowSvgWidth: {
        validator: (value) => value == null || typeof value === "number",
    },
    arrowSvgHeight: {
        validator: (value) => value == null || typeof value === "number",
    },
});

const mapViewOverlayRoot = ref(null);
const mapDrawingToolbar = ref(null);
const searchContainer = ref(null);
const mapContainer = ref(null);
const mapNoteOverlay = ref(null);
const scaleLineMount = ref(null);
const attributionMount = ref(null);
const mapSettingsPanelComponent = ref(null);
const mapOnboardingTooltipComponent = ref(null);

defineExpose({
    mapViewOverlayRoot,
    mapDrawingToolbar,
    searchContainer,
    mapContainer,
    mapNoteOverlay,
    scaleLineMount,
    attributionMount,
    mapSettingsPanelComponent,
    mapOnboardingTooltipComponent,
});
</script>
