const { test, expect } = require("@playwright/test");

// Empty-state flash regression: the interfaces page must not show its
// empty state before the first load resolves. Not part of the CI e2e
// selection (which runs individual specs), same as the overflow crawl.

test("interfaces empty state never appears before data loads", async ({ page }) => {
    await page.addInitScript(() => {
        window.__emptySightings = [];
        const scan = () => {
            if (/no interfaces found/i.test(document.body?.innerText || "")) {
                window.__emptySightings.push({ t: performance.now() });
            }
            requestAnimationFrame(scan);
        };
        requestAnimationFrame(scan);
    });
    await page.goto("/#/interfaces", { waitUntil: "networkidle" });
    await page.waitForTimeout(2000);
    // Confirm the backend really has interfaces, otherwise the empty
    // state is correct and the test is meaningless.
    const ifaceProbe = await page.evaluate(async () => {
        const res = await window.api.get("/api/v1/reticulum/interfaces");
        return Object.keys(res.data.interfaces || {}).length;
    });
    expect(ifaceProbe, "the e2e backend must have at least one interface").toBeGreaterThan(0);

    await page.evaluate(() => {
        window.__emptySightings = [];
    });
    // Widen the loading window: delay every API call by 600 ms.
    await page.route("**/api/v1/**", async (route) => {
        await new Promise((r) => setTimeout(r, 600));
        await route.continue();
    });
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForTimeout(4000);

    const sightings = await page.evaluate(() => window.__emptySightings || []);
    expect(sightings, `empty state flashed during reload: ${JSON.stringify(sightings)}`).toEqual([]);
});
