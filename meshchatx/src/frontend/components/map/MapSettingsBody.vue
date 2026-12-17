<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="p-3 space-y-4 overflow-y-auto scrollbar-thin flex-1">
        <div class="grid grid-cols-2 gap-2">
            <button
                class="flex items-center justify-center space-x-1.5 px-2 py-2 bg-sem-info hover:bg-sem-action-primary text-sem-action-primary-text rounded-lg transition-all text-[10px] font-bold uppercase tracking-tight shadow-xs active:scale-95"
                @click="setAsDefaultView"
            >
                <MaterialDesignIcon icon-name="pin" class="size-3" />
                <span>{{ $t("map.set_as_default") }}</span>
            </button>
            <label
                class="flex items-center justify-center space-x-1.5 px-2 py-2 bg-sem-surface-muted hover:bg-sem-surface-muted hover:bg-sem-surface-muted text-sem-fg-muted rounded-lg transition-all text-[10px] font-bold uppercase tracking-tight"
            >
                <input v-model="clusterMarkersEnabled" type="checkbox" class="rounded-sm" />
                <span>{{ $t("map.cluster_markers") }}</span>
            </label>
        </div>

        <MapOnlineSources
            v-model:tile-server-url="tileServerUrl"
            v-model:nominatim-api-url="nominatimApiUrl"
            :offline-enabled="offlineEnabled"
            :basemap-renderer-modes="basemapRendererModes"
            :basemap-renderer="basemapRenderer"
            :set-tile-server="setTileServer"
            :set-basemap-renderer="setBasemapRenderer"
            :save-tile-server-url="saveTileServerUrl"
            :save-nominatim-api-url="saveNominatimApiUrl"
        />

        <MapLiveTracking :tracked-peers="trackedPeers" :peers="peers" :toggle-tracking="toggleTracking" />
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import MapOnlineSources from "./MapOnlineSources.vue";
import MapLiveTracking from "./MapLiveTracking.vue";

defineProps({
    setAsDefaultView: {
        type: Function,
        required: true,
    },
    offlineEnabled: {
        type: Boolean,
        required: true,
    },
    basemapRendererModes: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    basemapRenderer: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    setTileServer: {
        type: Function,
        required: true,
    },
    setBasemapRenderer: {
        type: Function,
        required: true,
    },
    saveTileServerUrl: {
        type: Function,
        required: true,
    },
    saveNominatimApiUrl: {
        type: Function,
        required: true,
    },
    trackedPeers: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    peers: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    toggleTracking: {
        type: Function,
        required: true,
    },
});

const clusterMarkersEnabled = defineModel("clusterMarkersEnabled", {
    validator: (value) => value == null || typeof value === "boolean",
});

const tileServerUrl = defineModel("tileServerUrl", {
    validator: (value) => value == null || typeof value === "string",
});

const nominatimApiUrl = defineModel("nominatimApiUrl", {
    validator: (value) => value == null || typeof value === "string",
});
</script>
