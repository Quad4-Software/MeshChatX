// SPDX-License-Identifier: 0BSD AND MIT

import { computed } from "vue";
import { useConfigStore } from "../../js/stores/configStore";
import { buildTimestampGroupedOldestFirst } from "../../js/messageTimestampGrouping.js";
import { displayGroupsOldestFirst, MIN_VIRTUAL_DISPLAY_GROUPS } from "./messageListVirtual.js";
import { createRelayChatPageSelfProxy } from "../../js/relay/relayChatPageSelfProxy.js";

export function useConversationChatComputeds(state, conversationBridge, props) {
    const bubbleStyles = computed(() => {
        void useConfigStore().detailedOutboundSendStatus;
        void useConfigStore().messageTimestampGroupingEnabled;
        void state.sendStatusUiMs.value;
        void state.usesThemeOutboundBubbleColor.value;
        void state.usesThemeFailedBubbleColor.value;
        void state.usesThemeWaitingBubbleColor.value;
        void useConfigStore().config?.theme;
        const useThemeOutbound = state.usesThemeOutboundBubbleColor.value;
        return (chatItem) => {
            const styles = {};
            const cfg = useConfigStore().config;
            const m = chatItem.lxmf_message;
            const isFailed = ["cancelled", "failed"].includes(m.state);

            if (isFailed) {
                if (state.usesThemeFailedBubbleColor.value) {
                    styles["background-color"] = "var(--mc-bubble-failed)";
                    styles["color"] = "var(--mc-bubble-failed-text)";
                } else {
                    const color = cfg?.message_failed_bubble_color || "#ef4444";
                    styles["background-color"] = color;
                    styles["color"] = "#ffffff";
                }
            } else if (chatItem.is_outbound) {
                if (chatItem.lxmf_message?._pendingPathfinding) {
                    if (state.usesThemeWaitingBubbleColor.value) {
                        styles["background-color"] = "var(--mc-bubble-waiting)";
                        styles["color"] = "var(--mc-bubble-waiting-text)";
                        styles["border"] = "1px solid var(--mc-border)";
                        return styles;
                    }
                    const raw = cfg?.message_waiting_bubble_color;
                    let hex = raw != null && String(raw).trim() !== "" ? String(raw).trim() : "#e5e7eb";
                    if (cfg?.theme === "dark" && /^#e5e7eb$/i.test(hex)) {
                        hex = "#3f3f46";
                    }
                    styles["background-color"] = hex;
                    styles["color"] = conversationBridge.pickTextColorForBubbleBackground(hex);
                    styles["border"] = conversationBridge.waitingBubbleBorderForHex(hex);
                    return styles;
                }
                if (useThemeOutbound) {
                    return {};
                }
                const color = cfg?.message_outbound_bubble_color || "#4f46e5";
                styles["background-color"] = color;
                styles["color"] = "#ffffff";
            } else if (cfg?.message_inbound_bubble_color) {
                styles["background-color"] = cfg.message_inbound_bubble_color;
            }

            return styles;
        };
    });
    const composeSuggestions = computed(() => {
        if (!state.isComposeInputFocused.value) return [];

        const search = state.composeAddress.value.toLowerCase().trim();
        const suggestions = [];
        const seenHashes = new Set();

        state.contacts.value.forEach((c) => {
            const hash = conversationBridge.lxmfDeliveryDestinationHexFromContact(c);
            if (!hash || seenHashes.has(hash)) {
                return;
            }
            const name = c?.name || "";
            if (!search || name.toLowerCase().includes(search) || String(hash).toLowerCase().includes(search)) {
                suggestions.push({
                    name: name,
                    hash: hash,
                    type: "contact",
                    icon: "account",
                });
                seenHashes.add(hash);
            }
        });

        props.conversations.forEach((c) => {
            const hash = c?.destination_hash;
            if (!hash || seenHashes.has(hash)) {
                return;
            }
            const name = c?.custom_display_name ?? c?.display_name ?? "";
            if (!search || String(name).toLowerCase().includes(search) || String(hash).toLowerCase().includes(search)) {
                suggestions.push({
                    name: name,
                    hash: hash,
                    type: "recent",
                    icon: "history",
                });
                seenHashes.add(hash);
            }
        });

        return suggestions.slice(0, 10);
    });
    const selectedPeerChatItems = computed(() => {
        if (props.selectedPeer) {
            const peer = (props.selectedPeer.destination_hash || "").toLowerCase();
            const items = state.chatItems.value.filter((chatItem) => {
                if (chatItem.type === "lxmf_message") {
                    const src = (chatItem.lxmf_message.source_hash || "").toLowerCase();
                    const dst = (chatItem.lxmf_message.destination_hash || "").toLowerCase();
                    const isFromSelectedPeer = src === peer;
                    const isToSelectedPeer = dst === peer;

                    if (!(isFromSelectedPeer || isToSelectedPeer)) return false;

                    if (!state.showTelemetryInChat.value && conversationBridge.isTelemetryOnly(chatItem.lxmf_message)) {
                        return false;
                    }

                    if (chatItem.lxmf_message.is_reaction) {
                        return false;
                    }

                    if (!conversationBridge.hasRenderableContent(chatItem.lxmf_message)) {
                        return false;
                    }

                    return true;
                }

                return false;
            });
            return conversationBridge._hideRedundantOutboundPendingItems(items);
        }

        return [];
    });
    const selectedPeerTelemetryItems = computed(() => {
        if (!props.selectedPeer) return [];
        const peer = (props.selectedPeer.destination_hash || "").toLowerCase();
        return state.chatItems.value
            .filter((chatItem) => {
                if (chatItem.type === "lxmf_message") {
                    const src = (chatItem.lxmf_message.source_hash || "").toLowerCase();
                    const dst = (chatItem.lxmf_message.destination_hash || "").toLowerCase();
                    const isFromSelectedPeer = src === peer;
                    const isToSelectedPeer = dst === peer;

                    if (!(isFromSelectedPeer || isToSelectedPeer)) return false;

                    return conversationBridge.isTelemetryOnly(chatItem.lxmf_message);
                }
                return false;
            })
            .reverse();
    });
    const selectedPeerChatDisplayGroups = computed(() => {
        if (state.displayGroupsNewestFirst.value !== null) {
            return state.displayGroupsNewestFirst.value;
        }
        return conversationBridge._buildDisplayGroupsNewestFirst(selectedPeerChatItems.value);
    });
    const selectedPeerChatDisplayGroupsOldestFirst = computed(() => {
        return displayGroupsOldestFirst(selectedPeerChatDisplayGroups.value);
    });
    const selectedPeerChatDisplayGroupsOldestFirstAugmented = computed(() => {
        void useConfigStore().messageTimestampGroupingEnabled;
        const base = selectedPeerChatDisplayGroupsOldestFirst.value;
        if (!useConfigStore().messageTimestampGroupingEnabled) {
            return buildTimestampGroupedOldestFirst(base, { groupingEnabled: false });
        }
        return buildTimestampGroupedOldestFirst(base);
    });
    const selectedPeerChatDisplayGroupsNewestFirstAugmented = computed(() => {
        const a = selectedPeerChatDisplayGroupsOldestFirstAugmented.value;
        if (!a?.length) {
            return [];
        }
        return a.slice().reverse();
    });
    const conversationViewerSelf = createRelayChatPageSelfProxy(
        () => state.ownerInstance?.setupState ?? null,
        () => state.ownerInstance?.exposed ?? null,
        () => state.ownerInstance?.proxy ?? null,
        () => props
    );
    const useVirtualMessageList = computed(() => {
        const n = selectedPeerChatDisplayGroups.value.length;
        if (n < MIN_VIRTUAL_DISPLAY_GROUPS) {
            return false;
        }
        return useConfigStore().config?.message_list_virtualization !== false;
    });
    const hasFailedOrCancelledMessages = computed(() => {
        return selectedPeerChatItems.value.some(
            (item) => item.is_outbound && ["failed", "cancelled"].includes(item.lxmf_message?.state)
        );
    });

    return {
        bubbleStyles,
        composeSuggestions,
        selectedPeerChatItems,
        selectedPeerTelemetryItems,
        selectedPeerChatDisplayGroups,
        selectedPeerChatDisplayGroupsOldestFirst,
        selectedPeerChatDisplayGroupsOldestFirstAugmented,
        selectedPeerChatDisplayGroupsNewestFirstAugmented,
        conversationViewerSelf,
        useVirtualMessageList,
        hasFailedOrCancelledMessages,
    };
}
