<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Duration -->
    <div v-if="activeCall && activeCall.status === 6 && elapsedTime" class="text-xs font-mono text-sem-fg-muted mt-1">
        {{ elapsedTime }}
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    activeCall: {
        default: null,
        validator: (value) => value == null || typeof value === "object",
    },
    elapsedTime: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
});
</script>
