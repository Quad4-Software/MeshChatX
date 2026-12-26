// SPDX-License-Identifier: 0BSD

import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import RNCPPage from "@/components/rncp/RNCPPage.vue";
import GlobalEmitter from "@/js/GlobalEmitter";
import { EMITTER_EVENTS } from "@/js/constants";
import { mountToolsPageGlobals } from "./testI18n.js";

vi.mock("@/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
        warning: vi.fn(),
        info: vi.fn(),
    },
}));

vi.mock("@/js/DialogUtils", () => ({
    default: {
        alert: vi.fn(),
        confirm: vi.fn().mockResolvedValue(true),
    },
}));

vi.mock("@/js/DesktopUtils", () => ({
    default: {
        isDesktop: () => false,
        showNotification: vi.fn(),
    },
}));

describe("RNCPPage.vue", () => {
    const mountedWrappers = [];
    let router;

    beforeEach(async () => {
        localStorage.clear();
        window.api = {
            get: vi.fn().mockResolvedValue({ data: { listening: false } }),
            post: vi.fn().mockResolvedValue({
                data: { destination_hash: "a".repeat(32), message: "listening" },
            }),
        };
        router = createRouter({
            history: createMemoryHistory(),
            routes: [{ path: "/", name: "rncp", component: { template: "<div />" } }],
        });
        await router.push("/");
        await router.isReady();
    });

    afterEach(() => {
        while (mountedWrappers.length) {
            mountedWrappers.pop()?.unmount();
        }
        delete window.api;
    });

    const mountPage = () => {
        const globals = mountToolsPageGlobals();
        const wrapper = mount(RNCPPage, {
            global: {
                ...globals,
                plugins: [...(globals.plugins || []), router],
                stubs: {
                    ...globals.stubs,
                    ToolsPageHeader: true,
                },
            },
        });
        mountedWrappers.push(wrapper);
        return wrapper;
    };

    async function openListenTab(wrapper) {
        const listenButton = wrapper.findAll("button").find((button) => button.text() === "Listen");
        expect(listenButton, "listen tab").toBeTruthy();
        await listenButton.trigger("click");
        await flushPromises();
    }

    it("uses rncp_shared as the fetch jail placeholder", async () => {
        const wrapper = mountPage();
        await flushPromises();
        await openListenTab(wrapper);
        const jailInput = wrapper.find('input[placeholder="rncp_shared"]');
        expect(jailInput.exists()).toBe(true);
        expect(wrapper.find('input[placeholder="/path/to/jail"]').exists()).toBe(false);
    });

    it("shows the optional save-path placeholder on the fetch tab", async () => {
        const wrapper = mountPage();
        await flushPromises();
        const fetchButton = wrapper.findAll("button").find((button) => button.text() === "Fetch File");
        expect(fetchButton, "fetch tab").toBeTruthy();
        await fetchButton.trigger("click");
        await flushPromises();
        expect(wrapper.find('input[placeholder="Leave empty for current directory"]').exists()).toBe(true);
    });

    it("posts a null fetch jail when the jail field is left empty", async () => {
        const wrapper = mountPage();
        await flushPromises();
        await openListenTab(wrapper);
        const hashes = wrapper.find("textarea");
        await hashes.setValue("a".repeat(32));
        const startButton = wrapper.findAll("button").find((button) => button.text().includes("Start Listening"));
        expect(startButton, "start listening").toBeTruthy();
        await startButton.trigger("click");
        await flushPromises();
        expect(window.api.post).toHaveBeenCalledWith(
            "/api/v1/rncp/listen",
            expect.objectContaining({
                fetch_jail: null,
            })
        );
    });

    it("reloads listener status after an identity switch", async () => {
        window.api.get = vi.fn().mockResolvedValue({
            data: { listening: true, destination_hash: "a".repeat(32) },
        });
        const wrapper = mountPage();
        await flushPromises();
        await openListenTab(wrapper);
        expect(wrapper.text()).toContain("a".repeat(32));

        window.api.get = vi.fn().mockResolvedValue({
            data: { listening: true, destination_hash: "b".repeat(32) },
        });
        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "id-b" });
        await flushPromises();
        expect(wrapper.text()).toContain("b".repeat(32));
        expect(wrapper.text()).not.toContain("a".repeat(32));
    });
});
