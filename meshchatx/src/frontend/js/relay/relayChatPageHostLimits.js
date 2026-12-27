// SPDX-License-Identifier: 0BSD

import {
    ANNOUNCE_INTERVAL_MAX_MINUTES,
    ANNOUNCE_INTERVAL_MIN_MINUTES,
    DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
} from "../constants";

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

function formatUptime(seconds) {
    if (seconds == null || seconds < 0) {
        return "-";
    }
    let s = Math.floor(seconds);
    if (s < 60) {
        return `${s}s`;
    }
    if (s < 3600) {
        return `${Math.floor(s / 60)}m`;
    }
    if (s < 86400) {
        return `${Math.floor(s / 3600)}h`;
    }
    if (s < 30 * 86400) {
        return `${Math.floor(s / 86400)}d`;
    }
    const yearSec = 365 * 86400;
    const monthSec = 30 * 86400;
    const years = Math.floor(s / yearSec);
    s -= years * yearSec;
    const months = Math.floor(s / monthSec);
    s -= months * monthSec;
    const days = Math.floor(s / 86400);
    const parts = [];
    if (years) {
        parts.push(`${years}y`);
    }
    if (months) {
        parts.push(`${months}mo`);
    }
    if (days) {
        parts.push(`${days}d`);
    }
    return parts.length ? parts.join(" ") : "0d";
}

export {
    DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
    ANNOUNCE_INTERVAL_MIN_MINUTES,
    ANNOUNCE_INTERVAL_MAX_MINUTES,
    HOST_RATE_LIMIT_MIN,
    HOST_RATE_LIMIT_MAX,
    HOST_RATE_LIMIT_DEFAULT,
    resolveAnnounceIntervalSeconds,
    clampAnnounceIntervalMinutes,
    secondsToAnnounceMinutes,
    clampHostRateLimit,
    formatUptime,
};
