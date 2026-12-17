<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="isStrangerPeer && !strangerBannerDismissed && showUnknownContactBanner"
        class="mx-3 mt-2 mb-0 px-3 py-2 bg-sem-warning/5 border border-sem-warning rounded-lg flex flex-col gap-2 text-xs sm:flex-row sm:items-center"
    >
        <div class="flex items-center gap-2 min-w-0 flex-1">
            <MaterialDesignIcon icon-name="alert-circle-outline" class="w-4 h-4 text-sem-warning shrink-0" />
            <span class="flex-1 text-sem-warning">
                {{ $t("messages.stranger_banner_text") }}
            </span>
        </div>
        <div class="flex items-center gap-1.5 shrink-0 sm:justify-end">
            <button
                type="button"
                class="min-h-[36px] sm:min-h-0 flex-1 sm:flex-none px-2.5 py-1 text-xs font-medium rounded-md bg-sem-action-warning hover:bg-sem-action-warning-hover text-sem-action-warning-text transition-colors"
                @click="addStrangerAsContact"
            >
                {{ $t("messages.add_to_contacts") }}
            </button>
            <button
                type="button"
                class="min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs text-sem-warning hover:text-sem-warning dark:hover:text-sem-warning transition-colors"
                @click="strangerBannerDismissed = true"
            >
                {{ $t("messages.dismiss") }}
            </button>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const strangerBannerDismissed = defineModel("strangerBannerDismissed", {
    validator: (value) => value == null || typeof value === "boolean",
});

defineProps({
    isStrangerPeer: { type: Boolean, required: true },
    showUnknownContactBanner: { type: Boolean, required: true },
    addStrangerAsContact: { type: Function, required: true },
});
</script>
