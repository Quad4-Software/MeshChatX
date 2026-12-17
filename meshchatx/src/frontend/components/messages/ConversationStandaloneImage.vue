<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- standalone image (outside bubble) -->
    <div
        v-if="chatItem.lxmf_message.fields?.image"
        class="relative w-full max-w-[min(280px,85vw)] mb-1.5 min-h-[120px]"
        :class="[
            chatItem.is_outbound ? 'ml-auto' : 'mr-auto',
            cv.isImageOnlyMessage(chatItem) && (chatItem.lxmf_message.reactions?.length ?? 0) > 0 ? 'mb-1' : '',
            cv.hasMessageBubble(chatItem) ? 'order-2 mt-1.5' : '',
        ]"
    >
        <div
            class="relative rounded-2xl overflow-hidden ring-1 ring-black/10 dark:ring-white/10 shadow-md"
            @contextmenu="cv.onMessageContextMenu($event, chatItem, true)"
        >
            <template
                v-if="['tgs', 'webm'].includes((chatItem.lxmf_message.fields.image.image_type || '').toLowerCase())"
            >
                <StickerView
                    :src="cv.pendingOutboundImageSrc(chatItem)"
                    :image-type="(chatItem.lxmf_message.fields.image.image_type || '').toLowerCase()"
                    class="max-h-[min(320px,55vh)] w-full bg-black/5 dark:bg-sem-surface/5"
                />
            </template>
            <template v-else>
                <button
                    type="button"
                    class="absolute top-1 left-1 z-10 p-1 rounded-lg opacity-0 group-hover:opacity-100 hover:opacity-100 transition-opacity text-white hover:bg-sem-surface/20"
                    :title="$t('messages.save_image_to_device')"
                    @click.stop="cv.downloadMessageImage(chatItem)"
                >
                    <MaterialDesignIcon icon-name="download" class="size-4" />
                </button>
                <InViewAnimatedImg
                    v-if="isAnimatedRasterType(chatItem.lxmf_message.fields?.image?.image_type)"
                    :src="cv.pendingOutboundImageSrc(chatItem)"
                    img-class="max-h-[min(320px,55vh)] w-full cursor-pointer object-contain object-center bg-black/5 dark:bg-sem-surface/5 transition-transform hover:scale-[1.01]"
                    @click.stop="cv.onOutboundImageClick(chatItem)"
                />
                <img
                    v-else
                    :src="cv.pendingOutboundImageSrc(chatItem)"
                    loading="lazy"
                    decoding="async"
                    class="max-h-[min(320px,55vh)] min-h-[120px] w-full cursor-pointer object-contain object-center bg-black/5 dark:bg-sem-surface/5 transition-transform hover:scale-[1.01]"
                    alt=""
                    @click.stop="cv.onOutboundImageClick(chatItem)"
                />
            </template>
            <div
                class="pointer-events-none absolute bottom-2 left-2 rounded-lg bg-black/60 px-2.5 py-1 text-xs text-white opacity-0 backdrop-blur-xs transition-opacity group-hover:opacity-100 sm:opacity-100"
            >
                <span>{{ (chatItem.lxmf_message.fields.image.image_type ?? "image").toUpperCase() }}</span>
                <span class="mx-1">·</span>
                <span>{{ cv.formatAttachmentSize(chatItem.lxmf_message.fields.image, "image") }}</span>
            </div>
            <OutboundTransferProgressFooter
                v-if="chatItem.is_outbound"
                :lxmf-message="chatItem.lxmf_message"
                :chat-item="chatItem"
                :cv="cv"
                variant="image"
            />
        </div>
        <MessageReactionsOverlay
            v-if="cv.isImageOnlyMessage(chatItem)"
            :reactions="chatItem.lxmf_message.reactions"
            :is-outbound="chatItem.is_outbound"
            :chat-item="chatItem"
            :cv="cv"
            :elevated="chatItem.is_outbound && cv.showOutboundTransferProgress(chatItem.lxmf_message)"
        />
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import OutboundTransferProgressFooter from "./outbound/OutboundTransferProgressFooter.vue";
import MessageReactionsOverlay from "./MessageReactionsOverlay.vue";
import StickerView from "../stickers/StickerView.vue";
import InViewAnimatedImg from "./InViewAnimatedImg.vue";
import { isAnimatedRasterType } from "../../js/inViewObserver.js";

defineOptions({ name: "ConversationStandaloneImage" });

defineProps({
    chatItem: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
    cv: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
});
</script>
