<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <Teleport to="body">
        <ConversationImageModal
            ref="imageModal"
            :url="imageModalUrl || ''"
            :gallery="imageModalGallery"
            :index="imageModalIndex"
            @close="closeImageModal"
            @navigate="imageModalNavigate"
            @download="downloadImageModalCurrent"
            @contextmenu="onImageModalContextMenu"
        />
    </Teleport>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { ref } from "vue";
import ConversationImageModal from "./modals/ConversationImageModal.vue";

const imageModal = ref(null);

defineProps({
    imageModalUrl: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    imageModalGallery: {
        required: true,
        validator: (value) => value == null || Array.isArray(value),
    },
    imageModalIndex: {
        required: true,
        validator: (value) => value == null || typeof value === "number",
    },
    closeImageModal: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    imageModalNavigate: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    downloadImageModalCurrent: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    onImageModalContextMenu: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
});

defineExpose({
    imageModal,
});
</script>
