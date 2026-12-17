<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-show="translateTargetBarOpen && translateTargetModalContext?.type === 'bubble'"
        v-click-outside="{
            handler: onRelayTranslateBarClickOutside,
            capture: true,
        }"
        class="fixed bottom-4 left-1/2 z-200 w-[min(calc(100%-1.25rem),24rem)] -translate-x-1/2 pb-[max(0.25rem,env(safe-area-inset-bottom))] pointer-events-auto sm:bottom-5"
    >
        <div
            class="flex flex-col gap-2 rounded-2xl border border-sem-info/20 bg-sem-surface/95 px-3 py-2.5 shadow-xl backdrop-blur-md"
        >
            <div class="flex items-center gap-1.5 text-sem-info">
                <MaterialDesignIcon icon-name="translate" class="size-4 shrink-0" />
                <span class="text-sm font-semibold leading-none">{{ $t("messages.translate_select_target") }}</span>
            </div>
            <div class="flex flex-wrap items-stretch gap-2 sm:flex-nowrap">
                <select
                    v-model="translateTargetModalValue"
                    class="min-h-[2.5rem] min-w-0 flex-1 rounded-lg border border-sem-border/90 bg-sem-surface/90 px-2.5 py-1.5 text-sm text-sem-fg"
                    :aria-label="$t('messages.translate_select_target')"
                >
                    <option
                        v-for="opt in translateTargetSelectOptions"
                        :key="`relay-bubble-${opt.value}`"
                        :value="opt.value"
                    >
                        {{ opt.label }}
                    </option>
                </select>
                <button
                    type="button"
                    class="primary-chip px-3.5 py-2 text-xs"
                    :disabled="!translateTargetSelectOptions.length || isTranslateTargetModalWorking"
                    @click="confirmRelayTranslate"
                >
                    {{ $t("translator.translate") }}
                </button>
                <button
                    type="button"
                    class="rounded-lg p-2 text-sem-fg-muted hover:bg-sem-fg/5"
                    :title="$t('common.close')"
                    :disabled="isTranslateTargetModalWorking"
                    @click="closeRelayTranslateBar()"
                >
                    <MaterialDesignIcon icon-name="close" class="size-4" />
                </button>
            </div>
            <label class="flex select-none items-center gap-2 text-xs text-sem-fg-muted">
                <input
                    v-model="relayTranslateAuto"
                    type="checkbox"
                    class="h-3.5 w-3.5 rounded border-sem-border/90 accent-sem-info"
                />
                {{ $t("messages.translate_auto_conversation") }}
            </label>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const translateTargetModalValue = defineModel("translateTargetModalValue", {
    type: String,
    default: "",
});

const relayTranslateAuto = defineModel("relayTranslateAuto", {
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
    onRelayTranslateBarClickOutside: { type: Function, required: true },
    confirmRelayTranslate: { type: Function, required: true },
    closeRelayTranslateBar: { type: Function, required: true },
});
</script>
