<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- AX.25 KISS extras -->
    <div v-if="newInterfaceType === 'AX25KISSInterface'" class="space-y-4 pt-4 border-t border-sem-border">
        <div class="grid grid-cols-2 gap-4">
            <div>
                <FormLabel class="glass-label">AX.25 Callsign</FormLabel>
                <input v-model="newInterfaceCallsign" type="text" placeholder="e.g. NOCALL" class="input-field" />
            </div>
            <div>
                <FormLabel class="glass-label">SSID (0-15)</FormLabel>
                <input v-model="newInterfaceSSID" type="number" min="0" max="15" placeholder="0" class="input-field" />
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

const newInterfaceCallsign = defineModel("newInterfaceCallsign", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceSSID = defineModel("newInterfaceSSID", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
</script>
