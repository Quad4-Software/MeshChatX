<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- Step 5: Propagation Mode -->
    <div key="page-step5-prop" class="tutorial-step max-w-3xl">
        <header class="tutorial-step-header">
            <div class="tutorial-step-icon">
                <MaterialDesignIcon icon-name="bullseye" class="size-6" />
            </div>
            <div class="min-w-0">
                <h2 class="tutorial-step-title">{{ $t("tutorial.propagation") }}</h2>
                <p class="tutorial-step-desc">{{ $t("tutorial.propagation_desc") }}</p>
            </div>
        </header>

        <div class="tutorial-card mx-auto w-full max-w-xl text-center">
            <div
                class="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-sem-accent/10 text-sem-accent"
            >
                <MaterialDesignIcon icon-name="server-network" class="size-6" />
            </div>
            <div class="text-base font-bold text-sem-fg">
                {{ $t("tutorial.propagation_question") }}
            </div>
            <p class="mt-1.5 text-sm text-sem-fg-muted">{{ $t("tutorial.propagation_auto") }}</p>
            <div class="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                <button
                    type="button"
                    class="tutorial-action-btn tutorial-action-btn-primary w-full sm:w-auto"
                    :disabled="tutorialNavBusy"
                    @click="enableAutoPropagation"
                >
                    <MaterialDesignIcon v-if="savingPropagation" icon-name="loading" class="size-4 animate-spin" />
                    {{ $t("tutorial.propagation_enable_auto") }}
                </button>
                <button
                    type="button"
                    class="tutorial-action-btn tutorial-action-btn-secondary w-full sm:w-auto"
                    :disabled="tutorialNavBusy"
                    @click="nextStep"
                >
                    {{ $t("tutorial.propagation_skip_auto") }}
                </button>
            </div>
            <div class="mt-5 border-t border-sem-border pt-4 text-left">
                <div class="text-sm font-bold text-sem-fg">
                    {{ $t("tutorial.propagation_manual") }}
                </div>
                <p class="mt-1 text-xs leading-relaxed text-sem-fg-muted">
                    {{ $t("tutorial.propagation_manual_desc") }}
                </p>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    tutorialNavBusy: {
        type: Boolean,
        required: true,
    },
    savingPropagation: {
        type: Boolean,
        required: true,
    },
    enableAutoPropagation: {
        type: Function,
        required: true,
    },
    nextStep: {
        type: Function,
        required: true,
    },
});
</script>
