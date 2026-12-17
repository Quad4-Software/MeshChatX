<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- pull-to-refresh indicator -->
    <div v-if="navPullDistance > 8" class="pointer-events-none absolute inset-x-0 top-2 z-20 flex justify-center">
        <div
            class="flex size-9 items-center justify-center rounded-full border border-sem-border bg-sem-surface shadow-md"
            :style="{
                opacity: Math.min(1, navPullDistance / NAV_PULL_TRIGGER_PX),
                transform: `scale(${0.6 + 0.4 * Math.min(1, navPullDistance / NAV_PULL_TRIGGER_PX)})`,
            }"
        >
            <MaterialDesignIcon
                icon-name="refresh"
                class="size-5"
                :class="[navPullDistance >= NAV_PULL_TRIGGER_PX ? 'animate-spin text-sem-accent' : 'text-sem-fg']"
            />
        </div>
    </div>
    <!-- edge swipe-back indicator -->
    <div v-if="navSwipeBackDistance > 8" class="pointer-events-none absolute left-0 top-1/2 z-20">
        <div
            class="flex size-9 items-center justify-center rounded-full border shadow-md"
            :class="
                navSwipeBackDistance >= NAV_SWIPE_BACK_TRIGGER_PX
                    ? 'border-sem-accent bg-sem-surface text-sem-accent'
                    : 'border-sem-border bg-sem-surface text-sem-fg'
            "
            :style="{
                opacity: Math.min(1, navSwipeBackDistance / NAV_SWIPE_BACK_TRIGGER_PX),
                transform: `translate(${Math.min(navSwipeBackDistance * 0.5, 56) - 44}px, -50%)`,
            }"
        >
            <MaterialDesignIcon icon-name="arrow-left" class="size-5" />
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    navPullDistance: {
        required: true,
        validator: (value) => typeof value === "number",
    },
    NAV_PULL_TRIGGER_PX: {
        required: true,
        validator: (value) => typeof value === "number",
    },
    navSwipeBackDistance: {
        required: true,
        validator: (value) => typeof value === "number",
    },
    NAV_SWIPE_BACK_TRIGGER_PX: {
        required: true,
        validator: (value) => typeof value === "number",
    },
});
</script>
