<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- conversation pane -->
    <div
        class="flex min-h-0 flex-1 min-w-0 flex-col overflow-hidden bg-sem-canvas md:flex"
        :class="selectedRoom ? 'flex' : 'hidden md:flex'"
    >
        <div
            v-if="selectedHub && selectedRoom"
            class="flex items-center justify-between gap-3 px-2 py-2.5 border-b border-sem-border bg-sem-canvas sm:px-3"
        >
            <div class="flex min-w-0 items-center gap-2">
                <button
                    type="button"
                    class="md:hidden rounded-lg p-1.5 text-sem-fg-muted hover:bg-sem-surface/60 dark:hover:bg-sem-surface/30"
                    :title="$t('relay_chat.back')"
                    @click="onBackFromRoom"
                >
                    <MaterialDesignIcon icon-name="arrow-left" class="size-5" />
                </button>
                <MaterialDesignIcon icon-name="pound" class="size-5 shrink-0 text-sem-accent" />
                <div class="min-w-0 flex-1">
                    <div class="min-w-0 font-semibold truncate leading-tight">{{ selectedRoom }}</div>
                    <div
                        class="min-w-0 text-xs text-sem-fg-muted truncate"
                        :title="
                            selectedHub.motd
                                ? `${hubDisplayName(selectedHub)} - ${selectedHub.motd}`
                                : hubDisplayName(selectedHub)
                        "
                    >
                        {{ hubDisplayName(selectedHub)
                        }}<template v-if="selectedHub.motd"> · {{ selectedHub.motd }}</template>
                    </div>
                </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
                <button
                    type="button"
                    :title="showMembers ? $t('relay_chat.hide_members') : $t('relay_chat.show_members')"
                    class="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-sm font-medium transition"
                    :class="
                        showMembers
                            ? 'border-sem-action-primary bg-sem-action-primary/15 text-sem-accent'
                            : 'border-sem-border bg-sem-canvas text-sem-fg hover:bg-sem-surface/60 dark:hover:bg-sem-surface/30'
                    "
                    @click="showMembers = !showMembers"
                >
                    <MaterialDesignIcon icon-name="account-group" class="size-5" />
                    <span class="text-xs font-semibold">{{ onlineMembers.length }}</span>
                </button>
                <div class="hidden md:contents">
                    <button
                        type="button"
                        :class="btnIcon"
                        :title="$t('relay_chat.search_messages')"
                        @click="showSearch = !showSearch"
                    >
                        <MaterialDesignIcon icon-name="magnify" class="size-5" />
                    </button>
                    <button type="button" :class="btnIcon" :title="$t('relay_chat.chat_prefs')" @click="openChatPrefs">
                        <MaterialDesignIcon icon-name="tune-variant" class="size-5" />
                    </button>
                    <button
                        v-if="smUp"
                        type="button"
                        data-testid="relay-popout"
                        :class="btnIcon"
                        :title="$t('relay_chat.popout_channel')"
                        @click="popoutChannel"
                    >
                        <MaterialDesignIcon icon-name="open-in-new" class="size-5" />
                    </button>
                    <button
                        type="button"
                        :class="btnIcon"
                        :title="$t('relay_chat.clear_messages')"
                        @click="clearMessages"
                    >
                        <MaterialDesignIcon icon-name="broom" class="size-5" />
                    </button>
                    <button type="button" :class="btnDanger" :title="$t('relay_chat.leave_room')" @click="leaveRoom">
                        <MaterialDesignIcon icon-name="exit-to-app" class="size-5" />
                    </button>
                </div>
                <DropDownMenu class="md:hidden shrink-0">
                    <template #button>
                        <button
                            type="button"
                            :class="btnIcon"
                            :title="$t('messages.more_actions')"
                            :aria-label="$t('messages.more_actions')"
                        >
                            <MaterialDesignIcon icon-name="dots-horizontal" class="size-5" />
                        </button>
                    </template>
                    <template #items>
                        <DropDownMenuItem @click="showSearch = !showSearch">
                            <MaterialDesignIcon icon-name="magnify" class="size-5" />
                            <span>{{ $t("relay_chat.search_messages") }}</span>
                        </DropDownMenuItem>
                        <DropDownMenuItem @click="openChatPrefs">
                            <MaterialDesignIcon icon-name="tune-variant" class="size-5" />
                            <span>{{ $t("relay_chat.chat_prefs") }}</span>
                        </DropDownMenuItem>
                        <DropDownMenuItem @click="clearMessages">
                            <MaterialDesignIcon icon-name="broom" class="size-5" />
                            <span>{{ $t("relay_chat.clear_messages") }}</span>
                        </DropDownMenuItem>
                        <DropDownMenuItem @click="leaveRoom">
                            <MaterialDesignIcon icon-name="exit-to-app" class="size-5" />
                            <span>{{ $t("relay_chat.leave_room") }}</span>
                        </DropDownMenuItem>
                    </template>
                </DropDownMenu>
            </div>
        </div>

        <div class="relative flex flex-1 min-h-0 overflow-hidden">
            <!-- messages + floating composer (transparent backdrop) -->
            <div class="relative flex flex-1 min-w-0 flex-col min-h-0">
                <div
                    ref="messageList"
                    class="relative flex-1 min-h-0 overflow-y-auto custom-scrollbar bg-sem-canvas p-3 sm:p-4"
                    style="overflow-anchor: none; overscroll-behavior-y: contain"
                    @scroll="onMessagesScroll"
                >
                    <div
                        v-if="!selectedRoom"
                        class="h-full flex flex-col items-center justify-center gap-2 text-center text-sem-fg-muted"
                    >
                        <MaterialDesignIcon icon-name="chat-outline" class="size-10 opacity-40" />
                        {{ $t("relay_chat.no_room_selected") }}
                    </div>
                    <div
                        v-else
                        class="relative min-w-0"
                        :class="useVirtualMessageList ? '' : 'space-y-1.5'"
                        :style="{ paddingBottom: composerContentPad }"
                    >
                        <button
                            v-show="!isLoadingPrevious && hasMorePrevious"
                            type="button"
                            class="absolute top-0 left-1/2 z-20 -translate-x-1/2 flex items-center gap-1.5 rounded-full border border-sem-border bg-sem-canvas/95 px-3 py-1 text-xs font-medium text-sem-fg-secondary shadow-xs backdrop-blur-sm hover:bg-sem-surface/60"
                            @click="loadPreviousMessages"
                        >
                            <MaterialDesignIcon icon-name="arrow-up" class="size-3.5" />
                            {{ $t("relay_chat.load_previous") }}
                        </button>
                        <template v-if="!useVirtualMessageList">
                            <template
                                v-for="(entry, entryIndex) in messageTimeline"
                                :key="timelineEntryKey(entry, entryIndex)"
                            >
                                <RelayMessageEntry :entry="entry" :page="relayChatPageSelf" />
                            </template>
                        </template>
                        <RelayMessageListVirtual
                            v-else
                            ref="messageListVirtual"
                            :entries="messageTimeline"
                            :get-scroll-element="getMessagesScrollElement"
                            :page="relayChatPageSelf"
                        />
                    </div>
                </div>

                <Transition name="scroll-fab">
                    <div
                        v-if="!relayAtBottom && selectedRoom"
                        class="absolute inset-x-0 z-30 flex justify-center pointer-events-none"
                        :style="{ bottom: scrollFabBottom }"
                    >
                        <button
                            type="button"
                            class="pointer-events-auto relative flex items-center justify-center size-10 min-h-[44px] min-w-[44px] rounded-full bg-transparent border border-sem-border shadow-sm text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-fg transition-colors"
                            :title="$t('relay_chat.scroll_to_bottom')"
                            @click="scrollToBottom()"
                        >
                            <MaterialDesignIcon icon-name="chevron-down" class="size-5" />
                            <span
                                v-if="newMessagesBelow > 0"
                                class="absolute -top-1 -right-1 flex items-center justify-center min-w-5 h-5 rounded-full bg-sem-action-primary px-1 text-[10px] font-bold text-sem-action-primary-text"
                            >
                                {{ newMessagesBelow > 99 ? "99+" : newMessagesBelow }}
                            </span>
                        </button>
                    </div>
                </Transition>

                <div
                    v-if="selectedHub && selectedRoom"
                    ref="composerOverlay"
                    class="absolute inset-x-0 bottom-0 z-30 w-full px-3 sm:px-4 pt-1"
                    :style="composerChromeStyle"
                >
                    <div
                        v-if="replyTarget"
                        class="mb-2 flex items-center gap-2 rounded-xl border border-sem-border bg-sem-surface/80 backdrop-blur-md px-3 py-1.5 shadow-xs"
                    >
                        <MaterialDesignIcon icon-name="reply" class="size-4 shrink-0 text-sem-accent" />
                        <div class="min-w-0 flex-1 text-xs">
                            <span class="font-semibold text-sem-accent">
                                {{ $t("messages.replying_to") }} {{ replyTarget.author }}
                            </span>
                            <div class="truncate text-sem-fg-muted italic">{{ replyTarget.text }}</div>
                        </div>
                        <button
                            type="button"
                            class="shrink-0 rounded p-1 text-sem-fg-muted hover:bg-sem-surface-raised hover:text-sem-fg"
                            :title="$t('common.cancel')"
                            @click="replyTarget = null"
                        >
                            <MaterialDesignIcon icon-name="close" class="size-4" />
                        </button>
                    </div>
                    <div
                        v-show="translateTargetBarOpen && translateTargetModalContext?.type === 'compose'"
                        class="mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-sem-info/20 bg-sem-info/5 px-2.5 py-2"
                    >
                        <MaterialDesignIcon icon-name="translate" class="size-4 shrink-0 text-sem-info" />
                        <label class="shrink-0 text-xs font-semibold text-sem-info">{{
                            $t("messages.translate_select_target")
                        }}</label>
                        <select
                            v-model="translateTargetModalValue"
                            class="min-h-[2.25rem] min-w-0 flex-1 rounded-lg border border-sem-border/90 bg-sem-surface px-2.5 py-1.5 text-sm text-sem-fg"
                            :aria-label="$t('messages.translate_select_target')"
                        >
                            <option
                                v-for="opt in translateTargetSelectOptions"
                                :key="`relay-compose-${opt.value}`"
                                :value="opt.value"
                            >
                                {{ opt.label }}
                            </option>
                        </select>
                        <button
                            type="button"
                            class="primary-chip shrink-0 px-3.5 py-1.5 text-xs"
                            :disabled="!translateTargetSelectOptions.length || isTranslateTargetModalWorking"
                            @click="confirmRelayTranslate"
                        >
                            {{ $t("translator.translate") }}
                        </button>
                        <button
                            type="button"
                            class="shrink-0 rounded-lg p-1.5 text-sem-fg-muted hover:bg-sem-fg/5"
                            :title="$t('common.close')"
                            :disabled="isTranslateTargetModalWorking"
                            @click="closeRelayTranslateBar()"
                        >
                            <MaterialDesignIcon icon-name="close" class="size-4" />
                        </button>
                    </div>
                    <form class="flex items-end gap-2" @submit.prevent="sendMessage">
                        <div
                            class="composer-pill relative flex-1 min-w-0 rounded-2xl border border-sem-border bg-sem-surface/40 backdrop-blur-md px-3 transition-all focus-within:ring-2 focus-within:ring-sem-focus focus-within:border-sem-focus-border shadow-xs"
                        >
                            <textarea
                                ref="composerInput"
                                v-model="composer"
                                rows="1"
                                :readonly="isTranslatingComposer"
                                :maxlength="selectedHub.max_msg_body_bytes || 350"
                                :placeholder="$t('relay_chat.message_placeholder')"
                                class="composer-textarea block w-full bg-transparent border-0 px-0 py-2.5 text-sm text-sem-fg placeholder:text-sem-fg-muted focus:outline-none focus:ring-0 resize-none overflow-y-auto leading-snug min-h-[40px] max-h-[160px]"
                                @keydown="onComposerKeydown"
                                @keydown.enter.exact.prevent="sendMessage"
                            ></textarea>
                        </div>
                        <button
                            v-if="translationPacks.length"
                            type="button"
                            class="shrink-0 rounded-full border border-sem-border p-2.5! text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-fg disabled:opacity-40"
                            :title="$t('translator.translate')"
                            :disabled="!composer.trim() || isTranslatingComposer"
                            @click="toggleRelayComposeTranslate"
                        >
                            <MaterialDesignIcon icon-name="translate" class="size-5" />
                        </button>
                        <button
                            type="submit"
                            :class="[btnPrimary, 'shrink-0 rounded-full p-2.5!']"
                            :title="$t('relay_chat.send')"
                            :disabled="!composer.trim() || sending"
                        >
                            <MaterialDesignIcon icon-name="send" class="size-5" />
                        </button>
                    </form>
                </div>
            </div>

            <!-- members panel -->
            <div
                v-show="showMembers && selectedRoom"
                class="absolute inset-y-0 right-0 z-40 flex w-72 max-w-[min(18rem,100%)] min-h-0 flex-col border-l border-sem-border bg-sem-canvas shadow-xl md:static md:z-auto md:max-w-none md:w-72 md:shadow-none"
            >
                <div class="flex shrink-0 items-center justify-between gap-2 border-b border-sem-border px-3 py-2.5">
                    <div class="flex items-center gap-1.5 font-semibold">
                        <MaterialDesignIcon icon-name="account-group" class="size-4 text-sem-accent" />
                        {{ $t("relay_chat.members_title") }}
                    </div>
                    <button
                        type="button"
                        class="rounded-lg p-1 text-sem-fg-muted hover:bg-sem-surface/60 dark:hover:bg-sem-surface/30"
                        :title="$t('relay_chat.hide_members')"
                        @click="showMembers = false"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-4" />
                    </button>
                </div>
                <div class="shrink-0 border-b border-sem-border p-2">
                    <SearchInput
                        v-model="membersSearch"
                        compact
                        type="search"
                        :placeholder="$t('relay_chat.members_search_placeholder')"
                    />
                </div>
                <div class="min-h-0 flex-1 overflow-y-auto custom-scrollbar">
                    <div>
                        <div
                            class="sticky top-0 z-10 border-b border-sem-border/50 bg-sem-canvas/95 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-sem-fg-muted backdrop-blur"
                        >
                            {{ $t("relay_chat.members_online") }} ({{ filteredOnlineMembers.length }})
                        </div>
                        <ul class="p-1.5">
                            <li
                                v-for="m in filteredOnlineMembers"
                                :key="m.hash"
                                class="group/member flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-sem-surface/60 dark:hover:bg-sem-surface/30"
                                :title="m.hash"
                                @click="insertMention(m.name)"
                                @contextmenu="onMemberContextMenu($event, m)"
                            >
                                <span
                                    class="relative flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold uppercase"
                                    :style="memberAvatarStyle(m.hash)"
                                >
                                    {{ memberInitial(m.name) }}
                                    <span
                                        class="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-sem-canvas bg-sem-success"
                                    ></span>
                                </span>
                                <span
                                    class="min-w-0 flex-1 truncate text-sm font-medium"
                                    :style="{ color: colorForHash(m.hash) }"
                                    >{{ m.name }}</span
                                >
                                <span class="flex items-center gap-1 shrink-0">
                                    <MaterialDesignIcon
                                        v-if="memberDmLoadingHash === m.hash"
                                        icon-name="loading"
                                        class="size-3.5 animate-spin text-sem-accent"
                                    />
                                    <button
                                        v-else
                                        type="button"
                                        class="flex items-center rounded p-0.5 text-sem-fg-muted opacity-0 transition-opacity hover:text-sem-accent focus-ring-sem group-hover/member:opacity-70 max-sm:opacity-60"
                                        :title="$t('relay_chat.dm_member')"
                                        @click.stop="openMemberDm(m)"
                                    >
                                        <MaterialDesignIcon icon-name="message-text-outline" class="size-3.5" />
                                    </button>
                                    <MaterialDesignIcon
                                        icon-name="at"
                                        class="size-3.5 text-sem-fg-muted opacity-0 transition-opacity group-hover/member:opacity-70"
                                    />
                                </span>
                            </li>
                        </ul>
                    </div>
                    <div v-if="filteredOfflineMembers.length > 0">
                        <div
                            class="sticky top-0 z-10 border-b border-sem-border/50 bg-sem-canvas/95 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-sem-fg-muted backdrop-blur"
                        >
                            {{ $t("relay_chat.members_offline") }} ({{ filteredOfflineMembers.length }})
                        </div>
                        <ul class="p-1.5">
                            <li
                                v-for="m in filteredOfflineMembers"
                                :key="m.hash"
                                class="group/member flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 opacity-60 transition-all hover:bg-sem-surface/60 hover:opacity-100 dark:hover:bg-sem-surface/30"
                                :title="m.hash"
                                @click="insertMention(m.name)"
                                @contextmenu="onMemberContextMenu($event, m)"
                            >
                                <span
                                    class="flex size-7 shrink-0 items-center justify-center rounded-full bg-sem-surface-muted text-[11px] font-bold uppercase text-sem-fg-muted"
                                >
                                    {{ memberInitial(m.name) }}
                                </span>
                                <span class="min-w-0 flex-1 truncate text-sm">{{ m.name }}</span>
                                <span class="flex items-center gap-1 shrink-0">
                                    <MaterialDesignIcon
                                        v-if="memberDmLoadingHash === m.hash"
                                        icon-name="loading"
                                        class="size-3.5 animate-spin text-sem-accent"
                                    />
                                    <button
                                        v-else
                                        type="button"
                                        class="flex items-center rounded p-0.5 text-sem-fg-muted opacity-0 transition-opacity hover:text-sem-accent focus-ring-sem group-hover/member:opacity-70 max-sm:opacity-60"
                                        :title="$t('relay_chat.dm_member')"
                                        @click.stop="openMemberDm(m)"
                                    >
                                        <MaterialDesignIcon icon-name="message-text-outline" class="size-3.5" />
                                    </button>
                                    <MaterialDesignIcon
                                        icon-name="at"
                                        class="size-3.5 text-sem-fg-muted opacity-0 transition-opacity group-hover/member:opacity-70"
                                    />
                                </span>
                            </li>
                        </ul>
                    </div>
                    <div
                        v-if="
                            membersSearch.trim() &&
                            filteredOnlineMembers.length === 0 &&
                            filteredOfflineMembers.length === 0
                        "
                        class="px-2 py-4 text-center text-xs text-sem-fg-muted"
                    >
                        {{ $t("relay_chat.members_search_no_results") }}
                    </div>
                    <div
                        v-else-if="onlineMembers.length === 0 && offlineMembers.length === 0"
                        class="px-2 py-4 text-center text-xs text-sem-fg-muted"
                    >
                        {{ $t("relay_chat.no_members") }}
                    </div>
                </div>
            </div>
            <div
                v-if="showMembers && selectedRoom"
                class="absolute inset-0 z-30 bg-black/40 md:hidden"
                @click="showMembers = false"
            ></div>

            <!-- search panel -->
            <div
                v-show="showSearch && selectedRoom"
                class="absolute inset-y-0 right-0 z-40 flex w-80 max-w-[min(20rem,100%)] min-h-0 flex-col border-l border-sem-border bg-sem-canvas shadow-xl md:static md:z-auto md:max-w-none md:w-80 md:shadow-none"
            >
                <div class="flex shrink-0 items-center justify-between gap-2 border-b border-sem-border px-3 py-2.5">
                    <div class="flex items-center gap-1.5 font-semibold">
                        <MaterialDesignIcon icon-name="magnify" class="size-4 text-sem-accent" />
                        {{ $t("relay_chat.search_messages") }}
                    </div>
                    <button
                        type="button"
                        class="rounded-lg p-1 text-sem-fg-muted hover:bg-sem-surface/60"
                        @click="showSearch = false"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-4" />
                    </button>
                </div>
                <div class="shrink-0 border-b border-sem-border p-2">
                    <SearchInput
                        v-model="messageSearch"
                        compact
                        :placeholder="$t('relay_chat.search_messages_placeholder')"
                    />
                </div>
                <div class="min-h-0 flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1">
                    <div
                        v-if="!messageSearch.trim()"
                        class="flex flex-col items-center gap-2 px-3 py-8 text-center text-xs text-sem-fg-muted"
                    >
                        <MaterialDesignIcon icon-name="magnify" class="size-8 opacity-40" />
                        <div class="font-medium text-sem-fg-secondary">
                            {{ $t("relay_chat.search_empty_hint") }}
                        </div>
                        <div class="leading-relaxed">{{ $t("relay_chat.search_syntax_hint") }}</div>
                    </div>
                    <div v-else-if="searchResults.length === 0" class="px-2 py-4 text-center text-xs text-sem-fg-muted">
                        {{ $t("relay_chat.search_no_results") }}
                    </div>
                    <button
                        v-for="msg in searchResults"
                        :key="'search-' + messageKey(msg)"
                        type="button"
                        class="w-full rounded-lg px-2 py-1.5 text-left text-xs hover:bg-sem-surface/60"
                        @click="scrollToMessage(msg)"
                    >
                        <span class="font-semibold" :style="nameStyle(msg)">{{ displayName(msg) }}</span>
                        <span class="ml-1 text-sem-fg-muted">{{ formatTime(msg.ts) }}</span>
                        <div class="truncate text-sem-fg-secondary">{{ msg.text }}</div>
                    </button>
                </div>
            </div>
            <div
                v-if="showSearch && selectedRoom"
                class="absolute inset-0 z-30 bg-black/40 md:hidden"
                @click="showSearch = false"
            ></div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SearchInput from "../SearchInput.vue";
import RelayMessageEntry from "./RelayMessageEntry.vue";
import RelayMessageListVirtual from "./RelayMessageListVirtual.vue";
import DropDownMenu from "../DropDownMenu.vue";
import DropDownMenuItem from "../DropDownMenuItem.vue";
import { ref } from "vue";

const composer = defineModel("composer", {
    default: "",
    validator: (value) => value == null || typeof value === "string",
});
const membersSearch = defineModel("membersSearch", {
    default: "",
    validator: (value) => value == null || typeof value === "string",
});
const messageSearch = defineModel("messageSearch", {
    default: "",
    validator: (value) => value == null || typeof value === "string",
});
const translateTargetModalValue = defineModel("translateTargetModalValue", {
    default: "",
    validator: (value) => value == null || typeof value === "string",
});
const showMembers = defineModel("showMembers", { type: Boolean, default: false });
const showSearch = defineModel("showSearch", { type: Boolean, default: false });
const replyTarget = defineModel("replyTarget", {
    default: null,
    validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
});

defineProps({
    selectedRoom: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    selectedHub: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    hubDisplayName: { type: Function, required: true },
    onBackFromRoom: { type: Function, required: true },
    onlineMembers: { type: Array, required: true },
    offlineMembers: { type: Array, required: true },
    btnIcon: { type: [String, Object], default: null },
    btnDanger: { type: [String, Object], default: null },
    btnPrimary: { type: [String, Object], default: null },
    smUp: { type: Boolean, default: false },
    popoutChannel: { type: Function, required: true },
    clearMessages: { type: Function, required: true },
    leaveRoom: { type: Function, required: true },
    openChatPrefs: { type: Function, required: true },
    onMessagesScroll: { type: Function, required: true },
    isLoadingPrevious: { type: Boolean, default: false },
    hasMorePrevious: { type: Boolean, default: false },
    loadPreviousMessages: { type: Function, required: true },
    messageTimeline: { type: Array, required: true },
    useVirtualMessageList: { type: Boolean, default: false },
    composerContentPad: { type: [String, Number], default: null },
    timelineEntryKey: { type: Function, required: true },
    relayChatPageSelf: { type: Object, required: true },
    getMessagesScrollElement: { type: Function, required: true },
    relayAtBottom: { type: Boolean, default: true },
    scrollFabBottom: { type: [String, Number], default: null },
    scrollToBottom: { type: Function, required: true },
    newMessagesBelow: { type: Number, default: 0 },
    composerChromeStyle: { type: [String, Object], default: null },
    translateTargetBarOpen: { type: Boolean, default: false },
    translateTargetModalContext: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    translateTargetSelectOptions: { type: Array, required: true },
    isTranslateTargetModalWorking: { type: Boolean, default: false },
    confirmRelayTranslate: { type: Function, required: true },
    closeRelayTranslateBar: { type: Function, required: true },
    sendMessage: { type: Function, required: true },
    onComposerKeydown: { type: Function, required: true },
    isTranslatingComposer: { type: Boolean, default: false },
    translationPacks: { type: Array, required: true },
    toggleRelayComposeTranslate: { type: Function, required: true },
    sending: { type: Boolean, default: false },
    filteredOnlineMembers: { type: Array, required: true },
    filteredOfflineMembers: { type: Array, required: true },
    memberDmLoadingHash: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    insertMention: { type: Function, required: true },
    onMemberContextMenu: { type: Function, required: true },
    openMemberDm: { type: Function, required: true },
    memberAvatarStyle: { type: Function, required: true },
    memberInitial: { type: Function, required: true },
    colorForHash: { type: Function, required: true },
    searchResults: { type: Array, required: true },
    messageKey: { type: Function, required: true },
    displayName: { type: Function, required: true },
    nameStyle: { type: Function, required: true },
    formatTime: { type: Function, required: true },
    scrollToMessage: { type: Function, required: true },
});

const messageList = ref(null);
const messageListVirtual = ref(null);
const composerOverlay = ref(null);
const composerInput = ref(null);

defineExpose({
    messageList,
    messageListVirtual,
    composerOverlay,
    composerInput,
});
</script>

<style scoped>
.scroll-fab-enter-active,
.scroll-fab-leave-active {
    transition:
        opacity 0.15s ease,
        transform 0.15s ease;
}
.scroll-fab-enter-from,
.scroll-fab-leave-to {
    opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
    .scroll-fab-enter-active,
    .scroll-fab-leave-active {
        transition: none;
    }
}
</style>
