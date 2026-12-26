// SPDX-License-Identifier: 0BSD

/**
 * Shared XSS corpus against every HTML sanitizer the UI ships.
 * Formatted markup may remain. Scriptable nodes and executable URLs must not.
 */

import { describe, expect, it } from "vitest";
import MarkdownRenderer from "@/js/MarkdownRenderer.js";
import MicronParser from "@/js/MicronParser.js";
import {
    renderNomadHtmlPage,
    renderNomadMarkdown,
    sanitizeNomadHtmlDocument,
    sanitizeNomadHtmlFragment,
} from "@/js/NomadPageRenderer.js";
import { sanitizeKmlText } from "@/js/mapExchange/kmlSanitize.js";
import { purifyMapFeatureDescription } from "@/js/mapExchange/metadataUtils.js";
import { sanitizeTrustedHtml } from "@/js/sanitizeTrustedHtml.js";
import { assertNoScriptableHtml } from "./helpers/assertNoScriptableHtml.js";

export { assertNoScriptableHtml };

export const XSS_PAYLOADS = [
    { name: "javascript href", input: '<a href="javascript:alert(1)">x</a>' },
    { name: "javascript uppercase", input: '<a href="JAVASCRIPT:alert(1)">x</a>' },
    { name: "data html href", input: '<a href="data:text/html,<script>alert(1)</script>">x</a>' },
    { name: "base tag", input: '<base href="https://evil.example/"><p>ok</p>' },
    { name: "svg script", input: "<svg><script>alert(1)</script></svg><p>ok</p>" },
    { name: "svg onload", input: '<svg onload="alert(1)"></svg><p>ok</p>' },
    { name: "img onerror", input: '<img src=x onerror="alert(1)"><p>ok</p>' },
    {
        name: "css url javascript",
        input: '<style>body{background:url("javascript:alert(1)")}</style><p>ok</p>',
    },
    {
        name: "css url https",
        input: '<style>p{background:url("https://evil.example/x.png")}</style><p>ok</p>',
    },
    { name: "nested markdown js", input: "[x](javascript:alert(1))" },
    { name: "nested markdown image", input: "![x](javascript:alert(1))" },
    { name: "script tag", input: "<script>alert(1)</script><p>ok</p>" },
    { name: "iframe", input: '<iframe src="javascript:alert(1)"></iframe><p>ok</p>' },
    { name: "micron js link", input: "`[click`javascript:alert(1)]`" },
    { name: "entity javascript href", input: '<a href="&#106;avascript:alert(1)">x</a>' },
    { name: "tab javascript href", input: '<a href="java\tscript:alert(1)">x</a>' },
    { name: "c0 javascript href", input: '<a href="java\u0000script:alert(1)">x</a>' },
    { name: "leading c0 javascript href", input: '<a href="\u0001javascript:alert(1)">x</a>' },
    { name: "leading newline javascript href", input: '<a href="\njavascript:alert(1)">x</a>' },
    { name: "leading cr javascript href", input: '<a href="\rjavascript:alert(1)">x</a>' },
    { name: "newline javascript href", input: '<a href="java\nscript:alert(1)">x</a>' },
    { name: "cr javascript href", input: '<a href="java\rscript:alert(1)">x</a>' },
    { name: "vt javascript href", input: '<a href="java\u000bscript:alert(1)">x</a>' },
    { name: "ff javascript href", input: '<a href="java\u000cscript:alert(1)">x</a>' },
    { name: "leading space javascript href", input: '<a href=" javascript:alert(1)">x</a>' },
    { name: "mixed control javascript href", input: '<a href="\u0000java\t\nscript:alert(1)">x</a>' },
];

function wrapKml(inner) {
    return `<?xml version="1.0"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document>
<Placemark><name>P</name>
<description><![CDATA[${inner}]]></description>
<Point><coordinates>1,2,0</coordinates></Point>
</Placemark></Document></kml>`;
}

describe("shared XSS sanitizer references", () => {
    it("MarkdownRenderer never emits a scriptable node", () => {
        for (const { name, input } of XSS_PAYLOADS) {
            assertNoScriptableHtml(MarkdownRenderer.render(input), `render ${name}`);
            assertNoScriptableHtml(MarkdownRenderer.renderBasic(input), `renderBasic ${name}`);
        }
    });

    it("Nomad HTML and markdown sanitizers never emit a scriptable node", () => {
        for (const { name, input } of XSS_PAYLOADS) {
            assertNoScriptableHtml(sanitizeNomadHtmlFragment(input), `fragment ${name}`);
            assertNoScriptableHtml(sanitizeNomadHtmlDocument(input), `document ${name}`);
            assertNoScriptableHtml(renderNomadHtmlPage(input), `html page ${name}`);
            assertNoScriptableHtml(renderNomadMarkdown(input), `markdown ${name}`);
        }
    });

    it("MicronParser never emits a scriptable node", () => {
        const parser = new MicronParser(true, false);
        for (const { name, input } of XSS_PAYLOADS) {
            assertNoScriptableHtml(MicronParser.sanitizeRenderedMicronHtml(input), `sanitize ${name}`);
            assertNoScriptableHtml(parser.convertMicronToHtml(input), `convert ${name}`);
        }
    });

    it("Micron overlay scrub strips unquoted position:fixed", () => {
        const html = MicronParser.sanitizeRenderedMicronHtml("<div style=position:fixed;top:0;width:100%>tap</div>");
        const lower = html.toLowerCase();
        expect(lower).not.toMatch(/position\s*:\s*fixed/);
    });

    it("KML sanitizer never emits a scriptable node", () => {
        for (const { name, input } of XSS_PAYLOADS) {
            const out = sanitizeKmlText(wrapKml(input));
            assertNoScriptableHtml(out.text, `kml ${name}`);
            const lower = out.text.toLowerCase();
            expect(lower, `kml href ${name}`).not.toMatch(/<href>\s*(javascript:|vbscript:|data:text\/html)/);
            expect(lower, `kml xlink ${name}`).not.toMatch(/xlink:href\s*=\s*["']?\s*javascript:/);
        }
    });

    it("sanitizeTrustedHtml never emits a scriptable node", () => {
        for (const { name, input } of XSS_PAYLOADS) {
            assertNoScriptableHtml(sanitizeTrustedHtml(input), `trusted ${name}`);
        }
    });

    it("sanitizeTrustedHtml keeps changelog and docs markup", () => {
        const html = sanitizeTrustedHtml(
            '<h2 id="notes" class="version-tag">1.2.3</h2><p>Safe notes</p><a href="https://example.com" target="_blank" rel="noopener">docs</a>'
        );
        expect(html).toContain('id="notes"');
        expect(html).toContain("version-tag");
        expect(html).toContain("Safe notes");
        expect(html).toContain("https://example.com");
        expect(html).toContain('target="_blank"');
    });

    it("sanitizeTrustedHtml keeps https hrefs after Nomad sanitizer hooks install", () => {
        sanitizeNomadHtmlFragment("<p>nomad</p>");
        const html = sanitizeTrustedHtml('<a href="https://example.com" target="_blank">docs</a>');
        expect(html).toContain("https://example.com");
        expect(html).toContain("docs");
    });

    it("map feature sanitizer keeps https hrefs after Nomad sanitizer runs", () => {
        sanitizeNomadHtmlFragment("<p>nomad</p>");
        const html = purifyMapFeatureDescription('<a href="https://example.com">map</a>');
        expect(html).toContain("https://example.com");
        expect(html).toContain("map");
    });
});
