import { mount } from "@vue/test-utils";
import { reactive } from "vue";
import { describe, expect, it } from "vitest";
import BotLxmfConfigFields from "@/components/tools/internal/BotLxmfConfigFields.vue";
import { defaultLxmfConfigDraft } from "@/components/tools/internal/botLxmfConfigForm.js";

function mountFields(modelValue = defaultLxmfConfigDraft()) {
    return mount(BotLxmfConfigFields, {
        props: { modelValue },
        global: {
            mocks: {
                $t: (key) => key,
            },
        },
    });
}

describe("BotLxmfConfigFields.vue", () => {
    it("renders the lxmf fields and edits the draft", async () => {
        const draft = reactive(defaultLxmfConfigDraft());
        const wrapper = mountFields(draft);
        expect(wrapper.text()).toContain("bots.propagation_mode");

        await wrapper.find("select").setValue("manual");
        expect(draft.propagation_mode).toBe("manual");
        expect(wrapper.text()).toContain("bots.propagation_node_hash");
    });

    it("emits a replacement draft through the computed setter", async () => {
        const wrapper = mountFields();
        const next = { ...defaultLxmfConfigDraft(), command_prefix: "!" };
        wrapper.vm.localDraft = next;
        await wrapper.vm.$nextTick();
        expect(wrapper.emitted("update:modelValue")).toEqual([[next]]);
    });
});
