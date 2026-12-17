<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- KISS framing parameters (KISS/AX25KISS) -->
    <div
        v-if="['KISSInterface', 'AX25KISSInterface'].includes(newInterfaceType)"
        class="space-y-4 pt-4 border-t border-sem-border"
    >
        <ExpandingSection class="glass-card p-0! overflow-hidden">
            <template #title
                ><span class="text-sm font-bold">{{ $t("interfaces.advanced") }}</span></template
            >
            <template #content>
                <div class="p-4 space-y-4">
                    <div class="grid grid-cols-2 gap-4">
                        <div>
                            <FormLabel class="glass-label">Preamble (ms)</FormLabel>
                            <input
                                v-model="newInterfacePreamble"
                                type="number"
                                min="0"
                                placeholder="350"
                                class="input-field"
                            />
                        </div>
                        <div>
                            <FormLabel class="glass-label">TX Tail (ms)</FormLabel>
                            <input
                                v-model="newInterfaceTXTail"
                                type="number"
                                min="0"
                                placeholder="20"
                                class="input-field"
                            />
                        </div>
                        <div>
                            <FormLabel class="glass-label">Persistence (0-255)</FormLabel>
                            <input
                                v-model="newInterfacePersistence"
                                type="number"
                                min="0"
                                max="255"
                                placeholder="64"
                                class="input-field"
                            />
                        </div>
                        <div>
                            <FormLabel class="glass-label">Slot Time (ms)</FormLabel>
                            <input
                                v-model="newInterfaceSlotTime"
                                type="number"
                                min="0"
                                placeholder="20"
                                class="input-field"
                            />
                        </div>
                    </div>
                    <div class="flex items-center gap-2">
                        <Toggle id="kiss-flow-control" v-model="newInterfaceFlowControl" />
                        <FormLabel for="kiss-flow-control" class="cursor-pointer mb-0! text-sm"
                            >Hardware flow control</FormLabel
                        >
                    </div>
                    <div class="grid grid-cols-2 gap-4">
                        <div>
                            <FormLabel class="glass-label">Beacon Callsign</FormLabel>
                            <input
                                v-model="newInterfaceIDCallsign"
                                type="text"
                                placeholder="optional"
                                class="input-field"
                            />
                        </div>
                        <div>
                            <FormLabel class="glass-label">Beacon Interval</FormLabel>
                            <DurationInput v-model="newInterfaceIDInterval" placeholder="optional" />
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

defineProps({
    newInterfaceType: {
        validator: (value) => value == null || typeof value === "string",
    },
});

const newInterfacePreamble = defineModel("newInterfacePreamble", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceTXTail = defineModel("newInterfaceTXTail", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfacePersistence = defineModel("newInterfacePersistence", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceSlotTime = defineModel("newInterfaceSlotTime", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
const newInterfaceFlowControl = defineModel("newInterfaceFlowControl", {
    type: Boolean,
    required: true,
});
const newInterfaceIDCallsign = defineModel("newInterfaceIDCallsign", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceIDInterval = defineModel("newInterfaceIDInterval", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
</script>
