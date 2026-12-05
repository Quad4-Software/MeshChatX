import { flushPromises, mount } from "@vue/test-utils";
import { describe, it, expect, vi } from "vitest";
import ConfirmDialog from "@/components/ConfirmDialog.vue";
import PromptDialog from "@/components/PromptDialog.vue";
import GlobalEmitter from "@/js/GlobalEmitter";
import { EMITTER_EVENTS } from "@/js/constants";

vi.mock("@/js/localeLoader.js", () => ({
    getUiI18n: () => null,
    useTranslateUi: () => (key) => key,
}));

function mountOpts() {
    return {
        global: {
            mocks: { $t: (key) => key, $te: () => false },
            stubs: { MaterialDesignIcon: true },
        },
    };
}

describe("dialog hostile content bounds", () => {
    it("confirm dialog message wraps unbroken strings", async () => {
        const wrapper = mount(ConfirmDialog, mountOpts());
        GlobalEmitter.emit(EMITTER_EVENTS.CONFIRM, {
            message: `Delete ${"z".repeat(300)} now?`,
            resolve: () => {},
            handled: true,
        });
        await flushPromises();
        const p = wrapper.find("p");
        expect(p.exists()).toBe(true);
        // Without wrapping, unbroken strings are clipped by overflow-hidden
        // and the user cannot read what they are confirming.
        expect(p.classes().join(" ")).toMatch(/break-words|break-all|wrap-break-word/);
        wrapper.unmount();
    });

    it("confirm dialog message height is bounded so buttons stay reachable", async () => {
        const wrapper = mount(ConfirmDialog, mountOpts());
        GlobalEmitter.emit(EMITTER_EVENTS.CONFIRM, {
            message: Array.from({ length: 120 }, (_, i) => `line ${i}`).join("\n"),
            resolve: () => {},
            handled: true,
        });
        await flushPromises();
        const p = wrapper.find("p");
        expect(p.exists()).toBe(true);
        // A tall message must scroll inside a capped area instead of growing
        // the fixed-positioned dialog thousands of pixels past the viewport.
        expect(p.classes().join(" ")).toMatch(/max-h-/);
        expect(p.classes().join(" ")).toMatch(/overflow-y-auto|overflow-auto/);
        wrapper.unmount();
    });

    it("prompt dialog message wraps unbroken strings and caps height", async () => {
        const wrapper = mount(PromptDialog, mountOpts());
        GlobalEmitter.emit(EMITTER_EVENTS.PROMPT, {
            message: `Name ${"z".repeat(300)}\n${Array.from({ length: 100 }, () => "x".repeat(30)).join("\n")}`,
            defaultValue: "",
            resolve: () => {},
            handled: true,
        });
        await flushPromises();
        const p = wrapper.find("p");
        expect(p.exists()).toBe(true);
        expect(p.classes().join(" ")).toMatch(/break-words|break-all|wrap-break-word/);
        expect(p.classes().join(" ")).toMatch(/max-h-/);
        expect(p.classes().join(" ")).toMatch(/overflow-y-auto|overflow-auto/);
        wrapper.unmount();
    });
});
