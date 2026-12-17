<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- reply preview -->
    <div
        v-if="replyingTo"
        class="mt-2 p-2 rounded-xl bg-sem-surface-muted/50 border border-sem-border/50 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-2 duration-200"
    >
        <div class="flex-1 min-w-0 border-l-2 border-sem-accent pl-3">
            <div class="flex items-center gap-1 text-[11px] font-medium text-sem-accent mb-0.5">
                <MaterialDesignIcon icon-name="reply" class="size-3" />
                {{ $t("messages.replying_to") }}
            </div>
            <div class="text-xs text-sem-fg-muted truncate italic">
                {{ replyingTo.lxmf_message.content || $t("messages.attachment_placeholder") }}
            </div>
        </div>
        <button
            type="button"
            class="p-1.5 hover:bg-sem-surface-muted hover:bg-sem-surface-muted rounded-lg transition-colors text-sem-fg-muted hover:text-sem-fg-muted hover:text-sem-fg"
            @click="cancelReply"
        >
            <MaterialDesignIcon icon-name="close" class="w-4 h-4" />
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    replyingTo: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    cancelReply: { type: Function, required: true },
});
</script>
