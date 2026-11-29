// SPDX-License-Identifier: 0BSD

import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createI18n } from "vue-i18n";
import LanAccessSettingsCard from "../../meshchatx/src/frontend/components/settings/LanAccessSettingsCard.vue";

function makeI18n() {
    return createI18n({
        legacy: false,
        locale: "en",
        missing: (locale, key) => key,
        messages: { en: {} },
    });
}

function statusPayload(overrides = {}) {
    return {
        enabled: false,
        bind: "all",
        port: 8000,
        https: true,
        auth_ok: true,
        restart_required: false,
        active: false,
        active_listeners: ["127.0.0.1"],
        blocked_reason: null,
        candidates: [{ address: "192.168.1.20", interface: "wlan0", kind: "wifi" }],
        urls: [],
        cert_fingerprint_sha256: "aa:bb",
        private_range_default_active: false,
        user_allowlist_configured: false,
        ...overrides,
    };
}

function mountCard(apiImpl) {
    window.api = apiImpl;
    return mount(LanAccessSettingsCard, {
        global: {
            plugins: [makeI18n()],
        },
    });
}

describe("LanAccessSettingsCard", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it("fetches status on mount and reflects enabled state", async () => {
        const get = vi.fn().mockResolvedValue({ data: statusPayload({ enabled: true }) });
        const wrapper = mountCard({ get, put: vi.fn() });
        await flushPromises();
        expect(get).toHaveBeenCalledWith("/api/v1/lan-access/status");
        expect(wrapper.find('[data-testid="lan-access-toggle"]').element.checked).toBe(true);
    });

    it("shows prerequisite banner and disables toggle without a password", async () => {
        const get = vi.fn().mockResolvedValue({ data: statusPayload({ auth_ok: false }) });
        const wrapper = mountCard({ get, put: vi.fn() });
        await flushPromises();
        expect(wrapper.find('[data-testid="lan-access-auth-banner"]').exists()).toBe(true);
        expect(wrapper.find('[data-testid="lan-access-toggle"]').element.disabled).toBe(true);
    });

    it("hides banner and enables toggle when auth is ready", async () => {
        const get = vi.fn().mockResolvedValue({ data: statusPayload({ auth_ok: true }) });
        const wrapper = mountCard({ get, put: vi.fn() });
        await flushPromises();
        expect(wrapper.find('[data-testid="lan-access-auth-banner"]').exists()).toBe(false);
        expect(wrapper.find('[data-testid="lan-access-toggle"]').element.disabled).toBe(false);
    });

    it("saves enabled state through the API when toggled", async () => {
        const get = vi.fn().mockResolvedValue({ data: statusPayload() });
        const put = vi.fn().mockResolvedValue({
            data: statusPayload({ enabled: true, restart_required: true }),
        });
        const wrapper = mountCard({ get, put });
        await flushPromises();
        const toggle = wrapper.find('[data-testid="lan-access-toggle"]');
        await toggle.setValue(true);
        await flushPromises();
        expect(put).toHaveBeenCalledWith("/api/v1/lan-access", { enabled: true, bind: "all" });
        expect(wrapper.find('[data-testid="lan-access-restart-notice"]').exists()).toBe(true);
    });

    it("shows urls and fingerprint when enabled", async () => {
        const get = vi.fn().mockResolvedValue({
            data: statusPayload({
                enabled: true,
                urls: ["https://192.168.1.20:8000"],
            }),
        });
        const wrapper = mountCard({ get, put: vi.fn() });
        await flushPromises();
        expect(wrapper.find('[data-testid="lan-access-urls"]').text()).toContain("https://192.168.1.20:8000");
        expect(wrapper.find('[data-testid="lan-access-fingerprint"]').text()).toContain("aa:bb");
    });

    it("surfaces API errors and reverts the toggle", async () => {
        const get = vi.fn().mockResolvedValue({ data: statusPayload() });
        const put = vi.fn().mockRejectedValue({
            response: {
                data: {
                    error: "LAN access requires authentication with a password. Set a password and enable auth first.",
                },
            },
        });
        const wrapper = mountCard({ get, put });
        await flushPromises();
        await wrapper.find('[data-testid="lan-access-toggle"]').setValue(true);
        await flushPromises();
        expect(wrapper.find('[data-testid="lan-access-error"]').text()).toContain("password");
        expect(wrapper.find('[data-testid="lan-access-toggle"]').element.checked).toBe(false);
    });

    it("offers device addresses in the bind selector", async () => {
        const get = vi.fn().mockResolvedValue({ data: statusPayload({ enabled: true }) });
        const wrapper = mountCard({ get, put: vi.fn() });
        await flushPromises();
        const select = wrapper.find('[data-testid="lan-access-bind"]');
        expect(select.exists()).toBe(true);
        expect(select.text()).toContain("192.168.1.20");
    });
});
