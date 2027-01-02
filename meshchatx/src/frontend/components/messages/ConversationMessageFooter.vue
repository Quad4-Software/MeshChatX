<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- message footer: timestamp and status icons -->
    <div
        v-if="entry.showTimestamp !== false || chatItem.is_outbound"
        class="flex items-center justify-end gap-1.5 mt-1.5 select-none h-3"
    >
        <span
            v-if="parsedItems?.paperMessage && cv.isPaperMessageIngested(chatItem)"
            class="inline-flex items-center opacity-80"
            :title="$t('messages.paper_message_ingested')"
        >
            <MaterialDesignIcon icon-name="qrcode" class="size-3" />
        </span>
        <span
            v-if="entry.showTimestamp !== false"
            class="text-[9px] opacity-80 font-medium"
            :class="cv.outboundBubbleFooterTimeClass(chatItem)"
            :title="cv.getMessageInfoLines(chatItem.lxmf_message, chatItem.is_outbound).join('\n')"
        >
            {{ cv.formatTimeAgo(messageSentTimestampIso(chatItem.lxmf_message)) }}
        </span>

        <!-- outbound status icons -->
        <div v-if="chatItem.is_outbound" class="flex items-center gap-1">
            <span
                v-if="cv.isOpportunisticDeferredDelivery(chatItem.lxmf_message)"
                class="text-[9px] font-bold uppercase tracking-wider"
                :class="cv.isThemeOutboundBubble(chatItem) ? 'text-sem-warning' : 'text-sem-warning'"
            >
                {{ $t("messages.opportunistic_deferred_label") }}
            </span>
            <span
                v-else-if="['failed', 'cancelled', 'rejected'].includes(chatItem.lxmf_message.state)"
                class="text-[9px] font-bold uppercase tracking-wider text-white"
            >
                {{
                    chatItem.lxmf_message.state === "rejected"
                        ? $t("messages.rejected")
                        : chatItem.lxmf_message.state === "cancelled"
                          ? $t("messages.cancelled")
                          : $t("messages.failed_waiting_announce")
                }}
            </span>
            <button
                v-if="cv.isOutboundResendable(chatItem)"
                type="button"
                class="ml-0.5 p-0.5 rounded-sm hover:bg-sem-surface/20 transition-colors"
                :title="$t('messages.retry')"
                @click.stop="cv.retrySendingMessage(chatItem)"
            >
                <MaterialDesignIcon icon-name="refresh" class="size-3 text-white" />
            </button>

            <!-- delivered / sent: method-aware status icon -->
            <MaterialDesignIcon
                v-if="chatItem.lxmf_message.state === 'delivered'"
                :icon-name="cv.outboundBubbleStatusIconName(chatItem.lxmf_message)"
                class="size-3"
                :class="cv.outboundBubbleDeliveredIconClass(chatItem)"
                :title="cv.outboundBubbleStatusTitle(chatItem.lxmf_message)"
            />
            <!-- sent: include unknown for initial outbound when server confirmed creation -->
            <MaterialDesignIcon
                v-else-if="['sent', 'propagated', 'unknown'].includes(chatItem.lxmf_message.state)"
                :icon-name="cv.outboundBubbleStatusIconName(chatItem.lxmf_message)"
                class="size-3"
                :class="cv.outboundBubbleSentCheckIconClass(chatItem)"
                :title="cv.outboundBubbleStatusTitle(chatItem.lxmf_message)"
            />
            <svg
                v-if="cv.showRichOutboundPendingUi(chatItem) && cv.isOutboundPendingForUi(chatItem)"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                class="animate-spin size-3.5 shrink-0"
                :class="cv.outboundSendingStatusIconClass(chatItem)"
                :title="cv.outboundBubbleStatusHoverTitle(chatItem.lxmf_message)"
            >
                <title>
                    {{ cv.outboundBubbleStatusHoverTitle(chatItem.lxmf_message) }}
                </title>
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path
                    class="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                ></path>
            </svg>
            <MaterialDesignIcon
                v-else-if="cv.isOutboundPendingForUi(chatItem)"
                icon-name="check"
                class="size-3"
                :class="cv.outboundBubblePendingCheckIconClass(chatItem)"
                :title="$t('messages.sending_ellipsis')"
            />
            <div
                v-else-if="cv.isOpportunisticDeferredDelivery(chatItem.lxmf_message)"
                class="relative flex size-3.5 shrink-0 items-center justify-center rounded-full border border-dashed border-sem-warning/20"
                :title="$t('messages.opportunistic_deferred_tooltip')"
            >
                <MaterialDesignIcon icon-name="clock-outline" class="size-2.5 text-amber-200/95" />
            </div>
            <!-- failed/cancelled/rejected: alert -->
            <MaterialDesignIcon
                v-else-if="['failed', 'cancelled', 'rejected'].includes(chatItem.lxmf_message.state)"
                icon-name="alert-circle-outline"
                class="size-3 text-white"
                :title="cv.outboundBubbleFailedTitle(chatItem.lxmf_message)"
            />
            <button
                v-if="cv.canCancelOutboundSend(chatItem)"
                type="button"
                data-testid="cancel-send-inline"
                class="inline-flex items-center justify-center -mr-0.5 size-3.5 rounded-full opacity-80 hover:opacity-100 hover:bg-black/15 transition-colors"
                :title="$t('messages.cancel_send')"
                @click.stop="cv.cancelSendingMessage(chatItem)"
            >
                <MaterialDesignIcon icon-name="close" class="size-3" />
            </button>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import { messageSentTimestampIso } from "../../js/messageTimestampGrouping.js";

defineOptions({ name: "ConversationMessageFooter" });

defineProps({
    entry: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
    chatItem: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
    cv: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
    parsedItems: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
});
</script>
