<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <Teleport to="body">
        <Transition
            enter-active-class="transition duration-200 ease-out"
            enter-from-class="opacity-0 translate-y-2"
            enter-to-class="opacity-100 translate-y-0"
            leave-active-class="transition duration-150 ease-in"
            leave-from-class="opacity-100 translate-y-0"
            leave-to-class="opacity-0 translate-y-2"
        >
            <ConversationTranslateTargetBar
                v-model:translate-target-modal-value="translateTargetModalValue"
                v-model:peer-translate-auto="peerTranslateAuto"
                :translate-target-bar-open="translateTargetBarOpen"
                :translate-target-modal-context="translateTargetModalContext"
                :translate-target-select-options="translateTargetSelectOptions"
                :is-translate-target-modal-working="isTranslateTargetModalWorking"
                :on-translate-target-bar-click-outside="onTranslateTargetBarClickOutside"
                :confirm-translate-target-modal="confirmTranslateTargetModal"
                :close-translate-target-modal="closeTranslateTargetModal"
            />
        </Transition>
    </Teleport>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import ConversationTranslateTargetBar from "./ConversationTranslateTargetBar.vue";

const translateTargetModalValue = defineModel("translateTargetModalValue", {
    validator: (value) => value == null || typeof value === "string",
});

const peerTranslateAuto = defineModel("peerTranslateAuto", {
    validator: (value) => value == null || typeof value === "boolean",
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
