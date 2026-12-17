<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- no peer selected -->
    <div class="flex flex-col h-full overflow-y-auto bg-sem-canvas/50">
        <div class="max-w-2xl mx-auto w-full px-4 py-8 sm:py-10 flex flex-col items-center">
            <ConversationEmptyHeading />

            <ConversationEmptyActions
                :focus-compose-input="focusComposeInput"
                :sync-propagation-node="syncPropagationNode"
                :propagation-sync-overlay-icon="propagationSyncOverlayIcon"
                :is-syncing-propagation-node="isSyncingPropagationNode"
                :propagation-sync-result="propagationSyncResult"
                :copy-my-address="copyMyAddress"
            />

            <ConversationLatestList
                :latest-conversations="latestConversations"
                :format-time-ago="formatTimeAgo"
                @update:selected-peer="$emit('update:selectedPeer', $event)"
            />

            <ConversationComposeAddressField
                v-model:compose-address="composeAddress"
                v-model:is-compose-input-focused="isComposeInputFocused"
                :is-translating-message="isTranslatingMessage"
                :on-compose-enter-pressed="onComposeEnterPressed"
                :handle-compose-input-up="handleComposeInputUp"
                :handle-compose-input-down="handleComposeInputDown"
                :on-compose-input-blur="onComposeInputBlur"
                :compose-suggestions="composeSuggestions"
                :selected-compose-suggestion-index="selectedComposeSuggestionIndex"
                :select-compose-suggestion="selectComposeSuggestion"
                :format-destination-hash="formatDestinationHash"
            />
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import ConversationEmptyActions from "./ConversationEmptyActions.vue";
import ConversationEmptyHeading from "./ConversationEmptyHeading.vue";
import ConversationLatestList from "./ConversationLatestList.vue";
import ConversationComposeAddressField from "./ConversationComposeAddressField.vue";

const composeAddress = defineModel("composeAddress", {
    validator: (value) => value == null || typeof value === "string",
});
const isComposeInputFocused = defineModel("isComposeInputFocused", {
    validator: (value) => value == null || typeof value === "boolean",
});

defineProps({
    focusComposeInput: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    syncPropagationNode: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    propagationSyncOverlayIcon: {
        validator: (value) => value == null || typeof value === "string",
    },
    isSyncingPropagationNode: {
        required: true,
        validator: (value) => value == null || typeof value === "boolean",
    },
    propagationSyncResult: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    copyMyAddress: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    latestConversations: {
        required: true,
        validator: (value) => value == null || Array.isArray(value),
    },
    formatTimeAgo: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    isTranslatingMessage: {
        required: true,
        validator: (value) => value == null || typeof value === "boolean",
    },
    onComposeEnterPressed: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    handleComposeInputUp: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    handleComposeInputDown: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    onComposeInputBlur: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    composeSuggestions: {
        required: true,
        validator: (value) => value == null || Array.isArray(value),
    },
    selectedComposeSuggestionIndex: {
        required: true,
        validator: (value) => value == null || typeof value === "number",
    },
    selectComposeSuggestion: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    formatDestinationHash: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
});

defineEmits(["update:selectedPeer"]);
</script>
