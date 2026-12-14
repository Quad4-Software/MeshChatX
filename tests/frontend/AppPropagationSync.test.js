import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import ToastUtils from "../../meshchatx/src/frontend/js/ToastUtils";
import { createShellRouter, mountAppShell, readyAppShell, defaultShellAxiosGet } from "./fixtures/mountAppShell.js";

vi.mock("../../meshchatx/src/frontend/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
        loading: vi.fn(),
        dismiss: vi.fn(),
        show: vi.fn(),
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

vi.mock("../../meshchatx/src/frontend/js/DialogUtils", () => ({
    default: {
        confirm: vi.fn(() => Promise.resolve(true)),
    },
}));

const syncingStates = [
    "path_requested",
    "link_establishing",
    "link_established",
    "request_sent",
    "receiving",
    "response_received",
];

describe("App propagation sync", () => {
    const axiosMock = {
        get: vi.fn(),
        post: vi.fn(),
    };
    let wrapper;
    let router;

    beforeEach(() => {
        vi.clearAllMocks();
        vi.useFakeTimers();
        window.api = axiosMock;
        globalThis.api = axiosMock;
        router = createShellRouter();
    });

    afterEach(() => {
        if (wrapper) {
            wrapper.unmount();
            wrapper = undefined;
        }
        vi.useRealTimers();
    });

    async function mounted() {
        ({ wrapper, router } = await mountAppShell({ router }));
        await readyAppShell(wrapper, 0);
        wrapper.vm.config = {
            lxmf_preferred_propagation_node_destination_hash: "deadbeef",
        };
        return wrapper;
    }

    it("shows detailed success toast with stored, confirmations and hidden counts", async () => {
        axiosMock.post.mockImplementation((url) => {
            if (url === "/api/v1/lxmf/propagation-node/sync") {
                return Promise.resolve({ data: { message: "Sync is starting" } });
            }
            return Promise.resolve({ data: { message: "ok" } });
        });
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/lxmf/propagation-node/status") {
                return Promise.resolve({
                    data: {
                        propagation_node_status: {
                            state: "complete",
                            progress: 100,
                            messages_received: 8,
                            messages_stored: 3,
                            delivery_confirmations: 2,
                            messages_hidden: 3,
                        },
                    },
                });
            }
            return defaultShellAxiosGet()(url);
        });

        await mounted();
        await wrapper.vm.syncPropagationNode();
        await vi.runOnlyPendingTimersAsync();

        expect(ToastUtils.loading).not.toHaveBeenCalled();
        expect(ToastUtils.dismiss).toHaveBeenCalledWith("propagation-sync-status");
        expect(ToastUtils.success).toHaveBeenCalledWith(
            "Sync complete. 8 messages received. (3 stored, 2 confirmations, 3 hidden)"
        );
        expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/lxmf/propagation-node/sync");
        expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/destination/deadbeef/request-path");
        expect(ToastUtils.error).not.toHaveBeenCalled();
    });

    it("polls status while syncing and updates live loading toast", async () => {
        axiosMock.post.mockImplementation((url) => {
            if (url === "/api/v1/lxmf/propagation-node/sync") {
                return Promise.resolve({ data: { message: "Sync is starting" } });
            }
            return Promise.resolve({ data: { message: "ok" } });
        });
        let statusCalls = 0;
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/lxmf/propagation-node/status") {
                statusCalls += 1;
                if (statusCalls < 3) {
                    return Promise.resolve({
                        data: {
                            propagation_node_status: {
                                state: "path_requested",
                                progress: 12,
                                messages_received: 0,
                                messages_stored: 0,
                                delivery_confirmations: 0,
                                messages_hidden: 0,
                            },
                        },
                    });
                }
                return Promise.resolve({
                    data: {
                        propagation_node_status: {
                            state: "complete",
                            progress: 100,
                            messages_received: 2,
                            messages_stored: 1,
                            delivery_confirmations: 1,
                            messages_hidden: 0,
                        },
                    },
                });
            }
            return defaultShellAxiosGet()(url);
        });

        await mounted();
        const syncPromise = wrapper.vm.syncPropagationNode();
        await vi.runOnlyPendingTimersAsync();
        vi.advanceTimersByTime(500);
        await vi.runOnlyPendingTimersAsync();
        await syncPromise;

        expect(statusCalls).toBeGreaterThanOrEqual(3);
        expect(ToastUtils.loading).toHaveBeenCalledWith("Syncing: Requesting path (12%)", 0, "propagation-sync-status");
        expect(ToastUtils.dismiss).toHaveBeenCalledWith("propagation-sync-status");
        expect(ToastUtils.success).toHaveBeenCalled();
    });

    it("uses translated status in error toast when sync ends in a failure state", async () => {
        axiosMock.post.mockImplementation((url) => {
            if (url === "/api/v1/lxmf/propagation-node/sync") {
                return Promise.resolve({ data: { message: "Sync is starting" } });
            }
            return Promise.resolve({ data: { message: "ok" } });
        });
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/lxmf/propagation-node/status") {
                return Promise.resolve({
                    data: {
                        propagation_node_status: {
                            state: "no_path",
                            progress: 0,
                            messages_received: 0,
                            messages_stored: 0,
                            delivery_confirmations: 0,
                            messages_hidden: 0,
                        },
                    },
                });
            }
            return defaultShellAxiosGet()(url);
        });

        await mounted();
        await wrapper.vm.syncPropagationNode();
        await vi.runOnlyPendingTimersAsync();

        expect(ToastUtils.error).toHaveBeenCalledWith("Sync error: No path to node");
        expect(ToastUtils.success).not.toHaveBeenCalled();
    });

    it("still starts sync when request-path fails (stale CSRF / brief offline after background)", async () => {
        let syncCalled = false;
        axiosMock.post.mockImplementation((url) => {
            if (url === "/api/v1/lxmf/propagation-node/sync") {
                syncCalled = true;
                return Promise.resolve({ data: { message: "Sync is starting" } });
            }
            return Promise.reject(
                Object.assign(new Error("HTTP 403"), {
                    response: { status: 403, data: { error: "Invalid or missing CSRF token" } },
                })
            );
        });
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/lxmf/propagation-node/status") {
                return Promise.resolve({
                    data: {
                        propagation_node_status: {
                            state: "complete",
                            progress: 100,
                            messages_received: 1,
                            messages_stored: 1,
                            delivery_confirmations: 0,
                            messages_hidden: 0,
                        },
                    },
                });
            }
            return defaultShellAxiosGet()(url);
        });

        await mounted();
        await wrapper.vm.syncPropagationNode();
        await vi.runOnlyPendingTimersAsync();

        expect(syncCalled).toBe(true);
        expect(ToastUtils.success).toHaveBeenCalled();
        expect(ToastUtils.error).not.toHaveBeenCalled();
    });

    it("shows a configure action when sync fails with propagation_node_not_configured", async () => {
        axiosMock.post.mockImplementation((url) => {
            if (url === "/api/v1/lxmf/propagation-node/sync") {
                return Promise.reject(
                    Object.assign(new Error("HTTP 400"), {
                        response: {
                            status: 400,
                            data: {
                                error: "A propagation node must be configured to sync messages.",
                                code: "propagation_node_not_configured",
                            },
                        },
                    })
                );
            }
            return Promise.resolve({ data: { message: "ok" } });
        });
        axiosMock.get.mockImplementation((url) => defaultShellAxiosGet()(url));

        const pushSpy = vi.spyOn(router, "push");
        await mounted();
        await wrapper.vm.syncPropagationNode();

        expect(wrapper.vm.userInitiatedPropagationSync).toBe(false);
        expect(ToastUtils.show).toHaveBeenCalledWith(
            "A propagation node must be configured to sync messages.",
            "error",
            8000,
            "propagation-node-not-configured",
            expect.objectContaining({ label: "Configure" })
        );
        expect(ToastUtils.error).not.toHaveBeenCalled();

        const action = ToastUtils.show.mock.calls[0][4];
        action.handler();
        expect(pushSpy).toHaveBeenCalledWith({ name: "propagation-nodes" });
    });

    it("clears stuck userInitiatedPropagationSync when status returns idle after background", async () => {
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/lxmf/propagation-node/status") {
                return Promise.resolve({
                    data: {
                        propagation_node_status: {
                            state: "idle",
                            progress: 0,
                            messages_received: 0,
                            messages_stored: 0,
                            delivery_confirmations: 0,
                            messages_hidden: 0,
                        },
                    },
                });
            }
            return defaultShellAxiosGet()(url);
        });

        await mounted();
        wrapper.vm.userInitiatedPropagationSync = true;
        wrapper.vm.propagationNodeStatus = { state: "path_requested", progress: 5 };
        expect(wrapper.vm.isSyncingPropagationNode).toBe(true);

        await wrapper.vm.updatePropagationNodeStatus();

        expect(wrapper.vm.userInitiatedPropagationSync).toBe(false);
        expect(wrapper.vm.propagationNodeStatus.state).toBe("idle");
        expect(wrapper.vm.isSyncingPropagationNode).toBe(false);
    });
});
