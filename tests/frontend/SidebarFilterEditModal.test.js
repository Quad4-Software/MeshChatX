import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import SidebarFilterEditModal from "@/components/messages/modals/SidebarFilterEditModal.vue";
import { sidebarFilterDefs } from "@/js/messages/sidebarFilters.js";

function mountModal() {
    return mount(SidebarFilterEditModal, {
        props: {
            show: false,
            context: "conversations",
            layout: {
                conversations: ["unread", "failed"],
                custom: { conversations: [] },
            },
            defs: sidebarFilterDefs("conversations"),
        },
        global: {
            mocks: {
                $t: (key) => key,
            },
            stubs: {
                MaterialDesignIcon: true,
            },
        },
    });
}

describe("SidebarFilterEditModal.vue", () => {
    it("renders filter rows and saves reordered visible ids", async () => {
        const wrapper = mountModal();
        await wrapper.setProps({ show: true });
        expect(wrapper.text()).toContain("messages.unread");
        expect(wrapper.text()).toContain("messages.failed");

        wrapper.vm.moveRow(0, 1);
        await wrapper.vm.$nextTick();
        const done = wrapper.findAll("button").find((button) => button.text() === "common.done");
        await done.trigger("click");

        expect(wrapper.emitted("save")).toEqual([[["failed", "unread"], []]]);
    });

    it("adds a custom filter from the form", async () => {
        const wrapper = mountModal();
        await wrapper.setProps({ show: true });
        const inputs = wrapper.findAll("input");
        await inputs[0].setValue("Team");
        await inputs[1].setValue("team, ops");
        const add = wrapper.findAll("button").find((button) => button.text().includes("messages.filters_custom_add"));
        await add.trigger("click");

        expect(wrapper.text()).toContain("Team");
        expect(wrapper.vm.customDefs).toHaveLength(1);
    });
});
