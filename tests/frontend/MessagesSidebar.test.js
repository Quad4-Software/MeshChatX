import { mount, flushPromises } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import MessagesSidebar from "../../meshchatx/src/frontend/components/messages/MessagesSidebar.vue";
import { useConfigStore } from "../../meshchatx/src/frontend/js/stores/configStore";
import { useIdentityStore } from "../../meshchatx/src/frontend/js/stores/identityStore";
import { useNetworkStore } from "../../meshchatx/src/frontend/js/stores/networkStore";
import GlobalEmitter from "../../meshchatx/src/frontend/js/GlobalEmitter";

vi.mock("../../meshchatx/src/frontend/js/Utils", () => ({
    default: {
        formatTimeAgo: vi.fn((d) => "1h ago"),
        formatDestinationHash: (h) => (h && h.length >= 8 ? h.slice(0, 8) + "…" : h),
    },
}));

vi.mock("../../meshchatx/src/frontend/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
    },
}));

import Utils from "../../meshchatx/src/frontend/js/Utils";
import ToastUtils from "../../meshchatx/src/frontend/js/ToastUtils";

function defaultProps(overrides = {}) {
    return {
        peers: {},
        conversations: [],
        folders: [],
        selectedFolderId: null,
        selectedDestinationHash: "",
        isLoading: false,
        isLoadingMore: false,
        hasMoreConversations: false,
        isLoadingMoreAnnounces: false,
        isSearchingAnnounces: false,
        hasMoreAnnounces: false,
        totalPeersCount: 0,
        ...overrides,
    };
}

const mountedWrappers = [];

function mountSidebar(props = {}, options = {}) {
    const wrapper = mount(MessagesSidebar, {
        props: defaultProps(props),
        global: {
            mocks: { $t: (key) => key },
            directives: { "click-outside": { mounted: () => {}, unmounted: () => {} } },
            stubs: {
                MaterialDesignIcon: {
                    template: '<div class="mdi" :data-icon-name="iconName"></div>',
                    props: ["iconName"],
                },
                LxmfUserIcon: { template: '<div class="lxmf-icon"></div>' },
                RouterLink: {
                    name: "RouterLink",
                    props: ["to"],
                    template: '<a class="router-link-stub"><slot /></a>',
                },
            },
        },
        ...options,
    });
    mountedWrappers.push(wrapper);
    return wrapper;
}

describe("MessagesSidebar UI", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useIdentityStore().blockedDestinations = [];
        useConfigStore().config = { theme: "light", banished_effect_enabled: false, telemetry_enabled: false };
    });

    afterEach(() => {
        while (mountedWrappers.length) {
            const wrapper = mountedWrappers.pop();
            try {
                wrapper?.unmount();
            } catch {
                // Already unmounted by the test itself.
            }
        }
    });

    it("renders with conversations tab active by default", () => {
        const wrapper = mountSidebar();
        expect(wrapper.text()).toContain("messages.conversations");
        expect(wrapper.text()).toContain("messages.announces");
        expect(wrapper.find(".flex.flex-col.w-full").exists()).toBe(true);
    });

    it("shows Folders section with All Messages and Uncategorized", async () => {
        const wrapper = mountSidebar();
        wrapper.vm.foldersExpanded = true;
        await wrapper.vm.$nextTick();
        expect(wrapper.text()).toContain("messages.folders");
        expect(wrapper.text()).toContain("messages.all_messages");
        expect(wrapper.text()).toContain("messages.uncategorized");
    });

    it("shows custom folders when provided", () => {
        const wrapper = mountSidebar({
            folders: [
                { id: 1, name: "Work" },
                { id: 2, name: "Family" },
            ],
        });
        expect(wrapper.text()).toContain("Work");
        expect(wrapper.text()).toContain("Family");
    });

    it("switches to announces tab when Announces tab is clicked", async () => {
        const wrapper = mountSidebar();
        const tabs = wrapper.findAll("div.flex.w-full.cursor-pointer.border-b-2");
        const announcesTab = tabs[1];
        await announcesTab.trigger("click");
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.tab).toBe("announces");
        expect(wrapper.text()).toMatch(
            /messages\.search_placeholder_announces|messages\.no_peers_discovered|messages\.waiting_for_announce/
        );
    });

    it("emits folder-click when All Messages is clicked", async () => {
        const wrapper = mountSidebar();
        wrapper.vm.foldersExpanded = true;
        await wrapper.vm.$nextTick();
        const clickables = wrapper.findAll(".cursor-pointer");
        const allMessagesRow = clickables.find((r) => r.text().includes("messages.all_messages"));
        expect(allMessagesRow.exists()).toBe(true);
        await allMessagesRow.trigger("click");
        expect(wrapper.emitted("folder-click")).toBeTruthy();
        expect(wrapper.emitted("folder-click")[0]).toEqual([null]);
    });

    it("emits folder-click with folder id when folder row is clicked", async () => {
        const wrapper = mountSidebar({
            folders: [{ id: 10, name: "Archive" }],
        });
        await wrapper.vm.$nextTick();
        const clickables = wrapper.findAll(".cursor-pointer");
        const archiveRow = clickables.find((r) => r.text().includes("Archive"));
        expect(archiveRow.exists()).toBe(true);
        await archiveRow.trigger("click");
        expect(wrapper.emitted("folder-click")).toBeTruthy();
        expect(wrapper.emitted("folder-click").some((e) => e[0] === 10)).toBe(true);
    });

    it("renders conversation list when conversations are provided", async () => {
        const conversations = [
            {
                destination_hash: "abc123",
                display_name: "Alice",
                updated_at: new Date().toISOString(),
                is_unread: false,
                failed_messages_count: 0,
            },
        ];
        const wrapper = mountSidebar({ conversations, selectedDestinationHash: "" });
        await wrapper.vm.$nextTick();
        expect(wrapper.text()).toContain("Alice");
    });

    it("shows loading state when isLoading is true", () => {
        const wrapper = mountSidebar({ isLoading: true });
        expect(wrapper.text()).toContain("messages.loading_conversations");
    });

    it("shows no conversations empty state when conversations empty and not loading", () => {
        const wrapper = mountSidebar({ conversations: [], isLoading: false });
        expect(wrapper.text()).toContain("messages.no_conversations");
        expect(wrapper.text()).toContain("messages.no_conversations_hint");
        expect(wrapper.text()).toContain("messages.see_announces_cta");
        expect(wrapper.text()).toContain("messages.add_contact_cta");
        expect(wrapper.text()).not.toContain("messages.add_interface_cta");
        const empty = wrapper.findComponent({ name: "EmptyState" });
        expect(empty.exists()).toBe(true);
        expect(empty.props("plain")).toBe(true);
        expect(empty.classes().join(" ")).not.toMatch(/\bborder\b/);
        expect(wrapper.find(".my-auto").exists()).toBe(false);
        const addContact = wrapper.findComponent({ name: "RouterLink" });
        expect(addContact.exists()).toBe(true);
        expect(addContact.props("to")).toEqual({ name: "contacts" });
    });

    it("see announces switches the sidebar to the announces tab", async () => {
        const wrapper = mountSidebar({ conversations: [], isLoading: false });
        expect(wrapper.vm.tab).toBe("conversations");
        await wrapper.find("[data-testid=messages-see-announces]").trigger("click");
        expect(wrapper.vm.tab).toBe("announces");
    });

    it("toggles selection mode when selection button is clicked", async () => {
        const wrapper = mountSidebar({
            conversations: [
                {
                    destination_hash: "h1",
                    display_name: "Peer",
                    updated_at: new Date().toISOString(),
                    is_unread: false,
                    failed_messages_count: 0,
                },
            ],
        });
        await wrapper.vm.$nextTick();
        const selectionBtn = wrapper.find('button[title="messages.sidebar_selection_mode"]');
        expect(selectionBtn.exists()).toBe(true);
        expect(wrapper.find('button[title="nomadnet.sidebar_selection_mode"]').exists()).toBe(false);
        await selectionBtn.trigger("click");
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.selectionMode).toBe(true);
    });

    it("conversations tab has correct layout classes", () => {
        const wrapper = mountSidebar();
        const conversationsPanel = wrapper.find(".flex-1.flex.flex-col.bg-sem-canvas");
        expect(conversationsPanel.exists()).toBe(true);
    });

    it("uses right-edge collapse icons when sidebar position is right", () => {
        const left = mountSidebar({ sidebarPosition: "left" });
        expect(left.vm.expandedTabBarChevronIcon).toBe("chevron-left");
        expect(left.vm.collapsedStripChevronIcon).toBe("chevron-right");

        const right = mountSidebar({ sidebarPosition: "right" });
        expect(right.vm.expandedTabBarChevronIcon).toBe("chevron-right");
        expect(right.vm.collapsedStripChevronIcon).toBe("chevron-left");
    });

    it("emits conversation-click when a conversation row is clicked", async () => {
        const conversations = [
            {
                destination_hash: "dest1",
                display_name: "Bob",
                updated_at: new Date().toISOString(),
                is_unread: false,
                failed_messages_count: 0,
            },
        ];
        const wrapper = mountSidebar({ conversations });
        await wrapper.vm.$nextTick();
        const row = wrapper.find(".conversation-item");
        await row.trigger("click");
        expect(wrapper.emitted("conversation-click")).toBeTruthy();
        expect(wrapper.emitted("conversation-click")[0][0]).toMatchObject({
            destination_hash: "dest1",
            display_name: "Bob",
        });
    });

    it("re-renders time-ago when timeAgoTick updates so times live-update", async () => {
        const formatTimeAgoSpy = vi.mocked(Utils.formatTimeAgo);
        formatTimeAgoSpy.mockClear();
        const conversations = [
            {
                destination_hash: "d1",
                display_name: "Alice",
                updated_at: new Date().toISOString(),
                is_unread: false,
                failed_messages_count: 0,
            },
        ];
        const wrapper = mountSidebar({ conversations });
        await wrapper.vm.$nextTick();
        const callsAfterMount = formatTimeAgoSpy.mock.calls.length;
        expect(callsAfterMount).toBeGreaterThanOrEqual(1);
        wrapper.vm.timeAgoTick = Date.now();
        await wrapper.vm.$nextTick();
        expect(formatTimeAgoSpy.mock.calls.length).toBeGreaterThan(callsAfterMount);
    });

    it("clears time-ago interval on unmount", () => {
        const setIntervalSpy = vi.spyOn(globalThis, "setInterval").mockImplementation((fn, ms) => {
            expect(ms).toBe(60 * 1000);
            return 999;
        });
        const clearIntervalSpy = vi.spyOn(globalThis, "clearInterval");
        const wrapper = mountSidebar();
        expect(setIntervalSpy).toHaveBeenCalled();
        wrapper.unmount();
        expect(clearIntervalSpy).toHaveBeenCalledWith(999);
        setIntervalSpy.mockRestore();
        clearIntervalSpy.mockRestore();
    });

    async function openAnnouncesTab(wrapper) {
        const tabs = wrapper.findAll("div.flex.w-full.cursor-pointer.border-b-2");
        await tabs[1].trigger("click");
        await wrapper.vm.$nextTick();
    }

    it("shows a spinner next to the search input while an announce search is in progress", async () => {
        const wrapper = mountSidebar({ isSearchingAnnounces: true });
        await openAnnouncesTab(wrapper);

        const spinner = wrapper.find('[data-icon-name="loading"]');
        expect(spinner.exists()).toBe(true);
    });

    it("does not show a search spinner when isSearchingAnnounces is false", async () => {
        const wrapper = mountSidebar({ isSearchingAnnounces: false });
        await openAnnouncesTab(wrapper);

        const spinner = wrapper.find('[data-icon-name="loading"]');
        expect(spinner.exists()).toBe(false);
    });

    it("shows a searching placeholder instead of the empty state while search results are still loading", async () => {
        const wrapper = mountSidebar({
            peers: {},
            totalPeersCount: 0,
            peersSearchTerm: "nonexistent",
            isSearchingAnnounces: true,
        });
        await openAnnouncesTab(wrapper);

        expect(wrapper.text()).toContain("messages.searching_announces");
        expect(wrapper.text()).not.toContain("messages.no_peers_discovered");
        expect(wrapper.text()).not.toContain("messages.no_search_results_peers");
    });

    it("shows the no-results-for-search message once a search finishes with no matches", async () => {
        const wrapper = mountSidebar({
            peers: {},
            totalPeersCount: 0,
            peersSearchTerm: "nonexistent",
            isSearchingAnnounces: false,
        });
        await openAnnouncesTab(wrapper);

        expect(wrapper.text()).toContain("messages.no_search_results");
        expect(wrapper.text()).toContain("messages.no_search_results_peers");
        expect(wrapper.text()).not.toContain("messages.searching_announces");
        expect(wrapper.text()).not.toContain("messages.no_peers_discovered");
    });

    it("tolerates peers with missing name or hash fields when searching announces", async () => {
        const wrapper = mountSidebar({
            peers: {
                peer1: { updated_at: new Date().toISOString() },
                peer2: { display_name: "Relay", updated_at: new Date().toISOString() },
            },
            totalPeersCount: 2,
            peersSearchTerm: "abc",
            isSearchingAnnounces: false,
        });
        await openAnnouncesTab(wrapper);

        expect(() => wrapper.vm.searchedPeers).not.toThrow();
        expect(wrapper.vm.searchedPeers.length).toBe(0);
    });

    it("does not show the LXMF hash on conversation rows", async () => {
        const conversations = [
            {
                destination_hash: "abc123def456",
                display_name: "Alice",
                updated_at: new Date().toISOString(),
                is_unread: false,
                failed_messages_count: 0,
            },
        ];
        const wrapper = mountSidebar({ conversations });
        await wrapper.vm.$nextTick();
        const row = wrapper.find(".conversation-item");
        expect(row.exists()).toBe(true);
        expect(row.text()).toContain("Alice");
        expect(row.text()).not.toContain("abc123de");
        expect(row.text()).not.toContain("abc123def456");
    });

    it("copies the LXMF hash from the conversation context menu", async () => {
        window.api = {
            get: vi.fn().mockResolvedValue({ data: { is_contact: false } }),
        };
        const writeText = vi.fn().mockResolvedValue(undefined);
        vi.stubGlobal("navigator", {
            ...navigator,
            clipboard: { writeText },
        });
        const conversations = [
            {
                destination_hash: "abc123def456",
                display_name: "Alice",
                updated_at: new Date().toISOString(),
                is_unread: false,
                failed_messages_count: 0,
            },
        ];
        const wrapper = mountSidebar({ conversations });
        await wrapper.vm.$nextTick();
        await wrapper.find(".conversation-item").trigger("contextmenu");
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.contextMenu.show).toBe(true);
        expect(wrapper.vm.contextMenu.targetHash).toBe("abc123def456");
        expect(wrapper.text()).toContain("messages.copy_lxmf");
        const copyItem = wrapper.findAll("button").find((b) => b.text().includes("messages.copy_lxmf"));
        expect(copyItem).toBeTruthy();
        await copyItem.trigger("click");
        await wrapper.vm.$nextTick();
        expect(writeText).toHaveBeenCalledWith("abc123def456");
        expect(ToastUtils.success).toHaveBeenCalledWith("common.copied");
        expect(wrapper.vm.contextMenu.show).toBe(false);
        vi.unstubAllGlobals();
        delete window.api;
    });
});

describe("MessagesSidebar announce sorting and filtered load-more", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useIdentityStore().blockedDestinations = [];
        useConfigStore().config = { theme: "light", banished_effect_enabled: false, telemetry_enabled: false };
    });

    const hashA = "aa".repeat(16);
    const hashB = "bb".repeat(16);
    const t1 = "2024-01-01T10:00:00.000Z";
    const t2 = "2024-01-02T10:00:00.000Z";
    const t3 = "2024-01-03T10:00:00.000Z";

    it("sorts a re-announced peer by its new updated_at and does not mutate peer objects", async () => {
        const peerA = { destination_hash: hashA, display_name: "A", updated_at: t2 };
        const peerB = { destination_hash: hashB, display_name: "B", updated_at: t1 };
        const wrapper = mountSidebar({
            peers: { [hashA]: peerA, [hashB]: peerB },
        });
        await wrapper.vm.$nextTick();

        expect(wrapper.vm.peersOrderedByLatestAnnounce.map((p) => p.destination_hash)).toEqual([hashA, hashB]);

        // simulate the MessagesPage merge for a re-announce of B: a new object
        // spread from the old one with a newer updated_at
        const mergedB = { ...peerB, updated_at: t3 };
        await wrapper.setProps({
            peers: { [hashA]: peerA, [hashB]: mergedB },
        });
        await wrapper.vm.$nextTick();

        expect(wrapper.vm.peersOrderedByLatestAnnounce.map((p) => p.destination_hash)).toEqual([hashB, hashA]);
        expect(Object.keys(peerB)).not.toContain("_updated_at_ts");
        expect(Object.keys(mergedB)).not.toContain("_updated_at_ts");
        expect(Object.keys(peerA)).not.toContain("_updated_at_ts");
    });

    const pinnedPeers = () => ({
        [hashA]: { destination_hash: hashA, display_name: "A", updated_at: t2, hops: 1 },
        [hashB]: { destination_hash: hashB, display_name: "B", updated_at: t1, hops: 1 },
    });

    it("emits load-more-announces when an active filter leaves a short list and more pages exist", async () => {
        const wrapper = mountSidebar({
            peers: pinnedPeers(),
            pinnedPeerHashes: [hashA, hashB],
            hasMoreAnnounces: true,
        });
        wrapper.vm.tab = "announces";
        await wrapper.vm.$nextTick();
        wrapper.vm.onAnnounceFilterToggle("pinned");
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();

        expect(wrapper.emitted("load-more-announces")).toBeTruthy();
    });

    it("does not emit load-more-announces for a filtered short list when there are no more pages", async () => {
        const wrapper = mountSidebar({
            peers: pinnedPeers(),
            pinnedPeerHashes: [hashA, hashB],
            hasMoreAnnounces: false,
        });
        wrapper.vm.tab = "announces";
        await wrapper.vm.$nextTick();
        wrapper.vm.onAnnounceFilterToggle("pinned");
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();

        expect(wrapper.emitted("load-more-announces")).toBeFalsy();
    });

    it("does not emit load-more-announces while a load-more is already in flight", async () => {
        const wrapper = mountSidebar({
            peers: pinnedPeers(),
            pinnedPeerHashes: [hashA, hashB],
            hasMoreAnnounces: true,
            isLoadingMoreAnnounces: true,
        });
        wrapper.vm.tab = "announces";
        await wrapper.vm.$nextTick();
        wrapper.vm.onAnnounceFilterToggle("pinned");
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();

        expect(wrapper.emitted("load-more-announces")).toBeFalsy();
    });

    it("does not auto emit load-more-announces when no announce filter is active", async () => {
        const wrapper = mountSidebar({
            peers: pinnedPeers(),
            pinnedPeerHashes: [hashA, hashB],
            hasMoreAnnounces: true,
        });
        wrapper.vm.tab = "announces";
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();

        expect(wrapper.emitted("load-more-announces")).toBeFalsy();
    });
});

describe("MessagesSidebar mobile UX improvements", () => {
    beforeEach(() => {
        localStorage.clear();
        useNetworkStore().networkReady = true;
        useNetworkStore().liveTransportReady = false;
    });

    afterEach(() => {
        delete window.api;
    });

    it("starts folders collapsed when there are no folders and no conversations", () => {
        const wrapper = mountSidebar();
        expect(wrapper.vm.foldersExpanded).toBe(false);
    });

    it("keeps folders expanded when conversations exist", () => {
        const wrapper = mountSidebar({
            conversations: [{ destination_hash: "ab12" }],
        });
        expect(wrapper.vm.foldersExpanded).toBe(true);
    });

    it("shows the no-interfaces banner when network is ready and no interfaces are enabled", async () => {
        window.api = {
            get: vi.fn((url) => {
                if (url === "/api/v1/reticulum/interfaces") {
                    return Promise.resolve({
                        data: {
                            interfaces: {
                                auto: { name: "Default Interface", type: "AutoInterface", interface_enabled: false },
                            },
                        },
                    });
                }
                return Promise.resolve({ data: {} });
            }),
        };
        const wrapper = mountSidebar();
        await flushPromises();
        expect(wrapper.find('[data-testid="no-interfaces-banner"]').exists()).toBe(true);
    });

    it("hides the no-interfaces banner when an interface is enabled", async () => {
        window.api = {
            get: vi.fn((url) => {
                if (url === "/api/v1/reticulum/interfaces") {
                    return Promise.resolve({
                        data: {
                            interfaces: {
                                auto: { name: "Default Interface", type: "AutoInterface", interface_enabled: true },
                            },
                        },
                    });
                }
                return Promise.resolve({ data: {} });
            }),
        };
        const wrapper = mountSidebar();
        await flushPromises();
        expect(wrapper.find('[data-testid="no-interfaces-banner"]').exists()).toBe(false);
    });

    it("hides the banner while the network is still starting", async () => {
        useNetworkStore().networkReady = false;
        const wrapper = mountSidebar();
        await flushPromises();
        expect(wrapper.find('[data-testid="no-interfaces-banner"]').exists()).toBe(false);
    });

    it("emits open-lxmf-qr from the conversations empty state button", async () => {
        const emitSpy = vi.spyOn(GlobalEmitter, "emit");
        const wrapper = mountSidebar();
        await wrapper.vm.$nextTick();
        const btn = wrapper.find('[data-testid="messages-show-qr"]');
        expect(btn.exists()).toBe(true);
        await btn.trigger("click");
        expect(emitSpy).toHaveBeenCalledWith("open-lxmf-qr");
        emitSpy.mockRestore();
    });

    it("emits send-announce from the announces empty state", async () => {
        const emitSpy = vi.spyOn(GlobalEmitter, "emit");
        const wrapper = mountSidebar();
        wrapper.vm.tab = "announces";
        await wrapper.vm.$nextTick();
        const btn = wrapper.find('[data-testid="announces-announce-now"]');
        expect(btn.exists()).toBe(true);
        await btn.trigger("click");
        expect(emitSpy).toHaveBeenCalledWith("send-announce");
        emitSpy.mockRestore();
    });
});
