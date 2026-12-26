<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        class="interfaces-section interfaces-section--hero flex flex-col lg:flex-row lg:items-center justify-between gap-4"
    >
        <div class="space-y-3 flex-1 min-w-0">
            <div class="text-xs uppercase tracking-wide text-sem-fg-muted">
                {{ $t("interfaces.manage") }}
            </div>
            <div class="text-3xl font-black text-sem-fg tracking-tight">
                {{ $t("interfaces.title") }}
            </div>
            <div class="text-sm text-sem-fg-muted leading-relaxed max-w-xl">
                {{ $t("interfaces.description") }}
            </div>
            <div class="flex flex-wrap gap-2 pt-2">
                <RouterLink
                    :to="{ name: 'interfaces.add' }"
                    class="primary-chip px-4 py-2 text-sm min-h-[44px] sm:min-h-0 items-center justify-center hidden sm:inline-flex"
                >
                    <MaterialDesignIcon icon-name="plus" class="w-4 h-4 shrink-0" />
                    {{ $t("interfaces.add_interface") }}
                </RouterLink>
                <button type="button" class="secondary-chip text-sm" @click="showImportInterfacesModal">
                    <MaterialDesignIcon icon-name="import" class="w-4 h-4 shrink-0" />
                    {{ $t("interfaces.import") }}
                </button>
                <button type="button" class="secondary-chip text-sm" @click="exportInterfaces">
                    <MaterialDesignIcon icon-name="export" class="w-4 h-4 shrink-0" />
                    {{ $t("interfaces.export_all") }}
                </button>
                <button
                    type="button"
                    class="secondary-chip text-sm transition-shadow"
                    :class="
                        showRestartReminder
                            ? 'ring-2 ring-sem-warning shadow-lg shadow-amber-500/40 animate-pulse motion-reduce:animate-none'
                            : ''
                    "
                    :disabled="reloadingRns"
                    @click="reloadRns"
                >
                    <MaterialDesignIcon icon-name="restart" class="w-4 h-4 shrink-0" />
                    <span>{{ reloadingRns ? $t("app.reloading_rns") : "Restart RNS" }}</span>
                </button>
            </div>
        </div>

        <div class="w-full md:w-96 shrink-0 space-y-4">
            <SearchInput v-model="searchTerm" :placeholder="$t('interfaces.search_placeholder')" />
            <div>
                <select
                    v-model="typeFilter"
                    class="w-full px-4 py-2.5 bg-sem-surface border border-sem-border rounded-xl text-sm focus:outline-hidden focus:ring-2 focus:ring-sem-info/50 text-sem-fg"
                >
                    <option value="all">{{ $t("interfaces.all_types") }}</option>
                    <option v-for="type in sortedInterfaceTypes" :key="type" :value="type">
                        {{ type }}
                    </option>
                </select>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SearchInput from "../SearchInput.vue";

defineProps({
    showRestartReminder: {
        type: Boolean,
        required: true,
    },
    showImportInterfacesModal: {
        type: Function,
        required: true,
    },
    exportInterfaces: {
        type: Function,
        required: true,
    },
    reloadingRns: {
        type: Boolean,
        required: true,
    },
    reloadRns: {
        type: Function,
        required: true,
    },
    sortedInterfaceTypes: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
});

const searchTerm = defineModel("searchTerm", {
    required: true,
    validator: (value) => typeof value === "string",
});

const typeFilter = defineModel("typeFilter", {
    required: true,
    validator: (value) => typeof value === "string",
});
</script>
