// Idle battery budget for MeshChatX with battery saver off.
// Counts scheduled wakeups and localhost HTTP calls over one hour.
// Radio protocol timers are not included.

import { pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HOUR_MS = 60 * 60 * 1000;

function perHour(intervalMs) {
    const ms = Number(intervalMs);
    if (!Number.isFinite(ms) || ms <= 0) {
        return 0;
    }
    return Math.floor(HOUR_MS / ms);
}

// Frozen from the tree before the idle-power pass.
// Shell: App.vue startShellPollIntervals
// Interfaces: InterfacesPage.vue startInterfacePollIntervals
// About: AboutPage.vue restartAboutPollIntervals
// Messages: MessagesPage.vue startConversationsPollInterval
// Nomad: NomadNetworkPage.vue startFavouritesPollInterval
// Map: MapPage.vue reloadInterval 30000
// Visualiser: NetworkVisualiser.vue startFpsMeter plus WebGL frame loop
// Desktop: desktop/shell/desktop-bridge.js heartbeat 5000
const BASELINE = {
    label: "before",
    shell: {
        liveVisible: { telephoneMs: 15000, unreadMs: 30000, appInfoMs: 15000, heapMs: 30000 },
        liveHidden: { telephoneMs: 15000, unreadMs: 30000, appInfoMs: 15000, heapMs: 30000 },
        offlineVisible: { telephoneMs: 1000, unreadMs: 5000, appInfoMs: 15000, heapMs: 30000 },
        offlineHidden: { telephoneMs: 1000, unreadMs: 5000, appInfoMs: 15000, heapMs: 30000 },
        callHidden: { telephoneMs: 15000, unreadMs: 30000, appInfoMs: 15000, heapMs: 30000 },
    },
    interfaces: {
        liveVisible: { statsMs: 15000, discoveryMs: 30000 },
        liveHidden: { statsMs: 15000, discoveryMs: 30000 },
        offlineVisible: { statsMs: 1000, discoveryMs: 5000 },
        offlineHidden: { statsMs: 1000, discoveryMs: 5000 },
    },
    about: {
        visible: { infoMs: 5000, infoHttp: 2, healthMs: 30000, healthHttp: 1 },
        hidden: { infoMs: 5000, infoHttp: 2, healthMs: 30000, healthHttp: 1 },
    },
    messages: {
        liveVisible: { pollMs: 60000, httpPerTick: 3 },
        liveHidden: { pollMs: 60000, httpPerTick: 0 },
        offlineVisible: { pollMs: 15000, httpPerTick: 3 },
        offlineHidden: { pollMs: 15000, httpPerTick: 0 },
    },
    nomad: {
        liveVisible: { pollMs: 30000 },
        liveHidden: { pollMs: 30000 },
        offlineVisible: { pollMs: 5000 },
        offlineHidden: { pollMs: 5000 },
    },
    map: {
        visible: { pollMs: 30000 },
        hidden: { pollMs: 30000 },
    },
    visualiser: {
        staticVisible: { engineRafHz: 60, fpsRafHz: 60, fpsTimerHz: 0, reloadMs: 30000 },
        staticHidden: { engineRafHz: 60, fpsRafHz: 60, fpsTimerHz: 0, reloadMs: 30000 },
    },
    desktopHeartbeatMs: 5000,
};

function shellRow(spec) {
    const telephoneTicks = perHour(spec.telephoneMs);
    const unreadTicks = perHour(spec.unreadMs);
    const appInfoTicks = perHour(spec.appInfoMs);
    const heapTicks = perHour(spec.heapMs);
    const http = telephoneTicks * 2 + unreadTicks + appInfoTicks;
    const wakes = telephoneTicks + unreadTicks + appInfoTicks + heapTicks;
    return { http, wakes, telephoneTicks, unreadTicks, appInfoTicks, heapTicks };
}

function weightedPair(spec, rows) {
    let http = 0;
    let wakes = 0;
    const counts = {};
    for (const row of rows) {
        const n = perHour(spec[row.ms]);
        counts[row.name] = n;
        http += n * row.http;
        if (n > 0) {
            wakes += n;
        }
    }
    return { http, wakes, ...counts };
}

function messagesRow(spec) {
    const ticks = perHour(spec.pollMs);
    return {
        http: ticks * spec.httpPerTick,
        wakes: ticks,
    };
}

function visualiserRow(spec) {
    const engineFrames = spec.engineRafHz * 3600;
    const fpsFrames = spec.fpsRafHz * 3600;
    const fpsTimerWakes = (spec.fpsTimerHz || 0) * 3600;
    const reloads = perHour(spec.reloadMs);
    return {
        frames: engineFrames + fpsFrames,
        engineFrames,
        fpsFrames,
        fpsTimerWakes,
        reloadHttpCycles: reloads,
    };
}

export function evaluateBudget(plan) {
    return {
        label: plan.label,
        shell: {
            liveVisible: shellRow(plan.shell.liveVisible),
            liveHidden: shellRow(plan.shell.liveHidden),
            offlineVisible: shellRow(plan.shell.offlineVisible),
            offlineHidden: shellRow(plan.shell.offlineHidden),
            callHidden: shellRow(plan.shell.callHidden),
        },
        interfaces: {
            liveVisible: weightedPair(plan.interfaces.liveVisible, [
                { ms: "statsMs", name: "statsTicks", http: 1 },
                { ms: "discoveryMs", name: "discoveryTicks", http: 1 },
            ]),
            liveHidden: weightedPair(plan.interfaces.liveHidden, [
                { ms: "statsMs", name: "statsTicks", http: 1 },
                { ms: "discoveryMs", name: "discoveryTicks", http: 1 },
            ]),
            offlineVisible: weightedPair(plan.interfaces.offlineVisible, [
                { ms: "statsMs", name: "statsTicks", http: 1 },
                { ms: "discoveryMs", name: "discoveryTicks", http: 1 },
            ]),
            offlineHidden: weightedPair(plan.interfaces.offlineHidden, [
                { ms: "statsMs", name: "statsTicks", http: 1 },
                { ms: "discoveryMs", name: "discoveryTicks", http: 1 },
            ]),
        },
        about: {
            visible: weightedPair(plan.about.visible, [
                { ms: "infoMs", name: "infoTicks", http: plan.about.visible.infoHttp },
                { ms: "healthMs", name: "healthTicks", http: plan.about.visible.healthHttp },
            ]),
            hidden: weightedPair(plan.about.hidden, [
                { ms: "infoMs", name: "infoTicks", http: plan.about.hidden.infoHttp },
                { ms: "healthMs", name: "healthTicks", http: plan.about.hidden.healthHttp },
            ]),
        },
        messages: {
            liveVisible: messagesRow(plan.messages.liveVisible),
            liveHidden: messagesRow(plan.messages.liveHidden),
            offlineVisible: messagesRow(plan.messages.offlineVisible),
            offlineHidden: messagesRow(plan.messages.offlineHidden),
        },
        nomad: {
            liveVisible: weightedPair(plan.nomad.liveVisible, [{ ms: "pollMs", name: "ticks", http: 1 }]),
            liveHidden: weightedPair(plan.nomad.liveHidden, [{ ms: "pollMs", name: "ticks", http: 1 }]),
            offlineVisible: weightedPair(plan.nomad.offlineVisible, [{ ms: "pollMs", name: "ticks", http: 1 }]),
            offlineHidden: weightedPair(plan.nomad.offlineHidden, [{ ms: "pollMs", name: "ticks", http: 1 }]),
        },
        map: {
            visible: weightedPair(plan.map.visible, [{ ms: "pollMs", name: "ticks", http: 1 }]),
            hidden: weightedPair(plan.map.hidden, [{ ms: "pollMs", name: "ticks", http: 1 }]),
        },
        visualiser: {
            staticVisible: visualiserRow(plan.visualiser.staticVisible),
            staticHidden: visualiserRow(plan.visualiser.staticHidden),
        },
        desktopHeartbeatPerHour: perHour(plan.desktopHeartbeatMs),
    };
}

function delta(before, after) {
    if (typeof before === "number" && typeof after === "number") {
        return { before, after, saved: before - after };
    }
    if (before && after && typeof before === "object") {
        const out = {};
        for (const key of Object.keys(before)) {
            out[key] = delta(before[key], after[key]);
        }
        return out;
    }
    return { before, after };
}

async function loadCurrentPlan() {
    const here = dirname(fileURLToPath(import.meta.url));
    const modUrl = pathToFileURL(join(here, "../../meshchatx/src/frontend/js/idlePower.js")).href;
    try {
        const mod = await import(modUrl);
        if (typeof mod.idlePowerBudgetPlan !== "function") {
            return null;
        }
        return mod.idlePowerBudgetPlan();
    } catch {
        return null;
    }
}

const before = evaluateBudget(BASELINE);
const currentPlan = await loadCurrentPlan();
const after = currentPlan ? evaluateBudget(currentPlan) : null;

const report = {
    assumptions: [
        "Battery saver is off",
        "Shell HTTP is telephone status, propagation status, app info, and one unread query",
        "Relay hub unread is not counted",
        "Messages HTTP is conversations, folders, and announces",
        "Nomad HTTP is one favourites fetch per tick",
        "Map HTTP is one telemetry fetch per tick",
        "Visualiser frames assume a static graph with live layout asleep or off",
        "Hidden means document.visibilityState is hidden and no other page is forcing work",
        "Call hidden keeps a telephone poll only while a call is active",
    ],
    before,
    after,
    delta: after ? delta(before, after) : null,
};

process.stdout.write(JSON.stringify(report, null, 2) + "\n");
