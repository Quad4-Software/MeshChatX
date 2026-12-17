<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- Visual Transport Selection -->
    <div class="grid grid-cols-2 gap-2">
        <button
            v-for="type in [
                {
                    id: 'TCPClientInterface',
                    name: 'TCP Client',
                    icon: 'lan-connect',
                    color: 'text-sem-accent',
                },
                {
                    id: 'BackboneInterface',
                    name: 'Backbone',
                    icon: 'transit-connection-variant',
                    color: 'text-sem-info',
                },
                {
                    id: 'TCPServerInterface',
                    name: 'TCP Server',
                    icon: 'server-network',
                    color: 'text-sem-info',
                },
                {
                    id: 'UDPInterface',
                    name: 'UDP',
                    icon: 'broadcast',
                    color: 'text-sem-info',
                },
                {
                    id: 'RNodeInterface',
                    name: 'RNode (LoRa)',
                    icon: 'radio-handheld',
                    color: 'text-sem-success',
                },
                {
                    id: 'I2PInterface',
                    name: 'I2P Tunnel',
                    icon: 'tunnel',
                    color: 'text-sem-info',
                },
                {
                    id: 'SerialInterface',
                    name: 'Serial (Generic)',
                    icon: 'serial-port',
                    color: 'text-sem-warning',
                },
                {
                    id: 'KISSInterface',
                    name: 'KISS (TNC)',
                    icon: 'radio-tower',
                    color: 'text-sem-warning',
                },
                {
                    id: 'AutoInterface',
                    name: 'Auto (Local)',
                    icon: 'auto-fix',
                    color: 'text-sem-info',
                },
                {
                    id: 'HTTPInterface',
                    name: 'HTTP Tunnel',
                    icon: 'web',
                    color: 'text-sem-success',
                },
                {
                    id: 'AwareInterface',
                    name: 'WiFi Aware',
                    icon: 'wifi-tethering',
                    color: 'text-lime-500',
                },
            ]"
            :key="type.id"
            type="button"
            class="flex flex-col items-center justify-center p-3 rounded-2xl border transition-all duration-200 text-center gap-1 group"
            :disabled="type.id === 'AwareInterface' && !awareInterfaceSupported"
            :title="type.id === 'AwareInterface' ? awareTileHint || '' : ''"
            :class="[
                newInterfaceType === type.id
                    ? 'bg-sem-info/10 border-sem-accent ring-1 ring-sem-info/50'
                    : 'bg-sem-surface-muted/50 bg-sem-surface border-sem-border hover:border-sem-border dark:hover:border-sem-border',
                type.id === 'AwareInterface' && !awareInterfaceSupported
                    ? 'opacity-40 cursor-not-allowed saturate-50'
                    : '',
            ]"
            @click="newInterfaceType = type.id"
        >
            <MaterialDesignIcon
                :icon-name="type.icon"
                class="size-6 transition-transform group-hover:scale-110"
                :class="[newInterfaceType === type.id ? 'text-sem-accent' : type.color]"
            />
            <span
                class="text-[10px] font-bold uppercase tracking-tight"
                :class="[newInterfaceType === type.id ? 'text-sem-info dark:text-sem-info' : 'text-sem-fg-muted']"
            >
                {{ type.name }}
            </span>
            <span
                v-if="type.id === 'AwareInterface' && !awareInterfaceSupported"
                class="text-[9px] font-semibold uppercase tracking-tight text-sem-fg-muted leading-tight"
            >
                {{ awareTileHint }}
            </span>
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    awareInterfaceSupported: {
        type: Boolean,
        default: false,
    },
    awareTileHint: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
});

const newInterfaceType = defineModel("newInterfaceType", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
</script>
