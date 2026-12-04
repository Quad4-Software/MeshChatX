import { mount } from "@vue/test-utils";
import { describe, it, expect } from "vitest";
import MicronWasmUpdateModal from "@/components/settings/MicronWasmUpdateModal.vue";

function mountModal() {
    return mount(MicronWasmUpdateModal, {
        props: { modelValue: true },
        global: {
            mocks: {
                $t: (key) => key,
            },
            stubs: {
                AppModal: {
                    props: ["modelValue"],
                    template: '<div v-if="modelValue"><slot name="header" /><slot /></div>',
                },
                MaterialDesignIcon: {
                    props: ["iconName"],
                    template: '<div class="mdi-stub" />',
                },
            },
        },
    });
}

describe("MicronWasmUpdateModal.vue", () => {
    it("renders upload guidance and emits close", async () => {
        const wrapper = mountModal();
        expect(wrapper.text()).toContain("settings.micron_wasm_update_modal_title");
        expect(wrapper.text()).toContain("settings.micron_wasm_update_drop_hint");

        const closeButton = wrapper.findAll("button").find((button) => button.text().includes("common.close"));
        await closeButton.trigger("click");

        expect(wrapper.emitted("update:modelValue")).toEqual([[false]]);
    });

    it("shows an error when a dropped file is not wasm", async () => {
        const wrapper = mountModal();
        const file = new File(["not wasm"], "notes.txt", { type: "text/plain" });

        await wrapper.find(".micron-wasm-dropzone").trigger("drop", {
            dataTransfer: { files: [file] },
        });

        expect(wrapper.text()).toContain("settings.micron_wasm_update_err_not_wasm");
    });
});
