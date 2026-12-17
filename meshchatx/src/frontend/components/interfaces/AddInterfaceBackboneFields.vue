<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <div v-if="newInterfaceType === 'BackboneInterface'" class="space-y-4">
        <div class="flex items-center gap-2">
            <Toggle id="backbone-listen-mode" v-model="newInterfaceBackboneListenMode" />
            <FormLabel for="backbone-listen-mode" class="cursor-pointer mb-0! text-sm"
                >Listener mode (host this backbone)</FormLabel
            >
        </div>
        <div v-if="!newInterfaceBackboneListenMode" class="space-y-4">
            <div>
                <FormLabel class="glass-label">Remote host</FormLabel>
                <input
                    v-model="newInterfaceTargetHost"
                    type="text"
                    placeholder="e.g. example.com or 1.2.3.4"
                    class="input-field"
                />
            </div>
            <div>
                <FormLabel class="glass-label">Target port</FormLabel>
                <input v-model="newInterfaceTargetPort" type="number" placeholder="4242" class="input-field" />
            </div>
            <div>
                <FormLabel class="glass-label">{{ $t("interfaces.backbone_transport_identity_label") }}</FormLabel>
                <input
                    v-model="newInterfaceTransportIdentity"
                    type="text"
                    :placeholder="$t('interfaces.backbone_transport_identity_placeholder')"
                    class="input-field font-mono text-xs"
                />
                <p class="text-xs text-sem-fg-muted mt-1">
                    {{ $t("interfaces.backbone_transport_identity_hint") }}
                </p>
            </div>
            <div class="flex items-start gap-2">
                <Toggle id="backbone-bootstrap-only" v-model="newInterfaceBootstrapOnly" />
                <div class="min-w-0">
                    <FormLabel for="backbone-bootstrap-only" class="cursor-pointer mb-0! text-sm block">{{
                        $t("interfaces.discovery_default_bootstrap_only")
                    }}</FormLabel>
                    <BundledDocsHint paragraph-class="text-xs text-sem-fg-muted mt-0.5" />
                </div>
            </div>
        </div>
        <div v-else class="space-y-4">
            <div>
                <FormLabel class="glass-label">Listen IP (optional if Device is set)</FormLabel>
                <input v-model="newInterfaceBackboneListenIp" type="text" placeholder="0.0.0.0" class="input-field" />
            </div>
            <div>
                <FormLabel class="glass-label">Listen Port</FormLabel>
                <input v-model="newInterfaceBackboneListenPort" type="number" placeholder="4242" class="input-field" />
            </div>
            <div>
                <FormLabel class="glass-label">Device (optional)</FormLabel>
                <input
                    v-model="newInterfaceBackboneListenDevice"
                    type="text"
                    placeholder="Kernel interface e.g. eth0, wlan0"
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
                        :key="'bb-' + iface.name"
                        type="button"
                        class="px-2.5 py-1.5 text-left text-xs rounded-lg border border-sem-border bg-sem-surface dark:bg-sem-surface hover:border-sem-accent dark:hover:border-sem-accent transition-colors max-w-full"
                        @click="newInterfaceBackboneListenDevice = iface.name"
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
            <ExpandingSection class="glass-card p-0! overflow-hidden">
                <template #title
                    ><span class="text-sm font-bold">{{ $t("interfaces.advanced") }}</span></template
                >
                <template #content>
                    <div class="p-4 space-y-4">
                        <div class="flex items-center gap-2">
                            <Toggle id="backbone-listen-ipv6" v-model="newInterfacePreferIPV6" />
                            <FormLabel for="backbone-listen-ipv6" class="cursor-pointer mb-0! text-sm"
                                >Prefer IPv6</FormLabel
                            >
                        </div>
                        <div
                            class="rounded-xl border border-sem-border bg-sem-surface-muted/50 dark:bg-sem-surface/30 p-3 space-y-3"
                        >
                            <div class="flex items-start justify-between gap-4">
                                <div class="min-w-0">
                                    <FormLabel class="glass-label mb-0!">{{
                                        $t("interfaces.block_fast_flapping_label")
                                    }}</FormLabel>
                                    <p class="text-xs text-sem-fg-muted mt-1">
                                        {{ $t("interfaces.block_fast_flapping_hint") }}
                                    </p>
                                </div>
                                <Toggle v-model="newInterfaceBlockFastFlapping" />
                            </div>
                            <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                                <div>
                                    <FormLabel class="glass-label">{{
                                        $t("interfaces.fast_flapping_block_time_label")
                                    }}</FormLabel>
                                    <input
                                        v-model.number="newInterfaceFastFlappingBlockTime"
                                        type="number"
                                        min="1"
                                        class="input-field"
                                        placeholder="720"
                                    />
                                </div>
                                <div>
                                    <FormLabel class="glass-label">{{
                                        $t("interfaces.fast_flapping_threshold_label")
                                    }}</FormLabel>
                                    <input
                                        v-model.number="newInterfaceFastFlappingThreshold"
                                        type="number"
                                        min="0.1"
                                        step="0.1"
                                        class="input-field"
                                    />
                                </div>
                                <div>
                                    <FormLabel class="glass-label">{{
                                        $t("interfaces.fast_flapping_grace_label")
                                    }}</FormLabel>
                                    <input
                                        v-model.number="newInterfaceFastFlappingGrace"
                                        type="number"
                                        min="0"
                                        class="input-field"
                                        placeholder="5"
                                    />
                                </div>
                                <div>
                                    <FormLabel class="glass-label">{{ $t("interfaces.client_limit_label") }}</FormLabel>
                                    <input
                                        v-model.number="newInterfaceClientLimit"
                                        type="number"
                                        min="1"
                                        class="input-field"
                                        :placeholder="$t('interfaces.client_limit_placeholder')"
                                    />
                                    <p class="text-xs text-sem-fg-muted mt-1">
                                        {{ $t("interfaces.client_limit_hint") }}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </template>
            </ExpandingSection>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import ExpandingSection from "./ExpandingSection.vue";
import FormLabel from "../forms/FormLabel.vue";
import Toggle from "../forms/Toggle.vue";
import BundledDocsHint from "./BundledDocsHint.vue";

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

const newInterfaceBackboneListenMode = defineModel("newInterfaceBackboneListenMode", {
    type: Boolean,
    required: true,
});
const newInterfaceTargetHost = defineModel("newInterfaceTargetHost", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceTargetPort = defineModel("newInterfaceTargetPort", {
    validator: (value) => value == null || typeof value === "string" || typeof value === "number",
    default: null,
});
const newInterfaceTransportIdentity = defineModel("newInterfaceTransportIdentity", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceBootstrapOnly = defineModel("newInterfaceBootstrapOnly", {
    type: Boolean,
    required: true,
});
const newInterfaceBackboneListenIp = defineModel("newInterfaceBackboneListenIp", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceBackboneListenPort = defineModel("newInterfaceBackboneListenPort", {
    validator: (value) => value == null || typeof value === "string" || typeof value === "number",
    default: null,
});
const newInterfaceBackboneListenDevice = defineModel("newInterfaceBackboneListenDevice", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfacePreferIPV6 = defineModel("newInterfacePreferIPV6", {
    type: Boolean,
    required: true,
});
const newInterfaceBlockFastFlapping = defineModel("newInterfaceBlockFastFlapping", {
    type: Boolean,
    required: true,
});
const newInterfaceFastFlappingBlockTime = defineModel("newInterfaceFastFlappingBlockTime", {
    validator: (value) => value == null || typeof value === "number",
    default: null,
});
const newInterfaceFastFlappingThreshold = defineModel("newInterfaceFastFlappingThreshold", {
    validator: (value) => value == null || typeof value === "number",
    default: null,
});
const newInterfaceFastFlappingGrace = defineModel("newInterfaceFastFlappingGrace", {
    validator: (value) => value == null || typeof value === "number",
    default: null,
});
const newInterfaceClientLimit = defineModel("newInterfaceClientLimit", {
    validator: (value) => value == null || typeof value === "number",
    default: null,
});
</script>
