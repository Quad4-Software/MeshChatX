import { mount, flushPromises } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { createRouter, createMemoryHistory } from "vue-router";
import { vi } from "vitest";
import App from "../../meshchatx/src/frontend/components/App.vue";
import en from "../../meshchatx/src/frontend/locales/en.json";

export function createTestI18n() {
    return createI18n({
        legacy: false,
        locale: "en",
        fallbackLocale: "en",
        messages: { en },
    });
}

export function createAppTestRouter() {
    return createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: "/", name: "messages", component: { template: "<div />" } },
            { path: "/documentation", name: "documentation", component: { template: "<div />" } },
            { path: "/map", name: "map", component: { template: "<div />" } },
            { path: "/call", name: "call", component: { template: "<div />" } },
            { path: "/relay-chat", name: "relay-chat", component: { template: "<div />" } },
            { path: "/nomadnetwork", name: "nomadnetwork", component: { template: "<div />" } },
        ],
    });
}

const APP_SHELL_STUBS = {
    RouterView: { template: "<div />" },
    MaterialDesignIcon: { template: "<div />" },
    LanguageSelector: { template: "<div />" },
    SidebarLink: {
        template: '<div><slot name="icon" /><slot name="text" /></div>',
        props: ["to", "isCollapsed"],
    },
};

export function appShellRouterLinkStub() {
    return {
        template:
            "<a><slot v-bind=\"{ href: typeof to === 'string' ? to : (to?.path || to?.name || '#'), navigate: () => {}, isActive: false }\" /></a>",
        props: ["to", "custom"],
    };
}

export async function mountAppShell(options = {}) {
    const i18n = createTestI18n();
    const router = options.router ?? createAppTestRouter();
    await router.push("/");
    await router.isReady();
    const push = vi.spyOn(router, "push");
    if (typeof options.pushImplementation === "function") {
        push.mockImplementation(options.pushImplementation);
    }
    if (!options.keepApi) {
        window.api = {
            get: vi.fn().mockResolvedValue({
                data: {
                    config: {
                        theme: "light",
                        display_name: "Test User",
                    },
                    app_info: { is_reticulum_running: true },
                },
            }),
            post: vi.fn().mockResolvedValue({ data: {} }),
            patch: vi.fn().mockImplementation(async (_url, body) => ({
                data: {
                    config: {
                        theme: "light",
                        display_name: "Test User",
                        ...body,
                    },
                },
            })),
            ...(options.apiExtras || {}),
        };
    }
    const wrapper = mount(App, {
        global: {
            plugins: [i18n, router],
            stubs: {
                ...APP_SHELL_STUBS,
                RouterLink: appShellRouterLinkStub(),
                ...(options.stubs || {}),
            },
            mocks: {
                $route: { name: "messages", meta: {}, query: {} },
                ...(options.mocks || {}),
            },
        },
    });
    await flushPromises();
    return { wrapper, router, push, i18n };
}

export function dispatchAppProtocolLink(url) {
    window.dispatchEvent(new CustomEvent("meshchatx-intent-uri", { detail: url }));
}

export function mountToolsPageGlobals() {
    const i18n = createTestI18n();
    return {
        plugins: [i18n],
        stubs: {
            MaterialDesignIcon: {
                template: '<div class="mdi-stub" :data-icon-name="iconName"></div>',
                props: ["iconName"],
            },
        },
    };
}
