<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- hubs + rooms sidebar -->
    <div
        v-if="!isPopoutMode"
        class="flex-col shrink-0 border-r border-sem-border bg-sem-canvas relative transition-[width] duration-300 ease-in-out overflow-hidden"
        :class="[
            selectedRoom ? 'hidden md:flex' : 'flex',
            effectiveSidebarCollapsed ? 'w-16 min-w-16 max-w-16' : 'w-full md:w-72',
        ]"
        :style="
            smUp && !effectiveSidebarCollapsed && relaySidebarWidthPx
                ? {
                      width: relaySidebarWidthPx + 'px',
                      minWidth: relaySidebarWidthPx + 'px',
                      maxWidth: relaySidebarWidthPx + 'px',
                  }
                : {}
        "
    >
        <!-- resize handle -->
        <div
            v-if="!effectiveSidebarCollapsed && selectedRoom && smUp"
            class="absolute right-0 top-0 bottom-0 w-1 cursor-ew-resize hover:bg-sem-accent/40 transition-colors z-10"
            :class="{ 'bg-sem-accent/60': relaySidebarDragging }"
            @mousedown="onSidebarResizeStart"
            @touchstart="onSidebarResizeStart"
        ></div>
        <div
            class="flex h-10 shrink-0 items-center border-b border-sem-border px-2"
            :class="effectiveSidebarCollapsed ? 'justify-center' : 'justify-between gap-2'"
        >
            <div v-if="!effectiveSidebarCollapsed" class="flex items-center gap-2 min-w-0">
                <MaterialDesignIcon icon-name="forum" class="size-5 shrink-0 text-sem-accent" />
                <span class="min-w-0 font-semibold truncate">{{ $t("relay_chat.title") }}</span>
            </div>
            <button
                type="button"
                class="rounded-lg p-1.5 text-sem-fg-muted hover:bg-sem-surface/60 dark:hover:bg-sem-surface/30 transition-colors"
                :title="effectiveSidebarCollapsed ? $t('relay_chat.expand_sidebar') : $t('relay_chat.collapse_sidebar')"
                @click="relaySidebarCollapsed = !relaySidebarCollapsed"
            >
                <MaterialDesignIcon
                    :icon-name="effectiveSidebarCollapsed ? 'chevron-right' : 'chevron-left'"
                    class="size-5"
                />
            </button>
        </div>

        <div v-if="effectiveSidebarCollapsed" class="flex flex-1 flex-col items-center gap-1 py-2 px-1">
            <button
                type="button"
                class="rounded-xl p-2 text-sem-fg-muted transition-colors hover:bg-sem-surface/60 hover:text-sem-accent"
                :title="$t('relay_chat.add_hub')"
                @click="openAddHub"
            >
                <MaterialDesignIcon icon-name="plus" class="size-5" />
            </button>
            <button
                v-for="hub in hubs"
                :key="hub.hub_hash"
                type="button"
                class="relative rounded-xl p-2 transition-colors hover:bg-sem-surface/60"
                :class="{ 'ring-2 ring-sem-accent': hub.hub_hash === selectedHubHash }"
                :title="hubDisplayName(hub)"
                @click="onCollapsedHubClick(hub)"
            >
                <MaterialDesignIcon :icon-name="hubIconName(hub)" class="size-6" :class="statusIconColor(hub.status)" />
                <span
                    v-if="showUnreadBadges && hubTotalUnread(hub) > 0"
                    class="absolute -top-0.5 -right-0.5 min-w-[14px] rounded-full bg-sem-action-danger px-0.5 text-[9px] font-bold leading-tight text-sem-action-danger-text"
                >
                    {{ formatUnreadBadge(hubTotalUnread(hub)) }}
                </span>
            </button>
        </div>

        <div
            v-else
            class="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-2"
            @contextmenu="openSidebarContextMenu($event, {})"
        >
            <button
                type="button"
                class="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-sem-border/70 px-3 py-2.5 text-left text-sm text-sem-fg-muted transition-colors hover:border-sem-accent/50 hover:bg-sem-surface/40 hover:text-sem-accent"
                @click="openAddHub"
            >
                <MaterialDesignIcon icon-name="plus" class="size-4 shrink-0" />
                <span class="font-medium">{{ $t("relay_chat.add_hub_card") }}</span>
            </button>

            <div
                v-for="(hub, hubIndex) in hubs"
                :key="hub.hub_hash"
                class="relay-hub-card rounded-xl border border-sem-border/60 bg-sem-surface/40 overflow-hidden transition-shadow"
                :class="{
                    'opacity-60': dragHubIndex === hubIndex,
                    'ring-1 ring-sem-accent/40 border-sem-accent/40': hub.hub_hash === selectedHubHash,
                }"
                draggable="true"
                @dragstart="onHubDragStart(hubIndex, $event)"
                @dragover.prevent="onHubDragOver(hubIndex)"
                @drop.prevent="onHubDrop(hubIndex)"
                @dragend="dragHubIndex = null"
                @contextmenu="openSidebarContextMenu($event, { hub })"
            >
                <button
                    type="button"
                    class="flex w-full items-center gap-2 px-3 py-2.5 text-left transition-colors hover:bg-sem-surface/60 dark:hover:bg-sem-surface/30"
                    :class="{
                        'bg-sem-surface/70 dark:bg-sem-surface/25': hub.hub_hash === selectedHubHash,
                    }"
                    @click="toggleHub(hub.hub_hash)"
                >
                    <MaterialDesignIcon
                        :icon-name="isExpanded(hub.hub_hash) ? 'chevron-down' : 'chevron-right'"
                        class="size-4 shrink-0 text-sem-fg-muted"
                    />
                    <MaterialDesignIcon
                        :icon-name="hubIconName(hub)"
                        class="size-5 shrink-0"
                        :class="statusIconColor(hub.status)"
                    />
                    <div class="min-w-0 flex-1">
                        <div class="truncate font-medium leading-tight">{{ hubDisplayName(hub) }}</div>
                        <div
                            class="flex items-center gap-1 text-xs whitespace-nowrap overflow-hidden"
                            :class="statusTextColor(hub.status)"
                        >
                            <span class="truncate">{{ statusLabel(hub.status) }}</span>
                            <template
                                v-if="hasCapability('rrc_member_count') && hub.connected && hub.member_count != null"
                            >
                                <span class="text-sem-fg-muted shrink-0">·</span>
                                <MaterialDesignIcon
                                    icon-name="account-group"
                                    class="size-3 shrink-0 text-sem-fg-muted"
                                    :title="$t('relay_chat.members_tooltip', { count: hub.member_count })"
                                />
                                <span
                                    class="text-sem-fg-muted shrink-0"
                                    :title="$t('relay_chat.members_tooltip', { count: hub.member_count })"
                                    >{{ Math.min(hub.member_count, 999) }}{{ hub.member_count > 999 ? "+" : "" }}</span
                                >
                            </template>
                            <template v-if="hasCapability('rrc_hop_count') && hub.connected && hub.hop_count != null">
                                <span class="text-sem-fg-muted shrink-0">·</span>
                                <MaterialDesignIcon
                                    icon-name="share-variant"
                                    class="size-3 shrink-0 text-sem-fg-muted"
                                    :title="$t('relay_chat.hops_tooltip', { count: hub.hop_count })"
                                />
                                <span
                                    class="text-sem-fg-muted shrink-0"
                                    :title="$t('relay_chat.hops_tooltip', { count: hub.hop_count })"
                                >
                                    {{ hub.hop_count }}</span
                                >
                            </template>
                            <template v-if="hub.connected && hub.rtt_ms != null">
                                <span class="text-sem-fg-muted shrink-0" :title="$t('relay_chat.rtt_tooltip')">
                                    · {{ Math.min(hub.rtt_ms, 999) }}{{ hub.rtt_ms > 999 ? "+" : "" }} ms</span
                                >
                            </template>
                        </div>
                    </div>
                    <span
                        v-if="showUnreadBadges && hubTotalUnread(hub) > 0"
                        class="shrink-0 min-w-[1.25rem] rounded-full bg-sem-action-danger px-1.5 py-0.5 text-center text-xs font-bold text-sem-action-danger-text"
                    >
                        {{ formatUnreadBadge(hubTotalUnread(hub)) }}
                    </span>
                </button>

                <div
                    v-show="isExpanded(hub.hub_hash)"
                    class="border-t border-sem-border/40 bg-sem-canvas/30 px-2.5 py-2.5 space-y-2.5"
                >
                    <button
                        type="button"
                        class="flex w-full items-center gap-1.5 px-1 font-mono text-xs text-sem-fg-muted hover:text-sem-accent"
                        :title="$t('relay_chat.copy_hash')"
                        @click.stop="copyHash(hub.hub_hash)"
                    >
                        <MaterialDesignIcon icon-name="content-copy" class="size-3.5 shrink-0" />
                        <span class="truncate">{{ formatHash(hub.hub_hash) }}</span>
                    </button>
                    <div class="flex items-center gap-1.5">
                        <button
                            type="button"
                            class="inline-flex flex-1 items-center justify-center rounded-lg border border-sem-border p-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                            :class="
                                hub.status === 1
                                    ? 'bg-sem-surface-muted text-sem-fg-muted'
                                    : hub.connected
                                      ? 'bg-sem-danger/10 text-sem-danger hover:bg-sem-danger/15 hover:border-sem-danger/40'
                                      : 'bg-sem-action-primary/10 text-sem-accent hover:bg-sem-action-primary/20 hover:border-sem-accent/40'
                            "
                            :disabled="hub.status === 1"
                            :title="
                                hub.status === 1
                                    ? $t('relay_chat.status_connecting')
                                    : hub.connected
                                      ? $t('relay_chat.disconnect')
                                      : $t('relay_chat.connect')
                            "
                            @click.stop="hub.connected ? disconnectHub(hub) : connectHub(hub)"
                        >
                            <MaterialDesignIcon
                                :icon-name="hub.connected ? 'lan-disconnect' : 'lan-connect'"
                                class="size-4"
                                :class="{ 'animate-pulse': hub.status === 1 }"
                            />
                        </button>
                        <button
                            type="button"
                            :class="btnIconSm"
                            :title="$t('relay_chat.settings')"
                            @click.stop="openSettings(hub)"
                        >
                            <MaterialDesignIcon icon-name="cog" class="size-4" />
                        </button>
                        <button
                            type="button"
                            :class="btnDangerSm"
                            :title="$t('relay_chat.remove_hub')"
                            @click.stop="removeHub(hub)"
                        >
                            <MaterialDesignIcon icon-name="trash-can-outline" class="size-4" />
                        </button>
                    </div>

                    <ul class="space-y-0.5">
                        <li
                            v-for="(roomName, roomIndex) in orderedRoomsFor(hub)"
                            :key="roomName"
                            class="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-sm cursor-pointer transition-colors hover:bg-sem-surface/70 dark:hover:bg-sem-surface/35"
                            :class="{
                                'bg-sem-action-primary/15 text-sem-accent font-semibold ring-1 ring-sem-accent/25':
                                    hub.hub_hash === selectedHubHash && roomName === selectedRoom,
                                'opacity-60': dragRoomHubHash === hub.hub_hash && dragRoomIndex === roomIndex,
                            }"
                            :draggable="orderedRoomsFor(hub).length > 1"
                            @dragstart="onRoomDragStart(hub, roomIndex, $event)"
                            @dragover.prevent="onRoomDragOver(hub, roomIndex)"
                            @drop.prevent="onRoomDrop(hub, roomIndex)"
                            @dragend="onRoomDragEnd"
                            @click="selectRoom(hub.hub_hash, roomName)"
                            @contextmenu="openSidebarContextMenu($event, { hub, room: roomName })"
                        >
                            <span class="flex min-w-0 items-center gap-1.5">
                                <MaterialDesignIcon icon-name="pound" class="size-3.5 shrink-0 opacity-60" />
                                <span class="truncate">{{ roomName }}</span>
                            </span>
                            <span
                                v-if="showUnreadBadges && roomUnreadCount(hub, roomName) > 0"
                                class="shrink-0 min-w-[1.125rem] rounded-full bg-sem-action-danger px-1 text-center text-[10px] font-bold leading-4 text-sem-action-danger-text"
                            >
                                {{ formatUnreadBadge(roomUnreadCount(hub, roomName)) }}
                            </span>
                        </li>
                        <li
                            v-if="orderedRoomsFor(hub).length === 0 && availableRoomsFor(hub).length === 0"
                            class="px-2.5 py-1 text-xs text-sem-fg-muted"
                        >
                            {{ $t("relay_chat.no_rooms") }}
                        </li>
                    </ul>

                    <div v-if="hub.connected || availableRoomsFor(hub).length > 0" class="space-y-0.5">
                        <div
                            class="flex w-full items-center gap-1 px-2.5 pt-1 text-[10px] font-semibold uppercase tracking-wide text-sem-fg-muted"
                        >
                            <button
                                type="button"
                                class="flex min-w-0 flex-1 items-center gap-1 text-left transition-colors hover:text-sem-fg"
                                @click="toggleAvailableRooms(hub.hub_hash)"
                            >
                                <MaterialDesignIcon
                                    :icon-name="
                                        isAvailableRoomsExpanded(hub.hub_hash) ? 'chevron-down' : 'chevron-right'
                                    "
                                    class="size-3.5 shrink-0"
                                />
                                <span class="truncate">{{ $t("relay_chat.available_rooms") }}</span>
                            </button>
                            <button
                                type="button"
                                class="inline-flex size-5 shrink-0 items-center justify-center rounded-md text-sem-fg-muted transition-colors hover:bg-sem-surface/60 hover:text-sem-accent disabled:cursor-not-allowed disabled:opacity-40"
                                :disabled="!hub.connected || isRefreshingAvailableRooms(hub.hub_hash)"
                                :title="$t('relay_chat.refresh_available_rooms')"
                                @click.stop="refreshAvailableRooms(hub)"
                            >
                                <MaterialDesignIcon
                                    icon-name="refresh"
                                    class="size-3.5"
                                    :class="{
                                        'animate-spin': isRefreshingAvailableRooms(hub.hub_hash),
                                    }"
                                />
                            </button>
                        </div>
                        <ul v-show="isAvailableRoomsExpanded(hub.hub_hash)" class="space-y-0.5">
                            <li
                                v-for="availableRoom in availableRoomsFor(hub)"
                                :key="availableRoom.name"
                                :title="
                                    availableRoom.topic ||
                                    (availableRoom.has_key ? $t('relay_chat.host_room_keyed') : '')
                                "
                                class="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-sm cursor-pointer text-sem-fg-muted transition-colors hover:bg-sem-surface/60 dark:hover:bg-sem-surface/30"
                                @click="joinAvailableRoom(hub, availableRoom.name)"
                            >
                                <span class="flex min-w-0 items-center gap-1.5">
                                    <MaterialDesignIcon
                                        :icon-name="availableRoom.has_key ? 'lock' : 'pound'"
                                        class="size-3.5 shrink-0 opacity-40"
                                    />
                                    <span class="truncate">{{ availableRoom.name }}</span>
                                </span>
                                <button
                                    type="button"
                                    class="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-sem-fg-muted transition-colors hover:bg-sem-surface/60 hover:text-sem-accent"
                                    :title="$t('relay_chat.join')"
                                    @click.stop="joinAvailableRoom(hub, availableRoom.name)"
                                >
                                    <MaterialDesignIcon icon-name="plus" class="size-3.5" />
                                </button>
                            </li>
                        </ul>
                    </div>

                    <form class="flex flex-col gap-1.5 pt-0.5" @submit.prevent="joinRoom(hub)">
                        <div class="flex gap-1.5">
                            <input
                                v-model="joinRoomForm(hub).name"
                                type="text"
                                :data-rrc-join-name="hub.hub_hash"
                                :placeholder="$t('relay_chat.join_room_placeholder')"
                                class="min-w-0 flex-1 rounded-lg border border-sem-border/70 bg-sem-surface/60 px-2.5 py-1.5 text-xs text-sem-fg shadow-xs placeholder:text-sem-fg-muted outline-hidden transition focus:border-sem-accent focus:ring-1 focus:ring-sem-accent/40"
                            />
                            <button
                                type="submit"
                                class="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-sem-action-primary text-sem-action-primary-text transition-colors hover:bg-sem-action-primary-hover"
                                :title="$t('relay_chat.join_room')"
                            >
                                <MaterialDesignIcon icon-name="plus" class="size-4" />
                            </button>
                        </div>
                        <input
                            v-model="joinRoomForm(hub).key"
                            type="password"
                            :placeholder="$t('relay_chat.join_room_key_placeholder')"
                            autocomplete="off"
                            class="w-full rounded-lg border border-sem-border/70 bg-sem-surface/60 px-2.5 py-1.5 text-xs text-sem-fg shadow-xs placeholder:text-sem-fg-muted outline-hidden transition focus:border-sem-accent focus:ring-1 focus:ring-sem-accent/40"
                        />
                    </form>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const relaySidebarCollapsed = defineModel("relaySidebarCollapsed", { type: Boolean, default: false });
const dragHubIndex = defineModel("dragHubIndex", {
    default: null,
    validator: (value) => value == null || typeof value === "number",
});

defineProps({
    isPopoutMode: { type: Boolean, default: false },
    selectedRoom: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    effectiveSidebarCollapsed: { type: Boolean, default: false },
    relaySidebarWidthPx: {
        default: null,
        validator: (value) => value == null || typeof value === "number",
    },
    smUp: { type: Boolean, default: false },
    relaySidebarDragging: { type: Boolean, default: false },
    showUnreadBadges: { type: Boolean, default: false },
    hubs: { type: Array, required: true },
    selectedHubHash: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    dragRoomHubHash: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    dragRoomIndex: {
        default: null,
        validator: (value) => value == null || typeof value === "number",
    },
    btnIconSm: { type: [String, Object], default: null },
    btnDangerSm: { type: [String, Object], default: null },
    onSidebarResizeStart: { type: Function, required: true },
    openAddHub: { type: Function, required: true },
    hubDisplayName: { type: Function, required: true },
    onCollapsedHubClick: { type: Function, required: true },
    hubIconName: { type: Function, required: true },
    statusIconColor: { type: Function, required: true },
    hubTotalUnread: { type: Function, required: true },
    formatUnreadBadge: { type: Function, required: true },
    openSidebarContextMenu: { type: Function, required: true },
    onHubDragStart: { type: Function, required: true },
    onHubDragOver: { type: Function, required: true },
    onHubDrop: { type: Function, required: true },
    toggleHub: { type: Function, required: true },
    isExpanded: { type: Function, required: true },
    hasCapability: { type: Function, required: true },
    statusTextColor: { type: Function, required: true },
    statusLabel: { type: Function, required: true },
    copyHash: { type: Function, required: true },
    formatHash: { type: Function, required: true },
    connectHub: { type: Function, required: true },
    disconnectHub: { type: Function, required: true },
    openSettings: { type: Function, required: true },
    removeHub: { type: Function, required: true },
    orderedRoomsFor: { type: Function, required: true },
    onRoomDragStart: { type: Function, required: true },
    onRoomDragOver: { type: Function, required: true },
    onRoomDrop: { type: Function, required: true },
    onRoomDragEnd: { type: Function, required: true },
    selectRoom: { type: Function, required: true },
    roomUnreadCount: { type: Function, required: true },
    availableRoomsFor: { type: Function, required: true },
    toggleAvailableRooms: { type: Function, required: true },
    isAvailableRoomsExpanded: { type: Function, required: true },
    isRefreshingAvailableRooms: { type: Function, required: true },
    refreshAvailableRooms: { type: Function, required: true },
    joinAvailableRoom: { type: Function, required: true },
    joinRoom: { type: Function, required: true },
    joinRoomForm: { type: Function, required: true },
});
</script>
