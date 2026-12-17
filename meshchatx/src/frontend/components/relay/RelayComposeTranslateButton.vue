<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <button
        v-if="translationPacks.length"
        type="button"
        class="shrink-0 rounded-full border border-sem-border p-2.5! text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-fg disabled:opacity-40"
        :title="$t('translator.translate')"
        :disabled="!composer.trim() || isTranslatingComposer"
        @click="toggleRelayComposeTranslate"
    >
        <MaterialDesignIcon icon-name="translate" class="size-5" />
    </button>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    translationPacks: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    composer: {
        validator: (value) => value == null || typeof value === "string",
    },
    isTranslatingComposer: { type: Boolean, required: true },
    toggleRelayComposeTranslate: { type: Function, required: true },
});
</script>
