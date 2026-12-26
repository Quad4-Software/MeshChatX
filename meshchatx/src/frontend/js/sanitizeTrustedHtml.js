// SPDX-License-Identifier: 0BSD

import DOMPurify from "dompurify";

const TRUSTED_HTML_PURIFY = {
    USE_PROFILES: { html: true },
    ADD_ATTR: ["class", "id", "target", "rel"],
    FORBID_TAGS: ["script", "iframe", "object", "embed", "base", "form", "input", "button"],
};

let trustedSanitizer = null;

function getTrustedSanitizer() {
    if (trustedSanitizer) {
        return trustedSanitizer;
    }
    trustedSanitizer = typeof DOMPurify === "function" && typeof window !== "undefined" ? DOMPurify(window) : DOMPurify;
    return trustedSanitizer;
}

/**
 * Sanitize HTML that will be assigned to v-html.
 * Uses a dedicated DOMPurify instance so Nomad href hooks cannot strip
 * ordinary https links from changelog and docs markup.
 * @param {unknown} html
 * @returns {string}
 */
export function sanitizeTrustedHtml(html) {
    return getTrustedSanitizer().sanitize(String(html || ""), TRUSTED_HTML_PURIFY);
}
