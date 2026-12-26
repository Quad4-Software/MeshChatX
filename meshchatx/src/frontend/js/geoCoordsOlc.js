// SPDX-License-Identifier: 0BSD

import { nextUp } from "./geoCoordsMath.js";

// ---------------------------------------------------------------------------
// olc package

export const encBase = 20;
export const pairCodeLen = 10;
export const gridCols = 4;
export const gridRows = 5;
export const sepPos = 8;

export const pairPrecision = 8000;
export const gridLatFullValue = 3125; // 5**5
export const gridLngFullValue = 1024; // 4**5

export const finalLatPrecision = pairPrecision * gridLatFullValue;
export const finalLngPrecision = pairPrecision * gridLngFullValue;

export const latMax = 90;
export const lngMax = 180;

export const latOffset = latMax * finalLatPrecision;
export const lngOffset = lngMax * finalLngPrecision;
export const latRange = 2 * latMax * finalLatPrecision;
export const lngMod = 2 * lngMax * finalLngPrecision;

export const OLC_SEPARATOR = "+";
export const OLC_PADDING = "0";
export const OLC_ALPHABET = "23456789CFGHJMPQRVWX";
export const olcDefaultCodeLen = 10;
export const olcMaxCodeLen = 15;

export const olcAlphabetIndex = new Map();
for (let i = 0; i < OLC_ALPHABET.length; i++) {
    const c = OLC_ALPHABET[i];
    olcAlphabetIndex.set(c, i);
    olcAlphabetIndex.set(c.toLowerCase(), i);
}

export function olcUpper(ch) {
    if (ch >= "a" && ch <= "z") {
        return ch.toUpperCase();
    }
    return ch;
}

export function clipLatitude(lat) {
    if (Number.isNaN(lat)) {
        return 0;
    }
    if (lat > latMax) {
        return latMax;
    }
    if (lat < -latMax) {
        return -latMax;
    }
    return lat;
}

export function normalizeLng(value) {
    if (!Number.isFinite(value)) {
        return 0;
    }
    value = value % (2 * lngMax);
    if (value >= lngMax) {
        return value - 2 * lngMax;
    }
    if (value < -lngMax) {
        return value + 2 * lngMax;
    }
    return value;
}

export function longitudeDelta(a, b) {
    const diff = a - b;
    if (diff >= lngMax) {
        return diff - 2 * lngMax;
    }
    if (diff < -lngMax) {
        return diff + 2 * lngMax;
    }
    return diff;
}

export function floorMul(degrees, precision) {
    const x = degrees * precision;
    const nearest = Math.round(x);
    let diff = x - nearest;
    if (diff < 0) {
        diff = -diff;
    }
    const absX = Math.abs(x);
    const ulp = nextUp(absX) - absX;
    if (diff <= 2 * ulp) {
        return nearest;
    }
    return Math.floor(x);
}

export function latitudeAsInteger(latDegrees) {
    let latVal = floorMul(clipLatitude(latDegrees), finalLatPrecision) + latOffset;
    if (latVal < 0) {
        return 0;
    }
    if (latVal >= latRange) {
        return latRange - 1;
    }
    return latVal;
}

export function longitudeAsInteger(lngDegrees) {
    const lngVal = floorMul(normalizeLng(lngDegrees), finalLngPrecision) + lngOffset;
    if (lngVal < 0) {
        return ((lngVal % lngMod) + lngMod) % lngMod;
    }
    if (lngVal >= lngMod) {
        return lngVal % lngMod;
    }
    return lngVal;
}

export function clipCodeLen(codeLen) {
    if (codeLen <= 0) {
        return olcDefaultCodeLen;
    }
    if (codeLen < pairCodeLen && codeLen % 2 === 1) {
        return codeLen + 1;
    }
    if (codeLen > olcMaxCodeLen) {
        return olcMaxCodeLen;
    }
    return codeLen;
}

export function pairIndexStep(coordinate) {
    const ndx = coordinate % encBase;
    const remaining = Math.trunc(coordinate / encBase);
    return [OLC_ALPHABET[ndx], remaining];
}

// Writes an encoded code into a fixed 16-slot array mirroring the Go
// integerEncodeTo buffer layout. Returns the encoded length.
export function integerEncodeTo(dst, latValIn, lngValIn, codeLenIn) {
    const codeLen = clipCodeLen(codeLenIn);
    let latVal = latValIn;
    let lngVal = lngValIn;
    const template = "00000000+0012345";
    for (let i = 0; i < template.length; i++) {
        dst[i] = template[i];
    }

    if (codeLen > pairCodeLen) {
        for (let i = olcMaxCodeLen - pairCodeLen; i >= 1; i--) {
            const latDigit = latVal % gridRows;
            const lngDigit = lngVal % gridCols;
            dst[sepPos + 2 + i] = OLC_ALPHABET[latDigit * gridCols + lngDigit];
            latVal = Math.trunc(latVal / gridRows);
            lngVal = Math.trunc(lngVal / gridCols);
        }
    } else {
        latVal = Math.trunc(latVal / gridLatFullValue);
        lngVal = Math.trunc(lngVal / gridLngFullValue);
    }

    let stepped;
    [stepped, lngVal] = pairIndexStep(lngVal);
    dst[sepPos + 2] = stepped;
    [stepped, latVal] = pairIndexStep(latVal);
    dst[sepPos + 1] = stepped;

    for (let pairStart = pairCodeLen / 2 + 1; pairStart >= 0; pairStart -= 2) {
        [stepped, lngVal] = pairIndexStep(lngVal);
        dst[pairStart + 1] = stepped;
        [stepped, latVal] = pairIndexStep(latVal);
        dst[pairStart] = stepped;
    }

    if (codeLen >= sepPos) {
        return codeLen + 1;
    }
    for (let i = codeLen; i < sepPos; i++) {
        dst[i] = OLC_PADDING;
    }
    return sepPos + 1;
}

export function olcEncode(lat, lng, codeLen) {
    const buf = new Array(olcMaxCodeLen + 1);
    const n = integerEncodeTo(buf, latitudeAsInteger(lat), longitudeAsInteger(lng), codeLen);
    return buf.slice(0, n).join("");
}

export function olcAlphabetIndexOf(ch) {
    const v = olcAlphabetIndex.get(ch);
    return v === undefined ? -1 : v;
}

export function stripInto(code, maxLen) {
    let out = "";
    for (let i = 0; i < code.length && out.length < maxLen; i++) {
        const r = code[i];
        if (r === OLC_SEPARATOR || r === OLC_PADDING) {
            continue;
        }
        out += olcUpper(r);
    }
    return out;
}

export function decodeDigits(code) {
    const codeLen = code.length;
    let lat = 0;
    let lng = 0;
    let height = 1;
    let width;

    for (let i = 0; i < pairCodeLen; i += 2) {
        lat *= encBase;
        lng *= encBase;
        height *= encBase;
        if (i + 1 < codeLen) {
            lat += olcAlphabetIndexOf(code[i]);
            lng += olcAlphabetIndexOf(code[i + 1]);
            height = 1;
        }
    }
    width = height;

    for (let i = pairCodeLen; i < olcMaxCodeLen; i++) {
        lat *= gridRows;
        height *= gridRows;
        lng *= gridCols;
        width *= gridCols;
        if (i < codeLen) {
            const dval = olcAlphabetIndexOf(code[i]);
            lat += Math.trunc(dval / gridCols);
            lng += dval % gridCols;
            height = 1;
            width = 1;
        }
    }

    const latDegrees = (lat - latOffset) / finalLatPrecision;
    const lngDegrees = (lng - lngOffset) / finalLngPrecision;
    const heightDegrees = height / finalLatPrecision;
    const widthDegrees = width / finalLngPrecision;

    return {
        latLo: latDegrees,
        lngLo: lngDegrees,
        latHi: latDegrees + heightDegrees,
        lngHi: lngDegrees + widthDegrees,
        len: codeLen,
    };
}

export function areaCenter(area) {
    return [
        Math.min(area.latLo + (area.latHi - area.latLo) / 2, latMax),
        Math.min(area.lngLo + (area.lngHi - area.lngLo) / 2, lngMax),
    ];
}

export function olcCheckError(code) {
    if (code === "" || (code.length === 1 && code[0] === OLC_SEPARATOR)) {
        return "olc: empty code";
    }
    const n = code.length;
    let firstSep = -1;
    let firstPad = -1;
    for (let i = 0; i < n; i++) {
        const r = code[i];
        if (firstPad !== -1) {
            if (r === OLC_PADDING) {
                continue;
            }
            if (r === OLC_SEPARATOR) {
                if (firstSep !== -1) {
                    return "olc: invalid code";
                }
                firstSep = i;
                if (n - 1 === i) {
                    continue;
                }
            }
            return "olc: invalid code";
        }
        if (olcAlphabetIndexOf(r) >= 0) {
            continue;
        }
        if (r === OLC_SEPARATOR) {
            if (firstSep !== -1) {
                return "olc: invalid code";
            }
            if (i > sepPos || i % 2 === 1) {
                return "olc: invalid code";
            }
            firstSep = i;
        } else if (r === OLC_PADDING) {
            if (i === 0) {
                return "olc: invalid code";
            }
            firstPad = i;
        } else {
            return "olc: invalid code";
        }
    }
    if (firstSep === -1) {
        return "olc: invalid code";
    }
    if (n - firstSep - 1 === 1) {
        return "olc: invalid code";
    }
    if (firstPad !== -1) {
        if (firstSep < sepPos) {
            return "olc: invalid code";
        }
        if (firstPad % 2 === 1) {
            return "olc: invalid code";
        }
    }
    return null;
}

export function olcIsValid(code) {
    return olcCheckError(code) === null;
}

export function olcIsShort(code) {
    if (olcCheckError(code) !== null) {
        return false;
    }
    const sep = code.indexOf(OLC_SEPARATOR);
    return sep >= 0 && sep < sepPos;
}

export function olcIsFull(code) {
    if (olcIsShort(code)) {
        return false;
    }
    if (olcCheckError(code) !== null) {
        return false;
    }
    if (olcAlphabetIndexOf(code[0]) * encBase >= latMax * 2) {
        return false;
    }
    if (code.length > 1 && olcAlphabetIndexOf(code[1]) * encBase >= lngMax * 2) {
        return false;
    }
    return true;
}

export function olcDecode(code) {
    const err = olcCheckError(code);
    if (err !== null || olcIsShort(code)) {
        throw new Error(err || "olc: short code");
    }
    if (olcAlphabetIndexOf(code[0]) * encBase >= latMax * 2) {
        throw new Error("olc: invalid code");
    }
    if (code.length > 1 && olcAlphabetIndexOf(code[1]) * encBase >= lngMax * 2) {
        throw new Error("olc: invalid code");
    }
    const digitsStripped = stripInto(code, olcMaxCodeLen);
    return decodeDigits(digitsStripped);
}

export const minTrimmableCodeLen = 6;
export const missingPairResolutions = [20, 1, 0.05, 0.0025];
export const trimSteps = [
    { resolution: 0.0025, start: 8 },
    { resolution: 0.05, start: 6 },
    { resolution: 1.0, start: 4 },
];

export function copyUpper(code, maxLen) {
    const n = Math.min(code.length, maxLen);
    let out = "";
    for (let i = 0; i < n; i++) {
        out += olcUpper(code[i]);
    }
    return out;
}

export function olcShorten(code, lat, lng) {
    if (!olcIsFull(code)) {
        throw new Error(olcCheckError(code) || "olc: short code");
    }
    if (code.indexOf(OLC_PADDING) >= 0) {
        throw new Error("olc: cannot shorten padded code");
    }

    const upperCode = copyUpper(code, olcMaxCodeLen + 1);

    const digitsStripped = stripInto(code, olcMaxCodeLen);
    const area = decodeDigits(digitsStripped);
    if (area.len < minTrimmableCodeLen) {
        throw new Error("olc: code too short to shorten");
    }

    lat = clipLatitude(lat);
    lng = normalizeLng(lng);
    const [centerLat, centerLng] = areaCenter(area);
    const distance = Math.max(Math.abs(centerLat - lat), Math.abs(longitudeDelta(centerLng, lng)));

    let start = 0;
    for (const step of trimSteps) {
        if (distance < step.resolution * 0.3) {
            start = step.start;
            break;
        }
    }
    if (code.length <= olcMaxCodeLen + 1) {
        return upperCode.slice(start);
    }
    let out = upperCode.slice(start);
    for (let i = upperCode.length; i < code.length; i++) {
        out += olcUpper(code[i]);
    }
    return out;
}

export function olcRecoverNearest(code, lat, lng) {
    if (olcIsFull(code)) {
        let out = "";
        for (let i = 0; i < code.length; i++) {
            out += olcUpper(code[i]);
        }
        return out;
    }
    if (!olcIsShort(code)) {
        throw new Error("olc: not a short code");
    }

    lat = clipLatitude(lat);
    lng = normalizeLng(lng);

    const sep = code.indexOf(OLC_SEPARATOR);
    const padLen = sepPos - sep;
    const resolution = missingPairResolutions[Math.trunc(padLen / 2) - 1];
    const halfRes = resolution / 2;

    const merged = new Array(olcMaxCodeLen + 1);
    integerEncodeTo(merged, latitudeAsInteger(lat), longitudeAsInteger(lng), 0);
    let write = padLen;
    for (let i = 0; i < code.length && write < merged.length; i++) {
        merged[write] = olcUpper(code[i]);
        write++;
    }

    let digitsStripped = "";
    for (let i = 0; i < write; i++) {
        const b = merged[i];
        if (b === OLC_SEPARATOR || b === OLC_PADDING) {
            continue;
        }
        digitsStripped += b;
    }
    const area = decodeDigits(digitsStripped);

    let [centerLat, centerLng] = areaCenter(area);
    if (lat + halfRes < centerLat && centerLat - resolution >= -latMax) {
        centerLat -= resolution;
    } else if (lat - halfRes > centerLat && centerLat + resolution <= latMax) {
        centerLat += resolution;
    }
    const delta = longitudeDelta(centerLng, lng);
    if (delta > halfRes) {
        centerLng -= resolution;
    } else if (delta < -halfRes) {
        centerLng += resolution;
    }

    const buf = new Array(olcMaxCodeLen + 1);
    const n = integerEncodeTo(buf, latitudeAsInteger(centerLat), longitudeAsInteger(centerLng), area.len);
    return buf.slice(0, n).join("");
}
