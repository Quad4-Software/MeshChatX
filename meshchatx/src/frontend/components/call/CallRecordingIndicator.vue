<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Recording indicator -->
    <div
        v-if="activeCall && activeCall.is_recording"
        class="absolute top-4 right-4 z-20 flex items-center gap-1.5 px-2 py-1 bg-sem-danger/10 rounded-full border border-sem-danger/20"
    >
        <div class="size-2 bg-sem-danger rounded-full animate-pulse"></div>
        <span class="text-[10px] font-bold text-sem-danger uppercase tracking-wider">Recording</span>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    activeCall: {
        default: null,
        validator: (value) => value == null || typeof value === "object",
    },
});
</script>
