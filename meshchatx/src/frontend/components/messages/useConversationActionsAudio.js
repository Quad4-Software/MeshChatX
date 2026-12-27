// SPDX-License-Identifier: 0BSD

import {
    MAX_CODEC2_DECODED_RAW_BYTES,
    MAX_CODEC2_ENCODED_BYTES,
    MAX_CODEC2_WAV_BYTES,
    MAX_OPUS_ATTACHMENT_BYTES,
    assertByteLengthAtMost,
} from "../../js/codec2DecodeLimits.js";

export function useConversationActionsAudio(options = {}) {
    let _audioDecodeInFlight;
    const {
        _hexEqual,
        conversationLive,
        lxmfAudioModeToCodec2ModeMap,
        lxmfMessageAudioAttachmentCache,
        props,
        rememberAudioAttachment,
        selectedPeerChatItems,
    } = options;

    async function processAudioForSelectedPeerChatItems() {
        if (!_audioDecodeInFlight) {
            _audioDecodeInFlight = new Set();
        }
        const peerHash = props.selectedPeer?.destination_hash;
        const audioEpoch = conversationLive._audioEpoch || 0;
        for (const chatItem of selectedPeerChatItems.value) {
            if (
                conversationLive._unmounted ||
                (conversationLive._audioEpoch || 0) !== audioEpoch ||
                !_hexEqual(props.selectedPeer?.destination_hash, peerHash)
            ) {
                return;
            }
            const hash = chatItem.lxmf_message?.hash;
            // skip if no audio, or if audio bytes are missing (must be downloaded manually)
            if (!chatItem.lxmf_message?.fields?.audio || !chatItem.lxmf_message.fields.audio.audio_bytes) {
                continue;
            }

            // skip if audio already cached or another run is decoding it
            if (lxmfMessageAudioAttachmentCache[hash] || _audioDecodeInFlight.has(hash)) {
                continue;
            }

            // decode audio to blob url
            _audioDecodeInFlight.add(hash);
            try {
                const objectUrl = await decodeLxmfAudioFieldToBlobUrl(chatItem.lxmf_message.fields.audio);
                if (
                    conversationLive._unmounted ||
                    (conversationLive._audioEpoch || 0) !== audioEpoch ||
                    !_hexEqual(props.selectedPeer?.destination_hash, peerHash)
                ) {
                    if (typeof objectUrl === "string" && objectUrl.startsWith("blob:")) {
                        try {
                            URL.revokeObjectURL(objectUrl);
                        } catch {
                            /* ignore */
                        }
                    }
                    return;
                }
                if (!objectUrl) {
                    continue;
                }

                rememberAudioAttachment(hash, objectUrl);
            } finally {
                _audioDecodeInFlight.delete(hash);
            }
        }
    }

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

    function base64ToArrayBuffer(base64) {
        return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    }

    return {
        processAudioForSelectedPeerChatItems,
        decodeLxmfAudioFieldToBlobUrl,
        decodeOpusAudioToBlobUrl,
        base64ToArrayBuffer,
        get _audioDecodeInFlight() {
            return _audioDecodeInFlight;
        },
    };
}
