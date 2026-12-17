<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="!pane.peer && dragOverPaneId === pane.id"
        class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-sem-fg-secondary"
    >
        <MaterialDesignIcon icon-name="message-text-outline" class="size-8 opacity-70" />
        <span class="text-sm">{{ $t("messages.select_conversation_for_pane") }}</span>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    pane: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    dragOverPaneId: {
        validator: (value) => value == null || typeof value === "string",
    },
});
</script>
