// SPDX-License-Identifier: 0BSD
// Mobile map layout: at phone viewports the map canvas must dominate the
// screen and the drawing tools must collapse behind one compact control.
const { test, expect } = require("@playwright/test");
const { dismissMapOnboardingTooltip } = require("../e2e/helpers");
const { seedUiSimulatedData } = require("./seed");
const { waitForBootReady } = require("./ready");

test.use({
    viewport: { width: 411, height: 923 },
    hasTouch: true,
    isMobile: true,
});

test.describe("mobile map layout", () => {
    test.beforeAll(async ({ request }) => {
        await seedUiSimulatedData(request);
    });

    test("map fills most of a phone viewport", async ({ page, baseURL }) => {
        await page.goto(`${baseURL.replace(/\/$/, "")}/#/map`, { waitUntil: "domcontentloaded" });
        await waitForBootReady(page);
        await page.locator(".ol-viewport").first().waitFor({ state: "attached", timeout: 60000 });
        await dismissMapOnboardingTooltip(page);
        await page.waitForTimeout(1500);

        await page.screenshot({ path: process.env.MAP_SHOT_PATH || "/tmp/map-mobile/map-shot.png" });

        const metrics = await page.evaluate(() => {
            const container = document.querySelector("[ref='mapContainer']") || document.querySelector(".ol-viewport");
            const rect = container ? container.getBoundingClientRect() : null;
            const toolbar = document.querySelector(".map-drawing-toolbar-mobile-panel");
            return {
                viewportH: window.innerHeight,
                viewportW: window.innerWidth,
                mapRect: rect ? { top: rect.top, bottom: rect.bottom, height: rect.height } : null,
                toolbarRect: toolbar ? toolbar.getBoundingClientRect().toJSON() : null,
            };
        });
        expect(metrics.mapRect, "map container present").toBeTruthy();
        const ratio = metrics.mapRect.height / metrics.viewportH;
        expect(ratio, `map height ratio ${ratio.toFixed(2)} of viewport`).toBeGreaterThanOrEqual(0.75);

        const toggle = page.locator('[data-testid="map-drawing-toolbar-toggle"]');
        await expect(toggle).toBeVisible();
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        const panelArea = metrics.toolbarRect ? metrics.toolbarRect.width * metrics.toolbarRect.height : 0;
        const chipArea = 44 * 44 * 4;
        expect(panelArea, `collapsed toolbar area ${panelArea}`).toBeLessThanOrEqual(chipArea);
    });
});
