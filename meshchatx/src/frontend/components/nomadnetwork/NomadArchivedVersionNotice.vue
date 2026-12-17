<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- archived version notice -->
    <div
        v-if="isShowingArchivedVersion"
        :class="[
            'mb-4 flex min-w-0 items-center justify-between gap-2 rounded-sm border border-sem-warning bg-sem-warning/15 p-2 text-sem-warning',
            nomadRenderedShellFullBleed ? 'mx-3 mt-3' : '',
        ]"
    >
        <div class="flex min-w-0 items-center gap-2">
            <MaterialDesignIcon icon-name="clock" class="size-5 shrink-0" />
            <span v-if="archivedAt" class="min-w-0 text-sm font-medium wrap-break-word">{{
                $t("nomadnet.viewing_archived_version_from", { time: formatDate(archivedAt) })
            }}</span>
            <span v-else class="min-w-0 text-sm font-medium wrap-break-word">{{
                $t("nomadnet.viewing_archived_version")
            }}</span>
        </div>
        <button
            class="shrink-0 text-xs bg-yellow-700/50 hover:bg-sem-warning px-2 py-1 rounded-sm transition"
            @click="reloadNodePage"
        >
            {{ $t("nomadnet.load_live") }}
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    isShowingArchivedVersion: {
        type: Boolean,
        required: true,
    },
    nomadRenderedShellFullBleed: {
        type: Boolean,
        required: true,
    },
    archivedAt: {
        validator: (value) => value == null || typeof value === "string" || typeof value === "number",
    },
    formatDate: {
        type: Function,
        required: true,
    },
    reloadNodePage: {
        type: Function,
        required: true,
    },
});
</script>
