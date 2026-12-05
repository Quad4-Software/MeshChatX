import { readFileSync } from "fs";
import { join } from "path";
import { describe, it, expect } from "vitest";

const root = process.cwd();

describe("conversation peer header narrow containment", () => {
    it("destination hash can shrink so truncation applies on narrow widths", () => {
        const src = readFileSync(
            join(root, "meshchatx/src/frontend/components/messages/ConversationPeerHeader.vue"),
            "utf8"
        );
        // The hash line pairs truncate with shrink-0 and drops its width cap
        // at sm, so at tablet width the full hash plus signal metrics force
        // the header 70+ px past its box. Truncation only works when the flex
        // item is allowed to shrink.
        const hashLine = src.match(/<div\s+class="cursor-pointer hover:text-sem-accent[^"]*"/);
        expect(hashLine, "hash element found").toBeTruthy();
        expect(hashLine[0]).not.toContain("shrink-0");
    });
});
