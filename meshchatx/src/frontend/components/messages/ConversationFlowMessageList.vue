<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <button
        v-show="!isLoadingPrevious && hasMorePrevious"
        id="load-previous"
        type="button"
        class="flex items-center gap-2 mx-auto mb-4 bg-sem-surface border border-sem-border px-4 py-2 hover:bg-sem-surface-muted rounded-full shadow-xs text-sm font-medium text-sem-fg-muted transition-colors"
        @click="loadPrevious"
    >
        <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            stroke-width="1.5"
            stroke="currentColor"
            class="w-4 h-4"
        >
            <path
                stroke-linecap="round"
                stroke-linejoin="round"
                d="m15 11.25-3-3m0 0-3 3m3-3v7.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
            />
        </svg>
        <span>{{ $t("messages.load_previous") }}</span>
    </button>
    <div class="flex flex-col min-w-0 [overflow-anchor:none]">
        <template v-for="entry in selectedPeerChatDisplayGroupsOldestFirstAugmented" :key="entry.key">
            <ConversationMessageEntry
                :entry="entry"
                :cv="conversationViewerSelf"
                :class="{ 'msg-enter-self': freshInboundFlowKeys.has(entry.key) }"
            />
        </template>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import ConversationMessageEntry from "./ConversationMessageEntry.vue";

defineProps({
    isLoadingPrevious: { type: Boolean, required: true },
    hasMorePrevious: { type: Boolean, required: true },
    loadPrevious: { type: Function, required: true },
    selectedPeerChatDisplayGroupsOldestFirstAugmented: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    conversationViewerSelf: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    freshInboundFlowKeys: {
        required: true,
        validator: (value) => value != null && typeof value === "object",
    },
});
</script>
