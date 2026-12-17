<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <button
        type="button"
        class="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border border-purple-200 bg-sem-surface-muted/50 hover:border-purple-500 transition group"
        @click="exportFolders"
    >
        <MaterialDesignIcon
            icon-name="folder-download-outline"
            class="size-6 text-sem-info group-hover:scale-110 transition"
        />
        <div class="text-sm font-bold">Export Folders</div>
    </button>

    <button
        type="button"
        class="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border border-sem-info bg-sem-surface-muted/50 hover:border-sem-info transition group"
        @click="triggerFolderImport"
    >
        <MaterialDesignIcon
            icon-name="folder-upload-outline"
            class="size-6 text-sem-info group-hover:scale-110 transition"
        />
        <div class="text-sm font-bold">Import Folders</div>
    </button>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    exportFolders: {
        type: Function,
        required: true,
    },
    triggerFolderImport: {
        type: Function,
        required: true,
    },
});
</script>
