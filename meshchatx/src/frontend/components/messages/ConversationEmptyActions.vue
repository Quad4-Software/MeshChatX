<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full mb-8">
        <button
            type="button"
            class="flex flex-col items-center gap-2 p-3 rounded-xl bg-sem-surface border border-sem-border hover:border-sem-accent/60 hover:bg-sem-surface-muted transition-colors"
            @click="focusComposeInput"
        >
            <MaterialDesignIcon icon-name="plus" class="size-5 text-sem-accent" />
            <span class="text-xs font-medium text-sem-fg">{{ $t("app.compose") }}</span>
        </button>

        <button
            type="button"
            class="flex flex-col items-center gap-2 p-3 rounded-xl bg-sem-surface border border-sem-border hover:border-sem-accent/60 hover:bg-sem-surface-muted transition-colors"
            @click="syncPropagationNode"
        >
            <span class="relative inline-flex size-5 text-sem-accent">
                <MaterialDesignIcon icon-name="email-outline" class="size-5" />
                <MaterialDesignIcon
                    :icon-name="propagationSyncOverlayIcon"
                    class="absolute -top-1 -right-1.5 size-3 rounded-full bg-sem-surface"
                    :class="{
                        'animate-spin-reverse text-sem-info': isSyncingPropagationNode,
                        'text-sem-success': !isSyncingPropagationNode && propagationSyncResult === 'success',
                        'text-sem-danger': !isSyncingPropagationNode && propagationSyncResult === 'error',
                        'text-sem-fg-muted': !isSyncingPropagationNode && propagationSyncResult == null,
                    }"
                />
            </span>
            <span class="text-xs font-medium text-sem-fg">{{
                isSyncingPropagationNode ? $t("app.syncing") : $t("app.sync_now")
            }}</span>
        </button>

        <button
            type="button"
            class="flex flex-col items-center gap-2 p-3 rounded-xl bg-sem-surface border border-sem-border hover:border-sem-accent/60 hover:bg-sem-surface-muted transition-colors"
            @click="copyMyAddress"
        >
            <MaterialDesignIcon icon-name="content-copy" class="size-5 text-sem-accent" />
            <span class="text-xs font-medium text-sem-fg">{{ $t("messages.my_address") }}</span>
        </button>

        <button
            type="button"
            class="flex flex-col items-center gap-2 p-3 rounded-xl bg-sem-surface border border-sem-border hover:border-sem-accent/60 hover:bg-sem-surface-muted transition-colors"
            @click="$router.push({ name: 'identities' })"
        >
            <MaterialDesignIcon icon-name="account-multiple" class="size-5 text-sem-accent" />
            <span class="text-xs font-medium text-sem-fg">{{ $t("app.identities") }}</span>
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    focusComposeInput: { type: Function, required: true },
    syncPropagationNode: { type: Function, required: true },
    propagationSyncOverlayIcon: {
        validator: (value) => value == null || typeof value === "string",
    },
    isSyncingPropagationNode: { type: Boolean, required: true },
    propagationSyncResult: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    copyMyAddress: { type: Function, required: true },
});
</script>
