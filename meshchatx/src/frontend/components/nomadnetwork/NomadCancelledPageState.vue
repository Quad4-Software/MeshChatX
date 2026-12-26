<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex" role="status">
        <div class="my-auto flex-1">
            <div>
                {{
                    pageRenderAborted
                        ? $t("nomadnet.crash_tab_render_cancelled")
                        : $t("nomadnet.page_download_cancelled")
                }}
            </div>
            <div class="text-sm text-sem-fg-muted">{{ $t("nomadnet.page_stopped_hint") }}</div>
        </div>
        <button
            v-if="pageRenderAborted && canRetryCrashTabRender"
            type="button"
            class="my-auto shrink-0 bg-sem-action-info hover:bg-sem-action-info-hover rounded-sm px-3 py-1 text-sm font-semibold text-sem-action-info-text cursor-pointer ml-3"
            @click="retryCrashTabRender"
        >
            {{ $t("nomadnet.crash_tab_reload") }}
        </button>
        <button
            v-else-if="selectedNode?.destination_hash && nodePagePath"
            type="button"
            class="my-auto shrink-0 bg-sem-action-info hover:bg-sem-action-info-hover rounded-sm px-3 py-1 text-sm font-semibold text-sem-action-info-text cursor-pointer ml-3"
            @click="reloadNodePage"
        >
            {{ $t("common.refresh") }}
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    pageRenderAborted: {
        type: Boolean,
        required: true,
    },
    canRetryCrashTabRender: {
        type: Boolean,
        required: true,
    },
    selectedNode: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    nodePagePath: {
        validator: (value) => value == null || typeof value === "string",
    },
    retryCrashTabRender: {
        type: Function,
        required: true,
    },
    reloadNodePage: {
        type: Function,
        required: true,
    },
});
</script>
