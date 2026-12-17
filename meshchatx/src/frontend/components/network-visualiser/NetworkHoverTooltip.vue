<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="rendererMode === 'webgl' && hoverTooltip"
        class="pointer-events-none absolute z-20 max-w-xs rounded-xl border border-zinc-600/50 bg-sem-surface px-3 py-2 text-xs font-medium text-sem-fg shadow-lg whitespace-pre-line"
        :style="{ left: `${hoverTooltip.x + 12}px`, top: `${hoverTooltip.y + 12}px` }"
    >
        {{ hoverTooltip.text }}
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    rendererMode: {
        validator: (value) => value == null || typeof value === "string",
    },
    hoverTooltip: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
});
</script>
