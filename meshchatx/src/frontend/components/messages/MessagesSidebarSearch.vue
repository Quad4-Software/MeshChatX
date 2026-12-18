<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <!-- search + filters -->
    <div v-if="conversations.length > 0 || isFilterActive" class="p-1 border-b border-sem-border space-y-1.5">
        <SearchInput
            :model-value="conversationSearchTerm"
            :placeholder="$t('messages.search_placeholder', { count: conversations.length })"
            compact
            @update:model-value="onConversationSearchInput"
        />
        <SidebarFilterBar
            context="conversations"
            :active="activeConversationFilterIds"
            @toggle="onSidebarFilterToggle"
            @defs-changed="onSidebarDefsChanged"
        >
            <template #leading>
                <button
                    type="button"
                    class="p-1 mr-1 text-sem-fg-muted hover:text-sem-accent transition-colors"
                    :title="$t('messages.sidebar_selection_mode')"
                    :class="{ 'text-sem-accent ': selectionMode }"
                    @click="toggleSelectionMode"
                >
                    <MaterialDesignIcon icon-name="checkbox-multiple-marked-outline" class="size-5" />
                </button>
            </template>
        </SidebarFilterBar>
        <div v-if="selectionMode" class="flex items-center justify-between px-2 py-1 bg-sem-surface-muted rounded-lg">
            <div class="flex items-center gap-2">
                <input
                    type="checkbox"
                    :checked="allSelected"
                    class="rounded-sm border-sem-border text-sem-accent focus:ring-sem-focus"
                    @change="toggleSelectAll"
                />
                <span class="text-xs font-semibold text-sem-fg">
                    {{ $t("messages.bulk_selected_count", { count: selectedHashes.size }) }}
                </span>
            </div>
            <div class="flex gap-2">
                <button type="button" class="text-xs font-bold text-sem-accent hover:underline" @click="bulkMarkAsRead">
                    {{ $t("messages.mark_as_read") }}
                </button>
                <button type="button" class="text-xs font-medium text-sem-danger hover:underline" @click="bulkDelete">
                    {{ $t("common.delete") }}
                </button>
                <div class="relative">
                    <button
                        type="button"
                        class="text-xs font-bold text-sem-accent hover:underline"
                        @click="moveMenu.show = !moveMenu.show"
                    >
                        {{ $t("messages.move_to") }}
                    </button>
                    <div
                        v-if="moveMenu.show"
                        v-click-outside="{ handler: () => (moveMenu.show = false), capture: true }"
                        class="absolute right-0 top-full mt-1 z-60 animate-in fade-in zoom-in duration-100"
                    >
                        <div
                            class="dropdown-caret pointer-events-none absolute -top-[4px] right-3 border-t border-l border-sem-border"
                            aria-hidden="true"
                        ></div>
                        <div
                            class="min-w-[160px] bg-sem-surface rounded-xl shadow-xl border border-sem-border py-1 overflow-hidden"
                        >
                            <button
                                type="button"
                                class="w-full text-left px-3 py-2 text-sm text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                                @click="moveSelectedToFolder(null)"
                            >
                                {{ $t("messages.uncategorized") }}
                            </button>
                            <button
                                v-for="folder in folders"
                                :key="folder.id"
                                type="button"
                                class="w-full text-left px-3 py-2 text-sm text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                                @click="moveSelectedToFolder(folder.id)"
                            >
                                {{ folder.name }}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SearchInput from "../SearchInput.vue";
import SidebarFilterBar from "./SidebarFilterBar.vue";

defineProps({
    conversations: { type: Array, required: true },
    isFilterActive: { type: Boolean, required: true },
    conversationSearchTerm: { type: String, required: true },
    onConversationSearchInput: { type: Function, required: true },
    activeConversationFilterIds: { type: Array, required: true },
    onSidebarFilterToggle: { type: Function, required: true },
    onSidebarDefsChanged: { type: Function, required: true },
    selectionMode: { type: Boolean, required: true },
    toggleSelectionMode: { type: Function, required: true },
    allSelected: { type: Boolean, required: true },
    toggleSelectAll: { type: Function, required: true },
    selectedHashes: { type: Object, required: true },
    bulkMarkAsRead: { type: Function, required: true },
    bulkDelete: { type: Function, required: true },
    moveMenu: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    moveSelectedToFolder: { type: Function, required: true },
    folders: { type: Array, required: true },
});
</script>
