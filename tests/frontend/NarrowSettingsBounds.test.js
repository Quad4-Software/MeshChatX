import { readFileSync } from "fs";
import { join } from "path";
import { describe, it, expect } from "vitest";

const root = process.cwd();

function readProjectFile(relativePath) {
    return readFileSync(join(root, relativePath), "utf8");
}

describe("narrow viewport settings containment", () => {
    it("address card values wrap anywhere so hex hashes can shrink grid tracks", () => {
        // overflow-wrap: break-word does not shrink min-content sizing, so a
        // 32 char hash keeps the grid track wider than a 320px viewport and
        // the card spills. overflow-wrap: anywhere does affect min-content.
        const css = readProjectFile("meshchatx/src/frontend/style.css");
        const block = css.match(/\.address-card__value\s*\{[^}]*\}/);
        expect(block, "address-card__value rule exists").toBeTruthy();
        expect(block[0]).toContain("wrap-anywhere");

        // SettingsPage has a scoped deep override of the same rule that wins
        // on specificity, so it must use the same wrapping behavior.
        const settings = readProjectFile("meshchatx/src/frontend/components/settings/SettingsPage.vue");
        const scoped = settings.match(/:deep\(\.address-card__value\)\s*\{[^}]*\}/);
        expect(scoped, "scoped address-card__value override exists").toBeTruthy();
        expect(scoped[0]).toContain("wrap-anywhere");
    });

    it("segmented control wraps instead of spilling past narrow viewports", () => {
        const src = readProjectFile("meshchatx/src/frontend/components/forms/SegmentedControl.vue");
        // Three labelled segments (theme modes, etc.) are wider than 320px in
        // English and worse in longer locales. The pill must wrap or stay
        // inside its container instead of spilling 100+ px.
        expect(src).toMatch(/flex-wrap/);
        expect(src).toMatch(/max-w-full/);
    });

    it("remote management identity hash wraps inside settings card", () => {
        const settings = readProjectFile("meshchatx/src/frontend/components/settings/SettingsPage.vue");
        const hash = settings.match(
            /<span class="font-mono[^"]*">[\s\S]*?settingsMgmtIdentityHash[\s\S]*?<\/span>/
        );
        expect(hash, "management identity hash span found").toBeTruthy();
        expect(hash[0]).toContain("break-all");
        expect(hash[0]).toContain("wrap-break-word");
        expect(hash[0]).toContain("min-w-0");
    });

    it("updates disclosure signer hashes break like mirror URLs", () => {
        const section = readProjectFile(
            "meshchatx/src/frontend/components/settings/sections/UpdatesSettingsSection.vue"
        );
        const signers = section.match(
            /<span class="font-mono[^"]*">\{\{ disclosure\.signer_hashes\.join\(", "\) \}\}<\/span>/
        );
        expect(signers, "disclosure signer span found").toBeTruthy();
        expect(signers[0]).toContain("break-all");
    });
});
