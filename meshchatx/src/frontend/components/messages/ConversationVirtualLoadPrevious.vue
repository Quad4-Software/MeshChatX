<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <button
        v-show="!isLoadingPrevious && hasMorePrevious"
        id="load-previous"
        type="button"
        class="absolute top-2 left-1/2 z-20 -translate-x-1/2 flex items-center gap-2 bg-sem-surface/95 dark:bg-sem-canvas/95 backdrop-blur-sm border border-sem-border px-4 py-2 hover:bg-sem-surface-muted rounded-full shadow-xs text-sm font-medium text-sem-fg-muted transition-colors"
        @click="loadPrevious"
    >
        <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            stroke-width="1.5"
            stroke="currentColor"
            class="w-4 h-4"
        >
            <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="m15 11.25-3-3m0 0-3 3m3-3v7.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
            />
        </svg>
        <span>{{ $t("messages.load_previous") }}</span>
    </button>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    isLoadingPrevious: { type: Boolean, required: true },
    hasMorePrevious: { type: Boolean, required: true },
    loadPrevious: { type: Function, required: true },
});
</script>
