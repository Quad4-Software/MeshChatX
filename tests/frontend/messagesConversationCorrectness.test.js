// SPDX-License-Identifier: 0BSD

import { mount, flushPromises } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ConversationViewer from "@/components/messages/ConversationViewer.vue";
import MessagesPage from "@/components/messages/MessagesPage.vue";
import WebSocketConnection from "@/js/WebSocketConnection";
import GlobalEmitter from "@/js/GlobalEmitter";
import { useConfigStore } from "@/js/stores/configStore";
import { useUnreadStore } from "@/js/stores/unreadStore";
import { MESSAGES_PEERS_MAP_CAP } from "@/js/messages/useMessageListData.js";
import * as TranslationService from "@/js/TranslationService.js";

vi.mock("@/js/DialogUtils", () => ({
    default: {
        confirm: vi.fn(() => Promise.resolve(true)),
        alert: vi.fn(),
        prompt: vi.fn(() => Promise.resolve(null)),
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

vi.mock("@/js/GlobalEmitter", () => ({
    default: {
        on: vi.fn(),
        off: vi.fn(),
        emit: vi.fn(),
    },
}));

vi.mock("@/js/TranslationService.js", () => ({
    listPacks: vi.fn().mockResolvedValue([]),
    translate: vi.fn(),
    refreshPacks: vi.fn().mockResolvedValue(undefined),
}));

const PEER = "a".repeat(32);
const MY = "b".repeat(32);

function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

function mountViewer(props = {}) {
    return mount(ConversationViewer, {
        props: {
            selectedPeer: { destination_hash: PEER, display_name: "Peer" },
            myLxmfAddressHash: MY,
            conversations: [],
            config: { identity_hash: "identity-a" },
            ...props,
        },
        global: {
            directives: { "click-outside": { mounted: () => {}, unmounted: () => {} } },
            mocks: {
                $t: (key) => key,
                $route: { meta: {} },
                $router: { push: vi.fn() },
            },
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
}

function mountMessagesPage() {
    return mount(MessagesPage, {
        props: { destinationHash: "" },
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
}

describe("messages conversation correctness regressions", () => {
    let axiosMock;

    beforeEach(() => {
        useConfigStore().config.theme = "light";
        useUnreadStore().unreadConversationsCount = 0;
        WebSocketConnection.connect();
        axiosMock = {
            get: vi.fn().mockImplementation((url) => {
                if (url === "/api/v1/config") {
                    return Promise.resolve({
                        data: { config: { lxmf_address_hash: MY, identity_hash: "identity-a" } },
                    });
                }
                if (url === "/api/v1/lxmf/conversations") return Promise.resolve({ data: { conversations: [] } });
                if (url === "/api/v1/announces") return Promise.resolve({ data: { announces: [], total_count: 0 } });
                if (url === "/api/v1/lxmf/folders") return Promise.resolve({ data: [] });
                if (url === "/api/v1/lxmf/conversation-pins") return Promise.resolve({ data: { peer_hashes: [] } });
                if (String(url).includes("/path")) return Promise.resolve({ data: { path: [] } });
                if (String(url).includes("/stamp-info")) return Promise.resolve({ data: { stamp_info: {} } });
                if (String(url).includes("/signal-metrics")) return Promise.resolve({ data: { signal_metrics: {} } });
                if (String(url).includes("/lxmf-messages/conversation/")) {
                    return Promise.resolve({ data: { lxmf_messages: [] } });
                }
                return Promise.resolve({ data: {} });
            }),
            post: vi.fn().mockResolvedValue({ data: { lxmf_message: { hash: "sent-hash" } } }),
            patch: vi.fn().mockResolvedValue({ data: {} }),
            delete: vi.fn().mockResolvedValue({ data: {} }),
        };
        window.api = axiosMock;
        vi.stubGlobal("localStorage", {
            getItem: vi.fn(),
            setItem: vi.fn(),
            removeItem: vi.fn(),
        });
        window.URL.createObjectURL = vi.fn(() => "blob:created");
        window.URL.revokeObjectURL = vi.fn();
        vi.stubGlobal("Codec2Lib", {
            runDecode: vi.fn(async () => new Uint8Array(8)),
            rawToWav: vi.fn(async () => new Uint8Array(16)),
        });
    });

    afterEach(() => {
        delete window.api;
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        WebSocketConnection.destroy();
        vi.useRealTimers();
    });

    it("does not POST /lxmf-messages/send when the job is dropped during warmPathIfNeeded", async () => {
        const pathWait = deferred();
        axiosMock.post.mockImplementation((url) => {
            if (String(url).includes("/request-path")) {
                return pathWait.promise;
            }
            return Promise.resolve({ data: { lxmf_message: { hash: "sent-hash" } } });
        });
        const wrapper = mountViewer();
        await flushPromises();
        wrapper.vm.peerPathSnapshot = null;

        const job = {
            destinationHash: PEER,
            deliveryMethod: "direct",
            text: "hello",
            fields: {},
            images: [],
            imagePreviewUrls: [],
            replyToHash: null,
            replyQuotedContent: null,
            myLxmfAddressHash: MY,
            canOptimisticPending: true,
            cancelKey: "k",
            cancelled: false,
            dropped: false,
            messageHash: null,
            pendingHash: null,
        };
        const pending = wrapper.vm._executeOutboundSendJob(job);
        await flushPromises();
        job.dropped = true;
        pathWait.resolve({ data: {} });
        await pending;
        await flushPromises();

        const sendPosts = axiosMock.post.mock.calls.filter((call) => String(call[0]).includes("/lxmf-messages/send"));
        expect(sendPosts).toHaveLength(0);
        wrapper.unmount();
    });

    it("clears and aborts announces peers on identity switch and bounds the map", async () => {
        const wrapper = mountMessagesPage();
        await flushPromises();
        wrapper.vm.onAnnouncesTabActivated();
        await flushPromises();
        wrapper.vm.updatePeerFromAnnounce({
            destination_hash: "old-peer",
            display_name: "Old",
            aspect: "lxmf.delivery",
            updated_at: "2020-01-01T00:00:00.000Z",
        });
        expect(wrapper.vm.peers["old-peer"]).toBeTruthy();

        wrapper.vm.onIdentitySwitched();
        expect(wrapper.vm.peers).toEqual({});

        for (let i = 0; i < MESSAGES_PEERS_MAP_CAP + 5; i++) {
            const hash = i.toString(16).padStart(32, "0");
            wrapper.vm.updatePeerFromAnnounce({
                destination_hash: hash,
                display_name: `P${i}`,
                aspect: "lxmf.delivery",
                updated_at: new Date(1_700_000_000_000 + i * 1000).toISOString(),
            });
        }
        expect(Object.keys(wrapper.vm.peers).length).toBe(MESSAGES_PEERS_MAP_CAP);
        expect(wrapper.vm.peers["0".repeat(32)]).toBeUndefined();
        wrapper.unmount();
    });

    it("does not apply mark-as-read or reaction mutations after identity switch", async () => {
        const markWait = deferred();
        const reactionWait = deferred();
        axiosMock.post.mockImplementation((url) => {
            if (String(url).includes("/mark-as-read")) {
                return markWait.promise;
            }
            if (String(url).includes("/lxmf-messages/reactions")) {
                return reactionWait.promise;
            }
            return Promise.resolve({ data: {} });
        });

        const conversation = { destination_hash: PEER, is_unread: true };
        const wrapper = mountViewer({ conversations: [conversation] });
        await flushPromises();
        useUnreadStore().unreadConversationsCount = 4;

        const markPending = wrapper.vm.markConversationAsRead(conversation);
        wrapper.vm.onIdentitySwitched({ identity_hash: "identity-b" });
        useUnreadStore().unreadConversationsCount = 2;
        markWait.resolve({ data: {} });
        await markPending;
        await flushPromises();
        expect(useUnreadStore().unreadConversationsCount).toBe(2);

        const chatItem = {
            type: "lxmf_message",
            is_outbound: false,
            lxmf_message: {
                hash: "msg-hash",
                content: "hello",
                source_hash: PEER,
                destination_hash: MY,
                reactions: [],
            },
        };
        wrapper.vm.chatItems = [chatItem];
        const reactionPending = wrapper.vm.sendReactionEmojiFromMenu(chatItem, "\u{1F44D}");
        wrapper.vm.onIdentitySwitched({ identity_hash: "identity-c" });
        const nextItem = {
            type: "lxmf_message",
            is_outbound: false,
            lxmf_message: {
                hash: "msg-hash",
                content: "hello",
                source_hash: PEER,
                destination_hash: MY,
                reactions: [],
            },
        };
        wrapper.vm.chatItems = [nextItem];
        reactionWait.resolve({
            data: { lxmf_message: { hash: "reaction-hash", is_reaction: true } },
        });
        await reactionPending;
        await flushPromises();
        expect(nextItem.lxmf_message.reactions).toEqual([]);
        expect(chatItem.lxmf_message.reactions).toEqual([]);
        wrapper.unmount();
    });

    it("does not let a stale initialLoad clear initialLoadActive", async () => {
        const waits = [];
        axiosMock.get.mockImplementation((url) => {
            if (String(url).includes("/lxmf-messages/conversation/")) {
                const wait = deferred();
                waits.push(wait);
                return wait.promise;
            }
            if (String(url).includes("/path")) return Promise.resolve({ data: { path: [] } });
            if (String(url).includes("/stamp-info")) return Promise.resolve({ data: { stamp_info: {} } });
            if (String(url).includes("/signal-metrics")) return Promise.resolve({ data: { signal_metrics: {} } });
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountViewer();
        await flushPromises();
        const stale = wrapper.vm.initialLoad();
        await flushPromises();
        const latest = wrapper.vm.initialLoad();
        await flushPromises();
        expect(waits.length).toBeGreaterThanOrEqual(3);
        waits[0].resolve({ data: { lxmf_messages: [] } });
        waits[1].resolve({ data: { lxmf_messages: [] } });
        await stale;
        await flushPromises();
        expect(wrapper.vm.initialLoadActive).toBe(true);
        waits[2].resolve({ data: { lxmf_messages: [] } });
        await latest;
        await vi.waitFor(() => expect(wrapper.vm.initialLoadActive).toBe(false));
        wrapper.unmount();
    });

    it("keeps an in-flight pagination page when WEBSOCKET_RECONNECTED resyncs", async () => {
        const pageWait = deferred();
        let conversationCalls = 0;
        axiosMock.get.mockImplementation((url, opts) => {
            if (String(url).includes("/lxmf-messages/conversation/")) {
                conversationCalls += 1;
                if (opts?.params?.after_id != null) {
                    return pageWait.promise;
                }
                return Promise.resolve({
                    data: {
                        lxmf_messages: [
                            {
                                id: 20,
                                hash: "newer",
                                source_hash: PEER,
                                destination_hash: MY,
                                content: "newer",
                                timestamp: 20,
                                fields: {},
                            },
                        ],
                    },
                });
            }
            if (String(url).includes("/path")) return Promise.resolve({ data: { path: [] } });
            if (String(url).includes("/stamp-info")) return Promise.resolve({ data: { stamp_info: {} } });
            if (String(url).includes("/signal-metrics")) return Promise.resolve({ data: { signal_metrics: {} } });
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountViewer();
        await vi.waitFor(() => expect(wrapper.vm.chatItems.length).toBe(1));
        wrapper.vm.hasMorePrevious = true;
        const pending = wrapper.vm.loadPrevious();
        await flushPromises();
        const resync = wrapper.vm.softResyncOpenConversation();
        pageWait.resolve({
            data: {
                lxmf_messages: [
                    {
                        id: 10,
                        hash: "older",
                        source_hash: PEER,
                        destination_hash: MY,
                        content: "older",
                        timestamp: 10,
                        fields: {},
                    },
                ],
            },
        });
        await pending;
        await resync;
        await flushPromises();
        const hashes = wrapper.vm.chatItems.map((item) => item.lxmf_message?.hash);
        expect(hashes).toContain("older");
        expect(hashes).toContain("newer");
        wrapper.unmount();
    });

    it("revokes an in-flight audio URL after unmount or peer switch", async () => {
        const decodeWait = deferred();
        Codec2Lib.runDecode.mockImplementation(() => decodeWait.promise);
        window.URL.createObjectURL = vi.fn(() => "blob:late-audio");
        const wrapper = mountViewer();
        await flushPromises();
        axiosMock.get.mockImplementation((url) => {
            if (String(url).includes("/attachment/") && String(url).includes("/audio")) {
                return Promise.resolve({ data: new ArrayBuffer(8) });
            }
            if (String(url).includes("/lxmf-messages/conversation/")) {
                return Promise.resolve({ data: { lxmf_messages: [] } });
            }
            if (String(url).includes("/path")) return Promise.resolve({ data: { path: [] } });
            if (String(url).includes("/stamp-info")) return Promise.resolve({ data: { stamp_info: {} } });
            if (String(url).includes("/signal-metrics")) return Promise.resolve({ data: { signal_metrics: {} } });
            return Promise.resolve({ data: {} });
        });

        const chatItem = {
            type: "lxmf_message",
            lxmf_message: {
                hash: "audio-hash",
                fields: { audio: { audio_mode: 1 } },
            },
        };
        const pending = wrapper.vm.downloadAndDecodeAudio(chatItem);
        await flushPromises();
        wrapper.unmount();
        decodeWait.resolve(new Uint8Array(8));
        await pending;
        expect(window.URL.revokeObjectURL).toHaveBeenCalledWith("blob:late-audio");
        expect(wrapper.vm.lxmfMessageAudioAttachmentCache["audio-hash"]).toBeUndefined();

        const decodeWaitPeer = deferred();
        Codec2Lib.runDecode.mockReset();
        Codec2Lib.runDecode.mockImplementation(() => decodeWaitPeer.promise);
        Codec2Lib.rawToWav.mockResolvedValue(new Uint8Array(16));
        window.URL.createObjectURL = vi.fn(() => "blob:peer-audio");
        window.URL.revokeObjectURL = vi.fn();
        const wrapperPeer = mountViewer();
        await flushPromises();
        wrapperPeer.vm.chatItems = [
            {
                type: "lxmf_message",
                is_outbound: false,
                lxmf_message: {
                    hash: "peer-audio",
                    source_hash: PEER,
                    destination_hash: MY,
                    content: "audio",
                    fields: { audio: { audio_mode: 1, audio_bytes: "YQ==" } },
                },
            },
        ];
        await wrapperPeer.vm.$nextTick();
        const pendingPeer = wrapperPeer.vm.processAudioForSelectedPeerChatItems();
        await vi.waitFor(() => expect(Codec2Lib.runDecode).toHaveBeenCalled());
        await wrapperPeer.setProps({ selectedPeer: { destination_hash: "c".repeat(32), display_name: "Other" } });
        decodeWaitPeer.resolve(new Uint8Array(8));
        await pendingPeer;
        await flushPromises();
        await vi.waitFor(() => expect(window.URL.createObjectURL).toHaveBeenCalled());
        expect(window.URL.revokeObjectURL).toHaveBeenCalledWith("blob:peer-audio");
        expect(wrapperPeer.vm.lxmfMessageAudioAttachmentCache["peer-audio"]).toBeUndefined();
        wrapperPeer.unmount();
    });

    it("does not deep-watch selectedPeerChatItems", () => {
        const src = readFileSync(
            resolve("meshchatx/src/frontend/components/messages/conversationPageWatches.js"),
            "utf8"
        );
        expect(src).toContain("selectedPeerChatItemsWatchKey");
        expect(src).not.toMatch(/watch\(\s*selectedPeerChatItems[\s\S]*deep:\s*true/);
    });

    it("skips compose translation when the peer or draft changed", async () => {
        const translateWait = deferred();
        TranslationService.translate.mockImplementation(() => translateWait.promise);
        const wrapper = mountViewer();
        await flushPromises();
        wrapper.vm.hasTranslator = true;
        wrapper.vm.newMessageText = "hello";
        const pending = wrapper.vm.applyComposeTranslation("ende");
        wrapper.vm.newMessageText = "changed";
        translateWait.resolve({ target: { text: "translated" } });
        await pending;
        expect(wrapper.vm.newMessageText).toBe("changed");
        wrapper.unmount();
    });

    it("closes the paper URI modal on identity switch and ignores a stale result", async () => {
        const wrapper = mountViewer();
        await flushPromises();
        wrapper.vm.isPaperMessageResultModalOpen = true;
        wrapper.vm.generatedPaperMessageUri = "lxm://old";
        wrapper.vm.onIdentitySwitched({ identity_hash: "identity-b" });
        expect(wrapper.vm.isPaperMessageResultModalOpen).toBe(false);
        expect(wrapper.vm.generatedPaperMessageUri).toBeNull();

        wrapper.vm.onGeneratePaperUriResultEvent({
            status: "success",
            uri: "lxm://stale",
            destination_hash: PEER,
        });
        expect(wrapper.vm.isPaperMessageResultModalOpen).toBe(false);
        wrapper.unmount();
    });

    it("drops stale Messages config, folders, and pins after identity switch", async () => {
        const pendingConfig = [];
        const pendingFolders = [];
        const pendingPins = [];
        let mounted = false;
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config") {
                if (!mounted) {
                    return Promise.resolve({
                        data: { config: { lxmf_address_hash: MY, identity_hash: "identity-a" } },
                    });
                }
                const wait = deferred();
                pendingConfig.push(wait);
                return wait.promise;
            }
            if (url === "/api/v1/lxmf/folders") {
                if (!mounted) return Promise.resolve({ data: [{ id: 1, name: "A" }] });
                const wait = deferred();
                pendingFolders.push(wait);
                return wait.promise;
            }
            if (url === "/api/v1/lxmf/conversation-pins") {
                if (!mounted) return Promise.resolve({ data: { peer_hashes: ["pin-a"] } });
                const wait = deferred();
                pendingPins.push(wait);
                return wait.promise;
            }
            if (url === "/api/v1/lxmf/conversations") return Promise.resolve({ data: { conversations: [] } });
            if (url === "/api/v1/announces") return Promise.resolve({ data: { announces: [], total_count: 0 } });
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountMessagesPage();
        await flushPromises();
        mounted = true;
        wrapper.vm.onIdentitySwitched();
        await flushPromises();
        wrapper.vm.onIdentitySwitched();
        await flushPromises();
        pendingConfig[0].resolve({ data: { config: { lxmf_address_hash: "stale", identity_hash: "stale-id" } } });
        pendingFolders[0].resolve({ data: [{ id: 9, name: "Stale" }] });
        pendingPins[0].resolve({ data: { peer_hashes: ["stale-pin"] } });
        await flushPromises();
        expect(wrapper.vm.config?.identity_hash).not.toBe("stale-id");
        expect(wrapper.vm.folders).not.toEqual([{ id: 9, name: "Stale" }]);
        expect(wrapper.vm.pinnedPeerHashes).not.toContain("stale-pin");
        pendingConfig[1]?.resolve({
            data: { config: { lxmf_address_hash: MY, identity_hash: "identity-b" } },
        });
        pendingFolders[1]?.resolve({ data: [] });
        pendingPins[1]?.resolve({ data: { peer_hashes: [] } });
        wrapper.unmount();
    });

    it("drops a stale conversations response after identity switch", async () => {
        const pendingConversations = [];
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config") {
                return Promise.resolve({
                    data: { config: { lxmf_address_hash: MY, identity_hash: "identity-a" } },
                });
            }
            if (url === "/api/v1/lxmf/conversations") {
                const wait = deferred();
                pendingConversations.push(wait);
                return wait.promise;
            }
            if (url === "/api/v1/announces") return Promise.resolve({ data: { announces: [], total_count: 0 } });
            if (url === "/api/v1/lxmf/folders") return Promise.resolve({ data: [] });
            if (url === "/api/v1/lxmf/conversation-pins") return Promise.resolve({ data: { peer_hashes: [] } });
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountMessagesPage();
        await flushPromises();
        expect(pendingConversations.length).toBeGreaterThanOrEqual(1);
        wrapper.vm.onIdentitySwitched();
        await flushPromises();
        expect(pendingConversations.length).toBeGreaterThanOrEqual(2);
        pendingConversations[0].resolve({
            data: { conversations: [{ destination_hash: "c".repeat(32), display_name: "Stale" }] },
        });
        await flushPromises();
        expect(wrapper.vm.conversations.map((c) => c.destination_hash)).not.toContain("c".repeat(32));
        pendingConversations[1].resolve({
            data: { conversations: [{ destination_hash: PEER, display_name: "New" }] },
        });
        await flushPromises();
        expect(wrapper.vm.conversations.map((c) => c.destination_hash)).toContain(PEER);
        wrapper.unmount();
    });

    it("does not paint old-identity messages after identity switch", async () => {
        const waits = [];
        axiosMock.get.mockImplementation((url) => {
            if (String(url).includes("/lxmf-messages/conversation/")) {
                const wait = deferred();
                waits.push(wait);
                return wait.promise;
            }
            if (String(url).includes("/path")) return Promise.resolve({ data: { path: [] } });
            if (String(url).includes("/stamp-info")) return Promise.resolve({ data: { stamp_info: {} } });
            if (String(url).includes("/signal-metrics")) return Promise.resolve({ data: { signal_metrics: {} } });
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountViewer();
        await flushPromises();
        expect(waits.length).toBeGreaterThanOrEqual(1);
        wrapper.vm.onIdentitySwitched();
        await flushPromises();
        waits[0].resolve({
            data: {
                lxmf_messages: [
                    {
                        hash: "deadbeef",
                        content: "old-identity",
                        source_hash: PEER,
                        destination_hash: MY,
                    },
                ],
            },
        });
        await flushPromises();
        expect(wrapper.vm.chatItems.map((item) => item.lxmf_message?.content)).not.toContain("old-identity");
        waits.at(-1)?.resolve({ data: { lxmf_messages: [] } });
        await flushPromises();
        wrapper.unmount();
    });

    it("prunes _stateByMessageHash and ignores non-unread conversation mutations", async () => {
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config") {
                return Promise.resolve({ data: { config: { lxmf_address_hash: MY, identity_hash: "identity-a" } } });
            }
            if (url === "/api/v1/lxmf/conversations") {
                return Promise.resolve({
                    data: {
                        conversations: Array.from({ length: 50 }, (_, i) => ({
                            destination_hash: i.toString(16).padStart(32, "0"),
                            is_unread: false,
                        })),
                        next_offset: 50,
                    },
                });
            }
            if (url === "/api/v1/announces") return Promise.resolve({ data: { announces: [], total_count: 0 } });
            if (url === "/api/v1/lxmf/folders") return Promise.resolve({ data: [] });
            if (url === "/api/v1/lxmf/conversation-pins") return Promise.resolve({ data: { peer_hashes: [] } });
            return Promise.resolve({ data: {} });
        });
        const wrapper = mountMessagesPage();
        await flushPromises();
        const stateMap = {};
        for (let i = 0; i < 210; i++) {
            stateMap[`h${i}`] = "sent";
        }
        wrapper.vm.conversations = [
            {
                destination_hash: PEER,
                is_unread: false,
                failed_messages_count: 0,
                _stateByMessageHash: stateMap,
            },
        ];
        await wrapper.vm.onWebsocketMessage({
            type: "lxmf_message_state_updated",
            lxmf_message: {
                hash: "h-new",
                state: "delivered",
                source_hash: MY,
                destination_hash: PEER,
            },
        });
        expect(Object.keys(wrapper.vm.conversations[0]._stateByMessageHash).length).toBeLessThanOrEqual(200);

        GlobalEmitter.emit.mockClear();
        wrapper.vm.conversations[0].latest_message_preview = "changed";
        await wrapper.vm.$nextTick();
        expect(GlobalEmitter.emit).not.toHaveBeenCalledWith("notifications-changed");
        wrapper.unmount();
    });

    it("debounces delivery path and signal metric refreshes", async () => {
        vi.useFakeTimers();
        const wrapper = mountViewer();
        await flushPromises();
        axiosMock.get.mockClear();
        for (let i = 0; i < 10; i++) {
            wrapper.vm.onLxmfDeliveryEvent({
                lxmf_message: {
                    hash: `d${i}`,
                    source_hash: PEER,
                    destination_hash: MY,
                    content: "x",
                    timestamp: i,
                    fields: {},
                },
            });
        }
        const metricsCalls = () =>
            axiosMock.get.mock.calls.filter((call) => String(call[0]).includes("/signal-metrics")).length;
        expect(metricsCalls()).toBe(0);
        await vi.advanceTimersByTimeAsync(500);
        await flushPromises();
        expect(metricsCalls()).toBe(1);
        wrapper.unmount();
    });

    it("clears the compose blur timeout on unmount", async () => {
        vi.useFakeTimers();
        const wrapper = mountViewer();
        await flushPromises();
        wrapper.vm.isComposeInputFocused = true;
        const timeoutIds = [];
        const realSetTimeout = globalThis.setTimeout;
        vi.spyOn(globalThis, "setTimeout").mockImplementation((fn, ms, ...args) => {
            const id = realSetTimeout(fn, ms, ...args);
            if (ms === 200) {
                timeoutIds.push(id);
            }
            return id;
        });
        wrapper.vm.onComposeInputBlur();
        const blurId = timeoutIds.at(-1);
        expect(blurId).toBeDefined();
        const clearSpy = vi.spyOn(globalThis, "clearTimeout");
        wrapper.unmount();
        expect(clearSpy).toHaveBeenCalledWith(blurId);
        vi.advanceTimersByTime(200);
    });
});
