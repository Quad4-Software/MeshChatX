// SPDX-License-Identifier: 0BSD

import { describe, it, expect, vi, beforeEach } from "vitest";
import { useAppProtocolLinks } from "../../meshchatx/src/frontend/components/app/useAppProtocolLinks.js";

describe("useAppProtocolLinks", () => {
    const router = { push: vi.fn() };
    const t = (key) => key;

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("does not router.push for rns links with a non-hex 32-char token", () => {
        const { handleProtocolLink } = useAppProtocolLinks({ router, t });
        handleProtocolLink(`rns://${"z".repeat(32)}`);
        expect(router.push).not.toHaveBeenCalled();
    });

    it("router.push for valid 32-char hex rns hash", () => {
        const hash = "eea3d09f02143e157b3dae83060ee843";
        const { handleProtocolLink } = useAppProtocolLinks({ router, t });
        handleProtocolLink(`rns://${hash}`);
        expect(router.push).toHaveBeenCalledWith({
            name: "messages",
            params: { destinationHash: hash },
        });
    });
});
