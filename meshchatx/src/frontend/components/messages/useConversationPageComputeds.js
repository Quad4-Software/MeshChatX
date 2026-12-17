// SPDX-License-Identifier: 0BSD

import { computed } from "vue";
import { useConfigStore } from "../../js/stores/configStore";
import { useIdentityStore } from "../../js/stores/identityStore";
import { MESSAGE_BODY_MAX_DISPLAY_CHARS, isStringTooLargeForInlineDisplay } from "../../js/messageDisplayLimits.js";

export function useConversationPageComputeds(options) {
    const {
        activeStickerPackId,
        composerOverlayHeight,
        contacts,
        contactsSearch,
        keyboardInsetPx,
        newMessageDeliveryMethod,
        peerHeaderCompact,
        peerPathSnapshot,
        propagationSyncResult,
        propagationSyncState,
        props,
        rawMessageData,
        reactionPickerPos,
        t,
        userStickers,
        windowWidth,
    } = options;

    const visibleStickers = computed(() => {
        if (activeStickerPackId.value === null) {
            return userStickers.value;
        }
        return userStickers.value.filter((s) => s.pack_id === activeStickerPackId.value);
    });
    const compactPeerActions = computed(() => {
        return windowWidth.value < 640 || peerHeaderCompact.value;
    });
    const selectedPeerPath = computed(() => {
        return peerPathSnapshot.value?.path ?? null;
    });
    const compactSendLayout = computed(() => {
        return windowWidth.value < 640 || peerHeaderCompact.value;
    });
    const emojiPickerThemeClass = computed(() => {
        void useConfigStore().config?.theme;
        return useConfigStore().config?.theme === "dark" ? "dark" : "light";
    });
    const reactionPickerStyle = computed(() => {
        if (reactionPickerPos.value) {
            return {
                left: reactionPickerPos.value.x + "px",
                top: reactionPickerPos.value.y + "px",
                position: "fixed",
            };
        }
        return {
            bottom: "0.5rem",
            left: "50%",
            transform: "translateX(-50%)",
        };
    });
    const isRawMessageBodyOversized = computed(() => {
        return isStringTooLargeForInlineDisplay(rawMessageData.value?.content);
    });
    const rawMessageBodyCharCount = computed(() => {
        const c = rawMessageData.value?.content;
        return typeof c === "string" ? c.length : 0;
    });
    const rawMessageJsonPreviewPretty = computed(() => {
        if (!rawMessageData.value) {
            return "";
        }
        const d = { ...rawMessageData.value };
        const c = d.content;
        if (typeof c === "string" && c.length > MESSAGE_BODY_MAX_DISPLAY_CHARS) {
            d.content = `[Omitted ${c.length} characters. Use Copy full text above]`;
        }
        // Pending outbound placeholders can carry data: preview URLs in
        // fields. Cap the blob so a multi-MB string never hits the <pre>.
        const fieldsJson = JSON.stringify(d.fields ?? null);
        if (fieldsJson.length > MESSAGE_BODY_MAX_DISPLAY_CHARS) {
            d.fields = `[Omitted ${fieldsJson.length} characters of field data]`;
        }
        try {
            return JSON.stringify(d, null, 2);
        } catch {
            return "";
        }
    });
    const rawMessageHasStoredPath = computed(() => {
        const d = rawMessageData.value;
        if (!d) {
            return false;
        }
        const hops = d.path_hops_at_send;
        const iface = d.path_interface_at_send;
        return hops != null || (iface != null && iface !== "");
    });
    const usesThemeOutboundBubbleColor = computed(() => {
        const c = useConfigStore().config?.message_outbound_bubble_color;
        if (c == null || String(c).trim() === "") {
            return true;
        }
        return String(c).trim().toLowerCase() === "#4f46e5";
    });
    const usesThemeFailedBubbleColor = computed(() => {
        const c = useConfigStore().config?.message_failed_bubble_color;
        if (c == null || String(c).trim() === "") {
            return true;
        }
        const hex = String(c).trim().toLowerCase();
        return hex === "#ef4444" || hex === "#dc2626";
    });
    const usesThemeWaitingBubbleColor = computed(() => {
        const c = useConfigStore().config?.message_waiting_bubble_color;
        if (c == null || String(c).trim() === "") {
            return true;
        }
        const hex = String(c).trim().toLowerCase();
        return hex === "#e5e7eb" || hex === "#3f3f46";
    });
    const messageIconStyle = computed(() => {
        const size = Number(props.config?.message_icon_size) || 28;
        return {
            width: `${size}px`,
            height: `${size}px`,
            minWidth: `${size}px`,
            minHeight: `${size}px`,
        };
    });
    const sendMessagePathfindingTooltip = computed(() => {
        if (useConfigStore().detailedOutboundSendStatus) {
            return t("messages.send_pathfinding_tooltip");
        }
        return t("messages.sending_ellipsis");
    });
    const composeInputPlaceholder = computed(() => {
        void newMessageDeliveryMethod.value;
        const dm = newMessageDeliveryMethod.value;
        if (dm === "direct") {
            return t("messages.compose_hint_direct");
        }
        if (dm === "propagated") {
            return t("messages.compose_hint_propagated");
        }
        if (dm === "opportunistic") {
            return t("messages.compose_hint_opportunistic");
        }
        return t("messages.compose_hint_automatic");
    });
    const composerChromeStyle = computed(() => {
        const bottomPad = keyboardInsetPx.value > 0 ? Math.max(10, keyboardInsetPx.value) : null;
        if (bottomPad != null) {
            return { paddingBottom: `${bottomPad}px` };
        }
        return {
            paddingBottom: "max(0.625rem, env(safe-area-inset-bottom, 0px))",
        };
    });
    const composerContentPad = computed(() => {
        return `${composerOverlayHeight.value + 8}px`;
    });
    const scrollFabBottom = computed(() => {
        return `${composerOverlayHeight.value + 10}px`;
    });
    const propagationSyncOverlayIcon = computed(() => {
        if (isSyncingPropagationNode.value) {
            return "sync";
        }
        if (propagationSyncResult.value === "success") {
            return "check-circle";
        }
        if (propagationSyncResult.value === "error") {
            return "alert-circle";
        }
        return "sync";
    });
    const isSyncingPropagationNode = computed(() => {
        return propagationSyncState.value === "syncing";
    });
    const blockedDestinations = computed(() => {
        return useIdentityStore().blockedDestinations;
    });
    const showUnknownContactBanner = computed(() => {
        return useConfigStore().config?.show_unknown_contact_banner !== false;
    });
    const warnOnStrangerLinksEnabled = computed(() => {
        return useConfigStore().config?.warn_on_stranger_links !== false;
    });
    const filteredContacts = computed(() => {
        if (!contactsSearch.value) return contacts.value;
        const s = contactsSearch.value.toLowerCase();
        return contacts.value.filter(
            (c) =>
                (c?.name || "").toLowerCase().includes(s) || (c?.remote_identity_hash || "").toLowerCase().includes(s)
        );
    });
    const isMobile = computed(() => {
        return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    });
    const latestConversations = computed(() => {
        return (props.conversations || []).slice(0, 4);
    });

    return {
        visibleStickers,
        compactPeerActions,
        selectedPeerPath,
        compactSendLayout,
        emojiPickerThemeClass,
        reactionPickerStyle,
        isRawMessageBodyOversized,
        rawMessageBodyCharCount,
        rawMessageJsonPreviewPretty,
        rawMessageHasStoredPath,
        usesThemeOutboundBubbleColor,
        usesThemeFailedBubbleColor,
        usesThemeWaitingBubbleColor,
        messageIconStyle,
        sendMessagePathfindingTooltip,
        composeInputPlaceholder,
        composerChromeStyle,
        composerContentPad,
        scrollFabBottom,
        propagationSyncOverlayIcon,
        isSyncingPropagationNode,
        blockedDestinations,
        showUnknownContactBanner,
        warnOnStrangerLinksEnabled,
        filteredContacts,
        isMobile,
        latestConversations,
    };
}
