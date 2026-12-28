<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <ContextMenuPanel
        v-click-outside="{ handler: session.closeSidebarMenu, capture: true }"
        :show="session.sidebarMenu.show"
        :x="session.sidebarMenu.x"
        :y="session.sidebarMenu.y"
    >
        <ContextMenuItem v-if="!session.sidebarMenu.hub" @click="session.openAddHubFromMenu">
            <MaterialDesignIcon icon-name="plus" class="size-4 text-sem-fg-muted" />
            {{ $t("relay_chat.ctx_add_hub") }}
        </ContextMenuItem>
        <template v-if="session.sidebarMenu.hub">
            <ContextMenuItem v-if="!session.sidebarMenu.room" @click="session.focusJoinRoomFromMenu">
                <MaterialDesignIcon icon-name="forum-plus-outline" class="size-4 text-sem-fg-muted" />
                {{ $t("relay_chat.ctx_add_room") }}
            </ContextMenuItem>
            <ContextMenuItem
                v-if="!session.sidebarMenu.room && !session.sidebarMenu.hub.connected"
                @click="session.connectHubFromMenu"
            >
                <MaterialDesignIcon icon-name="link-variant" class="size-4 text-sem-fg-muted" />
                {{ $t("relay_chat.ctx_connect_hub") }}
            </ContextMenuItem>
            <ContextMenuItem
                v-if="!session.sidebarMenu.room && session.sidebarMenu.hub.connected"
                @click="session.disconnectHubFromMenu"
            >
                <MaterialDesignIcon icon-name="link-variant-off" class="size-4 text-sem-fg-muted" />
                {{ $t("relay_chat.ctx_disconnect_hub") }}
            </ContextMenuItem>
            <ContextMenuItem @click="session.copyHubAddressFromMenu">
                <MaterialDesignIcon icon-name="content-copy" class="size-4 text-sem-fg-muted" />
                {{ $t("relay_chat.ctx_copy_hub_address") }}
            </ContextMenuItem>
            <ContextMenuItem @click="session.shareHubFromMenu">
                <MaterialDesignIcon icon-name="share-variant-outline" class="size-4 text-sem-fg-muted" />
                {{ session.sidebarMenu.room ? $t("relay_chat.ctx_share_room") : $t("relay_chat.ctx_share_hub") }}
            </ContextMenuItem>
            <ContextMenuItem @click="session.openSettingsFromMenu">
                <MaterialDesignIcon icon-name="cog-outline" class="size-4 text-sem-fg-muted" />
                {{ $t("relay_chat.ctx_hub_settings") }}
            </ContextMenuItem>
            <ContextMenuItem v-if="session.sidebarMenu.room" @click="session.leaveRoomFromMenu">
                <MaterialDesignIcon icon-name="exit-to-app" class="size-4 text-sem-fg-muted" />
                {{ $t("relay_chat.ctx_leave_room") }}
            </ContextMenuItem>
            <ContextMenuDivider />
            <ContextMenuItem class="text-sem-danger" @click="session.removeHubFromMenu">
                <MaterialDesignIcon icon-name="delete-outline" class="size-4" />
                {{ $t("relay_chat.ctx_remove_hub") }}
            </ContextMenuItem>
        </template>
    </ContextMenuPanel>

    <ContextMenuPanel
        v-click-outside="{ handler: session.closeMessageMenu, capture: true }"
        :show="session.messageMenu.show"
        :x="session.messageMenu.x"
        :y="session.messageMenu.y"
    >
        <ContextMenuItem
            v-if="session.messageMenu.msg && session.canQuoteMessage(session.messageMenu.msg)"
            @click="session.replyWithQuoteFromMenu"
        >
            <MaterialDesignIcon icon-name="reply" class="size-4 text-sem-fg-muted" />
            {{ $t("relay_chat.ctx_reply_quote") }}
        </ContextMenuItem>
        <ContextMenuItem
            v-if="session.messageMenu.msg && session.canMentionMessageAuthor(session.messageMenu.msg)"
            @click="session.mentionUserFromMenu"
        >
            <MaterialDesignIcon icon-name="at" class="size-4 text-sem-fg-muted" />
            {{ $t("relay_chat.ctx_mention_user") }}
        </ContextMenuItem>
        <ContextMenuItem
            v-if="session.messageMenu.msg && session.canDmMessageAuthor(session.messageMenu.msg)"
            @click="session.dmUserFromMenu"
        >
            <MaterialDesignIcon icon-name="message-text-outline" class="size-4 text-sem-fg-muted" />
            {{ $t("relay_chat.ctx_message_user") }}
        </ContextMenuItem>
        <ContextMenuItem
            v-if="session.messageMenu.msg && session.messageMenu.msg.text"
            @click="session.copyMessageFromMenu"
        >
            <MaterialDesignIcon icon-name="content-copy" class="size-4 text-sem-fg-muted" />
            {{ $t("relay_chat.ctx_copy_message") }}
        </ContextMenuItem>
        <ContextMenuItem
            v-if="session.messageMenu.msg && session.messageMenu.msg.src"
            @click="session.copyAuthorHashFromMenu"
        >
            <MaterialDesignIcon icon-name="fingerprint" class="size-4 text-sem-fg-muted" />
            {{ $t("relay_chat.ctx_copy_hash") }}
        </ContextMenuItem>
        <ContextMenuItem
            v-if="session.messageMenu.msg && session.canIgnoreMessageAuthor(session.messageMenu.msg)"
            @click="session.toggleIgnoreFromMenu"
        >
            <MaterialDesignIcon
                :icon-name="session.isIgnoredAuthor(session.messageMenu.msg) ? 'eye-outline' : 'eye-off-outline'"
                class="size-4 text-sem-fg-muted"
            />
            {{
                session.isIgnoredAuthor(session.messageMenu.msg)
                    ? $t("relay_chat.ctx_unignore_user")
                    : $t("relay_chat.ctx_ignore_user")
            }}
        </ContextMenuItem>
        <ContextMenuItem
            v-if="session.messageMenu.msg && session.canTranslateRelayMessage(session.messageMenu.msg)"
            @click="session.openRelayTranslateFromMenu"
        >
            <MaterialDesignIcon icon-name="translate" class="size-4 text-sem-fg-muted" />
            {{ $t("relay_chat.ctx_translate_message") }}
        </ContextMenuItem>
        <template v-if="session.messageMenu.msg && session.canModerateSelectedHub">
            <ContextMenuDivider />
            <ContextMenuItem class="text-sem-danger" @click="session.kickUserFromMenu">
                <MaterialDesignIcon icon-name="account-remove-outline" class="size-4" />
                {{ $t("relay_chat.ctx_kick_user") }}
            </ContextMenuItem>
            <ContextMenuItem class="text-sem-danger" @click="session.banUserFromMenu">
                <MaterialDesignIcon icon-name="gavel" class="size-4" />
                {{ $t("relay_chat.ctx_ban_user") }}
            </ContextMenuItem>
        </template>
    </ContextMenuPanel>

    <Teleport to="body">
        <div
            v-show="session.translateTargetBarOpen && session.translateTargetModalContext?.type === 'bubble'"
            v-click-outside="{
                handler: session.onRelayTranslateBarClickOutside,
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
                            v-for="opt in session.translateTargetSelectOptions"
                            :key="`relay-bubble-${opt.value}`"
                            :value="opt.value"
                        >
                            {{ opt.label }}
                        </option>
                    </select>
                    <button
                        type="button"
                        class="primary-chip px-3.5 py-2 text-xs"
                        :disabled="
                            !session.translateTargetSelectOptions.length || session.isTranslateTargetModalWorking
                        "
                        @click="session.confirmRelayTranslate"
                    >
                        {{ $t("translator.translate") }}
                    </button>
                    <button
                        type="button"
                        class="rounded-lg p-2 text-sem-fg-muted hover:bg-sem-fg/5"
                        :title="$t('common.close')"
                        :disabled="session.isTranslateTargetModalWorking"
                        @click="session.closeRelayTranslateBar()"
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

import { proxyRefs } from "vue";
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

const props = defineProps({
    session: { type: Object, required: true },
});
const session = proxyRefs(props.session);
</script>
