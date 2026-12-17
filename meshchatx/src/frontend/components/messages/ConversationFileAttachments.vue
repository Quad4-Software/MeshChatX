<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div v-if="newMessageFiles.length > 0" class="flex flex-wrap gap-2">
        <div v-for="file in newMessageFiles" :key="file.name + file.size" class="attachment-chip">
            <div class="flex items-center gap-2">
                <MaterialDesignIcon icon-name="paperclip" class="w-4 h-4 text-sem-fg-muted" />
                <div class="text-sm text-sem-fg truncate max-w-[160px]">
                    {{ file.name }}
                </div>
                <span class="text-xs text-sem-fg-muted">{{ formatBytes(file.size) }}</span>
            </div>
            <button type="button" class="attachment-chip__remove" @click="removeFileAttachment(file)">
                <MaterialDesignIcon icon-name="close" class="w-3.5 h-3.5" />
            </button>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    newMessageFiles: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    formatBytes: { type: Function, required: true },
    removeFileAttachment: { type: Function, required: true },
});
</script>
