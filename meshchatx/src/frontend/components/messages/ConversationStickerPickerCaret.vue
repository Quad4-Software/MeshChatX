<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="isStickerPickerOpen"
        class="dropdown-caret pointer-events-none absolute bottom-[calc(100%+3px)] right-5 z-50 border-b border-r border-sem-border"
        aria-hidden="true"
    ></div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    isStickerPickerOpen: {
        validator: (value) => value == null || typeof value === "boolean",
    },
});
</script>
