<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- note hover tooltip -->
    <div
        v-if="
            hoveredFeature &&
            (hoveredFeature.get('note') || (hoveredFeature.get('telemetry') && hoveredFeature.get('telemetry').note)) &&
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
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    hoveredFeature: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    editingFeature: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    map: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
});
</script>
