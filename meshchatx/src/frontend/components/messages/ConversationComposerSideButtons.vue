<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="shrink-0 self-center flex items-center gap-0">
        <AddAudioButton
            :is-recording-audio-attachment="isRecordingAudioAttachment"
            @start-recording="startRecordingAudioAttachment($event)"
            @stop-recording="stopRecordingAudioAttachment"
        >
            <span class="text-[10px] whitespace-nowrap">
                {{
                    $t("messages.recording", {
                        duration: audioAttachmentRecordingDuration,
                    })
                }}
            </span>
        </AddAudioButton>
        <button
            type="button"
            class="inline-flex shrink-0 items-center justify-center rounded-lg size-8 text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-fg transition-colors"
            :title="$t('stickers.picker_tooltip')"
            @click.stop="toggleStickerPicker"
        >
            <MaterialDesignIcon icon-name="emoticon-outline" class="w-5 h-5" />
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import AddAudioButton from "./composer/AddAudioButton.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    isRecordingAudioAttachment: { type: Boolean, required: true },
    startRecordingAudioAttachment: { type: Function, required: true },
    stopRecordingAudioAttachment: { type: Function, required: true },
    audioAttachmentRecordingDuration: {
        validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    },
    toggleStickerPicker: { type: Function, required: true },
});
</script>
