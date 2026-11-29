import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
    isGeoWasmBundled,
    preloadGeoWasm,
    isGeoWasmReady,
    isGeoCoordsAvailable,
    getGeoWasmStatus,
    callGeoWasmJson,
    resetGeoWasmLoaderForTests,
} from "../../meshchatx/src/frontend/js/GeoWasmLoader.js";

describe("GeoWasmLoader", () => {
    beforeEach(() => {
        resetGeoWasmLoaderForTests();
        delete globalThis.__MESHCHATX_TEST_GEO_WASM_BUNDLED__;
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
        resetGeoWasmLoaderForTests();
    });

    it("reports bundled flag from test override", () => {
        globalThis.__MESHCHATX_TEST_GEO_WASM_BUNDLED__ = false;
        expect(isGeoWasmBundled()).toBe(false);
        globalThis.__MESHCHATX_TEST_GEO_WASM_BUNDLED__ = true;
        expect(isGeoWasmBundled()).toBe(true);
    });

    it("preloadGeoWasm resolves false when not bundled", async () => {
        globalThis.__MESHCHATX_TEST_GEO_WASM_BUNDLED__ = false;
        await expect(preloadGeoWasm()).resolves.toBe(false);
    });

    it("preloadGeoWasm resolves false when WebAssembly is unavailable", async () => {
        globalThis.__MESHCHATX_TEST_GEO_WASM_BUNDLED__ = true;
        vi.stubGlobal("WebAssembly", undefined);
        await expect(preloadGeoWasm()).resolves.toBe(false);
        expect(isGeoWasmReady()).toBe(false);
    });

    it("dedupes concurrent preloadGeoWasm into one load attempt (race)", async () => {
        globalThis.__MESHCHATX_TEST_GEO_WASM_BUNDLED__ = true;
        let fetchCalls = 0;
        globalThis.fetch = vi.fn(async () => {
            fetchCalls += 1;
            await new Promise((r) => setTimeout(r, 20));
            return { ok: false, status: 404 };
        });

        const [a, b, c] = await Promise.all([preloadGeoWasm(), preloadGeoWasm(), preloadGeoWasm()]);
        expect(a).toBe(false);
        expect(b).toBe(false);
        expect(c).toBe(false);
        // One shared instantiate path: integrity.json then abort, not 3x full fan-out.
        expect(fetchCalls).toBeLessThanOrEqual(2);
        expect(fetchCalls).toBeGreaterThanOrEqual(1);
    });

    it("callGeoWasmJson returns null for unknown export names", () => {
        expect(callGeoWasmJson("meshchatxGeoNoSuchExport", { text: "1,2" })).toBeNull();
    });

    it("callGeoWasmJson falls back to the JS engine when wasm exports are missing", () => {
        // No wasm exports registered: the pure JS engine must answer instead.
        const res = callGeoWasmJson("meshchatxGeoParse", { text: "1,2" });
        expect(res).not.toBeNull();
        expect(res.ok).toBe(true);
        expect(res.lat).toBeCloseTo(1, 6);
        expect(res.lon).toBeCloseTo(2, 6);
    });

    it("callGeoWasmJson prefers wasm exports when both engines exist", () => {
        globalThis.meshchatxGeoParse = () => JSON.stringify({ ok: true, lat: 9, lon: 9, kind: "wgs84" });
        const res = callGeoWasmJson("meshchatxGeoParse", { text: "1,2" });
        expect(res.lat).toBe(9);
    });

    it("isGeoCoordsAvailable is true through the JS engine even without wasm", () => {
        expect(isGeoWasmReady()).toBe(false);
        expect(isGeoCoordsAvailable()).toBe(true);
    });

    it("getGeoWasmStatus reports fallback-js with the recorded load error", async () => {
        globalThis.__MESHCHATX_TEST_GEO_WASM_BUNDLED__ = true;
        vi.stubGlobal("WebAssembly", undefined);
        await expect(preloadGeoWasm()).resolves.toBe(false);
        const status = getGeoWasmStatus();
        expect(status.state).toBe("fallback-js");
        expect(status.reason).toMatch(/WebAssembly is not available/);
    });

    it("getGeoWasmStatus records missing crypto.subtle as the failure reason", async () => {
        globalThis.__MESHCHATX_TEST_GEO_WASM_BUNDLED__ = true;
        const originalSubtle = globalThis.crypto?.subtle;
        vi.stubGlobal("crypto", { subtle: undefined });
        await expect(preloadGeoWasm()).resolves.toBe(false);
        const status = getGeoWasmStatus();
        expect(status.state).toBe("fallback-js");
        expect(status.reason).toMatch(/crypto\.subtle/);
        if (originalSubtle) {
            vi.stubGlobal("crypto", { subtle: originalSubtle });
        }
    });

    it("getGeoWasmStatus reports ready only when wasm exports exist", () => {
        expect(getGeoWasmStatus().state).toBe("fallback-js");
        globalThis.meshchatxGeoFormat = () => "{}";
        globalThis.meshchatxGeoParse = () => "{}";
        globalThis.meshchatxGeoLatLonToGrid = () => "{}";
        expect(getGeoWasmStatus().state).toBe("ready");
        expect(getGeoWasmStatus().reason).toBeNull();
    });

    it("callGeoWasmJson parses JSON string results", () => {
        globalThis.meshchatxGeoParse = () => JSON.stringify({ ok: true, lat: 1, lon: 2, kind: "wgs84" });
        expect(callGeoWasmJson("meshchatxGeoParse", { text: "1,2" })).toEqual({
            ok: true,
            lat: 1,
            lon: 2,
            kind: "wgs84",
        });
    });

    it("callGeoWasmJson returns error object from WASM ok:false", () => {
        globalThis.meshchatxGeoParse = () => ({ ok: false, error: "bad" });
        expect(callGeoWasmJson("meshchatxGeoParse", { text: "x" })).toEqual({ ok: false, error: "bad" });
    });

    it("removes stale wasm_exec script tag when Go is missing so retry can reinject", async () => {
        globalThis.__MESHCHATX_TEST_GEO_WASM_BUNDLED__ = true;
        const stale = document.createElement("script");
        stale.id = "meshchatx-geo-wasm-exec";
        document.head.appendChild(stale);
        delete globalThis.Go;

        let sawExecFetch = false;
        globalThis.fetch = vi.fn(async (url) => {
            const u = String(url);
            if (u.includes("integrity.json")) {
                return {
                    ok: true,
                    json: async () => ({
                        wasm: "sha384-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
                        wasmExec:
                            "sha384-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
                    }),
                };
            }
            if (u.includes("wasm_exec.js")) {
                sawExecFetch = true;
                // Fail after proving we attempted reinject (SRI will fail or we abort).
                return { ok: false, status: 404 };
            }
            return { ok: false, status: 404 };
        });

        await expect(preloadGeoWasm()).resolves.toBe(false);
        expect(sawExecFetch).toBe(true);
        // Stale node was removed. Failed inject should not leave a blocking tag without Go.
        const leftover = document.getElementById("meshchatx-geo-wasm-exec");
        expect(leftover === null || typeof globalThis.Go !== "undefined").toBe(true);
    });
});
