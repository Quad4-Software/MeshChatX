<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="canAddPane && isConversationDragging"
        class="hidden shrink-0 items-center border-l border-sem-border bg-sem-surface-muted sm:flex transition-colors"
        :class="{ 'bg-sem-accent/10 ring-2 ring-inset ring-sem-accent': isDragOverAddZone }"
        @dragover.prevent="onAddZoneDragOver"
        @dragleave="onAddZoneDragLeave"
        @drop.prevent="onAddZoneDrop($event)"
    >
        <button
            type="button"
            class="m-1 rounded-lg p-1.5 text-sem-fg-muted transition-colors hover:bg-sem-surface-raised hover:text-sem-fg focus-visible:ring-2 focus-visible:ring-sem-accent focus-visible:outline-none"
            :title="$t('messages.open_in_split')"
            @click="addPane"
        >
            <MaterialDesignIcon icon-name="dock-right" class="size-5" />
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    canAddPane: { type: Boolean, required: true },
    isConversationDragging: { type: Boolean, required: true },
    isDragOverAddZone: { type: Boolean, required: true },
    onAddZoneDragOver: { type: Function, required: true },
    onAddZoneDragLeave: { type: Function, required: true },
    onAddZoneDrop: { type: Function, required: true },
    addPane: { type: Function, required: true },
});
</script>
