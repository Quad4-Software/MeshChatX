<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <Teleport to="body">
        <RelayTranslateTargetBar
            v-model:translate-target-modal-value="translateTargetModalValue"
            v-model:relay-translate-auto="relayTranslateAuto"
            :translate-target-bar-open="translateTargetBarOpen"
            :translate-target-modal-context="translateTargetModalContext"
            :translate-target-select-options="translateTargetSelectOptions"
            :is-translate-target-modal-working="isTranslateTargetModalWorking"
            :on-relay-translate-bar-click-outside="onRelayTranslateBarClickOutside"
            :confirm-relay-translate="confirmRelayTranslate"
            :close-relay-translate-bar="closeRelayTranslateBar"
        />
    </Teleport>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import RelayTranslateTargetBar from "./RelayTranslateTargetBar.vue";

const translateTargetModalValue = defineModel("translateTargetModalValue", {
    validator: (value) => value == null || typeof value === "string",
});

const relayTranslateAuto = defineModel("relayTranslateAuto", {
    validator: (value) => value == null || typeof value === "boolean",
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
    onRelayTranslateBarClickOutside: { type: Function, required: true },
    confirmRelayTranslate: { type: Function, required: true },
    closeRelayTranslateBar: { type: Function, required: true },
});
</script>
