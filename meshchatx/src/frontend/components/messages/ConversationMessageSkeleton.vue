<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="!messagesViewportReady"
        class="absolute inset-0 z-20 bg-sem-surface pointer-events-none select-none overflow-hidden px-4 py-6 space-y-5"
        aria-hidden="true"
    >
        <div v-for="n in 8" :key="'msg-skel-' + n" class="flex" :class="n % 2 === 0 ? 'justify-end' : 'justify-start'">
            <div
                class="flex flex-col gap-1.5"
                :class="[n % 2 === 0 ? 'items-end' : 'items-start', n % 3 === 0 ? 'w-2/5' : 'w-3/5']"
            >
                <Skeleton variant="line" :root-class="n % 3 === 1 ? 'h-8 rounded-2xl' : 'h-6 rounded-2xl'" />
                <Skeleton variant="line" root-class="w-1/3 h-2" />
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import Skeleton from "../Skeleton.vue";

defineProps({
    messagesViewportReady: { type: Boolean, required: true },
});
</script>
