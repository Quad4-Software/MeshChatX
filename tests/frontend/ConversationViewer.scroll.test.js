import { mount, flushPromises } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import ConversationViewer from "@/components/messages/ConversationViewer.vue";
import WebSocketConnection from "@/js/WebSocketConnection";
import { useConfigStore } from "@/js/stores/configStore";
import * as conversationScroll from "@/components/messages/conversationScroll.js";
import * as lxmfMessagesApi from "@/js/api/lxmfMessages.js";

vi.mock("@/js/DialogUtils", () => ({
    default: {
        confirm: vi.fn(() => Promise.resolve(true)),
        alert: vi.fn(),
        prompt: vi.fn(() => Promise.resolve(null)),
    },
}));

function makeMessagesScrollTarget({ reverse, scrollTop, scrollHeight, clientHeight }) {
    const outer = document.createElement("div");
    outer.setAttribute("data-message-list-mode", reverse ? "reverse" : "virtual");
    const inner = document.createElement("div");
    inner.style.flexDirection = reverse ? "column-reverse" : "column";
    outer.appendChild(inner);
    document.body.appendChild(outer);
    Object.defineProperty(outer, "scrollHeight", { value: scrollHeight, configurable: true });
    Object.defineProperty(outer, "clientHeight", { value: clientHeight, configurable: true });
    outer.scrollTop = scrollTop;
    return outer;
}

describe("ConversationViewer.vue scroll behavior", () => {
    beforeEach(() => {
        useConfigStore().config.theme = "light";
        WebSocketConnection.connect();
        window.api = {
            get: vi.fn().mockImplementation((url) => {
                if (url.includes("/path")) return Promise.resolve({ data: { path: [] } });
                if (url.includes("/stamp-info")) return Promise.resolve({ data: { stamp_info: {} } });
                if (url.includes("/signal-metrics")) return Promise.resolve({ data: { signal_metrics: {} } });
                if (url.includes("/lxmf-messages/conversation/"))
                    return Promise.resolve({ data: { lxmf_messages: [] } });
                return Promise.resolve({ data: {} });
            }),
            post: vi.fn().mockResolvedValue({ data: {} }),
        };
    });

    const mountedWrappers = [];

    afterEach(() => {
        while (mountedWrappers.length) {
            const wrapper = mountedWrappers.pop();
            try {
                wrapper.unmount();
            } catch {
                // already unmounted by the test itself
            }
        }
        delete window.api;
        WebSocketConnection.destroy();
    });

    const mountViewer = () => {
        const wrapper = mount(ConversationViewer, {
            props: {
                selectedPeer: { destination_hash: "abcdabcdabcdabcdabcdabcdabcdabcd", display_name: "Peer" },
                myLxmfAddressHash: "myhashmyhashmyhashmyhashmyhashmyha",
                conversations: [],
            },
            global: {
                directives: { "click-outside": { mounted: () => {}, unmounted: () => {} } },
                mocks: { $t: (key) => key },
                stubs: {
                    MaterialDesignIcon: true,
                    AddImageButton: true,
                    AddAudioButton: true,
                    SendMessageButton: true,
                    ConversationDropDownMenu: true,
                    PaperMessageModal: true,
                    AudioWaveformPlayer: true,
                    LxmfUserIcon: true,
                },
            },
        });
        mountedWrappers.push(wrapper);
        return wrapper;
    };

    it("onMessagesScroll sets autoScrollOnNewMessage when near bottom (column-reverse)", () => {
        const wrapper = mountViewer();
        const el = makeMessagesScrollTarget({
            reverse: true,
            scrollTop: 0,
            scrollHeight: 5000,
            clientHeight: 100,
        });
        wrapper.vm.onMessagesScroll({ target: el });
        expect(wrapper.vm.autoScrollOnNewMessage).toBe(true);
        el.remove();
    });

    it("onMessagesScroll clears autoScroll when not near bottom (column-reverse)", () => {
        const wrapper = mountViewer();
        const el = makeMessagesScrollTarget({
            reverse: true,
            scrollTop: 2000,
            scrollHeight: 5000,
            clientHeight: 100,
        });
        wrapper.vm.onMessagesScroll({ target: el });
        expect(wrapper.vm.autoScrollOnNewMessage).toBe(false);
        el.remove();
    });

    it("onMessagesScroll calls loadPrevious when near older-history edge (column-reverse)", async () => {
        const getConversationSpy = vi.spyOn(lxmfMessagesApi, "getConversation");
        const wrapper = mountViewer();
        await vi.waitFor(() => {
            expect(wrapper.vm.initialLoadActive).toBe(false);
            expect(wrapper.vm.isLoadingPrevious).toBe(false);
        });
        getConversationSpy.mockClear();
        wrapper.vm.prevScrollWantedLoadPrevious = false;
        wrapper.vm.hasMorePrevious = true;
        wrapper.vm.chatItems = [
            {
                type: "lxmf_message",
                is_outbound: false,
                lxmf_message: {
                    hash: "cc".repeat(16),
                    id: 100,
                    source_hash: "abcdabcdabcdabcdabcdabcdabcdabcd",
                    destination_hash: "myhashmyhashmyhashmyhashmyhashmyha",
                    content: "seed",
                },
            },
        ];
        const el = makeMessagesScrollTarget({
            reverse: true,
            scrollTop: 4450,
            scrollHeight: 5000,
            clientHeight: 100,
        });
        wrapper.vm.onMessagesScroll({ target: el });
        await flushPromises();
        expect(wrapper.vm.prevScrollWantedLoadPrevious).toBe(true);
        expect(getConversationSpy).toHaveBeenCalledTimes(1);
        wrapper.vm.onMessagesScroll({ target: el });
        await flushPromises();
        expect(getConversationSpy).toHaveBeenCalledTimes(1);
        getConversationSpy.mockRestore();
        el.remove();
    });

    it("onMessagesScroll does not hammer loadPrevious while held at older-history edge", async () => {
        const getConversationSpy = vi.spyOn(lxmfMessagesApi, "getConversation");
        const wrapper = mountViewer();
        await vi.waitFor(() => {
            expect(wrapper.vm.initialLoadActive).toBe(false);
            expect(wrapper.vm.isLoadingPrevious).toBe(false);
        });
        getConversationSpy.mockClear();
        wrapper.vm.prevScrollWantedLoadPrevious = false;
        wrapper.vm.hasMorePrevious = true;
        wrapper.vm.chatItems = [
            {
                type: "lxmf_message",
                is_outbound: false,
                lxmf_message: {
                    hash: "cc".repeat(16),
                    id: 100,
                    source_hash: "abcdabcdabcdabcdabcdabcdabcdabcd",
                    destination_hash: "myhashmyhashmyhashmyhashmyhashmyha",
                    content: "seed",
                },
            },
        ];
        const el = makeMessagesScrollTarget({
            reverse: true,
            scrollTop: 4450,
            scrollHeight: 5000,
            clientHeight: 100,
        });
        wrapper.vm.onMessagesScroll({ target: el });
        await flushPromises();
        expect(getConversationSpy).toHaveBeenCalledTimes(1);
        wrapper.vm.onMessagesScroll({ target: el });
        wrapper.vm.onMessagesScroll({ target: el });
        await flushPromises();
        expect(getConversationSpy).toHaveBeenCalledTimes(1);
        getConversationSpy.mockRestore();
        el.remove();
    });

    it("runs resetStaleConversationScrollSurface after selectedPeer changes", async () => {
        const peerA = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
        const peerB = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
        const wrapper = mount(ConversationViewer, {
            props: {
                selectedPeer: { destination_hash: peerA, display_name: "A" },
                myLxmfAddressHash: "myhashmyhashmyhashmyhashmyhashmyha",
                conversations: [],
            },
            global: {
                directives: { "click-outside": { mounted: () => {}, unmounted: () => {} } },
                mocks: { $t: (key) => key },
                stubs: {
                    MaterialDesignIcon: true,
                    AddImageButton: true,
                    AddAudioButton: true,
                    SendMessageButton: true,
                    ConversationDropDownMenu: true,
                    PaperMessageModal: true,
                    AudioWaveformPlayer: true,
                    LxmfUserIcon: true,
                    ConversationPeerHeader: true,
                    ConversationMessageEntry: true,
                    ConversationMessageListVirtual: true,
                    TelemetryHistoryModal: true,
                },
            },
        });
        const resetSpy = vi.spyOn(conversationScroll, "resetMessagesScrollSurface");
        await wrapper.setProps({
            selectedPeer: { destination_hash: peerB, display_name: "B" },
        });
        await flushPromises();
        await wrapper.vm.$nextTick();
        await vi.waitFor(() => expect(resetSpy).toHaveBeenCalled());
        resetSpy.mockRestore();
    });

    it("onMessagesScroll away from bottom cancels pending scroll-to-bottom settle", async () => {
        const wrapper = mountViewer();
        // Wait for mount-time loading to quiesce: a fixed number of flushes
        // is not enough when this test runs first in a cold worker, and the
        // late completion bumps scrollBottomGen during the final assertions.
        await vi.waitFor(() => expect(wrapper.vm.initialLoadActive).toBe(false), { timeout: 5000 });
        await flushPromises();

        const messagesEl = wrapper.find("#messages").element;
        Object.defineProperty(messagesEl, "scrollHeight", { configurable: true, value: 5000 });
        Object.defineProperty(messagesEl, "clientHeight", { configurable: true, value: 400 });
        messagesEl.scrollTop = 0;
        Object.defineProperty(wrapper.vm, "selectedPeerChatItems", {
            configurable: true,
            get: () => [{ type: "lxmf_message", lxmf_message: { hash: "aa".repeat(16) } }],
        });

        let currentScrollTop = 0;
        Object.defineProperty(messagesEl, "scrollTop", {
            configurable: true,
            get: () => currentScrollTop,
            set: (v) => {
                currentScrollTop = v;
            },
        });

        // Drop any open-conversation settle/pin left from mount initialLoad.
        wrapper.vm.cancelPendingScrollToBottom();

        const genBeforeCancel = wrapper.vm.scrollBottomGen;
        wrapper.vm.autoScrollOnNewMessage = true;
        const genAtStart = wrapper.vm.scrollBottomGen;
        wrapper.vm.scrollMessagesToBottom({ pinAfter: true });
        expect(wrapper.vm.scrollBottomGen).toBeGreaterThan(genAtStart);

        // User leaves the newest edge while settle/pin is still active (attachment decode pending).
        currentScrollTop = 1800;
        wrapper.vm.onMessagesScroll({ target: messagesEl });

        expect(wrapper.vm.autoScrollOnNewMessage).toBe(false);
        expect(wrapper.vm.scrollBottomGen).toBeGreaterThan(genBeforeCancel);
        expect(wrapper.vm.conversationOpenPinUntil).toBe(0);
        expect(wrapper.vm.openConversationScrollObserver).toBeNull();

        const genAfterCancel = wrapper.vm.scrollBottomGen;
        currentScrollTop = 1800;
        await flushPromises();
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();
        // Stale settle must not revive a newer generation or yank scrollTop back to 0.
        expect(wrapper.vm.scrollBottomGen).toBe(genAfterCancel);
        expect(currentScrollTop).toBe(1800);
    });

    it("open pin refuses to start when user has left the newest edge", async () => {
        const wrapper = mountViewer();
        await flushPromises();
        wrapper.vm.cancelPendingScrollToBottom();
        const messagesEl = wrapper.find("#messages").element;
        Object.defineProperty(messagesEl, "scrollHeight", { configurable: true, value: 5000 });
        Object.defineProperty(messagesEl, "clientHeight", { configurable: true, value: 400 });
        messagesEl.scrollTop = 2200;
        wrapper.vm.autoScrollOnNewMessage = false;
        const gen = wrapper.vm.scrollBottomGen;
        wrapper.vm._startOpenConversationScrollPin(gen, () => gen !== wrapper.vm.scrollBottomGen);
        expect(wrapper.vm.openConversationScrollObserver).toBeNull();
        expect(wrapper.vm.conversationOpenPinUntil).toBe(0);
    });

    it("cancelPendingScrollToBottom stales settle generation and disconnects open pin", async () => {
        const wrapper = mountViewer();
        await flushPromises();
        wrapper.find("#messages").element.scrollTop = 0;
        const genBefore = wrapper.vm.scrollBottomGen;
        wrapper.vm.conversationOpenPinUntil = Date.now() + 5000;
        wrapper.vm.openConversationScrollObserver = {
            disconnect: vi.fn(),
        };
        wrapper.vm.cancelPendingScrollToBottom();
        expect(wrapper.vm.scrollBottomGen).toBeGreaterThan(genBefore);
        expect(wrapper.vm.openConversationScrollObserver).toBeNull();
        expect(wrapper.vm.conversationOpenPinUntil).toBe(0);
    });
});
