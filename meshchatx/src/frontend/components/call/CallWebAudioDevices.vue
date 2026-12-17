<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Web Audio Device Selection -->
    <div v-if="showWebAudioDeviceSelector" class="flex flex-col gap-2 mt-2">
        <div class="flex flex-col gap-1">
            <div class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest px-1">Microphone</div>
            <select
                v-model="selectedAudioInputId"
                class="input-field py-1! px-2! text-[10px]! rounded-lg! border-sem-border! ! min-w-[120px]"
                @change="restartWebAudio"
            >
                <option v-for="(d, idx) in audioInputDevices" :key="d.deviceId || `in-${idx}`" :value="d.deviceId">
                    {{ d.label || "Microphone" }}
                </option>
            </select>
        </div>
        <div class="flex flex-col gap-1">
            <div class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest px-1">Speaker</div>
            <select
                v-model="selectedAudioOutputId"
                class="input-field py-1! px-2! text-[10px]! rounded-lg! border-sem-border! ! min-w-[120px]"
                @change="restartWebAudio"
            >
                <option v-for="(d, idx) in audioOutputDevices" :key="d.deviceId || `out-${idx}`" :value="d.deviceId">
                    {{ d.label || "Speaker" }}
                </option>
            </select>
        </div>
        <button
            class="text-[10px] bg-sem-surface-muted text-sem-fg-muted py-1 rounded-lg font-bold uppercase tracking-wider hover:bg-sem-surface-raised transition-colors"
            type="button"
            @click="onRefreshAudioDevices"
        >
            Refresh Devices
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

const selectedAudioInputId = defineModel("selectedAudioInputId", {
    validator: (value) => value == null || typeof value === "string",
});
const selectedAudioOutputId = defineModel("selectedAudioOutputId", {
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
    showWebAudioDeviceSelector: {
        type: Boolean,
        required: true,
    },
    audioInputDevices: {
        default: null,
        validator: (value) => value == null || Array.isArray(value),
    },
    audioOutputDevices: {
        default: null,
        validator: (value) => value == null || Array.isArray(value),
    },
    restartWebAudio: {
        type: Function,
        required: true,
    },
    onRefreshAudioDevices: {
        type: Function,
        required: true,
    },
});
</script>
