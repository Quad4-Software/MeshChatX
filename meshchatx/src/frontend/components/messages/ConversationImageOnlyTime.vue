<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- image-only: inline timestamp overlay (no bubble) -->
    <div
        v-if="cv.isImageOnlyMessage(chatItem) && (entry.showTimestamp !== false || chatItem.is_outbound)"
        class="flex items-center gap-1.5 select-none mt-0.5"
        :class="chatItem.is_outbound ? 'justify-end' : 'justify-start'"
    >
        <span v-if="entry.showTimestamp !== false" class="text-[9px] opacity-50 font-medium">
            {{ cv.formatTimeAgo(messageSentTimestampIso(chatItem.lxmf_message)) }}
        </span>
        <template v-if="chatItem.is_outbound">
            <MaterialDesignIcon
                v-if="chatItem.lxmf_message.state === 'delivered'"
                :icon-name="cv.outboundBubbleStatusIconName(chatItem.lxmf_message)"
                class="size-3 opacity-50"
                :title="cv.outboundBubbleStatusTitle(chatItem.lxmf_message)"
            />
            <MaterialDesignIcon
                v-else-if="['sent', 'propagated', 'unknown'].includes(chatItem.lxmf_message.state)"
                :icon-name="cv.outboundBubbleStatusIconName(chatItem.lxmf_message)"
                class="size-3 opacity-50"
                :title="cv.outboundBubbleStatusTitle(chatItem.lxmf_message)"
            />
            <span
                v-else-if="['failed', 'cancelled', 'rejected'].includes(chatItem.lxmf_message.state)"
                class="text-[9px] font-bold uppercase tracking-wider text-sem-danger"
            >
                {{ chatItem.lxmf_message.state === "rejected" ? $t("messages.rejected") : $t("messages.failed") }}
            </span>
            <button
                v-if="cv.canCancelOutboundSend(chatItem)"
                type="button"
                data-testid="cancel-send-inline"
                class="inline-flex items-center justify-center size-3.5 rounded-full text-sem-fg-muted hover:text-sem-fg hover:bg-sem-surface-muted transition-colors"
                :title="$t('messages.cancel_send')"
                @click.stop="cv.cancelSendingMessage(chatItem)"
            >
                <MaterialDesignIcon icon-name="close" class="size-3" />
            </button>
        </template>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import { messageSentTimestampIso } from "../../js/messageTimestampGrouping.js";

defineOptions({ name: "ConversationImageOnlyTime" });

defineProps({
    chatItem: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
    cv: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
    entry: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
});
</script>
