<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- UDP Extras -->
    <div v-if="['UDPInterface', 'IodineUDPInterface'].includes(newInterfaceType)" class="grid grid-cols-2 gap-4">
        <div>
            <FormLabel class="glass-label">Forward IP</FormLabel>
            <input v-model="newInterfaceForwardIp" type="text" placeholder="255.255.255.255" class="input-field" />
        </div>
        <div>
            <FormLabel class="glass-label">Forward Port</FormLabel>
            <input v-model="newInterfaceForwardPort" type="number" placeholder="4242" class="input-field" />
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

const newInterfaceForwardIp = defineModel("newInterfaceForwardIp", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceForwardPort = defineModel("newInterfaceForwardPort", {
    validator: (value) => value == null || typeof value === "string" || typeof value === "number",
    default: null,
});
</script>
