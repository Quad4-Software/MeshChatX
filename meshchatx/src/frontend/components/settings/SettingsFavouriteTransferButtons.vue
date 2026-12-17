<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <button
        type="button"
        class="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border border-sem-success bg-sem-surface-muted/50 hover:border-sem-success transition group"
        @click="exportNomadnetFavouritesLayout"
    >
        <MaterialDesignIcon icon-name="file-export" class="size-6 text-sem-success group-hover:scale-110 transition" />
        <div class="text-sm font-bold">
            {{ $t("maintenance.export_nomadnet_favourites") }}
        </div>
    </button>

    <button
        type="button"
        class="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border border-sem-info bg-sem-surface-muted/50 hover:border-sem-info transition group"
        @click="triggerNomadnetFavouritesImport"
    >
        <MaterialDesignIcon icon-name="import" class="size-6 text-sem-info group-hover:scale-110 transition" />
        <div class="text-sm font-bold">
            {{ $t("maintenance.import_nomadnet_favourites") }}
        </div>
    </button>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    exportNomadnetFavouritesLayout: {
        type: Function,
        required: true,
    },
    triggerNomadnetFavouritesImport: {
        type: Function,
        required: true,
    },
});
</script>
