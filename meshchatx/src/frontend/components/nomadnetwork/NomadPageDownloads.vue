<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- file downloads keep running if this tab closes -->
    <div
        v-if="activePageFileDownloads.length"
        class="flex w-full flex-col border-t border-sem-border text-sem-fg"
        aria-live="polite"
    >
        <div v-for="item in activePageFileDownloads" :key="item.id" class="flex w-full items-center gap-2 px-2 py-2">
            <svg
                class="h-5 w-5 shrink-0 animate-spin"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                aria-hidden="true"
            >
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path
                    class="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                ></path>
            </svg>
            <div class="min-w-0 flex-1">
                <div class="truncate text-sm">
                    {{
                        $t("nomadnet.downloading_file", {
                            name: item.fileName,
                            percent: downloadPercent(item),
                        })
                    }}
                    <span v-if="item.bytesPerSecond" class="text-sem-fg-muted">
                        · {{ formatBytesPerSecond(item.bytesPerSecond) }}
                    </span>
                    <span class="text-sem-fg-muted"> · {{ downloadEtaLabel(item) }}</span>
                </div>
                <div
                    class="mt-1 h-1 overflow-hidden rounded-full bg-sem-surface-muted"
                    role="progressbar"
                    :aria-valuenow="downloadPercent(item)"
                    aria-valuemin="0"
                    aria-valuemax="100"
                >
                    <div
                        class="h-full rounded-full bg-sem-accent transition-[width] duration-300"
                        :style="{ width: downloadPercent(item) + '%' }"
                    ></div>
                </div>
            </div>
            <button
                type="button"
                class="my-auto shrink-0 cursor-pointer rounded-sm bg-sem-action-danger px-3 py-1 text-sm font-semibold text-sem-action-danger-text"
                @click="cancelNomadDownload(item.id)"
            >
                {{ $t("common.cancel") }}
            </button>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    activePageFileDownloads: {
        type: Array,
        required: true,
    },
    downloadPercent: {
        type: Function,
        required: true,
    },
    formatBytesPerSecond: {
        type: Function,
        required: true,
    },
    downloadEtaLabel: {
        type: Function,
        required: true,
    },
    cancelNomadDownload: {
        type: Function,
        required: true,
    },
});
</script>
