<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="isComposeInputFocused && composeSuggestions.length > 0"
        class="absolute z-50 left-0 right-0 bottom-full mb-2 bg-sem-surface border border-sem-border rounded-xl shadow-lg"
    >
        <div
            class="dropdown-caret absolute -bottom-[6px] left-5 border-b border-r border-sem-border"
            aria-hidden="true"
        ></div>
        <div class="p-1 space-y-0.5 max-h-[50dvh] overflow-y-auto rounded-xl">
            <div
                v-for="(suggestion, index) in composeSuggestions"
                :key="suggestion.hash"
                class="px-3 py-2 flex items-center gap-3 cursor-pointer rounded-lg transition-colors"
                :class="[
                    index === selectedComposeSuggestionIndex
                        ? 'bg-sem-action-primary text-sem-action-primary-text'
                        : 'hover:bg-sem-surface-muted/50 text-sem-fg-muted',
                ]"
                @mousedown.prevent="selectComposeSuggestion(suggestion)"
            >
                <div
                    class="shrink-0 size-8 rounded-lg flex items-center justify-center"
                    :class="[
                        index === selectedComposeSuggestionIndex
                            ? 'bg-sem-surface/20'
                            : suggestion.type === 'contact'
                              ? 'bg-sem-info/15 text-sem-accent'
                              : 'bg-sem-surface-muted text-sem-fg-muted',
                    ]"
                >
                    <MaterialDesignIcon :icon-name="suggestion.icon" class="size-4" />
                </div>
                <div class="flex-1 min-w-0">
                    <div class="text-sm font-medium truncate">
                        {{ suggestion.name }}
                    </div>
                    <div class="text-[10px] font-mono opacity-60 truncate">
                        {{ formatDestinationHash(suggestion.hash) }}
                    </div>
                </div>
                <div v-if="suggestion.type === 'contact'" class="text-[10px] font-medium text-sem-fg-muted">
                    {{ $t("messages.contact_badge") }}
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    isComposeInputFocused: { type: Boolean, required: true },
    composeSuggestions: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    selectedComposeSuggestionIndex: {
        required: true,
        validator: (value) => value == null || typeof value === "number",
    },
    selectComposeSuggestion: { type: Function, required: true },
    formatDestinationHash: { type: Function, required: true },
});
</script>
