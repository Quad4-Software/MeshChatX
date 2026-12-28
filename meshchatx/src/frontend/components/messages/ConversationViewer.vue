<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <ConversationViewerLayout
        ref="conversationViewerLayout"
        v-model:is-telemetry-history-modal-open="isTelemetryHistoryModalOpen"
        v-model:show-telemetry-in-chat="showTelemetryInChat"
        v-model:contacts-search="contactsSearch"
        v-model:is-share-contact-modal-open="isShareContactModalOpen"
        v-model:stranger-banner-dismissed="strangerBannerDismissed"
        v-model:new-message-text="newMessageText"
        v-model:mobile-image-quality-open="mobileImageQualityOpen"
        v-model:emoji-sticker-tab="emojiStickerTab"
        v-model:active-sticker-pack-id="activeStickerPackId"
        v-model:translate-target-modal-value="translateTargetModalValue"
        v-model:new-message-delivery-method="newMessageDeliveryMethod"
        v-model:compose-address="composeAddress"
        v-model:is-compose-input-focused="isComposeInputFocused"
        v-model:peer-translate-auto="peerTranslateAuto"
        v-model:is-paper-message-modal-open="isPaperMessageModalOpen"
        v-model:is-paper-message-result-modal-open="isPaperMessageResultModalOpen"
        v-model:generated-paper-message-uri="generatedPaperMessageUri"
        v-model:is-raw-message-modal-open="isRawMessageModalOpen"
        :session="conversationLayoutSession"
        @update:selected-peer="emit('update:selectedPeer', $event)"
    />
</template>

<script setup>
import DownloadUtils from "../../js/DownloadUtils";
import { clampFloatingToViewport } from "../../js/clampFloatingToViewport.js";
import { handleRichHtmlLinkClick } from "../../js/NomadRichHtmlLinks.js";
import ConversationViewerLayout from "./ConversationViewerLayout.vue";
import { useConversationViewer } from "./useConversationViewer.js";

defineOptions({ name: "ConversationViewer" });
const props = defineProps({
    config: {
        type: Object,
        required: false,
        default: null,
    },
    myLxmfAddressHash: {
        type: String,
        required: false,
        default: "",
    },
    selectedPeer: {
        default: null,
        validator(value) {
            return value == null || (typeof value === "object" && !Array.isArray(value));
        },
    },
    conversations: {
        type: Array,
        required: true,
    },
});
const emit = defineEmits([
    "close",
    "reload-conversations",
    "update:selectedPeer",
    "update-peer-tracking",
    "outbound-compose-enqueued",
]);

const {
    conversationViewerLayout,
    conversationLayoutSession,
    isTelemetryHistoryModalOpen,
    showTelemetryInChat,
    contactsSearch,
    isShareContactModalOpen,
    strangerBannerDismissed,
    newMessageText,
    mobileImageQualityOpen,
    emojiStickerTab,
    activeStickerPackId,
    translateTargetModalValue,
    newMessageDeliveryMethod,
    composeAddress,
    isComposeInputFocused,
    peerTranslateAuto,
    isPaperMessageModalOpen,
    isPaperMessageResultModalOpen,
    generatedPaperMessageUri,
    isRawMessageModalOpen,
    onReactionPickerDragStart,
    rawMessageData,
    showMobileAttachmentMenu,
    chatItems,
    messageBubbleTranslation,
    lxmfMessageAudioAttachmentCache,
    updateKeyboardInset,
    exposed,
} = useConversationViewer(props, emit);

void DownloadUtils;
void clampFloatingToViewport;
void handleRichHtmlLinkClick;

defineExpose(exposed);
</script>
