import { mount } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createMemoryHistory, createRouter } from "vue-router";
import PingPage from "@/components/ping/PingPage.vue";
import DialogUtils from "@/js/DialogUtils";
import GlobalEmitter from "@/js/GlobalEmitter";
import { EMITTER_EVENTS } from "@/js/constants";

vi.mock("@/js/DialogUtils", () => ({
    default: {
        alert: vi.fn(),
    },
}));

const pingResponse = {
    data: {
        ping_result: {
            rtt: 0.1234,
            hops_there: 1,
            hops_back: 1,
            rssi: -50,
            snr: 5,
            quality: 100,
            receiving_interface: "UDP",
        },
    },
};

describe("PingPage.vue", () => {
    let axiosMock;

    beforeEach(() => {
        axiosMock = {
            get: vi.fn(),
            post: vi.fn(),
            isCancel: vi.fn(() => false),
        };
        window.api = axiosMock;
    });

    afterEach(() => {
        delete window.api;
        vi.clearAllMocks();
    });

    const mountPingPage = async (query = {}) => {
        const router = createRouter({
            history: createMemoryHistory(),
            routes: [{ path: "/", component: PingPage }],
        });
        await router.push({ path: "/", query });
        await router.isReady();
        const wrapper = mount(PingPage, {
            global: {
                plugins: [router],
                mocks: {
                    $t: (key, params) => key + (params ? JSON.stringify(params) : ""),
                },
                stubs: {
                    MaterialDesignIcon: {
                        template: '<div class="mdi-stub" :data-icon-name="iconName"></div>',
                        props: ["iconName"],
                    },
                },
            },
        });
        return wrapper;
    };

    const fillHash = async (wrapper, hash = "a".repeat(32)) => {
        await wrapper.find("input[type='text']").setValue(hash);
    };

    it("renders the ping page", async () => {
        const wrapper = await mountPingPage();
        expect(wrapper.text()).toContain("ping.title");
    });

    it("shows alert for invalid hash when starting", async () => {
        const wrapper = await mountPingPage();
        await wrapper.find("button").trigger("click");
        expect(DialogUtils.alert).toHaveBeenCalledWith("ping.invalid_hash");
    });

    it("pings and displays results", async () => {
        axiosMock.post.mockResolvedValue(pingResponse);
        const wrapper = await mountPingPage();
        await fillHash(wrapper);

        const startButton = wrapper.findAll("button").find((b) => b.text().includes("ping.start_ping"));
        await startButton.trigger("click");
        await vi.waitFor(() => expect(wrapper.text()).toContain("duration=123.400ms"));
        await wrapper.vm.stop();

        expect(wrapper.text()).toContain("rssi=-50dBm");
        expect(wrapper.text()).toContain("seq #1");
        expect(axiosMock.post).toHaveBeenCalledWith(
            `/api/v1/ping/${"a".repeat(32)}/lxmf.delivery`,
            {},
            expect.objectContaining({
                params: { timeout: 10 },
            })
        );
    });

    it("does not keep a stopped ping loop running after a restart", async () => {
        axiosMock.post.mockResolvedValue({
            data: {
                ping_result: {
                    rtt: 0.1,
                    hops_there: 1,
                    hops_back: 1,
                    receiving_interface: "UDP",
                },
            },
        });

        const wrapper = await mountPingPage();
        await fillHash(wrapper);

        wrapper.vm.start();
        await vi.waitFor(() => expect(axiosMock.post).toHaveBeenCalledTimes(1));
        await wrapper.vm.stop();
        wrapper.vm.start();
        await vi.waitFor(() => expect(axiosMock.post.mock.calls.length).toBeGreaterThanOrEqual(2));
        await wrapper.vm.stop();

        const callsAfterStop = axiosMock.post.mock.calls.length;
        await new Promise((resolve) => setTimeout(resolve, 1120));
        expect(axiosMock.post.mock.calls.length).toBe(callsAfterStop);
    });

    it("calls drop path API", async () => {
        axiosMock.post.mockResolvedValue({ data: { message: "Path dropped" } });
        const wrapper = await mountPingPage();
        await fillHash(wrapper);

        const dropButton = wrapper.findAll("button").find((b) => b.text().includes("ping.drop_path"));
        await dropButton.trigger("click");

        expect(axiosMock.post).toHaveBeenCalledWith(`/api/v1/destination/${"a".repeat(32)}/drop-path`);
        expect(DialogUtils.alert).toHaveBeenCalledWith("Path dropped");
    });

    it("uses the hash query and autostarts when requested", async () => {
        axiosMock.post.mockResolvedValue(pingResponse);
        const wrapper = await mountPingPage({ hash: "b".repeat(32), autostart: "1" });
        await vi.waitFor(() => expect(axiosMock.post).toHaveBeenCalled());
        await wrapper.vm.stop();
        expect(wrapper.find("input[type='text']").element.value).toBe("b".repeat(32));
    });

    it("stops pinging and clears results after an identity switch", async () => {
        axiosMock.post.mockResolvedValue(pingResponse);
        const wrapper = await mountPingPage({ hash: "b".repeat(32), autostart: "1" });
        await vi.waitFor(() => expect(wrapper.vm.pingResults.length).toBeGreaterThan(0));
        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "id-b" });
        expect(wrapper.vm.isRunning).toBe(false);
        expect(wrapper.vm.destinationHash).toBeNull();
        expect(wrapper.vm.pingResults).toEqual([]);
        expect(wrapper.vm.lastPingSummary).toBeNull();
    });
});
