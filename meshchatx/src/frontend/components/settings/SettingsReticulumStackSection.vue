<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <section
        v-show="showSection('reticulumStack')"
        data-settings-section="reticulumStack"
        class="settings-section break-inside-avoid"
    >
        <header class="settings-section__header">
            <div>
                <div class="settings-section__eyebrow">{{ $t("app.system") }}</div>
                <h2>{{ $t("app.reticulum_stack") }}</h2>
                <p>{{ $t("app.reticulum_stack_description") }}</p>
            </div>
        </header>
        <div class="settings-section__body space-y-4">
            <div class="grid grid-cols-1 gap-3">
                <button
                    type="button"
                    class="btn-maintenance border-sem-info dark:border-sem-info text-sem-info text-sem-info bg-sem-info/15 dark:bg-sem-info/15 hover:bg-sem-info/15 dark:hover:bg-sem-info/15 disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:bg-sem-info/15 dark:disabled:hover:bg-sem-info/15"
                    :disabled="reloadingRns"
                    @click="reloadRns"
                >
                    <div class="flex flex-col items-start text-left">
                        <div class="font-bold flex items-center gap-2">
                            <MaterialDesignIcon icon-name="restart" class="size-4" />
                            {{ $t("app.reload_rns") }}
                        </div>
                    </div>
                </button>
                <p
                    v-if="reloadRnsStatusMessage"
                    class="text-xs"
                    :class="reloadingRns ? 'text-sem-accent' : 'text-sem-fg-muted'"
                >
                    {{ reloadRnsStatusMessage }}
                </p>
            </div>
        </div>
    </section>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    showSection: {
        type: Function,
        required: true,
    },
    reloadingRns: {
        type: Boolean,
        required: true,
    },
    reloadRns: {
        type: Function,
        required: true,
    },
    reloadRnsStatusMessage: {
        validator: (value) => value == null || typeof value === "string",
    },
});
</script>
