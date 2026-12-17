<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="w-full max-w-xl">
        <div class="relative group">
            <ConversationComposeAddressIcon />
            <input
                id="compose-input"
                ref="composeInput"
                v-model="composeAddress"
                :readonly="isTranslatingMessage"
                type="text"
                class="w-full bg-sem-surface border border-sem-border text-sem-fg text-sm rounded-xl focus:ring-2 focus:ring-sem-focus/30 focus:border-sem-focus pl-10 pr-4 py-2.5 transition-colors placeholder:text-sem-fg-muted dark:placeholder:text-sem-fg-muted"
                :placeholder="$t('messages.compose_address_placeholder')"
                @keydown.enter.exact.prevent="onComposeEnterPressed"
                @keydown.up.prevent="handleComposeInputUp"
                @keydown.down.prevent="handleComposeInputDown"
                @focus="isComposeInputFocused = true"
                @blur="onComposeInputBlur"
            />

            <ConversationComposeSuggestions
                :is-compose-input-focused="isComposeInputFocused"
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

import { ref } from "vue";
import ConversationComposeAddressIcon from "./ConversationComposeAddressIcon.vue";
import ConversationComposeSuggestions from "./ConversationComposeSuggestions.vue";

const composeAddress = defineModel("composeAddress", {
    validator: (value) => value == null || typeof value === "string",
});
const isComposeInputFocused = defineModel("isComposeInputFocused", {
    validator: (value) => value == null || typeof value === "boolean",
});

const composeInput = ref(null);

defineProps({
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
</script>
