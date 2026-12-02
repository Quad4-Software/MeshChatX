import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import StickerPacksManager from "@/components/stickers/StickerPacksManager.vue";

vi.mock("@/js/ToastUtils.js", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
    },
}));

vi.mock("@/js/DialogUtils.js", () => ({
    default: {
        confirm: vi.fn(() => Promise.resolve(true)),
    },
}));

function mountManager() {
    return mount(StickerPacksManager, {
        global: {
            mocks: {
                $t: (key) => key,
            },
            stubs: {
                MaterialDesignIcon: true,
                StickerView: true,
            },
        },
    });
}

describe("StickerPacksManager.vue", () => {
    beforeEach(() => {
        window.api = {
            get: vi.fn(() =>
                Promise.resolve({
                    data: {
                        packs: [
                            {
                                id: 3,
                                title: "Cats",
                                short_name: "cats",
                                sticker_count: 2,
                                pack_type: "static",
                                stickers: [],
                            },
                        ],
                    },
                })
            ),
            post: vi.fn(() => Promise.resolve({ data: {} })),
            delete: vi.fn(() => Promise.resolve({ data: {} })),
        };
    });

    afterEach(() => {
        delete window.api;
        vi.clearAllMocks();
    });

    it("loads and renders sticker packs", async () => {
        const wrapper = mountManager();
        await vi.waitFor(() => expect(wrapper.text()).toContain("Cats"));
        expect(window.api.get).toHaveBeenCalledWith("/api/v1/sticker-packs");
    });

    it("creates a pack from the dialog", async () => {
        const wrapper = mountManager();
        await vi.waitFor(() => expect(wrapper.text()).toContain("Cats"));
        await wrapper.find("button").trigger("click");
        await wrapper.find("input[placeholder='sticker_packs.field_title']").setValue("Dogs");
        const create = wrapper
            .findAll("button")
            .filter((button) => button.text() === "sticker_packs.create")
            .at(-1);
        await create.trigger("click");

        expect(window.api.post).toHaveBeenCalledWith("/api/v1/sticker-packs", {
            title: "Dogs",
            short_name: null,
            description: null,
            pack_type: "mixed",
            is_strict: true,
        });
    });
});
