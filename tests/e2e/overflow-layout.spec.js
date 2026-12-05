const fs = require("fs");
const crypto = require("crypto");
const { test, expect } = require("@playwright/test");
const {
    prepareE2eSession,
    e2ePost,
    getE2eLocalLxmfHash,
    E2E_BACKEND_ORIGIN,
    E2E_SCROLL_PEER_HASH,
} = require("./helpers");

// Overflow and layout crawl: every route at representative viewports.
// Measures horizontal page overflow, elements sticking out past the
// viewport, and vertical growth over time. Stress sections cover toasts,
// conversation content, and dialogs with hostile long content.

const ROUTES = [
    "/",
    "/about",
    "/interfaces",
    "/interfaces/add",
    "/messages",
    "/contacts",
    "/map",
    "/network-visualiser",
    "/relay-chat",
    "/archives",
    "/propagation-nodes",
    "/ping",
    "/rncp",
    "/rns-filesync",
    "/rnsh",
    "/rnx",
    "/rnstatus",
    "/rnpath",
    "/rnpath-trace",
    "/rnprobe",
    "/translator",
    "/bots",
    "/forwarder",
    "/micron-editor",
    "/tools/reticulum-config-editor",
    "/mesh-server",
    "/documentation",
    "/profile/icon",
    "/settings",
    "/identities",
    "/blocked",
    "/tools",
    "/licenses",
    "/tools/paper-message",
    "/tools/nearby",
    "/tools/sieve-filters",
    "/tools/message-blocklist",
    "/tools/rnode-flasher",
    "/tools/repository-server",
    "/debug/logs",
    "/changelog",
    "/nomadnetwork",
    "/traffic",
    "/call",
    "/bots/new",
    `/messages/${E2E_SCROLL_PEER_HASH}`,
];

const VIEWPORTS = [
    { name: "tiny", width: 320, height: 568 },
    { name: "mobile", width: 360, height: 640 },
    { name: "tablet", width: 768, height: 1024 },
    { name: "laptop", width: 1280, height: 800 },
    { name: "desktop", width: 1920, height: 1080 },
];

// Hostile conversation content: unbroken strings, long URLs, markdown code
// and tables, long hashes. Seeded once per worker so every conversation
// render in the crawl is measured against worst case content.
const HOSTILE_CONTENTS = [
    "u".repeat(300),
    `https://example.com/${"path/".repeat(60)}end`,
    `\`\`\`\n${"c".repeat(180)}\n${"x".repeat(400)}\n\`\`\``,
    `| ${"h".repeat(90)} | ${"v".repeat(90)} |\n|---|---|\n| a | b |`,
    `${"ab".repeat(80)} deadbeef`.repeat(6),
    `word ${"w".repeat(120)} tail`,
    `file_${"name".repeat(50)}.bin`,
    "```\n" + Array.from({ length: 30 }, (_, i) => `line${i} ${"y".repeat(100)}`).join("\n") + "\n```",
];

async function seedHostileConversation(request) {
    const localHash = await getE2eLocalLxmfHash(request);
    const total = HOSTILE_CONTENTS.length * 3;
    const baseTs = Math.floor(Date.now() / 1000) - total - 5;
    const messages = [];
    for (let i = 0; i < total; i++) {
        messages.push({
            hash: crypto.randomBytes(16).toString("hex"),
            source_hash: i % 2 === 0 ? E2E_SCROLL_PEER_HASH : localHash,
            destination_hash: i % 2 === 0 ? localHash : E2E_SCROLL_PEER_HASH,
            peer_hash: E2E_SCROLL_PEER_HASH,
            state: i % 2 === 0 ? "delivered" : "sent",
            progress: 1.0,
            is_incoming: i % 2 === 0 ? 1 : 0,
            method: "direct",
            delivery_attempts: 1,
            next_delivery_attempt_at: null,
            title: "",
            content: HOSTILE_CONTENTS[i % HOSTILE_CONTENTS.length],
            fields: "{}",
            timestamp: baseTs + i,
            rssi: null,
            snr: null,
            quality: null,
            is_spam: 0,
            reply_to_hash: null,
            attachments_stripped: 0,
        });
    }
    const imp = await e2ePost(request, `${E2E_BACKEND_ORIGIN}/api/v1/maintenance/messages/import`, {
        messages,
    });
    expect(imp.ok()).toBeTruthy();
}

const MEASURE = `(() => {
    const doc = document.documentElement;
    const vw = window.innerWidth;
    const wide = [];
    const els = document.querySelectorAll("body *");
    for (const el of els) {
        const r = el.getBoundingClientRect();
        if (!r || r.width === 0 || r.height === 0) continue;
        if (r.right > vw + 1) {
            const cs = getComputedStyle(el);
            if (cs.position === "fixed") continue;
            const cls = typeof el.className === "string" ? el.className.slice(0, 90) : "";
            wide.push({
                tag: el.tagName.toLowerCase(),
                cls,
                right: Math.round(r.right),
                vw,
            });
            if (wide.length >= 5) break;
        }
    }
    // Visible-overflow scan: elements whose own content spills out of their
    // box horizontally without a scroll or clip mechanism.
    const spill = [];
    for (const el of els) {
        const excess = el.scrollWidth - el.clientWidth;
        if (excess > 4 && el.clientWidth > 0) {
            const cs = getComputedStyle(el);
            if (cs.overflowX !== "visible") continue;
            // Only report the innermost spiller in a chain: skip when a direct
            // child spills at least as much, since it is the real origin.
            let childSpills = false;
            for (const child of el.children) {
                if (child.scrollWidth - child.clientWidth >= excess) {
                    childSpills = true;
                    break;
                }
            }
            if (childSpills) continue;
            // Decorative bleed: when every descendant extending past the
            // element right edge is absolutely positioned (badge overlays,
            // rotated accent cards), the spill is intentional design, not
            // content forcing a layout break.
            const elRight = el.getBoundingClientRect().right;
            let decorativeOnly = false;
            const bleeding = el.querySelectorAll("*");
            let sawBleed = false;
            for (const d of bleeding) {
                if (d.getBoundingClientRect().right > elRight + 1) {
                    sawBleed = true;
                    // Decorative when the bleeder or one of its ancestors
                    // inside el is absolutely positioned (badge overlays,
                    // rotated accents). SVG children inherit the bleed but
                    // report position static, so walk the chain.
                    let positioned = false;
                    for (let n = d; n && n !== el; n = n.parentElement) {
                        const npos = getComputedStyle(n).position;
                        if (npos === "absolute" || npos === "fixed") {
                            positioned = true;
                            break;
                        }
                    }
                    if (!positioned) {
                        decorativeOnly = false;
                        break;
                    }
                    decorativeOnly = true;
                }
            }
            if (decorativeOnly && sawBleed) continue;
            const cls = typeof el.className === "string" ? el.className.slice(0, 90) : "";
            spill.push({ tag: el.tagName.toLowerCase(), cls, sw: el.scrollWidth, cw: el.clientWidth });
            if (spill.length >= 5) break;
        }
    }
    // Invisible-clip scan: elements with overflow hidden or clip whose
    // content is cut off without any visual signal. Deliberate truncation
    // (text-overflow ellipsis) is excluded since the user sees the ellipsis,
    // as are offscreen accessibility techniques and decorative bleeds.
    const clip = [];
    for (const el of els) {
        // Native text controls scroll their own content horizontally when
        // the value is longer than the box. Nothing is cut off invisibly.
        if (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT") continue;
        const excess = el.scrollWidth - el.clientWidth;
        if (excess <= 4 || el.clientWidth <= 2) continue;
        const cs = getComputedStyle(el);
        if (cs.overflowX !== "hidden" && cs.overflowX !== "clip") continue;
        if (cs.textOverflow === "ellipsis") continue;
        const r = el.getBoundingClientRect();
        if (!r || r.width === 0 || r.height === 0) continue;
        if (r.right <= 0 || r.bottom <= 0) continue;
        if (r.left >= vw || r.top >= window.innerHeight) continue;
        let childSpills = false;
        for (const child of el.children) {
            if (child.scrollWidth - child.clientWidth >= excess) {
                childSpills = true;
                break;
            }
        }
        if (childSpills) continue;
        const elRight = r.right;
        let decorativeOnly = false;
        let sawBleed = false;
        for (const d of el.querySelectorAll("*")) {
            if (d.getBoundingClientRect().right > elRight + 1) {
                sawBleed = true;
                let positioned = false;
                for (let n = d; n && n !== el; n = n.parentElement) {
                    const npos = getComputedStyle(n).position;
                    if (npos === "absolute" || npos === "fixed") {
                        positioned = true;
                        break;
                    }
                }
                if (!positioned) {
                    decorativeOnly = false;
                    break;
                }
                decorativeOnly = true;
            }
        }
        if (decorativeOnly && sawBleed) continue;
        const cls = typeof el.className === "string" ? el.className.slice(0, 90) : "";
        clip.push({ tag: el.tagName.toLowerCase(), cls, sw: el.scrollWidth, cw: el.clientWidth });
        if (clip.length >= 5) break;
    }
    return {
        scrollWidth: doc.scrollWidth,
        clientWidth: doc.clientWidth,
        bodyScrollHeight: doc.scrollHeight,
        viewportW: vw,
        wide,
        spill,
        clip,
    };
})()`;

test.describe("Overflow layout crawl", () => {
    test.setTimeout(1800000);
    test.beforeAll(async ({ request }) => {
        fs.mkdirSync("/tmp/overflow-shots", { recursive: true });
        await prepareE2eSession(request);
        await seedHostileConversation(request);
    });
    test.beforeEach(async ({ request }) => {
        await prepareE2eSession(request);
    });

    test("no horizontal overflow on any route at five viewports", async ({ page }) => {
        const report = [];
        const consoleErrors = [];
        page.on("pageerror", (err) => consoleErrors.push(`pageerror: ${String(err).slice(0, 160)}`));
        page.on("console", (msg) => {
            if (msg.type() === "error") {
                const text = msg.text().slice(0, 160);
                if (!/net::ERR_|failed to fetch|WebSocket|404/.test(text)) {
                    consoleErrors.push(`console: ${text}`);
                }
            }
        });

        for (const vp of VIEWPORTS) {
            await page.setViewportSize({ width: vp.width, height: vp.height });
            for (const route of ROUTES) {
                await page.goto(`/#${route}`);
                await page.waitForTimeout(900);
                const first = await page.evaluate(MEASURE);
                await page.waitForTimeout(1500);
                const second = await page.evaluate(MEASURE);
                const overX = second.scrollWidth - second.clientWidth;
                const growth = second.bodyScrollHeight - first.bodyScrollHeight;
                const entry = {
                    viewport: vp.name,
                    route,
                    overX,
                    growth,
                    wide: second.wide,
                    spill: second.spill,
                    clip: second.clip,
                };
                report.push(entry);
                const safe = route.replaceAll("/", "_") || "root";
                await page.screenshot({ path: `/tmp/overflow-shots/${safe}-${vp.name}.png` });
            }
        }
        fs.writeFileSync("/tmp/overflow-shots/report.json", JSON.stringify({ report, consoleErrors }, null, 2));
        const allowlist = JSON.parse(fs.readFileSync(__dirname + "/overflow-allowlist.json", "utf8"));
        const allowlisted = (route, item) =>
            allowlist.some(
                (a) => (a.route === "*" || a.route === route) && item.cls.includes(a.cls) && item.tag === a.tag
            );
        const bad = report.filter((entry) => entry.overX > 1);
        const growth = report.filter((entry) => entry.growth > 50);
        const spilling = report.filter((entry) => entry.spill && entry.spill.length > 0);
        const clipped = report
            .filter((entry) => entry.clip && entry.clip.length > 0)
            .map((entry) => ({
                viewport: entry.viewport,
                route: entry.route,
                clip: entry.clip.filter((item) => !allowlisted(entry.route, item)),
            }))
            .filter((entry) => entry.clip.length > 0);
        console.log("OVERFLOW entries:", JSON.stringify(bad.slice(0, 20), null, 1));
        console.log("GROWTH entries:", JSON.stringify(growth.slice(0, 10), null, 1));
        console.log("SPILL entries:", JSON.stringify(spilling.slice(0, 20), null, 1));
        console.log("CLIP entries:", JSON.stringify(clipped.slice(0, 20), null, 1));
        console.log("CONSOLE errors:", JSON.stringify(consoleErrors.slice(0, 20), null, 1));
        expect(bad, `horizontal overflow on ${bad.length} route/viewport combos`).toEqual([]);
        expect(clipped, `invisible content clips on ${clipped.length} route/viewport combos`).toEqual([]);
    });

    test("toast flood with hostile content never expands the page", async ({ page }) => {
        await page.setViewportSize({ width: 360, height: 640 });
        await page.goto("/#/settings");
        await page.waitForTimeout(1200);
        const before = await page.evaluate(MEASURE);

        // Fire hostile toasts through the app's real toast pipeline. Vite dev
        // serves the same module instance the app uses, so emitting through the
        // imported ToastUtils exercises the real GlobalEmitter and toast host.
        const hugeError = "x".repeat(400) + " " + "error body ".repeat(80);
        const unbroken = "h".repeat(200);
        await page.evaluate(
            async ({ hugeError, unbroken }) => {
                const mod = await import("/js/ToastUtils.js");
                const ToastUtils = mod.default;
                for (let i = 0; i < 60; i++) {
                    ToastUtils.error(`failure ${i} ${hugeError}`);
                }
                for (let i = 0; i < 30; i++) {
                    ToastUtils.warning(`${unbroken}${i}`);
                }
                ToastUtils.helptips({
                    title: `import failed ${unbroken}`,
                    details: Array.from({ length: 80 }, (_, i) => `${i}: ${hugeError}`),
                });
            },
            { hugeError, unbroken }
        );
        await page.waitForTimeout(800);
        const after = await page.evaluate(MEASURE);
        const toastBox = await page.evaluate(() => {
            const el = document.querySelector('[role="status"]');
            if (!el) return null;
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            return {
                position: cs.position,
                right: Math.round(r.right),
                bottom: Math.round(r.bottom),
                vw: window.innerWidth,
                vh: window.innerHeight,
                count: el.querySelectorAll(":scope > div, :scope > span > div").length,
            };
        });
        console.log("TOAST box:", JSON.stringify(toastBox));
        expect(toastBox, "toast container should exist and host toasts").not.toBeNull();
        expect(after.scrollWidth - after.clientWidth).toBeLessThanOrEqual(1);
        if (toastBox) {
            expect(toastBox.position).toBe("fixed");
            expect(toastBox.right).toBeLessThanOrEqual(toastBox.vw + 1);
            expect(toastBox.count).toBeGreaterThan(0);
            expect(toastBox.count, "toast stack must stay capped").toBeLessThanOrEqual(8);
        }
        expect(Math.abs(after.bodyScrollHeight - before.bodyScrollHeight)).toBeLessThan(4000);
    });

    test("confirm dialog with hostile content stays inside the viewport", async ({ page }) => {
        for (const vp of [
            { width: 320, height: 568 },
            { width: 1280, height: 800 },
        ]) {
            await page.setViewportSize(vp);
            await page.goto("/#/settings");
            await page.waitForTimeout(900);

            // Unbroken long word: the kind of string a hash, token or server
            // error body puts into a confirmation message.
            const unbroken = "z".repeat(300);
            await page.evaluate(
                async ({ unbroken }) => {
                    const { default: GlobalEmitter } = await import("/js/GlobalEmitter.ts");
                    const { EMITTER_EVENTS } = await import("/js/constants.ts");
                    GlobalEmitter.emit(EMITTER_EVENTS.CONFIRM, {
                        message: `Delete ${unbroken} and all data?`,
                        resolve: () => {},
                        handled: true,
                    });
                },
                { unbroken }
            );
            await page.waitForTimeout(400);
            let measure = await page.evaluate(MEASURE);
            let dialog = await page.evaluate(() => {
                const el = document.querySelector('[role="alertdialog"] > div:last-child');
                if (!el) return null;
                const r = el.getBoundingClientRect();
                return {
                    top: Math.round(r.top),
                    bottom: Math.round(r.bottom),
                    left: Math.round(r.left),
                    right: Math.round(r.right),
                };
            });
            console.log(
                `DIALOG unbroken ${vp.width}:`,
                JSON.stringify({
                    dialog,
                    overX: measure.scrollWidth - measure.clientWidth,
                    wide: measure.wide,
                    spill: measure.spill,
                })
            );
            expect(
                measure.scrollWidth - measure.clientWidth,
                `unbroken dialog text overflows page at ${vp.width}`
            ).toBeLessThanOrEqual(1);
            expect(measure.spill, `unbroken dialog text spills at ${vp.width}`).toEqual([]);
            expect(dialog).not.toBeNull();
            expect(dialog.left).toBeGreaterThanOrEqual(-1);
            expect(dialog.right).toBeLessThanOrEqual(vp.width + 1);
            // Close via Escape before the next round.
            await page.keyboard.press("Escape");
            await page.waitForTimeout(300);

            // Many lines: the dialog must stay within viewport height and its
            // buttons must remain reachable.
            const lines = Array.from({ length: 120 }, (_, i) => `error line ${i} ${"e".repeat(40)}`).join("\n");
            await page.evaluate(
                async ({ lines }) => {
                    const { default: GlobalEmitter } = await import("/js/GlobalEmitter.ts");
                    const { EMITTER_EVENTS } = await import("/js/constants.ts");
                    GlobalEmitter.emit(EMITTER_EVENTS.CONFIRM, {
                        message: lines,
                        resolve: () => {},
                        handled: true,
                    });
                },
                { lines }
            );
            await page.waitForTimeout(400);
            dialog = await page.evaluate(() => {
                const el = document.querySelector('[role="alertdialog"] > div:last-child');
                if (!el) return null;
                const r = el.getBoundingClientRect();
                const confirmBtn = el.querySelector("button.danger-action");
                const br = confirmBtn ? confirmBtn.getBoundingClientRect() : null;
                return {
                    top: Math.round(r.top),
                    bottom: Math.round(r.bottom),
                    height: Math.round(r.height),
                    btnBottom: br ? Math.round(br.bottom) : null,
                };
            });
            console.log(`DIALOG lines ${vp.width}:`, JSON.stringify(dialog));
            expect(dialog).not.toBeNull();
            expect(dialog.top, `dialog top must stay in viewport at ${vp.width}`).toBeGreaterThanOrEqual(-1);
            expect(dialog.bottom, `dialog bottom must stay in viewport at ${vp.width}`).toBeLessThanOrEqual(
                vp.height + 1
            );
            expect(dialog.btnBottom, `confirm button must stay visible at ${vp.width}`).toBeLessThanOrEqual(
                vp.height + 1
            );
            await page.keyboard.press("Escape");
            await page.waitForTimeout(300);
        }
    });
});
