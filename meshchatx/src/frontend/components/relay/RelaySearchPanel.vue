<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- search panel -->
    <div
        v-show="showSearch && selectedRoom"
        class="absolute inset-y-0 right-0 z-40 flex w-80 max-w-[min(20rem,100%)] min-h-0 flex-col border-l border-sem-border bg-sem-canvas shadow-xl md:static md:z-auto md:max-w-none md:w-80 md:shadow-none"
    >
        <div class="flex shrink-0 items-center justify-between gap-2 border-b border-sem-border px-3 py-2.5">
            <div class="flex items-center gap-1.5 font-semibold">
                <MaterialDesignIcon icon-name="magnify" class="size-4 text-sem-accent" />
                {{ $t("relay_chat.search_messages") }}
            </div>
            <button
                type="button"
                class="rounded-lg p-1 text-sem-fg-muted hover:bg-sem-surface/60"
                @click="$emit('update:showSearch', false)"
            >
                <MaterialDesignIcon icon-name="close" class="size-4" />
            </button>
        </div>
        <div class="shrink-0 border-b border-sem-border p-2">
            <SearchInput v-model="messageSearch" compact :placeholder="$t('relay_chat.search_messages_placeholder')" />
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1">
            <div
                v-if="!messageSearch.trim()"
                class="flex flex-col items-center gap-2 px-3 py-8 text-center text-xs text-sem-fg-muted"
            >
                <MaterialDesignIcon icon-name="magnify" class="size-8 opacity-40" />
                <div class="font-medium text-sem-fg-secondary">
                    {{ $t("relay_chat.search_empty_hint") }}
                </div>
                <div class="leading-relaxed">{{ $t("relay_chat.search_syntax_hint") }}</div>
            </div>
            <div v-else-if="searchResults.length === 0" class="px-2 py-4 text-center text-xs text-sem-fg-muted">
                {{ $t("relay_chat.search_no_results") }}
            </div>
            <button
                v-for="msg in searchResults"
                :key="'search-' + messageKey(msg)"
                type="button"
                class="w-full rounded-lg px-2 py-1.5 text-left text-xs hover:bg-sem-surface/60"
                @click="scrollToMessage(msg)"
            >
                <span class="font-semibold" :style="nameStyle(msg)">{{ displayName(msg) }}</span>
                <span class="ml-1 text-sem-fg-muted">{{ formatTime(msg.ts) }}</span>
                <div class="truncate text-sem-fg-secondary">{{ msg.text }}</div>
            </button>
        </div>
    </div>
    <div
        v-if="showSearch && selectedRoom"
        class="absolute inset-0 z-30 bg-black/40 md:hidden"
        @click="$emit('update:showSearch', false)"
    ></div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SearchInput from "../SearchInput.vue";

const showSearch = defineModel("showSearch", { type: Boolean, default: false });
const messageSearch = defineModel("messageSearch", { type: String, default: "" });

defineProps({
    selectedRoom: { type: String, default: null },
    searchResults: { type: Array, required: true },
    messageKey: { type: Function, required: true },
    scrollToMessage: { type: Function, required: true },
    nameStyle: { type: Function, required: true },
    displayName: { type: Function, required: true },
    formatTime: { type: Function, required: true },
});

defineEmits(["update:showSearch"]);
</script>
