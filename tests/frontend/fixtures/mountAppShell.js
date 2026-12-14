import { mount } from "@vue/test-utils";
import { createRouter, createWebHashHistory } from "vue-router";
import { createI18n } from "vue-i18n";
import App from "../../../meshchatx/src/frontend/components/App.vue";
import { appPackageVersion } from "./repoPackageVersion.js";
import en from "../../../meshchatx/src/frontend/locales/en.json";

export const shellRoutes = [
    { path: "/", name: "messages", component: { template: "<div/>" } },
    { path: "/nomadnetwork", name: "nomadnetwork", component: { template: "<div/>" } },
    { path: "/contacts", name: "contacts", component: { template: "<div/>" } },
    { path: "/map", name: "map", component: { template: "<div/>" } },
    { path: "/archives", name: "archives", component: { template: "<div/>" } },
    { path: "/call", name: "call", component: { template: "<div/>" } },
    { path: "/interfaces", name: "interfaces", component: { template: "<div/>" } },
    { path: "/network-visualiser", name: "network-visualiser", component: { template: "<div/>" } },
    { path: "/tools", name: "tools", component: { template: "<div/>" } },
    { path: "/settings", name: "settings", component: { template: "<div/>" } },
    { path: "/identities", name: "identities", component: { template: "<div/>" } },
    { path: "/about", name: "about", component: { template: "<div/>" } },
    { path: "/auth", name: "auth", component: { template: "<div/>" } },
    { path: "/propagation-nodes", name: "propagation-nodes", component: { template: "<div/>" } },
    { path: "/profile/icon", name: "profile.icon", component: { template: "<div/>" } },
    { path: "/changelog", name: "changelog", component: { template: "<div/>" } },
    { path: "/tutorial", name: "tutorial", component: { template: "<div/>" } },
];

export const shellStubs = {
    MaterialDesignIcon: true,
    LxmfUserIcon: true,
    LanguageSelector: true,
    CallOverlay: true,
    CommandPalette: true,
    IntegrityWarningModal: true,
    PostInstallPromptHost: true,
    ChangelogModal: true,
    ChannelPromptModal: true,
    TutorialModal: true,
    AppShellBanners: true,
    Toast: true,
    RouterView: true,
    VDialog: true,
    VCard: true,
    VCardText: true,
    VCardActions: true,
    VBtn: true,
    VIcon: true,
    VToolbar: true,
    VToolbarTitle: true,
    VSpacer: true,
    VProgressCircular: true,
    VCheckbox: true,
    VDivider: true,
};

export function createShellI18n() {
    return createI18n({
        legacy: false,
        locale: "en",
        messages: { en },
    });
}

export function createShellRouter() {
    return createRouter({
        history: createWebHashHistory(),
        routes: shellRoutes,
    });
}

export async function mountAppShell({ router, i18n, stubs } = {}) {
    const r = router ?? createShellRouter();
    const i = i18n ?? createShellI18n();
    const wrapper = mount(App, {
        global: {
            plugins: [r, i],
            stubs: { ...shellStubs, ...stubs },
        },
    });
    await r.isReady();
    return { wrapper, router: r };
}

export async function readyAppShell(wrapper, delayMs = 30) {
    const { flushPromises } = await import("@vue/test-utils");
    await flushPromises();
    if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
}

export function defaultShellAxiosGet(configOverrides = {}) {
    return (url) => {
        if (url === "/api/v1/app/info") {
            return Promise.resolve({
                data: {
                    app_info: {
                        version: appPackageVersion,
                        tutorial_seen: true,
                        changelog_seen_version: appPackageVersion,
                    },
                },
            });
        }
        if (url === "/api/v1/config") {
            return Promise.resolve({
                data: {
                    config: {
                        theme: "dark",
                        display_name: "Test User",
                        identity_hash: "h1",
                        auto_announce_interval_seconds: 3600,
                        multi_session_warning_enabled: true,
                        ...configOverrides,
                    },
                },
            });
        }
        if (url === "/api/v1/auth/status") {
            return Promise.resolve({ data: { auth_enabled: false } });
        }
        if (url === "/api/v1/blocked-destinations") {
            return Promise.resolve({ data: { blocked_destinations: [] } });
        }
        if (url === "/api/v1/telephone/status") {
            return Promise.resolve({ data: { active_call: null } });
        }
        if (url === "/api/v1/telephone/ringtones/status") {
            return Promise.resolve({ data: { has_custom_ringtone: false } });
        }
        if (url === "/api/v1/lxmf/propagation-node/status") {
            return Promise.resolve({ data: { propagation_node_status: { state: "idle" } } });
        }
        if (url === "/api/v1/notifications") {
            return Promise.resolve({ data: { lxmf_total_unread_count: 0 } });
        }
        if (url === "/api/v1/rrc/hubs") {
            return Promise.resolve({ data: { hubs: [] } });
        }
        return Promise.resolve({ data: {} });
    };
}
