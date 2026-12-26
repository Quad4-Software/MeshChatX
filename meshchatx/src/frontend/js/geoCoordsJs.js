// SPDX-License-Identifier: 0BSD

// Pure JS port of the geo-wasm Go module (MGRS/UTM/UPS/OLC + geoparse).
// Same result shapes as the wasm JSON exports so callers can use either
// engine interchangeably. Used as a fallback when WebAssembly cannot load.

import {
    DefaultDigitPairs,
    gridToLatLon,
    latLonToGrid,
    mgrsDecode,
    mgrsEncode,
    mgrsFormatSpaced,
} from "./geoCoordsMgrs.js";
import {
    areaCenter,
    olcDecode,
    olcEncode,
    olcIsFull,
    olcIsShort,
    olcIsValid,
    olcRecoverNearest,
    olcShorten,
} from "./geoCoordsOlc.js";
import { geoFormat, geoParse } from "./geoCoordsParse.js";

// ---------------------------------------------------------------------------
// wasm-export-compatible dispatchers. Each takes the same payload object as
// the wasm JSON exports and returns the same parsed result object.

function errResult(e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
}

export function jsGeoLatLonToGrid(payload) {
    try {
        const g = latLonToGrid(Number(payload.lat), Number(payload.lon));
        return { ok: true, zone: g.zone, north: g.north, easting: g.easting, northing: g.northing };
    } catch (e) {
        return errResult(e);
    }
}

export function jsGeoGridToLatLon(payload) {
    try {
        const pt = gridToLatLon({
            zone: Number(payload.zone),
            north: Boolean(payload.north),
            easting: Number(payload.easting),
            northing: Number(payload.northing),
        });
        return { ok: true, lat: pt.lat, lon: pt.lon };
    } catch (e) {
        return errResult(e);
    }
}

export function jsGeoMgrsEncode(payload) {
    try {
        let dp = Number(payload.digitPairs) || 0;
        if (dp <= 0) {
            dp = DefaultDigitPairs;
        }
        const ref = mgrsEncode(Number(payload.lat), Number(payload.lon), dp);
        let spaced;
        try {
            spaced = mgrsFormatSpaced(ref);
        } catch {
            spaced = ref;
        }
        return { ok: true, compact: ref, spaced };
    } catch (e) {
        return errResult(e);
    }
}

export function jsGeoMgrsDecode(payload) {
    try {
        const pt = mgrsDecode(String(payload.reference ?? ""), Boolean(payload.centerCell));
        return { ok: true, lat: pt.lat, lon: pt.lon };
    } catch (e) {
        return errResult(e);
    }
}

export function jsGeoMgrsFormatSpaced(payload) {
    try {
        return { ok: true, spaced: mgrsFormatSpaced(String(payload.reference ?? "")) };
    } catch (e) {
        return errResult(e);
    }
}

export function jsGeoOlcEncode(payload) {
    try {
        let cl = Number(payload.codeLen) || 0;
        if (cl <= 0) {
            cl = 10;
        }
        return { ok: true, code: olcEncode(Number(payload.lat), Number(payload.lon), cl) };
    } catch (e) {
        return errResult(e);
    }
}

export function jsGeoOlcDecode(payload) {
    try {
        const area = olcDecode(String(payload.code ?? ""));
        const [lat, lon] = areaCenter(area);
        return {
            ok: true,
            lat,
            lon,
            latLo: area.latLo,
            lngLo: area.lngLo,
            latHi: area.latHi,
            lngHi: area.lngHi,
            len: area.len,
        };
    } catch (e) {
        return errResult(e);
    }
}

export function jsGeoOlcShorten(payload) {
    try {
        const short = olcShorten(String(payload.code ?? ""), Number(payload.lat), Number(payload.lon));
        return { ok: true, code: short };
    } catch (e) {
        return errResult(e);
    }
}

export function jsGeoOlcRecoverNearest(payload) {
    try {
        const full = olcRecoverNearest(String(payload.code ?? ""), Number(payload.lat), Number(payload.lon));
        const area = olcDecode(full);
        const [lat, lon] = areaCenter(area);
        return { ok: true, code: full, lat, lon };
    } catch (e) {
        return errResult(e);
    }
}

export function jsGeoOlcIsValid(payload) {
    try {
        const code = String(payload.code ?? "");
        return { ok: true, valid: olcIsValid(code), short: olcIsShort(code), full: olcIsFull(code) };
    } catch (e) {
        return errResult(e);
    }
}

export function jsGeoFormat(payload) {
    try {
        const fmt = String(payload.format ?? "");
        const { text, extra } = geoFormat(
            Number(payload.lat),
            Number(payload.lon),
            fmt,
            Boolean(payload.hasRef),
            Number(payload.refLat) || 0,
            Number(payload.refLon) || 0,
            Number(payload.codeLen) || 0
        );
        return { ok: true, format: payload.format ?? "", text, ...extra };
    } catch (e) {
        return errResult(e);
    }
}

export function jsGeoParse(payload) {
    try {
        const r = geoParse(
            String(payload.text ?? ""),
            Boolean(payload.hasRef),
            Number(payload.refLat) || 0,
            Number(payload.refLon) || 0
        );
        return { ok: true, lat: r.lat, lon: r.lon, kind: r.kind };
    } catch (e) {
        return errResult(e);
    }
}

const jsHandlers = {
    meshchatxGeoLatLonToGrid: jsGeoLatLonToGrid,
    meshchatxGeoGridToLatLon: jsGeoGridToLatLon,
    meshchatxGeoMgrsEncode: jsGeoMgrsEncode,
    meshchatxGeoMgrsDecode: jsGeoMgrsDecode,
    meshchatxGeoMgrsFormatSpaced: jsGeoMgrsFormatSpaced,
    meshchatxGeoOlcEncode: jsGeoOlcEncode,
    meshchatxGeoOlcDecode: jsGeoOlcDecode,
    meshchatxGeoOlcShorten: jsGeoOlcShorten,
    meshchatxGeoOlcRecoverNearest: jsGeoOlcRecoverNearest,
    meshchatxGeoOlcIsValid: jsGeoOlcIsValid,
    meshchatxGeoFormat: jsGeoFormat,
    meshchatxGeoParse: jsGeoParse,
};

/** Dispatch a wasm export name to the pure JS implementation. Null when unknown. */
export function callGeoJsJson(fnName, payload) {
    const fn = jsHandlers[fnName];
    if (!fn) {
        return null;
    }
    try {
        return fn(payload ?? {});
    } catch {
        return null;
    }
}
