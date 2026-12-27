<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- Basic Info Column -->
    <div class="space-y-6">
        <div class="flex items-center gap-2 pb-2 border-b border-sem-border">
            <MaterialDesignIcon icon-name="information-outline" class="size-5 text-sem-fg-muted" />
            <h3 class="font-bold text-sem-fg">Basic Configuration</h3>
        </div>

        <div>
            <FormLabel class="glass-label">Interface Name</FormLabel>
            <input
                v-model="newInterfaceName"
                type="text"
                :disabled="isEditingInterface"
                placeholder="e.g. Home Node or Mobile TCP"
                class="input-field"
                :class="[isEditingInterface ? 'cursor-not-allowed opacity-60' : '']"
            />
        </div>

        <div>
            <FormLabel class="glass-label">Transport Type</FormLabel>

            <AddInterfaceTransportPicker
                v-model:new-interface-type="newInterfaceType"
                :aware-interface-supported="awareInterfaceSupported"
                :aware-tile-hint="awareTileHint"
            />

            <!-- Fallback/More select for less common types -->
            <div class="mt-3">
                <select
                    v-model="newInterfaceType"
                    class="input-field appearance-none pr-10 py-1.5! text-[11px]! opacity-70 hover:opacity-100"
                >
                    <option :value="null">More options...</option>
                    <option value="AX25KISSInterface">AX.25 KISS (Amateur Radio)</option>
                    <option value="LocalInterface">Local Interface (Loopback)</option>
                    <option value="PipeInterface">Pipe Interface (External)</option>
                    <option value="RNodeIPInterface">RNode over IP</option>
                    <option value="BackboneInterface">Backbone (public relay)</option>
                    <option value="IodineUDPInterface">
                        {{ $t("interfaces.iodine_option") }}
                    </option>
                    <option value="__external__">Custom / external module (RNS interfacepath)</option>
                </select>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import AddInterfaceTransportPicker from "./AddInterfaceTransportPicker.vue";
import FormLabel from "../forms/FormLabel.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    isEditingInterface: {
        type: Boolean,
        required: true,
    },
    awareInterfaceSupported: {
        type: Boolean,
        default: false,
    },
    awareTileHint: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
});

const newInterfaceName = defineModel("newInterfaceName", {
    validator: (value) => value == null || typeof value === "string",
    default: "",
});

const newInterfaceType = defineModel("newInterfaceType", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
</script>
