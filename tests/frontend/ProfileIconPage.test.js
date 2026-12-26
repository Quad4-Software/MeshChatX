import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ProfileIconPage from "@/components/profile/ProfileIconPage.vue";
import { loadMdiCatalog } from "@/js/mdiIconNames.js";

vi.mock("@/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
        warning: vi.fn(),
        info: vi.fn(),
    },
}));

function mountPage() {
    return mount(ProfileIconPage, {
        global: {
            mocks: { $t: (key) => key },
            stubs: {
                MaterialDesignIcon: { template: "<span/>", props: ["iconName"] },
                LxmfUserIcon: {
                    template: "<span class='lxmf-icon-stub'/>",
                    props: ["iconName", "iconForegroundColour", "iconBackgroundColour"],
                },
                ColourPickerDropdown: { template: "<div/>", props: ["colour"] },
            },
        },
    });
}

function buttonWithText(wrapper, text) {
    const button = wrapper.findAll("button").find((candidate) => candidate.text().trim() === text);
    expect(button, `button with text ${text}`).toBeTruthy();
    return button;
}

describe("ProfileIconPage", () => {
    beforeEach(() => {
        window.api = {
            get: vi.fn(() =>
                Promise.resolve({
                    data: {
                        config: {
                            lxmf_user_icon_name: "account",
                            lxmf_user_icon_foreground_colour: "#111111",
                            lxmf_user_icon_background_colour: "#eeeeee",
                        },
                    },
                })
            ),
            patch: vi.fn((url, body) =>
                Promise.resolve({
                    data: {
                        config: {
                            lxmf_user_icon_name: body.lxmf_user_icon_name,
                            lxmf_user_icon_foreground_colour: body.lxmf_user_icon_foreground_colour,
                            lxmf_user_icon_background_colour: body.lxmf_user_icon_background_colour,
                        },
                    },
                })
            ),
        };
    });

    afterEach(() => {
        vi.clearAllMocks();
    });

    it("loads the profile icon form and saves exact icon changes", async () => {
        const wrapper = mountPage();
        await loadMdiCatalog();
        await flushPromises();

        expect(window.api.get).toHaveBeenCalledWith("/api/v1/config");
        expect(wrapper.text()).toContain("Profile Icon Customizer");
        expect(wrapper.text()).toContain("Colors");
        expect(wrapper.get('input[placeholder="#6b7280"]').element.value).toBe("#111111");
        expect(wrapper.get('input[placeholder="#e5e7eb"]').element.value).toBe("#eeeeee");

        const searchInput = wrapper.get('input[placeholder^="Search"]');
        await searchInput.setValue("account-plus");
        const tile = wrapper.findAll(".cursor-pointer").find((candidate) => candidate.text().includes("account-plus"));
        expect(tile, "account-plus icon tile").toBeTruthy();
        await tile.trigger("click");
        await wrapper.get('input[placeholder="#6b7280"]').setValue("#222222");
        await wrapper.get('input[placeholder="#e5e7eb"]').setValue("#ffffff");

        await buttonWithText(wrapper, "Save").trigger("click");
        await flushPromises();

        expect(window.api.patch).toHaveBeenCalledWith("/api/v1/config", {
            lxmf_user_icon_name: "account-plus",
            lxmf_user_icon_foreground_colour: "#222222",
            lxmf_user_icon_background_colour: "#ffffff",
        });
        expect(buttonWithText(wrapper, "Save").attributes("disabled")).toBeDefined();
        wrapper.unmount();
    });
});
