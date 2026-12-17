<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="space-y-2 mb-2">
        <ConversationImageAttachments
            :new-message-images="newMessageImages"
            :new-message-image-urls="newMessageImageUrls"
            :open-image="openImage"
            :remove-image-attachment="removeImageAttachment"
        />

        <!-- audio attachment -->
        <ConversationAudioAttachment
            :new-message-audio="newMessageAudio"
            :format-bytes="formatBytes"
            :remove-audio-attachment="removeAudioAttachment"
        />

        <!-- file attachments -->
        <ConversationFileAttachments
            :new-message-files="newMessageFiles"
            :format-bytes="formatBytes"
            :remove-file-attachment="removeFileAttachment"
        />
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import ConversationImageAttachments from "./ConversationImageAttachments.vue";
import ConversationAudioAttachment from "./ConversationAudioAttachment.vue";
import ConversationFileAttachments from "./ConversationFileAttachments.vue";

defineProps({
    newMessageImages: {
        validator: (value) => Array.isArray(value),
        required: true,
    },
    newMessageImageUrls: {
        validator: (value) => Array.isArray(value),
        required: true,
    },
    openImage: { type: Function, required: true },
    removeImageAttachment: { type: Function, required: true },
    newMessageAudio: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
        required: true,
    },
    formatBytes: { type: Function, required: true },
    removeAudioAttachment: { type: Function, required: true },
    newMessageFiles: {
        validator: (value) => Array.isArray(value),
        required: true,
    },
    removeFileAttachment: { type: Function, required: true },
});
</script>
