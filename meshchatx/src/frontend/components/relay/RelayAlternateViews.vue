<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- bots view -->
    <div v-show="view === 'bots'" class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <RelayBotsPage v-if="view === 'bots'" :known-hubs="botsKnownHubs" />
    </div>

    <!-- search view -->
    <div v-show="view === 'search'" class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <RelaySearchPage v-if="view === 'search'" @open-room="openSearchResult" />
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import RelayBotsPage from "./RelayBotsPage.vue";
import RelaySearchPage from "./RelaySearchPage.vue";

defineProps({
    view: {
        validator: (value) => value == null || typeof value === "string",
    },
    botsKnownHubs: {
        validator: (value) => value == null || Array.isArray(value),
    },
    openSearchResult: {
        validator: (value) => value == null || typeof value === "function",
    },
});
</script>
