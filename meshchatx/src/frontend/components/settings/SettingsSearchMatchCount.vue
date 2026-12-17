<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <p
        v-if="settingsSearchActive && hasSearchResults"
        class="w-full max-w-6xl xl:max-w-7xl 2xl:max-w-360 mx-auto mt-2 px-1 text-xs text-sem-fg-muted"
    >
        {{ $t("settings.search_match_count", { n: settingsSearchMatchTotal }) }}
    </p>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    settingsSearchActive: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    hasSearchResults: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    settingsSearchMatchTotal: {
        validator: (value) => value == null || typeof value === "number",
    },
});
</script>
