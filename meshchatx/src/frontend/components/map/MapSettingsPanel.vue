<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- controls overlay -->
    <div
        v-if="isSettingsOpen"
        ref="settingsPanel"
        class="absolute z-20 bg-sem-surface backdrop-blur-xs rounded-xl shadow-2xl border border-sem-border overflow-hidden flex flex-col min-h-0 animate-in fade-in zoom-in-95 duration-200"
        :class="
            settingsPanelPos
                ? 'w-96 max-w-[min(100vw-2rem,28rem)] max-h-full'
                : isMobileScreen
                  ? 'left-0 right-0 bottom-0 w-auto max-w-none max-h-[70dvh] rounded-b-none pb-[env(safe-area-inset-bottom,0px)]'
                  : 'top-14 right-4 w-96 max-w-[min(100vw-2rem,28rem)] max-h-full'
        "
        :style="settingsPanelPos ? { left: `${settingsPanelPos.left}px`, top: `${settingsPanelPos.top}px` } : undefined"
    >
        <div
            ref="settingsPanelHeader"
            class="p-3 border-b border-sem-border flex items-center justify-between shrink-0 bg-sem-surface-muted/80 dark:bg-sem-surface/80 touch-none select-none cursor-grab active:cursor-grabbing"
            @pointerdown="onSettingsPanelPointerDown"
            @pointermove="onSettingsPanelPointerMove"
            @pointerup="onSettingsPanelPointerUp"
            @pointercancel="onSettingsPanelPointerUp"
        >
            <div class="flex items-center space-x-2">
                <MaterialDesignIcon
                    icon-name="cog"
                    class="size-4 shrink-0 text-sem-fg-muted dark:text-sem-fg-secondary"
                />
                <h3 class="font-bold text-sem-fg text-xs uppercase tracking-widest">
                    {{ $t("app.settings") }}
                </h3>
            </div>
            <button
                type="button"
                class="inline-flex items-center justify-center p-1 hover:bg-sem-surface-muted rounded-lg transition-colors text-sem-fg-muted dark:text-sem-fg-secondary cursor-pointer"
                @pointerdown.stop
                @click="isSettingsOpen = false"
            >
                <MaterialDesignIcon icon-name="close" class="size-4" />
            </button>
        </div>

        <MapControlsOverlay
            v-model:cluster-markers-enabled="clusterMarkersEnabled"
            v-model:tile-server-url="tileServerUrl"
            v-model:nominatim-api-url="nominatimApiUrl"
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
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { ref } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import MapControlsOverlay from "./MapControlsOverlay.vue";

const isSettingsOpen = defineModel("isSettingsOpen", { default: false });

const clusterMarkersEnabled = defineModel("clusterMarkersEnabled", { default: true });
const tileServerUrl = defineModel("tileServerUrl", { default: "" });
const nominatimApiUrl = defineModel("nominatimApiUrl", { default: "" });

defineProps({
    settingsPanelPos: {
        validator: (value) => value == null || typeof value === "object",
    },
    isMobileScreen: {
        validator: (value) => value == null || typeof value === "boolean",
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
    offlineEnabled: {
        validator: (value) => value == null || typeof value === "boolean",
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
    coordinateFormat: {
        validator: (value) => value == null || typeof value === "string",
    },
    displayCoords: {
        validator: (value) => value == null || Array.isArray(value),
    },
    formattedDisplayCoords: {
        validator: (value) => value == null || typeof value === "string",
    },
});

const settingsPanel = ref(null);
const settingsPanelHeader = ref(null);

defineExpose({
    settingsPanel,
    settingsPanelHeader,
});
</script>
