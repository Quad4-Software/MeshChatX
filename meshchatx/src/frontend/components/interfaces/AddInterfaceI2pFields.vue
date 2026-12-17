<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->
<template>
    <!-- I2P Interface -->
    <div v-if="newInterfaceType === 'I2PInterface'" class="space-y-4">
        <div
            class="bg-sem-warning/15 dark:bg-sem-warning/15 p-3 rounded-2xl border border-sem-warning dark:border-sem-warning text-xs text-sem-warning dark:text-sem-warning space-y-1"
        >
            <div class="font-semibold">
                {{ $t("interfaces.i2p_requirements_title") }}
            </div>
            <p>{{ $t("interfaces.i2p_requirements_body") }}</p>
        </div>
        <div
            class="bg-sem-info/5 dark:bg-sem-info/15 p-3 rounded-2xl border border-sem-info dark:border-sem-info text-xs text-blue-800"
        >
            {{ $t("interfaces.i2p_sam_required") }}
        </div>
        <div
            v-if="!transportEnabled"
            class="bg-sem-danger/15 dark:bg-sem-danger/15 p-3 rounded-2xl border border-sem-danger dark:border-sem-danger text-xs text-sem-danger text-sem-danger"
        >
            {{ $t("interfaces.i2p_transport_required") }}
        </div>
        <div
            v-else-if="hasExistingI2PInterface && !isEditingInterface"
            class="bg-sem-danger/15 dark:bg-sem-danger/15 p-3 rounded-2xl border border-sem-danger dark:border-sem-danger text-xs text-sem-danger text-sem-danger"
        >
            {{ $t("interfaces.i2p_already_exists") }}
        </div>
        <div class="flex items-center gap-2">
            <Toggle id="i2p-connectable" v-model="newInterfaceConnectable" />
            <FormLabel for="i2p-connectable" class="cursor-pointer mb-0! text-sm">{{
                $t("interfaces.i2p_connectable_label")
            }}</FormLabel>
        </div>
        <p class="text-xs text-sem-fg-muted">
            {{ $t("interfaces.i2p_connectable_hint") }}
        </p>
        <div
            v-if="newInterfaceConnectable"
            class="bg-sem-warning/15 dark:bg-sem-warning/15 p-3 rounded-2xl border border-sem-warning dark:border-sem-warning text-xs text-sem-warning dark:text-sem-warning"
        >
            {{ $t("interfaces.i2p_connectable_warning") }}
        </div>
        <div>
            <FormLabel class="glass-label">{{ $t("interfaces.i2p_peers_label") }}</FormLabel>
            <div class="space-y-2">
                <div
                    v-for="(peer, index) in I2PSettings.newInterfacePeers"
                    :key="index"
                    class="flex items-center gap-2"
                >
                    <input
                        v-model="I2PSettings.newInterfacePeers[index]"
                        type="text"
                        :placeholder="$t('interfaces.i2p_peers_placeholder')"
                        class="input-field"
                    />
                    <button
                        type="button"
                        class="text-sem-danger hover:text-sem-danger p-1"
                        @click="removeI2PPeer(index)"
                    >
                        <MaterialDesignIcon icon-name="trash-can-outline" class="size-5" />
                    </button>
                </div>
                <button type="button" class="secondary-chip py-1! px-3! text-[10px]!" @click="addI2PPeer('')">
                    <MaterialDesignIcon icon-name="plus" class="size-3" />
                    {{ $t("interfaces.i2p_peers_add") }}
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import FormLabel from "../forms/FormLabel.vue";
import Toggle from "../forms/Toggle.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    newInterfaceType: {
        validator: (value) => value == null || typeof value === "string",
    },
    transportEnabled: {
        type: Boolean,
        required: true,
    },
    hasExistingI2PInterface: {
        type: Boolean,
        required: true,
    },
    isEditingInterface: {
        type: Boolean,
        required: true,
    },
    I2PSettings: {
        type: Object,
        required: true,
    },
    removeI2PPeer: {
        type: Function,
        required: true,
    },
    addI2PPeer: {
        type: Function,
        required: true,
    },
});

const newInterfaceConnectable = defineModel("newInterfaceConnectable", {
    type: Boolean,
    required: true,
});
</script>
