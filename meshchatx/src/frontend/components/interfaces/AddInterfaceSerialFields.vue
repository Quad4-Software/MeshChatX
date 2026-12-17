<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- Serial port settings (Serial/KISS/AX25KISS) -->
    <div
        v-if="['SerialInterface', 'KISSInterface', 'AX25KISSInterface'].includes(newInterfaceType)"
        class="space-y-4 pt-4 border-t border-sem-border"
    >
        <div class="grid grid-cols-2 gap-4">
            <div>
                <FormLabel class="glass-label">{{ $t("interfaces.serial_baud_rate_label") }}</FormLabel>
                <input v-model="newInterfaceSpeed" type="number" min="0" placeholder="9600" class="input-field" />
            </div>
            <div>
                <FormLabel class="glass-label">{{ $t("interfaces.serial_data_bits_label") }}</FormLabel>
                <select v-model="newInterfaceDatabits" class="input-field">
                    <option :value="null">
                        {{ $t("interfaces.serial_databits_default_option") }}
                    </option>
                    <option :value="5">5</option>
                    <option :value="6">6</option>
                    <option :value="7">7</option>
                    <option :value="8">8</option>
                </select>
            </div>
        </div>
        <div class="grid grid-cols-2 gap-4">
            <div>
                <FormLabel class="glass-label">{{ $t("interfaces.serial_parity_label") }}</FormLabel>
                <select v-model="newInterfaceParity" class="input-field">
                    <option :value="null">
                        {{ $t("interfaces.serial_parity_default_option") }}
                    </option>
                    <option value="N">
                        {{ $t("interfaces.serial_parity_none_option") }}
                    </option>
                    <option value="E">
                        {{ $t("interfaces.serial_parity_even_option") }}
                    </option>
                    <option value="O">
                        {{ $t("interfaces.serial_parity_odd_option") }}
                    </option>
                </select>
            </div>
            <div>
                <FormLabel class="glass-label">{{ $t("interfaces.serial_stop_bits_label") }}</FormLabel>
                <select v-model="newInterfaceStopbits" class="input-field">
                    <option :value="null">
                        {{ $t("interfaces.serial_stopbits_default_option") }}
                    </option>
                    <option :value="1">1</option>
                    <option :value="2">2</option>
                </select>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import FormLabel from "../forms/FormLabel.vue";

defineProps({
    newInterfaceType: {
        validator: (value) => value == null || typeof value === "string",
    },
});

const newInterfaceSpeed = defineModel("newInterfaceSpeed", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceDatabits = defineModel("newInterfaceDatabits", {
    validator: (value) => value == null || typeof value === "number",
    default: null,
});
const newInterfaceParity = defineModel("newInterfaceParity", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceStopbits = defineModel("newInterfaceStopbits", {
    validator: (value) => value == null || typeof value === "number",
    default: null,
});
</script>
