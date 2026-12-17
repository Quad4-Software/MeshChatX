<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- vis-network fallback canvas host -->
    <div id="network" class="w-full h-full" :class="{ hidden: rendererMode === 'webgl' }"></div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    rendererMode: {
        validator: (value) => value == null || typeof value === "string",
    },
});
</script>
