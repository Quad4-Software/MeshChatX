<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- Footer Save Action -->
    <div class="pt-8 flex flex-wrap items-center justify-between gap-4 border-t border-sem-border">
        <button
            type="button"
            class="secondary-chip px-10! py-3! text-sm!"
            @click="$router.push({ name: 'interfaces' })"
        >
            Cancel
        </button>
        <button type="button" class="primary-chip px-4 py-2 text-sm" :disabled="isSaving" @click="saveInterface">
            <MaterialDesignIcon
                :icon-name="isSaving ? 'loading' : isEditingInterface ? 'content-save' : 'plus'"
                class="size-5"
                :class="{ 'animate-spin': isSaving }"
            />
            {{ isEditingInterface ? "Update Connection" : "Create Connection" }}
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    isSaving: {
        type: Boolean,
        required: true,
    },
    isEditingInterface: {
        type: Boolean,
        required: true,
    },
    saveInterface: {
        type: Function,
        required: true,
    },
});
</script>
