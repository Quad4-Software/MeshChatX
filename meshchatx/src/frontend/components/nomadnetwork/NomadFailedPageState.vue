<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col items-center justify-center h-full text-center space-y-4" role="alert">
        <div class="text-sem-danger font-semibold text-lg">
            {{ $t("nomadnet.failed_to_load_page") }}
        </div>
        <div class="text-sem-fg-muted text-sm max-w-md break-words">{{ nodePageContent }}</div>

        <div v-if="!isPrivate && hasArchivesForCurrentPage" class="space-y-2">
            <div class="text-sm text-sem-fg-muted">{{ $t("nomadnet.archived_version_available") }}</div>
            <button
                type="button"
                class="inline-flex items-center gap-2 rounded-lg bg-sem-action-primary px-4 py-2 text-sm font-semibold text-sem-action-primary-text shadow-sm hover:bg-sem-info"
                @click="toggleArchiveDropdown"
            >
                <MaterialDesignIcon icon-name="archive" class="size-5" />
                {{ $t("nomadnet.view_archive") }}
            </button>
        </div>
        <button
            v-else-if="selectedNode?.destination_hash"
            type="button"
            class="my-auto shrink-0 bg-sem-action-info hover:bg-sem-action-info-hover rounded-sm px-3 py-1 text-sm font-semibold text-sem-action-info-text cursor-pointer"
            @click="reloadNodePage"
        >
            {{ $t("common.refresh") }}
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    nodePageContent: {
        validator: (value) => value == null || typeof value === "string",
    },
    isPrivate: {
        type: Boolean,
        required: true,
    },
    hasArchivesForCurrentPage: {
        type: Boolean,
        required: true,
    },
    selectedNode: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    toggleArchiveDropdown: {
        type: Function,
        required: true,
    },
    reloadNodePage: {
        type: Function,
        required: true,
    },
});
</script>
