<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <ContextMenuPanel
        v-click-outside="{ handler: closeMessageMenu, capture: true }"
        :show="messageMenu.show"
        :x="messageMenu.x"
        :y="messageMenu.y"
    >
        <ContextMenuItem v-if="messageMenu.msg && canQuoteMessage(messageMenu.msg)" @click="replyWithQuoteFromMenu">
            <MaterialDesignIcon icon-name="reply" class="size-4 text-sem-fg-muted" />
            {{ $t("relay_chat.ctx_reply_quote") }}
        </ContextMenuItem>
        <ContextMenuItem
            v-if="messageMenu.msg && canMentionMessageAuthor(messageMenu.msg)"
            @click="mentionUserFromMenu"
        >
            <MaterialDesignIcon icon-name="at" class="size-4 text-sem-fg-muted" />
            {{ $t("relay_chat.ctx_mention_user") }}
        </ContextMenuItem>
        <ContextMenuItem v-if="messageMenu.msg && canDmMessageAuthor(messageMenu.msg)" @click="dmUserFromMenu">
            <MaterialDesignIcon icon-name="message-text-outline" class="size-4 text-sem-fg-muted" />
            {{ $t("relay_chat.ctx_message_user") }}
        </ContextMenuItem>
        <ContextMenuItem v-if="messageMenu.msg && messageMenu.msg.text" @click="copyMessageFromMenu">
            <MaterialDesignIcon icon-name="content-copy" class="size-4 text-sem-fg-muted" />
            {{ $t("relay_chat.ctx_copy_message") }}
        </ContextMenuItem>
        <ContextMenuItem v-if="messageMenu.msg && messageMenu.msg.src" @click="copyAuthorHashFromMenu">
            <MaterialDesignIcon icon-name="fingerprint" class="size-4 text-sem-fg-muted" />
            {{ $t("relay_chat.ctx_copy_hash") }}
        </ContextMenuItem>
        <ContextMenuItem
            v-if="messageMenu.msg && canIgnoreMessageAuthor(messageMenu.msg)"
            @click="toggleIgnoreFromMenu"
        >
            <MaterialDesignIcon
                :icon-name="isIgnoredAuthor(messageMenu.msg) ? 'eye-outline' : 'eye-off-outline'"
                class="size-4 text-sem-fg-muted"
            />
            {{
                isIgnoredAuthor(messageMenu.msg) ? $t("relay_chat.ctx_unignore_user") : $t("relay_chat.ctx_ignore_user")
            }}
        </ContextMenuItem>
        <ContextMenuItem
            v-if="messageMenu.msg && canTranslateRelayMessage(messageMenu.msg)"
            @click="openRelayTranslateFromMenu"
        >
            <MaterialDesignIcon icon-name="translate" class="size-4 text-sem-fg-muted" />
            {{ $t("relay_chat.ctx_translate_message") }}
        </ContextMenuItem>
        <template v-if="messageMenu.msg && canModerateSelectedHub">
            <ContextMenuDivider />
            <ContextMenuItem class="text-sem-danger" @click="kickUserFromMenu">
                <MaterialDesignIcon icon-name="account-remove-outline" class="size-4" />
                {{ $t("relay_chat.ctx_kick_user") }}
            </ContextMenuItem>
            <ContextMenuItem class="text-sem-danger" @click="banUserFromMenu">
                <MaterialDesignIcon icon-name="gavel" class="size-4" />
                {{ $t("relay_chat.ctx_ban_user") }}
            </ContextMenuItem>
        </template>
    </ContextMenuPanel>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ContextMenuPanel from "../contextmenu/ContextMenuPanel.vue";
import ContextMenuItem from "../contextmenu/ContextMenuItem.vue";
import ContextMenuDivider from "../contextmenu/ContextMenuDivider.vue";

defineProps({
    messageMenu: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
    canModerateSelectedHub: { type: Boolean, required: true },
    closeMessageMenu: { type: Function, required: true },
    canQuoteMessage: { type: Function, required: true },
    replyWithQuoteFromMenu: { type: Function, required: true },
    canMentionMessageAuthor: { type: Function, required: true },
    mentionUserFromMenu: { type: Function, required: true },
    canDmMessageAuthor: { type: Function, required: true },
    dmUserFromMenu: { type: Function, required: true },
    copyMessageFromMenu: { type: Function, required: true },
    copyAuthorHashFromMenu: { type: Function, required: true },
    canIgnoreMessageAuthor: { type: Function, required: true },
    toggleIgnoreFromMenu: { type: Function, required: true },
    isIgnoredAuthor: { type: Function, required: true },
    canTranslateRelayMessage: { type: Function, required: true },
    openRelayTranslateFromMenu: { type: Function, required: true },
    kickUserFromMenu: { type: Function, required: true },
    banUserFromMenu: { type: Function, required: true },
});
</script>
