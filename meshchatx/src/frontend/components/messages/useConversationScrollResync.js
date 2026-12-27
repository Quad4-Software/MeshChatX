// SPDX-License-Identifier: 0BSD

import * as lxmfMessagesApi from "../../js/api/lxmfMessages.js";
import { mergeLxmfReactionRowsIntoMessages } from "../../js/lxmfReactions";
import { stashConversationFirstPage } from "../../js/conversationPrefetch.js";
import { CONVERSATION_MESSAGES_PAGE_SIZE } from "./conversationDisplayGroups.js";

export function useConversationScrollResync(options = {}) {
    const {
        props,
        MAX_CHAT_ITEMS,
        lxmfMessagesResyncSequence,
        lxmfMessagesRequestSequence,
        selectedPeerChatItems,
        hasMorePrevious,
        chatItems,
        _hexEqual,
        applyIncomingReaction,
        isLxmfMessageInUi,
        onLxmfMessageUpdated,
        onLxmfMessageCreated,
        onLxmfMessageReceived,
        reconcileOutboundPendingPlaceholders,
        autoScrollOnNewMessage,
        scrollMessagesToBottom,
        refreshPeerPath,
        getPeerLxmfStampInfo,
        getPeerSignalMetrics,
    } = options;

    async function onAnnounceEvent(json) {
        if (json.announce.destination_hash === props.selectedPeer?.destination_hash) {
            await refreshPeerPath({ warm: true });
            await getPeerLxmfStampInfo();
            await getPeerSignalMetrics();
        }
    }

    async function onWebsocketReconnected() {
        if (!props.selectedPeer?.destination_hash) {
            return;
        }
        await softResyncOpenConversation();
        await refreshPeerPath({ warm: false });
        await getPeerSignalMetrics();
        await getPeerLxmfStampInfo();
    }

    async function softResyncOpenConversation() {
        const peerHash = props.selectedPeer?.destination_hash;
        if (!peerHash) {
            return;
        }
        try {
            const seq = lxmfMessagesResyncSequence
                ? ++lxmfMessagesResyncSequence.value
                : ++lxmfMessagesRequestSequence.value;
            const pageSize = CONVERSATION_MESSAGES_PAGE_SIZE;
            const tip = selectedPeerChatItems.value.reduce((latest, item) => {
                const id = item.lxmf_message?.id;
                return Number.isSafeInteger(id) && id > latest ? id : latest;
            }, 0);
            const rawList = [];
            let afterId;
            let firstPage;
            while (true) {
                const params = { count: pageSize, order: "desc" };
                if (afterId != null) params.after_id = afterId;
                const { data } = await lxmfMessagesApi.getConversation(peerHash, { params });
                if (
                    (lxmfMessagesResyncSequence
                        ? seq !== lxmfMessagesResyncSequence.value
                        : seq !== lxmfMessagesRequestSequence.value) ||
                    !_hexEqual(props.selectedPeer?.destination_hash, peerHash)
                ) {
                    return;
                }
                const rows = data?.lxmf_messages;
                if (!Array.isArray(rows)) return;
                firstPage ??= data;
                rawList.push(...rows);
                if (rows.length < pageSize) break;
                if (!tip || rawList.length >= MAX_CHAT_ITEMS) {
                    hasMorePrevious.value = true;
                    break;
                }
                const cursor = rows.at(-1)?.id;
                if (!Number.isSafeInteger(cursor) || cursor >= afterId) return;
                if (cursor <= tip) break;
                afterId = cursor;
            }
            stashConversationFirstPage(peerHash, firstPage);
            const lxmfMessages = mergeLxmfReactionRowsIntoMessages(
                rawList,
                chatItems.value.map((c) => c?.lxmf_message)
            );
            const myHash = (props.myLxmfAddressHash || "").toLowerCase();
            let added = false;
            for (let i = lxmfMessages.length - 1; i >= 0; i--) {
                const lxmfMessage = lxmfMessages[i];
                if (!lxmfMessage?.hash) {
                    continue;
                }
                if (lxmfMessage.is_reaction && lxmfMessage.reaction_to) {
                    applyIncomingReaction(lxmfMessage);
                    continue;
                }
                if (isLxmfMessageInUi(lxmfMessage.hash)) {
                    onLxmfMessageUpdated(lxmfMessage);
                    continue;
                }
                if (tip && lxmfMessage.id <= tip) continue;
                const src = (lxmfMessage.source_hash || "").toLowerCase();
                const isOutbound = myHash !== "" && myHash === src;
                if (isOutbound) {
                    onLxmfMessageCreated(lxmfMessage);
                } else {
                    onLxmfMessageReceived(lxmfMessage);
                }
                added = true;
            }
            reconcileOutboundPendingPlaceholders();
            if (added && autoScrollOnNewMessage.value) {
                scrollMessagesToBottom();
            }
        } catch {
            // REST resync is best-effort. Next delivery/WS event will catch up.
        }
    }

    return {
        onAnnounceEvent,
        onWebsocketReconnected,
        softResyncOpenConversation,
    };
}
