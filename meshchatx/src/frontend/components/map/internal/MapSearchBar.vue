<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div v-click-outside="{ handler: closeResults, isActive: outsideDismiss }" class="relative">
        <div
            :class="
                compact
                    ? 'flex items-center h-9 bg-sem-surface rounded-lg border border-sem-border ring-0'
                    : 'flex items-center bg-sem-surface rounded-xl shadow-2xl border-0 ring-0'
            "
        >
            <input
                ref="inputEl"
                :value="modelValue"
                type="text"
                :class="
                    compact
                        ? 'flex-1 min-w-0 h-9 px-2.5 py-0 bg-transparent text-sem-fg placeholder-gray-400 focus:outline-hidden focus:ring-0 border-0 text-sm'
                        : 'flex-1 px-4 py-2.5 bg-transparent text-sem-fg placeholder-gray-400 focus:outline-hidden focus:ring-0 border-0 text-sm'
                "
                :placeholder="placeholder || $t('map.search_placeholder')"
                @input="onInput"
                @keydown.enter="emit('search')"
                @focus="emit('focus')"
            />
            <button
                v-if="modelValue"
                type="button"
                :class="
                    compact
                        ? 'p-1.5 text-sem-fg-muted hover:text-sem-fg transition-colors'
                        : 'p-2 text-sem-fg-muted hover:text-sem-fg transition-colors'
                "
                @click="emit('clear')"
            >
                <MaterialDesignIcon icon-name="close" :class="compact ? 'size-4' : 'size-[18px]'" />
            </button>
            <button
                type="button"
                :class="
                    compact
                        ? 'p-1.5 mr-0.5 text-sem-info hover:text-sem-info disabled:text-sem-fg-secondary transition-colors'
                        : 'p-2 mr-1 text-sem-info hover:text-sem-info disabled:text-sem-fg-secondary transition-colors'
                "
                :disabled="!modelValue || searching"
                @click="emit('search')"
            >
                <MaterialDesignIcon
                    :icon-name="searching ? 'loading' : 'magnify'"
                    :class="[compact ? 'size-4' : 'size-5', { 'animate-spin': searching }]"
                />
            </button>
        </div>

        <div
            v-if="showResults && (searching || results.length > 0 || error)"
            class="absolute top-full left-0 right-0 mt-2 z-40"
        >
            <div
                class="dropdown-caret pointer-events-none absolute -top-[5px] border-t border-l border-sem-border"
                :class="compact ? 'right-3' : 'right-4'"
                aria-hidden="true"
            ></div>
            <div class="bg-sem-surface rounded-xl shadow-2xl border border-sem-border overflow-y-auto max-h-64">
                <div
                    v-if="searching && results.length === 0 && !error"
                    class="p-4 text-sm text-sem-fg-muted flex items-center gap-2"
                >
                    <MaterialDesignIcon icon-name="loading" class="size-4 animate-spin" />
                    {{ $t("map.searching") }}
                </div>
                <div v-if="error" class="p-4 text-sm text-sem-danger flex items-center gap-2">
                    <MaterialDesignIcon icon-name="alert-circle" class="size-4" />
                    {{ error }}
                </div>
                <button
                    v-for="(result, index) in results"
                    :key="index"
                    type="button"
                    class="w-full px-4 py-3 text-left hover:bg-sem-surface-muted/50 border-b border-sem-border dark:border-sem-border last:border-b-0 transition-all"
                    @mousedown.prevent
                    @click="emit('select', result)"
                >
                    <div class="font-bold text-sem-fg text-sm">{{ result.display_name }}</div>
                    <div class="text-[10px] text-sem-fg-muted mt-0.5 font-bold uppercase tracking-wider">
                        {{ result.type }}
                    </div>
                </button>
                <div v-if="results.length > 0" class="px-4 py-2 text-[10px] text-sem-fg-muted">
                    ©
                    <a
                        href="https://www.openstreetmap.org/copyright"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="underline"
                        >OpenStreetMap</a
                    >
                    contributors
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import MaterialDesignIcon from "../../MaterialDesignIcon.vue";

withDefaults(
    defineProps<{
        modelValue?: string;
        results?: any[];
        error?: string | null;
        searching?: boolean;
        showResults?: boolean;
        placeholder?: string;
        compact?: boolean;
        outsideDismiss?: boolean;
    }>(),
    {
        modelValue: "",
        results: () => [],
        error: null,
        searching: false,
        showResults: false,
        placeholder: "",
        compact: false,
        outsideDismiss: true,
    }
);

const emit = defineEmits<{
    "update:modelValue": [value: string];
    input: [event: Event];
    search: [];
    clear: [];
    focus: [];
    blur: [];
    select: [result: any];
}>();

function closeResults() {
    emit("blur");
}

function onInput(event: Event) {
    emit("update:modelValue", (event.target as HTMLInputElement).value);
    emit("input", event);
}
</script>
