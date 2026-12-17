<!-- SPDX-License-Identifier: 0BSD -->

<template>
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

defineProps({
    currentZoom: {
        type: Number,
        required: true,
    },
    coordinateFormat: {
        type: String,
        required: true,
    },
    displayCoords: {
        validator: (value) =>
            value == null ||
            (Array.isArray(value) && value.length >= 2 && Number.isFinite(value[0]) && Number.isFinite(value[1])),
    },
    formattedDisplayCoords: {
        type: String,
        required: true,
    },
});
</script>
