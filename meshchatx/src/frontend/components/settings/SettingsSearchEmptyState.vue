<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- no results -->
    <EmptyState
        v-if="settingsSearchActive && !hasSearchResults"
        icon="magnify-close"
        :title="$t('settings.search_no_results')"
        :description="$t('settings.search_no_match', { query: settingsSearchDisplay })"
        root-class="py-12"
    >
        <template #action>
            <button type="button" class="primary-chip focus-ring-sem" @click="clearSettingsSearch">
                {{ $t("settings.search_clear") }}
            </button>
        </template>
    </EmptyState>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import EmptyState from "../EmptyState.vue";

defineProps({
    settingsSearchActive: {
        type: Boolean,
        required: true,
    },
    hasSearchResults: {
        type: Boolean,
        required: true,
    },
    settingsSearchDisplay: {
        validator: (value) => value == null || typeof value === "string",
    },
    clearSettingsSearch: {
        type: Function,
        required: true,
    },
});
</script>
