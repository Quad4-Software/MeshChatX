<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Online sources (clearnet). Collapsed by default when offline. -->
    <details class="space-y-2 group" :open="!offlineEnabled">
        <summary
            class="flex items-center justify-between cursor-pointer list-none text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest select-none"
        >
            <span>{{ $t("map.online_sources") }}</span>
            <MaterialDesignIcon icon-name="chevron-down" class="size-4 transition-transform group-open:rotate-180" />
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
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    offlineEnabled: {
        type: Boolean,
        required: true,
    },
    basemapRendererModes: {
        type: Array,
        required: true,
    },
    basemapRenderer: {
        type: String,
        required: true,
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
});

const tileServerUrl = defineModel("tileServerUrl", { type: String, required: true });
const nominatimApiUrl = defineModel("nominatimApiUrl", { type: String, required: true });
</script>
