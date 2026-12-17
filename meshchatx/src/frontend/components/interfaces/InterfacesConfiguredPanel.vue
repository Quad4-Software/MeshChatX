<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="interfaces-subpanel space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-4">
            <div class="space-y-1">
                <div class="text-xs uppercase tracking-wide text-sem-fg-muted">Configured</div>
                <div class="text-xl font-semibold text-sem-fg">
                    Interfaces
                    <span v-if="filteredInterfaces.length > 0" class="ml-2 text-sm font-medium text-sem-fg-muted"
                        >({{ filteredInterfaces.length }})</span
                    >
                </div>
            </div>
            <div class="flex gap-2 flex-wrap">
                <button
                    type="button"
                    :class="filterChipClass(statusFilter === 'all')"
                    class="py-1! px-3!"
                    @click="setStatusFilter('all')"
                >
                    {{ $t("interfaces.all") }}
                </button>
                <button
                    type="button"
                    :class="filterChipClass(statusFilter === 'enabled')"
                    class="py-1! px-3!"
                    @click="setStatusFilter('enabled')"
                >
                    {{ $t("app.enabled") }}
                </button>
                <button
                    type="button"
                    :class="filterChipClass(statusFilter === 'disabled')"
                    class="py-1! px-3!"
                    @click="setStatusFilter('disabled')"
                >
                    {{ $t("app.disabled") }}
                </button>
            </div>
        </div>
        <div
            v-if="filteredInterfaces.length !== 0"
            class="grid gap-4 xl:grid-cols-2 2xl:grid-cols-3 3xl:grid-cols-4 4xl:grid-cols-5"
        >
            <Interface
                v-for="iface of filteredInterfaces"
                :key="iface._name"
                :iface="iface"
                :is-reticulum-running="isReticulumRunning"
                @enable="enableInterface(iface._name)"
                @disable="disableInterface(iface._name)"
                @edit="editInterface(iface._name)"
                @export="exportInterface(iface._name)"
                @share="shareInterface(iface)"
                @delete="deleteInterface(iface._name)"
                @reload="restartInterface(iface._name)"
            />
        </div>
        <LoadingState v-else-if="!interfacesLoaded" :message="$t('common.loading')" root-class="py-10" />
        <div
            v-else
            class="text-center py-10 px-4 text-gray-500 dark:text-sem-fg-secondary border border-dashed border-sem-border rounded-xl"
        >
            <MaterialDesignIcon icon-name="lan-disconnect" class="w-10 h-10 mx-auto mb-3" />
            <div class="text-lg font-semibold">{{ $t("interfaces.no_interfaces_found") }}</div>
            <div class="text-sm">
                {{
                    interfacesWithStats.length === 0
                        ? $t("interfaces.no_interfaces_yet")
                        : $t("interfaces.no_interfaces_description")
                }}
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import Interface from "./Interface.vue";
import LoadingState from "../LoadingState.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    filteredInterfaces: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    filterChipClass: {
        type: Function,
        required: true,
    },
    statusFilter: {
        type: String,
        required: true,
    },
    setStatusFilter: {
        type: Function,
        required: true,
    },
    isReticulumRunning: {
        type: Boolean,
        required: true,
    },
    enableInterface: {
        type: Function,
        required: true,
    },
    disableInterface: {
        type: Function,
        required: true,
    },
    editInterface: {
        type: Function,
        required: true,
    },
    exportInterface: {
        type: Function,
        required: true,
    },
    shareInterface: {
        type: Function,
        required: true,
    },
    deleteInterface: {
        type: Function,
        required: true,
    },
    restartInterface: {
        type: Function,
        required: true,
    },
    interfacesLoaded: {
        type: Boolean,
        required: true,
    },
    interfacesWithStats: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
});
</script>
