import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ConversationViewer from "@/components/messages/ConversationViewer.vue";
import WebSocketConnection from "@/js/WebSocketConnection";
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

describe("ConversationViewer add image button contract", () => {
    beforeEach(() => {
        useConfigStore().config.theme = "light";
        useConfigStore().config.message_outbound_bubble_color = "#4f46e5";
        useConfigStore().config.message_waiting_bubble_color = "#e5e7eb";
        useConfigStore().config.warn_on_stranger_links = true;
        WebSocketConnection.connect();
        window.api = {
            get: vi.fn().mockImplementation((url) => {
                if (url.includes("/path")) return Promise.resolve({ data: { path: [] } });
                if (url.includes("/stamp-info")) return Promise.resolve({ data: { stamp_info: {} } });
                if (url.includes("/signal-metrics")) return Promise.resolve({ data: { signal_metrics: {} } });
                return Promise.resolve({ data: {} });
            }),
            post: vi.fn().mockResolvedValue({ data: {} }),
        };
        vi.stubGlobal("localStorage", {
            getItem: vi.fn(),
            setItem: vi.fn(),
            removeItem: vi.fn(),
        });
    });

    afterEach(() => {
        delete window.api;
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        WebSocketConnection.destroy();
    });

    it("calls the exposed addImage method from the mobile quality path", async () => {
        const wrapper = mountViewer();
        await flushPromises();
        const imageInput = wrapper.find("input[type='file'][accept='image/*']");
        expect(imageInput.exists()).toBe(true);

        let clickedElement = null;
        const clickSpy = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(function () {
            clickedElement = this;
        });

        expect(() => wrapper.vm.onMobileAttachImageQuality("medium")).not.toThrow();
        expect(clickSpy).toHaveBeenCalledTimes(1);
        expect(clickedElement).toBe(imageInput.element);
        wrapper.unmount();
    });
});
