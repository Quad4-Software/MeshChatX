<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <button
        v-show="!isLoadingPrevious && hasMorePrevious"
        type="button"
        class="absolute top-0 left-1/2 z-20 -translate-x-1/2 flex items-center gap-1.5 rounded-full border border-sem-border bg-sem-canvas/95 px-3 py-1 text-xs font-medium text-sem-fg-secondary shadow-xs backdrop-blur-sm hover:bg-sem-surface/60"
        @click="loadPreviousMessages"
    >
        <MaterialDesignIcon icon-name="arrow-up" class="size-3.5" />
        {{ $t("relay_chat.load_previous") }}
    </button>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    isLoadingPrevious: { type: Boolean, required: true },
    hasMorePrevious: { type: Boolean, required: true },
    loadPreviousMessages: { type: Function, required: true },
});
</script>
