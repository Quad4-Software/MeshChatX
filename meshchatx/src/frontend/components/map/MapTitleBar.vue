<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Title only for standalone / pop-out (embedded tabs already name the map) -->
    <div
        v-if="!embedded"
        class="flex items-center gap-2 px-3 py-2 sm:px-4 border-b border-sem-border bg-sem-surface dark:bg-sem-surface backdrop-blur-sm z-10 relative"
    >
        <MaterialDesignIcon icon-name="map" class="size-6 text-sem-info shrink-0" />
        <h1 class="text-lg sm:text-xl font-black text-sem-fg truncate">
            {{ tabTitle || $t("map.title") }}
        </h1>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    embedded: {
        type: Boolean,
        required: true,
    },
    tabTitle: {
        validator: (value) => value == null || typeof value === "string",
    },
});
</script>
