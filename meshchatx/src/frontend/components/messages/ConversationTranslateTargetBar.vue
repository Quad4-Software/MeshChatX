<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-show="translateTargetBarOpen && translateTargetModalContext?.type === 'bubble'"
        v-click-outside="{
            handler: onTranslateTargetBarClickOutside,
            capture: true,
        }"
        class="translate-bubble-bar fixed z-200 w-[min(calc(100%-1.25rem),24rem)] left-1/2 -translate-x-1/2 bottom-4 sm:bottom-5 pb-[max(0.25rem,env(safe-area-inset-bottom))] pointer-events-auto"
    >
        <div
            class="flex flex-col gap-2 rounded-2xl border border-sem-info/20 bg-sem-surface/95 dark:bg-sem-surface/95 backdrop-blur-md shadow-xl shadow-sem-info/5 dark:shadow-black/30 px-3 py-2.5"
        >
            <div class="flex items-center gap-1.5 text-sem-info">
                <MaterialDesignIcon icon-name="translate" class="size-4 shrink-0" />
                <span class="text-sm font-semibold leading-none">{{ $t("messages.translate_select_target") }}</span>
            </div>
            <div class="flex flex-wrap sm:flex-nowrap items-stretch gap-2">
                <select
                    v-model="translateTargetModalValue"
                    class="flex-1 min-w-0 min-h-[2.5rem] text-sm rounded-lg border border-sem-border/90 bg-sem-surface/90 px-2.5 py-1.5 text-sem-fg"
                    :aria-label="$t('messages.translate_select_target')"
                >
                    <option v-for="opt in translateTargetSelectOptions" :key="`b-${opt.value}`" :value="opt.value">
                        {{ opt.label }}
                    </option>
                </select>
                <div class="flex items-center gap-1.5 w-full sm:w-auto justify-end sm:justify-start">
                    <button
                        type="button"
                        class="primary-chip text-xs px-3.5 py-2"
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
                        class="p-2 rounded-lg text-sem-fg-muted hover:bg-sem-fg/5 dark:hover:bg-sem-canvas/10"
                        :title="$t('common.close')"
                        :disabled="isTranslateTargetModalWorking"
                        @click="closeTranslateTargetModal"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-4" />
                    </button>
                </div>
            </div>
            <label class="flex items-center gap-2 text-xs text-sem-fg-muted select-none">
                <input
                    v-model="peerTranslateAuto"
                    type="checkbox"
                    class="h-3.5 w-3.5 rounded border-sem-border/90 accent-sem-info"
                />
                {{ $t("messages.translate_auto_conversation") }}
            </label>
            <p v-if="!translateTargetSelectOptions.length" class="text-xs text-sem-warning -mt-0.5">
                {{ $t("messages.translate_no_languages") }}
            </p>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const translateTargetModalValue = defineModel("translateTargetModalValue", {
    type: String,
    default: "en",
});

const peerTranslateAuto = defineModel("peerTranslateAuto", {
    type: Boolean,
    default: false,
});

defineProps({
    translateTargetBarOpen: { type: Boolean, required: true },
    translateTargetModalContext: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    translateTargetSelectOptions: { type: Array, required: true },
    isTranslateTargetModalWorking: { type: Boolean, required: true },
    onTranslateTargetBarClickOutside: { type: Function, required: true },
    confirmTranslateTargetModal: { type: Function, required: true },
    closeTranslateTargetModal: { type: Function, required: true },
});
</script>
