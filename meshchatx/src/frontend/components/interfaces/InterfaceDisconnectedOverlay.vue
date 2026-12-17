<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Disconnected Overlay -->
    <div
        v-if="!isDiscoveredConnected(iface)"
        class="absolute inset-0 z-10 flex items-center justify-center bg-white/25 dark:bg-sem-surface md:backdrop-blur-[0.5px] rounded-3xl pointer-events-none"
    >
        <div
            class="bg-sem-action-danger/90 text-sem-action-danger-text px-3 py-1.5 rounded-full shadow-lg flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider"
        >
            <MaterialDesignIcon
                :icon-name="isDiscoveredBlacklisted(iface) ? 'cancel' : 'lan-disconnect'"
                class="w-3.5 h-3.5"
            />
            <span>{{ isDiscoveredBlacklisted(iface) ? "Blacklisted" : $t("app.disabled") }}</span>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    iface: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    isDiscoveredConnected: {
        type: Function,
        required: true,
    },
    isDiscoveredBlacklisted: {
        type: Function,
        required: true,
    },
});
</script>
