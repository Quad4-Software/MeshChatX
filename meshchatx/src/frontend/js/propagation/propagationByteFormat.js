// SPDX-License-Identifier: 0BSD

function bytesToMb(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) {
        return 0;
    }
    return Math.max(0.001, Math.round((n / 1000000) * 1000) / 1000);
}
function mbToBytes(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) {
        return 1000;
    }
    return Math.max(1000, Math.round(n * 1000000));
}

export { bytesToMb, mbToBytes };
