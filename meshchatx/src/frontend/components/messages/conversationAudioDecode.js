// SPDX-License-Identifier: 0BSD

import { reactive } from "vue";
import {
    MAX_CODEC2_DECODED_RAW_BYTES,
    MAX_CODEC2_ENCODED_BYTES,
    MAX_CODEC2_WAV_BYTES,
    MAX_OPUS_ATTACHMENT_BYTES,
    assertByteLengthAtMost,
} from "../../js/codec2DecodeLimits.js";
import { base64ToArrayBuffer } from "./conversationMessageInfo.js";

const lxmfAudioModeToCodec2ModeMap = reactive({
    // https://github.com/markqvist/LXMF/blob/master/LXMF/LXMF.py#L21
    0x01: "450PWB", // AM_CODEC2_450PWB
    0x02: "450", // AM_CODEC2_450
    0x03: "700C", // AM_CODEC2_700C
    0x04: "1200", // AM_CODEC2_1200
    0x05: "1300", // AM_CODEC2_1300
    0x06: "1400", // AM_CODEC2_1400
    0x07: "1600", // AM_CODEC2_1600
    0x08: "2400", // AM_CODEC2_2400
    0x09: "3200", // AM_CODEC2_3200
});

async function decodeLxmfAudioFieldToBlobUrl(audioField) {
    try {
        // get audio mode and audio bytes from audio field
        const audioMode = audioField.audio_mode;
        const audioBytes = audioField.audio_bytes;

        // handle opus: AM_OPUS_OGG
        if (audioMode === 0x10) {
            return decodeOpusAudioToBlobUrl(audioField.audio_bytes);
        }

        // determine codec2 mode, or skip if unknown
        const codecMode = lxmfAudioModeToCodec2ModeMap[audioMode];
        if (!codecMode) {
            console.log("unsupported audio mode: " + audioMode);
            return null;
        }

        // convert to uint8 array
        let encoded;
        if (typeof audioBytes === "string") {
            encoded = base64ToArrayBuffer(audioBytes);
        } else {
            encoded = new Uint8Array(audioBytes);
        }
        encoded = assertByteLengthAtMost(encoded, MAX_CODEC2_ENCODED_BYTES);

        // decode codec2 audio
        const decoded = assertByteLengthAtMost(
            await Codec2Lib.runDecode(codecMode, encoded),
            MAX_CODEC2_DECODED_RAW_BYTES
        );

        // convert decoded codec2 to wav audio
        const wavAudio = assertByteLengthAtMost(await Codec2Lib.rawToWav(decoded), MAX_CODEC2_WAV_BYTES);

        // create blob from wav audio
        const blob = new Blob([wavAudio], {
            type: "audio/wav",
        });

        // create object url for blob
        return URL.createObjectURL(blob);
    } catch (e) {
        // failed to decode lxmf audio field
        console.log(e);
        return null;
    }
}

async function decodeOpusAudioToBlobUrl(audioBytes) {
    try {
        // convert to uint8 array
        let opusAudioBytes;
        if (typeof audioBytes === "string") {
            opusAudioBytes = base64ToArrayBuffer(audioBytes);
        } else {
            opusAudioBytes = new Uint8Array(audioBytes);
        }
        opusAudioBytes = assertByteLengthAtMost(opusAudioBytes, MAX_OPUS_ATTACHMENT_BYTES);

        // create blob from opus audio
        const blob = new Blob([opusAudioBytes], {
            type: "audio/opus",
        });

        // create object url for blob
        return URL.createObjectURL(blob);
    } catch (e) {
        // failed to decode opus audio
        console.log(e);
        return null;
    }
}

export { lxmfAudioModeToCodec2ModeMap, decodeLxmfAudioFieldToBlobUrl, decodeOpusAudioToBlobUrl };
