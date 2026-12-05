import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ConversationViewer from "@/components/messages/ConversationViewer.vue";
import WebSocketConnection from "@/js/WebSocketConnection";
import DialogUtils from "@/js/DialogUtils";
import { useConfigStore } from "@/js/stores/configStore";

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

const PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function mountViewer() {
    return mount(ConversationViewer, {
        props: {
            selectedPeer: { destination_hash: "a".repeat(32), display_name: "Test Peer" },
            myLxmfAddressHash: "b".repeat(32),
            conversations: [],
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

function makeJob(overrides = {}) {
    return {
        destinationHash: "a".repeat(32),
        deliveryMethod: "direct",
        text: "hello",
        fields: {},
        images: [
            {
                image_type: "png",
                image_size: 70,
                image_bytes: PNG_B64,
                name: "pixel.png",
            },
        ],
        imagePreviewUrls: ["blob:preview"],
        replyToHash: null,
        replyQuotedContent: null,
        myLxmfAddressHash: "b".repeat(32),
        canOptimisticPending: true,
        cancelKey: "key",
        ...overrides,
    };
}

function sendPosts(wrapper) {
    return window.api.post.mock.calls.filter((call) => String(call[0]).includes("/lxmf-messages/send"));
}

function failedItems(wrapper) {
    return wrapper.vm.chatItems.filter((item) => item.lxmf_message?.state === "failed");
}

describe("ConversationViewer retry of failed optimistic sends", () => {
    beforeEach(() => {
        useConfigStore().config.theme = "light";
        useConfigStore().config.message_outbound_bubble_color = "#4f46e5";
        useConfigStore().config.message_waiting_bubble_color = "#e5e7eb";
        WebSocketConnection.connect();
        window.api = {
            get: vi.fn().mockImplementation((url) => {
                if (url.includes("/path")) return Promise.resolve({ data: { path: [1, 2, 3] } });
                return Promise.resolve({ data: {} });
            }),
            post: vi.fn().mockResolvedValue({ data: {} }),
            delete: vi.fn().mockResolvedValue({ data: {} }),
        };
        vi.stubGlobal("localStorage", {
            getItem: vi.fn(),
            setItem: vi.fn(),
            removeItem: vi.fn(),
        });
        DialogUtils.alert.mockClear();
        DialogUtils.confirm.mockClear();
    });

    afterEach(() => {
        delete window.api;
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        WebSocketConnection.destroy();
    });

    async function failFirstSend(wrapper, jobOverrides = {}) {
        const job = makeJob(jobOverrides);
        window.api.post.mockImplementation((url) => {
            if (String(url).includes("/lxmf-messages/send")) {
                return Promise.reject({ response: { status: 500, data: { message: "no path" } } });
            }
            return Promise.resolve({ data: {} });
        });
        await wrapper.vm._executeOutboundSendJob(job);
        await flushPromises();
        return job;
    }

    it("a) retry re-sends original image bytes and replaces the failed bubble", async () => {
        const wrapper = mountViewer();
        await flushPromises();
        await failFirstSend(wrapper);
        expect(failedItems(wrapper).length).toBe(1);
        const failedHash = failedItems(wrapper)[0].lxmf_message.hash;
        DialogUtils.alert.mockClear();

        window.api.post.mockImplementation((url) => {
            if (String(url).includes("/lxmf-messages/send")) {
                return Promise.resolve({
                    data: { lxmf_message: { hash: "c".repeat(32), state: "sent", content: "hello" } },
                });
            }
            return Promise.resolve({ data: {} });
        });

        await wrapper.vm.retrySendingMessage(failedItems(wrapper)[0]);
        await flushPromises();
        await flushPromises();

        const retryPosts = sendPosts(wrapper);
        expect(retryPosts.length).toBeGreaterThanOrEqual(2);
        const retryPayload = retryPosts[retryPosts.length - 1][1];
        expect(retryPayload.lxmf_message.fields.image.image_bytes).toBe(PNG_B64);
        expect(retryPayload.lxmf_message.fields.image.image_type).toBe("png");
        const hashes = wrapper.vm.chatItems.map((item) => item.lxmf_message?.hash);
        expect(hashes).not.toContain(failedHash);
        expect(wrapper.vm.chatItems.length).toBeGreaterThanOrEqual(1);
        const retryAlerts = DialogUtils.alert.mock.calls.filter((call) =>
            String(call[0]).includes("retry_unavailable")
        );
        expect(retryAlerts).toEqual([]);
        wrapper.unmount();
    });

    it("b) retry keeps a failed bubble when the retry send also fails", async () => {
        const wrapper = mountViewer();
        await flushPromises();
        await failFirstSend(wrapper);
        expect(failedItems(wrapper).length).toBe(1);

        await wrapper.vm.retrySendingMessage(failedItems(wrapper)[0]);
        await flushPromises();
        await flushPromises();

        expect(failedItems(wrapper).length).toBe(1);
        wrapper.unmount();
    });

    it("c) retry without a stored job keeps the bubble, does not post, shows the alert", async () => {
        const wrapper = mountViewer();
        await flushPromises();
        await failFirstSend(wrapper);
        const failed = failedItems(wrapper)[0];
        wrapper.vm._outboundJobsByPendingHash?.clear?.();
        const postsBefore = sendPosts(wrapper).length;
        DialogUtils.alert.mockClear();

        await wrapper.vm.retrySendingMessage(failed);
        await flushPromises();

        expect(sendPosts(wrapper).length).toBe(postsBefore);
        expect(wrapper.vm.chatItems.map((item) => item.lxmf_message?.hash)).toContain(failed.lxmf_message.hash);
        const retryAlerts = DialogUtils.alert.mock.calls.filter((call) =>
            String(call[0]).includes("retry_unavailable")
        );
        expect(retryAlerts.length).toBe(1);
        wrapper.unmount();
    });

    it("d) multi image job retries with every image payload", async () => {
        const wrapper = mountViewer();
        await flushPromises();
        const second = { image_type: "png", image_size: 70, image_bytes: PNG_B64, name: "two.png" };
        await failFirstSend(wrapper, {
            images: [makeJob().images[0], second],
            canOptimisticPending: false,
        });

        window.api.post.mockImplementation((url) => {
            if (String(url).includes("/lxmf-messages/send")) {
                return Promise.resolve({
                    data: {
                        lxmf_message: { hash: Math.random().toString(16).slice(2).padEnd(32, "0"), state: "sent" },
                    },
                });
            }
            return Promise.resolve({ data: {} });
        });

        const failed = failedItems(wrapper)[0] || wrapper.vm.chatItems[0];
        expect(failed).toBeTruthy();
        await wrapper.vm.retrySendingMessage(failed);
        await flushPromises();
        await flushPromises();
        await flushPromises();

        const retryPosts = sendPosts(wrapper).slice(1);
        const imagePosts = retryPosts.filter((call) => call[1]?.lxmf_message?.fields?.image);
        expect(imagePosts.length).toBeGreaterThanOrEqual(2);
        wrapper.unmount();
    });

    it("d2) audio job retries with the audio payload", async () => {
        const wrapper = mountViewer();
        await flushPromises();
        await failFirstSend(wrapper, {
            images: [],
            fields: { audio: { audio_mode: 1, audio_size: 4, audio_bytes: "AAAA" } },
            canOptimisticPending: false,
        });
        expect(failedItems(wrapper).length).toBe(1);

        window.api.post.mockImplementation((url) => {
            if (String(url).includes("/lxmf-messages/send")) {
                return Promise.resolve({
                    data: { lxmf_message: { hash: "e".repeat(32), state: "sent" } },
                });
            }
            return Promise.resolve({ data: {} });
        });

        await wrapper.vm.retrySendingMessage(failedItems(wrapper)[0]);
        await flushPromises();
        await flushPromises();

        const retryPosts = sendPosts(wrapper);
        const payload = retryPosts[retryPosts.length - 1][1];
        expect(payload.lxmf_message.fields.audio.audio_bytes).toBe("AAAA");
        wrapper.unmount();
    });

    it("d3) file attachment job retries with the file payload", async () => {
        const wrapper = mountViewer();
        await flushPromises();
        await failFirstSend(wrapper, {
            images: [],
            fields: {
                file_attachments: [{ file_name: "a.txt", file_size: 2, file_bytes: "aGk=" }],
            },
            canOptimisticPending: false,
        });
        expect(failedItems(wrapper).length).toBe(1);

        window.api.post.mockImplementation((url) => {
            if (String(url).includes("/lxmf-messages/send")) {
                return Promise.resolve({
                    data: { lxmf_message: { hash: "f".repeat(32), state: "sent" } },
                });
            }
            return Promise.resolve({ data: {} });
        });

        await wrapper.vm.retrySendingMessage(failedItems(wrapper)[0]);
        await flushPromises();
        await flushPromises();

        const retryPosts = sendPosts(wrapper);
        const payload = retryPosts[retryPosts.length - 1][1];
        expect(payload.lxmf_message.fields.file_attachments[0].file_bytes).toBe("aGk=");
        wrapper.unmount();
    });

    it("i) a failed subsequent image in a multi image send becomes a retryable failed bubble", async () => {
        const wrapper = mountViewer();
        await flushPromises();
        const second = { image_type: "png", image_size: 70, image_bytes: PNG_B64, name: "two.png" };
        const job = makeJob({
            images: [makeJob().images[0], second],
            canOptimisticPending: false,
        });
        let sendCount = 0;
        window.api.post.mockImplementation((url) => {
            if (String(url).includes("/lxmf-messages/send")) {
                sendCount += 1;
                if (sendCount === 1) {
                    return Promise.resolve({
                        data: { lxmf_message: { hash: "1".repeat(32), state: "sent" } },
                    });
                }
                return Promise.reject({ response: { status: 500, data: { message: "no path" } } });
            }
            return Promise.resolve({ data: {} });
        });

        await wrapper.vm._executeOutboundSendJob(job);
        await flushPromises();
        await flushPromises();

        const failed = failedItems(wrapper);
        expect(failed.length).toBe(1);
        expect(wrapper.vm._outboundJobsByPendingHash.size).toBe(1);

        window.api.post.mockImplementation((url) => {
            if (String(url).includes("/lxmf-messages/send")) {
                return Promise.resolve({
                    data: { lxmf_message: { hash: "2".repeat(32), state: "sent" } },
                });
            }
            return Promise.resolve({ data: {} });
        });

        await wrapper.vm.retrySendingMessage(failed[0]);
        await flushPromises();
        await flushPromises();

        const posts = sendPosts(wrapper);
        const lastPayload = posts[posts.length - 1][1];
        expect(lastPayload.lxmf_message.fields.image.image_bytes).toBe(PNG_B64);
        expect(failedItems(wrapper).length).toBe(0);
        wrapper.unmount();
    });

    it("h) server-backed resend failure keeps the original item", async () => {
        const wrapper = mountViewer();
        await flushPromises();
        const hash = "9".repeat(32);
        wrapper.vm._pushChatItem({
            type: "lxmf_message",
            lxmf_message: {
                hash,
                content: "stored",
                state: "failed",
                created_at: new Date().toISOString(),
                destination_hash: "a".repeat(32),
                source_hash: "b".repeat(32),
            },
            is_outbound: true,
        });
        const item = wrapper.vm.chatItems.find((entry) => entry.lxmf_message?.hash === hash);
        expect(item).toBeTruthy();

        window.api.post.mockImplementation((url) => {
            if (String(url).includes("/resend")) {
                return Promise.reject({ response: { status: 500, data: { message: "broken" } } });
            }
            return Promise.resolve({ data: {} });
        });

        await wrapper.vm.retrySendingMessage(item);
        await flushPromises();

        expect(wrapper.vm.chatItems.map((entry) => entry.lxmf_message?.hash)).toContain(hash);
        wrapper.unmount();
    });

    it("f) double click does not enqueue a duplicate send", async () => {
        const wrapper = mountViewer();
        await flushPromises();
        await failFirstSend(wrapper);
        window.api.post.mockImplementation((url) => {
            if (String(url).includes("/lxmf-messages/send")) {
                return new Promise(() => {});
            }
            return Promise.resolve({ data: {} });
        });
        const failed = failedItems(wrapper)[0];
        const postsBefore = sendPosts(wrapper).length;

        const first = wrapper.vm.retrySendingMessage(failed);
        const second = wrapper.vm.retrySendingMessage(failed);
        await Promise.all([first, second]);
        await flushPromises();

        expect(sendPosts(wrapper).length - postsBefore).toBe(1);
        wrapper.unmount();
    });

    it("g) job map is cleared after a successful send and on delete", async () => {
        const wrapper = mountViewer();
        await flushPromises();
        window.api.post.mockImplementation((url) => {
            if (String(url).includes("/lxmf-messages/send")) {
                return Promise.resolve({
                    data: { lxmf_message: { hash: "d".repeat(32), state: "sent", content: "hello" } },
                });
            }
            return Promise.resolve({ data: {} });
        });
        const job = makeJob();
        await wrapper.vm._executeOutboundSendJob(job);
        await flushPromises();
        expect(wrapper.vm._outboundJobsByPendingHash?.size ?? 0).toBe(0);

        await failFirstSend(wrapper);
        expect(wrapper.vm._outboundJobsByPendingHash.size).toBe(1);
        const failed = failedItems(wrapper)[0];
        await wrapper.vm.deleteChatItem(failed, false);
        expect(wrapper.vm._outboundJobsByPendingHash.size).toBe(0);
        wrapper.unmount();
    });

    it("e) retry-all retries each failed placeholder once", async () => {
        const wrapper = mountViewer();
        await flushPromises();
        await failFirstSend(wrapper);
        await failFirstSend(wrapper, { text: "second" });
        expect(failedItems(wrapper).length).toBe(2);

        window.api.post.mockImplementation((url) => {
            if (String(url).includes("/lxmf-messages/send")) {
                return Promise.resolve({
                    data: {
                        lxmf_message: { hash: Math.random().toString(16).slice(2).padEnd(32, "0"), state: "sent" },
                    },
                });
            }
            return Promise.resolve({ data: {} });
        });

        await wrapper.vm.retryAllFailedOrCancelledMessages();
        await flushPromises();
        await flushPromises();

        expect(DialogUtils.confirm).toHaveBeenCalled();
        expect(failedItems(wrapper).length).toBe(0);
        const retryPosts = sendPosts(wrapper);
        expect(retryPosts.length).toBe(4);
        wrapper.unmount();
    });
});
