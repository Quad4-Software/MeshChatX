// SPDX-License-Identifier: 0BSD

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import ToastUtils from "../../meshchatx/src/frontend/js/ToastUtils";
import { defaultShellAxiosGet, mountAppShell, readyAppShell } from "./fixtures/mountAppShell.js";

vi.mock("../../meshchatx/src/frontend/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
        warning: vi.fn(),
        loading: vi.fn(),
        dismiss: vi.fn(),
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

describe("App multi-session warning toast", () => {
    let wrapper;
    const axiosMock = { get: vi.fn(), post: vi.fn(), patch: vi.fn() };

    beforeEach(() => {
        vi.clearAllMocks();
        axiosMock.get.mockImplementation(defaultShellAxiosGet());
        window.api = axiosMock;
    });

    afterEach(() => {
        if (wrapper) {
            wrapper.unmount();
            wrapper = undefined;
        }
        delete window.api;
    });

    async function mounted() {
        ({ wrapper } = await mountAppShell());
        await readyAppShell(wrapper);
        return wrapper;
    }

    it("toasts when two sessions connect and setting is enabled", async () => {
        await mounted();
        wrapper.vm.config = { multi_session_warning_enabled: true };
        wrapper.vm.multiSessionWarningActive = false;
        wrapper.vm.handleActiveSessionsUpdated({
            count: 2,
            warning_enabled: true,
            sessions: [{ ip: "1.1.1.1" }, { ip: "2.2.2.2" }],
        });
        expect(ToastUtils.warning).toHaveBeenCalledWith(
            "Multiple active sessions (2). Another browser or device is connected to this MeshChatX instance."
        );
        expect(wrapper.vm.multiSessionWarningActive).toBe(true);
    });

    it("does not toast for localhost or lan-only sessions", async () => {
        await mounted();
        wrapper.vm.config = { multi_session_warning_enabled: true };
        wrapper.vm.handleActiveSessionsUpdated({
            count: 2,
            warning_enabled: true,
            sessions: [{ ip: "127.0.0.1" }, { ip: "192.168.1.10" }],
        });
        expect(ToastUtils.warning).not.toHaveBeenCalled();
        expect(wrapper.vm.multiSessionWarningActive).toBe(false);
    });

    it("does not toast again while still above the threshold", async () => {
        await mounted();
        wrapper.vm.config = { multi_session_warning_enabled: true };
        wrapper.vm.multiSessionWarningActive = true;
        wrapper.vm.handleActiveSessionsUpdated({
            count: 3,
            warning_enabled: true,
            sessions: [{ ip: "1.1.1.1" }, { ip: "2.2.2.2" }, { ip: "3.3.3.3" }],
        });
        expect(ToastUtils.warning).not.toHaveBeenCalled();
        expect(wrapper.vm.multiSessionWarningActive).toBe(true);
    });

    it("does not toast when the setting is disabled", async () => {
        await mounted();
        wrapper.vm.config = { multi_session_warning_enabled: false };
        wrapper.vm.handleActiveSessionsUpdated({
            count: 2,
            warning_enabled: false,
            sessions: [{ ip: "1.1.1.1" }, { ip: "2.2.2.2" }],
        });
        expect(ToastUtils.warning).not.toHaveBeenCalled();
        expect(wrapper.vm.multiSessionWarningActive).toBe(false);
    });

    it("resets and can toast again after dropping below two sessions", async () => {
        await mounted();
        wrapper.vm.config = { multi_session_warning_enabled: true };
        wrapper.vm.multiSessionWarningActive = true;
        wrapper.vm.handleActiveSessionsUpdated({
            count: 1,
            warning_enabled: true,
            sessions: [{ ip: "1.1.1.1" }],
        });
        expect(wrapper.vm.multiSessionWarningActive).toBe(false);
        wrapper.vm.handleActiveSessionsUpdated({
            count: 2,
            warning_enabled: true,
            sessions: [{ ip: "1.1.1.1" }, { ip: "2.2.2.2" }],
        });
        expect(ToastUtils.warning).toHaveBeenCalledTimes(1);
        expect(wrapper.vm.multiSessionWarningActive).toBe(true);
    });

    it("uses config when warning_enabled is omitted from the payload", async () => {
        await mounted();
        wrapper.vm.config = { multi_session_warning_enabled: false };
        wrapper.vm.handleActiveSessionsUpdated({
            count: 2,
            sessions: [{ ip: "1.1.1.1" }, { ip: "2.2.2.2" }],
        });
        expect(ToastUtils.warning).not.toHaveBeenCalled();
    });
});
