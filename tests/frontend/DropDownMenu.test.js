import { mount } from "@vue/test-utils";
import { describe, it, expect, vi } from "vitest";
import DropDownMenu from "../../meshchatx/src/frontend/components/DropDownMenu.vue";

function mountDropDown(slots = {}) {
    return mount(DropDownMenu, {
        slots: {
            button: '<button type="button">Menu</button>',
            items: '<div class="menu-item">Item 1</div>',
            ...slots,
        },
        global: {
            directives: { "click-outside": { mounted: () => {}, unmounted: () => {} } },
        },
    });
}

describe("DropDownMenu UI", () => {
    it("keeps an upward menu and its pointer anchored when the available height changes", async () => {
        const wrapper = mountDropDown({ items: '<div class="upward-item">Item</div>' });
        const trigger = wrapper.get("button").element.parentElement;
        let top = window.innerHeight - 60;
        trigger.getBoundingClientRect = () => ({ left: 300, right: 340, width: 40, top, bottom: top + 40 });
        await wrapper.get("button").trigger("click");
        const panel = document.querySelector(".upward-item").parentElement;
        Object.defineProperties(panel, { offsetWidth: { value: 224 }, scrollHeight: { value: 1000 } });
        for (const gap of [60, 100]) {
            top = window.innerHeight - gap;
            window.dispatchEvent(new Event("resize"));
            await wrapper.vm.$nextTick();
            const caret = panel.nextElementSibling;
            expect(caret.classList.contains("border-b")).toBe(true);
            expect(caret.style.left).toBe("315px");
            expect(caret.style.top).toBe(`${top - 13}px`);
            expect(panel.style.bottom).toBe(`${gap + 8}px`);
            expect(panel.style.maxHeight).toBe(`${top - 16}px`);
        }
        wrapper.unmount();
    });

    it("renders button slot", () => {
        const wrapper = mountDropDown();
        expect(wrapper.text()).toContain("Menu");
    });

    it("shows menu when button clicked", async () => {
        const wrapper = mountDropDown();
        expect(wrapper.vm.isShowingMenu).toBe(false);
        await wrapper.find("button").trigger("click");
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.isShowingMenu).toBe(true);
        const menuContent = document.body.querySelector(".menu-item");
        expect(menuContent).toBeTruthy();
        expect(menuContent.textContent).toContain("Item 1");
    });

    it("hides menu when button clicked again", async () => {
        const wrapper = mountDropDown();
        await wrapper.find("button").trigger("click");
        expect(wrapper.vm.isShowingMenu).toBe(true);
        await wrapper.find("button").trigger("click");
        expect(wrapper.vm.isShowingMenu).toBe(false);
    });

    it("renders items slot when open", async () => {
        const wrapper = mountDropDown({ items: '<div class="custom-item">Custom</div>' });
        await wrapper.find("button").trigger("click");
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();
        const menuContent = document.body.querySelector(".custom-item");
        expect(menuContent).toBeTruthy();
        expect(menuContent.textContent).toContain("Custom");
    });
});
