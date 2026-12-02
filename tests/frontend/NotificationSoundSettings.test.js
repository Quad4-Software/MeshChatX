import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import NotificationSoundSettings from "@/components/settings/NotificationSoundSettings.vue";
import DialogUtils from "@/js/DialogUtils";

vi.mock("@/js/DialogUtils", () => ({
    default: {
        confirm: vi.fn(() => Promise.resolve(true)),
    },
}));

vi.mock("@/js/NotificationSoundUtils", () => ({
    default: {
        preview: vi.fn(() => Promise.resolve(true)),
        stop: vi.fn(),
    },
}));

function mountSettings(updateConfig = vi.fn()) {
    return mount(NotificationSoundSettings, {
        props: {
            config: {
                notification_sound_enabled: true,
                notification_sound_volume: 80,
                notification_sound_preferred_id: 0,
            },
            updateConfig,
        },
        global: {
            mocks: {
                $t: (key) => key,
            },
            stubs: {
                MaterialDesignIcon: true,
                Toggle: true,
            },
        },
    });
}

describe("NotificationSoundSettings.vue", () => {
    beforeEach(() => {
        window.api = {
            get: vi.fn(() =>
                Promise.resolve({
                    data: [{ id: 7, display_name: "Bell", is_primary: false }],
                })
            ),
            delete: vi.fn(() => Promise.resolve({ data: {} })),
            patch: vi.fn(() => Promise.resolve({ data: {} })),
        };
    });

    afterEach(() => {
        delete window.api;
        vi.clearAllMocks();
    });

    it("loads and renders sounds", async () => {
        const wrapper = mountSettings();
        await vi.waitFor(() => expect(wrapper.text()).toContain("Bell"));
        expect(window.api.get).toHaveBeenCalledWith("/api/v1/notification-sounds");
    });

    it("updates the preferred sound from the select", async () => {
        const updateConfig = vi.fn();
        const wrapper = mountSettings(updateConfig);
        await vi.waitFor(() => expect(wrapper.text()).toContain("Bell"));
        await wrapper.find("select").setValue("7");
        expect(updateConfig).toHaveBeenCalledWith(
            { notification_sound_preferred_id: 7 },
            "notification_sound_preferred_id"
        );
    });

    it("deletes a sound and emits sounds-changed", async () => {
        const wrapper = mountSettings();
        await vi.waitFor(() => expect(wrapper.text()).toContain("Bell"));
        await wrapper.find("button[title='app.notification_sound_remove']").trigger("click");
        await vi.waitFor(() => expect(wrapper.emitted("sounds-changed")).toBeTruthy());
        expect(DialogUtils.confirm).toHaveBeenCalled();
        expect(window.api.delete).toHaveBeenCalledWith("/api/v1/notification-sounds/7");
    });
});
