<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="!offlineEnabled && showTileConnectivityBanner"
        class="absolute top-14 left-1/2 -translate-x-1/2 z-30 w-full max-w-md px-4 animate-in fade-in slide-in-from-top-4 duration-500"
    >
        <div
            class="rounded-xl shadow-2xl p-4 flex items-start gap-3 border border-zinc-700/80 bg-sem-surface text-sem-fg border-sem-border dark:bg-sem-surface"
        >
            <MaterialDesignIcon icon-name="wifi-off" class="size-6 shrink-0 mt-0.5 text-sem-warning" />
            <div class="flex-1 min-w-0 space-y-2">
                <p class="text-sm font-semibold leading-snug text-white">
                    {{ $t("map.tile_connectivity_title") }}
                </p>
                <p class="text-xs leading-relaxed text-sem-fg-secondary">
                    {{ $t("map.tile_connectivity_body") }}
                </p>
                <div class="flex flex-wrap gap-2 pt-1">
                    <button
                        type="button"
                        class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sem-action-primary hover:bg-sem-info text-sem-action-primary-text transition-colors"
                        @click="retryMapTiles"
                    >
                        {{ $t("map.tile_connectivity_retry") }}
                    </button>
                    <button
                        v-if="hasOfflineMap"
                        type="button"
                        class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sem-surface-muted hover:bg-zinc-600 text-white transition-colors"
                        @click="switchToOfflineFromTileBanner"
                    >
                        {{ $t("map.tile_connectivity_use_offline") }}
                    </button>
                    <button
                        type="button"
                        class="px-3 py-1.5 rounded-lg text-xs font-semibold text-sem-fg-secondary hover:bg-sem-surface transition-colors"
                        @click="dismissTileConnectivityBanner"
                    >
                        {{ $t("map.tile_connectivity_dismiss") }}
                    </button>
                    <button
                        type="button"
                        class="px-3 py-1.5 rounded-lg text-xs font-semibold text-sem-fg-muted hover:text-sem-fg transition-colors"
                        @click="
                            dismissTileConnectivityBanner();
                            isSettingsOpen = true;
                        "
                    >
                        {{ $t("map.settings") }}
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const isSettingsOpen = defineModel("isSettingsOpen");

defineProps({
    offlineEnabled: {
        type: Boolean,
        required: true,
    },
    showTileConnectivityBanner: {
        type: Boolean,
        required: true,
    },
    hasOfflineMap: {
        type: Boolean,
        required: true,
    },
    retryMapTiles: {
        type: Function,
        required: true,
    },
    switchToOfflineFromTileBanner: {
        type: Function,
        required: true,
    },
    dismissTileConnectivityBanner: {
        type: Function,
        required: true,
    },
});
</script>
