<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="editingFeature && !isMobileScreen"
        class="bg-sem-surface rounded-xl shadow-2xl border border-sem-border p-4 w-64 transform -translate-x-1/2 -translate-y-full mb-6"
    >
        <div class="flex items-center justify-between mb-2">
            <span class="text-sm font-bold text-sem-fg flex items-center gap-1">
                <MaterialDesignIcon icon-name="note-edit" class="size-4 text-sem-warning" />
                Edit Note
            </span>
            <button class="text-sem-fg-muted hover:text-sem-fg" @click="closeNoteEditor">
                <MaterialDesignIcon icon-name="close" class="size-4" />
            </button>
        </div>
        <textarea
            v-model="noteText"
            class="w-full h-24 p-2 text-sm bg-sem-surface-muted border border-sem-border rounded-lg focus:ring-2 focus:ring-sem-warning focus:border-transparent outline-hidden resize-none text-sem-fg"
            placeholder="Type your note here..."
        ></textarea>
        <div class="flex justify-between mt-3">
            <button
                class="px-3 py-1.5 text-xs font-semibold text-sem-danger hover:bg-sem-danger/15 rounded-lg transition-colors flex items-center gap-1"
                @click="deleteNote"
            >
                <MaterialDesignIcon icon-name="trash-can-outline" class="size-3.5" />
                Delete
            </button>
            <button
                class="px-3 py-1.5 text-xs font-semibold bg-sem-action-warning text-sem-action-warning-text hover:bg-sem-action-warning-hover rounded-lg shadow-xs transition-colors"
                @click="saveNote"
            >
                Save
            </button>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const noteText = defineModel("noteText", { validator: (value) => value == null || typeof value === "string" });

defineProps({
    editingFeature: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    isMobileScreen: {
        type: Boolean,
        required: true,
    },
    closeNoteEditor: {
        type: Function,
        required: true,
    },
    deleteNote: {
        type: Function,
        required: true,
    },
    saveNote: {
        type: Function,
        required: true,
    },
});
</script>
