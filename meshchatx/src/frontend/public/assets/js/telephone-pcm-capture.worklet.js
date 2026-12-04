// SPDX-License-Identifier: 0BSD

const TARGET_RATE = 48000;

function createLinearResampler(fromRate, toRate) {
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

class TelephonePcmCaptureProcessor extends AudioWorkletProcessor {
    constructor(options) {
        super();
        this.frameSamples = options?.processorOptions?.frameSamples || Math.round(TARGET_RATE * 0.02);
        this.resampler = createLinearResampler(globalThis.sampleRate || TARGET_RATE, TARGET_RATE);
        this.pending = new Int16Array(0);
        this.port.onmessage = (event) => {
            const size = Number(event.data?.frameSamples);
            if (Number.isFinite(size) && size > 0) {
                this.frameSamples = Math.floor(size);
            }
        };
    }

    process(inputs) {
        const input = inputs[0];
        if (!input || input.length === 0) {
            return true;
        }
        const raw = input[0];
        if (!raw || raw.length === 0) {
            return true;
        }
        const ch0 = this.resampler.process(raw);
        if (ch0.length === 0) {
            return true;
        }
        const merged = new Int16Array(this.pending.length + ch0.length);
        merged.set(this.pending, 0);
        const offset = this.pending.length;
        for (let i = 0; i < ch0.length; i += 1) {
            const s = ch0[i];
            merged[offset + i] = Math.max(-1, Math.min(1, s)) * 0x7fff;
        }
        let position = 0;
        while (position + this.frameSamples <= merged.length) {
            const chunk = merged.slice(position, position + this.frameSamples);
            this.port.postMessage(chunk.buffer, [chunk.buffer]);
            position += this.frameSamples;
        }
        this.pending = merged.slice(position);
        return true;
    }
}

registerProcessor("telephone-pcm-capture", TelephonePcmCaptureProcessor);
