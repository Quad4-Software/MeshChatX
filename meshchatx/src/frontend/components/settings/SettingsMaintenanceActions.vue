<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="divide-y divide-sem-border/60 rounded-xl border border-sem-border/60 overflow-hidden">
        <button
            v-for="action in maintenanceActions"
            :key="action.key"
            type="button"
            class="w-full flex items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-sem-surface-muted/60"
            @click="action.handler"
        >
            <MaterialDesignIcon :icon-name="action.icon" class="size-5 shrink-0 text-sem-fg-muted" />
            <div class="flex-1 min-w-0">
                <div class="text-sm font-medium text-sem-fg">{{ $t(action.title) }}</div>
                <div class="text-xs text-sem-fg-muted mt-0.5">{{ $t(action.desc) }}</div>
            </div>
            <MaterialDesignIcon icon-name="chevron-right" class="size-4 shrink-0 text-sem-fg-muted/60" />
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    maintenanceActions: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
});
</script>
