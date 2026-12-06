import { mount, flushPromises } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import InterfacesPage from "../../meshchatx/src/frontend/components/interfaces/InterfacesPage.vue";

vi.mock("../../meshchatx/src/frontend/js/Utils", () => ({
    default: {
        formatBytes: (b) => `${b} B`,
        isInterfaceEnabled: () => true,
    },
}));

vi.mock("../../meshchatx/src/frontend/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
        loading: vi.fn(),
        dismiss: vi.fn(),
    },
}));

vi.mock("../../meshchatx/src/frontend/js/DesktopUtils", () => ({
    default: {
        relaunch: vi.fn(),
        isDesktop: () => false,
        isWindowsDesktop: () => false,
    },
}));

function mountInterfacesPage() {
    return mount(InterfacesPage, {
        global: {
            stubs: {
                RouterLink: true,
                MaterialDesignIcon: true,
                Toggle: true,
                ImportInterfacesModal: true,
                Interface: true,
                BundledDocsHint: true,
            },
            mocks: {
                $t: (key) => key,
                $router: { push: vi.fn() },
            },
        },
    });
}

function deferred() {
    let resolve;
    const promise = new Promise((r) => (resolve = r));
    return { promise, resolve };
}

describe("InterfacesPage empty state loading gate", () => {
    const wrappers = [];
    beforeEach(() => {
        vi.clearAllMocks();
    });
    afterEach(() => {
        while (wrappers.length) wrappers.pop().unmount();
        delete window.api;
    });

    it("does not show the empty state before the first load resolves", async () => {
        const gate = deferred();
        window.api = {
            get: vi.fn((url) => {
                if (url.includes("/api/v1/reticulum/interfaces")) {
                    return gate.promise;
                }
                return Promise.resolve({ data: { app_info: {}, interface_stats: { interfaces: [] }, interfaces: [] } });
            }),
        };
        const wrapper = mountInterfacesPage();
        wrappers.push(wrapper);
        await flushPromises();
        // The interfaces request is still pending: no empty state yet.
        expect(wrapper.text()).not.toContain("interfaces.no_interfaces_found");
        gate.resolve({ data: { interfaces: {} } });
        await flushPromises();
        // After the load resolves empty, the empty state may show.
        expect(wrapper.text()).toContain("interfaces.no_interfaces_found");
    });

    it("never shows the empty state when the load returns interfaces", async () => {
        const gate = deferred();
        window.api = {
            get: vi.fn((url) => {
                if (url.includes("/api/v1/reticulum/interfaces")) {
                    return gate.promise;
                }
                return Promise.resolve({
                    data: {
                        app_info: { is_reticulum_running: true },
                        interface_stats: { interfaces: [] },
                        interfaces: [],
                    },
                });
            }),
        };
        const wrapper = mountInterfacesPage();
        wrappers.push(wrapper);
        await flushPromises();
        expect(wrapper.text()).not.toContain("interfaces.no_interfaces_found");
        gate.resolve({ data: { interfaces: { "TCP Interface": { type: "TCPServerInterface", enabled: true } } } });
        await flushPromises();
        expect(wrapper.text()).not.toContain("interfaces.no_interfaces_found");
    });
});
