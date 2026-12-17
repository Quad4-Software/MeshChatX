<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <ContextMenuPanel
        v-click-outside="{ handler: closeSidebarMenu, capture: true }"
        :show="sidebarMenu.show"
        :x="sidebarMenu.x"
        :y="sidebarMenu.y"
    >
        <ContextMenuItem v-if="!sidebarMenu.hub" @click="openAddHubFromMenu">
            <MaterialDesignIcon icon-name="plus" class="size-4 text-sem-fg-muted" />
            {{ $t("relay_chat.ctx_add_hub") }}
        </ContextMenuItem>
        <template v-if="sidebarMenu.hub">
            <ContextMenuItem v-if="!sidebarMenu.room" @click="focusJoinRoomFromMenu">
                <MaterialDesignIcon icon-name="forum-plus-outline" class="size-4 text-sem-fg-muted" />
                {{ $t("relay_chat.ctx_add_room") }}
            </ContextMenuItem>
            <ContextMenuItem v-if="!sidebarMenu.room && !sidebarMenu.hub.connected" @click="connectHubFromMenu">
                <MaterialDesignIcon icon-name="link-variant" class="size-4 text-sem-fg-muted" />
                {{ $t("relay_chat.ctx_connect_hub") }}
            </ContextMenuItem>
            <ContextMenuItem v-if="!sidebarMenu.room && sidebarMenu.hub.connected" @click="disconnectHubFromMenu">
                <MaterialDesignIcon icon-name="link-variant-off" class="size-4 text-sem-fg-muted" />
                {{ $t("relay_chat.ctx_disconnect_hub") }}
            </ContextMenuItem>
            <ContextMenuItem @click="copyHubAddressFromMenu">
                <MaterialDesignIcon icon-name="content-copy" class="size-4 text-sem-fg-muted" />
                {{ $t("relay_chat.ctx_copy_hub_address") }}
            </ContextMenuItem>
            <ContextMenuItem @click="shareHubFromMenu">
                <MaterialDesignIcon icon-name="share-variant-outline" class="size-4 text-sem-fg-muted" />
                {{ sidebarMenu.room ? $t("relay_chat.ctx_share_room") : $t("relay_chat.ctx_share_hub") }}
            </ContextMenuItem>
            <ContextMenuItem @click="openSettingsFromMenu">
                <MaterialDesignIcon icon-name="cog-outline" class="size-4 text-sem-fg-muted" />
                {{ $t("relay_chat.ctx_hub_settings") }}
            </ContextMenuItem>
            <ContextMenuItem v-if="sidebarMenu.room" @click="leaveRoomFromMenu">
                <MaterialDesignIcon icon-name="exit-to-app" class="size-4 text-sem-fg-muted" />
                {{ $t("relay_chat.ctx_leave_room") }}
            </ContextMenuItem>
            <ContextMenuDivider />
            <ContextMenuItem class="text-sem-danger" @click="removeHubFromMenu">
                <MaterialDesignIcon icon-name="delete-outline" class="size-4" />
                {{ $t("relay_chat.ctx_remove_hub") }}
            </ContextMenuItem>
        </template>
    </ContextMenuPanel>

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

    <Teleport to="body">
        <div
            v-show="translateTargetBarOpen && translateTargetModalContext?.type === 'bubble'"
            v-click-outside="{
                handler: onRelayTranslateBarClickOutside,
                capture: true,
            }"
            class="fixed bottom-4 left-1/2 z-200 w-[min(calc(100%-1.25rem),24rem)] -translate-x-1/2 pb-[max(0.25rem,env(safe-area-inset-bottom))] pointer-events-auto sm:bottom-5"
        >
            <div
                class="flex flex-col gap-2 rounded-2xl border border-sem-info/20 bg-sem-surface/95 px-3 py-2.5 shadow-xl backdrop-blur-md"
            >
                <div class="flex items-center gap-1.5 text-sem-info">
                    <MaterialDesignIcon icon-name="translate" class="size-4 shrink-0" />
                    <span class="text-sm font-semibold leading-none">{{ $t("messages.translate_select_target") }}</span>
                </div>
                <div class="flex flex-wrap items-stretch gap-2 sm:flex-nowrap">
                    <select
                        v-model="translateTargetModalValue"
                        class="min-h-[2.5rem] min-w-0 flex-1 rounded-lg border border-sem-border/90 bg-sem-surface/90 px-2.5 py-1.5 text-sm text-sem-fg"
                        :aria-label="$t('messages.translate_select_target')"
                    >
                        <option
                            v-for="opt in translateTargetSelectOptions"
                            :key="`relay-bubble-${opt.value}`"
                            :value="opt.value"
                        >
                            {{ opt.label }}
                        </option>
                    </select>
                    <button
                        type="button"
                        class="primary-chip px-3.5 py-2 text-xs"
                        :disabled="!translateTargetSelectOptions.length || isTranslateTargetModalWorking"
                        @click="confirmRelayTranslate"
                    >
                        {{ $t("translator.translate") }}
                    </button>
                    <button
                        type="button"
                        class="rounded-lg p-2 text-sem-fg-muted hover:bg-sem-fg/5"
                        :title="$t('common.close')"
                        :disabled="isTranslateTargetModalWorking"
                        @click="closeRelayTranslateBar()"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-4" />
                    </button>
                </div>
                <label class="flex select-none items-center gap-2 text-xs text-sem-fg-muted">
                    <input
                        v-model="relayTranslateAuto"
                        type="checkbox"
                        class="h-3.5 w-3.5 rounded border-sem-border/90 accent-sem-info"
                    />
                    {{ $t("messages.translate_auto_conversation") }}
                </label>
            </div>
        </div>
    </Teleport>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ContextMenuPanel from "../contextmenu/ContextMenuPanel.vue";
import ContextMenuItem from "../contextmenu/ContextMenuItem.vue";
import ContextMenuDivider from "../contextmenu/ContextMenuDivider.vue";

const translateTargetModalValue = defineModel("translateTargetModalValue", {
    default: "",
    validator: (value) => value == null || typeof value === "string",
});
const relayTranslateAuto = defineModel("relayTranslateAuto", {
    type: Boolean,
    default: false,
});

defineProps({
    sidebarMenu: { type: Object, required: true },
    closeSidebarMenu: { type: Function, required: true },
    openAddHubFromMenu: { type: Function, required: true },
    focusJoinRoomFromMenu: { type: Function, required: true },
    connectHubFromMenu: { type: Function, required: true },
    disconnectHubFromMenu: { type: Function, required: true },
    copyHubAddressFromMenu: { type: Function, required: true },
    shareHubFromMenu: { type: Function, required: true },
    openSettingsFromMenu: { type: Function, required: true },
    leaveRoomFromMenu: { type: Function, required: true },
    removeHubFromMenu: { type: Function, required: true },
    messageMenu: { type: Object, required: true },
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
    canModerateSelectedHub: { type: Boolean, required: true },
    kickUserFromMenu: { type: Function, required: true },
    banUserFromMenu: { type: Function, required: true },
    translateTargetBarOpen: { type: Boolean, required: true },
    translateTargetModalContext: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    onRelayTranslateBarClickOutside: { type: Function, required: true },
    translateTargetSelectOptions: { type: Array, required: true },
    isTranslateTargetModalWorking: { type: Boolean, required: true },
    confirmRelayTranslate: { type: Function, required: true },
    closeRelayTranslateBar: { type: Function, required: true },
});
</script>
