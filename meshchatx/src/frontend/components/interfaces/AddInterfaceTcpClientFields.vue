<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- TCP Client -->
    <div v-if="newInterfaceType === 'TCPClientInterface'" class="space-y-4">
        <div>
            <FormLabel class="glass-label">Target Host</FormLabel>
            <input
                v-model="newInterfaceTargetHost"
                type="text"
                placeholder="e.g. 1.2.3.4 or example.com"
                class="input-field"
            />
        </div>
        <div>
            <FormLabel class="glass-label">Target Port</FormLabel>
            <input v-model="newInterfaceTargetPort" type="number" placeholder="4242" class="input-field" />
        </div>
        <div class="flex items-start gap-2">
            <Toggle id="tcp-bootstrap-only" v-model="newInterfaceBootstrapOnly" />
            <div class="min-w-0">
                <FormLabel for="tcp-bootstrap-only" class="cursor-pointer mb-0! text-sm block">{{
                    $t("interfaces.discovery_default_bootstrap_only")
                }}</FormLabel>
                <BundledDocsHint paragraph-class="text-xs text-sem-fg-muted mt-0.5" />
            </div>
        </div>
        <ExpandingSection class="glass-card p-0! overflow-hidden">
            <template #title
                ><span class="text-sm font-bold">{{ $t("interfaces.advanced") }}</span></template
            >
            <template #content>
                <div class="p-4 space-y-4">
                    <div class="flex items-center gap-2">
                        <Toggle id="tcp-kiss-framing" v-model="newInterfaceKISSFramingEnabled" />
                        <FormLabel for="tcp-kiss-framing" class="cursor-pointer mb-0! text-sm"
                            >Use KISS framing (legacy compatibility)</FormLabel
                        >
                    </div>
                    <div class="flex items-center gap-2">
                        <Toggle id="tcp-i2p-tunneled" v-model="newInterfaceI2PTunnelingEnabled" />
                        <FormLabel for="tcp-i2p-tunneled" class="cursor-pointer mb-0! text-sm"
                            >I2P Tunneled (target is an I2P b32)</FormLabel
                        >
                    </div>
                    <div class="grid grid-cols-3 gap-3">
                        <div>
                            <FormLabel class="glass-label">Connect Timeout</FormLabel>
                            <DurationInput v-model="newInterfaceConnectTimeout" placeholder="default" />
                        </div>
                        <div>
                            <FormLabel class="glass-label">Max Reconnect Tries</FormLabel>
                            <input
                                v-model="newInterfaceMaxReconnectTries"
                                type="number"
                                min="0"
                                placeholder="default"
                                class="input-field"
                            />
                        </div>
                        <div>
                            <FormLabel class="glass-label">Fixed MTU</FormLabel>
                            <input
                                v-model="newInterfaceFixedMTU"
                                type="number"
                                :min="reticulumMinFixedMtu"
                                placeholder="auto"
                                class="input-field"
                            />
                            <p class="mt-1 text-xs text-sem-fg-muted">
                                {{
                                    $t("interfaces.fixed_mtu_hint", {
                                        min: reticulumMinFixedMtu,
                                    })
                                }}
                            </p>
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
import DurationInput from "../forms/DurationInput.vue";
import Toggle from "../forms/Toggle.vue";
import BundledDocsHint from "./BundledDocsHint.vue";

defineProps({
    newInterfaceType: {
        validator: (value) => value == null || typeof value === "string",
    },
    reticulumMinFixedMtu: {
        type: Number,
        required: true,
    },
});

const newInterfaceTargetHost = defineModel("newInterfaceTargetHost", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceTargetPort = defineModel("newInterfaceTargetPort", {
    validator: (value) => value == null || typeof value === "string" || typeof value === "number",
    default: null,
});
const newInterfaceBootstrapOnly = defineModel("newInterfaceBootstrapOnly", {
    type: Boolean,
    required: true,
});
const newInterfaceKISSFramingEnabled = defineModel("newInterfaceKISSFramingEnabled", {
    type: Boolean,
    required: true,
});
const newInterfaceI2PTunnelingEnabled = defineModel("newInterfaceI2PTunnelingEnabled", {
    type: Boolean,
    required: true,
});
const newInterfaceConnectTimeout = defineModel("newInterfaceConnectTimeout", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceMaxReconnectTries = defineModel("newInterfaceMaxReconnectTries", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceFixedMTU = defineModel("newInterfaceFixedMTU", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
</script>
