import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ImportInterfacesModal from "@/components/interfaces/ImportInterfacesModal.vue";

vi.mock("@/js/DialogUtils", () => ({
    default: {
        alert: vi.fn(),
    },
}));

function mountModal() {
    const wrapper = mount(ImportInterfacesModal, {
        global: {
            mocks: {
                $t: (key) => key,
            },
            directives: {
                clickOutside: {},
            },
            stubs: {
                Toggle: true,
            },
        },
    });
    wrapper.vm.show();
    return wrapper;
}

describe("ImportInterfacesModal.vue", () => {
    beforeEach(() => {
        window.api = {
            post: vi.fn((url) => {
                if (url === "/api/v1/reticulum/interfaces/import-preview") {
                    return Promise.resolve({
                        data: {
                            interfaces: [{ name: "Radio", type: "RNodeInterface", frequency: 915000000 }],
                        },
                    });
                }
                return Promise.resolve({ data: { applied_live: true } });
            }),
        };
    });

    afterEach(() => {
        delete window.api;
        vi.clearAllMocks();
    });

    it("previews an interface file and selects it", async () => {
        const wrapper = mountModal();
        await wrapper.vm.$nextTick();
        expect(wrapper.text()).toContain("Import Interfaces");
        const file = new File(["[interfaces]"], "config", { type: "text/plain" });
        await wrapper.vm.onFileSelected({ target: { files: [file] } });
        await wrapper.vm.$nextTick();

        expect(wrapper.text()).toContain("Radio");
        expect(wrapper.vm.selectedInterfaces).toEqual(["Radio"]);
    });

    it("imports selected interfaces and emits dismissed", async () => {
        const wrapper = mountModal();
        const file = new File(["[interfaces]"], "config", { type: "text/plain" });
        await wrapper.vm.onFileSelected({ target: { files: [file] } });
        await wrapper
            .findAll("button")
            .find((button) => button.text() === "Import Selected")
            .trigger("click");
        await vi.waitFor(() => expect(wrapper.emitted("dismissed")).toEqual([[true, true]]));

        expect(window.api.post).toHaveBeenCalledWith("/api/v1/reticulum/interfaces/import", {
            config: "[interfaces]",
            selected_interface_names: ["Radio"],
        });
    });
});
