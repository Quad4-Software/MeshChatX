// SPDX-License-Identifier: 0BSD

import { atanh, degRad, normalizeLonDeltaRad, normalizeLongitudeDeg, radDeg, sinh } from "./geoCoordsMath.js";

// ---------------------------------------------------------------------------
// mgrs package

export const utmerowPeriod = 20;
export const utmevenRowShift = 5;
export const mgrsTileSize = 100000;
export const utmeastingTiles = 5;
export const minUTMCols = 1;
export const maxUTMCols = 9;
export const minUTMsRowTiles = 10;
export const maxUTMsRowTiles = 100;
export const minUTMnRowTiles = 0;
export const maxUTMnRowTiles = 95;
export const utmNorthernShift = (maxUTMsRowTiles - minUTMnRowTiles) * mgrsTileSize;
export const coordMultiply = 1000000;
export const utmFalseEastM = utmeastingTiles * mgrsTileSize;
export const utmSouthernFalseNorthM = utmNorthernShift;
export const tileScaleMicro = coordMultiply * mgrsTileSize;

export const pow10Int64 = [
    1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000,
];

export const utmcols = ["ABCDEFGH", "JKLMNPQR", "STUVWXYZ"];
export const utmrows = "ABCDEFGHJKLMNPQRSTUV";
export const latBand = "CDEFGHJKLMNPQRSTUVWX";
export const digits = "0123456789";

export const minUPSSind = 8;
export const minUPSNind = 13;
export const upsEasting = 20;
export const upsFalseEast = upsEasting * mgrsTileSize;
export const upsFalseNorth = upsFalseEast;
export const upsScaleK0 = 0.994;

export const upsband = "ABYZ";
export const upscolsArr = ["JKLPQRSTUXYZ", "ABCFGHJKLPQR", "RSTUXYZ", "ABCFGHJ"];
export const upsrowsArr = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "ABCDEFGHJKLMNP"];

export const ZoneUPS = 0;
export const DefaultDigitPairs = 5;
export const MaxDigitPairs = 11;
export const GridZoneOnly = -1;
export const gridZoneDegreesPerTile = utmNorthernShift / (90 * mgrsTileSize);
export const latBandAngeps = 1.0 / 2 ** 46;
export const coordBoundaryEps = 1.0 / 2 ** 28;

export const WGSSemiMajorAxis = 6378137.0;
export const WGSInverseFlattening = 298.257223563;
export const tmUTMScaleK0 = 0.9996;

export const wgsF = 1.0 / WGSInverseFlattening;
export const wgsE2 = wgsF * (2.0 - wgsF);

export const wgsThirdFlattening = wgsF / (2.0 - wgsF);
export const tmN2 = wgsThirdFlattening * wgsThirdFlattening;
export const tmN3 = tmN2 * wgsThirdFlattening;
export const tmN4 = tmN3 * wgsThirdFlattening;
export const tmN5 = tmN4 * wgsThirdFlattening;
export const tmN6 = tmN5 * wgsThirdFlattening;
export const tmRectifyingRadius =
    (WGSSemiMajorAxis / (1.0 + wgsThirdFlattening)) * (1.0 + tmN2 / 4.0 + tmN4 / 64.0 + tmN6 / 256.0);

export const tmAlpha = [
    0.5 * wgsThirdFlattening -
        (2.0 / 3.0) * tmN2 +
        (5.0 / 16.0) * tmN3 +
        (41.0 / 180.0) * tmN4 -
        (127.0 / 288.0) * tmN5 +
        (7891.0 / 37800.0) * tmN6,
    (13.0 / 48.0) * tmN2 -
        (3.0 / 5.0) * tmN3 +
        (557.0 / 1440.0) * tmN4 +
        (281.0 / 630.0) * tmN5 -
        (1983433.0 / 1935360.0) * tmN6,
    (61.0 / 240.0) * tmN3 - (103.0 / 140.0) * tmN4 + (15061.0 / 26880.0) * tmN5 + (167603.0 / 181440.0) * tmN6,
    (49561.0 / 161280.0) * tmN4 - (179.0 / 168.0) * tmN5 + (6601661.0 / 7257600.0) * tmN6,
    (34729.0 / 80640.0) * tmN5 - (3418889.0 / 1995840.0) * tmN6,
    (212378941.0 / 319334400.0) * tmN6,
];
export const tmBeta = [
    0.5 * wgsThirdFlattening -
        (2.0 / 3.0) * tmN2 +
        (37.0 / 96.0) * tmN3 -
        (1.0 / 360.0) * tmN4 -
        (81.0 / 512.0) * tmN5 +
        (96199.0 / 604800.0) * tmN6,
    (1.0 / 48.0) * tmN2 +
        (1.0 / 15.0) * tmN3 -
        (437.0 / 1440.0) * tmN4 +
        (46.0 / 105.0) * tmN5 -
        (1118711.0 / 3870720.0) * tmN6,
    (17.0 / 480.0) * tmN3 - (37.0 / 840.0) * tmN4 - (209.0 / 4480.0) * tmN5 + (5569.0 / 90720.0) * tmN6,
    (4397.0 / 161280.0) * tmN4 - (11.0 / 504.0) * tmN5 - (830251.0 / 7257600.0) * tmN6,
    (4583.0 / 161280.0) * tmN5 - (108847.0 / 3991680.0) * tmN6,
    (20648693.0 / 638668800.0) * tmN6,
];
export const tmDelta = [
    2.0 * wgsThirdFlattening -
        (2.0 / 3.0) * tmN2 -
        2.0 * tmN3 +
        (116.0 / 45.0) * tmN4 +
        (26.0 / 45.0) * tmN5 -
        (2854.0 / 675.0) * tmN6,
    (7.0 / 3.0) * tmN2 - (8.0 / 5.0) * tmN3 - (227.0 / 45.0) * tmN4 + (2704.0 / 315.0) * tmN5 + (2323.0 / 945.0) * tmN6,
    (56.0 / 15.0) * tmN3 - (136.0 / 35.0) * tmN4 - (1262.0 / 105.0) * tmN5 + (73814.0 / 2835.0) * tmN6,
    (4279.0 / 630.0) * tmN4 - (332.0 / 35.0) * tmN5 - (399572.0 / 14175.0) * tmN6,
    (4174.0 / 315.0) * tmN5 - (144838.0 / 6237.0) * tmN6,
    (601676.0 / 22275.0) * tmN6,
];

export function zoneCentralMeridianDeg(zone) {
    return zone * 6.0 - 183.0;
}

export function latitudeBand(latDeg) {
    const ilat = Math.floor(latDeg);
    let b = Math.trunc((ilat + 80) / 8) - 10;
    if (b < -10) {
        return -10;
    }
    if (b > 9) {
        return 9;
    }
    return b;
}

export function longitudeZoneStandard(latDeg, lonDeg) {
    if (latDeg < -80 || latDeg >= 84) {
        return 0;
    }
    const ilon = Math.floor(normalizeLongitudeDeg(lonDeg));
    const z = Math.trunc((ilon + 186) / 6);
    const b = latitudeBand(latDeg);
    if (b === 7 && z === 31 && ilon >= 3) {
        return 32;
    }
    if (b === 9 && ilon >= 0 && ilon < 42) {
        return 2 * Math.trunc((ilon + 183) / 12) + 1;
    }
    return z;
}

export function forwardTM(latDeg, lonDeg, zone, south) {
    const phi = latDeg * degRad;
    const lam = lonDeg * degRad;
    const lam0 = zoneCentralMeridianDeg(zone) * degRad;
    const dlam = normalizeLonDeltaRad(lam - lam0);

    const sinPhi = Math.sin(phi);
    const sinLam = Math.sin(dlam);
    const cosLam = Math.cos(dlam);
    const ecc = Math.sqrt(wgsE2);
    const taup = sinh(atanh(sinPhi) - ecc * atanh(ecc * sinPhi));

    const xiPrime0 = Math.atan2(taup, cosLam);
    const etaPrime0 = Math.asinh(sinLam / Math.hypot(taup, cosLam));
    let xi = xiPrime0;
    let eta = etaPrime0;
    for (let j = 1; j <= tmAlpha.length; j++) {
        const a = 2 * j;
        xi += tmAlpha[j - 1] * Math.sin(a * xiPrime0) * Math.cosh(a * etaPrime0);
        eta += tmAlpha[j - 1] * Math.cos(a * xiPrime0) * Math.sinh(a * etaPrime0);
    }

    const e = utmFalseEastM + tmUTMScaleK0 * tmRectifyingRadius * eta;
    let n = tmUTMScaleK0 * tmRectifyingRadius * xi;
    if (south) {
        n += utmSouthernFalseNorthM;
    }
    return [e, n];
}

export function inverseTM(e, n, zone, south) {
    let y = n;
    if (south) {
        y -= utmSouthernFalseNorthM;
    }
    const xi = y / (tmUTMScaleK0 * tmRectifyingRadius);
    const eta = (e - utmFalseEastM) / (tmUTMScaleK0 * tmRectifyingRadius);

    let xiPrime = xi;
    let etaPrime = eta;
    for (let j = 1; j <= tmBeta.length; j++) {
        const a = 2 * j;
        xiPrime -= tmBeta[j - 1] * Math.sin(a * xi) * Math.cosh(a * eta);
        etaPrime -= tmBeta[j - 1] * Math.cos(a * xi) * Math.sinh(a * eta);
    }

    let sinChi = Math.sin(xiPrime) / Math.cosh(etaPrime);
    sinChi = Math.max(-1, Math.min(1, sinChi));
    const chi = Math.asin(sinChi);
    let phi = chi;
    for (let j = 1; j <= tmDelta.length; j++) {
        phi += tmDelta[j - 1] * Math.sin(2 * j * chi);
    }
    const lonDelta = Math.atan2(Math.sinh(etaPrime), Math.cos(xiPrime));

    let lonDeg = zoneCentralMeridianDeg(zone) + lonDelta * radDeg;
    lonDeg -= 360 * Math.round(lonDeg / 360);
    const latDeg = phi * radDeg;
    return [latDeg, lonDeg];
}

export function upsConformalFactor() {
    const e = Math.sqrt(wgsE2);
    return (1.0 - wgsF) * Math.exp(e * atanh(e));
}

export function polarStereographicRho(latAbsRad) {
    if (latAbsRad >= Math.PI / 2 - 1e-15) {
        return 0;
    }
    const e = Math.sqrt(wgsE2);
    const sinLat = Math.sin(latAbsRad);
    const t = Math.tan(Math.PI / 4 - latAbsRad / 2) / Math.pow((1 - e * sinLat) / (1 + e * sinLat), e / 2);
    const c = upsConformalFactor();
    return (2 * upsScaleK0 * WGSSemiMajorAxis * t) / c;
}

export function forwardUPS(latDeg, lonDeg, north) {
    let lat = latDeg;
    if (!north) {
        lat = -latDeg;
    }
    let latRad = lat * degRad;
    if (latRad > Math.PI / 2) {
        latRad = Math.PI / 2;
    }
    if (latRad < 0) {
        latRad = 0;
    }
    const rho = polarStereographicRho(latRad);
    const lonRad = lonDeg * degRad;
    const sinLon = Math.sin(lonRad);
    const cosLon = Math.cos(lonRad);
    const easting = upsFalseEast + rho * sinLon;
    let northing;
    if (north) {
        northing = upsFalseNorth - rho * cosLon;
    } else {
        northing = upsFalseNorth + rho * cosLon;
    }
    return [easting, northing];
}

export function inverseUPS(easting, northing, north) {
    const dx = easting - upsFalseEast;
    let dy;
    if (north) {
        dy = upsFalseNorth - northing;
    } else {
        dy = northing - upsFalseNorth;
    }
    const rho = Math.hypot(dx, dy);
    if (rho < 1e-12) {
        if (north) {
            return [90, 0];
        }
        return [-90, 0];
    }
    const c = upsConformalFactor();
    const t = (rho * c) / (2 * upsScaleK0 * WGSSemiMajorAxis);
    const e = Math.sqrt(wgsE2);
    let latRad = Math.PI / 2 - 2 * Math.atan(t);
    for (let i = 0; i < 10; i++) {
        const sinLat = Math.sin(latRad);
        latRad = Math.PI / 2 - 2 * Math.atan(t * Math.pow((1 - e * sinLat) / (1 + e * sinLat), e / 2));
    }
    let lonDeg = Math.atan2(dx, dy) * radDeg;
    let latDeg;
    if (north) {
        latDeg = latRad * radDeg;
    } else {
        latDeg = -latRad * radDeg;
    }
    lonDeg -= 360 * Math.round(lonDeg / 360);
    return [latDeg, lonDeg];
}

export function latLonToGrid(latDeg, lonDeg) {
    if (!Number.isFinite(latDeg) || !Number.isFinite(lonDeg)) {
        throw new Error("mgrs: easting/northing outside allowed UTM/UPS MGRS range");
    }
    if (latDeg < -90 || latDeg > 90) {
        throw new Error("mgrs: easting/northing outside allowed UTM/UPS MGRS range");
    }
    lonDeg = normalizeLongitudeDeg(lonDeg);
    if (latDeg < -80 || latDeg >= 84) {
        const north = latDeg >= 0;
        const [e, n] = forwardUPS(latDeg, lonDeg, north);
        return { zone: ZoneUPS, north, easting: e, northing: n };
    }
    const north = latDeg >= 0;
    const zone = longitudeZoneStandard(latDeg, lonDeg);
    if (zone < 1 || zone > 60) {
        throw new Error("mgrs: latitude outside the 80S-84N UTM MGRS belt");
    }
    const [e, n] = forwardTM(latDeg, lonDeg, zone, !north);
    return { zone, north, easting: e, northing: n };
}

export function gridToLatLon(g) {
    if (!Number.isFinite(g.easting) || !Number.isFinite(g.northing)) {
        throw new Error("mgrs: easting/northing outside allowed UTM/UPS MGRS range");
    }
    if (g.zone === ZoneUPS) {
        const [lat, lon] = inverseUPS(g.easting, g.northing, g.north);
        return { lat, lon };
    }
    if (g.zone < 1 || g.zone > 60) {
        throw new Error("mgrs: easting/northing outside allowed UTM/UPS MGRS range");
    }
    const [lat, lon] = inverseTM(g.easting, g.northing, g.zone, !g.north);
    return { lat, lon };
}

export const minEastingIdx = [minUPSSind, minUPSNind, minUTMCols, minUTMCols];
export const maxEastingIdx = [32, 27, maxUTMCols, maxUTMCols];
export const minNorthingIdx = [
    minUPSSind,
    minUPSNind,
    minUTMsRowTiles,
    minUTMsRowTiles - (maxUTMsRowTiles - minUTMnRowTiles),
];
export const maxNorthingIdx = [32, 27, maxUTMnRowTiles + (maxUTMsRowTiles - minUTMnRowTiles), maxUTMnRowTiles];

export function checkCoords(utm, state) {
    let x = state.easting;
    let y = state.northing;
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
        throw new Error("mgrs: easting/northing outside allowed UTM/UPS MGRS range");
    }
    const ix = Math.floor(x / mgrsTileSize);
    let iy = Math.floor(y / mgrsTileSize);
    let ind = 0;
    if (utm) {
        ind = 2;
    }
    if (state.north) {
        ind++;
    }

    if (ix < minEastingIdx[ind] || ix >= maxEastingIdx[ind]) {
        if (ix === maxEastingIdx[ind] && x === maxEastingIdx[ind] * mgrsTileSize) {
            x -= coordBoundaryEps;
        } else {
            throw new Error("mgrs: easting/northing outside allowed UTM/UPS MGRS range");
        }
    }
    if (iy < minNorthingIdx[ind] || iy >= maxNorthingIdx[ind]) {
        if (iy === maxNorthingIdx[ind] && y === maxNorthingIdx[ind] * mgrsTileSize) {
            y -= coordBoundaryEps;
            iy = Math.floor(y / mgrsTileSize);
        } else {
            throw new Error("mgrs: easting/northing outside allowed UTM/UPS MGRS range");
        }
    }

    state.easting = x;
    state.northing = y;

    if (!utm) {
        return;
    }
    if (state.north && iy < minUTMnRowTiles) {
        state.north = false;
        state.northing = y + utmNorthernShift;
    } else if (!state.north && iy >= maxUTMsRowTiles) {
        if (y === maxUTMsRowTiles * mgrsTileSize) {
            state.northing = y - coordBoundaryEps;
        } else {
            state.north = true;
            state.northing = y - utmNorthernShift;
        }
    }
}

export function posMod(a, b) {
    let r = a % b;
    if (r < 0) {
        r += b;
    }
    return r;
}

export function utmRow(iband, icol, rowPeriodic) {
    const quad90 = 90.0;
    const c = (100.0 * (8 * iband + 4)) / quad90;
    let hemiExtra = 0.0;
    if (iband >= 0) {
        hemiExtra = 0.1;
    }

    let minRow = -90;
    if (iband > -10) {
        minRow = Math.floor(c - 4.3 - hemiExtra);
    }
    let maxRow = 94;
    if (iband < 9) {
        maxRow = Math.floor(c + 4.4 - hemiExtra);
    }
    const baseRow = Math.trunc((minRow + maxRow) / 2) - utmerowPeriod / 2;

    const i = posMod(rowPeriodic - baseRow + maxUTMsRowTiles, utmerowPeriod) + baseRow;
    if (i < minRow || i > maxRow) {
        let sBand = iband;
        if (iband < 0) {
            sBand = -iband - 1;
        }
        let sRow = i;
        if (i < 0) {
            sRow = -i - 1;
        }
        let sCol = icol;
        if (icol >= 4) {
            sCol = -icol + 7;
        }
        const ok =
            (sRow === 70 && sBand === 8 && sCol >= 2) ||
            (sRow === 71 && sBand === 7 && sCol <= 2) ||
            (sRow === 79 && sBand === 9 && sCol >= 1) ||
            (sRow === 80 && sBand === 8 && sCol <= 1);
        if (!ok) {
            return maxUTMsRowTiles;
        }
    }
    return i;
}

export function eastNorthTileIndices(easting, northing) {
    const x = Math.floor(easting * coordMultiply);
    const y = Math.floor(northing * coordMultiply);
    return [Math.trunc(x / tileScaleMicro), Math.trunc(y / tileScaleMicro)];
}

export function yTileExpectation(north, yh) {
    if (north) {
        return yh;
    }
    return yh - maxUTMsRowTiles;
}

export function resolveBandIndex(latDeg, north) {
    if (latDeg > -latBandAngeps && latDeg < latBandAngeps) {
        if (north) {
            return 0;
        }
        return -1;
    }
    return latitudeBand(latDeg);
}

export function writeDigitTail(out, off, digitPairs, easting, northing, xh, yh) {
    if (digitPairs === 0) {
        return;
    }
    let ix = Math.floor(easting * coordMultiply);
    let iy = Math.floor(northing * coordMultiply);
    ix -= tileScaleMicro * xh;
    iy -= tileScaleMicro * yh;

    let divIdx = MaxDigitPairs - digitPairs;
    if (divIdx < 0 || divIdx >= pow10Int64.length) {
        divIdx = 0;
    }
    let div = pow10Int64[divIdx];
    if (div === 0) {
        div = 1;
    }
    ix = Math.trunc(ix / div);
    iy = Math.trunc(iy / div);

    for (let i = digitPairs - 1; i >= 0; i--) {
        out[off + i] = digits[ix % 10];
        ix = Math.trunc(ix / 10);
        out[off + digitPairs + i] = digits[iy % 10];
        iy = Math.trunc(iy / 10);
    }
}

export function encodedLen(zone, digitPairs) {
    if (digitPairs === GridZoneOnly) {
        if (zone === ZoneUPS) {
            return 1;
        }
        return 3;
    }
    return (zone === ZoneUPS ? 3 : 5) + digitPairs * 2;
}

export function encodeUTM(zone, latDeg, north, easting, northing, digitPairs) {
    if (digitPairs < GridZoneOnly || digitPairs > MaxDigitPairs) {
        throw new Error("mgrs: invalid digit pair count");
    }
    if (zone < 1 || zone > 60) {
        throw new Error("mgrs: invalid MGRS string");
    }

    const iband = resolveBandIndex(latDeg, north);
    const [xh, yh] = eastNorthTileIndices(easting, northing);
    const colLetters = utmcols[(zone - 1) % 3];
    const icol = xh - minUTMCols;
    if (icol < 0 || icol >= colLetters.length) {
        throw new Error("mgrs: 100km square not valid for latitude band");
    }

    const rowPeriodic = posMod(yh, utmerowPeriod);
    const iTruth = utmRow(iband, icol, rowPeriodic);
    const exp = yTileExpectation(north, yh);
    if (iTruth !== exp || iTruth === maxUTMsRowTiles) {
        throw new Error("mgrs: latitude band inconsistent with decoded northing metres");
    }

    const n = encodedLen(zone, digitPairs);
    const out = new Array(n);
    out[0] = digits[Math.trunc(zone / 10)];
    out[1] = digits[zone % 10];
    out[2] = latBand[10 + iband];
    if (digitPairs === GridZoneOnly) {
        return out.join("");
    }
    out[3] = colLetters[icol];
    const rowPos = posMod(yh + ((zone - 1) & 1) * utmevenRowShift, utmerowPeriod);
    out[4] = utmrows[rowPos];
    writeDigitTail(out, 5, digitPairs, easting, northing, xh, yh);
    return out.join("");
}

export function encodeUPS(north, easting, northing, digitPairs) {
    if (digitPairs < GridZoneOnly || digitPairs > MaxDigitPairs) {
        throw new Error("mgrs: invalid digit pair count");
    }
    const [xh, yh] = eastNorthTileIndices(easting, northing);
    const eastp = xh >= upsEasting;
    let iband = 0;
    if (north) {
        iband = 2;
    }
    if (eastp) {
        iband++;
    }
    const colLetters = upscolsArr[iband];
    const rowLetters = north ? upsrowsArr[1] : upsrowsArr[0];
    let colBase;
    if (eastp) {
        colBase = upsEasting;
    } else if (north) {
        colBase = minUPSNind;
    } else {
        colBase = minUPSSind;
    }
    const rowBase = north ? minUPSNind : minUPSSind;
    const icol = xh - colBase;
    const irow = yh - rowBase;
    if (icol < 0 || icol >= colLetters.length || irow < 0 || irow >= rowLetters.length) {
        throw new Error("mgrs: 100km square not valid for latitude band");
    }

    const n = encodedLen(ZoneUPS, digitPairs);
    const out = new Array(n);
    out[0] = upsband[iband];
    if (digitPairs === GridZoneOnly) {
        return out.join("");
    }
    out[1] = colLetters[icol];
    out[2] = rowLetters[irow];
    writeDigitTail(out, 3, digitPairs, easting, northing, xh, yh);
    return out.join("");
}

export function encodeGrid(g, digitPairs, latHint, haveLat) {
    if (digitPairs < GridZoneOnly || digitPairs > MaxDigitPairs) {
        throw new Error("mgrs: invalid digit pair count");
    }
    const state = { north: g.north, easting: g.easting, northing: g.northing };
    const utm = g.zone !== ZoneUPS;
    checkCoords(utm, state);
    if (g.zone === ZoneUPS) {
        return encodeUPS(state.north, state.easting, state.northing, digitPairs);
    }
    if (g.zone < 1 || g.zone > 60) {
        throw new Error("mgrs: easting/northing outside allowed UTM/UPS MGRS range");
    }
    let lat = latHint;
    if (!haveLat) {
        const pt = gridToLatLon({ zone: g.zone, north: state.north, easting: state.easting, northing: state.northing });
        lat = pt.lat;
    }
    return encodeUTM(g.zone, lat, state.north, state.easting, state.northing, digitPairs);
}

export function mgrsEncode(latDeg, lonDeg, digitPairs) {
    const g = latLonToGrid(latDeg, lonDeg);
    return encodeGrid(g, digitPairs, latDeg, true);
}

export function metresFromDigitTail(tail, xh, yh, centerCell) {
    if (tail.length % 2 !== 0) {
        throw new Error("mgrs: invalid MGRS string");
    }
    const pairs = tail.length / 2;
    if (pairs > MaxDigitPairs) {
        throw new Error("mgrs: invalid MGRS string");
    }
    for (const ch of tail) {
        if (ch < "0" || ch > "9") {
            throw new Error("mgrs: invalid MGRS string");
        }
    }
    let scale = 1;
    let xQty = xh;
    let yQty = yh;
    const eastDigits = tail.slice(0, pairs);
    const northDigits = tail.slice(pairs);
    for (let i = 0; i < pairs; i++) {
        const ed = eastDigits.charCodeAt(i) - 48;
        const nd = northDigits.charCodeAt(i) - 48;
        scale *= 10;
        xQty = 10 * xQty + ed;
        yQty = 10 * yQty + nd;
    }
    if (centerCell) {
        scale *= 2;
        xQty = 2 * xQty + 1;
        yQty = 2 * yQty + 1;
    }
    const easting = (mgrsTileSize * xQty) / scale;
    const northing = (mgrsTileSize * yQty) / scale;
    return [easting, northing, pairs];
}

export function compactUpperASCII(ref) {
    let out = "";
    for (let i = 0; i < ref.length; i++) {
        let ch = ref[i];
        if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
            continue;
        }
        if (ch >= "a" && ch <= "z") {
            ch = ch.toUpperCase();
        }
        out += ch;
    }
    return out;
}

export function parseZonePrefix(data) {
    let zone = 0;
    let used = 0;
    while (used < data.length) {
        const c = data.charCodeAt(used);
        if (c < 48 || c > 57) {
            break;
        }
        if (used === 2) {
            throw new Error("mgrs: invalid MGRS string");
        }
        zone = zone * 10 + (c - 48);
        used++;
    }
    if (used === 0 || zone < 1 || zone > 60) {
        throw new Error("mgrs: invalid MGRS string");
    }
    return [zone, used];
}

export function decodeUTMGridZone(zone, bandLUT, northp, band) {
    let xTile = 5.0;
    if (zone === 31 && bandLUT === 17) {
        xTile = 4;
    }
    const easting = xTile * mgrsTileSize;
    let northing = Math.floor(8 * (bandLUT - 9.5) * gridZoneDegreesPerTile + 0.5) * mgrsTileSize;
    if (!northp) {
        northing += utmNorthernShift;
    }
    const [lat, lon] = inverseTM(easting, northing, zone, !northp);
    return {
        zone,
        north: northp,
        band,
        digitPairs: GridZoneOnly,
        easting,
        northing,
        lat,
        lon,
    };
}

export function decodeUPSGridZone(iband, northp, band) {
    const side = iband & 1 ? 1 : -1;
    const easting = (upsEasting + side * Math.floor(4 * gridZoneDegreesPerTile + 0.5)) * mgrsTileSize;
    const northing = upsFalseNorth;
    const [lat, lon] = inverseUPS(easting, northing, northp);
    return {
        zone: ZoneUPS,
        north: northp,
        band,
        digitPairs: GridZoneOnly,
        easting,
        northing,
        lat,
        lon,
    };
}

export function decodeUTMNormalized(data, centerCell) {
    const [zone, used] = parseZonePrefix(data);
    let idx = used;
    if (idx >= data.length) {
        throw new Error("mgrs: invalid MGRS string");
    }

    const bandLUT = latBand.indexOf(data[idx]);
    if (bandLUT < 0) {
        throw new Error("mgrs: invalid MGRS string");
    }
    const band = data[idx];
    idx++;
    const northp = bandLUT >= 10;
    if (idx === data.length) {
        return decodeUTMGridZone(zone, bandLUT, northp, band);
    }

    if (idx + 2 > data.length) {
        throw new Error("mgrs: invalid MGRS string");
    }

    const colLetter = data[idx];
    const col = utmcols[(zone - 1) % 3].indexOf(colLetter);
    if (col < 0) {
        throw new Error("mgrs: invalid MGRS string");
    }
    idx++;

    const rowLetter = data[idx];
    const rowPeriodic = utmrows.indexOf(rowLetter);
    if (rowPeriodic < 0) {
        throw new Error("mgrs: invalid MGRS string");
    }
    idx++;

    let iRow = rowPeriodic;
    if ((zone - 1) & 1) {
        iRow = posMod(iRow + (utmerowPeriod - utmevenRowShift), utmerowPeriod);
    }

    const iBand = bandLUT - 10;
    let rowTiles = utmRow(iBand, col, iRow);
    if (rowTiles === maxUTMsRowTiles) {
        throw new Error("mgrs: 100km square not valid for latitude band");
    }
    if (!northp) {
        rowTiles += 100;
    }

    const e100k = col + minUTMCols;
    const tail = data.slice(idx);
    const [easting, northing, pairs] = metresFromDigitTail(tail, e100k, rowTiles, centerCell);
    const [lat, lon] = inverseTM(easting, northing, zone, !northp);
    return {
        zone,
        north: northp,
        band,
        col: colLetter,
        row: rowLetter,
        digitPairs: pairs,
        easting,
        northing,
        lat,
        lon,
    };
}

export function decodeUPSNormalized(data, centerCell) {
    if (data.length < 1) {
        throw new Error("mgrs: invalid MGRS string");
    }
    const iband = upsband.indexOf(data[0]);
    if (iband < 0) {
        throw new Error("mgrs: invalid MGRS string");
    }
    const northp = iband >= 2;
    if (data.length === 1) {
        return decodeUPSGridZone(iband, northp, data[0]);
    }
    if (data.length < 3) {
        throw new Error("mgrs: invalid MGRS string");
    }
    const colLetters = upscolsArr[iband];
    const rowLetters = northp ? upsrowsArr[1] : upsrowsArr[0];
    const icol = colLetters.indexOf(data[1]);
    const irow = rowLetters.indexOf(data[2]);
    if (icol < 0 || irow < 0) {
        throw new Error("mgrs: invalid MGRS string");
    }
    const eastp = (iband & 1) !== 0;
    let colBase = minUPSSind;
    if (eastp) {
        colBase = upsEasting;
    } else if (northp) {
        colBase = minUPSNind;
    }
    const rowBase = northp ? minUPSNind : minUPSSind;
    const xh = icol + colBase;
    const yh = irow + rowBase;

    const tail = data.slice(3);
    const [easting, northing, pairs] = metresFromDigitTail(tail, xh, yh, centerCell);
    const [lat, lon] = inverseUPS(easting, northing, northp);
    return {
        zone: ZoneUPS,
        north: northp,
        band: data[0],
        col: data[1],
        row: data[2],
        digitPairs: pairs,
        easting,
        northing,
        lat,
        lon,
    };
}

export function decodeNormalizedParts(data, centerCell) {
    if (data.length === 0) {
        throw new Error("mgrs: invalid MGRS string");
    }
    if (data[0] >= "0" && data[0] <= "9") {
        return decodeUTMNormalized(data, centerCell);
    }
    return decodeUPSNormalized(data, centerCell);
}

export function mgrsDecode(reference, centerCell) {
    const data = compactUpperASCII(reference);
    if (data.length === 0) {
        throw new Error("mgrs: invalid MGRS string");
    }
    return decodeNormalizedParts(data, centerCell);
}

export function mgrsFormatSpaced(compactOrSpaced) {
    const data = compactUpperASCII(compactOrSpaced);
    if (data.length === 0) {
        throw new Error("mgrs: invalid MGRS string");
    }
    const p = decodeNormalizedParts(data, false);
    let out = "";
    if (p.zone !== ZoneUPS) {
        out += digits[Math.trunc(p.zone / 10)];
        out += digits[p.zone % 10];
    }
    out += p.band;
    if (p.digitPairs < 0) {
        return out;
    }
    out += " ";
    out += p.col;
    out += p.row;
    if (p.digitPairs > 0) {
        const tail = data.slice(data.length - 2 * p.digitPairs);
        const half = tail.length / 2;
        out += " ";
        out += tail.slice(0, half);
        out += " ";
        out += tail.slice(half);
    }
    return out;
}
