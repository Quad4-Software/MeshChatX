import { mount } from "@vue/test-utils";
import { describe, it, expect } from "vitest";
import ConversationImageModal from "@/components/messages/modals/ConversationImageModal.vue";

function mountViewer(props = {}) {
    return mount(ConversationImageModal, {
        props: { url: "data:image/gif;base64,R0lGODlhAQABAAAAACw=", ...props },
        global: {
            mocks: { $t: (key) => key },
            stubs: { MaterialDesignIcon: { template: "<span />" } },
        },
    });
}

describe("ConversationImageModal", () => {
    it("keeps close, save and zoom controls in the viewport", () => {
        const wrapper = mountViewer();
        const close = wrapper.get("[data-testid='image-viewer-close']");
        const download = wrapper.get("[data-testid='image-viewer-download']");
        expect(close.classes()).not.toContain("opacity-0");
        expect(download.classes()).not.toContain("opacity-0");
        expect(close.attributes("class")).not.toContain("-top-12");
        expect(download.attributes("class")).not.toContain("-top-12");
        expect(wrapper.get("img").attributes("class")).not.toContain("max-h-[90vh]");
        expect(wrapper.get("[data-testid='image-viewer-stage']").classes()).toContain("overflow-auto");
    });

    it("zooms the picture with the mouse wheel", async () => {
        const wrapper = mountViewer();
        const stage = wrapper.get("[data-testid='image-viewer-stage']").element;
        Object.defineProperty(stage, "clientWidth", { configurable: true, value: 800 });
        const before = wrapper.get("img").element.style.width;
        wrapper
            .get("[data-testid='image-viewer']")
            .element.dispatchEvent(
                new WheelEvent("wheel", { deltaY: -120, clientX: 40, clientY: 40, bubbles: true, cancelable: true })
            );
        await wrapper.vm.$nextTick();
        expect(wrapper.get("img").element.style.width).not.toBe(before);
        expect(wrapper.get("img").element.style.width.endsWith("px")).toBe(true);
    });

    it("closes from the close button and saves from the download button", async () => {
        const wrapper = mountViewer();
        await wrapper.get("[data-testid='image-viewer-download']").trigger("click");
        await wrapper.get("[data-testid='image-viewer-close']").trigger("click");
        expect(wrapper.emitted("download")).toHaveLength(1);
        expect(wrapper.emitted("close")).toHaveLength(1);
    });
});
