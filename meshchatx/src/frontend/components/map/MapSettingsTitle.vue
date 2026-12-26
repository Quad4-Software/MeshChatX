<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex items-center space-x-2">
        <MaterialDesignIcon icon-name="cog" class="size-4 shrink-0 text-sem-fg-muted dark:text-sem-fg-secondary" />
        <h3 class="font-bold text-sem-fg text-xs uppercase tracking-widest">
            {{ $t("app.settings") }}
        </h3>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
</script>
