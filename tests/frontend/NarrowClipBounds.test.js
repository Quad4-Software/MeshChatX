import { readFileSync } from "fs";
import { join } from "path";
import { describe, it, expect } from "vitest";

const root = process.cwd();
const read = (p) => readFileSync(join(root, p), "utf8");

describe("narrow viewport clip bounds", () => {
    it("profile icon header row wraps so Save and Reset stay reachable", () => {
        const src = read("meshchatx/src/frontend/components/profile/ProfileIconPage.vue");
        // The title plus Save/Reset row forced 73px past its box at 320px.
        // Wrapping moves the buttons below the title instead of clipping.
        const row = src.match(/<div class="flex[^"]*items-center justify-between[^"]*">/);
        expect(row, "header row found").toBeTruthy();
        expect(row[0]).toContain("flex-wrap");
        expect(src).toMatch(/flex flex-wrap items-center justify-between gap-3">\s*<div class="min-w-0">/);
    });

    it("about logo strip shrinks gap and logo at narrow widths", () => {
        const src = read("meshchatx/src/frontend/components/about/AboutLoadedHeader.vue");
        // 80px logo plus 24px gap plus the large title clipped 12px at 320px.
        const img = src.match(/<img :src="logoUrl" class="[^"]*"/);
        expect(img, "logo found").toBeTruthy();
        expect(img[0]).toContain("sm:h-20");
        expect(img[0]).toContain("h-16");
        const strip = src.match(/<div class="flex items-center gap-4 sm:gap-6">/);
        expect(strip, "reduced gap at narrow widths").toBeTruthy();
    });

    it("bot mention-only label can shrink so its text wraps", () => {
        const src = read("meshchatx/src/frontend/components/tools/internal/BotRrcFields.vue");
        // A flex label without min-w-0 cannot shrink below its content width,
        // so a long translation clipped 71px at 320px instead of wrapping.
        const label = src.match(/<label class="[^"]*">\s*\{\{ \$t\("bots\.rrc_mention_only"\)/);
        expect(label, "mention-only label found").toBeTruthy();
        expect(label[0]).toContain("min-w-0");
    });

    it("add interface footer buttons wrap instead of clipping", () => {
        const src = read("meshchatx/src/frontend/components/interfaces/AddInterfaceSaveFooter.vue");
        const footer = src.match(/<div\s+class="pt-8 flex[^"]*border-t border-sem-border"/);
        expect(footer, "footer row found").toBeTruthy();
        expect(footer[0]).toContain("flex-wrap");
    });

    it("rnsh session header keeps a floor so actions wrap below", () => {
        const src = read("meshchatx/src/frontend/components/tools/RNSHSessionTerminal.vue");
        // flex-1 with min-w-0 let the title group crush to 32px at 320px,
        // clipping the sessions toggle. The floor forces the actions row to
        // wrap below instead.
        const group = src.match(/<div class="min-w-28 flex-1 flex items-center gap-1\.5">/);
        expect(group, "title group keeps a width floor").toBeTruthy();
    });

    it("tools page header actions wrap instead of crushing the title", () => {
        const src = read("meshchatx/src/frontend/components/tools/ToolsPageHeader.vue");
        // micron-editor actions overflowed the header 53px at 320px and the
        // reticulum config editor title block was crushed to 14px. Actions
        // now wrap internally capped at the header width, and the title
        // block keeps a floor so the actions wrap below it.
        const actions = src.match(/<div v-if="\$slots\.actions" class="[^"]*"/);
        expect(actions, "actions container found").toBeTruthy();
        expect(actions[0]).toContain("flex-wrap");
        expect(actions[0]).toContain("max-w-full");
        expect(actions[0]).not.toContain("shrink-0");
        const middle = src.match(/<div class="flex items-center gap-2 min-w-24 flex-1 basis-0">/);
        expect(middle, "title block keeps a width floor").toBeTruthy();
    });

    it("app header toolbar wraps below sm so every button stays reachable", () => {
        const src = read("meshchatx/src/frontend/components/app/AppHeaderToolbar.vue");
        // The toolbar scrolled horizontally with no scrollbar and no fade at
        // 320px, hiding buttons with no affordance. It now wraps onto two
        // rows below sm.
        const bar = src.match(/class="flex w-full min-h-12 sm:min-h-14[^"]*"/);
        expect(bar, "header toolbar found").toBeTruthy();
        expect(bar[0]).toContain("flex-wrap");
        expect(bar[0]).toContain("sm:flex-nowrap");
        expect(bar[0]).toContain("overflow-x-hidden");
        expect(bar[0]).toContain("sm:overflow-x-auto");
        expect(bar[0]).not.toMatch(/overflow-x-auto no-scrollbar pl-2 pr-2 sm:flex-nowrap/);

        const icons = src.match(/class="ml-auto flex min-w-0 max-w-full[^"]*"/);
        expect(icons, "header icon cluster found").toBeTruthy();
        expect(icons[0]).toContain("flex-wrap");
        expect(icons[0]).toContain("justify-end");
        expect(icons[0]).not.toContain("shrink-0");
    });
});
