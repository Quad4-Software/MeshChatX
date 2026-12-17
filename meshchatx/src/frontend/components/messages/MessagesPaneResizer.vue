<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="paneIndex > 0"
        class="group/resizer relative w-1 shrink-0 cursor-col-resize bg-sem-border transition-colors hover:bg-sem-accent"
        :class="{ 'bg-sem-accent': resizingPaneIds }"
        role="separator"
        aria-orientation="vertical"
        @pointerdown="startPaneResize($event, visiblePanes[paneIndex - 1].id, pane.id)"
        @dblclick="resetPaneSizes"
    >
        <div class="absolute inset-y-0 -left-1.5 -right-1.5"></div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    paneIndex: {
        required: true,
        validator: (value) => typeof value === "number",
    },
    resizingPaneIds: {
        validator: (value) => value == null || typeof value === "string",
    },
    visiblePanes: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    pane: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
    startPaneResize: { type: Function, required: true },
    resetPaneSizes: { type: Function, required: true },
});
</script>
