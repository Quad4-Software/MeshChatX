<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- No selection placeholder -->
    <div
        v-if="!newInterfaceType"
        class="h-48 flex flex-col items-center justify-center text-center p-6 border-2 border-dashed border-sem-border rounded-3xl"
    >
        <MaterialDesignIcon icon-name="arrow-left-bold" class="size-10 text-gray-200 dark:text-sem-fg animate-pulse" />
        <p class="text-sm text-sem-fg-muted dark:text-sem-fg-secondary mt-2">
            Select an interface type to configure connection settings.
        </p>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    newInterfaceType: {
        validator: (value) => value == null || typeof value === "string",
    },
});
</script>
