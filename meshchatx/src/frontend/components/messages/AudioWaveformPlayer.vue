<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        class="audio-waveform-player flex items-center gap-3 p-2 rounded-xl transition-all w-full min-w-0"
        :class="[isOutbound ? 'bg-sem-fg/10 text-sem-fg' : 'bg-sem-surface-muted text-sem-fg']"
    >
        <!-- Play/Pause Button -->
        <button
            class="flex items-center justify-center size-10 rounded-full shrink-0 transition-all active:scale-90"
            :class="[
                isOutbound
                    ? 'bg-sem-fg/15 hover:bg-sem-fg/25 text-sem-fg'
                    : 'bg-sem-action-primary hover:bg-sem-action-primary-hover text-sem-action-primary-text',
            ]"
            @click="togglePlay"
        >
            <MaterialDesignIcon :icon-name="isPlaying ? 'pause' : 'play'" class="size-6" />
        </button>

        <!-- Waveform and Progress -->
        <div class="flex-1 relative h-11 group cursor-pointer min-w-0" @mousedown="handleWaveformClick">
            <div v-if="loading" class="absolute inset-0 flex items-center justify-center">
                <div
                    class="size-4 border-2 border-current/20 border-t-current rounded-full animate-spin opacity-50"
                ></div>
            </div>

            <canvas v-show="!loading" ref="waveform" class="w-full h-full"></canvas>

            <!-- Progress Line -->
            <div
                v-if="!loading && (isPlaying || progressPercent > 0)"
                class="absolute top-0 bottom-0 w-0.5 bg-sem-accent z-10 pointer-events-none transition-[left] duration-100 ease-linear"
                :style="{ left: progressPercent + '%' }"
            ></div>

            <!-- Hover Seek Line -->
            <div
                class="absolute top-0 bottom-0 w-px bg-current opacity-0 group-hover:opacity-20 z-0 pointer-events-none"
                :style="{ left: hoverPercent + '%' }"
            ></div>
        </div>

        <!-- Time Info -->
        <div class="text-[10px] font-mono opacity-60 tabular-nums select-none shrink-0 pr-1">
            {{ formatTime(currentTime) }} / {{ formatTime(totalDuration) }}
        </div>
    </div>
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import { decodeAudioArrayBuffer, ensureAudioContextRunning } from "../../js/audioContextUtils.js";

defineOptions({ name: "AudioWaveformPlayer" });

const props = defineProps({
    src: {
        type: String,
        required: true,
    },
    isOutbound: {
        type: Boolean,
        default: false,
    },
});

const emit = defineEmits(["play"]);

const loading = ref(true);
const audioBuffer = ref(null);
const audioContext = ref(null);
const sourceNode = ref(null);
const audioElement = ref(null);
const blobUrl = ref(null);
const playbackMode = ref(null);
const useElementPlayback = ref(false);
const audioBytes = ref(null);
const audioMimeType = ref("");
const totalDuration = ref(0);
const currentTime = ref(0);
const isPlaying = ref(false);
const playbackStartTime = ref(0);
const playbackStartOffset = ref(0);
const progressPercent = ref(0);
const hoverPercent = ref(0);
let animationFrame = null;
let darkObserver = null;
let resizeObserver = null;
const waveform = ref(null);
let unmounted = false;
let loadGeneration = 0;
let cachedWaveColor = "";
let cachedCssWidth = 0;
let cachedCssHeight = 0;
let canvasSized = false;
let conversationResizeHandler = null;

function refreshWaveColor() {
    const canvas = waveform.value;
    cachedWaveColor = (canvas && getComputedStyle(canvas).color) || "#000";
}

function sizeCanvas() {
    const canvas = waveform.value;
    if (!canvas) {
        return false;
    }
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width <= 0 || height <= 0) {
        return false;
    }
    const dpr = window.devicePixelRatio || 1;
    const nextW = Math.max(1, Math.round(width * dpr));
    const nextH = Math.max(1, Math.round(height * dpr));
    if (!canvasSized || canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW;
        canvas.height = nextH;
        canvasSized = true;
    }
    cachedCssWidth = width;
    cachedCssHeight = height;
    return true;
}

function teardownElementPlayback() {
    if (audioElement.value) {
        try {
            audioElement.value.pause();
        } catch {
            // ignore
        }
        audioElement.value = null;
    }
    if (blobUrl.value) {
        try {
            URL.revokeObjectURL(blobUrl.value);
        } catch {
            // ignore
        }
        blobUrl.value = null;
    }
    playbackMode.value = null;
}

function drawWaveform() {
    const canvas = waveform.value;
    if (!canvas || !audioBuffer.value) return;
    if (!sizeCanvas()) return;

    const ctx = canvas.getContext("2d");
    const width = cachedCssWidth;
    const height = cachedCssHeight;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const data = audioBuffer.value.getChannelData(0);
    const step = Math.ceil(data.length / width);
    const amp = height / 2;

    ctx.clearRect(0, 0, width, height);

    if (!cachedWaveColor) {
        refreshWaveColor();
    }
    const waveFg = cachedWaveColor || "#000";

    ctx.beginPath();
    ctx.globalAlpha = 0.25;
    ctx.strokeStyle = waveFg;
    ctx.lineWidth = 1.5;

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

    const progressX = (progressPercent.value / 100) * width;
    if (progressX > 0) {
        ctx.beginPath();
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = waveFg;
        ctx.lineWidth = 2;
        for (let i = 0; i < progressX; i++) {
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
}

function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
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

function startBufferPlayback(ctx, startOffset) {
    const node = ctx.createBufferSource();
    node.buffer = audioBuffer.value;
    node.connect(ctx.destination);

    playbackMode.value = "webaudio";
    playbackStartOffset.value = startOffset;
    playbackStartTime.value = ctx.currentTime;

    node.start(0, startOffset);
    sourceNode.value = node;
    isPlaying.value = true;
    emit("play");

    node.onended = () => {
        if (isPlaying.value) {
            isPlaying.value = false;
            currentTime.value = totalDuration.value;
            progressPercent.value = 100;
            cancelAnimationFrame(animationFrame);
            drawWaveform();
        }
    };

    updateProgress();
}

function ensureAudioElement() {
    if (audioElement.value) {
        return audioElement.value;
    }
    if (!audioBytes.value || typeof Audio === "undefined") {
        return null;
    }
    if (!blobUrl.value && typeof URL.createObjectURL === "function") {
        const type = audioMimeType.value.startsWith("audio/") ? audioMimeType.value : "";
        blobUrl.value = URL.createObjectURL(new Blob([audioBytes.value], { type }));
    }
    if (!blobUrl.value) {
        return null;
    }
    const el = new Audio(blobUrl.value);
    el.preload = "auto";
    el.onended = () => {
        if (isPlaying.value && playbackMode.value === "element") {
            isPlaying.value = false;
            currentTime.value = totalDuration.value;
            progressPercent.value = 100;
            cancelAnimationFrame(animationFrame);
            drawWaveform();
        }
    };
    audioElement.value = el;
    return el;
}

async function startElementPlayback(startOffset) {
    const el = ensureAudioElement();
    if (!el) {
        return;
    }
    const applyOffset = () => {
        try {
            el.currentTime = startOffset;
        } catch {
            // ignore
        }
    };
    if (el.readyState >= 1) {
        applyOffset();
    } else {
        el.addEventListener("loadedmetadata", applyOffset, { once: true });
    }
    try {
        await el.play();
    } catch (error) {
        console.warn("AudioWaveformPlayer: element playback failed:", error);
        return;
    }
    playbackMode.value = "element";
    isPlaying.value = true;
    emit("play");
    updateProgress();
}

function stopPlayback() {
    if (sourceNode.value) {
        try {
            sourceNode.value.stop();
        } catch {
            // ignore
        }
        sourceNode.value = null;
    }
    if (audioElement.value) {
        try {
            audioElement.value.pause();
        } catch {
            // ignore
        }
    }
    isPlaying.value = false;
    playbackMode.value = null;
    cancelAnimationFrame(animationFrame);
}

function updateProgress() {
    if (!isPlaying.value) return;

    if (playbackMode.value === "element" && audioElement.value) {
        const el = audioElement.value;
        const duration = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : totalDuration.value;
        if (duration > 0) {
            totalDuration.value = duration;
            currentTime.value = Math.min(el.currentTime || 0, duration);
            progressPercent.value = (currentTime.value / duration) * 100;
        } else {
            currentTime.value = el.currentTime || 0;
            progressPercent.value = 0;
        }
        drawWaveform();
        if (duration > 0 && currentTime.value >= duration) {
            isPlaying.value = false;
            return;
        }
        animationFrame = requestAnimationFrame(updateProgress);
        return;
    }

    if (!audioContext.value) return;
    const elapsed = audioContext.value.currentTime - playbackStartTime.value;
    currentTime.value = Math.min(playbackStartOffset.value + elapsed, totalDuration.value);
    progressPercent.value = totalDuration.value > 0 ? (currentTime.value / totalDuration.value) * 100 : 0;

    drawWaveform();

    if (totalDuration.value > 0 && currentTime.value >= totalDuration.value) {
        isPlaying.value = false;
        return;
    }

    animationFrame = requestAnimationFrame(updateProgress);
}

async function startPlayback() {
    if (!audioBuffer.value && !audioBytes.value) return;

    try {
        stopPlayback();

        const startOffset = currentTime.value >= totalDuration.value ? 0 : currentTime.value;

        if (!useElementPlayback.value) {
            const ctx = ensurePlaybackContext();
            const running = await ensureAudioContextRunning(ctx);
            if (running) {
                startBufferPlayback(running, startOffset);
                return;
            }
            useElementPlayback.value = true;
        }
        await startElementPlayback(startOffset);
    } catch (error) {
        console.error("AudioWaveformPlayer: playback failed:", error);
    }
}

async function loadAudio() {
    if (!props.src) return;
    const generation = ++loadGeneration;
    try {
        loading.value = true;
        stopPlayback();
        teardownElementPlayback();
        useElementPlayback.value = false;
        audioBytes.value = null;
        audioMimeType.value = "";

        const response = await fetch(props.src);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const arrayBuffer = await response.arrayBuffer();

        if (unmounted || generation !== loadGeneration) {
            return;
        }

        audioBytes.value = arrayBuffer;
        audioMimeType.value = String(response.headers?.get?.("content-type") || "");
        audioBuffer.value = null;
        try {
            audioBuffer.value = await decodeAudioArrayBuffer(arrayBuffer.slice(0));
        } catch (decodeError) {
            console.warn("AudioWaveformPlayer: Web Audio decode failed, using element playback:", decodeError);
            useElementPlayback.value = true;
        }
        if (unmounted || generation !== loadGeneration) {
            return;
        }
        totalDuration.value = audioBuffer.value ? audioBuffer.value.duration : 0;
        currentTime.value = 0;
        progressPercent.value = 0;

        nextTick(() => {
            drawWaveform();
        });
    } catch (e) {
        console.error("Failed to load audio for player:", e);
    } finally {
        if (generation === loadGeneration && !unmounted) {
            loading.value = false;
        }
    }
}

function handleWaveformClick(e) {
    const canvas = waveform.value;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const time = totalDuration.value > 0 ? (x / rect.width) * totalDuration.value : 0;

    currentTime.value = time;
    progressPercent.value = totalDuration.value > 0 ? (currentTime.value / totalDuration.value) * 100 : 0;

    if (isPlaying.value) {
        if (playbackMode.value === "element" && audioElement.value) {
            try {
                audioElement.value.currentTime = time;
            } catch {
                // ignore
            }
        } else {
            startPlayback();
        }
    } else {
        drawWaveform();
    }
}

watch(
    () => props.src,
    () => {
        loadAudio();
    },
    { immediate: true }
);

onMounted(() => {
    const onCanvasResize = () => {
        canvasSized = false;
        refreshWaveColor();
        drawWaveform();
    };
    window.addEventListener("resize", onCanvasResize);
    conversationResizeHandler = onCanvasResize;
    if (typeof ResizeObserver !== "undefined" && waveform.value) {
        resizeObserver = new ResizeObserver(() => onCanvasResize());
        resizeObserver.observe(waveform.value);
    }
    darkObserver = new MutationObserver(() => {
        refreshWaveColor();
        drawWaveform();
    });
    darkObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    nextTick(() => {
        sizeCanvas();
        refreshWaveColor();
        drawWaveform();
    });
});

onBeforeUnmount(() => {
    unmounted = true;
    loadGeneration += 1;
    stopPlayback();
    if (conversationResizeHandler) {
        window.removeEventListener("resize", conversationResizeHandler);
        conversationResizeHandler = null;
    }
    if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
    }
    if (darkObserver) {
        darkObserver.disconnect();
        darkObserver = null;
    }
    if (audioContext.value) {
        audioContext.value.close();
        audioContext.value = null;
    }
    teardownElementPlayback();
});

defineExpose({
    loading,
    totalDuration,
    isPlaying,
    audioContext,
    playbackMode,
    sourceNode,
    audioElement,
    audioBuffer,
    useElementPlayback,
    formatTime,
    loadAudio,
    togglePlay,
});
</script>

<style scoped>
canvas {
    image-rendering: auto;
}
</style>
