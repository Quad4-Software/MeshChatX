// SPDX-License-Identifier: 0BSD

/**
 * References for repository URL href guards and paper print HTML escaping.
 */

import { flushPromises, mount } from "@vue/test-utils";
import { mountToolsPageGlobals } from "./testI18n.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import LinkUtils from "@/js/LinkUtils.js";
import RepositoryServerPage from "@/components/tools/RepositoryServerPage.vue";
import PaperMessagePage from "@/components/tools/PaperMessagePage.vue";
import PaperMessageModal from "@/components/messages/modals/PaperMessageModal.vue";

vi.mock("qrcode", () => ({
    default: {
        toCanvas: vi.fn(() => Promise.resolve()),
    },
}));

function mountRepository(rawUrl) {
    window.api = {
        get: vi.fn((url) => {
            if (url === "/api/v1/repository-server/status") {
                return Promise.resolve({
                    data: {
                        http: {
                            running: true,
                            host: "127.0.0.1",
                            port: 8787,
                            url: rawUrl,
                        },
                    },
                });
            }
            if (url === "/api/v1/repository-server/list") {
                return Promise.resolve({ data: [] });
            }
            return Promise.resolve({ data: {} });
        }),
        post: vi.fn(() => Promise.resolve({ data: { ok: true } })),
    };
    return mount(RepositoryServerPage, {
        global: {
            mocks: { $t: (key) => key },
            stubs: {
                MaterialDesignIcon: { template: "<span/>", props: ["iconName"] },
                ToolsPageHeader: { template: "<div><slot name='actions'/></div>" },
            },
        },
    });
}

function mountPaperModal(messageHash) {
    return mount(PaperMessageModal, {
        props: {
            messageHash,
            initialUri: "lxmf://paper",
            recipientHash: "aa".repeat(16),
        },
        global: {
            mocks: { $t: (key) => key },
            stubs: {
                MaterialDesignIcon: { template: "<span/>", props: ["iconName"] },
            },
        },
    });
}

describe("repository URL and print XSS references", () => {
    afterEach(() => {
        delete window.api;
        vi.restoreAllMocks();
    });

    it("browser repository links only render http(s) URLs without credentials", async () => {
        const cases = [
            ["javascript:alert(1)", null],
            ["data:text/html,x", null],
            ["file:///tmp/x", null],
            ["not a url", null],
            ["http://user:pass@evil.example/", null],
            ["http://127.0.0.1:8787/", "http://127.0.0.1:8787/"],
            ["https://example.com/repo", "https://example.com/repo"],
        ];
        for (const [raw, expected] of cases) {
            const wrapper = mountRepository(raw);
            await flushPromises();
            const link = wrapper.find('a[target="_blank"]');
            if (expected == null) {
                expect(link.exists(), raw).toBe(false);
            } else {
                expect(link.attributes("href"), raw).toBe(expected);
                expect(LinkUtils.httpUrlHrefOrNull(link.attributes("href"))).toBe(expected);
            }
            wrapper.unmount();
        }
    });

    it("browser repository links rewrite 0.0.0.0 and still require http(s)", async () => {
        const wrapper = mountRepository("http://0.0.0.0:9999/x");
        await flushPromises();

        const href = wrapper.get('a[target="_blank"]').attributes("href");
        expect(href).toMatch(/^http:\/\/[^/]+:9999\/x$/);
        expect(href).not.toContain("0.0.0.0");
        expect(LinkUtils.httpUrlHrefOrNull(href)).toBe(href);
    });

    it("starts the repository HTTP server with the exact form values", async () => {
        window.api = {
            get: vi.fn((url) => {
                if (url === "/api/v1/repository-server/status") {
                    return Promise.resolve({
                        data: { http: { running: false, last_host: "127.0.0.1", last_port: 8787 } },
                    });
                }
                if (url === "/api/v1/repository-server/list") {
                    return Promise.resolve({ data: [] });
                }
                return Promise.resolve({ data: {} });
            }),
            post: vi.fn(() => Promise.resolve({ data: { ok: true } })),
        };
        const wrapper = mount(RepositoryServerPage, {
            global: {
                mocks: { $t: (key) => key },
                stubs: {
                    MaterialDesignIcon: { template: "<span/>", props: ["iconName"] },
                    ToolsPageHeader: { template: "<div><slot name='actions'/></div>" },
                },
            },
        });
        await flushPromises();
        expect(wrapper.text()).toContain("tools.repository_server.start_http");
        expect(wrapper.text()).toContain("tools.repository_server.host_label");
        await wrapper.get('input[type="text"]').setValue("0.0.0.0");
        await wrapper.get('input[inputmode="numeric"]').setValue("9999");
        const startButton = wrapper
            .findAll("button")
            .find((button) => button.text().includes("tools.repository_server.start_http"));

        await startButton.trigger("click");
        await flushPromises();

        expect(window.api.post).toHaveBeenCalledWith("/api/v1/repository-server/http/start", {
            host: "0.0.0.0",
            port: 9999,
        });
    });

    it("PaperMessagePage printQRCode writes destinationHash as text", async () => {
        const destinationHash = '</div><script>alert(1)</script><div class="x">';
        const wrapper = mount(PaperMessagePage, {
            global: mountToolsPageGlobals(),
        });
        wrapper.vm.destinationHash = destinationHash;
        wrapper.vm.generatedUri = "lxmf://paper";
        await flushPromises();
        wrapper.get("canvas").element.toDataURL = () => "data:image/png;base64,abc";
        const printDocument = document.implementation.createHTMLDocument("print");
        const printWindow = {
            document: printDocument,
            print: vi.fn(),
            close: vi.fn(),
        };
        vi.spyOn(window, "open").mockReturnValue(printWindow);
        wrapper.vm.printQRCode();
        const hashLine = printDocument.querySelector(".hash");
        expect(hashLine?.textContent).toBe(`Recipient: ${destinationHash}`);
        expect(printDocument.querySelectorAll("script")).toHaveLength(0);
        expect(printDocument.querySelector("img")?.getAttribute("src")).toBe("data:image/png;base64,abc");
        printDocument.querySelector("img")?.dispatchEvent(new window.Event("load"));
        expect(printWindow.print).toHaveBeenCalledTimes(1);
        expect(printWindow.close).toHaveBeenCalledTimes(1);
        wrapper.unmount();
    });

    it("PaperMessageModal printQRCode writes messageHash as text", async () => {
        const messageHash = "</div><img src=x onerror=alert(1)>";
        const wrapper = mountPaperModal(messageHash);
        await flushPromises();
        const canvas = wrapper.get("canvas");
        canvas.element.toDataURL = () => "data:image/png;base64,abc";
        const printDocument = document.implementation.createHTMLDocument("print");
        const printWindow = {
            document: printDocument,
            print: vi.fn(),
            close: vi.fn(),
        };
        vi.spyOn(window, "open").mockReturnValue(printWindow);
        const printButton = wrapper.findAll("button").find((button) => button.text() === "Print");

        await printButton.trigger("click");

        const hashLine = printDocument.querySelector(".hash");
        expect(hashLine?.textContent).toBe(`Message Hash: ${messageHash}`);
        expect(printDocument.querySelectorAll("script")).toHaveLength(0);
        expect(printDocument.querySelector("img")?.getAttribute("src")).toBe("data:image/png;base64,abc");
        printDocument.querySelector("img")?.dispatchEvent(new window.Event("load"));
        expect(printWindow.print).toHaveBeenCalledTimes(1);
        expect(printWindow.close).toHaveBeenCalledTimes(1);
    });

    it("PaperMessageModal emits close without a payload from the rendered close button", async () => {
        const wrapper = mountPaperModal("aa".repeat(16));
        await flushPromises();
        expect(wrapper.text()).toContain("Paper Message");
        expect(wrapper.text()).toContain("lxmf://paper");
        await wrapper.find("button").trigger("click");

        expect(wrapper.emitted("close")).toEqual([[]]);
    });
});
