<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- Footer navigation (pinned below the scroll area) -->
    <div
        class="shrink-0 border-t border-sem-border bg-sem-surface px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6"
    >
        <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <button
                v-if="currentStep > 1 && currentStep < totalSteps"
                type="button"
                class="tutorial-action-btn tutorial-action-btn-secondary"
                :disabled="tutorialNavBusy"
                @click="previousStep"
            >
                <MaterialDesignIcon icon-name="arrow-left" class="size-4 shrink-0" />
                {{ $t("tutorial.back") }}
            </button>
            <div v-else></div>

            <div class="flex items-center gap-2">
                <button
                    v-if="currentStep < totalSteps"
                    type="button"
                    class="tutorial-action-btn tutorial-action-btn-ghost"
                    :disabled="tutorialNavBusy"
                    @click="skipTutorial"
                >
                    {{ $t("tutorial.skip_setup") }}
                </button>

                <button
                    v-if="showFooterContinue"
                    type="button"
                    class="tutorial-action-btn tutorial-action-btn-primary"
                    :disabled="
                        tutorialNavBusy || (currentStep === 2 && identityMode === 'import' && !hasIdentityImportInput)
                    "
                    @click="handlePrimaryAction"
                >
                    {{ $t("tutorial.continue") }}
                    <MaterialDesignIcon icon-name="arrow-right" class="size-4 shrink-0" />
                </button>

                <button
                    v-else-if="currentStep === totalSteps"
                    type="button"
                    class="tutorial-action-btn tutorial-action-btn-success"
                    :disabled="finishingTutorial || tutorialNavBusy"
                    @click="finishTutorial"
                >
                    {{ $t("tutorial.finish_setup") }}
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    currentStep: {
        type: Number,
        required: true,
    },
    totalSteps: {
        type: Number,
        required: true,
    },
    tutorialNavBusy: {
        type: Boolean,
        required: true,
    },
    previousStep: {
        type: Function,
        required: true,
    },
    skipTutorial: {
        type: Function,
        required: true,
    },
    showFooterContinue: {
        type: Boolean,
        required: true,
    },
    identityMode: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    hasIdentityImportInput: {
        type: Boolean,
        required: true,
    },
    handlePrimaryAction: {
        type: Function,
        required: true,
    },
    finishingTutorial: {
        type: Boolean,
        required: true,
    },
    finishTutorial: {
        type: Function,
        required: true,
    },
});
</script>
