import { flushPromises, mount } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import RNPathPage from "@/components/tools/RNPathPage.vue";
import GlobalEmitter from "@/js/GlobalEmitter";
import { EMITTER_EVENTS } from "@/js/constants";
import { mountToolsPageGlobals } from "./testI18n.js";

describe("RNPathPage.vue", () => {
    let axiosMock;

    beforeEach(() => {
        axiosMock = {
            get: vi.fn(),
            post: vi.fn(),
        };
        window.api = axiosMock;

        axiosMock.get.mockImplementation((url) => {
            if (url.startsWith("/api/v1/rnpath/table")) {
                return Promise.resolve({
                    data: {
                        table: [
                            {
                                hash: "a".repeat(32),
                                hops: 1,
                                via: "b".repeat(32),
                                interface: "UDP",
                                expires: 1234567890,
                            },
                        ],
                        total: 1,
                        responsive: 1,
                        unresponsive: 0,
                    },
                });
            }
            if (url === "/api/v1/rnpath/rates") {
                return Promise.resolve({
                    data: {
                        rates: [
                            {
                                hash: "c".repeat(32),
                                last: 1234567890,
                                timestamps: [],
                                rate_violations: 0,
                                blocked_until: 0,
                            },
                        ],
                    },
                });
            }
            if (url === "/api/v1/reticulum/interfaces") {
                return Promise.resolve({
                    data: {
                        interfaces: { UDP: {} },
                    },
                });
            }
            if (url === "/api/v1/reticulum/discovered-interfaces") {
                return Promise.resolve({
                    data: {
                        interfaces: [{ name: "Discovered-IF" }],
                        active: [{ name: "Active-IF" }],
                    },
                });
            }
            return Promise.resolve({ data: {} });
        });
    });

    const mountedWrappers = [];

    afterEach(() => {
        while (mountedWrappers.length) {
            mountedWrappers.pop()?.unmount();
        }
        delete window.api;
    });

    const mountRNPathPage = () => {
        const wrapper = mount(RNPathPage, {
            global: mountToolsPageGlobals(),
        });
        mountedWrappers.push(wrapper);
        return wrapper;
    };

    it("renders and loads data", async () => {
        const wrapper = mountRNPathPage();
        await vi.waitFor(() => expect(wrapper.vm.isLoading).toBe(false));

        expect(wrapper.text()).toContain("RNPath");
        expect(wrapper.vm.pathTable.length).toBe(1);
        expect(wrapper.vm.rateTable.length).toBe(1);
        expect(wrapper.vm.interfaces).toEqual(["Active-IF", "Discovered-IF", "UDP"]);
    });

    it("switches tabs", async () => {
        const wrapper = mountRNPathPage();
        await vi.waitFor(() => expect(wrapper.vm.isLoading).toBe(false));

        const ratesButton = wrapper.findAll("button").find((b) => b.text() === "Rates");
        await ratesButton.trigger("click");
        expect(wrapper.vm.tab).toBe("rates");

        const actionsButton = wrapper.findAll("button").find((b) => b.text() === "Actions");
        await actionsButton.trigger("click");
        expect(wrapper.vm.tab).toBe("actions");
    });

    it("calls request path API", async () => {
        const wrapper = mountRNPathPage();
        await vi.waitFor(() => expect(wrapper.vm.isLoading).toBe(false));

        await wrapper.setData({ tab: "actions", requestHash: "d".repeat(32) });

        const requestButton = wrapper.findAll("button").find((b) => b.text() === "Request");
        await requestButton.trigger("click");

        expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/rnpath/request", {
            destination_hash: "d".repeat(32),
        });
    });

    it("reloads the path table after an identity switch", async () => {
        const wrapper = mountRNPathPage();
        await vi.waitFor(() => expect(wrapper.vm.pathTable[0]?.hash).toBe("a".repeat(32)));

        axiosMock.get.mockImplementation((url) => {
            if (url.startsWith("/api/v1/rnpath/table")) {
                return Promise.resolve({
                    data: {
                        table: [
                            {
                                hash: "e".repeat(32),
                                hops: 2,
                                via: "f".repeat(32),
                                interface: "TCP",
                                expires: 1234567890,
                            },
                        ],
                        total: 1,
                        responsive: 1,
                        unresponsive: 0,
                    },
                });
            }
            if (url === "/api/v1/rnpath/rates") {
                return Promise.resolve({ data: { rates: [] } });
            }
            if (url === "/api/v1/reticulum/interfaces") {
                return Promise.resolve({ data: { interfaces: { TCP: {} } } });
            }
            if (url === "/api/v1/reticulum/discovered-interfaces") {
                return Promise.resolve({ data: { interfaces: [], active: [] } });
            }
            return Promise.resolve({ data: {} });
        });

        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "id-b" });
        expect(wrapper.vm.pathTable).toEqual([]);
        await flushPromises();
        await vi.waitFor(() => expect(wrapper.vm.pathTable[0]?.hash).toBe("e".repeat(32)));
        expect(wrapper.vm.pathTable[0].hash).not.toBe("a".repeat(32));
    });
});
