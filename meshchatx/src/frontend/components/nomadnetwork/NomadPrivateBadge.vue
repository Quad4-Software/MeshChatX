<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="isPrivate"
        class="my-auto flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-purple-200"
        :title="$t('nomadnet.private_browsing_hint')"
    >
        <MaterialDesignIcon icon-name="incognito" class="size-4 text-purple-300" />
        <span class="hidden sm:inline">{{ $t("nomadnet.private_tab") }}</span>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    isPrivate: {
        type: Boolean,
        required: true,
    },
});
</script>
