<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- Progress segments -->
    <div class="shrink-0 px-4 pb-1 pt-3 sm:px-6">
        <div class="flex h-1.5 w-full gap-1" aria-hidden="true">
            <div
                v-for="step in totalSteps"
                :key="step"
                class="h-full flex-1 rounded-full transition-colors duration-300 ease-out"
                :class="currentStep >= step ? 'bg-sem-accent' : 'bg-sem-border'"
            ></div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    currentStep: {
        type: Number,
        required: true,
    },
    totalSteps: {
        type: Number,
        required: true,
    },
});
</script>
