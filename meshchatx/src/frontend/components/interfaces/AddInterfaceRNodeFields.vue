<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- RNode / Hardware -->
    <div
        v-if="
            ['RNodeInterface', 'RNodeIPInterface', 'SerialInterface', 'KISSInterface', 'AX25KISSInterface'].includes(
                newInterfaceType
            )
        "
        class="space-y-4"
    >
        <div
            v-if="newInterfaceType === 'RNodeInterface'"
            class="flex flex-col gap-3 pb-2 sm:flex-row sm:items-center sm:gap-6"
        >
            <div class="flex items-center gap-2">
                <Toggle
                    id="rnode-use-ip"
                    :model-value="newInterfaceRNodeUseIP"
                    @update:model-value="setRNodeTransportIp"
                />
                <FormLabel for="rnode-use-ip" class="cursor-pointer mb-0! text-sm">Connect over network (IP)</FormLabel>
            </div>
            <div class="flex items-center gap-2">
                <Toggle
                    id="rnode-use-ble"
                    :model-value="newInterfaceRNodeUseBle"
                    @update:model-value="onRNodeBleToggled"
                />
                <FormLabel for="rnode-use-ble" class="cursor-pointer mb-0! text-sm">{{
                    $t("interfaces.rnode_ble_toggle")
                }}</FormLabel>
            </div>
            <div class="flex items-center gap-2">
                <Toggle
                    id="rnode-use-bt"
                    :model-value="newInterfaceRNodeUseBt"
                    @update:model-value="onRNodeBtToggled"
                />
                <FormLabel for="rnode-use-bt" class="cursor-pointer mb-0! text-sm">{{
                    $t("interfaces.rnode_bt_toggle")
                }}</FormLabel>
            </div>
        </div>

        <div v-if="newInterfaceRNodeUseIP || newInterfaceType === 'RNodeIPInterface'" class="space-y-2">
            <div>
                <FormLabel class="glass-label">{{ $t("interfaces.rnode_ip_host_label") }}</FormLabel>
                <input v-model="newInterfaceRNodeIPHost" type="text" placeholder="10.0.0.1" class="input-field" />
            </div>
            <p class="text-xs text-sem-fg-muted leading-relaxed">
                {{ $t("interfaces.rnode_tcp_port_fixed_hint") }}
            </p>
        </div>
        <div v-else-if="newInterfaceType === 'RNodeInterface' && newInterfaceRNodeUseBle" class="space-y-2">
            <FormLabel class="glass-label">{{ $t("interfaces.rnode_ble_peer_label") }}</FormLabel>
            <input
                v-model="newInterfaceRNodeBlePeer"
                type="text"
                :placeholder="$t('interfaces.rnode_ble_peer_placeholder')"
                class="input-field font-mono text-sm"
                autocapitalize="off"
                autocomplete="off"
                spellcheck="false"
            />
            <p class="text-[11px] leading-relaxed text-sem-fg-muted">
                {{ $t("interfaces.rnode_ble_hint") }}
            </p>
        </div>
        <div v-else-if="newInterfaceType === 'RNodeInterface' && newInterfaceRNodeUseBt" class="space-y-2">
            <FormLabel class="glass-label">{{ $t("interfaces.rnode_bt_peer_label") }}</FormLabel>
            <input
                v-model="newInterfaceRNodeBtPeer"
                type="text"
                :placeholder="$t('interfaces.rnode_bt_peer_placeholder')"
                class="input-field font-mono text-sm"
                autocapitalize="off"
                autocomplete="off"
                spellcheck="false"
            />
            <p class="text-[11px] leading-relaxed text-sem-fg-muted">
                {{ $t("interfaces.rnode_bt_hint") }}
            </p>
        </div>
        <div v-else>
            <FormLabel class="glass-label">{{ $t("interfaces.serial_port_label") }}</FormLabel>
            <div class="relative">
                <select
                    v-model="newInterfacePort"
                    class="input-field appearance-none pr-10"
                    @change="onSerialPortChange"
                >
                    <option :value="null" disabled>
                        {{ $t("interfaces.serial_port_placeholder") }}
                    </option>
                    <option v-if="serialPortMissingValue" :value="serialPortMissingValue">
                        {{ serialPortMissingOptionLabel }}
                    </option>
                    <option v-for="port in comports" :key="port.device" :value="port.device">
                        {{ serialPortOptionLabel(port) }}
                    </option>
                </select>
                <div class="absolute inset-y-0 right-0 flex items-center px-3 pointer-events-none text-sem-fg-muted">
                    <MaterialDesignIcon icon-name="chevron-down" class="size-5" />
                </div>
            </div>
            <p v-if="comportsLoading" class="mt-1 text-[11px] text-sem-fg-muted">
                {{ $t("interfaces.comports_loading") }}
            </p>
            <p v-else-if="comportsError" class="mt-1 text-[11px] text-sem-danger">
                {{ comportsError }}
            </p>
            <p
                v-else-if="comportsLoaded && comports.length === 0"
                class="mt-1 text-[11px] leading-relaxed text-sem-fg-muted"
            >
                {{ serialPortsEmptyMessage }}
            </p>
            <div class="mt-2 flex justify-end">
                <button
                    type="button"
                    class="text-[10px] uppercase font-bold text-sem-accent hover:text-sem-info tracking-wider disabled:opacity-50 disabled:cursor-not-allowed"
                    :disabled="comportsLoading"
                    @click="loadComports"
                >
                    {{ $t("interfaces.serial_ports_refresh") }}
                </button>
            </div>
        </div>
    </div>

    <!-- RNode Radio Parameters -->
    <div
        v-if="['RNodeInterface', 'RNodeIPInterface'].includes(newInterfaceType)"
        class="space-y-4 pt-4 border-t border-sem-border"
    >
        <div>
            <FormLabel class="glass-label">Frequency (Hz)</FormLabel>
            <div class="flex items-center gap-2">
                <div class="flex-1">
                    <input v-model.number="RNodeGHzValue" type="number" min="0" class="input-field text-center" />
                    <div class="text-[10px] text-center text-sem-fg-muted mt-1">GHz</div>
                </div>
                <div class="flex-1">
                    <input v-model.number="RNodeMHzValue" type="number" min="0" class="input-field text-center" />
                    <div class="text-[10px] text-center text-sem-fg-muted mt-1">MHz</div>
                </div>
                <div class="flex-1">
                    <input v-model.number="RNodekHzValue" type="number" min="0" class="input-field text-center" />
                    <div class="text-[10px] text-center text-sem-fg-muted mt-1">kHz</div>
                </div>
            </div>
            <div v-if="formattedFrequency" class="mt-2 text-center text-sm font-mono text-sem-accent font-bold">
                {{ formattedFrequency }}
            </div>
        </div>
        <div class="grid grid-cols-2 gap-4">
            <div>
                <FormLabel class="glass-label">Bandwidth</FormLabel>
                <select v-model="newInterfaceBandwidth" class="input-field">
                    <option v-for="bw in RNodeInterfaceDefaults.bandwidths" :key="bw" :value="bw">
                        {{ bw / 1000 }} kHz
                    </option>
                </select>
            </div>
            <div>
                <FormLabel class="glass-label">Power (dBm)</FormLabel>
                <input
                    v-model.number="newInterfaceTxpower"
                    type="number"
                    :min="RNodeInterfaceDefaults.txpowerMin"
                    :max="RNodeInterfaceDefaults.txpowerMax"
                    step="1"
                    class="input-field"
                />
            </div>
        </div>
        <div class="grid grid-cols-2 gap-4">
            <div>
                <FormLabel class="glass-label">Spreading Factor</FormLabel>
                <select v-model="newInterfaceSpreadingFactor" class="input-field">
                    <option v-for="sf in RNodeInterfaceDefaults.spreadingfactors" :key="sf" :value="sf">
                        SF{{ sf }}
                    </option>
                </select>
            </div>
            <div>
                <FormLabel class="glass-label">Coding Rate</FormLabel>
                <select v-model="newInterfaceCodingRate" class="input-field">
                    <option v-for="cr in RNodeInterfaceDefaults.codingrates" :key="cr" :value="cr">4:{{ cr }}</option>
                </select>
            </div>
        </div>
        <ExpandingSection class="glass-card p-0! overflow-hidden">
            <template #title
                ><span class="text-sm font-bold">{{ $t("interfaces.advanced") }}</span></template
            >
            <template #content>
                <div class="p-4 space-y-4">
                    <div class="flex items-center gap-2">
                        <Toggle id="rnode-flow-control" v-model="newInterfaceFlowControl" />
                        <FormLabel for="rnode-flow-control" class="cursor-pointer mb-0! text-sm"
                            >Hardware flow control</FormLabel
                        >
                    </div>
                    <div class="grid grid-cols-2 gap-4">
                        <div>
                            <FormLabel class="glass-label">Station ID Callsign</FormLabel>
                            <input
                                v-model="newInterfaceIDCallsign"
                                type="text"
                                placeholder="e.g. NOCALL"
                                class="input-field"
                            />
                        </div>
                        <div>
                            <FormLabel class="glass-label">ID Interval</FormLabel>
                            <DurationInput v-model="newInterfaceIDInterval" placeholder="10 minutes" />
                        </div>
                    </div>
                    <div class="grid grid-cols-2 gap-4">
                        <div>
                            <FormLabel class="glass-label">Airtime Limit Long (%)</FormLabel>
                            <input
                                v-model="newInterfaceAirtimeLimitLong"
                                type="number"
                                min="0"
                                max="100"
                                step="0.1"
                                placeholder="optional"
                                class="input-field"
                            />
                        </div>
                        <div>
                            <FormLabel class="glass-label">Airtime Limit Short (%)</FormLabel>
                            <input
                                v-model="newInterfaceAirtimeLimitShort"
                                type="number"
                                min="0"
                                max="100"
                                step="0.1"
                                placeholder="optional"
                                class="input-field"
                            />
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
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    newInterfaceType: {
        validator: (value) => value == null || typeof value === "string",
    },
    newInterfaceRNodeUseIP: {
        type: Boolean,
        required: true,
    },
    newInterfaceRNodeUseBle: {
        type: Boolean,
        required: true,
    },
    newInterfaceRNodeUseBt: {
        type: Boolean,
        required: true,
    },
    setRNodeTransportIp: {
        type: Function,
        required: true,
    },
    onRNodeBleToggled: {
        type: Function,
        required: true,
    },
    onRNodeBtToggled: {
        type: Function,
        required: true,
    },
    onSerialPortChange: {
        type: Function,
        required: true,
    },
    serialPortMissingValue: {
        validator: (value) => value == null || typeof value === "string" || typeof value === "number",
    },
    serialPortMissingOptionLabel: {
        validator: (value) => value == null || typeof value === "string",
    },
    comports: {
        type: Array,
        required: true,
    },
    serialPortOptionLabel: {
        type: Function,
        required: true,
    },
    comportsLoading: {
        type: Boolean,
        required: true,
    },
    comportsError: {
        validator: (value) => value == null || typeof value === "string",
    },
    comportsLoaded: {
        type: Boolean,
        required: true,
    },
    serialPortsEmptyMessage: {
        type: String,
        required: true,
    },
    loadComports: {
        type: Function,
        required: true,
    },
    formattedFrequency: {
        validator: (value) => value == null || typeof value === "string",
    },
    RNodeInterfaceDefaults: {
        type: Object,
        required: true,
    },
});

const newInterfaceRNodeIPHost = defineModel("newInterfaceRNodeIPHost", {
    validator: (value) => value == null || typeof value === "string",
});
const newInterfaceRNodeBlePeer = defineModel("newInterfaceRNodeBlePeer", {
    validator: (value) => value == null || typeof value === "string",
});
const newInterfaceRNodeBtPeer = defineModel("newInterfaceRNodeBtPeer", {
    validator: (value) => value == null || typeof value === "string",
});
const newInterfacePort = defineModel("newInterfacePort", {
    validator: (value) => value == null || typeof value === "string",
});
const RNodeGHzValue = defineModel("RNodeGHzValue", {
    validator: (value) => value == null || typeof value === "number",
});
const RNodeMHzValue = defineModel("RNodeMHzValue", {
    validator: (value) => value == null || typeof value === "number",
});
const RNodekHzValue = defineModel("RNodekHzValue", {
    validator: (value) => value == null || typeof value === "number",
});
const newInterfaceBandwidth = defineModel("newInterfaceBandwidth", {
    validator: (value) => value == null || typeof value === "number",
});
const newInterfaceTxpower = defineModel("newInterfaceTxpower", {
    validator: (value) => value == null || typeof value === "number",
});
const newInterfaceSpreadingFactor = defineModel("newInterfaceSpreadingFactor", {
    validator: (value) => value == null || typeof value === "number",
});
const newInterfaceCodingRate = defineModel("newInterfaceCodingRate", {
    validator: (value) => value == null || typeof value === "number",
});
const newInterfaceFlowControl = defineModel("newInterfaceFlowControl", {
    type: Boolean,
    required: true,
});
const newInterfaceIDCallsign = defineModel("newInterfaceIDCallsign", {
    validator: (value) => value == null || typeof value === "string",
});
const newInterfaceIDInterval = defineModel("newInterfaceIDInterval", {
    validator: (value) => value == null || typeof value === "string" || typeof value === "number",
});
const newInterfaceAirtimeLimitLong = defineModel("newInterfaceAirtimeLimitLong", {
    validator: (value) => value == null || typeof value === "string" || typeof value === "number",
});
const newInterfaceAirtimeLimitShort = defineModel("newInterfaceAirtimeLimitShort", {
    validator: (value) => value == null || typeof value === "string" || typeof value === "number",
});
</script>
