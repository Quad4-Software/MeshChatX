<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- AutoInterface -->
    <div v-if="newInterfaceType === 'AutoInterface'" class="space-y-4">
        <div
            class="bg-pink-50/50 dark:bg-pink-900/10 p-3 rounded-2xl border border-pink-100 dark:border-pink-900/20 text-xs text-pink-800 text-sem-info"
        >
            ⓘ Auto Interface auto-discovers peers on connected networks via IPv6 multicast.
        </div>
        <div>
            <FormLabel class="glass-label">Group ID (optional)</FormLabel>
            <input v-model="newInterfaceGroupID" type="text" placeholder="reticulum" class="input-field" />
            <p class="text-[10px] text-sem-fg-muted mt-1">
                Only peers sharing the same group_id will discover each other.
            </p>
        </div>
        <ExpandingSection class="glass-card p-0! overflow-hidden">
            <template #title
                ><span class="text-sm font-bold">{{ $t("interfaces.advanced") }}</span></template
            >
            <template #content>
                <div class="p-4 space-y-4">
                    <div class="grid grid-cols-2 gap-4">
                        <div>
                            <FormLabel class="glass-label">Discovery Scope</FormLabel>
                            <select v-model="newInterfaceDiscoveryScope" class="input-field">
                                <option :value="null">Default (link)</option>
                                <option value="link">Link (local segment)</option>
                                <option value="admin">Administrative</option>
                                <option value="site">Site</option>
                                <option value="organisation">Organisation</option>
                                <option value="global">Global</option>
                            </select>
                        </div>
                        <div>
                            <FormLabel class="glass-label">Multicast Address Type</FormLabel>
                            <select v-model="newInterfaceMulticastAddressType" class="input-field">
                                <option :value="null">Default (temporary)</option>
                                <option value="temporary">Temporary</option>
                                <option value="permanent">Permanent</option>
                            </select>
                        </div>
                    </div>
                    <div class="grid grid-cols-2 gap-4">
                        <div>
                            <FormLabel class="glass-label">Discovery Port</FormLabel>
                            <input
                                v-model="newInterfaceDiscoveryPort"
                                type="number"
                                min="1"
                                max="65535"
                                placeholder="29716"
                                class="input-field"
                            />
                        </div>
                        <div>
                            <FormLabel class="glass-label">Data Port</FormLabel>
                            <input
                                v-model="newInterfaceDataPort"
                                type="number"
                                min="1"
                                max="65535"
                                placeholder="42671"
                                class="input-field"
                            />
                        </div>
                    </div>
                    <div>
                        <FormLabel class="glass-label">Allowed Devices (comma separated)</FormLabel>
                        <input
                            v-model="newInterfaceDevices"
                            type="text"
                            placeholder="e.g. eth0, wlan0"
                            class="input-field"
                        />
                        <div
                            v-if="
                                hostKernelInterfacesLoading ||
                                hostKernelInterfaces.length ||
                                hostKernelInterfacesUnavailable
                            "
                            class="mt-1.5 space-y-1"
                        >
                            <p class="text-[10px] text-sem-fg-muted">
                                {{ $t("interfaces.auto_iface_ifname_chips_hint") }}
                            </p>
                            <div v-if="hostKernelInterfacesLoading" class="text-[10px] text-sem-fg-muted">
                                {{ $t("interfaces.kernel_iface_loading") }}
                            </div>
                            <div v-else class="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                                <button
                                    v-for="iface in hostKernelInterfaces"
                                    :key="'auto-allow-' + iface.name"
                                    type="button"
                                    class="max-w-full truncate px-1.5 py-0.5 text-[10px] rounded border font-mono transition-colors"
                                    :class="
                                        autoInterfaceChipActive('newInterfaceDevices', iface.name)
                                            ? 'border-sem-info bg-sem-info/10 text-sem-info dark:border-sem-accent dark:bg-sem-info/15'
                                            : 'border-sem-border bg-sem-surface text-sem-fg hover:border-sem-info  dark:bg-sem-surface text-sem-fg dark:hover:border-sem-accent'
                                    "
                                    @click="toggleAutoInterfaceCommaToken('newInterfaceDevices', iface.name)"
                                >
                                    {{ iface.name }}
                                </button>
                            </div>
                        </div>
                    </div>
                    <div>
                        <FormLabel class="glass-label">Ignored Devices (comma separated)</FormLabel>
                        <input
                            v-model="newInterfaceIgnoredDevices"
                            type="text"
                            placeholder="e.g. tun0, docker0"
                            class="input-field"
                        />
                        <div
                            v-if="
                                hostKernelInterfacesLoading ||
                                hostKernelInterfaces.length ||
                                hostKernelInterfacesUnavailable
                            "
                            class="mt-1.5 space-y-1"
                        >
                            <p class="text-[10px] text-sem-fg-muted">
                                {{ $t("interfaces.auto_iface_ifname_chips_hint") }}
                            </p>
                            <div v-if="hostKernelInterfacesLoading" class="text-[10px] text-sem-fg-muted">
                                {{ $t("interfaces.kernel_iface_loading") }}
                            </div>
                            <div v-else class="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                                <button
                                    v-for="iface in hostKernelInterfaces"
                                    :key="'auto-ignore-' + iface.name"
                                    type="button"
                                    class="max-w-full truncate px-1.5 py-0.5 text-[10px] rounded border font-mono transition-colors"
                                    :class="
                                        autoInterfaceChipActive('newInterfaceIgnoredDevices', iface.name)
                                            ? 'border-sem-warning bg-sem-warning/15 text-sem-warning dark:border-sem-warning dark:bg-sem-warning/15 dark:text-sem-warning'
                                            : 'border-sem-border bg-sem-surface text-sem-fg hover:border-sem-warning  dark:bg-sem-surface text-sem-fg dark:hover:border-sem-warning'
                                    "
                                    @click="toggleAutoInterfaceCommaToken('newInterfaceIgnoredDevices', iface.name)"
                                >
                                    {{ iface.name }}
                                </button>
                            </div>
                        </div>
                    </div>
                    <div>
                        <FormLabel class="glass-label">Configured Bitrate</FormLabel>
                        <BitrateInput v-model="newInterfaceConfiguredBitrate" placeholder="optional override" />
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
import BitrateInput from "../forms/BitrateInput.vue";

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
    autoInterfaceChipActive: {
        type: Function,
        required: true,
    },
    toggleAutoInterfaceCommaToken: {
        type: Function,
        required: true,
    },
});

const newInterfaceGroupID = defineModel("newInterfaceGroupID", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceDiscoveryScope = defineModel("newInterfaceDiscoveryScope", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceMulticastAddressType = defineModel("newInterfaceMulticastAddressType", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceDiscoveryPort = defineModel("newInterfaceDiscoveryPort", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceDataPort = defineModel("newInterfaceDataPort", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceDevices = defineModel("newInterfaceDevices", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceIgnoredDevices = defineModel("newInterfaceIgnoredDevices", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceConfiguredBitrate = defineModel("newInterfaceConfiguredBitrate", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
</script>
