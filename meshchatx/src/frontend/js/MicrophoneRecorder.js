/**
 * Records microphone input as 16-bit PCM and returns a WAV Blob.
 *
 * Produces a self-contained WAV/PCM payload (Float32 samples captured via
 * Web Audio, downmixed to mono and quantised to int16) so the backend can
 * encode the audio to OGG/Opus using LXST's OpusFileSink without relying
 * on ffmpeg or any browser MediaRecorder container output.
 */
import microphoneRecorderWorkletSource from "./MicrophoneRecorder.worklet.js?raw";

class MicrophoneRecorder {
    constructor() {
        this.microphoneMediaStream = null;
        this.audioContext = null;
        this.sourceNode = null;
        this.processorNode = null;
        this.silentGainNode = null;
        this.pcmChunks = [];
        this.sampleRate = 0;
        this.channels = 1;
        this._workletBlobUrl = null;
        this._scriptProcessorCapture = false;
        this._startPromise = null;
        this._captureSeq = 0;
    }

    cleanupMediaStream() {
        this._captureSeq += 1;
        if (!this.microphoneMediaStream) {
            return;
        }
        this.microphoneMediaStream.getTracks().forEach((track) => {
            try {
                track.stop();
            } catch {
                // ignore track stop failures
            }
        });
        this.microphoneMediaStream = null;
    }

    teardownAudioGraph() {
        try {
            if (this.processorNode?.port) {
                this.processorNode.port.onmessage = null;
            }
        } catch {
            // ignore
        }
        try {
            if (this._scriptProcessorCapture && this.processorNode) {
                this.processorNode.onaudioprocess = null;
            }
        } catch {
            // ignore
        }
        this._scriptProcessorCapture = false;
        try {
            this.processorNode?.disconnect?.();
        } catch {
            // ignore disconnect failures
        }
        try {
            this.silentGainNode?.disconnect?.();
        } catch {
            // ignore disconnect failures
        }
        try {
            this.sourceNode?.disconnect?.();
        } catch {
            // ignore disconnect failures
        }
        if (this._workletBlobUrl) {
            try {
                URL.revokeObjectURL(this._workletBlobUrl);
            } catch {
                // ignore
            }
            this._workletBlobUrl = null;
        }
        if (this.audioContext && typeof this.audioContext.close === "function") {
            try {
                const closeResult = this.audioContext.close();
                if (closeResult && typeof closeResult.catch === "function") {
                    closeResult.catch(() => {});
                }
            } catch {
                // ignore close failures
            }
        }
        this.processorNode = null;
        this.silentGainNode = null;
        this.sourceNode = null;
        this.audioContext = null;
    }

    async _tryStartMicrophoneWorkletCapture() {
        if (globalThis.isSecureContext === false) {
            return false;
        }
        if (!this.audioContext.audioWorklet || typeof this.audioContext.audioWorklet.addModule !== "function") {
            return false;
        }
        const AudioWorkletNodeCtor = globalThis.AudioWorkletNode;
        if (typeof AudioWorkletNodeCtor !== "function") {
            return false;
        }
        const workletBlob = new Blob([microphoneRecorderWorkletSource], {
            type: "application/javascript",
        });
        this._workletBlobUrl = URL.createObjectURL(workletBlob);
        try {
            await this.audioContext.audioWorklet.addModule(this._workletBlobUrl);
        } catch {
            try {
                URL.revokeObjectURL(this._workletBlobUrl);
            } catch {
                // ignore
            }
            this._workletBlobUrl = null;
            return false;
        }
        try {
            this.processorNode = new AudioWorkletNodeCtor(this.audioContext, "microphone-pcm-float", {
                numberOfInputs: 1,
                numberOfOutputs: 1,
                channelCount: 1,
            });
        } catch {
            try {
                URL.revokeObjectURL(this._workletBlobUrl);
            } catch {
                // ignore
            }
            this._workletBlobUrl = null;
            this.processorNode = null;
            return false;
        }
        this.processorNode.port.onmessage = (event) => {
            const buf = event.data;
            if (!buf || typeof buf.byteLength !== "number" || buf.byteLength === 0) {
                return;
            }
            this.pcmChunks.push(new Float32Array(buf.slice(0)));
        };
        return true;
    }

    _tryStartMicrophoneScriptProcessorCapture() {
        if (typeof this.audioContext.createScriptProcessor !== "function") {
            return false;
        }
        let node;
        try {
            node = this.audioContext.createScriptProcessor(4096, 1, 1);
        } catch {
            return false;
        }
        this._scriptProcessorCapture = true;
        node.onaudioprocess = (e) => {
            const ch0 = e.inputBuffer.getChannelData(0);
            if (!ch0 || ch0.length === 0) {
                return;
            }
            const copy = new Float32Array(ch0.length);
            copy.set(ch0);
            this.pcmChunks.push(copy);
        };
        this.processorNode = node;
        return true;
    }

    /**
     * Re-entrancy guard: concurrent callers share the same in-flight start
     * instead of racing a second getUserMedia/audio graph into existence.
     * @returns {Promise<boolean>}
     */
    start() {
        if (!this._startPromise) {
            this._startPromise = this._start().finally(() => {
                this._startPromise = null;
            });
        }
        return this._startPromise;
    }

    _stopStreamTracks(stream) {
        if (!stream || typeof stream.getTracks !== "function") {
            return;
        }
        stream.getTracks().forEach((track) => {
            try {
                track.stop();
            } catch {
                // ignore track stop failures
            }
        });
    }

    async _start() {
        const captureSeq = this._captureSeq;
        try {
            this.pcmChunks = [];
            this._scriptProcessorCapture = false;

            if (!navigator?.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
                return false;
            }

            const AudioContextCtor = globalThis.AudioContext || globalThis.webkitAudioContext;
            if (typeof AudioContextCtor !== "function") {
                return false;
            }

            const stream = await navigator.mediaDevices.getUserMedia({
                audio: true,
            });
            if (captureSeq !== this._captureSeq) {
                this._stopStreamTracks(stream);
                return false;
            }
            this.microphoneMediaStream = stream;

            this.audioContext = new AudioContextCtor();
            if (typeof this.audioContext.resume === "function") {
                try {
                    await this.audioContext.resume();
                } catch {
                    // ignore resume failures
                }
            }
            if (captureSeq !== this._captureSeq) {
                this.cleanupMediaStream();
                this.teardownAudioGraph();
                return false;
            }

            this.sampleRate = this.audioContext.sampleRate || 48000;
            this.channels = 1;

            this.sourceNode = this.audioContext.createMediaStreamSource(this.microphoneMediaStream);

            const workletOk = await this._tryStartMicrophoneWorkletCapture();
            if (captureSeq !== this._captureSeq) {
                this.cleanupMediaStream();
                this.teardownAudioGraph();
                return false;
            }
            if (!workletOk) {
                const scriptOk = this._tryStartMicrophoneScriptProcessorCapture();
                if (!scriptOk) {
                    this.cleanupMediaStream();
                    this.teardownAudioGraph();
                    return false;
                }
            }

            this.sourceNode.connect(this.processorNode);
            this.silentGainNode = this.audioContext.createGain();
            this.silentGainNode.gain.value = 0;
            this.processorNode.connect(this.silentGainNode);
            this.silentGainNode.connect(this.audioContext.destination);

            if (typeof this.audioContext.resume === "function") {
                try {
                    await this.audioContext.resume();
                } catch {
                    // ignore resume failures
                }
            }
            if (captureSeq !== this._captureSeq) {
                this.cleanupMediaStream();
                this.teardownAudioGraph();
                return false;
            }

            return true;
        } catch {
            this.cleanupMediaStream();
            this.teardownAudioGraph();
            return false;
        }
    }

    async stop() {
        if (!this.audioContext || !this.processorNode) {
            throw new Error("Cannot stop recording before start()");
        }

        const sampleRate = this.sampleRate;
        const channels = this.channels;
        const chunks = this.pcmChunks;

        this.teardownAudioGraph();
        this.cleanupMediaStream();
        this.pcmChunks = [];

        const samples = MicrophoneRecorder._mergeFloat32Chunks(chunks);
        const wav = MicrophoneRecorder._encodeWavPcm16(samples, sampleRate, channels);
        return new Blob([wav], { type: "audio/wav" });
    }

    static _mergeFloat32Chunks(chunks) {
        let total = 0;
        for (const c of chunks) {
            total += c.length;
        }
        const merged = new Float32Array(total);
        let offset = 0;
        for (const c of chunks) {
            merged.set(c, offset);
            offset += c.length;
        }
        return merged;
    }

    static _encodeWavPcm16(samples, sampleRate, channels) {
        const dataBytes = samples.length * 2;
        const buffer = new ArrayBuffer(44 + dataBytes);
        const view = new DataView(buffer);
        let p = 0;

        const writeString = (s) => {
            for (let i = 0; i < s.length; i++) {
                view.setUint8(p + i, s.charCodeAt(i));
            }
            p += s.length;
        };
        const writeUint32 = (n) => {
            view.setUint32(p, n, true);
            p += 4;
        };
        const writeUint16 = (n) => {
            view.setUint16(p, n, true);
            p += 2;
        };

        writeString("RIFF");
        writeUint32(36 + dataBytes);
        writeString("WAVE");
        writeString("fmt ");
        writeUint32(16);
        writeUint16(1);
        writeUint16(channels);
        writeUint32(sampleRate);
        writeUint32(sampleRate * channels * 2);
        writeUint16(channels * 2);
        writeUint16(16);
        writeString("data");
        writeUint32(dataBytes);

        for (let i = 0; i < samples.length; i++, p += 2) {
            let s = samples[i];
            if (s > 1) s = 1;
            else if (s < -1) s = -1;
            view.setInt16(p, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
        }

        return buffer;
    }
}

export default MicrophoneRecorder;
