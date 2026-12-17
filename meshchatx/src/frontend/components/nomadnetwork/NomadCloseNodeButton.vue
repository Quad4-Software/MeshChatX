<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <IconButton
        class="nomad-icon-btn shrink-0 text-sem-fg-muted lg:hidden"
        :title="$t('common.cancel')"
        @click="onCloseNodeViewer"
    >
        <MaterialDesignIcon icon-name="close" class="size-5" />
    </IconButton>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import IconButton from "../IconButton.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    onCloseNodeViewer: {
        validator: (value) => value == null || typeof value === "function",
    },
});
</script>
