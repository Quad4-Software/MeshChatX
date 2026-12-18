<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex-1 flex flex-col min-h-0">
        <div class="p-3 border-b border-sem-border space-y-2">
            <div class="flex gap-1.5 items-center">
                <div class="relative flex-1 min-w-0">
                    <input
                        :value="nodesSearchTerm"
                        type="text"
                        :placeholder="$t('nomadnet.search_placeholder_announces', { count: totalNodesCount })"
                        class="input-field w-full min-w-0 rounded-none"
                        :class="{ 'pr-7': isSearchingNodes }"
                        @input="onNodesSearchInput"
                    />
                    <span
                        v-if="isSearchingNodes"
                        class="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-sem-fg-muted"
                        :title="$t('nomadnet.searching_announces')"
                    >
                        <MaterialDesignIcon icon-name="loading" class="size-4 animate-spin" />
                    </span>
                </div>
                <button
                    type="button"
                    class="shrink-0 self-center inline-flex items-center justify-center p-0.5 rounded-sm text-sem-fg-muted hover:text-sem-info dark:hover:text-sem-info transition-colors leading-none"
                    :title="$t('nomadnet.sidebar_selection_mode')"
                    :class="{ 'text-sem-info': announcesSelectionMode }"
                    @click="toggleAnnouncesSelectionMode"
                >
                    <span class="block size-[14px]">
                        <MaterialDesignIcon icon-name="checkbox-multiple-marked-outline" />
                    </span>
                </button>
            </div>
            <select
                :value="announcesSort"
                class="input-field w-full min-w-0 rounded-none text-[11px] leading-tight py-0.5 px-2"
                :title="$t('nomadnet.sort_announces')"
                @change="onAnnouncesSortChange"
            >
                <option value="last_announced">{{ $t("nomadnet.sort_last_announced") }}</option>
                <option value="newest_discovered">{{ $t("nomadnet.sort_newest_discovered") }}</option>
                <option value="most_announced">{{ $t("nomadnet.sort_most_announced") }}</option>
                <option value="name">{{ $t("nomadnet.sort_name") }}</option>
            </select>
            <div v-if="announcesSelectionMode" class="flex flex-col gap-2 px-2 py-2 bg-sem-info/15 rounded-lg">
                <div class="flex items-center gap-2 min-w-0 w-full">
                    <div class="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                        <input
                            type="checkbox"
                            :checked="allVisibleAnnouncesSelected"
                            class="rounded-sm border-sem-border text-sem-info focus:ring-sem-accent shrink-0"
                            @change="toggleSelectAllVisibleAnnounces"
                        />
                        <span class="text-xs font-semibold text-sem-info truncate leading-none">
                            {{ $t("nomadnet.bulk_selected_count", { count: selectedAnnounceHashes.length }) }}
                        </span>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        <button
                            type="button"
                            class="inline-flex items-center whitespace-nowrap rounded px-0 py-0.5 text-xs font-bold leading-none text-sem-warning hover:underline disabled:pointer-events-none disabled:opacity-40"
                            :disabled="selectedAnnounceHashes.length === 0"
                            @click="bulkAddSelectedAnnouncesToFavourites"
                        >
                            {{ $t("nomadnet.bulk_add_to_favourites") }}
                        </button>
                        <button
                            type="button"
                            class="inline-flex items-center whitespace-nowrap rounded px-0 py-0.5 text-xs font-bold leading-none text-sem-danger hover:underline disabled:pointer-events-none disabled:opacity-40"
                            :disabled="selectedAnnounceHashes.length === 0"
                            @click="bulkBanishSelectedAnnounces"
                        >
                            {{ $t("nomadnet.bulk_block_nodes") }}
                        </button>
                    </div>
                </div>
            </div>
        </div>
        <div class="flex-1 min-h-0 px-2 pb-4">
            <SidebarVirtualList
                v-if="searchedNodes.length >= MIN_VIRTUAL_SIDEBAR_ITEMS"
                class="h-full pt-2"
                :items="searchedNodes"
                :item-key="(item) => item.destination_hash"
                @scroll="onNodesScroll"
            >
                <template #item="{ item: node }">
                    <div
                        class="announce-card relative mb-2"
                        :class="[
                            node.destination_hash === selectedDestinationHash ? 'announce-card--active' : '',
                            announcesSelectionMode && selectedAnnounceHashes.includes(node.destination_hash)
                                ? 'ring-1 ring-sem-info dark:ring-sem-info/50'
                                : '',
                        ]"
                        @contextmenu="openAnnounceContextMenu($event, node)"
                    >
                        <NomadSidebarBanishedOverlay :node="node" :is-blocked="isBlocked" />

                        <div
                            class="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
                            @click="onAnnounceRowActivate(node)"
                        >
                            <div v-if="announcesSelectionMode" class="my-auto shrink-0 px-0.5" @click.stop>
                                <input
                                    type="checkbox"
                                    :checked="selectedAnnounceHashes.includes(node.destination_hash)"
                                    class="rounded-sm border-sem-border text-sem-info focus:ring-sem-accent"
                                    @change="toggleSelectAnnounce(node.destination_hash)"
                                />
                            </div>
                            <div class="announce-card__icon shrink-0">
                                <MaterialDesignIcon icon-name="satellite-uplink" class="w-5 h-5" />
                            </div>
                            <div class="min-w-0 flex-1">
                                <div
                                    class="text-sm font-semibold text-sem-fg truncate"
                                    :title="node.custom_display_name || node.display_name"
                                >
                                    {{ node.custom_display_name || node.display_name }}
                                </div>
                                <div class="text-xs text-sem-fg-muted flex flex-col gap-0.5">
                                    <span class="truncate">{{
                                        $t("nomadnet.announced_time_ago", {
                                            time: formatTimeAgoForI18n(node.updated_at),
                                        })
                                    }}</span>
                                    <span
                                        class="cursor-pointer hover:text-sem-info dark:hover:text-sem-info inline-flex items-center"
                                        :title="$t('common.copy_to_clipboard')"
                                        @click.stop="copyToClipboard(node.destination_hash, 'Address')"
                                    >
                                        {{ formatDestinationHash(node.destination_hash) }}
                                    </span>
                                </div>
                            </div>
                        </div>
                        <div class="shrink-0">
                            <DropDownMenu>
                                <template #button>
                                    <IconButton>
                                        <MaterialDesignIcon icon-name="dots-vertical" class="w-5 h-5" />
                                    </IconButton>
                                </template>
                                <template #items>
                                    <DropDownMenuItem
                                        v-if="!isBlocked(node.identity_hash)"
                                        @click.stop="onBlockNode(node)"
                                    >
                                        <MaterialDesignIcon icon-name="gavel" class="w-5 h-5 text-sem-danger" />
                                        <span class="text-sem-danger">{{ $t("nomadnet.block_node") }}</span>
                                    </DropDownMenuItem>
                                    <DropDownMenuItem v-else @click.stop="onUnblockNode(node.identity_hash)">
                                        <MaterialDesignIcon icon-name="check-circle" class="w-5 h-5 text-sem-success" />
                                        <span class="text-sem-success">{{ $t("nomadnet.lift_banishment") }}</span>
                                    </DropDownMenuItem>
                                </template>
                            </DropDownMenu>
                        </div>
                    </div>
                </template>
            </SidebarVirtualList>
            <div
                v-else-if="searchedNodes.length > 0"
                class="h-full overflow-y-auto space-y-2 pt-2"
                @scroll="onNodesScroll"
            >
                <div
                    v-for="node of searchedNodes"
                    :key="node.destination_hash"
                    class="announce-card relative"
                    :class="[
                        node.destination_hash === selectedDestinationHash ? 'announce-card--active' : '',
                        announcesSelectionMode && selectedAnnounceHashes.includes(node.destination_hash)
                            ? 'ring-1 ring-sem-info dark:ring-sem-info/50'
                            : '',
                    ]"
                    @contextmenu="openAnnounceContextMenu($event, node)"
                >
                    <div
                        v-if="configStore.config.banished_effect_enabled && isBlocked(node.identity_hash)"
                        class="banished-overlay"
                        :style="{ background: configStore.config.banished_color + '33' }"
                    >
                        <span
                            class="banished-text text-[10px]! opacity-100! tracking-widest! border! px-1! py-0.5! text-white! shadow-lg!"
                            :style="{ 'background-color': configStore.config.banished_color }"
                            >{{ configStore.config.banished_text }}</span
                        >
                    </div>
                    <div
                        class="flex items-center gap-3 flex-1 min-w-0 cursor-pointer"
                        @click="onAnnounceRowActivate(node)"
                    >
                        <div v-if="announcesSelectionMode" class="my-auto shrink-0 px-0.5" @click.stop>
                            <input
                                type="checkbox"
                                :checked="selectedAnnounceHashes.includes(node.destination_hash)"
                                class="rounded-sm border-sem-border text-sem-info focus:ring-sem-accent"
                                @change="toggleSelectAnnounce(node.destination_hash)"
                            />
                        </div>
                        <div class="announce-card__icon shrink-0">
                            <MaterialDesignIcon icon-name="satellite-uplink" class="w-5 h-5" />
                        </div>
                        <div class="min-w-0 flex-1">
                            <div
                                class="text-sm font-semibold text-sem-fg truncate"
                                :title="node.custom_display_name || node.display_name"
                            >
                                {{ node.custom_display_name || node.display_name }}
                            </div>
                            <div class="text-xs text-sem-fg-muted flex flex-col gap-0.5">
                                <span class="truncate">{{
                                    $t("nomadnet.announced_time_ago", {
                                        time: formatTimeAgoForI18n(node.updated_at),
                                    })
                                }}</span>
                                <span
                                    class="cursor-pointer hover:text-sem-info dark:hover:text-sem-info inline-flex items-center"
                                    :title="$t('common.copy_to_clipboard')"
                                    @click.stop="copyToClipboard(node.destination_hash, 'Address')"
                                >
                                    {{ formatDestinationHash(node.destination_hash) }}
                                </span>
                            </div>
                        </div>
                    </div>
                    <div class="shrink-0">
                        <DropDownMenu>
                            <template #button>
                                <IconButton>
                                    <MaterialDesignIcon icon-name="dots-vertical" class="w-5 h-5" />
                                </IconButton>
                            </template>
                            <template #items>
                                <DropDownMenuItem v-if="!isBlocked(node.identity_hash)" @click.stop="onBlockNode(node)">
                                    <MaterialDesignIcon icon-name="gavel" class="w-5 h-5 text-sem-danger" />
                                    <span class="text-sem-danger">{{ $t("nomadnet.block_node") }}</span>
                                </DropDownMenuItem>
                                <DropDownMenuItem v-else @click.stop="onUnblockNode(node.identity_hash)">
                                    <MaterialDesignIcon icon-name="check-circle" class="w-5 h-5 text-sem-success" />
                                    <span class="text-sem-success">{{ $t("nomadnet.lift_banishment") }}</span>
                                </DropDownMenuItem>
                            </template>
                        </DropDownMenu>
                    </div>
                </div>

                <!-- loading more spinner -->
                <div v-if="isLoadingMoreNodes" class="p-4 text-center">
                    <MaterialDesignIcon icon-name="loading" class="size-6 animate-spin text-sem-fg-muted" />
                </div>
            </div>
            <div v-else-if="isSearchingNodes && nodesSearchTerm.trim() !== ''" class="empty-state empty-state--panel">
                <MaterialDesignIcon icon-name="loading" class="w-8 h-8 animate-spin" />
                <div class="font-semibold">{{ $t("nomadnet.searching_announces") }}</div>
            </div>
            <div v-else-if="nodesSearchTerm.trim() !== ''" class="empty-state empty-state--panel">
                <MaterialDesignIcon icon-name="radar" class="w-8 h-8" />
                <div class="font-semibold">{{ $t("nomadnet.no_search_results_peers") }}</div>
            </div>
            <div v-else class="empty-state empty-state--panel">
                <MaterialDesignIcon icon-name="radar" class="w-8 h-8" />
                <div class="font-semibold">{{ $t("nomadnet.no_announces_yet") }}</div>
                <div class="text-sm text-sem-fg-muted">
                    {{ $t("nomadnet.listening_for_peers") }}
                </div>
            </div>
            <div v-if="isLoadingMoreNodes && searchedNodes.length >= MIN_VIRTUAL_SIDEBAR_ITEMS" class="p-4 text-center">
                <MaterialDesignIcon icon-name="loading" class="size-6 animate-spin text-sem-fg-muted" />
            </div>
        </div>

        <!-- Announce Context Menu (right-click, Teleport to body) -->
        <Teleport to="body">
            <ContextMenuPanel
                v-click-outside="{
                    handler: () => {
                        if (!announceContextMenu.justOpened) closeContextMenus();
                    },
                    capture: true,
                    isActive: announceContextMenu.show,
                }"
                :show="announceContextMenu.show"
                :x="announceContextMenu.x"
                :y="announceContextMenu.y"
                panel-class="z-200"
            >
                <ContextMenuItem
                    v-if="!isFavourite(announceContextMenu.node?.destination_hash)"
                    @click="addFavouriteFromContext"
                >
                    <MaterialDesignIcon icon-name="star-outline" class="size-4 text-sem-warning" />
                    {{ $t("nomadnet.add_favourite") }}
                </ContextMenuItem>
                <ContextMenuItem
                    v-if="!isBlocked(announceContextMenu.node?.identity_hash)"
                    item-class="text-sem-danger"
                    @click="blockAnnounceFromContext"
                >
                    <MaterialDesignIcon icon-name="gavel" class="size-4 text-sem-danger" />
                    {{ $t("nomadnet.block_node") }}
                </ContextMenuItem>
                <ContextMenuItem v-else item-class="text-sem-success" @click="unblockAnnounceFromContext">
                    <MaterialDesignIcon icon-name="check-circle" class="size-4 text-sem-success" />
                    {{ $t("nomadnet.lift_banishment") }}
                </ContextMenuItem>
            </ContextMenuPanel>
        </Teleport>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ContextMenuItem from "../contextmenu/ContextMenuItem.vue";
import ContextMenuPanel from "../contextmenu/ContextMenuPanel.vue";
import NomadSidebarBanishedOverlay from "./NomadSidebarBanishedOverlay.vue";
import DropDownMenu from "../DropDownMenu.vue";
import IconButton from "../IconButton.vue";
import DropDownMenuItem from "../DropDownMenuItem.vue";
import { MIN_VIRTUAL_SIDEBAR_ITEMS } from "../../js/sidebarListVirtual.js";
import SidebarVirtualList from "../SidebarVirtualList.vue";

defineProps({
    nodesSearchTerm: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    totalNodesCount: { type: Number, required: true },
    isSearchingNodes: { type: Boolean, required: true },
    onNodesSearchInput: { type: Function, required: true },
    announcesSelectionMode: { type: Boolean, required: true },
    toggleAnnouncesSelectionMode: { type: Function, required: true },
    announcesSort: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    onAnnouncesSortChange: { type: Function, required: true },
    allVisibleAnnouncesSelected: { type: Boolean, required: true },
    toggleSelectAllVisibleAnnounces: { type: Function, required: true },
    selectedAnnounceHashes: { type: Array, required: true },
    bulkAddSelectedAnnouncesToFavourites: { type: Function, required: true },
    bulkBanishSelectedAnnounces: { type: Function, required: true },
    searchedNodes: { type: Array, required: true },
    onNodesScroll: { type: Function, required: true },
    selectedDestinationHash: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    openAnnounceContextMenu: { type: Function, required: true },
    isBlocked: { type: Function, required: true },
    onAnnounceRowActivate: { type: Function, required: true },
    toggleSelectAnnounce: { type: Function, required: true },
    formatTimeAgoForI18n: { type: Function, required: true },
    copyToClipboard: { type: Function, required: true },
    formatDestinationHash: { type: Function, required: true },
    onBlockNode: { type: Function, required: true },
    onUnblockNode: { type: Function, required: true },
    configStore: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    isLoadingMoreNodes: { type: Boolean, required: true },
    announceContextMenu: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    closeContextMenus: { type: Function, required: true },
    isFavourite: { type: Function, required: true },
    addFavouriteFromContext: { type: Function, required: true },
    blockAnnounceFromContext: { type: Function, required: true },
    unblockAnnounceFromContext: { type: Function, required: true },
});
</script>

<style scoped>
@reference "../../style.css";
.announce-card {
    @apply flex flex-nowrap items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-sem-surface-muted/80 hover:z-10;
}
.announce-card--active {
    @apply bg-sem-info/15 dark:bg-sem-info/15;
}
.announce-card__icon {
    @apply w-9 h-9 rounded-lg bg-sem-surface-muted flex items-center justify-center text-gray-500 dark:text-sem-fg-secondary;
}
</style>
