import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Toast from "@/components/Toast.vue";
import ToastUtils from "@/js/ToastUtils";

vi.mock("@/js/localeLoader.js", () => ({
    getUiI18n: () => null,
    useTranslateUi: () => (key) => key,
}));

function mountToast() {
    return mount(Toast, {
        global: {
            mocks: { $t: (key) => key, $te: () => false },
            stubs: { MaterialDesignIcon: true },
        },
    });
}

describe("Toast overflow bounds", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it("keeps the stack bounded when 200 toasts fire in a tick", async () => {
        const wrapper = mountToast();
        for (let i = 0; i < 200; i++) {
            ToastUtils.error(`unique error number ${i} happened here`, 0);
        }
        await flushPromises();
        expect(wrapper.vm.toasts.length).toBeLessThanOrEqual(8);
        wrapper.unmount();
    });

    it("collapses duplicate unkeyed messages into one toast", async () => {
        const wrapper = mountToast();
        for (let i = 0; i < 50; i++) {
            ToastUtils.error("the very same failure");
        }
        await flushPromises();
        const matching = wrapper.vm.toasts.filter((toast) => toast.message === "the very same failure");
        expect(matching.length).toBe(1);
        wrapper.unmount();
    });

    it("wraps long unbroken strings instead of overflowing", async () => {
        const wrapper = mountToast();
        ToastUtils.error("a".repeat(64) + "b".repeat(64));
        await flushPromises();
        const html = wrapper.html();
        expect(html).toMatch(/break-words|break-all|overflow-wrap/);
        wrapper.unmount();
    });

    it("bounds the height of long detail lists", async () => {
        const wrapper = mountToast();
        ToastUtils.helptips({
            title: "many details",
            details: Array.from({ length: 80 }, (_, i) => `detail line ${i}`),
        });
        await flushPromises();
        const html = wrapper.html();
        expect(html).toMatch(/max-h-/);
        wrapper.unmount();
    });

    it("uses fixed positioning so the stack never expands page layout", async () => {
        const wrapper = mountToast();
        const html = wrapper.html();
        expect(html).toContain("fixed");
        wrapper.unmount();
    });
});
