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

const mountedWrappers = [];

function mountInterfacesPage() {
    const wrapper = mount(InterfacesPage, {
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
    mountedWrappers.push(wrapper);
    return wrapper;
}

describe("InterfacesPage interface-stats merge", () => {
    afterEach(() => {
        while (mountedWrappers.length) {
            mountedWrappers.pop()?.unmount();
        }
    });

    beforeEach(() => {
        vi.clearAllMocks();
        window.api = {
            get: vi.fn((url) => {
                if (url.includes("/api/v1/reticulum/interfaces")) {
                    return Promise.resolve({
                        data: {
                            interfaces: {
                                "RNode LoRa Interface": { type: "RNodeInterface", enabled: true },
                            },
                        },
                    });
                }
                if (url.includes("/api/v1/app/info")) {
                    return Promise.resolve({ data: { app_info: { is_reticulum_running: true } } });
                }
                if (url.includes("/api/v1/interface-stats")) {
                    return Promise.resolve({
                        data: {
                            interface_stats: {
                                interfaces: [
                                    {
                                        interface_name: "RNode LoRa Interface",
                                        short_name: "LoRa",
                                        status: true,
                                        rxb: 100,
                                        txb: 50,
                                    },
                                ],
                            },
                        },
                    });
                }
                return Promise.resolve({ data: {} });
            }),
        };
    });

    it("indexes stats by interface_name so config keys match live status", async () => {
        const wrapper = mountInterfacesPage();
        await wrapper.vm.loadInterfaces();
        await wrapper.vm.updateInterfaceStats();

        const stats = wrapper.vm.interfaceStats["RNode LoRa Interface"];
        expect(stats).toBeDefined();
        expect(stats.status).toBe(true);
        expect(stats.short_name).toBe("LoRa");
        expect(wrapper.vm.interfacesWithStats[0]._stats).toEqual(stats);
    });

    it("keeps hostname section names such as artyom.ddns.net in the tile list", async () => {
        window.api.get = vi.fn((url) => {
            if (url.includes("/api/v1/reticulum/interfaces")) {
                return Promise.resolve({
                    data: {
                        interfaces: {
                            "Default Interface": { type: "AutoInterface", enabled: true },
                            "artyom.ddns.net": {
                                type: "TCPClientInterface",
                                interface_enabled: "True",
                                target_host: "10.100.11.12",
                                target_port: "4242",
                            },
                            "Catz-Node (TCP)": { type: "TCPClientInterface", enabled: true },
                        },
                    },
                });
            }
            if (url.includes("/api/v1/app/info")) {
                return Promise.resolve({ data: { app_info: { is_reticulum_running: true } } });
            }
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountInterfacesPage();
        await wrapper.vm.loadInterfaces();
        const names = wrapper.vm.filteredInterfaces.map((iface) => iface._name);
        expect(names).toContain("artyom.ddns.net");
        expect(names).toContain("Default Interface");
        expect(names).toContain("Catz-Node (TCP)");
        expect(names).toHaveLength(3);
    });

    it("falls back to short_name when interface_name is absent", async () => {
        window.api.get = vi.fn((url) => {
            if (url.includes("/api/v1/reticulum/interfaces")) {
                return Promise.resolve({ data: { interfaces: { LoRa: { type: "RNodeInterface" } } } });
            }
            if (url.includes("/api/v1/app/info")) {
                return Promise.resolve({ data: { app_info: { is_reticulum_running: true } } });
            }
            if (url.includes("/api/v1/interface-stats")) {
                return Promise.resolve({
                    data: {
                        interface_stats: {
                            interfaces: [{ short_name: "LoRa", status: true }],
                        },
                    },
                });
            }
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountInterfacesPage();
        await wrapper.vm.updateInterfaceStats();
        expect(wrapper.vm.interfaceStats.LoRa.status).toBe(true);
    });
});

describe("InterfacesPage discovered interfaces cap", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    function stubDiscovered(count) {
        const interfaces = [];
        for (let i = 0; i < count; i++) {
            interfaces.push({
                discovery_hash: `${i}`.repeat(32),
                name: `peer-${i}`,
                reachable_on: `10.0.0.${i}`,
                port: 4242,
                last_heard: 1700000000 + i,
            });
        }
        window.api = {
            get: vi.fn((url) => {
                if (url.includes("/api/v1/reticulum/discovered-interfaces")) {
                    return Promise.resolve({ data: { interfaces, active: [] } });
                }
                if (url.includes("/api/v1/reticulum/interfaces")) {
                    return Promise.resolve({ data: { interfaces: {} } });
                }
                return Promise.resolve({ data: {} });
            }),
        };
    }

    it("uses the configured max_return instead of the hardcoded bound", async () => {
        stubDiscovered(10);
        const wrapper = mountInterfacesPage();
        // mounted() loads the discovery config asynchronously. Let it settle
        // so its null value does not clobber the configured cap
        await flushPromises();
        wrapper.vm.discoveryConfig.discovered_interfaces_max_return = 5;

        await wrapper.vm.loadDiscoveredInterfaces();

        expect(wrapper.vm.discoveredInterfaces).toHaveLength(5);
        // newest last_heard entries win when the list overflows the cap
        const heard = wrapper.vm.discoveredInterfaces.map((i) => i.last_heard);
        expect(Math.min(...heard)).toBe(1700000005);
    });

    it("falls back to the default cap when the setting is unset", async () => {
        stubDiscovered(600);
        const wrapper = mountInterfacesPage();
        await flushPromises();
        wrapper.vm.discoveryConfig.discovered_interfaces_max_return = null;

        await wrapper.vm.loadDiscoveredInterfaces();

        expect(wrapper.vm.discoveredInterfaces).toHaveLength(500);
    });

    it("paginates the discovered list and resets the page on filter change", async () => {
        stubDiscovered(120);
        const wrapper = mountInterfacesPage();
        await flushPromises();
        wrapper.vm.discoveryConfig.discovered_interfaces_max_return = 500;
        await wrapper.vm.loadDiscoveredInterfaces();

        expect(wrapper.vm.sortedDiscoveredInterfaces).toHaveLength(120);
        expect(wrapper.vm.pagedDiscoveredInterfaces).toHaveLength(48);
        expect(wrapper.vm.discoveredPageCount).toBe(3);
        expect(wrapper.vm.discoveredRangeStart).toBe(1);
        expect(wrapper.vm.discoveredRangeEnd).toBe(48);

        wrapper.vm.discoveredPage = 3;
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.pagedDiscoveredInterfaces).toHaveLength(24);
        expect(wrapper.vm.discoveredRangeStart).toBe(97);

        wrapper.vm.discoveredStatusFilter = "connected";
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.discoveredPage).toBe(1);
    });

    it("clamps the page when the filtered list shrinks", async () => {
        stubDiscovered(120);
        const wrapper = mountInterfacesPage();
        await flushPromises();
        wrapper.vm.discoveredStatusFilter = "all";
        await wrapper.vm.loadDiscoveredInterfaces();

        wrapper.vm.discoveredPage = 3;
        wrapper.vm.discoveredInterfaces = wrapper.vm.discoveredInterfaces.slice(0, 10);
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.discoveredPage).toBe(1);
    });
});
