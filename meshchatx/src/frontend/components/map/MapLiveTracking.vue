<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Live Tracking -->
    <div class="space-y-2">
        <div class="flex items-center justify-between">
            <label class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest">Live Tracking</label>
            <div class="h-px flex-1 bg-sem-surface-muted ml-3"></div>
        </div>
        <div v-if="trackedPeers.length === 0" class="text-[10px] text-sem-fg-muted italic px-2">
            No peers currently being tracked.
        </div>
        <div v-else class="space-y-1">
            <div
                v-for="peer in trackedPeers"
                :key="peer.destination_hash"
                class="flex items-center justify-between p-2 bg-sem-surface-muted/50 rounded-lg group"
            >
                <div class="flex flex-col min-w-0">
                    <span class="text-[10px] font-bold text-sem-fg truncate">
                        {{ peers[peer.destination_hash]?.display_name || peer.destination_hash.substring(0, 8) }}
                    </span>
                    <span class="text-[8px] text-sem-fg-muted font-mono">
                        {{ peer.destination_hash }}
                    </span>
                </div>
                <button
                    class="p-1 text-sem-danger hover:text-sem-danger transition-colors opacity-0 group-hover:opacity-100"
                    title="Stop Tracking"
                    @click="toggleTracking(peer.destination_hash)"
                >
                    <MaterialDesignIcon icon-name="close-circle" class="size-3" />
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    trackedPeers: {
        required: true,
        validator: (value) => value == null || Array.isArray(value),
    },
    peers: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    toggleTracking: {
        type: Function,
        required: true,
    },
});
</script>
