<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <button
        type="button"
        class="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border border-sem-info bg-sem-surface-muted/50 hover:border-sem-accent transition group"
        @click="exportMessages"
    >
        <MaterialDesignIcon icon-name="export" class="size-6 text-sem-accent group-hover:scale-110 transition" />
        <div class="text-sm font-bold">{{ $t("maintenance.export_messages") }}</div>
        <div class="text-xs opacity-70 text-center px-1">
            {{ $t("maintenance.export_messages_desc") }}
        </div>
    </button>

    <button
        type="button"
        class="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border border-sem-success bg-sem-surface-muted/50 hover:border-sem-success transition group"
        @click="triggerImport"
    >
        <MaterialDesignIcon icon-name="import" class="size-6 text-sem-success group-hover:scale-110 transition" />
        <div class="text-sm font-bold">{{ $t("maintenance.import_messages") }}</div>
        <div class="text-xs opacity-70 text-center px-1">
            {{ $t("maintenance.import_messages_desc") }}
        </div>
    </button>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    exportMessages: {
        type: Function,
        required: true,
    },
    triggerImport: {
        type: Function,
        required: true,
    },
});
</script>
