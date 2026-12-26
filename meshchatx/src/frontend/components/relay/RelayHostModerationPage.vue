<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex min-h-0 flex-1 flex-col overflow-hidden bg-sem-canvas text-sem-fg">
        <div :class="RELAY_HOST_PAGE_HEADER">
            <button type="button" :class="RELAY_HOST_ICON_BTN" :title="$t('relay_chat.back')" @click="$emit('back')">
                <MaterialDesignIcon icon-name="arrow-left" class="size-5" />
            </button>
            <div class="min-w-0 flex-1">
                <h2 class="truncate text-lg font-semibold text-sem-fg">{{ pageTitle }}</h2>
                <p v-if="hub" class="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-sem-fg-muted">
                    <span class="inline-flex items-center gap-1.5">
                        <span
                            class="inline-block size-2 shrink-0 rounded-full"
                            :class="hub.running ? 'bg-sem-success' : 'bg-sem-fg-muted'"
                        ></span>
                        {{ hub.running ? $t("relay_chat.host_status_running") : $t("relay_chat.host_status_stopped") }}
                    </span>
                    <template v-if="hub.running && liveUptimeSeconds > 0">
                        <span class="text-sem-border-strong" aria-hidden="true">·</span>
                        <span>{{
                            $t("relay_chat.host_moderation_uptime", { time: formatUptime(liveUptimeSeconds) })
                        }}</span>
                    </template>
                    <template v-if="navbarMemberCount != null">
                        <span class="text-sem-border-strong" aria-hidden="true">·</span>
                        <span>{{ $t("relay_chat.host_moderation_members", { count: navbarMemberCount }) }}</span>
                    </template>
                </p>
            </div>
        </div>

        <div :class="RELAY_HOST_PAGE_TABS" role="tablist">
            <button
                type="button"
                role="tab"
                :aria-selected="tab === 'rooms'"
                :class="[RELAY_HOST_PAGE_TAB, tab === 'rooms' ? RELAY_HOST_PAGE_TAB_ACTIVE : RELAY_HOST_PAGE_TAB_IDLE]"
                @click="setTab('rooms')"
            >
                <MaterialDesignIcon icon-name="pound" class="size-4" />
                {{ $t("relay_chat.host_moderation_tab_rooms") }}
            </button>
            <button
                type="button"
                role="tab"
                :aria-selected="tab === 'members'"
                :class="[
                    RELAY_HOST_PAGE_TAB,
                    tab === 'members' ? RELAY_HOST_PAGE_TAB_ACTIVE : RELAY_HOST_PAGE_TAB_IDLE,
                ]"
                @click="setTab('members')"
            >
                <MaterialDesignIcon icon-name="account-group" class="size-4" />
                {{ $t("relay_chat.host_moderation_tab_members") }}
            </button>
            <button
                type="button"
                role="tab"
                :aria-selected="tab === 'status'"
                :class="[RELAY_HOST_PAGE_TAB, tab === 'status' ? RELAY_HOST_PAGE_TAB_ACTIVE : RELAY_HOST_PAGE_TAB_IDLE]"
                @click="setTab('status')"
            >
                <MaterialDesignIcon icon-name="chart-box-outline" class="size-4" />
                {{ $t("relay_chat.host_moderation_tab_status") }}
            </button>
        </div>

        <div v-if="!hub" class="flex flex-1 items-center justify-center p-6 text-sm text-sem-fg-muted">
            {{ $t("relay_chat.host_moderation_hub_missing") }}
        </div>

        <div v-else-if="tab === 'rooms'" :class="RELAY_HOST_PAGE_BODY">
            <div :class="[RELAY_HOST_PAGE_LIST, isNarrow && selectedRoom ? 'hidden' : 'flex flex-1 lg:flex-none']">
                <div class="shrink-0 space-y-3 border-b border-sem-border p-3 sm:p-4">
                    <SearchInput
                        v-model="roomsSearch"
                        compact
                        type="search"
                        :placeholder="$t('relay_chat.host_rooms_search')"
                    />
                    <button
                        v-if="!showAddRoomForm"
                        type="button"
                        class="flex w-full items-center gap-2 rounded-xl border-2 border-dashed border-sem-border px-3 py-3 text-left text-sm text-sem-fg-muted transition-colors hover:border-sem-accent hover:bg-sem-surface/40 hover:text-sem-accent"
                        @click="showAddRoomForm = true"
                    >
                        <MaterialDesignIcon icon-name="plus-circle-outline" class="size-5 shrink-0" />
                        <span class="font-medium">{{ $t("relay_chat.host_add_room") }}</span>
                    </button>
                    <form
                        v-else
                        class="space-y-2.5 rounded-xl border border-sem-border bg-sem-surface-raised/40 p-3"
                        @submit.prevent="createRoom"
                    >
                        <input
                            v-model="newRoom.name"
                            type="text"
                            :placeholder="$t('relay_chat.host_room_name')"
                            class="input-field w-full py-2.5! text-sm!"
                            autofocus
                        />
                        <input
                            v-model="newRoom.topic"
                            type="text"
                            :placeholder="$t('relay_chat.host_room_topic')"
                            class="input-field w-full py-2.5! text-sm!"
                        />
                        <input
                            v-model="newRoom.key"
                            type="password"
                            :placeholder="$t('relay_chat.host_room_key_placeholder')"
                            autocomplete="off"
                            class="input-field w-full py-2.5! text-sm!"
                        />
                        <div class="flex gap-2 pt-0.5">
                            <button
                                type="submit"
                                :class="[btnPrimary, 'flex-1 py-2.5! text-sm!']"
                                :disabled="creatingRoom"
                            >
                                <MaterialDesignIcon icon-name="plus" class="size-4" />
                                {{ $t("relay_chat.host_add_room") }}
                            </button>
                            <button
                                type="button"
                                :class="[btnSecondary, 'py-2.5! text-sm!']"
                                :disabled="creatingRoom"
                                @click="cancelAddRoom"
                            >
                                {{ $t("common.cancel") }}
                            </button>
                        </div>
                    </form>
                </div>
                <div class="min-h-0 flex-1 overflow-y-auto custom-scrollbar p-3 sm:p-4">
                    <div v-if="roomsLoading" class="py-12 text-center text-sm text-sem-fg-muted">
                        {{ $t("common.loading") }}
                    </div>
                    <div v-else-if="filteredRooms.length === 0" class="py-12 text-center text-sm text-sem-fg-muted">
                        {{
                            roomsSearch.trim()
                                ? $t("relay_chat.host_rooms_search_empty")
                                : $t("relay_chat.host_no_rooms")
                        }}
                    </div>
                    <ul v-else class="space-y-1.5">
                        <li
                            v-for="room in filteredRooms"
                            :key="room.name"
                            class="cursor-pointer px-3 py-2.5"
                            :class="[
                                RELAY_HOST_LIST_ITEM,
                                selectedRoom === room.name ? RELAY_HOST_LIST_ITEM_SELECTED : RELAY_HOST_LIST_ITEM_IDLE,
                            ]"
                            @click="selectedRoom = room.name"
                        >
                            <div class="flex items-start justify-between gap-2">
                                <div class="min-w-0">
                                    <div class="flex items-center gap-1.5 font-medium text-sem-fg">
                                        <span>#{{ room.name }}</span>
                                        <span
                                            v-if="room.has_key"
                                            class="inline-flex"
                                            :title="$t('relay_chat.host_room_keyed')"
                                        >
                                            <MaterialDesignIcon
                                                icon-name="lock"
                                                class="size-3.5 shrink-0 text-sem-fg-muted"
                                            />
                                        </span>
                                    </div>
                                    <div v-if="room.topic" class="truncate text-xs text-sem-fg-muted">
                                        {{ room.topic }}
                                    </div>
                                    <div class="mt-1 flex flex-wrap gap-x-3 text-xs text-sem-fg-muted">
                                        <span>{{ room.members }} {{ $t("relay_chat.host_clients") }}</span>
                                        <span>{{ room.message_count || 0 }} msgs</span>
                                    </div>
                                </div>
                                <button
                                    v-if="room.registered"
                                    type="button"
                                    class="shrink-0 rounded-lg p-1.5 text-sem-fg-muted hover:text-sem-danger"
                                    :title="$t('relay_chat.host_delete_room')"
                                    @click.stop="deleteRoom(room.name)"
                                >
                                    <MaterialDesignIcon icon-name="trash-can-outline" class="size-4" />
                                </button>
                            </div>
                        </li>
                    </ul>
                </div>
            </div>

            <div :class="[RELAY_HOST_PAGE_DETAIL, isNarrow && !selectedRoom ? 'hidden' : 'flex']">
                <div
                    v-if="isNarrow && selectedRoom"
                    class="flex shrink-0 items-center gap-2 border-b border-sem-border px-3 py-2 lg:hidden"
                >
                    <button type="button" :class="RELAY_HOST_ICON_BTN" @click="selectedRoom = null">
                        <MaterialDesignIcon icon-name="arrow-left" class="size-5" />
                    </button>
                    <span class="font-semibold text-sem-fg">#{{ selectedRoom }}</span>
                </div>
                <div
                    v-if="!selectedRoom"
                    class="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-sem-fg-muted"
                >
                    <MaterialDesignIcon icon-name="pound" class="size-10 opacity-40" />
                    {{ $t("relay_chat.host_rooms_select") }}
                </div>
                <template v-else>
                    <div :class="[RELAY_HOST_DETAIL_HEADER, 'hidden lg:block']">
                        <div class="font-semibold text-sem-fg">#{{ selectedRoom }}</div>
                        <div class="text-xs text-sem-fg-muted">{{ $t("relay_chat.host_room_activity") }}</div>
                    </div>
                    <div
                        v-if="selectedRoomObj"
                        class="flex flex-wrap items-center gap-2 border-b border-sem-border px-3 py-2 text-xs text-sem-fg-muted"
                    >
                        <MaterialDesignIcon
                            :icon-name="selectedRoomObj.has_key ? 'lock' : 'lock-open-variant'"
                            class="size-4 shrink-0"
                        />
                        <span class="flex-1">
                            {{
                                selectedRoomObj.has_key
                                    ? $t("relay_chat.host_room_keyed")
                                    : $t("relay_chat.host_room_unkeyed")
                            }}
                        </span>
                        <button type="button" class="font-medium text-sem-accent hover:underline" @click="setRoomKey">
                            {{
                                selectedRoomObj.has_key
                                    ? $t("relay_chat.host_change_room_key")
                                    : $t("relay_chat.host_set_room_key")
                            }}
                        </button>
                        <button
                            v-if="selectedRoomObj.has_key"
                            type="button"
                            class="font-medium text-sem-danger hover:underline"
                            @click="clearRoomKey"
                        >
                            {{ $t("relay_chat.host_clear_room_key") }}
                        </button>
                    </div>
                    <div class="min-h-0 flex-1 overflow-y-auto custom-scrollbar p-3 sm:p-4">
                        <ul v-if="roomMessages.length > 0" class="space-y-2">
                            <li v-for="(msg, idx) in roomMessages" :key="idx" :class="RELAY_HOST_MESSAGE">
                                <div class="flex flex-wrap items-center gap-x-2 text-xs text-sem-fg-muted">
                                    <span :style="{ color: colorForHash(msg.peer) }">{{
                                        msg.nick || formatHash(msg.peer)
                                    }}</span>
                                    <span>{{ formatTime(msg.ts) }}</span>
                                </div>
                                <div class="mt-1 whitespace-pre-wrap wrap-break-word">{{ msg.text }}</div>
                            </li>
                        </ul>
                        <div v-else class="py-8 text-center text-sm text-sem-fg-muted">
                            {{ $t("relay_chat.host_no_activity") }}
                        </div>
                    </div>
                </template>
            </div>
        </div>

        <div v-else-if="tab === 'members'" :class="RELAY_HOST_PAGE_BODY">
            <div :class="[RELAY_HOST_PAGE_LIST, isNarrow && selectedMember ? 'hidden' : 'flex flex-1 lg:flex-none']">
                <div class="shrink-0 border-b border-sem-border p-3 sm:p-4">
                    <SearchInput
                        v-model="membersSearch"
                        compact
                        type="search"
                        :placeholder="$t('relay_chat.host_members_search')"
                    />
                </div>
                <div class="min-h-0 flex-1 overflow-y-auto custom-scrollbar p-3 sm:p-4">
                    <div v-if="membersLoading" class="py-12 text-center text-sm text-sem-fg-muted">
                        {{ $t("common.loading") }}
                    </div>
                    <div v-else-if="filteredMembers.length === 0" class="py-12 text-center text-sm text-sem-fg-muted">
                        {{ $t("relay_chat.no_members") }}
                    </div>
                    <ul v-else class="space-y-1.5">
                        <li
                            v-for="member in filteredMembers"
                            :key="member.hash"
                            class="cursor-pointer px-3 py-2.5"
                            :class="[
                                RELAY_HOST_LIST_ITEM,
                                selectedMember?.hash === member.hash
                                    ? RELAY_HOST_LIST_ITEM_SELECTED
                                    : RELAY_HOST_LIST_ITEM_IDLE,
                            ]"
                            @click="selectMember(member)"
                        >
                            <div class="flex items-start gap-2">
                                <span class="mt-1.5 size-2 shrink-0 rounded-full bg-sem-success"></span>
                                <div class="min-w-0 flex-1">
                                    <div class="truncate font-medium" :style="{ color: colorForHash(member.hash) }">
                                        {{ member.name }}
                                    </div>
                                    <div class="truncate font-mono text-xs text-sem-fg-muted">
                                        {{ formatHash(member.hash) }}
                                    </div>
                                    <div
                                        v-if="!roomFilter && member.rooms?.length"
                                        class="mt-1 truncate text-xs text-sem-fg-muted"
                                    >
                                        {{ member.rooms.map((r) => "#" + r).join(", ") }}
                                    </div>
                                </div>
                                <div class="flex shrink-0 items-center gap-0.5">
                                    <button
                                        type="button"
                                        class="rounded-lg p-1.5 text-sem-fg-muted hover:bg-sem-warning/15 hover:text-sem-warning"
                                        :title="$t('relay_chat.ctx_kick_user')"
                                        @click.stop="moderate(member, 'kick')"
                                    >
                                        <MaterialDesignIcon icon-name="account-remove" class="size-4" />
                                    </button>
                                    <button
                                        type="button"
                                        class="rounded-lg p-1.5 text-sem-fg-muted hover:bg-sem-danger/15 hover:text-sem-danger"
                                        :title="$t('relay_chat.host_ban_hub')"
                                        @click.stop="moderate(member, roomFilter ? 'room_ban' : 'ban')"
                                    >
                                        <MaterialDesignIcon icon-name="block-helper" class="size-4" />
                                    </button>
                                </div>
                            </div>
                        </li>
                    </ul>
                </div>
            </div>

            <div :class="[RELAY_HOST_PAGE_DETAIL, isNarrow && !selectedMember ? 'hidden' : 'flex']">
                <div
                    v-if="isNarrow && selectedMember"
                    class="flex shrink-0 items-center gap-2 border-b border-sem-border px-3 py-2 lg:hidden"
                >
                    <button type="button" :class="RELAY_HOST_ICON_BTN" @click="selectedMember = null">
                        <MaterialDesignIcon icon-name="arrow-left" class="size-5" />
                    </button>
                    <span class="truncate font-semibold" :style="{ color: colorForHash(selectedMember.hash) }">
                        {{ selectedMember.name }}
                    </span>
                </div>
                <div
                    v-if="!selectedMember"
                    class="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-sem-fg-muted"
                >
                    <MaterialDesignIcon icon-name="account-search" class="size-10 opacity-40" />
                    {{ $t("relay_chat.host_members_select") }}
                </div>
                <template v-else>
                    <div :class="[RELAY_HOST_DETAIL_HEADER, 'hidden lg:block']">
                        <div class="font-semibold" :style="{ color: colorForHash(selectedMember.hash) }">
                            {{ selectedMember.name }}
                        </div>
                        <button
                            type="button"
                            class="mt-0.5 font-mono text-xs text-sem-fg-muted hover:text-sem-accent"
                            @click="copyHash(selectedMember.hash)"
                        >
                            {{ formatHash(selectedMember.hash) }}
                        </button>
                    </div>
                    <div class="min-h-0 flex-1 overflow-y-auto custom-scrollbar p-3 sm:p-4">
                        <div v-if="messagesLoading" class="py-8 text-center text-sm text-sem-fg-muted">
                            {{ $t("common.loading") }}
                        </div>
                        <div v-else-if="memberMessages.length === 0" class="py-8 text-center text-sm text-sem-fg-muted">
                            {{ $t("relay_chat.host_no_messages") }}
                        </div>
                        <ul v-else class="space-y-2">
                            <li v-for="(msg, idx) in memberMessages" :key="idx" :class="RELAY_HOST_MESSAGE">
                                <div class="flex flex-wrap items-center gap-x-2 text-xs text-sem-fg-muted">
                                    <span>#{{ msg.room }}</span>
                                    <span>{{ formatTime(msg.ts) }}</span>
                                    <span v-if="msg.kind === 'action'" class="italic">action</span>
                                </div>
                                <div class="mt-1 whitespace-pre-wrap wrap-break-word">{{ msg.text }}</div>
                            </li>
                        </ul>
                    </div>
                </template>
            </div>
        </div>

        <div v-else :class="RELAY_HOST_PAGE_BODY">
            <div class="min-h-0 flex-1 overflow-y-auto custom-scrollbar p-3 sm:p-4 space-y-4">
                <div v-if="statsLoading" class="py-12 text-center text-sm text-sem-fg-muted">
                    {{ $t("common.loading") }}
                </div>
                <template v-else>
                    <div>
                        <h3 class="mb-2 text-xs font-semibold uppercase tracking-wider text-sem-fg-muted">
                            {{ $t("relay_chat.host_stats_title") }}
                        </h3>
                        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                            <div
                                v-for="stat in statCards"
                                :key="stat.key"
                                class="rounded-xl border border-sem-border bg-sem-surface px-3 py-2.5"
                            >
                                <div class="text-[10px] font-semibold uppercase tracking-wider text-sem-fg-muted">
                                    {{ stat.label }}
                                </div>
                                <div
                                    class="mt-0.5 text-lg font-semibold tabular-nums"
                                    :class="stat.warn ? 'text-sem-warning' : ''"
                                >
                                    {{ stat.value }}
                                </div>
                            </div>
                        </div>
                    </div>
                    <div>
                        <h3 class="mb-2 text-xs font-semibold uppercase tracking-wider text-sem-fg-muted">
                            {{ $t("relay_chat.host_events_title") }}
                        </h3>
                        <div
                            v-if="hubEvents.length === 0"
                            class="rounded-xl border border-dashed border-sem-border px-3 py-6 text-center text-sm text-sem-fg-muted"
                        >
                            {{ $t("relay_chat.host_events_empty") }}
                        </div>
                        <ul v-else class="space-y-1">
                            <li
                                v-for="(ev, idx) in hubEvents"
                                :key="idx"
                                class="flex flex-wrap items-baseline gap-x-2 rounded-lg bg-sem-surface px-3 py-1.5 text-xs"
                                :class="isWarnEvent(ev) ? 'text-sem-warning' : 'text-sem-fg'"
                            >
                                <span class="font-medium">{{ eventLabel(ev) }}</span>
                                <span v-if="ev.peer" class="font-mono text-sem-fg-muted">{{
                                    formatHash(ev.peer)
                                }}</span>
                                <span v-if="ev.room" class="text-sem-fg-muted">#{{ ev.room }}</span>
                                <span v-if="ev.detail" class="truncate text-sem-fg-muted">{{ ev.detail }}</span>
                                <span class="ml-auto shrink-0 text-[10px] text-sem-fg-muted">{{
                                    formatTimeAgo(ev.ts)
                                }}</span>
                            </li>
                        </ul>
                    </div>
                </template>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SearchInput from "../SearchInput.vue";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import * as rrcApi from "../../js/api/rrc.js";
import {
    RELAY_HOST_DETAIL_HEADER,
    RELAY_HOST_ICON_BTN,
    RELAY_HOST_LIST_ITEM,
    RELAY_HOST_LIST_ITEM_IDLE,
    RELAY_HOST_LIST_ITEM_SELECTED,
    RELAY_HOST_MESSAGE,
    RELAY_HOST_PAGE_BODY,
    RELAY_HOST_PAGE_DETAIL,
    RELAY_HOST_PAGE_HEADER,
    RELAY_HOST_PAGE_LIST,
    RELAY_HOST_PAGE_TAB,
    RELAY_HOST_PAGE_TAB_ACTIVE,
    RELAY_HOST_PAGE_TAB_IDLE,
    RELAY_HOST_PAGE_TABS,
} from "../../js/relayHostModerationClasses.js";

defineOptions({ name: "RelayHostModerationPage" });

const props = defineProps({
    hub: { type: Object, default: null },
    initialTab: { type: String, default: "rooms" },
    roomFilter: { type: String, default: null },
});

const emit = defineEmits(["back", "refresh"]);

const { t, te } = useI18n({ useScope: "global" });

const btnPrimary =
    "inline-flex items-center justify-center gap-1.5 rounded-lg bg-sem-action-primary px-3 py-2 text-sm font-semibold text-sem-action-primary-text transition hover:bg-sem-action-primary-hover disabled:opacity-50";
const btnSecondary =
    "inline-flex items-center justify-center gap-1.5 rounded-lg border border-sem-border bg-sem-surface-raised px-3 py-2 text-sm font-medium text-sem-fg transition hover:bg-sem-surface-muted disabled:opacity-50";
const NAME_COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#8b5cf6", "#ec4899"];

const tab = ref("rooms");
const isNarrow = ref(false);
let mq = null;
const roomsLoading = ref(false);
const membersLoading = ref(false);
const statsLoading = ref(false);
const hubStats = ref(null);
const hubEvents = ref([]);
const creatingRoom = ref(false);
const messagesLoading = ref(false);
const showAddRoomForm = ref(false);
const rooms = ref([]);
const recent = ref([]);
const members = ref([]);
const roomsSearch = ref("");
const membersSearch = ref("");
const selectedRoom = ref(null);
const selectedMember = ref(null);
const memberMessages = ref([]);
let memberMessagesGen = 0;
const newRoom = reactive({ name: "", topic: "", key: "" });
const localIdentityHash = ref("");
const uptimeTick = ref(0);
const uptimeAnchorMs = ref(0);
let uptimeTimer = null;

const statCards = computed(() => {
    const s = hubStats.value || {};
    const drops =
        (s.rate_limited_drops || 0) + (s.control_drops || 0) + (s.session_cap_drops || 0) + (s.peer_cap_drops || 0);
    const moderation = (s.kicks || 0) + (s.bans || 0) + (s.banned_disconnects || 0);
    return [
        { key: "sessions", label: t("relay_chat.host_stats_sessions"), value: s.sessions ?? 0 },
        { key: "links", label: t("relay_chat.host_stats_links"), value: s.links_total ?? 0 },
        {
            key: "messages",
            label: t("relay_chat.host_stats_messages"),
            value: s.messages_relayed ?? 0,
        },
        {
            key: "drops",
            label: t("relay_chat.host_stats_drops"),
            value: drops,
            warn: drops > 0,
        },
        {
            key: "moderation",
            label: t("relay_chat.host_stats_moderation"),
            value: moderation,
            warn: moderation > 0,
        },
        {
            key: "uptime",
            label: t("relay_chat.host_stats_uptime"),
            value: formatUptime(s.uptime_s ?? 0),
        },
    ];
});

const liveUptimeSeconds = computed(() => {
    void uptimeTick.value;
    if (!props.hub?.running) {
        return 0;
    }
    const base = Number(props.hub.uptime_seconds) || 0;
    if (!uptimeAnchorMs.value) {
        return base;
    }
    return base + Math.floor((Date.now() - uptimeAnchorMs.value) / 1000);
});

const navbarMemberCount = computed(() => {
    if (props.roomFilter) {
        if (membersLoading.value) {
            return null;
        }
        return members.value.length;
    }
    if (props.hub?.clients != null) {
        return props.hub.clients;
    }
    if (!membersLoading.value) {
        return members.value.length;
    }
    return null;
});

const filteredRooms = computed(() => {
    const q = roomsSearch.value.trim().toLowerCase();
    if (!q) {
        return rooms.value;
    }
    return rooms.value.filter((room) => {
        const name = (room.name || "").toLowerCase();
        const topic = (room.topic || "").toLowerCase();
        return name.includes(q) || topic.includes(q);
    });
});

const selectedRoomObj = computed(() => {
    if (!selectedRoom.value) {
        return null;
    }
    return rooms.value.find((room) => room.name === selectedRoom.value) || null;
});

const pageTitle = computed(() => {
    if (!props.hub?.name) {
        return t("relay_chat.host_moderation_title");
    }
    if (props.roomFilter) {
        return t("relay_chat.host_moderation_title_room", {
            hub: props.hub.name,
            room: props.roomFilter,
        });
    }
    return t("relay_chat.host_moderation_title_hub", { hub: props.hub.name });
});

const roomMessages = computed(() => {
    if (!selectedRoom.value) {
        return [];
    }
    return recent.value.filter((m) => m.room === selectedRoom.value);
});

const filteredMembers = computed(() => {
    const q = membersSearch.value.trim().toLowerCase();
    if (!q) {
        return members.value;
    }
    return members.value.filter((m) => {
        const name = (m.name || "").toLowerCase();
        const hash = (m.hash || "").toLowerCase();
        const roomList = (m.rooms || []).join(" ").toLowerCase();
        return name.includes(q) || hash.includes(q) || roomList.includes(q);
    });
});

function onMq() {
    if (mq) {
        isNarrow.value = mq.matches;
    }
}

function setTab(next) {
    tab.value = next;
    if (next === "rooms") {
        selectedMember.value = null;
    } else {
        selectedRoom.value = null;
    }
}

function onIdentitySwitched() {
    members.value = [];
    hubStats.value = null;
    reload();
}

function reload() {
    selectedRoom.value = null;
    selectedMember.value = null;
    memberMessages.value = [];
    memberMessagesGen += 1;
    newRoom.name = "";
    newRoom.topic = "";
    newRoom.key = "";
    showAddRoomForm.value = false;
    roomsSearch.value = "";
    if (props.hub?.running) {
        fetchMembers();
    } else {
        members.value = [];
    }
    if (tab.value === "rooms") {
        fetchActivity();
    } else if (tab.value === "status") {
        fetchStats();
    }
}

function cancelAddRoom() {
    showAddRoomForm.value = false;
    newRoom.name = "";
    newRoom.topic = "";
    newRoom.key = "";
}

async function fetchActivity() {
    if (!props.hub?.id) {
        return;
    }
    roomsLoading.value = true;
    try {
        const response = await window.api.get(apiPath(`/rrc/servers/${props.hub.id}/activity`));
        rooms.value = response.data?.rooms || [];
        recent.value = response.data?.recent || [];
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    } finally {
        roomsLoading.value = false;
    }
}

async function fetchMembers() {
    if (!props.hub?.id) {
        return;
    }
    membersLoading.value = true;
    try {
        const params = props.roomFilter ? { params: { room: props.roomFilter } } : {};
        const response = await rrcApi.getServersMembers(props.hub.id, params);
        members.value = response.data?.members || [];
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    } finally {
        membersLoading.value = false;
    }
}

async function fetchStats() {
    if (!props.hub?.id) {
        return;
    }
    statsLoading.value = true;
    try {
        const response = await window.api.get(apiPath(`/rrc/servers/${props.hub.id}/stats`));
        hubStats.value = response.data?.stats || null;
        hubEvents.value = response.data?.events || [];
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    } finally {
        statsLoading.value = false;
    }
}

async function createRoom() {
    const name = (newRoom.name || "").trim();
    if (!name || !props.hub?.id) {
        ToastUtils.warning(t("relay_chat.room_required"));
        return;
    }
    creatingRoom.value = true;
    try {
        await window.api.post(apiPath(`/rrc/servers/${props.hub.id}/rooms`), {
            name,
            topic: (newRoom.topic || "").trim() || undefined,
            key: (newRoom.key || "").trim() || undefined,
        });
        newRoom.name = "";
        newRoom.topic = "";
        newRoom.key = "";
        showAddRoomForm.value = false;
        ToastUtils.success(t("relay_chat.host_room_created"));
        emit("refresh");
        await fetchActivity();
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    } finally {
        creatingRoom.value = false;
    }
}

async function setRoomKey() {
    if (!props.hub?.id || !selectedRoom.value) {
        return;
    }
    const room = selectedRoom.value;
    const entered = await DialogUtils.prompt(t("relay_chat.host_room_key_prompt", { room }), "", {
        inputType: "password",
    });
    if (entered == null) {
        return;
    }
    const key = String(entered).trim();
    if (!key) {
        ToastUtils.warning(t("relay_chat.host_room_key_required"));
        return;
    }
    try {
        await window.api.put(apiPath(`/rrc/servers/${props.hub.id}/rooms/${encodeURIComponent(room)}/key`), {
            key,
        });
        ToastUtils.success(t("relay_chat.host_room_key_saved"));
        emit("refresh");
        await fetchActivity();
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}

async function clearRoomKey() {
    if (!props.hub?.id || !selectedRoom.value) {
        return;
    }
    const room = selectedRoom.value;
    const confirmed = await DialogUtils.confirm(t("relay_chat.host_clear_room_key_confirm"));
    if (!confirmed) {
        return;
    }
    try {
        await window.api.put(apiPath(`/rrc/servers/${props.hub.id}/rooms/${encodeURIComponent(room)}/key`), {
            key: null,
        });
        ToastUtils.success(t("relay_chat.host_room_key_cleared"));
        emit("refresh");
        await fetchActivity();
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}

async function deleteRoom(room) {
    const confirmed = await DialogUtils.confirm(t("relay_chat.host_delete_room_confirm"));
    if (!confirmed || !props.hub?.id) {
        return;
    }
    try {
        await window.api.delete(apiPath(`/rrc/servers/${props.hub.id}/rooms/${encodeURIComponent(room)}`));
        ToastUtils.success(t("relay_chat.host_room_deleted"));
        if (selectedRoom.value === room) {
            selectedRoom.value = null;
        }
        emit("refresh");
        await fetchActivity();
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}

function selectMember(member) {
    selectedMember.value = member;
    loadMemberMessages();
}

async function loadMemberMessages() {
    const member = selectedMember.value;
    if (!member || !props.hub?.id) {
        return;
    }
    const gen = ++memberMessagesGen;
    messagesLoading.value = true;
    try {
        const params = { peer: member.hash, limit: 200 };
        if (props.roomFilter) {
            params.room = props.roomFilter;
        }
        const response = await rrcApi.getServersMessages(props.hub.id, {
            params,
        });
        if (gen !== memberMessagesGen || selectedMember.value?.hash !== member.hash) {
            return;
        }
        memberMessages.value = response.data?.messages || [];
    } catch {
        if (gen === memberMessagesGen) {
            memberMessages.value = [];
        }
    } finally {
        if (gen === memberMessagesGen) {
            messagesLoading.value = false;
        }
    }
}

async function ensureLocalIdentity() {
    if (localIdentityHash.value) {
        return;
    }
    try {
        const response = await window.api.get(apiPath("/config"));
        const hash = response.data?.identity_hash;
        if (typeof hash === "string" && hash.trim()) {
            localIdentityHash.value = hash.trim().toLowerCase();
        }
    } catch {
        // config may be unavailable in tests
    }
}

async function resolveModerationRoom(member, action) {
    if (props.roomFilter) {
        return props.roomFilter;
    }
    const needsRoom = action === "kick" || action === "room_ban";
    if (!needsRoom) {
        return null;
    }
    const roomList = (member.rooms || []).filter((r) => typeof r === "string" && r.trim());
    if (roomList.length === 0) {
        ToastUtils.warning(t("relay_chat.host_kick_no_room"));
        return null;
    }
    if (roomList.length === 1) {
        return roomList[0];
    }
    const entered = await DialogUtils.prompt(
        t("relay_chat.host_kick_pick_room", {
            name: member.name,
            rooms: roomList.map((r) => "#" + r).join(", "),
        })
    );
    if (!entered) {
        return null;
    }
    const norm = entered.trim().replace(/^#/, "");
    const match = roomList.find((r) => r.toLowerCase() === norm.toLowerCase());
    if (!match) {
        ToastUtils.warning(t("relay_chat.host_kick_room_invalid"));
        return null;
    }
    return match;
}

async function moderate(member, action) {
    if (!props.hub?.id || !member?.hash) {
        return;
    }
    await ensureLocalIdentity();
    if (localIdentityHash.value && member.hash.toLowerCase() === localIdentityHash.value) {
        ToastUtils.warning(t("relay_chat.host_cannot_moderate_self"));
        return;
    }
    const room = await resolveModerationRoom(member, action);
    if ((action === "kick" || action === "room_ban") && !room) {
        return;
    }
    const labels = {
        kick: t("relay_chat.host_kick_confirm", { name: member.name, room }),
        ban: t("relay_chat.host_ban_confirm", { name: member.name }),
        room_ban: t("relay_chat.host_room_ban_confirm", {
            name: member.name,
            room,
        }),
    };
    const confirmed = await DialogUtils.confirm(labels[action] || "");
    if (!confirmed) {
        return;
    }
    try {
        await window.api.post(apiPath(`/rrc/servers/${props.hub.id}/moderate`), {
            action,
            peer: member.hash,
            room: room || undefined,
        });
        ToastUtils.success(t("common.success"));
        emit("refresh");
        await fetchMembers();
        if (selectedMember.value?.hash === member.hash) {
            selectedMember.value = null;
            memberMessages.value = [];
        }
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}

function colorForHash(hash) {
    if (!hash) {
        return undefined;
    }
    let n = 0;
    for (let i = 0; i < hash.length; i++) {
        n = (n + hash.charCodeAt(i)) % NAME_COLORS.length;
    }
    return NAME_COLORS[n];
}

function formatHash(hash) {
    if (!hash || hash.length < 16) {
        return hash || "";
    }
    return hash.slice(0, 8) + "..." + hash.slice(-8);
}

function formatTime(ts) {
    if (!ts) {
        return "";
    }
    return new Date(ts).toLocaleString();
}

function formatTimeAgo(ts) {
    if (!ts) {
        return "";
    }
    const diffMs = Date.now() - ts * 1000;
    const s = Math.max(0, Math.floor(diffMs / 1000));
    if (s < 60) {
        return `${s}s`;
    }
    if (s < 3600) {
        return `${Math.floor(s / 60)}m`;
    }
    if (s < 86400) {
        return `${Math.floor(s / 3600)}h`;
    }
    return `${Math.floor(s / 86400)}d`;
}

function eventLabel(ev) {
    const key = `relay_chat.host_ev_${ev?.type}`;
    const translated = te(key) ? t(key) : null;
    return translated || ev?.type || "";
}

function isWarnEvent(ev) {
    return [
        "rate_limited",
        "banned_disconnect",
        "session_cap_drop",
        "peer_cap_drop",
        "kick",
        "ban",
        "room_ban",
    ].includes(ev?.type);
}

function formatUptime(seconds) {
    if (seconds == null || seconds < 0) {
        return "-";
    }
    let s = Math.floor(seconds);
    if (s < 60) {
        return `${s}s`;
    }
    if (s < 3600) {
        return `${Math.floor(s / 60)}m`;
    }
    if (s < 86400) {
        return `${Math.floor(s / 3600)}h`;
    }
    if (s < 30 * 86400) {
        return `${Math.floor(s / 86400)}d`;
    }
    const yearSec = 365 * 86400;
    const monthSec = 30 * 86400;
    const years = Math.floor(s / yearSec);
    s -= years * yearSec;
    const months = Math.floor(s / monthSec);
    s -= months * monthSec;
    const days = Math.floor(s / 86400);
    const parts = [];
    if (years) {
        parts.push(`${years}y`);
    }
    if (months) {
        parts.push(`${months}mo`);
    }
    if (days) {
        parts.push(`${days}d`);
    }
    return parts.length ? parts.join(" ") : "0d";
}

function copyHash(hash) {
    if (!hash) {
        return;
    }
    try {
        navigator.clipboard.writeText(hash);
        ToastUtils.success(t("relay_chat.hash_copied"));
    } catch {
        ToastUtils.error(t("common.failed_to_copy"));
    }
}

watch(
    () => props.hub,
    (val, old) => {
        uptimeAnchorMs.value = Date.now();
        if (val && old && val.id === old.id && Boolean(val.running) === Boolean(old.running)) {
            return;
        }
        reload();
    },
    { immediate: true }
);

watch(
    () => props.initialTab,
    (val) => {
        tab.value = val === "members" ? "members" : "rooms";
    },
    { immediate: true }
);

watch(tab, (val) => {
    if (val === "rooms") {
        fetchActivity();
    } else if (val === "status") {
        fetchStats();
    } else {
        fetchMembers();
    }
});

onMounted(() => {
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    mq = window.matchMedia("(max-width: 1023px)");
    isNarrow.value = mq.matches;
    mq.addEventListener("change", onMq);
    tab.value = props.initialTab === "members" ? "members" : "rooms";
    ensureLocalIdentity();
    uptimeAnchorMs.value = Date.now();
    uptimeTimer = window.setInterval(() => {
        if (props.hub?.running) {
            uptimeTick.value += 1;
        }
    }, 1000);
    if (props.hub?.id) {
        reload();
    }
});

onBeforeUnmount(() => {
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    if (mq) {
        mq.removeEventListener("change", onMq);
    }
    if (uptimeTimer) {
        clearInterval(uptimeTimer);
    }
});

defineExpose({
    tab,
    hubStats,
    statCards,
    setTab,
    fetchMembers,
    moderate,
    ensureLocalIdentity,
    eventLabel,
    isWarnEvent,
    formatTimeAgo,
});
</script>
