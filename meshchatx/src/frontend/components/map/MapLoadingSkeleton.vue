<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- loading skeleton for map -->
    <div v-if="!isMapLoaded" class="absolute inset-0 z-0 bg-slate-100 dark:bg-sem-surface animate-pulse">
        <div class="grid grid-cols-4 grid-rows-4 h-full w-full gap-1 p-1 opacity-20">
            <div v-for="i in 16" :key="i" class="bg-slate-300 dark:bg-sem-surface-muted rounded-lg"></div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    isMapLoaded: {
        validator: (value) => value == null || typeof value === "boolean",
    },
});
</script>
