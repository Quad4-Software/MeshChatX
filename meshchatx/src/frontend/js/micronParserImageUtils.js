// SPDX-License-Identifier: 0BSD

export const ALLOWED_URI_REGEXP =
    /^(?:(?:(?:f|ht)tps?|mailto|tel|callto|cid|xmpp|nomadnetwork|lxmf):|[^a-z]|[a-z+.-]+(?:[^a-z+.-:]|$))/i;

const MICRON_IMAGE_FORMATTED_SIZE = new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 1,
});

const MICRON_IMAGE_MAX_WIDTH = 8192;
const MICRON_IMAGE_MAX_HEIGHT = 8192;
const MICRON_IMAGE_MAX_SIZE_HINT = 100 * 1024 * 1024; // 100 MiB
const MICRON_IMAGE_MAX_ALT_LEN = 240;
const MICRON_IMAGE_MAX_KEY_LEN = 64;
const MICRON_IMAGE_MAX_PROFILE_LEN = 32;
const MICRON_IMAGE_KEY_REGEXP = /^[a-zA-Z0-9_.-]*$/;
const MICRON_IMAGE_PROFILE_REGEXP = /^[a-zA-Z0-9_-]*$/;

function clampMicronImageNumber(value, max) {
    const n = Number(value);
    if (Number.isNaN(n)) {
        return null;
    }
    if (!Number.isFinite(n) || n <= 0) {
        return null;
    }
    return Math.min(Math.floor(n), max);
}

// Upstream NomadNet ImageWidget sizing: a bare number is a character cell
// count (columns for w, rows for h), "NN%" is a percent of the available
// layout (page width for w, page height for h), and "n" means the image's
// native resolution.
function clampMicronImageDimension(value, max, unit, pctUnit) {
    if (typeof value === "string" && value.trim().toLowerCase() === "n") {
        return "auto";
    }
    if (typeof value === "string" && /^\d{1,3}%$/.test(value.trim())) {
        const pct = parseInt(value.trim(), 10);
        return pct > 0 && pct <= 100 ? `${pct}${pctUnit}` : null;
    }
    const n = clampMicronImageNumber(value, max);
    return n == null ? null : `${n}${unit}`;
}

function sanitizeMicronImageString(value, maxLen, pattern = null) {
    if (typeof value !== "string") {
        return "";
    }
    const trimmed = value.trim();
    const limited = [...trimmed].slice(0, maxLen).join("");
    if (pattern && !pattern.test(limited)) {
        return "";
    }
    return limited;
}

export function truncateMicronImageAlt(value) {
    if (typeof value !== "string") {
        return "";
    }
    return [...value.trim()].slice(0, MICRON_IMAGE_MAX_ALT_LEN).join("");
}

export function parseMicronImageOptions(fields) {
    const options = {
        img: false,
        w: null,
        h: null,
        size: null,
        key: "",
        align: "left",
        profile: "",
    };
    if (!Array.isArray(fields)) {
        return options;
    }
    for (const raw of fields) {
        if (!raw || typeof raw !== "string") {
            continue;
        }
        const parts = raw.split(";");
        for (const part of parts) {
            const idx = part.indexOf("=");
            if (idx <= 0) {
                continue;
            }
            const k = part.slice(0, idx).trim().toLowerCase();
            const v = part.slice(idx + 1).trim();
            if (k === "img") {
                options.img = ["1", "true", "yes"].includes(v.toLowerCase());
            } else if (k === "w") {
                options.w = clampMicronImageDimension(v, MICRON_IMAGE_MAX_WIDTH, "ch", "%");
            } else if (k === "h") {
                options.h = clampMicronImageDimension(v, MICRON_IMAGE_MAX_HEIGHT, "lh", "vh");
            } else if (k === "s") {
                options.size = clampMicronImageNumber(v, MICRON_IMAGE_MAX_SIZE_HINT);
            } else if (k === "k") {
                options.key = sanitizeMicronImageString(v, MICRON_IMAGE_MAX_KEY_LEN, MICRON_IMAGE_KEY_REGEXP);
            } else if (k === "a") {
                const av = v.toLowerCase();
                if (["left", "l"].includes(av)) {
                    options.align = "left";
                } else if (["center", "c"].includes(av)) {
                    options.align = "center";
                } else if (["right", "r"].includes(av)) {
                    options.align = "right";
                }
            } else if (k === "profile") {
                options.profile = sanitizeMicronImageString(
                    v,
                    MICRON_IMAGE_MAX_PROFILE_LEN,
                    MICRON_IMAGE_PROFILE_REGEXP
                );
            }
        }
    }
    return options;
}

export function formatMicronImageSize(bytes) {
    if (bytes == null || bytes < 0) {
        return "";
    }
    if (bytes < 1024) {
        return String(bytes) + " B";
    }
    if (bytes < 1024 * 1024) {
        return MICRON_IMAGE_FORMATTED_SIZE.format(bytes / 1024) + " kB";
    }
    return MICRON_IMAGE_FORMATTED_SIZE.format(bytes / (1024 * 1024)) + " MB";
}

export function escapeHtmlForFallback(text) {
    if (text == null) return "";
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}
