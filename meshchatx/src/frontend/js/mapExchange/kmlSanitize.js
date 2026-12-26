// SPDX-License-Identifier: 0BSD

import { flattenHtmlDescription } from "./descriptionFlatten.js";

const ALLOWED_DATA_PREFIXES = [
    "data:image/png;base64,",
    "data:image/jpeg;base64,",
    "data:image/jpg;base64,",
    "data:image/gif;base64,",
    "data:image/webp;base64,",
];

const ALLOWED_KMZ_EXT = /\.(kml|png|jpe?g|gif|webp)$/i;

export class KmlSanitizeError extends Error {
    constructor(code, message) {
        super(message || code);
        this.name = "KmlSanitizeError";
        this.code = code;
    }
}

// Strip leading/trailing chars <= U+0020 (C0 controls + space) — the WHATWG
// URL edge rule. Done via char codes to avoid a control-char regex.
function stripEdgeC0(s) {
    let a = 0;
    let b = s.length;
    while (a < b && s.charCodeAt(a) <= 0x20) {
        a++;
    }
    while (b > a && s.charCodeAt(b - 1) <= 0x20) {
        b--;
    }
    return s.slice(a, b);
}

export function isRemoteHref(href) {
    // Browsers treat backslashes as path separators in special schemes, so
    // "\\evil.com\x" and "/\evil.com/x" resolve to https://evil.com/x —
    // normalize before classification or they slip past the checks below.
    // WHATWG URL parsing removes tab/LF/CR anywhere in the input and strips
    // leading/trailing C0 controls + space — "htt\tps://evil" and
    // "\x00https://evil" both resolve remotely. Normalize the same way.
    const h = stripEdgeC0(
        String(href || "")
            .replace(/[\t\n\r]/g, "")
            .replace(/\\/g, "/")
    ).trim();
    if (!h) {
        return false;
    }
    const lower = h.toLowerCase();
    if (lower.startsWith("//")) {
        return true;
    }
    return /^(https?:|file:|ftp:|javascript:|vbscript:)/i.test(h);
}

export function isAllowedDataImageHref(href) {
    const h = String(href || "")
        .trim()
        .toLowerCase();
    if (!h.startsWith("data:")) {
        return false;
    }
    return ALLOWED_DATA_PREFIXES.some((p) => h.startsWith(p));
}

function looksLikeDtd(text) {
    // A DOCTYPE/ENTITY declaration is only legal in the XML prolog: before
    // the root element. Walk that region skipping whitespace, PIs and
    // comments so a long comment prefix cannot push a real declaration past
    // a fixed window, while "<!DOCTYPE" inside later comments or CDATA does
    // not trip the check.
    const s = String(text || "");
    const n = s.length;
    let i = 0;
    const parts = [];
    while (i < n) {
        if (/\s/.test(s[i])) {
            i += 1;
            continue;
        }
        if (s.startsWith("<?", i)) {
            const j = s.indexOf("?>", i + 2);
            i = j < 0 ? n : j + 2;
            continue;
        }
        if (s.startsWith("<!--", i)) {
            const j = s.indexOf("-->", i + 4);
            i = j < 0 ? n : j + 3;
            continue;
        }
        if (s.startsWith("<!", i)) {
            const j = s.indexOf(">", i + 2);
            const end = j < 0 ? n : j + 1;
            parts.push(s.slice(i, end));
            i = end;
            continue;
        }
        break;
    }
    const head = parts.join("").toUpperCase();
    return head.includes("<!DOCTYPE") || head.includes("<!ENTITY");
}

function dropTagBlocks(text, blockRe, emptyRe) {
    let out = String(text);
    let n = 0;
    out = out.replace(blockRe, () => {
        n += 1;
        return "";
    });
    out = out.replace(emptyRe, () => {
        n += 1;
        return "";
    });
    return { text: out, count: n };
}

// Matches <href> elements including attribute-bearing, namespaced, and
// whitespace-variant forms so remote URLs cannot hide behind XML syntax.
// eslint-disable-next-line security/detect-unsafe-regex -- lazy inner match against a fixed closing tag
export const KML_HREF_TAG_RE = /<(?:[A-Za-z_][\w.-]*:)?href\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z_][\w.-]*:)?href\s*>/gi;

export function unwrapCdataText(inner) {
    const trimmed = String(inner).trim();
    const m = trimmed.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/);
    return m ? m[1].trim() : trimmed;
}

const XML_ENTITY_MAP = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

// Decode the entities an XML parser would resolve so checks cannot be
// bypassed with encoded forms like &#106;avascript:.
function decodeXmlEntities(value) {
    return String(value).replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (full, entity) => {
        if (entity[0] === "#") {
            const isHex = entity[1] === "x" || entity[1] === "X";
            const code = isHex ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
            if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) {
                return full;
            }
            try {
                return String.fromCodePoint(code);
            } catch {
                return full;
            }
        }
        return XML_ENTITY_MAP[entity] ?? full;
    });
}

function rewriteHrefs(text, { zipLocalOk }) {
    const stripped = [];
    const out = String(text).replace(KML_HREF_TAG_RE, (full, inner) => {
        const raw = decodeXmlEntities(unwrapCdataText(inner));
        if (isAllowedDataImageHref(raw)) {
            return full;
        }
        if (
            isRemoteHref(raw) ||
            raw.toLowerCase().startsWith("data:") ||
            // A URL never legitimately contains raw markup chars. Seeing one
            // means the tag was split mid-attribute or wraps nested markup.
            raw.includes("<") ||
            raw.includes(">") ||
            raw.includes('"')
        ) {
            stripped.push("remote_href");
            return "";
        }
        if (!zipLocalOk) {
            stripped.push("remote_href");
            return "";
        }
        return full;
    });
    return { text: out, stripped };
}

function rewriteHrefAttrs(text, { zipLocalOk }) {
    const stripped = [];
    const out = String(text).replace(/(\s(?:xlink:)?href\s*=\s*)(["'])([^"']+)\2/gi, (full, _prefix, _quote, inner) => {
        const raw = decodeXmlEntities(String(inner).trim());
        if (isAllowedDataImageHref(raw)) {
            return full;
        }
        if (isRemoteHref(raw) || raw.toLowerCase().startsWith("data:") || !zipLocalOk) {
            stripped.push("remote_href");
            return "";
        }
        return full;
    });
    return { text: out, stripped };
}

function unwrapDescriptionInner(inner) {
    const trimmed = String(inner).trim();
    const cdata = trimmed.match(/^<!\[CDATA\[([\s\S]*?)\]\]>$/);
    if (cdata) {
        return cdata[1];
    }
    return String(inner);
}

function escapeXmlText(value) {
    return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function looksLikeHtml(value) {
    const s = String(value || "");
    if (/<[a-z][\s\S]*>/i.test(s)) {
        return true;
    }
    return /&lt;[a-z]/i.test(s);
}

function stripDescriptionHtml(text) {
    const stripped = [];
    const out = String(text).replace(/<description\b[^>]*>([\s\S]*?)<\/description>/gi, (full, inner) => {
        const content = unwrapDescriptionInner(inner);
        if (!looksLikeHtml(content) && !looksLikeHtml(inner)) {
            return full;
        }
        stripped.push("html_description");
        const plain = flattenHtmlDescription(content);
        return `<description>${escapeXmlText(plain)}</description>`;
    });
    return { text: out, stripped };
}

/**
 * @param {string} text
 * @param {{ zipLocalOk?: boolean }} [opts]
 * @returns {{ text: string, stripped: string[] }}
 */
export function sanitizeKmlText(text, opts = {}) {
    const zipLocalOk = Boolean(opts.zipLocalOk);
    if (looksLikeDtd(text)) {
        throw new KmlSanitizeError("dtd_forbidden");
    }
    const stripped = [];
    let out = String(text);
    const net = dropTagBlocks(out, /<NetworkLink\b[^>]*>[\s\S]*?<\/NetworkLink\s*>/gi, /<NetworkLink\b[^>]*\/>/gi);
    out = net.text;
    if (net.count) {
        stripped.push("network_link");
    }
    const netc = dropTagBlocks(
        out,
        /<NetworkLinkControl\b[^>]*>[\s\S]*?<\/NetworkLinkControl\s*>/gi,
        /<NetworkLinkControl\b[^>]*\/>/gi
    );
    out = netc.text;
    if (netc.count) {
        stripped.push("network_link");
    }
    const overlayBlocks = [
        /<GroundOverlay\b[^>]*>[\s\S]*?<\/GroundOverlay\s*>/gi,
        /<PhotoOverlay\b[^>]*>[\s\S]*?<\/PhotoOverlay\s*>/gi,
        /<ScreenOverlay\b[^>]*>[\s\S]*?<\/ScreenOverlay\s*>/gi,
    ];
    for (const blockRe of overlayBlocks) {
        out = out.replace(blockRe, (block) => {
            const hrefs = [...block.matchAll(KML_HREF_TAG_RE)].map((m) => decodeXmlEntities(unwrapCdataText(m[1])));
            const remote = hrefs.some(
                (h) => isRemoteHref(h) || (h.toLowerCase().startsWith("data:") && !isAllowedDataImageHref(h))
            );
            const relative = hrefs.some((h) => h && !isAllowedDataImageHref(h) && !isRemoteHref(h));
            if (remote || (!zipLocalOk && relative)) {
                stripped.push("remote_overlay");
                return "";
            }
            return block;
        });
    }
    const desc = stripDescriptionHtml(out);
    out = desc.text;
    stripped.push(...desc.stripped);
    const hrefs = rewriteHrefs(out, { zipLocalOk });
    out = hrefs.text;
    stripped.push(...hrefs.stripped);
    const attrs = rewriteHrefAttrs(out, { zipLocalOk });
    out = attrs.text;
    stripped.push(...attrs.stripped);
    const hasPlacemark = /<placemark\b/i.test(out);
    if (!hasPlacemark && stripped.includes("network_link")) {
        throw new KmlSanitizeError("remote_content");
    }
    return { text: out, stripped };
}

export function kmzEntryAllowed(name) {
    const n = String(name || "").replace(/\\/g, "/");
    if (n.split("/").includes("..")) {
        return false;
    }
    return ALLOWED_KMZ_EXT.test(n);
}
