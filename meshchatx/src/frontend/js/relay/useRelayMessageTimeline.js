// @ts-check

import { computed, nextTick, ref, watch } from "vue";

import * as rrcApi from "../api/rrc.js";
import {
    buildRelayMessageTimeline,
    filterUniqueOlderRelayMessages,
    relayMessageKey,
    relaySeqValue,
    relayMessageTimelineSignature,
    RELAY_MESSAGES_PREVIOUS_PAGE_SIZE,
} from "../relayMessageTimeline.js";

const LOAD_PREVIOUS_SCROLL_EDGE_PX = 200;
// Bounds the in-memory window during deep scroll-back. Dropped tail entries
// are refetched when the user scrolls back to the newest edge.
const MAX_RELAY_MESSAGES = 2000;

/**
 * Message timeline state for RelayChatPage: the raw messages list, the
 * cached display timeline (date dividers and presence groups), previous-page
 * pagination, and presence-group expansion.
 *
 * The host keeps room selection and DOM glue. options.getSelectedHubHash and
 * options.getSelectedRoom report the open room so stale page loads can bail,
 * options.getMessagesScrollElement returns the scroll container used to keep
 * position stable after prepending older messages, options.encodeRoom
 * URL-encodes room names for API paths, options.prependTimelineCache delegates
 * to the host's _prependMessageTimelineCache (underscore-prefixed methods are
 * not proxied from setup state), options.reloadLatest re-anchors the window on
 * the newest page after the tail was trimmed, options.excludeMessage hides
 * locally ignored messages from older-page loads, options.decorateMessages
 * applies client-side flags (like custom highlight words) to older pages,
 * options.onScrollState reports distance-to-bottom on every scroll for the
 * new-messages pill, options.onOlderPage runs after an older page is
 * prepended, and options.t translates presence group summary labels.
 */
export function useRelayMessageTimeline(options = {}) {
    const {
        getSelectedHubHash,
        getSelectedRoom,
        getMessagesScrollElement,
        encodeRoom,
        prependTimelineCache,
        reloadLatest,
        excludeMessage,
        decorateMessages,
        buildTimelineOptions,
        onScrollState,
        onOlderPage,
        t,
    } = options;

    const getTimelineOptions = () => (typeof buildTimelineOptions === "function" ? buildTimelineOptions() : {});

    const messages = ref([]);
    const messageTimelineCache = ref(null);
    const messageTimelineCacheSignature = ref("");
    const hasMorePrevious = ref(false);
    const isLoadingPrevious = ref(false);
    const loadPreviousInFlight = ref(0);
    const roomSelectSequence = ref(0);
    const expandedPresenceGroups = ref({});
    const tailTrimmed = ref(false);
    const reloadingLatest = ref(false);
    // Oldest seq ever fetched for this room, including messages that were
    // excluded from the display list. before_seq must advance past fully
    // filtered pages (all ignored or hidden presence) or scroll-up refetches
    // the same page forever.
    /** @type {import('vue').Ref<number | null>} */
    const oldestFetchedSeq = ref(null);
    let headTrimQueued = false;

    const messageTimeline = computed(() => {
        if (messageTimelineCache.value !== null) {
            return messageTimelineCache.value;
        }
        return buildRelayMessageTimeline(messages.value, getTimelineOptions());
    });

    const messageKeySet = computed(() => {
        const set = new Set();
        for (const msg of messages.value) {
            const key = relayMessageKey(msg);
            if (key) {
                set.add(key);
            }
        }
        return set;
    });

    const oldestLoadedSeq = computed(() => {
        let minSeq = null;
        for (const msg of messages.value) {
            const seq = relaySeqValue(msg?.seq);
            if (seq === null) {
                continue;
            }
            if (minSeq === null || seq < minSeq) {
                minSeq = seq;
            }
        }
        return minSeq;
    });

    const messagesRevision = ref(0);

    function bumpMessagesRevision() {
        messagesRevision.value += 1;
    }

    watch(
        () => [
            messages.value,
            messages.value.length,
            messagesRevision.value,
            relayMessageTimelineSignature(messages.value),
        ],
        () => {
            const msgs = messages.value;
            if (msgs.length === 0) {
                tailTrimmed.value = false;
                oldestFetchedSeq.value = null;
            }
            const sig = relayMessageTimelineSignature(msgs);
            if (messageTimelineCache.value === null || messageTimelineCacheSignature.value !== sig) {
                messageTimelineCache.value = buildRelayMessageTimeline(msgs, getTimelineOptions());
                messageTimelineCacheSignature.value = sig;
            }
        },
        { immediate: true }
    );

    async function loadPreviousMessages() {
        if (isLoadingPrevious.value || !hasMorePrevious.value || !getSelectedHubHash?.() || !getSelectedRoom?.()) {
            return;
        }
        const loadedMin = oldestLoadedSeq.value;
        const fetchedMin = oldestFetchedSeq.value;
        const beforeSeq =
            loadedMin === null && fetchedMin === null ? null : Math.min(loadedMin ?? Infinity, fetchedMin ?? Infinity);
        if (beforeSeq === null) {
            hasMorePrevious.value = false;
            return;
        }
        const seq = roomSelectSequence.value;
        const hubHash = getSelectedHubHash();
        const room = getSelectedRoom();
        loadPreviousInFlight.value += 1;
        isLoadingPrevious.value = true;
        try {
            const response = await rrcApi.getHubsRoomsMessages(hubHash, encodeRoom(room), {
                params: { limit: RELAY_MESSAGES_PREVIOUS_PAGE_SIZE, before_seq: beforeSeq },
            });
            if (seq !== roomSelectSequence.value || hubHash !== getSelectedHubHash() || room !== getSelectedRoom()) {
                return;
            }
            const older = response.data?.messages || [];
            hasMorePrevious.value = Boolean(response.data?.has_more);
            for (const msg of older) {
                const seq = relaySeqValue(msg?.seq);
                if (seq !== null) {
                    oldestFetchedSeq.value =
                        oldestFetchedSeq.value === null ? seq : Math.min(oldestFetchedSeq.value, seq);
                }
            }
            if (older.length === 0) {
                return;
            }
            const uniqueOlder = filterUniqueOlderRelayMessages(older, messages.value);
            if (uniqueOlder.length === 0) {
                // A fully duplicate page does not mean history ends: trust
                // the server has_more flag and let oldestFetchedSeq walk
                // the pagination window past this page.
                return;
            }
            // Locally ignored peers never enter the display list, but the
            // pagination window still tracks their seq numbers so history
            // walks do not stall on a filtered page.
            const visibleOlder = excludeMessage ? uniqueOlder.filter((m) => !excludeMessage(m)) : uniqueOlder;
            decorateMessages?.(visibleOlder);
            const scrollEl = getMessagesScrollElement?.() ?? null;
            const prevScrollHeight = scrollEl ? scrollEl.scrollHeight : 0;
            const prevScrollTop = scrollEl ? scrollEl.scrollTop : 0;
            messages.value = [...visibleOlder, ...messages.value];
            bumpMessagesRevision();
            prependTimelineCache?.(visibleOlder);
            onOlderPage?.(visibleOlder);
            // Trim after the anchor is restored: removed tail entries sit below
            // the viewport, so scrollTop stays valid.
            const trimTail = () => {
                if (messages.value.length > MAX_RELAY_MESSAGES) {
                    messages.value.splice(MAX_RELAY_MESSAGES);
                    tailTrimmed.value = true;
                }
            };
            if (scrollEl) {
                nextTick(() => {
                    const delta = scrollEl.scrollHeight - prevScrollHeight;
                    scrollEl.scrollTop = prevScrollTop + delta;
                    trimTail();
                });
            } else {
                nextTick(trimTail);
            }
        } catch {
            // Keep hasMorePrevious: one transient failure must not permanently
            // disable history loading for the open room.
        } finally {
            loadPreviousInFlight.value = Math.max(0, loadPreviousInFlight.value - 1);
            isLoadingPrevious.value = loadPreviousInFlight.value > 0;
        }
    }

    // Live append path. Dedupes via the computed key set (O(1) per message
    // instead of a full rescan) and drops the oldest entries past the cap,
    // re-anchoring the scroll position for readers in history.
    function pushLiveMessage(msg) {
        const key = relayMessageKey(msg);
        if (key && messageKeySet.value.has(key)) {
            // Same seq pushed again: a delivery-state or repeat-count update
            // for an own message. Patch in place so the gray hint and the
            // repeat badge flip without a refetch.
            const existing = messages.value.find((m) => relayMessageKey(m) === key);
            if (existing) {
                if (typeof msg?.delivery === "string" && existing.delivery !== msg.delivery) {
                    existing.delivery = msg.delivery;
                }
                const nextCount = Number(msg?.dup_count);
                if (Number.isFinite(nextCount) && nextCount > 1 && existing.dup_count !== nextCount) {
                    existing.dup_count = nextCount;
                }
                bumpMessagesRevision();
            }
            return false;
        }
        messages.value.push(msg);
        bumpMessagesRevision();
        if (messages.value.length <= MAX_RELAY_MESSAGES || headTrimQueued) {
            return true;
        }
        headTrimQueued = true;
        const scrollEl = getMessagesScrollElement?.() ?? null;
        const trimNow = () => {
            headTrimQueued = false;
            // Compute the drop live: pushes landing in the same tick must not
            // each schedule a splice against a stale length, or a burst
            // removes far more than the overflow.
            const drop = messages.value.length - MAX_RELAY_MESSAGES;
            if (drop <= 0) {
                return;
            }
            if (!scrollEl) {
                messages.value.splice(0, drop);
                bumpMessagesRevision();
                return;
            }
            const prevScrollHeight = scrollEl.scrollHeight;
            const prevScrollTop = scrollEl.scrollTop;
            messages.value.splice(0, drop);
            bumpMessagesRevision();
            nextTick(() => {
                scrollEl.scrollTop = Math.max(0, prevScrollTop - (prevScrollHeight - scrollEl.scrollHeight));
            });
        };
        if (!scrollEl) {
            trimNow();
            return true;
        }
        nextTick(trimNow);
        return true;
    }

    function onMessagesScroll(event) {
        const el = event.target;
        if (!el) {
            return;
        }
        const distanceToBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
        onScrollState?.(el, distanceToBottom);
        if (tailTrimmed.value && distanceToBottom <= LOAD_PREVIOUS_SCROLL_EDGE_PX && !reloadingLatest.value) {
            reloadingLatest.value = true;
            tailTrimmed.value = false;
            Promise.resolve(reloadLatest?.()).finally(() => {
                reloadingLatest.value = false;
                // A failed reload resolves with the room still empty and
                // nothing else re-triggers the fetch, so re-arm for the next
                // bottom-scroll.
                if (messages.value.length === 0) {
                    tailTrimmed.value = true;
                }
            });
            return;
        }
        if (isLoadingPrevious.value || !hasMorePrevious.value) {
            return;
        }
        if (el.scrollTop <= LOAD_PREVIOUS_SCROLL_EDGE_PX) {
            void loadPreviousMessages();
        }
    }

    function timelineEntryKey(entry, index = 0) {
        const stable = messages.value.length < 150;
        if (entry.type === "dateDivider") {
            return stable ? `date-${entry.dayKey}` : `date-${entry.dayKey}-${index}`;
        }
        if (entry.type === "presenceGroup") {
            return stable ? `presence-${entry.id}` : `presence-${entry.id}-${index}`;
        }
        const msgKey = relayMessageKey(entry.msg);
        if (!msgKey) {
            return `idx-${index}`;
        }
        return stable ? msgKey : `${msgKey}-${index}`;
    }

    function isPresenceGroupExpanded(groupId) {
        return !!expandedPresenceGroups.value[groupId];
    }

    function togglePresenceGroup(groupId) {
        if (!groupId) {
            return;
        }
        expandedPresenceGroups.value[groupId] = !expandedPresenceGroups.value[groupId];
    }

    function formatPresenceGroupSummary(entry) {
        const joined = Number(entry?.joinedCount) || 0;
        const left = Number(entry?.leftCount) || 0;
        const connection = Number(entry?.connectionCount) || 0;
        const parts = [];
        if (joined > 0) {
            parts.push(t?.("relay_chat.presence_joined", { count: joined }));
        }
        if (left > 0) {
            parts.push(t?.("relay_chat.presence_left", { count: left }));
        }
        if (connection > 0) {
            parts.push(t?.("relay_chat.presence_connection", { count: connection }));
        }
        if (parts.length === 0) {
            return t?.("relay_chat.presence_events", {
                count: Array.isArray(entry?.messages) ? entry.messages.length : 0,
            });
        }
        return parts.join(" · ");
    }

    return {
        messages,
        messageTimelineCache,
        messageTimelineCacheSignature,
        hasMorePrevious,
        isLoadingPrevious,
        loadPreviousInFlight,
        roomSelectSequence,
        expandedPresenceGroups,
        tailTrimmed,
        reloadingLatest,
        messageTimeline,
        oldestLoadedSeq,
        loadPreviousMessages,
        pushLiveMessage,
        onMessagesScroll,
        timelineEntryKey,
        isPresenceGroupExpanded,
        togglePresenceGroup,
        formatPresenceGroupSummary,
    };
}
