import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RepositoryServerPage from "@/components/tools/RepositoryServerPage.vue";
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
        confirm: vi.fn().mockResolvedValue(true),
        alert: vi.fn(),
    },
}));

describe("RepositoryServerPage.vue", () => {
    const mountedWrappers = [];

    beforeEach(() => {
        window.api = {
            get: vi.fn(),
            post: vi.fn().mockResolvedValue({ data: {} }),
            delete: vi.fn().mockResolvedValue({ data: {} }),
        };
    });

    afterEach(() => {
        while (mountedWrappers.length) {
            mountedWrappers.pop()?.unmount();
        }
        delete window.api;
    });

    const mountPage = () => {
        const wrapper = mount(RepositoryServerPage, {
            global: mountToolsPageGlobals(),
        });
        mountedWrappers.push(wrapper);
        return wrapper;
    };

    it("reloads repository status after an identity switch", async () => {
        window.api.get.mockImplementation((url) => {
            if (url === "/api/v1/repository-server/status") {
                return Promise.resolve({
                    data: { http: { running: true, url: "http://127.0.0.1:8787/identity-a" } },
                });
            }
            if (url === "/api/v1/repository-server/list") {
                return Promise.resolve({ data: [{ name: "identity-a.whl", size: 12 }] });
            }
            return Promise.resolve({ data: {} });
        });
        const wrapper = mountPage();
        await flushPromises();
        expect(wrapper.text()).toContain("identity-a");

        window.api.get.mockImplementation((url) => {
            if (url === "/api/v1/repository-server/status") {
                return Promise.resolve({
                    data: { http: { running: true, url: "http://127.0.0.1:8787/identity-b" } },
                });
            }
            if (url === "/api/v1/repository-server/list") {
                return Promise.resolve({ data: [{ name: "identity-b.whl", size: 12 }] });
            }
            return Promise.resolve({ data: {} });
        });
        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "id-b" });
        await flushPromises();
        expect(wrapper.text()).toContain("identity-b");
        expect(wrapper.text()).not.toContain("identity-a");
    });
});
