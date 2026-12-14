// SPDX-License-Identifier: 0BSD

import { describe, it, expect, vi, beforeEach } from "vitest";
import { handleLxmIngestUriResult } from "../../meshchatx/src/frontend/js/ingestUriResultNavigation.js";
import ToastUtils from "../../meshchatx/src/frontend/js/ToastUtils";
import { dispatchAppProtocolLink, mountAppShell } from "./testI18n.js";

vi.mock("../../meshchatx/src/frontend/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
        info: vi.fn(),
        warning: vi.fn(),
    },
}));

describe("meshchatx://docs deep links (security / fuzz)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("routes only hostname docs, not docs- prefix spoof", async () => {
        const { wrapper, push } = await mountAppShell();
        dispatchAppProtocolLink("meshchatx://docs-foo?reticulum=evil");
        expect(push).not.toHaveBeenCalled();
        wrapper.unmount();
    });

    it("accepts meshchat alias and path-style manual path", async () => {
        const { wrapper, push } = await mountAppShell();
        dispatchAppProtocolLink("meshchat://docs/manual/interfaces.html");
        expect(push).toHaveBeenCalledWith({
            name: "documentation",
            query: { reticulum: encodeURIComponent("manual/interfaces.html") },
        });
        wrapper.unmount();
    });

    it("passes XSS-shaped reticulum through encodeURIComponent only (opaque to router)", async () => {
        const { wrapper, push } = await mountAppShell();
        const malicious = "<script>alert(1)</script>";
        dispatchAppProtocolLink(`meshchatx://docs?reticulum=${encodeURIComponent(malicious)}`);
        expect(push).toHaveBeenCalledWith({
            name: "documentation",
            query: { reticulum: encodeURIComponent(malicious) },
        });
        wrapper.unmount();
    });

    it("does not treat javascript: prefix as docs link", async () => {
        const { wrapper, push } = await mountAppShell();
        dispatchAppProtocolLink("javascript:meshchatx://docs?reticulum=x");
        expect(push).not.toHaveBeenCalledWith(expect.objectContaining({ name: "documentation" }));
        wrapper.unmount();
    });

    it("fuzz random query tails without throwing", async () => {
        const { wrapper } = await mountAppShell();
        for (let i = 0; i < 40; i++) {
            const tail = `x=${encodeURIComponent(`${i}\u0000<script>`)}`;
            expect(() => dispatchAppProtocolLink(`meshchatx://docs?${tail}`)).not.toThrow();
        }
        wrapper.unmount();
    });

    it("onWebsocketMessage docs_view navigates like handleProtocolLink", async () => {
        const push = vi.fn().mockResolvedValue(undefined);
        const handled = await handleLxmIngestUriResult(
            {
                type: "lxm.ingest_uri.result",
                status: "success",
                ingest_type: "docs_view",
                message: "Opening documentation.",
                docs_query: { reticulum: "manual/interfaces.html#x" },
            },
            { router: { push }, toast: ToastUtils }
        );
        expect(handled).toBe(true);
        expect(push).toHaveBeenCalledWith({
            name: "documentation",
            query: { reticulum: encodeURIComponent("manual/interfaces.html#x") },
        });
        expect(ToastUtils.info).toHaveBeenCalled();
    });

    it("onWebsocketMessage docs_view without docs_query opens documentation index", async () => {
        const push = vi.fn().mockResolvedValue(undefined);
        const handled = await handleLxmIngestUriResult(
            {
                type: "lxm.ingest_uri.result",
                status: "success",
                ingest_type: "docs_view",
                message: "Opening documentation.",
            },
            { router: { push }, toast: ToastUtils }
        );
        expect(handled).toBe(true);
        expect(push).toHaveBeenCalledWith({ name: "documentation" });
    });
});
