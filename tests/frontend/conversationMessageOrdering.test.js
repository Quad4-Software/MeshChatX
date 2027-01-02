// SPDX-License-Identifier: 0BSD

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import ConversationViewer from "@/components/messages/ConversationViewer.vue";
import WebSocketConnection from "@/js/WebSocketConnection";
import { mount, flushPromises } from "@vue/test-utils";
import { useConfigStore } from "@/js/stores/configStore";
import {
    compareChatItemsBySentOrder,
    messageCursorForRow,
    compareMessageCursors,
} from "@/components/messages/conversationMessageHelpers.js";

vi.mock("@/js/DialogUtils", () => ({
    default: {
        confirm: vi.fn(() => Promise.resolve(true)),
        alert: vi.fn(),
        prompt: vi.fn(() => Promise.resolve(null)),
    },
}));

const peerHash = "ab".repeat(16);

const viewerStubs = {
    MaterialDesignIcon: true,
    AddImageButton: true,
    AddAudioButton: true,
    SendMessageButton: true,
    ConversationDropDownMenu: true,
    PaperMessageModal: true,
    AudioWaveformPlayer: true,
    LxmfUserIcon: true,
};

function lxmfRow(id, timestamp) {
    const hash = `hash_${String(id).padStart(4, "0")}`.padEnd(32, "0");
    return {
        id,
        hash,
        source_hash: peerHash,
        destination_hash: "my-hash",
        content: `m-${id}`,
        state: "delivered",
        timestamp,
        created_at: new Date(timestamp * 1000).toISOString(),
        fields: {},
    };
}

function chatItem(row) {
    return { type: "lxmf_message", is_outbound: false, lxmf_message: row };
}

describe("conversation sent-time ordering (5.0.2)", () => {
    let axiosMock;
    let wrappers;

    function mountViewer() {
        const wrapper = mount(ConversationViewer, {
            props: {
                selectedPeer: { destination_hash: peerHash, display_name: "Peer" },
                myLxmfAddressHash: "my-hash",
                conversations: [],
            },
            global: {
                directives: { "click-outside": { mounted: () => {}, unmounted: () => {} } },
                mocks: { $t: (k) => k, $route: { meta: {} }, $router: { push: vi.fn() } },
                stubs: viewerStubs,
            },
        });
        wrappers.push(wrapper);
        return wrapper;
    }

    function stubGets(conversationMessages = []) {
        axiosMock.get.mockImplementation((url) => {
            if (url.includes("/lxmf-messages/conversation/")) {
                return Promise.resolve({ data: { lxmf_messages: conversationMessages } });
            }
            return Promise.resolve({ data: {} });
        });
    }

    beforeEach(() => {
        wrappers = [];
        useConfigStore().config.theme = "light";
        useConfigStore().config.message_list_virtualization = false;
        WebSocketConnection.connect();
        axiosMock = {
            get: vi.fn(),
            post: vi.fn().mockResolvedValue({ data: {} }),
            delete: vi.fn().mockResolvedValue({ data: {} }),
        };
        window.api = axiosMock;
        vi.stubGlobal("localStorage", {
            getItem: vi.fn(() => null),
            setItem: vi.fn(),
            removeItem: vi.fn(),
        });
    });

    afterEach(async () => {
        for (const wrapper of wrappers.splice(0)) {
            try {
                wrapper.unmount();
            } catch {
                /* ignore teardown races */
            }
        }
        await flushPromises();
        delete window.api;
        vi.unstubAllGlobals();
        WebSocketConnection.destroy();
    });

    function timestampsOf(wrapper) {
        return wrapper.vm.chatItems.map((c) => c.lxmf_message.timestamp);
    }

    it("live propagation delivery out of order renders in strict sent order", async () => {
        stubGets([]);
        const wrapper = mountViewer();
        await flushPromises();

        // Propagation nodes deliver queued messages smallest-first, so
        // arrival order inverts sent order.
        wrapper.vm.onLxmfMessageReceived(lxmfRow(1, 300));
        wrapper.vm.onLxmfMessageReceived(lxmfRow(2, 100));
        wrapper.vm.onLxmfMessageReceived(lxmfRow(3, 200));
        await flushPromises();

        expect(timestampsOf(wrapper)).toEqual([100, 200, 300]);
    });

    it("loadPrevious sends the oldest-by-timestamp cursor, not min(id)", async () => {
        stubGets([]);
        const wrapper = mountViewer();
        await flushPromises();

        // Scrambled: the oldest sent message (ts=100) has id=2, while id=1
        // is the newest (ts=300). min(id) would be the wrong cursor.
        wrapper.vm.chatItems = [chatItem(lxmfRow(2, 100)), chatItem(lxmfRow(3, 200)), chatItem(lxmfRow(1, 300))];
        wrapper.vm.hasMorePrevious = true;
        wrapper.vm._rebuildDisplayGroupsCache();

        const seenParams = [];
        axiosMock.get.mockImplementation((url, config) => {
            if (url.includes("/lxmf-messages/conversation/")) {
                seenParams.push(config?.params);
                return Promise.resolve({ data: { lxmf_messages: [lxmfRow(4, 50)] } });
            }
            return Promise.resolve({ data: {} });
        });

        await wrapper.vm.loadPrevious();
        await flushPromises();

        expect(seenParams).toHaveLength(1);
        expect(seenParams[0].after_id).toBe(2);
        expect(seenParams[0].before_timestamp).toBe(100);
        expect(timestampsOf(wrapper)).toEqual([50, 100, 200, 300]);
    });

    it("loadPrevious merges overlapping out-of-order pages in sent order", async () => {
        stubGets([]);
        const wrapper = mountViewer();
        await flushPromises();

        wrapper.vm.chatItems = [chatItem(lxmfRow(2, 200)), chatItem(lxmfRow(3, 300))];
        wrapper.vm.hasMorePrevious = true;
        wrapper.vm._rebuildDisplayGroupsCache();

        // Older page overlaps the loaded window out of order: ts=250 sorts
        // between the two loaded rows even though it arrives in the
        // prepend batch.
        axiosMock.get.mockImplementation((url) => {
            if (url.includes("/lxmf-messages/conversation/")) {
                return Promise.resolve({
                    data: { lxmf_messages: [lxmfRow(4, 250), lxmfRow(5, 100)] },
                });
            }
            return Promise.resolve({ data: {} });
        });

        await wrapper.vm.loadPrevious();
        await flushPromises();

        expect(timestampsOf(wrapper)).toEqual([100, 200, 250, 300]);
    });

    it("softResync inserts a late propagated message in chronological order", async () => {
        const initial = [lxmfRow(2, 300), lxmfRow(1, 100)];
        stubGets(initial);
        const wrapper = mountViewer();
        await flushPromises();
        expect(timestampsOf(wrapper)).toEqual([100, 300]);

        // A propagation catch-up delivers ts=200 late: higher id, older
        // timestamp than the newest loaded row.
        axiosMock.get.mockImplementation((url) => {
            if (url.includes("/lxmf-messages/conversation/")) {
                return Promise.resolve({
                    data: { lxmf_messages: [lxmfRow(2, 300), lxmfRow(3, 200), lxmfRow(1, 100)] },
                });
            }
            return Promise.resolve({ data: {} });
        });

        await wrapper.vm.softResyncOpenConversation();
        await flushPromises();

        expect(timestampsOf(wrapper)).toEqual([100, 200, 300]);
    });

    it("messageCursorForRow and compareMessageCursors order by (timestamp, id)", () => {
        const older = messageCursorForRow({ id: 5, timestamp: 100 });
        const newer = messageCursorForRow({ id: 1, timestamp: 300 });
        expect(compareMessageCursors(older, newer)).toBeLessThan(0);
        expect(compareMessageCursors(newer, older)).toBeGreaterThan(0);
        // Tie on timestamp falls back to id.
        const tieA = messageCursorForRow({ id: 1, timestamp: 100 });
        const tieB = messageCursorForRow({ id: 2, timestamp: 100 });
        expect(compareMessageCursors(tieA, tieB)).toBeLessThan(0);
        expect(messageCursorForRow({ id: null, timestamp: 100 })).toBeNull();
    });

    it("compareChatItemsBySentOrder sorts by sent timestamp then id", () => {
        const a = chatItem(lxmfRow(1, 300));
        const b = chatItem(lxmfRow(2, 100));
        expect(compareChatItemsBySentOrder(a, b)).toBeGreaterThan(0);
        expect(compareChatItemsBySentOrder(b, a)).toBeLessThan(0);
    });
});
