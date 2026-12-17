<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Drag-and-drop file indicator -->
    <div
        v-if="isMapDropTarget"
        class="absolute inset-0 z-40 flex flex-col items-center justify-center bg-sem-warning/15 backdrop-blur-sm border-4 border-sem-accent border-dashed m-4 rounded-2xl pointer-events-none transition-opacity"
    >
        <MaterialDesignIcon icon-name="map-plus" class="w-16 h-16 text-sem-accent mb-4" />
        <h3 class="text-lg font-bold text-sem-info">{{ $t("map.drop_geo_files") }}</h3>
        <p class="text-sm text-sem-accent mt-1">{{ $t("map.drop_map_files_hint") }}</p>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    isMapDropTarget: {
        type: Boolean,
        required: true,
    },
});
</script>
