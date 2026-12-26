// SPDX-License-Identifier: 0BSD
// Rendered layout alignment, overflow, overlap, and control geometry checks
// across desktop and narrow mobile viewports.

const { test, expect } = require("@playwright/test");
const { waitForBootReady } = require("./ready");

const VIEWPORTS = [
    { name: "desktop-1280", width: 1280, height: 800 },
    { name: "mobile-390", width: 390, height: 844 },
    { name: "mobile-360", width: 360, height: 700 },
];

const PAGES = [
    { id: "messages", route: "/#/messages" },
    { id: "interfaces", route: "/#/interfaces" },
    { id: "settings", route: "/#/settings" },
    { id: "map", route: "/#/map" },
    { id: "nomadnetwork", route: "/#/nomadnetwork" },
    { id: "relay-chat", route: "/#/relay-chat" },
    { id: "call", route: "/#/call" },
];

async function dismissOnboarding(page) {
    await page.waitForTimeout(400);
    await page
        .evaluate(() => {
            const skip = [...document.querySelectorAll(".tutorial-action-btn-ghost")][0];
            if (skip) skip.click();
            document.querySelectorAll(".modal-panel").forEach((p) => {
                const closeBtn = p.querySelector(".modal-panel__header button, button[aria-label='Close']");
                if (closeBtn) closeBtn.click();
            });
        })
        .catch(() => {});
    await page.waitForTimeout(400);
}

async function measureLayout(page) {
    return page.evaluate(() => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const doc = document.documentElement;
        const horizontalOverflow = doc.scrollWidth - doc.clientWidth;

        const isVisible = (el) => {
            if (!el || !(el instanceof Element)) return false;
            const style = getComputedStyle(el);
            if (style.display === "none" || style.visibility === "hidden" || parseFloat(style.opacity) === 0) {
                return false;
            }
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
        };

        const shortLabel = (el) => {
            const testId = el.getAttribute("data-testid");
            if (testId) return `[data-testid=${testId}]`;
            const aria = el.getAttribute("aria-label") || el.getAttribute("title");
            if (aria) return `${el.tagName.toLowerCase()}[${aria.slice(0, 28)}]`;
            const txt = (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 28);
            return `${el.tagName.toLowerCase()}${txt ? `("${txt}")` : ""}`;
        };

        const header = document.querySelector("header");
        const headerIssues = [];
        if (header && isVisible(header)) {
            const hr = header.getBoundingClientRect();
            if (header.scrollWidth > header.clientWidth + 2) {
                headerIssues.push({
                    kind: "header-overflow",
                    scrollWidth: Math.round(header.scrollWidth),
                    clientWidth: Math.round(header.clientWidth),
                });
            }

            const rightGroup = header.querySelector(":scope > div > div.ml-auto");
            const controls = [...(rightGroup || header).querySelectorAll("button, a")].filter((el) => {
                if (!isVisible(el)) return false;
                const r = el.getBoundingClientRect();
                return r.width >= 8 && r.height >= 8;
            });

            const centers = controls.map((el) => {
                const r = el.getBoundingClientRect();
                return {
                    el,
                    label: shortLabel(el),
                    left: r.left,
                    right: r.right,
                    top: r.top,
                    bottom: r.bottom,
                    width: r.width,
                    height: r.height,
                    cy: r.top + r.height / 2,
                };
            });

            // Check controls clipped outside the header bounds.
            for (const c of centers) {
                if (c.right > hr.right + 1 || c.left < hr.left - 1) {
                    headerIssues.push({
                        kind: "header-control-clipped",
                        control: c.label,
                        left: Math.round(c.left),
                        right: Math.round(c.right),
                        headerRight: Math.round(hr.right),
                    });
                }
            }

            // Check overlapping sibling controls in header.
            for (let i = 0; i < centers.length; i++) {
                for (let j = i + 1; j < centers.length; j++) {
                    const a = centers[i];
                    const b = centers[j];
                    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
                    const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
                    const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
                    if (overlapX > 1 && overlapY > 1) {
                        headerIssues.push({
                            kind: "header-overlap",
                            a: a.label,
                            b: b.label,
                            overlapX: Math.round(overlapX * 10) / 10,
                            overlapY: Math.round(overlapY * 10) / 10,
                        });
                    }
                }
            }

            // Check vertical center alignment among single-row header controls.
            if (centers.length >= 2) {
                const medianCy = [...centers.map((c) => c.cy)].sort((a, b) => a - b)[Math.floor(centers.length / 2)];
                for (const c of centers) {
                    const drift = Math.abs(c.cy - medianCy);
                    // Ignore wrapped rows separated by nearly a full button height.
                    if (drift > 2 && drift < 24) {
                        headerIssues.push({
                            kind: "header-cy-drift",
                            control: c.label,
                            driftPx: Math.round(drift * 10) / 10,
                            cy: Math.round(c.cy * 10) / 10,
                            medianCy: Math.round(medianCy * 10) / 10,
                            height: Math.round(c.height * 10) / 10,
                        });
                    }
                }
            }

            // Report header button height spread for icon-only buttons.
            const iconButtons = centers.filter(
                (c) => !c.el.textContent?.trim() && c.el.querySelector("svg") && c.width <= 60
            );
            if (iconButtons.length >= 2) {
                const heights = iconButtons.map((c) => Math.round(c.height));
                const minH = Math.min(...heights);
                const maxH = Math.max(...heights);
                if (maxH - minH > 2) {
                    headerIssues.push({
                        kind: "header-icon-height-spread",
                        minH,
                        maxH,
                        controls: iconButtons.map((c) => `${c.label}:${Math.round(c.height)}`),
                    });
                }
            }
        }

        // Check clipped controls inside visible page-header-bar elements.
        const pageHeaderIssues = [];
        document.querySelectorAll(".page-header-bar").forEach((bar, idx) => {
            if (!isVisible(bar)) return;
            const br = bar.getBoundingClientRect();
            const children = [...bar.querySelectorAll("button, a, input, select")].filter(isVisible);
            const rects = children.map((el) => ({
                el,
                label: shortLabel(el),
                r: el.getBoundingClientRect(),
            }));
            for (const c of rects) {
                if (c.r.right > br.right + 2 || c.r.left < br.left - 2) {
                    pageHeaderIssues.push({
                        kind: "page-header-clip",
                        bar: idx,
                        control: c.label,
                        right: Math.round(c.r.right),
                        barRight: Math.round(br.right),
                    });
                }
            }
        });

        // Check visible horizontal flex rows for sibling button/icon vertical drift.
        const clippedOverflow = [];
        const inHorizontalScroller = (el) => {
            let node = el.parentElement;
            while (node && node !== document.body) {
                const overflowX = getComputedStyle(node).overflowX;
                if (overflowX === "auto" || overflowX === "scroll") return true;
                node = node.parentElement;
            }
            return false;
        };
        document.querySelectorAll("main button, main input, main select").forEach((el) => {
            if (!isVisible(el)) return;
            const style = getComputedStyle(el);
            if (style.position === "absolute" || style.position === "fixed") return;
            if (inHorizontalScroller(el)) return;
            const r = el.getBoundingClientRect();
            if (r.right > vw + 2 && r.left < vw) {
                clippedOverflow.push({
                    control: shortLabel(el),
                    left: Math.round(r.left),
                    right: Math.round(r.right),
                    vw,
                });
            }
        });

        // Check nav sidebar icon + label vertical alignment.
        const navIssues = [];
        document.querySelectorAll('[data-testid="sidebar-nav-item"] a').forEach((link) => {
            if (!isVisible(link)) return;
            const icon = link.querySelector("svg");
            if (!icon || !isVisible(icon)) return;
            const lr = link.getBoundingClientRect();
            const ir = icon.getBoundingClientRect();
            const lcy = lr.top + lr.height / 2;
            const icy = ir.top + ir.height / 2;
            if (Math.abs(lcy - icy) > 2.5) {
                navIssues.push({
                    label: shortLabel(link),
                    driftPx: Math.round(Math.abs(lcy - icy) * 10) / 10,
                });
            }
        });

        return {
            viewport: { vw, vh },
            horizontalOverflow,
            headerIssues,
            pageHeaderIssues,
            navIssues,
            clippedOverflow: clippedOverflow.slice(0, 15),
        };
    });
}

test.describe("UI alignment and geometry metrics", () => {
    for (const vp of VIEWPORTS) {
        for (const p of PAGES) {
            test(`${p.id} alignment at ${vp.name}`, async ({ page, baseURL }) => {
                await page.setViewportSize({ width: vp.width, height: vp.height });
                await page.goto(`${baseURL.replace(/\/$/, "")}${p.route}`, { waitUntil: "domcontentloaded" });
                await waitForBootReady(page);
                await dismissOnboarding(page);
                await page.waitForTimeout(1200);

                const m = await measureLayout(page);
                if (
                    m.horizontalOverflow > 0 ||
                    m.headerIssues.length > 0 ||
                    m.pageHeaderIssues.length > 0 ||
                    m.navIssues.length > 0 ||
                    m.clippedOverflow.length > 0
                ) {
                    console.log(`METRICS ${p.id}@${vp.name}:`, JSON.stringify(m));
                }

                expect(m.horizontalOverflow, `${p.id}@${vp.name} horizontal overflow`).toBeLessThanOrEqual(0);
                expect(
                    m.headerIssues.filter((i) => i.kind === "header-overflow"),
                    `${p.id}@${vp.name} header overflow`
                ).toEqual([]);
                expect(
                    m.headerIssues.filter((i) => i.kind === "header-overlap" || i.kind === "header-control-clipped"),
                    `${p.id}@${vp.name} header overlap/clip`
                ).toEqual([]);
                expect(
                    m.headerIssues.filter((i) => i.kind === "header-cy-drift"),
                    `${p.id}@${vp.name} header vertical center drift`
                ).toEqual([]);
                expect(
                    m.headerIssues.filter((i) => i.kind === "header-icon-height-spread"),
                    `${p.id}@${vp.name} header icon button height consistency`
                ).toEqual([]);
                expect(m.pageHeaderIssues, `${p.id}@${vp.name} page header clip`).toEqual([]);
                expect(m.navIssues, `${p.id}@${vp.name} sidebar nav icon alignment`).toEqual([]);
                expect(m.clippedOverflow, `${p.id}@${vp.name} clipped controls`).toEqual([]);
            });
        }
    }
});
