import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SieveFiltersPage from "@/components/tools/SieveFiltersPage.vue";
import ToastUtils from "../../meshchatx/src/frontend/js/ToastUtils";

vi.mock("../../meshchatx/src/frontend/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
        warning: vi.fn(),
        info: vi.fn(),
    },
}));

const mountedWrappers = [];

function mountPage() {
    const wrapper = mount(SieveFiltersPage, {
        global: {
            mocks: { $t: (key) => key },
            stubs: {
                MaterialDesignIcon: { template: "<span/>", props: ["iconName"] },
                ToolsPageHeader: { template: "<div/>" },
                SieveFlowNetwork: { template: "<div class='sieve-flow-stub'/>" },
            },
        },
    });
    mountedWrappers.push(wrapper);
    return wrapper;
}

function buttonWithText(wrapper, text) {
    const button = wrapper.findAll("button").find((candidate) => candidate.text().includes(text));
    expect(button, `button containing ${text}`).toBeTruthy();
    return button;
}

async function savePage(wrapper) {
    await buttonWithText(wrapper, "tools.sieve_filters.save").trigger("click");
    await flushPromises();
}

describe("SieveFiltersPage.vue", () => {
    afterEach(() => {
        while (mountedWrappers.length) {
            mountedWrappers.pop()?.unmount();
        }
    });

    beforeEach(() => {
        vi.clearAllMocks();
        global.api.get = vi.fn((url) => {
            if (url.includes("sieve-filters")) {
                return Promise.resolve({
                    data: {
                        filters: [
                            {
                                id: "r1",
                                enabled: true,
                                terms: ["spam"],
                                action: "ignore",
                                folder_id: null,
                            },
                        ],
                    },
                });
            }
            if (url.includes("folders")) {
                return Promise.resolve({ data: [{ id: 1, name: "Inbox" }] });
            }
            return Promise.resolve({ data: {} });
        });
        global.api.put = vi.fn(() =>
            Promise.resolve({
                data: {
                    filters: [
                        {
                            id: "r1",
                            enabled: true,
                            terms: ["spam"],
                            action: "ignore",
                            folder_id: null,
                        },
                    ],
                },
            })
        );
        window.api = global.api;
    });

    it("loads filter rules and folder choices from the API", async () => {
        const wrapper = mountPage();
        await flushPromises();

        expect(global.api.get).toHaveBeenCalledWith("/api/v1/lxmf/sieve-filters");
        expect(global.api.get).toHaveBeenCalledWith("/api/v1/lxmf/folders");
        expect(wrapper.text()).toContain("tools.sieve_filters.rules_heading");
        expect(wrapper.get("textarea").element.value).toBe("spam");

        const actionSelect = wrapper.findAll("select").at(2);
        await actionSelect.setValue("folder");

        expect(wrapper.text()).toContain("Inbox");
        expect(wrapper.findAll("select").at(3).element.value).toBe("1");
    });

    it("saves filters with the exact PUT payload", async () => {
        const wrapper = mountPage();
        await flushPromises();

        await savePage(wrapper);

        expect(global.api.put).toHaveBeenCalledWith("/api/v1/lxmf/sieve-filters", {
            filters: [
                {
                    id: "r1",
                    enabled: true,
                    scope: "everyone",
                    terms: ["spam"],
                    action: "ignore",
                    folder_id: null,
                    match_peer_fields: true,
                    match_message: false,
                    match_mode: "substring",
                },
            ],
        });
        expect(ToastUtils.success).toHaveBeenCalledWith("tools.sieve_filters.saved");
    });

    it("adds a rule, edits its terms, and reorders it through the UI", async () => {
        const wrapper = mountPage();
        await flushPromises();
        expect(wrapper.findAll("textarea")).toHaveLength(1);

        await buttonWithText(wrapper, "tools.sieve_filters.add_rule").trigger("click");
        expect(wrapper.findAll("textarea")).toHaveLength(2);
        await wrapper.findAll("textarea").at(1).setValue("second");
        const moveUpButtons = wrapper.findAll('button[title="tools.sieve_filters.move_up"]');
        await moveUpButtons.at(1).trigger("click");

        expect(wrapper.findAll("textarea").at(0).element.value).toBe("second");
        expect(wrapper.findAll("textarea").at(1).element.value).toBe("spam");

        await savePage(wrapper);
        expect(global.api.put).toHaveBeenCalledWith(
            "/api/v1/lxmf/sieve-filters",
            expect.objectContaining({
                filters: [
                    expect.objectContaining({ terms: ["second"] }),
                    expect.objectContaining({ id: "r1", terms: ["spam"] }),
                ],
            })
        );
    });

    it("normalizes empty match targets in the save payload", async () => {
        const wrapper = mountPage();
        await flushPromises();
        const peerCheckbox = wrapper.findAll('input[type="checkbox"]').at(1);
        expect(peerCheckbox.element.checked).toBe(true);

        await peerCheckbox.setChecked(false);
        await savePage(wrapper);

        expect(global.api.put).toHaveBeenCalledWith(
            "/api/v1/lxmf/sieve-filters",
            expect.objectContaining({
                filters: [expect.objectContaining({ match_peer_fields: true, match_message: false })],
            })
        );
    });

    it("normalizes the legacy block action to hide when saving", async () => {
        global.api.get = vi.fn((url) => {
            if (url.includes("sieve-filters")) {
                return Promise.resolve({
                    data: {
                        filters: [{ id: "r1", enabled: true, terms: ["spam"], action: "block", folder_id: null }],
                    },
                });
            }
            if (url.includes("folders")) {
                return Promise.resolve({ data: [] });
            }
            return Promise.resolve({ data: {} });
        });
        const wrapper = mountPage();
        await flushPromises();

        await savePage(wrapper);

        expect(global.api.put).toHaveBeenCalledWith(
            "/api/v1/lxmf/sieve-filters",
            expect.objectContaining({
                filters: [expect.objectContaining({ action: "hide" })],
            })
        );
    });

    it("toasts API errors on save", async () => {
        global.api.put = vi.fn(() => Promise.reject({ response: { data: { message: "Unknown folder_id 9" } } }));
        const wrapper = mountPage();
        await flushPromises();

        await savePage(wrapper);

        expect(ToastUtils.error).toHaveBeenCalledWith("Unknown folder_id 9");
    });
});
