// SPDX-License-Identifier: 0BSD

import { ref } from "vue";
import {
    WEB_AUDIO_MIC_TOAST_KEY,
    classifyGetUserMediaError,
    isBraveBrowser,
    isMeshChatXAndroid as detectMeshChatXAndroid,
    promptMicrophoneAccess,
    queryMicrophonePermissionState,
} from "../../js/webAudioMicPermission";
import { extractInt16Samples, computeSignalLevel, normalizeAudioLevel } from "../../js/call/callAudioLevel.js";
import { resolveMissingMicErrorKey, resizeAudioVisualizerCanvas } from "../../js/call/callPageUi.js";
import { ensureAudioContextRunning } from "../../js/audioContextUtils.js";
import { createLinearResampler } from "../../js/telephonePcmResampler.js";
import { opusFrameSamples, schedulePlaybackTime } from "../../js/telephonePlaybackScheduler.js";
import ToastUtils from "../../js/ToastUtils";

const telephonePcmCaptureWorkletUrl = "/assets/js/telephone-pcm-capture.worklet.js";

export function useCallWebAudio(options = {}) {
    const {
        t,
        config,
        activeCall,
        webAudioBridgeRequired,
        webAudioBridgeEnabled,
        selectedAudioInputId,
        selectedAudioOutputId,
        audioWs,
        audioCtx,
        audioStream,
        audioSourceNode,
        audioNoiseHighpass,
        audioNoiseCompressor,
        audioProcessor,
        audioWorkletNode,
        audioSilentGain,
        audioFrameMs,
        webAudioStartBlocked,
        webAudioMicReady,
        webAudioStartInFlight,
        remoteAudioEl,
        remoteAudioDest,
        useAndroidNativeTelephone,
        androidNativeTelephoneListener,
        localAudioLevel,
        remoteAudioLevel,
        localAudioTarget,
        remoteAudioTarget,
        visualizerRafId,
        visualizerPhase,
        visualizerEnabled,
        prevCallTxBytes,
        prevCallRxBytes,
        updateConfig,
        logWebAudioFailure,
        getMediaDevicesApi,
        getUserMediaWithMicFallback,
        refreshAudioDevices,
    } = options;

    const callAudioVisualizer = ref(null);

    let _webAudioStartGen = 0;
    let _audioAttachRetries = 0;
    let _playbackNextTime = 0;
    let _remoteAudioDestCtx = null;
    let _remoteAudioSinkId = null;
    let webAudioFrameMs = 20;

    function disableAudioVisualizer() {
        visualizerEnabled.value = false;
        stopAudioVisualizer();
    }
    function updateVisualizerFromCallStats(newCall, oldCall) {
        if (!newCall || newCall.status !== 6) {
            prevCallTxBytes.value = 0;
            prevCallRxBytes.value = 0;
            localAudioTarget.value = 0;
            remoteAudioTarget.value = 0;
            return;
        }

        // Real PCM levels are preferred, and this is a fallback when bridge/native
        // audio telemetry is unavailable but link stats are present.
        if (audioWs.value || useAndroidNativeTelephone.value) {
            prevCallTxBytes.value = Number(newCall.tx_bytes || 0);
            prevCallRxBytes.value = Number(newCall.rx_bytes || 0);
            return;
        }

        const tx = Number(newCall.tx_bytes || 0);
        const rx = Number(newCall.rx_bytes || 0);
        const prevTx = oldCall && oldCall.hash === newCall.hash ? prevCallTxBytes.value : tx;
        const prevRx = oldCall && oldCall.hash === newCall.hash ? prevCallRxBytes.value : rx;
        const txDelta = Math.max(0, tx - prevTx);
        const rxDelta = Math.max(0, rx - prevRx);

        // Convert byte deltas to subtle activity levels with soft cap.
        const txLevel = normalizeAudioLevel(Math.log10(1 + txDelta) / 2.8);
        const rxLevel = normalizeAudioLevel(Math.log10(1 + rxDelta) / 2.8);
        localAudioTarget.value = Math.max(localAudioTarget.value, txLevel);
        remoteAudioTarget.value = Math.max(remoteAudioTarget.value, rxLevel);
        localAudioLevel.value = Math.max(localAudioLevel.value, localAudioTarget.value);
        remoteAudioLevel.value = Math.max(remoteAudioLevel.value, remoteAudioTarget.value);

        prevCallTxBytes.value = tx;
        prevCallRxBytes.value = rx;
    }
    function startAudioVisualizer() {
        if (!visualizerEnabled.value || visualizerRafId.value) {
            return;
        }
        if (typeof window.requestAnimationFrame !== "function" || typeof window.cancelAnimationFrame !== "function") {
            disableAudioVisualizer();
            return;
        }
        const canvas = callAudioVisualizer.value;
        if (!canvas || typeof canvas.getContext !== "function") {
            return;
        }
        if (!resizeAudioVisualizerCanvas(canvas)) {
            disableAudioVisualizer();
            return;
        }
        const ctx = canvas.getContext("2d");
        if (!ctx) {
            disableAudioVisualizer();
            return;
        }

        const loop = () => {
            const currentCanvas = callAudioVisualizer.value;
            if (!currentCanvas || typeof currentCanvas.getContext !== "function") {
                stopAudioVisualizer();
                return;
            }
            if (!resizeAudioVisualizerCanvas(currentCanvas)) {
                disableAudioVisualizer();
                return;
            }
            const currentCtx = currentCanvas.getContext("2d");
            if (!currentCtx) {
                disableAudioVisualizer();
                return;
            }

            const width = currentCanvas.width;
            const height = currentCanvas.height;
            const centerY = height / 2;
            visualizerPhase.value += 0.065;
            localAudioTarget.value *= 0.985;
            remoteAudioTarget.value *= 0.985;
            localAudioLevel.value = Math.max(localAudioLevel.value * 0.965, localAudioTarget.value);
            remoteAudioLevel.value = Math.max(remoteAudioLevel.value * 0.965, remoteAudioTarget.value);

            currentCtx.clearRect(0, 0, width, height);
            currentCtx.fillStyle = "rgba(10, 12, 18, 0.9)";
            currentCtx.fillRect(0, 0, width, height);

            currentCtx.strokeStyle = "rgba(156, 163, 175, 0.22)";
            currentCtx.lineWidth = 1;
            currentCtx.beginPath();
            currentCtx.moveTo(0, centerY);
            currentCtx.lineTo(width, centerY);
            currentCtx.stroke();

            const drawWave = (level, color, phaseOffset, direction) => {
                const clampedLevel = normalizeAudioLevel(level);
                if (clampedLevel < 0.003) {
                    return;
                }
                const amp = clampedLevel * (height * 0.4);
                currentCtx.beginPath();
                currentCtx.strokeStyle = color;
                currentCtx.lineWidth = 2;
                const step = 4;
                for (let x = 0; x <= width; x += step) {
                    const t = (x / width) * Math.PI * 6 + visualizerPhase.value + phaseOffset;
                    const envelope = 0.5 + 0.5 * Math.sin((x / width) * Math.PI);
                    const y = centerY + direction * Math.sin(t) * amp * envelope;
                    if (x === 0) {
                        currentCtx.moveTo(x, y);
                    } else {
                        currentCtx.lineTo(x, y);
                    }
                }
                currentCtx.stroke();
            };

            drawWave(localAudioLevel.value, "rgba(34, 211, 238, 0.95)", 0, -1);
            drawWave(remoteAudioLevel.value, "rgba(167, 139, 250, 0.95)", Math.PI / 2, 1);

            visualizerRafId.value = window.requestAnimationFrame(loop);
        };

        visualizerRafId.value = window.requestAnimationFrame(loop);
    }
    function stopAudioVisualizer() {
        if (visualizerRafId.value) {
            window.cancelAnimationFrame(visualizerRafId.value);
            visualizerRafId.value = null;
        }
        localAudioLevel.value = 0;
        remoteAudioLevel.value = 0;
        localAudioTarget.value = 0;
        remoteAudioTarget.value = 0;
    }
    function isMeshChatXAndroid() {
        return detectMeshChatXAndroid();
    }
    function getAudioContextConstructor() {
        return window.AudioContext || window.webkitAudioContext || null;
    }
    async function disableWebAudioBridgeWithError(errorKey, error, stage = "unknown") {
        logWebAudioFailure(stage, error);
        ToastUtils.error(t(errorKey), 5000, WEB_AUDIO_MIC_TOAST_KEY);
        // On Android / headless hosts the backend forces web audio. Permanently
        // clearing the config flag just creates a retry/toast loop.
        if (!isMeshChatXAndroid() && !webAudioBridgeRequired.value) {
            if (config.value) {
                config.value.telephone_web_audio_enabled = false;
            }
            try {
                await updateConfig({ telephone_web_audio_enabled: false });
            } catch (updateError) {
                logWebAudioFailure("disable-config-update", updateError);
            }
        }
        stopWebAudio();
    }
    async function ensureWebAudio(webAudioStatus) {
        if (webAudioStatus && typeof webAudioStatus.required === "boolean") {
            webAudioBridgeRequired.value = webAudioStatus.required;
        }
        if (!webAudioStatus?.enabled) {
            stopWebAudio();
            return;
        }
        // Do not start web audio during voicemail
        if (activeCall.value?.is_voicemail) {
            stopWebAudio();
            return;
        }
        if (activeCall.value && webAudioStatus.enabled) {
            audioFrameMs.value = webAudioStatus.frame_ms || 60;
            await startWebAudio();
        } else {
            stopWebAudio();
        }
    }
    async function onToggleWebAudio(newVal) {
        if (!config.value) return;
        if (webAudioBridgeRequired.value && !newVal) {
            return;
        }
        const previousValue = config.value.telephone_web_audio_enabled;
        config.value.telephone_web_audio_enabled = newVal;
        try {
            if (newVal) {
                const permitted = await requestAudioPermission();
                if (!permitted) {
                    config.value.telephone_web_audio_enabled = false;
                    await updateConfig({ telephone_web_audio_enabled: false });
                    return;
                }
            }
            await updateConfig({ telephone_web_audio_enabled: newVal });
            if (newVal) {
                if (activeCall.value) {
                    await startWebAudio();
                }
            } else {
                stopWebAudio();
            }
        } catch {
            // revert on failure
            config.value.telephone_web_audio_enabled = previousValue;
        }
    }
    async function restartWebAudio() {
        webAudioStartBlocked.value = false;
        stopWebAudio();
        await startWebAudio();
    }
    // A startWebAudio() attempt goes stale once stopWebAudio() ran while
    // an await was in flight (call ended, bridge disabled, device
    // restart, or unmount) or the call went away. stopWebAudio() bumps
    // _webAudioStartGen to invalidate the in-flight attempt.
    function _isWebAudioStartStale(startGen) {
        return startGen !== (_webAudioStartGen || 0) || !activeCall.value;
    }
    async function startWebAudio() {
        if (!activeCall.value) {
            return;
        }
        if (isMeshChatXAndroid()) {
            stopWebAudio();
            if (!window.MeshChatXAndroid || typeof window.MeshChatXAndroid.startTelephoneNativeAudio !== "function") {
                await disableWebAudioBridgeWithError(
                    "call.web_audio_not_available",
                    new Error("Native audio bridge not linked"),
                    "start-android-missing"
                );
                return;
            }
            const telMic = window.MeshChatXAndroid.isTelephoneNativeAudioAvailable;
            const micOk =
                typeof telMic === "function"
                    ? telMic()
                    : window.MeshChatXAndroid.isNativePcmAudioAvailable?.() === true;
            if (!micOk) {
                await disableWebAudioBridgeWithError(
                    "call.microphone_permission_denied",
                    new Error("RECORD_AUDIO not granted"),
                    "start-android-perm"
                );
                return;
            }
            const ret = window.MeshChatXAndroid.startTelephoneNativeAudio();
            if (ret !== "ok") {
                await disableWebAudioBridgeWithError(
                    "call.web_audio_not_available",
                    new Error(String(ret || "native start")),
                    "start-android"
                );
                return;
            }
            _bindAndroidNativeTelephone();
            useAndroidNativeTelephone.value = true;
            return;
        }
        if (audioWs.value && audioWs.value.readyState === WebSocket.OPEN) {
            try {
                audioWs.value.send(JSON.stringify({ type: "attach" }));
            } catch {
                // ignore
            }
            await ensureAudioContextRunning(audioCtx.value);
            return;
        }
        if (audioWs.value) {
            stopWebAudio();
        }
        if (webAudioStartInFlight.value || webAudioStartBlocked.value) {
            return;
        }
        webAudioStartInFlight.value = true;
        const startGen = _webAudioStartGen || 0;
        try {
            if (typeof window !== "undefined" && window.isSecureContext === false) {
                webAudioStartBlocked.value = true;
                await disableWebAudioBridgeWithError(
                    "call.microphone_insecure_context",
                    new Error("insecure context"),
                    "start-preflight-insecure"
                );
                return;
            }
            const mediaDevices = getMediaDevicesApi();
            if (!mediaDevices) {
                webAudioStartBlocked.value = true;
                await disableWebAudioBridgeWithError(
                    "call.web_audio_not_available",
                    new Error("navigator.mediaDevices is unavailable"),
                    "start-preflight-media-devices"
                );
                return;
            }
            // First capture must be unconstrained. enumerateDevices before
            // permission can lock onto Brave farbling ids and skip the prompt.
            selectedAudioInputId.value = "__meshchat_default_in__";
            const stream = await getUserMediaWithMicFallback(mediaDevices);
            if (_isWebAudioStartStale(startGen)) {
                // Call ended, web audio stopped, or the page unmounted
                // while the permission prompt was open — do not
                // resurrect the mic pipeline.
                try {
                    stream.getTracks().forEach((track) => track.stop());
                } catch {
                    // ignore
                }
                stopWebAudio();
                return;
            }
            audioStream.value = stream;
            webAudioMicReady.value = true;
            webAudioStartBlocked.value = false;
            await refreshAudioDevices();
            if (_isWebAudioStartStale(startGen)) {
                stopWebAudio();
                return;
            }

            if (!audioCtx.value) {
                const AudioContextCtor = getAudioContextConstructor();
                if (!AudioContextCtor) {
                    throw new Error("AudioContext is unavailable");
                }
                try {
                    audioCtx.value = new AudioContextCtor({ sampleRate: 48000 });
                } catch {
                    audioCtx.value = new AudioContextCtor();
                }
            }

            await ensureAudioContextRunning(audioCtx.value);
            if (_isWebAudioStartStale(startGen)) {
                stopWebAudio();
                return;
            }

            const source = audioCtx.value.createMediaStreamSource(stream);
            audioSourceNode.value = source;
            let captureInput = source;

            // Lightweight mic cleanup stage before PCM capture:
            // - High-pass removes low rumble/fan hum.
            // - Compressor smooths sudden peaks and lifts speech intelligibility.
            if (
                typeof audioCtx.value.createBiquadFilter === "function" &&
                typeof audioCtx.value.createDynamicsCompressor === "function"
            ) {
                try {
                    const highpass = audioCtx.value.createBiquadFilter();
                    highpass.type = "highpass";
                    highpass.frequency.value = 120;
                    highpass.Q.value = 0.707;

                    const compressor = audioCtx.value.createDynamicsCompressor();
                    compressor.threshold.value = -45;
                    compressor.knee.value = 30;
                    compressor.ratio.value = 3;
                    compressor.attack.value = 0.003;
                    compressor.release.value = 0.25;

                    source.connect(highpass);
                    highpass.connect(compressor);
                    captureInput = compressor;
                    audioNoiseHighpass.value = highpass;
                    audioNoiseCompressor.value = compressor;
                } catch (filterErr) {
                    logWebAudioFailure("telephone-noise-filter", filterErr);
                }
            }
            const wsProtocol = window.location.protocol === "https:" ? "wss:" : "ws:";
            const url = `${wsProtocol}//${window.location.host}/ws/telephone/audio`;

            const sendMicPcmToWs = (arrayBuffer) => {
                if (!audioWs.value || audioWs.value.readyState !== WebSocket.OPEN) {
                    return;
                }
                // Real-time audio cannot usefully queue deep; on a stalled
                // network drop frames rather than grow bufferedAmount
                // without bound (~96 KB/s at 48 kHz/16-bit).
                if (audioWs.value.bufferedAmount > 256 * 1024) {
                    return;
                }
                if (arrayBuffer && arrayBuffer.byteLength > 0) {
                    audioWs.value.send(arrayBuffer);
                }
            };

            const floatChannelToInt16PcmBuffer = (ch0) => {
                const pcm = new Int16Array(ch0.length);
                for (let i = 0; i < ch0.length; i += 1) {
                    const s = ch0[i];
                    pcm[i] = Math.max(-1, Math.min(1, s)) * 0x7fff;
                }
                return pcm.buffer;
            };

            let micTapNode = null;

            if (
                globalThis.isSecureContext !== false &&
                audioCtx.value.audioWorklet &&
                typeof audioCtx.value.audioWorklet.addModule === "function"
            ) {
                try {
                    await audioCtx.value.audioWorklet.addModule(telephonePcmCaptureWorkletUrl);
                    if (_isWebAudioStartStale(startGen)) {
                        stopWebAudio();
                        return;
                    }
                    const processor = new AudioWorkletNode(audioCtx.value, "telephone-pcm-capture", {
                        numberOfInputs: 1,
                        numberOfOutputs: 1,
                        channelCount: 1,
                        processorOptions: {
                            frameSamples: opusFrameSamples(webAudioFrameMs || 20, 48000),
                        },
                    });
                    processor.port.onmessage = (event) => {
                        const pcmBuffer = event.data;
                        sendMicPcmToWs(pcmBuffer);
                        const samples = extractInt16Samples(pcmBuffer);
                        if (samples && samples.length > 0) {
                            const level = computeSignalLevel(samples, 0x7fff);
                            localAudioTarget.value = Math.max(localAudioTarget.value, level);
                            localAudioLevel.value = Math.max(localAudioLevel.value, localAudioTarget.value);
                        }
                    };
                    captureInput.connect(processor);
                    audioWorkletNode.value = processor;
                    micTapNode = processor;
                } catch (workletErr) {
                    logWebAudioFailure("telephone-worklet-add", workletErr);
                }
            }

            if (!micTapNode) {
                if (typeof audioCtx.value.createScriptProcessor !== "function") {
                    await disableWebAudioBridgeWithError(
                        "call.web_audio_not_available",
                        new Error("AudioWorklet and ScriptProcessor capture are unavailable"),
                        "start-preflight-audio-capture"
                    );
                    return;
                }
                try {
                    const scriptNode = audioCtx.value.createScriptProcessor(4096, 1, 1);
                    const scriptResampler = createLinearResampler(audioCtx.value.sampleRate || 48000, 48000);
                    scriptNode.onaudioprocess = (e) => {
                        const ch0 = e.inputBuffer.getChannelData(0);
                        if (!ch0 || ch0.length === 0) {
                            return;
                        }
                        const level = computeSignalLevel(ch0, 1);
                        localAudioTarget.value = Math.max(localAudioTarget.value, level);
                        localAudioLevel.value = Math.max(localAudioLevel.value, localAudioTarget.value);
                        sendMicPcmToWs(floatChannelToInt16PcmBuffer(scriptResampler.process(ch0)));
                    };
                    captureInput.connect(scriptNode);
                    audioProcessor.value = scriptNode;
                    micTapNode = scriptNode;
                } catch (scriptErr) {
                    await disableWebAudioBridgeWithError(
                        "call.web_audio_not_available",
                        scriptErr,
                        "start-preflight-script-processor"
                    );
                    return;
                }
            }

            const silentGain = audioCtx.value.createGain();
            silentGain.gain.value = 0;
            audioSilentGain.value = silentGain;
            micTapNode.connect(silentGain);
            silentGain.connect(audioCtx.value.destination);

            const ws = new WebSocket(url);
            ws.binaryType = "arraybuffer";
            ws.onopen = () => {
                ws.send(JSON.stringify({ type: "attach" }));
            };
            ws.onmessage = (event) => {
                if (typeof event.data === "string") {
                    try {
                        const msg = JSON.parse(event.data);
                        if (msg.type === "web_audio.ready") {
                            webAudioFrameMs = msg.frame_ms;
                            if (audioWorkletNode.value) {
                                audioWorkletNode.value.port.postMessage({
                                    frameSamples: opusFrameSamples(msg.frame_ms, 48000),
                                });
                            }
                        }
                        if (msg.type === "error") {
                            const errMsg = typeof msg.message === "string" ? msg.message : "";
                            if (errMsg.includes("Web audio is disabled in config")) {
                                if (!webAudioBridgeRequired.value && config.value) {
                                    config.value.telephone_web_audio_enabled = false;
                                }
                                stopWebAudio();
                                return;
                            }
                            logWebAudioFailure("ws-server-error", new Error(msg.message || "unknown"));
                            if (
                                activeCall.value &&
                                typeof msg.message === "string" &&
                                msg.message.includes("No active call")
                            ) {
                                // Cap attach retries — an ended call whose
                                // ws stayed open would otherwise retry at
                                // ~6.6 req/sec forever.
                                _audioAttachRetries = (_audioAttachRetries || 0) + 1;
                                if (_audioAttachRetries > 100) {
                                    return;
                                }
                                window.setTimeout(() => {
                                    try {
                                        if (audioWs.value && audioWs.value.readyState === WebSocket.OPEN) {
                                            audioWs.value.send(JSON.stringify({ type: "attach" }));
                                        }
                                    } catch {
                                        // ignore
                                    }
                                }, 150);
                            } else {
                                _audioAttachRetries = 0;
                            }
                        }
                    } catch {
                        // ignore non-json
                    }
                    return;
                }
                playRemotePcm(event.data);
            };
            ws.onerror = () => {
                stopWebAudio();
            };
            ws.onclose = () => {
                stopWebAudio();
            };
            audioWs.value = ws;
            refreshAudioDevices();
        } catch (err) {
            webAudioStartBlocked.value = true;
            const permissionState = await queryMicrophonePermissionState();
            const errorKey = classifyGetUserMediaError(err, {
                permissionState,
                isBrave: isBraveBrowser(),
            });
            await disableWebAudioBridgeWithError(errorKey, err, "start-catch");
        } finally {
            webAudioStartInFlight.value = false;
        }
    }
    async function onRefreshAudioDevices() {
        const permitted = await requestAudioPermission();
        if (!permitted || !activeCall.value || !webAudioBridgeEnabled.value) {
            return;
        }
        await restartWebAudio();
    }
    async function requestAudioPermission() {
        try {
            if (isMeshChatXAndroid()) {
                const tel = window.MeshChatXAndroid?.isTelephoneNativeAudioAvailable;
                if (typeof tel === "function" && tel()) {
                    webAudioMicReady.value = true;
                    webAudioStartBlocked.value = false;
                    return true;
                }
                if (window.MeshChatXAndroid?.isNativePcmAudioAvailable?.()) {
                    webAudioMicReady.value = true;
                    webAudioStartBlocked.value = false;
                    return true;
                }
            }
            if (typeof window !== "undefined" && window.isSecureContext === false) {
                ToastUtils.error(t("call.microphone_insecure_context"), 5000, WEB_AUDIO_MIC_TOAST_KEY);
                return false;
            }
            const mediaDevices = getMediaDevicesApi();
            if (!mediaDevices) {
                throw new Error("navigator.mediaDevices is unavailable");
            }
            // Wide-open { audio: true } is what opens the permission dialog.
            // Do not follow a failed probe with processing constraints.
            selectedAudioInputId.value = "__meshchat_default_in__";
            await promptMicrophoneAccess(mediaDevices);
            webAudioMicReady.value = true;
            webAudioStartBlocked.value = false;
            await refreshAudioDevices();
            return true;
        } catch (e) {
            logWebAudioFailure("request-permission", e);
            webAudioStartBlocked.value = true;
            const errorKey = await resolveMissingMicErrorKey(e);
            ToastUtils.error(t(errorKey), 5000, WEB_AUDIO_MIC_TOAST_KEY);
            return false;
        }
    }
    function playRemotePcm(arrayBuffer) {
        if (!audioCtx.value || !arrayBuffer) {
            return;
        }
        const pcm = extractInt16Samples(arrayBuffer);
        if (!pcm) return;
        if (pcm.length === 0) return;
        const remoteLevel = computeSignalLevel(pcm, 0x7fff);
        remoteAudioTarget.value = Math.max(remoteAudioTarget.value, remoteLevel);
        remoteAudioLevel.value = Math.max(remoteAudioLevel.value, remoteAudioTarget.value);
        const floatBuf = new Float32Array(pcm.length);
        for (let i = 0; i < pcm.length; i += 1) {
            floatBuf[i] = pcm[i] / 0x7fff;
        }
        const audioBuffer = audioCtx.value.createBuffer(1, floatBuf.length, 48000);
        audioBuffer.copyToChannel(floatBuf, 0);
        const bufferSource = audioCtx.value.createBufferSource();
        bufferSource.buffer = audioBuffer;
        const schedule = schedulePlaybackTime(_playbackNextTime || 0, audioCtx.value.currentTime, audioBuffer.duration);
        _playbackNextTime = schedule.nextTime;
        if (schedule.dropped) {
            return;
        }
        const sinkId = selectedAudioOutputId.value;
        const useSetSinkId =
            sinkId && sinkId !== "__meshchat_default_out__" && "setSinkId" in HTMLMediaElement.prototype;
        if (useSetSinkId) {
            if (!remoteAudioEl.value) {
                remoteAudioEl.value = new Audio();
                remoteAudioEl.value.autoplay = true;
            }
            // Reuse one MediaStreamAudioDestinationNode for the element.
            // Building a fresh node and re-pointing srcObject on every
            // PCM frame (~16/s) makes the output crackle.
            if (!remoteAudioDest.value || _remoteAudioDestCtx !== audioCtx.value) {
                remoteAudioDest.value = audioCtx.value.createMediaStreamDestination();
                _remoteAudioDestCtx = audioCtx.value;
                remoteAudioEl.value.srcObject = remoteAudioDest.value.stream;
                _remoteAudioSinkId = null;
            }
            if (_remoteAudioSinkId !== sinkId) {
                _remoteAudioSinkId = sinkId;
                remoteAudioEl.value.setSinkId(sinkId).catch((err) => console.warn("setSinkId failed", err));
            }
            bufferSource.connect(remoteAudioDest.value);
            bufferSource.start(schedule.startAt);
        } else {
            bufferSource.connect(audioCtx.value.destination);
            bufferSource.start(schedule.startAt);
        }
    }
    function _bindAndroidNativeTelephone() {
        _unbindAndroidNativeTelephone();
        androidNativeTelephoneListener.value = (ev) => {
            const d = ev && ev.detail;
            if (d && d.kind === "levels") {
                localAudioTarget.value = Math.max(localAudioTarget.value, normalizeAudioLevel(d.tx_level));
                remoteAudioTarget.value = Math.max(remoteAudioTarget.value, normalizeAudioLevel(d.rx_level));
                localAudioLevel.value = Math.max(localAudioLevel.value, localAudioTarget.value);
                remoteAudioLevel.value = Math.max(remoteAudioLevel.value, remoteAudioTarget.value);
                return;
            }
            if (d && d.kind === "error" && d.detail) {
                logWebAudioFailure("android-native", new Error(String(d.sub || d.detail || "error")));
            }
        };
        window.addEventListener("meshchatx-native-telephone-audio", androidNativeTelephoneListener.value);
    }
    function _unbindAndroidNativeTelephone() {
        if (androidNativeTelephoneListener.value) {
            window.removeEventListener("meshchatx-native-telephone-audio", androidNativeTelephoneListener.value);
            androidNativeTelephoneListener.value = null;
        }
    }
    function stopWebAudio() {
        // Invalidate any in-flight startWebAudio() so it cannot rebuild
        // the mic/WS pipeline after teardown (call end, unmount, restart).
        _webAudioStartGen = (_webAudioStartGen || 0) + 1;
        _audioAttachRetries = 0;
        if (useAndroidNativeTelephone.value) {
            _unbindAndroidNativeTelephone();
            useAndroidNativeTelephone.value = false;
            try {
                if (window.MeshChatXAndroid?.stopTelephoneNativeAudio) {
                    window.MeshChatXAndroid.stopTelephoneNativeAudio();
                }
            } catch (e) {
                logWebAudioFailure("android-native-stop", e);
            }
        }
        const ws = audioWs.value;
        audioWs.value = null;
        _playbackNextTime = 0;
        webAudioFrameMs = 20;
        if (ws) {
            try {
                ws.onopen = null;
                ws.onmessage = null;
                ws.onerror = null;
                ws.onclose = null;
                ws.close();
            } catch {
                // ignore
            }
        }
        if (audioSourceNode.value) {
            try {
                audioSourceNode.value.disconnect();
            } catch {
                // ignore
            }
            audioSourceNode.value = null;
        }
        if (audioNoiseHighpass.value) {
            try {
                audioNoiseHighpass.value.disconnect();
            } catch {
                // ignore
            }
            audioNoiseHighpass.value = null;
        }
        if (audioNoiseCompressor.value) {
            try {
                audioNoiseCompressor.value.disconnect();
            } catch {
                // ignore
            }
            audioNoiseCompressor.value = null;
        }
        if (audioProcessor.value) {
            try {
                audioProcessor.value.disconnect();
            } catch {
                // ignore
            }
            audioProcessor.value = null;
        }
        if (audioWorkletNode.value) {
            try {
                audioWorkletNode.value.port.onmessage = null;
            } catch {
                // ignore
            }
            try {
                audioWorkletNode.value.disconnect();
            } catch {
                // ignore
            }
            audioWorkletNode.value = null;
        }
        if (audioStream.value) {
            audioStream.value.getTracks().forEach((t) => t.stop());
            audioStream.value = null;
        }
        if (remoteAudioEl.value) {
            remoteAudioEl.value.srcObject = null;
            remoteAudioEl.value = null;
        }
        remoteAudioDest.value = null;
        _remoteAudioDestCtx = null;
        _remoteAudioSinkId = null;
        if (audioSilentGain.value) {
            try {
                audioSilentGain.value.disconnect();
            } catch {
                // ignore
            }
            audioSilentGain.value = null;
        }
        if (audioCtx.value && audioCtx.value.state !== "closed" && typeof audioCtx.value.close === "function") {
            audioCtx.value.close().catch(() => {
                // ignore
            });
        }
        audioCtx.value = null;
    }

    return {
        callAudioVisualizer,
        disableAudioVisualizer,
        updateVisualizerFromCallStats,
        startAudioVisualizer,
        stopAudioVisualizer,
        isMeshChatXAndroid,
        getAudioContextConstructor,
        disableWebAudioBridgeWithError,
        ensureWebAudio,
        onToggleWebAudio,
        restartWebAudio,
        _isWebAudioStartStale,
        startWebAudio,
        onRefreshAudioDevices,
        requestAudioPermission,
        playRemotePcm,
        _bindAndroidNativeTelephone,
        _unbindAndroidNativeTelephone,
        stopWebAudio,
    };
}
