// SPDX-License-Identifier: 0BSD

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it, expect } from "vitest";

const ROOT = process.cwd();
const FRONTEND = join(ROOT, "meshchatx/src/frontend");

const SCOPED_DIRS = [
    "css",
    "components/layout",
    "components/app",
    "components/settings",
    "components/tutorial",
    "components/messages",
    "components/map",
    "components/call",
    "components/relay",
    "components/interfaces",
    "components/nomadnetwork",
];

const SCOPED_FILES = [
    "components/SidebarLink.vue",
    "components/settings/settingsPage.css",
    "components/tutorialModal.css",
    "components/messages/conversationViewer.css",
    "components/map/mapPage.css",
    "components/nomadnetwork/nomadNetworkPage.css",
];

const CONFLICT_PAIRS = [
    ["flex-row", "flex-col"],
    ["items-start", "items-end"],
    ["justify-start", "justify-end"],
    ["overflow-hidden", "overflow-visible"],
    ["w-full", "w-auto"],
    ["p-2", "p-4"],
    ["gap-2", "gap-3"],
    ["text-sem-fg", "text-sem-fg-muted"],
    ["text-white", "text-sem-fg"],
    ["bg-sem-surface", "bg-sem-surface-muted"],
];

function walk(dir, out = []) {
    if (!statSync(dir, { throwIfNoEntry: false })) {
        return out;
    }
    for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        const st = statSync(full);
        if (st.isDirectory()) {
            walk(full, out);
            continue;
        }
        if (/\.(vue|css)$/.test(name)) {
            out.push(full);
        }
    }
    return out;
}

function scopedFiles() {
    const files = [];
    for (const dir of SCOPED_DIRS) {
        walk(join(FRONTEND, dir), files);
    }
    for (const rel of SCOPED_FILES) {
        const full = join(FRONTEND, rel);
        if (statSync(full, { throwIfNoEntry: false })) {
            files.push(full);
        }
    }
    return [...new Set(files)];
}

function read(rel) {
    return readFileSync(join(FRONTEND, rel), "utf8");
}

function classAttrs(src) {
    const out = [];
    const re = /\bclass\s*=\s*"([^"]*)"/g;
    let match;
    while ((match = re.exec(src))) {
        const value = match[1];
        if (value.includes("?") || value.includes("===") || value.includes("&&") || value.includes(":")) {
            continue;
        }
        out.push({
            value,
            tokens: value.split(/\s+/).filter(Boolean),
            line: src.slice(0, match.index).split("\n").length,
        });
    }
    return out;
}

describe("UI alignment metrics", () => {
    const files = scopedFiles();

    it("rejects duplicate utility tokens in static class attributes", () => {
        const hits = [];
        for (const file of files) {
            const src = readFileSync(file, "utf8");
            for (const attr of classAttrs(src)) {
                const seen = new Map();
                for (const token of attr.tokens) {
                    seen.set(token, (seen.get(token) || 0) + 1);
                }
                const dups = [...seen.entries()].filter(([, n]) => n > 1).map(([token]) => token);
                if (dups.length) {
                    hits.push(`${relative(ROOT, file)}:${attr.line} ${dups.join(",")}`);
                }
            }
        }
        expect(hits).toEqual([]);
    });

    it("rejects contradictory spacing and color utilities in the same class list", () => {
        const hits = [];
        for (const file of files) {
            const src = readFileSync(file, "utf8");
            for (const attr of classAttrs(src)) {
                for (const [a, b] of CONFLICT_PAIRS) {
                    if (attr.tokens.includes(a) && attr.tokens.includes(b)) {
                        hits.push(`${relative(ROOT, file)}:${attr.line} ${a}+${b}`);
                    }
                }
            }
        }
        expect(hits).toEqual([]);
    });

    it("keeps min-w-0 on truncating flex children in shell and list rows", () => {
        const contracts = [
            ["components/SidebarLink.vue", "min-w-0 w-full items-center truncate"],
            ["components/layout/AppSidebarNav.vue", "min-w-0 flex-1 truncate text-left"],
            ["components/layout/AppSidebarClassicFooter.vue", "min-w-0 flex-1 truncate"],
            ["components/layout/AppSidebarAccountFooter.vue", "min-w-0 truncate text-sm font-semibold"],
            ["components/messages/MessagesSidebarFolders.vue", "min-w-0 truncate flex-1"],
            ["components/messages/SidebarFilterBar.vue", "min-w-0 flex-1 truncate text-left"],
            ["components/map/MapPage.vue", "min-w-0 truncate text-lg"],
            ["components/relay/RelayConversationHeader.vue", "min-w-0 font-semibold truncate"],
            ["components/relay/RelayHubSidebar.vue", "min-w-0 font-semibold truncate"],
            ["components/settings/LanAccessSettingsCard.vue", "min-w-0 flex-1 truncate"],
        ];
        for (const [rel, needle] of contracts) {
            expect(read(rel), rel).toContain(needle);
        }
    });

    it("keeps shrink-0 on icon-bearing rows and header controls", () => {
        const header = read("components/app/AppHeaderToolbar.vue");
        expect(header).toContain("size-5 shrink-0");
        expect(header).not.toContain('class="w-5 h-5"');
        expect(header).toContain("inline-flex items-center justify-center rounded-full p-1.5");
        expect(header).toContain("flex items-center gap-1.5");

        const sidebar = read("components/SidebarLink.vue");
        expect(sidebar).toContain("inline-flex shrink-0 items-center justify-center");
        expect(sidebar).not.toContain("-translate-y-px");

        const folders = read("components/messages/MessagesSidebarFolders.vue");
        expect(folders).toContain('icon-name="inbox-outline" class="size-4 shrink-0"');
        expect(folders).toContain('icon-name="folder" class="size-4 shrink-0"');

        const tutorial = read("components/tutorial/TutorialFooterNav.vue");
        expect(tutorial).toContain('icon-name="arrow-left" class="size-4 shrink-0"');
        expect(tutorial).toContain('icon-name="arrow-right" class="size-4 shrink-0"');
    });

    it("uses consistent spacing tokens on shared chrome", () => {
        const header = read("components/app/AppHeaderToolbar.vue");
        expect(header).toContain("min-h-12 sm:min-h-14");
        expect(header).toContain("gap-1");
        expect(header).toContain("items-center");

        const settings = read("components/settings/settingsPage.css");
        expect(settings).toContain("gap-3");
        expect(settings).toContain("min-w-0");
        expect(settings).not.toContain("dark:border-sem-info");
        expect(settings).not.toContain("dark:bg-sem-info/15");

        const tutorial = read("components/tutorialModal.css");
        expect(tutorial).toContain("gap-2");
        expect(tutorial).toContain("items-center");
        expect(tutorial).toContain("shrink-0");

        const viewer = read("components/messages/conversationViewer.css");
        expect(viewer).toContain("min-w-0 flex-1");
        expect(viewer).toContain("shrink-0 overflow-hidden");
        expect(viewer).toContain("50dvh");
    });

    it("keeps layout contracts for header wrap, sidebar overflow, and settings scroll", () => {
        const toolbar = read("components/app/AppHeaderToolbar.vue");
        expect(toolbar).toContain("flex-wrap");
        expect(toolbar).toContain("sm:flex-nowrap");
        expect(toolbar).toContain("min-w-0");

        const shell = read("components/app/AppSidebarShell.vue");
        expect(shell).toContain("min-w-0 flex-1");
        expect(shell).toContain("overflow-y-auto");

        const settings = read("components/settings/SettingsPage.vue");
        expect(settings).toContain("overflow-x-hidden");
        expect(settings).toContain("min-w-0");
        expect(settings).toContain("pb-[max(1.5rem,env(safe-area-inset-bottom))]");

        const main = read("components/app/AppMainContent.vue");
        expect(main).toContain("min-w-0");
        expect(main).toContain("overflow-hidden");
    });

    it("does not leave empty style blocks or unfinished translate hacks in scoped files", () => {
        const hits = [];
        for (const file of files) {
            const src = readFileSync(file, "utf8");
            if (/<style(?![^>]*\bsrc=)[^>]*>\s*<\/style>/.test(src)) {
                hits.push(`${relative(ROOT, file)} empty style`);
            }
            if (src.includes("-translate-y-px")) {
                hits.push(`${relative(ROOT, file)} translate-y-px`);
            }
        }
        expect(hits).toEqual([]);
    });

    it("pairs surface backgrounds with readable foreground tokens", () => {
        const hits = [];
        for (const file of files) {
            const src = readFileSync(file, "utf8");
            const lines = src.split("\n");
            lines.forEach((line, idx) => {
                const tokens = line.split(/[\s"'`]+/);
                const hasSurfaceBg = tokens.some(
                    (token) => token === "bg-sem-surface" || token.startsWith("bg-sem-surface/")
                );
                const hasWhiteText = tokens.includes("text-white");
                if (hasWhiteText && hasSurfaceBg) {
                    hits.push(`${relative(ROOT, file)}:${idx + 1}`);
                }
            });
        }
        expect(hits).toEqual([]);
        expect(read("components/call/audio/RingtoneEditor.vue")).toContain("bg-sem-action-primary");
        expect(read("components/map/MapTileConnectivityBanner.vue")).toContain("text-sem-fg");
        expect(read("components/layout/AppSidebarClassicFooter.vue")).toContain("text-sem-fg");
        expect(read("components/layout/AppSidebarClassicFooter.vue")).not.toContain("dark:text-white");
        expect(read("components/interfaces/InterfacesPage.vue")).toContain("bg-sem-action-warning");
        expect(read("components/interfaces/AddInterfaceI2pFields.vue")).toContain("text-sem-info");
        expect(read("components/interfaces/AddInterfaceI2pFields.vue")).not.toContain("text-blue-800");
        expect(read("components/settings/sections/UpdatesSettingsSection.vue")).toContain(
            "bg-sem-action-success text-sem-action-success-text"
        );
    });

    it("keeps docs and tools surface controls readable in light mode", () => {
        const hits = [];
        for (const dir of ["components/docs", "components/tools"]) {
            for (const file of walk(join(FRONTEND, dir))) {
                const src = readFileSync(file, "utf8");
                src.split("\n").forEach((line, idx) => {
                    const tokens = line.split(/[\s"'`]+/);
                    const hasSurfaceBg = tokens.some(
                        (token) => token === "bg-sem-surface" || token.startsWith("bg-sem-surface/")
                    );
                    if (tokens.includes("text-white") && hasSurfaceBg) {
                        hits.push(`${relative(ROOT, file)}:${idx + 1}`);
                    }
                });
            }
        }
        expect(hits).toEqual([]);
        expect(read("components/docs/DocsPage.vue")).toContain("bg-sem-action-primary text-sem-action-primary-text");
        expect(read("components/tools/RNPathPage.vue")).toContain("bg-sem-action-danger text-sem-action-danger-text");
        expect(read("components/tools/SieveFiltersPage.vue")).toContain(
            "bg-sem-action-primary text-sem-action-primary-text"
        );
        expect(read("components/tools/RNPathTracePage.vue")).toContain("bg-sem-surface text-sem-fg");
    });
});
