<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="h-full flex flex-col items-center justify-center gap-2 text-center text-sem-fg-muted">
        <MaterialDesignIcon icon-name="chat-outline" class="size-10 opacity-40" />
        {{ $t("relay_chat.no_room_selected") }}
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
</script>
