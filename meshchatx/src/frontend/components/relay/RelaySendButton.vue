<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <button
        type="submit"
        :class="[btnPrimary, 'shrink-0 rounded-full p-2.5!']"
        :title="$t('relay_chat.send')"
        :disabled="!composer.trim() || sending"
    >
        <MaterialDesignIcon icon-name="send" class="size-5" />
    </button>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    btnPrimary: {
        validator: (value) => value == null || typeof value === "string",
    },
    composer: {
        validator: (value) => value == null || typeof value === "string",
    },
    sending: { type: Boolean, required: true },
});
</script>
