import { mount } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { defineComponent } from "vue";

import { useNomadNodesList } from "@/js/nomadnet/useNomadNodesList.js";

function deferred() {
    let resolve;
    let reject;
    const promise = new Promise((res, rej) => {
        resolve = res;
        reject = rej;
    });
    return { promise, resolve, reject };
}

function mountHarness() {
    let exposed;
    const Harness = defineComponent({
        setup() {
            exposed = useNomadNodesList();
            return () => null;
        },
    });
    const wrapper = mount(Harness);
    return { wrapper, exposed };
}

describe("useNomadNodesList retry timers", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        window.api = { get: vi.fn() };
    });

    afterEach(() => {
        vi.clearAllTimers();
        vi.useRealTimers();
        delete window.api;
    });

    it("does not schedule a retry when the request rejects after unmount", async () => {
        const pending = deferred();
        window.api.get.mockReturnValue(pending.promise);
        const { wrapper, exposed } = mountHarness();

        const fetching = exposed.getNomadnetworkNodeAnnounces();
        await vi.advanceTimersByTimeAsync(0);
        expect(window.api.get).toHaveBeenCalledTimes(1);

        wrapper.unmount();
        pending.reject(new Error("network down"));
        await fetching.catch(() => {});

        await vi.advanceTimersByTimeAsync(60000);
        expect(window.api.get).toHaveBeenCalledTimes(1);
    });

    it("does not fire a retry scheduled before unmount", async () => {
        window.api.get.mockRejectedValue(new Error("network down"));
        const { wrapper, exposed } = mountHarness();

        await exposed.getNomadnetworkNodeAnnounces().catch(() => {});
        expect(window.api.get).toHaveBeenCalledTimes(1);

        wrapper.unmount();
        await vi.advanceTimersByTimeAsync(60000);
        expect(window.api.get).toHaveBeenCalledTimes(1);
    });

    it("retries while mounted and stops at the retry cap", async () => {
        window.api.get.mockRejectedValue(new Error("network down"));
        const { wrapper, exposed } = mountHarness();

        await exposed.getNomadnetworkNodeAnnounces().catch(() => {});
        expect(window.api.get).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(120000);
        const callsWhileMounted = window.api.get.mock.calls.length;
        expect(callsWhileMounted).toBeGreaterThan(1);
        expect(callsWhileMounted).toBeLessThanOrEqual(9);
        wrapper.unmount();
    });
});
