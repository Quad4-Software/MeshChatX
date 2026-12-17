<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        class="rounded-2xl border border-sem-warning dark:border-sem-warning bg-sem-warning/15 dark:bg-sem-warning/15 p-4 space-y-3"
    >
        <div>
            <div class="text-sm font-bold text-sem-fg">
                {{ $t("maintenance.purge_old_title") }}
            </div>
            <div class="text-xs text-sem-fg-muted mt-1">
                {{ $t("maintenance.purge_old_desc") }}
            </div>
        </div>
        <div class="flex flex-wrap gap-2">
            <button
                type="button"
                class="px-3 py-1.5 rounded-lg text-xs font-semibold border transition"
                :class="
                    messageAgePurgeMode === 'days'
                        ? 'border-sem-warning bg-sem-warning/15 text-sem-warning dark:text-sem-warning'
                        : 'border-sem-border text-sem-fg-muted'
                "
                @click="messageAgePurgeMode = 'days'"
            >
                {{ $t("maintenance.purge_mode_days") }}
            </button>
            <button
                type="button"
                class="px-3 py-1.5 rounded-lg text-xs font-semibold border transition"
                :class="
                    messageAgePurgeMode === 'date'
                        ? 'border-sem-warning bg-sem-warning/15 text-sem-warning dark:text-sem-warning'
                        : 'border-sem-border text-sem-fg-muted'
                "
                @click="messageAgePurgeMode = 'date'"
            >
                {{ $t("maintenance.purge_mode_date") }}
            </button>
        </div>
        <div v-if="messageAgePurgeMode === 'days'" class="flex flex-wrap items-center gap-2">
            <label class="text-sm text-sem-fg" for="purge-older-days">
                {{ $t("maintenance.purge_older_than_days") }}
            </label>
            <input
                id="purge-older-days"
                v-model.number="messageAgePurgeDays"
                type="number"
                min="1"
                max="10000"
                class="input-field w-24"
                :aria-label="$t('maintenance.purge_older_than_days')"
                @change="refreshMessageAgePurgePreview"
            />
        </div>
        <div v-else class="flex flex-wrap items-center gap-2">
            <label class="text-sm text-sem-fg" for="purge-before-date">
                {{ $t("maintenance.purge_before_date") }}
            </label>
            <input
                id="purge-before-date"
                v-model="messageAgePurgeBeforeDate"
                type="date"
                class="input-field"
                :aria-label="$t('maintenance.purge_before_date')"
                @change="refreshMessageAgePurgePreview"
            />
        </div>
        <div class="text-xs text-sem-fg-muted">
            <span v-if="messageAgePurgePreviewLoading">{{ $t("maintenance.purge_preview_loading") }}</span>
            <span v-else-if="messageAgePurgePreviewCount != null">{{
                $t("maintenance.purge_preview_count", {
                    count: messageAgePurgePreviewCount,
                })
            }}</span>
            <span v-else>{{ $t("maintenance.purge_preview_hint") }}</span>
        </div>
        <div class="flex flex-wrap gap-2">
            <button
                type="button"
                class="px-3 py-2 rounded-xl text-sm font-semibold border border-sem-border bg-sem-surface hover:bg-sem-surface-muted disabled:opacity-60"
                :disabled="messageAgePurgeBusy"
                @click="refreshMessageAgePurgePreview"
            >
                {{ $t("maintenance.purge_preview") }}
            </button>
            <button
                type="button"
                class="px-3 py-2 rounded-xl text-sm font-semibold border border-sem-info dark:border-sem-info bg-sem-info/15 dark:bg-sem-info/15 text-sem-info hover:bg-sem-info/15 dark:hover:bg-sem-info/15 disabled:opacity-60"
                :disabled="messageAgePurgeBusy"
                @click="exportOldMessagesArchive"
            >
                {{ $t("maintenance.export_old_archive") }}
            </button>
            <button
                type="button"
                class="px-3 py-2 rounded-xl text-sm font-semibold border border-sem-danger dark:border-sem-danger bg-sem-action-danger text-sem-action-danger-text hover:bg-sem-danger disabled:opacity-60"
                :disabled="messageAgePurgeBusy"
                @click="purgeOldMessages"
            >
                {{ $t("maintenance.purge_old_confirm_btn") }}
            </button>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

const messageAgePurgeMode = defineModel("messageAgePurgeMode", {
    validator: (value) => value == null || typeof value === "string",
});
const messageAgePurgeDays = defineModel("messageAgePurgeDays", {
    validator: (value) => value == null || typeof value === "number",
});
const messageAgePurgeBeforeDate = defineModel("messageAgePurgeBeforeDate", {
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
    messageAgePurgePreviewCount: {
        required: true,
        validator: (value) => value == null || typeof value === "number",
    },
    messageAgePurgePreviewLoading: {
        type: Boolean,
        required: true,
    },
    messageAgePurgeBusy: {
        type: Boolean,
        required: true,
    },
    refreshMessageAgePurgePreview: {
        type: Function,
        required: true,
    },
    exportOldMessagesArchive: {
        type: Function,
        required: true,
    },
    purgeOldMessages: {
        type: Function,
        required: true,
    },
});
</script>
