// SPDX-License-Identifier: 0BSD

export const SHELL_TELEPHONE_LIVE_MS = 30000;
export const SHELL_TELEPHONE_OFFLINE_MS = 3000;
export const SHELL_UNREAD_LIVE_MS = 60000;
export const SHELL_UNREAD_OFFLINE_MS = 15000;
export const SHELL_APP_INFO_MS = 30000;
export const HEAP_SAMPLE_MS = 30000;
export const INTERFACE_STATS_OFFLINE_MS = 5000;
export const INTERFACE_STATS_LIVE_FLOOR_MS = 15000;
export const INTERFACE_DISCOVERY_OFFLINE_MS = 15000;
export const INTERFACE_DISCOVERY_LIVE_FLOOR_MS = 30000;
export const ABOUT_INFO_MS = 15000;
export const ABOUT_HEALTH_MS = 60000;
export const NOMAD_FAVOURITES_LIVE_MS = 30000;
export const NOMAD_FAVOURITES_OFFLINE_MS = 15000;
export const MAP_TELEMETRY_MS = 30000;
export const DESKTOP_HEARTBEAT_MS = 15000;
export const VISIBLE_RESUME_MIN_MS = 400;
export const MIN_SAVER_POLL_MS = 1000;
export const MAX_POLL_MS = 10 * 60 * 1000;

/**
 * @param {{ liveReady: boolean, documentHidden: boolean, callActive: boolean }} opts
 * @returns {{ telephoneMs: number|null, unreadMs: number|null, appInfoMs: number|null, heapMs: number|null }}
 */
export function shellPollPlan(opts) {
    const { liveReady, documentHidden, callActive } = opts && typeof opts === "object" ? opts : {};
    const live = liveReady === true;
    const hidden = documentHidden === true;
    const call = callActive === true;
    const telephoneMs = live ? SHELL_TELEPHONE_LIVE_MS : SHELL_TELEPHONE_OFFLINE_MS;
    if (hidden) {
        if (call) {
            return {
                telephoneMs,
                unreadMs: null,
                appInfoMs: null,
                heapMs: null,
            };
        }
        return {
            telephoneMs: null,
            unreadMs: null,
            appInfoMs: null,
            heapMs: null,
        };
    }
    return {
        telephoneMs,
        unreadMs: live ? SHELL_UNREAD_LIVE_MS : SHELL_UNREAD_OFFLINE_MS,
        appInfoMs: SHELL_APP_INFO_MS,
        heapMs: HEAP_SAMPLE_MS,
    };
}

function usableSaverPollMs(value) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
        return null;
    }
    const rounded = Math.round(value);
    if (rounded < MIN_SAVER_POLL_MS || rounded > MAX_POLL_MS) {
        return null;
    }
    return rounded;
}

/**
 * @param {{
 *   liveReady: boolean,
 *   documentHidden: boolean,
 *   saverStatsMs: number|null|undefined,
 *   saverDiscoveryMs: number|null|undefined,
 * }} opts
 * @returns {{ statsMs: number|null, discoveryMs: number|null }}
 */
export function interfacePollPlan(opts) {
    const { liveReady, documentHidden, saverStatsMs, saverDiscoveryMs } = opts && typeof opts === "object" ? opts : {};
    if (documentHidden === true) {
        return { statsMs: null, discoveryMs: null };
    }
    let statsMs = usableSaverPollMs(saverStatsMs) ?? INTERFACE_STATS_OFFLINE_MS;
    let discoveryMs = usableSaverPollMs(saverDiscoveryMs) ?? INTERFACE_DISCOVERY_OFFLINE_MS;
    if (liveReady === true) {
        statsMs = Math.max(statsMs, INTERFACE_STATS_LIVE_FLOOR_MS);
        discoveryMs = Math.max(discoveryMs, INTERFACE_DISCOVERY_LIVE_FLOOR_MS);
    }
    return { statsMs, discoveryMs };
}

/**
 * @param {boolean} liveReady
 * @returns {number}
 */
export function nomadFavouritesPollMs(liveReady) {
    return liveReady ? NOMAD_FAVOURITES_LIVE_MS : NOMAD_FAVOURITES_OFFLINE_MS;
}

export function documentIsHidden() {
    try {
        return typeof document !== "undefined" && document.visibilityState === "hidden";
    } catch {
        return false;
    }
}

/**
 * @param {{ hidden?: boolean }} slot
 * @param {boolean} hidden
 * @returns {{ changed: boolean, becameVisible: boolean, becameHidden: boolean }}
 */
export function noteVisibilityEdge(slot, hidden) {
    const next = hidden === true;
    const prev = slot?.hidden === true;
    if (!slot || typeof slot !== "object") {
        return { changed: false, becameVisible: false, becameHidden: false };
    }
    if (prev === next) {
        return { changed: false, becameVisible: false, becameHidden: false };
    }
    slot.hidden = next;
    return { changed: true, becameVisible: !next, becameHidden: next };
}

/**
 * @param {{ last?: number|null }} slot
 * @param {number} [now]
 * @param {number} [waitMs]
 * @returns {boolean}
 */
export function takeVisibleResume(slot, now = Date.now(), waitMs = VISIBLE_RESUME_MIN_MS) {
    if (!slot || typeof slot !== "object") {
        return false;
    }
    const t = Number(now);
    const wait = Number(waitMs);
    if (!Number.isFinite(t) || !Number.isFinite(wait) || wait < 0) {
        return false;
    }
    if (documentIsHidden()) {
        return false;
    }
    const last = Number(slot.last);
    if (Number.isFinite(last) && t - last < wait) {
        return false;
    }
    slot.last = t;
    return true;
}

/**
 * @param {{ seq?: number }} slot
 * @returns {number}
 */
export function beginLatest(slot) {
    const next = (Number(slot.seq) || 0) + 1;
    slot.seq = next;
    return next;
}

/**
 * @param {{ seq?: number }} slot
 * @param {number} seq
 * @returns {boolean}
 */
export function isLatest(slot, seq) {
    return slot?.seq === seq;
}

/**
 * @param {{ busy?: boolean, again?: boolean }} slot
 * @param {() => Promise<void>|void} fn
 * @returns {Promise<void>}
 */
export async function runSingleFlight(slot, fn) {
    if (!slot || typeof fn !== "function") {
        return;
    }
    if (slot.busy) {
        slot.again = true;
        return;
    }
    slot.busy = true;
    try {
        do {
            slot.again = false;
            await fn();
        } while (slot.again);
    } finally {
        slot.busy = false;
        slot.again = false;
    }
}

export function idlePowerBudgetPlan() {
    return {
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
        desktopHeartbeatMs: DESKTOP_HEARTBEAT_MS,
    };
}
