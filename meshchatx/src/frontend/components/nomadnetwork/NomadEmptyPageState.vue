<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex">
        <div class="my-auto flex-1">
            <div>{{ $t("nomadnet.page_empty_title") }}</div>
            <div class="text-sm text-sem-fg-muted">{{ $t("nomadnet.page_empty_body") }}</div>
        </div>
        <button
            v-if="selectedNode?.destination_hash"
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
    selectedNode: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    reloadNodePage: {
        type: Function,
        required: true,
    },
});
</script>
