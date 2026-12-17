<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-sem-fg-muted">
        <MaterialDesignIcon icon-name="forum-off-outline" class="size-12 opacity-40" />
        <p class="max-w-md text-sm">{{ $t("relay_chat.disabled_message") }}</p>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
</script>
