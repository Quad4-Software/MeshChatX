// SPDX-License-Identifier: 0BSD

export function schedulePlaybackTime(nextTime, now, duration) {
    let startAt = nextTime || 0;
    if (startAt < now + 0.02) {
        startAt = now + 0.06;
    }
    if (startAt - now > 0.4) {
        return { startAt: null, nextTime, dropped: true };
    }
    return { startAt, nextTime: startAt + duration, dropped: false };
}

export function opusFrameSamples(frameMs, sampleRate) {
    const valid = [20, 40, 60];
    const clamped = Math.min(60, Math.max(20, Number(frameMs) || 20));
    const rounded = valid.reduce(
        (best, value) => (Math.abs(value - clamped) < Math.abs(best - clamped) ? value : best),
        valid[0]
    );
    return Math.round((rounded / 1000) * sampleRate);
}
