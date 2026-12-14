import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { flushPromises } from "@vue/test-utils";
import ToastUtils from "../../meshchatx/src/frontend/js/ToastUtils";
import GlobalEmitter from "../../meshchatx/src/frontend/js/GlobalEmitter";
import { clearMessagePanes } from "../../meshchatx/src/frontend/js/browserLayoutStore";
import { micronStorage } from "../../meshchatx/src/frontend/js/MicronStorage";
import { useAuthStore } from "../../meshchatx/src/frontend/js/stores/authStore";
import { useUnreadStore } from "../../meshchatx/src/frontend/js/stores/unreadStore";
import { useIdentityStore } from "../../meshchatx/src/frontend/js/stores/identityStore";
import { createShellRouter, defaultShellAxiosGet, mountAppShell, readyAppShell } from "./fixtures/mountAppShell.js";

vi.mock("../../meshchatx/src/frontend/js/csrfToken.js", () => ({
    fetchCsrfToken: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("../../meshchatx/src/frontend/js/browserLayoutStore.js", async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        clearMessagePanes: vi.fn(),
    };
});

vi.mock("../../meshchatx/src/frontend/js/MicronStorage", () => ({
    micronStorage: {
        clearAll: vi.fn().mockResolvedValue(undefined),
        loadTabs: vi.fn().mockResolvedValue([]),
        saveTabs: vi.fn().mockResolvedValue(undefined),
        loadImages: vi.fn().mockResolvedValue([]),
        saveImage: vi.fn().mockResolvedValue(undefined),
        deleteImage: vi.fn().mockResolvedValue(undefined),
    },
}));

vi.mock("../../meshchatx/src/frontend/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
        warning: vi.fn(),
        info: vi.fn(),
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

function countGets(axiosMock, path) {
    return axiosMock.get.mock.calls.filter((c) => c[0] === path).length;
}

describe("App.vue applyIdentitySwitched", () => {
    let wrapper;
    let axiosMock;
    let router;

    beforeEach(() => {
        vi.clearAllMocks();
        useUnreadStore().unreadConversationsCount = 3;
        useUnreadStore().missedCallsCount = 2;
        useUnreadStore().relayChatUnreadCount = 7;
        useIdentityStore().blockedDestinations = [{ destination_hash: "old" }];
        axiosMock = { get: vi.fn(), post: vi.fn(), patch: vi.fn() };
        axiosMock.get.mockImplementation(defaultShellAxiosGet());
        axiosMock.patch.mockResolvedValue({ data: {} });
        window.api = axiosMock;
        router = createShellRouter();
    });

    afterEach(async () => {
        if (wrapper) {
            wrapper.unmount();
            wrapper = undefined;
        }
        delete window.api;
        useUnreadStore().unreadConversationsCount = 0;
        useUnreadStore().missedCallsCount = 0;
        useUnreadStore().relayChatUnreadCount = 0;
        useIdentityStore().blockedDestinations = [];
        useAuthStore().authEnabled = false;
        useAuthStore().authenticated = true;
        vi.useRealTimers();
    });

    async function mounted() {
        ({ wrapper, router } = await mountAppShell({ router }));
        await readyAppShell(wrapper);
        wrapper.vm.isSwitchingIdentity = true;
        return wrapper;
    }

    it("applies identity switch, resets unread, and clears overlay", async () => {
        await mounted();
        const configGetsBefore = countGets(axiosMock, "/api/v1/config");
        const emitSpy = vi.spyOn(GlobalEmitter, "emit");

        await wrapper.vm.applyIdentitySwitched({
            identity_hash: "h1",
            display_name: "User One",
        });
        await flushPromises();
        await new Promise((resolve) => setTimeout(resolve, 350));

        expect(ToastUtils.success).toHaveBeenCalledWith("Identity switched successfully.");
        expect(useUnreadStore().unreadConversationsCount).toBe(0);
        expect(useUnreadStore().missedCallsCount).toBe(0);
        expect(useUnreadStore().relayChatUnreadCount).toBe(0);
        expect(countGets(axiosMock, "/api/v1/config")).toBe(configGetsBefore + 1);
        expect(countGets(axiosMock, "/api/v1/app/info")).toBeGreaterThan(0);
        expect(countGets(axiosMock, "/api/v1/blocked-destinations")).toBeGreaterThan(0);
        expect(countGets(axiosMock, "/api/v1/telephone/status")).toBeGreaterThan(0);
        expect(countGets(axiosMock, "/api/v1/notifications")).toBeGreaterThan(0);
        expect(useIdentityStore().blockedDestinations).toEqual([]);
        expect(wrapper.vm.isSwitchingIdentity).toBe(false);
        expect(clearMessagePanes).toHaveBeenCalled();
        expect(micronStorage.clearAll).toHaveBeenCalled();
        expect(emitSpy).toHaveBeenCalledWith(
            "identity-switched",
            expect.objectContaining({
                identity_hash: "h1",
                display_name: "User One",
            })
        );
        emitSpy.mockRestore();
    });

    it("dedupes rapid duplicate applies for the same hash (WS + HTTP race)", async () => {
        await mounted();
        const configGetsBefore = countGets(axiosMock, "/api/v1/config");
        const emitSpy = vi.spyOn(GlobalEmitter, "emit");

        await wrapper.vm.applyIdentitySwitched({
            identity_hash: "same",
            display_name: "First",
        });
        await wrapper.vm.applyIdentitySwitched({
            identity_hash: "same",
            display_name: "Second",
        });
        await flushPromises();

        expect(countGets(axiosMock, "/api/v1/config")).toBe(configGetsBefore + 1);
        expect(ToastUtils.success).toHaveBeenCalledTimes(1);
        expect(emitSpy).toHaveBeenCalledTimes(1);
        expect(wrapper.vm.isSwitchingIdentity).toBe(false);
        emitSpy.mockRestore();
    });

    it("applies again for a different identity hash", async () => {
        await mounted();
        const configGetsBefore = countGets(axiosMock, "/api/v1/config");

        await wrapper.vm.applyIdentitySwitched({
            identity_hash: "h1",
            display_name: "A",
        });
        await wrapper.vm.applyIdentitySwitched({
            identity_hash: "h2",
            display_name: "B",
        });
        await flushPromises();

        expect(countGets(axiosMock, "/api/v1/config")).toBe(configGetsBefore + 2);
        expect(ToastUtils.success).toHaveBeenCalledTimes(2);
    });

    it("no-ops when identity_hash is empty", async () => {
        await mounted();
        const configGetsBefore = countGets(axiosMock, "/api/v1/config");
        const emitSpy = vi.spyOn(GlobalEmitter, "emit");

        await wrapper.vm.applyIdentitySwitched({
            identity_hash: "",
            display_name: "X",
        });

        expect(countGets(axiosMock, "/api/v1/config")).toBe(configGetsBefore);
        expect(emitSpy).toHaveBeenCalledWith("identity-switching-abort");
        expect(wrapper.vm.isSwitchingIdentity).toBe(false);
        emitSpy.mockRestore();
    });

    it("no-ops when identity_hash is missing", async () => {
        await mounted();
        const configGetsBefore = countGets(axiosMock, "/api/v1/config");
        const emitSpy = vi.spyOn(GlobalEmitter, "emit");

        await wrapper.vm.applyIdentitySwitched({
            display_name: "X",
        });

        expect(countGets(axiosMock, "/api/v1/config")).toBe(configGetsBefore);
        expect(emitSpy).toHaveBeenCalledWith("identity-switching-abort");
        expect(wrapper.vm.isSwitchingIdentity).toBe(false);
        emitSpy.mockRestore();
    });

    it("re-applies same hash after dedupe window expires", async () => {
        vi.useFakeTimers();
        vi.setSystemTime(1_000_000);
        ({ wrapper, router } = await mountAppShell({ router }));
        await flushPromises();
        wrapper.vm.isSwitchingIdentity = true;
        const emitSpy = vi.spyOn(GlobalEmitter, "emit");

        await wrapper.vm.applyIdentitySwitched({
            identity_hash: "h1",
            display_name: "A",
        });
        await flushPromises();
        const configGetsAfterFirst = countGets(axiosMock, "/api/v1/config");
        expect(configGetsAfterFirst).toBeGreaterThan(0);

        vi.setSystemTime(1_000_000 + 10_001);
        vi.clearAllMocks();

        await wrapper.vm.applyIdentitySwitched({
            identity_hash: "h1",
            display_name: "B",
        });
        await flushPromises();

        expect(countGets(axiosMock, "/api/v1/config")).toBe(1);
        expect(ToastUtils.success).toHaveBeenCalledTimes(1);
        expect(emitSpy).toHaveBeenCalledTimes(1);
        emitSpy.mockRestore();
    });

    it("requires reauth without wiping UI via identity-switched", async () => {
        useAuthStore().authEnabled = true;
        await router.push({ name: "settings" });
        await mounted();
        const pushSpy = vi.spyOn(router, "push");
        const configGetsBefore = countGets(axiosMock, "/api/v1/config");
        const emitSpy = vi.spyOn(GlobalEmitter, "emit");

        await wrapper.vm.applyIdentitySwitched({
            identity_hash: "h1",
            requires_reauth: true,
        });
        await flushPromises();

        expect(ToastUtils.info).toHaveBeenCalledWith("Identity changed. Sign in again to continue.");
        expect(ToastUtils.success).not.toHaveBeenCalled();
        expect(countGets(axiosMock, "/api/v1/config")).toBe(configGetsBefore);
        expect(emitSpy).toHaveBeenCalledWith("identity-switching-abort");
        expect(emitSpy).not.toHaveBeenCalledWith("identity-switched", expect.anything());
        expect(pushSpy).toHaveBeenCalledWith("/auth");
        expect(wrapper.vm.isSwitchingIdentity).toBe(false);
        emitSpy.mockRestore();
    });

    it("shows error and aborts when post-switch refresh fails", async () => {
        await mounted();
        const emitSpy = vi.spyOn(GlobalEmitter, "emit");
        vi.spyOn(console, "error").mockImplementation(() => {});
        clearMessagePanes.mockImplementationOnce(() => {
            throw new Error("network");
        });

        await wrapper.vm.applyIdentitySwitched({
            identity_hash: "h1",
        });
        await flushPromises();

        expect(ToastUtils.error).toHaveBeenCalledWith("Failed to switch identity");
        expect(emitSpy).toHaveBeenCalledWith("identity-switching-abort");
        expect(wrapper.vm.isSwitchingIdentity).toBe(false);
        emitSpy.mockRestore();
    });

    it("performance: dedupe path skips async work for many duplicate applies", async () => {
        await mounted();
        await wrapper.vm.applyIdentitySwitched({
            identity_hash: "hot",
            display_name: "A",
        });
        await flushPromises();
        vi.clearAllMocks();
        const configGetsBefore = countGets(axiosMock, "/api/v1/config");
        const emitSpy = vi.spyOn(GlobalEmitter, "emit");
        const t0 = performance.now();
        const n = 2000;
        for (let i = 0; i < n; i++) {
            await wrapper.vm.applyIdentitySwitched({
                identity_hash: "hot",
                display_name: "A",
            });
        }
        expect(performance.now() - t0).toBeLessThan(1500);
        expect(countGets(axiosMock, "/api/v1/config")).toBe(configGetsBefore);
        expect(emitSpy).not.toHaveBeenCalled();
        emitSpy.mockRestore();
    });

    it("onIdentitySwitchedApplyShell delegates to applyIdentitySwitched", async () => {
        await mounted();
        const configGetsBefore = countGets(axiosMock, "/api/v1/config");

        wrapper.vm.onIdentitySwitchedApplyShell({ identity_hash: "x", display_name: "Y" });
        await flushPromises();

        expect(ToastUtils.success).toHaveBeenCalledWith("Identity switched successfully.");
        expect(countGets(axiosMock, "/api/v1/config")).toBeGreaterThan(configGetsBefore);
    });

    it("onIdentitySwitchingAbortShell clears the switching overlay", async () => {
        await mounted();
        wrapper.vm.isSwitchingIdentity = true;
        wrapper.vm.onIdentitySwitchingAbortShell();
        expect(wrapper.vm.isSwitchingIdentity).toBe(false);
    });
});
