import { describe, it, expect, vi } from "vitest";
import {
    buildNominatimSearchUrl,
    buildGeocoderSearchUrl,
    buildGeocoderReverseUrl,
    parseGeocoderResponse,
    normalizeHttpBaseUrl,
    fetchTileBlobWithRetry,
    fetchJsonWithRetry,
    TILE_FETCH_TIMEOUT_MS,
    neighborTileCoords,
    expandTileUrl,
    resolveTileJsonTileUrls,
} from "@/js/mapTileNetwork";

describe("mapTileNetwork", () => {
    describe("normalizeHttpBaseUrl", () => {
        it("strips trailing slash", () => {
            expect(normalizeHttpBaseUrl("http://127.0.0.1:8080/nominatim/")).toBe("http://127.0.0.1:8080/nominatim");
        });
    });

    describe("buildGeocoderSearchUrl", () => {
        it("sends the old Nominatim default to the MeshChatX geocoder", () => {
            const u = buildNominatimSearchUrl("https://nominatim.openstreetmap.org", "Paris", 5);
            expect(u).toBe("https://geocoder.quad4.io/api?q=Paris&limit=5");
        });

        it("supports a custom local geocoder base", () => {
            const u = buildGeocoderSearchUrl("http://192.168.44.1:3000/", "camp", 10);
            expect(u.startsWith("http://192.168.44.1:3000/api?")).toBe(true);
            expect(u).toContain("q=camp");
        });

        it("biases the search with lat, lon, and zoom", () => {
            const u = buildGeocoderSearchUrl("https://geocoder.quad4.io", "Eiffel Tower", {
                limit: 3,
                lat: 48.8584,
                lon: 2.2945,
                zoom: 12,
            });
            expect(u).toContain("q=Eiffel+Tower");
            expect(u).toContain("limit=3");
            expect(u).toContain("lat=48.8584");
            expect(u).toContain("lon=2.2945");
            expect(u).toContain("zoom=12");
        });

        it("encodes query parameters safely", () => {
            const u = buildGeocoderSearchUrl("http://localhost/nom", "a&b=c", 10);
            expect(u).toContain(encodeURIComponent("a&b=c"));
            expect(u).not.toContain("a&b=c&");
        });

        it("builds a reverse lookup", () => {
            const u = buildGeocoderReverseUrl("https://geocoder.quad4.io/", 48.2082, 16.3738, 1);
            expect(u).toBe("https://geocoder.quad4.io/reverse?lat=48.2082&lon=16.3738&limit=1");
        });
    });

    describe("parseGeocoderResponse", () => {
        it("reads a Photon feature and turns extent into a south-north-west-east box", () => {
            const places = parseGeocoderResponse({
                features: [
                    {
                        geometry: { coordinates: [2.2945, 48.85826] },
                        properties: {
                            name: "Tour Eiffel",
                            housenumber: "5",
                            street: "Avenue Anatole France",
                            postcode: "75007",
                            city: "Paris",
                            country: "France",
                            osm_value: "tower",
                            extent: [2.29331, 48.85905, 2.29569, 48.85748],
                        },
                    },
                ],
            });
            expect(places).toHaveLength(1);
            expect(places[0].lon).toBeCloseTo(2.2945);
            expect(places[0].lat).toBeCloseTo(48.85826);
            expect(places[0].type).toBe("tower");
            expect(places[0].display_name).toContain("Tour Eiffel");
            expect(places[0].display_name).toContain("Paris");
            expect(places[0].boundingbox).toEqual(["48.85748", "48.85905", "2.29331", "2.29569"]);
        });

        it("still accepts a Nominatim result array", () => {
            const places = parseGeocoderResponse([{ display_name: "Result 1", type: "city", lat: "0", lon: "1" }]);
            expect(places[0].display_name).toBe("Result 1");
            expect(places[0].lat).toBe(0);
            expect(places[0].lon).toBe(1);
        });
    });

    describe("fetchTileBlobWithRetry", () => {
        it("returns blob on first successful response", async () => {
            const blob = new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" });
            global.fetch = vi.fn().mockResolvedValue({
                ok: true,
                blob: () => Promise.resolve(blob),
            });
            const r = await fetchTileBlobWithRetry("https://tile.example/0/0/0.png", {}, { retries: 0 });
            expect(r.ok).toBe(true);
            expect(r.blob).toBe(blob);
            expect(global.fetch).toHaveBeenCalledTimes(1);
            delete global.fetch;
        });

        it("retries after failure then succeeds", async () => {
            const blob = new Blob([], { type: "image/png" });
            global.fetch = vi
                .fn()
                .mockRejectedValueOnce(new TypeError("Failed to fetch"))
                .mockResolvedValueOnce({
                    ok: true,
                    blob: () => Promise.resolve(blob),
                });
            const r = await fetchTileBlobWithRetry(
                "https://tile.example/1/1/1.png",
                {},
                { retries: 2, retryBaseDelayMs: 0 }
            );
            expect(r.ok).toBe(true);
            expect(global.fetch).toHaveBeenCalledTimes(2);
            delete global.fetch;
        });

        it("returns ok false after exhausting retries", async () => {
            global.fetch = vi.fn().mockRejectedValue(new TypeError("network"));
            const r = await fetchTileBlobWithRetry(
                "https://tile.example/z/x/y.png",
                {},
                { retries: 1, retryBaseDelayMs: 0, timeoutMs: TILE_FETCH_TIMEOUT_MS }
            );
            expect(r.ok).toBe(false);
            expect(r.error).toBeDefined();
            delete global.fetch;
        });
    });

    describe("fetchJsonWithRetry", () => {
        it("returns response on HTTP 200", async () => {
            global.fetch = vi.fn().mockResolvedValue({
                ok: true,
                json: () => Promise.resolve([]),
            });
            const r = await fetchJsonWithRetry("http://127.0.0.1:9999/search?q=x", {}, { retries: 0 });
            expect(r.ok).toBe(true);
            expect(r.response.ok).toBe(true);
            delete global.fetch;
        });

        it("does not retry on HTTP 404", async () => {
            global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 404 });
            const r = await fetchJsonWithRetry("http://localhost/n/search", {}, { retries: 2, retryBaseDelayMs: 0 });
            expect(r.ok).toBe(false);
            expect(r.status).toBe(404);
            expect(global.fetch).toHaveBeenCalledTimes(1);
            delete global.fetch;
        });

        it("retries a busy geocoder using Retry-After", async () => {
            global.fetch = vi
                .fn()
                .mockResolvedValueOnce({
                    ok: false,
                    status: 503,
                    headers: { get: (name) => (name === "retry-after" ? "0" : null) },
                })
                .mockResolvedValueOnce({
                    ok: true,
                    json: () => Promise.resolve({ features: [] }),
                });
            const r = await fetchJsonWithRetry(
                "https://geocoder.quad4.io/api?q=x",
                {},
                { retries: 1, retryBaseDelayMs: 0 }
            );
            expect(r.ok).toBe(true);
            expect(global.fetch).toHaveBeenCalledTimes(2);
            delete global.fetch;
        });
    });

    describe("tile URL helpers", () => {
        it("uses an 8s tile fetch timeout", () => {
            expect(TILE_FETCH_TIMEOUT_MS).toBe(8000);
        });

        it("expands z/x/y placeholders", () => {
            expect(expandTileUrl("https://t.example/{z}/{x}/{y}.png", 3, 1, 2)).toBe("https://t.example/3/1/2.png");
        });

        it("returns a 3x3 neighbor ring around the center tile", () => {
            const tiles = neighborTileCoords(0, 0, 4, 1);
            expect(tiles).toHaveLength(9);
            expect(tiles.every((t) => t.z === 4)).toBe(true);
        });
    });

    describe("resolveTileJsonTileUrls", () => {
        it("keeps absolute tile templates as-is", () => {
            const doc = { tiles: ["https://t.example/{z}/{x}/{y}.png"] };
            const out = resolveTileJsonTileUrls(doc, "https://srv.example/layer/tilejson.json");
            expect(out.tiles).toEqual(["https://t.example/{z}/{x}/{y}.png"]);
        });

        it("resolves root-relative and doc-relative tile templates", () => {
            const doc = { tiles: ["/{z}/{x}/{y}.png", "tiles/{z}/{x}/{y}.png"] };
            const out = resolveTileJsonTileUrls(doc, "https://srv.example/layer/tilejson.json");
            expect(out.tiles).toEqual([
                "https://srv.example/{z}/{x}/{y}.png",
                "https://srv.example/layer/tiles/{z}/{x}/{y}.png",
            ]);
        });

        it("converts leaflet placeholders inside tile templates", () => {
            const doc = { tiles: ["https://{s}.t.example/{z}/{x}/{y}{r}.png"] };
            const out = resolveTileJsonTileUrls(doc, "https://srv.example/doc.json");
            expect(out.tiles).toEqual(["https://{a-c}.t.example/{z}/{x}/{y}.png"]);
        });

        it("flips the y template for scheme:tms documents", () => {
            const doc = { scheme: "tms", tiles: ["https://t.example/{z}/{x}/{y}.png"] };
            const out = resolveTileJsonTileUrls(doc, "https://srv.example/doc.json");
            expect(out.tiles).toEqual(["https://t.example/{z}/{x}/{-y}.png"]);
        });

        it("passes non-array tiles and bad inputs through untouched", () => {
            expect(resolveTileJsonTileUrls({ name: "x" }, "https://a.example/doc.json")).toEqual({ name: "x" });
            expect(resolveTileJsonTileUrls(null, "https://a.example/doc.json")).toBeNull();
        });
    });
});
