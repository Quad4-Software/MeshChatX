// SPDX-License-Identifier: 0BSD

import { describe, expect, it } from "vitest";
import {
    INTERFACE_DISCOVERY_LIVE_FLOOR_MS,
    INTERFACE_DISCOVERY_OFFLINE_MS,
    INTERFACE_STATS_LIVE_FLOOR_MS,
    INTERFACE_STATS_OFFLINE_MS,
    HEAP_SAMPLE_MS,
    SHELL_APP_INFO_MS,
    SHELL_TELEPHONE_LIVE_MS,
    SHELL_TELEPHONE_OFFLINE_MS,
    SHELL_UNREAD_LIVE_MS,
    SHELL_UNREAD_OFFLINE_MS,
    idlePowerBudgetPlan,
    interfacePollPlan,
    nomadFavouritesPollMs,
    shellPollPlan,
} from "@/js/idlePower.js";

describe("idlePower", () => {
    describe("shellPollPlan", () => {
        it("pauses all shell polls when hidden without a call", () => {
            expect(shellPollPlan({ liveReady: true, documentHidden: true, callActive: false })).toEqual({
                telephoneMs: null,
                unreadMs: null,
                appInfoMs: null,
                heapMs: null,
            });
            expect(shellPollPlan({ liveReady: false, documentHidden: true, callActive: false })).toEqual({
                telephoneMs: null,
                unreadMs: null,
                appInfoMs: null,
                heapMs: null,
            });
        });

        it("keeps the normal telephone poll when hidden with an active call", () => {
            expect(shellPollPlan({ liveReady: true, documentHidden: true, callActive: true })).toEqual({
                telephoneMs: SHELL_TELEPHONE_LIVE_MS,
                unreadMs: null,
                appInfoMs: null,
                heapMs: null,
            });
            expect(shellPollPlan({ liveReady: false, documentHidden: true, callActive: true })).toEqual({
                telephoneMs: SHELL_TELEPHONE_OFFLINE_MS,
                unreadMs: null,
                appInfoMs: null,
                heapMs: null,
            });
        });

        it("does not poll faster while a call is on screen", () => {
            expect(shellPollPlan({ liveReady: true, documentHidden: false, callActive: true })).toEqual(
                shellPollPlan({ liveReady: true, documentHidden: false, callActive: false })
            );
            expect(shellPollPlan({ liveReady: false, documentHidden: false, callActive: true })).toEqual(
                shellPollPlan({ liveReady: false, documentHidden: false, callActive: false })
            );
        });

        it("uses live intervals when visible without a call and live transport is ready", () => {
            expect(shellPollPlan({ liveReady: true, documentHidden: false, callActive: false })).toEqual({
                telephoneMs: SHELL_TELEPHONE_LIVE_MS,
                unreadMs: SHELL_UNREAD_LIVE_MS,
                appInfoMs: SHELL_APP_INFO_MS,
                heapMs: HEAP_SAMPLE_MS,
            });
        });

        it("uses offline intervals when visible without a call and live transport is not ready", () => {
            expect(shellPollPlan({ liveReady: false, documentHidden: false, callActive: false })).toEqual({
                telephoneMs: SHELL_TELEPHONE_OFFLINE_MS,
                unreadMs: SHELL_UNREAD_OFFLINE_MS,
                appInfoMs: SHELL_APP_INFO_MS,
                heapMs: HEAP_SAMPLE_MS,
            });
        });
    });

    describe("interfacePollPlan", () => {
        it("returns null intervals when the document is hidden", () => {
            expect(
                interfacePollPlan({
                    liveReady: false,
                    documentHidden: true,
                    saverStatsMs: 1000,
                    saverDiscoveryMs: 2000,
                })
            ).toEqual({ statsMs: null, discoveryMs: null });
        });

        it("uses offline defaults when saver milliseconds are not provided", () => {
            expect(
                interfacePollPlan({
                    liveReady: false,
                    documentHidden: false,
                    saverStatsMs: null,
                    saverDiscoveryMs: null,
                })
            ).toEqual({
                statsMs: INTERFACE_STATS_OFFLINE_MS,
                discoveryMs: INTERFACE_DISCOVERY_OFFLINE_MS,
            });
        });

        it("uses saver milliseconds when provided", () => {
            expect(
                interfacePollPlan({
                    liveReady: false,
                    documentHidden: false,
                    saverStatsMs: 8000,
                    saverDiscoveryMs: 12000,
                })
            ).toEqual({ statsMs: 8000, discoveryMs: 12000 });
        });

        it("applies live floors when live transport is ready", () => {
            expect(
                interfacePollPlan({
                    liveReady: true,
                    documentHidden: false,
                    saverStatsMs: 1000,
                    saverDiscoveryMs: 5000,
                })
            ).toEqual({
                statsMs: INTERFACE_STATS_LIVE_FLOOR_MS,
                discoveryMs: INTERFACE_DISCOVERY_LIVE_FLOOR_MS,
            });
        });
    });

    describe("nomadFavouritesPollMs", () => {
        it("returns live and offline favourites intervals", () => {
            expect(nomadFavouritesPollMs(true)).toBe(30000);
            expect(nomadFavouritesPollMs(false)).toBe(15000);
        });
    });

    describe("idlePowerBudgetPlan", () => {
        it("matches the idle budget", () => {
            expect(idlePowerBudgetPlan()).toEqual({
                label: "after",
                shell: {
                    liveVisible: { telephoneMs: 30000, unreadMs: 60000, appInfoMs: 30000, heapMs: 30000 },
                    liveHidden: { telephoneMs: 0, unreadMs: 0, appInfoMs: 0, heapMs: 0 },
                    offlineVisible: { telephoneMs: 3000, unreadMs: 15000, appInfoMs: 30000, heapMs: 30000 },
                    offlineHidden: { telephoneMs: 0, unreadMs: 0, appInfoMs: 0, heapMs: 0 },
                    callHidden: { telephoneMs: 30000, unreadMs: 0, appInfoMs: 0, heapMs: 0 },
                },
                interfaces: {
                    liveVisible: { statsMs: 15000, discoveryMs: 30000 },
                    liveHidden: { statsMs: 0, discoveryMs: 0 },
                    offlineVisible: { statsMs: 5000, discoveryMs: 15000 },
                    offlineHidden: { statsMs: 0, discoveryMs: 0 },
                },
                about: {
                    visible: { infoMs: 15000, infoHttp: 2, healthMs: 60000, healthHttp: 1 },
                    hidden: { infoMs: 0, infoHttp: 2, healthMs: 0, healthHttp: 1 },
                },
                messages: {
                    liveVisible: { pollMs: 60000, httpPerTick: 3 },
                    liveHidden: { pollMs: 0, httpPerTick: 0 },
                    offlineVisible: { pollMs: 15000, httpPerTick: 3 },
                    offlineHidden: { pollMs: 0, httpPerTick: 0 },
                },
                nomad: {
                    liveVisible: { pollMs: 30000 },
                    liveHidden: { pollMs: 0 },
                    offlineVisible: { pollMs: 15000 },
                    offlineHidden: { pollMs: 0 },
                },
                map: {
                    visible: { pollMs: 30000 },
                    hidden: { pollMs: 0 },
                },
                visualiser: {
                    staticVisible: { engineRafHz: 0, fpsRafHz: 0, fpsTimerHz: 1, reloadMs: 30000 },
                    staticHidden: { engineRafHz: 0, fpsRafHz: 0, fpsTimerHz: 0, reloadMs: 0 },
                },
                desktopHeartbeatMs: 15000,
            });
        });
    });
});
