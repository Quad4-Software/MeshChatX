// SPDX-License-Identifier: 0BSD

import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { createI18n } from "vue-i18n";
import SettingsAuthSection from "../../meshchatx/src/frontend/components/settings/SettingsAuthSection.vue";
import { useSettingsDataHandlers } from "../../meshchatx/src/frontend/components/settings/useSettingsDataHandlers.js";

function makeI18n() {
    return createI18n({
        legacy: false,
        locale: "en",
        missing: (locale, key) => key,
        messages: {
            en: {
                app: {
                    auth_env_managed:
                        "Authentication is enforced by --auth or MESHCHAT_AUTH. Remove the startup flag or environment variable to disable it.",
                },
            },
        },
    });
}

function mountSection(config) {
    return mount(SettingsAuthSection, {
        props: {
            showSection: () => true,
            config,
            onAuthEnabledChange: vi.fn(),
            onOidcEnabledChange: vi.fn(),
            onOidcConfigChange: vi.fn(),
            onOidcSecretChange: vi.fn(),
            clearOidcSecret: vi.fn(),
            copyOidcRedirectUri: vi.fn(),
        },
        global: {
            plugins: [makeI18n()],
        },
    });
}

describe("SettingsAuthSection auth_env_managed", () => {
    it("disables the auth toggle and shows the explanation when env managed", async () => {
        const wrapper = mountSection({
            auth_enabled: true,
            auth_env_managed: true,
        });
        await flushPromises();
        const toggle = wrapper.find("#auth-enabled input, #auth-enabled");
        expect(toggle.exists()).toBe(true);
        const el = wrapper.find("#auth-enabled").element;
        const input = el.tagName === "INPUT" ? el : el.querySelector("input");
        expect(input.disabled).toBe(true);
        expect(wrapper.text()).toContain("Authentication is enforced by --auth or MESHCHAT_AUTH");
    });

    it("keeps the toggle enabled without env managed auth", async () => {
        const wrapper = mountSection({
            auth_enabled: true,
            auth_env_managed: false,
        });
        await flushPromises();
        const el = wrapper.find("#auth-enabled").element;
        const input = el.tagName === "INPUT" ? el : el.querySelector("input");
        expect(input.disabled).toBe(false);
        expect(wrapper.text()).not.toContain("Authentication is enforced by --auth or MESHCHAT_AUTH");
    });
});

describe("useSettingsDataHandlers onAuthEnabledChange", () => {
    function makeHandlers({ authEnabled, serverReturns }) {
        const config = {
            auth_enabled: authEnabled,
            auth_env_managed: false,
        };
        const serverSecurity = { auth_enabled: authEnabled };
        const updateConfig = vi.fn(async () => {
            // updateConfig refreshes config from the server response.
            config.auth_enabled = serverReturns;
        });
        const router = { push: vi.fn() };
        const handlers = useSettingsDataHandlers({
            config,
            serverSecurity,
            updateConfig,
            resolveRouter: () => router,
            t: (k) => k,
        });
        return { config, serverSecurity, updateConfig, router, handlers };
    }

    it("syncs serverSecurity from the server-returned value, not the click", async () => {
        // The user clicks the toggle off, but the server keeps auth
        // enforced (env managed). serverSecurity must follow the server.
        const { config, serverSecurity, handlers } = makeHandlers({
            authEnabled: true,
            serverReturns: true,
        });
        await handlers.onAuthEnabledChange(false);
        expect(config.auth_enabled).toBe(true);
        expect(serverSecurity.auth_enabled).toBe(true);
    });

    it("syncs serverSecurity false when the server really disables auth", async () => {
        const { serverSecurity, handlers } = makeHandlers({
            authEnabled: true,
            serverReturns: false,
        });
        await handlers.onAuthEnabledChange(false);
        expect(serverSecurity.auth_enabled).toBe(false);
    });

    it("returns early when env managed and disabling", async () => {
        const { config, serverSecurity, updateConfig, handlers } = makeHandlers({
            authEnabled: true,
            serverReturns: true,
        });
        config.auth_env_managed = true;
        await handlers.onAuthEnabledChange(false);
        expect(updateConfig).not.toHaveBeenCalled();
        expect(serverSecurity.auth_enabled).toBe(true);
    });

    it("only redirects to auth setup when auth is effectively on", async () => {
        const { router, handlers } = makeHandlers({
            authEnabled: false,
            serverReturns: false,
        });
        await handlers.onAuthEnabledChange(true);
        expect(router.push).not.toHaveBeenCalled();
    });
});
