// SPDX-License-Identifier: 0BSD

import { readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { rnodeIntegrityKeyForSrc } from "../../meshchatx/src/frontend/js/rnode/rnodeIntegrityKey.js";
import { mount, flushPromises } from "@vue/test-utils";
import MessagesPage from "../../meshchatx/src/frontend/components/messages/MessagesPage.vue";
import MapPage from "../../meshchatx/src/frontend/components/map/MapPage.vue";
import GlobalEmitter from "../../meshchatx/src/frontend/js/GlobalEmitter";
import { useUnreadStore } from "../../meshchatx/src/frontend/js/stores/unreadStore";

describe("map, messages, and rnode integrity contracts", () => {
    it("RNode SRI key for zip.min.js matches integrity.json (not js/zip.min.js)", () => {
        const integrity = JSON.parse(
            readFileSync(join(process.cwd(), "meshchatx/src/frontend/public/rnode-flasher/js/integrity.json"), "utf8")
        ).files;
        const key = rnodeIntegrityKeyForSrc("/rnode-flasher/js/zip.min.js", integrity);
        expect(key).toBe("zip.min.js");
        expect(integrity[key]).toMatch(/^sha384-/);

        const nested = rnodeIntegrityKeyForSrc("/rnode-flasher/js/crypto-js@3.9.1-1/core.js", integrity);
        expect(nested).toBe("crypto-js@3.9.1-1/core.js");

        const dist = rnodeIntegrityKeyForSrc("/rnode-flasher/js/web-serial-polyfill@1.0.15/dist/serial.js", {
            "web-serial-polyfill@1.0.15/dist/serial.js": "sha384-x",
        });
        expect(dist).toBe("web-serial-polyfill@1.0.15/dist/serial.js");
    });

    it("MessagesPage syncUnreadCount does not overwrite badge with a partial page count", async () => {
        useUnreadStore().unreadConversationsCount = 12;
        const emitSpy = vi.spyOn(GlobalEmitter, "emit");
        window.api = {
            get: vi.fn(async () => ({ data: { conversations: [], config: {} } })),
            post: vi.fn(async () => ({ data: {} })),
        };
        const wrapper = mount(MessagesPage, {
            props: { destinationHash: "" },
            global: {
                mocks: {
                    $t: (key) => key,
                    $route: { query: {} },
                    $router: { replace: vi.fn() },
                },
                stubs: {
                    MaterialDesignIcon: true,
                    MessagesSidebar: true,
                    ConversationViewer: true,
                    AppModal: true,
                },
            },
        });
        await flushPromises();
        wrapper.vm.conversations = [{ is_unread: true }, { is_unread: true }, { is_unread: false }];
        wrapper.vm.hasMoreConversations = true;
        wrapper.vm.filterUnreadOnly = false;
        wrapper.vm.selectedFolderId = null;
        wrapper.vm.conversationSearchTerm = "";

        wrapper.vm.syncUnreadCount();
        wrapper.unmount();
        expect(useUnreadStore().unreadConversationsCount).toBe(12);
        expect(emitSpy).toHaveBeenCalledWith("notifications-changed");
        emitSpy.mockRestore();
    });

    it("Map resolveMyLocationWgs84 prefers lxmf_address_hash telemetry over identity_hash", async () => {
        const lx = "aa".repeat(16);
        const id = "bb".repeat(16);
        const wrapper = mount(MapPage, {
            global: {
                mocks: {
                    $t: (key) => key,
                    $route: { query: {} },
                },
                stubs: {
                    MaterialDesignIcon: true,
                    Toggle: true,
                    LoadingSpinner: true,
                },
            },
        });
        await flushPromises();
        wrapper.vm.config = {
            location_source: "browser",
            lxmf_address_hash: lx,
            identity_hash: id,
        };
        wrapper.vm.telemetryList = [
            {
                destination_hash: lx,
                telemetry: { location: { longitude: 11.1, latitude: 22.2 } },
            },
        ];

        const loc = await wrapper.vm.resolveMyLocationWgs84();
        wrapper.unmount();
        expect(loc).toEqual({ lon: 11.1, lat: 22.2 });
    });

    it("mapViewStateKey scopes TileCache map state by identity", async () => {
        const { mapViewStateKey, LEGACY_MAP_STATE_KEY } =
            await import("../../meshchatx/src/frontend/js/mapStateKeys.js");
        const a = "aa".repeat(16);
        const b = "bb".repeat(16);
        expect(mapViewStateKey(a)).not.toBe(mapViewStateKey(b));
        expect(mapViewStateKey(a)).not.toBe(LEGACY_MAP_STATE_KEY);
        expect(mapViewStateKey(a, "tab-1")).toContain(a.slice(0, 16));
        expect(mapViewStateKey(a, "tab-1")).not.toBe(mapViewStateKey(b, "tab-1"));
    });

    it("stale remote overlay generation removes layers added after a newer load started", async () => {
        const removed = [];
        const wrapper = mount(MapPage, {
            global: {
                mocks: {
                    $t: (key) => key,
                    $route: { query: {} },
                },
                stubs: {
                    MaterialDesignIcon: true,
                    Toggle: true,
                    LoadingSpinner: true,
                },
            },
        });
        await flushPromises();
        wrapper.vm.map = {};
        wrapper.vm.remoteOverlayLoadGeneration = 0;
        wrapper.vm.remoteOverlayLayers = {};
        vi.spyOn(wrapper.vm, "removeRemoteOverlayLayer").mockImplementation((id) => {
            removed.push(id);
            delete wrapper.vm.remoteOverlayLayers[id];
        });
        vi.spyOn(wrapper.vm, "ensureRemoteOverlayLayer").mockImplementation(async (overlay) => {
            const id = String(overlay.id);
            wrapper.vm.remoteOverlayLayers[id] = {
                layer: { setVisible: vi.fn() },
            };
            wrapper.vm.remoteOverlayLoadGeneration = 2;
        });
        await wrapper.vm.onRemoteOverlaysChanged([{ id: "ov1", visible: true, status: "ready", format: "geojson" }]);
        wrapper.unmount();
        expect(removed).toEqual(["ov1"]);
        expect(wrapper.vm.remoteOverlayLayers.ov1).toBeUndefined();
    });
});
