// SPDX-License-Identifier: 0BSD

import { getMdiIconPath } from "../../js/mdiIconNames.js";
import { useConfigStore } from "../../js/stores/configStore";

const HOP_MAX_FILTER_STORAGE_KEY = "meshchatx.visualiser.maxHops";

function readStoredHopMaxFilter() {
    if (typeof localStorage === "undefined") return 4;
    try {
        const raw = localStorage.getItem(HOP_MAX_FILTER_STORAGE_KEY);
        if (raw === null || raw === "") return 4;
        const v = JSON.parse(raw);
        if (v === null) return null;
        if (typeof v === "number" && Number.isFinite(v)) {
            return Math.max(0, Math.min(128, Math.round(v)));
        }
    } catch {
        return 4;
    }
    return 4;
}

function writeStoredHopMaxFilter(v) {
    if (typeof localStorage === "undefined") return;
    try {
        localStorage.setItem(HOP_MAX_FILTER_STORAGE_KEY, JSON.stringify(v));
    } catch {
        return;
    }
}

/*
 * Yields control back to the browser so it can paint, dispatch input events,
 * and run other tasks. Prefers the prioritized task scheduler when available
 * (Chromium 94+) and falls back to a zero-delay timer everywhere
 * else. setTimeout(0) is intentionally used over Promise.resolve() because
 * microtasks do not give the renderer a chance to repaint.
 */
function yieldToMain() {
    if (typeof window !== "undefined" && window.scheduler) {
        if (typeof window.scheduler.yield === "function") {
            return window.scheduler.yield();
        }
        if (typeof window.scheduler.postTask === "function") {
            return new Promise((resolve) => {
                window.scheduler.postTask(resolve, { priority: "user-blocking" });
            });
        }
    }
    return new Promise((resolve) => setTimeout(resolve, 0));
}

/*
 * Pick a visualisation chunk size that scales down on weak hardware. ARM SBCs
 * commonly report 4 logical cores. Phones/SoCs frequently report 2. Desktop
 * uses large chunks (fewer DataSet updates / yields) so wall-clock build time
 * stays competitive with upstream's single-pass update.
 */
function pickAdaptiveChunkSize() {
    const cores = (typeof navigator !== "undefined" && navigator.hardwareConcurrency) || 4;
    if (cores <= 2) return 60;
    if (cores <= 4) return 120;
    if (cores <= 6) return 250;
    return 500;
}

function pickStablePosition(id, posById, initialFn) {
    const prev = posById[id];
    if (prev && Number.isFinite(prev.x) && Number.isFinite(prev.y)) {
        return { x: prev.x, y: prev.y };
    }
    const v = initialFn();
    posById[id] = { x: v.x, y: v.y };
    return v;
}

function getMdiIconSvg(iconName, foregroundColor) {
    const iconPath = getMdiIconPath(iconName);

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="${foregroundColor}" d="${iconPath}"/></svg>`;
}

function resolveVisualiserIsDark() {
    const theme = useConfigStore().config?.theme;
    if (theme === "light") {
        return false;
    }
    if (theme === "dark") {
        return true;
    }
    if (typeof document !== "undefined") {
        return document.documentElement.classList.contains("dark");
    }
    return false;
}

export {
    readStoredHopMaxFilter,
    writeStoredHopMaxFilter,
    yieldToMain,
    pickAdaptiveChunkSize,
    pickStablePosition,
    getMdiIconSvg,
    resolveVisualiserIsDark,
};
