<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <main
        v-if="isPopoutMode"
        id="main-content"
        class="flex flex-1 h-full w-full overflow-hidden transition-colors"
        :style="shellCanvasStyle"
    >
        <RouterView class="flex-1" />
    </main>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    isPopoutMode: {
        type: Boolean,
        required: true,
    },
    shellCanvasStyle: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
});
</script>
