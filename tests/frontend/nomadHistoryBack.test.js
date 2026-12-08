import { describe, it, expect, vi, afterEach } from "vitest";
import {
    HISTORY_REWIND_FALLBACK_MS,
    afterHistoryRewind,
    captureHistoryPosition,
    isNomadHistoryBack,
    shouldConsumeNomadBack,
} from "@/js/nomadnet/nomadHistoryBack.js";

describe("nomadHistoryBack", () => {
    afterEach(() => {
        window.history.replaceState(null, "");
        vi.useRealTimers();
    });

    it("treats a lower history position as back and an equal position as a link click", () => {
        window.history.replaceState({ position: 3, current: "/tools" }, "");
        expect(isNomadHistoryBack(4)).toBe(true);
        expect(shouldConsumeNomadBack(4, true)).toBe(true);
        expect(shouldConsumeNomadBack(4, false)).toBe(false);

        window.history.replaceState({ position: 4, current: "/nomadnetwork" }, "");
        expect(isNomadHistoryBack(4)).toBe(false);
        expect(shouldConsumeNomadBack(4, true)).toBe(false);
    });

    it("does not treat a forward pop as back", () => {
        window.history.replaceState({ position: 6, current: "/messages" }, "");
        expect(isNomadHistoryBack(4)).toBe(false);
    });

    it("falls back to the history path when position was not recorded", () => {
        window.history.replaceState({ current: "/tools" }, "");
        expect(isNomadHistoryBack(null)).toBe(true);
        window.history.replaceState({ current: "/nomadnetwork/abc" }, "");
        expect(isNomadHistoryBack(null)).toBe(false);
    });

    it("keeps the saved position when a back is already in the history state", () => {
        window.history.replaceState({ position: 2 }, "");
        expect(captureHistoryPosition(5)).toBe(5);
        window.history.replaceState({ position: 6 }, "");
        expect(captureHistoryPosition(5)).toBe(6);
    });

    it("runs the in-page action on the rewind pop and only once", () => {
        const action = vi.fn();
        afterHistoryRewind(action);
        expect(action).not.toHaveBeenCalled();
        window.dispatchEvent(new PopStateEvent("popstate"));
        window.dispatchEvent(new PopStateEvent("popstate"));
        expect(action).toHaveBeenCalledTimes(1);
    });

    it("runs the in-page action if the rewind pop never arrives", () => {
        vi.useFakeTimers();
        const action = vi.fn();
        afterHistoryRewind(action);
        vi.advanceTimersByTime(HISTORY_REWIND_FALLBACK_MS);
        expect(action).toHaveBeenCalledTimes(1);
    });
});
