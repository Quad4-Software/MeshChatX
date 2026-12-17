<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- Header Section -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div class="min-w-0">
            <h1 class="text-2xl font-bold text-sem-fg flex items-center gap-2">
                <MaterialDesignIcon
                    :icon-name="isEditingInterface ? 'pencil' : 'plus-circle-outline'"
                    class="size-7 text-sem-accent"
                />
                {{ isEditingInterface ? $t("interfaces.edit_interface") : $t("interfaces.add_interface") }}
            </h1>
            <p class="text-sm text-sem-fg-muted mt-1">
                {{
                    isEditingInterface
                        ? "Update existing connection settings."
                        : "Create a new connection to the Reticulum network."
                }}
            </p>
        </div>
        <div class="flex gap-2 shrink-0">
            <RouterLink :to="{ name: 'interfaces' }" class="secondary-chip">
                <MaterialDesignIcon icon-name="arrow-left" class="size-4" />
                Back to List
            </RouterLink>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    isEditingInterface: {
        type: Boolean,
        required: true,
    },
});
</script>
