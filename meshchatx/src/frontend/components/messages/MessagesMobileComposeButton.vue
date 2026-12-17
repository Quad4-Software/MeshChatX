<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <button
        v-if="!isPopoutMode && !destinationHash"
        type="button"
        class="sm:hidden fixed z-40 flex h-14 w-14 items-center justify-center rounded-full bg-sem-fg text-sem-canvas shadow-lg ring-1 ring-white/10 transition active:scale-95 right-[max(1rem,env(safe-area-inset-right,0px))] bottom-[max(1.25rem,env(safe-area-inset-bottom,0px))]"
        :title="$t('app.compose')"
        @click="openMobileCompose"
    >
        <MaterialDesignIcon icon-name="plus" class="size-7" />
    </button>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    isPopoutMode: { type: Boolean, required: true },
    destinationHash: {
        validator: (value) => value == null || typeof value === "string",
    },
    openMobileCompose: { type: Function, required: true },
});
</script>
