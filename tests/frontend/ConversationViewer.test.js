import { mount, flushPromises } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import ConversationViewer from "@/components/messages/ConversationViewer.vue";
import WebSocketConnection from "@/js/WebSocketConnection";
import DialogUtils from "@/js/DialogUtils";
import ToastUtils from "@/js/ToastUtils";
import { MESSAGE_BODY_MAX_DISPLAY_CHARS } from "../../meshchatx/src/frontend/js/messageDisplayLimits.js";
import DownloadUtils from "@/js/DownloadUtils";
import GlobalEmitter from "@/js/GlobalEmitter";
import NotificationUtils from "@/js/NotificationUtils";
import { useConfigStore } from "@/js/stores/configStore";
import { stashConversationFirstPage, takeConversationPrefetch } from "@/js/conversationPrefetch.js";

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

describe("ConversationViewer.vue", () => {
    let axiosMock;
    const mountedViewers = [];

    beforeEach(() => {
        useConfigStore().config.theme = "light";
        useConfigStore().config.message_outbound_bubble_color = "#4f46e5";
        useConfigStore().config.message_waiting_bubble_color = "#e5e7eb";
        useConfigStore().config.warn_on_stranger_links = true;
        WebSocketConnection.connect();
        axiosMock = {
            get: vi.fn().mockImplementation((url) => {
                if (url.includes("/path")) return Promise.resolve({ data: { path: [] } });
                if (url.includes("/stamp-info")) return Promise.resolve({ data: { stamp_info: {} } });
                if (url.includes("/signal-metrics")) return Promise.resolve({ data: { signal_metrics: {} } });
                return Promise.resolve({ data: {} });
            }),
            post: vi.fn().mockResolvedValue({ data: {} }),
        };
        window.api = axiosMock;

        // Mock localStorage
        const localStorageMock = {
            getItem: vi.fn(),
            setItem: vi.fn(),
            removeItem: vi.fn(),
        };
        vi.stubGlobal("localStorage", localStorageMock);

        // Mock URL.createObjectURL
        window.URL.createObjectURL = vi.fn(() => "mock-url");
        vi.spyOn(window, "open").mockImplementation(() => null);

        // Mock FileReader
        const mockFileReader = {
            readAsDataURL: vi.fn(function (blob) {
                this.result = "data:image/png;base64,mock";
                this.onload({ target: { result: this.result } });
            }),
        };
        vi.stubGlobal(
            "FileReader",
            vi.fn(function () {
                return mockFileReader;
            })
        );
    });

    afterEach(() => {
        while (mountedViewers.length) {
            const viewer = mountedViewers.pop();
            try {
                viewer?.unmount();
            } catch {
                // already unmounted by the test
            }
        }
        if (window.open?.mockRestore) {
            window.open.mockRestore();
        }
        vi.unstubAllGlobals();
        WebSocketConnection.destroy();
    });

    const mountConversationViewer = (props = {}, extraMocks = {}) => {
        const wrapper = mount(ConversationViewer, {
            props: {
                selectedPeer: { destination_hash: "test-hash", display_name: "Test Peer" },
                myLxmfAddressHash: "my-hash",
                conversations: [],
                ...props,
            },
            global: {
                directives: { "click-outside": { mounted: () => {}, unmounted: () => {} } },
                mocks: {
                    $t: (key) => key,
                    $route: { meta: {} },
                    $router: { push: vi.fn() },
                    ...extraMocks,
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
        mountedViewers.push(wrapper);
        return wrapper;
    };

    it("accepts a null selectedPeer without Vue Invalid prop warnings", async () => {
        const warnings = [];
        const warn = vi.spyOn(console, "warn").mockImplementation((...args) => {
            warnings.push(args.map(String).join(" "));
        });
        const wrapper = mount(ConversationViewer, {
            props: {
                selectedPeer: null,
                myLxmfAddressHash: "my-hash",
                conversations: [],
            },
            global: {
                config: {
                    warnHandler(msg) {
                        warnings.push(String(msg));
                    },
                },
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
        await flushPromises();
        expect(wrapper.text()).toContain("messages.no_active_chat");
        const propWarns = warnings.filter((msg) => /Invalid prop/i.test(msg) && /selectedPeer/.test(msg));
        expect(propWarns).toEqual([]);
        warn.mockRestore();
        wrapper.unmount();
    });

    it("clears the thread and keeps the empty state when selectedPeer becomes null", async () => {
        const wrapper = mountConversationViewer();
        await flushPromises();
        expect(wrapper.text()).not.toContain("messages.no_active_chat");
        await wrapper.setProps({ selectedPeer: null });
        await flushPromises();
        expect(wrapper.text()).toContain("messages.no_active_chat");
        wrapper.unmount();
    });

    it("markConversationAsRead skips server call and reload when conversation is already read", async () => {
        const wrapper = mountConversationViewer();
        await flushPromises();
        axiosMock.post.mockClear();

        const conversation = { destination_hash: "read-hash", is_unread: false };
        await wrapper.vm.markConversationAsRead(conversation);

        const markCalls = axiosMock.post.mock.calls.filter((c) => String(c[0]).includes("/mark-as-read"));
        expect(markCalls).toHaveLength(0);
        expect(wrapper.emitted("reload-conversations")).toBeFalsy();
    });

    it("markConversationAsRead force marks read even when local conversation looks already read", async () => {
        const wrapper = mountConversationViewer();
        await flushPromises();
        axiosMock.post.mockClear();
        GlobalEmitter.emit.mockClear();
        NotificationUtils.clearMessageNotifications.mockClear();

        const conversation = { destination_hash: "open-hash", is_unread: false };
        await wrapper.vm.markConversationAsRead(conversation, { force: true });
        await flushPromises();

        expect(conversation.is_unread).toBe(false);
        const markCalls = axiosMock.post.mock.calls.filter((c) => String(c[0]).includes("/mark-as-read"));
        expect(markCalls).toHaveLength(1);
        expect(GlobalEmitter.emit).toHaveBeenCalledWith("notifications-changed");
        expect(NotificationUtils.clearMessageNotifications).toHaveBeenCalledWith("open-hash");
    });

    it("initialLoad force marks a slim restored peer that has no is_unread flag", async () => {
        axiosMock.post.mockClear();
        NotificationUtils.clearMessageNotifications.mockClear();
        const slimPeer = { destination_hash: "restored-peer-hash", display_name: "Restored" };
        const wrapper = mountConversationViewer({
            selectedPeer: slimPeer,
            conversations: [],
        });
        await flushPromises();

        const markCalls = axiosMock.post.mock.calls.filter((c) => String(c[0]).includes("/mark-as-read"));
        expect(markCalls.length).toBeGreaterThanOrEqual(1);
        expect(markCalls[0][0]).toContain("restored-peer-hash");
        expect(NotificationUtils.clearMessageNotifications).toHaveBeenCalledWith("restored-peer-hash");
        wrapper.unmount();
    });

    it("onLxmfMessageReceived force marks the open conversation as read", async () => {
        const conversations = [{ destination_hash: "open-peer", is_unread: false }];
        const wrapper = mountConversationViewer({
            selectedPeer: { destination_hash: "open-peer", display_name: "Open" },
            conversations,
        });
        await flushPromises();
        axiosMock.post.mockClear();
        NotificationUtils.clearMessageNotifications.mockClear();

        wrapper.vm.onLxmfMessageReceived({
            source_hash: "open-peer",
            hash: "msg-1",
            content: "hello",
            timestamp: 1,
        });
        await flushPromises();

        const markCalls = axiosMock.post.mock.calls.filter((c) => String(c[0]).includes("/mark-as-read"));
        expect(markCalls).toHaveLength(1);
        expect(conversations[0].is_unread).toBe(false);
        expect(NotificationUtils.clearMessageNotifications).toHaveBeenCalledWith("open-peer");
    });

    it("markConversationAsRead marks read without reloading conversations when conversation is unread", async () => {
        const wrapper = mountConversationViewer();
        await flushPromises();
        axiosMock.post.mockClear();
        GlobalEmitter.emit.mockClear();
        NotificationUtils.clearMessageNotifications.mockClear();

        const conversation = { destination_hash: "unread-hash", is_unread: true };
        await wrapper.vm.markConversationAsRead(conversation);
        await flushPromises();

        expect(conversation.is_unread).toBe(false);
        const markCalls = axiosMock.post.mock.calls.filter((c) => String(c[0]).includes("/mark-as-read"));
        expect(markCalls).toHaveLength(1);
        expect(wrapper.emitted("reload-conversations")).toBeFalsy();
        expect(GlobalEmitter.emit).toHaveBeenCalledWith("notifications-changed");
        expect(NotificationUtils.clearMessageNotifications).toHaveBeenCalledWith("unread-hash");
    });

    it("markConversationAsRead does not notify bell when server mark-as-read fails", async () => {
        const wrapper = mountConversationViewer();
        await flushPromises();
        axiosMock.post.mockImplementation((url) => {
            if (String(url).includes("/mark-as-read")) {
                return Promise.reject(new Error("offline"));
            }
            return Promise.resolve({ data: {} });
        });
        GlobalEmitter.emit.mockClear();
        NotificationUtils.clearMessageNotifications.mockClear();

        const conversation = { destination_hash: "unread-hash", is_unread: true };
        await wrapper.vm.markConversationAsRead(conversation);
        await flushPromises();

        expect(GlobalEmitter.emit).not.toHaveBeenCalledWith("notifications-changed");
        expect(NotificationUtils.clearMessageNotifications).not.toHaveBeenCalled();
        expect(conversation.is_unread).toBe(true);
    });

    it("onMessagePaste adds images from clipboard and prevents default", async () => {
        const wrapper = mountConversationViewer();
        const file = new File([""], "clip.png", { type: "image/png" });
        const items = [
            {
                kind: "file",
                type: "image/png",
                getAsFile: () => file,
            },
        ];
        const event = {
            preventDefault: vi.fn(),
            clipboardData: { items },
        };
        wrapper.vm.onMessagePaste(event);
        expect(event.preventDefault).toHaveBeenCalled();
        expect(wrapper.vm.newMessageImages).toHaveLength(1);
    });

    it("onMessagePaste ignores non-image clipboard files (e.g. PDF) and does not prevent default", () => {
        const wrapper = mountConversationViewer();
        const file = new File([""], "doc.pdf", { type: "application/pdf" });
        const event = {
            preventDefault: vi.fn(),
            clipboardData: {
                items: [
                    {
                        kind: "file",
                        type: "application/pdf",
                        getAsFile: () => file,
                    },
                ],
            },
        };
        wrapper.vm.onMessagePaste(event);
        expect(event.preventDefault).not.toHaveBeenCalled();
        expect(wrapper.vm.newMessageImages).toHaveLength(0);
    });

    it("onMessagePaste does nothing when clipboard has no image file items", () => {
        const wrapper = mountConversationViewer();
        const event = {
            preventDefault: vi.fn(),
            clipboardData: {
                items: [{ kind: "string", type: "text/plain", getAsString: () => "hi" }],
            },
        };
        wrapper.vm.onMessagePaste(event);
        expect(event.preventDefault).not.toHaveBeenCalled();
        expect(wrapper.vm.newMessageImages).toHaveLength(0);
    });

    it("updates windowWidth on visualViewport resize and removes listeners on unmount", async () => {
        const vvListeners = { resize: [], scroll: [] };
        const vv = {
            addEventListener(ev, fn) {
                if (ev === "resize") {
                    vvListeners.resize.push(fn);
                }
                if (ev === "scroll") {
                    vvListeners.scroll.push(fn);
                }
            },
            removeEventListener(ev, fn) {
                if (ev === "resize") {
                    vvListeners.resize = vvListeners.resize.filter((f) => f !== fn);
                }
                if (ev === "scroll") {
                    vvListeners.scroll = vvListeners.scroll.filter((f) => f !== fn);
                }
            },
        };
        vi.stubGlobal("visualViewport", vv);

        Object.defineProperty(window, "innerWidth", { configurable: true, value: 300 });
        const wrapper = mountConversationViewer();
        await wrapper.vm.$nextTick();

        Object.defineProperty(window, "innerWidth", { configurable: true, value: 700 });
        expect(vvListeners.resize.length).toBeGreaterThan(0);
        vvListeners.resize[0]();
        expect(wrapper.vm.windowWidth).toBe(700);

        vvListeners.scroll[0]();
        expect(wrapper.vm.windowWidth).toBe(700);

        wrapper.unmount();
        expect(vvListeners.resize).toHaveLength(0);
        expect(vvListeners.scroll).toHaveLength(0);
    });

    it("onMessagePaste adds multiple images from a single paste event", () => {
        const wrapper = mountConversationViewer();
        const f1 = new File([""], "a.png", { type: "image/png" });
        const f2 = new File([""], "b.png", { type: "image/png" });
        const event = {
            preventDefault: vi.fn(),
            clipboardData: {
                items: [
                    { kind: "file", type: "image/png", getAsFile: () => f1 },
                    { kind: "file", type: "image/png", getAsFile: () => f2 },
                ],
            },
        };
        wrapper.vm.onMessagePaste(event);
        expect(event.preventDefault).toHaveBeenCalled();
        expect(wrapper.vm.newMessageImages).toHaveLength(2);
    });

    it("onComposerImageDrop adds images from dataTransfer.files", () => {
        const wrapper = mountConversationViewer();
        const file = new File([""], "photo.png", { type: "image/png" });
        const dataTransfer = {
            files: [file],
            items: [],
        };
        const event = {
            dataTransfer,
        };
        wrapper.vm.onComposerImageDrop(event);
        expect(wrapper.vm.newMessageImages).toHaveLength(1);
        expect(wrapper.vm.composerImageDropActive).toBe(false);
    });

    it("warns before opening http links from strangers when enabled", async () => {
        const wrapper = mountConversationViewer();
        wrapper.vm.isStrangerPeer = true;
        useConfigStore().config.warn_on_stranger_links = true;
        DialogUtils.confirm.mockClear();
        window.open.mockClear();
        DialogUtils.confirm.mockResolvedValueOnce(true);

        const anchor = document.createElement("a");
        anchor.setAttribute("href", "https://example.com/path");
        const event = { target: anchor, preventDefault: vi.fn() };

        await wrapper.vm.handleMessageClick(event);

        expect(event.preventDefault).toHaveBeenCalled();
        expect(DialogUtils.confirm).toHaveBeenCalledWith("messages.stranger_link_open_confirm");
        expect(window.open).toHaveBeenCalledWith("https://example.com/path", "_blank", "noopener,noreferrer");
    });

    it("does not open stranger http link when warning confirm is rejected", async () => {
        const wrapper = mountConversationViewer();
        wrapper.vm.isStrangerPeer = true;
        useConfigStore().config.warn_on_stranger_links = true;
        DialogUtils.confirm.mockClear();
        window.open.mockClear();
        DialogUtils.confirm.mockResolvedValueOnce(false);

        const anchor = document.createElement("a");
        anchor.setAttribute("href", "https://example.com/path");
        const event = { target: anchor, preventDefault: vi.fn() };

        await wrapper.vm.handleMessageClick(event);

        expect(event.preventDefault).toHaveBeenCalled();
        expect(DialogUtils.confirm).toHaveBeenCalled();
        expect(window.open).not.toHaveBeenCalled();
    });

    it("opens stranger http link without prompt when warning is disabled", async () => {
        const wrapper = mountConversationViewer();
        wrapper.vm.isStrangerPeer = true;
        useConfigStore().config.warn_on_stranger_links = false;
        DialogUtils.confirm.mockClear();
        window.open.mockClear();

        const anchor = document.createElement("a");
        anchor.setAttribute("href", "https://example.com/path");
        const event = { target: anchor, preventDefault: vi.fn() };

        await wrapper.vm.handleMessageClick(event);

        expect(event.preventDefault).toHaveBeenCalled();
        expect(DialogUtils.confirm).not.toHaveBeenCalled();
        expect(window.open).toHaveBeenCalledWith("https://example.com/path", "_blank", "noopener,noreferrer");
    });

    it("addStrangerAsContact uses window.api.post with CSRF-aware client", async () => {
        const wrapper = mountConversationViewer({
            selectedPeer: { destination_hash: "abc123", display_name: "Stranger" },
        });
        axiosMock.get.mockImplementation((url) => {
            if (url.includes("/telephone/contacts/check/")) {
                return Promise.resolve({ data: {} });
            }
            if (url.includes("/path")) return Promise.resolve({ data: { path: [] } });
            if (url.includes("/stamp-info")) return Promise.resolve({ data: { stamp_info: {} } });
            if (url.includes("/signal-metrics")) return Promise.resolve({ data: { signal_metrics: {} } });
            return Promise.resolve({ data: {} });
        });
        axiosMock.post.mockClear();
        vi.spyOn(ToastUtils, "success").mockImplementation(() => {});
        const fetchSpy = vi.spyOn(globalThis, "fetch");

        await wrapper.vm.addStrangerAsContact();

        expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/telephone/contacts", {
            name: "Stranger",
            lxmf_address: "abc123",
        });
        expect(fetchSpy).not.toHaveBeenCalledWith(
            "/api/v1/telephone/contacts",
            expect.objectContaining({ method: "POST" })
        );
        expect(wrapper.vm.isStrangerPeer).toBe(false);
        expect(wrapper.vm.strangerBannerDismissed).toBe(true);
        fetchSpy.mockRestore();
    });

    it("addStrangerAsContact does not replace a saved name", async () => {
        const wrapper = mountConversationViewer({
            selectedPeer: { destination_hash: "abc123", display_name: "Anonymous Peer" },
        });
        axiosMock.get.mockImplementation((url) => {
            if (url.includes("/telephone/contacts/check/")) {
                return Promise.resolve({
                    data: { is_contact: true, contact: { id: 4, name: "Ivan" } },
                });
            }
            return Promise.resolve({ data: {} });
        });
        axiosMock.post.mockClear();

        await wrapper.vm.addStrangerAsContact();

        expect(axiosMock.post).not.toHaveBeenCalledWith("/api/v1/telephone/contacts", expect.anything());
        expect(wrapper.vm.isStrangerPeer).toBe(false);
    });

    it("blocks non-http href payloads like data urls in message anchors", async () => {
        const wrapper = mountConversationViewer();
        wrapper.vm.isStrangerPeer = true;
        useConfigStore().config.warn_on_stranger_links = true;
        DialogUtils.confirm.mockClear();
        window.open.mockClear();

        const anchor = document.createElement("a");
        anchor.setAttribute("href", "data:image/png;base64,AAAA");
        const event = { target: anchor, preventDefault: vi.fn() };

        await wrapper.vm.handleMessageClick(event);

        expect(event.preventDefault).toHaveBeenCalled();
        expect(DialogUtils.confirm).not.toHaveBeenCalled();
        expect(window.open).not.toHaveBeenCalled();
    });

    it("blocks https-looking anchors that are not a single safe http(s) URL (LinkUtils)", async () => {
        const wrapper = mountConversationViewer();
        wrapper.vm.isStrangerPeer = false;
        window.open.mockClear();

        const anchor = document.createElement("a");
        anchor.setAttribute("href", "https://example.com javascript:alert(1)");
        const event = { target: anchor, preventDefault: vi.fn() };

        await wrapper.vm.handleMessageClick(event);

        expect(event.preventDefault).toHaveBeenCalled();
        expect(window.open).not.toHaveBeenCalled();
    });

    it("blocks javascript: href in rendered message anchors", async () => {
        const wrapper = mountConversationViewer();
        window.open.mockClear();

        const anchor = document.createElement("a");
        anchor.setAttribute("href", "javascript:alert(1)");
        const event = { target: anchor, preventDefault: vi.fn() };

        await wrapper.vm.handleMessageClick(event);

        expect(event.preventDefault).toHaveBeenCalled();
        expect(window.open).not.toHaveBeenCalled();
    });

    it("does not router.push for nomadnet link when destination hash is not 32 hex chars", async () => {
        const push = vi.fn();
        const wrapper = mountConversationViewer(
            {},
            {
                $router: { push },
                $route: { meta: { isPopout: false } },
            }
        );

        const a = document.createElement("a");
        a.className = "nomadnet-link";
        a.setAttribute("data-nomadnet-url", "not32hexchars:/page/index.mu");
        const event = { target: a, preventDefault: vi.fn() };

        await wrapper.vm.handleMessageClick(event);

        expect(event.preventDefault).toHaveBeenCalled();
        expect(push).not.toHaveBeenCalled();
    });

    it("router.push for valid nomadnet data-nomadnet-url", async () => {
        const push = vi.fn();
        const wrapper = mountConversationViewer(
            {},
            {
                $router: { push },
                $route: { meta: { isPopout: false } },
            }
        );
        const hash = "1dfeb0d794963579bd21ac8f153c77a4";
        const a = document.createElement("a");
        a.className = "nomadnet-link";
        a.setAttribute("data-nomadnet-url", `${hash}:/page/index.mu`);
        const event = { target: a, preventDefault: vi.fn() };

        await wrapper.vm.handleMessageClick(event);

        expect(push).toHaveBeenCalledWith({
            name: "nomadnetwork",
            params: { destinationHash: hash },
            query: { path: "/page/index.mu" },
        });
    });

    it("does not router.push for lxmf link when address is not 32 hex chars", async () => {
        const push = vi.fn();
        const wrapper = mountConversationViewer(
            {},
            {
                $router: { push },
                $route: { meta: {} },
            }
        );

        const a = document.createElement("a");
        a.className = "lxmf-link";
        a.setAttribute("data-lxmf-address", "abcdabcdabcdabcdabcdabcdabcdab");
        const event = { target: a, preventDefault: vi.fn() };

        await wrapper.vm.handleMessageClick(event);

        expect(event.preventDefault).toHaveBeenCalled();
        expect(push).not.toHaveBeenCalled();
    });

    it("router.push for valid lxmf data-lxmf-address", async () => {
        const push = vi.fn();
        const wrapper = mountConversationViewer(
            {},
            {
                $router: { push },
                $route: { meta: {} },
            }
        );
        const hash = "1dfeb0d794963579bd21ac8f153c77a4";
        const a = document.createElement("a");
        a.className = "lxmf-link";
        a.setAttribute("data-lxmf-address", hash);
        const event = { target: a, preventDefault: vi.fn() };

        await wrapper.vm.handleMessageClick(event);

        expect(push).toHaveBeenCalledWith({
            name: "messages",
            params: { destinationHash: hash },
        });
    });

    it("onComposerImageDrop ignores non-image files", () => {
        const wrapper = mountConversationViewer();
        const pdf = new File([""], "doc.pdf", { type: "application/pdf" });
        const dataTransfer = {
            files: [pdf],
            items: [],
        };
        const event = { dataTransfer };
        wrapper.vm.onComposerImageDrop(event);
        expect(wrapper.vm.newMessageImages).toHaveLength(0);
    });

    it("collectImageFilesFromDataTransfer uses items when files has no images", () => {
        const wrapper = mountConversationViewer();
        const file = new File([""], "x.png", { type: "image/png" });
        const pdf = new File([""], "only.pdf", { type: "application/pdf" });
        const dt = {
            files: [pdf],
            items: [
                {
                    kind: "file",
                    type: "image/png",
                    getAsFile: () => file,
                },
            ],
        };
        const got = wrapper.vm.collectImageFilesFromDataTransfer(dt);
        expect(got).toHaveLength(1);
        expect(got[0].name).toBe("x.png");
    });

    it("onComposerImageDragOver sets highlight when not translating", () => {
        const wrapper = mountConversationViewer();
        wrapper.vm.isTranslatingMessage = false;
        const event = {
            preventDefault: vi.fn(),
            dataTransfer: {},
        };
        wrapper.vm.onComposerImageDragOver(event);
        expect(wrapper.vm.composerImageDropActive).toBe(true);
    });

    it("onComposerImageDragOver does not highlight while translating", () => {
        const wrapper = mountConversationViewer();
        wrapper.vm.isTranslatingMessage = true;
        const event = {
            preventDefault: vi.fn(),
            dataTransfer: {},
        };
        wrapper.vm.onComposerImageDragOver(event);
        expect(wrapper.vm.composerImageDropActive).toBe(false);
    });

    it("onComposerImageDragLeave clears highlight when leaving composer", () => {
        const wrapper = mountConversationViewer();
        wrapper.vm.composerImageDropActive = true;
        const outer = document.createElement("div");
        const inner = document.createElement("span");
        outer.appendChild(inner);
        const event = {
            currentTarget: outer,
            relatedTarget: null,
        };
        wrapper.vm.onComposerImageDragLeave(event);
        expect(wrapper.vm.composerImageDropActive).toBe(false);
    });

    it("pasteFromClipboard inserts text at the message input selection", async () => {
        const readText = vi.fn(() => Promise.resolve("pasted-text"));
        vi.stubGlobal("navigator", {
            ...navigator,
            clipboard: { readText },
        });
        const prevSc = window.isSecureContext;
        Object.defineProperty(window, "isSecureContext", { configurable: true, value: true });
        try {
            const wrapper = mountConversationViewer();
            const ta = wrapper.find("#message-input").element;
            ta.selectionStart = 0;
            ta.selectionEnd = 0;
            wrapper.vm.newMessageText = "";
            await wrapper.vm.pasteFromClipboard();
            expect(wrapper.vm.newMessageText).toBe("pasted-text");
        } finally {
            Object.defineProperty(window, "isSecureContext", { configurable: true, value: prevSc });
        }
    });

    it("pasteFromClipboard toasts insecure context and does not call readText", async () => {
        const readText = vi.fn(() => Promise.resolve("never"));
        vi.stubGlobal("navigator", {
            ...navigator,
            clipboard: { readText },
        });
        const prevSc = window.isSecureContext;
        Object.defineProperty(window, "isSecureContext", { configurable: true, value: false });
        const errSpy = vi.spyOn(ToastUtils, "error").mockImplementation(() => {});
        try {
            const wrapper = mountConversationViewer();
            await wrapper.vm.pasteFromClipboard();
            expect(readText).not.toHaveBeenCalled();
            expect(errSpy).toHaveBeenCalledWith("messages.clipboard_read_requires_secure_context");
        } finally {
            errSpy.mockRestore();
            Object.defineProperty(window, "isSecureContext", { configurable: true, value: prevSc });
        }
    });

    it("showRawMessage loads raw uri and keeps stored path fields from the message", async () => {
        const peer = "a".repeat(32);
        const msgHash = "b".repeat(32);
        axiosMock.get.mockImplementation((url) => {
            if (url.includes("/lxmf-messages/") && url.includes("/uri")) {
                return Promise.resolve({ data: { uri: "lxmf://packed-uri" } });
            }
            if (url.includes("/destination/") && url.includes("/path")) {
                return Promise.resolve({
                    data: { path: { hops: 99, next_hop_interface: "Should not use" } },
                });
            }
            if (url.includes("/path")) return Promise.resolve({ data: { path: [] } });
            if (url.includes("/stamp-info")) return Promise.resolve({ data: { stamp_info: {} } });
            if (url.includes("/signal-metrics")) return Promise.resolve({ data: { signal_metrics: {} } });
            return Promise.resolve({ data: {} });
        });
        const wrapper = mountConversationViewer({
            selectedPeer: { destination_hash: peer, display_name: "Peer" },
            myLxmfAddressHash: "c".repeat(32),
        });
        let guard = 0;
        while (wrapper.vm.initialLoadActive && guard < 200) {
            await flushPromises();
            await wrapper.vm.$nextTick();
            guard += 1;
        }
        const getCallsBefore = axiosMock.get.mock.calls.length;
        await wrapper.vm.showRawMessage({
            lxmf_message: {
                hash: msgHash,
                source_hash: "c".repeat(32),
                destination_hash: peer,
                state: "delivered",
                method: "direct",
                content: "hi",
                fields: {},
                id: 42,
                path_hops_at_send: 3,
                path_interface_at_send: "Default Interface",
            },
        });
        expect(wrapper.vm.isRawMessageModalOpen).toBe(true);
        expect(wrapper.vm.rawMessageData.raw_uri).toBe("lxmf://packed-uri");
        expect(wrapper.vm.rawMessageData.path_hops_at_send).toBe(3);
        expect(wrapper.vm.rawMessageData.path_interface_at_send).toBe("Default Interface");
        const callsDuringRaw = axiosMock.get.mock.calls.slice(getCallsBefore);
        const destinationPathCalls = callsDuringRaw.filter(
            (c) => typeof c[0] === "string" && c[0].includes("/destination/") && c[0].includes("/path")
        );
        expect(destinationPathCalls.length).toBe(0);
        expect(callsDuringRaw.some((c) => c[0].includes("/uri"))).toBe(true);
    });

    it("showRawMessage opens the modal even when the uri request hangs", async () => {
        const peer = "a".repeat(32);
        const msgHash = "b".repeat(32);
        let resolveUri;
        axiosMock.get.mockImplementation((url) => {
            if (url.includes("/lxmf-messages/") && url.includes("/uri")) {
                return new Promise((resolve) => {
                    resolveUri = resolve;
                });
            }
            if (url.includes("/path")) return Promise.resolve({ data: { path: [] } });
            if (url.includes("/stamp-info")) return Promise.resolve({ data: { stamp_info: {} } });
            if (url.includes("/signal-metrics")) return Promise.resolve({ data: { signal_metrics: {} } });
            return Promise.resolve({ data: {} });
        });
        const wrapper = mountConversationViewer({
            selectedPeer: { destination_hash: peer, display_name: "Peer" },
            myLxmfAddressHash: "c".repeat(32),
        });
        let guard = 0;
        while (wrapper.vm.initialLoadActive && guard < 200) {
            await flushPromises();
            await wrapper.vm.$nextTick();
            guard += 1;
        }
        const openPromise = wrapper.vm.showRawMessage({
            lxmf_message: {
                hash: msgHash,
                source_hash: "c".repeat(32),
                destination_hash: peer,
                state: "sent",
                method: "direct",
                content: "hi",
                fields: {},
                id: 7,
            },
        });
        expect(wrapper.vm.isRawMessageModalOpen).toBe(true);
        expect(wrapper.vm.rawMessageData.hash).toBe(msgHash);
        resolveUri({ data: { uri: "lxmf://late-uri" } });
        await openPromise;
        expect(wrapper.vm.rawMessageData.raw_uri).toBe("lxmf://late-uri");
    });

    it("showRawMessage does not throw for items without lxmf_message", async () => {
        const wrapper = mountConversationViewer();
        await expect(wrapper.vm.showRawMessage({})).resolves.toBeUndefined();
        expect(wrapper.vm.isRawMessageModalOpen).toBe(false);
    });

    it("showRawMessage skips the uri request for incoming messages", async () => {
        const peer = "a".repeat(32);
        const msgHash = "b".repeat(32);
        axiosMock.get.mockImplementation(() => Promise.resolve({ data: {} }));
        const wrapper = mountConversationViewer({
            selectedPeer: { destination_hash: peer, display_name: "Peer" },
            myLxmfAddressHash: "c".repeat(32),
        });
        let guard = 0;
        while (wrapper.vm.initialLoadActive && guard < 200) {
            await flushPromises();
            await wrapper.vm.$nextTick();
            guard += 1;
        }
        const getCallsBefore = axiosMock.get.mock.calls.length;
        await wrapper.vm.showRawMessage({
            lxmf_message: {
                hash: msgHash,
                source_hash: "d".repeat(32),
                destination_hash: peer,
                is_incoming: true,
                state: "delivered",
                method: "direct",
                content: "hi",
                fields: {},
                id: 43,
            },
        });
        expect(wrapper.vm.isRawMessageModalOpen).toBe(true);
        expect(wrapper.vm.rawMessageData.raw_uri).toBeUndefined();
        const callsDuringRaw = axiosMock.get.mock.calls.slice(getCallsBefore);
        expect(callsDuringRaw.some((c) => String(c[0]).includes("/uri"))).toBe(false);
    });

    it("showRawMessage skips the uri request for inbound items without is_incoming", async () => {
        const peer = "a".repeat(32);
        axiosMock.get.mockImplementation(() => Promise.resolve({ data: {} }));
        const wrapper = mountConversationViewer({
            selectedPeer: { destination_hash: peer, display_name: "Peer" },
            myLxmfAddressHash: "c".repeat(32),
        });
        let guard = 0;
        while (wrapper.vm.initialLoadActive && guard < 200) {
            await flushPromises();
            await wrapper.vm.$nextTick();
            guard += 1;
        }
        const getCallsBefore = axiosMock.get.mock.calls.length;
        // Event payloads can drop is_incoming. Is_outbound=false and a peer
        // source_hash must still keep the doomed request from firing.
        await wrapper.vm.showRawMessage({
            is_outbound: false,
            lxmf_message: {
                hash: "b".repeat(32),
                source_hash: peer,
                destination_hash: "c".repeat(32),
                state: "delivered",
                method: "direct",
                content: "hi",
                fields: {},
                id: 44,
            },
        });
        expect(wrapper.vm.isRawMessageModalOpen).toBe(true);
        const callsDuringRaw = axiosMock.get.mock.calls.slice(getCallsBefore);
        expect(callsDuringRaw.some((c) => String(c[0]).includes("/uri"))).toBe(false);
    });

    it("showRawMessage skips the uri request for pending outbound placeholders", async () => {
        const peer = "a".repeat(32);
        axiosMock.get.mockImplementation(() => Promise.resolve({ data: {} }));
        const wrapper = mountConversationViewer({
            selectedPeer: { destination_hash: peer, display_name: "Peer" },
            myLxmfAddressHash: "c".repeat(32),
        });
        let guard = 0;
        while (wrapper.vm.initialLoadActive && guard < 200) {
            await flushPromises();
            await wrapper.vm.$nextTick();
            guard += 1;
        }
        const getCallsBefore = axiosMock.get.mock.calls.length;
        await wrapper.vm.showRawMessage({
            lxmf_message: {
                hash: "pending-1234abcd",
                source_hash: "c".repeat(32),
                destination_hash: peer,
                state: "sending",
                method: "direct",
                content: "queued",
                fields: {},
            },
        });
        expect(wrapper.vm.isRawMessageModalOpen).toBe(true);
        const callsDuringRaw = axiosMock.get.mock.calls.slice(getCallsBefore);
        expect(callsDuringRaw.some((c) => String(c[0]).includes("/uri"))).toBe(false);
    });

    it("isMessageBodyTooLargeForDisplay is true only above display limit", () => {
        const wrapper = mountConversationViewer();
        const atLimit = { lxmf_message: { content: "x".repeat(MESSAGE_BODY_MAX_DISPLAY_CHARS) } };
        const over = { lxmf_message: { content: "x".repeat(MESSAGE_BODY_MAX_DISPLAY_CHARS + 1) } };
        expect(wrapper.vm.isMessageBodyTooLargeForDisplay(atLimit)).toBe(false);
        expect(wrapper.vm.isMessageBodyTooLargeForDisplay(over)).toBe(true);
    });

    it("rawMessageJsonPreviewPretty replaces huge content for JSON details", async () => {
        const wrapper = mountConversationViewer();
        const huge = "z".repeat(MESSAGE_BODY_MAX_DISPLAY_CHARS + 5000);
        await wrapper.setData({
            rawMessageData: { id: 1, content: huge, hash: "b".repeat(32) },
        });
        const s = wrapper.vm.rawMessageJsonPreviewPretty;
        expect(s).not.toContain(huge);
        expect(s).toContain("Omitted");
        expect(s).toContain(String(huge.length));
    });

    it("adds multiple images and renders previews", async () => {
        const wrapper = mountConversationViewer();

        const image1 = new File([""], "image1.png", { type: "image/png" });
        const image2 = new File([""], "image2.png", { type: "image/png" });

        await wrapper.vm.onImageSelected(image1);
        await wrapper.vm.onImageSelected(image2);

        expect(wrapper.vm.newMessageImages).toHaveLength(2);
        expect(wrapper.vm.newMessageImageUrls).toHaveLength(2);

        // Check if previews are rendered
        const previews = wrapper.findAll("img");
        expect(previews).toHaveLength(2);
    });

    it("removes an image attachment", async () => {
        const wrapper = mountConversationViewer();

        const image1 = new File([""], "image1.png", { type: "image/png" });
        await wrapper.vm.onImageSelected(image1);

        expect(wrapper.vm.newMessageImages).toHaveLength(1);

        await wrapper.vm.removeImageAttachment(0);
        expect(wrapper.vm.newMessageImages).toHaveLength(0);
    });

    it("sends multiple images as separate messages", async () => {
        const wrapper = mountConversationViewer();
        wrapper.vm.peerPathSnapshot = {
            path: { hops: 1 },
            path_stale: false,
            path_unresponsive: false,
        };
        wrapper.vm.newMessageText = "Hello";

        const image1 = new File([""], "image1.png", { type: "image/png" });
        const image2 = new File([""], "image2.png", { type: "image/png" });

        // Mock arrayBuffer for files
        image1.arrayBuffer = vi.fn(() => Promise.resolve(new ArrayBuffer(8)));
        image2.arrayBuffer = vi.fn(() => Promise.resolve(new ArrayBuffer(8)));

        await wrapper.vm.onImageSelected(image1);
        await wrapper.vm.onImageSelected(image2);

        axiosMock.post.mockImplementation((url) => {
            if (typeof url === "string" && (url.includes("/request-path") || url.includes("/drop-path"))) {
                return Promise.resolve({ data: {} });
            }
            return Promise.resolve({ data: { lxmf_message: { hash: "mock-hash" } } });
        });

        await wrapper.vm.sendMessage();
        await vi.waitFor(() => {
            const sendCalls = axiosMock.post.mock.calls.filter((c) => c[0] === "/api/v1/lxmf-messages/send");
            expect(sendCalls.length).toBe(2);
        });

        const sendCalls = axiosMock.post.mock.calls.filter((c) => c[0] === "/api/v1/lxmf-messages/send");
        expect(sendCalls.length).toBe(2);

        expect(sendCalls[0][1]).toEqual(
            expect.objectContaining({
                lxmf_message: expect.objectContaining({
                    content: "Hello",
                }),
            })
        );

        expect(sendCalls[1][1]).toEqual(
            expect.objectContaining({
                lxmf_message: expect.objectContaining({
                    content: "",
                }),
            })
        );
    });

    it("auto-loads audio attachments on mount", async () => {
        const chatItems = [
            {
                lxmf_message: {
                    hash: "audio-hash",
                    fields: {
                        audio: { audio_mode: 0x10, audio_bytes: "base64-data" },
                    },
                },
            },
        ];

        axiosMock.get.mockImplementation((url) => {
            if (String(url).includes("/audio")) {
                return Promise.resolve({ data: new ArrayBuffer(8) });
            }
            return Promise.resolve({
                data: {
                    lxmf_messages: chatItems.map((i) => ({
                        ...i.lxmf_message,
                        source_hash: "test-hash",
                        destination_hash: "my-hash",
                    })),
                },
            });
        });

        const wrapper = mountConversationViewer({
            conversations: [],
        });

        await vi.waitFor(() => expect(axiosMock.get).toHaveBeenCalled());
        await new Promise((resolve) => setTimeout(resolve, 150));

        await vi.waitFor(() =>
            expect(axiosMock.get).toHaveBeenCalledWith(expect.stringContaining("/audio"), expect.any(Object))
        );
    });

    it("merges newer messages after painting a stashed first page", async () => {
        // Reproduces: send message, navigate away, reopen inside the stash
        // TTL. The viewer must not stay on the cached page forever.
        const peerHash = "test-hash";
        stashConversationFirstPage(peerHash, {
            lxmf_messages: [
                {
                    hash: "m-old",
                    content: "old",
                    source_hash: peerHash,
                    destination_hash: "my-hash",
                    timestamp: 1000,
                },
            ],
        });
        axiosMock.get.mockImplementation((url) => {
            if (url.includes("/lxmf-messages/conversation/")) {
                return Promise.resolve({
                    data: {
                        lxmf_messages: [
                            {
                                hash: "m-new",
                                content: "new",
                                source_hash: peerHash,
                                destination_hash: "my-hash",
                                timestamp: 2000,
                            },
                            {
                                hash: "m-old",
                                content: "old",
                                source_hash: peerHash,
                                destination_hash: "my-hash",
                                timestamp: 1000,
                            },
                        ],
                    },
                });
            }
            if (url.includes("/path")) return Promise.resolve({ data: { path: [] } });
            if (url.includes("/stamp-info")) return Promise.resolve({ data: { stamp_info: {} } });
            if (url.includes("/signal-metrics")) return Promise.resolve({ data: { signal_metrics: {} } });
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountConversationViewer();
        await vi.waitFor(() => {
            const hashes = wrapper.vm.chatItems.map((c) => c.lxmf_message?.hash);
            expect(hashes).toContain("m-new");
            expect(hashes).toContain("m-old");
        });
        wrapper.unmount();
    });

    it("restashes the resynced first page, not the consumed stale snapshot", async () => {
        const peerHash = "test-hash";
        const stale = { hash: "m-stale", source_hash: peerHash, destination_hash: "my-hash", timestamp: 1 };
        const fresh = { hash: "m-fresh", source_hash: peerHash, destination_hash: "my-hash", timestamp: 2 };
        stashConversationFirstPage(peerHash, { lxmf_messages: [stale] });
        axiosMock.get.mockImplementation((url) => {
            if (url.includes("/lxmf-messages/conversation/")) {
                return Promise.resolve({ data: { lxmf_messages: [fresh, stale] } });
            }
            if (url.includes("/path")) return Promise.resolve({ data: { path: [] } });
            if (url.includes("/stamp-info")) return Promise.resolve({ data: { stamp_info: {} } });
            if (url.includes("/signal-metrics")) return Promise.resolve({ data: { signal_metrics: {} } });
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountConversationViewer();
        await vi.waitFor(async () => {
            // loadPrevious consumed the stale stash. The soft resync must
            // have restashed the fresh response by now.
            const entry = takeConversationPrefetch(peerHash);
            expect(entry).not.toBeNull();
            const res = await entry;
            expect(res.data.lxmf_messages.map((m) => m.hash)).toEqual(["m-fresh", "m-stale"]);
        });
        wrapper.unmount();
    });

    it("shows retry button in context menu for failed outbound messages", async () => {
        const wrapper = mountConversationViewer();
        const failedChatItem = {
            type: "lxmf_message",
            is_outbound: true,
            lxmf_message: {
                hash: "failed-hash",
                state: "failed",
                content: "failed message",
                destination_hash: "test-hash",
                source_hash: "my-hash",
                fields: {},
            },
        };
        wrapper.vm.chatItems = [failedChatItem];
        await wrapper.vm.$nextTick();

        wrapper.vm.messageContextMenu.chatItem = failedChatItem;
        wrapper.vm.messageContextMenu.show = true;
        await wrapper.vm.$nextTick();

        const retryInMenu = Array.from(document.body.querySelectorAll("button")).some((b) =>
            b.textContent.includes("messages.retry")
        );
        expect(retryInMenu).toBe(true);
    });

    it("does not show retry in context menu for delivered messages", async () => {
        const wrapper = mountConversationViewer();
        const deliveredItem = {
            type: "lxmf_message",
            is_outbound: true,
            lxmf_message: {
                hash: "delivered-hash",
                state: "delivered",
                content: "delivered message",
                destination_hash: "test-hash",
                source_hash: "my-hash",
                fields: {},
            },
        };
        wrapper.vm.chatItems = [deliveredItem];
        await wrapper.vm.$nextTick();

        wrapper.vm.messageContextMenu.chatItem = deliveredItem;
        wrapper.vm.messageContextMenu.show = true;
        await wrapper.vm.$nextTick();

        const retryButtons = wrapper.findAll("button").filter((b) => b.text().includes("messages.retry"));
        expect(retryButtons).toHaveLength(0);
    });

    it("canCancelOutboundSend is true while outbound message is still sending", () => {
        const wrapper = mountConversationViewer();
        const sendingItem = {
            type: "lxmf_message",
            is_outbound: true,
            lxmf_message: {
                hash: "sending-hash",
                state: "sending",
                progress: 12,
                content: "still going",
                destination_hash: "test-hash",
                source_hash: "my-hash",
                fields: {},
            },
        };
        expect(wrapper.vm.canCancelOutboundSend(sendingItem)).toBe(true);
        expect(wrapper.vm.canCancelOutboundSend({ ...sendingItem, is_outbound: false })).toBe(false);
    });

    it("cancelSendingMessage calls cancel API for in-flight outbound hash", async () => {
        const wrapper = mountConversationViewer();
        const sendingItem = {
            type: "lxmf_message",
            is_outbound: true,
            is_actions_expanded: true,
            lxmf_message: {
                hash: "aa".repeat(16),
                state: "sending",
                progress: 40,
                content: "cancel me",
                destination_hash: "test-hash",
                source_hash: "my-hash",
                fields: {},
            },
        };
        wrapper.vm.chatItems = [sendingItem];
        const hash = sendingItem.lxmf_message.hash;
        axiosMock.post.mockResolvedValueOnce({
            data: { lxmf_message: { ...sendingItem.lxmf_message, state: "cancelled" } },
        });

        await wrapper.vm.cancelSendingMessage(sendingItem);

        expect(axiosMock.post).toHaveBeenCalledWith(expect.stringContaining(`/lxmf-messages/${hash}/cancel`));
        expect(sendingItem.is_actions_expanded).toBe(false);
        expect(wrapper.vm.messageContextMenu.show).toBe(false);
    });

    it("cancelSendingMessage removes optimistic pending placeholder without API call", async () => {
        const wrapper = mountConversationViewer();
        await flushPromises();
        axiosMock.post.mockClear();
        const pendingItem = {
            type: "lxmf_message",
            is_outbound: true,
            lxmf_message: {
                hash: "pending-abc",
                state: "sending",
                content: "queued",
                destination_hash: "test-hash",
                source_hash: "my-hash",
                fields: {},
            },
        };
        wrapper.vm.chatItems = [pendingItem];

        await wrapper.vm.cancelSendingMessage(pendingItem);

        expect(axiosMock.post).not.toHaveBeenCalled();
        expect(wrapper.vm.chatItems.some((i) => i.lxmf_message?.hash === "pending-abc")).toBe(false);
    });

    it("downloadLxmfFileAttachment fetches attachment bytes and saves through DownloadUtils", async () => {
        const saveSpy = vi.spyOn(DownloadUtils, "downloadFromApiResponse").mockResolvedValue(undefined);

        const wrapper = mountConversationViewer();
        const hash = "ff".repeat(16);
        const chatItem = {
            type: "lxmf_message",
            is_outbound: false,
            lxmf_message: {
                hash,
                state: "delivered",
                content: "",
                destination_hash: "test-hash",
                source_hash: "peer-hash",
                fields: {
                    file_attachments: [{ file_name: "doc.pdf", file_size: 42 }],
                },
            },
        };

        axiosMock.get.mockResolvedValueOnce({
            data: new ArrayBuffer(3),
            headers: { "content-type": "application/pdf" },
        });

        await wrapper.vm.downloadLxmfFileAttachment(chatItem, 0);

        expect(axiosMock.get).toHaveBeenCalledWith(
            `/api/v1/lxmf-messages/attachment/${hash}/file`,
            expect.objectContaining({
                params: { file_index: 0 },
                responseType: "arraybuffer",
            })
        );
        expect(saveSpy).toHaveBeenCalledWith(expect.objectContaining({ data: expect.any(ArrayBuffer) }), "doc.pdf");
        saveSpy.mockRestore();
    });

    it("calls retrySendingMessage when retry context menu clicked", async () => {
        const wrapper = mountConversationViewer();
        const failedChatItem = {
            type: "lxmf_message",
            is_outbound: true,
            lxmf_message: {
                hash: "retry-hash",
                state: "failed",
                content: "retry me",
                destination_hash: "test-hash",
                source_hash: "my-hash",
                fields: {},
                reply_to_hash: null,
            },
        };

        axiosMock.post.mockResolvedValue({
            data: { lxmf_message: { hash: "new-hash", state: "outbound" } },
        });

        wrapper.vm.messageContextMenu.chatItem = failedChatItem;
        wrapper.vm.messageContextMenu.show = true;
        wrapper.vm.messageContextMenu.x = 0;
        wrapper.vm.messageContextMenu.y = 0;
        await wrapper.vm.$nextTick();

        const retryButtonEl = Array.from(document.body.querySelectorAll("button")).find((b) =>
            b.textContent.includes("messages.retry")
        );
        expect(retryButtonEl).toBeDefined();

        await wrapper.vm.retrySendingMessage(failedChatItem);
        expect(axiosMock.post).toHaveBeenCalledWith(expect.stringContaining("/lxmf-messages/retry-hash/resend"));
    });

    it("offers resend for a stale undelivered outbound message", async () => {
        const wrapper = mountConversationViewer();
        const stale = {
            type: "lxmf_message",
            is_outbound: true,
            lxmf_message: {
                hash: "stale-hash",
                state: "sent",
                content: "stuck",
                destination_hash: "test-hash",
                source_hash: "my-hash",
                fields: {},
                reply_to_hash: null,
                timestamp: Date.now() / 1000 - 10 * 60,
            },
        };

        expect(wrapper.vm.isOutboundResendable(stale)).toBe(true);

        axiosMock.post.mockResolvedValue({
            data: { lxmf_message: { hash: "new-hash", state: "outbound" } },
        });
        await wrapper.vm.retrySendingMessage(stale);
        expect(axiosMock.post).toHaveBeenCalledWith(expect.stringContaining("/lxmf-messages/stale-hash/resend"));
    });

    it("does not offer resend for delivered, rejected, or fresh sends", async () => {
        const wrapper = mountConversationViewer();
        const base = {
            type: "lxmf_message",
            is_outbound: true,
            lxmf_message: {
                hash: "h",
                content: "c",
                destination_hash: "test-hash",
                source_hash: "my-hash",
                fields: {},
                timestamp: Date.now() / 1000 - 10 * 60,
            },
        };

        for (const state of ["delivered", "rejected"]) {
            base.lxmf_message.state = state;
            expect(wrapper.vm.isOutboundResendable(base)).toBe(false);
        }

        base.lxmf_message.state = "sent";
        base.lxmf_message.timestamp = Date.now() / 1000;
        expect(wrapper.vm.isOutboundResendable(base)).toBe(false);

        for (const state of ["failed", "cancelled"]) {
            base.lxmf_message.state = state;
            expect(wrapper.vm.isOutboundResendable(base)).toBe(true);
        }

        base.is_outbound = false;
        base.lxmf_message.state = "failed";
        expect(wrapper.vm.isOutboundResendable(base)).toBe(false);
    });

    it("marks received messages as not outbound", async () => {
        const wrapper = mountConversationViewer();

        const incomingMessage = {
            hash: "incoming-hash",
            source_hash: "test-hash",
            destination_hash: "my-hash",
            content: "hello",
            state: "delivered",
            fields: {},
        };

        wrapper.vm.onLxmfMessageReceived(incomingMessage);

        const addedItem = wrapper.vm.chatItems.find((i) => i.lxmf_message?.hash === "incoming-hash");
        expect(addedItem).toBeDefined();
        expect(addedItem.is_outbound).toBe(false);
    });

    it("generates created_at from timestamp when missing", async () => {
        const wrapper = mountConversationViewer();

        const liveMsg = {
            hash: "live-hash",
            source_hash: "test-hash",
            destination_hash: "my-hash",
            content: "hello",
            state: "delivered",
            timestamp: 1700000000,
            fields: {},
        };

        wrapper.vm.onLxmfMessageReceived(liveMsg);

        const addedItem = wrapper.vm.chatItems.find((i) => i.lxmf_message?.hash === "live-hash");
        expect(addedItem.lxmf_message.created_at).toBe(new Date(1700000000 * 1000).toISOString());
    });

    it("converts unknown state to outbound for outgoing messages", async () => {
        const wrapper = mountConversationViewer();

        const outMsg = {
            hash: "out-hash",
            source_hash: "my-hash",
            destination_hash: "test-hash",
            content: "hello",
            state: "unknown",
            timestamp: 1700000000,
            fields: {},
        };

        wrapper.vm.onLxmfMessageCreated(outMsg);

        const addedItem = wrapper.vm.chatItems.find((i) => i.lxmf_message?.hash === "out-hash");
        expect(addedItem).toBeDefined();
        expect(addedItem.lxmf_message.state).toBe("outbound");
        expect(addedItem.is_outbound).toBe(true);
    });

    it("absorb response then created event do not double-insert the same outbound hash", async () => {
        const wrapper = mountConversationViewer();
        await flushPromises();
        const lxmfMessage = {
            hash: "same-outbound-hash",
            source_hash: "my-hash",
            destination_hash: "test-hash",
            content: "once",
            state: "sent",
            method: "opportunistic",
            timestamp: 1700000000,
            fields: {},
        };
        wrapper.vm._absorbOutboundSendResponse({ pendingHash: "pending-x", destinationHash: "test-hash" }, lxmfMessage);
        wrapper.vm.onLxmfMessageCreated(lxmfMessage);
        const matches = wrapper.vm.chatItems.filter((i) => i.lxmf_message?.hash === "same-outbound-hash");
        expect(matches).toHaveLength(1);
    });

    it("created event then absorb response still keep a single outbound bubble", async () => {
        const wrapper = mountConversationViewer();
        await flushPromises();
        const lxmfMessage = {
            hash: "same-outbound-hash-2",
            source_hash: "my-hash",
            destination_hash: "test-hash",
            content: "once",
            state: "sent",
            method: "opportunistic",
            timestamp: 1700000000,
            fields: {},
        };
        wrapper.vm.onLxmfMessageCreated(lxmfMessage);
        wrapper.vm._absorbOutboundSendResponse({ pendingHash: "pending-y", destinationHash: "test-hash" }, lxmfMessage);
        const matches = wrapper.vm.chatItems.filter((i) => i.lxmf_message?.hash === "same-outbound-hash-2");
        expect(matches).toHaveLength(1);
    });

    it("preserves unknown state for incoming messages", async () => {
        const wrapper = mountConversationViewer();

        const inMsg = {
            hash: "in-unknown-hash",
            source_hash: "test-hash",
            destination_hash: "my-hash",
            content: "hello",
            state: "unknown",
            timestamp: 1700000000,
            fields: {},
        };

        wrapper.vm.onLxmfMessageReceived(inMsg);

        const addedItem = wrapper.vm.chatItems.find((i) => i.lxmf_message?.hash === "in-unknown-hash");
        expect(addedItem.lxmf_message.state).toBe("unknown");
    });

    it("does not overwrite existing created_at", async () => {
        const wrapper = mountConversationViewer();

        const dbMsg = {
            hash: "db-hash",
            source_hash: "test-hash",
            destination_hash: "my-hash",
            content: "hello",
            state: "delivered",
            timestamp: 1700000000,
            created_at: "2023-11-14T22:13:20.000Z",
            fields: {},
        };

        wrapper.vm.onLxmfMessageReceived(dbMsg);

        const addedItem = wrapper.vm.chatItems.find((i) => i.lxmf_message?.hash === "db-hash");
        expect(addedItem.lxmf_message.created_at).toBe("2023-11-14T22:13:20.000Z");
    });

    it("uses theme outbound bubble: no inline background for default indigo config", () => {
        useConfigStore().config.message_outbound_bubble_color = "#4f46e5";
        const wrapper = mountConversationViewer();
        const chatItem = {
            type: "lxmf_message",
            is_outbound: true,
            lxmf_message: {
                hash: "h1",
                state: "delivered",
                content: "hi",
                destination_hash: "test-hash",
                source_hash: "my-hash",
                fields: {},
            },
        };
        const styles = wrapper.vm.bubbleStyles(chatItem);
        expect(styles["background-color"]).toBeUndefined();
        expect(wrapper.vm.outboundBubbleSurfaceClass(chatItem)).toContain("bg-sem-bubble-outbound/10");
        expect(wrapper.vm.isThemeOutboundBubble(chatItem)).toBe(true);
    });

    it("uses solid outbound bubble when custom color is set", () => {
        useConfigStore().config.message_outbound_bubble_color = "#ff0000";
        const wrapper = mountConversationViewer();
        const chatItem = {
            type: "lxmf_message",
            is_outbound: true,
            lxmf_message: {
                hash: "h2",
                state: "delivered",
                content: "hi",
                destination_hash: "test-hash",
                source_hash: "my-hash",
                fields: {},
            },
        };
        expect(wrapper.vm.bubbleStyles(chatItem)).toMatchObject({
            "background-color": "#ff0000",
            color: "#ffffff",
        });
        expect(wrapper.vm.outboundBubbleSurfaceClass(chatItem)).toBe("shadow-xs");
        expect(wrapper.vm.isThemeOutboundBubble(chatItem)).toBe(false);
    });

    it("applies waiting bubble color when pathfinding", () => {
        useConfigStore().config.message_waiting_bubble_color = "#ccddff";
        const wrapper = mountConversationViewer();
        const chatItem = {
            type: "lxmf_message",
            is_outbound: true,
            lxmf_message: {
                hash: "h-wait",
                state: "sending",
                content: "hi",
                destination_hash: "test-hash",
                source_hash: "my-hash",
                fields: {},
                _pendingPathfinding: true,
            },
        };
        expect(wrapper.vm.bubbleStyles(chatItem)).toMatchObject({
            "background-color": "#ccddff",
            color: "#111827",
        });
        expect(wrapper.vm.outboundBubbleSurfaceClass(chatItem)).toBe("");
    });

    it("uses theme waiting bubble vars when pathfinding with default gray", () => {
        useConfigStore().config.theme = "dark";
        useConfigStore().config.message_waiting_bubble_color = "#e5e7eb";
        const wrapper = mountConversationViewer();
        const chatItem = {
            type: "lxmf_message",
            is_outbound: true,
            lxmf_message: {
                hash: "h-wait-dark",
                state: "sending",
                content: "hi",
                destination_hash: "test-hash",
                source_hash: "my-hash",
                fields: {},
                _pendingPathfinding: true,
            },
        };
        expect(wrapper.vm.bubbleStyles(chatItem)).toMatchObject({
            "background-color": "var(--mc-bubble-waiting)",
            color: "var(--mc-bubble-waiting-text)",
        });
    });

    it("marks inbound messages with markdown-content--inbound for link styling", async () => {
        useConfigStore().config.message_outbound_bubble_color = "#4f46e5";
        const wrapper = mountConversationViewer();
        const chatItem = {
            type: "lxmf_message",
            is_outbound: false,
            lxmf_message: {
                hash: "in1",
                state: "delivered",
                content: "https://example.com",
                destination_hash: "my-hash",
                source_hash: "test-hash",
                fields: {},
            },
        };
        wrapper.vm.chatItems = [chatItem];
        await wrapper.vm.$nextTick();
        await vi.waitFor(() => {
            expect(wrapper.find(".markdown-content--inbound").exists()).toBe(true);
        });
    });

    it("sets reply state and includes reply_to_hash in sendMessage", async () => {
        const wrapper = mountConversationViewer();
        wrapper.vm.peerPathSnapshot = {
            path: { hops: 1 },
            path_stale: false,
            path_unresponsive: false,
        };
        const chatItem = {
            lxmf_message: { hash: "original-hash", content: "Original message" },
        };

        // Add to chatItems
        wrapper.vm.chatItems = [chatItem];

        await wrapper.vm.replyToMessage(chatItem);
        expect(wrapper.vm.replyingTo.lxmf_message.hash).toBe(chatItem.lxmf_message.hash);

        wrapper.vm.newMessageText = "My reply";
        axiosMock.post.mockImplementation((url) => {
            if (typeof url === "string" && (url.includes("/request-path") || url.includes("/drop-path"))) {
                return Promise.resolve({ data: {} });
            }
            return Promise.resolve({ data: { lxmf_message: { hash: "reply-hash" } } });
        });

        await wrapper.vm.sendMessage();
        await vi.waitFor(() => {
            expect(axiosMock.post).toHaveBeenCalledWith(
                "/api/v1/lxmf-messages/send",
                expect.objectContaining({
                    lxmf_message: expect.objectContaining({
                        content: "My reply",
                        reply_to_hash: "original-hash",
                    }),
                })
            );
        });
        expect(wrapper.vm.replyingTo).toBeNull();
    });

    describe("conversation history loading", () => {
        const deferredConversationGet = () => {
            const deferredResolvers = [];
            axiosMock.get.mockImplementation((url) => {
                if (url.includes("/lxmf-messages/conversation/")) {
                    return new Promise((resolve) => {
                        deferredResolvers.push(resolve);
                    });
                }
                if (url.includes("/path")) return Promise.resolve({ data: { path: [] } });
                if (url.includes("/stamp-info")) return Promise.resolve({ data: { stamp_info: {} } });
                if (url.includes("/signal-metrics")) return Promise.resolve({ data: { signal_metrics: {} } });
                if (url.includes("/contacts/check/")) return Promise.resolve({ data: {} });
                return Promise.resolve({ data: {} });
            });
            return deferredResolvers;
        };

        let inboundMsgId = 1000;
        const inboundFrom = (hash, content) => ({
            id: inboundMsgId++,
            hash: `msg-${hash.slice(0, 4)}-${content}`,
            source_hash: hash,
            destination_hash: "my-hash",
            content,
            state: "delivered",
            timestamp: 1700000000,
            fields: {},
        });

        it("loads the current peer after switching while a prior fetch was still in flight", async () => {
            const deferredResolvers = deferredConversationGet();

            const peerA = { destination_hash: "a".repeat(32), display_name: "A" };
            const peerB = { destination_hash: "b".repeat(32), display_name: "B" };

            const wrapper = mountConversationViewer({
                selectedPeer: peerA,
            });

            await vi.waitFor(() => expect(deferredResolvers.length).toBeGreaterThanOrEqual(1));

            await wrapper.setProps({ selectedPeer: peerB });
            await wrapper.vm.$nextTick();

            await vi.waitFor(() => expect(deferredResolvers.length).toBeGreaterThanOrEqual(2));

            deferredResolvers[0]({ data: { lxmf_messages: [] } });
            await wrapper.vm.$nextTick();
            await Promise.resolve();
            expect(wrapper.vm.chatItems).toHaveLength(0);

            deferredResolvers[1]({
                data: {
                    lxmf_messages: [inboundFrom("b".repeat(32), "hello")],
                },
            });
            await flushPromises();
            await vi.waitFor(() => expect(wrapper.vm.chatItems.length).toBe(1));
            expect(wrapper.vm.chatItems[0].lxmf_message.content).toBe("hello");
        });

        it("applies only the latest peer response when multiple requests resolve out of order", async () => {
            const deferredResolvers = deferredConversationGet();

            const peerA = { destination_hash: "a".repeat(32), display_name: "A" };
            const peerB = { destination_hash: "b".repeat(32), display_name: "B" };
            const peerC = { destination_hash: "c".repeat(32), display_name: "C" };

            const wrapper = mountConversationViewer({ selectedPeer: peerA });
            await vi.waitFor(() => expect(deferredResolvers.length).toBeGreaterThanOrEqual(1));

            await wrapper.setProps({ selectedPeer: peerB });
            await wrapper.vm.$nextTick();
            await vi.waitFor(() => expect(deferredResolvers.length).toBeGreaterThanOrEqual(2));

            await wrapper.setProps({ selectedPeer: peerC });
            await wrapper.vm.$nextTick();
            await vi.waitFor(() => expect(deferredResolvers.length).toBeGreaterThanOrEqual(3));

            deferredResolvers[0]({
                data: { lxmf_messages: [inboundFrom("a".repeat(32), "stale-a")] },
            });
            deferredResolvers[1]({
                data: { lxmf_messages: [inboundFrom("b".repeat(32), "stale-b")] },
            });
            await wrapper.vm.$nextTick();
            await Promise.resolve();
            expect(wrapper.vm.chatItems).toHaveLength(0);

            deferredResolvers[2]({
                data: { lxmf_messages: [inboundFrom("c".repeat(32), "current")] },
            });
            await vi.waitFor(() => expect(wrapper.vm.chatItems.length).toBe(1));
            expect(wrapper.vm.chatItems[0].lxmf_message.content).toBe("current");
        });

        it("does not start another page fetch while pagination is already in flight", async () => {
            const baseMsg = {
                id: 42,
                hash: "page1-msg",
                source_hash: "test-hash",
                destination_hash: "my-hash",
                content: "first page",
                state: "delivered",
                timestamp: 1700000000,
                fields: {},
            };
            axiosMock.get.mockImplementation((url) => {
                if (url.includes("/lxmf-messages/conversation/")) {
                    return Promise.resolve({ data: { lxmf_messages: [baseMsg] } });
                }
                if (url.includes("/path")) return Promise.resolve({ data: { path: [] } });
                if (url.includes("/stamp-info")) return Promise.resolve({ data: { stamp_info: {} } });
                if (url.includes("/signal-metrics")) return Promise.resolve({ data: { signal_metrics: {} } });
                if (url.includes("/contacts/check/")) return Promise.resolve({ data: {} });
                return Promise.resolve({ data: {} });
            });

            const wrapper = mountConversationViewer();
            await vi.waitFor(() => expect(wrapper.vm.chatItems.length).toBe(1));

            const conversationGets = () =>
                axiosMock.get.mock.calls.filter((c) => String(c[0]).includes("/lxmf-messages/conversation/"));
            const countBefore = conversationGets().length;

            wrapper.vm.isLoadingPrevious = true;
            await wrapper.vm.loadPrevious();

            expect(conversationGets().length).toBe(countBefore);
        });

        it("does not fetch when hasMorePrevious is already false", async () => {
            const wrapper = mountConversationViewer();
            await vi.waitFor(() => expect(wrapper.vm.chatItems.length).toBeGreaterThanOrEqual(0));

            const conversationGets = () =>
                axiosMock.get.mock.calls.filter((c) => String(c[0]).includes("/lxmf-messages/conversation/"));
            const countBefore = conversationGets().length;

            wrapper.vm.hasMorePrevious = false;
            wrapper.vm.chatItems = [
                {
                    type: "lxmf_message",
                    is_outbound: false,
                    lxmf_message: {
                        id: 10,
                        hash: "only-msg".padEnd(32, "0"),
                        source_hash: "test-hash",
                        destination_hash: "my-hash",
                        content: "hello",
                        state: "delivered",
                        timestamp: 1700000000,
                        fields: {},
                    },
                },
            ];
            await wrapper.vm.loadPrevious();
            expect(conversationGets().length).toBe(countBefore);
        });

        it("uses min loaded peer message id for pagination when telemetry-only rows are hidden from the list", async () => {
            const deferredResolvers = deferredConversationGet();
            const peerHash = "a".repeat(32);
            const wrapper = mountConversationViewer({
                selectedPeer: { destination_hash: peerHash, display_name: "A" },
            });
            await vi.waitFor(() => expect(deferredResolvers.length).toBeGreaterThanOrEqual(1));
            deferredResolvers[0]({ data: { lxmf_messages: [] } });
            await wrapper.vm.$nextTick();

            expect(wrapper.vm.showTelemetryInChat).toBe(false);

            wrapper.vm.chatItems = [
                {
                    type: "lxmf_message",
                    is_outbound: false,
                    lxmf_message: {
                        id: 100,
                        hash: "h100",
                        source_hash: peerHash,
                        destination_hash: "my-hash",
                        content: "",
                        state: "delivered",
                        timestamp: 1700000000,
                        fields: { commands: [{ "0x01": [1, true] }] },
                    },
                },
                {
                    type: "lxmf_message",
                    is_outbound: false,
                    lxmf_message: {
                        id: 200,
                        hash: "h200",
                        source_hash: peerHash,
                        destination_hash: "my-hash",
                        content: "hello",
                        state: "delivered",
                        timestamp: 1700000001,
                        fields: {},
                    },
                },
            ];
            await wrapper.vm.$nextTick();

            expect(wrapper.vm.selectedPeerChatItems).toHaveLength(1);
            expect(wrapper.vm.oldestMessageId).toBe(100);

            axiosMock.get.mockImplementation((url, config) => {
                if (url.includes("/lxmf-messages/conversation/")) {
                    expect(config.params.after_id).toBe(100);
                    return Promise.resolve({ data: { lxmf_messages: [] } });
                }
                if (url.includes("/path")) return Promise.resolve({ data: { path: [] } });
                if (url.includes("/stamp-info")) return Promise.resolve({ data: { stamp_info: {} } });
                if (url.includes("/signal-metrics")) return Promise.resolve({ data: { signal_metrics: {} } });
                if (url.includes("/contacts/check/")) return Promise.resolve({ data: {} });
                return Promise.resolve({ data: {} });
            });

            await wrapper.vm.loadPrevious();
        });
    });

    describe("compose draft persistence", () => {
        let draftStore;

        beforeEach(() => {
            draftStore = {};
            vi.stubGlobal("localStorage", {
                getItem: (key) => (Object.prototype.hasOwnProperty.call(draftStore, key) ? draftStore[key] : null),
                setItem: (key, value) => {
                    draftStore[key] = String(value);
                },
                removeItem: (key) => {
                    delete draftStore[key];
                },
            });
        });

        it("persists the previous peer draft in localStorage when switching peers", async () => {
            const peerA = { destination_hash: "a".repeat(32), display_name: "A" };
            const peerB = { destination_hash: "b".repeat(32), display_name: "B" };

            const wrapper = mountConversationViewer({ selectedPeer: peerA });
            await wrapper.vm.$nextTick();

            wrapper.vm.newMessageText = "draft for A";
            await wrapper.setProps({ selectedPeer: peerB });
            await wrapper.vm.$nextTick();

            const drafts = JSON.parse(draftStore["meshchat.drafts"] || "{}");
            expect(drafts["my-hash"]["a".repeat(32)]).toBe("draft for A");
        });

        it("loads the stored draft when opening a peer", async () => {
            draftStore["meshchat.drafts"] = JSON.stringify({
                "my-hash": {
                    ["b".repeat(32)]: "remembered",
                },
            });

            const wrapper = mountConversationViewer({
                selectedPeer: { destination_hash: "b".repeat(32), display_name: "B" },
            });
            await wrapper.vm.$nextTick();

            expect(wrapper.vm.newMessageText).toBe("remembered");
        });

        it("loads legacy flat drafts and re-saves under the active identity", async () => {
            draftStore["meshchat.drafts"] = JSON.stringify({
                ["b".repeat(32)]: "legacy",
            });

            const wrapper = mountConversationViewer({
                selectedPeer: { destination_hash: "b".repeat(32), display_name: "B" },
            });
            await wrapper.vm.$nextTick();
            expect(wrapper.vm.newMessageText).toBe("legacy");

            wrapper.vm.saveDraft("b".repeat(32));
            const drafts = JSON.parse(draftStore["meshchat.drafts"] || "{}");
            expect(drafts["my-hash"]["b".repeat(32)]).toBe("legacy");
            expect(drafts["b".repeat(32)]).toBeUndefined();
        });

        it("keeps drafts isolated per local identity hash", async () => {
            draftStore["meshchat.drafts"] = JSON.stringify({
                "identity-a": { ["p".repeat(32)]: "from-a" },
                "identity-b": { ["p".repeat(32)]: "from-b" },
            });

            const wrapper = mountConversationViewer({
                selectedPeer: { destination_hash: "p".repeat(32), display_name: "P" },
                config: { identity_hash: "identity-b" },
            });
            await wrapper.vm.$nextTick();
            expect(wrapper.vm.newMessageText).toBe("from-b");
        });

        it("does not load a legacy flat draft when identity-scoped buckets already exist", async () => {
            const peer = "p".repeat(32);
            draftStore["meshchat.drafts"] = JSON.stringify({
                "identity-a": { [peer]: "from-a" },
                [peer]: "legacy-flat",
            });

            const wrapper = mountConversationViewer({
                selectedPeer: { destination_hash: peer, display_name: "P" },
                config: { identity_hash: "identity-b" },
            });
            await wrapper.vm.$nextTick();
            expect(wrapper.vm.newMessageText).toBe("");
        });

        it("keeps in-progress compose under the previous identity when switching", async () => {
            const peer = "p".repeat(32);
            draftStore["meshchat.drafts"] = JSON.stringify({
                "identity-a": {},
                "identity-b": { [peer]: "from-b" },
            });

            const wrapper = mountConversationViewer({
                selectedPeer: { destination_hash: peer, display_name: "P" },
                config: { identity_hash: "identity-a" },
            });
            await wrapper.vm.$nextTick();
            wrapper.vm.newMessageText = "unsent-from-a";
            wrapper.vm.lastDraftIdentityKey = "identity-a";
            wrapper.vm.onIdentitySwitched({ identity_hash: "identity-b" });

            const drafts = JSON.parse(draftStore["meshchat.drafts"] || "{}");
            expect(drafts["identity-a"][peer]).toBe("unsent-from-a");
            expect(drafts["identity-b"][peer]).toBe("from-b");
            expect(wrapper.vm.newMessageText).toBe("from-b");
        });

        it("does not write the previous identity's compose into the new identity bucket", async () => {
            const peer = "q".repeat(32);
            draftStore["meshchat.drafts"] = JSON.stringify({
                "identity-a": { [peer]: "kept-a" },
                "identity-b": {},
            });

            const wrapper = mountConversationViewer({
                selectedPeer: { destination_hash: peer, display_name: "Q" },
                config: { identity_hash: "identity-b" },
            });
            await wrapper.vm.$nextTick();
            wrapper.vm.newMessageText = "typed-as-a";
            wrapper.vm.lastDraftIdentityKey = "identity-a";
            wrapper.vm.onIdentitySwitched({ identity_hash: "identity-b" });

            const drafts = JSON.parse(draftStore["meshchat.drafts"] || "{}");
            expect(drafts["identity-a"][peer]).toBe("typed-as-a");
            expect(drafts["identity-b"][peer]).toBeUndefined();
            expect(wrapper.vm.newMessageText).toBe("");
        });

        it("round-trips drafts for A then B then back to A", async () => {
            const peerA = { destination_hash: "a".repeat(32), display_name: "A" };
            const peerB = { destination_hash: "b".repeat(32), display_name: "B" };

            const wrapper = mountConversationViewer({ selectedPeer: peerA });
            await wrapper.vm.$nextTick();
            wrapper.vm.newMessageText = "text-a";
            await wrapper.setProps({ selectedPeer: peerB });
            await wrapper.vm.$nextTick();
            expect(wrapper.vm.newMessageText).toBe("");

            wrapper.vm.newMessageText = "text-b";
            await wrapper.setProps({ selectedPeer: peerA });
            await wrapper.vm.$nextTick();
            expect(wrapper.vm.newMessageText).toBe("text-a");

            await wrapper.setProps({ selectedPeer: peerB });
            await wrapper.vm.$nextTick();
            expect(wrapper.vm.newMessageText).toBe("text-b");
        });

        it("removes the draft key when saving an empty compose box for that peer", async () => {
            draftStore["meshchat.drafts"] = JSON.stringify({
                "my-hash": {
                    ["a".repeat(32)]: "will clear",
                },
            });

            const wrapper = mountConversationViewer({
                selectedPeer: { destination_hash: "a".repeat(32), display_name: "A" },
            });
            await wrapper.vm.$nextTick();

            wrapper.vm.newMessageText = "";
            wrapper.vm.saveDraft("a".repeat(32));

            const drafts = JSON.parse(draftStore["meshchat.drafts"] || "{}");
            expect(drafts["my-hash"]["a".repeat(32)]).toBeUndefined();
        });

        it("persists the current compose text when the component unmounts", async () => {
            const peer = { destination_hash: "a".repeat(32), display_name: "A" };
            const wrapper = mountConversationViewer({ selectedPeer: peer });
            await wrapper.vm.$nextTick();

            wrapper.vm.newMessageText = "save on leave";
            await wrapper.unmount();

            const drafts = JSON.parse(draftStore["meshchat.drafts"] || "{}");
            expect(drafts["my-hash"]["a".repeat(32)]).toBe("save on leave");
        });

        it("clears chat items and audio cache on identity-switched", async () => {
            const wrapper = mountConversationViewer({
                selectedPeer: { destination_hash: "a".repeat(32), display_name: "A" },
            });
            await wrapper.vm.$nextTick();
            wrapper.vm.chatItems = [{ lxmf_message: { hash: "deadbeef" } }];
            wrapper.vm.lxmfMessageAudioAttachmentCache = { x: "blob:fake" };
            const clearSpy = vi.spyOn(wrapper.vm, "clearAudioAttachmentCache");
            const loadSpy = vi.spyOn(wrapper.vm, "initialLoad").mockResolvedValue(undefined);

            wrapper.vm.onIdentitySwitched();

            expect(wrapper.vm.chatItems).toEqual([]);
            expect(clearSpy).toHaveBeenCalled();
            expect(loadSpy).toHaveBeenCalled();
        });

        it("offs identity-switched when the viewer unmounts", async () => {
            const wrapper = mountConversationViewer({
                selectedPeer: { destination_hash: "a".repeat(32), display_name: "A" },
            });
            await wrapper.vm.$nextTick();
            wrapper.unmount();
            expect(GlobalEmitter.off).toHaveBeenCalledWith("identity-switched", expect.any(Function));
        });
    });

    describe("message visibility and empty bubble prevention", () => {
        const makeChatItem = (overrides = {}) => ({
            type: "lxmf_message",
            is_outbound: false,
            lxmf_message: {
                hash: `hash-${Math.random().toString(36).slice(2, 10)}`,
                state: "delivered",
                content: "",
                destination_hash: "my-hash",
                source_hash: "test-hash",
                fields: {},
                timestamp: 1700000000,
                created_at: "2023-11-14T22:13:20.000Z",
                ...overrides,
            },
        });

        describe("hasRenderableContent", () => {
            it("returns true for message with text content", () => {
                const wrapper = mountConversationViewer();
                expect(wrapper.vm.hasRenderableContent({ content: "hello", fields: {} })).toBe(true);
            });

            it("returns true for whitespace-padded text", () => {
                const wrapper = mountConversationViewer();
                expect(wrapper.vm.hasRenderableContent({ content: "  hi  ", fields: {} })).toBe(true);
            });

            it("returns false for empty string content and no fields", () => {
                const wrapper = mountConversationViewer();
                expect(wrapper.vm.hasRenderableContent({ content: "", fields: {} })).toBe(false);
            });

            it("returns false for whitespace-only content and no fields", () => {
                const wrapper = mountConversationViewer();
                expect(wrapper.vm.hasRenderableContent({ content: "   ", fields: {} })).toBe(false);
            });

            it("returns false for null content and no fields", () => {
                const wrapper = mountConversationViewer();
                expect(wrapper.vm.hasRenderableContent({ content: null, fields: {} })).toBe(false);
            });

            it("returns false for undefined content and no fields", () => {
                const wrapper = mountConversationViewer();
                expect(wrapper.vm.hasRenderableContent({ fields: {} })).toBe(false);
            });

            it("returns false for undefined fields", () => {
                const wrapper = mountConversationViewer();
                expect(wrapper.vm.hasRenderableContent({ content: "" })).toBe(false);
            });

            it("returns false for null fields", () => {
                const wrapper = mountConversationViewer();
                expect(wrapper.vm.hasRenderableContent({ content: "", fields: null })).toBe(false);
            });

            it("returns true for image field", () => {
                const wrapper = mountConversationViewer();
                expect(wrapper.vm.hasRenderableContent({ content: "", fields: { image: { image_type: "png" } } })).toBe(
                    true
                );
            });

            it("returns true for audio field", () => {
                const wrapper = mountConversationViewer();
                expect(wrapper.vm.hasRenderableContent({ content: "", fields: { audio: { audio_mode: 0x10 } } })).toBe(
                    true
                );
            });

            it("returns true for file attachments", () => {
                const wrapper = mountConversationViewer();
                expect(
                    wrapper.vm.hasRenderableContent({
                        content: "",
                        fields: { file_attachments: [{ file_name: "doc.pdf" }] },
                    })
                ).toBe(true);
            });

            it("returns true for telemetry", () => {
                const wrapper = mountConversationViewer();
                expect(
                    wrapper.vm.hasRenderableContent({
                        content: "",
                        fields: { telemetry: { location: { latitude: 0, longitude: 0 } } },
                    })
                ).toBe(true);
            });

            it("returns true for telemetry stream", () => {
                const wrapper = mountConversationViewer();
                expect(wrapper.vm.hasRenderableContent({ content: "", fields: { telemetry_stream: [{}] } })).toBe(true);
            });

            it("returns true for location request command", () => {
                const wrapper = mountConversationViewer();
                expect(
                    wrapper.vm.hasRenderableContent({
                        content: "",
                        fields: { commands: [{ "0x01": true }] },
                    })
                ).toBe(true);
            });

            it("returns true for location request via string key '1'", () => {
                const wrapper = mountConversationViewer();
                expect(
                    wrapper.vm.hasRenderableContent({
                        content: "",
                        fields: { commands: [{ 1: true }] },
                    })
                ).toBe(true);
            });

            it("returns false for commands with no location request", () => {
                const wrapper = mountConversationViewer();
                expect(
                    wrapper.vm.hasRenderableContent({
                        content: "",
                        fields: { commands: [{ "0x99": true }] },
                    })
                ).toBe(false);
            });

            it("returns false for empty commands array", () => {
                const wrapper = mountConversationViewer();
                expect(wrapper.vm.hasRenderableContent({ content: "", fields: { commands: [] } })).toBe(false);
            });

            it("returns false for unknown/unsupported fields only", () => {
                const wrapper = mountConversationViewer();
                expect(
                    wrapper.vm.hasRenderableContent({
                        content: "",
                        fields: { some_future_field: { data: 42 }, another_unknown: "value" },
                    })
                ).toBe(false);
            });
        });

        describe("isImageOnlyMessage", () => {
            it("returns true for image with no text", () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({ fields: { image: { image_type: "png" } } });
                expect(wrapper.vm.isImageOnlyMessage(item)).toBe(true);
            });

            it("returns true for image with null content", () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({ content: null, fields: { image: { image_type: "jpg" } } });
                expect(wrapper.vm.isImageOnlyMessage(item)).toBe(true);
            });

            it("returns true for image with whitespace-only content", () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({ content: "   ", fields: { image: { image_type: "png" } } });
                expect(wrapper.vm.isImageOnlyMessage(item)).toBe(true);
            });

            it("returns true for image with auto-generated filename caption", () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({
                    content: "photo_2024.jpg",
                    fields: { image: { image_type: "jpg" } },
                });
                expect(wrapper.vm.isImageOnlyMessage(item)).toBe(true);
            });

            it("returns false for image with real text caption", () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({
                    content: "Look at this sunset!",
                    fields: { image: { image_type: "jpg" } },
                });
                expect(wrapper.vm.isImageOnlyMessage(item)).toBe(false);
            });

            it("returns false for image with reply", () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({
                    reply_to_hash: "abc123",
                    fields: { image: { image_type: "png" } },
                });
                expect(wrapper.vm.isImageOnlyMessage(item)).toBe(false);
            });

            it("returns false for image + audio", () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({
                    fields: { image: { image_type: "png" }, audio: { audio_mode: 0x10 } },
                });
                expect(wrapper.vm.isImageOnlyMessage(item)).toBe(false);
            });

            it("returns false for image + file attachments", () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({
                    fields: {
                        image: { image_type: "png" },
                        file_attachments: [{ file_name: "data.csv" }],
                    },
                });
                expect(wrapper.vm.isImageOnlyMessage(item)).toBe(false);
            });

            it("returns false for image + telemetry", () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({
                    fields: {
                        image: { image_type: "png" },
                        telemetry: { location: { latitude: 1, longitude: 2 } },
                    },
                });
                expect(wrapper.vm.isImageOnlyMessage(item)).toBe(false);
            });

            it("returns false for image + telemetry stream", () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({
                    fields: { image: { image_type: "png" }, telemetry_stream: [{}] },
                });
                expect(wrapper.vm.isImageOnlyMessage(item)).toBe(false);
            });

            it("returns false for image + location request command", () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({
                    fields: { image: { image_type: "png" }, commands: [{ "0x01": true }] },
                });
                expect(wrapper.vm.isImageOnlyMessage(item)).toBe(false);
            });

            it("returns false when there is no image", () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({ content: "just text", fields: {} });
                expect(wrapper.vm.isImageOnlyMessage(item)).toBe(false);
            });

            it("returns true for outbound image-only", () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({
                    source_hash: "my-hash",
                    destination_hash: "test-hash",
                    fields: { image: { image_type: "png" } },
                });
                item.is_outbound = true;
                expect(wrapper.vm.isImageOnlyMessage(item)).toBe(true);
            });
        });

        describe("selectedPeerChatItems filtering", () => {
            it("filters out messages with no renderable content", async () => {
                const wrapper = mountConversationViewer();
                wrapper.vm.chatItems = [
                    makeChatItem({ content: "visible" }),
                    makeChatItem({ content: "", fields: {} }),
                    makeChatItem({ content: "", fields: { some_unknown: true } }),
                ];
                await wrapper.vm.$nextTick();

                expect(wrapper.vm.selectedPeerChatItems).toHaveLength(1);
                expect(wrapper.vm.selectedPeerChatItems[0].lxmf_message.content).toBe("visible");
            });

            it("keeps image-only messages visible", async () => {
                const wrapper = mountConversationViewer();
                wrapper.vm.chatItems = [makeChatItem({ fields: { image: { image_type: "png" } } })];
                await wrapper.vm.$nextTick();

                expect(wrapper.vm.selectedPeerChatItems).toHaveLength(1);
            });

            it("keeps audio-only messages visible", async () => {
                const wrapper = mountConversationViewer();
                wrapper.vm.chatItems = [makeChatItem({ fields: { audio: { audio_mode: 0x10 } } })];
                await wrapper.vm.$nextTick();

                expect(wrapper.vm.selectedPeerChatItems).toHaveLength(1);
            });

            it("keeps telemetry messages visible when showTelemetryInChat is true", async () => {
                const wrapper = mountConversationViewer();
                wrapper.vm.showTelemetryInChat = true;
                wrapper.vm.chatItems = [
                    makeChatItem({
                        fields: { telemetry: { location: { latitude: 0, longitude: 0 } } },
                    }),
                ];
                await wrapper.vm.$nextTick();

                expect(wrapper.vm.selectedPeerChatItems).toHaveLength(1);
            });

            it("filters out reactions", async () => {
                const wrapper = mountConversationViewer();
                wrapper.vm.chatItems = [makeChatItem({ content: "reaction", is_reaction: true })];
                await wrapper.vm.$nextTick();

                expect(wrapper.vm.selectedPeerChatItems).toHaveLength(0);
            });

            it("filters out empty messages even if state is delivered", async () => {
                const wrapper = mountConversationViewer();
                wrapper.vm.chatItems = [
                    makeChatItem({ content: "", fields: {}, state: "delivered" }),
                    makeChatItem({ content: null, fields: {}, state: "delivered" }),
                    makeChatItem({ content: "   ", fields: {}, state: "delivered" }),
                ];
                await wrapper.vm.$nextTick();

                expect(wrapper.vm.selectedPeerChatItems).toHaveLength(0);
            });

            it("filters out empty outbound messages", async () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({
                    content: "",
                    fields: {},
                    source_hash: "my-hash",
                    destination_hash: "test-hash",
                });
                item.is_outbound = true;
                wrapper.vm.chatItems = [item];
                await wrapper.vm.$nextTick();

                expect(wrapper.vm.selectedPeerChatItems).toHaveLength(0);
            });

            it("keeps file-only messages", async () => {
                const wrapper = mountConversationViewer();
                wrapper.vm.chatItems = [
                    makeChatItem({
                        fields: { file_attachments: [{ file_name: "readme.txt" }] },
                    }),
                ];
                await wrapper.vm.$nextTick();

                expect(wrapper.vm.selectedPeerChatItems).toHaveLength(1);
            });

            it("handles mixed visible and invisible messages correctly", async () => {
                const wrapper = mountConversationViewer();
                wrapper.vm.chatItems = [
                    makeChatItem({ content: "text message" }),
                    makeChatItem({ content: "", fields: {} }),
                    makeChatItem({ fields: { image: { image_type: "png" } } }),
                    makeChatItem({ content: "", fields: { weird_field: true } }),
                    makeChatItem({ fields: { audio: { audio_mode: 0x10 } } }),
                    makeChatItem({ content: "", fields: {} }),
                ];
                await wrapper.vm.$nextTick();

                expect(wrapper.vm.selectedPeerChatItems).toHaveLength(3);
            });
        });

        describe("image strip grouping", () => {
            it("groups 2+ consecutive image-only messages from same sender into imageGroup", async () => {
                const wrapper = mountConversationViewer();
                wrapper.vm.chatItems = [
                    makeChatItem({ hash: "img1", fields: { image: { image_type: "png" } } }),
                    makeChatItem({ hash: "img2", fields: { image: { image_type: "jpg" } } }),
                ];
                await wrapper.vm.$nextTick();

                const groups = wrapper.vm.selectedPeerChatDisplayGroups;
                expect(groups).toHaveLength(1);
                expect(groups[0].type).toBe("imageGroup");
                expect(groups[0].items).toHaveLength(2);
            });

            it("does not group a single image-only message", async () => {
                const wrapper = mountConversationViewer();
                wrapper.vm.chatItems = [makeChatItem({ hash: "solo-img", fields: { image: { image_type: "png" } } })];
                await wrapper.vm.$nextTick();

                const groups = wrapper.vm.selectedPeerChatDisplayGroups;
                expect(groups).toHaveLength(1);
                expect(groups[0].type).toBe("single");
            });

            it("does not merge images with real captions into strip", async () => {
                const wrapper = mountConversationViewer();
                wrapper.vm.chatItems = [
                    makeChatItem({
                        hash: "captioned1",
                        content: "Beautiful landscape",
                        fields: { image: { image_type: "png" } },
                    }),
                    makeChatItem({
                        hash: "captioned2",
                        content: "Another beautiful shot",
                        fields: { image: { image_type: "png" } },
                    }),
                ];
                await wrapper.vm.$nextTick();

                const groups = wrapper.vm.selectedPeerChatDisplayGroups;
                expect(groups).toHaveLength(2);
                expect(groups.every((g) => g.type === "single")).toBe(true);
            });

            it("groups images with filename captions into strip", async () => {
                const wrapper = mountConversationViewer();
                wrapper.vm.chatItems = [
                    makeChatItem({
                        hash: "fn1",
                        content: "photo_001.jpg",
                        fields: { image: { image_type: "jpg" } },
                    }),
                    makeChatItem({
                        hash: "fn2",
                        content: "photo_002.png",
                        fields: { image: { image_type: "png" } },
                    }),
                ];
                await wrapper.vm.$nextTick();

                const groups = wrapper.vm.selectedPeerChatDisplayGroups;
                expect(groups).toHaveLength(1);
                expect(groups[0].type).toBe("imageGroup");
            });

            it("does not merge images from different senders", async () => {
                const wrapper = mountConversationViewer();
                const inbound = makeChatItem({
                    hash: "in-img",
                    fields: { image: { image_type: "png" } },
                });
                inbound.is_outbound = false;
                const outbound = makeChatItem({
                    hash: "out-img",
                    source_hash: "my-hash",
                    destination_hash: "test-hash",
                    fields: { image: { image_type: "png" } },
                });
                outbound.is_outbound = true;
                wrapper.vm.chatItems = [inbound, outbound];
                await wrapper.vm.$nextTick();

                const groups = wrapper.vm.selectedPeerChatDisplayGroups;
                expect(groups).toHaveLength(2);
                expect(groups.every((g) => g.type === "single")).toBe(true);
            });

            it("does not merge failed images into strip", async () => {
                const wrapper = mountConversationViewer();
                wrapper.vm.chatItems = [
                    makeChatItem({
                        hash: "fail-img",
                        state: "failed",
                        fields: { image: { image_type: "png" } },
                    }),
                    makeChatItem({
                        hash: "ok-img",
                        fields: { image: { image_type: "png" } },
                    }),
                ];
                await wrapper.vm.$nextTick();

                const groups = wrapper.vm.selectedPeerChatDisplayGroups;
                expect(groups).toHaveLength(2);
                expect(groups.every((g) => g.type === "single")).toBe(true);
            });

            it("does not merge spam images into strip", async () => {
                const wrapper = mountConversationViewer();
                wrapper.vm.chatItems = [
                    makeChatItem({
                        hash: "spam-img",
                        is_spam: true,
                        fields: { image: { image_type: "png" } },
                    }),
                    makeChatItem({ hash: "ok-img2", fields: { image: { image_type: "png" } } }),
                ];
                await wrapper.vm.$nextTick();

                const groups = wrapper.vm.selectedPeerChatDisplayGroups;
                expect(groups).toHaveLength(2);
            });

            it("does not merge image with reply into strip", async () => {
                const wrapper = mountConversationViewer();
                wrapper.vm.chatItems = [
                    makeChatItem({
                        hash: "reply-img",
                        reply_to_hash: "some-hash",
                        fields: { image: { image_type: "png" } },
                    }),
                    makeChatItem({ hash: "plain-img", fields: { image: { image_type: "png" } } }),
                ];
                await wrapper.vm.$nextTick();

                const groups = wrapper.vm.selectedPeerChatDisplayGroups;
                expect(groups).toHaveLength(2);
            });

            it("caps image strip at 12 images", async () => {
                const wrapper = mountConversationViewer();
                const items = [];
                for (let i = 0; i < 15; i++) {
                    items.push(makeChatItem({ hash: `strip-${i}`, fields: { image: { image_type: "png" } } }));
                }
                wrapper.vm.chatItems = items;
                await wrapper.vm.$nextTick();

                const groups = wrapper.vm.selectedPeerChatDisplayGroups;
                const imgGroup = groups.find((g) => g.type === "imageGroup");
                expect(imgGroup).toBeDefined();
                expect(imgGroup.items.length).toBeLessThanOrEqual(12);
            });
        });

        describe("isLikelyMultiImagePlaceholderCaption", () => {
            let wrapper;
            beforeEach(() => {
                wrapper = mountConversationViewer();
            });

            it("recognizes standard image filenames", () => {
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("photo.jpg")).toBe(true);
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("IMG_20240101.png")).toBe(true);
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("screenshot.webp")).toBe(true);
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("image.heic")).toBe(true);
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("cat.gif")).toBe(true);
            });

            it("rejects non-image filenames", () => {
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("document.pdf")).toBe(false);
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("video.mp4")).toBe(false);
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("archive.zip")).toBe(false);
            });

            it("rejects normal text messages", () => {
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("hello world")).toBe(false);
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("check out this image")).toBe(false);
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("I sent you a .png file")).toBe(false);
            });

            it("rejects multiline text", () => {
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("photo.jpg\nmore text")).toBe(false);
            });

            it("rejects text with path separators", () => {
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("/home/user/photo.jpg")).toBe(false);
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("C:\\Users\\photo.jpg")).toBe(false);
            });

            it("rejects text with special characters", () => {
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("<script>photo.jpg")).toBe(false);
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("[photo].jpg")).toBe(false);
            });

            it("rejects null or empty", () => {
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption(null)).toBe(false);
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("")).toBe(false);
            });

            it("rejects very long strings", () => {
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("a".repeat(250) + ".png")).toBe(false);
            });

            it("handles edge case extensions", () => {
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("photo.jpeg")).toBe(true);
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("photo.JPEG")).toBe(true);
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("photo.PNG")).toBe(true);
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("photo.avif")).toBe(true);
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("photo.svg")).toBe(true);
                expect(wrapper.vm.isLikelyMultiImagePlaceholderCaption("photo.bmp")).toBe(true);
            });
        });

        describe("shouldHideAutoImageCaption", () => {
            it("hides filename caption on image message", () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({
                    content: "photo_2024.jpg",
                    fields: { image: { image_type: "jpg" } },
                });
                expect(wrapper.vm.shouldHideAutoImageCaption(item)).toBe(true);
            });

            it("does not hide real text on image message", () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({
                    content: "Here is the picture from yesterday",
                    fields: { image: { image_type: "jpg" } },
                });
                expect(wrapper.vm.shouldHideAutoImageCaption(item)).toBe(false);
            });

            it("does not hide anything on non-image message", () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({ content: "photo.jpg", fields: {} });
                expect(wrapper.vm.shouldHideAutoImageCaption(item)).toBe(false);
            });

            it("does not hide empty content", () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({
                    content: "",
                    fields: { image: { image_type: "png" } },
                });
                expect(wrapper.vm.shouldHideAutoImageCaption(item)).toBe(false);
            });
        });

        describe("edge cases with multiple field combinations", () => {
            it("image + text shows bubble (not image-only)", async () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({
                    content: "Check this out",
                    fields: { image: { image_type: "png" } },
                });
                wrapper.vm.chatItems = [item];
                await wrapper.vm.$nextTick();

                expect(wrapper.vm.selectedPeerChatItems).toHaveLength(1);
                expect(wrapper.vm.isImageOnlyMessage(wrapper.vm.selectedPeerChatItems[0])).toBe(false);
            });

            it("audio + text renders and is not image-only", () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({
                    content: "Listen to this",
                    fields: { audio: { audio_mode: 0x10 } },
                });
                expect(wrapper.vm.hasRenderableContent(item.lxmf_message)).toBe(true);
                expect(wrapper.vm.isImageOnlyMessage(item)).toBe(false);
            });

            it("file attachment with no text still shows", () => {
                const wrapper = mountConversationViewer();
                const msg = { content: "", fields: { file_attachments: [{ file_name: "a.zip" }] } };
                expect(wrapper.vm.hasRenderableContent(msg)).toBe(true);
            });

            it("telemetry with text still shows", () => {
                const wrapper = mountConversationViewer();
                const msg = {
                    content: "My location",
                    fields: { telemetry: { location: { latitude: 0, longitude: 0 } } },
                };
                expect(wrapper.vm.hasRenderableContent(msg)).toBe(true);
            });

            it("image + audio + text is renderable but not image-only", () => {
                const wrapper = mountConversationViewer();
                const item = makeChatItem({
                    content: "multimedia",
                    fields: {
                        image: { image_type: "png" },
                        audio: { audio_mode: 0x10 },
                    },
                });
                expect(wrapper.vm.hasRenderableContent(item.lxmf_message)).toBe(true);
                expect(wrapper.vm.isImageOnlyMessage(item)).toBe(false);
            });

            it("message with only unknown future fields is hidden", async () => {
                const wrapper = mountConversationViewer();
                wrapper.vm.chatItems = [
                    makeChatItem({
                        content: "",
                        fields: { future_feature: { data: "something" } },
                    }),
                ];
                await wrapper.vm.$nextTick();

                expect(wrapper.vm.selectedPeerChatItems).toHaveLength(0);
            });

            it("message with multiple unknown fields is hidden", async () => {
                const wrapper = mountConversationViewer();
                wrapper.vm.chatItems = [
                    makeChatItem({
                        content: "",
                        fields: {
                            sticker: { pack: "animals", id: 3 },
                            icon_appearance: { theme: "dark" },
                        },
                    }),
                ];
                await wrapper.vm.$nextTick();

                expect(wrapper.vm.selectedPeerChatItems).toHaveLength(0);
            });

            it("message with empty fields object is hidden", async () => {
                const wrapper = mountConversationViewer();
                wrapper.vm.chatItems = [makeChatItem({ content: "", fields: {} })];
                await wrapper.vm.$nextTick();

                expect(wrapper.vm.selectedPeerChatItems).toHaveLength(0);
            });
        });
    });

    describe("android native wav attachment gate", () => {
        afterEach(() => {
            delete window.MeshChatXAndroid;
        });

        it("prefers isNativeWavAttachmentAvailable when present", () => {
            window.MeshChatXAndroid = {
                getPlatform: () => "android",
                startNativeWavAttachment: vi.fn(),
                isNativeWavAttachmentAvailable: () => true,
                isNativePcmAudioAvailable: () => false,
            };
            const wrapper = mountConversationViewer();
            expect(wrapper.vm.androidNativeWavAttachmentAllowed()).toBe(true);
        });

        it("falls back to isNativePcmAudioAvailable when wav-specific method is absent", () => {
            window.MeshChatXAndroid = {
                getPlatform: () => "android",
                startNativeWavAttachment: vi.fn(),
                isNativePcmAudioAvailable: () => true,
            };
            const wrapper = mountConversationViewer();
            expect(wrapper.vm.androidNativeWavAttachmentAllowed()).toBe(true);
        });

        it("is false when isNativeWavAttachmentAvailable returns false", () => {
            window.MeshChatXAndroid = {
                getPlatform: () => "android",
                startNativeWavAttachment: vi.fn(),
                isNativeWavAttachmentAvailable: () => false,
                isNativePcmAudioAvailable: () => true,
            };
            const wrapper = mountConversationViewer();
            expect(wrapper.vm.androidNativeWavAttachmentAllowed()).toBe(false);
        });

        it("is false without startNativeWavAttachment", () => {
            window.MeshChatXAndroid = {
                getPlatform: () => "android",
            };
            const wrapper = mountConversationViewer();
            expect(wrapper.vm.androidNativeWavAttachmentAllowed()).toBe(false);
        });
    });

    describe("outbound pending placeholder dedupe", () => {
        it("removes all pending placeholders for a peer when the real message is created", () => {
            const wrapper = mountConversationViewer();
            wrapper.vm.chatItems = [
                {
                    type: "lxmf_message",
                    is_outbound: true,
                    lxmf_message: {
                        hash: "pending-1",
                        content: "hello",
                        destination_hash: "test-hash",
                        state: "sending",
                        _pendingPathfinding: true,
                    },
                },
                {
                    type: "lxmf_message",
                    is_outbound: true,
                    lxmf_message: {
                        hash: "pending-2",
                        content: "hello",
                        destination_hash: "TEST-HASH",
                        state: "sending",
                    },
                },
            ];

            wrapper.vm.onLxmfMessageCreated({
                hash: "real-hash",
                content: "hello",
                destination_hash: "test-hash",
                source_hash: "my-hash",
                state: "sending",
            });

            expect(wrapper.vm.chatItems).toHaveLength(1);
            expect(wrapper.vm.chatItems[0].lxmf_message.hash).toBe("real-hash");
        });

        it("hides pending bubbles when a matching real outbound message is already loaded", () => {
            const wrapper = mountConversationViewer();
            wrapper.vm.chatItems = [
                {
                    type: "lxmf_message",
                    is_outbound: true,
                    lxmf_message: {
                        hash: "real-hash",
                        content: "hello",
                        destination_hash: "test-hash",
                        source_hash: "my-hash",
                        state: "failed",
                    },
                },
                {
                    type: "lxmf_message",
                    is_outbound: true,
                    lxmf_message: {
                        hash: "pending-1",
                        content: "hello",
                        destination_hash: "test-hash",
                        source_hash: "my-hash",
                        state: "sending",
                        _pendingPathfinding: true,
                    },
                },
            ];

            const visible = wrapper.vm.selectedPeerChatItems;
            expect(visible).toHaveLength(1);
            expect(visible[0].lxmf_message.hash).toBe("real-hash");
        });

        it("reconciles pending placeholders after loading conversation history", () => {
            const wrapper = mountConversationViewer();
            wrapper.vm.chatItems = [
                {
                    type: "lxmf_message",
                    is_outbound: true,
                    lxmf_message: {
                        hash: "real-hash",
                        content: "hello",
                        destination_hash: "test-hash",
                        source_hash: "my-hash",
                        state: "failed",
                    },
                },
                {
                    type: "lxmf_message",
                    is_outbound: true,
                    lxmf_message: {
                        hash: "pending-1",
                        content: "hello",
                        destination_hash: "test-hash",
                        source_hash: "my-hash",
                        state: "sending",
                    },
                },
            ];

            wrapper.vm.reconcileOutboundPendingPlaceholders();
            expect(wrapper.vm.chatItems).toHaveLength(1);
            expect(wrapper.vm.chatItems[0].lxmf_message.hash).toBe("real-hash");
        });
    });

    describe("paper message ingest bubble state", () => {
        it("marks the pending source bubble as ingested on success result", async () => {
            const store = {};
            vi.stubGlobal("localStorage", {
                getItem: (key) => (Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null),
                setItem: (key, value) => {
                    store[key] = String(value);
                },
                removeItem: (key) => {
                    delete store[key];
                },
            });
            const wrapper = mountConversationViewer();
            await flushPromises();
            const hash = "aa".repeat(16);
            wrapper.vm.pendingPaperIngests = { "req-1": hash };
            wrapper.vm.onLxmIngestUriResultEvent({ status: "success", request_id: "req-1" });
            expect(wrapper.vm.pendingPaperIngestMessageHash).toBeNull();
            expect(wrapper.vm.isPaperMessageIngested({ lxmf_message: { hash } })).toBe(true);
        });

        it("does not mark the bubble on warning or error ingest results", async () => {
            const store = {};
            vi.stubGlobal("localStorage", {
                getItem: (key) => (Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null),
                setItem: (key, value) => {
                    store[key] = String(value);
                },
                removeItem: (key) => {
                    delete store[key];
                },
            });
            const wrapper = mountConversationViewer();
            await flushPromises();
            const hash = "bb".repeat(16);
            wrapper.vm.pendingPaperIngests = { "req-2": hash };
            wrapper.vm.onLxmIngestUriResultEvent({ status: "warning", request_id: "req-2" });
            expect(wrapper.vm.isPaperMessageIngested({ lxmf_message: { hash } })).toBe(false);
            wrapper.vm.pendingPaperIngests = { "req-3": hash };
            wrapper.vm.onLxmIngestUriResultEvent({ status: "error", request_id: "req-3" });
            expect(wrapper.vm.isPaperMessageIngested({ lxmf_message: { hash } })).toBe(false);
        });
    });

    describe("chat window bounds", () => {
        const makeItem = (i) => ({ lxmf_message: { hash: `hash-${i}`, content: `msg-${i}` } });

        it("drops the oldest live items once the window exceeds MAX_CHAT_ITEMS", async () => {
            const wrapper = mountConversationViewer();
            await flushPromises();
            for (let i = 0; i < 2000; i++) {
                wrapper.vm.chatItems.push(makeItem(i));
            }
            wrapper.vm._pushChatItem(makeItem(2000));
            await wrapper.vm.$nextTick();
            await wrapper.vm.$nextTick();
            expect(wrapper.vm.chatItems.length).toBeLessThanOrEqual(2000);
            expect(wrapper.vm.chatItems.at(-1).lxmf_message.content).toBe("msg-2000");
            wrapper.unmount();
        });

        it("trims the newest tail during deep scroll-back and marks the window trimmed", async () => {
            const wrapper = mountConversationViewer();
            await flushPromises();
            for (let i = 0; i < 2500; i++) {
                wrapper.vm.chatItems.push(makeItem(i));
            }
            wrapper.vm._trimChatWindowTail();
            expect(wrapper.vm.chatItems.length).toBe(2000);
            expect(wrapper.vm.chatWindowTailTrimmed).toBe(true);
            expect(wrapper.vm.chatItems.at(-1).lxmf_message.content).toBe("msg-1999");
            wrapper.unmount();
        });

        it("reloads the latest page near the bottom after the tail was trimmed", async () => {
            const wrapper = mountConversationViewer();
            // flushPromises only drains microtasks, but initialLoad includes
            // rAF and real-time work. While it is still active the re-anchor
            // gate blocks by design, so wait for it to finish first.
            await vi.waitFor(() => expect(wrapper.vm.initialLoadActive).toBe(false), { timeout: 5000 });
            await flushPromises();
            const initialLoad = vi.spyOn(wrapper.vm, "initialLoad").mockImplementation(() => {});
            wrapper.vm.chatWindowTailTrimmed = true;
            wrapper.vm.onMessagesScroll({
                target: { scrollTop: 900, scrollHeight: 1000, clientHeight: 200 },
            });
            expect(initialLoad).toHaveBeenCalled();
            wrapper.unmount();
        });
    });

    describe("fresh inbound flow timers", () => {
        it("clears pending entrance timers on peer switch and unmount", async () => {
            vi.useFakeTimers();
            const wrapper = mountConversationViewer();
            await flushPromises();
            const handler = wrapper.vm.onSelectedPeerChatDisplayGroupsOldestFirstAugmentedWatch;
            const inbound = (key) => ({ key, chatItem: { is_outbound: false } });

            handler([inbound("g1")]);
            handler([inbound("g1"), inbound("g2")]);
            expect(wrapper.vm.freshInboundFlowKeys.has("g2")).toBe(true);
            expect(wrapper.vm._freshInboundFlowTimers.size).toBe(1);

            wrapper.vm._flowMsgListState.peerKey = "stale-peer";
            handler([inbound("h1")]);
            expect(wrapper.vm._freshInboundFlowTimers.size).toBe(0);
            expect(wrapper.vm.freshInboundFlowKeys.size).toBe(0);

            handler([inbound("h1"), inbound("h2")]);
            expect(wrapper.vm._freshInboundFlowTimers.size).toBe(1);
            wrapper.unmount();
            expect(wrapper.vm._freshInboundFlowTimers.size).toBe(0);
            vi.useRealTimers();
        });
    });
});
