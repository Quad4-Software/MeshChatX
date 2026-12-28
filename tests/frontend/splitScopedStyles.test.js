import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function readFrontendFile(relativePath) {
    return readFileSync(join(process.cwd(), "meshchatx/src/frontend", relativePath), "utf8");
}

describe("split component scoped styles", () => {
    it("loads conversationViewer.css unscoped and uses plain descendant selectors", () => {
        const component = readFrontendFile("components/messages/ConversationViewerLayout.vue");
        const css = readFrontendFile("components/messages/conversationViewer.css");

        expect(component).toContain('<style src="./conversationViewer.css"></style>');
        expect(component).not.toContain('<style scoped src="./conversationViewer.css"></style>');
        expect(css).not.toContain(":deep(");
        expect(css).toContain(".markdown-content p");
        expect(css).toContain(".markdown-content--outbound-theme a");
        expect(css).toContain(".attachment-card");
        expect(css).toContain(".attachment-chip");
        expect(css).toContain(".compose-emoji-picker");
        expect(css).toContain(".audio-controls-light");
        expect(css).toContain(".audio-controls-dark");
        expect(css).toContain(".scroll-fab-enter-active");
        expect(css).toContain(".reaction-emoji-picker");
    });

    it("uses deep selectors for split about and archive children", () => {
        const about = readFrontendFile("components/about/AboutPage.vue");
        expect(about).toContain(":deep(.about-section)");
        expect(about).toContain(":deep(.about-action-btn)");

        const archives = readFrontendFile("components/archives/ArchivesPage.vue");
        expect(archives).toContain(":deep(.archive-card-preview)");
    });

    it("uses deep selectors for split add-interface fields", () => {
        const page = readFrontendFile("components/interfaces/AddInterfacePage.vue");
        expect(page).toContain(":deep(.glass-card)");
        expect(page).toContain(":deep(.input-field)");
        expect(page).toContain(":deep(.glass-label)");
        expect(page).toContain(":deep(.glass-field)");
    });

    it("uses deep selectors for split interface page sections", () => {
        const page = readFrontendFile("components/interfaces/InterfacesPage.vue");
        expect(page).toContain(":deep(.interfaces-section)");
        expect(page).toContain(":deep(.interfaces-section--hero)");
        expect(page).toContain(":deep(.interfaces-subpanel)");
    });

    it("shares interface card primitives without breaking standalone Interface rendering", () => {
        const shared = readFrontendFile("components/interfaces/interfaceCard.css");
        const configured = readFrontendFile("components/interfaces/Interface.vue");
        const discovered = readFrontendFile("components/interfaces/InterfacesDiscoveredGrid.vue");

        for (const selector of [".interface-card", ".interface-card__icon", ".type-chip", ".stat-chip"]) {
            expect(shared).toContain(selector);
        }
        expect(configured).toContain('<style scoped src="./interfaceCard.css"></style>');
        expect(discovered).toContain('<style scoped src="./interfaceCard.css"></style>');
    });

    it("uses deep selectors for map overlay classes", () => {
        const css = readFrontendFile("components/map/mapPage.css");
        expect(css).toContain(":deep(.cursor-crosshair)");
        expect(css).toContain(":deep(.animate-slide-up)");
        expect(css).toContain(":deep(.animate-fade-in)");
    });

    it("uses deep selectors for split nomad sidebar empty states", () => {
        const sidebar = readFrontendFile("components/nomadnetwork/NomadNetworkSidebar.vue");
        expect(sidebar).toContain(":deep(.empty-state)");
        expect(sidebar).toContain(":deep(.empty-state--compact)");
        expect(sidebar).toContain(":deep(.empty-state--panel)");
    });
});
