<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- banished overlay -->
    <div
        v-if="configStore.config.banished_effect_enabled && isBlocked(conversation.destination_hash)"
        class="banished-overlay"
        :style="{ background: configStore.config.banished_color + '33' }"
    >
        <span
            class="banished-text text-[10px]! opacity-100! tracking-widest! border! px-1! py-0.5! text-white! shadow-lg!"
            :style="{ 'background-color': configStore.config.banished_color }"
            >{{ configStore.config.banished_text }}</span
        >
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";

const configStore = useConfigStore();

defineProps({
    conversation: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    isBlocked: { type: Function, required: true },
});
</script>
