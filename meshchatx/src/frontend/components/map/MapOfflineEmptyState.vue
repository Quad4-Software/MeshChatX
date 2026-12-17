<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- offline mode with no basemap: friendly empty state with actions -->
    <div
        v-if="offlineEnabled && isMapLoaded && !hasOfflineMap"
        class="absolute inset-0 z-15 flex items-center justify-center p-4 pointer-events-none"
    >
        <div
            class="pointer-events-auto max-w-sm w-full bg-sem-surface dark:bg-sem-surface backdrop-blur-sm border border-sem-border rounded-2xl shadow-2xl p-5 text-center space-y-3"
        >
            <MaterialDesignIcon icon-name="map-outline" class="size-10 mx-auto text-sem-fg-muted" />
            <p class="text-sm text-sem-fg leading-snug">
                {{ $t("map.offline_empty_hint") }}
            </p>
            <div class="flex flex-col gap-2 pt-1">
                <button type="button" class="primary-chip w-full justify-center" @click="restoreStarterTiles">
                    {{ $t("map.restore_starter_tiles") }}
                </button>
                <button type="button" class="secondary-chip w-full justify-center" @click="triggerMbtilesUpload">
                    {{ $t("map.upload_offline_map") }}
                </button>
                <button
                    type="button"
                    class="w-full px-3 py-2 rounded-xl text-sm font-medium text-sem-fg-muted hover:text-sem-fg hover:bg-sem-surface-muted transition-colors focus-ring-sem"
                    @click="toggleOffline(false)"
                >
                    {{ $t("map.online_mode") }}
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    offlineEnabled: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    isMapLoaded: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    hasOfflineMap: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    restoreStarterTiles: {
        validator: (value) => typeof value === "function",
    },
    triggerMbtilesUpload: {
        validator: (value) => typeof value === "function",
    },
    toggleOffline: {
        validator: (value) => typeof value === "function",
    },
});
</script>
