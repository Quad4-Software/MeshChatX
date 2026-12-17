// SPDX-License-Identifier: 0BSD

import { documentIsHidden } from "../../js/idlePower.js";
import { useConfigStore } from "../../js/stores/configStore";

export function useConversationOutboundChrome(options = {}) {
    const {
        _isPendingOutboundHash,
        deliveryHelptipCache,
        isOutboundWaitingBubble,
        outboundSendingStatusTooltip,
        props,
        selectedPeerChatItems,
        sendStatusTickInterval,
        sendStatusUiMs,
        t,
        usesThemeOutboundBubbleColor,
    } = options;

    function _hexToRgb(hex) {
        const s = String(hex ?? "")
            .trim()
            .replace(/^#/, "");
        if (s.length !== 6 || !/^[0-9a-fA-F]{6}$/.test(s)) {
            return null;
        }
        return {
            r: parseInt(s.slice(0, 2), 16),
            g: parseInt(s.slice(2, 4), 16),
            b: parseInt(s.slice(4, 6), 16),
        };
    }

    function _hexRelativeLuminance(hex) {
        const rgb = _hexToRgb(hex);
        if (!rgb) {
            return null;
        }
        const toLinear = (c) => {
            const x = c / 255;
            return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
        };
        const R = toLinear(rgb.r);
        const G = toLinear(rgb.g);
        const B = toLinear(rgb.b);
        return 0.2126 * R + 0.7152 * G + 0.0722 * B;
    }

    function waitingBubbleBorderForHex(hex) {
        const lum = _hexRelativeLuminance(hex);
        if (lum == null) {
            return "1px solid rgba(15, 23, 42, 0.12)";
        }
        return lum > 0.45 ? "1px solid rgba(15, 23, 42, 0.12)" : "1px solid rgba(255, 255, 255, 0.14)";
    }

    function isOutboundSendingBusy(chatItem) {
        const m = chatItem?.lxmf_message;
        if (!chatItem?.is_outbound || !m) {
            return false;
        }
        return ["outbound", "sending", "generating"].includes(m.state);
    }

    function isOutboundPendingForUi(chatItem) {
        const m = chatItem?.lxmf_message;
        if (!chatItem?.is_outbound || !m) {
            return false;
        }
        if (m._pendingPathfinding) {
            return true;
        }
        return ["outbound", "sending", "generating"].includes(m.state);
    }

    function canCancelOutboundSend(chatItem) {
        if (!chatItem?.is_outbound || !chatItem.lxmf_message?.hash) {
            return false;
        }
        if (_isPendingOutboundHash(chatItem.lxmf_message.hash)) {
            return true;
        }
        return isOutboundPendingForUi(chatItem);
    }

    function isOutboundResendable(chatItem) {
        const m = chatItem?.lxmf_message;
        if (!chatItem?.is_outbound || !m) {
            return false;
        }
        const state = m.state;
        if (["delivered", "rejected"].includes(state)) {
            return false;
        }
        if (["failed", "cancelled"].includes(state)) {
            return true;
        }
        // Undelivered rows that stopped moving: live objects get retried
        // by LXMF, but a dead row (lost receipt, restarted backend, or a
        // demoted state) sits in a progress state forever with no
        // recourse. Show retry once the message is old enough to be stale.
        const ts = typeof m.timestamp === "number" ? m.timestamp * 1000 : Date.parse(m.created_at ?? "");
        return ts > 0 && Date.now() - ts > 5 * 60 * 1000;
    }

    function isOutboundSendEscalated(chatItem) {
        const m = chatItem?.lxmf_message;
        if (!chatItem?.is_outbound || !m) {
            return false;
        }
        if (!isOutboundPendingForUi(chatItem)) {
            return false;
        }
        const created = m.created_at ? new Date(m.created_at).getTime() : 0;
        if (!created) {
            return false;
        }
        return sendStatusUiMs.value - created >= 3000;
    }

    function showRichOutboundPendingUi(chatItem) {
        if (useConfigStore().detailedOutboundSendStatus) {
            return true;
        }
        return isOutboundSendEscalated(chatItem);
    }

    function _shouldTickOutboundSendStatusUi() {
        return selectedPeerChatItems.value.some((item) => isOutboundPendingForUi(item));
    }

    function _scheduleOutboundSendStatusTick() {
        if (sendStatusTickInterval.value) {
            clearInterval(sendStatusTickInterval.value);
            sendStatusTickInterval.value = null;
        }
        if (!_shouldTickOutboundSendStatusUi() || documentIsHidden()) {
            return;
        }
        sendStatusUiMs.value = Date.now();
        sendStatusTickInterval.value = setInterval(() => {
            sendStatusUiMs.value = Date.now();
        }, 1000);
    }

    function isThemeOutboundBubble(chatItem) {
        if (!chatItem?.is_outbound) {
            return false;
        }
        const st = chatItem.lxmf_message?.state;
        if (["cancelled", "failed"].includes(st)) {
            return false;
        }
        return usesThemeOutboundBubbleColor.value;
    }

    function outboundBubbleSurfaceClass(chatItem) {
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

    function outboundBubbleFooterTimeClass(chatItem) {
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

    function outboundSendingStatusIconClass(chatItem) {
        if (isOutboundWaitingBubble(chatItem)) {
            return "text-sem-fg-muted";
        }
        if (isThemeOutboundBubble(chatItem)) {
            return "text-sem-bubble-outbound";
        }
        return "text-white";
    }

    function outboundReplySnippetTitleClass(chatItem) {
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

    function outboundAttachmentCaptionClass(chatItem) {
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

    function outboundBubbleDeliveredIconClass(chatItem) {
        if (isThemeOutboundBubble(chatItem)) {
            return "text-sem-bubble-outbound";
        }
        return "text-white/85";
    }

    function outboundBubbleSentCheckIconClass(chatItem) {
        if (isThemeOutboundBubble(chatItem)) {
            return "text-sem-bubble-outbound";
        }
        return "text-white";
    }

    function outboundBubblePendingCheckIconClass(chatItem) {
        if (isThemeOutboundBubble(chatItem)) {
            return "text-sem-bubble-outbound opacity-50";
        }
        return "text-white opacity-50";
    }

    function outboundEmbeddedCardClass(chatItem) {
        if (!chatItem?.is_outbound) {
            return "";
        }
        if (isThemeOutboundBubble(chatItem)) {
            return "bg-sem-bubble-outbound/10 text-sem-fg border-sem-bubble-outbound/30 hover:bg-sem-bubble-outbound/15";
        }
        return "bg-sem-surface/20 text-white border-white/20 hover:bg-sem-surface/30";
    }

    function outboundEmbeddedSecondaryTextClass(chatItem) {
        if (!chatItem?.is_outbound) {
            return "";
        }
        if (isThemeOutboundBubble(chatItem)) {
            return "text-sem-bubble-outbound/75";
        }
        return "text-white/60";
    }

    function outboundExpandedActionsShellClass(chatItem) {
        if (!chatItem?.is_outbound) {
            return "border-sem-border bg-sem-surface-muted";
        }
        if (isThemeOutboundBubble(chatItem)) {
            return "border-sem-bubble-outbound/20 bg-sem-bubble-outbound/5";
        }
        return "border-white/20 bg-sem-surface/10";
    }

    function outboundMessageMenuButtonClass(chatItem) {
        if (!chatItem?.is_outbound) {
            return "text-sem-fg-muted hover:text-sem-fg";
        }
        if (isThemeOutboundBubble(chatItem)) {
            return "text-sem-bubble-outbound";
        }
        return "text-white/90 hover:text-white";
    }

    function outboundMessageMenuButtonHoverClass(chatItem) {
        if (!chatItem?.is_outbound) {
            return "hover:bg-sem-surface-muted hover:bg-sem-surface-muted";
        }
        if (isThemeOutboundBubble(chatItem)) {
            return "hover:bg-sem-bubble-outbound/10";
        }
        return "hover:bg-sem-surface/20";
    }

    function outboundBubbleStatusHoverTitle(lxmfMessage) {
        if (!lxmfMessage) {
            return "";
        }
        const synthetic = { is_outbound: true, lxmf_message: lxmfMessage };
        if (!showRichOutboundPendingUi(synthetic)) {
            return t("messages.sending_ellipsis");
        }
        if (lxmfMessage._pendingPathfinding) {
            return t("messages.outbound_pathfinding_short");
        }
        if (lxmfMessage.solving_stamps) {
            return t("messages.outbound_solving_stamps_short");
        }
        if (lxmfMessage.state === "generating") {
            return t("messages.outbound_preparing_message_short");
        }
        if (lxmfMessage.state === "sending" && (lxmfMessage.progress ?? 0) > 0) {
            return t("messages.outbound_sending_with_progress", {
                progress: Number(lxmfMessage.progress).toFixed(0),
            });
        }
        if (lxmfMessage.state === "sending") {
            return t("messages.outbound_sending_short");
        }
        if (lxmfMessage.state === "outbound") {
            if (lxmfMessage.method === "propagated") {
                return t("messages.outbound_pending_propagation");
            }
            return t("messages.outbound_outbound_short");
        }
        return outboundSendingStatusTooltip(lxmfMessage);
    }

    function outboundBubbleFailedTitle(lxmfMessage) {
        if (!lxmfMessage) {
            return "";
        }
        if (lxmfMessage.state === "rejected") {
            return "Rejected";
        }
        if (lxmfMessage.state === "cancelled") {
            return "Cancelled";
        }
        if (lxmfMessage.method === "opportunistic") {
            return t("messages.opportunistic_deferred_tooltip");
        }
        const peerHash = lxmfMessage?.destination_hash || props.selectedPeer?.destination_hash;
        const cached = peerHash ? deliveryHelptipCache[(peerHash || "").toLowerCase()] : null;
        if (cached?.firstTipLine) {
            return cached.firstTipLine;
        }
        return t("messages.failed_waiting_announce_tooltip");
    }

    return {
        _hexToRgb,
        _hexRelativeLuminance,
        waitingBubbleBorderForHex,
        isOutboundSendingBusy,
        isOutboundPendingForUi,
        canCancelOutboundSend,
        isOutboundResendable,
        isOutboundSendEscalated,
        showRichOutboundPendingUi,
        _shouldTickOutboundSendStatusUi,
        _scheduleOutboundSendStatusTick,
        isThemeOutboundBubble,
        outboundBubbleSurfaceClass,
        outboundBubbleFooterTimeClass,
        outboundSendingStatusIconClass,
        outboundReplySnippetTitleClass,
        outboundAttachmentCaptionClass,
        outboundBubbleDeliveredIconClass,
        outboundBubbleSentCheckIconClass,
        outboundBubblePendingCheckIconClass,
        outboundEmbeddedCardClass,
        outboundEmbeddedSecondaryTextClass,
        outboundExpandedActionsShellClass,
        outboundMessageMenuButtonClass,
        outboundMessageMenuButtonHoverClass,
        outboundBubbleStatusHoverTitle,
        outboundBubbleFailedTitle,
    };
}
