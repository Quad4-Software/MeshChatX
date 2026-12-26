// SPDX-License-Identifier: 0BSD

import { KeepAlive, defineComponent, h, nextTick, reactive, ref } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import RelayChatPage from "@/components/relay/RelayChatPage.vue";
import RelayBotsPage from "@/components/relay/RelayBotsPage.vue";
import CallPage from "@/components/call/CallPage.vue";
import NomadNetworkPage from "@/components/nomadnetwork/NomadNetworkPage.vue";
import SettingsPage from "@/components/settings/SettingsPage.vue";
import Toggle from "@/components/forms/Toggle.vue";
import GlobalEmitter from "@/js/GlobalEmitter";
import { EMITTER_EVENTS } from "@/js/constants";
import { useConfigStore } from "@/js/stores/configStore";
import { useUnreadStore } from "@/js/stores/unreadStore";
import * as TranslationService from "@/js/TranslationService.js";
import * as messageTranslationCache from "@/js/translation/messageTranslationCache.js";
import { useNomadNodesList, NOMAD_NODES_MAP_CAP } from "@/js/nomadnet/useNomadNodesList.js";
import { useRelayMessageTimeline } from "@/js/relay/useRelayMessageTimeline.js";
import { loadVisualiserCache, resetVisualiserCacheDbHandle, saveVisualiserCache } from "@/js/networkVisualiserCache.js";
import { mountToolsPageGlobals } from "./testI18n.js";
import { buildFullServerConfig, createWindowApi } from "./fixtures/settingsPageTestApi.js";
import { createShellRouter, defaultShellAxiosGet, mountAppShell, readyAppShell } from "./fixtures/mountAppShell.js";

vi.mock("@/js/WebSocketConnection", () => ({
    default: {
        on: vi.fn(),
        off: vi.fn(),
        send: vi.fn(),
        emit: vi.fn(),
        connect: vi.fn(),
        destroy: vi.fn(),
        isOpen: vi.fn(() => false),
        setLiveSendBridge: vi.fn(),
        reconnect: vi.fn(),
    },
}));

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
        confirmCustom: vi.fn().mockResolvedValue(true),
        prompt: vi.fn().mockResolvedValue(null),
        alert: vi.fn(),
    },
}));

vi.mock("@/js/csrfToken.js", () => ({
    fetchCsrfToken: vi.fn().mockResolvedValue(undefined),
}));

const HUB_A = "00112233445566778899aabbccddeeff";
const HUB_B = "ffeeddccbbaa00112233445566778899";

function makeHub(hash, name) {
    return {
        hub_hash: hash,
        dest_name: "rrc.hub",
        name,
        status: 2,
        connected: true,
        hub_name: name,
        hub_version: "1",
        motd: null,
        rooms: ["lobby"],
        known_rooms: ["lobby"],
        unread_rooms: [],
        mention_rooms: [],
        available_rooms: {},
        auto_reconnect: false,
        auto_list: false,
        auto_who: false,
        nick_override: null,
        hub_icon: null,
        max_msg_body_bytes: 350,
    };
}

function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

function mockVisualiserIdb() {
    const stores = new Map();
    const fakeDb = {
        objectStoreNames: { contains: (name) => name === "snapshots" },
        transaction(storeNames) {
            const storeName = Array.isArray(storeNames) ? storeNames[0] : storeNames;
            if (!stores.has(storeName)) stores.set(storeName, new Map());
            const data = stores.get(storeName);
            const store = {
                get(key) {
                    const req = {};
                    queueMicrotask(() => {
                        req.result = data.get(key);
                        req.onsuccess?.();
                    });
                    return req;
                },
                put(row) {
                    data.set(row.identityHash, row);
                    const req = {};
                    queueMicrotask(() => req.onsuccess?.());
                    return req;
                },
                delete(key) {
                    data.delete(key);
                    const req = {};
                    queueMicrotask(() => req.onsuccess?.());
                    return req;
                },
            };
            const tx = { objectStore: () => store, oncomplete: null, onerror: null };
            queueMicrotask(() => tx.oncomplete?.());
            return tx;
        },
    };
    return {
        open() {
            const req = { result: fakeDb, onupgradeneeded: null, onsuccess: null, onerror: null };
            queueMicrotask(() => {
                req.onupgradeneeded?.({ target: req });
                req.onsuccess?.({ target: req });
            });
            return req;
        },
    };
}

describe("frontend lifecycle and generation guards", () => {
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
        delete window.api;
        useConfigStore().config = {};
    });

    describe("relay hub discovery and send", () => {
        let axiosMock;

        beforeEach(() => {
            axiosMock = {
                get: vi.fn(),
                post: vi.fn().mockResolvedValue({ data: {} }),
                patch: vi.fn().mockResolvedValue({ data: {} }),
                delete: vi.fn().mockResolvedValue({ data: {} }),
            };
            window.api = axiosMock;
            window.localStorage.removeItem("meshchatx.relay.layout");
            useConfigStore().config = { identity_hash: "id-a" };
            axiosMock.get.mockImplementation((url) => {
                if (url === "/api/v1/rrc/hubs") {
                    return Promise.resolve({ data: { hubs: [makeHub(HUB_A, "Hub A")] } });
                }
                if (url === "/api/v1/rrc/servers") {
                    return Promise.resolve({ data: { hubs: [] } });
                }
                if (url === "/api/v1/announces") {
                    return Promise.resolve({ data: { announces: [] } });
                }
                if (url.includes("/rooms/") && url.endsWith("/messages")) {
                    return Promise.resolve({ data: { messages: [], members: [] } });
                }
                return Promise.resolve({ data: {} });
            });
        });

        it("drops a delayed identity A hubs response after switching to B", async () => {
            const wrapper = mount(RelayChatPage, { global: mountToolsPageGlobals() });
            await vi.waitFor(() => expect(wrapper.vm.hubs.length).toBe(1));

            const delayed = deferred();
            axiosMock.get.mockImplementation((url) => {
                if (url === "/api/v1/rrc/hubs") {
                    return delayed.promise;
                }
                if (url === "/api/v1/rrc/servers") {
                    return Promise.resolve({ data: { hubs: [] } });
                }
                if (url === "/api/v1/announces") {
                    return Promise.resolve({ data: { announces: [] } });
                }
                return Promise.resolve({ data: {} });
            });

            const stale = wrapper.vm.fetchHubs();
            useConfigStore().config = { identity_hash: "id-b" };
            axiosMock.get.mockImplementation((url) => {
                if (url === "/api/v1/rrc/hubs") {
                    return Promise.resolve({ data: { hubs: [makeHub(HUB_B, "Hub B")] } });
                }
                if (url === "/api/v1/rrc/servers") {
                    return Promise.resolve({ data: { hubs: [] } });
                }
                if (url === "/api/v1/announces") {
                    return Promise.resolve({ data: { announces: [] } });
                }
                return Promise.resolve({ data: {} });
            });
            wrapper.vm.onIdentitySwitched({ identity_hash: "id-b" });
            await vi.waitFor(() => expect(wrapper.vm.hubs[0]?.hub_hash).toBe(HUB_B));

            delayed.resolve({ data: { hubs: [makeHub(HUB_A, "Hub A")] } });
            await stale;
            await flushPromises();
            expect(wrapper.vm.hubs.map((h) => h.hub_hash)).toEqual([HUB_B]);
            wrapper.unmount();
        });

        it("does not clear identity B discovery when a stale A fetch fails", async () => {
            const wrapper = mount(RelayChatPage, { global: mountToolsPageGlobals() });
            await flushPromises();

            const delayed = deferred();
            axiosMock.get.mockImplementation((url) => {
                if (url === "/api/v1/announces") {
                    return delayed.promise;
                }
                if (url === "/api/v1/rrc/hubs") {
                    return Promise.resolve({ data: { hubs: [makeHub(HUB_A, "Hub A")] } });
                }
                if (url === "/api/v1/rrc/servers") {
                    return Promise.resolve({ data: { hubs: [] } });
                }
                return Promise.resolve({ data: {} });
            });
            const stale = wrapper.vm.fetchDiscovered();

            useConfigStore().config = { identity_hash: "id-b" };
            axiosMock.get.mockImplementation((url) => {
                if (url === "/api/v1/announces") {
                    return Promise.resolve({
                        data: { announces: [{ destination_hash: HUB_B, aspect: "rrc.hub", display_name: "B" }] },
                    });
                }
                if (url === "/api/v1/rrc/hubs") {
                    return Promise.resolve({ data: { hubs: [makeHub(HUB_B, "Hub B")] } });
                }
                if (url === "/api/v1/rrc/servers") {
                    return Promise.resolve({ data: { hubs: [] } });
                }
                return Promise.resolve({ data: {} });
            });
            wrapper.vm.onIdentitySwitched({ identity_hash: "id-b" });
            await vi.waitFor(() => expect(wrapper.vm.discovered[0]?.destination_hash).toBe(HUB_B));

            delayed.reject(new Error("stale discovery failed"));
            await stale.catch(() => {});
            await flushPromises();
            expect(wrapper.vm.discovered.map((n) => n.destination_hash)).toEqual([HUB_B]);
            wrapper.unmount();
        });

        it("does not restore identity A composer text after a failed send following a switch", async () => {
            const wrapper = mount(RelayChatPage, { global: mountToolsPageGlobals() });
            await vi.waitFor(() => expect(wrapper.vm.hubs.length).toBe(1));
            await wrapper.vm.selectRoom(HUB_A, "lobby");
            wrapper.vm.composer = "secret from A";

            const delayed = deferred();
            axiosMock.post.mockImplementation((url) => {
                if (typeof url === "string" && url.includes("/messages") && !url.includes("/retry")) {
                    return delayed.promise;
                }
                return Promise.resolve({ data: {} });
            });
            const send = wrapper.vm.sendMessage();
            await nextTick();
            expect(wrapper.vm.composer).toBe("");

            useConfigStore().config = { identity_hash: "id-b" };
            wrapper.vm.onIdentitySwitched({ identity_hash: "id-b" });
            delayed.reject({ response: { data: { message: "nope" } } });
            await send;
            expect(wrapper.vm.composer).toBe("");
            wrapper.unmount();
        });

        it("skips compose translation writes after the room or source text changes", async () => {
            const translate = deferred();
            vi.spyOn(TranslationService, "translate").mockReturnValue(translate.promise);
            const wrapper = mount(RelayChatPage, { global: mountToolsPageGlobals() });
            await vi.waitFor(() => expect(wrapper.vm.hubs.length).toBe(1));
            await wrapper.vm.selectRoom(HUB_A, "lobby");
            wrapper.vm.composer = "hello";
            const pending = wrapper.vm.applyRelayComposeTranslation("enes");
            wrapper.vm.composer = "draft after switch";
            translate.resolve({ target: { text: "hola" } });
            await pending;
            expect(wrapper.vm.composer).toBe("draft after switch");
            wrapper.unmount();
        });

        it("skips translation cache hydrate writes after a room switch", async () => {
            const delayed = deferred();
            vi.spyOn(messageTranslationCache, "getCachedTranslation").mockReturnValue(delayed.promise);
            const wrapper = mount(RelayChatPage, { global: mountToolsPageGlobals() });
            wrapper.vm.selectedHubHash = HUB_A;
            wrapper.vm.selectedRoom = "lobby";
            wrapper.vm.translationPacks = [{ pair: "enes", from: "en", to: "es" }];
            const msg = { kind: "msg", seq: 7, text: "hello", src: "abc" };
            wrapper.vm.messages = [msg];
            const pending = wrapper.vm.hydrateRelayTranslationsFromCache();
            wrapper.vm.selectedRoom = "other";
            wrapper.vm.roomSelectSequence += 1;
            wrapper.vm.messageTranslations = {};
            delayed.resolve({ translatedText: "hola", resolvedSourceLang: "en", targetLang: "es" });
            await pending;
            expect(wrapper.vm.messageTranslations[wrapper.vm.messageKey(msg)]).toBeUndefined();
            wrapper.unmount();
        });
    });

    describe("relay bots identity switch", () => {
        it("clears bots, refetches, and ignores a stale poll after IDENTITY_SWITCHED", async () => {
            vi.useFakeTimers();
            const delayed = deferred();
            let botsPayload = [{ id: "bot-a", name: "A", template_id: "rrc", running: true, rrc: {} }];
            window.api = {
                get: vi.fn().mockImplementation((url) => {
                    if (url === "/api/v1/bots/status") {
                        if (botsPayload === "pending") {
                            return delayed.promise;
                        }
                        return Promise.resolve({ data: { status: { bots: botsPayload } } });
                    }
                    return Promise.resolve({ data: {} });
                }),
                post: vi.fn().mockResolvedValue({ data: {} }),
            };
            const wrapper = mount(RelayBotsPage, { global: mountToolsPageGlobals() });
            await flushPromises();
            expect(wrapper.vm.bots.map((b) => b.id)).toEqual(["bot-a"]);

            botsPayload = "pending";
            const stale = wrapper.vm.fetchBots({ quiet: true });
            botsPayload = [{ id: "bot-b", name: "B", template_id: "rrc", running: true, rrc: {} }];
            GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "id-b" });
            await flushPromises();
            expect(wrapper.vm.bots.map((b) => b.id)).toEqual(["bot-b"]);

            delayed.resolve({
                data: { status: { bots: [{ id: "bot-a", name: "A", template_id: "rrc", running: true, rrc: {} }] } },
            });
            await stale;
            expect(wrapper.vm.bots.map((b) => b.id)).toEqual(["bot-b"]);
            wrapper.unmount();
        });
    });

    describe("relay timeline watcher and keys", () => {
        it("does not use a deep messages watcher", () => {
            const src = readFileSync(
                join(process.cwd(), "meshchatx/src/frontend/js/relay/useRelayMessageTimeline.js"),
                "utf8"
            );
            expect(src).not.toMatch(/deep:\s*true/);
        });

        it("keeps row keys stable across prepend below 150 entries", () => {
            const tl = useRelayMessageTimeline({
                getSelectedHubHash: () => HUB_A,
                getSelectedRoom: () => "lobby",
                getMessagesScrollElement: () => null,
                encodeRoom: (room) => encodeURIComponent(room),
            });
            const first = { kind: "msg", seq: 2, text: "b", ts: 2, src: "aa" };
            tl.messages.value = [first, { kind: "msg", seq: 3, text: "c", ts: 3, src: "aa" }];
            const before = tl.timelineEntryKey({ type: "message", msg: first }, 0);
            tl.messages.value = [{ kind: "msg", seq: 1, text: "a", ts: 1, src: "aa" }, ...tl.messages.value];
            const after = tl.timelineEntryKey({ type: "message", msg: first }, 1);
            expect(before).toBe("seq-2");
            expect(after).toBe(before);
        });
    });

    describe("call page dial and identity", () => {
        let axiosMock;

        beforeEach(() => {
            axiosMock = {
                get: vi.fn().mockImplementation((url) => {
                    if (String(url).includes("/api/v1/config")) {
                        return Promise.resolve({ data: { config: { telephone_enabled: true } } });
                    }
                    if (String(url).includes("/api/v1/telephone/history")) {
                        return Promise.resolve({ data: { call_history: [] } });
                    }
                    if (String(url).includes("/api/v1/telephone/status")) {
                        return Promise.resolve({ data: { active_call: null } });
                    }
                    if (String(url).includes("/api/v1/telephone/contacts")) {
                        return Promise.resolve({ data: { contacts: [] } });
                    }
                    if (String(url).includes("/api/v1/telephone/voicemails")) {
                        return Promise.resolve({ data: { voicemails: [], unread_count: 0 } });
                    }
                    return Promise.resolve({
                        data: {
                            config: {},
                            call_history: [],
                            announces: [],
                            voicemails: [],
                            contacts: [],
                            profiles: [],
                            ringtones: [],
                        },
                    });
                }),
                post: vi.fn().mockResolvedValue({ data: {} }),
                patch: vi.fn().mockResolvedValue({ data: {} }),
                delete: vi.fn().mockResolvedValue({ data: {} }),
            };
            window.api = axiosMock;
        });

        const mountCallPage = () =>
            mount(CallPage, {
                global: {
                    mocks: { $t: (key) => key, $route: { query: {}, meta: {} } },
                    stubs: {
                        MaterialDesignIcon: true,
                        LoadingSpinner: true,
                        LxmfUserIcon: true,
                        Toggle: true,
                        AudioWaveformPlayer: true,
                        RingtoneEditor: true,
                    },
                },
            });

        it("does not POST /telephone/call/ when hangup cancels a pending permission prompt", async () => {
            const wrapper = mountCallPage();
            await flushPromises();
            wrapper.vm.config = { telephone_web_audio_enabled: true };
            const pending = deferred();
            vi.spyOn(wrapper.vm, "requestAudioPermission").mockReturnValue(pending.promise);
            const calling = wrapper.vm.call("ab".repeat(16));
            await nextTick();
            await wrapper.vm.hangupCall();
            pending.resolve(true);
            await calling;
            const callPosts = axiosMock.post.mock.calls.filter(([url]) => String(url).includes("/telephone/call/"));
            expect(callPosts).toHaveLength(0);
            wrapper.unmount();
        });

        it("clears activeCall, refreshes status, and drops stale history after identity switch", async () => {
            const wrapper = mountCallPage();
            await flushPromises();
            wrapper.vm.activeCall = { hash: "old", status: 6 };
            wrapper.vm.initiationStatus = "Initiating...";
            wrapper.vm.callHistory = [{ id: 1, remote_identity_hash: "aa" }];

            const delayedHistory = deferred();
            const delayedMore = deferred();
            axiosMock.get.mockImplementation((url) => {
                if (String(url).includes("/api/v1/telephone/history") && String(url).includes("offset=10")) {
                    return delayedMore.promise;
                }
                if (String(url).includes("/api/v1/telephone/history")) {
                    return delayedHistory.promise;
                }
                if (String(url).includes("/api/v1/telephone/status")) {
                    return Promise.resolve({ data: { active_call: null, initiation_status: null } });
                }
                if (String(url).includes("/api/v1/config")) {
                    return Promise.resolve({ data: { config: { telephone_enabled: true } } });
                }
                if (String(url).includes("/api/v1/telephone/contacts")) {
                    return Promise.resolve({ data: { contacts: [] } });
                }
                if (String(url).includes("/api/v1/telephone/voicemails")) {
                    return Promise.resolve({ data: { voicemails: [], unread_count: 0 } });
                }
                return Promise.resolve({ data: {} });
            });

            const statusBefore = axiosMock.get.mock.calls.filter(([url]) =>
                String(url).includes("/api/v1/telephone/status")
            ).length;
            wrapper.vm.hasMoreCallHistory = true;
            const loadMore = wrapper.vm.loadMoreCallHistory();
            wrapper.vm.onIdentitySwitched();
            expect(wrapper.vm.activeCall).toBeNull();
            expect(wrapper.vm.initiationStatus).toBeNull();
            await flushPromises();
            const statusAfter = axiosMock.get.mock.calls.filter(([url]) =>
                String(url).includes("/api/v1/telephone/status")
            ).length;
            expect(statusAfter).toBeGreaterThan(statusBefore);

            delayedMore.resolve({ data: { call_history: [{ id: 99, remote_identity_hash: "stale" }] } });
            delayedHistory.resolve({ data: { call_history: [{ id: 2, remote_identity_hash: "bb" }] } });
            await loadMore;
            await flushPromises();
            expect(wrapper.vm.callHistory.some((row) => row.id === 99)).toBe(false);
            wrapper.unmount();
        });
    });

    describe("nomad nodes cap and keep-alive ingestion", () => {
        it("caps the nodes map at NOMAD_NODES_MAP_CAP by evicting the oldest announce", () => {
            window.api = { get: vi.fn(), isCancel: vi.fn(() => false) };
            const list = useNomadNodesList();
            for (let i = 0; i < NOMAD_NODES_MAP_CAP; i++) {
                list.updateNodeFromAnnounce({
                    destination_hash: `n${String(i).padStart(31, "0")}`,
                    updated_at: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString(),
                });
            }
            expect(Object.keys(list.nodes.value)).toHaveLength(NOMAD_NODES_MAP_CAP);
            const oldest = `n${String(0).padStart(31, "0")}`;
            list.updateNodeFromAnnounce({
                destination_hash: "nfffffffffffffffffffffffffffffff",
                updated_at: new Date(Date.UTC(2026, 0, 2)).toISOString(),
            });
            expect(Object.keys(list.nodes.value)).toHaveLength(NOMAD_NODES_MAP_CAP);
            expect(list.nodes.value[oldest]).toBeUndefined();
            expect(list.nodes.value.nfffffffffffffffffffffffffffffff).toBeTruthy();
        });

        it("ignores ANNOUNCE ingestion while the Nomad route is inactive", async () => {
            window.api = {
                get: vi.fn().mockImplementation((url) => {
                    if (url === "/api/v1/favourites") return Promise.resolve({ data: { favourites: [] } });
                    if (url === "/api/v1/announces") return Promise.resolve({ data: { announces: [] } });
                    return Promise.resolve({ data: {} });
                }),
                post: vi.fn(),
                delete: vi.fn(),
            };
            const wrapper = mount(NomadNetworkPage, {
                props: { destinationHash: "", embedded: true, isActive: false },
                global: {
                    mocks: { $t: (key) => key, $route: { query: {} }, $router: { replace: vi.fn() } },
                    stubs: {
                        MaterialDesignIcon: true,
                        LoadingSpinner: true,
                        NomadNetworkSidebar: true,
                        NomadBrowserContextMenu: true,
                        NomadCrashTab: true,
                    },
                },
            });
            await flushPromises();
            await wrapper.vm.onWebsocketMessage({
                type: "announce",
                announce: { aspect: "nomadnetwork.node", destination_hash: "a".repeat(32), display_name: "N" },
            });
            expect(wrapper.vm.nodes["a".repeat(32)]).toBeUndefined();
            wrapper.unmount();
        });

        it("pauses ANNOUNCE ingestion while KeepAlive deactivates NomadNetworkPage", async () => {
            window.api = {
                get: vi.fn().mockImplementation((url) => {
                    if (url === "/api/v1/favourites") return Promise.resolve({ data: { favourites: [] } });
                    if (url === "/api/v1/announces") return Promise.resolve({ data: { announces: [] } });
                    return Promise.resolve({ data: {} });
                }),
                post: vi.fn(),
                delete: vi.fn(),
            };
            const show = ref(true);
            const Host = defineComponent({
                setup() {
                    return () =>
                        h(KeepAlive, null, {
                            default: () =>
                                show.value ? h(NomadNetworkPage, { destinationHash: "" }) : h("div", { class: "away" }),
                        });
                },
            });
            const wrapper = mount(Host, {
                global: {
                    mocks: { $t: (key) => key, $route: { query: {} }, $router: { replace: vi.fn() } },
                    stubs: {
                        MaterialDesignIcon: true,
                        LoadingSpinner: true,
                        NomadNetworkSidebar: true,
                        NomadBrowserContextMenu: true,
                        NomadCrashTab: true,
                    },
                },
            });
            await flushPromises();
            const page = wrapper.findComponent(NomadNetworkPage);
            expect(page.exists()).toBe(true);
            show.value = false;
            await nextTick();
            await flushPromises();
            await page.vm.onWebsocketMessage({
                type: "announce",
                announce: { aspect: "nomadnetwork.node", destination_hash: "b".repeat(32), display_name: "B" },
            });
            expect(page.vm.nodes["b".repeat(32)]).toBeUndefined();
            wrapper.unmount();
        });
    });

    describe("settings config load", () => {
        it("drops a delayed identity A config response after switch", async () => {
            const serverConfigRef = {
                current: buildFullServerConfig({ identity_hash: "id-a", display_name: "Alpha" }),
            };
            const api = createWindowApi(serverConfigRef);
            window.api = api;
            const wrapper = mount(SettingsPage, {
                global: {
                    stubs: {
                        MaterialDesignIcon: { template: "<span class='mdi'></span>" },
                        Toggle,
                        ShortcutRecorder: { template: "<div></div>" },
                        RouterLink: { template: "<a><slot /></a>" },
                        SettingsSectionBlock: { template: "<div class='settings-section-block'><slot /></div>" },
                    },
                    mocks: { $t: (key) => key, $router: { push: vi.fn() } },
                },
            });
            await flushPromises();

            const delayed = deferred();
            api.get.mockImplementation((url) => {
                if (String(url).includes("/api/v1/config")) {
                    return delayed.promise;
                }
                return Promise.resolve({ data: {} });
            });
            const stale = wrapper.vm.getConfig();
            serverConfigRef.current = buildFullServerConfig({ identity_hash: "id-b", display_name: "Beta" });
            api.get.mockImplementation((url) => {
                if (String(url).includes("/api/v1/config")) {
                    return Promise.resolve({ data: { config: { ...serverConfigRef.current } } });
                }
                return Promise.resolve({ data: {} });
            });
            wrapper.vm.onIdentitySwitched();
            await flushPromises();
            expect(wrapper.vm.config.display_name).toBe("Beta");

            delayed.resolve({
                data: { config: buildFullServerConfig({ identity_hash: "id-a", display_name: "Alpha" }) },
            });
            await stale;
            await flushPromises();
            expect(wrapper.vm.config.display_name).toBe("Beta");
            expect(wrapper.vm.config.identity_hash).toBe("id-b");
            wrapper.unmount();
        });
    });

    describe("app shell unread and timeouts", () => {
        it("ignores an unread fetch that resolves after identity switch", async () => {
            const axiosMock = { get: vi.fn(), post: vi.fn(), patch: vi.fn() };
            axiosMock.get.mockImplementation(defaultShellAxiosGet({ identity_hash: "id-a" }));
            axiosMock.patch.mockResolvedValue({ data: {} });
            window.api = axiosMock;
            const router = createShellRouter();
            const { wrapper } = await mountAppShell({ router });
            await readyAppShell(wrapper);
            useConfigStore().config = { ...(useConfigStore().config || {}), identity_hash: "id-a" };

            vi.useFakeTimers();
            const delayed = deferred();
            axiosMock.get.mockImplementation((url) => {
                if (url === "/api/v1/notifications") {
                    return delayed.promise;
                }
                return defaultShellAxiosGet({ identity_hash: "id-a" })(url);
            });
            useUnreadStore().unreadConversationsCount = 0;
            GlobalEmitter.emit(EMITTER_EVENTS.NOTIFICATIONS_CHANGED);
            await vi.advanceTimersByTimeAsync(300);
            useConfigStore().config = { ...(useConfigStore().config || {}), identity_hash: "id-b" };
            delayed.resolve({ data: { lxmf_total_unread_count: 9 } });
            await flushPromises();
            expect(useUnreadStore().unreadConversationsCount).toBe(0);
            wrapper.unmount();
        });

        it("clears unread debounce and identity-switch timeouts in stopShell", async () => {
            const axiosMock = { get: vi.fn(), post: vi.fn(), patch: vi.fn() };
            axiosMock.get.mockImplementation(defaultShellAxiosGet());
            axiosMock.patch.mockResolvedValue({ data: {} });
            window.api = axiosMock;
            const router = createShellRouter();
            const { wrapper } = await mountAppShell({ router });
            await readyAppShell(wrapper);

            vi.useFakeTimers();
            const clearSpy = vi.spyOn(global, "clearTimeout");
            GlobalEmitter.emit(EMITTER_EVENTS.NOTIFICATIONS_CHANGED);
            GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHING_START);
            expect(typeof wrapper.vm.stopShell).toBe("function");
            wrapper.vm.stopShell();
            expect(clearSpy).toHaveBeenCalled();
            const notesBefore = axiosMock.get.mock.calls.filter(([url]) => url === "/api/v1/notifications").length;
            await vi.advanceTimersByTimeAsync(500);
            const notesAfter = axiosMock.get.mock.calls.filter(([url]) => url === "/api/v1/notifications").length;
            expect(notesAfter).toBe(notesBefore);
            wrapper.unmount();
        });
    });

    describe("visualiser cache clone", () => {
        beforeEach(() => {
            resetVisualiserCacheDbHandle();
            vi.stubGlobal("indexedDB", mockVisualiserIdb());
        });

        afterEach(() => {
            resetVisualiserCacheDbHandle();
            vi.unstubAllGlobals();
        });

        it("uses structuredClone for plain snapshots and Vue proxies", async () => {
            const cloneSpy = vi.spyOn(global, "structuredClone");
            const pathTable = reactive([{ hash: "n1", hops: 1 }]);
            const ok = await saveVisualiserCache({
                identityHash: "clone-id",
                pathTable,
                announces: { n1: { destination_hash: "n1" } },
                positions: { n1: { x: 1, y: 2 } },
            });
            expect(ok).toBe(true);
            expect(cloneSpy).toHaveBeenCalled();
            const loaded = await loadVisualiserCache("clone-id");
            expect(loaded.pathTable[0].hash).toBe("n1");
            const src = readFileSync(
                join(process.cwd(), "meshchatx/src/frontend/js/networkVisualiserCache.js"),
                "utf8"
            );
            expect(src).toMatch(/structuredClone/);
            expect(src).toMatch(/toRaw/);
        });
    });
});
