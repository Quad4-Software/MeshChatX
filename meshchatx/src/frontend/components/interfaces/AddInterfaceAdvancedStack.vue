<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- Advanced Sections -->
    <div class="space-y-4 pt-4">
        <AddInterfaceRNodeAdvancedFields
            :new-interface-type="newInterfaceType"
            :RNodeInterfaceLoRaParameters="RNodeInterfaceLoRaParameters"
        />

        <!-- Interface Discovery Settings -->
        <AddInterfaceDiscoveryPanel :discovery="discovery" @patch="applyDiscoveryPatch" />

        <AddInterfaceDiscoveryFields
            :reticulum-discovery="reticulumDiscovery"
            :saving-discovery="savingDiscovery"
            :save-reticulum-discovery-config="saveReticulumDiscoveryConfig"
        />

        <AddInterfaceSharedAdvancedFields
            :new-interface-type="newInterfaceType"
            :shared-interface-settings="sharedInterfaceSettings"
        />
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import AddInterfaceDiscoveryPanel from "./internal/AddInterfaceDiscoveryPanel.vue";
import AddInterfaceRNodeAdvancedFields from "./AddInterfaceRNodeAdvancedFields.vue";
import AddInterfaceDiscoveryFields from "./AddInterfaceDiscoveryFields.vue";
import AddInterfaceSharedAdvancedFields from "./AddInterfaceSharedAdvancedFields.vue";

defineProps({
    newInterfaceType: {
        validator: (value) => value == null || typeof value === "string",
    },
    RNodeInterfaceLoRaParameters: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    discovery: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    applyDiscoveryPatch: {
        type: Function,
        required: true,
    },
    reticulumDiscovery: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    savingDiscovery: {
        type: Boolean,
        required: true,
    },
    saveReticulumDiscoveryConfig: {
        type: Function,
        required: true,
    },
    sharedInterfaceSettings: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
});
</script>
