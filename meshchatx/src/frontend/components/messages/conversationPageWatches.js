// SPDX-License-Identifier: 0BSD

import { watch, nextTick, computed } from "vue";
import MarkdownRenderer from "../../js/MarkdownRenderer";
import { isMessageBodyTooLargeForDisplay } from "./conversationMessageHelpers.js";
import { normalizeSidebandCommandKey as normalizeSidebandCommandKeyHelper } from "./lxmf/normalize.js";

let props;
let getParsedItems;
let shouldHideAutoImageCaption;

function normalizeSidebandCommandKey(key) {
    return normalizeSidebandCommandKeyHelper(key);
}

export function messageMarkdownSingleEmoji(chatItem) {
    const c = chatItem?.lxmf_message?.content;
    if (!c) {
        return false;
    }
    if (isMessageBodyTooLargeForDisplay(chatItem)) {
        return false;
    }
    if (getParsedItems(chatItem)?.isOnlyPaperMessage) {
        return false;
    }
    if (getParsedItems(chatItem)?.isOnlyMapLink) {
        return false;
    }
    if (getParsedItems(chatItem)?.isOnlyRelayLink) {
        return false;
    }
    if (shouldHideAutoImageCaption(chatItem)) {
        return false;
    }
    return MarkdownRenderer.isSingleEmojiMessage(c);
}

export function messageMarkdownFontSizePx(chatItem) {
    const base = Number(props.config?.message_font_size) || 14;
    if (messageMarkdownSingleEmoji(chatItem)) {
        return Math.round(base * 2.75);
    }
    return base;
}

export function parseCommandOrRequestText(text) {
    const trimmed = String(text || "").trim();
    const nowTs = Math.floor(Date.now() / 1000);

    if (!trimmed) {
        // Keep old behavior for empty input: telemetry/location request.
        return [{ "0x01": nowTs }];
    }

    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
        const parsed = JSON.parse(trimmed);
        const list = Array.isArray(parsed) ? parsed : [parsed];
        const out = [];
        for (const cmd of list) {
            if (!cmd || typeof cmd !== "object" || Array.isArray(cmd)) {
                continue;
            }
            const mapped = {};
            for (const [k, v] of Object.entries(cmd)) {
                const normalized = normalizeSidebandCommandKey(k);
                if (!normalized) {
                    continue;
                }
                mapped[normalized] = v;
            }
            if (Object.keys(mapped).length > 0) {
                out.push(mapped);
            }
        }
        if (out.length === 0) {
            throw new Error("No valid command keys found");
        }
        return out;
    }

    const firstSpace = trimmed.search(/\s/);
    const keyToken = firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace);
    const arg = firstSpace === -1 ? "" : trimmed.slice(firstSpace + 1).trim();
    const key = normalizeSidebandCommandKey(keyToken);
    if (!key) {
        return [{ "0x00": trimmed }];
    }

    if (key === "0x01") {
        // request/location_request/telemetry_request
        return [{ "0x01": arg ? Number.parseInt(arg, 10) || nowTs : nowTs }];
    }
    if (key === "0x02" || key === "0x04") {
        return [{ [key]: arg ? arg.toLowerCase() !== "false" : true }];
    }
    if (key === "0x03") {
        return [{ "0x03": arg || "ping" }];
    }
    if (key === "0x00") {
        return [{ "0x00": arg || trimmed }];
    }
    return [{ [key]: arg || true }];
}

export function registerConversationPeerWatches(options) {
    ({ props, getParsedItems, shouldHideAutoImageCaption } = options);
    const {
        messageBubbleTranslation,
        cancelAutoLoadAudioAttachments,
        saveDraft,
        lastDraftIdentityKey,
        _draftIdentityKey,
        teardownPeerHeaderResizeObserver,
        disconnectOpenConversationScrollObserver,
        scrollBottomGen,
        lxmfMessagesRequestSequence,
        lxmfMessagesResyncSequence,
        initialLoadSequence,
        conversationLive,
        clearAudioAttachmentCache,
        autoScrollOnNewMessage,
        messagesViewportReady,
        peerHeaderCompact,
        checkIfSelectedPeerBlocked,
        strangerBannerDismissed,
        checkIfStrangerPeer,
        prevScrollWantedLoadPrevious,
        initialLoad,
        resetStaleConversationScrollSurface,
        bindComposerOverlayObserver,
        loadDraft,
        setupPeerHeaderResizeObserver,
        useVirtualMessageList,
        initialLoadActive,
    } = options;

    watch(
        () => props.selectedPeer,
        (newPeer, oldPeer) => {
            for (const key of Object.keys(messageBubbleTranslation)) {
                delete messageBubbleTranslation[key];
            }
            cancelAutoLoadAudioAttachments();
            if (oldPeer) {
                saveDraft(oldPeer.destination_hash, lastDraftIdentityKey.value || _draftIdentityKey());
            }
            teardownPeerHeaderResizeObserver();
            disconnectOpenConversationScrollObserver();
            scrollBottomGen.value += 1;
            // Invalidate in-flight page fetches for the old peer so a late
            // response cannot merge or stash under the new peer's hash.
            lxmfMessagesRequestSequence.value += 1;
            if (lxmfMessagesResyncSequence) {
                lxmfMessagesResyncSequence.value += 1;
            }
            if (initialLoadSequence) {
                initialLoadSequence.value += 1;
            }
            if (conversationLive) {
                conversationLive._audioEpoch = (conversationLive._audioEpoch || 0) + 1;
            }
            if (typeof clearAudioAttachmentCache === "function") {
                clearAudioAttachmentCache();
            }
            autoScrollOnNewMessage.value = true;
            messagesViewportReady.value = false;
            if (!newPeer) {
                peerHeaderCompact.value = false;
            }
            checkIfSelectedPeerBlocked();
            strangerBannerDismissed.value = false;
            checkIfStrangerPeer();
            prevScrollWantedLoadPrevious.value = false;
            void initialLoad();
            nextTick(() => {
                resetStaleConversationScrollSurface();
                bindComposerOverlayObserver();
            });
            if (newPeer) {
                loadDraft(newPeer.destination_hash);
                nextTick(() => setupPeerHeaderResizeObserver());
            }
        },
        { immediate: true }
    );
    watch(useVirtualMessageList, (value) => {
        if (!value && !initialLoadActive.value) {
            messagesViewportReady.value = true;
        }
    });
}

export function registerConversationTailWatches(options) {
    const {
        showTelemetryInChat,
        _invalidateDisplayGroupsCache,
        newMessageText,
        adjustTextareaHeight,
        checkTranslator,
        blockedDestinations,
        checkIfSelectedPeerBlocked,
        selectedPeerChatItems,
        _displayGroupsCacheSignature,
        displayGroupsNewestFirst,
        displayGroupsCacheSignature,
        _buildDisplayGroupsNewestFirst,
        displayGroupsCachePeerItemCount,
        processAudioForSelectedPeerChatItems,
        _scheduleOutboundSendStatusTick,
    } = options;

    watch(showTelemetryInChat, () => {
        _invalidateDisplayGroupsCache();
    });
    watch(newMessageText, () => {
        nextTick(() => {
            adjustTextareaHeight();
        });
    });
    watch(
        () => props.config,
        () => {
            checkTranslator();
        },
        { deep: true }
    );
    watch(
        blockedDestinations,
        () => {
            checkIfSelectedPeerBlocked();
        },
        { deep: true }
    );
    const selectedPeerChatItemsWatchKey = computed(() => {
        const items = selectedPeerChatItems.value || [];
        return `${items.length}\u241e${_displayGroupsCacheSignature(items)}`;
    });
    watch(selectedPeerChatItemsWatchKey, async () => {
        const items = selectedPeerChatItems.value || [];
        const signature = _displayGroupsCacheSignature(items);
        const changed = displayGroupsNewestFirst.value === null || displayGroupsCacheSignature.value !== signature;
        if (changed) {
            displayGroupsNewestFirst.value = _buildDisplayGroupsNewestFirst(items);
            displayGroupsCacheSignature.value = signature;
            displayGroupsCachePeerItemCount.value = items.length;
            await processAudioForSelectedPeerChatItems();
        }
        nextTick(() => _scheduleOutboundSendStatusTick());
    });
}

export function installConversationFlowWatch(options) {
    let _flowMsgListState;
    const {
        conversationBridge,
        props,
        _freshInboundFlowTimers,
        freshInboundFlowKeys,
        clearFreshInboundFlowTimers,
        diffFreshInboundKeys,
        selectedPeerChatDisplayGroupsOldestFirstAugmented,
    } = options;

    function onSelectedPeerChatDisplayGroupsOldestFirstAugmentedWatch(groups) {
        const peerKey = props.selectedPeer ? props.selectedPeer.destination_hash : "";
        if (!_flowMsgListState || _flowMsgListState.peerKey !== peerKey) {
            _flowMsgListState = {
                peerKey,
                known: new Set((groups || []).map((g) => g.key)),
            };
            clearFreshInboundFlowTimers();
            freshInboundFlowKeys.value = new Set();
            return;
        }
        const { fresh, nextKeys } = diffFreshInboundKeys(groups, _flowMsgListState.known);
        _flowMsgListState.known = nextKeys;
        if (!fresh.length) {
            return;
        }
        const merged = new Set(freshInboundFlowKeys.value);
        fresh.forEach((k) => merged.add(k));
        freshInboundFlowKeys.value = merged;
        const timer = setTimeout(() => {
            _freshInboundFlowTimers.delete(timer);
            const pruned = new Set(freshInboundFlowKeys.value);
            fresh.forEach((k) => pruned.delete(k));
            freshInboundFlowKeys.value = pruned;
        }, 700);
        _freshInboundFlowTimers.add(timer);
    }

    watch(selectedPeerChatDisplayGroupsOldestFirstAugmented, onSelectedPeerChatDisplayGroupsOldestFirstAugmentedWatch);

    Object.defineProperty(conversationBridge, "_flowMsgListState", {
        enumerable: true,
        get() {
            return _flowMsgListState;
        },
        set(value) {
            _flowMsgListState = value;
        },
    });

    return { onSelectedPeerChatDisplayGroupsOldestFirstAugmentedWatch };
}
