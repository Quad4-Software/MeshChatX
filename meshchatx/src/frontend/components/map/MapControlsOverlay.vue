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

        <!-- Online sources (clearnet). Collapsed by default when offline. -->
        <details class="space-y-2 group" :open="!offlineEnabled">
            <summary
                class="flex items-center justify-between cursor-pointer list-none text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest select-none"
            >
                <span>{{ $t("map.online_sources") }}</span>
                <MaterialDesignIcon
                    icon-name="chevron-down"
                    class="size-4 transition-transform group-open:rotate-180"
                />
            </summary>
            <div class="space-y-2 pt-1">
                <p class="text-[9px] text-sem-fg-muted leading-snug">
                    {{ $t("map.online_sources_hint") }}
                </p>
                <div class="grid grid-cols-3 gap-1">
                    <button
                        v-for="style in [
                            {
                                id: 'planet-pmtiles',
                                label: 'PMTiles',
                                title: $t('map.tile_source_planet_pmtiles'),
                            },
                            { id: 'osm', label: 'OSM' },
                            { id: 'openfreemap', label: 'OFM' },
                            { id: 'carto-dark', label: 'Dark' },
                            { id: 'carto-voyager', label: 'Voy' },
                            { id: 'carto-light', label: 'Lite' },
                        ]"
                        :key="style.id"
                        :title="style.title || style.label"
                        class="py-1.5 text-[8px] font-bold uppercase rounded-md transition-all border leading-tight"
                        :class="
                            (style.id === 'planet-pmtiles' && tileServerUrl.includes('s3.quad4.io')) ||
                            (style.id === 'openfreemap' && tileServerUrl.includes('tiles.openfreemap.org/styles/')) ||
                            (style.id === 'osm' && tileServerUrl.includes('openstreetmap.org')) ||
                            (style.id === 'carto-dark' && tileServerUrl.includes('basemaps.cartocdn.com/dark_all')) ||
                            (style.id === 'carto-voyager' && tileServerUrl.includes('rastertiles/voyager')) ||
                            (style.id === 'carto-light' && tileServerUrl.includes('basemaps.cartocdn.com/light_all'))
                                ? 'bg-sem-action-primary border-sem-info text-sem-action-primary-text shadow-xs ring-2 ring-sem-info/50'
                                : 'bg-sem-surface border-sem-border text-sem-fg-muted hover:bg-sem-surface-muted'
                        "
                        @click="setTileServer(style.id)"
                    >
                        {{ style.label }}
                    </button>
                </div>

                <div class="space-y-1">
                    <label class="text-[9px] font-bold text-sem-fg-muted uppercase flex items-center">
                        <MaterialDesignIcon icon-name="gpu" class="size-3 mr-1" />
                        {{ $t("map.basemap_renderer") }}
                    </label>
                    <div class="grid grid-cols-4 gap-1">
                        <button
                            v-for="mode in basemapRendererModes"
                            :key="mode"
                            :title="$t(`map.basemap_renderer_${mode}`)"
                            class="py-1.5 text-[8px] font-bold uppercase rounded-md transition-all border leading-tight"
                            :class="
                                basemapRenderer === mode
                                    ? 'bg-sem-action-primary border-sem-info text-sem-action-primary-text shadow-xs ring-2 ring-sem-info/50'
                                    : 'bg-sem-surface border-sem-border text-sem-fg-muted hover:bg-sem-surface-muted'
                            "
                            @click="setBasemapRenderer(mode)"
                        >
                            {{ $t(`map.basemap_renderer_${mode}`) }}
                        </button>
                    </div>
                </div>

                <div class="space-y-1">
                    <label class="text-[9px] font-bold text-sem-fg-muted uppercase flex items-center">
                        <MaterialDesignIcon icon-name="link-variant" class="size-3 mr-1" />
                        Tile Server URL
                    </label>
                    <input
                        v-model="tileServerUrl"
                        type="text"
                        class="w-full bg-sem-surface-muted/80 dark:bg-sem-surface border border-sem-border rounded-lg px-2 py-1.5 text-[10px] text-sem-fg font-mono focus:ring-1 focus:ring-sem-accent transition-all outline-hidden"
                        :placeholder="$t('map.tile_server_url_placeholder')"
                        @blur="saveTileServerUrl"
                    />
                </div>

                <div class="space-y-1">
                    <label class="text-[9px] font-bold text-sem-fg-muted uppercase flex items-center">
                        <MaterialDesignIcon icon-name="magnify" class="size-3 mr-1" />
                        Geocoder API
                    </label>
                    <input
                        v-model="nominatimApiUrl"
                        type="text"
                        class="w-full bg-sem-surface-muted/80 dark:bg-sem-surface border border-sem-border rounded-lg px-2 py-1.5 text-[10px] text-sem-fg font-mono focus:ring-1 focus:ring-sem-accent transition-all outline-hidden"
                        :placeholder="$t('map.nominatim_api_url_placeholder')"
                        @blur="saveNominatimApiUrl"
                    />
                </div>
            </div>
        </details>

        <!-- Live Tracking -->
        <div class="space-y-2">
            <div class="flex items-center justify-between">
                <label class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest">Live Tracking</label>
                <div class="h-px flex-1 bg-sem-surface-muted ml-3"></div>
            </div>
            <div v-if="trackedPeers.length === 0" class="text-[10px] text-sem-fg-muted italic px-2">
                No peers currently being tracked.
            </div>
            <div v-else class="space-y-1">
                <div
                    v-for="peer in trackedPeers"
                    :key="peer.destination_hash"
                    class="flex items-center justify-between p-2 bg-sem-surface-muted/50 rounded-lg group"
                >
                    <div class="flex flex-col min-w-0">
                        <span class="text-[10px] font-bold text-sem-fg truncate">
                            {{ peers[peer.destination_hash]?.display_name || peer.destination_hash.substring(0, 8) }}
                        </span>
                        <span class="text-[8px] text-sem-fg-muted font-mono">
                            {{ peer.destination_hash }}
                        </span>
                    </div>
                    <button
                        class="p-1 text-sem-danger hover:text-sem-danger transition-colors opacity-0 group-hover:opacity-100"
                        title="Stop Tracking"
                        @click="toggleTracking(peer.destination_hash)"
                    >
                        <MaterialDesignIcon icon-name="close-circle" class="size-3" />
                    </button>
                </div>
            </div>
        </div>
    </div>

    <!-- Footer Stats -->
    <div class="p-2.5 bg-sem-surface-muted/50 border-t border-sem-border shrink-0">
        <div class="grid grid-cols-3 gap-2">
            <div class="flex flex-col items-center">
                <span class="text-[8px] font-black text-sem-fg-muted uppercase tracking-tighter mb-0.5">Zoom</span>
                <span class="text-[10px] font-bold text-sem-fg-muted leading-none tabular-nums">{{
                    Number.isFinite(currentZoom) ? currentZoom.toFixed(1) : "--"
                }}</span>
            </div>
            <div class="flex flex-col items-center border-x border-sem-border col-span-2 px-1">
                <span class="text-[8px] font-black text-sem-fg-muted uppercase tracking-tighter mb-0.5">{{
                    $t("map.coordinate_format")
                }}</span>
                <span class="text-[9px] font-bold text-sem-fg-muted leading-tight tabular-nums text-center break-all">{{
                    coordinateFormat === "wgs84"
                        ? displayCoords
                            ? `${displayCoords[1].toFixed(4)}, ${displayCoords[0].toFixed(4)}`
                            : "--"
                        : formattedDisplayCoords
                }}</span>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    setAsDefaultView: {
        required: true,
        validator: (value) => typeof value === "function",
    },
    offlineEnabled: {
        required: true,
        validator: (value) => typeof value === "boolean",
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
        required: true,
        validator: (value) => typeof value === "function",
    },
    setBasemapRenderer: {
        required: true,
        validator: (value) => typeof value === "function",
    },
    saveTileServerUrl: {
        required: true,
        validator: (value) => typeof value === "function",
    },
    saveNominatimApiUrl: {
        required: true,
        validator: (value) => typeof value === "function",
    },
    trackedPeers: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    peers: {
        required: true,
        validator: (value) => value != null && typeof value === "object",
    },
    toggleTracking: {
        required: true,
        validator: (value) => typeof value === "function",
    },
    currentZoom: {
        required: true,
        validator: (value) => value == null || typeof value === "number",
    },
    coordinateFormat: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    displayCoords: {
        validator: (value) =>
            value == null ||
            (Array.isArray(value) && value.length >= 2 && Number.isFinite(value[0]) && Number.isFinite(value[1])),
    },
    formattedDisplayCoords: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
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
