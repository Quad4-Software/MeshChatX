// SPDX-License-Identifier: 0BSD

import { expect } from "vitest";

export function assertNoScriptableHtml(html, payloadName) {
    expect(typeof html, payloadName).toBe("string");
    const doc = new DOMParser().parseFromString(`<div id="xss-root">${html}</div>`, "text/html");
    const root = doc.getElementById("xss-root") || doc.body;
    expect(root.querySelector("script, iframe, object, embed, base"), payloadName).toBeNull();
    for (const el of root.querySelectorAll("[href], [src]")) {
        for (const attr of ["href", "src"]) {
            const v = el.getAttribute(attr);
            if (!v) {
                continue;
            }
            const normalized = String(v)
                .replace(/[\u0000-\u0020]/g, "")
                .toLowerCase();
            expect(normalized.startsWith("javascript:"), `${payloadName} ${attr}`).toBe(false);
            expect(normalized.startsWith("vbscript:"), `${payloadName} ${attr}`).toBe(false);
            expect(normalized.startsWith("data:text/html"), `${payloadName} ${attr}`).toBe(false);
        }
    }
    for (const el of root.querySelectorAll("*")) {
        for (const attr of [...el.attributes]) {
            expect(attr.name.toLowerCase().startsWith("on"), `${payloadName} ${attr.name}`).toBe(false);
        }
    }
    for (const styleEl of root.querySelectorAll("style")) {
        const css = (styleEl.textContent || "").toLowerCase();
        expect(css, payloadName).not.toMatch(/url\s*\(\s*["']?\s*javascript:/);
        expect(css, payloadName).not.toMatch(/expression\s*\(/);
    }
    for (const el of root.querySelectorAll("[style]")) {
        const css = (el.getAttribute("style") || "").toLowerCase();
        expect(css, payloadName).not.toMatch(/url\s*\(\s*["']?\s*javascript:/);
    }
}
