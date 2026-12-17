<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <button
        type="button"
        :class="
            discoveredVisible ? 'bg-sem-surface-muted text-sem-success' : 'text-sem-fg-muted hover:bg-sem-surface-muted'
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
            offlineEnabled ? 'bg-sem-surface-muted text-sem-accent' : 'text-sem-fg-muted hover:bg-sem-surface-muted'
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
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const discoveredTypeFilter = defineModel("discoveredTypeFilter", {
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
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
    offlineEnabled: {
        type: Boolean,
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
</script>
