<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div v-if="newMessageAudio" class="attachment-card">
        <div class="attachment-card__body w-full">
            <div class="attachment-card__title">{{ $t("messages.voice_note") }}</div>
            <div class="attachment-card__meta mb-2">
                {{ formatBytes(newMessageAudio.audio_blob.size) }}
            </div>
            <AudioWaveformPlayer :src="newMessageAudio.audio_preview_url" :is-outbound="true" />
        </div>
        <button type="button" class="attachment-card__remove" @click="removeAudioAttachment">
            <MaterialDesignIcon icon-name="delete" class="w-4 h-4" />
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import AudioWaveformPlayer from "./AudioWaveformPlayer.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    newMessageAudio: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    formatBytes: { type: Function, required: true },
    removeAudioAttachment: { type: Function, required: true },
});
</script>
