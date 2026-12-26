import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MessageBlocklistPage from "@/components/tools/MessageBlocklistPage.vue";
import ToastUtils from "../../meshchatx/src/frontend/js/ToastUtils";

vi.mock("../../meshchatx/src/frontend/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
        warning: vi.fn(),
        info: vi.fn(),
    },
}));

vi.mock("../../meshchatx/src/frontend/js/DialogUtils", () => ({
    default: {
        confirm: vi.fn(() => Promise.resolve(false)),
    },
}));

vi.mock("../../meshchatx/src/frontend/js/DownloadUtils", () => ({
    default: {
        downloadFile: vi.fn(() => Promise.resolve()),
    },
}));

const mountedWrappers = [];

function mountPage() {
    const wrapper = mount(MessageBlocklistPage, {
        global: {
            mocks: { $t: (key) => key },
            stubs: {
                MaterialDesignIcon: { template: "<span/>", props: ["iconName"] },
                ToolsPageHeader: { template: "<div/>" },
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

describe("MessageBlocklistPage.vue", () => {
    afterEach(() => {
        while (mountedWrappers.length) {
            mountedWrappers.pop()?.unmount();
        }
    });

    beforeEach(() => {
        vi.clearAllMocks();
        global.api.get = vi.fn((url) => {
            if (url.includes("message-blocklist/export")) {
                return Promise.resolve({
                    data: {
                        schema: "meshchatx.message_blocklist",
                        version: 1,
                        entries: [],
                    },
                });
            }
            if (url.includes("message-blocklist")) {
                return Promise.resolve({
                    data: {
                        enabled: false,
                        blocklist: {
                            scope: "non_contacts",
                            match_peer_fields: false,
                            match_message: true,
                            entries: [{ id: "e1", enabled: true, text: "spam", match_mode: "substring" }],
                        },
                    },
                });
            }
            return Promise.resolve({ data: {} });
        });
        global.api.put = vi.fn(() =>
            Promise.resolve({
                data: {
                    enabled: true,
                    blocklist: {
                        scope: "non_contacts",
                        match_message: true,
                        match_peer_fields: false,
                        entries: [{ id: "e1", enabled: true, text: "spam", match_mode: "substring" }],
                    },
                },
            })
        );
        global.api.post = vi.fn(() =>
            Promise.resolve({
                data: {
                    enabled: false,
                    blocklist: {
                        scope: "non_contacts",
                        match_message: true,
                        match_peer_fields: false,
                        entries: [],
                    },
                },
            })
        );
        window.api = global.api;
    });

    it("loads blocklist entries and the enabled state from the API", async () => {
        const wrapper = mountPage();
        await flushPromises();

        expect(global.api.get).toHaveBeenCalledWith("/api/v1/lxmf/message-blocklist");
        expect(wrapper.text()).toContain("tools.message_blocklist.entries_heading");
        const enabledToggle = wrapper.get('input[type="checkbox"]');
        expect(enabledToggle.element.checked).toBe(false);
        const entryText = wrapper.get('input[type="text"]');
        expect(entryText.element.value).toBe("spam");
        expect(wrapper.get("select").element.value).toBe("non_contacts");
    });

    it("saves the edited blocklist with the exact PUT payload", async () => {
        const wrapper = mountPage();
        await flushPromises();
        await wrapper.get('input[type="text"]').setValue("spam caller");

        await buttonWithText(wrapper, "tools.message_blocklist.save").trigger("click");
        await flushPromises();

        expect(global.api.put).toHaveBeenCalledWith("/api/v1/lxmf/message-blocklist", {
            enabled: false,
            blocklist: {
                scope: "non_contacts",
                match_peer_fields: false,
                match_message: true,
                entries: [{ id: "e1", enabled: true, text: "spam caller", match_mode: "substring" }],
            },
        });
        expect(ToastUtils.success).toHaveBeenCalledWith("tools.message_blocklist.saved");
    });

    it("adds an empty entry through the UI and includes it in the save payload", async () => {
        const wrapper = mountPage();
        await flushPromises();
        expect(wrapper.findAll('input[type="text"]')).toHaveLength(1);

        await buttonWithText(wrapper, "tools.message_blocklist.add_entry").trigger("click");

        const textInputs = wrapper.findAll('input[type="text"]');
        expect(textInputs).toHaveLength(2);
        expect(textInputs[1].element.value).toBe("");

        await buttonWithText(wrapper, "tools.message_blocklist.save").trigger("click");
        await flushPromises();

        expect(global.api.put).toHaveBeenCalledWith(
            "/api/v1/lxmf/message-blocklist",
            expect.objectContaining({
                blocklist: expect.objectContaining({
                    entries: [
                        { id: "e1", enabled: true, text: "spam", match_mode: "substring" },
                        expect.objectContaining({ enabled: true, text: "", match_mode: "substring" }),
                    ],
                }),
            })
        );
    });
});
