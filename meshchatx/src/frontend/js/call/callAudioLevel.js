// SPDX-License-Identifier: 0BSD

export function capturePeakLevel(samples) {
    if (!samples || samples.length === 0) return 0;
    let peak = 0;
    for (let i = 0; i < samples.length; i += 1) {
        const value = Math.abs(samples[i]);
        if (value > peak) peak = value;
    }
    return peak;
}
export function extractInt16Samples(payload) {
    if (!payload) return null;
    if (payload instanceof ArrayBuffer) {
        // Int16Array throws on an odd byteLength; drop the trailing
        // byte instead of crashing the frame handler.
        return new Int16Array(payload, 0, payload.byteLength >> 1);
    }
    if (ArrayBuffer.isView(payload)) {
        const byteLengthEven = Math.floor(payload.byteLength / 2) * 2;
        return new Int16Array(payload.buffer, payload.byteOffset, byteLengthEven / 2);
    }
    return null;
}
export function computeSignalLevel(samples, scale = 1) {
    if (!samples || samples.length === 0) return 0;
    let peak = 0;
    let sumSq = 0;
    for (let i = 0; i < samples.length; i += 1) {
        const value = Math.abs(samples[i]) / scale;
        if (value > peak) peak = value;
        sumSq += value * value;
    }
    const rms = Math.sqrt(sumSq / samples.length);
    const boosted = Math.max(peak * 0.8, rms * 2.4);
    return normalizeAudioLevel(boosted);
}
export function normalizeAudioLevel(level) {
    if (!Number.isFinite(level)) return 0;
    const normalized = level > 1 && level <= 100 ? level / 100 : level;
    return Math.max(0, Math.min(1, normalized));
}
export function formatBitrate(bps) {
    const rate = Number(bps) || 0;
    if (rate < 1000) return `${Math.round(rate)} bps`;
    if (rate < 1000000) return `${(rate / 1000).toFixed(1)} kbps`;
    return `${(rate / 1000000).toFixed(2)} Mbps`;
}
