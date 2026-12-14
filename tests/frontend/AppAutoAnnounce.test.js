import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { flushPromises } from "@vue/test-utils";
import ToastUtils from "../../meshchatx/src/frontend/js/ToastUtils";
import { defaultShellAxiosGet, mountAppShell, readyAppShell } from "./fixtures/mountAppShell.js";

vi.mock("../../meshchatx/src/frontend/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
    },
}));

vi.mock("../../meshchatx/src/frontend/js/WebSocketConnection", () => ({
    default: {
        send: vi.fn(),
        connect: vi.fn(),
        on: vi.fn(),
        off: vi.fn(),
        destroy: vi.fn(),
        setLiveSendBridge: vi.fn(),
        isOpen: vi.fn(() => false),
        reconnect: vi.fn(),
    },
}));

describe("App.vue sidebar announce and auto-announce interval", () => {
    const axiosMock = { get: vi.fn(), post: vi.fn(), patch: vi.fn() };
    let wrapper;

    beforeEach(() => {
        vi.clearAllMocks();
        axiosMock.patch.mockResolvedValue({
            data: { config: { auto_announce_interval_seconds: 3600 } },
        });
        window.api = axiosMock;
    });

    afterEach(async () => {
        if (wrapper) {
            wrapper.unmount();
            wrapper = undefined;
        }
        delete window.api;
    });

    it("sendAnnounce requests announce endpoint and refreshes config", async () => {
        axiosMock.post.mockImplementation((url) => {
            if (url === "/api/v1/announce") {
                return Promise.resolve({ data: {} });
            }
            return Promise.resolve({ data: {} });
        });
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config") {
                return Promise.resolve({
                    data: {
                        config: {
                            last_announced_at: Math.floor(Date.now() / 1000),
                            auto_announce_interval_seconds: 3600,
                        },
                    },
                });
            }
            return Promise.resolve({ data: {} });
        });

        ({ wrapper } = await mountAppShell());
        await readyAppShell(wrapper);
        wrapper.vm.config = {
            auto_announce_interval_seconds: 3600,
        };

        await wrapper.vm.sendAnnounce();

        expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/announce");
        expect(axiosMock.get).toHaveBeenCalledWith("/api/v1/config");
        expect(ToastUtils.success).toHaveBeenCalled();
        expect(wrapper.vm.config.last_announced_at).toBeDefined();
    });

    it("sendAnnounce surfaces failure toast on announce error", async () => {
        axiosMock.post.mockImplementation((url) => {
            if (url === "/api/v1/announce") {
                return Promise.reject(new Error("network"));
            }
            return Promise.resolve({ data: {} });
        });
        axiosMock.get.mockImplementation((url) => Promise.resolve({ data: {} }));

        ({ wrapper } = await mountAppShell());
        await readyAppShell(wrapper);
        wrapper.vm.config = {};

        await wrapper.vm.sendAnnounce();

        expect(ToastUtils.error).toHaveBeenCalled();
    });

    it("onAnnounceIntervalSecondsChange PATCHes announce interval", async () => {
        axiosMock.get.mockImplementation(defaultShellAxiosGet());
        ({ wrapper } = await mountAppShell());
        await readyAppShell(wrapper);
        wrapper.vm.config = { auto_announce_interval_seconds: 3600 };

        await wrapper.vm.onAnnounceIntervalSecondsChange();

        expect(axiosMock.patch).toHaveBeenCalledWith(
            "/api/v1/config",
            expect.objectContaining({
                auto_announce_interval_seconds: 3600,
            })
        );
    });

    it("applyAnnouncedEvent writes last_announced_at without waiting for config GET", async () => {
        axiosMock.get.mockImplementation(defaultShellAxiosGet());
        ({ wrapper } = await mountAppShell());
        await readyAppShell(wrapper);
        wrapper.vm.config = { identity_hash: "h1", last_announced_at: 100 };
        const getConfigCallsBefore = axiosMock.get.mock.calls.filter((c) => c[0] === "/api/v1/config").length;

        wrapper.vm.applyAnnouncedEvent({
            type: "announced",
            identity_hash: "h1",
            last_announced_at: 1_700_000_000,
        });

        expect(wrapper.vm.config.last_announced_at).toBe(1_700_000_000);
        expect(axiosMock.get.mock.calls.filter((c) => c[0] === "/api/v1/config").length).toBe(getConfigCallsBefore);
    });

    it("applyAnnouncedEvent ignores a stamp from another identity", async () => {
        axiosMock.get.mockImplementation(defaultShellAxiosGet());
        ({ wrapper } = await mountAppShell());
        await readyAppShell(wrapper);
        wrapper.vm.config = { identity_hash: "h1", last_announced_at: 100 };
        const getConfigCallsBefore = axiosMock.get.mock.calls.filter((c) => c[0] === "/api/v1/config").length;

        wrapper.vm.applyAnnouncedEvent({
            type: "announced",
            identity_hash: "h2",
            last_announced_at: 1_700_000_000,
        });

        expect(wrapper.vm.config.last_announced_at).toBe(100);
        expect(axiosMock.get.mock.calls.filter((c) => c[0] === "/api/v1/config").length).toBe(getConfigCallsBefore);
    });

    it("applyAnnouncedEvent falls back to getConfig when stamp is missing", async () => {
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config") {
                return Promise.resolve({
                    data: {
                        config: {
                            identity_hash: "h1",
                            last_announced_at: 100,
                        },
                    },
                });
            }
            return defaultShellAxiosGet()(url);
        });
        ({ wrapper } = await mountAppShell());
        await readyAppShell(wrapper);
        wrapper.vm.config = { identity_hash: "h1", last_announced_at: 100 };
        const getConfigCallsBefore = axiosMock.get.mock.calls.filter((c) => c[0] === "/api/v1/config").length;

        wrapper.vm.applyAnnouncedEvent({
            type: "announced",
            identity_hash: "h1",
        });
        await flushPromises();

        expect(wrapper.vm.config.last_announced_at).toBe(100);
        expect(axiosMock.get.mock.calls.filter((c) => c[0] === "/api/v1/config").length).toBeGreaterThan(
            getConfigCallsBefore
        );
    });
});
