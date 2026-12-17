<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->
<template>
    <!-- RNode Advanced Tools -->
    <ExpandingSection
        v-if="['RNodeInterface', 'RNodeIPInterface'].includes(newInterfaceType)"
        class="glass-card p-0! overflow-hidden"
    >
        <template #title><span class="text-sm font-bold">Calculated Parameters</span></template>
        <template #content>
            <div class="p-6 space-y-6">
                <div>
                    <FormLabel class="glass-label">Antenna Gain (dBi)</FormLabel>
                    <input
                        v-model.number="RNodeInterfaceLoRaParameters.antennaGain"
                        type="number"
                        class="input-field"
                    />
                </div>
                <div class="grid grid-cols-3 gap-3">
                    <div class="bg-sem-info/5 p-3 rounded-2xl border border-blue-500/10 text-center">
                        <div class="text-[10px] uppercase font-bold text-sem-accent mb-1">Sensitivity</div>
                        <div class="text-lg font-mono font-bold">
                            {{ RNodeInterfaceLoRaParameters.sensitivity ?? "???" }}
                        </div>
                    </div>
                    <div class="bg-sem-info/5 p-3 rounded-2xl border border-blue-500/10 text-center">
                        <div class="text-[10px] uppercase font-bold text-sem-accent mb-1">Data Rate</div>
                        <div class="text-lg font-mono font-bold">
                            {{ RNodeInterfaceLoRaParameters.dataRate ?? "???" }}
                        </div>
                    </div>
                    <div class="bg-sem-info/5 p-3 rounded-2xl border border-blue-500/10 text-center">
                        <div class="text-[10px] uppercase font-bold text-sem-accent mb-1">Link Budget</div>
                        <div class="text-lg font-mono font-bold">
                            {{ RNodeInterfaceLoRaParameters.linkBudget ?? "???" }}
                        </div>
                    </div>
                </div>
            </div>
        </template>
    </ExpandingSection>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import ExpandingSection from "./ExpandingSection.vue";
import FormLabel from "../forms/FormLabel.vue";

defineProps({
    newInterfaceType: {
        validator: (value) => value == null || typeof value === "string",
    },
    RNodeInterfaceLoRaParameters: {
        validator: (value) => value == null || typeof value === "object",
    },
});
</script>
