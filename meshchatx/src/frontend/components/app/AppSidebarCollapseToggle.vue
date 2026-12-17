<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- toggle button for desktop (h-10 aligns with Messages/Nomad collapse rows) -->
    <div
        class="h-10 shrink-0 items-center gap-1 border-b border-sem-border px-2"
        :class="[
            isSidebarNavEditing && !isSidebarCollapsed ? 'flex' : 'hidden sm:flex',
            isSidebarCollapsed ? 'justify-center' : 'justify-end',
        ]"
    >
        <button
            v-if="isSidebarNavEditing && !isSidebarCollapsed"
            type="button"
            class="p-1.5 rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
            data-testid="sidebar-nav-layout-save"
            :title="$t('common.save')"
            :aria-label="$t('common.save')"
            @click="saveSidebarNavLayout"
        >
            <MaterialDesignIcon icon-name="content-save" class="size-5" />
        </button>
        <button
            type="button"
            class="p-1.5 rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted transition-colors hidden sm:inline-flex"
            @click="isSidebarCollapsed = !isSidebarCollapsed"
        >
            <MaterialDesignIcon :icon-name="isSidebarCollapsed ? 'chevron-right' : 'chevron-left'" class="size-5" />
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    isSidebarNavEditing: {
        type: Boolean,
        required: true,
    },
    saveSidebarNavLayout: {
        type: Function,
        required: true,
    },
});

const isSidebarCollapsed = defineModel("isSidebarCollapsed", {
    type: Boolean,
    required: true,
});
</script>
