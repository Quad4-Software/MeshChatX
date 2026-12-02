// SPDX-License-Identifier: 0BSD

class TelephonePcmCaptureProcessor extends AudioWorkletProcessor {
    constructor(options) {
        super();
        this.frameSamples = options?.processorOptions?.frameSamples || Math.round(globalThis.sampleRate * 0.02);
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
        const ch0 = input[0];
        if (!ch0 || ch0.length === 0) {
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
