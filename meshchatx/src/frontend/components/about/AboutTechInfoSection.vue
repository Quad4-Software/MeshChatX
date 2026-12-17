<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Advanced Tech Info -->
    <div v-if="!appInfo" class="about-section h-[42rem] animate-pulse" aria-hidden="true" />
    <div v-if="appInfo" class="about-section">
        <div class="text-xs font-black text-sem-accent uppercase tracking-[0.2em] mb-6 flex items-center gap-2">
            <MaterialDesignIcon icon-name="server" class="size-3.5" />
            {{ $t("about.environment_information") }}
        </div>
        <div class="grid gap-8 sm:grid-cols-2 text-sm min-w-0">
            <div>
                <div class="glass-label text-[10px]! mb-2 opacity-50">
                    {{ $t("about.reticulum_config") }}
                </div>
                <div
                    class="monospace-field bg-sem-surface-muted! dark:bg-sem-surface! break-all text-[11px] p-3! rounded-xl border border-sem-border"
                >
                    {{ appInfo.reticulum_config_path || $t("about.path_unknown") }}
                </div>
                <button
                    v-if="isDesktop"
                    type="button"
                    class="secondary-chip mt-3 px-3! py-1! text-[10px]!"
                    @click="showReticulumConfigFile"
                >
                    <MaterialDesignIcon icon-name="folder-open" class="size-3.5 shrink-0" />
                    {{ $t("about.reveal_config_file") }}
                </button>
            </div>
            <div>
                <div class="glass-label text-[10px]! mb-2 opacity-50">
                    {{ $t("about.database_path") }}
                </div>
                <div
                    class="monospace-field bg-sem-surface-muted! dark:bg-sem-surface! break-all text-[11px] p-3! rounded-xl border border-sem-border"
                >
                    {{ appInfo.database_path || $t("about.path_unknown") }}
                </div>
                <button
                    v-if="isDesktop"
                    type="button"
                    class="secondary-chip mt-3 px-3! py-1! text-[10px]!"
                    @click="showDatabaseFile"
                >
                    <MaterialDesignIcon icon-name="database-search" class="size-3.5 shrink-0" />
                    {{ $t("about.reveal_database_file") }}
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    appInfo: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
        default: null,
    },
    isDesktop: {
        type: Boolean,
        required: true,
    },
    showReticulumConfigFile: {
        type: Function,
        required: true,
    },
    showDatabaseFile: {
        type: Function,
        required: true,
    },
});
</script>
