<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <!-- Message Context Menu (Teleport to body to avoid overflow clipping) -->
    <Teleport to="body">
        <ContextMenuPanel
            v-click-outside="{
                handler: () => {
                    if (!messageContextMenu.justOpened) messageContextMenu.show = false;
                },
                capture: true,
            }"
            :show="messageContextMenu.show"
            :x="messageContextMenu.x"
            :y="messageContextMenu.y"
            panel-class="z-200"
        >
            <ContextMenuItem @click="replyToMessage(messageContextMenu.chatItem)">
                <MaterialDesignIcon icon-name="reply" class="size-4 text-sem-info" />
                {{ $t("messages.reply") }}
            </ContextMenuItem>
            <ContextMenuItem
                v-if="messageContextMenu.openedFromBubble && copyableMessagePlainText(messageContextMenu.chatItem)"
                @click="copyMessageFromContextMenu(messageContextMenu.chatItem)"
            >
                <MaterialDesignIcon icon-name="content-copy" class="size-4 text-sem-fg-muted" />
                {{ $t("messages.copy_message") }}
            </ContextMenuItem>
            <ContextMenuItem
                v-if="hasTranslator && canTranslateMessageBubbleFromMenu(messageContextMenu.chatItem)"
                @click="openBubbleTranslateFromContextMenu"
            >
                <MaterialDesignIcon icon-name="translate" class="size-4 text-sem-info" />
                {{ $t("messages.translate_message") }}
            </ContextMenuItem>
            <div
                v-if="messageContextMenu.chatItem && !messageContextMenu.chatItem.lxmf_message?.is_reaction"
                class="px-3 py-2 border-t border-sem-border"
            >
                <div class="text-[10px] font-semibold uppercase tracking-wide text-sem-fg-muted mb-1.5">
                    {{ $t("messages.react") }}
                </div>
                <div class="flex flex-wrap gap-1">
                    <button
                        v-for="(emo, emi) in lxmfReactionEmojis"
                        :key="emi"
                        type="button"
                        class="text-lg leading-none px-1.5 py-0.5 rounded-lg hover:bg-sem-surface-muted hover:bg-sem-surface-muted transition-colors"
                        :title="emo"
                        @click="sendReactionEmojiFromMenu(messageContextMenu.chatItem, emo)"
                    >
                        {{ emo }}
                    </button>
                    <button
                        type="button"
                        class="text-lg leading-none px-1.5 py-0.5 rounded-lg hover:bg-sem-surface-muted hover:bg-sem-surface-muted transition-colors text-sem-fg-muted"
                        :title="$t('messages.react')"
                        @click="
                            openReactionPicker(messageContextMenu.chatItem);
                            messageContextMenu.show = false;
                        "
                    >
                        <MaterialDesignIcon icon-name="emoticon-plus-outline" class="size-5" />
                    </button>
                </div>
            </div>
            <ContextMenuItem
                @click="
                    showRawMessage(messageContextMenu.chatItem);
                    messageContextMenu.show = false;
                "
            >
                <MaterialDesignIcon icon-name="code-json" class="size-4 text-sem-fg-muted" />
                {{ $t("messages.view_raw_lxm") }}
            </ContextMenuItem>
            <ContextMenuItem
                v-if="messageContextMenu.chatItem?.lxmf_message?.fields?.image"
                @click="downloadMessageImage(messageContextMenu.chatItem)"
            >
                <MaterialDesignIcon icon-name="download" class="size-4 text-sem-accent" />
                {{ $t("messages.save_image_to_device") }}
            </ContextMenuItem>
            <ContextMenuItem
                v-if="messageContextMenu.chatItem?.lxmf_message?.fields?.image"
                @click="copyMessageImageToClipboard(messageContextMenu.chatItem)"
            >
                <MaterialDesignIcon icon-name="content-copy" class="size-4 text-sem-accent" />
                {{ $t("messages.copy_image_to_clipboard") }}
            </ContextMenuItem>
            <ContextMenuItem
                v-if="messageContextMenu.chatItem?.lxmf_message?.fields?.image"
                @click="saveMessageImageToStickers(messageContextMenu.chatItem)"
            >
                <MaterialDesignIcon icon-name="bookmark-plus-outline" class="size-4 text-sem-info" />
                {{ $t("stickers.save_to_library") }}
            </ContextMenuItem>
            <ContextMenuItem
                v-if="canSaveMessageImageAsGif(messageContextMenu.chatItem)"
                @click="saveMessageImageToGifs(messageContextMenu.chatItem)"
            >
                <MaterialDesignIcon icon-name="file-gif-box" class="size-4 text-sem-danger" />
                {{ $t("gifs.save_to_library") }}
            </ContextMenuItem>
            <ContextMenuItem
                v-if="canCancelOutboundSend(messageContextMenu.chatItem)"
                item-class="text-sem-warning"
                @click="cancelSendingMessage(messageContextMenu.chatItem)"
            >
                <MaterialDesignIcon icon-name="close-circle-outline" class="size-4" />
                {{ $t("messages.cancel_send") }}
            </ContextMenuItem>
            <ContextMenuItem
                v-if="isOutboundResendable(messageContextMenu.chatItem)"
                item-class="text-sem-warning"
                @click="
                    retrySendingMessage(messageContextMenu.chatItem);
                    messageContextMenu.show = false;
                "
            >
                <MaterialDesignIcon icon-name="refresh" class="size-4" />
                {{ $t("messages.retry") }}
            </ContextMenuItem>
            <ContextMenuItem
                v-if="isSelectedPeerBlocked && selectedPeer"
                item-class="text-sem-success"
                @click="liftBanishmentFromMessageMenu"
            >
                <MaterialDesignIcon icon-name="check-circle" class="size-4" />
                {{ $t("banishment.lift_banishment") }}
            </ContextMenuItem>
            <ContextMenuDivider />
            <ContextMenuItem
                item-class="text-sem-danger dark:text-sem-danger"
                @click="
                    deleteChatItem(messageContextMenu.chatItem);
                    messageContextMenu.show = false;
                "
            >
                <MaterialDesignIcon icon-name="trash-can-outline" class="size-4" />
                {{ $t("common.delete") }}
            </ContextMenuItem>
        </ContextMenuPanel>
    </Teleport>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ContextMenuDivider from "../contextmenu/ContextMenuDivider.vue";
import ContextMenuItem from "../contextmenu/ContextMenuItem.vue";
import ContextMenuPanel from "../contextmenu/ContextMenuPanel.vue";

defineProps({
    messageContextMenu: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    hasTranslator: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    lxmfReactionEmojis: {
        validator: (value) => Array.isArray(value),
    },
    isSelectedPeerBlocked: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    selectedPeer: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    replyToMessage: { validator: (value) => typeof value === "function" },
    copyableMessagePlainText: { validator: (value) => typeof value === "function" },
    copyMessageFromContextMenu: { validator: (value) => typeof value === "function" },
    canTranslateMessageBubbleFromMenu: { validator: (value) => typeof value === "function" },
    openBubbleTranslateFromContextMenu: { validator: (value) => typeof value === "function" },
    sendReactionEmojiFromMenu: { validator: (value) => typeof value === "function" },
    openReactionPicker: { validator: (value) => typeof value === "function" },
    showRawMessage: { validator: (value) => typeof value === "function" },
    downloadMessageImage: { validator: (value) => typeof value === "function" },
    copyMessageImageToClipboard: { validator: (value) => typeof value === "function" },
    saveMessageImageToStickers: { validator: (value) => typeof value === "function" },
    canSaveMessageImageAsGif: { validator: (value) => typeof value === "function" },
    saveMessageImageToGifs: { validator: (value) => typeof value === "function" },
    canCancelOutboundSend: { validator: (value) => typeof value === "function" },
    cancelSendingMessage: { validator: (value) => typeof value === "function" },
    isOutboundResendable: { validator: (value) => typeof value === "function" },
    retrySendingMessage: { validator: (value) => typeof value === "function" },
    liftBanishmentFromMessageMenu: { validator: (value) => typeof value === "function" },
    deleteChatItem: { validator: (value) => typeof value === "function" },
});
</script>
