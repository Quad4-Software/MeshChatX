import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function readFrontendFile(relativePath) {
    return readFileSync(join(process.cwd(), "meshchatx/src/frontend", relativePath), "utf8");
}

describe("tutorial modal stylesheet ownership", () => {
    it("loads tutorialModal.css unscoped so tutorial child components inherit it", () => {
        const component = readFrontendFile("components/TutorialModal.vue");
        expect(component).toContain('<style src="./tutorialModal.css"></style>');
        expect(component).not.toContain('<style scoped src="./tutorialModal.css"></style>');
    });

    it("keeps shared tutorial selectors unscoped and tutorial-namespaced", () => {
        const css = readFrontendFile("components/tutorialModal.css");
        expect(css).not.toContain(":deep(");
        expect(css).toContain(".tutorial-action-btn");
        expect(css).toContain(".tutorial-choice");
        expect(css).not.toMatch(/^\.fade-slide/m);
    });
});
