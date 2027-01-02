<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        class="flex flex-col max-w-[85%] sm:max-w-[75%] md:max-lg:max-w-[70%] lg:max-w-[65%] mb-2 group min-w-0 shrink-0 [overflow-anchor:none]"
        :class="{
            'ml-auto items-end': entry.items[0].is_outbound,
            'mr-auto items-start': !entry.items[0].is_outbound,
        }"
        @contextmenu="cv.onMessageContextMenu($event, entry.items[0], false)"
    >
        <div
            class="relative w-full max-w-[min(280px,85vw)] mb-1.5 min-h-[120px]"
            :class="[
                entry.items[0].is_outbound ? 'ml-auto' : 'mr-auto',
                (entry.items[0].lxmf_message.reactions?.length ?? 0) > 0 ? 'mb-1' : '',
            ]"
        >
            <div
                class="relative rounded-2xl overflow-hidden ring-1 ring-black/10 dark:ring-white/10 shadow-md"
                @click.stop="cv.onChatItemClick(entry.items[0])"
                @contextmenu="cv.onMessageContextMenu($event, entry.items[0], true)"
            >
                <button
                    type="button"
                    class="absolute top-1 right-1 z-10 p-1 rounded-lg opacity-0 group-hover:opacity-100 hover:opacity-100 transition-opacity text-white hover:bg-sem-surface/20"
                    :title="$t('messages.message_actions')"
                    @click.stop="cv.onMessageContextMenu($event, entry.items[0])"
                >
                    <MaterialDesignIcon icon-name="dots-vertical" class="size-4" />
                </button>
                <div
                    v-if="imageGroupItems.length === 2"
                    class="grid grid-cols-2 gap-0.5 bg-black/5 dark:bg-sem-surface/5"
                >
                    <div
                        v-for="imgItem in imageGroupItems"
                        :id="`message-${imgItem.lxmf_message.hash}`"
                        :key="imgItem.lxmf_message.hash"
                        role="button"
                        tabindex="0"
                        class="relative aspect-square min-h-[96px] max-h-[220px] min-w-0 overflow-hidden focus:outline-hidden focus-visible:ring-2 focus-visible:ring-white/80 group/img cursor-pointer"
                        @click.stop="
                            cv.openImage(
                                cv.lxmfImageUrl(imgItem.lxmf_message.hash),
                                cv.imageGroupGalleryUrls(entry.items),
                                imageGroupItems
                            )
                        "
                        @keydown.enter.prevent.stop="
                            cv.openImage(
                                cv.lxmfImageUrl(imgItem.lxmf_message.hash),
                                cv.imageGroupGalleryUrls(entry.items),
                                imageGroupItems
                            )
                        "
                        @contextmenu="cv.onMessageContextMenu($event, imgItem, true)"
                    >
                        <button
                            type="button"
                            class="absolute top-1 left-1 z-10 p-1 rounded-lg opacity-0 group-hover/img:opacity-100 hover:opacity-100 transition-opacity text-white hover:bg-sem-surface/20"
                            :title="$t('messages.save_image_to_device')"
                            @click.stop="cv.downloadMessageImage(imgItem)"
                        >
                            <MaterialDesignIcon icon-name="download" class="size-4" />
                        </button>
                        <InViewAnimatedImg
                            v-if="isAnimatedRasterType(imgItem.lxmf_message.fields?.image?.image_type)"
                            :src="cv.lxmfImageUrl(imgItem.lxmf_message.hash)"
                            fit-parent
                            img-class="h-full w-full object-cover object-center transition-transform hover:scale-[1.02]"
                        />
                        <img
                            v-else
                            :src="cv.lxmfImageUrl(imgItem.lxmf_message.hash)"
                            loading="lazy"
                            decoding="async"
                            class="h-full w-full object-cover object-center transition-transform hover:scale-[1.02]"
                            alt=""
                        />
                    </div>
                </div>
                <div
                    v-else-if="imageGroupItems.length === 3"
                    class="grid grid-cols-2 gap-0.5 bg-black/5 dark:bg-sem-surface/5"
                >
                    <div
                        v-for="imgItem in imageGroupItems.slice(0, 2)"
                        :id="`message-${imgItem.lxmf_message.hash}`"
                        :key="imgItem.lxmf_message.hash"
                        role="button"
                        tabindex="0"
                        class="relative aspect-square min-h-[96px] max-h-[220px] min-w-0 overflow-hidden focus:outline-hidden focus-visible:ring-2 focus-visible:ring-white/80 group/img cursor-pointer"
                        @click.stop="
                            cv.openImage(
                                cv.lxmfImageUrl(imgItem.lxmf_message.hash),
                                cv.imageGroupGalleryUrls(entry.items),
                                imageGroupItems
                            )
                        "
                        @keydown.enter.prevent.stop="
                            cv.openImage(
                                cv.lxmfImageUrl(imgItem.lxmf_message.hash),
                                cv.imageGroupGalleryUrls(entry.items),
                                imageGroupItems
                            )
                        "
                        @contextmenu="cv.onMessageContextMenu($event, imgItem, true)"
                    >
                        <button
                            type="button"
                            class="absolute top-1 left-1 z-10 p-1 rounded-lg opacity-0 group-hover/img:opacity-100 hover:opacity-100 transition-opacity text-white hover:bg-sem-surface/20"
                            :title="$t('messages.save_image_to_device')"
                            @click.stop="cv.downloadMessageImage(imgItem)"
                        >
                            <MaterialDesignIcon icon-name="download" class="size-4" />
                        </button>
                        <InViewAnimatedImg
                            v-if="isAnimatedRasterType(imgItem.lxmf_message.fields?.image?.image_type)"
                            :src="cv.lxmfImageUrl(imgItem.lxmf_message.hash)"
                            fit-parent
                            img-class="h-full w-full object-cover object-center transition-transform hover:scale-[1.02]"
                        />
                        <img
                            v-else
                            :src="cv.lxmfImageUrl(imgItem.lxmf_message.hash)"
                            loading="lazy"
                            decoding="async"
                            class="h-full w-full object-cover object-center transition-transform hover:scale-[1.02]"
                            alt=""
                        />
                    </div>
                    <div
                        :id="`message-${imageGroupItems[2].lxmf_message.hash}`"
                        role="button"
                        tabindex="0"
                        class="relative col-span-2 aspect-2/1 max-h-52 min-h-[80px] w-full overflow-hidden focus:outline-hidden focus-visible:ring-2 focus-visible:ring-white/80 group/img cursor-pointer"
                        @click.stop="
                            cv.openImage(
                                cv.lxmfImageUrl(imageGroupItems[2].lxmf_message.hash),
                                cv.imageGroupGalleryUrls(entry.items),
                                imageGroupItems
                            )
                        "
                        @keydown.enter.prevent.stop="
                            cv.openImage(
                                cv.lxmfImageUrl(imageGroupItems[2].lxmf_message.hash),
                                cv.imageGroupGalleryUrls(entry.items),
                                imageGroupItems
                            )
                        "
                        @contextmenu="cv.onMessageContextMenu($event, imageGroupItems[2], true)"
                    >
                        <button
                            type="button"
                            class="absolute top-1 left-1 z-10 p-1 rounded-lg opacity-0 group-hover/img:opacity-100 hover:opacity-100 transition-opacity text-white hover:bg-sem-surface/20"
                            :title="$t('messages.save_image_to_device')"
                            @click.stop="cv.downloadMessageImage(imageGroupItems[2])"
                        >
                            <MaterialDesignIcon icon-name="download" class="size-4" />
                        </button>
                        <InViewAnimatedImg
                            v-if="isAnimatedRasterType(imageGroupItems[2].lxmf_message.fields?.image?.image_type)"
                            :src="cv.lxmfImageUrl(imageGroupItems[2].lxmf_message.hash)"
                            fit-parent
                            img-class="h-full w-full object-cover object-center transition-transform hover:scale-[1.02]"
                        />
                        <img
                            v-else
                            :src="cv.lxmfImageUrl(imageGroupItems[2].lxmf_message.hash)"
                            loading="lazy"
                            decoding="async"
                            class="h-full w-full object-cover object-center transition-transform hover:scale-[1.02]"
                            alt=""
                        />
                    </div>
                </div>
                <div v-else class="grid grid-cols-2 gap-0.5 bg-black/5 dark:bg-sem-surface/5">
                    <div
                        v-for="(cell, idx) in imageGroupItems.slice(0, 4)"
                        :id="`message-${cell.lxmf_message.hash}`"
                        :key="cell.lxmf_message.hash"
                        role="button"
                        tabindex="0"
                        class="relative aspect-square min-h-[96px] max-h-[220px] min-w-0 overflow-hidden focus:outline-hidden focus-visible:ring-2 focus-visible:ring-white/80 group/img cursor-pointer"
                        @click.stop="
                            cv.openImage(
                                cv.lxmfImageUrl(cell.lxmf_message.hash),
                                cv.imageGroupGalleryUrls(entry.items),
                                imageGroupItems
                            )
                        "
                        @keydown.enter.prevent.stop="
                            cv.openImage(
                                cv.lxmfImageUrl(cell.lxmf_message.hash),
                                cv.imageGroupGalleryUrls(entry.items),
                                imageGroupItems
                            )
                        "
                        @contextmenu="cv.onMessageContextMenu($event, cell, true)"
                    >
                        <button
                            type="button"
                            class="absolute top-1 left-1 z-10 p-1 rounded-lg opacity-0 group-hover/img:opacity-100 hover:opacity-100 transition-opacity text-white hover:bg-sem-surface/20"
                            :title="$t('messages.save_image_to_device')"
                            @click.stop="cv.downloadMessageImage(cell)"
                        >
                            <MaterialDesignIcon icon-name="download" class="size-4" />
                        </button>
                        <InViewAnimatedImg
                            v-if="isAnimatedRasterType(cell.lxmf_message.fields?.image?.image_type)"
                            :src="cv.lxmfImageUrl(cell.lxmf_message.hash)"
                            fit-parent
                            img-class="h-full w-full object-cover object-center transition-transform hover:scale-[1.02]"
                        />
                        <img
                            v-else
                            :src="cv.lxmfImageUrl(cell.lxmf_message.hash)"
                            loading="lazy"
                            decoding="async"
                            class="h-full w-full object-cover object-center transition-transform hover:scale-[1.02]"
                            alt=""
                        />
                        <div
                            v-if="idx === 3 && imageGroupItems.length > 4"
                            class="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/55 text-white text-3xl font-bold"
                        >
                            +{{ imageGroupItems.length - 4 }}
                        </div>
                    </div>
                </div>
                <OutboundTransferProgressFooter
                    v-if="entry.items[0].is_outbound"
                    :lxmf-message="entry.items[0].lxmf_message"
                    :chat-item="entry.items[0]"
                    :cv="cv"
                    variant="image"
                />
            </div>
            <MessageReactionsOverlay
                :reactions="entry.items[0].lxmf_message.reactions"
                :is-outbound="entry.items[0].is_outbound"
                :chat-item="entry.items[0]"
                :cv="cv"
                :elevated="entry.items[0].is_outbound && cv.showOutboundTransferProgress(entry.items[0].lxmf_message)"
            />
        </div>
        <!-- image group: inline timestamp row (no bubble chrome) -->
        <div
            v-if="entry.showTimestamp !== false || entry.items[0].is_outbound"
            class="flex items-center justify-end gap-1.5 select-none mt-0.5 min-w-0"
            @contextmenu="cv.onMessageContextMenu($event, entry.items[0], true)"
        >
            <div class="flex items-center justify-end gap-1.5 select-none h-3">
                <span
                    v-if="entry.showTimestamp !== false"
                    class="text-[9px] opacity-50 font-medium"
                    :title="cv.getMessageInfoLines(entry.items[0].lxmf_message, entry.items[0].is_outbound).join('\n')"
                >
                    {{ cv.formatTimeAgo(messageSentTimestampIso(entry.items[0].lxmf_message)) }}
                </span>
                <div v-if="entry.items[0].is_outbound" class="flex items-center gap-1">
                    <span
                        v-if="cv.isOpportunisticDeferredDelivery(entry.items[0].lxmf_message)"
                        class="text-[9px] font-bold uppercase tracking-wider"
                        :class="cv.isThemeOutboundBubble(entry.items[0]) ? 'text-sem-warning' : 'text-sem-warning'"
                    >
                        {{ $t("messages.opportunistic_deferred_label") }}
                    </span>
                    <span
                        v-else-if="['failed', 'cancelled', 'rejected'].includes(entry.items[0].lxmf_message.state)"
                        class="text-[9px] font-bold uppercase tracking-wider text-sem-danger"
                    >
                        {{
                            entry.items[0].lxmf_message.state === "rejected"
                                ? $t("messages.rejected")
                                : $t("messages.failed")
                        }}
                    </span>
                    <button
                        v-if="cv.isOutboundResendable(entry.items[0])"
                        type="button"
                        class="ml-0.5 p-0.5 rounded-sm hover:bg-sem-surface-muted transition-colors"
                        :title="$t('messages.retry')"
                        @click.stop="cv.retrySendingMessage(entry.items[0])"
                    >
                        <MaterialDesignIcon icon-name="refresh" class="size-3 text-sem-fg-muted" />
                    </button>
                    <MaterialDesignIcon
                        v-if="entry.items[0].lxmf_message.state === 'delivered'"
                        :icon-name="cv.outboundBubbleStatusIconName(entry.items[0].lxmf_message)"
                        class="size-3 opacity-50"
                        :title="cv.outboundBubbleStatusTitle(entry.items[0].lxmf_message)"
                    />
                    <MaterialDesignIcon
                        v-else-if="['sent', 'propagated', 'unknown'].includes(entry.items[0].lxmf_message.state)"
                        :icon-name="cv.outboundBubbleStatusIconName(entry.items[0].lxmf_message)"
                        class="size-3 opacity-50"
                        :title="cv.outboundBubbleStatusTitle(entry.items[0].lxmf_message)"
                    />
                    <svg
                        v-if="cv.showRichOutboundPendingUi(entry.items[0]) && cv.isOutboundPendingForUi(entry.items[0])"
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        class="animate-spin size-3.5 shrink-0 opacity-60"
                        :title="cv.outboundBubbleStatusHoverTitle(entry.items[0].lxmf_message)"
                    >
                        <title>
                            {{ cv.outboundBubbleStatusHoverTitle(entry.items[0].lxmf_message) }}
                        </title>
                        <circle
                            class="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            stroke-width="4"
                        ></circle>
                        <path
                            class="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        ></path>
                    </svg>
                    <MaterialDesignIcon
                        v-else-if="cv.isOutboundPendingForUi(entry.items[0])"
                        icon-name="check"
                        class="size-3 opacity-50"
                        :title="$t('messages.sending_ellipsis')"
                    />
                    <div
                        v-else-if="cv.isOpportunisticDeferredDelivery(entry.items[0].lxmf_message)"
                        class="relative flex size-3.5 shrink-0 items-center justify-center rounded-full border border-dashed border-sem-warning/20"
                        :title="$t('messages.opportunistic_deferred_tooltip')"
                    >
                        <MaterialDesignIcon icon-name="clock-outline" class="size-2.5 text-amber-200/95" />
                    </div>
                    <MaterialDesignIcon
                        v-else-if="['failed', 'cancelled', 'rejected'].includes(entry.items[0].lxmf_message.state)"
                        icon-name="alert-circle-outline"
                        class="size-3 text-sem-danger"
                        :title="cv.outboundBubbleFailedTitle(entry.items[0].lxmf_message)"
                    />
                    <button
                        v-if="cv.canCancelOutboundSend(entry.items[0])"
                        type="button"
                        data-testid="cancel-send-inline"
                        class="inline-flex items-center justify-center -mr-0.5 size-3.5 rounded-full opacity-80 hover:opacity-100 hover:bg-black/15 transition-colors"
                        :title="$t('messages.cancel_send')"
                        @click.stop="cv.cancelSendingMessage(entry.items[0])"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-3" />
                    </button>
                </div>
            </div>
        </div>
        <div
            v-if="entry.items[0].is_actions_expanded"
            class="border-t px-4 py-2.5 rounded-b-2xl rounded-t-md w-full max-w-[min(280px,85vw)]"
            :class="cv.outboundExpandedActionsShellClass(entry.items[0])"
        >
            <div class="flex items-center gap-2">
                <button
                    v-if="cv.canCancelOutboundSend(entry.items[0])"
                    type="button"
                    class="inline-flex items-center gap-x-1.5 rounded-lg bg-sem-action-warning px-3 py-1.5 text-xs font-semibold text-sem-action-warning-text shadow-xs hover:bg-sem-action-warning-hover transition-colors"
                    @click.stop="cv.cancelSendingMessage(entry.items[0])"
                >
                    {{ $t("messages.cancel_send") }}
                </button>
                <button
                    type="button"
                    class="inline-flex items-center gap-x-1.5 rounded-lg bg-sem-action-primary px-3 py-1.5 text-xs font-semibold text-sem-action-primary-text shadow-xs hover:bg-sem-action-primary-hover transition-colors"
                    @click.stop="cv.replyToMessage(entry.items[0])"
                >
                    {{ $t("messages.reply") }}
                </button>
                <button
                    type="button"
                    class="inline-flex items-center gap-x-1.5 rounded-lg bg-sem-action-danger px-3 py-1.5 text-xs font-semibold text-sem-action-danger-text shadow-xs hover:bg-sem-action-danger-hover transition-colors"
                    @click.stop="cv.deleteChatItem(entry.items[0])"
                >
                    Delete
                </button>
                <button
                    type="button"
                    class="inline-flex items-center gap-x-1.5 rounded-lg bg-sem-fg-muted px-3 py-1.5 text-xs font-semibold text-sem-canvas shadow-xs hover:bg-sem-fg transition-colors"
                    @click.stop="cv.showRawMessage(entry.items[0])"
                >
                    {{ $t("messages.raw_lxm") }}
                </button>
            </div>
        </div>
        <div
            v-if="cv.expandedMessageInfo === entry.items[0].lxmf_message.hash"
            class="mt-2 px-1 text-xs text-sem-fg-muted space-y-0.5"
            :class="entry.items[0].is_outbound ? 'self-end' : 'self-start'"
        >
            <div
                v-for="(line, index) in cv.getMessageInfoLines(entry.items[0].lxmf_message, entry.items[0].is_outbound)"
                :key="index"
                class="break-all"
            >
                {{ line }}
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD
import { computed } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import { messageSentTimestampIso } from "../../js/messageTimestampGrouping.js";
import OutboundTransferProgressFooter from "./outbound/OutboundTransferProgressFooter.vue";
import MessageReactionsOverlay from "./MessageReactionsOverlay.vue";
import InViewAnimatedImg from "./InViewAnimatedImg.vue";
import { isAnimatedRasterType } from "../../js/inViewObserver.js";

defineOptions({ name: "ConversationImageGroup" });

const props = defineProps({
    entry: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
    cv: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
});

const imageGroupItems = computed(() => props.cv.imageGroupSortedChron(props.entry?.items || []));
</script>
