<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        class="flex items-center justify-between px-3 py-2 border-b border-sem-border cursor-grab active:cursor-grabbing select-none"
        @mousedown.prevent="onReactionPickerDragStart"
        @touchstart.prevent="onReactionPickerDragStart"
    >
        <span class="text-xs font-medium text-sem-fg-muted">{{ $t("messages.react") }}</span>
        <button
            type="button"
            class="p-0.5 rounded-sm hover:bg-sem-surface-muted text-sem-fg-muted"
            @click="closeReactionPicker"
        >
            <MaterialDesignIcon icon-name="close" class="size-4" />
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    onReactionPickerDragStart: { type: Function, required: true },
    closeReactionPicker: { type: Function, required: true },
});
</script>
