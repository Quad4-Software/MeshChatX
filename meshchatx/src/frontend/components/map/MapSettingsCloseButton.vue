<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <button
        type="button"
        class="inline-flex items-center justify-center p-1 hover:bg-sem-surface-muted rounded-lg transition-colors text-sem-fg-muted dark:text-sem-fg-secondary cursor-pointer"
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
