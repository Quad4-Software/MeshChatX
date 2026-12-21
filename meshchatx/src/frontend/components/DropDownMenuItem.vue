<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <button
        type="button"
        class="flex w-full items-center p-3 gap-2 text-left text-sm text-sem-fg enabled:hover:bg-sem-surface-muted disabled:opacity-40 [&>svg]:shrink-0"
    >
        <slot />
    </button>
</template>

<script setup lang="ts">
defineOptions({ name: "DropDownMenuItem" });
</script>
