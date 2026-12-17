<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <button
        type="button"
        class="nomad-labeled-btn inline-flex text-sem-fg-muted"
        :class="{ 'text-sem-accent': pageArchives.length > 0 }"
        :title="$t('app.archives')"
        :aria-label="$t('app.archives')"
        data-testid="nomad-archives"
        @click="toggleArchiveDropdown"
    >
        <MaterialDesignIcon icon-name="archive" class="size-5 shrink-0" />
        <span class="max-w-[5.5rem] truncate">{{ $t("app.archives") }}</span>
    </button>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    pageArchives: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    toggleArchiveDropdown: {
        type: Function,
        required: true,
    },
});
</script>
