// SPDX-License-Identifier: 0BSD

import { describe, it, expect, vi, beforeEach } from "vitest";
import { handleLxmIngestUriResult } from "../../meshchatx/src/frontend/js/ingestUriResultNavigation.js";
import WebSocketConnection from "../../meshchatx/src/frontend/js/WebSocketConnection";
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

vi.mock("../../meshchatx/src/frontend/js/WebSocketConnection", () => ({
    default: {
        send: vi.fn(),
        connect: vi.fn(),
        on: vi.fn(),
        off: vi.fn(),
        destroy: vi.fn(),
    },
}));

vi.mock("../../meshchatx/src/frontend/js/DialogUtils", () => ({
    default: {
        confirm: vi.fn(),
    },
}));

import DialogUtils from "../../meshchatx/src/frontend/js/DialogUtils";

const flushAsync = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("App.vue deep link protocol handling (security-oriented)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        DialogUtils.confirm.mockResolvedValue(true);
    });

    it("routes meshchatx://docs with reticulum query to documentation page", async () => {
        const { wrapper, push } = await mountAppShell();
        dispatchAppProtocolLink("meshchatx://docs?reticulum=" + encodeURIComponent("manual/interfaces.html#foo"));
        expect(push).toHaveBeenCalledWith({
            name: "documentation",
            query: {
                reticulum: encodeURIComponent("manual/interfaces.html#foo"),
            },
        });
        push.mockClear();
        dispatchAppProtocolLink("meshchat://docs?path=manual/index.html");
        expect(push).toHaveBeenCalledWith({
            name: "documentation",
            query: { reticulum: encodeURIComponent("manual/index.html") },
        });
        wrapper.unmount();
    });

    it("routes meshchatx://docs without query to documentation index", async () => {
        const { wrapper, push } = await mountAppShell();
        dispatchAppProtocolLink("meshchatx://docs");
        expect(push).toHaveBeenCalledWith({ name: "documentation" });
        wrapper.unmount();
    });

    it("sends map deep links to lxm.ingest_uri only after user confirms", async () => {
        const { wrapper } = await mountAppShell();
        vi.clearAllMocks();
        const uri = "meshchatx://map?lat=1&lon=2&z=4&label=" + encodeURIComponent("<img src=x onerror=alert(1)>");
        dispatchAppProtocolLink(uri);
        expect(DialogUtils.confirm).toHaveBeenCalledTimes(1);
        expect(DialogUtils.confirm.mock.calls[0][0]).toContain("Open this map link");
        expect(WebSocketConnection.send).not.toHaveBeenCalled();
        await flushAsync();
        expect(WebSocketConnection.send).toHaveBeenCalledTimes(1);
        const payload = JSON.parse(WebSocketConnection.send.mock.calls[0][0]);
        expect(payload.type).toBe("lxm.ingest_uri");
        expect(payload.uri).toBe(uri);
        wrapper.unmount();
    });

    it("does not router-push for meshchat map links (server resolves map_query)", async () => {
        const { wrapper, push } = await mountAppShell();
        dispatchAppProtocolLink("meshchatx://map?lat=0&lon=0&z=1");
        expect(push).not.toHaveBeenCalled();
        wrapper.unmount();
    });

    it("routes lxmf paper URIs through WebSocket ingest after confirm", async () => {
        const { wrapper } = await mountAppShell();
        vi.clearAllMocks();
        dispatchAppProtocolLink("lxmf://%3Cinjection%3E");
        expect(DialogUtils.confirm).toHaveBeenCalledTimes(1);
        await flushAsync();
        expect(WebSocketConnection.send).toHaveBeenCalled();
        const payload = JSON.parse(WebSocketConnection.send.mock.calls[0][0]);
        expect(payload.type).toBe("lxm.ingest_uri");
        wrapper.unmount();
    });

    it("drops deep-link ingest when the user cancels the confirm dialog", async () => {
        DialogUtils.confirm.mockResolvedValue(false);
        const { wrapper } = await mountAppShell();
        vi.clearAllMocks();
        dispatchAppProtocolLink("lxm://dGVzdA");
        dispatchAppProtocolLink("meshchatx://map?lat=1&lon=2");
        await flushAsync();
        expect(DialogUtils.confirm).toHaveBeenCalledTimes(2);
        expect(WebSocketConnection.send).not.toHaveBeenCalled();
        wrapper.unmount();
    });

    it("does not ask for confirmation on navigation-only deep links", async () => {
        const h = "a".repeat(32);
        const { wrapper } = await mountAppShell();
        vi.clearAllMocks();
        DialogUtils.confirm.mockResolvedValue(true);
        dispatchAppProtocolLink(`rns://${h}`);
        dispatchAppProtocolLink("meshchatx://app/messages");
        dispatchAppProtocolLink("meshchatx://docs");
        expect(DialogUtils.confirm).not.toHaveBeenCalled();
        expect(WebSocketConnection.send).not.toHaveBeenCalled();
        wrapper.unmount();
    });

    it("routes rns:// only when hash segment is exactly 32 hex chars", async () => {
        const { wrapper, push } = await mountAppShell();
        const h = "eea3d09f02143e157b3dae83060ee843";
        dispatchAppProtocolLink(`rns://${h}`);
        expect(push).toHaveBeenCalledWith({
            name: "messages",
            params: { destinationHash: h },
        });
        push.mockClear();
        dispatchAppProtocolLink(`rns://${"b".repeat(31)}`);
        expect(push).not.toHaveBeenCalled();
        dispatchAppProtocolLink(`rns://${"z".repeat(32)}`);
        expect(push).not.toHaveBeenCalled();
        wrapper.unmount();
    });

    it("onWebsocketMessage map_view passes label and layers as opaque query strings", async () => {
        const push = vi.fn().mockResolvedValue(undefined);
        const marker = "<svg/onload=alert(1)>";
        const handled = await handleLxmIngestUriResult(
            {
                type: "lxm.ingest_uri.result",
                status: "success",
                ingest_type: "map_view",
                message: "Opening map view.",
                map_query: {
                    lat: 3,
                    lon: 4,
                    zoom: 5,
                    layers: "discovered",
                    label: marker,
                },
            },
            { router: { push }, toast: ToastUtils }
        );
        expect(handled).toBe(true);
        expect(push).toHaveBeenCalledWith({
            name: "map",
            query: {
                lat: "3",
                lon: "4",
                zoom: "5",
                layers: "discovered",
                label: marker,
            },
        });
        expect(ToastUtils.info).toHaveBeenCalled();
    });

    it("opens a bare lxmf address link without a confirm dialog", async () => {
        const { wrapper, push } = await mountAppShell();
        dispatchAppProtocolLink("lxmf://" + "a".repeat(32));
        await Promise.resolve();
        expect(DialogUtils.confirm).not.toHaveBeenCalled();
        expect(push).toHaveBeenCalled();
        wrapper.unmount();
    });
});
