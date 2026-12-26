// SPDX-License-Identifier: 0BSD

import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";

import ArchivesPage from "@/components/archives/ArchivesPage.vue";
import ContactsPage from "@/components/contacts/ContactsPage.vue";
import DocsPage from "@/components/docs/DocsPage.vue";
import PageNodesPage from "@/components/page-nodes/PageNodesPage.vue";
import RNStatusPage from "@/components/rnstatus/RNStatusPage.vue";
import FilesyncFileManager from "@/components/filesync/FilesyncFileManager.vue";
import { withRetryableHttp } from "@/js/httpRetry.js";
import { getAndroidLastKnownPosition } from "@/js/androidLocation.js";
import KeyboardShortcuts from "@/js/KeyboardShortcuts.js";
import ToneGenerator from "@/js/ToneGenerator.js";
import { installWsLiveSync } from "@/js/wsLiveSync.js";
import { fetchWithTimeout } from "@/js/mapTileNetwork.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterHistoryRewind, HISTORY_REWIND_FALLBACK_MS } from "@/js/nomadnet/nomadHistoryBack.js";
import DownloadUtils from "@/js/DownloadUtils.js";
import NotificationUtils from "@/js/NotificationUtils.js";
import RNode from "@/js/rnode/RNode.js";
import { dispatchWsEvent } from "@/js/registries/wsEventRegistry";
import {
    nomadDownloads,
    resetNomadDownloadsForTests,
    startNomadDownload,
} from "@/js/nomadnet/nomadDownloadsManager.js";
import { createTestI18n, mountToolsPageGlobals } from "./testI18n.js";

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

vi.mock("@/js/WebSocketConnection", () => ({
    default: {
        on: vi.fn(),
        off: vi.fn(),
        send: vi.fn(() => true),
        emit: vi.fn(),
    },
}));

vi.mock("qrcode", () => ({
    default: {
        toDataURL: vi.fn().mockResolvedValue("data:image/png;base64,test"),
    },
}));

vi.mock("@/js/DialogUtils", () => ({
    default: {
        confirm: vi.fn().mockResolvedValue(true),
        prompt: vi.fn().mockResolvedValue(null),
        alert: vi.fn(),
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

describe("frontend race, leak, and edge regressions", () => {
    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    describe("httpRetry", () => {
        it("aborts an in-flight retry sleep when the signal fires", async () => {
            vi.useFakeTimers();
            const controller = new AbortController();
            let calls = 0;
            const pending = withRetryableHttp(
                async () => {
                    calls += 1;
                    throw Object.assign(new Error("HTTP 503"), { response: { status: 503 } });
                },
                { signal: controller.signal, maxAttempts: 4, baseDelayMs: 1000 }
            );
            await Promise.resolve();
            expect(calls).toBe(1);
            controller.abort();
            await expect(pending).rejects.toMatchObject({ name: "AbortError" });
            expect(calls).toBe(1);
        });
    });

    describe("androidLocation", () => {
        it("returns null for malformed last-known JSON", () => {
            const win = {
                MeshChatXAndroid: {
                    getLastKnownLocation: () => "{not-json",
                },
            };
            expect(getAndroidLastKnownPosition(win)).toBeNull();
        });
    });

    describe("KeyboardShortcuts", () => {
        it("ignores key events without a string key", () => {
            expect(() => KeyboardShortcuts.handleKeyDown({})).not.toThrow();
            expect(() => KeyboardShortcuts.handleKeyUp(null)).not.toThrow();
            expect(() => KeyboardShortcuts.handleKeyUp({})).not.toThrow();
        });
    });

    describe("ToneGenerator", () => {
        it("clears scheduled tone timers on stop", async () => {
            vi.useFakeTimers();
            const oscillators = [];
            class FakeAudioContext {
                constructor() {
                    this.currentTime = 0;
                    this.destination = {};
                    this.state = "running";
                }
                createOscillator() {
                    const osc = {
                        type: "sine",
                        frequency: { setValueAtTime: vi.fn() },
                        connect: vi.fn(),
                        start: vi.fn(),
                        stop: vi.fn(),
                        disconnect: vi.fn(),
                    };
                    oscillators.push(osc);
                    return osc;
                }
                createGain() {
                    return {
                        gain: {
                            setValueAtTime: vi.fn(),
                            linearRampToValueAtTime: vi.fn(),
                            exponentialRampToValueAtTime: vi.fn(),
                            setTargetAtTime: vi.fn(),
                        },
                        connect: vi.fn(),
                        disconnect: vi.fn(),
                    };
                }
                createStereoPanner() {
                    return { pan: { setValueAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() };
                }
                createDynamicsCompressor() {
                    return {
                        threshold: { setValueAtTime: vi.fn() },
                        knee: { setValueAtTime: vi.fn() },
                        ratio: { setValueAtTime: vi.fn() },
                        attack: { setValueAtTime: vi.fn() },
                        release: { setValueAtTime: vi.fn() },
                        connect: vi.fn(),
                    };
                }
                createBiquadFilter() {
                    return {
                        type: "lowpass",
                        frequency: { setValueAtTime: vi.fn() },
                        Q: { setValueAtTime: vi.fn() },
                        connect: vi.fn(),
                    };
                }
                resume() {
                    return Promise.resolve();
                }
            }
            const original = window.AudioContext;
            window.AudioContext = FakeAudioContext;
            const tone = new ToneGenerator();
            await tone.playBusyTone();
            expect(tone._timers.size).toBeGreaterThan(0);
            tone.stop();
            expect(tone._timers.size).toBe(0);
            expect(tone.currentTone).toBeNull();
            vi.advanceTimersByTime(5000);
            expect(tone.currentTone).toBeNull();
            window.AudioContext = original;
        });
    });

    describe("wsLiveSync", () => {
        it("does not deliver payloads after dispose", async () => {
            const handlers = {};
            const connection = {
                on(ev, fn) {
                    handlers[ev] = fn;
                },
                off() {},
                sendQueued: vi.fn(),
            };
            const onMessagePayload = vi.fn();
            const handle = installWsLiveSync({
                connection,
                onNeedsResync: vi.fn(async () => {}),
                onMessagePayload,
                getStorageKey: () => "meshchatx_ws_last_seq:race-leak",
            });
            handle.dispose();
            handlers.message?.({ data: JSON.stringify({ type: "lxmf_message", seq: 4 }) });
            await Promise.resolve();
            expect(onMessagePayload).not.toHaveBeenCalled();
        });
    });

    describe("mapTileNetwork", () => {
        it("honors a caller abort signal instead of dropping it", async () => {
            const controller = new AbortController();
            const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation((_url, init) => {
                return new Promise((_resolve, reject) => {
                    init.signal.addEventListener("abort", () => {
                        reject(Object.assign(new Error("Aborted"), { name: "AbortError" }));
                    });
                });
            });
            const pending = fetchWithTimeout("https://example.test/tile", { signal: controller.signal }, 5000);
            controller.abort();
            await expect(pending).rejects.toMatchObject({ name: "AbortError" });
            fetchSpy.mockRestore();
        });
    });

    describe("nomadHistoryBack", () => {
        it("cancels a pending rewind without running the action", () => {
            vi.useFakeTimers();
            const action = vi.fn();
            const cancel = afterHistoryRewind(action);
            cancel();
            window.dispatchEvent(new PopStateEvent("popstate"));
            vi.advanceTimersByTime(HISTORY_REWIND_FALLBACK_MS);
            expect(action).not.toHaveBeenCalled();
        });

        it("cancels a pending Nomad rewind when the page unmounts", () => {
            for (const rel of [
                "meshchatx/src/frontend/components/nomadnetwork/NomadNetworkPage.vue",
                "meshchatx/src/frontend/components/nomadnetwork/NomadNetworkBrowser.vue",
            ]) {
                const src = readFileSync(join(process.cwd(), rel), "utf8");
                expect(src).toContain("cancelHistoryRewind = afterHistoryRewind(");
                expect(src).toContain("cancelHistoryRewind()");
            }
        });
    });

    describe("DownloadUtils", () => {
        it("rejects malformed base64 instead of throwing from atob", () => {
            expect(() => DownloadUtils.downloadFromBase64("bad.bin", "%%%")).toThrow("invalid_base64");
        });
    });

    describe("NotificationUtils", () => {
        it("does not throw when the Notification API is missing", () => {
            const original = globalThis.Notification;
            // @ts-expect-error test cleanup
            delete globalThis.Notification;
            expect(() => NotificationUtils.showIncomingCallNotification("Ada")).not.toThrow();
            globalThis.Notification = original;
        });
    });

    describe("RNode", () => {
        it("rejects an in-flight command when the port is closed", async () => {
            const reader = {
                read: vi.fn(() => new Promise(() => {})),
                releaseLock: vi.fn(),
            };
            const serialPort = {
                readable: { getReader: () => reader },
                writable: {
                    getWriter: () => ({
                        write: vi.fn().mockResolvedValue(undefined),
                        releaseLock: vi.fn(),
                    }),
                },
                close: vi.fn().mockResolvedValue(undefined),
            };
            const node = new RNode(serialPort);
            const pending = node.sendCommand(node.CMD_DETECT, [node.DETECT_REQ]);
            await node.close();
            await expect(pending).rejects.toThrow("RNode closed");
        });
    });

    describe("nomadDownloadsManager", () => {
        beforeEach(() => {
            resetNomadDownloadsForTests();
        });

        it("fails a download when a chunk payload is not valid base64", async () => {
            const hash = "a".repeat(32);
            startNomadDownload({ destinationHash: hash, filePath: "/file/artifact" });
            const item = nomadDownloads.items[0];
            await dispatchWsEvent("nomadnet.file.download", {
                download_id: 11,
                request_id: item.requestId,
                nomadnet_file_download: {
                    status: "started",
                    destination_hash: hash,
                    file_path: "/file/artifact",
                },
            });
            await dispatchWsEvent("nomadnet.file.download", {
                download_id: 11,
                request_id: item.requestId,
                nomadnet_file_download: {
                    status: "chunk",
                    chunk_b64: "%%%",
                    destination_hash: hash,
                    file_path: "/file/artifact",
                },
            });
            expect(item.status).toBe("failed");
        });
    });

    describe("DocsPage", () => {
        it("ignores a stale search response after a newer query", async () => {
            const first = deferred();
            const second = deferred();
            let searchCalls = 0;
            window.api = {
                get: vi.fn().mockImplementation((url) => {
                    if (String(url).includes("/docs/status")) {
                        return Promise.resolve({
                            data: {
                                has_docs: true,
                                has_meshchatx_docs: true,
                                versions: [],
                            },
                        });
                    }
                    if (String(url).includes("/meshchatx-docs/list")) {
                        return Promise.resolve({ data: [] });
                    }
                    if (String(url).includes("/docs/search")) {
                        searchCalls += 1;
                        return searchCalls === 1 ? first.promise : second.promise;
                    }
                    return Promise.resolve({ data: {} });
                }),
            };
            const wrapper = mount(DocsPage, {
                global: {
                    mocks: {
                        $t: (key) => key,
                        $route: { query: {} },
                    },
                    stubs: { MaterialDesignIcon: true, RouterLink: true },
                    directives: { "click-outside": vi.fn() },
                },
            });
            await flushPromises();
            wrapper.vm.searchQuery = "alpha";
            const firstSearch = wrapper.vm.performSearch();
            wrapper.vm.searchQuery = "beta";
            const secondSearch = wrapper.vm.performSearch();
            second.resolve({ data: { results: [{ title: "Beta", path: "beta.md" }] } });
            await secondSearch;
            first.resolve({ data: { results: [{ title: "Alpha", path: "alpha.md" }] } });
            await firstSearch;
            await flushPromises();
            expect(wrapper.text()).toContain("Beta");
            expect(wrapper.text()).not.toContain("Alpha");
            wrapper.unmount();
        });

        it("treats a malformed docs list payload as empty", async () => {
            window.api = {
                get: vi.fn().mockImplementation((url) => {
                    if (String(url).includes("/docs/status")) {
                        return Promise.resolve({ data: { has_docs: false, has_meshchatx_docs: true } });
                    }
                    if (String(url).includes("/meshchatx-docs/list")) {
                        return Promise.resolve({ data: { docs: "nope", sections: null } });
                    }
                    return Promise.resolve({ data: {} });
                }),
            };
            const wrapper = mount(DocsPage, {
                global: {
                    mocks: {
                        $t: (key) => key,
                        $route: { query: {} },
                    },
                    stubs: { MaterialDesignIcon: true, RouterLink: true },
                    directives: { "click-outside": vi.fn() },
                },
            });
            await flushPromises();
            expect(wrapper.vm.meshchatxListError).toBeFalsy();
            wrapper.unmount();
        });
    });

    describe("ContactsPage", () => {
        it("does not apply a contacts response after unmount", async () => {
            const pending = deferred();
            window.api = {
                get: vi.fn().mockImplementation((url) => {
                    if (url === "/api/v1/config") {
                        return Promise.resolve({
                            data: { config: { lxmf_address_hash: "a".repeat(32) } },
                        });
                    }
                    if (typeof url === "string" && url.startsWith("/api/v1/telephone/contacts")) {
                        return pending.promise;
                    }
                    return Promise.resolve({ data: {} });
                }),
            };
            const wrapper = mount(ContactsPage, {
                global: {
                    mocks: { $t: (key) => key },
                    stubs: { MaterialDesignIcon: true },
                },
            });
            await flushPromises();
            wrapper.unmount();
            pending.resolve({
                data: { contacts: [{ id: 1, name: "Late" }], total_count: 1 },
            });
            await flushPromises();
            expect(wrapper.vm.contacts).toEqual([]);
        });
    });

    describe("ArchivesPage", () => {
        it("keeps an empty list when the archives payload is malformed", async () => {
            window.api = {
                get: vi.fn().mockResolvedValue({
                    data: { archives: { id: 1 }, pagination: null },
                }),
            };
            const wrapper = mount(ArchivesPage, {
                global: {
                    plugins: [createTestI18n()],
                    mocks: {
                        $route: { query: {} },
                        $router: { push: vi.fn() },
                    },
                    stubs: { MaterialDesignIcon: true },
                },
            });
            await flushPromises();
            expect(wrapper.vm.archives).toEqual([]);
            wrapper.unmount();
        });

        it("ignores a late archives response after unmount", async () => {
            const pending = deferred();
            window.api = {
                get: vi.fn().mockReturnValue(pending.promise),
            };
            const wrapper = mount(ArchivesPage, {
                global: {
                    plugins: [createTestI18n()],
                    mocks: {
                        $route: { query: {} },
                        $router: { push: vi.fn() },
                    },
                    stubs: { MaterialDesignIcon: true },
                },
            });
            await nextTick();
            wrapper.unmount();
            pending.resolve({
                data: {
                    archives: [{ id: 9, destination_hash: "ab".repeat(16), node_name: "Late" }],
                    pagination: { page: 1, limit: 25, total_count: 1, total_pages: 1 },
                },
            });
            await flushPromises();
            expect(wrapper.vm.archives).toEqual([]);
        });
    });

    describe("RNStatusPage", () => {
        it("does not apply a stale refresh after a newer one", async () => {
            const first = deferred();
            const second = deferred();
            let calls = 0;
            window.api = {
                get: vi.fn().mockImplementation((url) => {
                    if (url === "/api/v1/rnstatus") {
                        calls += 1;
                        return calls === 1 ? first.promise : second.promise;
                    }
                    return Promise.resolve({ data: { identities: [] } });
                }),
            };
            const wrapper = mount(RNStatusPage, { global: mountToolsPageGlobals() });
            await nextTick();
            const refresh = wrapper.vm.refreshStatus();
            second.resolve({
                data: {
                    interfaces: [{ name: "New", status: "Up" }],
                    link_count: 2,
                },
            });
            await refresh;
            first.resolve({
                data: {
                    interfaces: [{ name: "Old", status: "Down" }],
                    link_count: 1,
                },
            });
            await flushPromises();
            expect(wrapper.vm.interfaces[0].name).toBe("New");
            wrapper.unmount();
        });
    });

    describe("PageNodesPage", () => {
        it("treats a non-array page-nodes payload as an empty list", async () => {
            window.api = {
                get: vi.fn().mockResolvedValue({ data: { nodes: "bad" } }),
                post: vi.fn(),
                patch: vi.fn(),
                delete: vi.fn(),
            };
            const wrapper = mount(PageNodesPage, { global: mountToolsPageGlobals() });
            await flushPromises();
            expect(wrapper.vm.nodes).toEqual([]);
            wrapper.unmount();
        });
    });

    describe("FilesyncFileManager", () => {
        it("does not apply a tree response after unmount", async () => {
            const pending = deferred();
            window.api = {
                get: vi.fn().mockReturnValue(pending.promise),
            };
            const wrapper = mount(FilesyncFileManager, {
                global: {
                    mocks: { $t: (key) => key },
                    stubs: { MaterialDesignIcon: true },
                },
            });
            await nextTick();
            wrapper.unmount();
            pending.resolve({ data: { entries: [{ path: "late.txt", name: "late.txt", type: "file" }] } });
            await flushPromises();
            expect(wrapper.vm.entries).toEqual([]);
        });
    });
});
