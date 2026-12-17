// SPDX-License-Identifier: 0BSD

import { computed } from "vue";
import { useConfigStore } from "../../js/stores/configStore";
import { isOutboundWaitingBubble } from "./conversationMessageHelpers.js";

export let usesThemeOutboundBubbleColor;

export function createUsesThemeOutboundBubbleColor() {
    usesThemeOutboundBubbleColor = computed(() => {
        const c = useConfigStore().config?.message_outbound_bubble_color;
        if (c == null || String(c).trim() === "") {
            return true;
        }
        return String(c).trim().toLowerCase() === "#4f46e5";
    });
    return usesThemeOutboundBubbleColor;
}

export function isThemeOutboundBubble(chatItem) {
    if (!chatItem?.is_outbound) {
        return false;
    }
    const st = chatItem.lxmf_message?.state;
    if (["cancelled", "failed"].includes(st)) {
        return false;
    }
    return usesThemeOutboundBubbleColor.value;
}

export function outboundBubbleSurfaceClass(chatItem) {
    if (!chatItem?.is_outbound) {
        return "";
    }
    if (["cancelled", "failed"].includes(chatItem.lxmf_message.state)) {
        return "";
    }
    if (chatItem.lxmf_message.is_spam) {
        return "";
    }
    if (chatItem.lxmf_message?._pendingPathfinding) {
        return "";
    }
    if (!usesThemeOutboundBubbleColor.value) {
        return "shadow-xs";
    }
    return "shadow-xs bg-sem-bubble-outbound/10 text-sem-fg border border-sem-bubble-outbound/25 dark:bg-sem-bubble-outbound/15";
}

export function outboundBubbleFooterTimeClass(chatItem) {
    if (!chatItem.is_outbound) {
        return "text-sem-fg-muted";
    }
    if (isOutboundWaitingBubble(chatItem)) {
        return "text-sem-fg-muted";
    }
    if (isThemeOutboundBubble(chatItem)) {
        return "text-sem-bubble-outbound";
    }
    return "text-white";
}

export function outboundSendingStatusIconClass(chatItem) {
    if (isOutboundWaitingBubble(chatItem)) {
        return "text-sem-fg-muted";
    }
    if (isThemeOutboundBubble(chatItem)) {
        return "text-sem-bubble-outbound";
    }
    return "text-white";
}

export function outboundReplySnippetTitleClass(chatItem) {
    if (!chatItem.is_outbound) {
        return "text-sem-info/80";
    }
    if (isOutboundWaitingBubble(chatItem)) {
        return "text-sem-fg";
    }
    if (isThemeOutboundBubble(chatItem)) {
        return "text-sem-bubble-outbound";
    }
    return "text-white/80";
}

export function outboundAttachmentCaptionClass(chatItem) {
    if (!chatItem.is_outbound) {
        return "text-sem-fg-muted";
    }
    if (isOutboundWaitingBubble(chatItem)) {
        return "text-sem-fg-muted";
    }
    if (isThemeOutboundBubble(chatItem)) {
        return "text-sem-bubble-outbound";
    }
    return "text-white";
}

export function outboundBubbleDeliveredIconClass(chatItem) {
    if (isThemeOutboundBubble(chatItem)) {
        return "text-sem-bubble-outbound";
    }
    return "text-white/85";
}

export function outboundBubbleSentCheckIconClass(chatItem) {
    if (isThemeOutboundBubble(chatItem)) {
        return "text-sem-bubble-outbound";
    }
    return "text-white";
}

export function outboundBubblePendingCheckIconClass(chatItem) {
    if (isThemeOutboundBubble(chatItem)) {
        return "text-sem-bubble-outbound opacity-50";
    }
    return "text-white opacity-50";
}

export function outboundEmbeddedCardClass(chatItem) {
    if (!chatItem?.is_outbound) {
        return "";
    }
    if (isThemeOutboundBubble(chatItem)) {
        return "bg-sem-bubble-outbound/10 text-sem-fg border-sem-bubble-outbound/30 hover:bg-sem-bubble-outbound/15";
    }
    return "bg-sem-surface/20 text-white border-white/20 hover:bg-sem-surface/30";
}

export function outboundEmbeddedSecondaryTextClass(chatItem) {
    if (!chatItem?.is_outbound) {
        return "";
    }
    if (isThemeOutboundBubble(chatItem)) {
        return "text-sem-bubble-outbound/75";
    }
    return "text-white/60";
}

export function outboundExpandedActionsShellClass(chatItem) {
    if (!chatItem?.is_outbound) {
        return "border-sem-border bg-sem-surface-muted";
    }
    if (isThemeOutboundBubble(chatItem)) {
        return "border-sem-bubble-outbound/20 bg-sem-bubble-outbound/5";
    }
    return "border-white/20 bg-sem-surface/10";
}

export function outboundMessageMenuButtonClass(chatItem) {
    if (!chatItem?.is_outbound) {
        return "text-sem-fg-muted hover:text-sem-fg";
    }
    if (isThemeOutboundBubble(chatItem)) {
        return "text-sem-bubble-outbound";
    }
    return "text-white/90 hover:text-white";
}

export function outboundMessageMenuButtonHoverClass(chatItem) {
    if (!chatItem?.is_outbound) {
        return "hover:bg-sem-surface-muted hover:bg-sem-surface-muted";
    }
    if (isThemeOutboundBubble(chatItem)) {
        return "hover:bg-sem-bubble-outbound/10";
    }
    return "hover:bg-sem-surface/20";
}
