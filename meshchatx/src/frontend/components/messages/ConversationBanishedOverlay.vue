<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- banished overlay -->
    <div
        v-if="configStore.config?.banished_effect_enabled && isSelectedPeerBlocked"
        class="banished-overlay"
        :style="{ background: (configStore.config?.banished_color || '#dc2626') + '33' }"
    >
        <span
            class="banished-text opacity-100! text-sem-canvas! shadow-lg! bg-sem-danger! px-4! py-2! rounded-xl! border-2! tracking-widest!"
            :style="{
                'background-color': configStore.config?.banished_color || '#dc2626',
                'border-color': configStore.config?.banished_color || '#dc2626',
            }"
            >{{ configStore.config?.banished_text || "BANISHED" }}</span
        >
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";

defineProps({
    isSelectedPeerBlocked: { type: Boolean, required: true },
});

const configStore = useConfigStore();
</script>
