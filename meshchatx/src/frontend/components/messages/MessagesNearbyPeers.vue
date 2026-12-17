<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div>
        <h4 class="text-xs font-medium text-sem-fg-muted uppercase tracking-wider mb-2">
            {{ $t("messages.nearby_peers") }}
        </h4>
        <div v-if="isLoadingNearbyPeers" class="text-sm text-sem-fg-muted py-2">
            {{ $t("messages.nearby_peers_loading") }}
        </div>
        <div v-else-if="nearbyPeers.length === 0" class="text-sm text-sem-fg-muted py-2">
            {{ $t("messages.nearby_peers_empty") }}
        </div>
        <ul v-else class="max-h-60 overflow-y-auto -mx-2">
            <li v-for="peer in nearbyPeers" :key="peer.destination_hash">
                <button
                    type="button"
                    class="w-full flex items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-sem-surface-muted transition-colors focus-ring-sem"
                    @click="fillMobileComposeAddress(peer.destination_hash)"
                >
                    <LxmfUserIcon
                        :custom-image="peer.contact_image"
                        :icon-name="peer.lxmf_user_icon?.icon_name"
                        :icon-foreground-colour="peer.lxmf_user_icon?.foreground_colour"
                        :icon-background-colour="peer.lxmf_user_icon?.background_colour"
                        :icon-style="nearbyPeerIconStyle"
                    />
                    <span class="min-w-0 flex-1">
                        <span class="block truncate text-sm font-medium text-sem-fg">
                            {{ peer.custom_display_name ?? peer.display_name }}
                        </span>
                        <span class="block text-xs text-sem-fg-muted">
                            {{ nearbyPeerHopsLabel(peer) }}
                        </span>
                    </span>
                </button>
            </li>
        </ul>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import LxmfUserIcon from "../LxmfUserIcon.vue";

defineProps({
    isLoadingNearbyPeers: { type: Boolean, required: true },
    nearbyPeers: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    nearbyPeerIconStyle: {
        default: null,
        validator: (value) =>
            value == null || typeof value === "string" || (typeof value === "object" && !Array.isArray(value)),
    },
    nearbyPeerHopsLabel: { type: Function, required: true },
    fillMobileComposeAddress: { type: Function, required: true },
});
</script>
