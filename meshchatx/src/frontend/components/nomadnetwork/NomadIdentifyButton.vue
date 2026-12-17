<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <button
        v-if="!isPrivate"
        type="button"
        class="nomad-labeled-btn inline-flex shrink-0 lg:hidden"
        :class="selectedNodeIdentifiesOnConnect ? 'text-sem-accent' : 'text-sem-fg-muted'"
        :title="
            selectedNodeIdentifiesOnConnect
                ? $t('nomadnet.identify_on_connect_on')
                : $t('nomadnet.identify_on_connect_off')
        "
        :aria-label="
            selectedNodeIdentifiesOnConnect
                ? $t('nomadnet.identify_on_connect_on')
                : $t('nomadnet.identify_on_connect_off')
        "
        :aria-pressed="selectedNodeIdentifiesOnConnect ? 'true' : 'false'"
        data-testid="nomad-identify"
        @click="toggleIdentifyOnConnect(selectedNode.destination_hash)"
    >
        <MaterialDesignIcon icon-name="fingerprint" class="size-5 shrink-0" />
        <span class="max-w-[5.5rem] truncate">{{ $t("nomadnet.identify_short") }}</span>
    </button>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    isPrivate: {
        type: Boolean,
        required: true,
    },
    selectedNodeIdentifiesOnConnect: {
        type: Boolean,
        required: true,
    },
    selectedNode: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    toggleIdentifyOnConnect: {
        type: Function,
        required: true,
    },
});
</script>
