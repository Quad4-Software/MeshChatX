<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-show="translateTargetBarOpen && translateTargetModalContext?.type === 'compose'"
        class="mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-sem-info/20 bg-sem-info/5 px-2.5 py-2"
    >
        <MaterialDesignIcon icon-name="translate" class="size-4 shrink-0 text-sem-info" />
        <label class="shrink-0 text-xs font-semibold text-sem-info">{{ $t("messages.translate_select_target") }}</label>
        <select
            v-model="translateTargetModalValue"
            class="min-h-[2.25rem] min-w-0 flex-1 rounded-lg border border-sem-border/90 bg-sem-surface px-2.5 py-1.5 text-sm text-sem-fg"
            :aria-label="$t('messages.translate_select_target')"
        >
            <option v-for="opt in translateTargetSelectOptions" :key="`relay-compose-${opt.value}`" :value="opt.value">
                {{ opt.label }}
            </option>
        </select>
        <button
            type="button"
            class="primary-chip shrink-0 px-3.5 py-1.5 text-xs"
            :disabled="!translateTargetSelectOptions.length || isTranslateTargetModalWorking"
            @click="confirmRelayTranslate"
        >
            {{ $t("translator.translate") }}
        </button>
        <button
            type="button"
            class="shrink-0 rounded-lg p-1.5 text-sem-fg-muted hover:bg-sem-fg/5"
            :title="$t('common.close')"
            :disabled="isTranslateTargetModalWorking"
            @click="closeRelayTranslateBar()"
        >
            <MaterialDesignIcon icon-name="close" class="size-4" />
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const translateTargetModalValue = defineModel("translateTargetModalValue", {
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
    translateTargetBarOpen: { type: Boolean, required: true },
    translateTargetModalContext: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    translateTargetSelectOptions: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    isTranslateTargetModalWorking: { type: Boolean, required: true },
    confirmRelayTranslate: { type: Function, required: true },
    closeRelayTranslateBar: { type: Function, required: true },
});
</script>
