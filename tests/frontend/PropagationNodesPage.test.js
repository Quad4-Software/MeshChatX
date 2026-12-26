import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import PropagationNodesPage from "../../meshchatx/src/frontend/components/propagation-nodes/PropagationNodesPage.vue";
import ToastUtils from "../../meshchatx/src/frontend/js/ToastUtils";
import GlobalEmitter from "../../meshchatx/src/frontend/js/GlobalEmitter";
import { EMITTER_EVENTS } from "../../meshchatx/src/frontend/js/constants";
import { mountToolsPageGlobals } from "./testI18n.js";

vi.mock("../../meshchatx/src/frontend/js/WebSocketConnection", () => ({
    default: {
        on: vi.fn(),
        off: vi.fn(),
    },
}));

vi.mock("../../meshchatx/src/frontend/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
    },
}));

describe("PropagationNodesPage", () => {
    const axiosMock = {
        get: vi.fn(),
        post: vi.fn(),
        patch: vi.fn(),
    };

    const defaultConfig = {
        lxmf_preferred_propagation_node_destination_hash: null,
        lxmf_preferred_propagation_node_auto_select: false,
        lxmf_local_propagation_node_address_hash: null,
        display_name: "Local",
        lxmf_delivery_transfer_limit_in_bytes: 10000000,
        lxmf_propagation_transfer_limit_in_bytes: 256000,
        lxmf_propagation_sync_limit_in_bytes: 10240000,
        lxmf_propagation_node_stamp_cost: 16,
    };

    function mountPropagationPage(options = {}) {
        const { useFullI18n, global: globalOverrides, ...rest } = options;
        const toolGlobals = mountToolsPageGlobals();
        const globals = useFullI18n
            ? toolGlobals
            : {
                  stubs: toolGlobals.stubs,
                  mocks: {
                      $t: (key, params) => {
                          if (params && params.count !== undefined) {
                              return `${key}:${params.count}`;
                          }
                          return key;
                      },
                  },
              };
        return mount(PropagationNodesPage, {
            global: {
                ...globals,
                stubs: {
                    ...globals.stubs,
                    ToolsPageHeader: {
                        template: "<div data-testid='tools-header'><slot name='actions' /></div>",
                    },
                    ...(globalOverrides?.stubs || {}),
                },
                mocks: {
                    ...(globals.mocks || {}),
                    ...(globalOverrides?.mocks || {}),
                },
                directives: {
                    "click-outside": vi.fn(),
                    ...(globalOverrides?.directives || {}),
                },
            },
            ...rest,
        });
    }

    function stubConfigAndListGets() {
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config" || String(url).includes("/config")) {
                return Promise.resolve({ data: { config: { ...defaultConfig } } });
            }
            if (String(url).includes("propagation-nodes")) {
                return Promise.resolve({ data: { lxmf_propagation_nodes: [] } });
            }
            return Promise.resolve({ data: { path: null } });
        });
    }

    beforeEach(() => {
        vi.useFakeTimers();
        vi.clearAllMocks();
        window.api = axiosMock;
        stubConfigAndListGets();
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it("finds local propagation node from list", async () => {
        const wrapper = mountPropagationPage();
        await flushPromises();
        wrapper.vm.propagationNodes = [
            { destination_hash: "remote-a", is_local_node: false },
            { destination_hash: "local-node", is_local_node: true },
        ];
        await flushPromises();
        expect(wrapper.vm.localPropagationNode.destination_hash).toBe("local-node");
        wrapper.unmount();
    });

    it("uses local propagation node as preferred", async () => {
        const wrapper = mountPropagationPage();
        await flushPromises();
        wrapper.vm.propagationNodes = [{ destination_hash: "local-node", is_local_node: true }];
        const useSpy = vi.spyOn(wrapper.vm, "usePropagationNode").mockResolvedValue(true);
        const pathSpy = vi.spyOn(wrapper.vm, "requestPathForNode").mockResolvedValue(undefined);
        await wrapper.vm.useLocalPropagationNode();
        expect(useSpy).toHaveBeenCalledWith("local-node");
        expect(pathSpy).toHaveBeenCalledWith("local-node");
        wrapper.unmount();
    });

    it("prefers runtime local node state for running indicator", async () => {
        const wrapper = mountPropagationPage();
        await flushPromises();
        wrapper.vm.propagationNodes = [
            {
                destination_hash: "local",
                is_local_node: true,
                is_propagation_enabled: true,
                local_node_stats: { is_running: false },
            },
        ];
        await flushPromises();
        expect(wrapper.vm.localNodeIsRunning).toBe(false);
        wrapper.unmount();
    });

    it("formats storage usage with limit when available", async () => {
        const wrapper = mountPropagationPage();
        await flushPromises();
        const text = wrapper.vm.formatStorageUsage({
            messagestore_bytes: 76500,
            messagestore_limit_bytes: 10240000,
        });
        expect(text).toBe("76.5 KB / 10.24 MB");
        wrapper.unmount();
    });

    it("debounces propagation transfer limit save", async () => {
        const wrapper = mountPropagationPage();
        await flushPromises();
        wrapper.vm.propagationLimitInputMb = 1.234;
        const updateSpy = vi.spyOn(wrapper.vm, "updateConfig").mockResolvedValue(true);
        await wrapper.vm.onPropagationTransferLimitChange();
        expect(updateSpy).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(500);
        expect(updateSpy).toHaveBeenCalledWith({
            lxmf_propagation_transfer_limit_in_bytes: 1234000,
        });
        wrapper.unmount();
    });

    it("debounces propagation stamp cost save with bounds", async () => {
        const wrapper = mountPropagationPage();
        await flushPromises();
        wrapper.vm.config.lxmf_propagation_node_stamp_cost = 3;
        const updateSpy = vi.spyOn(wrapper.vm, "updateConfig").mockResolvedValue(true);
        await wrapper.vm.onPropagationStampCostChange();
        await vi.advanceTimersByTimeAsync(500);
        expect(updateSpy).toHaveBeenCalledWith({
            lxmf_propagation_node_stamp_cost: 13,
        });
        wrapper.unmount();
    });

    it("stops and restarts local node via API", async () => {
        axiosMock.post.mockResolvedValue({ data: {} });
        const wrapper = mountPropagationPage();
        await flushPromises();
        vi.spyOn(wrapper.vm, "getConfig").mockResolvedValue(undefined);
        vi.spyOn(wrapper.vm, "loadPropagationNodes").mockResolvedValue(undefined);
        vi.spyOn(wrapper.vm, "refreshPriorityNodePaths").mockResolvedValue(undefined);

        await wrapper.vm.stopLocalPropagationNode();
        await wrapper.vm.restartLocalPropagationNode();

        expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/lxmf/propagation-node/stop");
        expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/lxmf/propagation-node/restart");
        expect(ToastUtils.success).toHaveBeenCalledTimes(2);
        wrapper.unmount();
    });

    it("triggers announce via icon action", async () => {
        axiosMock.post.mockResolvedValue({ data: {} });
        const wrapper = mountPropagationPage();
        await flushPromises();
        vi.spyOn(wrapper.vm, "loadPropagationNodes").mockResolvedValue(undefined);
        vi.spyOn(wrapper.vm, "refreshPriorityNodePaths").mockResolvedValue(undefined);
        await wrapper.vm.announceNow();
        expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/announce");
        expect(ToastUtils.success).toHaveBeenCalledWith("tools.propagation_nodes.announce_triggered");
        wrapper.unmount();
    });

    it("resets local node display name to Anonymous Peer", async () => {
        const wrapper = mountPropagationPage();
        await flushPromises();
        wrapper.vm.localNodeDisplayNameDraft = "Custom Name";
        const saveSpy = vi.spyOn(wrapper.vm, "saveLocalNodeDisplayName").mockResolvedValue(undefined);
        await wrapper.vm.resetLocalNodeDisplayName();
        expect(wrapper.vm.localNodeDisplayNameDraft).toBe("Anonymous Peer");
        expect(saveSpy).toHaveBeenCalledTimes(1);
        wrapper.unmount();
    });

    it("uses collapsed manager on small screens", async () => {
        const originalMatchMedia = window.matchMedia;
        window.matchMedia = vi.fn().mockReturnValue({ matches: true });
        const wrapper = mountPropagationPage();
        await flushPromises();
        expect(wrapper.vm.isLocalManagerCollapsed).toBe(true);
        window.matchMedia = originalMatchMedia;
        wrapper.unmount();
    });

    it("saves local display name and announces immediately", async () => {
        axiosMock.patch.mockResolvedValue({
            data: {
                config: {
                    display_name: "Friendly Node",
                    lxmf_delivery_transfer_limit_in_bytes: 10000000,
                    lxmf_propagation_transfer_limit_in_bytes: 256000,
                    lxmf_propagation_sync_limit_in_bytes: 10240000,
                },
            },
        });
        axiosMock.post.mockResolvedValue({ data: {} });

        const wrapper = mountPropagationPage();
        await flushPromises();
        wrapper.vm.localNodeDisplayNameDraft = " Friendly Node ";
        wrapper.vm.config = {
            lxmf_delivery_transfer_limit_in_bytes: 10000000,
            lxmf_propagation_transfer_limit_in_bytes: 256000,
            lxmf_propagation_sync_limit_in_bytes: 10240000,
        };
        vi.spyOn(wrapper.vm, "syncManagerInputsFromConfig");
        vi.spyOn(wrapper.vm, "loadPropagationNodes").mockResolvedValue(undefined);
        vi.spyOn(wrapper.vm, "refreshPriorityNodePaths").mockResolvedValue(undefined);

        await wrapper.vm.saveLocalNodeDisplayName();

        expect(axiosMock.patch).toHaveBeenCalledWith("/api/v1/config", {
            display_name: "Friendly Node",
        });
        expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/announce");
        expect(ToastUtils.success).toHaveBeenCalledWith("tools.propagation_nodes.name_saved");
        wrapper.unmount();
    });

    it("fetches path for a destination hash", async () => {
        axiosMock.post.mockResolvedValueOnce({
            data: {
                path: { hops: 2, next_hop_interface: "TCP Client" },
            },
        });
        const wrapper = mountPropagationPage();
        await flushPromises();
        await wrapper.vm.requestPathForNode("abcd");
        expect(axiosMock.post).toHaveBeenCalledWith(
            "/api/v1/destination/abcd/path",
            {},
            {
                params: { timeout: 4 },
            }
        );
        expect(wrapper.vm.nodePathsByHash.abcd).toEqual({ hops: 2, next_hop_interface: "TCP Client" });
        wrapper.unmount();
    });

    it("sets preferred node from a pasted hash and turns off auto-select", async () => {
        const wrapper = mountPropagationPage();
        await flushPromises();
        wrapper.vm.config = { lxmf_preferred_propagation_node_auto_select: true };
        const pathSpy = vi.spyOn(wrapper.vm, "requestPathForNode").mockResolvedValue(undefined);
        const updateSpy = vi.spyOn(wrapper.vm, "updateConfig").mockResolvedValue(true);
        await wrapper.vm.usePropagationNode("<A39610C89D18BB48C73E429582423C24>");
        expect(updateSpy).toHaveBeenCalledWith({
            lxmf_preferred_propagation_node_destination_hash: "a39610c89d18bb48c73e429582423c24",
            lxmf_preferred_propagation_node_auto_select: false,
        });
        expect(wrapper.vm.manualHashDraft).toBe("a39610c89d18bb48c73e429582423c24");
        expect(ToastUtils.success).toHaveBeenCalledWith("tools.propagation_nodes.preferred_set");
        expect(pathSpy).toHaveBeenCalledWith("a39610c89d18bb48c73e429582423c24");
        wrapper.unmount();
    });

    it("rejects an invalid preferred node hash", async () => {
        const wrapper = mountPropagationPage();
        await flushPromises();
        wrapper.vm.config = { lxmf_preferred_propagation_node_auto_select: false };
        const updateSpy = vi.spyOn(wrapper.vm, "updateConfig");
        const pathSpy = vi.spyOn(wrapper.vm, "requestPathForNode");
        await wrapper.vm.usePropagationNode("nope");
        expect(updateSpy).not.toHaveBeenCalled();
        expect(ToastUtils.error).toHaveBeenCalledWith("tools.propagation_nodes.invalid_hash");
        expect(pathSpy).not.toHaveBeenCalled();
        wrapper.unmount();
    });

    it("normalizes a pasted hash in the draft field", async () => {
        const wrapper = mountPropagationPage();
        await flushPromises();
        const event = {
            clipboardData: { getData: () => "<a39610c89d18bb48c73e429582423c24>" },
            preventDefault: vi.fn(),
        };
        wrapper.vm.onManualHashPaste(event);
        expect(event.preventDefault).toHaveBeenCalled();
        expect(wrapper.vm.manualHashDraft).toBe("a39610c89d18bb48c73e429582423c24");
        wrapper.unmount();
    });

    it("pastePreferredHash sets the preferred node from clipboard text", async () => {
        const wrapper = mountPropagationPage();
        await flushPromises();
        const useSpy = vi.spyOn(wrapper.vm, "usePropagationNode").mockResolvedValue(true);
        vi.stubGlobal("navigator", {
            clipboard: {
                readText: vi.fn().mockResolvedValue("<A39610C89D18BB48C73E429582423C24>"),
            },
        });
        Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
        await wrapper.vm.pastePreferredHash();
        expect(wrapper.vm.manualHashDraft).toBe("a39610c89d18bb48c73e429582423c24");
        expect(useSpy).toHaveBeenCalledWith("a39610c89d18bb48c73e429582423c24");
        wrapper.unmount();
    });

    it("clears preferred node and draft", async () => {
        const wrapper = mountPropagationPage();
        await flushPromises();
        wrapper.vm.manualHashDraft = "a39610c89d18bb48c73e429582423c24";
        const updateSpy = vi.spyOn(wrapper.vm, "updateConfig").mockResolvedValue(true);
        await wrapper.vm.stopUsingPropagationNode();
        expect(updateSpy).toHaveBeenCalledWith({
            lxmf_preferred_propagation_node_destination_hash: null,
        });
        expect(wrapper.vm.manualHashDraft).toBe("");
        expect(ToastUtils.success).toHaveBeenCalledWith("tools.propagation_nodes.preferred_cleared");
        wrapper.unmount();
    });

    it("defaults the hosted manager to collapsed", async () => {
        const wrapper = mountPropagationPage();
        await flushPromises();
        expect(wrapper.vm.isLocalManagerCollapsed).toBe(true);
        wrapper.unmount();
    });

    it("formats path labels through i18n", async () => {
        const wrapper = mountPropagationPage({
            global: {
                mocks: {
                    $t: (key, params) => {
                        if (key === "tools.propagation_nodes.no_path") return "No path yet";
                        if (key === "tools.propagation_nodes.hop_one") return "1 hop";
                        if (key === "tools.propagation_nodes.hop_many") return `${params.count} hops`;
                        if (key === "tools.propagation_nodes.path_via") return `${params.hops} via ${params.iface}`;
                        return key;
                    },
                },
            },
        });
        await flushPromises();
        expect(wrapper.vm.formatPathLabel(null)).toBe("No path yet");
        expect(wrapper.vm.formatPathLabel({ hops: 1, next_hop_interface: "TCP" })).toBe("1 hop via TCP");
        expect(wrapper.vm.formatPathLabel({ hops: 3, next_hop_interface: "RNode" })).toBe("3 hops via RNode");
        wrapper.unmount();
    });

    it("skips selecting a node that is already preferred", async () => {
        const wrapper = mountPropagationPage();
        await flushPromises();
        wrapper.vm.config = {
            lxmf_preferred_propagation_node_destination_hash: "aabbccddeeff00112233445566778899",
        };
        const useSpy = vi.spyOn(wrapper.vm, "usePropagationNode").mockResolvedValue(true);
        expect(wrapper.vm.isPreferredNode("aabbccddeeff00112233445566778899")).toBe(true);
        await wrapper.vm.selectPreferredNode("aabbccddeeff00112233445566778899");
        expect(useSpy).not.toHaveBeenCalled();
        await wrapper.vm.selectPreferredNode("11223344556677889900aabbccddeeff");
        expect(useSpy).toHaveBeenCalledWith("11223344556677889900aabbccddeeff");
        wrapper.unmount();
    });

    it("keeps hosted controls collapsed so announced nodes stay visible", async () => {
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config") {
                return Promise.resolve({
                    data: {
                        config: {
                            lxmf_preferred_propagation_node_destination_hash: null,
                            lxmf_preferred_propagation_node_auto_select: false,
                            lxmf_local_propagation_node_address_hash: "11223344556677889900aabbccddeeff",
                            display_name: "Local",
                            lxmf_delivery_transfer_limit_in_bytes: 10000000,
                            lxmf_propagation_transfer_limit_in_bytes: 256000,
                            lxmf_propagation_sync_limit_in_bytes: 10240000,
                            lxmf_propagation_node_stamp_cost: 16,
                        },
                    },
                });
            }
            if (String(url).includes("propagation-nodes")) {
                return Promise.resolve({
                    data: {
                        lxmf_propagation_nodes: [
                            {
                                destination_hash: "aabbccddeeff00112233445566778899",
                                operator_display_name: "Alpha Node",
                                updated_at: "2026-01-01T00:00:00Z",
                                is_local_node: false,
                                is_propagation_enabled: true,
                            },
                        ],
                    },
                });
            }
            return Promise.resolve({ data: { path: null } });
        });

        const wrapper = mountPropagationPage({ useFullI18n: true });
        await flushPromises();

        expect(wrapper.vm.isLocalManagerCollapsed).toBe(true);
        expect(wrapper.find("[data-testid=prop-nodes-hosted-expanded]").exists()).toBe(false);
        const list = wrapper.find("[data-testid=prop-nodes-list]");
        expect(list.exists()).toBe(true);
        expect(list.classes()).toEqual(expect.arrayContaining(["flex-1", "min-h-0", "overflow-y-auto"]));
        expect(wrapper.text()).toContain("Alpha Node");
        expect(wrapper.text()).not.toContain("Set preferred");
        expect(wrapper.text()).not.toContain("Stop using");
        expect(wrapper.find("[data-testid=prop-nodes-search]").exists()).toBe(true);
        expect(wrapper.find("[data-testid=prop-nodes-search]").element.parentElement.className).toContain("flex-1");
        expect(wrapper.find("[data-testid=prop-nodes-sort]").exists()).toBe(true);
        expect(wrapper.find("[data-testid=prop-nodes-sort]").classes()).not.toContain("input-field");

        axiosMock.patch.mockResolvedValue({
            data: {
                config: {
                    lxmf_preferred_propagation_node_destination_hash: "aabbccddeeff00112233445566778899",
                    lxmf_preferred_propagation_node_auto_select: false,
                    lxmf_local_propagation_node_address_hash: "11223344556677889900aabbccddeeff",
                    display_name: "Local",
                    lxmf_delivery_transfer_limit_in_bytes: 10000000,
                    lxmf_propagation_transfer_limit_in_bytes: 256000,
                    lxmf_propagation_sync_limit_in_bytes: 10240000,
                    lxmf_propagation_node_stamp_cost: 16,
                },
            },
        });
        await wrapper.find("[data-testid=prop-node-aabbccddeeff00112233445566778899]").trigger("click");
        await flushPromises();
        expect(axiosMock.patch).toHaveBeenCalledWith("/api/v1/config", {
            lxmf_preferred_propagation_node_destination_hash: "aabbccddeeff00112233445566778899",
        });

        await wrapper.find("[data-testid=prop-nodes-hosted-toggle]").trigger("click");
        expect(wrapper.find("[data-testid=prop-nodes-hosted-expanded]").exists()).toBe(true);
        wrapper.unmount();
    });

    it("reloads config and nodes after an identity switch", async () => {
        let displayName = "Identity A";
        let nodeHash = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/config" || String(url).includes("/config")) {
                return Promise.resolve({ data: { config: { ...defaultConfig, display_name: displayName } } });
            }
            if (String(url).includes("propagation-nodes")) {
                return Promise.resolve({
                    data: { lxmf_propagation_nodes: [{ destination_hash: nodeHash, is_local_node: false }] },
                });
            }
            return Promise.resolve({ data: { path: null } });
        });
        const wrapper = mountPropagationPage();
        await flushPromises();
        expect(wrapper.vm.config.display_name).toBe("Identity A");
        expect(wrapper.vm.propagationNodes[0].destination_hash).toBe(nodeHash);

        displayName = "Identity B";
        nodeHash = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "id-b" });
        await flushPromises();
        expect(wrapper.vm.config.display_name).toBe("Identity B");
        expect(wrapper.vm.propagationNodes[0].destination_hash).toBe(nodeHash);
        wrapper.unmount();
    });
});
