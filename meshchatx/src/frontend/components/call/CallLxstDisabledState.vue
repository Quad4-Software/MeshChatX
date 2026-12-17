<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- LXST Disabled State -->
    <div v-if="config && !config.telephone_enabled" class="flex-1 flex flex-col items-center justify-center py-12 px-4">
        <div
            class="w-full max-w-md bg-sem-surface border border-sem-border rounded-2xl p-8 flex flex-col items-center text-center shadow-xl"
        >
            <div class="size-16 bg-sem-danger/10 rounded-full flex items-center justify-center mb-4">
                <MaterialDesignIcon icon-name="phone-off" class="size-8 text-sem-danger" />
            </div>
            <h2 class="text-xl font-bold text-sem-fg mb-2">
                {{ $t("call.lxst_disabled_title") }}
            </h2>
            <p class="text-sm text-sem-fg-muted mb-6">
                {{ $t("call.lxst_disabled_body") }}
            </p>
            <button
                type="button"
                class="primary-chip rounded-2xl! py-3! px-6! text-sm! focus-ring-sem"
                @click="updateConfig({ telephone_enabled: true })"
            >
                <MaterialDesignIcon icon-name="phone" class="size-5" />
                {{ $t("call.enable_lxst") }}
            </button>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    config: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    updateConfig: {
        type: Function,
        required: true,
    },
});
</script>
