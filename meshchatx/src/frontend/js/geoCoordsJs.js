// SPDX-License-Identifier: 0BSD

// Pure JS port of the geo-wasm Go module (MGRS/UTM/UPS/OLC + geoparse).
// Same result shapes as the wasm JSON exports so callers can use either
// engine interchangeably. Used as a fallback when WebAssembly cannot load.

// ---------------------------------------------------------------------------
// shared math helpers

const degRad = Math.PI / 180;
const radDeg = 180 / Math.PI;

function sinh(x) {
    return Math.sinh(x);
}
function atanh(x) {
    return Math.atanh(x);
}

function normalizeLonDeltaRad(dlam) {
    const twoPi = 2 * Math.PI;
    while (dlam > Math.PI) {
        dlam -= twoPi;
    }
    while (dlam < -Math.PI) {
        dlam += twoPi;
    }
    return dlam;
}

function normalizeLongitudeDeg(lonDeg) {
    let lon = (lonDeg + 180) % 360;
    if (lon < 0) {
        lon += 360;
    }
    return lon - 180;
}

// nextafter towards +inf for finite positive x, via bit manipulation.
const _nextUpBuf = new ArrayBuffer(8);
const _nextUpF64 = new Float64Array(_nextUpBuf);
const _nextUpU64 = new BigUint64Array(_nextUpBuf);

function nextUp(x) {
    if (Number.isNaN(x) || x === Infinity) {
        return x;
    }
    if (x === 0) {
        return 5e-324;
    }
    _nextUpF64[0] = x;
    if (x > 0) {
        _nextUpU64[0] = _nextUpU64[0] + 1n;
    } else {
        _nextUpU64[0] = _nextUpU64[0] - 1n;
    }
    return _nextUpF64[0];
}

// ---------------------------------------------------------------------------
// mgrs package

const utmerowPeriod = 20;
const utmevenRowShift = 5;
const mgrsTileSize = 100000;
const utmeastingTiles = 5;
const minUTMCols = 1;
const maxUTMCols = 9;
const minUTMsRowTiles = 10;
const maxUTMsRowTiles = 100;
const minUTMnRowTiles = 0;
const maxUTMnRowTiles = 95;
const utmNorthernShift = (maxUTMsRowTiles - minUTMnRowTiles) * mgrsTileSize;
const coordMultiply = 1000000;
const utmFalseEastM = utmeastingTiles * mgrsTileSize;
const utmSouthernFalseNorthM = utmNorthernShift;
const tileScaleMicro = coordMultiply * mgrsTileSize;

const pow10Int64 = [
    1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000,
];

const utmcols = ["ABCDEFGH", "JKLMNPQR", "STUVWXYZ"];
const utmrows = "ABCDEFGHJKLMNPQRSTUV";
const latBand = "CDEFGHJKLMNPQRSTUVWX";
const digits = "0123456789";

const minUPSSind = 8;
const minUPSNind = 13;
const upsEasting = 20;
const upsFalseEast = upsEasting * mgrsTileSize;
const upsFalseNorth = upsFalseEast;
const upsScaleK0 = 0.994;

const upsband = "ABYZ";
const upscolsArr = ["JKLPQRSTUXYZ", "ABCFGHJKLPQR", "RSTUXYZ", "ABCFGHJ"];
const upsrowsArr = ["ABCDEFGHJKLMNPQRSTUVWXYZ", "ABCDEFGHJKLMNP"];

const ZoneUPS = 0;
const DefaultDigitPairs = 5;
const MaxDigitPairs = 11;
const GridZoneOnly = -1;
const gridZoneDegreesPerTile = utmNorthernShift / (90 * mgrsTileSize);
const latBandAngeps = 1.0 / 2 ** 46;
const coordBoundaryEps = 1.0 / 2 ** 28;

const WGSSemiMajorAxis = 6378137.0;
const WGSInverseFlattening = 298.257223563;
const tmUTMScaleK0 = 0.9996;

const wgsF = 1.0 / WGSInverseFlattening;
const wgsE2 = wgsF * (2.0 - wgsF);

const wgsThirdFlattening = wgsF / (2.0 - wgsF);
const tmN2 = wgsThirdFlattening * wgsThirdFlattening;
const tmN3 = tmN2 * wgsThirdFlattening;
const tmN4 = tmN3 * wgsThirdFlattening;
const tmN5 = tmN4 * wgsThirdFlattening;
const tmN6 = tmN5 * wgsThirdFlattening;
const tmRectifyingRadius =
    (WGSSemiMajorAxis / (1.0 + wgsThirdFlattening)) * (1.0 + tmN2 / 4.0 + tmN4 / 64.0 + tmN6 / 256.0);

const tmAlpha = [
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
const tmBeta = [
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
const tmDelta = [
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

function zoneCentralMeridianDeg(zone) {
    return zone * 6.0 - 183.0;
}

function latitudeBand(latDeg) {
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

function longitudeZoneStandard(latDeg, lonDeg) {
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

function forwardTM(latDeg, lonDeg, zone, south) {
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

function inverseTM(e, n, zone, south) {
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

function upsConformalFactor() {
    const e = Math.sqrt(wgsE2);
    return (1.0 - wgsF) * Math.exp(e * atanh(e));
}

function polarStereographicRho(latAbsRad) {
    if (latAbsRad >= Math.PI / 2 - 1e-15) {
        return 0;
    }
    const e = Math.sqrt(wgsE2);
    const sinLat = Math.sin(latAbsRad);
    const t = Math.tan(Math.PI / 4 - latAbsRad / 2) / Math.pow((1 - e * sinLat) / (1 + e * sinLat), e / 2);
    const c = upsConformalFactor();
    return (2 * upsScaleK0 * WGSSemiMajorAxis * t) / c;
}

function forwardUPS(latDeg, lonDeg, north) {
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

function inverseUPS(easting, northing, north) {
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

function latLonToGrid(latDeg, lonDeg) {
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

function gridToLatLon(g) {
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

const minEastingIdx = [minUPSSind, minUPSNind, minUTMCols, minUTMCols];
const maxEastingIdx = [32, 27, maxUTMCols, maxUTMCols];
const minNorthingIdx = [minUPSSind, minUPSNind, minUTMsRowTiles, minUTMsRowTiles - (maxUTMsRowTiles - minUTMnRowTiles)];
const maxNorthingIdx = [32, 27, maxUTMnRowTiles + (maxUTMsRowTiles - minUTMnRowTiles), maxUTMnRowTiles];

function checkCoords(utm, state) {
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

function posMod(a, b) {
    let r = a % b;
    if (r < 0) {
        r += b;
    }
    return r;
}

function utmRow(iband, icol, rowPeriodic) {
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

function eastNorthTileIndices(easting, northing) {
    const x = Math.floor(easting * coordMultiply);
    const y = Math.floor(northing * coordMultiply);
    return [Math.trunc(x / tileScaleMicro), Math.trunc(y / tileScaleMicro)];
}

function yTileExpectation(north, yh) {
    if (north) {
        return yh;
    }
    return yh - maxUTMsRowTiles;
}

function resolveBandIndex(latDeg, north) {
    if (latDeg > -latBandAngeps && latDeg < latBandAngeps) {
        if (north) {
            return 0;
        }
        return -1;
    }
    return latitudeBand(latDeg);
}

function writeDigitTail(out, off, digitPairs, easting, northing, xh, yh) {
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

function encodedLen(zone, digitPairs) {
    if (digitPairs === GridZoneOnly) {
        if (zone === ZoneUPS) {
            return 1;
        }
        return 3;
    }
    return (zone === ZoneUPS ? 3 : 5) + digitPairs * 2;
}

function encodeUTM(zone, latDeg, north, easting, northing, digitPairs) {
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

function encodeUPS(north, easting, northing, digitPairs) {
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

function encodeGrid(g, digitPairs, latHint, haveLat) {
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

function mgrsEncode(latDeg, lonDeg, digitPairs) {
    const g = latLonToGrid(latDeg, lonDeg);
    return encodeGrid(g, digitPairs, latDeg, true);
}

function metresFromDigitTail(tail, xh, yh, centerCell) {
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

function compactUpperASCII(ref) {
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

function parseZonePrefix(data) {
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

function decodeUTMGridZone(zone, bandLUT, northp, band) {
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

function decodeUPSGridZone(iband, northp, band) {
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

function decodeUTMNormalized(data, centerCell) {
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

function decodeUPSNormalized(data, centerCell) {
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

function decodeNormalizedParts(data, centerCell) {
    if (data.length === 0) {
        throw new Error("mgrs: invalid MGRS string");
    }
    if (data[0] >= "0" && data[0] <= "9") {
        return decodeUTMNormalized(data, centerCell);
    }
    return decodeUPSNormalized(data, centerCell);
}

function mgrsDecode(reference, centerCell) {
    const data = compactUpperASCII(reference);
    if (data.length === 0) {
        throw new Error("mgrs: invalid MGRS string");
    }
    return decodeNormalizedParts(data, centerCell);
}

function mgrsFormatSpaced(compactOrSpaced) {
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

// ---------------------------------------------------------------------------
// olc package

const encBase = 20;
const pairCodeLen = 10;
const gridCols = 4;
const gridRows = 5;
const sepPos = 8;

const pairPrecision = 8000;
const gridLatFullValue = 3125; // 5**5
const gridLngFullValue = 1024; // 4**5

const finalLatPrecision = pairPrecision * gridLatFullValue;
const finalLngPrecision = pairPrecision * gridLngFullValue;

const latMax = 90;
const lngMax = 180;

const latOffset = latMax * finalLatPrecision;
const lngOffset = lngMax * finalLngPrecision;
const latRange = 2 * latMax * finalLatPrecision;
const lngMod = 2 * lngMax * finalLngPrecision;

const OLC_SEPARATOR = "+";
const OLC_PADDING = "0";
const OLC_ALPHABET = "23456789CFGHJMPQRVWX";
const olcDefaultCodeLen = 10;
const olcMaxCodeLen = 15;

const olcAlphabetIndex = new Map();
for (let i = 0; i < OLC_ALPHABET.length; i++) {
    const c = OLC_ALPHABET[i];
    olcAlphabetIndex.set(c, i);
    olcAlphabetIndex.set(c.toLowerCase(), i);
}

function olcUpper(ch) {
    if (ch >= "a" && ch <= "z") {
        return ch.toUpperCase();
    }
    return ch;
}

function clipLatitude(lat) {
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

function normalizeLng(value) {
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

function longitudeDelta(a, b) {
    const diff = a - b;
    if (diff >= lngMax) {
        return diff - 2 * lngMax;
    }
    if (diff < -lngMax) {
        return diff + 2 * lngMax;
    }
    return diff;
}

function floorMul(degrees, precision) {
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

function latitudeAsInteger(latDegrees) {
    let latVal = floorMul(clipLatitude(latDegrees), finalLatPrecision) + latOffset;
    if (latVal < 0) {
        return 0;
    }
    if (latVal >= latRange) {
        return latRange - 1;
    }
    return latVal;
}

function longitudeAsInteger(lngDegrees) {
    const lngVal = floorMul(normalizeLng(lngDegrees), finalLngPrecision) + lngOffset;
    if (lngVal < 0) {
        return ((lngVal % lngMod) + lngMod) % lngMod;
    }
    if (lngVal >= lngMod) {
        return lngVal % lngMod;
    }
    return lngVal;
}

function clipCodeLen(codeLen) {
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

function pairIndexStep(coordinate) {
    const ndx = coordinate % encBase;
    const remaining = Math.trunc(coordinate / encBase);
    return [OLC_ALPHABET[ndx], remaining];
}

// Writes an encoded code into a fixed 16-slot array mirroring the Go
// integerEncodeTo buffer layout. Returns the encoded length.
function integerEncodeTo(dst, latValIn, lngValIn, codeLenIn) {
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

function olcEncode(lat, lng, codeLen) {
    const buf = new Array(olcMaxCodeLen + 1);
    const n = integerEncodeTo(buf, latitudeAsInteger(lat), longitudeAsInteger(lng), codeLen);
    return buf.slice(0, n).join("");
}

function olcAlphabetIndexOf(ch) {
    const v = olcAlphabetIndex.get(ch);
    return v === undefined ? -1 : v;
}

function stripInto(code, maxLen) {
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

function decodeDigits(code) {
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

function areaCenter(area) {
    return [
        Math.min(area.latLo + (area.latHi - area.latLo) / 2, latMax),
        Math.min(area.lngLo + (area.lngHi - area.lngLo) / 2, lngMax),
    ];
}

function olcCheckError(code) {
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

function olcIsValid(code) {
    return olcCheckError(code) === null;
}

function olcIsShort(code) {
    if (olcCheckError(code) !== null) {
        return false;
    }
    const sep = code.indexOf(OLC_SEPARATOR);
    return sep >= 0 && sep < sepPos;
}

function olcIsFull(code) {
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

function olcDecode(code) {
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

const minTrimmableCodeLen = 6;
const missingPairResolutions = [20, 1, 0.05, 0.0025];
const trimSteps = [
    { resolution: 0.0025, start: 8 },
    { resolution: 0.05, start: 6 },
    { resolution: 1.0, start: 4 },
];

function copyUpper(code, maxLen) {
    const n = Math.min(code.length, maxLen);
    let out = "";
    for (let i = 0; i < n; i++) {
        out += olcUpper(code[i]);
    }
    return out;
}

function olcShorten(code, lat, lng) {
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

function olcRecoverNearest(code, lat, lng) {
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

// ---------------------------------------------------------------------------
// geoparse package

function strictParseFloat(t) {
    // eslint-disable-next-line security/detect-unsafe-regex -- bounded simple alternation
    if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t)) {
        return NaN;
    }
    return Number(t);
}

function strictAtoi(t) {
    if (!/^[+-]?\d+$/.test(t)) {
        return null;
    }
    return parseInt(t, 10);
}

function fieldsOf(s) {
    const trimmed = s.trim();
    if (!trimmed) {
        return [];
    }
    return trimmed.split(/\s+/);
}

function tryParseWGS84(raw) {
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

function parseMetreToken(tok) {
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

function parseUPSFields(fields) {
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

function tryParseUTM(raw) {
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

function geoParse(text, hasRef, refLat, refLon) {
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
function fmtFixed0(x) {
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

function geoFormat(lat, lon, format, hasRef, refLat, refLon, codeLen) {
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
