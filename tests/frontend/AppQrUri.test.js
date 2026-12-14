import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createShellRouter, mountAppShell, readyAppShell, defaultShellAxiosGet } from "./fixtures/mountAppShell.js";

vi.mock("qrcode", () => ({
    default: {
        toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,abc123"),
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

describe("App.vue QR and protocol URI handling", () => {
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

    it("generates lxma QR URI when public key is available", async () => {
        const router = createShellRouter();
        ({ wrapper } = await mountAppShell({ router }));
        await readyAppShell(wrapper);
        wrapper.vm.config = {
            lxmf_address_hash: "a".repeat(32),
            identity_public_key: "b".repeat(128),
        };
        wrapper.vm.lxmfQrDataUrl = null;
        wrapper.vm.showLxmfQr = false;

        await wrapper.vm.openLxmfQr();

        expect(wrapper.vm.showLxmfQr).toBe(true);
        expect(wrapper.vm.lxmfQrDataUrl).toBe("data:image/png;base64,abc123");
    });

    it("parses lxma protocol links and routes by destination hash", async () => {
        const router = createShellRouter();
        const push = vi.spyOn(router, "push");
        ({ wrapper } = await mountAppShell({ router }));
        await readyAppShell(wrapper);
        const destinationHash = "c".repeat(32);
        const publicKey = "d".repeat(128);

        wrapper.vm.handleProtocolLink(`lxma://${destinationHash}:${publicKey}`);

        expect(push).toHaveBeenCalledWith({
            name: "messages",
            params: {
                destinationHash,
            },
        });
    });
});
