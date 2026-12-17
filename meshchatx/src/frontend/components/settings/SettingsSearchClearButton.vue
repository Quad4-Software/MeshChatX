<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <button
        v-if="settingsSearchActive"
        type="button"
        class="absolute inset-y-0 right-0 pr-4 flex items-center text-sem-fg-muted hover:text-sem-fg"
        :aria-label="$t('settings.search_clear')"
        @click="clearSettingsSearch"
    >
        <MaterialDesignIcon icon-name="close-circle" class="size-5" />
    </button>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    settingsSearchActive: {
        type: Boolean,
        required: true,
    },
    clearSettingsSearch: {
        type: Function,
        required: true,
    },
});
</script>
