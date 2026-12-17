<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-show="composerImageDropActive"
        class="pointer-events-none absolute inset-0 z-5 border-2 border-dashed border-sem-accent/70 bg-sem-accent/5"
        aria-hidden="true"
    />
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    composerImageDropActive: {
        type: Boolean,
        validator: (value) => value == null || typeof value === "boolean",
    },
});
</script>
