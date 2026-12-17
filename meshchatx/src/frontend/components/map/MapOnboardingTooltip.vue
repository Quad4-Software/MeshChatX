<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- onboarding tooltip -->
    <div v-if="showOnboardingTooltip" class="fixed inset-0 z-100 pointer-events-none" @click="dismissOnboardingTooltip">
        <div class="absolute inset-0 bg-black/50 pointer-events-auto"></div>
        <div
            ref="tooltipElement"
            class="absolute bg-sem-surface rounded-xl shadow-2xl border border-sem-border p-4 pointer-events-auto max-w-xs sm:max-w-sm"
            :style="tooltipStyle"
        >
            <div class="flex items-start justify-between mb-2">
                <h3 class="font-semibold text-sem-fg text-sm">
                    {{ $t("map.onboarding_title") }}
                </h3>
                <button class="text-sem-fg-muted hover:text-sem-fg" @click="dismissOnboardingTooltip">
                    <MaterialDesignIcon icon-name="close" class="size-4" />
                </button>
            </div>
            <p class="text-sm text-sem-fg-muted mb-3">
                {{ $t("map.onboarding_text") }}
            </p>
            <button
                class="w-full px-3 py-2 bg-sem-info hover:bg-sem-action-primary text-sem-action-primary-text rounded-lg transition-colors text-sm font-medium"
                @click="dismissOnboardingTooltip"
            >
                {{ $t("map.onboarding_got_it") }}
            </button>
        </div>
        <svg
            v-if="arrowPath && !isMobileScreen"
            ref="arrowElement"
            class="absolute pointer-events-none"
            :style="arrowStyle"
            :width="arrowSvgWidth"
            :height="arrowSvgHeight"
            :viewBox="`0 0 ${arrowSvgWidth} ${arrowSvgHeight}`"
        >
            <path :d="arrowPath" stroke="#3b82f6" stroke-width="3" fill="none" marker-end="url(#arrowhead)" />
            <defs>
                <marker id="arrowhead" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto">
                    <polygon points="0 0, 10 3, 0 6" fill="#3b82f6" />
                </marker>
            </defs>
        </svg>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { ref } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    showOnboardingTooltip: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    dismissOnboardingTooltip: {
        validator: (value) => typeof value === "function",
    },
    tooltipStyle: {
        validator: (value) => value == null || typeof value === "object",
    },
    arrowPath: {
        validator: (value) => value == null || typeof value === "string",
    },
    isMobileScreen: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    arrowStyle: {
        validator: (value) => value == null || typeof value === "object",
    },
    arrowSvgWidth: {
        validator: (value) => value == null || typeof value === "number",
    },
    arrowSvgHeight: {
        validator: (value) => value == null || typeof value === "number",
    },
});

const tooltipElement = ref(null);
const arrowElement = ref(null);

defineExpose({
    tooltipElement,
    arrowElement,
});
</script>
