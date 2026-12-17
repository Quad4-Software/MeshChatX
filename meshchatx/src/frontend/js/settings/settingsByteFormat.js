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

function formatByteSize(bytes) {
    const value = Number(bytes);
    if (!Number.isFinite(value) || value < 0) return "0 B";
    if (value < 1000) return `${Math.round(value)} B`;
    if (value < 1000 * 1000) return `${(value / 1000).toFixed(1)} KB`;
    if (value < 1000 * 1000 * 1000) return `${(value / (1000 * 1000)).toFixed(2)} MB`;
    return `${(value / (1000 * 1000 * 1000)).toFixed(2)} GB`;
}

export { bytesToMb, mbToBytes, formatByteSize };
