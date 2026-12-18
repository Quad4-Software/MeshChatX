import { mount } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import BlockedPage from "@/components/blocked/BlockedPage.vue";

describe("BlockedPage.vue (Banished UI)", () => {
    let axiosMock;

    beforeEach(() => {
        axiosMock = {
            get: vi.fn(),
            post: vi.fn(),
            delete: vi.fn(),
        };
        window.api = axiosMock;

        // Mock localization
        const t = (key) => {
            const translations = {
                "common.save": "Save",
                "common.cancel": "Cancel",
            };
            return translations[key] || key;
        };

        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/blocked-destinations") {
                return Promise.resolve({
                    data: {
                        blocked_destinations: [
                            { destination_hash: "a".repeat(32), created_at: "2026-01-04T12:00:00Z" },
                        ],
                    },
                });
            }
            if (url === "/api/v1/reticulum/blackhole") {
                return Promise.resolve({
                    data: {
                        blackholed_identities: {
                            ["b".repeat(32)]: {
                                source: "c".repeat(32),
                                reason: "Spam",
                                until: null,
                            },
                        },
                    },
                });
            }
            if (url === "/api/v1/announces") {
                return Promise.resolve({ data: { announces: [] } });
            }
            return Promise.resolve({ data: {} });
        });
    });

    afterEach(() => {
        delete window.api;
    });

    const mountBlockedPage = () => {
        return mount(BlockedPage, {
            global: {
                mocks: {
                    $t: (key) => {
                        const translations = {
                            "banishment.title": "Banished",
                            "banishment.description": "Manage Banished users and nodes",
                            "banishment.lift_banishment": "Lift Banishment",
                            "banishment.user": "User",
                            "banishment.node": "Node",
                            "banishment.banished_at": "Banished at",
                        };
                        return translations[key] || key;
                    },
                },
                stubs: {
                    MaterialDesignIcon: {
                        template: '<div class="mdi-stub" :data-icon-name="iconName"></div>',
                        props: ["iconName"],
                    },
                },
            },
        });
    };

    it("displays 'Banished' title and subtext", async () => {
        const wrapper = mountBlockedPage();
        // Wait for isLoading to become false
        await vi.waitFor(() => expect(wrapper.vm.isLoading).toBe(false));

        expect(wrapper.text()).toContain("Banished");
        expect(wrapper.text()).toContain("Manage Banished users and nodes");

        const title = wrapper.find("h1");
        expect(title.element.parentElement.className).toContain("flex-1");
        const actions = title.element.parentElement.nextElementSibling;
        expect(actions.className).toContain("sm:w-auto");
        expect(actions.className).toContain("sm:shrink-0");
    });

    it("combines local blocked and RNS blackholed items", async () => {
        const wrapper = mountBlockedPage();
        await vi.waitFor(() => expect(wrapper.vm.isLoading).toBe(false));

        expect(wrapper.vm.allBlockedIdentities.length).toBe(2);

        const rnsItem = wrapper.vm.allBlockedIdentities.find((i) => i.is_rns_blackholed);
        expect(rnsItem).toBeDefined();
        expect(rnsItem.identity_hash).toBe("b".repeat(32));
        expect(rnsItem.rns_reason).toBe("Spam");
    });

    it("displays RNS Blackhole badge for blackholed items", async () => {
        const wrapper = mountBlockedPage();
        await vi.waitFor(() => expect(wrapper.vm.isLoading).toBe(false));

        expect(wrapper.text()).toContain("RNS Blackhole");
    });

    const mountBlockedPageEmpty = () => {
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/blocked-destinations") {
                return Promise.resolve({ data: { blocked_destinations: [] } });
            }
            if (url === "/api/v1/reticulum/blackhole") {
                return Promise.resolve({ data: { blackholed_identities: {} } });
            }
            if (url === "/api/v1/announces") {
                return Promise.resolve({ data: { announces: [] } });
            }
            return Promise.resolve({ data: {} });
        });

        const translations = {
            "banishment.no_items": "No banished items found",
            "banishment.empty_hint": "Identities and nodes you banish show up here.",
            "banishment.no_search_results": "No banished items match your search.",
            "common.select": "Select",
            "common.select_all": "Select all",
            "common.cancel": "Cancel",
        };

        return mount(BlockedPage, {
            global: {
                mocks: {
                    $t: (key) => translations[key] || key,
                },
                stubs: {
                    MaterialDesignIcon: {
                        template: '<div class="mdi-stub" :data-icon-name="iconName"></div>',
                        props: ["iconName"],
                    },
                },
            },
        });
    };

    it("shows banishment empty hint when there are no items", async () => {
        const wrapper = mountBlockedPageEmpty();
        await vi.waitFor(() => expect(wrapper.vm.isLoading).toBe(false));

        const text = wrapper.text();
        expect(text).toMatch(/No banished items found|banishment\.no_items/);
        expect(text).toContain("Identities and nodes you banish show up here.");
        expect(text).not.toContain("No announces yet");
        expect(text).not.toContain("nomadnet.no_announces_yet");
    });

    it("shows banishment no search results when search has no matches", async () => {
        const wrapper = mountBlockedPageEmpty();
        await vi.waitFor(() => expect(wrapper.vm.isLoading).toBe(false));

        wrapper.vm.searchQuery = "nonexistent";
        await wrapper.vm.$nextTick();

        const text = wrapper.text();
        expect(text).toContain("No banished items match your search.");
        expect(text).not.toContain("No peers found matching your search.");
        expect(text).not.toContain("nomadnet.no_search_results_peers");
    });

    it("uses common select all label in bulk select mode", async () => {
        const wrapper = mountBlockedPageEmpty();
        await vi.waitFor(() => expect(wrapper.vm.isLoading).toBe(false));

        const selectButton = wrapper.findAll("button").find((b) => b.text() === "Select");
        expect(selectButton).toBeTruthy();
        await selectButton.trigger("click");
        await wrapper.vm.$nextTick();

        const text = wrapper.text();
        expect(text).toContain("Select all");
        expect(text).not.toContain("archives.select_all");
    });

    it("calls delete API when lifting banishment", async () => {
        // Mock DialogUtils.confirm
        const DialogUtils = await import("@/js/DialogUtils");
        vi.spyOn(DialogUtils.default, "confirm").mockResolvedValue(true);

        const wrapper = mountBlockedPage();
        await vi.waitFor(() => expect(wrapper.vm.isLoading).toBe(false));

        const unblockButtons = wrapper.findAll("button").filter((b) => b.text().includes("Lift Banishment"));
        expect(unblockButtons.length).toBeGreaterThan(0);

        await unblockButtons[0].trigger("click");

        expect(axiosMock.delete).toHaveBeenCalled();
    });
});
