import { mount, flushPromises } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import MessagesPage from "@/components/messages/MessagesPage.vue";
import { messagesPageStaticMethods } from "@/js/messages/messagesPageBridge.js";
import GlobalEmitter from "@/js/GlobalEmitter";
import NotificationUtils from "@/js/NotificationUtils";
import { stashConversationFirstPage, takeConversationPrefetch } from "@/js/conversationPrefetch.js";

vi.mock("@/js/GlobalEmitter", () => ({
    default: {
        on: vi.fn(),
        off: vi.fn(),
        emit: vi.fn(),
    },
}));

vi.mock("@/js/NotificationUtils", () => ({
    default: {
        clearMessageNotifications: vi.fn(),
        clearAllMessageNotifications: vi.fn(),
        showNewMessageNotification: vi.fn(),
        syncAndroidNotificationContext: vi.fn(),
    },
}));

describe("MessagesPage.vue", () => {
    let axiosMock;

    beforeEach(() => {
        vi.useRealTimers();
        localStorage.clear();
        axiosMock = {
            get: vi.fn(),
            post: vi.fn().mockResolvedValue({ data: {} }),
        };
        window.api = axiosMock;

        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config")
                return Promise.resolve({ data: { config: { lxmf_address_hash: "my-hash" } } });
            if (url === "/api/v1/lxmf/conversations") return Promise.resolve({ data: { conversations: [] } });
            if (url === "/api/v1/announces") return Promise.resolve({ data: { announces: [] } });
            return Promise.resolve({ data: {} });
        });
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
        vi.restoreAllMocks();
        delete window.api;
    });

    const mountMessagesPage = (props = { destinationHash: "" }) => {
        const wrapper = mount(MessagesPage, {
            props,
            global: {
                mocks: {
                    $t: (key) => key,
                    $route: { query: {} },
                    $router: { replace: vi.fn() },
                },
                stubs: {
                    MaterialDesignIcon: true,
                    LoadingSpinner: true,
                    MessagesSidebar: {
                        template: '<div class="sidebar-stub"></div>',
                        props: ["conversations", "selectedDestinationHash"],
                    },
                    ConversationViewer: {
                        template: '<div class="viewer-stub"></div>',
                        props: ["selectedPeer", "myLxmfAddressHash"],
                    },
                    Modal: true,
                },
            },
        });
        mountedWrappers.push(wrapper);
        return wrapper;
    };

    it("fetches config and conversations on mount", async () => {
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();

        expect(axiosMock.get).toHaveBeenCalledWith("/api/v1/config");
        expect(axiosMock.get).toHaveBeenCalledWith("/api/v1/lxmf/conversations", expect.any(Object));
    });

    it("skips periodic conversation poll while the document is hidden", async () => {
        vi.useFakeTimers();
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();
        axiosMock.get.mockClear();

        const previousVisibility = Object.getOwnPropertyDescriptor(document, "visibilityState");
        Object.defineProperty(document, "visibilityState", {
            configurable: true,
            get: () => "hidden",
        });

        await vi.advanceTimersByTimeAsync(15000);
        const hiddenCalls = axiosMock.get.mock.calls.filter((c) => c[0] === "/api/v1/lxmf/conversations");
        expect(hiddenCalls).toHaveLength(0);

        if (previousVisibility) {
            Object.defineProperty(document, "visibilityState", previousVisibility);
        } else {
            delete document.visibilityState;
        }
        vi.useRealTimers();
        wrapper.unmount();
    });

    it("keeps conversations usable when contact_image is omitted from list payload", async () => {
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config")
                return Promise.resolve({ data: { config: { lxmf_address_hash: "my-hash" } } });
            if (url === "/api/v1/lxmf/conversations") {
                return Promise.resolve({
                    data: {
                        conversations: [
                            {
                                destination_hash: "aabbccddeeff00112233445566778899",
                                display_name: "Peer",
                                contact_image: null,
                                has_contact_image: true,
                                is_unread: false,
                                failed_messages_count: 0,
                                has_attachments: false,
                                latest_message_preview: "hi",
                                latest_message_created_at: new Date().toISOString(),
                                is_contact: true,
                            },
                        ],
                    },
                });
            }
            if (url === "/api/v1/lxmf/conversation-pins") return Promise.resolve({ data: { peer_hashes: [] } });
            if (url === "/api/v1/lxmf/folders") return Promise.resolve({ data: [] });
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountMessagesPage();
        await flushPromises();
        expect(wrapper.vm.conversations.length).toBeGreaterThanOrEqual(1);
        expect(wrapper.vm.conversations[0].contact_image).toBeNull();
        expect(wrapper.vm.conversations[0].has_contact_image).toBe(true);
        wrapper.unmount();
    });

    it("does not fetch lxmf delivery announces until the announces tab is opened", async () => {
        mountMessagesPage();
        await flushPromises();

        const announceCalls = axiosMock.get.mock.calls.filter(
            (call) => call[0] === "/api/v1/announces" && call[1]?.params?.aspect === "lxmf.delivery"
        );
        expect(announceCalls).toHaveLength(0);
    });

    it("debounces conversation search and sends search param to conversations API", async () => {
        vi.useFakeTimers();
        axiosMock.isCancel = vi.fn(() => false);
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();
        axiosMock.get.mockClear();

        wrapper.vm.onConversationSearchChanged("findme");
        await vi.advanceTimersByTimeAsync(100);
        expect(axiosMock.get.mock.calls.filter((c) => c[0] === "/api/v1/lxmf/conversations")).toHaveLength(0);

        await vi.advanceTimersByTimeAsync(200);
        const convCalls = axiosMock.get.mock.calls.filter((c) => c[0] === "/api/v1/lxmf/conversations");
        expect(convCalls.length).toBeGreaterThanOrEqual(1);
        expect(convCalls[convCalls.length - 1][1].params.search).toBe("findme");
        vi.useRealTimers();
    });

    it("debounces peers search and sends search param to announces API", async () => {
        vi.useFakeTimers();
        axiosMock.isCancel = vi.fn(() => false);
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();
        axiosMock.get.mockClear();

        wrapper.vm.onPeersSearchChanged("peerq");
        await vi.advanceTimersByTimeAsync(400);
        expect(
            axiosMock.get.mock.calls.filter(
                (c) => c[0] === "/api/v1/announces" && c[1]?.params?.aspect === "lxmf.delivery"
            )
        ).toHaveLength(0);

        await vi.advanceTimersByTimeAsync(200);
        const ann = axiosMock.get.mock.calls.filter(
            (c) => c[0] === "/api/v1/announces" && c[1]?.params?.aspect === "lxmf.delivery"
        );
        expect(ann.length).toBeGreaterThanOrEqual(1);
        expect(ann[ann.length - 1][1].params.search).toBe("peerq");
        vi.useRealTimers();
    });

    it("tracks isSearchingAnnounces while the debounce and request are pending, clearing it once resolved", async () => {
        vi.useFakeTimers();
        axiosMock.isCancel = vi.fn(() => false);

        let resolveAnnounces;
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config")
                return Promise.resolve({ data: { config: { lxmf_address_hash: "my-hash" } } });
            if (url === "/api/v1/lxmf/conversations") return Promise.resolve({ data: { conversations: [] } });
            if (url === "/api/v1/announces") {
                return new Promise((resolve) => {
                    resolveAnnounces = resolve;
                });
            }
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.isSearchingAnnounces).toBe(false);

        wrapper.vm.onPeersSearchChanged("peerq");
        expect(wrapper.vm.isSearchingAnnounces).toBe(true);

        await vi.advanceTimersByTimeAsync(500);
        expect(wrapper.vm.isSearchingAnnounces).toBe(true);

        resolveAnnounces({ data: { announces: [], total_count: 0 } });
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.isSearchingAnnounces).toBe(false);

        vi.useRealTimers();
    });

    it("does not clear isSearchingAnnounces for a stale request superseded by a newer search", async () => {
        vi.useFakeTimers();
        axiosMock.isCancel = vi.fn((e) => e?.isCancelled === true);

        const pending = [];
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config")
                return Promise.resolve({ data: { config: { lxmf_address_hash: "my-hash" } } });
            if (url === "/api/v1/lxmf/conversations") return Promise.resolve({ data: { conversations: [] } });
            if (url === "/api/v1/announces") {
                return new Promise((resolve, reject) => {
                    pending.push({ resolve, reject });
                });
            }
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();

        wrapper.vm.onPeersSearchChanged("first");
        await vi.advanceTimersByTimeAsync(500);
        expect(pending.length).toBe(1);

        wrapper.vm.onPeersSearchChanged("second");
        await vi.advanceTimersByTimeAsync(500);
        expect(pending.length).toBe(2);
        pending[0].reject({ isCancelled: true });
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();

        expect(wrapper.vm.isSearchingAnnounces).toBe(true);

        pending[1].resolve({ data: { announces: [], total_count: 0 } });
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.isSearchingAnnounces).toBe(false);

        vi.useRealTimers();
    });

    it("continues past filtered pages using the database offset", async () => {
        const wrapper = mountMessagesPage();
        await flushPromises();
        wrapper.vm.pageSize = 2;
        const offsets = [];
        axiosMock.get.mockImplementation(async (url, { params } = {}) => {
            if (url !== "/api/v1/lxmf/conversations") return { data: {} };
            offsets.push(params.offset);
            const peers = { 0: [], 2: ["a"], 4: ["b"], 6: ["c"] }[params.offset];
            return {
                data: {
                    conversations: peers.map((destination_hash) => ({ destination_hash })),
                    next_offset: params.offset === 6 ? null : params.offset + 2,
                },
            };
        });
        await wrapper.vm.getConversations();
        expect(offsets).toEqual([0, 2, 4]);
        expect(wrapper.vm.hasMoreConversations).toBe(true);
        await wrapper.vm.getConversations(true);
        expect(offsets).toEqual([0, 2, 4, 6]);
        expect(wrapper.vm.conversations.map((c) => c.destination_hash)).toEqual(["a", "b", "c"]);
        expect(wrapper.vm.hasMoreConversations).toBe(false);
        wrapper.unmount();
    });

    it("discards late responses and merges overlapping conversation pages by peer", async () => {
        const wrapper = mountMessagesPage();
        await flushPromises();
        const pending = [];
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/lxmf/conversations") return new Promise((resolve) => pending.push(resolve));
            return Promise.resolve({ data: {} });
        });
        const stale = wrapper.vm.getConversations();
        const current = wrapper.vm.getConversations();
        pending[1]({ data: { conversations: [{ destination_hash: "current" }] } });
        await current;
        pending[0]({ data: { conversations: [{ destination_hash: "stale" }] } });
        await stale;
        expect(wrapper.vm.conversations.map((c) => c.destination_hash)).toEqual(["current"]);
        const more = wrapper.vm.getConversations(true);
        pending[2]({ data: { conversations: [{ destination_hash: "current" }, { destination_hash: "older" }] } });
        await more;
        expect(wrapper.vm.conversations.map((c) => c.destination_hash)).toEqual(["current", "older"]);
        wrapper.unmount();
    });

    it("does not prematurely clear isLoadingConversations when a superseded request aborts", async () => {
        vi.useFakeTimers();
        axiosMock.isCancel = vi.fn((e) => e?.isCancelled === true);

        const pending = [];
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config")
                return Promise.resolve({ data: { config: { lxmf_address_hash: "my-hash" } } });
            if (url === "/api/v1/lxmf/conversations") {
                return new Promise((resolve, reject) => {
                    pending.push({ resolve, reject });
                });
            }
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();
        expect(pending.length).toBe(1);

        // start a new request that aborts the previous one
        wrapper.vm.getConversations();
        expect(pending.length).toBe(2);

        // reject the first request with a cancelled error
        pending[0].reject({ isCancelled: true });
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();

        // isLoadingConversations should remain true because the second request is still in-flight
        expect(wrapper.vm.isLoadingConversations).toBe(true);

        // resolve the second request
        pending[1].resolve({ data: { conversations: [] } });
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();

        expect(wrapper.vm.isLoadingConversations).toBe(false);
        vi.useRealTimers();
    });

    it("does not prematurely clear isLoadingMoreAnnounces when a superseded announces request aborts", async () => {
        vi.useFakeTimers();
        axiosMock.isCancel = vi.fn((e) => e?.isCancelled === true);

        const pending = [];
        axiosMock.get.mockImplementation((url, config) => {
            if (url === "/api/v1/config")
                return Promise.resolve({ data: { config: { lxmf_address_hash: "my-hash" } } });
            if (url === "/api/v1/announces") {
                return new Promise((resolve, reject) => {
                    pending.push({ resolve, reject });
                });
            }
            if (url === "/api/v1/lxmf/conversations") return Promise.resolve({ data: { conversations: [] } });
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();

        wrapper.vm.isLoadingMoreAnnounces = true;
        wrapper.vm.getLxmfDeliveryAnnounces();
        expect(pending.length).toBe(1);

        wrapper.vm.getLxmfDeliveryAnnounces();
        expect(pending.length).toBe(2);

        pending[0].reject({ isCancelled: true });
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();

        expect(wrapper.vm.isLoadingMoreAnnounces).toBe(true);

        pending[1].resolve({ data: { announces: [] } });
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();

        expect(wrapper.vm.isLoadingMoreAnnounces).toBe(false);
        vi.useRealTimers();
    });

    it("keeps websocket announces that arrive while the initial fetch is in flight", async () => {
        const pending = [];
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config")
                return Promise.resolve({ data: { config: { lxmf_address_hash: "my-hash" } } });
            if (url === "/api/v1/announces") {
                return new Promise((resolve) => pending.push({ resolve }));
            }
            if (url === "/api/v1/lxmf/conversations") return Promise.resolve({ data: { conversations: [] } });
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();

        wrapper.vm.getLxmfDeliveryAnnounces();
        expect(pending.length).toBe(1);

        // A live announce arrives over the websocket mid-fetch.
        wrapper.vm.updatePeerFromAnnounce({
            destination_hash: "live-peer",
            display_name: "Live Peer",
            aspect: "lxmf.delivery",
            updated_at: new Date().toISOString(),
        });
        expect(wrapper.vm.peers["live-peer"]).toEqual(
            expect.objectContaining({
                destination_hash: "live-peer",
                display_name: "Live Peer",
                aspect: "lxmf.delivery",
            })
        );

        pending[0].resolve({ data: { announces: [], total_count: 1 } });
        await flushPromises();

        // The wipe must happen before the await, so the live peer survives.
        expect(wrapper.vm.peers["live-peer"].display_name).toBe("Live Peer");
    });

    it("resets announcesLoaded when the initial fetch fails so tab activation retries", async () => {
        let announceCalls = 0;
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config")
                return Promise.resolve({ data: { config: { lxmf_address_hash: "my-hash" } } });
            if (url === "/api/v1/announces") {
                announceCalls++;
                if (announceCalls === 1) return Promise.reject(new Error("backend cold start"));
                return Promise.resolve({ data: { announces: [], total_count: 0 } });
            }
            if (url === "/api/v1/lxmf/conversations") return Promise.resolve({ data: { conversations: [] } });
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();

        wrapper.vm.onAnnouncesTabActivated();
        await flushPromises();
        expect(announceCalls).toBe(1);
        expect(wrapper.vm.announcesLoaded).toBe(false);

        // Reactivating the tab must retry instead of treating the tab as loaded.
        wrapper.vm.onAnnouncesTabActivated();
        await flushPromises();
        expect(announceCalls).toBe(2);
        expect(wrapper.vm.announcesLoaded).toBe(true);
    });

    it("opens ingest paper message modal", async () => {
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();

        // Find button to ingest paper message
        const buttons = wrapper.findAll("button");
        const ingestButton = buttons.find((b) => b.html().includes('icon-name="note-plus"'));
        if (ingestButton) {
            await ingestButton.trigger("click");
            expect(wrapper.vm.isShowingIngestPaperMessageModal).toBe(true);
        }
    });

    it("composes new message when destinationHash prop is provided", async () => {
        const destHash = "0123456789abcdef0123456789abcdef";
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/announces")
                return Promise.resolve({
                    data: { announces: [{ destination_hash: destHash, display_name: "Test Peer" }] },
                });
            if (url === "/api/v1/lxmf/conversations") return Promise.resolve({ data: { conversations: [] } });
            if (url === "/api/v1/config")
                return Promise.resolve({ data: { config: { lxmf_address_hash: "my-hash" } } });
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountMessagesPage({ destinationHash: destHash });
        await flushPromises();

        expect(wrapper.vm.selectedPeer.destination_hash).toBe(destHash);
    });

    it("routes to compose when ingest result is lxma contact", async () => {
        const wrapper = mountMessagesPage();
        const composeSpy = vi.spyOn(messagesPageStaticMethods, "onComposeNewMessage").mockResolvedValue(undefined);

        await wrapper.vm.onWebsocketMessage({
            data: JSON.stringify({
                type: "lxm.ingest_uri.result",
                status: "success",
                ingest_type: "lxma_contact",
                destination_hash: "f".repeat(32),
            }),
        });

        expect(composeSpy).toHaveBeenCalledWith("f".repeat(32));
    });

    it("updates existing conversation in-place without API call on lxmf_message_created", async () => {
        const destHash = "a".repeat(32);
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();

        wrapper.vm.conversations = [
            {
                destination_hash: destHash,
                display_name: "Test Peer",
                latest_message_preview: "old msg",
                updated_at: "2025-01-01T00:00:00Z",
            },
        ];

        axiosMock.get.mockClear();

        await wrapper.vm.onWebsocketMessage({
            data: JSON.stringify({
                type: "lxmf_message_created",
                lxmf_message: {
                    hash: "abc",
                    source_hash: "my-hash",
                    destination_hash: destHash,
                    is_incoming: false,
                    content: "new msg",
                    title: "",
                    timestamp: 1700000000,
                },
            }),
        });

        expect(wrapper.vm.conversations[0].latest_message_preview).toBe("new msg");
        const convCalls = axiosMock.get.mock.calls.filter((c) => c[0] === "/api/v1/lxmf/conversations");
        expect(convCalls).toHaveLength(0);
    });

    it("sets sidebar preview i18n key for outbound telemetry location on lxmf_message_created", async () => {
        const destHash = "a".repeat(32);
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();

        wrapper.vm.conversations = [
            {
                destination_hash: destHash,
                display_name: "Test Peer",
                latest_message_preview: "old",
                updated_at: "2025-01-01T00:00:00Z",
            },
        ];

        axiosMock.get.mockClear();

        await wrapper.vm.onWebsocketMessage({
            data: JSON.stringify({
                type: "lxmf_message_created",
                lxmf_message: {
                    hash: "loc1",
                    source_hash: "my-hash",
                    destination_hash: destHash,
                    is_incoming: false,
                    content: "",
                    title: "",
                    timestamp: 1700000000,
                    fields: { telemetry: { location: { latitude: 1, longitude: 2 } } },
                },
            }),
        });

        expect(wrapper.vm.conversations[0].latest_message_preview).toBe("messages.conversation_location_share_you");
        const convCalls = axiosMock.get.mock.calls.filter((c) => c[0] === "/api/v1/lxmf/conversations");
        expect(convCalls).toHaveLength(0);
    });

    it("resolves display name for new conversation only", async () => {
        const destHash = "d".repeat(32);
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();

        wrapper.vm.conversations = [];
        wrapper.vm.selectedPeer = { destination_hash: destHash, display_name: "Anonymous Peer" };

        axiosMock.get.mockClear();
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/lxmf/conversations")
                return Promise.resolve({
                    data: {
                        conversations: [
                            {
                                destination_hash: destHash,
                                display_name: "Resolved Name",
                                custom_display_name: null,
                            },
                        ],
                    },
                });
            return Promise.resolve({ data: {} });
        });

        await wrapper.vm.onWebsocketMessage({
            data: JSON.stringify({
                type: "lxmf_message_created",
                lxmf_message: {
                    hash: "new1",
                    source_hash: "my-hash",
                    destination_hash: destHash,
                    is_incoming: false,
                    content: "hello",
                    title: "",
                    timestamp: 1700000000,
                },
            }),
        });

        await wrapper.vm.$nextTick();
        expect(wrapper.vm.conversations[0].display_name).toBe("Resolved Name");
        expect(wrapper.vm.selectedPeer.display_name).toBe("Resolved Name");

        const convCalls = axiosMock.get.mock.calls.filter((c) => c[0] === "/api/v1/lxmf/conversations");
        expect(convCalls).toHaveLength(1);
        expect(convCalls[0][1].params.search).toBe(destHash);
        expect(convCalls[0][1].params.limit).toBe(1);
    });

    it("updates failed_messages_count on state transition to failed", async () => {
        const destHash = "e".repeat(32);
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();

        wrapper.vm.conversations = [{ destination_hash: destHash, failed_messages_count: 0 }];

        await wrapper.vm.onWebsocketMessage({
            data: JSON.stringify({
                type: "lxmf_message_state_updated",
                lxmf_message: {
                    hash: "f1",
                    source_hash: "my-hash",
                    destination_hash: destHash,
                    is_incoming: false,
                    state: "failed",
                },
            }),
        });

        expect(wrapper.vm.conversations[0].failed_messages_count).toBe(1);
    });

    it("does not trigger API call on state updates", async () => {
        const destHash = "f".repeat(32);
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();

        wrapper.vm.conversations = [{ destination_hash: destHash, failed_messages_count: 0 }];

        axiosMock.get.mockClear();

        for (const state of ["outbound", "sending", "sent", "delivered"]) {
            await wrapper.vm.onWebsocketMessage({
                data: JSON.stringify({
                    type: "lxmf_message_state_updated",
                    lxmf_message: {
                        hash: "s1",
                        source_hash: "my-hash",
                        destination_hash: destHash,
                        is_incoming: false,
                        state,
                    },
                }),
            });
        }

        const convCalls = axiosMock.get.mock.calls.filter((c) => c[0] === "/api/v1/lxmf/conversations");
        expect(convCalls).toHaveLength(0);
    });

    it("mutates existing conversation object without replacing array entry", async () => {
        const destHash = "a".repeat(32);
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();

        wrapper.vm.conversations = [
            {
                destination_hash: destHash,
                display_name: "Peer",
                latest_message_preview: "old",
                updated_at: "2025-01-01T00:00:00Z",
            },
        ];

        const lengthBefore = wrapper.vm.conversations.length;

        await wrapper.vm.onWebsocketMessage({
            data: JSON.stringify({
                type: "lxmf_message_created",
                lxmf_message: {
                    hash: "abc",
                    source_hash: "my-hash",
                    destination_hash: destHash,
                    is_incoming: false,
                    content: "new",
                    title: "",
                    timestamp: 1700000000,
                },
            }),
        });

        expect(wrapper.vm.conversations.length).toBe(lengthBefore);
        expect(wrapper.vm.conversations[0].latest_message_preview).toBe("new");
        expect(wrapper.vm.conversations[0].display_name).toBe("Peer");
    });

    it("does not reload the conversation when the route hash matches the selected peer", async () => {
        const destHash = "b".repeat(32);
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();

        // simulate a conversation already opened in the focused pane (as onPeerClick does)
        wrapper.vm.selectedPeer = { destination_hash: destHash, display_name: "Peer", is_unread: true };
        wrapper.vm.conversations = [{ destination_hash: destHash, display_name: "Peer", is_unread: true }];
        await wrapper.vm.$nextTick();

        const composeSpy = vi.spyOn(messagesPageStaticMethods, "onComposeNewMessage");
        const dismissSpy = vi.spyOn(messagesPageStaticMethods, "dismissUnreadForOpenDestination");

        // simulate router.replace propagating the same hash back into the prop
        await wrapper.setProps({ destinationHash: destHash });
        await wrapper.vm.$nextTick();

        expect(composeSpy).not.toHaveBeenCalled();
        expect(dismissSpy).toHaveBeenCalledWith(destHash);
    });

    it("force-dismisses unread for a restored pane when remounting /messages with no route hash", async () => {
        const destHash = "d".repeat(32);
        localStorage.setItem(
            "meshchatx.messages.panes",
            JSON.stringify({
                panes: [{ destination_hash: destHash, display_name: "Restored Peer" }],
                sizes: [1],
                focusedIndex: 0,
            })
        );

        const dismissSpy = vi.spyOn(messagesPageStaticMethods, "dismissUnreadForVisiblePanes");
        const wrapper = mountMessagesPage({ destinationHash: "" });
        await flushPromises();

        expect(wrapper.vm.selectedPeer?.destination_hash).toBe(destHash);
        expect(dismissSpy).toHaveBeenCalledWith({ force: true });
        expect(wrapper.vm.$router.replace).toHaveBeenCalledWith(
            expect.objectContaining({
                name: "messages",
                params: { destinationHash: destHash },
            })
        );
        dismissSpy.mockRestore();
        wrapper.unmount();
    });

    it("dismissUnreadForVisiblePanes marks open unread conversations after list refresh", async () => {
        const destHash = "e".repeat(32);
        const conversation = { destination_hash: destHash, display_name: "Peer", is_unread: true };
        const wrapper = mountMessagesPage();
        await flushPromises();

        wrapper.vm.selectedPeer = { destination_hash: destHash, display_name: "Peer" };
        wrapper.vm.conversations = [conversation];
        wrapper.vm.paneViewers = {};
        axiosMock.post.mockClear();
        GlobalEmitter.emit.mockClear();
        NotificationUtils.clearMessageNotifications.mockClear();

        wrapper.vm.dismissUnreadForVisiblePanes();
        await flushPromises();

        expect(axiosMock.post).toHaveBeenCalledWith(`/api/v1/lxmf/conversations/${destHash}/mark-as-read`);
        expect(conversation.is_unread).toBe(false);
        expect(GlobalEmitter.emit).toHaveBeenCalledWith("notifications-changed");
        expect(NotificationUtils.clearMessageNotifications).toHaveBeenCalledWith(destHash);
        wrapper.unmount();
    });

    it("dismissUnreadForVisiblePanes skips already-read open panes unless force is set", async () => {
        const destHash = "f".repeat(32);
        const conversation = { destination_hash: destHash, display_name: "Peer", is_unread: false };
        const wrapper = mountMessagesPage();
        await flushPromises();

        wrapper.vm.selectedPeer = { destination_hash: destHash, display_name: "Peer" };
        wrapper.vm.conversations = [conversation];
        axiosMock.post.mockClear();

        wrapper.vm.dismissUnreadForVisiblePanes();
        await flushPromises();
        expect(axiosMock.post).not.toHaveBeenCalled();

        wrapper.vm.dismissUnreadForVisiblePanes({ force: true });
        await flushPromises();
        expect(axiosMock.post).toHaveBeenCalledWith(`/api/v1/lxmf/conversations/${destHash}/mark-as-read`);
        wrapper.unmount();
    });

    it("getConversations dismisses unread for open panes after the list updates", async () => {
        const destHash = "a1".repeat(16);
        const conversation = {
            destination_hash: destHash,
            display_name: "Peer",
            is_unread: true,
            failed_messages_count: 0,
            latest_message_created_at: "2026-01-01T00:00:00Z",
            latest_message_preview: "hello",
            updated_at: "2026-01-01T00:00:00Z",
        };
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config")
                return Promise.resolve({ data: { config: { lxmf_address_hash: "my-hash" } } });
            if (url === "/api/v1/lxmf/conversations") {
                return Promise.resolve({ data: { conversations: [conversation] } });
            }
            if (url === "/api/v1/announces") return Promise.resolve({ data: { announces: [] } });
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountMessagesPage();
        wrapper.vm.selectedPeer = { destination_hash: destHash, display_name: "Peer" };
        const dismissSpy = vi.spyOn(messagesPageStaticMethods, "dismissUnreadForVisiblePanes");
        await wrapper.vm.getConversations();
        await flushPromises();

        expect(dismissSpy).toHaveBeenCalledWith();
        expect(wrapper.vm.conversations.some((c) => c.destination_hash === destHash && c.is_unread === false)).toBe(
            true
        );
        wrapper.unmount();
    });

    it("composes the conversation when the route hash differs from the selected peer", async () => {
        const selectedHash = "a".repeat(32);
        const newHash = "b".repeat(32);
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();

        wrapper.vm.selectedPeer = { destination_hash: selectedHash, display_name: "Peer" };
        await wrapper.vm.$nextTick();

        const composeSpy = vi.spyOn(messagesPageStaticMethods, "onComposeNewMessage").mockResolvedValue(undefined);

        await wrapper.setProps({ destinationHash: newHash });
        await wrapper.vm.$nextTick();

        expect(composeSpy).toHaveBeenCalledWith(newHash);
    });

    it("uses conversation display name instead of Unknown Peer when composing", async () => {
        const destHash = "c".repeat(32);
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config")
                return Promise.resolve({ data: { config: { lxmf_address_hash: "my-hash" } } });
            if (url === "/api/v1/lxmf/conversations")
                return Promise.resolve({
                    data: {
                        conversations: [
                            {
                                destination_hash: destHash,
                                display_name: "Existing Peer",
                                custom_display_name: null,
                            },
                        ],
                    },
                });
            if (url === "/api/v1/announces") return Promise.resolve({ data: { announces: [] } });
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountMessagesPage();
        wrapper.vm.conversations = [
            { destination_hash: destHash, display_name: "Existing Peer", custom_display_name: null },
        ];
        await wrapper.vm.$nextTick();

        await wrapper.vm.onComposeNewMessage(destHash);
        expect(wrapper.vm.selectedPeer.display_name).toBe("Existing Peer");
    });

    it("onBulkMarkAsRead emits notifications-changed after server confirms", async () => {
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();
        axiosMock.post.mockResolvedValue({ data: {} });
        axiosMock.get.mockResolvedValue({ data: { conversations: [] } });
        GlobalEmitter.emit.mockClear();
        NotificationUtils.clearMessageNotifications.mockClear();

        await wrapper.vm.onBulkMarkAsRead(["peer-a", "peer-b"]);
        await wrapper.vm.$nextTick();

        expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/lxmf/conversations/bulk-mark-as-read", {
            destination_hashes: ["peer-a", "peer-b"],
        });
        expect(GlobalEmitter.emit).toHaveBeenCalledWith("notifications-changed");
        expect(NotificationUtils.clearMessageNotifications).toHaveBeenCalledWith("peer-a");
        expect(NotificationUtils.clearMessageNotifications).toHaveBeenCalledWith("peer-b");
    });

    it("onMarkAllAsRead posts mark_all and refreshes conversations", async () => {
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();
        axiosMock.post.mockResolvedValue({ data: {} });
        axiosMock.get.mockResolvedValue({ data: { conversations: [] } });
        GlobalEmitter.emit.mockClear();
        NotificationUtils.clearAllMessageNotifications.mockClear();
        const getConversations = vi.spyOn(messagesPageStaticMethods, "getConversations").mockResolvedValue(undefined);

        await wrapper.vm.onMarkAllAsRead();
        await wrapper.vm.$nextTick();

        expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/lxmf/conversations/bulk-mark-as-read", {
            mark_all: true,
        });
        expect(GlobalEmitter.emit).toHaveBeenCalledWith("notifications-changed");
        expect(getConversations).toHaveBeenCalledWith();
        expect(NotificationUtils.clearAllMessageNotifications).toHaveBeenCalledWith();
    });

    it("onBulkMarkAsRead does not notify bell when server rejects", async () => {
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();
        axiosMock.post.mockRejectedValue(new Error("fail"));
        GlobalEmitter.emit.mockClear();
        NotificationUtils.clearMessageNotifications.mockClear();

        await wrapper.vm.onBulkMarkAsRead(["peer-a"]);
        await wrapper.vm.$nextTick();

        expect(GlobalEmitter.emit).not.toHaveBeenCalledWith("notifications-changed");
        expect(NotificationUtils.clearMessageNotifications).not.toHaveBeenCalled();
    });

    it("drops the stashed first page when an outbound message is created", async () => {
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();
        const peerHash = "ab".repeat(16);
        stashConversationFirstPage(peerHash, { lxmf_messages: [{ hash: "old" }] });

        wrapper.vm.onLxmfMessageCreatedEvent({
            lxmf_message: {
                source_hash: "my-hash",
                destination_hash: peerHash,
                is_incoming: false,
                content: "hello",
                timestamp: 1700000000,
            },
        });

        expect(takeConversationPrefetch(peerHash)).toBeNull();
    });

    it("drops the stashed first page when an inbound message is delivered", async () => {
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();
        const peerHash = "cd".repeat(16);
        stashConversationFirstPage(peerHash, { lxmf_messages: [{ hash: "old" }] });

        wrapper.vm.onLxmfDeliveryEvent({
            lxmf_message: {
                source_hash: peerHash,
                destination_hash: "my-hash",
                is_incoming: true,
                content: "hi",
            },
        });

        expect(takeConversationPrefetch(peerHash)).toBeNull();
    });

    it("ignores announce events without a usable announce payload", async () => {
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();
        const updateSpy = vi.spyOn(wrapper.vm, "updatePeerFromAnnounce");

        expect(() => wrapper.vm.onAnnounceEvent({})).not.toThrow();
        expect(() => wrapper.vm.onAnnounceEvent({ announce: null })).not.toThrow();
        expect(() => wrapper.vm.onAnnounceEvent({ announce: "malformed" })).not.toThrow();
        expect(updateSpy).not.toHaveBeenCalled();
    });
});

describe("MessagesPage announces silent refresh", () => {
    let axiosMock;

    const peerA = {
        destination_hash: "aa".repeat(16),
        display_name: "PeerA",
        updated_at: "2024-01-01T10:00:00Z",
        aspect: "lxmf.delivery",
    };
    const peerB = {
        destination_hash: "bb".repeat(16),
        display_name: "PeerB",
        updated_at: "2024-01-02T10:00:00Z",
        aspect: "lxmf.delivery",
    };
    const peerC = {
        destination_hash: "cc".repeat(16),
        display_name: "PeerC",
        updated_at: "2024-01-03T10:00:00Z",
        aspect: "lxmf.delivery",
    };

    beforeEach(() => {
        vi.useRealTimers();
        localStorage.clear();
        axiosMock = {
            get: vi.fn(),
            post: vi.fn().mockResolvedValue({ data: {} }),
            isCancel: vi.fn(() => false),
        };
        window.api = axiosMock;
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
        vi.restoreAllMocks();
        delete window.api;
    });

    const mountMessagesPage = (props = { destinationHash: "" }) => {
        const wrapper = mount(MessagesPage, {
            props,
            global: {
                mocks: {
                    $t: (key) => key,
                    $route: { query: {} },
                    $router: { replace: vi.fn() },
                },
                stubs: {
                    MaterialDesignIcon: true,
                    LoadingSpinner: true,
                    MessagesSidebar: {
                        template: '<div class="sidebar-stub"></div>',
                        props: ["conversations", "selectedDestinationHash"],
                    },
                    ConversationViewer: {
                        template: '<div class="viewer-stub"></div>',
                        props: ["selectedPeer", "myLxmfAddressHash"],
                    },
                    Modal: true,
                },
            },
        });
        mountedWrappers.push(wrapper);
        return wrapper;
    };

    const mockAnnouncesPages = (pages) => {
        let announceCalls = 0;
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config")
                return Promise.resolve({ data: { config: { lxmf_address_hash: "my-hash" } } });
            if (url === "/api/v1/lxmf/conversations") return Promise.resolve({ data: { conversations: [] } });
            if (url === "/api/v1/announces") {
                const page = pages[Math.min(announceCalls, pages.length - 1)];
                announceCalls += 1;
                return Promise.resolve({ data: { announces: page, total_count: page.length } });
            }
            return Promise.resolve({ data: {} });
        });
        return () => announceCalls;
    };

    const announceApiCalls = () =>
        axiosMock.get.mock.calls.filter(
            (call) => call[0] === "/api/v1/announces" && call[1]?.params?.aspect === "lxmf.delivery"
        );

    const fireWebsocketReconnected = () => {
        const handlers = GlobalEmitter.on.mock.calls.filter((c) => c[0] === "websocket-reconnected").map((c) => c[1]);
        expect(handlers.length).toBeGreaterThan(0);
        for (const handler of handlers) {
            handler();
        }
    };

    it("refreshes announces on WEBSOCKET_RECONNECTED without wiping existing peers", async () => {
        mockAnnouncesPages([[peerA], [peerA, peerB]]);
        const wrapper = mountMessagesPage();
        await flushPromises();

        wrapper.vm.onAnnouncesTabActivated();
        await flushPromises();
        expect(announceApiCalls()).toHaveLength(1);
        expect(wrapper.vm.peers[peerA.destination_hash]).toMatchObject(peerA);

        // a peer pushed over the websocket that the server page does not know yet
        wrapper.vm.updatePeerFromAnnounce(peerC);

        fireWebsocketReconnected();
        await flushPromises();

        expect(announceApiCalls().length).toBeGreaterThanOrEqual(2);
        expect(wrapper.vm.peers[peerB.destination_hash]).toMatchObject(peerB);
        // peerC was never in a server page: a wipe would have dropped it
        expect(wrapper.vm.peers[peerC.destination_hash]).toMatchObject(peerC);
        expect(wrapper.vm.peers[peerA.destination_hash]).toMatchObject(peerA);
        expect(wrapper.vm.totalPeersCount).toBe(2);
        wrapper.unmount();
    });

    it("refreshes announces when the document becomes visible again", async () => {
        mockAnnouncesPages([[peerA], [peerA, peerB]]);
        const previousVisibility = Object.getOwnPropertyDescriptor(document, "visibilityState");
        let visibility = "visible";
        Object.defineProperty(document, "visibilityState", {
            configurable: true,
            get: () => visibility,
        });

        const wrapper = mountMessagesPage();
        await flushPromises();
        wrapper.vm.onAnnouncesTabActivated();
        await flushPromises();
        expect(announceApiCalls()).toHaveLength(1);

        visibility = "hidden";
        document.dispatchEvent(new Event("visibilitychange"));
        await flushPromises();
        expect(announceApiCalls()).toHaveLength(1);

        visibility = "visible";
        document.dispatchEvent(new Event("visibilitychange"));
        await flushPromises();

        expect(announceApiCalls().length).toBeGreaterThanOrEqual(2);
        expect(wrapper.vm.peers[peerB.destination_hash]).toMatchObject(peerB);

        const afterResume = announceApiCalls().length;
        for (let i = 0; i < 25; i++) {
            document.dispatchEvent(new Event("visibilitychange"));
        }
        await flushPromises();
        expect(announceApiCalls()).toHaveLength(afterResume);

        if (previousVisibility) {
            Object.defineProperty(document, "visibilityState", previousVisibility);
        }
        wrapper.unmount();
    });

    it("does not refresh announces before the announces tab was ever loaded", async () => {
        mockAnnouncesPages([[peerA]]);
        const wrapper = mountMessagesPage();
        await flushPromises();

        fireWebsocketReconnected();
        await flushPromises();

        expect(announceApiCalls()).toHaveLength(0);
        wrapper.unmount();
    });

    it("does not silently refresh while a search request is in flight", async () => {
        vi.useFakeTimers();
        const pending = [];
        let firstPageServed = false;
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config")
                return Promise.resolve({ data: { config: { lxmf_address_hash: "my-hash" } } });
            if (url === "/api/v1/lxmf/conversations") return Promise.resolve({ data: { conversations: [] } });
            if (url === "/api/v1/announces") {
                if (!firstPageServed) {
                    firstPageServed = true;
                    return Promise.resolve({ data: { announces: [peerA], total_count: 1 } });
                }
                return new Promise((resolve, reject) => {
                    pending.push({ resolve, reject });
                });
            }
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountMessagesPage();
        await flushPromises();
        wrapper.vm.onAnnouncesTabActivated();
        await vi.advanceTimersByTimeAsync(0);
        expect(announceApiCalls()).toHaveLength(1);

        // start a search; its request stays in flight
        wrapper.vm.onPeersSearchChanged("peerq");
        await vi.advanceTimersByTimeAsync(500);
        expect(announceApiCalls()).toHaveLength(2);
        expect(wrapper.vm.isSearchingAnnounces).toBe(true);

        fireWebsocketReconnected();
        await vi.advanceTimersByTimeAsync(100);

        // no extra announces fetch while the search is pending
        expect(announceApiCalls()).toHaveLength(2);

        pending[0]?.resolve({ data: { announces: [peerA], total_count: 1 } });
        await vi.advanceTimersByTimeAsync(0);
        vi.useRealTimers();
        wrapper.unmount();
    });

    it("merges refreshed announces through updatePeerFromAnnounce without a stale sort key", async () => {
        mockAnnouncesPages([[peerA], [{ ...peerA, updated_at: "2024-02-01T10:00:00Z" }]]);
        const wrapper = mountMessagesPage();
        await flushPromises();
        wrapper.vm.onAnnouncesTabActivated();
        await flushPromises();

        const merged = { ...wrapper.vm.peers[peerA.destination_hash], _updated_at_ts: 12345 };
        wrapper.vm.peers[peerA.destination_hash] = merged;

        fireWebsocketReconnected();
        await flushPromises();

        const peer = wrapper.vm.peers[peerA.destination_hash];
        expect(peer.updated_at).toBe("2024-02-01T10:00:00Z");
        expect("_updated_at_ts" in peer).toBe(false);
        wrapper.unmount();
    });

    it("keeps the mobile compose FAB below the nav drawer backdrop", async () => {
        const wrapper = mountMessagesPage();
        await wrapper.vm.$nextTick();
        const fab = wrapper.find("button.fixed.z-40");
        expect(fab.exists()).toBe(true);
        expect(wrapper.find("button.fixed.z-65").exists()).toBe(false);
    });

    it("closes mobile compose and emits open-lxmf-qr from the Show my QR button", async () => {
        const wrapper = mountMessagesPage();
        wrapper.vm.isMobileComposeModalOpen = true;
        wrapper.vm.showMyQrFromMobileCompose();
        expect(wrapper.vm.isMobileComposeModalOpen).toBe(false);
        expect(GlobalEmitter.emit).toHaveBeenCalledWith("open-lxmf-qr");
    });
});
