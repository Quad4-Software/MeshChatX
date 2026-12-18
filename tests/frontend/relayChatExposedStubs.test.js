// SPDX-License-Identifier: 0BSD

import { mount } from "@vue/test-utils";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import RelayChatPage from "@/components/relay/RelayChatPage.vue";
import { createRelayChatPageSelfProxy } from "@/js/relay/relayChatPageSelfProxy.js";
import {
    invokeRelayChatExposedMethod,
    setRelayChatExposedSetupState,
} from "@/components/relay/relayChatExposedBridge.js";
import { mountToolsPageGlobals } from "./testI18n.js";

const HUB_HASH = "00112233445566778899aabbccddeeff";

function makeHub() {
    return {
        hub_hash: HUB_HASH,
        dest_name: "rrc.hub",
        name: "Test Hub",
        status: 2,
        connected: true,
        hub_name: "Test Hub",
        rooms: ["lobby"],
        known_rooms: ["lobby"],
        unread_rooms: [],
        mention_rooms: [],
        available_rooms: {},
    };
}

const RELAY_COMPOSABLE_STUB_NAMES = [
    "_invalidateMessageTimelineCache",
    "_rebuildMessageTimelineCache",
    "_maybeAutoTranslateRelay",
    "_setSelectedHub",
    "applyLocalHighlightFlags",
    "applyLocalMentionRooms",
    "clearLocalRoomMentionFlag",
    "clearLocalRoomUnread",
    "closeHostModeration",
    "closeMessageMenu",
    "closeSidebarMenu",
    "connectHub",
    "copyHash",
    "disconnectHub",
    "displayName",
    "fetchDiscovered",
    "fetchHubs",
    "fetchServers",
    "flagLocalRoomMention",
    "isIgnoredMsg",
    "isRoomGone",
    "leaveRoom",
    "markRoomRead",
    "openAddHub",
    "openSettings",
    "persistRelayLayout",
    "refreshMembers",
    "removeHub",
    "restoreViewAfterRoomClose",
    "saveCurrentRoomDraft",
    "scheduleHubRefresh",
    "scheduleRoomReadMark",
    "scrollToBottom",
    "selectRoom",
    "shareHubLink",
    "shouldBumpRoomMention",
    "updateUnreadBadge",
];

describe("relay composable exposed stubs", () => {
    beforeEach(() => {
        window.api = {
            get: vi.fn((url) => {
                if (url === "/api/v1/rrc/hubs") {
                    return Promise.resolve({ data: { hubs: [makeHub()] } });
                }
                if (url === "/api/v1/rrc/servers") {
                    return Promise.resolve({ data: { hubs: [] } });
                }
                if (url === "/api/v1/announces") {
                    return Promise.resolve({ data: { announces: [] } });
                }
                return Promise.resolve({ data: {} });
            }),
            post: vi.fn().mockResolvedValue({ data: {} }),
            patch: vi.fn().mockResolvedValue({ data: {} }),
            delete: vi.fn().mockResolvedValue({ data: {} }),
        };
        window.localStorage.removeItem("meshchatx.relay.layout");
    });

    afterEach(() => {
        delete window.api;
        vi.restoreAllMocks();
    });

    it("does not throw when the forwarded method is absent", () => {
        setRelayChatExposedSetupState({});
        expect(() => invokeRelayChatExposedMethod("selectRoom", ["lobby"])).not.toThrow();
        expect(invokeRelayChatExposedMethod("selectRoom", ["lobby"])).toBeUndefined();
    });

    it("resolves every composable stub through defineExpose when setupState is empty", async () => {
        const wrapper = mount(RelayChatPage, { global: mountToolsPageGlobals() });
        try {
            await vi.waitFor(() => expect(wrapper.vm.hubs.length).toBe(1));
            const exposed = wrapper.vm.$.exposed;
            const page = createRelayChatPageSelfProxy(
                () => ({}),
                () => exposed,
                () => null
            );
            setRelayChatExposedSetupState(page);
            for (const name of RELAY_COMPOSABLE_STUB_NAMES) {
                expect(typeof page[name], name).toBe("function");
            }
        } finally {
            wrapper.unmount();
        }
    });
});
