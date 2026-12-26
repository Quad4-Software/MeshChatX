import { mount } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import ChangelogModal from "@/components/ChangelogModal.vue";
import { sanitizeNomadHtmlFragment } from "@/js/NomadPageRenderer.js";
import { appPackageVersion } from "./fixtures/repoPackageVersion.js";
import { assertNoScriptableHtml } from "./helpers/assertNoScriptableHtml.js";

describe("ChangelogModal.vue", () => {
    let axiosMock;
    let wrapper;

    beforeEach(() => {
        axiosMock = {
            get: vi.fn(),
            post: vi.fn(),
        };
        window.api = axiosMock;
    });

    afterEach(() => {
        wrapper?.unmount();
        wrapper = null;
    });

    const mountChangelogModal = (props = {}) => {
        wrapper = mount(ChangelogModal, {
            props,
            global: {
                mocks: {
                    $t: (key, def) => def || key,
                    $route: {
                        meta: {
                            isPage: props.isPage || false,
                        },
                    },
                },
                stubs: {
                    AppModal: {
                        template: '<div class="app-modal"><slot name="header" /><slot /><slot name="actions" /></div>',
                        props: ["modelValue"],
                    },
                    LoadingState: {
                        template: '<div class="loading-state"></div>',
                    },
                    MaterialDesignIcon: true,
                },
            },
        });
        return wrapper;
    };

    it("displays logo in modal version", async () => {
        axiosMock.get.mockResolvedValue({
            data: {
                html: "<h1>Test</h1>",
                version: appPackageVersion,
            },
        });

        const wrapper = mountChangelogModal();
        await wrapper.vm.show();
        await wrapper.vm.$nextTick();

        const img = wrapper.find("img");
        expect(img.exists()).toBe(true);
        expect(img.attributes("src")).toContain("logo.png");
    });

    it("displays logo in page version", async () => {
        axiosMock.get.mockResolvedValue({
            data: {
                html: "<h1>Test</h1>",
                version: appPackageVersion,
            },
        });

        const wrapper = mountChangelogModal({ isPage: true });
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();

        const img = wrapper.find("img");
        expect(img.exists()).toBe(true);
        expect(img.attributes("src")).toContain("logo.png");
    });

    it("closes the modal from the close button", async () => {
        axiosMock.get.mockResolvedValue({
            data: {
                html: "<h1>Test</h1>",
                version: appPackageVersion,
            },
        });
        axiosMock.post.mockResolvedValue({ data: {} });

        const wrapper = mountChangelogModal();
        await wrapper.vm.show();
        await wrapper.vm.$nextTick();

        const closeBtn = wrapper.find("button.primary-chip");
        expect(closeBtn.exists()).toBe(true);
        await closeBtn.trigger("click");
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.visible).toBe(false);
    });

    it("strips hostile changelog HTML before rendering", async () => {
        axiosMock.get.mockResolvedValue({
            data: {
                html: '<h1>Notes</h1><img src=x onerror=alert(1)><a href="javascript:alert(1)">x</a><a href="https://example.com">docs</a><script>alert(1)</script>',
                version: appPackageVersion,
            },
        });

        const wrapper = mountChangelogModal();
        await wrapper.vm.show();
        await wrapper.vm.$nextTick();

        const html = wrapper.html().toLowerCase();
        expect(wrapper.text()).toContain("Notes");
        expect(html).not.toContain("<script");
        expect(html).not.toContain("onerror");
        expect(html).not.toContain("javascript:");
        expect(html).toContain("https://example.com");
        expect(wrapper.text()).toContain("docs");
        assertNoScriptableHtml(wrapper.html(), "changelog hostile html");
    });

    it("keeps version tags after sanitizing changelog HTML", async () => {
        axiosMock.get.mockResolvedValue({
            data: {
                html: "<h2>[1.2.3]</h2><p>Safe notes</p>",
                version: appPackageVersion,
            },
        });

        const wrapper = mountChangelogModal();
        await wrapper.vm.show();
        await wrapper.vm.$nextTick();

        expect(wrapper.html()).toContain("version-tag");
        expect(wrapper.text()).toContain("1.2.3");
        expect(wrapper.text()).toContain("Safe notes");
    });

    it("strips C0 and control-whitespace javascript changelog hrefs", async () => {
        axiosMock.get.mockResolvedValue({
            data: {
                html: '<p>Notes</p><a href="java\u0000script:alert(1)">nul</a><a href="java\nscript:alert(1)">lf</a><a href="\u0001javascript:alert(1)">lead</a>',
                version: appPackageVersion,
            },
        });

        const wrapper = mountChangelogModal();
        await wrapper.vm.show();
        await wrapper.vm.$nextTick();

        expect(wrapper.text()).toContain("Notes");
        assertNoScriptableHtml(wrapper.html(), "changelog c0 href");
    });

    it("keeps https changelog links after Nomad sanitizer hooks install", async () => {
        sanitizeNomadHtmlFragment("<p>nomad</p>");
        axiosMock.get.mockResolvedValue({
            data: {
                html: '<p>Notes</p><a href="https://example.com/docs" target="_blank">docs</a>',
                version: appPackageVersion,
            },
        });

        const wrapper = mountChangelogModal();
        await wrapper.vm.show();
        await wrapper.vm.$nextTick();

        expect(wrapper.html()).toContain("https://example.com/docs");
        expect(wrapper.text()).toContain("docs");
    });
});
