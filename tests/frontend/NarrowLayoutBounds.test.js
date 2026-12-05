import { mount } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import FatalErrorPage from "@/components/FatalErrorPage.vue";
import AboutPage from "@/components/about/AboutPage.vue";

vi.mock("@/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
        loading: vi.fn(),
        dismiss: vi.fn(),
    },
}));

describe("FatalErrorPage long message containment", () => {
    it("wraps long unbroken error messages instead of spilling horizontally", () => {
        const wrapper = mount(FatalErrorPage, {
            props: {
                error: {
                    message: `backend at ws://127.0.0.1:18079/${"x".repeat(200)} unreachable`,
                    kind: "backend",
                },
                embedded: true,
            },
            global: {
                mocks: { $t: (key) => key },
                stubs: { MaterialDesignIcon: true },
            },
        });
        const p = wrapper.find("p");
        expect(p.exists()).toBe(true);
        // Without a wrapping utility, unbroken strings (URLs, hashes, error
        // bodies) spill out of the narrow panel on small viewports.
        expect(p.classes().join(" ")).toMatch(/break-words|break-all|wrap-break-word/);
    });
});

describe("AboutPage snapshot input flex shrinking", () => {
    let axiosMock;

    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        axiosMock = {
            get: vi.fn().mockImplementation(() => Promise.resolve({ data: {} })),
            post: vi.fn().mockImplementation(() => Promise.resolve({ data: {} })),
        };
        window.api = axiosMock;
        window.URL.createObjectURL = vi.fn();
        window.URL.revokeObjectURL = vi.fn();
        window.desktop = {
            getMemoryUsage: vi.fn().mockResolvedValue(null),
            runtimeInfo: vi.fn().mockResolvedValue({ shell: "wails" }),
            appVersion: vi.fn().mockResolvedValue("1.0.0"),
        };
    });

    afterEach(() => {
        delete window.api;
        delete window.desktop;
    });

    it("snapshot name input can shrink below its intrinsic width", () => {
        const wrapper = mount(AboutPage, {
            global: {
                mocks: { $t: (key) => key },
                stubs: { MaterialDesignIcon: true },
            },
        });
        const input = wrapper.find('input[placeholder="about.snapshot_placeholder"]');
        expect(input.exists()).toBe(true);
        // Inputs default to min-width:auto in flex rows, so without min-w-0
        // the row (input plus create button) overflows a 320px viewport.
        expect(input.classes()).toContain("min-w-0");
    });
});
