<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 min-w-0 h-full bg-sem-canvas text-sem-fg">
        <div
            v-if="!rrcEnabled"
            class="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-sem-fg-muted"
        >
            <MaterialDesignIcon icon-name="forum-off-outline" class="size-12 opacity-40" />
            <p class="max-w-md text-sm">{{ $t("relay_chat.disabled_message") }}</p>
        </div>

        <template v-else>
            <!-- view tabs -->
            <div
                v-if="!isPopoutMode"
                class="flex items-stretch h-9 shrink-0 border-b border-sem-border bg-sem-surface-muted overflow-x-auto"
                role="tablist"
            >
                <button
                    v-for="(tab, tabIndex) in orderedTabs"
                    :key="tab.id"
                    type="button"
                    role="tab"
                    :aria-selected="view === tab.id"
                    :aria-label="ICON_ONLY_TAB_IDS.has(tab.id) ? $t(tab.label) : undefined"
                    :title="ICON_ONLY_TAB_IDS.has(tab.id) ? $t(tab.label) : undefined"
                    draggable="true"
                    class="inline-flex items-center gap-1.5 px-3 sm:px-4 border-r border-sem-border text-sm transition-colors shrink-0"
                    :class="[
                        view === tab.id
                            ? 'bg-sem-canvas text-sem-fg font-medium'
                            : 'text-sem-fg-muted hover:bg-sem-surface/80 dark:hover:bg-sem-surface/30',
                        dragTabIndex === tabIndex ? 'opacity-50' : '',
                        dragOverTabIndex === tabIndex && dragTabIndex !== tabIndex
                            ? 'border-l-2 border-sem-accent'
                            : '',
                    ]"
                    @click="selectView(tab.id)"
                    @dragstart="onTabDragStart(tabIndex, $event)"
                    @dragover.prevent="onTabDragOver(tabIndex)"
                    @drop.prevent="onTabDrop(tabIndex)"
                    @dragend="onTabDragEnd"
                >
                    <MaterialDesignIcon :icon-name="tab.icon" class="size-4 shrink-0 opacity-70" />
                    <span :class="{ 'hidden md:inline': ICON_ONLY_TAB_IDS.has(tab.id) }">{{ $t(tab.label) }}</span>
                </button>
            </div>

            <!-- connect view -->
            <div v-show="view === 'chat'" class="flex flex-1 min-w-0 overflow-hidden">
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
                            <span class="font-semibold truncate">{{ $t("relay_chat.title") }}</span>
                        </div>
                        <button
                            type="button"
                            class="rounded-lg p-1.5 text-sem-fg-muted hover:bg-sem-surface/60 dark:hover:bg-sem-surface/30 transition-colors"
                            :title="
                                effectiveSidebarCollapsed
                                    ? $t('relay_chat.expand_sidebar')
                                    : $t('relay_chat.collapse_sidebar')
                            "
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
                            <MaterialDesignIcon
                                :icon-name="hubIconName(hub)"
                                class="size-6"
                                :class="statusIconColor(hub.status)"
                            />
                            <span
                                v-if="showUnreadBadges && hubTotalUnread(hub) > 0"
                                class="absolute -top-0.5 -right-0.5 min-w-[14px] rounded-full bg-sem-danger px-0.5 text-[9px] font-bold leading-tight text-white"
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
                                            v-if="
                                                hasCapability('rrc_member_count') &&
                                                hub.connected &&
                                                hub.member_count != null
                                            "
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
                                                >{{ Math.min(hub.member_count, 999)
                                                }}{{ hub.member_count > 999 ? "+" : "" }}</span
                                            >
                                        </template>
                                        <template
                                            v-if="
                                                hasCapability('rrc_hop_count') && hub.connected && hub.hop_count != null
                                            "
                                        >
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
                                            <span
                                                class="text-sem-fg-muted shrink-0"
                                                :title="$t('relay_chat.rtt_tooltip')"
                                            >
                                                · {{ Math.min(hub.rtt_ms, 999)
                                                }}{{ hub.rtt_ms > 999 ? "+" : "" }} ms</span
                                            >
                                        </template>
                                    </div>
                                </div>
                                <span
                                    v-if="showUnreadBadges && hubTotalUnread(hub) > 0"
                                    class="shrink-0 min-w-[1.25rem] rounded-full bg-sem-danger px-1.5 py-0.5 text-center text-xs font-bold text-white"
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
                                            'opacity-60':
                                                dragRoomHubHash === hub.hub_hash && dragRoomIndex === roomIndex,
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
                                            <MaterialDesignIcon
                                                icon-name="pound"
                                                class="size-3.5 shrink-0 opacity-60"
                                            />
                                            <span class="truncate">{{ roomName }}</span>
                                        </span>
                                        <span
                                            v-if="showUnreadBadges && roomUnreadCount(hub, roomName) > 0"
                                            class="shrink-0 min-w-[1.125rem] rounded-full bg-sem-danger px-1 text-center text-[10px] font-bold leading-4 text-white"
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
                                                    isAvailableRoomsExpanded(hub.hub_hash)
                                                        ? 'chevron-down'
                                                        : 'chevron-right'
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
                            <div class="min-w-0">
                                <div class="font-semibold truncate leading-tight">{{ selectedRoom }}</div>
                                <div
                                    class="text-xs text-sem-fg-muted truncate"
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
                                <button
                                    type="button"
                                    :class="btnIcon"
                                    :title="$t('relay_chat.chat_prefs')"
                                    @click="openChatPrefs"
                                >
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
                                <button
                                    type="button"
                                    :class="btnDanger"
                                    :title="$t('relay_chat.leave_room')"
                                    @click="leaveRoom"
                                >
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
                                        :disabled="
                                            !translateTargetSelectOptions.length || isTranslateTargetModalWorking
                                        "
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
                            <div
                                class="flex shrink-0 items-center justify-between gap-2 border-b border-sem-border px-3 py-2.5"
                            >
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
                                                    <MaterialDesignIcon
                                                        icon-name="message-text-outline"
                                                        class="size-3.5"
                                                    />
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
                                                    <MaterialDesignIcon
                                                        icon-name="message-text-outline"
                                                        class="size-3.5"
                                                    />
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
                            <div
                                class="flex shrink-0 items-center justify-between gap-2 border-b border-sem-border px-3 py-2.5"
                            >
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
                                <div
                                    v-else-if="searchResults.length === 0"
                                    class="px-2 py-4 text-center text-xs text-sem-fg-muted"
                                >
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
            </div>

            <!-- discovery view -->
            <div v-show="view === 'discovery'" class="flex-1 overflow-y-auto custom-scrollbar p-3 sm:p-4">
                <div class="mx-auto w-full max-w-3xl space-y-3">
                    <div class="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <h2 class="text-lg font-semibold">{{ $t("relay_chat.discovery_title") }}</h2>
                            <p class="text-sm text-sem-fg-muted">{{ $t("relay_chat.discovery_subtitle") }}</p>
                        </div>
                        <button
                            type="button"
                            :class="btnSecondary"
                            :disabled="discoveryLoading"
                            @click="refreshDiscovered"
                        >
                            <MaterialDesignIcon
                                icon-name="refresh"
                                class="size-4"
                                :class="{ 'animate-spin': discoveryLoading }"
                            />
                            {{ $t("relay_chat.refresh") }}
                        </button>
                    </div>

                    <SearchInput
                        v-model="discoverySearch"
                        :placeholder="$t('relay_chat.discovery_search', { count: discovered.length })"
                        @input="onDiscoverySearch"
                    />

                    <div
                        v-if="discovered.length === 0"
                        class="flex flex-col items-center gap-2 rounded-xl border border-sem-border bg-sem-canvas p-8 text-center text-sm text-sem-fg-muted"
                    >
                        <MaterialDesignIcon icon-name="radar" class="size-10 opacity-40" />
                        {{ $t("relay_chat.discovery_empty") }}
                    </div>

                    <div class="space-y-2">
                        <div
                            v-for="node in discovered"
                            :key="node.destination_hash"
                            class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sem-border bg-sem-canvas p-4 transition-colors hover:border-sem-border-strong"
                        >
                            <div class="min-w-0 flex-1">
                                <div class="flex items-center gap-2">
                                    <MaterialDesignIcon
                                        icon-name="forum-outline"
                                        class="size-4 shrink-0 text-sem-accent"
                                    />
                                    <span class="truncate font-semibold">{{ nodeName(node) }}</span>
                                </div>
                                <button
                                    type="button"
                                    class="mt-1 flex items-center gap-1.5 font-mono text-xs text-sem-fg-muted hover:text-sem-accent"
                                    :title="$t('relay_chat.copy_hash')"
                                    @click="copyHash(node.destination_hash)"
                                >
                                    <MaterialDesignIcon icon-name="content-copy" class="size-3.5" />
                                    <span class="truncate">{{ formatHash(node.destination_hash) }}</span>
                                </button>
                                <div
                                    class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-sem-fg-muted"
                                >
                                    <span class="inline-flex items-center gap-1">
                                        <MaterialDesignIcon icon-name="clock-outline" class="size-3.5" />
                                        {{ $t("relay_chat.announced_ago", { time: timeAgo(node.updated_at) }) }}
                                    </span>
                                    <span v-if="node.hops != null" class="inline-flex items-center gap-1">
                                        <MaterialDesignIcon icon-name="transit-connection-variant" class="size-3.5" />
                                        {{ $t("relay_chat.hops_away", { count: node.hops }) }}
                                    </span>
                                </div>
                            </div>
                            <button
                                v-if="isHubAdded(node.destination_hash)"
                                type="button"
                                :class="btnSecondary"
                                @click="openDiscovered(node)"
                            >
                                <MaterialDesignIcon icon-name="open-in-app" class="size-4" />
                                {{ $t("relay_chat.discovery_open") }}
                            </button>
                            <button v-else type="button" :class="btnPrimary" @click="addFromDiscovery(node)">
                                <MaterialDesignIcon icon-name="plus" class="size-4" />
                                {{ $t("relay_chat.discovery_add") }}
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- host view -->
            <div v-show="view === 'host'" class="flex min-h-0 flex-1 flex-col overflow-hidden">
                <RelayHostModerationPage
                    v-if="hostModeration.hub"
                    :hub="hostModerationHub"
                    :initial-tab="hostModeration.tab"
                    :room-filter="hostModeration.room"
                    @back="closeHostModeration"
                    @refresh="fetchServers"
                />
                <div v-else class="flex-1 overflow-y-auto custom-scrollbar p-3 sm:p-4">
                    <div class="mx-auto w-full max-w-3xl space-y-4">
                        <div class="flex flex-wrap items-start justify-between gap-3">
                            <div>
                                <h2 class="text-lg font-semibold">{{ $t("relay_chat.host_title") }}</h2>
                                <p class="text-sm text-sem-fg-muted">{{ $t("relay_chat.host_subtitle") }}</p>
                            </div>
                            <button type="button" :class="btnPrimary" @click="openCreateHub">
                                <MaterialDesignIcon icon-name="plus" class="size-4" />
                                {{ $t("relay_chat.create_hub") }}
                            </button>
                        </div>

                        <div
                            v-if="serverHubs.length === 0"
                            class="flex flex-col items-center gap-2 rounded-xl border border-sem-border bg-sem-canvas p-8 text-center text-sm text-sem-fg-muted"
                        >
                            <MaterialDesignIcon icon-name="server-network-off" class="size-10 opacity-40" />
                            {{ $t("relay_chat.no_hosted_hubs") }}
                        </div>

                        <div
                            v-for="hub in serverHubs"
                            :key="hub.id"
                            class="rounded-xl border border-sem-border bg-sem-canvas p-4 space-y-3"
                        >
                            <div class="flex flex-wrap items-start justify-between gap-3">
                                <div class="min-w-0 flex-1">
                                    <div class="flex items-center gap-2">
                                        <span
                                            class="size-2 shrink-0 rounded-full"
                                            :class="hub.running ? 'bg-sem-success' : 'bg-sem-fg-muted'"
                                        ></span>
                                        <span class="font-semibold truncate">{{ hub.name }}</span>
                                    </div>
                                    <button
                                        type="button"
                                        class="mt-1 flex items-center gap-1.5 text-xs font-mono text-sem-fg-muted hover:text-sem-accent"
                                        :title="$t('relay_chat.copy_hash')"
                                        @click="copyHash(hub.dest_hash)"
                                    >
                                        <MaterialDesignIcon icon-name="content-copy" class="size-3.5" />
                                        <span class="truncate">{{ formatHash(hub.dest_hash) }}</span>
                                    </button>
                                </div>
                                <div class="flex shrink-0 items-center gap-1.5">
                                    <button
                                        v-if="!isHubAdded(hub.dest_hash)"
                                        type="button"
                                        :class="btnIcon"
                                        :title="$t('relay_chat.host_join_as_client')"
                                        :disabled="!hub.running || !hub.dest_hash"
                                        @click="joinHostedAsClient(hub)"
                                    >
                                        <MaterialDesignIcon icon-name="login" class="size-4" />
                                    </button>
                                    <button
                                        v-else
                                        type="button"
                                        :class="btnIcon"
                                        :title="$t('relay_chat.host_leave_as_client')"
                                        @click="leaveHostedAsClient(hub)"
                                    >
                                        <MaterialDesignIcon icon-name="logout" class="size-4" />
                                    </button>
                                    <button
                                        type="button"
                                        :class="btnIcon"
                                        :title="$t('relay_chat.share_hub')"
                                        @click="shareHubLink({ hub_hash: hub.dest_hash, name: hub.name })"
                                    >
                                        <MaterialDesignIcon icon-name="share-variant" class="size-4" />
                                    </button>
                                    <button
                                        v-if="!hub.running"
                                        type="button"
                                        :class="[btnSecondary, 'px-2.5! py-1.5! text-xs!']"
                                        @click="startServerHub(hub)"
                                    >
                                        <MaterialDesignIcon icon-name="play" class="size-4" />
                                        {{ $t("relay_chat.host_start") }}
                                    </button>
                                    <button
                                        v-else
                                        type="button"
                                        :class="[btnSecondary, 'px-2.5! py-1.5! text-xs!']"
                                        @click="stopServerHub(hub)"
                                    >
                                        <MaterialDesignIcon icon-name="stop" class="size-4" />
                                        {{ $t("relay_chat.host_stop") }}
                                    </button>
                                    <button
                                        type="button"
                                        :class="btnIcon"
                                        :title="$t('relay_chat.host_hub_settings')"
                                        @click="openHostHubSettings(hub)"
                                    >
                                        <MaterialDesignIcon icon-name="cog" class="size-4" />
                                    </button>
                                    <button
                                        type="button"
                                        :class="btnIcon"
                                        :title="$t('relay_chat.host_announce')"
                                        :disabled="!hub.running"
                                        @click="announceServerHub(hub)"
                                    >
                                        <MaterialDesignIcon icon-name="bullhorn-outline" class="size-4" />
                                    </button>
                                    <button
                                        type="button"
                                        :class="btnDanger"
                                        :title="$t('relay_chat.host_delete')"
                                        @click="deleteServerHub(hub)"
                                    >
                                        <MaterialDesignIcon icon-name="trash-can-outline" class="size-4" />
                                    </button>
                                </div>
                            </div>

                            <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-sem-fg-muted">
                                <span class="inline-flex items-center gap-1">
                                    <MaterialDesignIcon icon-name="account-group" class="size-3.5" />
                                    {{ hub.clients }} {{ $t("relay_chat.host_users") }}
                                </span>
                                <span class="inline-flex items-center gap-1">
                                    <MaterialDesignIcon icon-name="pound" class="size-3.5" />
                                    {{ hub.rooms.length }} {{ $t("relay_chat.host_rooms") }}
                                </span>
                                <span v-if="hub.running" class="inline-flex items-center gap-1">
                                    <MaterialDesignIcon icon-name="clock-outline" class="size-3.5" />
                                    {{
                                        $t("relay_chat.host_moderation_uptime", {
                                            time: formatUptime(hostedHubUptimeSeconds(hub)),
                                        })
                                    }}
                                </span>
                            </div>

                            <button
                                type="button"
                                :class="[btnSecondary, 'w-full py-2! text-xs!']"
                                @click="openHostModeration(hub)"
                            >
                                <MaterialDesignIcon icon-name="shield-account" class="size-4" />
                                {{ $t("relay_chat.host_moderate") }}
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- bots view -->
            <div v-show="view === 'bots'" class="flex min-h-0 flex-1 flex-col overflow-hidden">
                <RelayBotsPage v-if="view === 'bots'" :known-hubs="botsKnownHubs" />
            </div>

            <!-- search view -->
            <div v-show="view === 'search'" class="flex min-h-0 flex-1 flex-col overflow-hidden">
                <RelaySearchPage v-if="view === 'search'" @open-room="openSearchResult" />
            </div>

            <!-- create hub dialog -->
            <div v-if="showCreateHub" :class="RELAY_HOST_MODAL_OVERLAY" @click.self="showCreateHub = false">
                <div :class="RELAY_HOST_MODAL_PANEL_COMPACT" @click.stop>
                    <h2 class="mb-4 text-lg font-semibold text-sem-fg">{{ $t("relay_chat.create_hub_title") }}</h2>
                    <form class="space-y-4" @submit.prevent="createServerHub">
                        <div class="space-y-1.5">
                            <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                                $t("relay_chat.hub_name")
                            }}</label>
                            <input
                                v-model="createHubForm.name"
                                type="text"
                                :placeholder="$t('relay_chat.hub_name_placeholder')"
                                class="input-field"
                            />
                        </div>
                        <div class="space-y-1.5">
                            <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                                $t("relay_chat.host_greeting")
                            }}</label>
                            <input
                                v-model="createHubForm.greeting"
                                type="text"
                                :placeholder="$t('relay_chat.host_greeting_placeholder')"
                                class="input-field"
                            />
                        </div>
                        <label class="setting-toggle flex items-start gap-3">
                            <Toggle id="rrc-create-announce" v-model="createHubForm.announce" />
                            <span class="min-w-0 text-sm">
                                <span class="font-medium text-sem-fg">{{
                                    $t("relay_chat.host_announce_periodically")
                                }}</span>
                            </span>
                        </label>
                        <div v-if="createHubForm.announce" class="space-y-2">
                            <div class="flex items-center justify-between gap-2">
                                <label
                                    for="rrc-create-announce-interval"
                                    class="text-sm font-semibold text-sem-fg-secondary"
                                    >{{ $t("relay_chat.host_announce_interval") }}</label
                                >
                                <input
                                    id="rrc-create-announce-interval-input"
                                    type="text"
                                    inputmode="text"
                                    autocomplete="off"
                                    maxlength="12"
                                    class="w-20 shrink-0 rounded-lg border border-sem-border bg-sem-canvas px-1.5 py-1 text-center text-xs font-bold text-sem-accent tabular-nums shadow-xs focus:border-sem-accent focus:outline-hidden focus:ring-1 focus:ring-sem-accent/40"
                                    :value="createAnnounceIntervalMinutesShown"
                                    :aria-label="$t('relay_chat.host_announce_interval')"
                                    @focus="onCreateAnnounceIntervalFocus"
                                    @input="onCreateAnnounceIntervalInput"
                                    @blur="onCreateAnnounceIntervalBlur"
                                />
                            </div>
                            <input
                                id="rrc-create-announce-interval"
                                type="range"
                                min="0"
                                :max="announceSliderPosMax"
                                step="1"
                                :value="createAnnounceIntervalSliderPos"
                                class="w-full h-2 rounded-lg appearance-none cursor-pointer bg-sem-surface-muted accent-sem-accent"
                                @input="onCreateAnnounceIntervalSlider"
                            />
                            <p class="text-xs text-sem-fg-muted">
                                {{
                                    $t("relay_chat.host_announce_interval_hint", {
                                        interval: createAnnounceIntervalLabel,
                                    })
                                }}
                            </p>
                        </div>
                        <div class="flex justify-end gap-2 pt-1">
                            <button type="button" :class="btnSecondary" @click="showCreateHub = false">
                                {{ $t("common.cancel") }}
                            </button>
                            <button type="submit" :class="btnPrimary">{{ $t("relay_chat.create_hub") }}</button>
                        </div>
                    </form>
                </div>
            </div>

            <!-- hosted hub settings dialog -->
            <div v-if="showHostHubSettings" :class="RELAY_HOST_MODAL_OVERLAY" @click.self="showHostHubSettings = false">
                <div :class="RELAY_HOST_MODAL_PANEL_COMPACT" @click.stop>
                    <h2 class="mb-4 text-lg font-semibold text-sem-fg">{{ $t("relay_chat.host_hub_settings") }}</h2>
                    <form class="space-y-4" @submit.prevent="saveHostHubSettings">
                        <div class="space-y-1.5">
                            <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                                $t("relay_chat.hub_name")
                            }}</label>
                            <input
                                v-model="hostHubSettingsForm.name"
                                type="text"
                                :placeholder="$t('relay_chat.hub_name_placeholder')"
                                class="input-field"
                            />
                        </div>
                        <label class="setting-toggle flex items-start gap-3">
                            <Toggle id="rrc-host-announce" v-model="hostHubSettingsForm.announce" />
                            <span class="min-w-0 text-sm">
                                <span class="font-medium text-sem-fg">{{
                                    $t("relay_chat.host_announce_periodically")
                                }}</span>
                            </span>
                        </label>
                        <div v-if="hostHubSettingsForm.announce" class="space-y-2">
                            <div class="flex items-center justify-between gap-2">
                                <label
                                    for="rrc-host-announce-interval"
                                    class="text-sm font-semibold text-sem-fg-secondary"
                                    >{{ $t("relay_chat.host_announce_interval") }}</label
                                >
                                <input
                                    id="rrc-host-announce-interval-input"
                                    type="text"
                                    inputmode="text"
                                    autocomplete="off"
                                    maxlength="12"
                                    class="w-20 shrink-0 rounded-lg border border-sem-border bg-sem-canvas px-1.5 py-1 text-center text-xs font-bold text-sem-accent tabular-nums shadow-xs focus:border-sem-accent focus:outline-hidden focus:ring-1 focus:ring-sem-accent/40"
                                    :value="hostAnnounceIntervalMinutesShown"
                                    :aria-label="$t('relay_chat.host_announce_interval')"
                                    @focus="onHostAnnounceIntervalFocus"
                                    @input="onHostAnnounceIntervalInput"
                                    @blur="onHostAnnounceIntervalBlur"
                                />
                            </div>
                            <input
                                id="rrc-host-announce-interval"
                                type="range"
                                min="0"
                                :max="announceSliderPosMax"
                                step="1"
                                :value="hostAnnounceIntervalSliderPos"
                                class="w-full h-2 rounded-lg appearance-none cursor-pointer bg-sem-surface-muted accent-sem-accent"
                                @input="onHostAnnounceIntervalSlider"
                            />
                            <p class="text-xs text-sem-fg-muted">
                                {{
                                    $t("relay_chat.host_announce_interval_hint", {
                                        interval: hostAnnounceIntervalLabel,
                                    })
                                }}
                            </p>
                        </div>
                        <div class="space-y-1.5">
                            <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                                $t("relay_chat.host_rate_limit")
                            }}</label>
                            <input
                                id="rrc-host-rate-limit"
                                v-model.number="hostHubSettingsForm.rate_limit_msgs_per_minute"
                                type="number"
                                min="1"
                                max="10000"
                                step="1"
                                class="input-field w-32 tabular-nums"
                                :aria-label="$t('relay_chat.host_rate_limit')"
                            />
                            <p class="text-xs text-sem-fg-muted">{{ $t("relay_chat.host_rate_limit_hint") }}</p>
                        </div>
                        <div class="flex justify-end gap-2 pt-1">
                            <button type="button" :class="btnSecondary" @click="showHostHubSettings = false">
                                {{ $t("common.cancel") }}
                            </button>
                            <button type="submit" :class="btnPrimary">{{ $t("relay_chat.save") }}</button>
                        </div>
                    </form>
                </div>
            </div>

            <!-- add hub dialog -->
            <div
                v-if="showAddHub"
                class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
                @click.self="showAddHub = false"
            >
                <div class="w-full max-w-md rounded-2xl border border-sem-border-card bg-sem-surface p-5 shadow-xl">
                    <h2 class="mb-4 text-lg font-semibold">{{ $t("relay_chat.add_hub_title") }}</h2>
                    <form class="space-y-4" @submit.prevent="addHub">
                        <div class="space-y-1.5">
                            <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                                $t("relay_chat.hub_hash")
                            }}</label>
                            <input
                                v-model="addHubForm.hub_hash"
                                type="text"
                                :placeholder="$t('relay_chat.hub_hash_placeholder')"
                                class="input-field font-mono"
                            />
                        </div>
                        <div class="space-y-1.5">
                            <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                                $t("relay_chat.hub_name")
                            }}</label>
                            <input
                                v-model="addHubForm.name"
                                type="text"
                                :placeholder="$t('relay_chat.hub_name_placeholder')"
                                class="input-field"
                            />
                        </div>
                        <div class="rounded-lg border border-sem-border/70">
                            <button
                                type="button"
                                class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium text-sem-fg-secondary transition-colors hover:bg-sem-surface/40"
                                @click="addHubAdvancedOpen = !addHubAdvancedOpen"
                            >
                                <MaterialDesignIcon
                                    :icon-name="addHubAdvancedOpen ? 'chevron-down' : 'chevron-right'"
                                    class="size-4 shrink-0"
                                />
                                {{ $t("relay_chat.advanced") }}
                            </button>
                            <div
                                v-show="addHubAdvancedOpen"
                                class="space-y-1.5 border-t border-sem-border/70 px-3 py-3"
                            >
                                <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                                    $t("relay_chat.dest_name")
                                }}</label>
                                <input
                                    v-model="addHubForm.dest_name"
                                    type="text"
                                    placeholder="rrc.hub"
                                    class="input-field font-mono"
                                />
                            </div>
                        </div>
                        <div class="flex justify-end gap-2 pt-1">
                            <button type="button" :class="btnSecondary" @click="showAddHub = false">
                                {{ $t("common.cancel") }}
                            </button>
                            <button type="submit" :class="btnPrimary">{{ $t("relay_chat.add_hub") }}</button>
                        </div>
                    </form>
                </div>
            </div>

            <!-- hub settings dialog -->
            <div
                v-if="showSettings"
                class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
                @click.self="showSettings = false"
            >
                <div class="w-full max-w-md rounded-2xl border border-sem-border-card bg-sem-surface p-5 shadow-xl">
                    <h2 class="mb-4 text-lg font-semibold">{{ $t("relay_chat.settings") }}</h2>
                    <form class="space-y-4" @submit.prevent="saveSettings">
                        <div class="space-y-2">
                            <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                                $t("relay_chat.hub_icon")
                            }}</label>
                            <div class="flex items-center gap-3">
                                <div
                                    class="flex size-12 shrink-0 items-center justify-center rounded-xl border border-sem-border bg-sem-canvas"
                                >
                                    <MaterialDesignIcon
                                        :icon-name="settingsHubIconPreview"
                                        class="size-7"
                                        :class="settingsHubStatusIconClass"
                                    />
                                </div>
                                <div class="flex min-w-0 flex-1 flex-wrap gap-2">
                                    <button
                                        type="button"
                                        :class="[btnSecondary, 'py-1.5! text-xs!']"
                                        @click="openIconPicker"
                                    >
                                        <MaterialDesignIcon icon-name="image-edit-outline" class="size-4" />
                                        {{ $t("relay_chat.hub_icon_choose") }}
                                    </button>
                                    <button
                                        v-if="settingsForm.hub_icon"
                                        type="button"
                                        class="text-xs text-sem-accent hover:underline"
                                        @click="settingsForm.hub_icon = null"
                                    >
                                        {{ $t("relay_chat.hub_icon_reset_default") }}
                                    </button>
                                </div>
                            </div>
                        </div>
                        <div class="space-y-1.5">
                            <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                                $t("relay_chat.hub_display_name")
                            }}</label>
                            <input
                                v-model="settingsForm.custom_name"
                                type="text"
                                :placeholder="settingsForm.default_name"
                                class="input-field"
                            />
                            <button
                                v-if="settingsForm.has_custom_name"
                                type="button"
                                class="text-xs text-sem-accent hover:underline"
                                @click="settingsForm.custom_name = ''"
                            >
                                {{ $t("relay_chat.revert_hub_name") }}
                            </button>
                        </div>
                        <label class="setting-toggle flex items-start gap-3">
                            <Toggle id="rrc-auto-reconnect" v-model="settingsForm.auto_reconnect" />
                            <span class="min-w-0 text-sm">
                                <span class="font-medium text-sem-fg">{{ $t("relay_chat.auto_reconnect") }}</span>
                            </span>
                        </label>
                        <label class="setting-toggle flex items-start gap-3">
                            <Toggle id="rrc-auto-list" v-model="settingsForm.auto_list" />
                            <span class="min-w-0 text-sm">
                                <span class="font-medium text-sem-fg">{{ $t("relay_chat.auto_list") }}</span>
                            </span>
                        </label>
                        <label class="setting-toggle flex items-start gap-3">
                            <Toggle id="rrc-auto-who" v-model="settingsForm.auto_who" />
                            <span class="min-w-0 text-sm">
                                <span class="font-medium text-sem-fg">{{ $t("relay_chat.auto_who") }}</span>
                            </span>
                        </label>
                        <div>
                            <button
                                type="button"
                                class="text-xs text-sem-accent hover:underline"
                                :disabled="applyingOptionsToAllHubs"
                                @click="applyOptionsToAllHubs"
                            >
                                {{ $t("relay_chat.apply_auto_options_all_hubs") }}
                            </button>
                        </div>
                        <div class="space-y-1.5">
                            <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                                $t("relay_chat.nickname")
                            }}</label>
                            <input
                                v-model="settingsForm.nick"
                                type="text"
                                :placeholder="$t('relay_chat.nickname_placeholder')"
                                class="input-field"
                            />
                        </div>
                        <div class="flex justify-end gap-2 pt-1">
                            <button type="button" :class="btnSecondary" @click="showSettings = false">
                                {{ $t("common.cancel") }}
                            </button>
                            <button type="submit" :class="btnPrimary">{{ $t("relay_chat.save") }}</button>
                        </div>
                    </form>
                </div>
            </div>

            <!-- local chat preferences: ignored peers + highlight words -->
            <div
                v-if="showChatPrefs"
                class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
                @click.self="showChatPrefs = false"
            >
                <div class="w-full max-w-md rounded-2xl border border-sem-border-card bg-sem-surface p-5 shadow-xl">
                    <h2 class="mb-4 text-lg font-semibold">{{ $t("relay_chat.chat_prefs") }}</h2>
                    <div class="space-y-5">
                        <label class="setting-toggle flex items-start gap-3">
                            <Toggle
                                id="rrc-hide-join-part"
                                :model-value="hideJoinPart"
                                @update:model-value="setHideJoinPart"
                            />
                            <span class="min-w-0 text-sm">
                                <span class="font-medium text-sem-fg">{{ $t("relay_chat.prefs_hide_join_part") }}</span>
                                <span class="block text-xs text-sem-fg-muted">{{
                                    $t("relay_chat.prefs_hide_join_part_hint")
                                }}</span>
                            </span>
                        </label>
                        <label class="setting-toggle flex items-start gap-3">
                            <Toggle
                                id="rrc-show-duplicate-count"
                                :model-value="showDuplicateCount"
                                @update:model-value="setShowDuplicateCount"
                            />
                            <span class="min-w-0 text-sm">
                                <span class="font-medium text-sem-fg">{{
                                    $t("relay_chat.prefs_show_duplicate_count")
                                }}</span>
                                <span class="block text-xs text-sem-fg-muted">{{
                                    $t("relay_chat.prefs_show_duplicate_count_hint")
                                }}</span>
                            </span>
                        </label>
                        <div class="space-y-2">
                            <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                                $t("relay_chat.prefs_highlight_words")
                            }}</label>
                            <p class="text-xs text-sem-fg-muted">{{ $t("relay_chat.prefs_highlight_hint") }}</p>
                            <div class="flex gap-2">
                                <input
                                    v-model="highlightWordDraft"
                                    type="text"
                                    :placeholder="$t('relay_chat.prefs_highlight_placeholder')"
                                    class="input-field"
                                    @keydown.enter.prevent="addHighlightWord"
                                />
                                <button
                                    type="button"
                                    :class="[btnSecondary, 'shrink-0']"
                                    :disabled="!highlightWordDraft.trim()"
                                    @click="addHighlightWord"
                                >
                                    {{ $t("common.add") }}
                                </button>
                            </div>
                            <div v-if="highlightWords.length" class="flex flex-wrap gap-1.5 pt-1">
                                <span
                                    v-for="w in highlightWords"
                                    :key="w"
                                    class="inline-flex items-center gap-1 rounded-full border border-sem-border bg-sem-canvas px-2.5 py-1 text-xs font-medium text-sem-fg"
                                >
                                    {{ w }}
                                    <button
                                        type="button"
                                        class="text-sem-fg-muted hover:text-sem-danger"
                                        :title="$t('common.delete')"
                                        @click="removeHighlightWord(w)"
                                    >
                                        <MaterialDesignIcon icon-name="close" class="size-3.5" />
                                    </button>
                                </span>
                            </div>
                        </div>
                        <div class="space-y-2">
                            <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                                $t("relay_chat.prefs_ignored")
                            }}</label>
                            <p class="text-xs text-sem-fg-muted">{{ $t("relay_chat.prefs_ignored_hint") }}</p>
                            <div
                                v-if="ignoredPeers.length === 0"
                                class="rounded-lg border border-dashed border-sem-border px-3 py-4 text-center text-xs text-sem-fg-muted"
                            >
                                {{ $t("relay_chat.prefs_ignored_empty") }}
                            </div>
                            <ul v-else class="max-h-48 space-y-1 overflow-y-auto custom-scrollbar pr-1">
                                <li
                                    v-for="peer in ignoredPeers"
                                    :key="peer.hash || peer.name"
                                    class="flex items-center gap-2 rounded-lg border border-sem-border bg-sem-canvas px-2.5 py-1.5"
                                >
                                    <span class="min-w-0 flex-1 truncate text-sm font-medium text-sem-fg">
                                        {{ peer.name || peer.hash }}
                                    </span>
                                    <button
                                        type="button"
                                        class="shrink-0 rounded-md px-2 py-0.5 text-xs font-medium text-sem-accent hover:bg-sem-surface/60"
                                        @click="removeIgnoredPeer(peer)"
                                    >
                                        {{ $t("relay_chat.unignore") }}
                                    </button>
                                </li>
                            </ul>
                        </div>
                    </div>
                    <div class="flex justify-end gap-2 pt-4">
                        <button type="button" :class="btnSecondary" @click="showChatPrefs = false">
                            {{ $t("common.close") }}
                        </button>
                    </div>
                </div>
            </div>

            <MdiIconPickerModal
                :open="showIconPicker"
                :selected-icon="settingsForm.hub_icon"
                :preview-icon-class="settingsHubStatusIconClass"
                @close="showIconPicker = false"
                @select="onHubIconPicked"
            />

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
                    <ContextMenuItem
                        v-if="!sidebarMenu.room && sidebarMenu.hub.connected"
                        @click="disconnectHubFromMenu"
                    >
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
                <ContextMenuItem
                    v-if="messageMenu.msg && canQuoteMessage(messageMenu.msg)"
                    @click="replyWithQuoteFromMenu"
                >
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
                        isIgnoredAuthor(messageMenu.msg)
                            ? $t("relay_chat.ctx_unignore_user")
                            : $t("relay_chat.ctx_ignore_user")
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
                            <span class="text-sm font-semibold leading-none">{{
                                $t("messages.translate_select_target")
                            }}</span>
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
    </div>
</template>

<script setup>
import { useConfigStore } from "../../js/stores/configStore";
import { useUnreadStore } from "../../js/stores/unreadStore";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../../js/constants";
import * as announcesApi from "../../js/api/announces.js";
import * as rrcApi from "../../js/api/rrc.js";
import GlobalEmitter from "../../js/GlobalEmitter";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import Utils from "../../js/Utils";
import { DEFAULT_RRC_HUB_ICON, normalizeMdiIconName } from "../../js/mdiIconNames.js";
import { countRelayMentions } from "../../js/relayMentionCount.js";
import { unjoinedAvailableRooms } from "../../js/rrcAvailableRooms.js";
import { filterRelayMembers, filterRelayMessages } from "../../js/relayMessageSearch.js";
import { copyTextToClipboard } from "../../js/clipboardUtils.js";
import {
    buildRelayMessageTimeline,
    isRelayPeerJoinPartMessage,
    mergeRelayMessages,
    relayMessageKey,
    prependRelayMessageTimeline,
    relayMessageTimelineSignature,
    RELAY_MESSAGES_INITIAL_PAGE_SIZE,
} from "../../js/relayMessageTimeline.js";
import { createRelayChatPageSelfProxy } from "../../js/relay/relayChatPageSelfProxy.js";
import { useRelayMessageTimeline } from "../../js/relay/useRelayMessageTimeline.js";
import { useMessageDrafts } from "../../js/messages/useMessageDrafts.js";
import { relayNickCompletionStep } from "../../js/relay/relayNickCompletion.js";
import {
    isIgnoredRelayMessage,
    loadRelayPrefs as loadRelayPrefsFromStore,
    relayPrefsEqualIgnored,
    saveRelayPrefs,
    setRelayPrefsErrorHandler,
} from "../../js/relay/relayPrefsStore.js";
import { normalizeHighlightWordInput, relayTextMatchesWords } from "../../js/relay/relayHighlights.js";
import { MIN_VIRTUAL_RELAY_ENTRIES } from "./relayMessageListVirtual.js";
import { loadRelayLayout, saveRelayLayout } from "../../js/relayLayoutStore.js";
import { loadFeatureSidebarCollapsed, saveFeatureSidebarCollapsed } from "../../js/browserLayoutStore.js";
import { RELAY_HOST_MODAL_OVERLAY, RELAY_HOST_MODAL_PANEL_COMPACT } from "../../js/relayHostModalClasses.js";
import { applyRelayShareLink, buildRelayShareMessage, parseRelayUri } from "../../js/relayLinkUtils.js";
import { handleRichHtmlLinkClick } from "../../js/NomadRichHtmlLinks.js";
import MarkdownRenderer from "../../js/MarkdownRenderer.js";
import { hasRelayMicron, renderRelayMicronHtml, stripRelayMicron } from "../../js/relay/relayMicron.js";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";
import {
    ANNOUNCE_SLIDER_POS_MAX,
    announceMinutesToSliderPos,
    announceSliderPosToMinutes,
    formatAnnounceIntervalMinutes,
    parseAnnounceIntervalMinutes,
} from "../../js/announceIntervalSliderMap.js";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SearchInput from "../SearchInput.vue";
import MdiIconPickerModal from "../MdiIconPickerModal.vue";
import RelayBotsPage from "./RelayBotsPage.vue";
import RelayHostModerationPage from "./RelayHostModerationPage.vue";
import RelaySearchPage from "./RelaySearchPage.vue";
import RelayMessageEntry from "./RelayMessageEntry.vue";
import RelayMessageListVirtual from "./RelayMessageListVirtual.vue";
import ContextMenuPanel from "../contextmenu/ContextMenuPanel.vue";
import ContextMenuItem from "../contextmenu/ContextMenuItem.vue";
import ContextMenuDivider from "../contextmenu/ContextMenuDivider.vue";
import DropDownMenu from "../DropDownMenu.vue";
import DropDownMenuItem from "../DropDownMenuItem.vue";
import Toggle from "../forms/Toggle.vue";
import {
    contentFingerprint,
    getCachedTranslation,
    putCachedTranslation,
} from "../../js/translation/messageTranslationCache.js";
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick, onBeforeMount, getCurrentInstance } from "vue";

let translationServiceModulePromise = null;
function loadTranslationService() {
    if (!translationServiceModulePromise) {
        translationServiceModulePromise = import("../../js/TranslationService.js").catch((err) => {
            translationServiceModulePromise = null;
            throw err;
        });
    }
    return translationServiceModulePromise;
}

const BTN_PRIMARY =
    "inline-flex items-center justify-center gap-1.5 rounded-lg bg-sem-action-primary px-3 py-2 text-sm font-semibold text-sem-action-primary-text transition hover:bg-sem-action-primary-hover disabled:opacity-50 disabled:cursor-not-allowed";
const BTN_SECONDARY =
    "inline-flex items-center justify-center gap-1.5 rounded-lg border border-sem-border bg-sem-surface-muted px-3 py-2 text-sm font-medium text-sem-fg transition hover:bg-sem-surface-raised disabled:opacity-50 disabled:cursor-not-allowed";
const BTN_ICON =
    "inline-flex items-center justify-center rounded-lg border border-sem-border bg-sem-canvas p-2 text-sem-fg transition hover:bg-sem-surface/60 dark:hover:bg-sem-surface/30 disabled:opacity-50 disabled:cursor-not-allowed";
const BTN_ICON_SM =
    "inline-flex items-center justify-center rounded-lg border border-sem-border bg-sem-canvas p-1.5 text-sem-fg transition hover:bg-sem-surface/60 dark:hover:bg-sem-surface/30";
const BTN_DANGER =
    "inline-flex items-center justify-center rounded-lg border border-sem-border bg-sem-canvas p-2 text-sem-fg transition hover:border-sem-danger hover:text-sem-danger hover:bg-sem-danger/10 disabled:opacity-50 disabled:cursor-not-allowed";
const BTN_DANGER_SM =
    "inline-flex items-center justify-center rounded-lg border border-sem-border bg-sem-canvas p-1.5 text-sem-fg transition hover:border-sem-danger hover:text-sem-danger hover:bg-sem-danger/10";

const NAME_COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#8b5cf6", "#ec4899"];
// Below md these render icon-only so the tab bar never scrolls
// horizontally on phones.
const ICON_ONLY_TAB_IDS = new Set(["bots", "search"]);
const DEFAULT_ANNOUNCE_INTERVAL_SECONDS = 21600;
const ANNOUNCE_INTERVAL_MIN_MINUTES = 15;
const ANNOUNCE_INTERVAL_MAX_MINUTES = 1440;
// Matches the conversations jump-to-bottom threshold: within this many pixels
// of the newest message the view still auto-follows live arrivals.
const RELAY_NEAR_BOTTOM_PX = 80;

function resolveAnnounceIntervalSeconds(seconds, defaultSeconds = DEFAULT_ANNOUNCE_INTERVAL_SECONDS) {
    if (seconds == null) {
        return defaultSeconds;
    }
    const n = Number(seconds);
    if (!Number.isFinite(n)) {
        return defaultSeconds;
    }
    return n;
}

function clampAnnounceIntervalMinutes(value) {
    const n = Number.parseInt(String(value ?? ""), 10);
    if (!Number.isFinite(n)) {
        return Math.round(DEFAULT_ANNOUNCE_INTERVAL_SECONDS / 60);
    }
    if (n === 0) {
        return 0;
    }
    return Math.max(ANNOUNCE_INTERVAL_MIN_MINUTES, Math.min(ANNOUNCE_INTERVAL_MAX_MINUTES, n));
}

function secondsToAnnounceMinutes(seconds) {
    const s = Number(seconds);
    if (Number.isFinite(s) && s === 0) {
        return 0;
    }
    if (!Number.isFinite(s) || s < 0) {
        return Math.round(DEFAULT_ANNOUNCE_INTERVAL_SECONDS / 60);
    }
    return clampAnnounceIntervalMinutes(Math.round(s / 60));
}

const HOST_RATE_LIMIT_MIN = 1;
const HOST_RATE_LIMIT_MAX = 10000;
const HOST_RATE_LIMIT_DEFAULT = 240;

function clampHostRateLimit(value) {
    const n = Number.parseInt(String(value ?? ""), 10);
    if (!Number.isFinite(n)) {
        return HOST_RATE_LIMIT_DEFAULT;
    }
    return Math.max(HOST_RATE_LIMIT_MIN, Math.min(HOST_RATE_LIMIT_MAX, n));
}

import { useTranslateUi } from "../../js/localeLoader.js";
import { onBeforeRouteLeave } from "vue-router";

defineOptions({ name: "RelayChatPage" });

const props = defineProps({
    hubHash: { type: String, default: null },
    room: { type: String, default: null },
});

const t = useTranslateUi();
const instance = getCurrentInstance();
function resolveRoute() {
    return instance?.proxy?.$route ?? { query: {}, meta: {}, name: undefined };
}
function resolveRouter() {
    return instance?.proxy?.$router;
}

let exposedSetupState = null;

let _composerOverlayObserver = null;
let _suppressRelayLayoutPersist = true;
let _hubRefreshTimer = null;
let _readMarkTimers = null;
let _viewBeforeRoomOpen = null;

const composerInput = ref(null);
const composerOverlay = ref(null);
const messageListVirtual = ref(null);
const messageList = ref(null);

const btnPrimary = ref(BTN_PRIMARY);
const btnSecondary = ref(BTN_SECONDARY);
const btnIcon = ref(BTN_ICON);
const btnIconSm = ref(BTN_ICON_SM);
const btnDanger = ref(BTN_DANGER);
const btnDangerSm = ref(BTN_DANGER_SM);
const tabs = ref([
    { id: "chat", label: "relay_chat.tab_connect", icon: "forum" },
    { id: "discovery", label: "relay_chat.tab_discovery", icon: "radar" },
    { id: "host", label: "relay_chat.tab_host", icon: "server-network" },
    { id: "bots", label: "relay_chat.tab_bots", icon: "robot" },
    { id: "search", label: "relay_chat.tab_search", icon: "magnify" },
]);
const view = ref("chat");
const tabOrder = ref(null);
const dragTabIndex = ref(null);
const dragOverTabIndex = ref(null);
const discovered = ref([]);
const discoverySearch = ref("");
const discoverySearchTimer = ref(null);
const discoveryLoading = ref(false);
const serverHubs = ref([]);
const roomForms = ref({});
const announceSliderPosMax = ref(ANNOUNCE_SLIDER_POS_MAX);
const showCreateHub = ref(false);
const createHubForm = ref({
    name: "",
    greeting: "",
    announce: true,
    announce_interval_seconds: DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
});
const createAnnounceIntervalDraft = ref(null);
const showHostHubSettings = ref(false);
const hostHubSettingsId = ref(null);
const hostHubSettingsForm = ref({
    name: "",
    announce: true,
    announce_interval_seconds: DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
});
const hostAnnounceIntervalDraft = ref(null);
const hubs = ref([]);
const selectedHubHash = ref(null);
const selectedRoom = ref(null);
const expandedHubs = ref({});
const availableRoomsExpanded = ref({});
const availableRoomsRefreshing = ref({});
const hostUptimeTick = ref(0);
const hostUptimeAnchorMs = ref(0);
const hostUptimeTimer = ref(null);
const relaySidebarCollapsed = ref(loadFeatureSidebarCollapsed("relayChat") ?? false);
const relaySidebarWidthPx = ref(null);
const relaySidebarDragging = ref(false);
const smUp = ref(false);
const smMq = ref(null);
const showMembers = ref(false);
const showSearch = ref(false);
const messageSearch = ref("");
const membersSearch = ref("");
const memberDmLoadingHash = ref(null);
const dragHubIndex = ref(null);
const dragRoomHubHash = ref(null);
const dragRoomIndex = ref(null);
const sidebarMenu = ref({
    show: false,
    x: 0,
    y: 0,
    hub: null,
    room: null,
});
const messageMenu = ref({
    show: false,
    x: 0,
    y: 0,
    msg: null,
});
const translationPacks = ref([]);
const messageTranslations = ref({});
const translateTargetBarOpen = ref(false);
const translateTargetModalValue = ref("");
const translateTargetModalContext = ref(null);
const isTranslateTargetModalWorking = ref(false);
const isTranslatingComposer = ref(false);
const relayTranslateAuto = ref(false);
const bubbleTranslateBarIgnoreOutsideUntil = ref(0);
const members = ref([]);
const composer = ref("");
const replyTarget = ref(null);
const sending = ref(false);
const composerOverlayHeight = ref(72);
const relayAtBottom = ref(true);
const newMessagesBelow = ref(0);
const nickCycle = ref(null);
const deliveryFailToasted = ref(new Set());
const unreadDividerSeq = ref(null);
const ignoredPeers = ref([]);
const highlightWords = ref([]);
const hideJoinPart = ref(false);
const showDuplicateCount = ref(true);
const relayPrefsLoadedKey = ref("");
const unwatchRelayIdentity = ref(null);
const applyingOptionsToAllHubs = ref(false);
const localMentionRooms = ref(new Map());
const showChatPrefs = ref(false);
const highlightWordDraft = ref("");
const joinRoomForms = ref({});
const removedHubHashes = ref({});
const removedRoomKeys = ref({});
const hubsLoaded = ref(false);
const badKeyPromptInFlight = ref(null);
const showAddHub = ref(false);
const addHubAdvancedOpen = ref(false);
const addHubForm = ref({
    hub_hash: "",
    name: "",
    dest_name: "",
});
const showSettings = ref(false);
const showIconPicker = ref(false);
const settingsHubHash = ref(null);
const settingsForm = ref({
    auto_reconnect: true,
    auto_list: true,
    auto_who: false,
    nick: "",
    custom_name: "",
    default_name: "",
    has_custom_name: false,
    hub_icon: null,
});
const hostModeration = ref({
    hub: null,
    tab: "rooms",
    room: null,
});

const {
    messages,
    messageTimelineCache,
    messageTimelineCacheSignature,
    hasMorePrevious,
    isLoadingPrevious,
    loadPreviousInFlight,
    roomSelectSequence,
    expandedPresenceGroups,
    tailTrimmed,
    reloadingLatest,
    messageTimeline,
    oldestLoadedSeq,
    loadPreviousMessages,
    pushLiveMessage,
    onMessagesScroll,
    timelineEntryKey,
    isPresenceGroupExpanded,
    togglePresenceGroup,
    formatPresenceGroupSummary,
} = useRelayMessageTimeline({
    getSelectedHubHash: () => selectedHubHash.value,
    getSelectedRoom: () => selectedRoom.value,
    getMessagesScrollElement: () => (exposedSetupState?.getMessagesScrollElement ?? getMessagesScrollElement)(),
    encodeRoom: (room) => (exposedSetupState?.encodeRoom ?? encodeRoom)(room),
    prependTimelineCache: (msgs) =>
        (exposedSetupState?._prependMessageTimelineCache ?? _prependMessageTimelineCache)(msgs),
    reloadLatest: () => (exposedSetupState?.selectRoom ?? selectRoom)(selectedHubHash.value, selectedRoom.value),
    excludeMessage: (msg) => (exposedSetupState?.isIgnoredMsg ?? isIgnoredMsg)(msg),
    decorateMessages: (msgs) => (exposedSetupState?.applyLocalHighlightFlags ?? applyLocalHighlightFlags)(msgs),
    buildTimelineOptions: () => ({
        hideJoinPart: hideJoinPart.value === true,
        unreadBeforeSeq: unreadDividerSeq.value ?? null,
    }),
    onScrollState: (_el, distanceToBottom) =>
        (exposedSetupState?._onMessagesScrollState ?? _onMessagesScrollState)(distanceToBottom),
    onOlderPage: (msgs) => (exposedSetupState?.onRelayOlderMessages ?? onRelayOlderMessages)(msgs),
    t: (...args) => t(...args),
});

const { lastDraftIdentityKey, loadDraft, saveDraft, identityScope } = useMessageDrafts({
    getIdentityKey: () => (exposedSetupState?._draftIdentityKey ?? _draftIdentityKey)(),
    getNewMessageText: () => composer.value ?? "",
    setDraftText: (text) => {
        composer.value = text;
    },
    onError: () => ToastUtils.warning(t("app.sync_error_generic")),
});

const relayChatPageSelf = createRelayChatPageSelfProxy(
    () => exposedSetupState ?? instance?.setupState ?? null,
    () => instance?.exposed ?? null,
    () => instance?.proxy ?? null
);

// Underscore-prefixed names are reserved on setup() returns, so the
// timeline cache helpers stay here. Their state lives in
// useRelayMessageTimeline and resolves through this.
function _invalidateMessageTimelineCache() {
    messageTimelineCache.value = null;
    messageTimelineCacheSignature.value = "";
}
function _rebuildMessageTimelineCache() {
    messageTimelineCache.value = buildRelayMessageTimeline(messages.value, {
        hideJoinPart: hideJoinPart.value,
        unreadBeforeSeq: unreadDividerSeq.value,
    });
    messageTimelineCacheSignature.value = relayMessageTimelineSignature(messages.value);
}
function _prependMessageTimelineCache(prependedMessages) {
    if (!prependedMessages?.length) {
        return;
    }
    if (messageTimelineCache.value !== null) {
        messageTimelineCache.value = prependRelayMessageTimeline(messageTimelineCache.value, prependedMessages, {
            hideJoinPart: hideJoinPart.value,
            unreadBeforeSeq: unreadDividerSeq.value,
        });
        messageTimelineCacheSignature.value = relayMessageTimelineSignature(messages.value);
    } else {
        (exposedSetupState?._rebuildMessageTimelineCache ?? _rebuildMessageTimelineCache)();
    }
}
function _onMessagesScrollState(distanceToBottom) {
    const near = distanceToBottom <= RELAY_NEAR_BOTTOM_PX;
    relayAtBottom.value = near;
    if (near) {
        newMessagesBelow.value = 0;
    }
}
function _draftIdentityKey() {
    const hash = useConfigStore().config?.identity_hash || "";
    return typeof hash === "string" && hash ? hash : "_";
}
function _relayDraftKey(hubHash, room) {
    return `${hubHash || ""}/${room || ""}`;
}
// Identity captured at load/switch time wins over live config so a
// deferred save cannot write one identity's state into another's
// localStorage bucket.
function _scopedIdentityKey() {
    return lastDraftIdentityKey.value || (exposedSetupState?._draftIdentityKey ?? _draftIdentityKey)();
}
function saveCurrentRoomDraft() {
    if (!selectedHubHash.value || !selectedRoom.value) {
        return;
    }
    saveDraft(
        (exposedSetupState?._relayDraftKey ?? _relayDraftKey)(selectedHubHash.value, selectedRoom.value),
        (exposedSetupState?._scopedIdentityKey ?? _scopedIdentityKey)()
    );
}
function loadRelayPrefs() {
    const key = (exposedSetupState?._scopedIdentityKey ?? _scopedIdentityKey)();
    // Lock the resolved bucket into the identity scope so deferred
    // writes keep landing in the bucket these prefs were read from.
    identityScope?.beginIdentity?.(key);
    relayPrefsLoadedKey.value = key;
    const prefs = loadRelayPrefsFromStore(key);
    ignoredPeers.value = prefs.ignored;
    highlightWords.value = prefs.highlightWords;
    hideJoinPart.value = prefs.hideJoinPart === true;
    showDuplicateCount.value = prefs.showDuplicateCount !== false;
}
function persistRelayPrefs() {
    saveRelayPrefs((exposedSetupState?._scopedIdentityKey ?? _scopedIdentityKey)(), {
        ignored: ignoredPeers.value,
        highlightWords: highlightWords.value,
        hideJoinPart: hideJoinPart.value,
        showDuplicateCount: showDuplicateCount.value,
    });
}
function isHiddenPresenceMessage(msg) {
    return hideJoinPart.value && isRelayPeerJoinPartMessage(msg);
}
function setHideJoinPart(value) {
    hideJoinPart.value = value === true;
    (exposedSetupState?.persistRelayPrefs ?? persistRelayPrefs)();
    (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
}
function showDupCount(msg) {
    return showDuplicateCount.value === true && Number(msg?.dup_count) > 1;
}
function setShowDuplicateCount(value) {
    showDuplicateCount.value = value !== false;
    (exposedSetupState?.persistRelayPrefs ?? persistRelayPrefs)();
}
function isOwnRelayMessage(msg) {
    const own = useConfigStore().config?.identity_hash;
    return Boolean(own && typeof msg?.src === "string" && msg.src.toLowerCase() === String(own).toLowerCase());
}
function isIgnoredMsg(msg) {
    return isIgnoredRelayMessage(msg, ignoredPeers.value, useConfigStore().config?.identity_hash || "");
}
function isIgnoredAuthor(msg) {
    if (!msg) {
        return false;
    }
    return ignoredPeers.value.some((entry) => relayPrefsEqualIgnored(entry, msg));
}
function canIgnoreMessageAuthor(msg) {
    if (!msg || (msg.kind !== "msg" && msg.kind !== "action")) {
        return false;
    }
    if ((exposedSetupState?.isOwnRelayMessage ?? isOwnRelayMessage)(msg)) {
        return false;
    }
    return Boolean(
        (typeof msg.src === "string" && msg.src.trim()) || (exposedSetupState?.displayName ?? displayName)(msg)
    );
}
function purgeIgnoredMessages() {
    const kept = messages.value.filter((m) => !(exposedSetupState?.isIgnoredMsg ?? isIgnoredMsg)(m));
    if (kept.length !== messages.value.length) {
        messages.value = kept;
        (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
    }
}
async function toggleIgnoreFromMenu() {
    const msg = messageMenu.value.msg;
    (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
    if (!(exposedSetupState?.canIgnoreMessageAuthor ?? canIgnoreMessageAuthor)(msg)) {
        return;
    }
    const name = (exposedSetupState?.displayName ?? displayName)(msg);
    if ((exposedSetupState?.isIgnoredAuthor ?? isIgnoredAuthor)(msg)) {
        await (exposedSetupState?.removeIgnoredPeerForMessage ?? removeIgnoredPeerForMessage)(msg);
        return;
    }
    const entry = {
        hash: typeof msg.src === "string" ? msg.src.trim().toLowerCase() : "",
        name: typeof msg.nick === "string" && msg.nick.trim() ? msg.nick.trim() : name,
    };
    const dupe = ignoredPeers.value.some(
        (p) =>
            (entry.hash && p.hash === entry.hash) || (entry.name && p.name.toLowerCase() === entry.name.toLowerCase())
    );
    if (!dupe) {
        ignoredPeers.value = [...ignoredPeers.value, entry];
        (exposedSetupState?.persistRelayPrefs ?? persistRelayPrefs)();
    }
    (exposedSetupState?.purgeIgnoredMessages ?? purgeIgnoredMessages)();
    ToastUtils.info(t("relay_chat.ignore_added", { name }));
}
async function removeIgnoredPeerForMessage(msg) {
    const name = (exposedSetupState?.displayName ?? displayName)(msg);
    ignoredPeers.value = ignoredPeers.value.filter((p) => !relayPrefsEqualIgnored(p, msg));
    (exposedSetupState?.persistRelayPrefs ?? persistRelayPrefs)();
    ToastUtils.info(t("relay_chat.ignore_removed", { name }));
    await (exposedSetupState?.softResyncOpenRoom ?? softResyncOpenRoom)();
}
async function removeIgnoredPeer(peer) {
    ignoredPeers.value = ignoredPeers.value.filter((p) => p !== peer);
    (exposedSetupState?.persistRelayPrefs ?? persistRelayPrefs)();
    await (exposedSetupState?.softResyncOpenRoom ?? softResyncOpenRoom)();
}
function openChatPrefs() {
    highlightWordDraft.value = "";
    showChatPrefs.value = true;
}
function addHighlightWord() {
    const word = normalizeHighlightWordInput(highlightWordDraft.value);
    if (!word) {
        return;
    }
    const exists = highlightWords.value.some((w) => w.toLowerCase() === word.toLowerCase());
    if (!exists) {
        highlightWords.value = [...highlightWords.value, word];
        (exposedSetupState?.persistRelayPrefs ?? persistRelayPrefs)();
        (exposedSetupState?.refreshHighlightFlags ?? refreshHighlightFlags)();
    }
    highlightWordDraft.value = "";
}
function removeHighlightWord(word) {
    highlightWords.value = highlightWords.value.filter((w) => w !== word);
    (exposedSetupState?.persistRelayPrefs ?? persistRelayPrefs)();
    (exposedSetupState?.refreshHighlightFlags ?? refreshHighlightFlags)();
}
function matchesHighlightWords(text) {
    return relayTextMatchesWords(text, highlightWords.value);
}
function applyLocalHighlightFlags(msgs) {
    if (!highlightWords.value.length || !Array.isArray(msgs)) {
        return;
    }
    for (const msg of msgs) {
        if (!msg || (msg.kind !== "msg" && msg.kind !== "action") || msg.mention) {
            continue;
        }
        if (
            (exposedSetupState?.isOwnRelayMessage ?? isOwnRelayMessage)(msg) ||
            (exposedSetupState?.isIgnoredMsg ?? isIgnoredMsg)(msg)
        ) {
            continue;
        }
        if ((exposedSetupState?.matchesHighlightWords ?? matchesHighlightWords)(msg.text)) {
            msg.mention = true;
            // Track locally set flags so removing a word can undo them
            // without touching server-side mention flags.
            msg.localMention = true;
        }
    }
}
function clearLocalHighlightFlags(msgs) {
    if (!Array.isArray(msgs)) {
        return;
    }
    for (const msg of msgs) {
        if (msg?.localMention) {
            msg.mention = false;
            delete msg.localMention;
        }
    }
}
function refreshHighlightFlags() {
    (exposedSetupState?.clearLocalHighlightFlags ?? clearLocalHighlightFlags)(messages.value);
    (exposedSetupState?.applyLocalHighlightFlags ?? applyLocalHighlightFlags)(messages.value);
}
function shouldBumpRoomMention(msg) {
    if (!msg || (msg.kind !== "msg" && msg.kind !== "action") || msg.mention) {
        return false;
    }
    if (
        (exposedSetupState?.isOwnRelayMessage ?? isOwnRelayMessage)(msg) ||
        (exposedSetupState?.isIgnoredMsg ?? isIgnoredMsg)(msg)
    ) {
        return false;
    }
    return (exposedSetupState?.matchesHighlightWords ?? matchesHighlightWords)(msg.text);
}
function flagLocalRoomMention(hubHash, room) {
    if (!hubHash || !room) {
        return;
    }
    let rooms = localMentionRooms.value.get(hubHash);
    if (!rooms) {
        rooms = new Set();
        localMentionRooms.value.set(hubHash, rooms);
    }
    rooms.add(room);
    (exposedSetupState?.applyLocalMentionRooms ?? applyLocalMentionRooms)();
}
function applyLocalMentionRooms() {
    // Custom highlight words are client-side, so the server never sets
    // mention_rooms for them. Reapply our local flags after every hub
    // refresh or the next fetchHubs response would silently drop them.
    for (const [hubHash, rooms] of localMentionRooms.value) {
        const hub = hubs.value.find((h) => h.hub_hash === hubHash);
        if (!hub) {
            continue;
        }
        if (!Array.isArray(hub.mention_rooms)) {
            hub.mention_rooms = [];
        }
        for (const room of rooms) {
            if (!hub.mention_rooms.includes(room)) {
                hub.mention_rooms = [...hub.mention_rooms, room];
            }
        }
    }
    (exposedSetupState?.updateUnreadBadge ?? updateUnreadBadge)();
}
function clearLocalRoomMentionFlag(hubHash, room) {
    const rooms = localMentionRooms.value.get(hubHash);
    if (rooms) {
        rooms.delete(room);
        if (rooms.size === 0) {
            localMentionRooms.value.delete(hubHash);
        }
    }
}
function onIdentitySwitched(json) {
    // Invalidate in-flight selectRoom/softResync work first so a stale
    // response cannot merge old-identity messages, POST a read receipt
    // as the new identity, or overwrite the saved layout.
    roomSelectSequence.value += 1;
    (exposedSetupState?.saveCurrentRoomDraft ?? saveCurrentRoomDraft)();
    lastDraftIdentityKey.value =
        typeof json?.identity_hash === "string" && json.identity_hash
            ? json.identity_hash
            : (exposedSetupState?._draftIdentityKey ?? _draftIdentityKey)();
    hubs.value = [];
    serverHubs.value = [];
    discovered.value = [];
    messages.value = [];
    (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
    members.value = [];
    selectedHubHash.value = null;
    selectedRoom.value = null;
    _viewBeforeRoomOpen = null;
    messageTranslations.value = {};
    composer.value = "";
    nickCycle.value = null;
    relayAtBottom.value = true;
    newMessagesBelow.value = 0;
    localMentionRooms.value = new Map();
    (exposedSetupState?.loadRelayPrefs ?? loadRelayPrefs)();
    expandedHubs.value = {};
    availableRoomsExpanded.value = {};
    availableRoomsRefreshing.value = {};
    expandedPresenceGroups.value = {};
    // Modal, menu, and form state still points at the old
    // identity's hubs and rooms. Close it all so nothing acts on
    // stale ids.
    sidebarMenu.value = { show: false, x: 0, y: 0, hub: null, room: null };
    messageMenu.value = { show: false, x: 0, y: 0, msg: null };
    joinRoomForms.value = {};
    removedHubHashes.value = {};
    removedRoomKeys.value = {};
    hubsLoaded.value = false;
    badKeyPromptInFlight.value = null;
    roomForms.value = {};
    showMembers.value = false;
    showSearch.value = false;
    membersSearch.value = "";
    messageSearch.value = "";
    showAddHub.value = false;
    showCreateHub.value = false;
    showHostHubSettings.value = false;
    hostHubSettingsId.value = null;
    showSettings.value = false;
    settingsHubHash.value = null;
    showChatPrefs.value = false;
    showIconPicker.value = false;
    hostModeration.value = { hub: null, tab: "rooms", room: null };
    useUnreadStore().relayChatUnreadCount = 0;
    // The null writes above queue watcher persists that would
    // overwrite the stored layout with an empty one. Layout
    // persist is scoped per identity now. Suppress it until the
    // teardown watchers have flushed.
    _suppressRelayLayoutPersist = true;
    (exposedSetupState?.fetchHubs ?? fetchHubs)().then(() => {
        try {
            (exposedSetupState?.restoreRelayLayout ?? restoreRelayLayout)();
        } finally {
            _suppressRelayLayoutPersist = false;
        }
    });
    (exposedSetupState?.fetchServers ?? fetchServers)();
    if (!isPopoutMode.value) {
        (exposedSetupState?.fetchDiscovered ?? fetchDiscovered)();
    }
}
async function onWebsocketReconnected() {
    await (exposedSetupState?.fetchHubs ?? fetchHubs)();
    await (exposedSetupState?.fetchServers ?? fetchServers)();
    if (!isPopoutMode.value) {
        await (exposedSetupState?.fetchDiscovered ?? fetchDiscovered)();
    }
    if (selectedHubHash.value && selectedRoom.value) {
        await (exposedSetupState?.softResyncOpenRoom ?? softResyncOpenRoom)();
    }
}
async function softResyncOpenRoom() {
    const hubHash = selectedHubHash.value;
    const room = selectedRoom.value;
    if (!hubHash || !room || (exposedSetupState?.isRoomGone ?? isRoomGone)(hubHash, room)) {
        return;
    }
    const seq = roomSelectSequence.value;
    try {
        const response = await rrcApi.getHubsRoomsMessages(
            hubHash,
            (exposedSetupState?.encodeRoom ?? encodeRoom)(room),
            {
                params: { limit: RELAY_MESSAGES_INITIAL_PAGE_SIZE },
            }
        );
        if (seq !== roomSelectSequence.value || hubHash !== selectedHubHash.value || room !== selectedRoom.value) {
            return;
        }
        const loaded = (response.data?.messages || []).filter(
            (m) => !(exposedSetupState?.isIgnoredMsg ?? isIgnoredMsg)(m)
        );
        // Existing messages must be the base: older pages already
        // loaded sit before the newest page, and merge appends
        // extras at the end. Reversing the args scrambles the room.
        messages.value = mergeRelayMessages(messages.value, loaded);
        (exposedSetupState?.applyLocalHighlightFlags ?? applyLocalHighlightFlags)(messages.value);
        (exposedSetupState?._rebuildMessageTimelineCache ?? _rebuildMessageTimelineCache)();
        if (Array.isArray(response.data?.members)) {
            members.value = response.data.members;
        } else {
            await (exposedSetupState?.refreshMembers ?? refreshMembers)();
        }
        if (typeof response.data?.has_more === "boolean") {
            hasMorePrevious.value = Boolean(response.data.has_more);
        }
        (exposedSetupState?.scrollToBottom ?? scrollToBottom)();
    } catch {
        // best-effort REST catch-up after live gap
    }
}
function selectView(nextView) {
    if (nextView !== "host") {
        (exposedSetupState?.closeHostModeration ?? closeHostModeration)();
    }
    view.value = nextView;
    (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
    if (nextView === "discovery") {
        (exposedSetupState?.fetchDiscovered ?? fetchDiscovered)();
    } else if (nextView === "host") {
        (exposedSetupState?.fetchServers ?? fetchServers)();
    }
}
function onTabDragStart(index, event) {
    dragTabIndex.value = index;
    if (event?.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", String(index));
    }
}
function onTabDragOver(index) {
    if (dragTabIndex.value == null) {
        return;
    }
    dragOverTabIndex.value = index;
}
function onTabDrop(index) {
    if (dragTabIndex.value == null || index === dragTabIndex.value) {
        return;
    }
    const order = orderedTabs.value.map((t) => t.id);
    const [moved] = order.splice(dragTabIndex.value, 1);
    order.splice(index, 0, moved);
    tabOrder.value = order;
    (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
    (exposedSetupState?.onTabDragEnd ?? onTabDragEnd)();
}
function onTabDragEnd() {
    dragTabIndex.value = null;
    dragOverTabIndex.value = null;
}
function persistRelayLayout() {
    if (isPopoutMode.value || _suppressRelayLayoutPersist) {
        return;
    }
    saveRelayLayout((exposedSetupState?._scopedIdentityKey ?? _scopedIdentityKey)(), {
        view: view.value,
        selectedHubHash: selectedHubHash.value,
        selectedRoom: selectedRoom.value,
        expandedHubs: { ...expandedHubs.value },
        availableRoomsExpanded: { ...availableRoomsExpanded.value },
        relaySidebarCollapsed: relaySidebarCollapsed.value,
        relaySidebarWidthPx: relaySidebarWidthPx.value,
        tabOrder: tabOrder.value,
    });
}
function restoreRelayLayout() {
    if (isPopoutMode.value) {
        return;
    }
    const saved = loadRelayLayout((exposedSetupState?._scopedIdentityKey ?? _scopedIdentityKey)());
    if (!saved) {
        (exposedSetupState?.selectDefaultRoom ?? selectDefaultRoom)();
        return;
    }
    if (["chat", "discovery", "host", "bots", "search"].includes(saved.view)) {
        view.value = saved.view;
    }
    if (typeof saved.relaySidebarCollapsed === "boolean") {
        relaySidebarCollapsed.value = saved.relaySidebarCollapsed;
    }
    if (typeof saved.relaySidebarWidthPx === "number" && saved.relaySidebarWidthPx > 0) {
        relaySidebarWidthPx.value = saved.relaySidebarWidthPx;
    }
    if (Array.isArray(saved.tabOrder)) {
        tabOrder.value = saved.tabOrder;
    }
    if (saved.expandedHubs && typeof saved.expandedHubs === "object") {
        expandedHubs.value = { ...saved.expandedHubs };
    }
    if (saved.availableRoomsExpanded && typeof saved.availableRoomsExpanded === "object") {
        availableRoomsExpanded.value = { ...saved.availableRoomsExpanded };
    }
    if (saved.selectedHubHash && hubs.value.some((h) => h.hub_hash === saved.selectedHubHash)) {
        (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(saved.selectedHubHash);
        expandedHubs.value[saved.selectedHubHash] = true;
        const hub = hubs.value.find((h) => h.hub_hash === saved.selectedHubHash);
        const rooms = hub ? (exposedSetupState?.orderedRoomsFor ?? orderedRoomsFor)(hub) : [];
        if (saved.selectedRoom && rooms.includes(saved.selectedRoom)) {
            (exposedSetupState?.selectRoom ?? selectRoom)(saved.selectedHubHash, saved.selectedRoom);
        } else if (rooms.length > 0) {
            (exposedSetupState?.selectRoom ?? selectRoom)(saved.selectedHubHash, rooms[0]);
        }
    } else {
        (exposedSetupState?.selectDefaultRoom ?? selectDefaultRoom)();
    }
}
function selectDefaultRoom() {
    // Land on the first room of the selected hub so a fresh layout
    // (or one whose hub is gone) opens a usable view instead of an
    // empty pane.
    if (selectedRoom.value) {
        return;
    }
    const hub = hubs.value.find((h) => h.hub_hash === selectedHubHash.value) || hubs.value[0];
    if (!hub) {
        return;
    }
    const rooms = (exposedSetupState?.orderedRoomsFor ?? orderedRoomsFor)(hub);
    if (rooms.length === 0) {
        return;
    }
    (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(hub.hub_hash);
    expandedHubs.value[hub.hub_hash] = true;
    (exposedSetupState?.selectRoom ?? selectRoom)(hub.hub_hash, rooms[0]);
}
function orderedRoomsFor(hub) {
    if (!hub || !Array.isArray(hub.known_rooms)) {
        return [];
    }
    return hub.known_rooms;
}
function availableRoomsFor(hub) {
    return unjoinedAvailableRooms(
        hub?.available_rooms,
        (exposedSetupState?.orderedRoomsFor ?? orderedRoomsFor)(hub),
        hub?.available_keyed_rooms
    );
}
function onCollapsedHubClick(hub) {
    const rooms = (exposedSetupState?.orderedRoomsFor ?? orderedRoomsFor)(hub);
    (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(hub.hub_hash);
    expandedHubs.value[hub.hub_hash] = true;
    if (rooms.length > 0) {
        (exposedSetupState?.selectRoom ?? selectRoom)(hub.hub_hash, rooms[0]);
    }
}
// Every hub assignment goes through here so a hub switch always
// closes the open room: messages and members belong to the old
// hub, and sendMessage would otherwise post into a same-named
// room on the new hub. The draft is saved under the old hub/room
// key before the hash moves.
function _setSelectedHub(hubHash) {
    if (hubHash === selectedHubHash.value) {
        return;
    }
    (exposedSetupState?.saveCurrentRoomDraft ?? saveCurrentRoomDraft)();
    selectedHubHash.value = hubHash;
    selectedRoom.value = null;
    messages.value = [];
    (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
    members.value = [];
    hasMorePrevious.value = false;
    expandedPresenceGroups.value = {};
    composer.value = "";
    nickCycle.value = null;
    relayAtBottom.value = true;
    newMessagesBelow.value = 0;
    (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
    (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
}
function isExpanded(hubHash) {
    return !!expandedHubs.value[hubHash];
}
function toggleHub(hubHash) {
    (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(hubHash);
    expandedHubs.value[hubHash] = !expandedHubs.value[hubHash];
    (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
}
function isAvailableRoomsExpanded(hubHash) {
    return availableRoomsExpanded.value[hubHash] !== false;
}
function toggleAvailableRooms(hubHash) {
    availableRoomsExpanded.value[hubHash] = !(exposedSetupState?.isAvailableRoomsExpanded ?? isAvailableRoomsExpanded)(
        hubHash
    );
    (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
}
function isRefreshingAvailableRooms(hubHash) {
    return !!availableRoomsRefreshing.value[hubHash];
}
async function refreshAvailableRooms(hub) {
    if (
        !hub?.hub_hash ||
        !hub.connected ||
        (exposedSetupState?.isRefreshingAvailableRooms ?? isRefreshingAvailableRooms)(hub.hub_hash)
    ) {
        return;
    }
    availableRoomsRefreshing.value = {
        ...availableRoomsRefreshing.value,
        [hub.hub_hash]: true,
    };
    try {
        await window.api.post(apiPath(`/rrc/hubs/${hub.hub_hash}/rooms/list`));
        ToastUtils.info(t("relay_chat.rooms_list_requested"));
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    } finally {
        const next = { ...availableRoomsRefreshing.value };
        delete next[hub.hub_hash];
        availableRoomsRefreshing.value = next;
    }
}
function hostedHubUptimeSeconds(hub) {
    void hostUptimeTick.value;
    if (!hub?.running) {
        return 0;
    }
    const base = Number(hub.uptime_seconds);
    if (!Number.isFinite(base) || base < 0) {
        return 0;
    }
    if (!hostUptimeAnchorMs.value) {
        return Math.floor(base);
    }
    return Math.floor(base + (Date.now() - hostUptimeAnchorMs.value) / 1000);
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
function onCreateAnnounceIntervalSlider(event) {
    const minutes = announceSliderPosToMinutes(event?.target?.value);
    createHubForm.value.announce_interval_seconds = minutes * 60;
    createAnnounceIntervalDraft.value = null;
}
function onCreateAnnounceIntervalFocus() {
    createAnnounceIntervalDraft.value = formatAnnounceIntervalMinutes(createAnnounceIntervalMinutes.value);
}
function onCreateAnnounceIntervalInput(event) {
    const raw = String(event?.target?.value ?? "");
    createAnnounceIntervalDraft.value = raw;
    if (raw.trim() === "") {
        return;
    }
    const minutes = parseAnnounceIntervalMinutes(raw);
    if (minutes != null) {
        createHubForm.value.announce_interval_seconds = clampAnnounceIntervalMinutes(minutes) * 60;
    }
}
function onCreateAnnounceIntervalBlur() {
    const parsed = parseAnnounceIntervalMinutes(createAnnounceIntervalDraft.value);
    const minutes = clampAnnounceIntervalMinutes(parsed ?? createAnnounceIntervalMinutes.value);
    createHubForm.value.announce_interval_seconds = minutes * 60;
    createAnnounceIntervalDraft.value = null;
}
function onHostAnnounceIntervalSlider(event) {
    const minutes = announceSliderPosToMinutes(event?.target?.value);
    hostHubSettingsForm.value.announce_interval_seconds = minutes * 60;
    hostAnnounceIntervalDraft.value = null;
}
function onHostAnnounceIntervalFocus() {
    hostAnnounceIntervalDraft.value = formatAnnounceIntervalMinutes(hostAnnounceIntervalMinutes.value);
}
function onHostAnnounceIntervalInput(event) {
    const raw = String(event?.target?.value ?? "");
    hostAnnounceIntervalDraft.value = raw;
    if (raw.trim() === "") {
        return;
    }
    const minutes = parseAnnounceIntervalMinutes(raw);
    if (minutes != null) {
        hostHubSettingsForm.value.announce_interval_seconds = clampAnnounceIntervalMinutes(minutes) * 60;
    }
}
function onHostAnnounceIntervalBlur() {
    const parsed = parseAnnounceIntervalMinutes(hostAnnounceIntervalDraft.value);
    const minutes = clampAnnounceIntervalMinutes(parsed ?? hostAnnounceIntervalMinutes.value);
    hostHubSettingsForm.value.announce_interval_seconds = minutes * 60;
    hostAnnounceIntervalDraft.value = null;
}
function openHostHubSettings(hub) {
    hostHubSettingsId.value = hub.id;
    hostHubSettingsForm.value = {
        name: hub.name || "",
        announce: hub.announce !== false,
        announce_interval_seconds: resolveAnnounceIntervalSeconds(hub.announce_interval_seconds),
        rate_limit_msgs_per_minute: clampHostRateLimit(hub.rate_limit_msgs_per_minute),
    };
    hostAnnounceIntervalDraft.value = null;
    showHostHubSettings.value = true;
}
async function saveHostHubSettings() {
    if (!hostHubSettingsId.value) {
        return;
    }
    try {
        await window.api.patch(apiPath(`/rrc/servers/${hostHubSettingsId.value}`), {
            name: hostHubSettingsForm.value.name.trim() || undefined,
            announce: hostHubSettingsForm.value.announce,
            announce_interval_seconds: hostHubSettingsForm.value.announce_interval_seconds,
            rate_limit_msgs_per_minute: clampHostRateLimit(hostHubSettingsForm.value.rate_limit_msgs_per_minute),
        });
        showHostHubSettings.value = false;
        ToastUtils.success(t("relay_chat.settings_saved"));
        await (exposedSetupState?.fetchServers ?? fetchServers)();
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}
function hasCapability(name) {
    return useConfigStore().hasCapability(name);
}
function onSidebarResizeStart(e) {
    const startX = e.touches ? e.touches[0].clientX : e.clientX;
    const startWidth =
        relaySidebarWidthPx.value ||
        getCurrentInstance()?.proxy?.$el?.querySelector(".flex-col.shrink-0")?.offsetWidth ||
        288;
    relaySidebarDragging.value = true;

    const onMove = (ev) => {
        const x = ev.touches ? ev.touches[0].clientX : ev.clientX;
        const next = Math.max(200, Math.min(600, startWidth + (x - startX)));
        relaySidebarWidthPx.value = Math.round(next);
    };
    const onEnd = () => {
        relaySidebarDragging.value = false;
        (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onEnd);
        window.removeEventListener("touchmove", onMove);
        window.removeEventListener("touchend", onEnd);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onEnd);
    window.addEventListener("touchmove", onMove);
    window.addEventListener("touchend", onEnd);
    e.preventDefault();
}
function statusLabel(status) {
    switch (status) {
        case 1:
            return t("relay_chat.status_connecting");
        case 2:
            return t("relay_chat.status_connected");
        case 3:
            return t("relay_chat.status_failed");
        default:
            return t("relay_chat.status_disconnected");
    }
}
function statusTextColor(status) {
    if (status === 2) {
        return "text-sem-success";
    }
    if (status === 3) {
        return "text-sem-danger";
    }
    return "text-sem-fg-muted";
}
function statusIconColor(status) {
    if (status === 2) {
        return "text-sem-success";
    }
    if (status === 1) {
        return "text-sem-warning";
    }
    return "text-sem-danger";
}
function hubIconName(hub) {
    if (!hub) {
        return DEFAULT_RRC_HUB_ICON;
    }
    return normalizeMdiIconName(hub.hub_icon) || DEFAULT_RRC_HUB_ICON;
}
function hubDisplayName(hub) {
    if (!hub) {
        return "";
    }
    if (hub.display_name) {
        return hub.display_name;
    }
    return hub.name || "";
}
function formatUnreadBadge(count) {
    const n = Number(count) || 0;
    if (n <= 0) {
        return "";
    }
    if (n >= 1000) {
        return "999+";
    }
    return String(n);
}
function hubTotalUnread(hub) {
    if (typeof hub.total_unread === "number") {
        return hub.total_unread;
    }
    const counts = hub.unread_counts;
    if (counts && typeof counts === "object") {
        return Object.values(counts).reduce((a, b) => a + (Number(b) || 0), 0);
    }
    return hub.unread_rooms ? hub.unread_rooms.length : 0;
}
function roomUnreadCount(hub, room) {
    const counts = hub.unread_counts;
    if (counts && typeof counts === "object" && counts[room] != null) {
        return Number(counts[room]) || 0;
    }
    if (hub.unread_rooms && hub.unread_rooms.includes(room)) {
        return 1;
    }
    return 0;
}
function updateUnreadBadge() {
    useUnreadStore().relayChatUnreadCount = countRelayMentions(hubs.value);
}
function onSmMqChange() {
    smUp.value = smMq.value.matches;
}
function onHubDragStart(index, event) {
    dragHubIndex.value = index;
    if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", String(index));
    }
}
function onHubDragOver(index) {
    if (dragHubIndex.value === null || dragHubIndex.value === index) {
        return;
    }
    const hubs = [...hubs.value];
    const [moved] = hubs.splice(dragHubIndex.value, 1);
    hubs.splice(index, 0, moved);
    hubs.value = hubs;
    dragHubIndex.value = index;
}
async function onHubDrop() {
    dragHubIndex.value = null;
    try {
        await window.api.put(apiPath("/rrc/hubs/order"), {
            hub_hashes: hubs.value.map((h) => h.hub_hash),
        });
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        await (exposedSetupState?.fetchHubs ?? fetchHubs)();
    }
}
function onRoomDragStart(hub, roomIndex, event) {
    if ((exposedSetupState?.orderedRoomsFor ?? orderedRoomsFor)(hub).length <= 1) {
        return;
    }
    dragRoomHubHash.value = hub.hub_hash;
    dragRoomIndex.value = roomIndex;
    if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", String(roomIndex));
    }
}
function onRoomDragOver(hub, roomIndex) {
    if (dragRoomHubHash.value !== hub.hub_hash || dragRoomIndex.value === null) {
        return;
    }
    if (dragRoomIndex.value === roomIndex) {
        return;
    }
    const rooms = [...orderedRoomsFor(hub)];
    const [moved] = rooms.splice(dragRoomIndex.value, 1);
    rooms.splice(roomIndex, 0, moved);
    hub.known_rooms = rooms;
    dragRoomIndex.value = roomIndex;
}
async function onRoomDrop(hub) {
    if (dragRoomHubHash.value !== hub.hub_hash) {
        return;
    }
    (exposedSetupState?.onRoomDragEnd ?? onRoomDragEnd)();
    try {
        await window.api.put(apiPath(`/rrc/hubs/${hub.hub_hash}/rooms/order`), {
            room_names: (exposedSetupState?.orderedRoomsFor ?? orderedRoomsFor)(hub),
        });
        await (exposedSetupState?.fetchHubs ?? fetchHubs)();
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        await (exposedSetupState?.fetchHubs ?? fetchHubs)();
    }
}
function onRoomDragEnd() {
    dragRoomHubHash.value = null;
    dragRoomIndex.value = null;
}
function openSidebarContextMenu(event, { hub = null, room = null }) {
    if (!shouldOpenCustomContextMenu(event)) {
        return;
    }
    if (event && typeof event.preventDefault === "function") {
        event.preventDefault();
    }
    sidebarMenu.value = {
        show: true,
        x: event.clientX,
        y: event.clientY,
        hub,
        room,
    };
    (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
}
function closeSidebarMenu() {
    sidebarMenu.value.show = false;
}
function openMessageContextMenu(event, msg) {
    if (!msg || msg.kind === "system" || msg.kind === "notice" || msg.kind === "error") {
        return;
    }
    if (event && !shouldOpenCustomContextMenu(event)) {
        return;
    }
    if (event && typeof event.preventDefault === "function") {
        event.preventDefault();
    }
    messageMenu.value = {
        show: true,
        x: event.clientX,
        y: event.clientY,
        msg,
    };
    (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
}
function closeMessageMenu() {
    messageMenu.value.show = false;
}
function openAddHubFromMenu() {
    (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
    (exposedSetupState?.openAddHub ?? openAddHub)();
}
function focusJoinRoomFromMenu() {
    const hub = sidebarMenu.value.hub;
    (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
    if (!hub) {
        return;
    }
    (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(hub.hub_hash);
    expandedHubs.value[hub.hub_hash] = true;
    nextTick(() => {
        getCurrentInstance()?.proxy?.$el?.querySelector?.(`input[data-rrc-join-name="${hub.hub_hash}"]`)?.focus();
    });
}
function connectHubFromMenu() {
    const hub = sidebarMenu.value.hub;
    (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
    if (hub) {
        (exposedSetupState?.connectHub ?? connectHub)(hub);
    }
}
function disconnectHubFromMenu() {
    const hub = sidebarMenu.value.hub;
    (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
    if (hub) {
        (exposedSetupState?.disconnectHub ?? disconnectHub)(hub);
    }
}
function openSettingsFromMenu() {
    const hub = sidebarMenu.value.hub;
    (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
    if (hub) {
        (exposedSetupState?.openSettings ?? openSettings)(hub);
    }
}
function copyHubAddressFromMenu() {
    const hub = sidebarMenu.value.hub;
    (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
    if (hub?.hub_hash) {
        (exposedSetupState?.copyHash ?? copyHash)(hub.hub_hash);
    }
}
function shareHubFromMenu() {
    const hub = sidebarMenu.value.hub;
    const room = sidebarMenu.value.room;
    (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
    if (!hub) {
        return;
    }
    (exposedSetupState?.shareHubLink ?? shareHubLink)({
        hub_hash: hub.hub_hash,
        name: (exposedSetupState?.hubDisplayName ?? hubDisplayName)(hub),
        room: room || "",
        aspect: hub.dest_name || "",
    });
}
async function leaveRoomFromMenu() {
    const hub = sidebarMenu.value.hub;
    const room = sidebarMenu.value.room;
    (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
    if (!hub || !room) {
        return;
    }
    if (selectedHubHash.value === hub.hub_hash && selectedRoom.value === room) {
        await (exposedSetupState?.leaveRoom ?? leaveRoom)();
        return;
    }
    const confirmed = await DialogUtils.confirmCustom(t("relay_chat.leave_room_confirm"));
    if (!confirmed) {
        return;
    }
    removedRoomKeys.value[(exposedSetupState?.roomTrackKey ?? roomTrackKey)(hub.hub_hash, room)] = true;
    try {
        await window.api.delete(
            apiPath(`/rrc/hubs/${hub.hub_hash}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(room)}`)
        );
        ToastUtils.success(t("relay_chat.left_room"));
        await (exposedSetupState?.fetchHubs ?? fetchHubs)();
    } catch (e) {
        delete removedRoomKeys.value[(exposedSetupState?.roomTrackKey ?? roomTrackKey)(hub.hub_hash, room)];
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}
function removeHubFromMenu() {
    const hub = sidebarMenu.value.hub;
    (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
    if (hub) {
        (exposedSetupState?.removeHub ?? removeHub)(hub);
    }
}
function canQuoteMessage(msg) {
    return Boolean(msg && typeof msg.text === "string" && msg.text.trim());
}
function canMentionMessageAuthor(msg) {
    if (!msg || !selectedHub.value) {
        return false;
    }
    const name = (exposedSetupState?.displayName ?? displayName)(msg);
    return Boolean(name && msg.kind === "msg");
}
function replyWithQuoteFromMenu() {
    const msg = messageMenu.value.msg;
    (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
    if (!msg) {
        return;
    }
    replyTarget.value = {
        author: (exposedSetupState?.displayName ?? displayName)(msg),
        text: String(msg.text || ""),
    };
    nextTick(() => composerInput.value?.focus?.());
}
function mentionUserFromMenu() {
    const msg = messageMenu.value.msg;
    (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
    if (msg) {
        (exposedSetupState?.insertMention ?? insertMention)((exposedSetupState?.displayName ?? displayName)(msg));
    }
}
function copyMessageFromMenu() {
    const msg = messageMenu.value.msg;
    (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
    if (!msg?.text) {
        return;
    }
    try {
        navigator.clipboard.writeText(msg.text);
        ToastUtils.success(t("common.copied"));
    } catch {
        ToastUtils.error(t("common.failed_to_copy"));
    }
}
function canDmMessageAuthor(msg) {
    const own = useConfigStore().config?.identity_hash || "";
    return Boolean(msg && msg.src && msg.kind !== "system" && msg.src !== own);
}
async function dmUserFromMenu() {
    const msg = messageMenu.value.msg;
    (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
    if (msg?.src) {
        await (exposedSetupState?.openMemberDm ?? openMemberDm)({ hash: msg.src });
    }
}
function copyAuthorHashFromMenu() {
    const msg = messageMenu.value.msg;
    (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
    if (!msg?.src) {
        return;
    }
    try {
        navigator.clipboard.writeText(msg.src);
        ToastUtils.success(t("common.copied"));
    } catch {
        ToastUtils.error(t("common.failed_to_copy"));
    }
}
async function loadTranslationPacks() {
    try {
        const TranslationService = await loadTranslationService();
        translationPacks.value = await TranslationService.listPacks();
    } catch (e) {
        console.error("Failed to load translation packs:", e);
        translationPacks.value = [];
    }
    if (messages.value.length) {
        await (exposedSetupState?.hydrateRelayTranslationsFromCache ?? hydrateRelayTranslationsFromCache)();
    }
}
function _relayTranslationCacheScope() {
    const hub = selectedHubHash.value;
    const room = selectedRoom.value;
    if (!hub || !room) {
        return "";
    }
    return `relay:${String(hub).toLowerCase()}:${room}`;
}
function _relayTranslatePrefsKey() {
    const hub = selectedHubHash.value;
    const room = selectedRoom.value;
    if (!hub || !room) {
        return null;
    }
    return STORAGE_KEYS.RELAY_TRANSLATE_PREFS_PREFIX + String(hub).toLowerCase() + "." + encodeURIComponent(room);
}
function _readRelayTranslatePrefs() {
    const key = (exposedSetupState?._relayTranslatePrefsKey ?? _relayTranslatePrefsKey)();
    if (!key) {
        return null;
    }
    try {
        const parsed = JSON.parse(localStorage.getItem(key) || "null");
        if (parsed && typeof parsed === "object") {
            return {
                pair:
                    String(parsed.pair || "")
                        .toLowerCase()
                        .slice(0, 4) || null,
                auto: parsed.auto === true,
            };
        }
    } catch {
        /* empty */
    }
    return null;
}
function _persistRelayTranslatePrefs(pair, auto) {
    const key = (exposedSetupState?._relayTranslatePrefsKey ?? _relayTranslatePrefsKey)();
    const pairNorm = String(pair || "")
        .toLowerCase()
        .slice(0, 4);
    if (!key || pairNorm.length < 4) {
        return;
    }
    try {
        localStorage.setItem(key, JSON.stringify({ pair: pairNorm, auto: auto === true }));
    } catch {
        /* empty */
    }
}
function _persistTranslateTargetLang(pair) {
    const pairNorm = String(pair || "")
        .toLowerCase()
        .slice(0, 4);
    if (pairNorm.length < 4) {
        return;
    }
    try {
        localStorage.setItem(STORAGE_KEYS.TRANSLATE_TARGET_LANG, pairNorm);
    } catch {
        /* empty */
    }
}
async function hydrateRelayTranslationsFromCache(onlyMessages) {
    const prefs = (exposedSetupState?._readRelayTranslatePrefs ?? _readRelayTranslatePrefs)();
    let pair = prefs?.pair || "";
    if (!pair) {
        try {
            const saved = localStorage.getItem(STORAGE_KEYS.TRANSLATE_TARGET_LANG);
            if (saved && /^[a-zA-Z]{4}$/.test(saved)) {
                pair = saved.toLowerCase();
            }
        } catch {
            /* empty */
        }
    }
    if (!pair) {
        pair = (exposedSetupState?.defaultRelayTranslatePair ?? defaultRelayTranslatePair)();
    }
    if (!pair || pair.length < 4) {
        return;
    }
    const scope = (exposedSetupState?._relayTranslationCacheScope ?? _relayTranslationCacheScope)();
    if (!scope) {
        return;
    }
    const pairNorm = pair.slice(0, 4);
    const source = pairNorm.slice(0, 2);
    const target = pairNorm.slice(2, 4);
    const list = onlyMessages || messages.value;
    for (const msg of list) {
        if (!msg || msg.kind !== "msg" || !msg.text) {
            continue;
        }
        const key = (exposedSetupState?.messageKey ?? messageKey)(msg);
        if (!key || messageTranslations.value[key]) {
            continue;
        }
        const contentFp = contentFingerprint(msg.text);
        const cached = await getCachedTranslation({
            scope,
            messageHash: key,
            pair: pairNorm,
            contentFp,
        });
        if (!cached?.translatedText) {
            continue;
        }
        messageTranslations.value[key] = {
            loading: false,
            text: cached.translatedText,
            from: cached.resolvedSourceLang || source,
            to: cached.targetLang || target,
            showOriginal: false,
        };
    }
}
function canTranslateRelayMessage(msg) {
    return translationPacks.value.length > 0 && Boolean(msg?.text) && msg.kind === "msg";
}
function defaultRelayTranslatePair() {
    const packPairs = (translationPacks.value || []).map((p) => String(p.pair || "").toLowerCase());
    const prefs = (exposedSetupState?._readRelayTranslatePrefs ?? _readRelayTranslatePrefs)();
    if (prefs?.pair && packPairs.includes(prefs.pair)) {
        return prefs.pair;
    }
    try {
        const saved = String(localStorage.getItem(STORAGE_KEYS.TRANSLATE_TARGET_LANG) || "").toLowerCase();
        if (saved && packPairs.includes(saved)) {
            return saved;
        }
    } catch {
        /* empty */
    }
    return packPairs[0] || "";
}
function closeRelayTranslateBar(force = false) {
    if (!force && isTranslateTargetModalWorking.value) {
        return;
    }
    translateTargetBarOpen.value = false;
    translateTargetModalContext.value = null;
}
function onRelayTranslateBarClickOutside() {
    if (isTranslateTargetModalWorking.value) {
        return;
    }
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (now < bubbleTranslateBarIgnoreOutsideUntil.value) {
        return;
    }
    if (translateTargetModalContext.value?.type === "bubble") {
        (exposedSetupState?.closeRelayTranslateBar ?? closeRelayTranslateBar)();
    }
}
function openRelayTranslateFromMenu() {
    const msg = messageMenu.value.msg;
    (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
    if (!msg || !(exposedSetupState?.canTranslateRelayMessage ?? canTranslateRelayMessage)(msg)) {
        return;
    }
    const open = async () => {
        if (!translationPacks.value.length) {
            await (exposedSetupState?.loadTranslationPacks ?? loadTranslationPacks)();
        }
        if (!(exposedSetupState?.canTranslateRelayMessage ?? canTranslateRelayMessage)(msg)) {
            return;
        }
        const now = typeof performance !== "undefined" ? performance.now() : Date.now();
        bubbleTranslateBarIgnoreOutsideUntil.value = now + 500;
        translateTargetModalContext.value = { type: "bubble", msg };
        translateTargetModalValue.value = (exposedSetupState?.defaultRelayTranslatePair ?? defaultRelayTranslatePair)();
        relayTranslateAuto.value =
            (exposedSetupState?._readRelayTranslatePrefs ?? _readRelayTranslatePrefs)()?.auto === true;
        translateTargetBarOpen.value = true;
    };
    queueMicrotask(() => {
        void open();
    });
}
async function toggleRelayComposeTranslate() {
    if (translateTargetBarOpen.value && translateTargetModalContext.value?.type === "compose") {
        (exposedSetupState?.closeRelayTranslateBar ?? closeRelayTranslateBar)();
        return;
    }
    if (!composer.value.trim() || isTranslatingComposer.value) {
        return;
    }
    if (!translationPacks.value.length) {
        await (exposedSetupState?.loadTranslationPacks ?? loadTranslationPacks)();
    }
    translateTargetModalContext.value = { type: "compose" };
    translateTargetModalValue.value = (exposedSetupState?.defaultRelayTranslatePair ?? defaultRelayTranslatePair)();
    translateTargetBarOpen.value = true;
}
async function confirmRelayTranslate() {
    if (isTranslateTargetModalWorking.value || !translateTargetSelectOptions.value.length) {
        return;
    }
    const targetLang = translateTargetModalValue.value;
    const ctx = translateTargetModalContext.value;
    if (!ctx) {
        return;
    }
    isTranslateTargetModalWorking.value = true;
    try {
        (exposedSetupState?._persistTranslateTargetLang ?? _persistTranslateTargetLang)(targetLang);
        if (ctx.type === "compose") {
            await (exposedSetupState?.applyRelayComposeTranslation ?? applyRelayComposeTranslation)(targetLang);
        } else if (ctx.type === "bubble" && ctx.msg) {
            await (exposedSetupState?.applyRelayMessageTranslation ?? applyRelayMessageTranslation)(
                ctx.msg,
                targetLang
            );
            (exposedSetupState?._persistRelayTranslatePrefs ?? _persistRelayTranslatePrefs)(
                targetLang,
                relayTranslateAuto.value
            );
            if (relayTranslateAuto.value) {
                (exposedSetupState?.autoTranslateLoadedRelay ?? autoTranslateLoadedRelay)();
            }
        }
        (exposedSetupState?.closeRelayTranslateBar ?? closeRelayTranslateBar)(true);
    } catch (e) {
        console.error(e);
    } finally {
        isTranslateTargetModalWorking.value = false;
    }
}
async function applyRelayComposeTranslation(targetPair) {
    if (!composer.value.trim()) {
        return;
    }
    const pair = String(targetPair || "")
        .toLowerCase()
        .slice(0, 4);
    if (pair.length < 4) {
        return;
    }
    isTranslatingComposer.value = true;
    try {
        const TranslationService = await loadTranslationService();
        const result = await TranslationService.translate({
            from: pair.slice(0, 2),
            to: pair.slice(2, 4),
            text: composer.value,
        });
        if (result?.target?.text) {
            composer.value = result.target.text;
        }
    } catch (e) {
        console.error("Relay compose translation failed:", e);
        ToastUtils.error(t("messages.translation_failed"));
        throw e;
    } finally {
        isTranslatingComposer.value = false;
    }
}
async function translateRelayMessageFromMenu() {
    const msg = messageMenu.value.msg;
    (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
    await (exposedSetupState?.applyRelayMessageTranslation ?? applyRelayMessageTranslation)(
        msg,
        (exposedSetupState?.defaultRelayTranslatePair ?? defaultRelayTranslatePair)()
    );
}
async function applyRelayMessageTranslation(msg, targetPair, options = {}) {
    if (!msg?.text) {
        return;
    }
    const pairNorm = String(targetPair || "")
        .toLowerCase()
        .slice(0, 4);
    if (pairNorm.length < 4) {
        return;
    }
    const source = pairNorm.slice(0, 2);
    const target = pairNorm.slice(2, 4);
    const key = (exposedSetupState?.messageKey ?? messageKey)(msg);
    const scope = (exposedSetupState?._relayTranslationCacheScope ?? _relayTranslationCacheScope)();
    const contentFp = contentFingerprint(msg.text);
    if (scope) {
        const cached = await getCachedTranslation({
            scope,
            messageHash: key,
            pair: pairNorm,
            contentFp,
        });
        if (cached?.translatedText) {
            messageTranslations.value[key] = {
                loading: false,
                text: cached.translatedText,
                from: cached.resolvedSourceLang || source,
                to: cached.targetLang || target,
                showOriginal: false,
            };
            return;
        }
    }
    messageTranslations.value[key] = {
        loading: true,
        text: "",
        from: source,
        to: target,
        showOriginal: false,
    };
    try {
        const TranslationService = await loadTranslationService();
        const result = await TranslationService.translate({
            from: source,
            to: target,
            text: msg.text,
        });
        const translatedText = result?.target?.text || "";
        messageTranslations.value[key] = {
            loading: false,
            text: translatedText,
            from: source,
            to: target,
            showOriginal: false,
        };
        if (scope && translatedText) {
            await putCachedTranslation({
                scope,
                messageHash: key,
                pair: pairNorm,
                contentFp,
                translatedText,
                targetLang: target,
                resolvedSourceLang: source,
            });
        }
    } catch (e) {
        console.error("Relay translation failed:", e);
        delete messageTranslations.value[key];
        if (!options.silent) {
            ToastUtils.error(t("messages.translation_failed"));
        }
    }
}
function autoTranslateLoadedRelay() {
    const prefs = (exposedSetupState?._readRelayTranslatePrefs ?? _readRelayTranslatePrefs)();
    if (!prefs?.auto || !prefs.pair || !translationPacks.value.length) {
        return;
    }
    const pending = messages.value
        .filter(
            (msg) =>
                msg?.kind === "msg" &&
                msg.text &&
                !(exposedSetupState?.isOwnRelayMessage ?? isOwnRelayMessage)(msg) &&
                !messageTranslations.value[(exposedSetupState?.messageKey ?? messageKey)(msg)]
        )
        .slice(-15);
    for (const msg of pending) {
        void (exposedSetupState?.applyRelayMessageTranslation ?? applyRelayMessageTranslation)(msg, prefs.pair, {
            silent: true,
        });
    }
}
function _maybeAutoTranslateRelay(msg) {
    const prefs = (exposedSetupState?._readRelayTranslatePrefs ?? _readRelayTranslatePrefs)();
    if (!prefs?.auto || !prefs.pair || !translationPacks.value.length) {
        return;
    }
    if (!msg || msg.kind !== "msg" || !msg.text || (exposedSetupState?.isOwnRelayMessage ?? isOwnRelayMessage)(msg)) {
        return;
    }
    if (messageTranslations.value[(exposedSetupState?.messageKey ?? messageKey)(msg)]) {
        return;
    }
    void (exposedSetupState?.applyRelayMessageTranslation ?? applyRelayMessageTranslation)(msg, prefs.pair, {
        silent: true,
    });
}
function onRelayOlderMessages(msgs) {
    void (exposedSetupState?.hydrateRelayTranslationsFromCache ?? hydrateRelayTranslationsFromCache)(msgs);
}
function relayMessageTranslation(msg) {
    return messageTranslations.value[(exposedSetupState?.messageKey ?? messageKey)(msg)] || null;
}
function relayMessageDisplayText(msg) {
    const tr = (exposedSetupState?.relayMessageTranslation ?? relayMessageTranslation)(msg);
    if (tr && tr.text && !tr.showOriginal && !tr.loading) {
        return tr.text;
    }
    return msg.text;
}
function toggleRelayMessageOriginal(msg) {
    const key = (exposedSetupState?.messageKey ?? messageKey)(msg);
    const tr = messageTranslations.value[key];
    if (tr) {
        tr.showOriginal = !tr.showOriginal;
    }
}
async function sendModerationCommand(template, msg) {
    if (!selectedHub.value || !selectedRoom.value || !msg) {
        return;
    }
    // Prefer identity hash so spaced/ambiguous nicks cannot mis-target.
    const target =
        typeof msg.src === "string" && /^[a-fA-F0-9]{8,64}$/.test(msg.src.trim())
            ? msg.src.trim().toLowerCase()
            : (exposedSetupState?.displayName ?? displayName)(msg);
    // A nick containing whitespace cannot fill {target} without
    // splitting into extra command args. Refuse rather than
    // mis-target.
    if (!target || /\s/.test(target)) {
        ToastUtils.error(t("relay_chat.action_failed"));
        return;
    }
    const room = selectedRoom.value;
    const text = template.replace("{room}", room).replace("{target}", target);
    try {
        await window.api.post(apiPath(`/rrc/hubs/${selectedHubHash.value}/command`), {
            text,
            room,
        });
        ToastUtils.success(t("common.success"));
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}
function kickUserFromMenu() {
    const msg = messageMenu.value.msg;
    (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
    (exposedSetupState?.sendModerationCommand ?? sendModerationCommand)("/kick {room} {target}", msg);
}
function banUserFromMenu() {
    const msg = messageMenu.value.msg;
    (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
    (exposedSetupState?.sendModerationCommand ?? sendModerationCommand)("/ban {room} add {target}", msg);
}
function insertMention(name) {
    if (!name) {
        return;
    }
    const mention = "@" + name.replace(/\s/g, "") + " ";
    const cur = composer.value || "";
    composer.value = cur + (cur && !cur.endsWith(" ") ? " " : "") + mention;
    nextTick(() => {
        const el = composerInput.value;
        if (el && typeof el.focus === "function") {
            el.focus();
        }
    });
}
function popoutChannel() {
    if (!selectedHubHash.value || !selectedRoom.value) {
        return;
    }
    const hub = encodeURIComponent(selectedHubHash.value);
    const roomPath = encodeURIComponent(selectedRoom.value);
    const url = `${window.location.origin}${window.location.pathname}#/popout/relay-chat/${hub}/${roomPath}`;
    window.open(url, "_blank", "width=900,height=700,noopener");
}
function applyPopoutRoute() {
    const hubHash = props.hubHash || resolveRoute()?.params?.hubHash;
    const routeRoom = props.room || resolveRoute()?.params?.room;
    if (!hubHash) {
        return;
    }
    view.value = "chat";
    (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(decodeURIComponent(hubHash));
    expandedHubs.value[selectedHubHash.value] = true;
    if (routeRoom) {
        (exposedSetupState?.selectRoom ?? selectRoom)(selectedHubHash.value, decodeURIComponent(routeRoom));
    }
}
function applyRouteQuery() {
    const hubHash = resolveRoute()?.query?.hub;
    const routeRoom = resolveRoute()?.query?.room;
    if (!hubHash || typeof hubHash !== "string") {
        return;
    }
    view.value = "chat";
    (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(hubHash);
    expandedHubs.value[hubHash] = true;
    if (routeRoom && typeof routeRoom === "string") {
        (exposedSetupState?.selectRoom ?? selectRoom)(hubHash, routeRoom);
    }
}
function messageKey(msg) {
    return relayMessageKey(msg);
}
function formatDateDividerLabel(dayKey) {
    if (!dayKey || typeof dayKey !== "string") {
        return "";
    }
    const p = dayKey.split("-").map((x) => parseInt(x, 10));
    if (p.length !== 3 || p.some((n) => Number.isNaN(n))) {
        return dayKey;
    }
    const d = new Date(p[0], p[1] - 1, p[2]);
    if (Number.isNaN(d.getTime())) {
        return dayKey;
    }
    const startOf = (dt) => {
        const x = new Date(dt);
        x.setHours(0, 0, 0, 0);
        return x.getTime();
    };
    const today = new Date();
    if (startOf(d) === startOf(today)) {
        return t("messages.date_divider_today");
    }
    const y = new Date(today);
    y.setDate(y.getDate() - 1);
    if (startOf(d) === startOf(y)) {
        return t("messages.date_divider_yesterday");
    }
    try {
        const rawLocale = instance?.proxy?.$i18n?.locale;
        const loc = typeof rawLocale === "string" ? rawLocale : (rawLocale?.value ?? "en");
        return new Intl.DateTimeFormat(loc, {
            weekday: "long",
            year: "numeric",
            month: "long",
            day: "numeric",
        }).format(d);
    } catch {
        return dayKey;
    }
}
function scrollToMessage(msg) {
    if (!msg) {
        return;
    }
    showSearch.value = false;
    const key = (exposedSetupState?.messageKey ?? messageKey)(msg);
    if (useVirtualMessageList.value) {
        nextTick(() => messageListVirtual.value?.scrollToMessageKey(key));
        return;
    }
    nextTick(() => {
        const el = messageList.value?.querySelector(`[data-msg-key="${key}"]`);
        el?.scrollIntoView({ block: "center", behavior: "smooth" });
    });
}
function displayName(msg) {
    if (msg.nick) {
        return msg.nick;
    }
    if (msg.src) {
        return msg.src.slice(0, 12);
    }
    return t("relay_chat.system");
}
function colorForHash(hash) {
    if (!hash) {
        return "inherit";
    }
    let sum = 0;
    for (let i = 0; i < hash.length; i++) {
        sum = (sum + hash.charCodeAt(i)) % NAME_COLORS.length;
    }
    return NAME_COLORS[sum];
}
function nameStyle(msg) {
    return { color: (exposedSetupState?.colorForHash ?? colorForHash)(msg.src) };
}
function memberInitial(name) {
    const ch = String(name || "")
        .trim()
        .match(/[a-zA-Z0-9]/);
    return ch ? ch[0].toUpperCase() : "?";
}
function memberAvatarStyle(hash) {
    const color = (exposedSetupState?.colorForHash ?? colorForHash)(hash);
    return { backgroundColor: `${color}26`, color };
}
function onMemberContextMenu(event, member) {
    if (!shouldOpenCustomContextMenu(event)) {
        return;
    }
    if (event && typeof event.preventDefault === "function") {
        event.preventDefault();
    }
    (exposedSetupState?.copyMemberHash ?? copyMemberHash)(member);
}
async function copyMemberHash(member) {
    if (!member?.hash) {
        return;
    }
    const ok = await copyTextToClipboard(member.hash);
    if (ok) {
        ToastUtils.success(t("relay_chat.copy_hash"));
    } else {
        ToastUtils.error(t("common.failed_to_copy"));
    }
}
async function openMemberDm(member) {
    const hash = member?.hash;
    if (!hash || memberDmLoadingHash.value) {
        return;
    }
    const router = resolveRouter();
    memberDmLoadingHash.value = hash;
    try {
        const res = await window.api.get(apiPath(`/identity/${hash}/lxmf-address`));
        const lxmf = res?.data?.lxmf_destination_hash;
        if (!lxmf) {
            throw new Error(t("relay_chat.dm_no_lxmf"));
        }
        if (!res.data.has_path) {
            try {
                await window.api.post(apiPath(`/destination/${lxmf}/path`));
            } catch {
                // path request best-effort. The messages page retries on send
            }
        }
        router?.push({
            name: "messages",
            params: { destinationHash: lxmf },
        });
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || e.message || t("relay_chat.dm_failed"));
    } finally {
        memberDmLoadingHash.value = null;
    }
}
function formatTime(ts) {
    if (!ts) {
        return "";
    }
    try {
        return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch {
        return "";
    }
}
function renderMessageHtml(text, { stripMicron = false } = {}) {
    // Bodies carrying NomadNet's ¦-form Micron tags render as Micron,
    // like NomadNet does; everything else keeps the Markdown path.
    if (hasRelayMicron(text)) {
        if (stripMicron) {
            return MarkdownRenderer.renderBasic(stripRelayMicron(text));
        }
        return renderRelayMicronHtml(text);
    }
    return MarkdownRenderer.renderBasic(text);
}
function handleMessageHtmlClick(event) {
    const hex32 = /^[a-fA-F0-9]{32}$/;
    const routeName = resolveRoute()?.meta?.isPopout ? "nomadnetwork-popout" : "nomadnetwork";
    handleRichHtmlLinkClick(event, {
        onNomadUrl: (url) => {
            const [hash, ...pathParts] = url.split(":");
            const path = pathParts.join(":");
            if (!hex32.test(hash)) {
                return;
            }
            resolveRouter().push({
                name: routeName,
                params: { destinationHash: hash },
                query: { path },
            });
        },
        onLxmfAddress: (address) => {
            resolveRouter().push({
                name: "messages",
                params: { destinationHash: address },
            });
        },
        onGeo: (geoText) => {
            (exposedSetupState?.openGeoOnMap ?? openGeoOnMap)(geoText);
        },
        onRrcUrl: (uri) => {
            (exposedSetupState?.openRelayRoomLink ?? openRelayRoomLink)(uri);
        },
    });
}
async function openRelayRoomLink(uri) {
    const parsed = parseRelayUri(uri);
    if (!parsed) {
        ToastUtils.error(t("messages.relay_link_invalid"));
        return;
    }
    if (useConfigStore().config?.rrc_enabled === false) {
        ToastUtils.warning(t("messages.relay_link_disabled"));
        return;
    }
    try {
        const result = await applyRelayShareLink(parsed);
        await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        view.value = "chat";
        expandedHubs.value[result.hub_hash] = true;
        if (result.room) {
            await (exposedSetupState?.selectRoom ?? selectRoom)(result.hub_hash, result.room);
        } else {
            (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(result.hub_hash);
        }
        ToastUtils.success(t("messages.relay_link_opened"));
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("messages.relay_link_failed"));
    }
}
async function openGeoOnMap(geoText) {
    try {
        const { resolveGeoText } = await import("../../js/geoLinkify.js");
        const point = await resolveGeoText(geoText);
        if (!point) {
            ToastUtils.error(t("map.geo_parse_failed"));
            return;
        }
        resolveRouter().push({
            name: "map",
            query: {
                lat: point.lat.toFixed(6),
                lon: point.lon.toFixed(6),
                zoom: "12",
                label: String(geoText).trim(),
            },
        });
    } catch {
        ToastUtils.error(t("map.geo_parse_failed"));
    }
}
function formatHash(hash) {
    if (!hash) {
        return "-";
    }
    return Utils.formatDestinationHash(hash);
}
function timeAgo(datetime) {
    return Utils.formatTimeAgoForI18n(datetime);
}
function encodeRoom(room) {
    return encodeURIComponent(room);
}
function scheduleHubRefresh() {
    // Off-room RRC messages arrive per-room; a busy relay would
    // otherwise fire one REST request per message. Throttle to at
    // most one hubs fetch per window; the timer is not reset, so
    // continuous traffic still refreshes every window.
    if (_hubRefreshTimer) {
        return;
    }
    _hubRefreshTimer = setTimeout(() => {
        _hubRefreshTimer = null;
        (exposedSetupState?.fetchHubs ?? fetchHubs)();
    }, 500);
}
function scheduleRoomReadMark(hubHash, room) {
    // Same throttling for the per-message read POST: collapse a
    // burst into one request per window per room.
    if (!hubHash || !room) {
        return;
    }
    (exposedSetupState?.clearLocalRoomUnread ?? clearLocalRoomUnread)(hubHash, room);
    const key = (exposedSetupState?.roomTrackKey ?? roomTrackKey)(hubHash, room);
    if (!_readMarkTimers) {
        _readMarkTimers = new Map();
    }
    if (_readMarkTimers.has(key)) {
        return;
    }
    const timer = setTimeout(() => {
        _readMarkTimers.delete(key);
        if (!(exposedSetupState?.isRoomGone ?? isRoomGone)(hubHash, room)) {
            window.api
                .post(apiPath(`/rrc/hubs/${hubHash}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(room)}/read`))
                .catch(() => {});
        }
        (exposedSetupState?.updateUnreadBadge ?? updateUnreadBadge)();
    }, 800);
    _readMarkTimers.set(key, timer);
}
async function fetchHubs() {
    try {
        const response = await window.api.get(apiPath("/rrc/hubs"));
        hubs.value = response.data?.hubs || [];
        hubsLoaded.value = true;
        // Tombstones only bridge the in-flight delete window. Once a
        // hub or room shows up in a fresh listing it is live again.
        for (const hub of hubs.value) {
            delete removedHubHashes.value[hub.hub_hash];
            for (const room of hub.known_rooms || []) {
                delete removedRoomKeys.value[(exposedSetupState?.roomTrackKey ?? roomTrackKey)(hub.hub_hash, room)];
            }
        }
        // A hub deleted elsewhere leaves a stale selection behind,
        // every message/read call for it would 404 until cleared.
        if (selectedHubHash.value && !hubs.value.some((h) => h.hub_hash === selectedHubHash.value)) {
            (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(null);
        }
        if (!selectedHubHash.value && hubs.value.length > 0) {
            (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(hubs.value[0].hub_hash);
            expandedHubs.value[hubs.value[0].hub_hash] = true;
        }
        (exposedSetupState?.applyLocalMentionRooms ?? applyLocalMentionRooms)();
    } catch {
        // relay chat may be unavailable for this identity
    }
}
function selectHub(hubHash) {
    (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(hubHash);
}
function openSearchResult({ hubHash, room }) {
    if (!hubHash || !room) {
        return;
    }
    // Capture before the switch so backing out returns to Search.
    _viewBeforeRoomOpen = view.value;
    view.value = "chat";
    (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
    (exposedSetupState?.selectRoom ?? selectRoom)(hubHash, room);
}
function onBackFromRoom() {
    (exposedSetupState?.saveCurrentRoomDraft ?? saveCurrentRoomDraft)();
    selectedRoom.value = null;
    unreadDividerSeq.value = null;
    composer.value = "";
    nickCycle.value = null;
    relayAtBottom.value = true;
    newMessagesBelow.value = 0;
    (exposedSetupState?.restoreViewAfterRoomClose ?? restoreViewAfterRoomClose)();
}
function restoreViewAfterRoomClose() {
    if (_viewBeforeRoomOpen && _viewBeforeRoomOpen !== view.value) {
        view.value = _viewBeforeRoomOpen;
    }
    _viewBeforeRoomOpen = null;
}
async function selectRoom(hubHash, room) {
    if (selectedRoom.value === null && _viewBeforeRoomOpen == null) {
        _viewBeforeRoomOpen = view.value;
    }
    // Menus anchor to a specific message or hub row. A room switch
    // leaves them pointing at stale state.
    (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
    (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
    // _setSelectedHub saves the draft under the old hub/room before
    // rebinding, so the composer text never lands in the new key.
    (exposedSetupState?.saveCurrentRoomDraft ?? saveCurrentRoomDraft)();
    (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(hubHash);
    // Snapshot the unread count before markRoomRead clears it: the
    // divider sits above the first unread message once loaded.
    const hubBefore = hubs.value.find((h) => h.hub_hash === hubHash);
    const pendingUnread = hubBefore?.unread_counts?.[room] || 0;
    selectedRoom.value = room;
    expandedHubs.value[hubHash] = true;
    hasMorePrevious.value = false;
    unreadDividerSeq.value = null;
    expandedPresenceGroups.value = {};
    (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
    // Clear before fetch so only websocket arrivals during the request are merged back.
    messages.value = [];
    members.value = [];
    nickCycle.value = null;
    replyTarget.value = null;
    relayAtBottom.value = true;
    newMessagesBelow.value = 0;
    loadDraft((exposedSetupState?._relayDraftKey ?? _relayDraftKey)(hubHash, room));
    const seq = ++roomSelectSequence.value;
    try {
        const response = await rrcApi.getHubsRoomsMessages(
            hubHash,
            (exposedSetupState?.encodeRoom ?? encodeRoom)(room),
            {
                params: { limit: RELAY_MESSAGES_INITIAL_PAGE_SIZE },
            }
        );
        if (seq !== roomSelectSequence.value) {
            return;
        }
        const loaded = (response.data?.messages || []).filter(
            (m) => !(exposedSetupState?.isIgnoredMsg ?? isIgnoredMsg)(m)
        );
        messages.value = mergeRelayMessages(loaded, messages.value);
        // Index into the fetched page only: websocket arrivals merged
        // during the request have newer seqs and must not shift the
        // unread boundary later than it really is.
        if (pendingUnread > 0 && loaded.length > 0) {
            // More unread than the loaded page: the boundary extends
            // above it, so the divider anchors on the first loaded row.
            const firstUnread = loaded[Math.max(0, loaded.length - pendingUnread)];
            unreadDividerSeq.value = typeof firstUnread?.seq === "number" ? firstUnread.seq : null;
        } else {
            unreadDividerSeq.value = null;
        }
        (exposedSetupState?.applyLocalHighlightFlags ?? applyLocalHighlightFlags)(messages.value);
        (exposedSetupState?._rebuildMessageTimelineCache ?? _rebuildMessageTimelineCache)();
        members.value = response.data?.members || [];
        hasMorePrevious.value = Boolean(response.data?.has_more);
        await (exposedSetupState?.hydrateRelayTranslationsFromCache ?? hydrateRelayTranslationsFromCache)();
        (exposedSetupState?.autoTranslateLoadedRelay ?? autoTranslateLoadedRelay)();
        (exposedSetupState?.scrollToBottom ?? scrollToBottom)();
        // Always dismiss unread for the opened room (including layout restore /
        // page navigation when the room was already selected).
        await (exposedSetupState?.markRoomRead ?? markRoomRead)(hubHash, room, { refreshHubs: true });
        (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
    } catch {
        if (seq !== roomSelectSequence.value) {
            return;
        }
        hasMorePrevious.value = false;
    }
}
function clearLocalRoomUnread(hubHash, room) {
    (exposedSetupState?.clearLocalRoomMentionFlag ?? clearLocalRoomMentionFlag)(hubHash, room);
    const hub = hubs.value.find((h) => h.hub_hash === hubHash);
    if (!hub) {
        return;
    }
    if (Array.isArray(hub.mention_rooms)) {
        hub.mention_rooms = hub.mention_rooms.filter((r) => r !== room);
    }
    if (Array.isArray(hub.unread_rooms)) {
        hub.unread_rooms = hub.unread_rooms.filter((r) => r !== room);
    }
    if (hub.unread_counts && typeof hub.unread_counts === "object") {
        const next = { ...hub.unread_counts };
        delete next[room];
        hub.unread_counts = next;
    }
    if (typeof hub.total_unread === "number") {
        hub.total_unread = Object.values(hub.unread_counts || {}).reduce((sum, n) => sum + (Number(n) || 0), 0);
    }
    (exposedSetupState?.updateUnreadBadge ?? updateUnreadBadge)();
}
async function markRoomRead(hubHash, room, { refreshHubs = false } = {}) {
    if (!hubHash || !room) {
        return;
    }
    (exposedSetupState?.clearLocalRoomUnread ?? clearLocalRoomUnread)(hubHash, room);
    if (!(exposedSetupState?.isRoomGone ?? isRoomGone)(hubHash, room)) {
        try {
            await window.api.post(
                apiPath(`/rrc/hubs/${hubHash}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(room)}/read`)
            );
        } catch {
            // GET messages already marks active/read on the server. Ignore duplicate failures.
        }
    }
    if (refreshHubs) {
        await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        // Keep dismiss sticky if a concurrent hubs fetch still had the old unread.
        (exposedSetupState?.clearLocalRoomUnread ?? clearLocalRoomUnread)(hubHash, room);
    } else {
        (exposedSetupState?.updateUnreadBadge ?? updateUnreadBadge)();
    }
}
function getMessagesScrollElement() {
    return messageList.value ?? null;
}
// Rooms and hubs are deleted on the server while in-flight websocket
// events can still reference them. Tombstones recorded at delete time
// keep those stale callbacks from issuing requests that 404.
function roomTrackKey(hubHash, room) {
    return `${hubHash}:${String(room || "")
        .trim()
        .toLowerCase()}`;
}
function isHubGone(hubHash) {
    if (!hubHash) {
        return true;
    }
    if (removedHubHashes.value[hubHash]) {
        return true;
    }
    return hubsLoaded.value && !hubs.value.some((h) => h.hub_hash === hubHash);
}
function isRoomGone(hubHash, room) {
    if ((exposedSetupState?.isHubGone ?? isHubGone)(hubHash)) {
        return true;
    }
    if (removedRoomKeys.value[(exposedSetupState?.roomTrackKey ?? roomTrackKey)(hubHash, room)]) {
        return true;
    }
    const hub = hubs.value.find((h) => h.hub_hash === hubHash);
    if (!hub || !Array.isArray(hub.known_rooms)) {
        return false;
    }
    return !hub.known_rooms.includes(
        String(room || "")
            .trim()
            .toLowerCase()
    );
}
async function refreshMembers() {
    const hubHash = selectedHubHash.value;
    const room = selectedRoom.value;
    if (!hubHash || !room || (exposedSetupState?.isRoomGone ?? isRoomGone)(hubHash, room)) {
        return;
    }
    try {
        const response = await window.api.get(
            apiPath(`/rrc/hubs/${hubHash}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(room)}/messages`)
        );
        // The user may have switched rooms while this was in flight,
        // only the still-selected room may write the sidebar roster.
        if (selectedHubHash.value !== hubHash || selectedRoom.value !== room) {
            return;
        }
        members.value = response.data?.members || [];
    } catch {
        // ignore member refresh failures
    }
}
function bindComposerOverlayObserver() {
    const el = composerOverlay.value;
    if (!_composerOverlayObserver) {
        return;
    }
    _composerOverlayObserver.disconnect();
    if (!el) {
        return;
    }
    _composerOverlayObserver.observe(el);
    composerOverlayHeight.value = el.offsetHeight || composerOverlayHeight.value;
}
function scrollToBottom() {
    relayAtBottom.value = true;
    newMessagesBelow.value = 0;
    nextTick(() => {
        if (useVirtualMessageList.value && messageListVirtual.value) {
            messageListVirtual.value.scrollToBottom();
            return;
        }
        const el = messageList.value;
        if (el) {
            el.scrollTop = el.scrollHeight;
        }
    });
}
function composerByteLength(text) {
    return new TextEncoder().encode(text || "").length;
}
function adjustComposerHeight() {
    const el = composerInput.value;
    if (!el) {
        return;
    }
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 160) + "px";
    const overlay = composerOverlay.value;
    if (overlay) {
        composerOverlayHeight.value = overlay.offsetHeight || composerOverlayHeight.value;
    }
}
function onComposerKeydown(event) {
    // Escape clears a pending reply quote before anything else.
    if (event.key === "Escape" && replyTarget.value) {
        replyTarget.value = null;
        event.preventDefault();
        return;
    }
    // Arrow-up on an empty composer recalls the last message the local
    // identity sent in this room, the IRC/Discord "fix a typo" move.
    if (event.key === "ArrowUp" && !composer.value) {
        const ownHash = useConfigStore().config?.identity_hash || "";
        const own = [...messages.value]
            .reverse()
            .find(
                (m) =>
                    (m.kind === "msg" || m.kind === "action") &&
                    m.src === ownHash &&
                    typeof m.text === "string" &&
                    m.text
            );
        if (own) {
            event.preventDefault();
            composer.value = (own.kind === "action" ? "/me " : "") + own.text;
            nextTick(() => {
                const el = event.target;
                if (el && typeof el.setSelectionRange === "function") {
                    const end = el.value.length;
                    el.setSelectionRange(end, end);
                }
            });
        }
        return;
    }
    if (event.key !== "Tab") {
        if (event.key !== "Shift") {
            nickCycle.value = null;
        }
        return;
    }
    event.preventDefault();
    const el = event.target;
    // The caret indexes the DOM value. Prefer it so a stale v-model
    // sync cannot complete against a different string than the one
    // the caret points into.
    const text = typeof el?.value === "string" ? el.value : composer.value;
    const caret = typeof el?.selectionStart === "number" ? el.selectionStart : text.length;
    const names = members.value.map((m) => m?.name).filter(Boolean);
    const step = relayNickCompletionStep({
        text,
        caret,
        names,
        cycle: nickCycle.value,
        backwards: event.shiftKey,
    });
    if (!step) {
        nickCycle.value = null;
        return;
    }
    composer.value = step.text;
    nickCycle.value = step.cycle;
    nextTick(() => {
        if (el && typeof el.setSelectionRange === "function") {
            el.setSelectionRange(step.caret, step.caret);
        }
    });
}
function buildQuotePrefix(reply, replyBytes = 0) {
    if (!reply) {
        return "";
    }
    // Quote each line of the original so multi-line bodies render as
    // one blockquote. Reserve room for the user's own text so the
    // wire payload stays under the hub byte limit.
    const limit = composerByteLimit.value - replyBytes;
    let quoted = String(reply.text || "").trim();
    if (!quoted || limit <= 0) {
        return "";
    }
    const build = (body) =>
        `> ${reply.author}: ${body
            .split("\n")
            .filter((l) => l.trim())
            .join("\n> ")}\n\n`;
    let prefix = build(quoted);
    while (quoted && (exposedSetupState?.composerByteLength ?? composerByteLength)(prefix) > limit) {
        const overflow = (exposedSetupState?.composerByteLength ?? composerByteLength)(prefix) - limit;
        const ellipsisBytes = (exposedSetupState?.composerByteLength ?? composerByteLength)("…");
        quoted =
            (exposedSetupState?.truncateToBytes ?? truncateToBytes)(
                quoted,
                Math.max(
                    0,
                    (exposedSetupState?.composerByteLength ?? composerByteLength)(quoted) - overflow - ellipsisBytes
                )
            ) + "…";
        prefix = build(quoted);
        if ((exposedSetupState?.composerByteLength ?? composerByteLength)(prefix) > limit && !quoted.replace("…", "")) {
            return "";
        }
    }
    return (exposedSetupState?.composerByteLength ?? composerByteLength)(prefix) <= limit ? prefix : "";
}
function truncateToBytes(text, limit) {
    let out = "";
    for (const ch of text) {
        if ((exposedSetupState?.composerByteLength ?? composerByteLength)(out + ch) > limit) {
            break;
        }
        out += ch;
    }
    return out;
}
async function sendMessage() {
    // Guard first: Enter and the send button both call this, and a
    // second press before sending flips true posts a second mid to
    // the hub.
    if (sending.value) {
        return;
    }
    const text = composer.value.trim();
    if (!text || !selectedHub.value || !selectedRoom.value) {
        return;
    }
    const reply = replyTarget.value;
    const isAction = text.startsWith("/me ");
    const wireText = isAction
        ? text.slice(4)
        : (exposedSetupState?.buildQuotePrefix ?? buildQuotePrefix)(
              reply,
              (exposedSetupState?.composerByteLength ?? composerByteLength)(text)
          ) + text;
    const payload = isAction ? { text: wireText, action: true } : { text: wireText };
    sending.value = true;
    const sentRoom = selectedRoom.value;
    const sentHub = selectedHubHash.value;
    // Clear before the await so text typed while the request is in
    // flight is not wiped when it resolves. Restore on failure.
    composer.value = "";
    replyTarget.value = null;
    nickCycle.value = null;
    try {
        await window.api.post(
            apiPath(`/rrc/hubs/${sentHub}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(sentRoom)}/messages`),
            payload
        );
        saveDraft((exposedSetupState?._relayDraftKey ?? _relayDraftKey)(sentHub, sentRoom));
    } catch (e) {
        if (!composer.value) {
            composer.value = text;
            if (reply && !replyTarget.value) {
                replyTarget.value = reply;
            }
        }
        ToastUtils.error(e.response?.data?.message || t("relay_chat.send_failed"));
    } finally {
        sending.value = false;
    }
}
async function retryRelayMessage(msg) {
    const hubHash = selectedHubHash.value;
    const room = msg?.room || selectedRoom.value;
    const seq = msg?.seq;
    if (!hubHash || !room || seq == null || msg?.delivery !== "failed") {
        return;
    }
    try {
        await window.api.post(
            apiPath(
                `/rrc/hubs/${hubHash}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(room)}/messages/${seq}/retry`
            ),
            {}
        );
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.send_failed"));
    }
}
function joinRoomForm(hub) {
    const hubHash = hub?.hub_hash || "";
    if (!joinRoomForms.value[hubHash]) {
        joinRoomForms.value[hubHash] = { name: "", key: "" };
    }
    return joinRoomForms.value[hubHash];
}
async function joinRoom(hub) {
    const form = (exposedSetupState?.joinRoomForm ?? joinRoomForm)(hub);
    const room = (form.name || "").trim();
    if (!room) {
        ToastUtils.warning(t("relay_chat.room_required"));
        return;
    }
    const key = (form.key || "").trim() || null;
    const joined = await (exposedSetupState?.joinRoomByName ?? joinRoomByName)(hub, room, { key });
    if (joined) {
        joinRoomForms.value[hub.hub_hash] = { name: "", key: "" };
    }
}
async function joinAvailableRoom(hub, room) {
    const roomName = String(room || "").trim();
    if (!hub || !roomName) {
        return;
    }
    const stored = Array.isArray(hub.stored_key_rooms) && hub.stored_key_rooms.includes(roomName);
    const keyed = Array.isArray(hub.available_keyed_rooms) && hub.available_keyed_rooms.includes(roomName);
    if (stored || !keyed) {
        await (exposedSetupState?.joinRoomByName ?? joinRoomByName)(hub, roomName);
        return;
    }
    const entered = await DialogUtils.prompt(t("relay_chat.room_key_prompt", { room: roomName }), "", {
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
    await (exposedSetupState?.joinRoomByName ?? joinRoomByName)(hub, roomName, { key });
}
function isBadKeyErrorText(text) {
    if (typeof text !== "string") {
        return false;
    }
    const lowered = text.trim().toLowerCase();
    // Match backend: require "bad key" so mode hints like "enable +k" do not wipe storage.
    return lowered.includes("bad key (+k)") || lowered.includes("bad key");
}
async function promptForRoomKey(room) {
    const entered = await DialogUtils.prompt(t("relay_chat.room_key_prompt", { room: room || "" }), "", {
        inputType: "password",
    });
    if (entered == null) {
        return null;
    }
    const key = String(entered).trim();
    return key || null;
}
async function handleBadKeyError(hubHash, room, messageText) {
    const roomName = (room || "").trim().toLowerCase();
    if (!hubHash || !roomName) {
        ToastUtils.error(messageText || t("relay_chat.bad_key"));
        return;
    }
    const flightKey = `${hubHash}:${roomName}`;
    if (badKeyPromptInFlight.value === flightKey) {
        return;
    }
    badKeyPromptInFlight.value = flightKey;
    try {
        ToastUtils.warning(t("relay_chat.bad_key"));
        const hub = hubs.value.find((h) => h.hub_hash === hubHash);
        if (!hub) {
            return;
        }
        try {
            await window.api.delete(
                apiPath(`/rrc/hubs/${hubHash}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(roomName)}/key`)
            );
        } catch {
            // Stored key may already be gone after the hub ERROR path.
        }
        const key = await (exposedSetupState?.promptForRoomKey ?? promptForRoomKey)(roomName);
        if (!key) {
            return;
        }
        await (exposedSetupState?.joinRoomByName ?? joinRoomByName)(hub, roomName, { key, prompted: true });
    } finally {
        if (badKeyPromptInFlight.value === flightKey) {
            badKeyPromptInFlight.value = null;
        }
    }
}
async function joinRoomByName(hub, room, { key = null, prompted = false } = {}) {
    try {
        const payload = { room, remember: true };
        if (key) {
            payload.key = key;
        }
        await window.api.post(apiPath(`/rrc/hubs/${hub.hub_hash}/rooms`), payload);
        if (hub.connected || hub.status === 2) {
            ToastUtils.info(t("relay_chat.join_requested"));
        } else {
            ToastUtils.success(t("relay_chat.joined_room"));
        }
        await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        return true;
    } catch (e) {
        const message = e.response?.data?.message || t("relay_chat.action_failed");
        if (!prompted && (exposedSetupState?.isBadKeyErrorText ?? isBadKeyErrorText)(message)) {
            await (exposedSetupState?.handleBadKeyError ?? handleBadKeyError)(hub.hub_hash, room, message);
            return false;
        }
        ToastUtils.error(message);
        return false;
    }
}
async function leaveRoom() {
    if (!selectedHub.value || !selectedRoom.value) {
        return;
    }
    const confirmed = await DialogUtils.confirmCustom(t("relay_chat.leave_room_confirm"));
    if (!confirmed) {
        return;
    }
    const room = selectedRoom.value;
    const draftHub = selectedHubHash.value;
    removedRoomKeys.value[(exposedSetupState?.roomTrackKey ?? roomTrackKey)(draftHub, room)] = true;
    try {
        await window.api.delete(
            apiPath(`/rrc/hubs/${selectedHubHash.value}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(room)}`)
        );
        // A left room is gone for good, so its draft goes with it.
        composer.value = "";
        saveDraft((exposedSetupState?._relayDraftKey ?? _relayDraftKey)(draftHub, room));
        selectedRoom.value = null;
        (exposedSetupState?.restoreViewAfterRoomClose ?? restoreViewAfterRoomClose)();
        messages.value = [];
        (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
        members.value = [];
        ToastUtils.success(t("relay_chat.left_room"));
        await (exposedSetupState?.fetchHubs ?? fetchHubs)();
    } catch (e) {
        delete removedRoomKeys.value[(exposedSetupState?.roomTrackKey ?? roomTrackKey)(draftHub, room)];
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}
async function clearMessages() {
    if (!selectedHub.value || !selectedRoom.value) {
        return;
    }
    const confirmed = await DialogUtils.confirm(t("relay_chat.clear_messages_confirm"));
    if (!confirmed) {
        return;
    }
    try {
        await window.api.delete(
            apiPath(
                `/rrc/hubs/${selectedHubHash.value}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(selectedRoom.value)}/messages`
            )
        );
        messages.value = [];
        (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
        ToastUtils.success(t("relay_chat.messages_cleared"));
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}
async function connectHub(hub) {
    try {
        await window.api.post(apiPath(`/rrc/hubs/${hub.hub_hash}/connect`));
        await (exposedSetupState?.fetchHubs ?? fetchHubs)();
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}
async function disconnectHub(hub) {
    try {
        await window.api.post(apiPath(`/rrc/hubs/${hub.hub_hash}/disconnect`));
        await (exposedSetupState?.fetchHubs ?? fetchHubs)();
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}
function openAddHub() {
    addHubForm.value = { hub_hash: "", name: "", dest_name: "" };
    addHubAdvancedOpen.value = false;
    showAddHub.value = true;
}
async function addHub() {
    const hubHash = addHubForm.value.hub_hash.trim();
    if (!hubHash) {
        ToastUtils.warning(t("relay_chat.invalid_hub_hash"));
        return;
    }
    try {
        const response = await window.api.post(apiPath("/rrc/hubs"), {
            hub_hash: hubHash,
            name: addHubForm.value.name.trim() || undefined,
            dest_name: addHubForm.value.dest_name.trim() || undefined,
            connect: true,
        });
        showAddHub.value = false;
        ToastUtils.success(t("relay_chat.hub_added"));
        await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        const added = response.data?.hub;
        if (added) {
            (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(added.hub_hash);
            expandedHubs.value[added.hub_hash] = true;
        }
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.invalid_hub_hash"));
    }
}
async function removeHub(hub) {
    const confirmed = await DialogUtils.confirm(t("relay_chat.remove_hub_confirm"));
    if (!confirmed) {
        return;
    }
    removedHubHashes.value[hub.hub_hash] = true;
    try {
        await window.api.delete(apiPath(`/rrc/hubs/${hub.hub_hash}`));
        if (selectedHubHash.value === hub.hub_hash) {
            (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(null);
        }
        ToastUtils.success(t("relay_chat.hub_removed"));
        await (exposedSetupState?.fetchHubs ?? fetchHubs)();
    } catch (e) {
        delete removedHubHashes.value[hub.hub_hash];
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}
function openSettings(hub) {
    settingsHubHash.value = hub.hub_hash;
    const defaultName = hub.hub_name_announced || hub.name || "";
    settingsForm.value = {
        auto_reconnect: hub.auto_reconnect !== false,
        auto_list: !!hub.auto_list,
        auto_who: !!hub.auto_who,
        nick: hub.nick_override || "",
        custom_name: hub.custom_name || "",
        default_name: defaultName,
        has_custom_name: Boolean(hub.custom_name),
        hub_icon: normalizeMdiIconName(hub.hub_icon),
    };
    showSettings.value = true;
}
function openIconPicker() {
    showIconPicker.value = true;
}
function onHubIconPicked(iconName) {
    settingsForm.value.hub_icon = normalizeMdiIconName(iconName);
}
async function saveSettings() {
    try {
        const payload = {
            auto_reconnect: settingsForm.value.auto_reconnect,
            auto_list: settingsForm.value.auto_list,
            auto_who: settingsForm.value.auto_who,
            nick: settingsForm.value.nick,
        };
        const trimmed = (settingsForm.value.custom_name || "").trim();
        if (!trimmed && settingsForm.value.has_custom_name) {
            payload.revert_custom_name = true;
        } else if (trimmed) {
            payload.custom_name = trimmed;
        }
        const icon = normalizeMdiIconName(settingsForm.value.hub_icon);
        const hadIcon = Boolean(settingsHub.value?.hub_icon);
        if (!icon && hadIcon) {
            payload.revert_hub_icon = true;
        } else if (icon) {
            payload.hub_icon = icon;
        }
        await window.api.patch(apiPath(`/rrc/hubs/${settingsHubHash.value}`), payload);
        showSettings.value = false;
        ToastUtils.success(t("relay_chat.settings_saved"));
        await (exposedSetupState?.fetchHubs ?? fetchHubs)();
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}
async function applyOptionsToAllHubs() {
    if (applyingOptionsToAllHubs.value) {
        return;
    }
    applyingOptionsToAllHubs.value = true;
    try {
        await window.api.post(apiPath("/rrc/hubs/options"), {
            auto_reconnect: settingsForm.value.auto_reconnect,
            auto_list: settingsForm.value.auto_list,
            auto_who: settingsForm.value.auto_who,
        });
        ToastUtils.success(t("relay_chat.auto_options_applied_all_hubs"));
        await (exposedSetupState?.fetchHubs ?? fetchHubs)();
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    } finally {
        applyingOptionsToAllHubs.value = false;
    }
}
function isHubAdded(destinationHash) {
    return hubs.value.some((hub) => hub.hub_hash === destinationHash);
}
function nodeName(node) {
    if (node.custom_display_name) {
        return node.custom_display_name;
    }
    if (node.display_name && node.display_name !== "Anonymous Peer") {
        return node.display_name;
    }
    return (exposedSetupState?.formatHash ?? formatHash)(node.destination_hash);
}
async function fetchDiscovered() {
    try {
        const response = await announcesApi.listAnnounces({
            params: {
                aspect: "rrc.hub",
                limit: 200,
                search: discoverySearch.value || undefined,
            },
        });
        discovered.value = response.data?.announces || [];
    } catch {
        discovered.value = [];
    }
}
async function refreshDiscovered() {
    discoveryLoading.value = true;
    try {
        await (exposedSetupState?.fetchDiscovered ?? fetchDiscovered)();
        ToastUtils.info(t("relay_chat.discovery_refreshed") + " (" + discovered.value.length + ")");
    } finally {
        discoveryLoading.value = false;
    }
}
function onDiscoverySearch() {
    if (discoverySearchTimer.value) {
        clearTimeout(discoverySearchTimer.value);
    }
    discoverySearchTimer.value = setTimeout(() => {
        (exposedSetupState?.fetchDiscovered ?? fetchDiscovered)();
    }, 300);
}
function upsertDiscovered(announce) {
    const index = discovered.value.findIndex((n) => n.destination_hash === announce.destination_hash);
    if (index >= 0) {
        discovered.value.splice(index, 1, announce);
    } else {
        discovered.value.unshift(announce);
    }
}
async function addFromDiscovery(node) {
    try {
        const response = await window.api.post(apiPath("/rrc/hubs"), {
            hub_hash: node.destination_hash,
            name: (exposedSetupState?.nodeName ?? nodeName)(node),
            dest_name: "rrc.hub",
            connect: true,
        });
        ToastUtils.success("relay_chat.discovery_added");
        await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        const added = response.data?.hub;
        if (added) {
            (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(added.hub_hash);
            expandedHubs.value[added.hub_hash] = true;
        }
        // Stay on the discovery view so several hubs can be added in
        // a row. the row button flips to Open once the hub is added.
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}
function openDiscovered(node) {
    (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(node.destination_hash);
    expandedHubs.value[node.destination_hash] = true;
    view.value = "chat";
}
function selectHostView() {
    view.value = "host";
    (exposedSetupState?.fetchServers ?? fetchServers)();
}
async function fetchServers() {
    try {
        const response = await window.api.get(apiPath("/rrc/servers"));
        const hubs = response.data?.hubs || [];
        for (const hub of hubs) {
            if (!roomForms.value[hub.id]) {
                roomForms.value[hub.id] = { name: "", topic: "", private: false };
            }
        }
        serverHubs.value = hubs;
        hostUptimeAnchorMs.value = Date.now();
        hostUptimeTick.value = 0;
    } catch {
        // relay chat hosting may be unavailable for this identity
    }
}
function openCreateHub() {
    createHubForm.value = {
        name: "",
        greeting: "",
        announce: true,
        announce_interval_seconds: DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
    };
    createAnnounceIntervalDraft.value = null;
    showCreateHub.value = true;
}
async function createServerHub() {
    try {
        await window.api.post(apiPath("/rrc/servers"), {
            name: createHubForm.value.name.trim() || undefined,
            greeting: createHubForm.value.greeting.trim() || undefined,
            announce: createHubForm.value.announce,
            announce_interval_seconds: createHubForm.value.announce_interval_seconds,
        });
        showCreateHub.value = false;
        ToastUtils.success(t("relay_chat.host_hub_created"));
        await (exposedSetupState?.fetchServers ?? fetchServers)();
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}
async function deleteServerHub(hub) {
    const confirmed = await DialogUtils.confirm(t("relay_chat.host_delete_hub_confirm"));
    if (!confirmed) {
        return;
    }
    try {
        await window.api.delete(apiPath(`/rrc/servers/${hub.id}`));
        ToastUtils.success(t("relay_chat.host_hub_deleted"));
        await (exposedSetupState?.fetchServers ?? fetchServers)();
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}
async function startServerHub(hub) {
    try {
        await window.api.post(apiPath(`/rrc/servers/${hub.id}/start`));
        await (exposedSetupState?.fetchServers ?? fetchServers)();
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}
async function stopServerHub(hub) {
    try {
        await window.api.post(apiPath(`/rrc/servers/${hub.id}/stop`));
        await (exposedSetupState?.fetchServers ?? fetchServers)();
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}
async function announceServerHub(hub) {
    try {
        await window.api.post(apiPath(`/rrc/servers/${hub.id}/announce`));
        ToastUtils.success(t("relay_chat.host_announced"));
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}
async function createRoom(hub) {
    const form = roomForms.value[hub.id] || {};
    const name = (form.name || "").trim();
    if (!name) {
        ToastUtils.warning(t("relay_chat.room_required"));
        return;
    }
    try {
        await window.api.post(apiPath(`/rrc/servers/${hub.id}/rooms`), {
            name,
            topic: (form.topic || "").trim() || undefined,
            private: !!form.private,
        });
        roomForms.value[hub.id] = { name: "", topic: "", private: false };
        ToastUtils.success(t("relay_chat.host_room_created"));
        await (exposedSetupState?.fetchServers ?? fetchServers)();
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}
async function deleteRoom(hub, room) {
    const confirmed = await DialogUtils.confirm(t("relay_chat.host_delete_room_confirm"));
    if (!confirmed) {
        return;
    }
    try {
        await window.api.delete(
            apiPath(`/rrc/servers/${hub.id}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(room)}`)
        );
        ToastUtils.success(t("relay_chat.host_room_deleted"));
        await (exposedSetupState?.fetchServers ?? fetchServers)();
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}
function openHostModeration(hub, { tab = "rooms", room = null } = {}) {
    if (!hub) {
        return;
    }
    if (tab === "members" && !hub.running) {
        ToastUtils.warning(t("relay_chat.host_hub_not_running"));
        return;
    }
    hostModeration.value = {
        hub,
        tab: tab === "members" ? "members" : "rooms",
        room: room || null,
    };
}
function closeHostModeration() {
    hostModeration.value = {
        hub: null,
        tab: "rooms",
        room: null,
    };
}
function copyHash(hash) {
    if (!hash) {
        return;
    }
    try {
        navigator.clipboard.writeText(hash);
        ToastUtils.success(t("relay_chat.hash_copied"));
    } catch {
        // clipboard may be unavailable
    }
}
async function shareHubLink({ hub_hash, name = "", room = "", aspect = "" } = {}) {
    const text = buildRelayShareMessage({
        hub: hub_hash,
        name,
        room,
        aspect,
    });
    if (!text) {
        ToastUtils.error(t("relay_chat.action_failed"));
        return;
    }
    try {
        await navigator.clipboard.writeText(text);
        ToastUtils.success(t("relay_chat.share_copied"));
    } catch {
        ToastUtils.error(t("relay_chat.action_failed"));
    }
}
async function joinHostedAsClient(hub) {
    if (!hub?.dest_hash) {
        return;
    }
    try {
        const response = await window.api.post(apiPath("/rrc/hubs"), {
            hub_hash: hub.dest_hash,
            name: hub.name || undefined,
            dest_name: "rrc.hub",
            connect: true,
        });
        ToastUtils.success(t("relay_chat.host_joined_as_client"));
        await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        const added = response.data?.hub;
        if (added) {
            (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(added.hub_hash);
            expandedHubs.value[added.hub_hash] = true;
        } else {
            (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(hub.dest_hash);
            expandedHubs.value[hub.dest_hash] = true;
        }
        view.value = "chat";
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
    }
}
async function leaveHostedAsClient(hub) {
    if (!hub?.dest_hash) {
        return;
    }
    const clientHub = hubs.value.find((h) => h.hub_hash === hub.dest_hash);
    if (!clientHub) {
        return;
    }
    await (exposedSetupState?.removeHub ?? removeHub)(clientHub);
}
function onRrcChange() {
    (exposedSetupState?.fetchHubs ?? fetchHubs)();
}
function onRrcMessage(json) {
    if (
        json.message &&
        json.message.kind === "error" &&
        (exposedSetupState?.isBadKeyErrorText ?? isBadKeyErrorText)(json.message.text)
    ) {
        (exposedSetupState?.handleBadKeyError ?? handleBadKeyError)(
            json.hub_hash,
            json.room || json.message.room,
            json.message.text
        );
    }
    if (json.message && json.message.delivery === "failed") {
        // One toast per message: re-pushes of the same seq must not
        // stack notifications on top of the in-line hint.
        // Key on the envelope id so a retried message that fails
        // again still warns. seq stays constant across retries.
        const key = `df-${json.hub_hash}-${json.room}-${json.message.mid || json.message.seq}`;
        if (!deliveryFailToasted.value.has(key)) {
            deliveryFailToasted.value.add(key);
            ToastUtils.warning(t("relay_chat.delivery_failed_toast"));
        }
    }
    if (json.hub_hash === selectedHubHash.value && json.room === selectedRoom.value && json.message) {
        const ignored = (exposedSetupState?.isIgnoredMsg ?? isIgnoredMsg)(json.message);
        if (!ignored && highlightWords.value.length) {
            (exposedSetupState?.applyLocalHighlightFlags ?? applyLocalHighlightFlags)([json.message]);
        }
        if (!ignored && pushLiveMessage(json.message)) {
            (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
            (exposedSetupState?._maybeAutoTranslateRelay ?? _maybeAutoTranslateRelay)(json.message);
            if (relayAtBottom.value) {
                (exposedSetupState?.scrollToBottom ?? scrollToBottom)();
            } else if (json.message.kind === "msg" || json.message.kind === "action") {
                newMessagesBelow.value += 1;
            }
        }
        if (json.message.kind === "system" || json.message.kind === "notice") {
            (exposedSetupState?.refreshMembers ?? refreshMembers)();
        }
        // Chat is already open: dismiss unread/mention badge without waiting
        // for a later hub list refresh race. Delivery-state re-pushes
        // carry no new content, so skip the POST for those. Both the
        // read mark and any hub refresh are throttled: a busy room
        // must not turn every inbound message into REST calls.
        if (!json.message.delivery) {
            (exposedSetupState?.scheduleRoomReadMark ?? scheduleRoomReadMark)(json.hub_hash, json.room);
        }
    } else if (
        json.message &&
        (json.message.kind === "msg" || json.message.kind === "action") &&
        !json.message.delivery
    ) {
        // delivery re-pushes carry a delivery field for own messages,
        // they are state updates on an existing entry, never toasts.
        const ignored = (exposedSetupState?.isIgnoredMsg ?? isIgnoredMsg)(json.message);
        const bump = !ignored && (exposedSetupState?.shouldBumpRoomMention ?? shouldBumpRoomMention)(json.message);
        if (!ignored) {
            const onRelayPage = resolveRoute()?.name === "relay-chat" || resolveRoute()?.name === "relay-chat-popout";
            if (!onRelayPage || json.hub_hash !== selectedHubHash.value || json.room !== selectedRoom.value) {
                ToastUtils.info(t("relay_chat.new_message_toast", { room: json.room || "" }));
            }
        }
        if (bump) {
            (exposedSetupState?.flagLocalRoomMention ?? flagLocalRoomMention)(json.hub_hash, json.room);
        }
        (exposedSetupState?.scheduleHubRefresh ?? scheduleHubRefresh)();
    } else {
        (exposedSetupState?.scheduleHubRefresh ?? scheduleHubRefresh)();
    }
}
function onRrcServerChange() {
    (exposedSetupState?.fetchServers ?? fetchServers)();
}
function onAnnounceEvent(json) {
    if (json.announce && json.announce.aspect === "rrc.hub") {
        (exposedSetupState?.upsertDiscovered ?? upsertDiscovered)(json.announce);
    }
}
function onWebsocketMessage(message) {
    let json;
    try {
        if (message && typeof message === "object" && typeof message.type === "string" && message.data === undefined) {
            json = message;
        } else {
            const raw = typeof message === "string" ? message : message?.data;
            json = typeof raw === "string" ? JSON.parse(raw) : message;
        }
    } catch {
        return;
    }
    if (!json || typeof json !== "object" || typeof json.type !== "string") {
        return;
    }
    switch (json.type) {
        case "rrc.change":
            return (exposedSetupState?.onRrcChange ?? onRrcChange)(json);
        case "rrc.message":
            return (exposedSetupState?.onRrcMessage ?? onRrcMessage)(json);
        case "rrc.server.change":
            return (exposedSetupState?.onRrcServerChange ?? onRrcServerChange)(json);
        case "announce":
            return (exposedSetupState?.onAnnounceEvent ?? onAnnounceEvent)(json);
        default:
            break;
    }
}

const orderedTabs = computed(() => {
    if (!Array.isArray(tabOrder.value) || tabOrder.value.length === 0) {
        return tabs.value;
    }
    const byId = new Map(tabs.value.map((t) => [t.id, t]));
    const ordered = [];
    for (const id of tabOrder.value) {
        const tab = byId.get(id);
        if (tab) {
            ordered.push(tab);
            byId.delete(id);
        }
    }
    for (const tab of byId.values()) {
        ordered.push(tab);
    }
    return ordered;
});
const rrcEnabled = computed(() => {
    return useConfigStore().config?.rrc_enabled !== false;
});
const composerByteLimit = computed(() => {
    return selectedHub.value?.max_msg_body_bytes || 350;
});
const composerByteCount = computed(() => {
    return (exposedSetupState?.composerByteLength ?? composerByteLength)(composer.value);
});
const composerByteWarning = computed(() => {
    return composerByteCount.value > composerByteLimit.value * 0.8;
});
const composerChromeStyle = computed(() => {
    return {
        paddingBottom: "max(0.625rem, env(safe-area-inset-bottom, 0px))",
    };
});
const composerContentPad = computed(() => {
    return `${composerOverlayHeight.value + 8}px`;
});
const scrollFabBottom = computed(() => {
    return `${composerOverlayHeight.value + 10}px`;
});
const showUnreadBadges = computed(() => {
    return useConfigStore().config?.rrc_unread_badges_enabled !== false;
});
const isPopoutMode = computed(() => {
    return Boolean(resolveRoute()?.meta?.isPopout);
});
const canModerateSelectedHub = computed(() => {
    if (!selectedHub.value) {
        return false;
    }
    return serverHubs.value.some((s) => s.running && s.dest_hash === selectedHub.value.hub_hash);
});
const botsKnownHubs = computed(() => {
    const seen = new Set();
    const out = [];
    for (const h of serverHubs.value) {
        if (h.dest_hash && !seen.has(h.dest_hash)) {
            seen.add(h.dest_hash);
            out.push({ hash: h.dest_hash, name: h.name });
        }
    }
    for (const h of hubs.value) {
        if (h.hub_hash && !seen.has(h.hub_hash)) {
            seen.add(h.hub_hash);
            out.push({ hash: h.hub_hash, name: h.hub_name });
        }
    }
    return out;
});
const effectiveSidebarCollapsed = computed(() => {
    return relaySidebarCollapsed.value && smUp.value && !isPopoutMode.value;
});
const selectedHub = computed(() => {
    return hubs.value.find((hub) => hub.hub_hash === selectedHubHash.value) || null;
});
const settingsHub = computed(() => {
    if (!settingsHubHash.value) {
        return null;
    }
    return hubs.value.find((hub) => hub.hub_hash === settingsHubHash.value) || null;
});
const hostModerationHub = computed(() => {
    const current = hostModeration.value.hub;
    if (!current) {
        return null;
    }
    // fetchServers swaps the serverHubs objects. Re-resolve by id
    // so the moderation page sees live running/uptime/clients.
    return serverHubs.value.find((s) => s.id === current.id) || current;
});
const settingsHubIconPreview = computed(() => {
    return normalizeMdiIconName(settingsForm.value.hub_icon) || DEFAULT_RRC_HUB_ICON;
});
const settingsHubStatusIconClass = computed(() => {
    const status = settingsHub.value?.status ?? 0;
    return (exposedSetupState?.statusIconColor ?? statusIconColor)(status);
});
const createAnnounceIntervalMinutes = computed(() => {
    return secondsToAnnounceMinutes(createHubForm.value.announce_interval_seconds);
});
const createAnnounceIntervalSliderPos = computed(() => {
    return announceMinutesToSliderPos(createAnnounceIntervalMinutes.value);
});
const createAnnounceIntervalMinutesShown = computed(() => {
    if (createAnnounceIntervalDraft.value != null) {
        return createAnnounceIntervalDraft.value;
    }
    return formatAnnounceIntervalMinutes(createAnnounceIntervalMinutes.value);
});
const createAnnounceIntervalLabel = computed(() => {
    return formatAnnounceIntervalMinutes(createAnnounceIntervalMinutes.value);
});
const hostAnnounceIntervalMinutes = computed(() => {
    return secondsToAnnounceMinutes(hostHubSettingsForm.value.announce_interval_seconds);
});
const hostAnnounceIntervalSliderPos = computed(() => {
    return announceMinutesToSliderPos(hostAnnounceIntervalMinutes.value);
});
const hostAnnounceIntervalMinutesShown = computed(() => {
    if (hostAnnounceIntervalDraft.value != null) {
        return hostAnnounceIntervalDraft.value;
    }
    return formatAnnounceIntervalMinutes(hostAnnounceIntervalMinutes.value);
});
const hostAnnounceIntervalLabel = computed(() => {
    return formatAnnounceIntervalMinutes(hostAnnounceIntervalMinutes.value);
});
const translateTargetSelectOptions = computed(() => {
    const userLocale = (useConfigStore().config?.locale || navigator.language || "en").slice(0, 2);
    let displayNames;
    try {
        displayNames = new Intl.DisplayNames([userLocale], { type: "language" });
    } catch {
        displayNames = { of: (code) => code };
    }
    const opts = (translationPacks.value || []).map((pack) => {
        const pair = String(pack.pair || "")
            .toLowerCase()
            .slice(0, 4);
        const from = pack.from || pair.slice(0, 2);
        const to = pack.to || pair.slice(2, 4);
        const fromName = displayNames.of(from) || from;
        const toName = displayNames.of(to) || to;
        return {
            value: pair,
            label: `${fromName} -> ${toName}`,
        };
    });
    return opts
        .filter((opt) => opt.value.length === 4)
        .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" }));
});
const useVirtualMessageList = computed(() => {
    if (messageTimeline.value.length < MIN_VIRTUAL_RELAY_ENTRIES) {
        return false;
    }
    return useConfigStore().config?.message_list_virtualization !== false;
});
const searchResults = computed(() => {
    return filterRelayMessages(messages.value, messageSearch.value, (msg) =>
        (exposedSetupState?.displayName ?? displayName)(msg)
    );
});
const filteredOnlineMembers = computed(() => {
    return filterRelayMembers(members.value, membersSearch.value);
});
const filteredOfflineMembers = computed(() => {
    return filterRelayMembers(offlineMembers.value, membersSearch.value);
});
const onlineMembers = computed(() => {
    return members.value;
});
const offlineMembers = computed(() => {
    if (!showMembers.value) {
        return [];
    }
    const onlineHashes = new Set(members.value.map((m) => m.hash));
    const seen = new Map();
    for (const msg of messages.value) {
        if (!msg.src || onlineHashes.has(msg.src) || seen.has(msg.src)) {
            continue;
        }
        seen.set(msg.src, { hash: msg.src, name: msg.nick || msg.src.slice(0, 12) });
    }
    return Array.from(seen.values()).sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
});

watch(relaySidebarCollapsed, (collapsed) => {
    saveFeatureSidebarCollapsed("relayChat", collapsed);
    (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
});
watch(selectedHubHash, () => {
    messageTranslations.value = {};
    (exposedSetupState?.closeRelayTranslateBar ?? closeRelayTranslateBar)(true);
    (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
    nextTick(() => (exposedSetupState?.bindComposerOverlayObserver ?? bindComposerOverlayObserver)());
});
watch(selectedRoom, () => {
    messageTranslations.value = {};
    (exposedSetupState?.closeRelayTranslateBar ?? closeRelayTranslateBar)(true);
    (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
    nextTick(() => (exposedSetupState?.bindComposerOverlayObserver ?? bindComposerOverlayObserver)());
});
watch(view, () => {
    (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
});
watch(composer, () => {
    nextTick(() => (exposedSetupState?.adjustComposerHeight ?? adjustComposerHeight)());
});

onBeforeMount(() => {
    exposedSetupState = getCurrentInstance()?.setupState ?? null;
    // Holds layout writes until restoreRelayLayout has read the saved
    // layout. Without this, mount time auto-selection persists an empty
    // layout over the saved one before the restore reads it.
    _suppressRelayLayoutPersist = true;
    setRelayPrefsErrorHandler(() => ToastUtils.warning(t("app.sync_error_generic")));
});

onMounted(() => {
    exposedSetupState = getCurrentInstance()?.setupState ?? null;

    onWsEvent(WS_EVENTS.RRC_CHANGE, onRrcChange);
    onWsEvent(WS_EVENTS.RRC_MESSAGE, onRrcMessage);
    onWsEvent(WS_EVENTS.RRC_SERVER_CHANGE, onRrcServerChange);
    onWsEvent(WS_EVENTS.ANNOUNCE, onAnnounceEvent);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    smMq.value = window.matchMedia("(min-width: 640px)");
    smUp.value = smMq.value.matches;
    smMq.value.addEventListener("change", onSmMqChange);
    hostUptimeAnchorMs.value = Date.now();
    hostUptimeTimer.value = window.setInterval(() => {
        if (view.value === "host" && serverHubs.value.some((h) => h.running)) {
            hostUptimeTick.value += 1;
        }
    }, 1000);
    if (typeof ResizeObserver !== "undefined") {
        _composerOverlayObserver = new ResizeObserver((entries) => {
            const el = entries[0] && entries[0].target;
            if (el) {
                composerOverlayHeight.value = el.offsetHeight;
            }
        });
        (exposedSetupState?.bindComposerOverlayObserver ?? bindComposerOverlayObserver)();
    }
    (exposedSetupState?.fetchHubs ?? fetchHubs)().then(() => {
        try {
            (exposedSetupState?.restoreRelayLayout ?? restoreRelayLayout)();
        } finally {
            _suppressRelayLayoutPersist = false;
        }
        (exposedSetupState?.applyPopoutRoute ?? applyPopoutRoute)();
        (exposedSetupState?.applyRouteQuery ?? applyRouteQuery)();
    });
    (exposedSetupState?.fetchServers ?? fetchServers)();
    if (!isPopoutMode.value) {
        (exposedSetupState?.fetchDiscovered ?? fetchDiscovered)();
    }
    (exposedSetupState?.loadTranslationPacks ?? loadTranslationPacks)();
    (exposedSetupState?.loadRelayPrefs ?? loadRelayPrefs)();
    // Config (and its identity_hash) arrives after mount on slow loads.
    // Prefs loaded under the "_" fallback bucket must be re-read under the
    // real identity once it is known, or saved toggles never apply.
    unwatchRelayIdentity.value = watch(
        () => useConfigStore().config?.identity_hash || "",
        (hash) => {
            // Only re-scope when the initial load fell back to "_". A
            // mid-session hash change while scoped to a real identity is
            // handled by onIdentitySwitched. Re-beginning here would let a
            // deferred write jump buckets.
            if (!hash || relayPrefsLoadedKey.value !== "_") {
                return;
            }
            // Prefs toggled before the identity was known live under "_".
            // Carry them into the real bucket only when it has none yet,
            // so an existing identity's prefs are never overwritten.
            const fallback = loadRelayPrefsFromStore("_");
            const real = loadRelayPrefsFromStore(hash);
            const realEmpty =
                real.ignored.length === 0 &&
                real.highlightWords.length === 0 &&
                !real.hideJoinPart &&
                real.showDuplicateCount !== false;
            const fallbackHasPrefs =
                fallback.ignored.length > 0 ||
                fallback.highlightWords.length > 0 ||
                fallback.hideJoinPart ||
                fallback.showDuplicateCount === false;
            identityScope?.beginIdentity?.(hash);
            if (realEmpty && fallbackHasPrefs) {
                saveRelayPrefs(hash, fallback);
            }
            (exposedSetupState?.loadRelayPrefs ?? loadRelayPrefs)();
            // The real bucket can differ from what "_" loaded: purge
            // newly ignored peers and re-filter presence in any open room.
            (exposedSetupState?.purgeIgnoredMessages ?? purgeIgnoredMessages)();
            (exposedSetupState?.refreshHighlightFlags ?? refreshHighlightFlags)();
            (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
        }
    );
});

onBeforeUnmount(() => {
    (exposedSetupState?.saveCurrentRoomDraft ?? saveCurrentRoomDraft)();
    if (_composerOverlayObserver) {
        _composerOverlayObserver.disconnect();
        _composerOverlayObserver = null;
    }
    offWsEvent(WS_EVENTS.RRC_CHANGE, onRrcChange);
    offWsEvent(WS_EVENTS.RRC_MESSAGE, onRrcMessage);
    offWsEvent(WS_EVENTS.RRC_SERVER_CHANGE, onRrcServerChange);
    offWsEvent(WS_EVENTS.ANNOUNCE, onAnnounceEvent);
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    if (discoverySearchTimer.value) {
        clearTimeout(discoverySearchTimer.value);
    }
    if (_hubRefreshTimer) {
        clearTimeout(_hubRefreshTimer);
        _hubRefreshTimer = null;
    }
    if (_readMarkTimers) {
        for (const timer of _readMarkTimers.values()) {
            clearTimeout(timer);
        }
        _readMarkTimers.clear();
    }
    if (hostUptimeTimer.value) {
        clearInterval(hostUptimeTimer.value);
        hostUptimeTimer.value = null;
    }
    if (smMq.value) {
        smMq.value.removeEventListener("change", onSmMqChange);
    }
    if (unwatchRelayIdentity.value) {
        unwatchRelayIdentity.value();
        unwatchRelayIdentity.value = null;
    }
    // Leaving the page must stop treating the last room as "viewed" so new
    // mentions while away can bump unread again.
    window.api.post(apiPath("/rrc/active/clear")).catch(() => {});
});
onBeforeRouteLeave((to, from, next) => {
    (exposedSetupState?.saveCurrentRoomDraft ?? saveCurrentRoomDraft)();
    (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
    next();
});

defineExpose({
    RELAY_HOST_MODAL_OVERLAY,
    RELAY_HOST_MODAL_PANEL_COMPACT,
    btnPrimary,
    btnSecondary,
    ICON_ONLY_TAB_IDS,
    btnIcon,
    btnIconSm,
    btnDanger,
    btnDangerSm,
    tabs,
    view,
    tabOrder,
    dragTabIndex,
    dragOverTabIndex,
    discovered,
    discoverySearch,
    discoverySearchTimer,
    discoveryLoading,
    serverHubs,
    roomForms,
    announceSliderPosMax,
    showCreateHub,
    createHubForm,
    createAnnounceIntervalDraft,
    showHostHubSettings,
    hostHubSettingsId,
    hostHubSettingsForm,
    hostAnnounceIntervalDraft,
    hubs,
    selectedHubHash,
    selectedRoom,
    expandedHubs,
    availableRoomsExpanded,
    availableRoomsRefreshing,
    hostUptimeTick,
    hostUptimeAnchorMs,
    hostUptimeTimer,
    relaySidebarCollapsed,
    relaySidebarWidthPx,
    relaySidebarDragging,
    smUp,
    smMq,
    showMembers,
    showSearch,
    messageSearch,
    membersSearch,
    memberDmLoadingHash,
    dragHubIndex,
    dragRoomHubHash,
    dragRoomIndex,
    sidebarMenu,
    messageMenu,
    translationPacks,
    messageTranslations,
    translateTargetBarOpen,
    translateTargetModalValue,
    translateTargetModalContext,
    isTranslateTargetModalWorking,
    isTranslatingComposer,
    relayTranslateAuto,
    bubbleTranslateBarIgnoreOutsideUntil,
    members,
    composer,
    replyTarget,
    sending,
    composerOverlayHeight,
    relayAtBottom,
    newMessagesBelow,
    nickCycle,
    deliveryFailToasted,
    unreadDividerSeq,
    ignoredPeers,
    highlightWords,
    hideJoinPart,
    showDuplicateCount,
    relayPrefsLoadedKey,
    unwatchRelayIdentity,
    applyingOptionsToAllHubs,
    localMentionRooms,
    showChatPrefs,
    highlightWordDraft,
    joinRoomForms,
    removedHubHashes,
    removedRoomKeys,
    hubsLoaded,
    badKeyPromptInFlight,
    showAddHub,
    addHubAdvancedOpen,
    addHubForm,
    showSettings,
    showIconPicker,
    settingsHubHash,
    settingsForm,
    hostModeration,
    orderedTabs,
    rrcEnabled,
    composerByteLimit,
    composerByteCount,
    composerByteWarning,
    composerChromeStyle,
    composerContentPad,
    scrollFabBottom,
    showUnreadBadges,
    isPopoutMode,
    canModerateSelectedHub,
    botsKnownHubs,
    effectiveSidebarCollapsed,
    selectedHub,
    settingsHub,
    hostModerationHub,
    settingsHubIconPreview,
    settingsHubStatusIconClass,
    createAnnounceIntervalMinutes,
    createAnnounceIntervalSliderPos,
    createAnnounceIntervalMinutesShown,
    createAnnounceIntervalLabel,
    hostAnnounceIntervalMinutes,
    hostAnnounceIntervalSliderPos,
    hostAnnounceIntervalMinutesShown,
    hostAnnounceIntervalLabel,
    translateTargetSelectOptions,
    useVirtualMessageList,
    searchResults,
    filteredOnlineMembers,
    filteredOfflineMembers,
    onlineMembers,
    offlineMembers,
    _invalidateMessageTimelineCache,
    _rebuildMessageTimelineCache,
    _prependMessageTimelineCache,
    _onMessagesScrollState,
    _draftIdentityKey,
    _relayDraftKey,
    _scopedIdentityKey,
    saveCurrentRoomDraft,
    loadRelayPrefs,
    persistRelayPrefs,
    isHiddenPresenceMessage,
    setHideJoinPart,
    showDupCount,
    setShowDuplicateCount,
    isOwnRelayMessage,
    isIgnoredMsg,
    isIgnoredAuthor,
    canIgnoreMessageAuthor,
    purgeIgnoredMessages,
    toggleIgnoreFromMenu,
    removeIgnoredPeerForMessage,
    removeIgnoredPeer,
    openChatPrefs,
    addHighlightWord,
    removeHighlightWord,
    matchesHighlightWords,
    applyLocalHighlightFlags,
    clearLocalHighlightFlags,
    refreshHighlightFlags,
    shouldBumpRoomMention,
    flagLocalRoomMention,
    applyLocalMentionRooms,
    clearLocalRoomMentionFlag,
    onIdentitySwitched,
    onWebsocketReconnected,
    softResyncOpenRoom,
    selectView,
    onTabDragStart,
    onTabDragOver,
    onTabDrop,
    onTabDragEnd,
    persistRelayLayout,
    restoreRelayLayout,
    selectDefaultRoom,
    orderedRoomsFor,
    availableRoomsFor,
    onCollapsedHubClick,
    _setSelectedHub,
    isExpanded,
    toggleHub,
    isAvailableRoomsExpanded,
    toggleAvailableRooms,
    isRefreshingAvailableRooms,
    refreshAvailableRooms,
    hostedHubUptimeSeconds,
    formatUptime,
    onCreateAnnounceIntervalSlider,
    onCreateAnnounceIntervalFocus,
    onCreateAnnounceIntervalInput,
    onCreateAnnounceIntervalBlur,
    onHostAnnounceIntervalSlider,
    onHostAnnounceIntervalFocus,
    onHostAnnounceIntervalInput,
    onHostAnnounceIntervalBlur,
    openHostHubSettings,
    saveHostHubSettings,
    hasCapability,
    onSidebarResizeStart,
    statusLabel,
    statusTextColor,
    statusIconColor,
    hubIconName,
    hubDisplayName,
    formatUnreadBadge,
    hubTotalUnread,
    roomUnreadCount,
    updateUnreadBadge,
    onSmMqChange,
    onHubDragStart,
    onHubDragOver,
    onHubDrop,
    onRoomDragStart,
    onRoomDragOver,
    onRoomDrop,
    onRoomDragEnd,
    openSidebarContextMenu,
    closeSidebarMenu,
    openMessageContextMenu,
    closeMessageMenu,
    openAddHubFromMenu,
    focusJoinRoomFromMenu,
    connectHubFromMenu,
    disconnectHubFromMenu,
    openSettingsFromMenu,
    copyHubAddressFromMenu,
    shareHubFromMenu,
    leaveRoomFromMenu,
    removeHubFromMenu,
    canQuoteMessage,
    canMentionMessageAuthor,
    replyWithQuoteFromMenu,
    mentionUserFromMenu,
    copyMessageFromMenu,
    canDmMessageAuthor,
    dmUserFromMenu,
    copyAuthorHashFromMenu,
    loadTranslationPacks,
    _relayTranslationCacheScope,
    _relayTranslatePrefsKey,
    _readRelayTranslatePrefs,
    _persistRelayTranslatePrefs,
    _persistTranslateTargetLang,
    hydrateRelayTranslationsFromCache,
    canTranslateRelayMessage,
    defaultRelayTranslatePair,
    closeRelayTranslateBar,
    onRelayTranslateBarClickOutside,
    openRelayTranslateFromMenu,
    toggleRelayComposeTranslate,
    confirmRelayTranslate,
    applyRelayComposeTranslation,
    translateRelayMessageFromMenu,
    applyRelayMessageTranslation,
    autoTranslateLoadedRelay,
    _maybeAutoTranslateRelay,
    onRelayOlderMessages,
    relayMessageTranslation,
    relayMessageDisplayText,
    toggleRelayMessageOriginal,
    sendModerationCommand,
    kickUserFromMenu,
    banUserFromMenu,
    insertMention,
    popoutChannel,
    applyPopoutRoute,
    applyRouteQuery,
    messageKey,
    formatDateDividerLabel,
    scrollToMessage,
    displayName,
    colorForHash,
    nameStyle,
    memberInitial,
    memberAvatarStyle,
    onMemberContextMenu,
    copyMemberHash,
    openMemberDm,
    formatTime,
    renderMessageHtml,
    handleMessageHtmlClick,
    openRelayRoomLink,
    openGeoOnMap,
    formatHash,
    timeAgo,
    encodeRoom,
    scheduleHubRefresh,
    scheduleRoomReadMark,
    fetchHubs,
    selectHub,
    openSearchResult,
    onBackFromRoom,
    restoreViewAfterRoomClose,
    selectRoom,
    clearLocalRoomUnread,
    markRoomRead,
    getMessagesScrollElement,
    roomTrackKey,
    isHubGone,
    isRoomGone,
    refreshMembers,
    bindComposerOverlayObserver,
    scrollToBottom,
    composerByteLength,
    adjustComposerHeight,
    onComposerKeydown,
    buildQuotePrefix,
    truncateToBytes,
    sendMessage,
    retryRelayMessage,
    joinRoomForm,
    joinRoom,
    joinAvailableRoom,
    isBadKeyErrorText,
    promptForRoomKey,
    handleBadKeyError,
    joinRoomByName,
    leaveRoom,
    clearMessages,
    connectHub,
    disconnectHub,
    openAddHub,
    addHub,
    removeHub,
    openSettings,
    openIconPicker,
    onHubIconPicked,
    saveSettings,
    applyOptionsToAllHubs,
    isHubAdded,
    nodeName,
    fetchDiscovered,
    refreshDiscovered,
    onDiscoverySearch,
    upsertDiscovered,
    addFromDiscovery,
    openDiscovered,
    selectHostView,
    fetchServers,
    openCreateHub,
    createServerHub,
    deleteServerHub,
    startServerHub,
    stopServerHub,
    announceServerHub,
    createRoom,
    deleteRoom,
    openHostModeration,
    closeHostModeration,
    copyHash,
    shareHubLink,
    joinHostedAsClient,
    leaveHostedAsClient,
    onRrcChange,
    onRrcMessage,
    onRrcServerChange,
    onAnnounceEvent,
    onWebsocketMessage,
    saveDraft,
    loadDraft,
    pushLiveMessage,
    messages,
    messageTimeline,
    messageTimelineCache,
    messageTimelineCacheSignature,
    hasMorePrevious,
    isLoadingPrevious,
    loadPreviousInFlight,
    roomSelectSequence,
    expandedPresenceGroups,
    tailTrimmed,
    reloadingLatest,
    oldestLoadedSeq,
    loadPreviousMessages,
    onMessagesScroll,
    timelineEntryKey,
    isPresenceGroupExpanded,
    togglePresenceGroup,
    formatPresenceGroupSummary,
    lastDraftIdentityKey,
    identityScope,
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
