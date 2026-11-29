import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { callGeoJsJson } from "../../meshchatx/src/frontend/js/geoCoordsJs.js";

// Fixture generated from the Go geo-wasm packages (geoparse/mgrs/olc) by a
// throwaway oracle program. The pure JS engine must reproduce it exactly
// (strings) or within float noise (numbers).
const fixturePath = path.join(__dirname, "fixtures", "geo-oracle.json");
const cases = JSON.parse(readFileSync(fixturePath, "utf-8"));

const NUMERIC_KEY_TOLERANCES = [
    [/^(lat|lon|latLo|lngLo|latHi|lngHi)$/, 1e-6],
    [/^(easting|northing)$/, 1e-3],
];

function compareValues(expected, actual, keyPath, errs) {
    if (typeof expected === "number" && typeof actual === "number") {
        const key = keyPath[keyPath.length - 1];
        let tol = 1e-9;
        for (const [re, t] of NUMERIC_KEY_TOLERANCES) {
            if (re.test(key)) {
                tol = t;
                break;
            }
        }
        if (Math.abs(expected - actual) > tol) {
            errs.push(`${keyPath.join(".")}: expected ${expected}, got ${actual}`);
        }
        return;
    }
    if (expected !== null && typeof expected === "object") {
        if (actual === null || typeof actual !== "object") {
            errs.push(`${keyPath.join(".")}: expected object, got ${JSON.stringify(actual)}`);
            return;
        }
        for (const k of Object.keys(expected)) {
            if (!(k in actual)) {
                errs.push(`${keyPath.join(".")}: missing key ${k}`);
                continue;
            }
            compareValues(expected[k], actual[k], [...keyPath, k], errs);
        }
        return;
    }
    if (expected !== actual) {
        errs.push(`${keyPath.join(".")}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    }
}

describe("geoCoordsJs oracle parity with Go geo-wasm", () => {
    it("fixture covers a diverse case set", () => {
        expect(cases.length).toBeGreaterThanOrEqual(150);
        const ops = new Set(cases.map((c) => c.op));
        expect(ops.has("meshchatxGeoFormat")).toBe(true);
        expect(ops.has("meshchatxGeoParse")).toBe(true);
        expect(ops.has("meshchatxGeoLatLonToGrid")).toBe(true);
    });

    for (const c of cases) {
        it(`matches Go for ${c.name} (${c.op})`, () => {
            const actual = callGeoJsJson(c.op, c.payload);
            expect(actual, `no result for ${c.op}`).not.toBeNull();
            const errs = [];
            compareValues(c.result, actual, [c.name], errs);
            expect(errs).toEqual([]);
        });
    }
});

describe("geoCoordsJs engine internals", () => {
    it("returns null for unknown export names", () => {
        expect(callGeoJsJson("meshchatxGeoNope", {})).toBeNull();
    });

    it("Norway zone exception: lat 56-64 lon 3-12 uses zone 32", () => {
        const res = callGeoJsJson("meshchatxGeoLatLonToGrid", { lat: 60.5, lon: 6.0 });
        expect(res.ok).toBe(true);
        expect(res.zone).toBe(32);
    });

    it("Svalbard band X uses odd zones", () => {
        const res = callGeoJsJson("meshchatxGeoLatLonToGrid", { lat: 78.2, lon: 15.6 });
        expect(res.ok).toBe(true);
        expect(res.zone % 2).toBe(1);
    });

    it("polar latitudes fall into UPS zone 0", () => {
        const north = callGeoJsJson("meshchatxGeoLatLonToGrid", { lat: 85, lon: 0 });
        expect(north.zone).toBe(0);
        expect(north.north).toBe(true);
        const south = callGeoJsJson("meshchatxGeoLatLonToGrid", { lat: -85, lon: 0 });
        expect(south.zone).toBe(0);
        expect(south.north).toBe(false);
    });

    it("mgrs decode round-trips encode output", () => {
        const enc = callGeoJsJson("meshchatxGeoMgrsEncode", { lat: 35.6895, lon: 139.6917, digitPairs: 5 });
        expect(enc.ok).toBe(true);
        const dec = callGeoJsJson("meshchatxGeoMgrsDecode", { reference: enc.compact, centerCell: true });
        expect(dec.ok).toBe(true);
        expect(dec.lat).toBeCloseTo(35.6895, 4);
        expect(dec.lon).toBeCloseTo(139.6917, 4);
    });
});
