const { test, expect } = require("@playwright/test");

// Auth flash regression: a stray 401 or 403 on any API request during
// reload must not flash the login page when authentication is disabled.
// Not part of the CI e2e selection (which runs individual specs); run
// locally with the standard e2e stack.

function installFlashRecorder() {
    return (page) =>
        page.addInitScript(() => {
            window.__authSightings = [];
            const scan = () => {
                const authVisible =
                    location.hash.startsWith("#/auth") || !!document.querySelector("input[type=password]");
                if (authVisible) {
                    window.__authSightings.push({ t: performance.now(), hash: location.hash });
                }
                requestAnimationFrame(scan);
            };
            requestAnimationFrame(scan);
        });
}

test("login page never flashes on reload with auth disabled and a stray 401", async ({ page }) => {
    await page.goto("/#/messages", { waitUntil: "networkidle" });
    await page.waitForTimeout(2000);

    // Arm the injection but only fire it once the reloaded app has
    // settled: before that point the boot probes do not go through the
    // app's API client, and a redirect racing the initial navigation
    // would measure router timing instead of the auth error path.
    let armed = false;
    let injected = 0;
    await page.route("**/api/v1/**", async (route) => {
        const url = route.request().url();
        const isAuthEndpoint = /\/api\/v1\/auth\//.test(url);
        if (armed && !isAuthEndpoint && injected < 1 && route.request().method() === "GET") {
            injected++;
            await route.fulfill({
                status: 401,
                contentType: "application/json",
                body: JSON.stringify({ detail: "Authentication required", code: "auth_required" }),
            });
            return;
        }
        await route.continue();
    });
    await installFlashRecorder()(page);
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    armed = true;
    // Guarantee one request through the app's API client in case the
    // idle page fires none of its own within the window.
    await page.evaluate(() => window.api.get("/api/v1/status").catch(() => {}));
    await page.waitForTimeout(3000);

    const sightings = await page.evaluate(() => window.__authSightings || []);
    expect(injected, "the 401 injection must have fired").toBe(1);
    expect(sightings, `auth page appeared during reload: ${JSON.stringify(sightings)}`).toEqual([]);
});

test("login page does appear when auth is enabled and unauthenticated", async ({ page }) => {
    await page.route("**/api/v1/auth/status**", async (route) => {
        await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
                auth_enabled: true,
                authenticated: false,
                password_set: true,
                demo_mode: false,
            }),
        });
    });
    await installFlashRecorder()(page);
    await page.goto("/#/messages", { waitUntil: "networkidle" });
    await page.waitForTimeout(3000);

    const sightings = await page.evaluate(() => window.__authSightings || []);
    expect(sightings.length, "login page must render when auth is enabled and unauthenticated").toBeGreaterThan(0);
});
