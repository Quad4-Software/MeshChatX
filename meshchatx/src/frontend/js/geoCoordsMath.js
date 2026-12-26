// SPDX-License-Identifier: 0BSD

// Shared math helpers for the MGRS, OLC, and geoparse engines.

// ---------------------------------------------------------------------------
// shared math helpers

export const degRad = Math.PI / 180;
export const radDeg = 180 / Math.PI;

export function sinh(x) {
    return Math.sinh(x);
}
export function atanh(x) {
    return Math.atanh(x);
}

export function normalizeLonDeltaRad(dlam) {
    const twoPi = 2 * Math.PI;
    while (dlam > Math.PI) {
        dlam -= twoPi;
    }
    while (dlam < -Math.PI) {
        dlam += twoPi;
    }
    return dlam;
}

export function normalizeLongitudeDeg(lonDeg) {
    let lon = (lonDeg + 180) % 360;
    if (lon < 0) {
        lon += 360;
    }
    return lon - 180;
}

// nextafter towards +inf for finite positive x, via bit manipulation.
export const _nextUpBuf = new ArrayBuffer(8);
export const _nextUpF64 = new Float64Array(_nextUpBuf);
export const _nextUpU64 = new BigUint64Array(_nextUpBuf);

export function nextUp(x) {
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
