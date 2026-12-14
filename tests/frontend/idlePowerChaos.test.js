// SPDX-License-Identifier: 0BSD

import { afterEach, describe, expect, it } from "vitest";
import {
    INTERFACE_DISCOVERY_OFFLINE_MS,
    INTERFACE_STATS_OFFLINE_MS,
    SHELL_TELEPHONE_OFFLINE_MS,
    beginLatest,
    documentIsHidden,
    interfacePollPlan,
    isLatest,
    noteVisibilityEdge,
    runSingleFlight,
    shellPollPlan,
    takeVisibleResume,
} from "@/js/idlePower.js";

describe("idle power chaos", () => {
    afterEach(() => {
        document.documentElement.hidden = false;
    });

    it("treats junk shell flags as idle and visible", () => {
        expect(
            shellPollPlan({
                liveReady: "yes",
                documentHidden: "hidden",
                callActive: "false",
            })
        ).toEqual(shellPollPlan({ liveReady: false, documentHidden: false, callActive: false }));
        expect(shellPollPlan(null).telephoneMs).toBe(SHELL_TELEPHONE_OFFLINE_MS);
        expect(shellPollPlan().unreadMs).toBeGreaterThan(0);
    });

    it("rejects saver intervals that would spin or overflow the timer", () => {
        const bad = [0, -1, -1000, 999, NaN, Infinity, -Infinity, 1e16, Number.MAX_VALUE, "5000", {}, [], true];
        for (const value of bad) {
            const plan = interfacePollPlan({
                liveReady: false,
                documentHidden: false,
                saverStatsMs: value,
                saverDiscoveryMs: value,
            });
            expect(plan).toEqual({
                statsMs: INTERFACE_STATS_OFFLINE_MS,
                discoveryMs: INTERFACE_DISCOVERY_OFFLINE_MS,
            });
        }
        expect(
            interfacePollPlan({
                liveReady: false,
                documentHidden: "hidden",
                saverStatsMs: 0,
                saverDiscoveryMs: 0,
            }).statsMs
        ).toBe(INTERFACE_STATS_OFFLINE_MS);
    });

    it("ignores a repeated visibility state", () => {
        const slot = { hidden: false };
        expect(noteVisibilityEdge(slot, false).changed).toBe(false);
        expect(noteVisibilityEdge(slot, false).changed).toBe(false);
        expect(noteVisibilityEdge(slot, true)).toEqual({
            changed: true,
            becameVisible: false,
            becameHidden: true,
        });
        expect(noteVisibilityEdge(slot, true).changed).toBe(false);
        expect(noteVisibilityEdge(slot, false).becameVisible).toBe(true);
        expect(noteVisibilityEdge(null, true).changed).toBe(false);
    });

    it("allows one visible resume per window", () => {
        const previous = Object.getOwnPropertyDescriptor(document, "visibilityState");
        Object.defineProperty(document, "visibilityState", {
            configurable: true,
            get: () => "visible",
        });
        const slot = { last: null };
        expect(takeVisibleResume(slot, 10_000, 400)).toBe(true);
        expect(takeVisibleResume(slot, 10_000, 400)).toBe(false);
        expect(takeVisibleResume(slot, 10_200, 400)).toBe(false);
        expect(takeVisibleResume(slot, 10_399, 400)).toBe(false);
        expect(takeVisibleResume(slot, 10_400, 400)).toBe(true);
        expect(takeVisibleResume(slot, Number.NaN, 400)).toBe(false);
        expect(takeVisibleResume(null, 10_400, 400)).toBe(false);
        if (previous) {
            Object.defineProperty(document, "visibilityState", previous);
        }
    });

    it("does not resume while the document is hidden", () => {
        const previous = Object.getOwnPropertyDescriptor(document, "visibilityState");
        Object.defineProperty(document, "visibilityState", {
            configurable: true,
            get: () => "hidden",
        });
        expect(documentIsHidden()).toBe(true);
        expect(takeVisibleResume({ last: null }, 1, 400)).toBe(false);
        if (previous) {
            Object.defineProperty(document, "visibilityState", previous);
        }
    });

    it("treats a throwing visibility getter as visible", () => {
        const previous = Object.getOwnPropertyDescriptor(document, "visibilityState");
        Object.defineProperty(document, "visibilityState", {
            configurable: true,
            get() {
                throw new Error("visibility blocked");
            },
        });
        expect(documentIsHidden()).toBe(false);
        if (previous) {
            Object.defineProperty(document, "visibilityState", previous);
        }
    });

    it("drops a stale telephone generation after a newer request", () => {
        const slot = { seq: 0 };
        const first = beginLatest(slot);
        const second = beginLatest(slot);
        expect(isLatest(slot, first)).toBe(false);
        expect(isLatest(slot, second)).toBe(true);
        expect(isLatest(null, second)).toBe(false);
    });

    it("collapses a poll storm into one in-flight run plus one trailer", async () => {
        const slot = {};
        let active = 0;
        let maxActive = 0;
        let runs = 0;
        let release;
        const gate = new Promise((resolve) => {
            release = resolve;
        });
        const flights = [];
        for (let i = 0; i < 3; i++) {
            flights.push(
                runSingleFlight(slot, async () => {
                    active += 1;
                    maxActive = Math.max(maxActive, active);
                    runs += 1;
                    await gate;
                    active -= 1;
                })
            );
        }
        expect(runs).toBe(1);
        expect(maxActive).toBe(1);
        release();
        await Promise.all(flights);
        expect(runs).toBe(2);
        expect(maxActive).toBe(1);
        expect(slot.busy).toBe(false);
    });
});
