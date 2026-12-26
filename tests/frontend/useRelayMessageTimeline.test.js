// SPDX-License-Identifier: 0BSD

import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { nextTick } from "vue";
import { useRelayMessageTimeline } from "../../meshchatx/src/frontend/js/relay/useRelayMessageTimeline.js";
import { RELAY_MESSAGES_PREVIOUS_PAGE_SIZE } from "../../meshchatx/src/frontend/js/relayMessageTimeline.js";

const HUB_HASH = "00112233445566778899aabbccddeeff";

function msg(seq, text = "hi", overrides = {}) {
    return { kind: "msg", seq, text, ts: seq * 1000, src: "aa".repeat(16), nick: "n", ...overrides };
}

function makeTimeline(overrides = {}) {
    return useRelayMessageTimeline({
        getSelectedHubHash: () => HUB_HASH,
        getSelectedRoom: () => "lobby",
        getMessagesScrollElement: () => null,
        encodeRoom: (room) => encodeURIComponent(room),
        t: (key, params) => `${key}:${params?.count ?? ""}`,
        ...overrides,
    });
}

describe("useRelayMessageTimeline", () => {
    beforeEach(() => {
        window.api = { get: vi.fn().mockResolvedValue({ data: {} }) };
    });

    afterEach(() => {
        delete window.api;
        vi.restoreAllMocks();
    });

    it("builds a timeline cache from messages via the immediate watcher", async () => {
        const tl = makeTimeline();
        expect(tl.messageTimeline.value).toEqual([]);
        tl.messages.value = [msg(1, "a"), msg(2, "b")];
        await nextTick();
        const entries = tl.messageTimeline.value;
        expect(entries.filter((e) => e.type === "message").map((e) => e.msg.seq)).toEqual([1, 2]);
        expect(tl.messageTimelineCache.value).not.toBeNull();
    });

    it("a cold cache falls back to building the timeline on read", async () => {
        const tl = makeTimeline();
        tl.messages.value = [msg(1)];
        await nextTick();
        expect(tl.messageTimelineCache.value).not.toBeNull();
        tl.messageTimelineCache.value = null;
        expect(tl.messageTimeline.value.filter((e) => e.type === "message")).toHaveLength(1);
    });

    it("oldestLoadedSeq tracks the smallest numeric seq", () => {
        const tl = makeTimeline();
        tl.messages.value = [msg(5), { kind: "system", text: "no seq" }, msg(3), msg(9)];
        expect(tl.oldestLoadedSeq.value).toBe(3);
        tl.messages.value = [];
        expect(tl.oldestLoadedSeq.value).toBeNull();
    });

    it("loadPreviousMessages prepends unique older messages and keeps scroll position", async () => {
        const scrollEl = { scrollHeight: 1000, scrollTop: 120 };
        const prependTimelineCache = vi.fn();
        window.api.get.mockResolvedValue({
            data: { messages: [msg(1), msg(2), msg(3)], has_more: true },
        });
        const tl = makeTimeline({ getMessagesScrollElement: () => scrollEl, prependTimelineCache });
        tl.messages.value = [msg(3), msg(4)];
        tl.hasMorePrevious.value = true;
        await tl.loadPreviousMessages();
        expect(tl.messages.value.map((m) => m.seq)).toEqual([1, 2, 3, 4]);
        expect(prependTimelineCache).toHaveBeenCalledWith([msg(1), msg(2)]);
        expect(tl.hasMorePrevious.value).toBe(true);
        expect(tl.isLoadingPrevious.value).toBe(false);
        expect(window.api.get).toHaveBeenCalledWith(`/api/v1/rrc/hubs/${HUB_HASH}/rooms/lobby/messages`, {
            params: { limit: RELAY_MESSAGES_PREVIOUS_PAGE_SIZE, before_seq: 3 },
        });
        // Simulate the DOM growing after the prepend, then the nextTick
        // callback restores scrollTop by the height delta.
        scrollEl.scrollHeight = 1500;
        await nextTick();
        expect(scrollEl.scrollTop).toBe(120 + (1500 - 1000));
    });

    it("loadPreviousMessages trusts server has_more when the page is a duplicate", async () => {
        window.api.get
            .mockResolvedValueOnce({
                data: { messages: [msg(3), msg(4)], has_more: true },
            })
            .mockResolvedValueOnce({
                data: { messages: [msg(1), msg(2)], has_more: false },
            });
        const tl = makeTimeline();
        tl.messages.value = [msg(3), msg(4)];
        tl.hasMorePrevious.value = true;
        await tl.loadPreviousMessages();
        expect(tl.messages.value.map((m) => m.seq)).toEqual([3, 4]);
        // A fully duplicate page does not mean history ends: has_more
        // stays authoritative and the fetched seqs still advance the
        // pagination window.
        expect(tl.hasMorePrevious.value).toBe(true);
        await tl.loadPreviousMessages();
        expect(window.api.get.mock.calls[1][1].params.before_seq).toBe(3);
        expect(tl.messages.value.map((m) => m.seq)).toEqual([1, 2, 3, 4]);
        expect(tl.hasMorePrevious.value).toBe(false);
    });

    it("loadPreviousMessages bails without a room selection or more pages", async () => {
        const tl = makeTimeline({ getSelectedRoom: () => null });
        tl.messages.value = [msg(1)];
        tl.hasMorePrevious.value = true;
        await tl.loadPreviousMessages();
        expect(window.api.get).not.toHaveBeenCalled();

        const tl2 = makeTimeline();
        tl2.messages.value = [msg(1)];
        tl2.hasMorePrevious.value = false;
        await tl2.loadPreviousMessages();
        expect(window.api.get).not.toHaveBeenCalled();
    });

    it("loadPreviousMessages clears hasMorePrevious when no seq is loaded", async () => {
        const tl = makeTimeline();
        tl.messages.value = [{ kind: "system", text: "join" }];
        tl.hasMorePrevious.value = true;
        await tl.loadPreviousMessages();
        expect(tl.hasMorePrevious.value).toBe(false);
        expect(window.api.get).not.toHaveBeenCalled();
    });

    it("loadPreviousMessages discards the response when the room changed mid-flight", async () => {
        let resolveGet;
        window.api.get.mockImplementation(() => new Promise((r) => (resolveGet = r)));
        let room = "lobby";
        const tl = makeTimeline({ getSelectedRoom: () => room });
        tl.messages.value = [msg(5)];
        tl.hasMorePrevious.value = true;
        const pending = tl.loadPreviousMessages();
        room = "other";
        resolveGet({ data: { messages: [msg(1)], has_more: true } });
        await pending;
        expect(tl.messages.value.map((m) => m.seq)).toEqual([5]);
        expect(tl.isLoadingPrevious.value).toBe(false);
    });

    it("loadPreviousMessages keeps hasMorePrevious after a transient failure", async () => {
        window.api.get.mockRejectedValueOnce(new Error("boom"));
        const tl = makeTimeline();
        tl.messages.value = [msg(5)];
        tl.hasMorePrevious.value = true;
        await tl.loadPreviousMessages();
        // One transient failure must not permanently disable history loading.
        expect(tl.hasMorePrevious.value).toBe(true);
        expect(tl.isLoadingPrevious.value).toBe(false);
        expect(tl.loadPreviousInFlight.value).toBe(0);

        window.api.get.mockResolvedValue({ data: { messages: [msg(1)], has_more: false } });
        await tl.loadPreviousMessages();
        expect(tl.messages.value.map((m) => m.seq)).toEqual([1, 5]);
    });

    it("onMessagesScroll loads older pages only near the top edge", () => {
        const tl = makeTimeline();
        tl.messages.value = [msg(5)];
        tl.hasMorePrevious.value = true;
        tl.onMessagesScroll({ target: { scrollTop: 500 } });
        expect(window.api.get).not.toHaveBeenCalled();
        tl.onMessagesScroll({ target: { scrollTop: 100 } });
        expect(window.api.get).toHaveBeenCalledTimes(1);
    });

    it("onMessagesScroll is a no-op while a load is in flight", async () => {
        let resolveGet;
        window.api.get.mockImplementation(() => new Promise((r) => (resolveGet = r)));
        const tl = makeTimeline();
        tl.messages.value = [msg(5)];
        tl.hasMorePrevious.value = true;
        const pending = tl.loadPreviousMessages();
        tl.onMessagesScroll({ target: { scrollTop: 0 } });
        expect(window.api.get).toHaveBeenCalledTimes(1);
        resolveGet({ data: { messages: [], has_more: false } });
        await pending;
    });

    it("timelineEntryKey formats divider, presence group, and message keys", () => {
        const tl = makeTimeline();
        expect(tl.timelineEntryKey({ type: "dateDivider", dayKey: "2026-01-02" }, 3)).toBe("date-2026-01-02");
        expect(tl.timelineEntryKey({ type: "presenceGroup", id: "pg1" }, 0)).toBe("presence-pg1");
        expect(tl.timelineEntryKey({ type: "message", msg: msg(7) }, 2)).toBe("seq-7");
        expect(tl.timelineEntryKey({ type: "message", msg: null }, 4)).toBe("idx-4");
        tl.messages.value = Array.from({ length: 150 }, (_, i) => msg(i + 1));
        expect(tl.timelineEntryKey({ type: "dateDivider", dayKey: "2026-01-02" }, 3)).toBe("date-2026-01-02-3");
        expect(tl.timelineEntryKey({ type: "presenceGroup", id: "pg1" }, 0)).toBe("presence-pg1-0");
        expect(tl.timelineEntryKey({ type: "message", msg: msg(7) }, 2)).toBe("seq-7-2");
    });

    it("pushLiveMessage dedupes by message key", () => {
        const tl = makeTimeline();
        tl.messages.value = [msg(1), msg(2)];
        expect(tl.pushLiveMessage(msg(2, "dup"))).toBe(false);
        expect(tl.pushLiveMessage(msg(3, "new"))).toBe(true);
        expect(tl.messages.value.map((m) => m.seq)).toEqual([1, 2, 3]);
    });

    it("pushLiveMessage patches delivery state on a dedupe hit", () => {
        const tl = makeTimeline();
        tl.messages.value = [msg(1, "text", { delivery: "sending" })];
        const update = msg(1, "text", { delivery: "sent" });
        expect(tl.pushLiveMessage(update)).toBe(false);
        expect(tl.messages.value).toHaveLength(1);
        expect(tl.messages.value[0].delivery).toBe("sent");
    });

    it("pushLiveMessage ignores dedupe re-push without a delivery field", () => {
        const tl = makeTimeline();
        tl.messages.value = [msg(1, "text", { delivery: "sending" })];
        expect(tl.pushLiveMessage(msg(1, "text"))).toBe(false);
        expect(tl.messages.value[0].delivery).toBe("sending");
    });

    it("pushLiveMessage patches the repeat count on a dedupe hit", () => {
        const tl = makeTimeline();
        tl.messages.value = [msg(1, "text")];
        expect(tl.pushLiveMessage(msg(1, "text", { dup_count: 2 }))).toBe(false);
        expect(tl.messages.value).toHaveLength(1);
        expect(tl.messages.value[0].dup_count).toBe(2);
        expect(tl.pushLiveMessage(msg(1, "text", { dup_count: 3 }))).toBe(false);
        expect(tl.messages.value[0].dup_count).toBe(3);
    });

    it("pushLiveMessage trims the oldest entries past the window cap", async () => {
        const tl = makeTimeline();
        tl.messages.value = Array.from({ length: 2000 }, (_, i) => msg(i + 1));
        tl.pushLiveMessage(msg(2001));
        await nextTick();
        expect(tl.messages.value).toHaveLength(2000);
        expect(tl.messages.value[0].seq).toBe(2);
        expect(tl.messages.value.at(-1).seq).toBe(2001);
    });

    it("loadPreviousMessages trims the newest tail past the window cap", async () => {
        window.api.get.mockResolvedValue({
            data: { messages: [msg(1), msg(2)], has_more: true },
        });
        const tl = makeTimeline();
        tl.messages.value = Array.from({ length: 1999 }, (_, i) => msg(i + 3));
        tl.hasMorePrevious.value = true;
        await tl.loadPreviousMessages();
        await nextTick();
        expect(tl.messages.value.length).toBeLessThanOrEqual(2000);
        expect(tl.messages.value[0].seq).toBe(1);
        expect(tl.tailTrimmed.value).toBe(true);
    });

    it("onMessagesScroll reloads the latest page when the tail was trimmed", async () => {
        const reloadLatest = vi.fn(async () => {});
        const tl = makeTimeline({ reloadLatest });
        tl.tailTrimmed.value = true;
        tl.messages.value = [msg(1)];
        tl.hasMorePrevious.value = true;
        tl.onMessagesScroll({ target: { scrollTop: 900, scrollHeight: 1000, clientHeight: 200 } });
        expect(reloadLatest).toHaveBeenCalledTimes(1);
        expect(tl.tailTrimmed.value).toBe(false);
        await vi.waitFor(() => expect(tl.reloadingLatest.value).toBe(false));
    });

    it("onMessagesScroll does not reload latest when the tail is intact", () => {
        const reloadLatest = vi.fn(async () => {});
        const tl = makeTimeline({ reloadLatest });
        tl.messages.value = [msg(1)];
        tl.hasMorePrevious.value = true;
        tl.onMessagesScroll({ target: { scrollTop: 900, scrollHeight: 1000, clientHeight: 200 } });
        expect(reloadLatest).not.toHaveBeenCalled();
        expect(window.api.get).not.toHaveBeenCalled();
    });

    it("loadPreviousMessages excludes messages matching excludeMessage but keeps pagination", async () => {
        window.api.get.mockResolvedValue({
            data: { messages: [msg(1), msg(2, "spam", { src: "ignored" }), msg(3)], has_more: true },
        });
        const excludeMessage = vi.fn((m) => m.src === "ignored");
        const tl = makeTimeline({ excludeMessage });
        tl.messages.value = [msg(4)];
        tl.hasMorePrevious.value = true;
        await tl.loadPreviousMessages();
        expect(tl.messages.value.map((m) => m.seq)).toEqual([1, 3, 4]);
        // A fully filtered page still advances: has_more stays authoritative.
        expect(tl.hasMorePrevious.value).toBe(true);
    });

    it("loadPreviousMessages continues paginating when an entire page is excluded", async () => {
        window.api.get.mockResolvedValue({
            data: { messages: [msg(1, "x", { src: "ignored" }), msg(2, "y", { src: "ignored" })], has_more: true },
        });
        const tl = makeTimeline({ excludeMessage: (m) => m.src === "ignored" });
        tl.messages.value = [msg(5)];
        tl.hasMorePrevious.value = true;
        await tl.loadPreviousMessages();
        expect(tl.messages.value.map((m) => m.seq)).toEqual([5]);
        expect(tl.hasMorePrevious.value).toBe(true);
    });

    it("loadPreviousMessages advances before_seq past a fully excluded page", async () => {
        window.api.get
            .mockResolvedValueOnce({
                data: {
                    messages: [msg(10, "x", { src: "ignored" }), msg(11, "y", { src: "ignored" })],
                    has_more: true,
                },
            })
            .mockResolvedValueOnce({
                data: { messages: [msg(8), msg(9)], has_more: false },
            });
        const tl = makeTimeline({ excludeMessage: (m) => m.src === "ignored" });
        tl.messages.value = [msg(20)];
        tl.hasMorePrevious.value = true;
        await tl.loadPreviousMessages();
        expect(window.api.get.mock.calls[0][1].params.before_seq).toBe(20);
        await tl.loadPreviousMessages();
        // Second fetch must page before the fetched minimum (10), not the
        // still-unchanged loaded minimum (20), or the same page repeats.
        expect(window.api.get.mock.calls[1][1].params.before_seq).toBe(10);
        expect(tl.messages.value.map((m) => m.seq)).toEqual([8, 9, 20]);
    });

    it("onMessagesScroll re-arms the tail reload when the room comes back empty", async () => {
        const reloadLatest = vi.fn(async () => {});
        const tl = makeTimeline({ reloadLatest });
        tl.messages.value = [];
        await nextTick();
        tl.tailTrimmed.value = true;
        tl.onMessagesScroll({ target: { scrollTop: 900, scrollHeight: 1000, clientHeight: 200 } });
        expect(reloadLatest).toHaveBeenCalledTimes(1);
        await vi.waitFor(() => expect(tl.reloadingLatest.value).toBe(false));
        // Failed reload left the room empty: stay armed so the next
        // bottom-scroll retries instead of leaving the room stuck.
        expect(tl.tailTrimmed.value).toBe(true);
    });

    it("loadPreviousMessages decorates the surviving older page", async () => {
        window.api.get.mockResolvedValue({
            data: { messages: [msg(1), msg(2, "x", { src: "ignored" }), msg(3)], has_more: false },
        });
        const decorateMessages = vi.fn();
        const tl = makeTimeline({
            excludeMessage: (m) => m.src === "ignored",
            decorateMessages,
        });
        tl.messages.value = [msg(4)];
        tl.hasMorePrevious.value = true;
        await tl.loadPreviousMessages();
        expect(decorateMessages).toHaveBeenCalledTimes(1);
        expect(decorateMessages.mock.calls[0][0].map((m) => m.seq)).toEqual([1, 3]);
    });

    it("onMessagesScroll reports distance-to-bottom through onScrollState", () => {
        const onScrollState = vi.fn();
        const tl = makeTimeline({ onScrollState });
        const el = { scrollTop: 900, scrollHeight: 1000, clientHeight: 200 };
        tl.onMessagesScroll({ target: el });
        expect(onScrollState).toHaveBeenCalledWith(el, -100);
        tl.onMessagesScroll({ target: { scrollTop: 0, scrollHeight: 1000, clientHeight: 200 } });
        expect(onScrollState).toHaveBeenLastCalledWith(expect.anything(), 800);
    });

    it("presence groups toggle open and closed", () => {
        const tl = makeTimeline();
        expect(tl.isPresenceGroupExpanded("g1")).toBe(false);
        tl.togglePresenceGroup("g1");
        expect(tl.isPresenceGroupExpanded("g1")).toBe(true);
        tl.togglePresenceGroup("g1");
        expect(tl.isPresenceGroupExpanded("g1")).toBe(false);
        tl.togglePresenceGroup(null);
        expect(tl.expandedPresenceGroups.value).toEqual({ g1: false });
    });

    it("formatPresenceGroupSummary joins counts and falls back to event count", () => {
        const tl = makeTimeline();
        expect(tl.formatPresenceGroupSummary({ joinedCount: 2, leftCount: 1, connectionCount: 0 })).toBe(
            "relay_chat.presence_joined:2 · relay_chat.presence_left:1"
        );
        expect(tl.formatPresenceGroupSummary({ messages: [msg(1), msg(2), msg(3)] })).toBe(
            "relay_chat.presence_events:3"
        );
    });
});
