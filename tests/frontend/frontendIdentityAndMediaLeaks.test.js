// SPDX-License-Identifier: 0BSD

import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PaperMessagePage from "@/components/tools/PaperMessagePage.vue";
import QrScannerDialog from "@/components/QrScannerDialog.vue";
import SieveFiltersPage from "@/components/tools/SieveFiltersPage.vue";
import MessageBlocklistPage from "@/components/tools/MessageBlocklistPage.vue";
import BlockedPage from "@/components/blocked/BlockedPage.vue";
import ProfileIconPage from "@/components/profile/ProfileIconPage.vue";
import RNPathPage from "@/components/tools/RNPathPage.vue";
import MicronEditorPage from "@/components/micron-editor/MicronEditorPage.vue";
import { micronStorage } from "@/js/MicronStorage";
import GlobalEmitter from "@/js/GlobalEmitter";
import { EMITTER_EVENTS } from "@/js/constants";
import { mountToolsPageGlobals } from "./testI18n.js";

vi.mock("@/js/WebSocketConnection", () => ({
    default: {
        on: vi.fn(),
        off: vi.fn(),
        send: vi.fn(),
    },
}));

vi.mock("qrcode", () => ({
    default: {
        toCanvas: vi.fn().mockResolvedValue({}),
    },
}));

vi.mock("@/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
        warning: vi.fn(),
        info: vi.fn(),
    },
}));

vi.mock("@/js/MicronStorage", () => ({
    micronStorage: {
        loadTabs: vi.fn().mockResolvedValue([]),
        saveTabs: vi.fn().mockResolvedValue(),
        clearAll: vi.fn().mockResolvedValue(),
        loadImages: vi.fn().mockResolvedValue([]),
        saveImage: vi.fn().mockResolvedValue(),
        deleteImage: vi.fn().mockResolvedValue(),
    },
}));

function deferred() {
    let resolve;
    const promise = new Promise((res) => {
        resolve = res;
    });
    return { promise, resolve };
}

function fakeStream() {
    const track = { stop: vi.fn(), getCapabilities: () => ({}) };
    return {
        track,
        stream: {
            getTracks: () => [track],
            getVideoTracks: () => [track],
        },
    };
}

describe("frontend identity reload and media leak guards", () => {
    const originalMediaDevices = navigator.mediaDevices;

    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.useRealTimers();
        Object.defineProperty(navigator, "mediaDevices", {
            configurable: true,
            value: originalMediaDevices,
        });
    });

    it("stops a paper-message camera stream that resolves after the scanner closes", async () => {
        const pending = deferred();
        const { track, stream } = fakeStream();
        Object.defineProperty(navigator, "mediaDevices", {
            configurable: true,
            value: { getUserMedia: vi.fn(() => pending.promise) },
        });
        HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);

        const wrapper = mount(PaperMessagePage, {
            global: mountToolsPageGlobals(),
        });
        const opening = wrapper.vm.openIngestScannerModal();
        await flushPromises();
        wrapper.vm.closeIngestScannerModal();
        pending.resolve(stream);
        await opening;
        await flushPromises();

        expect(track.stop).toHaveBeenCalled();
        expect(wrapper.vm.ingestScannerStream).toBeNull();
        wrapper.unmount();
    });

    it("stops a paper-message camera stream that resolves after unmount", async () => {
        const pending = deferred();
        const { track, stream } = fakeStream();
        Object.defineProperty(navigator, "mediaDevices", {
            configurable: true,
            value: { getUserMedia: vi.fn(() => pending.promise) },
        });
        HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);

        const wrapper = mount(PaperMessagePage, {
            global: mountToolsPageGlobals(),
        });
        const opening = wrapper.vm.openIngestScannerModal();
        await flushPromises();
        wrapper.unmount();
        pending.resolve(stream);
        await opening;
        await flushPromises();

        expect(track.stop).toHaveBeenCalled();
    });

    it("stops a QR dialog camera stream that resolves after unmount", async () => {
        const pending = deferred();
        const { track, stream } = fakeStream();
        Object.defineProperty(navigator, "mediaDevices", {
            configurable: true,
            value: { getUserMedia: vi.fn(() => pending.promise) },
        });
        HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);

        const wrapper = mount(QrScannerDialog, {
            props: { modelValue: true },
            global: {
                mocks: { $t: (key) => key },
                stubs: { MaterialDesignIcon: true },
            },
        });
        await flushPromises();
        wrapper.unmount();
        pending.resolve(stream);
        await flushPromises();

        expect(track.stop).toHaveBeenCalled();
    });

    it("stops a QR dialog camera stream that resolves after the dialog closes", async () => {
        const pending = deferred();
        const { track, stream } = fakeStream();
        Object.defineProperty(navigator, "mediaDevices", {
            configurable: true,
            value: { getUserMedia: vi.fn(() => pending.promise) },
        });
        HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);

        const wrapper = mount(QrScannerDialog, {
            props: { modelValue: true },
            global: {
                mocks: { $t: (key) => key },
                stubs: { MaterialDesignIcon: true },
            },
        });
        await flushPromises();
        await wrapper.setProps({ modelValue: false });
        pending.resolve(stream);
        await flushPromises();

        expect(track.stop).toHaveBeenCalled();
        wrapper.unmount();
    });

    it("reloads sieve filters after an identity switch", async () => {
        let filters = [{ id: "old", enabled: true, terms: ["old"], action: "ignore", folder_id: null }];
        window.api.get = vi.fn((url) => {
            if (String(url).includes("sieve-filters")) {
                return Promise.resolve({ data: { filters } });
            }
            if (String(url).includes("folders")) {
                return Promise.resolve({ data: [] });
            }
            return Promise.resolve({ data: {} });
        });
        const wrapper = mount(SieveFiltersPage, {
            global: {
                mocks: { $t: (key) => key },
                stubs: {
                    MaterialDesignIcon: true,
                    ToolsPageHeader: true,
                    SieveFlowNetwork: true,
                },
            },
        });
        await flushPromises();
        expect(wrapper.get("textarea").element.value).toBe("old");

        filters = [{ id: "new", enabled: true, terms: ["new"], action: "ignore", folder_id: null }];
        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "id-b" });
        await flushPromises();
        expect(wrapper.get("textarea").element.value).toBe("new");
        wrapper.unmount();
    });

    it("reloads the message blocklist after an identity switch", async () => {
        let text = "old";
        window.api.get = vi.fn((url) => {
            if (String(url).includes("message-blocklist")) {
                return Promise.resolve({
                    data: {
                        enabled: true,
                        blocklist: {
                            scope: "everyone",
                            match_peer_fields: true,
                            match_message: true,
                            entries: [{ id: "e1", enabled: true, text, match_mode: "substring" }],
                        },
                    },
                });
            }
            return Promise.resolve({ data: {} });
        });
        const wrapper = mount(MessageBlocklistPage, {
            global: {
                mocks: { $t: (key) => key },
                stubs: { MaterialDesignIcon: true, ToolsPageHeader: true },
            },
        });
        await flushPromises();
        expect(wrapper.findAll("input").some((input) => input.element.value === "old")).toBe(true);

        text = "new";
        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "id-b" });
        await flushPromises();
        expect(wrapper.findAll("input").some((input) => input.element.value === "new")).toBe(true);
        wrapper.unmount();
    });

    it("reloads banished identities after an identity switch", async () => {
        let hash = "a".repeat(32);
        window.api.get = vi.fn((url) => {
            if (url === "/api/v1/blocked-destinations") {
                return Promise.resolve({
                    data: { blocked_destinations: [{ destination_hash: hash, created_at: null }] },
                });
            }
            if (url === "/api/v1/reticulum/blackhole") {
                return Promise.resolve({ data: { blackholed_identities: {} } });
            }
            return Promise.resolve({ data: { announces: [] } });
        });
        const wrapper = mount(BlockedPage, {
            global: {
                mocks: { $t: (key) => key },
                stubs: { MaterialDesignIcon: true, SearchInput: true },
            },
        });
        await flushPromises();
        expect(wrapper.text()).toContain("a".repeat(32));

        hash = "b".repeat(32);
        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "id-b" });
        await flushPromises();
        expect(wrapper.text()).toContain("b".repeat(32));
        expect(wrapper.text()).not.toContain("a".repeat(32));
        wrapper.unmount();
    });

    it("cancels a pending profile icon save and reloads config after an identity switch", async () => {
        vi.useFakeTimers();
        window.api.get = vi.fn(() =>
            Promise.resolve({
                data: {
                    config: {
                        lxmf_user_icon_name: "account",
                        lxmf_user_icon_foreground_colour: "#111111",
                        lxmf_user_icon_background_colour: "#eeeeee",
                    },
                },
            })
        );
        window.api.patch = vi.fn();
        const wrapper = mount(ProfileIconPage, {
            global: {
                mocks: { $t: (key) => key },
                stubs: {
                    MaterialDesignIcon: true,
                    LxmfUserIcon: true,
                    ColourPickerDropdown: true,
                },
            },
        });
        await flushPromises();
        await wrapper.get('input[placeholder="#6b7280"]').setValue("#222222");
        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "id-b" });
        await vi.advanceTimersByTimeAsync(1200);
        await flushPromises();
        expect(window.api.patch).not.toHaveBeenCalled();
        expect(window.api.get).toHaveBeenCalledTimes(2);
        expect(wrapper.get('input[placeholder="#6b7280"]').element.value).toBe("#111111");
        wrapper.unmount();
    });

    it("debounces RNPath search instead of fetching on every keystroke", async () => {
        vi.useFakeTimers();
        window.api.get = vi.fn((url) => {
            if (String(url).startsWith("/api/v1/rnpath/table")) {
                return Promise.resolve({
                    data: { table: [], total: 0, responsive: 0, unresponsive: 0 },
                });
            }
            if (url === "/api/v1/rnpath/rates") {
                return Promise.resolve({ data: { rates: [] } });
            }
            return Promise.resolve({ data: { interfaces: {} } });
        });
        const wrapper = mount(RNPathPage, {
            global: mountToolsPageGlobals(),
        });
        await flushPromises();
        const tableCalls = () =>
            window.api.get.mock.calls.filter((call) => String(call[0]).startsWith("/api/v1/rnpath/table")).length;
        const before = tableCalls();
        wrapper.vm.searchQuery = "a";
        wrapper.vm.searchQuery = "ab";
        await flushPromises();
        expect(tableCalls()).toBe(before);
        await vi.advanceTimersByTimeAsync(250);
        await flushPromises();
        expect(tableCalls()).toBe(before + 1);
        wrapper.unmount();
    });

    it("clears micron editor tabs after an identity switch", async () => {
        micronStorage.loadTabs.mockResolvedValue([{ id: 1, name: "Old identity tab", content: "secret" }]);
        const wrapper = mount(MicronEditorPage, {
            global: {
                mocks: { $t: (key) => key },
                stubs: {
                    MaterialDesignIcon: true,
                    "router-link": { template: "<a><slot /></a>" },
                },
            },
        });
        await vi.waitFor(() => expect(wrapper.vm.tabs.some((tab) => tab.name === "Old identity tab")).toBe(true));

        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "id-b" });
        await flushPromises();
        expect(micronStorage.clearAll).toHaveBeenCalled();
        expect(wrapper.vm.tabs.some((tab) => tab.name === "Old identity tab")).toBe(false);
        expect(wrapper.vm.tabs.length).toBeGreaterThan(0);
        wrapper.unmount();
    });
});
