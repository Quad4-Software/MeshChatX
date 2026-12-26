import { flushPromises, mount } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import DebugLogsPage from "@/components/debug/DebugLogsPage.vue";
import GlobalEmitter from "@/js/GlobalEmitter";
import { EMITTER_EVENTS } from "@/js/constants";

// Mock axios
window.api = {
    get: vi.fn(),
};

describe("DebugLogsPage.vue", () => {
    const mountedWrappers = [];

    beforeEach(() => {
        vi.clearAllMocks();
        Object.assign(navigator, {
            clipboard: {
                writeText: vi.fn().mockResolvedValue(undefined),
            },
        });
    });

    afterEach(() => {
        while (mountedWrappers.length) {
            mountedWrappers.pop()?.unmount();
        }
    });

    const mountPage = () => {
        const wrapper = mount(DebugLogsPage, {
            global: {
                stubs: ["MaterialDesignIcon"],
                mocks: { $t: (key) => key },
            },
        });
        mountedWrappers.push(wrapper);
        return wrapper;
    };

    it("fetches and displays logs", async () => {
        const mockLogs = [
            { timestamp: Date.now() / 1000, level: "INFO", module: "test", message: "Hello", is_anomaly: 0 },
            {
                timestamp: (Date.now() - 1000) / 1000,
                level: "ERROR",
                module: "test",
                message: "Boom",
                is_anomaly: 1,
                anomaly_type: "repeat",
            },
        ];

        window.api.get.mockResolvedValue({
            data: {
                logs: mockLogs,
                total: 2,
                limit: 100,
                offset: 0,
            },
        });

        const wrapper = mountPage();

        await flushPromises();
        await wrapper.vm.$nextTick();

        const container = wrapper.find(".flex-1.overflow-auto.font-mono");
        const logRows = container.findAll(".border-b");
        expect(logRows.length).toBe(2);
        expect(wrapper.text()).toContain("Hello");
        expect(wrapper.text()).toContain("Boom");
        expect(wrapper.text().toLowerCase()).toContain("repeat"); // Anomaly badge
    });

    it("handles search input", async () => {
        window.api.get.mockResolvedValue({
            data: { logs: [], total: 0, limit: 100, offset: 0 },
        });

        const wrapper = mountPage();

        vi.useFakeTimers();
        try {
            const searchInput = wrapper.find("input[placeholder='debug.search_logs_placeholder']");
            await searchInput.setValue("error");
            await vi.advanceTimersByTimeAsync(499);
            expect(
                window.api.get.mock.calls.some((call) => call[1]?.params?.search === "error"),
                "search request must not fire before the debounce delay"
            ).toBe(false);
            await vi.advanceTimersByTimeAsync(1);
        } finally {
            vi.useRealTimers();
        }

        expect(window.api.get).toHaveBeenCalledWith(
            expect.stringContaining("/api/v1/debug/logs"),
            expect.objectContaining({
                params: expect.objectContaining({ search: "error" }),
            })
        );
    });

    it("handles pagination", async () => {
        window.api.get.mockResolvedValue({
            data: {
                logs: [],
                total: 250,
                limit: 100,
                offset: 0,
            },
        });

        const wrapper = mountPage();

        await flushPromises();

        const nextButton = wrapper.findAll("button").find((b) => b.text().includes("Next"));
        await nextButton.trigger("click");

        expect(window.api.get).toHaveBeenCalledWith(
            expect.stringContaining("/api/v1/debug/logs"),
            expect.objectContaining({
                params: expect.objectContaining({ offset: 100 }),
            })
        );
    });

    it("loads access attempts when switching to Access attempts tab", async () => {
        window.api.get.mockImplementation((url) => {
            if (url.includes("access-attempts")) {
                return Promise.resolve({
                    data: {
                        attempts: [
                            {
                                id: 1,
                                created_at: Date.now() / 1000,
                                identity_hash: "ab",
                                client_ip: "10.0.0.1",
                                user_agent: "TestUA/1",
                                path: "/api/v1/auth/login",
                                method: "POST",
                                outcome: "failed_password",
                                detail: "",
                            },
                        ],
                        total: 1,
                        limit: 100,
                        offset: 0,
                    },
                });
            }
            return Promise.resolve({
                data: { logs: [], total: 0, limit: 100, offset: 0 },
            });
        });

        const wrapper = mountPage();

        await flushPromises();
        await wrapper.vm.$nextTick();

        const accessTab = wrapper.findAll("button").find((b) => b.text().includes("debug.tab_access_attempts"));
        expect(accessTab?.text()).toContain("debug.tab_access_attempts");
        await accessTab.trigger("click");
        await flushPromises();
        await wrapper.vm.$nextTick();

        expect(window.api.get).toHaveBeenCalledWith(
            expect.stringContaining("/api/v1/debug/access-attempts"),
            expect.any(Object)
        );
        expect(wrapper.text()).toContain("failed_password");
        expect(wrapper.text()).toContain("10.0.0.1");
    });

    it("copies a single log line when tapping an entry", async () => {
        const mockLogs = [
            { timestamp: Date.now() / 1000, level: "ERROR", module: "web_protocol", message: "Boom", is_anomaly: 0 },
        ];

        window.api.get.mockResolvedValue({
            data: {
                logs: mockLogs,
                total: 1,
                limit: 100,
                offset: 0,
            },
        });

        const wrapper = mountPage();

        await flushPromises();
        await wrapper.vm.$nextTick();

        const row = wrapper.findAll(".border-b").find((r) => r.text().includes("Boom"));
        expect(row?.text()).toContain("web_protocol");
        await row.trigger("click");

        expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1);
        expect(navigator.clipboard.writeText.mock.calls[0][0]).toContain("[ERROR]");
        expect(navigator.clipboard.writeText.mock.calls[0][0]).toContain("Boom");
    });

    it("reloads logs after an identity switch", async () => {
        window.api.get.mockResolvedValue({
            data: {
                logs: [
                    {
                        timestamp: Date.now() / 1000,
                        level: "INFO",
                        module: "test",
                        message: "Identity A",
                        is_anomaly: 0,
                    },
                ],
                total: 1,
                limit: 100,
                offset: 0,
            },
        });
        const wrapper = mountPage();
        await flushPromises();
        expect(wrapper.text()).toContain("Identity A");

        window.api.get.mockResolvedValue({
            data: {
                logs: [
                    {
                        timestamp: Date.now() / 1000,
                        level: "INFO",
                        module: "test",
                        message: "Identity B",
                        is_anomaly: 0,
                    },
                ],
                total: 1,
                limit: 100,
                offset: 0,
            },
        });
        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "id-b" });
        await flushPromises();
        expect(wrapper.text()).toContain("Identity B");
        expect(wrapper.text()).not.toContain("Identity A");
    });
});
