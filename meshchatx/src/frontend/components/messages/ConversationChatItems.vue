<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- chat items -->
    <div class="flex-1 min-h-0 min-w-0 relative flex flex-col">
        <div
            id="messages"
            ref="messagesScroll"
            class="flex-1 min-h-0 overflow-y-auto bg-sem-canvas"
            style="overflow-anchor: none; overscroll-behavior-y: contain"
            :data-message-list-mode="useVirtualMessageList ? 'virtual' : 'flow'"
            :aria-busy="!messagesViewportReady ? 'true' : undefined"
            @scroll="onMessagesScroll"
        >
            <div
                v-if="selectedPeerChatItems.length > 0"
                :key="selectedPeer ? selectedPeer.destination_hash : ''"
                class="min-w-0 px-4 pt-6"
                :style="{ paddingBottom: composerContentPad }"
                :class="useVirtualMessageList ? 'relative flex flex-col' : 'flex flex-col'"
            >
                <template v-if="!useVirtualMessageList">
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
                <template v-else>
                    <button
                        v-show="!isLoadingPrevious && hasMorePrevious"
                        id="load-previous"
                        type="button"
                        class="absolute top-2 left-1/2 z-20 -translate-x-1/2 flex items-center gap-2 bg-sem-surface/95 dark:bg-sem-canvas/95 backdrop-blur-sm border border-sem-border px-4 py-2 hover:bg-sem-surface-muted rounded-full shadow-xs text-sm font-medium text-sem-fg-muted transition-colors"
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
                    <ConversationMessageListVirtual
                        ref="messageListVirtual"
                        :groups="selectedPeerChatDisplayGroupsOldestFirstAugmented"
                        :list-key="selectedPeer ? selectedPeer.destination_hash : ''"
                        :get-scroll-element="getMessagesScrollElement"
                        :cv="conversationViewerSelf"
                    />
                </template>
            </div>
        </div>
        <div
            v-if="!messagesViewportReady"
            class="absolute inset-0 z-20 bg-sem-surface pointer-events-none select-none overflow-hidden px-4 py-6 space-y-5"
            aria-hidden="true"
        >
            <div
                v-for="n in 8"
                :key="'msg-skel-' + n"
                class="flex"
                :class="n % 2 === 0 ? 'justify-end' : 'justify-start'"
            >
                <div
                    class="flex flex-col gap-1.5"
                    :class="[n % 2 === 0 ? 'items-end' : 'items-start', n % 3 === 0 ? 'w-2/5' : 'w-3/5']"
                >
                    <Skeleton variant="line" :root-class="n % 3 === 1 ? 'h-8 rounded-2xl' : 'h-6 rounded-2xl'" />
                    <Skeleton variant="line" root-class="w-1/3 h-2" />
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { ref } from "vue";
import ConversationMessageEntry from "./ConversationMessageEntry.vue";
import ConversationMessageListVirtual from "./ConversationMessageListVirtual.vue";
import Skeleton from "../Skeleton.vue";

const messagesScroll = ref(null);
const messageListVirtual = ref(null);

defineProps({
    useVirtualMessageList: {
        required: true,
        validator: (value) => value == null || typeof value === "boolean",
    },
    messagesViewportReady: {
        required: true,
        validator: (value) => value == null || typeof value === "boolean",
    },
    onMessagesScroll: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    selectedPeerChatItems: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    selectedPeer: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    composerContentPad: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    isLoadingPrevious: {
        required: true,
        validator: (value) => value == null || typeof value === "boolean",
    },
    hasMorePrevious: {
        required: true,
        validator: (value) => value == null || typeof value === "boolean",
    },
    loadPrevious: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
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
    getMessagesScrollElement: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
});

defineExpose({
    messagesScroll,
    messageListVirtual,
});
</script>
