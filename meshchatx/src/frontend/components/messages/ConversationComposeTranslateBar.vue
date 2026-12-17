<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- inline translate: target language (compose) -->
    <div
        v-show="translateTargetBarOpen && translateTargetModalContext?.type === 'compose'"
        class="mt-2 flex flex-wrap items-stretch sm:items-center gap-2 rounded-xl border border-sem-info/20 bg-sem-info/5 px-2.5 py-2"
    >
        <MaterialDesignIcon icon-name="translate" class="size-4 text-sem-info shrink-0 self-center" />
        <label class="text-xs font-semibold text-sem-info shrink-0 self-center">{{
            $t("messages.translate_select_target")
        }}</label>
        <select
            v-model="translateTargetModalValue"
            class="flex-1 min-w-0 min-h-[2.25rem] sm:min-h-0 text-sm rounded-lg border border-sem-border/90 bg-sem-surface px-2.5 py-1.5 text-sem-fg"
            :aria-label="$t('messages.translate_select_target')"
        >
            <option v-for="opt in translateTargetSelectOptions" :key="`c-${opt.value}`" :value="opt.value">
                {{ opt.label }}
            </option>
        </select>
        <button
            type="button"
            class="primary-chip text-xs px-3.5 py-1.5 shrink-0"
            :disabled="!translateTargetSelectOptions.length || isTranslateTargetModalWorking"
            @click="confirmTranslateTargetModal"
        >
            <span
                v-if="isTranslateTargetModalWorking"
                class="inline-block w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin align-[-0.1em] mr-1.5"
            ></span>
            {{ $t("translator.translate") }}
        </button>
        <button
            type="button"
            class="p-1.5 shrink-0 rounded-lg text-sem-fg-muted hover:bg-sem-fg/5 dark:hover:bg-sem-canvas/10 self-center"
            :title="$t('common.close')"
            :disabled="isTranslateTargetModalWorking"
            @click="closeTranslateTargetModal"
        >
            <MaterialDesignIcon icon-name="close" class="size-4" />
        </button>
        <p v-if="!translateTargetSelectOptions.length" class="w-full text-xs text-sem-warning -mt-0.5">
            {{ $t("messages.translate_no_languages") }}
        </p>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const translateTargetModalValue = defineModel("translateTargetModalValue", {
    type: String,
    default: "en",
});

defineProps({
    translateTargetBarOpen: { type: Boolean, required: true },
    translateTargetModalContext: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    translateTargetSelectOptions: { type: Array, required: true },
    isTranslateTargetModalWorking: { type: Boolean, required: true },
    confirmTranslateTargetModal: { type: Function, required: true },
    closeTranslateTargetModal: { type: Function, required: true },
});
</script>
