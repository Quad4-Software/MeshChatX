// SPDX-License-Identifier: 0BSD

import { clampFloatingToViewport } from "../../js/clampFloatingToViewport.js";
import ToastUtils from "../../js/ToastUtils";
import { apiPath } from "../../js/constants";

export function useConversationComposeReactions(options = {}) {
    const {
        _draftIdentityKey,
        _hexEqual,
        chatItems,
        conversationLive,
        formatDestinationHash,
        messageContextMenu,
        props,
        reactionDragCleanup,
        reactionDragState,
        reactionPickerChatItem,
        reactionPickerPanel,
        reactionPickerPos,
        reactionSendInFlight,
        t,
    } = options;

    function reactionReactorLabel(senderHex) {
        try {
            if (senderHex == null || senderHex === "") {
                return "";
            }
            const hex = String(senderHex).toLowerCase();
            if (props.myLxmfAddressHash && hex === String(props.myLxmfAddressHash).toLowerCase()) {
                return t("messages.reaction_you");
            }
            if (
                props.selectedPeer?.destination_hash &&
                hex === String(props.selectedPeer.destination_hash).toLowerCase()
            ) {
                return (
                    props.selectedPeer.custom_display_name ??
                    props.selectedPeer.display_name ??
                    formatDestinationHash(hex)
                );
            }
            const conv = (props.conversations || []).find(
                (c) => c?.destination_hash && String(c.destination_hash).toLowerCase() === hex
            );
            if (conv) {
                return conv.custom_display_name ?? conv.display_name ?? formatDestinationHash(hex);
            }
            return formatDestinationHash(hex);
        } catch (e) {
            console.error(e);
            return "";
        }
    }

    function applyIncomingReaction(lxmfMessage) {
        try {
            if (!lxmfMessage || typeof lxmfMessage !== "object") {
                return;
            }
            const reactionTo = lxmfMessage.reaction_to;
            if (!reactionTo) {
                return;
            }
            const target = chatItems.value.find((i) => _hexEqual(i?.lxmf_message?.hash, reactionTo));
            if (!target?.lxmf_message) {
                return;
            }
            if (!Array.isArray(target.lxmf_message.reactions)) {
                target.lxmf_message.reactions = [];
            }
            const sender = String(lxmfMessage.reaction_sender || lxmfMessage.source_hash || "");
            const emoji = typeof lxmfMessage.reaction_emoji === "string" ? lxmfMessage.reaction_emoji : "";
            if (!emoji) {
                return;
            }
            const senderKey = sender.toLowerCase();
            const dup = target.lxmf_message.reactions.some(
                (r) => String(r?.sender || "").toLowerCase() === senderKey && r?.emoji === emoji
            );
            if (dup) {
                const existing = target.lxmf_message.reactions.find(
                    (r) => String(r?.sender || "").toLowerCase() === senderKey && r?.emoji === emoji
                );
                if (existing && !existing.reactionHash && lxmfMessage.hash) {
                    existing.reactionHash = lxmfMessage.hash;
                }
                return;
            }
            target.lxmf_message.reactions.push({
                emoji,
                sender,
                reactionHash: lxmfMessage.hash || null,
            });
        } catch (e) {
            console.error(e);
        }
    }

    function openReactionPicker(chatItem) {
        if (!chatItem?.lxmf_message?.hash) {
            return;
        }
        _cleanupReactionPickerDrag();
        reactionPickerPos.value = null;
        reactionPickerChatItem.value = chatItem;
    }

    function closeReactionPicker() {
        _cleanupReactionPickerDrag();
        reactionPickerChatItem.value = null;
        reactionPickerPos.value = null;
        reactionDragState.value = null;
    }

    function _cleanupReactionPickerDrag() {
        if (typeof reactionDragCleanup.value === "function") {
            try {
                reactionDragCleanup.value();
            } catch (e) {
                console.error(e);
            }
        }
        reactionDragCleanup.value = null;
        reactionDragState.value = null;
    }

    function onReactionPickerDragStart(e) {
        try {
            const evt = e?.touches?.[0] || e?.changedTouches?.[0] || e;
            const panel = reactionPickerPanel.value;
            if (!evt || !panel || typeof panel.getBoundingClientRect !== "function") {
                return;
            }
            if (typeof evt.clientX !== "number" || typeof evt.clientY !== "number") {
                return;
            }
            _cleanupReactionPickerDrag();
            const rect = panel.getBoundingClientRect();
            const dragState = {
                startX: evt.clientX,
                startY: evt.clientY,
                originX: rect.left,
                originY: rect.top,
            };
            reactionDragState.value = dragState;
            const onMove = (me) => {
                try {
                    if (!reactionDragState.value) {
                        return;
                    }
                    const mv = me?.touches?.[0] || me?.changedTouches?.[0] || me;
                    if (!mv || typeof mv.clientX !== "number" || typeof mv.clientY !== "number") {
                        return;
                    }
                    const dx = mv.clientX - reactionDragState.value.startX;
                    const dy = mv.clientY - reactionDragState.value.startY;
                    const panelEl = reactionPickerPanel.value;
                    if (!panelEl || typeof panelEl.getBoundingClientRect !== "function") {
                        return;
                    }
                    const pr = panelEl.getBoundingClientRect();
                    const nx = reactionDragState.value.originX + dx;
                    const ny = reactionDragState.value.originY + dy;
                    const { left, top } = clampFloatingToViewport(nx, ny, pr.width, pr.height);
                    reactionPickerPos.value = { x: left, y: top };
                    if (me?.cancelable && typeof me.preventDefault === "function") {
                        me.preventDefault();
                    }
                } catch (moveErr) {
                    console.error(moveErr);
                }
            };
            const onUp = () => {
                _cleanupReactionPickerDrag();
            };
            document.addEventListener("mousemove", onMove);
            document.addEventListener("mouseup", onUp);
            document.addEventListener("touchmove", onMove, { passive: false });
            document.addEventListener("touchend", onUp);
            document.addEventListener("touchcancel", onUp);
            reactionDragCleanup.value = () => {
                document.removeEventListener("mousemove", onMove);
                document.removeEventListener("mouseup", onUp);
                document.removeEventListener("touchmove", onMove);
                document.removeEventListener("touchend", onUp);
                document.removeEventListener("touchcancel", onUp);
                reactionDragState.value = null;
                reactionDragCleanup.value = null;
            };
        } catch (e) {
            console.error(e);
            _cleanupReactionPickerDrag();
        }
    }

    function onReactionPickerEmojiClick(event) {
        try {
            const emoji = event?.detail?.unicode;
            if (!emoji || typeof emoji !== "string" || !reactionPickerChatItem.value) {
                return;
            }
            const chatItem = reactionPickerChatItem.value;
            closeReactionPicker();
            void sendReactionEmojiFromMenu(chatItem, emoji);
        } catch (e) {
            console.error(e);
            closeReactionPicker();
        }
    }

    async function sendReactionEmojiFromMenu(chatItem, emoji) {
        try {
            messageContextMenu.show = false;
            closeReactionPicker();
            if (!chatItem?.lxmf_message || typeof emoji !== "string" || !emoji) {
                return;
            }
            const hash = chatItem.lxmf_message.hash;
            const destinationHash = props.selectedPeer?.destination_hash;
            if (!hash || !destinationHash) {
                return;
            }
            const flightKey = `${String(hash).toLowerCase()}:${emoji}`;
            if (reactionSendInFlight.value === flightKey) {
                return;
            }
            reactionSendInFlight.value = flightKey;
            const identityKey = _draftIdentityKey();
            const identityGeneration = conversationLive._identityGeneration || 0;
            try {
                const response = await window.api.post(apiPath("/lxmf-messages/reactions"), {
                    destination_hash: destinationHash,
                    target_message_hash: hash,
                    emoji,
                });
                if (
                    conversationLive._unmounted ||
                    (conversationLive._identityGeneration || 0) !== identityGeneration ||
                    _draftIdentityKey() !== identityKey ||
                    !_hexEqual(props.selectedPeer?.destination_hash, destinationHash)
                ) {
                    return;
                }
                const sender = props.myLxmfAddressHash || "";
                if (!Array.isArray(chatItem.lxmf_message.reactions)) {
                    chatItem.lxmf_message.reactions = [];
                }
                const senderKey = String(sender).toLowerCase();
                const existing = chatItem.lxmf_message.reactions.find(
                    (r) => String(r?.sender || "").toLowerCase() === senderKey && r?.emoji === emoji
                );
                const reactionHash = response?.data?.lxmf_message?.hash || null;
                if (existing) {
                    if (!existing.reactionHash && reactionHash) {
                        existing.reactionHash = reactionHash;
                    }
                } else {
                    chatItem.lxmf_message.reactions.push({
                        emoji,
                        sender,
                        reactionHash,
                    });
                }
                if (response?.data?.lxmf_message?.is_reaction) {
                    applyIncomingReaction(response.data.lxmf_message);
                }
            } finally {
                if (reactionSendInFlight.value === flightKey) {
                    reactionSendInFlight.value = null;
                }
            }
        } catch (e) {
            console.error(e);
            try {
                ToastUtils.error(t("messages.reaction_send_failed"));
            } catch (toastErr) {
                console.error(toastErr);
            }
        }
    }

    return {
        reactionReactorLabel,
        applyIncomingReaction,
        openReactionPicker,
        closeReactionPicker,
        _cleanupReactionPickerDrag,
        onReactionPickerDragStart,
        onReactionPickerEmojiClick,
        sendReactionEmojiFromMenu,
    };
}
