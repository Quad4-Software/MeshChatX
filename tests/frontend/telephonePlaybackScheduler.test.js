// SPDX-License-Identifier: 0BSD

import { describe, expect, it } from "vitest";
import { opusFrameSamples, schedulePlaybackTime } from "../../meshchatx/src/frontend/js/telephonePlaybackScheduler.js";

describe("telephonePlaybackScheduler", () => {
    it("starts the first frame with jitter lead", () => {
        const result = schedulePlaybackTime(0, 10, 0.02);
        expect(result.startAt).toBeCloseTo(10.06);
        expect(result.nextTime).toBeCloseTo(10.08);
        expect(result.dropped).toBe(false);
    });

    it("schedules consecutive frames back to back", () => {
        const first = schedulePlaybackTime(0, 10, 0.02);
        const second = schedulePlaybackTime(first.nextTime, 10.02, 0.02);
        expect(second.startAt).toBeCloseTo(10.08);
        expect(second.nextTime).toBeCloseTo(10.1);
    });

    it("resets after an underrun", () => {
        const result = schedulePlaybackTime(10.01, 10.2, 0.02);
        expect(result.startAt).toBeCloseTo(10.26);
    });

    it("drops frames when latency has crept too far", () => {
        const result = schedulePlaybackTime(11, 10, 0.02);
        expect(result.dropped).toBe(true);
        expect(result.startAt).toBeNull();
    });

    it("quantizes frame sizes to valid opus frames", () => {
        expect(opusFrameSamples(10, 48000)).toBe(960);
        expect(opusFrameSamples(20, 48000)).toBe(960);
        expect(opusFrameSamples(40, 48000)).toBe(1920);
        expect(opusFrameSamples(90, 48000)).toBe(2880);
    });
});
