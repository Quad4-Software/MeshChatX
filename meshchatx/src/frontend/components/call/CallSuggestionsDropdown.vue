<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Suggestions Dropdown -->
    <div
        v-if="isCallInputFocused && newCallSuggestions.length > 0"
        class="absolute z-50 left-0 right-0 mt-2 bg-sem-surface border border-sem-border rounded-xl shadow-xl animate-in fade-in slide-in-from-top-2 duration-200"
    >
        <div
            class="dropdown-caret absolute -top-[6px] left-5 border-t border-l border-sem-border"
            aria-hidden="true"
        ></div>
        <div class="max-h-[50dvh] overflow-y-auto rounded-xl">
            <div
                v-for="(suggestion, index) in newCallSuggestions"
                :key="suggestion.hash"
                class="px-4 py-2.5 flex items-center gap-3 cursor-pointer transition-colors"
                :class="[
                    index === selectedSuggestionIndex
                        ? 'bg-sem-info/10 text-sem-info'
                        : 'hover:bg-sem-surface-muted/50 text-sem-fg-muted',
                ]"
                @mousedown.prevent="selectSuggestion(suggestion)"
            >
                <div
                    class="shrink-0 size-8 rounded-full flex items-center justify-center text-xs"
                    :class="
                        suggestion.type === 'contact'
                            ? 'bg-sem-info/10 text-sem-info'
                            : 'bg-sem-surface-muted text-sem-fg-muted'
                    "
                >
                    <MaterialDesignIcon :icon-name="suggestion.icon" class="size-4" />
                </div>
                <div class="flex-1 min-w-0">
                    <div class="text-sm font-bold truncate">
                        {{ suggestion.name }}
                    </div>
                    <div
                        class="text-[10px] font-mono opacity-50 truncate hover:text-sem-accent transition-colors cursor-copy"
                        :title="suggestion.hash"
                        @mousedown.stop="copyHash(suggestion.hash)"
                    >
                        {{ formatDestinationHash(suggestion.hash) }}
                    </div>
                </div>
                <div
                    v-if="suggestion.type === 'contact'"
                    class="text-[10px] uppercase font-bold tracking-widest opacity-30"
                >
                    Contact
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    isCallInputFocused: {
        type: Boolean,
        required: true,
    },
    newCallSuggestions: {
        default: null,
        validator: (value) => value == null || Array.isArray(value),
    },
    selectedSuggestionIndex: {
        type: Number,
        required: true,
    },
    selectSuggestion: {
        type: Function,
        required: true,
    },
    copyHash: {
        type: Function,
        required: true,
    },
    formatDestinationHash: {
        type: Function,
        required: true,
    },
});
</script>
