<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- message content -->
    <div
        v-if="cv.hasMessageBubble(chatItem)"
        :id="`message-${chatItem.lxmf_message.hash}`"
        data-message-bubble
        class="relative min-w-0 w-fit max-w-full shrink-0 [overflow-anchor:none]"
        :class="(chatItem.lxmf_message.reactions?.length ?? 0) > 0 ? 'mb-1' : ''"
    >
        <div
            class="relative rounded-2xl overflow-hidden transition-all duration-200 hover:shadow-md min-w-0 w-fit max-w-full"
            :class="[
                ['cancelled', 'failed'].includes(chatItem.lxmf_message.state)
                    ? 'shadow-xs'
                    : chatItem.lxmf_message.is_spam
                      ? 'bg-sem-warning/10 text-sem-warning border border-sem-warning shadow-xs'
                      : cv.isOutboundWaitingBubble(chatItem)
                        ? 'shadow-xs'
                        : chatItem.is_outbound
                          ? cv.outboundBubbleSurfaceClass(chatItem)
                          : 'bg-sem-surface text-sem-fg border border-sem-border shadow-xs',
            ]"
            :style="cv.bubbleStyles(chatItem)"
            @click="cv.onChatItemClick(chatItem)"
            @contextmenu="cv.onMessageContextMenu($event, chatItem, true)"
        >
            <button
                type="button"
                class="absolute top-1 right-1 p-1 rounded-lg opacity-0 group-hover:opacity-100 hover:opacity-100 transition-opacity"
                :class="[cv.outboundMessageMenuButtonClass(chatItem), cv.outboundMessageMenuButtonHoverClass(chatItem)]"
                :title="$t('messages.message_actions')"
                @click.stop="cv.onMessageContextMenu($event, chatItem, false)"
            >
                <MaterialDesignIcon icon-name="dots-vertical" class="size-4" />
            </button>
            <div class="w-full space-y-1 px-4 py-2.5 min-w-0">
                <!-- reply snippet -->
                <div
                    v-if="chatItem.lxmf_message.reply_to_hash"
                    class="mb-2 p-2 rounded-lg bg-black/5 dark:bg-sem-surface/5 border border-sem-border/60 cursor-pointer hover:bg-black/10 dark:hover:bg-sem-canvas/10 transition-colors"
                    @click.stop="cv.scrollToMessage(chatItem.lxmf_message.reply_to_hash)"
                >
                    <div
                        class="flex items-center gap-1 text-[10px] font-bold uppercase tracking-tight mb-0.5"
                        :class="cv.outboundReplySnippetTitleClass(chatItem)"
                    >
                        <MaterialDesignIcon icon-name="reply" class="size-3" />
                        {{ $t("messages.replying_to") }}
                    </div>
                    <div class="text-xs opacity-70 wrap-break-word italic">
                        {{
                            chatItem.lxmf_message.fields?.reply_quoted_content ||
                            cv.getRepliedMessage(chatItem.lxmf_message.reply_to_hash)?.content ||
                            (chatItem.lxmf_message.reply_to_hash
                                ? `Message <${chatItem.lxmf_message.reply_to_hash.substring(0, 8)}...>`
                                : "(Message not found)")
                        }}
                    </div>
                </div>

                <!-- spam badge -->
                <div
                    v-if="chatItem.lxmf_message.is_spam"
                    class="flex items-center gap-1.5 text-xs font-medium mb-1"
                    :class="
                        chatItem.is_outbound
                            ? cv.isThemeOutboundBubble(chatItem)
                                ? 'text-sem-warning dark:text-sem-warning'
                                : 'text-sem-warning'
                            : 'text-sem-warning'
                    "
                >
                    <MaterialDesignIcon icon-name="alert-decagram" class="size-4" />
                    <span>Marked as Spam</span>
                </div>

                <!-- content -->
                <div
                    v-if="
                        chatItem.lxmf_message.content &&
                        !parsedItems?.isOnlyPaperMessage &&
                        !parsedItems?.isOnlyMapLink &&
                        !parsedItems?.isOnlyRelayLink &&
                        !parsedItems?.isOnlyContact &&
                        !cv.shouldHideAutoImageCaption(chatItem) &&
                        cv.isMessageBodyTooLargeForDisplay(chatItem)
                    "
                    class="rounded-lg border border-sem-warning/20 bg-sem-warning/5 px-3 py-2.5 space-y-2 min-w-0"
                >
                    <div class="flex items-start gap-2">
                        <MaterialDesignIcon
                            icon-name="text-box-outline"
                            class="size-5 shrink-0 text-sem-warning/90 mt-0.5"
                        />
                        <p class="text-xs text-sem-warning leading-relaxed min-w-0">
                            {{
                                $t("messages.oversized_body_notice", {
                                    count: cv.messageBodyCharCount(chatItem),
                                })
                            }}
                        </p>
                    </div>
                    <button
                        type="button"
                        class="inline-flex items-center gap-2 rounded-lg bg-sem-action-warning hover:bg-sem-action-warning-hover px-3 py-2 text-xs font-semibold text-sem-action-warning-text transition-colors"
                        @click.stop="cv.copyOversizedMessageBody(chatItem)"
                    >
                        <MaterialDesignIcon icon-name="content-copy" class="size-4 shrink-0" />
                        {{ $t("messages.oversized_body_copy") }}
                    </button>
                </div>
                <!-- eslint-disable vue/no-v-html -- sanitized via renderMarkdown -->
                <div
                    v-else-if="
                        chatItem.lxmf_message.content &&
                        !parsedItems?.isOnlyPaperMessage &&
                        !parsedItems?.isOnlyMapLink &&
                        !parsedItems?.isOnlyRelayLink &&
                        !parsedItems?.isOnlyContact &&
                        !cv.shouldHideAutoImageCaption(chatItem)
                    "
                    class="min-w-0"
                >
                    <div v-if="bubbleVm.kind === 'loading'" class="text-sm text-sem-info/90 py-0.5">
                        {{ $t("messages.translating_message") }}
                    </div>
                    <div v-else>
                        <div
                            class="leading-relaxed wrap-break-word min-w-0 markdown-content"
                            :class="{
                                'markdown-content--outbound-theme':
                                    chatItem.is_outbound && cv.isThemeOutboundBubble(chatItem),
                                'markdown-content--outbound-solid':
                                    chatItem.is_outbound && !cv.isThemeOutboundBubble(chatItem),
                                'markdown-content--inbound': !chatItem.is_outbound,
                                'markdown-content--single-emoji': bubbleVm.singleEmoji,
                            }"
                            :style="{
                                'font-family': 'inherit',
                                'font-size': cv.bubbleMessageBodyFontSizePx(bubbleVm) + 'px',
                            }"
                            @click="cv.handleMessageClick"
                            @auxclick="cv.handleMessageClick"
                            v-html="cv.renderMarkdown(bubbleVm.textForRender)"
                        ></div>
                        <div
                            v-if="bubbleVm.showFooter"
                            class="mt-1.5 pt-1.5 border-t border-black/5 dark:border-white/5 text-xs text-sem-fg-muted"
                        >
                            <div v-if="bubbleVm.showOriginalLink" class="wrap-break-word">
                                <span>{{
                                    $t("messages.translated_from_to", {
                                        source: String(bubbleVm.fromCode || "").toUpperCase(),
                                        target: String(bubbleVm.toCode || "").toUpperCase(),
                                    })
                                }}</span>
                                <button
                                    type="button"
                                    class="ml-1.5 text-sem-info hover:underline"
                                    @click.stop="cv.setBubbleMessageShowOriginal(bubbleVm.messageHash, true)"
                                >
                                    {{ $t("messages.show_original") }}
                                </button>
                            </div>
                            <div v-else-if="bubbleVm.showTranslationLink">
                                <button
                                    type="button"
                                    class="text-sem-info hover:underline"
                                    @click.stop="cv.setBubbleMessageShowOriginal(bubbleVm.messageHash, false)"
                                >
                                    {{ $t("messages.show_translation") }}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
                <!-- eslint-enable vue/no-v-html -->

                <!-- telemetry placeholder for empty content messages -->
                <div
                    v-if="!chatItem.lxmf_message.content && chatItem.lxmf_message.fields?.telemetry"
                    class="flex items-center gap-2 mb-2 pb-2 border-b border-sem-border/20"
                >
                    <MaterialDesignIcon icon-name="satellite-variant" class="size-4 opacity-60" />
                    <span class="text-[10px] font-bold uppercase tracking-wider opacity-60">
                        {{
                            chatItem.is_outbound
                                ? $t("messages.telemetry_update_sent")
                                : $t("messages.telemetry_update_received")
                        }}
                    </span>
                </div>

                <div
                    v-if="!chatItem.lxmf_message.content && chatItem.lxmf_message.fields?.telemetry_stream"
                    class="flex items-center gap-2 mb-2 pb-2 border-b border-sem-border/20"
                >
                    <MaterialDesignIcon icon-name="database-sync" class="size-4 opacity-60" />
                    <span class="text-[10px] font-bold uppercase tracking-wider opacity-60">
                        {{
                            $t("messages.telemetry_stream_received", {
                                count: chatItem.lxmf_message.fields.telemetry_stream.length,
                            })
                        }}
                    </span>
                </div>

                <div
                    v-if="
                        !chatItem.lxmf_message.content &&
                        Array.isArray(chatItem.lxmf_message.fields?.commands) &&
                        chatItem.lxmf_message.fields.commands.some((c) => c['0x01'] || c['1'] || c['0x1'])
                    "
                    class="flex items-center gap-2 mb-2 pb-2 border-b border-sem-border/20"
                >
                    <MaterialDesignIcon icon-name="crosshairs-question" class="size-4 opacity-60" />
                    <span class="text-[10px] font-bold uppercase tracking-wider opacity-60">
                        {{
                            chatItem.is_outbound
                                ? $t("messages.location_request_sent_label")
                                : $t("messages.location_request_received_label")
                        }}
                    </span>
                </div>

                <ConversationParsedItems :parsed-items="parsedItems" :chat-item="chatItem" :cv="cv" />

                <!-- audio field -->
                <div v-if="chatItem.lxmf_message.fields?.audio" class="pb-1">
                    <!-- audio is loaded -->
                    <AudioWaveformPlayer
                        v-if="cv.lxmfMessageAudioAttachmentCache[chatItem.lxmf_message.hash]"
                        :src="cv.lxmfMessageAudioAttachmentCache[chatItem.lxmf_message.hash]"
                        :is-outbound="chatItem.is_outbound"
                    />

                    <!-- audio is not yet loaded -->
                    <div
                        v-else
                        class="flex items-center justify-center p-2 rounded-xl bg-sem-surface-muted/50 dark:bg-sem-surface-muted/50 border border-sem-border min-h-[54px]"
                    >
                        <div class="flex items-center gap-2">
                            <div
                                class="size-4 border-2 border-sem-accent/20 border-t-sem-accent rounded-full animate-spin"
                            ></div>
                            <span class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-wider">{{
                                $t("messages.downloading")
                            }}</span>
                        </div>
                    </div>

                    <div
                        class="text-[10px] mt-1 text-right opacity-60"
                        :class="cv.outboundAttachmentCaptionClass(chatItem)"
                    >
                        {{ $t("messages.voice_note") }} •
                        {{ cv.formatAttachmentSize(chatItem.lxmf_message.fields.audio, "audio") }}
                    </div>
                </div>

                <!-- file attachment fields -->
                <div v-if="cv.hasFileAttachments(chatItem.lxmf_message)" class="space-y-2 mt-1">
                    <button
                        v-for="(file_attachment, index) of chatItem.lxmf_message.fields?.file_attachments ?? []"
                        :key="file_attachment.file_name"
                        type="button"
                        class="flex w-full items-center gap-3 border rounded-lg px-3 py-2 text-sm font-medium cursor-pointer transition-colors text-left"
                        :class="
                            chatItem.is_outbound
                                ? cv.outboundEmbeddedCardClass(chatItem)
                                : 'bg-sem-surface-muted/50 text-sem-fg-muted border-sem-border/60  hover:bg-sem-surface-muted'
                        "
                        @click.stop="cv.downloadLxmfFileAttachment(chatItem, index)"
                    >
                        <div class="my-auto">
                            <MaterialDesignIcon icon-name="paperclip" class="size-5" />
                        </div>
                        <div class="flex-1 min-w-0">
                            <div class="truncate text-xs font-bold">
                                {{ file_attachment.file_name }}
                            </div>
                            <div
                                class="text-[10px] font-normal"
                                :class="
                                    chatItem.is_outbound
                                        ? cv.outboundEmbeddedSecondaryTextClass(chatItem)
                                        : 'text-sem-fg-muted'
                                "
                            >
                                {{ cv.formatAttachmentSize(file_attachment, "file") }}
                            </div>
                        </div>
                        <div class="my-auto">
                            <MaterialDesignIcon icon-name="download" class="size-5" />
                        </div>
                    </button>
                </div>

                <!-- commands -->
                <div v-if="chatItem.lxmf_message.fields?.commands" class="space-y-2 mt-1">
                    <div v-for="(command, index) in chatItem.lxmf_message.fields.commands" :key="index">
                        <div
                            v-if="command['0x01'] || command['1'] || command['0x1']"
                            class="flex items-center gap-2 border border-sem-border/60 hover:bg-sem-surface-muted rounded-lg px-3 py-2 text-sm font-medium transition-colors"
                            :class="
                                chatItem.is_outbound
                                    ? cv.outboundEmbeddedCardClass(chatItem)
                                    : 'bg-sem-surface-muted/50 text-sem-fg-muted'
                            "
                        >
                            <MaterialDesignIcon icon-name="crosshairs-question" class="size-5" />
                            <div class="text-left">
                                <div class="font-bold text-xs uppercase tracking-wider opacity-80">
                                    {{ $t("messages.location_requested") }}
                                </div>
                                <div v-if="!chatItem.is_outbound" class="text-[10px] opacity-70">
                                    {{ $t("messages.peer_requesting_location") }}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <ConversationTelemetryField :chat-item="chatItem" :cv="cv" />

                <ConversationMessageFooter :entry="entry" :chat-item="chatItem" :cv="cv" :parsed-items="parsedItems" />
            </div>

            <OutboundTransferProgressFooter
                v-if="chatItem.is_outbound && !chatItem.lxmf_message.fields?.image"
                :lxmf-message="chatItem.lxmf_message"
                :chat-item="chatItem"
                :cv="cv"
                variant="bubble"
            />

            <!-- actions (expanded) -->
            <div
                v-if="chatItem.is_actions_expanded"
                class="border-t px-4 py-2.5"
                :class="cv.outboundExpandedActionsShellClass(chatItem)"
            >
                <div class="flex items-center gap-2">
                    <button
                        v-if="cv.canCancelOutboundSend(chatItem)"
                        type="button"
                        class="inline-flex items-center gap-x-1.5 rounded-lg bg-sem-action-warning px-3 py-1.5 text-xs font-semibold text-sem-action-warning-text shadow-xs hover:bg-sem-action-warning-hover transition-colors"
                        @click.stop="cv.cancelSendingMessage(chatItem)"
                    >
                        {{ $t("messages.cancel_send") }}
                    </button>
                    <button
                        type="button"
                        class="inline-flex items-center gap-x-1.5 rounded-lg bg-sem-action-primary px-3 py-1.5 text-xs font-semibold text-sem-action-primary-text shadow-xs hover:bg-sem-action-primary-hover transition-colors"
                        @click.stop="cv.replyToMessage(chatItem)"
                    >
                        {{ $t("messages.reply") }}
                    </button>
                    <button
                        type="button"
                        class="inline-flex items-center gap-x-1.5 rounded-lg bg-sem-action-danger px-3 py-1.5 text-xs font-semibold text-sem-action-danger-text shadow-xs hover:bg-sem-action-danger-hover transition-colors"
                        @click.stop="cv.deleteChatItem(chatItem)"
                    >
                        Delete
                    </button>
                    <button
                        type="button"
                        class="inline-flex items-center gap-x-1.5 rounded-lg bg-sem-fg-muted px-3 py-1.5 text-xs font-semibold text-sem-canvas shadow-xs hover:bg-sem-fg transition-colors"
                        @click.stop="cv.showRawMessage(chatItem)"
                    >
                        {{ $t("messages.raw_lxm") }}
                    </button>
                </div>
            </div>
        </div>
        <MessageReactionsOverlay
            v-if="chatItem.lxmf_message.reactions?.length || !chatItem.lxmf_message.is_reaction"
            :reactions="chatItem.lxmf_message.reactions"
            :is-outbound="chatItem.is_outbound"
            :chat-item="chatItem"
            :cv="cv"
            :show-react-button="!chatItem.lxmf_message.is_reaction"
            :elevated="
                chatItem.is_outbound &&
                cv.showOutboundTransferProgress(chatItem.lxmf_message) &&
                !chatItem.lxmf_message.fields?.image
            "
        />
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import AudioWaveformPlayer from "./AudioWaveformPlayer.vue";
import ConversationParsedItems from "./ConversationParsedItems.vue";
import ConversationTelemetryField from "./ConversationTelemetryField.vue";
import ConversationMessageFooter from "./ConversationMessageFooter.vue";
import OutboundTransferProgressFooter from "./outbound/OutboundTransferProgressFooter.vue";
import MessageReactionsOverlay from "./MessageReactionsOverlay.vue";

defineOptions({ name: "ConversationMessageBubble" });

defineProps({
    chatItem: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
    cv: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
    entry: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
    parsedItems: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    bubbleVm: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
});
</script>
