import { mount } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import NetworkVisualiser from "@/components/network-visualiser/NetworkVisualiser.vue";

// Mock vis-network and vis-data
vi.mock("vis-network", () => ({
    Network: vi.fn().mockImplementation(function () {
        return {
            on: vi.fn(),
            off: vi.fn(),
            destroy: vi.fn(),
            setOptions: vi.fn(),
            setData: vi.fn(),
            getPositions: vi.fn().mockReturnValue({ me: { x: 0, y: 0 } }),
        };
    }),
}));

vi.mock("vis-data", () => {
    class MockDataSet {
        constructor() {
            this._data = new Map();
        }
        add(data) {
            (Array.isArray(data) ? data : [data]).forEach((i) => this._data.set(i.id, i));
        }
        update(data) {
            (Array.isArray(data) ? data : [data]).forEach((i) => this._data.set(i.id, i));
        }
        remove(ids) {
            (Array.isArray(ids) ? ids : [ids]).forEach((id) => this._data.delete(id));
        }
        get(id) {
            return id === undefined ? Array.from(this._data.values()) : this._data.get(id) || null;
        }
        getIds() {
            return Array.from(this._data.keys());
        }
        get length() {
            return this._data.size;
        }
    }
    return { DataSet: MockDataSet };
});

describe("NetworkVisualiser Optimization and Abort", () => {
    let axiosMock;

    beforeEach(() => {
        axiosMock = {
            get: vi.fn().mockImplementation((url) => {
                if (url.includes("/api/v1/config")) return Promise.resolve({ data: { config: {} } });
                if (url.includes("/api/v1/interface-stats"))
                    return Promise.resolve({ data: { interface_stats: { interfaces: [] } } });
                if (url.includes("/api/v1/lxmf/conversations")) return Promise.resolve({ data: { conversations: [] } });
                if (url.includes("/api/v1/path-table"))
                    return Promise.resolve({ data: { path_table: [], total_count: 0 } });
                if (url.includes("/api/v1/announces"))
                    return Promise.resolve({ data: { announces: [], total_count: 0 } });
                return Promise.resolve({ data: {} });
            }),
            post: vi.fn().mockImplementation((url) => {
                if (url.includes("/api/v1/announces/query")) {
                    return Promise.resolve({ data: { announces: [], total_count: 0 } });
                }
                return Promise.resolve({ data: {} });
            }),
            isCancel: vi.fn().mockImplementation((e) => e && e.name === "AbortError"),
        };
        window.api = axiosMock;

        // Mock URL methods
        global.URL.createObjectURL = vi.fn().mockReturnValue("blob:mock");
        global.URL.revokeObjectURL = vi.fn();
    });

    afterEach(() => {
        delete window.api;
        vi.clearAllMocks();
    });

    const mountVisualiser = () => {
        return mount(NetworkVisualiser, {
            global: {
                mocks: { $t: (msg) => msg },
                stubs: { Toggle: true },
            },
        });
    };

    it("aborts pending requests on unmount", async () => {
        // Prevent auto-init
        const wrapper = mountVisualiser();
        vi.spyOn(wrapper.vm, "init").mockImplementation(() => {});

        const abortSpy = vi.spyOn(wrapper.vm.abortController, "abort");

        let signal;
        axiosMock.get.mockImplementationOnce((url, config) => {
            signal = config.signal;
            return new Promise(() => {});
        });

        wrapper.vm.getPathTableBatch();

        expect(axiosMock.get).toHaveBeenCalled();
        expect(signal.aborted).toBe(false);

        wrapper.unmount();

        expect(abortSpy).toHaveBeenCalled();
        expect(signal.aborted).toBe(true);
    });

    it("stops the deferred icon queue when aborted", async () => {
        const wrapper = mountVisualiser();
        vi.spyOn(wrapper.vm, "init").mockImplementation(() => {});

        wrapper.vm.pathTable = Array.from({ length: 200 }, (_, i) => ({ hash: `h${i}`, interface: "eth0", hops: 1 }));
        const iconInfo = { icon_name: "test", foreground_colour: "#000", background_colour: "#fff" };
        wrapper.vm.announces = wrapper.vm.pathTable.reduce((acc, cur) => {
            acc[cur.hash] = {
                destination_hash: cur.hash,
                aspect: "lxmf.delivery",
                display_name: "node",
                lxmf_user_icon: { ...iconInfo, icon_name: `t${cur.hash}` },
            };
            return acc;
        }, {});
        wrapper.vm.conversations = wrapper.vm.pathTable.reduce((acc, cur) => {
            acc[cur.hash] = { lxmf_user_icon: { ...iconInfo, icon_name: `t${cur.hash}` } };
            return acc;
        }, {});

        const pendingIcons = [];
        const createIconImageSpy = vi.spyOn(wrapper.vm, "createIconImage").mockImplementation(
            () =>
                new Promise((resolve) => {
                    pendingIcons.push(resolve);
                })
        );

        await wrapper.vm.processVisualization();

        const callsBeforeAbort = createIconImageSpy.mock.calls.length;
        expect(wrapper.vm.iconQueue.length + callsBeforeAbort).toBeGreaterThan(0);

        wrapper.vm.abortController.abort();
        pendingIcons.forEach((resolve) => resolve("blob:icon"));
        await Promise.resolve();
        await Promise.resolve();

        const callsAfterAbort = createIconImageSpy.mock.calls.length;
        expect(callsAfterAbort - callsBeforeAbort).toBeLessThanOrEqual(1);
    });

    it("parallelizes batch fetching", async () => {
        const wrapper = mountVisualiser();
        vi.spyOn(wrapper.vm, "init").mockImplementation(() => {});

        // Mock success with total_count > pageSize
        axiosMock.get.mockImplementation((url, config) => {
            if (url === "/api/v1/path-table") {
                return Promise.resolve({ data: { path_table: [], total_count: 5000 } });
            }
            return Promise.resolve({ data: {} });
        });

        wrapper.vm.pageSize = 1000;

        await wrapper.vm.getPathTableBatch();

        // Should have called offset 0, then offsets 1000, 2000, 3000, 4000
        // Total 5 calls
        expect(axiosMock.get).toHaveBeenCalledTimes(5);
    });

    it("applies LOD based on scale", async () => {
        const wrapper = mountVisualiser();
        vi.spyOn(wrapper.vm, "init").mockImplementation(() => {});
        wrapper.vm.network = {
            getScale: vi.fn(),
            destroy: vi.fn(),
        };

        const testNode = { id: "test", label: "Test Label", _originalSize: 25, _originalShape: "circularImage" };
        wrapper.vm.nodes.add(testNode);

        // Test Low LOD
        wrapper.vm.network.getScale.mockReturnValue(0.1);
        wrapper.vm.updateLOD();
        expect(wrapper.vm.currentLOD).toBe("low");
        let updatedNode = wrapper.vm.nodes.get("test");
        expect(updatedNode.shape).toBe("dot");
        expect(updatedNode.font.size).toBe(0);

        // Test Medium LOD
        wrapper.vm.network.getScale.mockReturnValue(0.3);
        wrapper.vm.updateLOD();
        expect(wrapper.vm.currentLOD).toBe("medium");
        updatedNode = wrapper.vm.nodes.get("test");
        expect(updatedNode.shape).toBe("circularImage");
        expect(updatedNode.font.size).toBe(0);

        // Test High LOD
        wrapper.vm.network.getScale.mockReturnValue(0.7);
        wrapper.vm.updateLOD();
        expect(wrapper.vm.currentLOD).toBe("high");
        updatedNode = wrapper.vm.nodes.get("test");
        expect(updatedNode.shape).toBe("circularImage");
        expect(updatedNode.font.size).toBe(11);
    });

    it("clears Blob URLs from icon cache on unmount", async () => {
        const wrapper = mountVisualiser();
        vi.spyOn(wrapper.vm, "init").mockImplementation(() => {});

        const mockBlobUrl = "blob:mock-url-1";
        wrapper.vm.iconCache["test-key"] = mockBlobUrl;

        const revokeSpy = vi.spyOn(URL, "revokeObjectURL");

        wrapper.unmount();

        expect(revokeSpy).toHaveBeenCalledWith(mockBlobUrl);
        expect(Object.keys(wrapper.vm.iconCache).length).toBe(0);
    });

    it("performance: LOD update time for 2000 nodes", async () => {
        const wrapper = mountVisualiser();
        vi.spyOn(wrapper.vm, "init").mockImplementation(() => {});
        wrapper.vm.network = { getScale: vi.fn(), destroy: vi.fn() };

        const nodeCount = 2000;
        const nodes = Array.from({ length: nodeCount }, (_, i) => ({
            id: `n${i}`,
            label: `Node ${i}`,
            _originalSize: 25,
            _originalShape: "circularImage",
        }));
        wrapper.vm.nodes.add(nodes);

        const start = performance.now();
        wrapper.vm.network.getScale.mockReturnValue(0.1); // Switch to low LOD
        wrapper.vm.updateLOD();
        const end = performance.now();

        console.log(`LOD update for ${nodeCount} nodes took ${(end - start).toFixed(2)}ms`);
        expect(end - start).toBeLessThan(100); // Should be very fast
    });

    it("fetches announces via bulk query endpoint", async () => {
        const wrapper = mountVisualiser();
        vi.spyOn(wrapper.vm, "init").mockImplementation(() => {});
        wrapper.vm.pathTable = [
            { hash: "aa", interface: "eth0", hops: 1 },
            { hash: "bb", interface: "eth0", hops: 2 },
        ];

        axiosMock.post.mockImplementation((url) => {
            if (url.includes("/api/v1/announces/query")) {
                return Promise.resolve({
                    data: {
                        announces: [
                            {
                                destination_hash: "aa",
                                aspect: "lxmf.delivery",
                                display_name: "A",
                                updated_at: new Date().toISOString(),
                            },
                        ],
                        total_count: 1,
                    },
                });
            }
            return Promise.resolve({ data: {} });
        });

        await wrapper.vm.ensureAnnouncesForPathHashes({ reset: true });
        expect(axiosMock.post).toHaveBeenCalledWith(
            "/api/v1/announces/query",
            expect.objectContaining({ destination_hashes: expect.arrayContaining(["aa", "bb"]) }),
            expect.any(Object)
        );
        expect(wrapper.vm.announces.aa).toBeTruthy();
    });

    it("reuses one cached icon for 500 nodes with identical lxmf_user_icon", async () => {
        const wrapper = mountVisualiser();
        vi.spyOn(wrapper.vm, "init").mockImplementation(() => {});

        // Setup 500 nodes with the same icon
        const iconInfo = { icon_name: "test", foreground_colour: "#000", background_colour: "#fff" };
        wrapper.vm.pathTable = Array.from({ length: 500 }, (_, i) => ({ hash: `h${i}`, interface: "eth0", hops: 1 }));
        wrapper.vm.announces = wrapper.vm.pathTable.reduce((acc, cur) => {
            acc[cur.hash] = {
                destination_hash: cur.hash,
                aspect: "lxmf.delivery",
                display_name: "node",
                lxmf_user_icon: iconInfo,
            };
            return acc;
        }, {});
        wrapper.vm.conversations = wrapper.vm.pathTable.reduce((acc, cur) => {
            acc[cur.hash] = { lxmf_user_icon: iconInfo };
            return acc;
        }, {});

        const createIconImageSpy = vi
            .spyOn(wrapper.vm, "createIconImage")
            .mockImplementation(async (iconName, foregroundColor, backgroundColor, size = 64) => {
                const cacheKey = `${iconName}-${foregroundColor}-${backgroundColor}-${size}`;
                if (wrapper.vm.iconCache[cacheKey]) {
                    return wrapper.vm.iconCache[cacheKey];
                }
                await Promise.resolve();
                const url = "blob:mock-icon";
                wrapper.vm.iconCache[cacheKey] = url;
                return url;
            });

        await wrapper.vm.processVisualization();
        await vi.waitFor(() => expect(wrapper.vm.iconQueueRunning || wrapper.vm.iconQueue.length > 0).toBe(false));
        expect(createIconImageSpy).toHaveBeenCalledTimes(1);

        await wrapper.vm.processVisualization();
        await vi.waitFor(() => expect(wrapper.vm.iconQueueRunning || wrapper.vm.iconQueue.length > 0).toBe(false));
        expect(createIconImageSpy).toHaveBeenCalledTimes(1);
    });
});
