<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- banished overlay -->
    <div
        v-if="configStore.config.banished_effect_enabled && isSelectedNodeBlocked"
        class="banished-overlay"
        :style="{ background: configStore.config.banished_color + '33' }"
    >
        <span
            class="banished-text opacity-100! text-white! shadow-lg! bg-sem-danger! px-4! py-2! rounded-xl! border-2! tracking-widest!"
            :style="{
                'background-color': configStore.config.banished_color,
                'border-color': configStore.config.banished_color,
            }"
            >{{ configStore.config.banished_text }}</span
        >
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";

const configStore = useConfigStore();

defineProps({
    isSelectedNodeBlocked: {
        type: Boolean,
        required: true,
    },
});
</script>
