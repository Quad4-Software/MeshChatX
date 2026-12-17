<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <Teleport :disabled="!useTabToolbar" to="#map-browser-toolbar-host">
        <div
            :class="
                useTabToolbar
                    ? 'flex flex-wrap items-center gap-1 min-w-0'
                    : 'flex flex-wrap items-center gap-1 px-2 py-1 sm:px-4 border-b border-sem-border bg-sem-surface z-10 relative min-w-0'
            "
        >
            <div class="hidden sm:flex flex-1 min-w-0 max-w-md">
                <MapSearchBar
                    v-model="searchQuery"
                    class="w-full min-w-0"
                    compact
                    :results="searchResults"
                    :error="searchError"
                    :searching="isSearching"
                    :show-results="isSearchFocused"
                    :outside-dismiss="!isMobileScreen"
                    :placeholder="offlineEnabled ? $t('map.search_placeholder_offline') : $t('map.search_placeholder')"
                    @input="onSearchInput"
                    @search="performSearch"
                    @clear="clearSearch"
                    @focus="isSearchFocused = true"
                    @blur="isSearchFocused = false"
                    @select="selectSearchResult"
                />
            </div>

            <input ref="fileInput" type="file" accept=".mbtiles,.pmtiles" class="hidden" @change="onFileSelected" />

            <div class="ml-auto flex items-center gap-1 shrink-0 min-w-0">
                <button
                    type="button"
                    :class="
                        discoveredVisible
                            ? 'bg-sem-surface-muted text-sem-success'
                            : 'text-sem-fg-muted hover:bg-sem-surface-muted'
                    "
                    class="size-9 inline-flex items-center justify-center rounded-lg transition-colors shrink-0"
                    :title="discoveredVisible ? 'Hide Discovered Interfaces' : 'Show Discovered Interfaces'"
                    :aria-pressed="discoveredVisible"
                    :disabled="discoveredLoading"
                    @click="toggleDiscoveredNodes"
                >
                    <MaterialDesignIcon v-if="discoveredLoading" icon-name="loading" class="size-4 animate-spin" />
                    <MaterialDesignIcon v-else icon-name="map-marker-radius" class="size-4" />
                </button>
                <select
                    v-if="discoveredVisible"
                    v-model="discoveredTypeFilter"
                    class="h-9 min-w-0 max-w-28 shrink rounded-lg border border-sem-border bg-sem-surface px-2 text-xs text-sem-fg"
                    :title="$t('map.filter_type')"
                    @change="updateMarkers"
                >
                    <option value="">{{ $t("map.all_types") }}</option>
                    <option v-for="discoveredType in discoveredTypes" :key="discoveredType" :value="discoveredType">
                        {{ discoveredType.replace("Interface", "") }}
                    </option>
                </select>
                <button
                    type="button"
                    data-testid="map-connectivity-toggle"
                    :class="
                        offlineEnabled
                            ? 'bg-sem-surface-muted text-sem-accent'
                            : 'text-sem-fg-muted hover:bg-sem-surface-muted'
                    "
                    class="size-9 inline-flex items-center justify-center rounded-lg transition-colors shrink-0"
                    :aria-pressed="offlineEnabled ? 'true' : 'false'"
                    :aria-label="offlineEnabled ? $t('map.offline_mode') : $t('map.online_mode')"
                    :title="offlineEnabled ? $t('map.offline_mode') : $t('map.online_mode')"
                    @click="toggleOffline(!offlineEnabled)"
                >
                    <MaterialDesignIcon :icon-name="offlineEnabled ? 'wifi-off' : 'wifi'" class="size-4" />
                </button>
                <button
                    v-if="!isPopoutMode"
                    type="button"
                    class="hidden sm:inline-flex size-9 items-center justify-center text-sem-fg-muted hover:bg-sem-surface-muted rounded-lg transition-colors shrink-0"
                    :title="$t('map.pop_out')"
                    @click="openMapPopout"
                >
                    <MaterialDesignIcon icon-name="open-in-new" class="size-4" />
                </button>
                <button
                    type="button"
                    class="sm:hidden size-9 inline-flex items-center justify-center text-sem-fg-muted hover:bg-sem-surface-muted rounded-lg transition-colors shrink-0"
                    :title="$t('map.search_placeholder')"
                    @click="toggleMobileSearch"
                >
                    <MaterialDesignIcon :icon-name="isMobileSearchOpen ? 'close' : 'magnify'" class="size-4" />
                </button>
                <button
                    ref="mapToolsButton"
                    type="button"
                    class="size-9 inline-flex items-center justify-center text-sem-fg-muted hover:bg-sem-surface-muted rounded-lg transition-colors shrink-0"
                    :title="$t('map.side_panel')"
                    @click="isMapToolsOpen = !isMapToolsOpen"
                >
                    <MaterialDesignIcon icon-name="layers-triple" class="size-4" />
                </button>
                <button
                    type="button"
                    class="size-9 inline-flex items-center justify-center text-sem-fg-muted hover:bg-sem-surface-muted rounded-lg transition-colors shrink-0"
                    :title="$t('map.settings')"
                    @click="isSettingsOpen = !isSettingsOpen"
                >
                    <MaterialDesignIcon icon-name="cog" class="size-4" />
                </button>
            </div>
        </div>
    </Teleport>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { ref } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import MapSearchBar from "./internal/MapSearchBar.vue";

const searchQuery = defineModel("searchQuery", {
    validator: (value) => value == null || typeof value === "string",
});

const discoveredTypeFilter = defineModel("discoveredTypeFilter", {
    validator: (value) => value == null || typeof value === "string",
});

const isSearchFocused = defineModel("isSearchFocused", {
    type: Boolean,
    default: false,
});

const isMapToolsOpen = defineModel("isMapToolsOpen", {
    type: Boolean,
    default: false,
});

const isSettingsOpen = defineModel("isSettingsOpen", {
    type: Boolean,
    default: false,
});

defineProps({
    useTabToolbar: {
        type: Boolean,
        required: true,
    },
    searchResults: {
        validator: (value) => Array.isArray(value),
        required: true,
    },
    searchError: {
        validator: (value) => value == null || typeof value === "string",
        required: true,
    },
    isSearching: {
        type: Boolean,
        required: true,
    },
    isMobileScreen: {
        type: Boolean,
        required: true,
    },
    offlineEnabled: {
        type: Boolean,
        required: true,
    },
    onSearchInput: {
        type: Function,
        required: true,
    },
    performSearch: {
        type: Function,
        required: true,
    },
    clearSearch: {
        type: Function,
        required: true,
    },
    selectSearchResult: {
        type: Function,
        required: true,
    },
    onFileSelected: {
        type: Function,
        required: true,
    },
    discoveredVisible: {
        type: Boolean,
        required: true,
    },
    discoveredLoading: {
        type: Boolean,
        required: true,
    },
    toggleDiscoveredNodes: {
        type: Function,
        required: true,
    },
    discoveredTypes: {
        validator: (value) => Array.isArray(value),
        required: true,
    },
    updateMarkers: {
        type: Function,
        required: true,
    },
    toggleOffline: {
        type: Function,
        required: true,
    },
    isPopoutMode: {
        type: Boolean,
        required: true,
    },
    openMapPopout: {
        type: Function,
        required: true,
    },
    isMobileSearchOpen: {
        type: Boolean,
        required: true,
    },
    toggleMobileSearch: {
        type: Function,
        required: true,
    },
});

const fileInput = ref(null);
const mapToolsButton = ref(null);

defineExpose({
    fileInput,
    mapToolsButton,
});
</script>
