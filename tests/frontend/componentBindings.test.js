// SPDX-License-Identifier: 0BSD

import { describe, expect, it, vi } from "vitest";
import { createComponentBindingsProxy } from "@/js/componentBindings.js";

describe("createComponentBindingsProxy", () => {
    it("reads defineExpose methods when setupState is empty", () => {
        const loadNodePage = vi.fn(() => "loaded");
        const proxy = createComponentBindingsProxy(() => ({
            proxy: {},
            setupState: {},
            exposed: { loadNodePage },
        }));

        expect(proxy.loadNodePage()).toBe("loaded");
        expect(loadNodePage).toHaveBeenCalledTimes(1);
    });

    it("prefers a public proxy spy over setupState and exposed", () => {
        const spy = vi.fn(() => "spy");
        const proxy = createComponentBindingsProxy(() => ({
            proxy: { manualUpdate: spy },
            setupState: { manualUpdate: () => "setup" },
            exposed: { manualUpdate: () => "exposed" },
        }));

        expect(proxy.manualUpdate()).toBe("spy");
        expect(spy).toHaveBeenCalledTimes(1);
    });

    it("falls through a missing proxy method to setupState", () => {
        const setupFn = vi.fn(() => "setup");
        const proxy = createComponentBindingsProxy(() => ({
            proxy: {},
            setupState: { init: setupFn },
            exposed: { init: () => "exposed" },
        }));

        expect(proxy.init()).toBe("setup");
    });
});
