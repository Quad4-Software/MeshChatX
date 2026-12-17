<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- Pipe Interface -->
    <div v-if="newInterfaceType === 'PipeInterface'" class="space-y-4">
        <div
            class="bg-sem-surface-muted/50 bg-sem-surface p-3 rounded-2xl border border-sem-border text-xs text-sem-fg-muted"
        >
            ⓘ Interface with external programs via stdin/stdout.
        </div>
        <div>
            <FormLabel class="glass-label">Command</FormLabel>
            <input v-model="newInterfaceCommand" type="text" placeholder="e.g. netcat -l 5757" class="input-field" />
        </div>
        <ExpandingSection class="glass-card p-0! overflow-hidden">
            <template #title
                ><span class="text-sm font-bold">{{ $t("interfaces.advanced") }}</span></template
            >
            <template #content>
                <div class="p-4 space-y-4">
                    <div>
                        <FormLabel class="glass-label">Respawn Delay</FormLabel>
                        <DurationInput v-model="newInterfaceRespawnDelay" placeholder="5 seconds" />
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

defineProps({
    newInterfaceType: {
        validator: (value) => value == null || typeof value === "string",
    },
});

const newInterfaceCommand = defineModel("newInterfaceCommand", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceRespawnDelay = defineModel("newInterfaceRespawnDelay", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
</script>
