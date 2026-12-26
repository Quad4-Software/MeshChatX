// SPDX-License-Identifier: 0BSD

import { mount, flushPromises } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import ArchivesPage from "@/components/archives/ArchivesPage.vue";
import GlobalEmitter from "@/js/GlobalEmitter";
import { EMITTER_EVENTS } from "@/js/constants";
import { createTestI18n } from "./testI18n.js";

describe("ArchivesPage.vue", () => {
    let createObjectURLSpy;
    let revokeObjectURLSpy;
    let api;
    const mountedWrappers = [];

    beforeEach(() => {
        createObjectURLSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock");
        revokeObjectURLSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
        api = {
            get: vi.fn().mockResolvedValue({
                data: {
                    archives: [],
                    pagination: { page: 1, limit: 25, total_count: 0, total_pages: 0 },
                },
            }),
            post: vi.fn(),
            delete: vi.fn(),
        };
        window.api = api;
    });

    afterEach(() => {
        while (mountedWrappers.length) {
            mountedWrappers.pop()?.unmount();
        }
        createObjectURLSpy.mockRestore();
        revokeObjectURLSpy.mockRestore();
    });

    const mountPage = () => {
        const wrapper = mount(ArchivesPage, {
            global: {
                plugins: [createTestI18n()],
                mocks: {
                    $route: { query: {} },
                    $router: { push: vi.fn() },
                },
                stubs: {
                    MaterialDesignIcon: true,
                },
            },
        });
        mountedWrappers.push(wrapper);
        return wrapper;
    };

    it("shows skeleton cards while the first page is loading", async () => {
        let resolveGet;
        api.get.mockImplementation(
            () =>
                new Promise((resolve) => {
                    resolveGet = resolve;
                })
        );
        const wrapper = mountPage();
        await wrapper.vm.$nextTick();
        expect(wrapper.findAll(".animate-pulse").length).toBeGreaterThan(0);
        resolveGet({
            data: {
                archives: [],
                pagination: { page: 1, limit: 25, total_count: 0, total_pages: 0 },
            },
        });
        await flushPromises();
        expect(wrapper.findAll(".animate-pulse").length).toBe(0);
        expect(wrapper.text()).toContain("No archives yet");
    });

    it("keeps showing current cards while the next page loads", async () => {
        api.get.mockResolvedValue({
            data: {
                archives: [
                    {
                        id: 3,
                        destination_hash: "ab".repeat(16),
                        node_name: "Node",
                        page_path: "/page/index.mu",
                        hash: "aabbccddeeff0011",
                        created_at: "2024-01-01T00:00:00Z",
                    },
                ],
                pagination: { page: 1, limit: 25, total_count: 60, total_pages: 3 },
            },
        });
        const wrapper = mountPage();
        await flushPromises();
        expect(wrapper.text()).toContain("Node");

        let resolvePage2;
        api.get.mockImplementation(
            () =>
                new Promise((resolve) => {
                    resolvePage2 = resolve;
                })
        );
        wrapper.vm.goPage(2);
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.isLoading).toBe(true);
        expect(wrapper.text()).toContain("Node");
        resolvePage2({
            data: {
                archives: [],
                pagination: { page: 2, limit: 25, total_count: 60, total_pages: 3 },
            },
        });
        await flushPromises();
    });

    it("renders translated archives title instead of raw key", async () => {
        const wrapper = mountPage();
        await wrapper.vm.$nextTick();
        expect(wrapper.text()).toContain("Archives");
        expect(wrapper.text()).not.toContain("nav.archives");
        expect(wrapper.text()).not.toContain("archives.title");
    });

    it("muExportFilename uses .mu extension from page path", () => {
        const wrapper = mountPage();
        expect(
            wrapper.vm.muExportFilename({
                page_path: "/node/page.mu",
                hash: "abcdef",
            })
        ).toBe("page.mu");
        expect(
            wrapper.vm.muExportFilename({
                page_path: "/readme.txt",
                hash: "abcdef",
            })
        ).toBe("readme.txt");
    });

    it("muExportFilenameDisambiguated appends hash prefix", () => {
        const wrapper = mountPage();
        expect(
            wrapper.vm.muExportFilenameDisambiguated({
                page_path: "/a.mu",
                hash: "1234567890ab",
            })
        ).toBe("a_12345678.mu");
        expect(
            wrapper.vm.muExportFilenameDisambiguated({
                page_path: "/notes.md",
                hash: "1234567890ab",
            })
        ).toBe("notes_12345678.md");
    });

    it("renderFullContent renders micron markup for .mu pages", () => {
        const wrapper = mountPage();
        const out = wrapper.vm.renderFullContent({
            page_path: "/page/index.mu",
            content: ">Hello micron",
            destination_hash: "aa".repeat(16),
            hash: "bb".repeat(16),
            id: 1,
        });
        expect(out.toLowerCase()).not.toContain("<script");
        expect(out.length).toBeGreaterThan(0);
    });

    it("cardPreviewHtml uses preview content for micron cards", () => {
        const wrapper = mountPage();
        const html = wrapper.vm.cardPreviewHtml({
            id: 9,
            hash: "abcdef12",
            page_path: "/page/index.mu",
            preview: ">Card preview",
            destination_hash: "aa".repeat(16),
        });
        expect(html.length).toBeGreaterThan(0);
        expect(html.toLowerCase()).not.toContain("<script");
    });

    it("downloadTextAsFile creates a blob URL and revokes it after DownloadUtils delay", async () => {
        vi.useFakeTimers();
        try {
            const wrapper = mountPage();
            const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
            await wrapper.vm.downloadTextAsFile("hello", "test.mu");
            expect(createObjectURLSpy).toHaveBeenCalled();
            expect(clickSpy).toHaveBeenCalled();
            vi.advanceTimersByTime(10000);
            expect(revokeObjectURLSpy).toHaveBeenCalledWith("blob:mock");
            clickSpy.mockRestore();
        } finally {
            vi.useRealTimers();
        }
    });

    it("card export link fetches the snapshot and downloads the .mu", async () => {
        api.get
            .mockResolvedValueOnce({
                data: {
                    archives: [
                        {
                            id: 7,
                            destination_hash: "ab".repeat(16),
                            node_name: "Node",
                            page_path: "/page/index.mu",
                            hash: "aabbccddeeff0011",
                            created_at: "2024-01-01T00:00:00Z",
                        },
                    ],
                    pagination: { page: 1, limit: 25, total_count: 1, total_pages: 1 },
                },
            })
            .mockResolvedValueOnce({
                data: { archive: { id: 7, content: "# hi", page_path: "/page/index.mu" } },
            });
        const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
        const wrapper = mountPage();
        await flushPromises();
        const exportBtn = wrapper.find('button[title="Export .mu"]');
        expect(exportBtn.exists()).toBe(true);
        await exportBtn.trigger("click");
        await flushPromises();
        expect(api.get).toHaveBeenCalledWith("/api/v1/nomadnet/archives/7");
        expect(createObjectURLSpy).toHaveBeenCalled();
        expect(clickSpy).toHaveBeenCalled();
        clickSpy.mockRestore();
    });

    it("export all requests the zip endpoint with active filters and downloads", async () => {
        const wrapper = mountPage();
        await flushPromises();
        wrapper.vm.searchQuery = "mesh";
        wrapper.vm.nodeFilter = "cc".repeat(16);
        const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
        const exportAllBtn = wrapper.findAll("button").find((b) => b.text().includes("Export all"));
        expect(exportAllBtn).toBeTruthy();
        await exportAllBtn.trigger("click");
        await flushPromises();
        expect(api.get).toHaveBeenCalledWith(
            "/api/v1/nomadnet/archives/export",
            expect.objectContaining({
                responseType: "blob",
                params: { q: "mesh", destination_hash: "cc".repeat(16) },
            })
        );
        expect(createObjectURLSpy).toHaveBeenCalled();
        expect(clickSpy).toHaveBeenCalled();
        clickSpy.mockRestore();
    });

    it("reloads archives after an identity switch", async () => {
        let nodeName = "Old Node";
        api.get.mockImplementation(() =>
            Promise.resolve({
                data: {
                    archives: [
                        {
                            id: 3,
                            destination_hash: "ab".repeat(16),
                            node_name: nodeName,
                            page_path: "/page/index.mu",
                            hash: "aabbccddeeff0011",
                            created_at: "2024-01-01T00:00:00Z",
                        },
                    ],
                    pagination: { page: 1, limit: 25, total_count: 1, total_pages: 1 },
                },
            })
        );
        const wrapper = mountPage();
        await flushPromises();
        expect(wrapper.text()).toContain("Old Node");

        nodeName = "New Node";
        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "id-b" });
        await flushPromises();
        expect(wrapper.text()).toContain("New Node");
        expect(wrapper.text()).not.toContain("Old Node");
    });
});
