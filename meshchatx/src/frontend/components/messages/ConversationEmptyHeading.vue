<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="text-center mb-8">
        <div class="inline-flex items-center justify-center size-12 rounded-2xl bg-sem-info/5 text-sem-accent mb-4">
            <MaterialDesignIcon icon-name="message-text-outline" class="size-6" />
        </div>
        <h1 class="text-xl font-semibold text-sem-fg mb-1">
            {{ $t("messages.no_active_chat") }}
        </h1>
        <p class="text-sm text-sem-fg-muted max-w-sm mx-auto">
            {{ $t("messages.select_peer_or_enter_address") }}
        </p>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
</script>
