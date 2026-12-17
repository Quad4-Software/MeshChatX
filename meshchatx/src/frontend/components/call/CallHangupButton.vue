<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- hangup/decline call -->
    <button
        type="button"
        class="w-full flex items-center justify-center gap-2 rounded-2xl bg-sem-action-danger py-4 text-sm font-bold text-sem-action-danger-text shadow-xl shadow-sem-danger/20 hover:bg-sem-action-danger-hover transition-all duration-200"
        @click="hangupCall"
    >
        <MaterialDesignIcon icon-name="phone-hangup" class="size-5 rotate-135" />
        <span>{{
            activeCall && activeCall.is_incoming && activeCall.status === 4 ? $t("call.decline") : $t("call.hangup")
        }}</span>
    </button>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    activeCall: {
        default: null,
        validator: (value) => value == null || typeof value === "object",
    },
    hangupCall: {
        type: Function,
        required: true,
    },
});
</script>
