<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Database Health -->
    <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between mb-8">
        <div class="text-xs font-black text-sem-accent uppercase tracking-[0.2em] flex items-center gap-2">
            <MaterialDesignIcon icon-name="database-cog" class="size-3.5" />
            {{ $t("about.database_health_maintenance") }}
        </div>
        <div class="flex flex-wrap gap-2 w-full md:w-auto">
            <button
                type="button"
                class="secondary-chip px-4! py-1.5! text-xs! min-h-[44px] sm:min-h-0"
                :disabled="databaseActionInProgress || healthLoading"
                @click="getDatabaseHealth(true)"
            >
                <MaterialDesignIcon icon-name="refresh" class="size-3.5 shrink-0" />
                <span v-if="healthLoading">{{ $t("common.loading") }}</span>
                <span v-else>{{ $t("common.refresh") }}</span>
            </button>
            <button
                type="button"
                class="primary-chip px-4! py-1.5! text-xs!"
                :disabled="databaseActionInProgress"
                @click="vacuumDatabase"
            >
                <MaterialDesignIcon icon-name="broom" class="size-3.5 shrink-0" />
                {{ $t("common.vacuum") }}
            </button>
            <button
                type="button"
                class="primary-chip px-4! py-1.5! text-xs!"
                :disabled="databaseActionInProgress"
                @click="runAutoRecover"
            >
                <MaterialDesignIcon icon-name="auto-fix" class="size-3.5 shrink-0" />
                {{ $t("common.auto_recover") }}
            </button>
            <button
                type="button"
                class="danger-chip px-4! py-1.5! text-xs!"
                :disabled="databaseActionInProgress"
                @click="runRecovery"
            >
                <MaterialDesignIcon icon-name="medical-bag" class="size-3.5 shrink-0" />
                {{ $t("about.recovery") }}
            </button>
        </div>
    </div>

    <div v-if="databaseHealth" class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6 lg:gap-8 mb-8">
        <div class="py-3 px-2 sm:p-4 border-b border-sem-border/60 md:border md:rounded-xl">
            <div
                class="text-[9px] font-black text-sem-fg-muted dark:text-sem-fg-secondary uppercase tracking-[0.2em] mb-2 leading-none"
            >
                {{ $t("about.integrity") }}
            </div>
            <div
                :class="[databaseHealth.quick_check === 'ok' ? 'text-sem-success' : 'text-sem-danger']"
                class="text-lg font-black uppercase tracking-tight"
            >
                {{ databaseHealth.quick_check }}
            </div>
        </div>
        <div class="py-3 px-2 sm:p-4 border-b border-sem-border/60 md:border md:rounded-xl">
            <div
                class="text-[9px] font-black text-sem-fg-muted dark:text-sem-fg-secondary uppercase tracking-[0.2em] mb-2 leading-none"
            >
                {{ $t("about.journal_short") }}
            </div>
            <div class="text-lg font-black uppercase text-sem-accent tracking-tight">
                {{ databaseHealth.journal_mode }}
            </div>
        </div>
        <div class="py-3 px-2 sm:p-4 border-b border-sem-border/60 md:border md:rounded-xl">
            <div
                class="text-[9px] font-black text-sem-fg-muted dark:text-sem-fg-secondary uppercase tracking-[0.2em] mb-2 leading-none"
            >
                {{ $t("about.page_count_label") }}
            </div>
            <div class="text-lg font-black font-mono tracking-tight tabular-nums">
                {{ databaseHealth.page_count }}
            </div>
        </div>
        <div class="py-3 px-2 sm:p-4 border-b border-sem-border/60 md:border md:rounded-xl">
            <div
                class="text-[9px] font-black text-sem-fg-muted dark:text-sem-fg-secondary uppercase tracking-[0.2em] mb-2 leading-none"
            >
                {{ $t("about.free_space") }}
            </div>
            <div class="text-lg font-black text-sem-warning tracking-tight tabular-nums">
                {{ formatBytes(databaseHealth.estimated_free_bytes) }}
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    databaseActionInProgress: {
        type: Boolean,
        required: true,
    },
    healthLoading: {
        type: Boolean,
        required: true,
    },
    getDatabaseHealth: {
        type: Function,
        required: true,
    },
    vacuumDatabase: {
        type: Function,
        required: true,
    },
    runAutoRecover: {
        type: Function,
        required: true,
    },
    runRecovery: {
        type: Function,
        required: true,
    },
    databaseHealth: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
        default: null,
    },
    formatBytes: {
        type: Function,
        required: true,
    },
});
</script>
