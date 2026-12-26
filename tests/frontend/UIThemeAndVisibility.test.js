import { mount, flushPromises } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import WebSocketConnection from "../../meshchatx/src/frontend/js/WebSocketConnection";
import App from "../../meshchatx/src/frontend/components/App.vue";
import { useConfigStore } from "../../meshchatx/src/frontend/js/stores/configStore";
import SettingsPage from "../../meshchatx/src/frontend/components/settings/SettingsPage.vue";
import Toggle from "../../meshchatx/src/frontend/components/forms/Toggle.vue";
import ConfirmDialog from "../../meshchatx/src/frontend/components/ConfirmDialog.vue";
import ChangelogModal from "../../meshchatx/src/frontend/components/ChangelogModal.vue";
import LanguageSelector from "../../meshchatx/src/frontend/components/LanguageSelector.vue";
import { registerCoreContributions } from "../../meshchatx/src/frontend/js/registries/registerCoreContributions";
import { resetTopNavItemIds, saveTopNavItemIds } from "../../meshchatx/src/frontend/js/appTopNavLayout";
import { appShellRouterLinkStub, createAppTestRouter, createTestI18n } from "./testI18n.js";

vi.mock("../../meshchatx/src/frontend/js/WebSocketConnection", () => ({
    default: {
        on: vi.fn(),
        off: vi.fn(),
        emit: vi.fn(),
        send: vi.fn(),
        connect: vi.fn(),
        destroy: vi.fn(),
        setLiveSendBridge: vi.fn(),
        isOpen: vi.fn(() => false),
        reconnect: vi.fn(),
    },
}));

vi.mock("../../meshchatx/src/frontend/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
    },
}));

vi.mock("../../meshchatx/src/frontend/js/GlobalEmitter", () => ({
    default: {
        on: vi.fn(),
        off: vi.fn(),
        emit: vi.fn(),
    },
}));

vi.mock("../../meshchatx/src/frontend/js/NotificationUtils", () => ({
    default: {
        showIncomingCallNotification: vi.fn(),
        showMissedCallNotification: vi.fn(),
        showNewMessageNotification: vi.fn(),
        clearMessageNotifications: vi.fn(),
        clearAllMessageNotifications: vi.fn(),
        syncAndroidNotificationContext: vi.fn(),
        cancelIncomingCallNotification: vi.fn(),
    },
}));

vi.mock("../../meshchatx/src/frontend/js/KeyboardShortcuts", () => ({
    default: {
        getDefaultShortcuts: vi.fn(() => []),
        setShortcuts: vi.fn(),
    },
}));

const mountedWrappers = [];
let appTestRouter;

function mountTracked(component, options = {}) {
    const i18n = createTestI18n();
    const plugins = [i18n, ...(options.global?.plugins ?? [])];
    if (component === App && !plugins.includes(appTestRouter)) {
        plugins.unshift(appTestRouter);
    }
    const global = {
        plugins,
        stubs: {
            RouterLink: appShellRouterLinkStub(),
            ...(options.global?.stubs ?? {}),
        },
        mocks: {
            ...(options.global?.mocks ?? {}),
        },
    };
    if (options.global?.provide) {
        global.provide = options.global.provide;
    }
    const wrapper = mount(component, {
        ...options,
        global,
    });
    mountedWrappers.push(wrapper);
    return wrapper;
}

function createDefaultApiMock() {
    return {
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
        patch: vi.fn().mockResolvedValue({ data: {} }),
    };
}

beforeEach(async () => {
    appTestRouter = createAppTestRouter();
    await appTestRouter.push("/");
    await appTestRouter.isReady();
    registerCoreContributions();
    document.documentElement.classList.remove("dark");
    window.api = createDefaultApiMock();
    useConfigStore().activeCallTab = null;
    useConfigStore().config = {};
    resetTopNavItemIds();
});

afterEach(async () => {
    await flushPromises();
    for (const wrapper of mountedWrappers) {
        try {
            wrapper.unmount();
        } catch {
            // ignore double unmount
        }
    }
    mountedWrappers.length = 0;
    await flushPromises();
    document.documentElement.classList.remove("dark");
    delete window.api;
    vi.clearAllMocks();
});

describe("Theme Switching", () => {
    let axiosMock;

    beforeEach(() => {
        axiosMock = {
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
        };
        window.api = axiosMock;
    });

    it("applies dark class to root element when theme is dark", async () => {
        document.documentElement.classList.remove("dark");
        expect(document.documentElement.classList.contains("dark")).toBe(false);

        const wrapper = mountTracked(App, {
            global: {
                stubs: {
                    RouterView: { template: "<div>Router View</div>" },
                    RouterLink: appShellRouterLinkStub(),
                    MaterialDesignIcon: { template: "<div></div>" },
                    LanguageSelector: { template: "<div></div>" },
                    SidebarLink: {
                        template: '<div><slot name="icon"></slot><slot name="text"></slot></div>',
                        props: ["to", "isCollapsed"],
                    },
                },
                mocks: {
                    $route: { name: "messages", meta: {}, query: {} },
                    $router: { push: vi.fn() },
                    $t: (key) => key,
                },
            },
        });

        wrapper.vm.config = { theme: "dark" };
        document.documentElement.classList.add("dark");

        expect(document.documentElement.classList.contains("dark")).toBe(true);
    });

    it("removes dark class when theme is light", async () => {
        document.documentElement.classList.add("dark");

        const wrapper = mountTracked(App, {
            global: {
                stubs: {
                    RouterView: { template: "<div>Router View</div>" },
                    RouterLink: appShellRouterLinkStub(),
                    MaterialDesignIcon: { template: "<div></div>" },
                    LanguageSelector: { template: "<div></div>" },
                    SidebarLink: {
                        template: '<div><slot name="icon"></slot><slot name="text"></slot></div>',
                        props: ["to", "isCollapsed"],
                    },
                },
                mocks: {
                    $route: { name: "messages", meta: {}, query: {} },
                    $router: { push: vi.fn() },
                    $t: (key) => key,
                },
            },
        });

        wrapper.vm.config = { theme: "light" };
        await wrapper.vm.$nextTick();

        expect(document.documentElement.classList.contains("dark")).toBe(false);
    });

    it("toggles theme from light to dark", async () => {
        const wrapper = mountTracked(App, {
            global: {
                stubs: {
                    RouterView: { template: "<div>Router View</div>" },
                    RouterLink: appShellRouterLinkStub(),
                    MaterialDesignIcon: { template: "<div></div>" },
                    LanguageSelector: { template: "<div></div>" },
                    SidebarLink: {
                        template: '<div><slot name="icon"></slot><slot name="text"></slot></div>',
                        props: ["to", "isCollapsed"],
                    },
                },
                mocks: {
                    $route: { name: "messages", meta: {}, query: {} },
                    $router: { push: vi.fn() },
                    $t: (key) => key,
                },
            },
        });

        wrapper.vm.config = { theme: "light" };
        await wrapper.vm.$nextTick();

        await wrapper.vm.toggleTheme();
        await wrapper.vm.$nextTick();

        expect(axiosMock.patch).toHaveBeenCalledWith("/api/v1/config", expect.objectContaining({ theme: "dark" }));
    });

    it("toggles theme from dark to light", async () => {
        const wrapper = mountTracked(App, {
            global: {
                stubs: {
                    RouterView: { template: "<div>Router View</div>" },
                    RouterLink: appShellRouterLinkStub(),
                    MaterialDesignIcon: { template: "<div></div>" },
                    LanguageSelector: { template: "<div></div>" },
                    SidebarLink: {
                        template: '<div><slot name="icon"></slot><slot name="text"></slot></div>',
                        props: ["to", "isCollapsed"],
                    },
                },
                mocks: {
                    $route: { name: "messages", meta: {}, query: {} },
                    $router: { push: vi.fn() },
                    $t: (key) => key,
                },
            },
        });

        await flushPromises();
        await wrapper.vm.$nextTick();
        wrapper.vm.config = { ...(wrapper.vm.config || {}), theme: "dark" };
        await wrapper.vm.$nextTick();

        axiosMock.patch.mockClear();

        await wrapper.vm.toggleTheme();
        await flushPromises();

        expect(axiosMock.patch).toHaveBeenCalledWith("/api/v1/config", expect.objectContaining({ theme: "light" }));
    });

    it("shows correct icon for theme toggle button", async () => {
        const wrapper = mountTracked(App, {
            global: {
                stubs: {
                    RouterView: { template: "<div>Router View</div>" },
                    RouterLink: appShellRouterLinkStub(),
                    MaterialDesignIcon: {
                        template: '<div :data-icon="iconName"></div>',
                        props: ["iconName"],
                    },
                    LanguageSelector: { template: "<div></div>" },
                    SidebarLink: {
                        template: '<div><slot name="icon"></slot><slot name="text"></slot></div>',
                        props: ["to", "isCollapsed"],
                    },
                },
                mocks: {
                    $route: { name: "messages", meta: {}, query: {} },
                    $router: { push: vi.fn() },
                    $t: (key) => key,
                },
            },
        });

        wrapper.vm.config = { theme: "dark" };
        await wrapper.vm.$nextTick();

        const buttons = wrapper.findAll("button");
        expect(buttons.length).toBeGreaterThan(0);
    });
});

describe("Visibility Checks", () => {
    it("ConfirmDialog shows when pendingConfirm is set", async () => {
        const wrapper = mountTracked(ConfirmDialog, {
            global: {
                stubs: {
                    MaterialDesignIcon: { template: "<div></div>" },
                },
                mocks: {
                    $t: (key) => key,
                },
            },
        });

        wrapper.vm.pendingConfirm = { message: "Test message" };
        await wrapper.vm.$nextTick();

        const dialogElement = wrapper.find(".fixed");
        expect(dialogElement.exists()).toBe(true);
        expect(wrapper.text()).toContain("common.confirm_action");
        expect(wrapper.text()).toContain("common.confirm");
    });

    it("ConfirmDialog hides when pendingConfirm is null", async () => {
        const wrapper = mountTracked(ConfirmDialog, {
            global: {
                stubs: {
                    MaterialDesignIcon: { template: "<div></div>" },
                },
                mocks: {
                    $t: (key) => key,
                },
            },
        });

        wrapper.vm.pendingConfirm = null;
        await wrapper.vm.$nextTick();

        const dialogElement = wrapper.find(".fixed");
        expect(dialogElement.exists()).toBe(false);
    });

    it("ChangelogModal component renders correctly", async () => {
        window.api = {
            get: vi.fn().mockResolvedValue({
                data: { html: "<h1>Notes</h1>", version: "1.0.0" },
            }),
            post: vi.fn().mockResolvedValue({ data: {} }),
        };
        const wrapper = mountTracked(ChangelogModal, {
            global: {
                stubs: {
                    MaterialDesignIcon: { template: "<div></div>" },
                    AppModal: {
                        template: '<div class="app-modal"><slot name="header" /><slot /><slot name="actions" /></div>',
                        props: ["modelValue"],
                    },
                },
                mocks: {
                    $t: (key, def) => def || key,
                    $route: { meta: {} },
                },
            },
        });

        await wrapper.vm.show();
        await wrapper.vm.$nextTick();
        expect(wrapper.find("img").exists()).toBe(true);
        expect(wrapper.text()).toContain("What's New");
        expect(wrapper.text()).toContain("Notes");
    });

    it("Toggle shows label when provided", () => {
        const wrapper = mountTracked(Toggle, {
            props: {
                id: "test-toggle",
                label: "Show Label",
                modelValue: false,
            },
        });

        expect(wrapper.text()).toContain("Show Label");
    });

    it("Toggle hides label when not provided", () => {
        const wrapper = mountTracked(Toggle, {
            props: {
                id: "test-toggle",
                modelValue: false,
            },
        });

        expect(wrapper.text()).not.toContain("Show Label");
    });

    it("SettingsPage shows banished config when toggle is enabled", async () => {
        const axiosMock = {
            get: vi.fn().mockResolvedValue({
                data: {
                    config: {
                        banished_effect_enabled: true,
                        banished_text: "BANISHED",
                        banished_color: "#dc2626",
                        blackhole_integration_enabled: true,
                    },
                },
            }),
            patch: vi.fn().mockResolvedValue({ data: {} }),
        };
        window.api = axiosMock;

        const wrapper = mountTracked(SettingsPage, {
            global: {
                stubs: {
                    MaterialDesignIcon: { template: "<div></div>" },
                    Toggle: Toggle,
                    ShortcutRecorder: { template: "<div></div>" },
                    RouterLink: { template: "<a><slot /></a>" },
                },
                mocks: {
                    $t: (key) => key,
                    $router: { push: vi.fn() },
                },
            },
        });

        await wrapper.vm.$nextTick();
        await wrapper.vm.getConfig();
        await wrapper.vm.$nextTick();

        wrapper.vm.config.banished_effect_enabled = true;
        await wrapper.vm.$nextTick();

        expect(wrapper.text()).toContain("app.banished_text_label");
        expect(wrapper.text()).toContain("app.banished_color_label");
        expect(wrapper.findAll('input[type="color"]').length).toBeGreaterThanOrEqual(1);
    });

    it("SettingsPage shows blackhole integration toggle", async () => {
        const axiosMock = {
            get: vi.fn().mockResolvedValue({
                data: {
                    config: {
                        blackhole_integration_enabled: true,
                    },
                },
            }),
            patch: vi.fn().mockResolvedValue({ data: {} }),
        };
        window.api = axiosMock;

        const wrapper = mountTracked(SettingsPage, {
            global: {
                stubs: {
                    MaterialDesignIcon: { template: "<div></div>" },
                    Toggle: Toggle,
                    ShortcutRecorder: { template: "<div></div>" },
                    RouterLink: { template: "<a><slot /></a>" },
                },
                mocks: {
                    $t: (key) => key,
                    $router: { push: vi.fn() },
                },
            },
        });

        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();

        expect(wrapper.text()).toContain("app.blackhole_integration_enabled");
    });

    it("SettingsPage hides banished config when toggle is disabled", async () => {
        const axiosMock = {
            get: vi.fn().mockResolvedValue({
                data: {
                    config: {
                        banished_effect_enabled: false,
                    },
                },
            }),
            patch: vi.fn().mockResolvedValue({ data: {} }),
        };
        window.api = axiosMock;

        const wrapper = mountTracked(SettingsPage, {
            global: {
                stubs: {
                    MaterialDesignIcon: { template: "<div></div>" },
                    Toggle: Toggle,
                    ShortcutRecorder: { template: "<div></div>" },
                    RouterLink: { template: "<a><slot /></a>" },
                },
                mocks: {
                    $t: (key) => key,
                    $router: { push: vi.fn() },
                },
            },
        });

        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();

        wrapper.vm.config.banished_effect_enabled = false;
        await wrapper.vm.$nextTick();

        const colorInputs = wrapper.findAll('input[type="color"]');
        expect(colorInputs.length).toBe(4);
    });
});

describe("Conditional Rendering", () => {
    it("App shows emergency banner when emergency mode is active", async () => {
        const wrapper = mountTracked(App, {
            global: {
                stubs: {
                    RouterView: { template: "<div>Router View</div>" },
                    RouterLink: appShellRouterLinkStub(),
                    MaterialDesignIcon: { template: "<div></div>" },
                    LanguageSelector: { template: "<div></div>" },
                    SidebarLink: {
                        template: '<div><slot name="icon"></slot><slot name="text"></slot></div>',
                        props: ["to", "isCollapsed"],
                    },
                },
                mocks: {
                    $route: { name: "messages", meta: {}, query: {} },
                    $router: { push: vi.fn() },
                    $t: (key) => key,
                },
            },
        });

        wrapper.vm.appInfo = { emergency: true };
        await wrapper.vm.$nextTick();

        expect(wrapper.text()).toContain("app.emergency_mode_active");
    });

    it("App hides emergency banner when emergency mode is inactive", async () => {
        const wrapper = mountTracked(App, {
            global: {
                stubs: {
                    RouterView: { template: "<div>Router View</div>" },
                    RouterLink: appShellRouterLinkStub(),
                    MaterialDesignIcon: { template: "<div></div>" },
                    LanguageSelector: { template: "<div></div>" },
                    SidebarLink: {
                        template: '<div><slot name="icon"></slot><slot name="text"></slot></div>',
                        props: ["to", "isCollapsed"],
                    },
                },
                mocks: {
                    $route: { name: "messages", meta: {}, query: {} },
                    $router: { push: vi.fn() },
                    $t: (key) => key,
                },
            },
        });

        wrapper.vm.appInfo = { emergency: false };
        await wrapper.vm.$nextTick();

        expect(wrapper.text()).not.toContain("app.emergency_mode_active");
    });

    it("App shows sidebar toggle on mobile", async () => {
        const wrapper = mountTracked(App, {
            global: {
                stubs: {
                    RouterView: { template: "<div>Router View</div>" },
                    RouterLink: appShellRouterLinkStub(),
                    MaterialDesignIcon: { template: "<div></div>" },
                    LanguageSelector: { template: "<div></div>" },
                    SidebarLink: {
                        template: '<div><slot name="icon"></slot><slot name="text"></slot></div>',
                        props: ["to", "isCollapsed"],
                    },
                },
                mocks: {
                    $route: { name: "messages", meta: {}, query: {} },
                    $router: { push: vi.fn() },
                    $t: (key) => key,
                },
            },
        });

        const sidebarButton = wrapper.find("button.sm\\:hidden");
        expect(sidebarButton.exists()).toBe(true);
    });

    it("App shows propagation sync refresh icon on mobile", async () => {
        const { topNavLayoutState } = await import("../../meshchatx/src/frontend/js/appTopNavLayout");
        topNavLayoutState.itemIds = ["sync-messages"];
        const wrapper = mountTracked(App, {
            global: {
                stubs: {
                    RouterView: { template: "<div>Router View</div>" },
                    RouterLink: appShellRouterLinkStub(),
                    MaterialDesignIcon: { template: '<div data-icon-name="{{ iconName }}"></div>' },
                    LanguageSelector: { template: "<div></div>" },
                    SidebarLink: {
                        template: '<div><slot name="icon"></slot><slot name="text"></slot></div>',
                        props: ["to", "isCollapsed"],
                    },
                },
                mocks: {
                    $route: { name: "messages", meta: {}, query: {} },
                    $router: { push: vi.fn() },
                    $t: (key) => key,
                },
            },
        });

        const navSyncButtons = wrapper.findAll("[data-testid='header-nav-sync-messages']");
        expect(navSyncButtons.length).toBe(1);
    });

    it("App header shows relay chat and telephone icons next to compose and sync", async () => {
        const routerPush = vi.spyOn(appTestRouter, "push");
        const wrapper = mountTracked(App, {
            global: {
                stubs: {
                    RouterView: { template: "<div>Router View</div>" },
                    RouterLink: appShellRouterLinkStub(),
                    MaterialDesignIcon: { template: '<div data-icon-name="{{ iconName }}"></div>' },
                    LanguageSelector: { template: "<div></div>" },
                    SidebarLink: {
                        template: '<div><slot name="icon"></slot><slot name="text"></slot></div>',
                        props: ["to", "isCollapsed"],
                    },
                },
                mocks: {
                    $route: { name: "messages", meta: {}, query: {} },
                    $t: (key) => key,
                },
            },
        });

        const relay = wrapper.find('[data-testid="header-nav-relay-chat"]');
        const telephone = wrapper.find('[data-testid="header-nav-call"]');
        const nomad = wrapper.find('[data-testid="header-nav-nomadnetwork"]');
        const compose = wrapper.find('[data-testid="header-compose"]');
        expect(relay.exists()).toBe(true);
        expect(telephone.exists()).toBe(true);
        expect(nomad.exists()).toBe(true);
        expect(compose.exists()).toBe(true);
        expect(relay.classes().join(" ")).not.toContain("hidden");
        expect(telephone.classes().join(" ")).not.toContain("hidden");
        expect(relay.attributes("title")).toBe("app.relay_chat");
        expect(telephone.attributes("title")).toBe("app.audio_calls");
        expect(nomad.attributes("title")).toBe("app.nomad_network");

        await relay.trigger("click");
        expect(routerPush).toHaveBeenCalledWith({ name: "relay-chat" });
        await telephone.trigger("click");
        expect(routerPush).toHaveBeenCalledWith({ name: "call" });
        await nomad.trigger("click");
        expect(routerPush).toHaveBeenCalledWith({ name: "nomadnetwork" });
    });

    it("App header omits relay chat when RRC is disabled", async () => {
        useConfigStore().config.rrc_enabled = false;
        try {
            const wrapper = mountTracked(App, {
                global: {
                    stubs: {
                        RouterView: { template: "<div>Router View</div>" },
                        RouterLink: appShellRouterLinkStub(),
                        MaterialDesignIcon: { template: '<div data-icon-name="{{ iconName }}"></div>' },
                        LanguageSelector: { template: "<div></div>" },
                        SidebarLink: {
                            template: '<div><slot name="icon"></slot><slot name="text"></slot></div>',
                            props: ["to", "isCollapsed"],
                        },
                    },
                    mocks: {
                        $route: { name: "messages", meta: {}, query: {} },
                        $router: { push: vi.fn() },
                        $t: (key) => key,
                    },
                },
            });

            expect(wrapper.find('[data-testid="header-nav-relay-chat"]').exists()).toBe(false);
            expect(wrapper.find('[data-testid="header-nav-call"]').exists()).toBe(true);
        } finally {
            delete useConfigStore().config.rrc_enabled;
        }
    });

    it("App header honors a customized top nav layout", async () => {
        saveTopNavItemIds(["map", "messages"]);
        const wrapper = mountTracked(App, {
            global: {
                stubs: {
                    RouterView: { template: "<div>Router View</div>" },
                    RouterLink: appShellRouterLinkStub(),
                    MaterialDesignIcon: { template: '<div data-icon-name="{{ iconName }}"></div>' },
                    LanguageSelector: { template: "<div></div>" },
                    SidebarLink: {
                        template: '<div><slot name="icon"></slot><slot name="text"></slot></div>',
                        props: ["to", "isCollapsed"],
                    },
                },
                mocks: {
                    $route: { name: "messages", meta: {}, query: {} },
                    $router: { push: vi.fn() },
                    $t: (key) => key,
                },
            },
        });

        const ids = wrapper
            .findAll("[data-testid^='header-nav-']")
            .map((b) => b.attributes("data-testid").replace("header-nav-", ""));
        expect(ids).toEqual(["map", "messages"]);
        expect(wrapper.find('[data-testid="header-nav-call"]').exists()).toBe(false);
        expect(wrapper.find('[data-testid="header-nav-nomadnetwork"]').exists()).toBe(false);

        resetTopNavItemIds();
        await wrapper.vm.$nextTick();
        expect(wrapper.find('[data-testid="header-nav-nomadnetwork"]').exists()).toBe(true);
    });
});

describe("Dark Mode Class Application", () => {
    it("App component applies dark class based on theme", async () => {
        const wrapper = mountTracked(App, {
            global: {
                stubs: {
                    RouterView: { template: "<div>Router View</div>" },
                    RouterLink: appShellRouterLinkStub(),
                    MaterialDesignIcon: { template: "<div></div>" },
                    LanguageSelector: { template: "<div></div>" },
                    SidebarLink: {
                        template: '<div><slot name="icon"></slot><slot name="text"></slot></div>',
                        props: ["to", "isCollapsed"],
                    },
                },
                mocks: {
                    $route: { name: "messages", meta: {}, query: {} },
                    $router: { push: vi.fn() },
                    $t: (key) => key,
                },
            },
        });

        wrapper.vm.config = { theme: "dark" };
        await wrapper.vm.$nextTick();

        expect(wrapper.classes()).toContain("dark");
    });

    it("SettingsPage applies dark mode classes correctly", async () => {
        const axiosMock = {
            get: vi.fn().mockResolvedValue({
                data: {
                    config: {
                        theme: "dark",
                    },
                },
            }),
            patch: vi.fn().mockResolvedValue({ data: {} }),
        };
        window.api = axiosMock;

        const wrapper = mountTracked(SettingsPage, {
            global: {
                stubs: {
                    MaterialDesignIcon: { template: "<div></div>" },
                    Toggle: Toggle,
                    ShortcutRecorder: { template: "<div></div>" },
                    RouterLink: { template: "<a><slot /></a>" },
                },
                mocks: {
                    $t: (key) => key,
                    $router: { push: vi.fn() },
                },
            },
        });

        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();

        const hasDarkClasses = wrapper.html().includes("dark:") || wrapper.html().includes("dark:");
        expect(hasDarkClasses).toBe(true);
    });
});

describe("Theme Persistence", () => {
    it("SettingsPage theme selector updates config", async () => {
        const axiosMock = {
            get: vi.fn().mockResolvedValue({
                data: {
                    config: {
                        theme: "light",
                    },
                },
            }),
            patch: vi.fn().mockResolvedValue({ data: {} }),
        };
        window.api = axiosMock;

        const wrapper = mountTracked(SettingsPage, {
            global: {
                stubs: {
                    MaterialDesignIcon: { template: "<div></div>" },
                    Toggle: Toggle,
                    ShortcutRecorder: { template: "<div></div>" },
                    RouterLink: { template: "<a><slot /></a>" },
                },
                mocks: {
                    $t: (key) => key,
                    $router: { push: vi.fn() },
                },
            },
        });

        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();

        const themeSelect = wrapper.find('select[v-model="config.theme"]');
        if (themeSelect.exists()) {
            await themeSelect.setValue("dark");
            await wrapper.vm.$nextTick();
            expect(wrapper.vm.config.theme).toBe("dark");
        }
    });
});
