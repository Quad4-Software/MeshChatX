<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex items-start justify-between mb-2">
        <h3 class="font-semibold text-sem-fg text-sm">
            {{ $t("map.onboarding_title") }}
        </h3>
        <button class="text-sem-fg-muted hover:text-sem-fg" @click="dismissOnboardingTooltip">
            <MaterialDesignIcon icon-name="close" class="size-4" />
        </button>
    </div>
    <p class="text-sm text-sem-fg-muted mb-3">
        {{ $t("map.onboarding_text") }}
    </p>
    <button
        class="w-full px-3 py-2 bg-sem-info hover:bg-sem-action-primary text-sem-action-primary-text rounded-lg transition-colors text-sm font-medium"
        @click="dismissOnboardingTooltip"
    >
        {{ $t("map.onboarding_got_it") }}
    </button>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    dismissOnboardingTooltip: {
        type: Function,
        required: true,
    },
});
</script>
