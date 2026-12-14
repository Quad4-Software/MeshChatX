// SPDX-License-Identifier: 0BSD

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultShellAxiosGet, mountAppShell, readyAppShell } from "./fixtures/mountAppShell.js";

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

describe("App backend version-change reload", () => {
    let reloadFn;
    let wrapper;
    const axiosMock = { get: vi.fn(), post: vi.fn(), patch: vi.fn() };

    function mockAppInfo(version, commit) {
        axiosMock.get.mockImplementation(async (url) => {
            if (url === "/api/v1/app/info") {
                return {
                    data: { app_info: { version, git_commit: commit } },
                };
            }
            return defaultShellAxiosGet()(url);
        });
    }

    beforeEach(() => {
        sessionStorage.clear();
        reloadFn = vi.fn();
        vi.stubGlobal("location", { ...window.location, reload: reloadFn });
        vi.spyOn(console, "log").mockImplementation(() => {});
        window.api = axiosMock;
    });

    afterEach(() => {
        if (wrapper) {
            wrapper.unmount();
            wrapper = undefined;
        }
        delete window.api;
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    async function mounted() {
        ({ wrapper } = await mountAppShell());
        await readyAppShell(wrapper);
        wrapper.vm.hasCheckedForModals = true;
        wrapper.vm.skipChangelogAfterTutorial = false;
        return wrapper;
    }

    it("records the boot signature on first info load without reloading", async () => {
        mockAppInfo("4.9.1", "abc123");
        await mounted();
        await wrapper.vm.getAppInfo();
        expect(wrapper.vm.bootVersionSignature).toBe("4.9.1|abc123");
        expect(wrapper.vm.appInfo.version).toBe("4.9.1");
        expect(reloadFn).not.toHaveBeenCalled();
    });

    it("does not reload when the build signature is unchanged", async () => {
        mockAppInfo("4.9.1", "abc123");
        await mounted();
        await wrapper.vm.getAppInfo();
        await wrapper.vm.getAppInfo();
        expect(reloadFn).not.toHaveBeenCalled();
    });

    it("reloads once when the backend reports a different build", async () => {
        mockAppInfo("4.9.1", "abc123");
        await mounted();
        await wrapper.vm.getAppInfo();
        axiosMock.get.mockImplementation(async (url) => {
            if (url === "/api/v1/app/info") {
                return { data: { app_info: { version: "4.9.2", git_commit: "def456" } } };
            }
            return defaultShellAxiosGet()(url);
        });
        await wrapper.vm.getAppInfo();
        expect(reloadFn).toHaveBeenCalledTimes(1);
        expect(sessionStorage.getItem("meshchatx.version_reload")).toBe("1");
    });

    it("does not reload-loop when the guard flag is already set", async () => {
        sessionStorage.setItem("meshchatx.version_reload", "1");
        mockAppInfo("4.9.1", "abc123");
        await mounted();
        await wrapper.vm.getAppInfo();
        axiosMock.get.mockImplementation(async (url) => {
            if (url === "/api/v1/app/info") {
                return { data: { app_info: { version: "4.9.2", git_commit: "def456" } } };
            }
            return defaultShellAxiosGet()(url);
        });
        await wrapper.vm.getAppInfo();
        expect(reloadFn).not.toHaveBeenCalled();
    });

    it("tolerates a missing app_info payload without reloading", async () => {
        axiosMock.get.mockImplementation(async (url) => {
            if (url === "/api/v1/app/info") {
                return { data: {} };
            }
            return defaultShellAxiosGet()(url);
        });
        await mounted();
        await wrapper.vm.getAppInfo();
        expect(wrapper.vm.bootVersionSignature).toBeNull();
        expect(reloadFn).not.toHaveBeenCalled();
    });
});
