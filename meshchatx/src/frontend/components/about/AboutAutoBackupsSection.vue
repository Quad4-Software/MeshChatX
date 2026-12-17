<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Auto Backups -->
    <div class="space-y-6">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div class="space-y-1">
                <div class="font-black text-sem-fg text-sm tracking-tight flex items-center gap-2">
                    <MaterialDesignIcon icon-name="history" class="size-4 text-sem-accent" />
                    {{ $t("about.automatic_backups_title") }}
                </div>
                <div class="text-xs text-sem-fg-muted">
                    {{ $t("about.automatic_backups_desc") }}
                </div>
            </div>
        </div>

        <div v-if="autoBackups && autoBackups.length > 0" class="space-y-4">
            <div class="grid gap-3 sm:grid-cols-2">
                <div
                    v-for="backup in autoBackups"
                    :key="backup.path"
                    class="flex items-center justify-between gap-2 py-3 sm:p-4 border-b border-sem-border/60 last:border-0 sm:border sm:rounded-lg sm:bg-black/2 dark:sm:bg-white/2 transition-colors"
                >
                    <div class="flex flex-col min-w-0">
                        <span class="font-black text-sem-fg text-xs truncate">{{ backup.name }}</span>
                        <span class="text-[10px] font-bold text-sem-fg-muted mt-1 tabular-nums"
                            >{{ formatBytes(backup.size) }} • {{ Utils.formatTimeAgo(backup.created_at) }}</span
                        >
                    </div>
                    <div class="flex gap-2 shrink-0">
                        <button
                            type="button"
                            class="primary-chip p-1.5!"
                            :aria-label="$t('about.snapshot_download')"
                            :title="$t('about.snapshot_download')"
                            @click="downloadBackupFile(backup.name)"
                        >
                            <MaterialDesignIcon icon-name="download" class="size-4" />
                        </button>
                        <button
                            type="button"
                            class="secondary-chip px-3! py-1! text-[10px]!"
                            @click="restoreFromSnapshot(backup.path)"
                        >
                            {{ $t("about.snapshot_restore") }}
                        </button>
                        <button
                            type="button"
                            class="danger-chip px-3! py-1! text-[10px]!"
                            @click="deleteBackup(backup.name)"
                        >
                            <MaterialDesignIcon icon-name="delete" class="size-3" />
                        </button>
                    </div>
                </div>
            </div>

            <div
                v-if="autoBackups.some((b) => b.name.includes('SUSPICIOUS'))"
                class="mt-4 p-3 rounded-xl bg-sem-warning/15 dark:bg-sem-warning/15 border border-sem-warning dark:border-sem-warning text-xs text-sem-warning flex items-start gap-2"
            >
                <MaterialDesignIcon icon-name="alert" class="size-4 shrink-0 mt-0.5" />
                <span
                    >Suspicious backups are created when the database size or message count drops unexpectedly compared
                    to the last known baseline, usually after a crash, corruption, or deletion. They are kept
                    automatically so you can inspect or restore from them.</span
                >
            </div>

            <!-- Backups Pagination -->
            <div v-if="autoBackupsTotal > autoBackupsLimit" class="flex items-center justify-between px-2">
                <div class="text-[10px] font-black text-sem-fg-muted uppercase tracking-widest">
                    {{
                        $t("about.pagination_page_of", {
                            current: Math.floor(autoBackupsOffset / autoBackupsLimit) + 1,
                            total: Math.ceil(autoBackupsTotal / autoBackupsLimit),
                        })
                    }}
                </div>
                <div class="flex gap-2">
                    <button
                        class="secondary-chip p-1.5! disabled:opacity-30"
                        :disabled="autoBackupsOffset === 0"
                        @click="prevBackups"
                    >
                        <MaterialDesignIcon icon-name="chevron-left" class="size-4" />
                    </button>
                    <button
                        class="secondary-chip p-1.5! disabled:opacity-30"
                        :disabled="autoBackupsOffset + autoBackupsLimit >= autoBackupsTotal"
                        @click="nextBackups"
                    >
                        <MaterialDesignIcon icon-name="chevron-right" class="size-4" />
                    </button>
                </div>
            </div>
        </div>
        <div
            v-else
            class="rounded-xl border border-dashed border-sem-border px-4 py-6 text-center text-xs text-sem-fg-muted"
        >
            {{ $t("about.automatic_backups_empty") }}
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import Utils from "../../js/Utils";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    autoBackups: {
        type: Array,
        required: true,
    },
    autoBackupsTotal: {
        type: Number,
        required: true,
    },
    autoBackupsOffset: {
        type: Number,
        required: true,
    },
    autoBackupsLimit: {
        type: Number,
        required: true,
    },
    formatBytes: {
        type: Function,
        required: true,
    },
    downloadBackupFile: {
        type: Function,
        required: true,
    },
    restoreFromSnapshot: {
        type: Function,
        required: true,
    },
    deleteBackup: {
        type: Function,
        required: true,
    },
    prevBackups: {
        type: Function,
        required: true,
    },
    nextBackups: {
        type: Function,
        required: true,
    },
});
</script>
