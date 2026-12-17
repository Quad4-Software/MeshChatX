<!-- SPDX-License-Identifier: 0BSD -->

<template>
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
                <span class="text-sem-fg tabular-nums">{{ displayCoords ? displayCoords[1].toFixed(6) : "--" }}</span>
            </div>
            <div class="flex justify-between space-x-4">
                <span class="opacity-50 uppercase tracking-tighter">{{ $t("map.coord_lon") }}</span>
                <span class="text-sem-fg tabular-nums">{{ displayCoords ? displayCoords[0].toFixed(6) : "--" }}</span>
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
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

const coordinateFormat = defineModel({
    type: String,
    required: true,
});

defineProps({
    displayCoords: {
        validator: (value) =>
            value == null ||
            (Array.isArray(value) && value.length >= 2 && Number.isFinite(value[0]) && Number.isFinite(value[1])),
    },
    formattedDisplayCoords: {
        type: String,
        required: true,
    },
    onCoordinateFormatChange: {
        type: Function,
        required: true,
    },
});
</script>
