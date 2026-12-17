<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- map info overlay (north + metadata + coords) -->
    <div
        class="absolute bottom-4 left-4 z-10 flex flex-col gap-2 pointer-events-none max-w-[min(100vw-2rem,22rem)] max-sm:max-w-[60vw] max-sm:left-2 max-sm:gap-1 max-sm:bottom-[calc(0.5rem+env(safe-area-inset-bottom,0px))]"
    >
        <div
            class="flex flex-col items-center justify-end text-sem-fg bg-sem-surface dark:bg-sem-surface border border-sem-border rounded-lg px-2 py-1 shadow-xs pointer-events-auto w-fit"
            :title="$t('map.north_up')"
        >
            <div class="flex flex-col items-center justify-end origin-center" :style="northIndicatorRotateStyle">
                <span class="text-[10px] font-black leading-none">N</span>
                <MaterialDesignIcon icon-name="navigation" class="size-5 text-sem-accent -mb-0.5" />
            </div>
        </div>
        <div
            v-if="showMetadataBadge"
            class="bg-sem-surface dark:bg-sem-surface backdrop-blur-sm border border-sem-border p-2 rounded-lg text-xs text-sem-fg-muted pointer-events-auto shadow-xs"
        >
            <div class="font-semibold text-sem-fg mb-1">
                {{ metadata.name }}
            </div>
            <div
                v-if="metadata.attribution"
                class="max-w-xs overflow-hidden text-ellipsis whitespace-nowrap"
                :title="metadata.attribution"
            >
                {{ metadata.attribution }}
            </div>
        </div>

        <!-- Coordinate readout -->
        <div
            data-testid="map-coord-readout"
            class="bg-sem-surface dark:bg-sem-surface backdrop-blur-sm border border-sem-border p-2 rounded-lg text-xs text-sem-fg-muted pointer-events-auto shadow-xs flex flex-col space-y-0.5 min-w-[11rem] max-sm:min-w-0 max-sm:max-w-[72vw] max-sm:flex-row max-sm:items-center max-sm:gap-1.5 max-sm:space-y-0 max-sm:p-1.5"
        >
            <div class="flex items-center justify-between gap-2 mb-0.5 max-sm:mb-0 max-sm:shrink-0">
                <label class="opacity-50 uppercase tracking-tighter shrink-0 max-sm:hidden" for="map-coord-format">{{
                    $t("map.coordinate_format")
                }}</label>
                <select
                    id="map-coord-format"
                    v-model="coordinateFormat"
                    class="bg-transparent text-sem-fg text-xs font-medium border border-sem-border rounded pl-1.5 pr-5 py-0.5 h-7 max-w-[8.5rem] min-w-[5.5rem] max-sm:min-w-0 max-sm:max-w-[5.25rem] max-sm:h-6 max-sm:text-[10px]"
                    @change="onCoordinateFormatChange"
                >
                    <option value="wgs84">{{ $t("map.coord_format_wgs84") }}</option>
                    <option value="utm">{{ $t("map.coord_format_utm") }}</option>
                    <option value="mgrs">{{ $t("map.coord_format_mgrs") }}</option>
                    <option value="olc">{{ $t("map.coord_format_olc") }}</option>
                </select>
            </div>
            <div v-if="coordinateFormat === 'wgs84'" class="flex flex-col space-y-0.5 max-sm:hidden">
                <div class="flex justify-between space-x-4">
                    <span class="opacity-50 uppercase tracking-tighter">{{ $t("map.coord_lat") }}</span>
                    <span class="text-sem-fg tabular-nums">{{
                        displayCoords ? displayCoords[1].toFixed(6) : "--"
                    }}</span>
                </div>
                <div class="flex justify-between space-x-4">
                    <span class="opacity-50 uppercase tracking-tighter">{{ $t("map.coord_lon") }}</span>
                    <span class="text-sem-fg tabular-nums">{{
                        displayCoords ? displayCoords[0].toFixed(6) : "--"
                    }}</span>
                </div>
            </div>
            <div
                v-if="coordinateFormat === 'wgs84'"
                class="hidden max-sm:block text-sem-fg tabular-nums truncate leading-snug"
            >
                {{ displayCoords ? `${displayCoords[1].toFixed(5)}, ${displayCoords[0].toFixed(5)}` : "--" }}
            </div>
            <div v-else class="text-sem-fg tabular-nums break-all leading-snug max-sm:truncate max-sm:break-normal">
                {{ formattedDisplayCoords }}
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    showMetadataBadge: {
        required: true,
        validator: (value) => typeof value === "boolean",
    },
    metadata: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    northIndicatorRotateStyle: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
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
    onCoordinateFormatChange: {
        required: true,
        validator: (value) => typeof value === "function",
    },
});

const coordinateFormat = defineModel("coordinateFormat", {
    required: true,
    validator: (value) => value == null || typeof value === "string",
});
</script>
