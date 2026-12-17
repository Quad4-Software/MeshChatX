<!-- SPDX-License-Identifier: 0BSD -->

<template>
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
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MapSearchBar from "./internal/MapSearchBar.vue";

const searchQuery = defineModel("searchQuery", {
    validator: (value) => value == null || typeof value === "string",
});

const isSearchFocused = defineModel("isSearchFocused", {
    validator: (value) => value == null || typeof value === "boolean",
});

defineProps({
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
});
</script>
