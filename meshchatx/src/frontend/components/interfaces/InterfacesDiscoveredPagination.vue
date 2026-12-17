<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="sortedDiscoveredInterfaces.length > discoveredPageSize || discoveredPage > 1"
        class="flex flex-wrap items-center justify-between gap-3 pt-1"
    >
        <div class="text-xs text-sem-fg-muted">
            {{ discoveredRangeStart }}-{{ discoveredRangeEnd }} of
            {{ sortedDiscoveredInterfaces.length }}
        </div>
        <div class="flex items-center gap-2">
            <select
                v-model.number="discoveredPageSize"
                class="input-field w-auto! py-1! text-xs"
                aria-label="Items per page"
            >
                <option :value="24">24</option>
                <option :value="48">48</option>
                <option :value="96">96</option>
                <option :value="192">192</option>
            </select>
            <button
                type="button"
                class="secondary-chip text-xs py-1! px-3!"
                :disabled="discoveredPage <= 1"
                @click="discoveredPage -= 1"
            >
                <MaterialDesignIcon icon-name="chevron-left" class="w-4 h-4" />
                {{ $t("interfaces.previous") }}
            </button>
            <span class="text-xs text-sem-fg-muted"> {{ discoveredPage }} / {{ discoveredPageCount }} </span>
            <button
                type="button"
                class="secondary-chip text-xs py-1! px-3!"
                :disabled="discoveredPage >= discoveredPageCount"
                @click="discoveredPage += 1"
            >
                {{ $t("interfaces.next") }}
                <MaterialDesignIcon icon-name="chevron-right" class="w-4 h-4" />
            </button>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    sortedDiscoveredInterfaces: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    discoveredRangeStart: {
        required: true,
        validator: (value) => value == null || typeof value === "number",
    },
    discoveredRangeEnd: {
        required: true,
        validator: (value) => value == null || typeof value === "number",
    },
    discoveredPageCount: {
        required: true,
        validator: (value) => value == null || typeof value === "number",
    },
});

const discoveredPageSize = defineModel("discoveredPageSize", {
    required: true,
    validator: (value) => value == null || typeof value === "number",
});

const discoveredPage = defineModel("discoveredPage", {
    required: true,
    validator: (value) => value == null || typeof value === "number",
});
</script>
