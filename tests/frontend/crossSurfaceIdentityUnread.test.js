// SPDX-License-Identifier: 0BSD

/**
 * Reference tests for unread badge / DND / identity-switch leakage across
 * conversations, notifications, relay, nomad, rnsh, and map.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import MessagesPage from "../../meshchatx/src/frontend/components/messages/MessagesPage.vue";
import { isLocalMapServiceUrl, isPrivateOrLocalHostname } from "../../meshchatx/src/frontend/js/mapLocalUrl.js";
import { useUnreadStore } from "../../meshchatx/src/frontend/js/stores/unreadStore";

vi.mock("../../meshchatx/src/frontend/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
        warning: vi.fn(),
        loading: vi.fn(),
        dismiss: vi.fn(),
    },
}));

vi.mock("../../meshchatx/src/frontend/js/NotificationUtils", () => ({
    default: {
        clearMessageNotifications: vi.fn(),
        showNewMessageNotification: vi.fn(),
        syncAndroidNotificationContext: vi.fn(),
    },
}));

vi.mock("../../meshchatx/src/frontend/js/NotificationSoundUtils", () => ({
    default: {
        play: vi.fn(async () => false),
    },
}));

describe("conversations unread reference", () => {
    const mountMessagesForUnread = () => {
        return mount(MessagesPage, {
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
    };

    beforeEach(() => {
        useUnreadStore().unreadConversationsCount = 3;
        window.api = {
            get: vi.fn(async () => ({ data: { conversations: [], config: {} } })),
            post: vi.fn(async () => ({ data: {} })),
        };
    });

    it("does not decrement nav unread when dismissing an already-read conversation", async () => {
        // Reference: badge count may only drop when the conversation was unread.
        // Re-selecting an open read thread must not burn a badge count.
        const peer = "aa".repeat(16);
        const wrapper = mountMessagesForUnread();
        await flushPromises();
        useUnreadStore().unreadConversationsCount = 3;
        wrapper.vm.hasMoreConversations = true;
        wrapper.vm.conversations = [{ destination_hash: peer, is_unread: false }];
        wrapper.vm.panes = [{ id: 1, peer: { destination_hash: peer, is_unread: false } }];
        wrapper.vm.selectedPeer = { destination_hash: peer, is_unread: false };

        wrapper.vm.dismissUnreadForOpenDestination(peer);
        await vi.waitFor(() => expect(window.api.post).toHaveBeenCalled());
        wrapper.unmount();

        expect(useUnreadStore().unreadConversationsCount).toBe(3);
    });

    it("decrements nav unread once when dismissing an unread conversation without a viewer", async () => {
        const peer = "bb".repeat(16);
        const conversation = { destination_hash: peer, is_unread: true };
        const wrapper = mountMessagesForUnread();
        await flushPromises();
        useUnreadStore().unreadConversationsCount = 3;
        wrapper.vm.hasMoreConversations = true;
        wrapper.vm.conversations = [conversation];
        wrapper.vm.panes = [{ id: 1, peer: conversation }];
        wrapper.vm.selectedPeer = conversation;

        wrapper.vm.dismissUnreadForOpenDestination(peer);
        await vi.waitFor(() => expect(window.api.post).toHaveBeenCalled());

        expect(conversation.is_unread).toBe(false);
        expect(useUnreadStore().unreadConversationsCount).toBe(2);
        wrapper.unmount();
    });

    it("marks a restored open pane read after leaving Messages and returning", async () => {
        // Reference: returning to Messages with the same pane still open must clear
        // unread without requiring a second sidebar click.
        const peer = "cc".repeat(16);
        const conversation = { destination_hash: peer, is_unread: true };
        const wrapper = mountMessagesForUnread();
        await flushPromises();
        useUnreadStore().unreadConversationsCount = 3;
        wrapper.vm.hasMoreConversations = true;
        wrapper.vm.conversations = [conversation];
        wrapper.vm.panes = [{ id: 1, peer: { destination_hash: peer, display_name: "Peer" } }];
        wrapper.vm.selectedPeer = { destination_hash: peer, display_name: "Peer" };

        wrapper.vm.dismissUnreadForVisiblePanes();
        await vi.waitFor(() => expect(window.api.post).toHaveBeenCalled());

        expect(conversation.is_unread).toBe(false);
        expect(useUnreadStore().unreadConversationsCount).toBe(2);
        expect(window.api.post).toHaveBeenCalledWith(`/api/v1/lxmf/conversations/${peer}/mark-as-read`);
        wrapper.unmount();
    });
});

describe("notifications DND unread reference", () => {
    function readFrontend(relativePath) {
        const { readFileSync } = require("fs");
        const { join } = require("path");
        return readFileSync(join(process.cwd(), "meshchatx/src/frontend", relativePath), "utf8");
    }

    it("still refreshes unread badge under DND (DND suppresses OS/sound only)", () => {
        // Reference: DND must not freeze the Messages nav badge while other pages are open.
        const src = readFrontend("components/app/useAppShellLifecycle.js");
        expect(src).toMatch(/DND suppresses OS notifications and sound only/);
        expect(src).toMatch(/do_not_disturb_enabled[\s\S]{0,1200}updateUnreadConversationsCount\(\)/);
    });

    it("still skips unread refresh for sieve-suppressed non-user-facing deliveries", () => {
        const src = readFrontend("components/app/useAppShellLifecycle.js");
        expect(src).toMatch(/if \(json\.sieve_suppress_notifications\)\s*\{\s*return;\s*\}/);
    });
});

describe("map local URL reference", () => {
    it("treats only RFC1918 and loopback hosts as local, not all 172.*", () => {
        // Reference: 172.16.0.0/12 is private. 172.15.x and 172.32.x are not.
        expect(isPrivateOrLocalHostname("127.0.0.1")).toBe(true);
        expect(isPrivateOrLocalHostname("10.1.2.3")).toBe(true);
        expect(isPrivateOrLocalHostname("192.168.1.1")).toBe(true);
        expect(isPrivateOrLocalHostname("172.16.0.1")).toBe(true);
        expect(isPrivateOrLocalHostname("172.31.255.255")).toBe(true);
        expect(isPrivateOrLocalHostname("172.15.0.1")).toBe(false);
        expect(isPrivateOrLocalHostname("172.32.0.1")).toBe(false);
        expect(isPrivateOrLocalHostname("8.8.8.8")).toBe(false);
        expect(isPrivateOrLocalHostname("tiles.openstreetmap.org")).toBe(false);
        expect(isPrivateOrLocalHostname("10.evil.com")).toBe(false);
        expect(isPrivateOrLocalHostname("192.168.example.com")).toBe(false);
        expect(isPrivateOrLocalHostname("172.16.evil.com")).toBe(false);
        expect(isLocalMapServiceUrl("http://10.1.2.3:8080/tiles")).toBe(true);
        expect(isLocalMapServiceUrl("http://10.0.0.1@example.com/tiles")).toBe(false);
        expect(isLocalMapServiceUrl("http://[")).toBe(false);
        expect(isLocalMapServiceUrl("https://[::")).toBe(false);
        expect(isLocalMapServiceUrl("javascript:alert(1)")).toBe(false);
    });
});

describe("identity-switch surface contracts", () => {
    function readFrontend(relativePath) {
        const { readFileSync } = require("fs");
        const { join } = require("path");
        return readFileSync(join(process.cwd(), "meshchatx/src/frontend", relativePath), "utf8");
    }

    it("RelayChatPage listens for identity-switched and clears hub UI state", () => {
        const src =
            readFrontend("components/relay/RelayChatPage.vue") +
            "\n" +
            readFrontend("components/relay/useRelayRoomChrome.js");
        expect(src).toMatch(/GlobalEmitter\.on\(\s*(EMITTER_EVENTS\.IDENTITY_SWITCHED|"identity-switched")/);
        expect(src).toMatch(/onIdentitySwitched/);
        expect(src).toMatch(/hubs\.value\s*=\s*\[\]/);
    });

    it("RNSHManagerPage listens for identity-switched and clears session output cache", () => {
        const src = readFrontend("components/tools/RNSHManagerPage.vue");
        expect(src).toMatch(/GlobalEmitter\.on\(\s*(EMITTER_EVENTS\.IDENTITY_SWITCHED|"identity-switched")/);
        expect(src).toMatch(/delete outputsBySession\[key\]/);
    });

    it("NomadNetworkBrowser listens for identity-switched and resets tabs", () => {
        const src = readFrontend("components/nomadnetwork/NomadNetworkBrowser.vue");
        expect(src).toMatch(/GlobalEmitter\.on\(\s*(EMITTER_EVENTS\.IDENTITY_SWITCHED|"identity-switched")/);
        expect(src).toMatch(/tabs\.value\s*=\s*\[\]/);
    });

    it("MapBrowser listens for identity-switched and resets tabs", () => {
        const src = readFrontend("components/map/MapBrowser.vue");
        expect(src).toMatch(/GlobalEmitter\.on\(\s*(EMITTER_EVENTS\.IDENTITY_SWITCHED|"identity-switched")/);
        expect(src).toMatch(/tabs\.value\s*=\s*\[\]/);
    });

    it("NetworkVisualiser listens for identity-switched and clears cached graph state", () => {
        const src = readFrontend("components/network-visualiser/NetworkVisualiser.vue");
        expect(src).toMatch(/GlobalEmitter\.on\(\s*(EMITTER_EVENTS\.IDENTITY_SWITCHED|"identity-switched")/);
        expect(src).toMatch(/onIdentitySwitched/);
        expect(src).toMatch(/cachedPositions\.value\s*=\s*\{\}/);
        expect(src).toMatch(/pathTable\.value\s*=\s*\[\]/);
        expect(src).toMatch(/announces\.value\s*=\s*\{\}/);
    });
});
