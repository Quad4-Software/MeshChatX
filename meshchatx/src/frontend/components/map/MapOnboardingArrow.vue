<!-- SPDX-License-Identifier: 0BSD -->

<template>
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
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { ref } from "vue";

const arrowElement = ref(null);

defineProps({
    arrowPath: {
        validator: (value) => value == null || typeof value === "string",
    },
    isMobileScreen: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    arrowStyle: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    arrowSvgWidth: {
        validator: (value) => value == null || typeof value === "number",
    },
    arrowSvgHeight: {
        validator: (value) => value == null || typeof value === "number",
    },
});
</script>
