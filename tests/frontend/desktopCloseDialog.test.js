import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { describe, expect, it, vi } from "vitest";

const html = readFileSync("desktop/shell/close-dialog.html", "utf8");

describe("desktop close dialog", () => {
    it.each([
        ["dark", "1", "Minimize to tray", "background"],
        ["light", "0", "Minimize to taskbar", "minimize"],
    ])("offers the right action for theme=%s and tray=%s", (theme, tray, label, action) => {
        const windowResult = vi.fn();
        const { window } = new JSDOM(html, {
            url: `https://localhost/close-dialog.html?theme=${theme}&tray=${tray}`,
            runScripts: "dangerously",
            beforeParse(win) {
                win.desktop = { windowResult };
            },
        });
        try {
            const { document } = window;
            expect(document.documentElement.classList.contains("dark")).toBe(theme === "dark");
            expect(document.activeElement.id).toBe("btn-background");
            expect(document.activeElement.textContent).toContain(label);
            document.activeElement.click();
            expect(windowResult).toHaveBeenLastCalledWith("close-dialog", { action, remember: false });
            document.getElementById("remember").click();
            document.getElementById("btn-quit").click();
            expect(windowResult).toHaveBeenLastCalledWith("close-dialog", { action: "quit", remember: true });
            document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape" }));
            expect(windowResult).toHaveBeenLastCalledWith(
                "close-dialog",
                expect.objectContaining({ action: "cancel" })
            );
        } finally {
            window.close();
        }
    });
});
