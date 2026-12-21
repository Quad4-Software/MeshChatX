<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="isArchiveDropdownOpen"
        class="absolute w-64 bg-sem-surface border border-sem-border rounded-lg shadow-lg z-50"
        :style="archiveDropdownStyle"
    >
        <div
            class="dropdown-caret absolute -top-[6px] right-3 border-t border-l border-sem-border"
            aria-hidden="true"
        ></div>
        <div
            class="p-2 border-b border-sem-border font-semibold text-xs text-sem-fg-muted uppercase tracking-wider flex justify-between items-center"
        >
            <span>{{ $t("nomadnet.page_archives") }}</span>
            <button
                v-if="nodePageContent"
                :title="$t('nomadnet.archive_current_version')"
                class="text-sem-info hover:text-sem-accent dark:hover:text-sem-info"
                @click.stop="manualArchive"
            >
                <MaterialDesignIcon icon-name="plus" class="size-5" />
            </button>
        </div>
        <div class="max-h-64 overflow-y-auto rounded-b-lg">
            <div v-if="pageArchives.length === 0" class="p-3 text-sm text-sem-fg-muted text-center">
                {{ $t("nomadnet.no_archives_for_this_page") }}
            </div>
            <div
                v-for="archive in pageArchives"
                v-else
                :key="archive.id"
                class="p-2 hover:bg-sem-surface-muted cursor-pointer border-b last:border-b-0 border-sem-border"
                @click="loadArchivedPage(archive.id)"
            >
                <div class="text-sm font-medium text-sem-fg">
                    {{ formatDate(archive.created_at) }}
                </div>
                <div class="text-xs text-sem-fg-muted truncate">{{ archive.hash.substring(0, 16) }}...</div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    isArchiveDropdownOpen: {
        type: Boolean,
        required: true,
    },
    archiveDropdownStyle: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    pageArchives: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    nodePageContent: {
        validator: (value) => value == null || typeof value === "string",
    },
    formatDate: {
        type: Function,
        required: true,
    },
    manualArchive: {
        type: Function,
        required: true,
    },
    loadArchivedPage: {
        type: Function,
        required: true,
    },
});
</script>
