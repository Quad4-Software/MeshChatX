// SPDX-License-Identifier: 0BSD

import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import NearbyPage from "@/components/tools/NearbyPage.vue";
import TrafficPage from "@/components/tools/TrafficPage.vue";
import BotsPage from "@/components/tools/BotsPage.vue";
import BotSetupPage from "@/components/tools/BotSetupPage.vue";
import IdentitiesPage from "@/components/settings/IdentitiesPage.vue";
import GlobalEmitter from "@/js/GlobalEmitter";
import ToastUtils from "@/js/ToastUtils";
import { EMITTER_EVENTS } from "@/js/constants";
import { mountToolsPageGlobals } from "./testI18n.js";

vi.mock("@/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
        warning: vi.fn(),
        info: vi.fn(),
        loading: vi.fn(),
        dismiss: vi.fn(),
    },
}));

vi.mock("@/js/DialogUtils", () => ({
    default: {
        confirm: vi.fn().mockResolvedValue(true),
        prompt: vi.fn().mockResolvedValue(null),
        alert: vi.fn(),
    },
}));

vi.mock("@/js/DownloadUtils", () => ({
    default: {
        downloadFromApiResponse: vi.fn(() => Promise.resolve()),
    },
}));

vi.mock("qrcode", () => ({
    default: {
        toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,test"),
    },
}));

function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

function nearbyGlobals() {
    const globals = mountToolsPageGlobals();
    globals.stubs = {
        ...globals.stubs,
        RouterLink: { template: "<a><slot/></a>", props: ["to"] },
    };
    return globals;
}

function botsGlobals(routerPush = vi.fn()) {
    return {
        mocks: {
            $t: (key) => key,
            $router: { push: routerPush },
            $route: { meta: {}, query: {} },
        },
        stubs: {
            MaterialDesignIcon: {
                template: '<div class="mdi-stub" :data-icon-name="iconName"></div>',
                props: ["iconName"],
            },
            ToolsPageHeader: true,
            LxmfUserIcon: true,
            LxmfIconEditor: true,
            LxmfConfigFields: true,
            BotCustomCommandsEditor: true,
            BotRrcFields: true,
        },
    };
}

const androidCaps = {
    supported: true,
    hotspot: true,
    wifi_join_specifier: true,
    wifi_aware: true,
    wifi_aware_available: true,
    wifi_direct: true,
    nfc: true,
    permission_nearby_wifi: true,
    hotspot_active: false,
    join_network_connected: false,
    satellite: { feature: true, enabled: null },
};

function nearbyApi(overrides = {}) {
    return {
        get: vi.fn((url) => {
            if (url === "/api/v1/locallink/capabilities") {
                return Promise.resolve({ data: androidCaps });
            }
            if (url === "/api/v1/locallink/hotspot/status") {
                return Promise.resolve({ data: { active: false } });
            }
            if (url === "/api/v1/reticulum/interfaces") {
                return Promise.resolve({ data: { interfaces: {} } });
            }
            if (url === "/api/v1/locallink/p2p/status") {
                return Promise.resolve({ data: { active: false } });
            }
            if (url === "/api/v1/locallink/aware/status") {
                return Promise.resolve({ data: { role: "off", session: false, peers: 0, links: 0 } });
            }
            if (url === "/api/v1/locallink/nfc/status") {
                return Promise.resolve({ data: { sharing: false, reading: false } });
            }
            return Promise.resolve({ data: {} });
        }),
        post: vi.fn(() => Promise.resolve({ data: { ok: true } })),
        ...overrides,
    };
}

describe("missed tools and settings pages race, leak, and edge regressions", () => {
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
        delete window.api;
        delete window.MeshChatXAndroid;
    });

    describe("NearbyPage", () => {
        beforeEach(() => {
            window.api = nearbyApi();
        });

        it("stops a camera stream that arrives after the page unmounts", async () => {
            const stop = vi.fn();
            const stream = {
                getVideoTracks: () => [{ stop }],
                getTracks: () => [{ stop }],
            };
            const pending = deferred();
            Object.defineProperty(navigator, "mediaDevices", {
                configurable: true,
                value: {
                    getUserMedia: vi.fn(() => pending.promise),
                },
            });
            const wrapper = mount(NearbyPage, { global: nearbyGlobals() });
            await flushPromises();
            const open = wrapper.vm.openScannerDialog();
            await flushPromises();
            wrapper.unmount();
            pending.resolve(stream);
            await open;
            await flushPromises();
            expect(stop).toHaveBeenCalled();
        });

        it("does not keep join polling after unmount", async () => {
            vi.useFakeTimers();
            window.api.post = vi.fn(() => Promise.resolve({ data: { ok: true, status: "requested" } }));
            const wrapper = mount(NearbyPage, { global: nearbyGlobals() });
            await flushPromises();
            await wrapper.vm.joinNetwork("PeerNet", "sekret123");
            const callsAfterJoin = window.api.get.mock.calls.length;
            wrapper.unmount();
            await vi.advanceTimersByTimeAsync(9000);
            expect(window.api.get.mock.calls.length).toBe(callsAfterJoin);
        });

        it("treats a malformed capabilities payload as unsupported", async () => {
            window.api = nearbyApi({
                get: vi.fn((url) => {
                    if (url === "/api/v1/locallink/capabilities") {
                        return Promise.resolve({ data: "nope" });
                    }
                    return Promise.resolve({ data: {} });
                }),
            });
            const wrapper = mount(NearbyPage, { global: nearbyGlobals() });
            await flushPromises();
            expect(wrapper.vm.capabilities).toEqual({ supported: false });
            expect(wrapper.text()).toContain("only available in the Android app");
            wrapper.unmount();
        });

        it("coerces non-finite aware peer counts to zero", async () => {
            window.api.get = vi.fn((url) => {
                if (url === "/api/v1/locallink/aware/status") {
                    return Promise.resolve({
                        data: { role: "subscribe", session: true, peers: Number.NaN, links: Infinity },
                    });
                }
                if (url === "/api/v1/locallink/capabilities") {
                    return Promise.resolve({ data: androidCaps });
                }
                return Promise.resolve({ data: {} });
            });
            const wrapper = mount(NearbyPage, { global: nearbyGlobals() });
            await flushPromises();
            await wrapper.vm.loadAwareStatus();
            expect(wrapper.vm.awareStatus.peers).toBe(0);
            expect(wrapper.vm.awareStatus.links).toBe(0);
            wrapper.unmount();
        });

        it("ignores a non-string nfc payload", async () => {
            window.api.get = vi.fn((url) => {
                if (url === "/api/v1/locallink/nfc/status") {
                    return Promise.resolve({ data: { last_payload: { ssid: "x" } } });
                }
                if (url === "/api/v1/locallink/capabilities") {
                    return Promise.resolve({ data: androidCaps });
                }
                return Promise.resolve({ data: {} });
            });
            const wrapper = mount(NearbyPage, { global: nearbyGlobals() });
            await flushPromises();
            await wrapper.vm.loadNfcStatus();
            expect(wrapper.vm.nfcLastPayload).toBeNull();
            wrapper.unmount();
        });

        it("does not apply a stale capabilities response after a newer load", async () => {
            const first = deferred();
            let capCalls = 0;
            window.api.get = vi.fn((url) => {
                if (url === "/api/v1/locallink/capabilities") {
                    capCalls += 1;
                    if (capCalls === 1) {
                        return first.promise;
                    }
                    return Promise.resolve({ data: { ...androidCaps, hotspot: false } });
                }
                return Promise.resolve({ data: {} });
            });
            const wrapper = mount(NearbyPage, { global: nearbyGlobals() });
            await flushPromises();
            await wrapper.vm.loadCapabilities();
            await flushPromises();
            first.resolve({ data: { ...androidCaps, hotspot: true, supported: true } });
            await flushPromises();
            expect(wrapper.vm.capabilities.hotspot).toBe(false);
            wrapper.unmount();
        });
    });

    describe("TrafficPage", () => {
        const mountPage = () => mount(TrafficPage, { global: mountToolsPageGlobals() });

        it("does not apply a traffic payload after unmount", async () => {
            const pending = deferred();
            window.api = {
                get: vi.fn(() => pending.promise),
            };
            const wrapper = mountPage();
            await flushPromises();
            wrapper.unmount();
            pending.resolve({
                data: {
                    totals: { tx_bps: 99, rx_bps: 99, tx_bytes: 99, rx_bytes: 99 },
                    history: [],
                },
            });
            await flushPromises();
            expect(wrapper.vm.data).toBeNull();
        });

        it("treats a non-array history payload as empty instead of throwing", async () => {
            window.api = {
                get: vi.fn(async () => ({
                    data: {
                        updated_at: Math.floor(Date.now() / 1000),
                        history: { 0: { tx_bps: 1 } },
                        hints: "bad",
                        components: { lxmf: {} },
                        peers: "nope",
                        transfers: null,
                        interfaces: { tcp: {} },
                        totals: { tx_bps: 1, rx_bps: 1, tx_bytes: 1, rx_bytes: 1 },
                    },
                })),
            };
            const wrapper = mountPage();
            await vi.waitFor(() => expect(wrapper.vm.data).toBeTruthy());
            expect(wrapper.vm.sparkGeometry.rows).toEqual([]);
            expect(wrapper.vm.hints).toEqual([]);
            expect(wrapper.vm.componentRows).toEqual([]);
            expect(wrapper.vm.peerRows).toEqual([]);
            expect(wrapper.vm.transferRows).toEqual([]);
            expect(wrapper.vm.interfaceRows).toEqual([]);
            wrapper.unmount();
        });

        it("formats non-finite rates and bytes as zero", async () => {
            window.api = {
                get: vi.fn(async () => ({ data: { totals: {}, history: [] } })),
            };
            const wrapper = mountPage();
            await flushPromises();
            expect(wrapper.vm.formatRate(Number.NaN)).toBe("0 B/s");
            expect(wrapper.vm.formatRate(Infinity)).toBe("0 B/s");
            expect(wrapper.vm.formatBytes(Number.NaN)).toBe("0 Bytes");
            expect(wrapper.vm.formatBytes(Infinity)).toBe("0 Bytes");
            expect(wrapper.vm.transferProgressPct({ progress: Number.NaN })).toBe(0);
            wrapper.unmount();
        });

        it("does not render NaN for a malformed updated_at", async () => {
            window.api = {
                get: vi.fn(async () => ({
                    data: {
                        updated_at: "nope",
                        history: [
                            { t: 1, tx_bps: 1, rx_bps: 1 },
                            { t: 2, tx_bps: 2, rx_bps: 2 },
                        ],
                        totals: {},
                    },
                })),
            };
            const wrapper = mountPage();
            await vi.waitFor(() => expect(wrapper.vm.data).toBeTruthy());
            expect(wrapper.vm.lastUpdatedLabel).toBe("");
            expect(wrapper.text()).not.toContain("NaN");
            wrapper.unmount();
        });

        it("clears the poll timer on unmount", async () => {
            vi.useFakeTimers();
            window.api = {
                get: vi.fn(async () => ({ data: { totals: {}, history: [] } })),
            };
            const wrapper = mountPage();
            await flushPromises();
            expect(wrapper.vm.pollTimer).toBeTruthy();
            wrapper.unmount();
            const calls = window.api.get.mock.calls.length;
            await vi.advanceTimersByTimeAsync(9000);
            expect(window.api.get.mock.calls.length).toBe(calls);
        });
    });

    describe("BotsPage", () => {
        function botsStatus(bots, templates = [{ id: "echo", name: "Echo Bot", description: "Echos" }]) {
            return {
                data: {
                    status: { bots },
                    templates,
                },
            };
        }

        it("ignores a stale status response after identity switch", async () => {
            const stale = deferred();
            let botsPayload = [{ id: "bot-a", name: "A", template_id: "echo", running: false }];
            window.api = {
                get: vi.fn((url) => {
                    if (url === "/api/v1/bots/status") {
                        if (botsPayload === "pending") {
                            return stale.promise;
                        }
                        return Promise.resolve(botsStatus(botsPayload));
                    }
                    return Promise.resolve({ data: {} });
                }),
                post: vi.fn().mockResolvedValue({ data: {} }),
                patch: vi.fn().mockResolvedValue({ data: {} }),
            };
            const wrapper = mount(BotsPage, { global: botsGlobals() });
            await vi.waitFor(() => expect(wrapper.vm.bots.map((b) => b.id)).toEqual(["bot-a"]));

            botsPayload = "pending";
            const pending = wrapper.vm.getStatus();
            botsPayload = [{ id: "bot-b", name: "B", template_id: "echo", running: false }];
            GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "id-b" });
            await flushPromises();
            expect(wrapper.vm.bots.map((b) => b.id)).toEqual(["bot-b"]);

            stale.resolve(botsStatus([{ id: "bot-a", name: "A", template_id: "echo", running: false }]));
            await pending;
            expect(wrapper.vm.bots.map((b) => b.id)).toEqual(["bot-b"]);
            wrapper.unmount();
        });

        it("treats malformed bots and templates payloads as empty lists", async () => {
            window.api = {
                get: vi.fn(async () => ({
                    data: { status: { bots: { id: "x" } }, templates: "nope" },
                })),
                post: vi.fn(),
                patch: vi.fn(),
            };
            const wrapper = mount(BotsPage, { global: botsGlobals() });
            await vi.waitFor(() => expect(wrapper.vm.loading).toBe(false));
            expect(wrapper.vm.bots).toEqual([]);
            wrapper.unmount();
        });

        it("does not render when rrc rooms is a string", async () => {
            window.api = {
                get: vi.fn(async () =>
                    botsStatus([
                        {
                            id: "bot-rrc",
                            name: "RRC",
                            template_id: "rrc",
                            running: false,
                            rrc: { hub: "a".repeat(32), rooms: "general" },
                        },
                    ])
                ),
                post: vi.fn(),
                patch: vi.fn(),
            };
            const wrapper = mount(BotsPage, { global: botsGlobals() });
            await vi.waitFor(() => expect(wrapper.vm.loading).toBe(false));
            expect(wrapper.text()).toContain("RRC");
            expect(wrapper.text()).not.toContain("#g, #e");
            wrapper.unmount();
        });

        it("toasts when clipboard copy of a process log fails", async () => {
            window.api = {
                get: vi.fn(async (url) => {
                    if (url === "/api/v1/bots/status") {
                        return botsStatus([{ id: "bot1", name: "Test Bot", template_id: "echo", running: false }]);
                    }
                    if (String(url).includes("/bots/subprocess-log")) {
                        return { data: { log: "hello log", truncated: false } };
                    }
                    return { data: {} };
                }),
                post: vi.fn(),
                patch: vi.fn(),
            };
            Object.defineProperty(navigator, "clipboard", {
                configurable: true,
                value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
            });
            const wrapper = mount(BotsPage, { global: botsGlobals() });
            await vi.waitFor(() => expect(wrapper.vm.loading).toBe(false));
            await wrapper.vm.openProcessLog(wrapper.vm.bots[0]);
            await wrapper.vm.copyProcessLog();
            expect(ToastUtils.error).toHaveBeenCalledWith("common.failed_to_copy");
            expect(ToastUtils.success).not.toHaveBeenCalledWith("bots.process_log_copied");
            wrapper.unmount();
        });

        it("ignores a stale process log after a newer bot is opened", async () => {
            const first = deferred();
            window.api = {
                get: vi.fn(async (url, config) => {
                    if (url === "/api/v1/bots/status") {
                        return botsStatus([
                            { id: "bot-a", name: "A", template_id: "echo", running: false },
                            { id: "bot-b", name: "B", template_id: "echo", running: false },
                        ]);
                    }
                    if (String(url).includes("/bots/subprocess-log")) {
                        if (config?.params?.bot_id === "bot-a") {
                            return first.promise;
                        }
                        return { data: { log: "log-b", truncated: false } };
                    }
                    return { data: {} };
                }),
                post: vi.fn(),
                patch: vi.fn(),
            };
            const wrapper = mount(BotsPage, { global: botsGlobals() });
            await vi.waitFor(() => expect(wrapper.vm.bots).toHaveLength(2));
            const pending = wrapper.vm.openProcessLog(wrapper.vm.bots[0]);
            await wrapper.vm.openProcessLog(wrapper.vm.bots[1]);
            expect(wrapper.vm.processLogText).toBe("log-b");
            first.resolve({ data: { log: "log-a", truncated: false } });
            await pending;
            expect(wrapper.vm.processLogText).toBe("log-b");
            wrapper.unmount();
        });

        it("formats non-finite uptime as zero seconds", async () => {
            window.api = {
                get: vi.fn(async () => botsStatus([])),
                post: vi.fn(),
                patch: vi.fn(),
            };
            const wrapper = mount(BotsPage, { global: botsGlobals() });
            await flushPromises();
            expect(wrapper.vm.formatUptime(Infinity)).toBe("0s");
            expect(wrapper.vm.formatUptime(Number.NaN)).toBe("0s");
            wrapper.unmount();
        });

        it("clears poll timers on unmount", async () => {
            vi.useFakeTimers();
            window.api = {
                get: vi.fn(async () => botsStatus([])),
                post: vi.fn(),
                patch: vi.fn(),
            };
            const wrapper = mount(BotsPage, { global: botsGlobals() });
            await flushPromises();
            wrapper.unmount();
            const calls = window.api.get.mock.calls.length;
            await vi.advanceTimersByTimeAsync(10000);
            expect(window.api.get.mock.calls.length).toBe(calls);
        });
    });

    describe("BotSetupPage", () => {
        it("does not apply templates after unmount", async () => {
            const pending = deferred();
            window.api = {
                get: vi.fn(() => pending.promise),
                post: vi.fn(),
            };
            const wrapper = mount(BotSetupPage, { global: botsGlobals() });
            await flushPromises();
            wrapper.unmount();
            pending.resolve({
                data: { templates: [{ id: "echo", name: "Echo Bot", description: "Echos" }] },
            });
            await flushPromises();
            expect(wrapper.vm.templates).toEqual([]);
        });

        it("treats a malformed templates payload as empty", async () => {
            window.api = {
                get: vi.fn(async () => ({ data: { templates: { id: "echo" } } })),
                post: vi.fn(),
            };
            const wrapper = mount(BotSetupPage, { global: botsGlobals() });
            await vi.waitFor(() => expect(wrapper.vm.loading).toBe(false));
            expect(wrapper.vm.templates).toEqual([]);
            wrapper.unmount();
        });
    });

    describe("IdentitiesPage", () => {
        const mountPage = () =>
            mount(IdentitiesPage, {
                global: {
                    stubs: {
                        MaterialDesignIcon: { template: '<div class="mdi"></div>' },
                        LxmfUserIcon: { template: '<div class="lxmf-user-icon"></div>' },
                    },
                    mocks: {
                        $t: (key) => key,
                    },
                },
            });

        it("ignores a stale identities response after identity switch", async () => {
            const stale = deferred();
            let identitiesPayload = [{ hash: "hash-a", display_name: "A", is_current: true }];
            window.api = {
                get: vi.fn((url) => {
                    if (url === "/api/v1/identities") {
                        if (identitiesPayload === "pending") {
                            return stale.promise;
                        }
                        return Promise.resolve({ data: { identities: identitiesPayload } });
                    }
                    return Promise.resolve({ data: {} });
                }),
                post: vi.fn().mockResolvedValue({ data: {} }),
                delete: vi.fn().mockResolvedValue({ data: {} }),
            };
            const wrapper = mountPage();
            await flushPromises();
            expect(wrapper.vm.identities.map((i) => i.hash)).toEqual(["hash-a"]);

            identitiesPayload = "pending";
            const pending = wrapper.vm.getIdentities();
            identitiesPayload = [{ hash: "hash-b", display_name: "B", is_current: true }];
            GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "hash-b" });
            await flushPromises();
            expect(wrapper.vm.identities.map((i) => i.hash)).toEqual(["hash-b"]);

            stale.resolve({ data: { identities: [{ hash: "hash-a", display_name: "A", is_current: true }] } });
            await pending;
            expect(wrapper.vm.identities.map((i) => i.hash)).toEqual(["hash-b"]);
            wrapper.unmount();
        });

        it("treats a malformed identities payload as an empty list", async () => {
            window.api = {
                get: vi.fn(async () => ({ data: { identities: { hash: "x" } } })),
                post: vi.fn(),
                delete: vi.fn(),
            };
            const wrapper = mountPage();
            await flushPromises();
            expect(wrapper.vm.identities).toEqual([]);
            expect(wrapper.vm.otherIdentities).toEqual([]);
            wrapper.unmount();
        });

        it("cancels a scheduled reload when the page unmounts", async () => {
            const reloadFn = vi.fn();
            vi.stubGlobal("location", { ...window.location, reload: reloadFn });
            vi.useFakeTimers();
            window.api = {
                get: vi.fn(async () => ({
                    data: {
                        identities: [
                            { hash: "hash1", display_name: "A", is_current: true },
                            { hash: "hash2", display_name: "B", is_current: false },
                        ],
                    },
                })),
                post: vi.fn(async (url) => {
                    if (url === "/api/v1/identities/switch") {
                        return { data: { hotswapped: false } };
                    }
                    return { data: {} };
                }),
                delete: vi.fn(),
            };
            try {
                const wrapper = mountPage();
                await flushPromises();
                await wrapper.vm.switchIdentity({
                    hash: "hash2",
                    display_name: "B",
                    is_current: false,
                });
                wrapper.unmount();
                await vi.advanceTimersByTimeAsync(2000);
                expect(reloadFn).not.toHaveBeenCalled();
            } finally {
                vi.unstubAllGlobals();
            }
        });

        it("toasts when clipboard copy fails", async () => {
            window.api = {
                get: vi.fn(async () => ({
                    data: { identities: [{ hash: "hash1", display_name: "A", is_current: true }] },
                })),
                post: vi.fn(),
                delete: vi.fn(),
            };
            Object.defineProperty(navigator, "clipboard", {
                configurable: true,
                value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
            });
            const wrapper = mountPage();
            await flushPromises();
            await wrapper.vm.copyAddress("hash1");
            expect(ToastUtils.error).toHaveBeenCalledWith("identities.identity_copy_failed");
            wrapper.unmount();
        });
    });
});
