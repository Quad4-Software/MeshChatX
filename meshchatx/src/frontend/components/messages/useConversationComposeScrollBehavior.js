// SPDX-License-Identifier: 0BSD

import { nextTick } from "vue";
import {
    canTrustScrollNearBottomHeuristic,
    isNearBottom,
    resetMessagesScrollSurface,
    scrollContainerToBottom,
} from "./conversationScroll.js";

export function useConversationComposeScrollBehavior(options = {}) {
    const {
        conversationLive,
        OPEN_CONVERSATION_SCROLL_FOLLOW_MS,
        SCROLL_SETTLE_MAX_PASSES,
        _freshInboundFlowTimers,
        autoScrollOnNewMessage,
        messagesScroll,
        messagesViewportReady,
        openConversationScrollObserver,
        conversationOpenPinUntil,
        scrollBottomGen,
        useVirtualMessageList,
        messageListVirtual,
        selectedPeerChatItems,
    } = options;
    function resetStaleConversationScrollSurface() {
        resetMessagesScrollSurface(messagesScroll.value ?? null);
    }

    function clearFreshInboundFlowTimers() {
        for (const id of _freshInboundFlowTimers) {
            clearTimeout(id);
        }
        _freshInboundFlowTimers.clear();
    }

    function disconnectOpenConversationScrollObserver() {
        if (openConversationScrollObserver.value) {
            try {
                openConversationScrollObserver.value.disconnect();
            } catch {
                /* ignore */
            }
            openConversationScrollObserver.value = null;
        }
        if (conversationLive._openConversationScrollPinTimer) {
            clearTimeout(conversationLive._openConversationScrollPinTimer);
            conversationLive._openConversationScrollPinTimer = null;
        }
        conversationOpenPinUntil.value = 0;
    }

    function cancelPendingScrollToBottom() {
        scrollBottomGen.value += 1;
        disconnectOpenConversationScrollObserver();
    }

    function _startOpenConversationScrollPin(gen, stale) {
        disconnectOpenConversationScrollObserver();
        if (!autoScrollOnNewMessage.value || stale()) {
            return;
        }
        const container = messagesScroll.value;
        const observed = container?.firstElementChild;
        if (!observed || typeof ResizeObserver === "undefined") {
            return;
        }
        conversationOpenPinUntil.value = Date.now() + OPEN_CONVERSATION_SCROLL_FOLLOW_MS;

        const pinExpired = () =>
            stale() || Date.now() > conversationOpenPinUntil.value || !autoScrollOnNewMessage.value;

        const pumpPinScroll = () => {
            if (pinExpired()) {
                return false;
            }
            const c = messagesScroll.value;
            if (!c) {
                return true;
            }
            try {
                if (useVirtualMessageList.value && messageListVirtual.value) {
                    messageListVirtual.value.scrollToBottom();
                }
                scrollContainerToBottom(c);
            } catch (e) {
                console.error(e);
            }
            return true;
        };

        const ro = new ResizeObserver(() => {
            if (!pumpPinScroll()) {
                disconnectOpenConversationScrollObserver();
            }
        });
        openConversationScrollObserver.value = ro;
        ro.observe(observed);
        pumpPinScroll();

        const follow = () => {
            if (!pumpPinScroll()) {
                disconnectOpenConversationScrollObserver();
                return;
            }
            conversationLive._openConversationScrollPinTimer = setTimeout(follow, 100);
        };
        conversationLive._openConversationScrollPinTimer = setTimeout(follow, 100);
    }

    function scrollMessagesToBottom(options) {
        const pinAfter = options && options.pinAfter === true;
        // Explicit bottom requests (open settle, send, FAB) re-enable follow mode.
        autoScrollOnNewMessage.value = true;
        scrollBottomGen.value += 1;
        const gen = scrollBottomGen.value;
        const stale = () => gen !== scrollBottomGen.value;
        const userLeftBottom = () => !autoScrollOnNewMessage.value;

        const pump = () => {
            if (stale() || userLeftBottom()) {
                return;
            }
            const container = messagesScroll.value;
            if (!container) {
                return;
            }
            try {
                if (useVirtualMessageList.value && messageListVirtual.value) {
                    messageListVirtual.value.scrollToBottom();
                }
                scrollContainerToBottom(container);
            } catch (e) {
                console.error(e);
            }
        };

        nextTick(() => {
            if (stale() || userLeftBottom()) {
                messagesViewportReady.value = true;
                return;
            }
            nextTick(() => {
                if (stale() || userLeftBottom()) {
                    messagesViewportReady.value = true;
                    return;
                }
                const container = messagesScroll.value;
                if (!container) {
                    messagesViewportReady.value = true;
                    return;
                }
                const hasItems = selectedPeerChatItems.value.length > 0;
                if (!hasItems) {
                    pump();
                    requestAnimationFrame(() => {
                        if (stale() || userLeftBottom()) {
                            messagesViewportReady.value = true;
                            return;
                        }
                        messagesViewportReady.value = true;
                        if (pinAfter) {
                            _startOpenConversationScrollPin(gen, stale);
                        }
                    });
                    return;
                }

                let passes = 0;
                const settle = () => {
                    if (stale() || userLeftBottom()) {
                        messagesViewportReady.value = true;
                        return;
                    }
                    pump();
                    passes++;
                    const trustNear = canTrustScrollNearBottomHeuristic(container);
                    if ((trustNear && isNearBottom(container)) || passes >= SCROLL_SETTLE_MAX_PASSES) {
                        messagesViewportReady.value = true;
                        if (pinAfter && !userLeftBottom() && !stale()) {
                            _startOpenConversationScrollPin(gen, stale);
                        }
                    } else {
                        requestAnimationFrame(settle);
                    }
                };
                pump();
                requestAnimationFrame(settle);
            });
        });
    }

    return {
        resetStaleConversationScrollSurface,
        clearFreshInboundFlowTimers,
        disconnectOpenConversationScrollObserver,
        cancelPendingScrollToBottom,
        _startOpenConversationScrollPin,
        scrollMessagesToBottom,
    };
}
