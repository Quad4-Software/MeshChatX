<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- Reticulum stack rebuild in flight (triggered here or elsewhere) -->
    <div
        v-if="reticulumBusy"
        class="flex shrink-0 items-center justify-center gap-2 border-b border-sem-border bg-sem-surface-muted/60 px-4 py-1.5 text-xs font-semibold text-sem-fg-muted sm:px-6"
        role="status"
    >
        <MaterialDesignIcon icon-name="loading" class="size-3.5 animate-spin text-sem-accent" />
        {{ $t("app.reloading_rns") }}
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    reticulumBusy: {
        type: Boolean,
        required: true,
    },
});
</script>
