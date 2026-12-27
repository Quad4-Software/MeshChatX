// SPDX-License-Identifier: 0BSD

import {
    ANNOUNCE_INTERVAL_MAX_MINUTES,
    ANNOUNCE_INTERVAL_MIN_MINUTES,
    DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
} from "../../js/constants";
import { RELAY_HOST_MODAL_OVERLAY, RELAY_HOST_MODAL_PANEL_COMPACT } from "../../js/relayHostModalClasses.js";

let translationServiceModulePromise = null;
function loadTranslationService() {
    if (!translationServiceModulePromise) {
        translationServiceModulePromise = import("../../js/TranslationService.js").catch((err) => {
            translationServiceModulePromise = null;
            throw err;
        });
    }
    return translationServiceModulePromise;
}

const BTN_PRIMARY =
    "inline-flex items-center justify-center gap-1.5 rounded-lg bg-sem-action-primary px-3 py-2 text-sm font-semibold text-sem-action-primary-text transition hover:bg-sem-action-primary-hover disabled:opacity-50 disabled:cursor-not-allowed";
const BTN_SECONDARY =
    "inline-flex items-center justify-center gap-1.5 rounded-lg border border-sem-border bg-sem-surface-muted px-3 py-2 text-sm font-medium text-sem-fg transition hover:bg-sem-surface-raised disabled:opacity-50 disabled:cursor-not-allowed";
const BTN_ICON =
    "inline-flex items-center justify-center rounded-lg border border-sem-border bg-sem-canvas p-2 text-sem-fg transition hover:bg-sem-surface/60 dark:hover:bg-sem-surface/30 disabled:opacity-50 disabled:cursor-not-allowed";
const BTN_ICON_SM =
    "inline-flex items-center justify-center rounded-lg border border-sem-border bg-sem-canvas p-1.5 text-sem-fg transition hover:bg-sem-surface/60 dark:hover:bg-sem-surface/30";
const BTN_DANGER =
    "inline-flex items-center justify-center rounded-lg border border-sem-border bg-sem-canvas p-2 text-sem-fg transition hover:border-sem-danger hover:text-sem-danger hover:bg-sem-danger/10 disabled:opacity-50 disabled:cursor-not-allowed";
const BTN_DANGER_SM =
    "inline-flex items-center justify-center rounded-lg border border-sem-border bg-sem-canvas p-1.5 text-sem-fg transition hover:border-sem-danger hover:text-sem-danger hover:bg-sem-danger/10";

const NAME_COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#8b5cf6", "#ec4899"];
// Below md these render icon-only so the tab bar never scrolls
// horizontally on phones.
const ICON_ONLY_TAB_IDS = new Set(["bots", "search"]);
// Matches the conversations jump-to-bottom threshold: within this many pixels
// of the newest message the view still auto-follows live arrivals.
const RELAY_NEAR_BOTTOM_PX = 80;

function resolveAnnounceIntervalSeconds(seconds, defaultSeconds = DEFAULT_ANNOUNCE_INTERVAL_SECONDS) {
    if (seconds == null) {
        return defaultSeconds;
    }
    const n = Number(seconds);
    if (!Number.isFinite(n)) {
        return defaultSeconds;
    }
    return n;
}

function clampAnnounceIntervalMinutes(value) {
    const n = Number.parseInt(String(value ?? ""), 10);
    if (!Number.isFinite(n)) {
        return Math.round(DEFAULT_ANNOUNCE_INTERVAL_SECONDS / 60);
    }
    if (n === 0) {
        return 0;
    }
    return Math.max(ANNOUNCE_INTERVAL_MIN_MINUTES, Math.min(ANNOUNCE_INTERVAL_MAX_MINUTES, n));
}

function secondsToAnnounceMinutes(seconds) {
    const s = Number(seconds);
    if (Number.isFinite(s) && s === 0) {
        return 0;
    }
    if (!Number.isFinite(s) || s < 0) {
        return Math.round(DEFAULT_ANNOUNCE_INTERVAL_SECONDS / 60);
    }
    return clampAnnounceIntervalMinutes(Math.round(s / 60));
}

const HOST_RATE_LIMIT_MIN = 1;
const HOST_RATE_LIMIT_MAX = 10000;
const HOST_RATE_LIMIT_DEFAULT = 240;

function clampHostRateLimit(value) {
    const n = Number.parseInt(String(value ?? ""), 10);
    if (!Number.isFinite(n)) {
        return HOST_RATE_LIMIT_DEFAULT;
    }
    return Math.max(HOST_RATE_LIMIT_MIN, Math.min(HOST_RATE_LIMIT_MAX, n));
}

export {
    loadTranslationService,
    BTN_PRIMARY,
    BTN_SECONDARY,
    BTN_ICON,
    BTN_ICON_SM,
    BTN_DANGER,
    BTN_DANGER_SM,
    NAME_COLORS,
    ICON_ONLY_TAB_IDS,
    RELAY_NEAR_BOTTOM_PX,
    resolveAnnounceIntervalSeconds,
    clampAnnounceIntervalMinutes,
    secondsToAnnounceMinutes,
    HOST_RATE_LIMIT_MIN,
    HOST_RATE_LIMIT_MAX,
    HOST_RATE_LIMIT_DEFAULT,
    clampHostRateLimit,
    RELAY_HOST_MODAL_OVERLAY,
    RELAY_HOST_MODAL_PANEL_COMPACT,
    translationServiceModulePromise,
};
