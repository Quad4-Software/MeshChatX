// SPDX-License-Identifier: 0BSD

export function createLinearResampler(fromRate, toRate) {
    if (!(fromRate > 0) || !(toRate > 0)) {
        throw new RangeError("sample rates must be positive");
    }
    if (fromRate === toRate) {
        return { process: (input) => input };
    }
    const ratio = fromRate / toRate;
    let last = 0;
    let pos = 1;
    return {
        process(input) {
            const n = input.length + 1;
            if (n === 1) {
                return new Float32Array(0);
            }
            const buf = new Float32Array(n);
            buf[0] = last;
            buf.set(input, 1);
            const out = new Float32Array(Math.ceil((n - 1 - pos) / ratio) + 2);
            let count = 0;
            while (pos + 1 < n) {
                const i = Math.floor(pos);
                const f = pos - i;
                out[count] = buf[i] * (1 - f) + buf[i + 1] * f;
                count += 1;
                pos += ratio;
            }
            pos -= n - 1;
            last = buf[n - 1];
            return out.subarray(0, count);
        },
    };
}
