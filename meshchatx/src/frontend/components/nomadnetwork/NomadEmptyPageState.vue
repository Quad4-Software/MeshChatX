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
            class="my-auto text-white bg-sem-info hover:bg-sem-info dark:bg-sem-info dark:hover:bg-sem-info rounded-sm px-3 py-1 text-sm font-semibold cursor-pointer ml-3"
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
