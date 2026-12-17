<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- TCP Server / UDP -->
    <div
        v-if="['TCPServerInterface', 'UDPInterface', 'IodineUDPInterface'].includes(newInterfaceType)"
        class="space-y-4"
    >
        <div>
            <FormLabel class="glass-label">Listen IP</FormLabel>
            <input v-model="newInterfaceListenIp" type="text" placeholder="0.0.0.0" class="input-field" required />
        </div>
        <div>
            <FormLabel class="glass-label">Listen Port</FormLabel>
            <input v-model="newInterfaceListenPort" type="number" placeholder="4242" class="input-field" />
        </div>
        <div>
            <FormLabel class="glass-label">Device (optional)</FormLabel>
            <input
                v-model="newInterfaceNetworkDevice"
                type="text"
                placeholder="e.g. eth0 (real OS interface, leave empty to use Listen IP only)"
                class="input-field"
            />
        </div>
        <div
            v-if="hostKernelInterfacesLoading || hostKernelInterfaces.length || hostKernelInterfacesUnavailable"
            class="rounded-xl border border-sem-border bg-sem-surface-muted/50 dark:bg-sem-surface/30 p-3 space-y-2"
        >
            <p class="text-xs text-sem-fg-muted">
                {{ $t("interfaces.kernel_iface_picker_title") }}
            </p>
            <div v-if="hostKernelInterfacesLoading" class="text-xs text-sem-fg-muted">
                {{ $t("interfaces.kernel_iface_loading") }}
            </div>
            <div v-else class="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                <button
                    v-for="iface in hostKernelInterfaces"
                    :key="'srv-' + iface.name"
                    type="button"
                    class="px-2.5 py-1.5 text-left text-xs rounded-lg border border-sem-border bg-sem-surface dark:bg-sem-surface hover:border-sem-accent dark:hover:border-sem-accent transition-colors max-w-full"
                    @click="newInterfaceNetworkDevice = iface.name"
                >
                    <span class="font-mono font-medium text-sem-fg">{{ iface.name }}</span>
                    <span
                        v-if="iface.addresses && iface.addresses.length"
                        class="block text-[10px] text-sem-fg-muted truncate max-w-[20rem]"
                        >{{ iface.addresses.slice(0, 3).join(" \u00b7 ") }}</span
                    >
                </button>
            </div>
            <p v-if="hostKernelInterfacesUnavailable" class="text-xs text-amber-600 dark:text-sem-warning">
                {{ hostKernelInterfacesUnavailable }}
            </p>
            <p class="text-xs text-sem-fg-muted">
                {{ $t("interfaces.kernel_iface_picker_help") }}
            </p>
        </div>
        <ExpandingSection v-if="newInterfaceType === 'TCPServerInterface'" class="glass-card p-0! overflow-hidden">
            <template #title
                ><span class="text-sm font-bold">{{ $t("interfaces.advanced") }}</span></template
            >
            <template #content>
                <div class="p-4 space-y-4">
                    <div class="flex flex-wrap items-center gap-4">
                        <div class="flex items-center gap-2">
                            <Toggle id="tcp-server-ipv6" v-model="newInterfacePreferIPV6" />
                            <FormLabel for="tcp-server-ipv6" class="cursor-pointer mb-0! text-sm"
                                >Prefer IPv6</FormLabel
                            >
                        </div>
                        <div class="flex items-center gap-2">
                            <Toggle id="tcp-server-i2p" v-model="newInterfaceI2PTunnelingEnabled" />
                            <FormLabel for="tcp-server-i2p" class="cursor-pointer mb-0! text-sm"
                                >I2P Tunneled</FormLabel
                            >
                        </div>
                    </div>
                </div>
            </template>
        </ExpandingSection>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import ExpandingSection from "./ExpandingSection.vue";
import FormLabel from "../forms/FormLabel.vue";
import Toggle from "../forms/Toggle.vue";

defineProps({
    newInterfaceType: {
        validator: (value) => value == null || typeof value === "string",
    },
    hostKernelInterfacesLoading: {
        type: Boolean,
        required: true,
    },
    hostKernelInterfaces: {
        type: Array,
        required: true,
    },
    hostKernelInterfacesUnavailable: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
});

const newInterfaceListenIp = defineModel("newInterfaceListenIp", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceListenPort = defineModel("newInterfaceListenPort", {
    validator: (value) => value == null || typeof value === "string" || typeof value === "number",
    default: null,
});
const newInterfaceNetworkDevice = defineModel("newInterfaceNetworkDevice", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfacePreferIPV6 = defineModel("newInterfacePreferIPV6", {
    type: Boolean,
    required: true,
});
const newInterfaceI2PTunnelingEnabled = defineModel("newInterfaceI2PTunnelingEnabled", {
    type: Boolean,
    required: true,
});
</script>
