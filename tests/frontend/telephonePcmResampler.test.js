// SPDX-License-Identifier: 0BSD

import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createLinearResampler } from "../../meshchatx/src/frontend/js/telephonePcmResampler.js";

const root = path.resolve(__dirname, "../../meshchatx/src/frontend");
const workletPublic = path.join(root, "public/assets/js/telephone-pcm-capture.worklet.js");
const workletJs = path.join(root, "js/telephone-pcm-capture.worklet.js");

function sine(rate, seconds, freq = 440) {
    const out = new Float32Array(Math.round(rate * seconds));
    for (let i = 0; i < out.length; i += 1) {
        out[i] = 0.5 * Math.sin((2 * Math.PI * freq * i) / rate);
    }
    return out;
}

function chunked(resampler, input, sizes) {
    const parts = [];
    let pos = 0;
    let k = 0;
    while (pos < input.length) {
        const size = Math.min(sizes[k % sizes.length], input.length - pos);
        parts.push(Float32Array.from(resampler.process(input.subarray(pos, pos + size))));
        pos += size;
        k += 1;
    }
    const total = parts.reduce((n, p) => n + p.length, 0);
    const out = new Float32Array(total);
    let offset = 0;
    for (const p of parts) {
        out.set(p, offset);
        offset += p.length;
    }
    return out;
}

describe("createLinearResampler", () => {
    it("returns the same samples when rates match", () => {
        const input = Float32Array.from([0.1, -0.2, 0.3]);
        expect(Array.from(createLinearResampler(48000, 48000).process(input))).toEqual(Array.from(input));
    });

    it("rejects non positive rates", () => {
        expect(() => createLinearResampler(0, 48000)).toThrow(RangeError);
        expect(() => createLinearResampler(44100, -1)).toThrow(RangeError);
    });

    it("handles empty input", () => {
        expect(createLinearResampler(44100, 48000).process(new Float32Array(0)).length).toBe(0);
    });

    it.each([16000, 22050, 44100, 96000])("keeps total length within the edge tolerance at %i Hz", (rate) => {
        const input = sine(rate, 2);
        const out = chunked(createLinearResampler(rate, 48000), input, [128, 441, 1024, 7, 333]);
        expect(Math.abs(out.length - (input.length * 48000) / rate)).toBeLessThanOrEqual(Math.ceil(48000 / rate) + 1);
        expect(out.every(Number.isFinite)).toBe(true);
    });

    it("gives the same result for chunked and whole input", () => {
        const input = sine(44100, 1);
        const whole = createLinearResampler(44100, 48000).process(input);
        const parts = chunked(createLinearResampler(44100, 48000), input, [128, 97, 500, 3]);
        const n = Math.min(whole.length, parts.length);
        expect(Math.abs(whole.length - parts.length)).toBeLessThanOrEqual(1);
        for (let i = 0; i < n; i += 1) {
            expect(Math.abs(whole[i] - parts[i])).toBeLessThan(1e-3);
        }
    });

    it("keeps the tone frequency after resampling", () => {
        const out = chunked(createLinearResampler(44100, 48000), sine(44100, 1, 1000), [128]);
        let crossings = 0;
        for (let i = 1; i < out.length; i += 1) {
            if (out[i - 1] < 0 && out[i] >= 0) crossings += 1;
        }
        expect(Math.abs(crossings - 1000)).toBeLessThanOrEqual(2);
    });
});

function loadWorklet(sampleRate, options) {
    const posted = [];
    let Registered;
    class AudioWorkletProcessor {
        constructor() {
            this.port = { postMessage: (buf) => posted.push(new Int16Array(buf)), onmessage: null };
        }
    }
    const context = {
        AudioWorkletProcessor,
        registerProcessor: (_name, cls) => {
            Registered = cls;
        },
        globalThis: { sampleRate },
        Int16Array,
        Float32Array,
        Math,
        Number,
    };
    vm.runInNewContext(fs.readFileSync(workletPublic, "utf8"), context);
    return { processor: new Registered(options), posted };
}

describe("telephone capture worklet", () => {
    it("ships identical copies", () => {
        expect(fs.readFileSync(workletPublic, "utf8")).toBe(fs.readFileSync(workletJs, "utf8"));
    });

    it("posts 48 kHz chunks of frameSamples when the context runs at 44100", () => {
        const { processor, posted } = loadWorklet(44100, { processorOptions: { frameSamples: 960 } });
        const input = sine(44100, 1);
        for (let i = 0; i + 128 <= input.length; i += 128) {
            processor.process([[input.subarray(i, i + 128)]]);
        }
        expect(posted.length).toBeGreaterThan(0);
        expect(posted.every((chunk) => chunk.length === 960)).toBe(true);
        const totalSamples = posted.length * 960;
        expect(totalSamples).toBeGreaterThan(47000 - 960);
        expect(totalSamples).toBeLessThanOrEqual(48000);
    });

    it("does not resample when the context already runs at 48000", () => {
        const { processor, posted } = loadWorklet(48000, { processorOptions: { frameSamples: 960 } });
        const input = new Float32Array(960);
        input.fill(0.5);
        for (let i = 0; i < 960; i += 128) {
            processor.process([[input.subarray(i, Math.min(i + 128, 960))]]);
        }
        expect(posted.length).toBe(1);
        expect(posted[0][0]).toBe(Math.trunc(0.5 * 0x7fff));
    });

    it("accepts a new frame size over the port", () => {
        const { processor, posted } = loadWorklet(48000, { processorOptions: { frameSamples: 960 } });
        processor.port.onmessage({ data: { frameSamples: 480 } });
        processor.process([[new Float32Array(128)]]);
        for (let i = 0; i < 4; i += 1) processor.process([[new Float32Array(128)]]);
        expect(posted.every((chunk) => chunk.length === 480)).toBe(true);
        expect(posted.length).toBe(1);
    });
});
