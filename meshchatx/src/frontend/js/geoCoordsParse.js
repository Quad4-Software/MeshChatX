// SPDX-License-Identifier: 0BSD

import {
    DefaultDigitPairs,
    ZoneUPS,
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
    olcRecoverNearest,
    olcShorten,
} from "./geoCoordsOlc.js";

// ---------------------------------------------------------------------------
// geoparse package

export function strictParseFloat(t) {
    // eslint-disable-next-line security/detect-unsafe-regex -- bounded simple alternation
    if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t)) {
        return NaN;
    }
    return Number(t);
}

export function strictAtoi(t) {
    if (!/^[+-]?\d+$/.test(t)) {
        return null;
    }
    return parseInt(t, 10);
}

export function fieldsOf(s) {
    const trimmed = s.trim();
    if (!trimmed) {
        return [];
    }
    return trimmed.split(/\s+/);
}

export function tryParseWGS84(raw) {
    const cleaned = raw.replace(/,/g, " ");
    const parts = fieldsOf(cleaned);
    if (parts.length !== 2) {
        return null;
    }
    const lat = strictParseFloat(parts[0]);
    const lon = strictParseFloat(parts[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        return null;
    }
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        return null;
    }
    return { lat, lon };
}

export function parseMetreToken(tok) {
    let t = tok.trim();
    if (t.endsWith("E")) {
        t = t.slice(0, -1);
    }
    if (t.endsWith("N")) {
        t = t.slice(0, -1);
    }
    if (t.endsWith("M")) {
        t = t.slice(0, -1);
    }
    const v = strictParseFloat(t);
    if (!Number.isFinite(v)) {
        return null;
    }
    return v;
}

export function parseUPSFields(fields) {
    let north = true;
    let idx = 0;
    if (fields[0] === "N" || fields[0] === "S") {
        north = fields[0] === "N";
        idx = 1;
    }
    if (fields.length < idx + 2) {
        return null;
    }
    const easting = parseMetreToken(fields[idx]);
    const northing = parseMetreToken(fields[idx + 1]);
    if (easting === null || northing === null) {
        return null;
    }
    try {
        return gridToLatLon({ zone: ZoneUPS, north, easting, northing });
    } catch {
        return null;
    }
}

export function tryParseUTM(raw) {
    let upper = raw.trim().toUpperCase();
    upper = upper.replace(/,/g, " ");
    let fields = fieldsOf(upper);
    if (fields.length === 0) {
        return null;
    }
    if (fields[0] === "UTM") {
        fields = fields.slice(1);
    }

    if (fields.length >= 1 && fields[0] === "UPS") {
        return parseUPSFields(fields.slice(1));
    }
    if (fields.length < 3) {
        return null;
    }

    const zoneStr = fields[0];
    let hemi = true;
    let zone;

    if (zoneStr.length >= 2) {
        const last = zoneStr[zoneStr.length - 1];
        if (last >= "A" && last <= "Z" && last !== "E") {
            hemi = last !== "S";
            zone = strictAtoi(zoneStr.slice(0, -1));
        } else {
            zone = strictAtoi(zoneStr);
        }
    } else {
        zone = strictAtoi(zoneStr);
    }
    if (zone === null || zone < 1 || zone > 60) {
        return null;
    }

    let idx = 1;
    if (fields[idx] === "N" || fields[idx] === "S") {
        hemi = fields[idx] === "N";
        idx++;
    }
    if (fields.length < idx + 2) {
        return null;
    }
    const easting = parseMetreToken(fields[idx]);
    const northing = parseMetreToken(fields[idx + 1]);
    if (easting === null || northing === null) {
        return null;
    }
    try {
        return gridToLatLon({ zone, north: hemi, easting, northing });
    } catch {
        return null;
    }
}

export function geoParse(text, hasRef, refLat, refLon) {
    const raw = text.trim();
    if (raw === "") {
        throw new Error("empty text");
    }

    const wgs = tryParseWGS84(raw);
    if (wgs) {
        return { lat: wgs.lat, lon: wgs.lon, kind: "wgs84" };
    }
    const utm = tryParseUTM(raw);
    if (utm) {
        return { lat: utm.lat, lon: utm.lon, kind: "utm" };
    }

    const compact = raw.replace(/ /g, "");
    if (olcIsFull(raw) || olcIsFull(compact)) {
        const code = olcIsFull(raw) ? raw : compact;
        const area = olcDecode(code);
        const [lat, lon] = areaCenter(area);
        return { lat, lon, kind: "olc" };
    }
    if (olcIsShort(raw) || olcIsShort(compact)) {
        if (!hasRef) {
            throw new Error("short plus code needs a reference location");
        }
        const code = olcIsShort(raw) ? raw : compact;
        const full = olcRecoverNearest(code, refLat, refLon);
        const area = olcDecode(full);
        const [lat, lon] = areaCenter(area);
        return { lat, lon, kind: "olc" };
    }

    try {
        const pt = mgrsDecode(raw, true);
        return { lat: pt.lat, lon: pt.lon, kind: "mgrs" };
    } catch {
        // try compact below
    }
    try {
        const pt = mgrsDecode(compact, true);
        return { lat: pt.lat, lon: pt.lon, kind: "mgrs" };
    } catch {
        // fall through
    }

    throw new Error("unrecognized coordinate text");
}

// Go %.0f rounds half to even on exact ties.
export function fmtFixed0(x) {
    const r = Math.round(x);
    if (Math.abs(x - Math.trunc(x)) === 0.5) {
        const fl = Math.floor(x);
        if (fl % 2 === 0) {
            return fl.toFixed(0);
        }
        return (fl + 1).toFixed(0);
    }
    return r.toFixed(0);
}

export function geoFormat(lat, lon, format, hasRef, refLat, refLon, codeLen) {
    const extra = {};
    const fmt = String(format || "")
        .trim()
        .toLowerCase();
    if (fmt === "" || fmt === "wgs84") {
        return { text: `${lat.toFixed(6)}, ${lon.toFixed(6)}`, extra };
    }
    if (fmt === "utm") {
        const g = latLonToGrid(lat, lon);
        const hemi = g.north ? "N" : "S";
        extra.zone = g.zone;
        extra.north = g.north;
        extra.easting = g.easting;
        extra.northing = g.northing;
        let text;
        if (g.zone === ZoneUPS) {
            text = `UPS ${hemi} ${fmtFixed0(g.easting)}E ${fmtFixed0(g.northing)}N`;
        } else {
            text = `${g.zone}${hemi} ${fmtFixed0(g.easting)}E ${fmtFixed0(g.northing)}N`;
        }
        return { text, extra };
    }
    if (fmt === "mgrs") {
        const ref = mgrsEncode(lat, lon, DefaultDigitPairs);
        let spaced;
        try {
            spaced = mgrsFormatSpaced(ref);
        } catch {
            spaced = ref;
        }
        extra.compact = ref;
        return { text: spaced, extra };
    }
    if (fmt === "olc") {
        let cl = codeLen;
        if (!cl || cl <= 0) {
            cl = 10;
        }
        const code = olcEncode(lat, lon, cl);
        extra.full = code;
        let text = code;
        if (hasRef) {
            try {
                const short = olcShorten(code, refLat, refLon);
                if (short !== "") {
                    text = short;
                }
            } catch {
                // keep full code
            }
        }
        return { text, extra };
    }
    throw new Error("unknown format");
}
