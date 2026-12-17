<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <button
        type="button"
        class="size-9 inline-flex items-center justify-center text-sem-fg-muted hover:bg-sem-surface-muted rounded-lg transition-colors shrink-0"
        :title="$t('map.settings')"
        @click="isSettingsOpen = !isSettingsOpen"
    >
        <MaterialDesignIcon icon-name="cog" class="size-4" />
    </button>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const isSettingsOpen = defineModel("isSettingsOpen", {
    validator: (value) => value == null || typeof value === "boolean",
});
</script>
