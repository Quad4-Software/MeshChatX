<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="isMapToolsOpen"
        class="absolute z-20 bg-sem-surface dark:bg-sem-surface backdrop-blur-xs rounded-xl shadow-2xl border border-sem-border overflow-hidden flex flex-col min-h-0"
        :class="
            isMobileScreen
                ? 'left-0 right-0 bottom-0 w-auto max-h-[70dvh] rounded-b-none pb-[env(safe-area-inset-bottom,0px)]'
                : 'top-14 right-4 w-96 max-h-[min(36rem,calc(100%-4rem))]'
        "
    >
        <div class="p-3 border-b border-sem-border flex items-center justify-between shrink-0">
            <h3 class="font-bold text-sem-fg text-xs uppercase tracking-widest">
                {{ $t("map.side_panel") }}
            </h3>
            <button
                type="button"
                class="p-1 hover:bg-sem-surface-muted hover:bg-sem-surface-muted rounded-lg"
                @click="isMapToolsOpen = false"
            >
                <MaterialDesignIcon icon-name="close" class="size-4" />
            </button>
        </div>
        <MapSidePanel
            class="flex-1 min-h-0"
            :draw-source="drawSource"
            :has-vector-draw-features="hasVectorDrawFeatures"
            :map-ready="Boolean(map)"
            :offline-enabled="offlineEnabled"
            :caching-enabled="cachingEnabled"
            :mbtiles-list="mbtilesList"
            :mbtiles-dir="mbtilesDir"
            :has-offline-map="hasOfflineMap"
            :announce-listen-enabled="announceListenEnabled"
            :announce-listen-busy="announceListenBusy"
            @overlays-changed="onRemoteOverlaysChanged"
            @import-features="onVectorExchangeImport"
            @import-error="onVectorExchangeImportError"
            @export-geojson="exportVectorGeoJson"
            @export-kml="exportVectorKml"
            @export-kmz="exportVectorKmz"
            @export-gpx="exportVectorGpx"
            @export-overlay="onRemoteOverlayExport"
            @copy-overlay-to-drawings="onRemoteOverlayCopyToDrawings"
            @overlay-error="onRemoteOverlayError"
            @toggle-announce-listen="onToggleAnnounceListen"
            @toggle-offline="toggleOffline"
            @toggle-caching="toggleCaching"
            @upload-mbtiles="triggerMbtilesUpload"
            @set-active-mbtiles="setActiveMBTiles"
            @delete-mbtiles="deleteMBTiles"
            @save-mbtiles-dir="onSaveMbtilesDirFromPanel"
            @clear-cache="clearCache"
            @export-region="toggleExportMode"
            @restore-starter="restoreStarterTiles"
        />
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import MapSidePanel from "./internal/MapSidePanel.vue";

const isMapToolsOpen = defineModel("isMapToolsOpen", {
    type: Boolean,
    required: true,
});

defineProps({
    isMobileScreen: {
        type: Boolean,
        required: true,
    },
    map: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    drawSource: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    hasVectorDrawFeatures: {
        type: Boolean,
        required: true,
    },
    offlineEnabled: {
        type: Boolean,
        required: true,
    },
    cachingEnabled: {
        type: Boolean,
        required: true,
    },
    mbtilesList: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    mbtilesDir: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    hasOfflineMap: {
        type: Boolean,
        required: true,
    },
    announceListenEnabled: {
        type: Boolean,
        required: true,
    },
    announceListenBusy: {
        type: Boolean,
        required: true,
    },
    onRemoteOverlaysChanged: {
        type: Function,
        required: true,
    },
    onVectorExchangeImport: {
        type: Function,
        required: true,
    },
    onVectorExchangeImportError: {
        type: Function,
        required: true,
    },
    exportVectorGeoJson: {
        type: Function,
        required: true,
    },
    exportVectorKml: {
        type: Function,
        required: true,
    },
    exportVectorKmz: {
        type: Function,
        required: true,
    },
    exportVectorGpx: {
        type: Function,
        required: true,
    },
    onRemoteOverlayExport: {
        type: Function,
        required: true,
    },
    onRemoteOverlayCopyToDrawings: {
        type: Function,
        required: true,
    },
    onRemoteOverlayError: {
        type: Function,
        required: true,
    },
    onToggleAnnounceListen: {
        type: Function,
        required: true,
    },
    toggleOffline: {
        type: Function,
        required: true,
    },
    toggleCaching: {
        type: Function,
        required: true,
    },
    triggerMbtilesUpload: {
        type: Function,
        required: true,
    },
    setActiveMBTiles: {
        type: Function,
        required: true,
    },
    deleteMBTiles: {
        type: Function,
        required: true,
    },
    onSaveMbtilesDirFromPanel: {
        type: Function,
        required: true,
    },
    clearCache: {
        type: Function,
        required: true,
    },
    toggleExportMode: {
        type: Function,
        required: true,
    },
    restoreStarterTiles: {
        type: Function,
        required: true,
    },
});
</script>
