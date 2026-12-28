import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const MAX_SOURCE_LINES = 1500;
const SOURCE_SUFFIXES = new Set([".py", ".vue", ".js", ".ts", ".java", ".go"]);
const SKIP_DIR_NAMES = new Set([
    ".git",
    ".local",
    ".venv",
    "__pycache__",
    "bin",
    "build",
    "codec2-emscripten",
    "libs",
    "node_modules",
    "public",
    "vendor",
]);
const SCAN_ROOTS = ["meshchatx", "scripts", "android/app/src/main/java", "desktop"];

function collectSourceFiles(dir, out) {
    for (const entry of readdirSync(dir)) {
        if (SKIP_DIR_NAMES.has(entry)) {
            continue;
        }
        const full = path.join(dir, entry);
        const stat = statSync(full);
        if (stat.isDirectory()) {
            collectSourceFiles(full, out);
            continue;
        }
        if (SOURCE_SUFFIXES.has(path.extname(entry))) {
            out.push(full);
        }
    }
}

function lineCount(filePath) {
    const text = readFileSync(filePath, "utf8");
    if (text.length === 0) {
        return 0;
    }
    return text.split(/\r?\n/).length - (text.endsWith("\n") ? 1 : 0);
}

describe("source line limit", () => {
    it("keeps first-party source files at or under 1500 lines", () => {
        const files = [];
        for (const root of SCAN_ROOTS) {
            collectSourceFiles(path.join(process.cwd(), root), files);
        }
        const oversized = files
            .map((filePath) => ({
                filePath: path.relative(process.cwd(), filePath),
                lines: lineCount(filePath),
            }))
            .filter((entry) => entry.lines > MAX_SOURCE_LINES)
            .map((entry) => `${entry.filePath}: ${entry.lines}`);
        expect(oversized).toEqual([]);
    });
});
