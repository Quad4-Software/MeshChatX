<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- view tabs -->
    <div
        v-if="!isPopoutMode"
        class="flex items-stretch h-9 shrink-0 border-b border-sem-border bg-sem-surface-muted overflow-x-auto"
        role="tablist"
    >
        <button
            v-for="(tab, tabIndex) in orderedTabs"
            :key="tab.id"
            type="button"
            role="tab"
            :aria-selected="view === tab.id"
            :aria-label="ICON_ONLY_TAB_IDS.has(tab.id) ? $t(tab.label) : undefined"
            :title="ICON_ONLY_TAB_IDS.has(tab.id) ? $t(tab.label) : undefined"
            draggable="true"
            class="inline-flex items-center gap-1.5 px-3 sm:px-4 border-r border-sem-border text-sm transition-colors shrink-0"
            :class="[
                view === tab.id
                    ? 'bg-sem-canvas text-sem-fg font-medium'
                    : 'text-sem-fg-muted hover:bg-sem-surface/80 dark:hover:bg-sem-surface/30',
                dragTabIndex === tabIndex ? 'opacity-50' : '',
                dragOverTabIndex === tabIndex && dragTabIndex !== tabIndex ? 'border-l-2 border-sem-accent' : '',
            ]"
            @click="selectView(tab.id)"
            @dragstart="onTabDragStart(tabIndex, $event)"
            @dragover.prevent="onTabDragOver(tabIndex)"
            @drop.prevent="onTabDrop(tabIndex)"
            @dragend="onTabDragEnd"
        >
            <MaterialDesignIcon :icon-name="tab.icon" class="size-4 shrink-0 opacity-70" />
            <span :class="{ 'hidden md:inline': ICON_ONLY_TAB_IDS.has(tab.id) }">{{ $t(tab.label) }}</span>
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import { ICON_ONLY_TAB_IDS } from "../../js/relay/relayChatPageFormat.js";

defineProps({
    isPopoutMode: { type: Boolean, default: false },
    orderedTabs: {
        type: Array,
        required: true,
        validator: (value) => Array.isArray(value),
    },
    view: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    dragTabIndex: {
        default: null,
        validator: (value) => value == null || typeof value === "number",
    },
    dragOverTabIndex: {
        default: null,
        validator: (value) => value == null || typeof value === "number",
    },
    selectView: { type: Function, required: true },
    onTabDragStart: { type: Function, required: true },
    onTabDragOver: { type: Function, required: true },
    onTabDrop: { type: Function, required: true },
    onTabDragEnd: { type: Function, required: true },
});
</script>
