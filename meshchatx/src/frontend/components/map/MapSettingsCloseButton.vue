<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <button
        type="button"
        class="p-1 hover:bg-sem-surface-muted hover:bg-sem-surface-muted rounded-lg transition-colors text-gray-500 dark:text-sem-fg-secondary cursor-pointer"
        @pointerdown.stop
        @click="isSettingsOpen = false"
    >
        <MaterialDesignIcon icon-name="close" class="size-4" />
    </button>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const isSettingsOpen = defineModel("isSettingsOpen", {
    validator: (value) => value == null || typeof value === "boolean",
});
</script>
