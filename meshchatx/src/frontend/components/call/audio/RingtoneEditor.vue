<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="space-y-6">
        <!-- Header -->
        <div class="flex items-center justify-between">
            <div>
                <h3 class="text-lg font-bold text-sem-fg">Edit Ringtone</h3>
                <p class="text-xs text-sem-fg-muted">{{ ringtone.display_name }}</p>
            </div>
            <button class="p-2 hover:bg-sem-surface-muted rounded-full transition-colors" @click="$emit('close')">
                <MaterialDesignIcon icon-name="close" class="size-6 text-sem-fg-muted" />
            </button>
        </div>

        <!-- Waveform Container -->
        <div
            class="relative bg-sem-surface-muted/50 rounded-2xl p-4 border border-sem-border min-h-[200px] flex flex-col justify-center"
        >
            <div v-if="loading" class="flex flex-col items-center justify-center space-y-3">
                <div
                    class="size-8 border-4 border-sem-action-info/20 border-t-sem-action-info rounded-full animate-spin"
                ></div>
                <p class="text-sm text-sem-fg-muted font-medium">Loading audio...</p>
            </div>

            <div v-show="!loading" class="relative">
                <canvas ref="waveform" class="w-full h-40 cursor-pointer" @mousedown="handleWaveformClick"></canvas>

                <!-- Playback Progress -->
                <div
                    class="absolute top-0 bottom-0 w-0.5 bg-sem-info z-10 pointer-events-none"
                    :style="{ left: progressPercent + '%' }"
                ></div>

                <!-- Selection Overlays -->
                <div
                    class="absolute top-0 bottom-0 bg-sem-warning/15 border-x-2 border-sem-action-info z-20"
                    :style="{ left: startPercent + '%', width: endPercent - startPercent + '%' }"
                >
                    <!-- Handles -->
                    <div
                        class="absolute top-1/2 -left-3 -translate-y-1/2 size-6 bg-sem-surface dark:bg-sem-surface-muted border-2 border-sem-action-info rounded-full shadow-lg cursor-ew-resize flex items-center justify-center group"
                        @mousedown.stop.prevent="startDragging('start')"
                    >
                        <div class="w-0.5 h-3 bg-sem-info group-hover:h-4 transition-all"></div>
                    </div>
                    <div
                        class="absolute top-1/2 -right-3 -translate-y-1/2 size-6 bg-sem-surface dark:bg-sem-surface-muted border-2 border-sem-action-info rounded-full shadow-lg cursor-ew-resize flex items-center justify-center group"
                        @mousedown.stop.prevent="startDragging('end')"
                    >
                        <div class="w-0.5 h-3 bg-sem-info group-hover:h-4 transition-all"></div>
                    </div>
                </div>
            </div>
        </div>

        <!-- Controls -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div class="space-y-4">
                <div class="flex items-center justify-between">
                    <span class="text-sm font-bold text-sem-fg-muted">Time Range</span>
                    <span class="text-[10px] font-mono text-sem-fg-muted"
                        >{{ formatTime(startTime) }} - {{ formatTime(endTime) }} ({{
                            formatTime(endTime - startTime)
                        }})</span
                    >
                </div>
                <div class="flex gap-4">
                    <div class="flex-1">
                        <label class="block text-[10px] uppercase font-bold text-sem-fg-muted mb-1">Start</label>
                        <input
                            v-model.number="startTime"
                            type="number"
                            step="0.01"
                            min="0"
                            :max="endTime"
                            class="w-full bg-sem-surface-muted border-none rounded-lg text-sm px-3 py-2 focus:ring-2 focus:ring-sem-accent text-sem-fg"
                        />
                    </div>
                    <div class="flex-1">
                        <label class="block text-[10px] uppercase font-bold text-sem-fg-muted mb-1">End</label>
                        <input
                            v-model.number="endTime"
                            type="number"
                            step="0.01"
                            :min="startTime"
                            :max="totalDuration"
                            class="w-full bg-sem-surface-muted border-none rounded-lg text-sm px-3 py-2 focus:ring-2 focus:ring-sem-accent text-sem-fg"
                        />
                    </div>
                </div>
            </div>

            <div class="flex flex-col justify-end">
                <button
                    class="flex items-center justify-center gap-2 py-3 rounded-xl font-bold transition-all w-full"
                    :class="
                        isPlaying
                            ? 'bg-sem-action-warning text-sem-action-warning-text shadow-lg shadow-sem-action-warning/20'
                            : 'bg-sem-action-primary text-sem-action-primary-text shadow-lg shadow-sem-action-primary/20'
                    "
                    @click="togglePlay"
                >
                    <MaterialDesignIcon :icon-name="isPlaying ? 'pause' : 'play'" class="size-5" />
                    {{ isPlaying ? "Pause Selection" : "Play Selection" }}
                </button>
            </div>
        </div>

        <!-- Footer Actions -->
        <div class="pt-6 border-t border-sem-border flex items-center justify-between">
            <div class="flex items-center gap-2">
                <input
                    id="saveAsNew"
                    v-model="saveAsNew"
                    type="checkbox"
                    class="rounded-sm border-sem-border text-sem-info focus:ring-sem-accent"
                />
                <label for="saveAsNew" class="text-sm text-sem-fg-muted cursor-pointer">Save as new ringtone</label>
            </div>
            <div class="flex items-center gap-3">
                <button
                    class="px-4 py-2 text-sm font-bold text-sem-fg-muted hover:text-sem-fg dark:hover:text-sem-fg-secondary transition-colors"
                    @click="$emit('close')"
                >
                    Cancel
                </button>
                <button
                    :disabled="saving || loading"
                    class="px-6 py-2 bg-sem-surface dark:bg-sem-surface text-white dark:text-sem-fg rounded-xl text-sm font-bold shadow-lg transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                    @click="save"
                >
                    <MaterialDesignIcon v-if="saving" icon-name="loading" class="size-4 animate-spin" />
                    {{ saving ? "Saving..." : "Save Audio" }}
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { useTranslateUi } from "../../../js/localeLoader.js";
import MaterialDesignIcon from "../../MaterialDesignIcon.vue";
import { apiPath } from "../../../js/constants";
import * as telephoneApi from "../../../js/api/telephone.js";
import ToastUtils from "../../../js/ToastUtils";
import { decodeAudioArrayBuffer, ensureAudioContextRunning } from "../../../js/audioContextUtils.js";

defineOptions({ name: "RingtoneEditor" });

const props = defineProps({
    ringtone: {
        type: Object,
        required: true,
    },
});

const emit = defineEmits(["close", "saved"]);

const t = useTranslateUi();

const loading = ref(true);
const saving = ref(false);
const audioBuffer = ref(null);
const audioContext = ref(null);
const sourceNode = ref(null);
const startTime = ref(0);
const endTime = ref(0);
const totalDuration = ref(0);
const isPlaying = ref(false);
const playbackStartTime = ref(0);
const playbackStartOffset = ref(0);
const progressPercent = ref(0);
let animationFrame = null;
const dragging = ref(null);
const saveAsNew = ref(false);
const waveform = ref(null);
let unmounted = false;

const startPercent = computed(() => (startTime.value / totalDuration.value) * 100 || 0);
const endPercent = computed(() => (endTime.value / totalDuration.value) * 100 || 100);

function drawWaveform() {
    const canvas = waveform.value;
    if (!canvas || !audioBuffer.value) return;

    const ctx = canvas.getContext("2d");
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    canvas.width = width * window.devicePixelRatio;
    canvas.height = height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

    const data = audioBuffer.value.getChannelData(0);
    const step = Math.ceil(data.length / width);
    const amp = height / 2;

    ctx.clearRect(0, 0, width, height);
    ctx.beginPath();
    ctx.moveTo(0, amp);

    ctx.strokeStyle = isDarkMode() ? "#3f3f46" : "#e4e4e7";
    ctx.lineWidth = 1;

    for (let i = 0; i < width; i++) {
        let min = 1.0;
        let max = -1.0;
        for (let j = 0; j < step; j++) {
            const datum = data[i * step + j];
            if (datum < min) min = datum;
            if (datum > max) max = datum;
        }
        ctx.moveTo(i, amp + min * amp);
        ctx.lineTo(i, amp + max * amp);
    }
    ctx.stroke();

    const startX = (startTime.value / totalDuration.value) * width;
    const endX = (endTime.value / totalDuration.value) * width;

    ctx.beginPath();
    ctx.strokeStyle = "#3b82f6";
    ctx.lineWidth = 1.5;
    for (let i = Math.floor(startX); i < Math.ceil(endX); i++) {
        let min = 1.0;
        let max = -1.0;
        for (let j = 0; j < step; j++) {
            const datum = data[i * step + j];
            if (datum < min) min = datum;
            if (datum > max) max = datum;
        }
        ctx.moveTo(i, amp + min * amp);
        ctx.lineTo(i, amp + max * amp);
    }
    ctx.stroke();
}

function isDarkMode() {
    return document.documentElement.classList.contains("dark");
}

function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = (seconds % 60).toFixed(2);
    return `${mins}:${secs.padStart(5, "0")}`;
}

function startDragging(type) {
    dragging.value = type;
}

function stopDragging() {
    dragging.value = null;
    drawWaveform();
}

function handleDragging(e) {
    if (!dragging.value) return;

    const canvas = waveform.value;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const time = (x / rect.width) * totalDuration.value;

    if (dragging.value === "start") {
        startTime.value = Math.min(time, endTime.value - 0.1);
    } else if (dragging.value === "end") {
        endTime.value = Math.max(time, startTime.value + 0.1);
    }
}

function handleWaveformClick(e) {
    const canvas = waveform.value;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const time = (x / rect.width) * totalDuration.value;

    if (time < startTime.value) {
        startTime.value = time;
    } else if (time > endTime.value) {
        endTime.value = time;
    }
    drawWaveform();
}

function togglePlay() {
    if (isPlaying.value) {
        stopPlayback();
    } else {
        startPlayback();
    }
}

function ensurePlaybackContext() {
    if (audioContext.value) {
        return audioContext.value;
    }
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (typeof AudioContextCtor !== "function") {
        return null;
    }
    try {
        audioContext.value = new AudioContextCtor();
    } catch {
        return null;
    }
    return audioContext.value;
}

function stopPlayback() {
    if (sourceNode.value) {
        sourceNode.value.stop();
        sourceNode.value = null;
    }
    isPlaying.value = false;
    progressPercent.value = 0;
    cancelAnimationFrame(animationFrame);
}

function updateProgress() {
    if (!isPlaying.value || !audioContext.value) return;

    const elapsed = audioContext.value.currentTime - playbackStartTime.value;
    const currentTime = playbackStartOffset.value + elapsed;
    progressPercent.value = (currentTime / totalDuration.value) * 100;

    if (currentTime >= endTime.value) {
        stopPlayback();
        return;
    }

    animationFrame = requestAnimationFrame(updateProgress);
}

async function startPlayback() {
    if (!audioBuffer.value) return;

    try {
        stopPlayback();

        const ctx = ensurePlaybackContext();
        const running = await ensureAudioContextRunning(ctx);
        if (!running) {
            return;
        }

        const node = running.createBufferSource();
        node.buffer = audioBuffer.value;
        node.connect(running.destination);

        playbackStartOffset.value = startTime.value;
        playbackStartTime.value = running.currentTime;

        node.start(0, startTime.value, endTime.value - startTime.value);
        sourceNode.value = node;
        isPlaying.value = true;

        node.onended = () => {
            isPlaying.value = false;
            progressPercent.value = 0;
            cancelAnimationFrame(animationFrame);
        };

        updateProgress();
    } catch (error) {
        console.error("RingtoneEditor: playback failed:", error);
    }
}

function audioBufferToWav(buffer) {
    const numOfChan = buffer.numberOfChannels;
    const length = buffer.length * numOfChan * 2 + 44;
    const buffer_arr = new ArrayBuffer(length);
    const view = new DataView(buffer_arr);
    const channels = [];
    let i;
    let sample;
    let offset = 0;
    let pos = 0;

    const setUint16 = (data) => {
        view.setUint16(pos, data, true);
        pos += 2;
    };

    const setUint32 = (data) => {
        view.setUint32(pos, data, true);
        pos += 4;
    };

    const writeString = (string) => {
        for (let j = 0; j < string.length; j++) {
            view.setUint8(pos + j, string.charCodeAt(j));
        }
        pos += string.length;
    };

    writeString("RIFF");
    setUint32(length - 8);
    writeString("WAVE");
    writeString("fmt ");
    setUint32(16);
    setUint16(1);
    setUint16(numOfChan);
    setUint32(buffer.sampleRate);
    setUint32(buffer.sampleRate * 2 * numOfChan);
    setUint16(numOfChan * 2);
    setUint16(16);
    writeString("data");
    setUint32(length - pos - 4);

    for (i = 0; i < buffer.numberOfChannels; i++) channels.push(buffer.getChannelData(i));

    while (pos < length) {
        for (i = 0; i < numOfChan; i++) {
            sample = Math.max(-1, Math.min(1, channels[i][offset]));
            sample = (sample < 0 ? sample * 0x8000 : sample * 0x7fff) | 0;
            view.setInt16(pos, sample, true);
            pos += 2;
        }
        offset++;
    }

    return new Blob([buffer_arr], { type: "audio/wav" });
}

async function save() {
    try {
        saving.value = true;

        const sampleRate = audioBuffer.value.sampleRate;
        const startSample = Math.floor(startTime.value * sampleRate);
        const endSample = Math.floor(endTime.value * sampleRate);
        const frameCount = endSample - startSample;

        const offlineCtx = new OfflineAudioContext(audioBuffer.value.numberOfChannels, frameCount, sampleRate);

        const trimmedBuffer = offlineCtx.createBuffer(audioBuffer.value.numberOfChannels, frameCount, sampleRate);

        for (let channel = 0; channel < audioBuffer.value.numberOfChannels; channel++) {
            const data = audioBuffer.value.getChannelData(channel);
            const trimmedData = trimmedBuffer.getChannelData(channel);
            for (let idx = 0; idx < frameCount; idx++) {
                trimmedData[idx] = data[startSample + idx];
            }
        }

        const blob = audioBufferToWav(trimmedBuffer);

        const formData = new FormData();
        const filename = saveAsNew.value ? `edited_${props.ringtone.filename}` : props.ringtone.filename;

        formData.append("file", blob, filename);

        await telephoneApi.uploadRingtones(formData, {
            headers: { "Content-Type": "multipart/form-data" },
        });

        ToastUtils.success(t("call.ringtone_saved"));
        emit("saved");
        emit("close");
    } catch (e) {
        console.error("Failed to save ringtone:", e);
        ToastUtils.error(t("call.failed_save_ringtone"));
    } finally {
        saving.value = false;
    }
}

async function loadAudio() {
    try {
        loading.value = true;
        const response = await window.api.get(apiPath(`/telephone/ringtones/${props.ringtone.id}/audio`), {
            responseType: "arraybuffer",
        });
        const arrayBuffer = response.data;

        audioBuffer.value = await decodeAudioArrayBuffer(arrayBuffer);
        if (unmounted) return;

        totalDuration.value = audioBuffer.value.duration;
        startTime.value = 0;
        endTime.value = totalDuration.value;

        nextTick(() => {
            drawWaveform();
        });
    } catch (e) {
        console.error("Failed to load audio:", e);
        ToastUtils.error(t("call.failed_load_audio_edit"));
        emit("close");
    } finally {
        loading.value = false;
    }
}

onMounted(() => {
    loadAudio();
    window.addEventListener("mousemove", handleDragging);
    window.addEventListener("mouseup", stopDragging);
    window.addEventListener("resize", drawWaveform);
});

onBeforeUnmount(() => {
    unmounted = true;
    stopPlayback();
    window.removeEventListener("mousemove", handleDragging);
    window.removeEventListener("mouseup", stopDragging);
    window.removeEventListener("resize", drawWaveform);
    if (audioContext.value) {
        audioContext.value.close();
    }
});
</script>

<style scoped>
canvas {
    image-rendering: pixelated;
}
</style>
