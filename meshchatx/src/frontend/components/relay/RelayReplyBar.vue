<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="replyTarget"
        class="mb-2 flex items-center gap-2 rounded-xl border border-sem-border bg-sem-surface/80 backdrop-blur-md px-3 py-1.5 shadow-xs"
    >
        <MaterialDesignIcon icon-name="reply" class="size-4 shrink-0 text-sem-accent" />
        <div class="min-w-0 flex-1 text-xs">
            <span class="font-semibold text-sem-accent">
                {{ $t("messages.replying_to") }} {{ replyTarget.author }}
            </span>
            <div class="truncate text-sem-fg-muted italic">{{ replyTarget.text }}</div>
        </div>
        <button
            type="button"
            class="shrink-0 rounded p-1 text-sem-fg-muted hover:bg-sem-surface-raised hover:text-sem-fg"
            :title="$t('common.cancel')"
            @click="replyTarget = null"
        >
            <MaterialDesignIcon icon-name="close" class="size-4" />
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const replyTarget = defineModel("replyTarget", {
    validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
});
</script>
