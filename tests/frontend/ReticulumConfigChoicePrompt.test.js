// SPDX-License-Identifier: 0BSD

import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ReticulumConfigChoicePrompt from "../../meshchatx/src/frontend/components/ReticulumConfigChoicePrompt.vue";

vi.mock("../../meshchatx/src/frontend/js/ToastUtils.js", () => ({
    default: { error: vi.fn(), success: vi.fn() },
}));

describe("ReticulumConfigChoicePrompt", () => {
    beforeEach(() => {
        window.api = {
            get: vi.fn().mockResolvedValue({
                data: {
                    required: true,
                    system_dir: "/home/u/.reticulum",
                    private_dir: "/home/u/.reticulum-meshchatx/reticulum",
                    modes: ["private", "copy", "shared"],
                },
            }),
            post: vi.fn().mockResolvedValue({ data: { path: "/private" } }),
        };
    });

    it("shows the three choices when required", async () => {
        const wrapper = mount(ReticulumConfigChoicePrompt, {
            global: {
                mocks: { $t: (key) => key },
                stubs: { AppUpdatePrompt: { template: "<div><slot /></div>", props: ["modelValue"] } },
            },
        });
        await vi.waitFor(() => expect(wrapper.text()).toContain("reticulum_config_choice.private_title"));
        expect(wrapper.text()).toContain("reticulum_config_choice.copy_title");
        expect(wrapper.text()).toContain("reticulum_config_choice.shared_title");
    });

    it("posts the selected mode", async () => {
        const wrapper = mount(ReticulumConfigChoicePrompt, {
            global: {
                mocks: { $t: (key) => key },
                stubs: { AppUpdatePrompt: { template: "<div><slot /></div>", props: ["modelValue"] } },
            },
        });
        await vi.waitFor(() => expect(window.api.get).toHaveBeenCalled());
        await wrapper.vm.submit();
        expect(window.api.post).toHaveBeenCalledWith("/api/v1/reticulum/config-choice", { mode: "private" });
    });
});
