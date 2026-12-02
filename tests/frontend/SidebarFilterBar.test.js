import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it } from "vitest";
import SidebarFilterBar from "@/components/messages/SidebarFilterBar.vue";

function mountBar() {
    return mount(SidebarFilterBar, {
        props: {
            context: "conversations",
            active: ["unread"],
        },
        global: {
            mocks: {
                $t: (key) => key,
            },
            directives: {
                clickOutside: {},
            },
            stubs: {
                MaterialDesignIcon: true,
                SidebarFilterEditModal: true,
                Teleport: true,
            },
        },
    });
}

describe("SidebarFilterBar.vue", () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it("renders visible filters and emits toggles", async () => {
        const wrapper = mountBar();
        expect(wrapper.text()).toContain("messages.unread");
        expect(wrapper.text()).toContain("messages.failed");

        const unread = wrapper.findAll("button").find((button) => button.text().includes("messages.unread"));
        await unread.trigger("click");
        expect(wrapper.emitted("toggle")).toEqual([["unread"]]);
    });

    it("opens the overflow menu", async () => {
        const wrapper = mountBar();
        const menuButton = wrapper.find("button[title='messages.more_filters']");
        await menuButton.trigger("click");
        expect(wrapper.vm.menu.show).toBe(true);
    });
});
