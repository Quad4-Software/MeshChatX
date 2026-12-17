<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Snapshots -->
    <div class="space-y-6">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div class="space-y-1">
                <div class="font-black text-sem-fg text-sm tracking-tight flex items-center gap-2">
                    <MaterialDesignIcon icon-name="camera" class="size-4 text-sem-info" />
                    {{ $t("about.local_snapshots_title") }}
                </div>
                <div class="text-xs text-sem-fg-muted">
                    {{ $t("about.local_snapshots_desc") }}
                </div>
            </div>
            <div class="flex gap-2 w-full md:w-auto">
                <input
                    v-model="snapshotName"
                    type="text"
                    :placeholder="$t('about.snapshot_placeholder')"
                    class="bg-sem-surface-muted px-4 py-2 rounded-xl text-sm border border-sem-border focus:outline-hidden focus:ring-2 focus:ring-sem-focus/20 flex-1 min-w-0 md:min-w-[200px]"
                />
                <button type="button" class="primary-chip px-6!" :disabled="snapshotInProgress" @click="createSnapshot">
                    <span v-if="snapshotInProgress">{{ $t("about.creating") }}</span>
                    <span v-else>{{ $t("about.snapshot_create") }}</span>
                </button>
            </div>
        </div>

        <div v-if="snapshots && snapshots.length > 0" class="space-y-4">
            <div class="grid gap-3 sm:grid-cols-2">
                <div
                    v-for="snapshot in snapshots"
                    :key="snapshot.path"
                    class="flex items-center justify-between gap-2 py-3 sm:p-4 border-b border-sem-border/60 last:border-0 sm:border sm:rounded-lg sm:bg-black/2 dark:sm:bg-white/2 transition-colors"
                >
                    <div class="flex flex-col min-w-0">
                        <span class="font-black text-sem-fg text-xs truncate">{{ snapshot.name }}</span>
                        <span class="text-[10px] font-bold text-sem-fg-muted mt-1 tabular-nums"
                            >{{ formatBytes(snapshot.size) }} • {{ Utils.formatTimeAgo(snapshot.created_at) }}</span
                        >
                    </div>
                    <div class="flex gap-2 shrink-0">
                        <button
                            type="button"
                            class="primary-chip px-3! py-1! text-[10px]!"
                            @click="downloadSnapshot(snapshot.name)"
                        >
                            <MaterialDesignIcon icon-name="download" class="size-3 shrink-0" />
                            {{ $t("about.snapshot_download") }}
                        </button>
                        <button
                            type="button"
                            class="secondary-chip px-3! py-1! text-[10px]!"
                            @click="restoreFromSnapshot(snapshot.path)"
                        >
                            {{ $t("about.snapshot_restore") }}
                        </button>
                        <button
                            type="button"
                            class="danger-chip px-3! py-1! text-[10px]!"
                            @click="deleteSnapshot(snapshot.name)"
                        >
                            <MaterialDesignIcon icon-name="delete" class="size-3" />
                        </button>
                    </div>
                </div>
            </div>

            <!-- Snapshots Pagination -->
            <div v-if="snapshotsTotal > snapshotsLimit" class="flex items-center justify-between px-2">
                <div class="text-[10px] font-black text-sem-fg-muted uppercase tracking-widest">
                    {{
                        $t("about.pagination_page_of", {
                            current: Math.floor(snapshotsOffset / snapshotsLimit) + 1,
                            total: Math.ceil(snapshotsTotal / snapshotsLimit),
                        })
                    }}
                </div>
                <div class="flex gap-2">
                    <button
                        class="secondary-chip p-1.5! disabled:opacity-30"
                        :disabled="snapshotsOffset === 0"
                        @click="prevSnapshots"
                    >
                        <MaterialDesignIcon icon-name="chevron-left" class="size-4" />
                    </button>
                    <button
                        class="secondary-chip p-1.5! disabled:opacity-30"
                        :disabled="snapshotsOffset + snapshotsLimit >= snapshotsTotal"
                        @click="nextSnapshots"
                    >
                        <MaterialDesignIcon icon-name="chevron-right" class="size-4" />
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import Utils from "../../js/Utils";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const snapshotName = defineModel("snapshotName", {
    type: String,
    default: "",
});

defineProps({
    snapshots: {
        type: Array,
        required: true,
    },
    snapshotsTotal: {
        type: Number,
        required: true,
    },
    snapshotsOffset: {
        type: Number,
        required: true,
    },
    snapshotsLimit: {
        type: Number,
        required: true,
    },
    snapshotInProgress: {
        type: Boolean,
        required: true,
    },
    formatBytes: {
        type: Function,
        required: true,
    },
    createSnapshot: {
        type: Function,
        required: true,
    },
    downloadSnapshot: {
        type: Function,
        required: true,
    },
    restoreFromSnapshot: {
        type: Function,
        required: true,
    },
    deleteSnapshot: {
        type: Function,
        required: true,
    },
    prevSnapshots: {
        type: Function,
        required: true,
    },
    nextSnapshots: {
        type: Function,
        required: true,
    },
});
</script>
