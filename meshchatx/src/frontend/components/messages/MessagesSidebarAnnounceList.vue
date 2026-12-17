<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- discover -->
    <div
        v-if="tab === 'announces'"
        :class="['flex-1 flex flex-col bg-sem-canvas border-sem-border overflow-hidden min-h-0', edgeBorderClass]"
    >
        <!-- search + filters -->
        <div class="p-1 border-b border-sem-border space-y-1.5">
            <SearchInput
                :model-value="peersSearchTerm"
                :placeholder="$t('messages.search_placeholder_announces', { count: totalPeersCount })"
                :loading="isSearchingAnnounces"
                compact
                @update:model-value="onPeersSearchInput"
            />
            <SidebarFilterBar
                context="announces"
                :active="activeAnnounceFilterIds"
                @toggle="onAnnounceFilterToggle"
                @defs-changed="onSidebarDefsChanged"
            />
        </div>

        <!-- peers -->
        <div class="flex h-full flex-col">
            <SidebarVirtualList
                v-if="searchedPeers.length >= MIN_VIRTUAL_SIDEBAR_ITEMS"
                class="h-full w-full"
                :items="searchedPeers"
                :item-key="(item) => item.destination_hash"
                @scroll="onPeersScroll"
            >
                <template #item="{ item: peer }">
                    <div
                        v-memo="[
                            peer.destination_hash,
                            peer.updated_at,
                            peer.hops,
                            peer.snr,
                            selectedDestinationHash === peer.destination_hash,
                            configStore.config.banished_effect_enabled && isBlocked(peer.destination_hash),
                            timeAgoTick,
                            isRightSidebar,
                        ]"
                        :class="[
                            'flex cursor-pointer p-2 relative',
                            selectionEdgeBorderClass,
                            peer.destination_hash === selectedDestinationHash
                                ? 'bg-sem-accent/10 border-sem-accent'
                                : 'bg-sem-surface border-transparent hover:bg-sem-surface-muted/80',
                        ]"
                        @click="onPeerClick(peer)"
                    >
                        <!-- banished overlay -->
                        <div
                            v-if="configStore.config.banished_effect_enabled && isBlocked(peer.destination_hash)"
                            class="banished-overlay"
                            :style="{ background: configStore.config.banished_color + '33' }"
                        >
                            <span
                                class="banished-text text-[10px]! opacity-100! tracking-widest! border! px-1! py-0.5! text-white! shadow-lg!"
                                :style="{ 'background-color': configStore.config.banished_color }"
                                >{{ configStore.config.banished_text }}</span
                            >
                        </div>

                        <div class="my-auto mr-2">
                            <LxmfUserIcon
                                :custom-image="peer.contact_image"
                                :icon-name="peer.lxmf_user_icon?.icon_name"
                                :icon-foreground-colour="peer.lxmf_user_icon?.foreground_colour"
                                :icon-background-colour="peer.lxmf_user_icon?.background_colour"
                                icon-class="shrink-0"
                                :icon-style="messageIconStyle"
                            />
                        </div>
                        <div class="min-w-0 flex-1">
                            <div class="text-sem-fg truncate" :title="peer.custom_display_name ?? peer.display_name">
                                {{ peer.custom_display_name ?? peer.display_name }}
                            </div>
                            <div class="flex space-x-1 text-sem-fg-muted text-sm">
                                <!-- time ago -->
                                <span class="flex my-auto space-x-1">
                                    {{ formatTimeAgo(peer.updated_at) }}
                                </span>

                                <!-- hops away -->
                                <span
                                    v-if="peer.hops != null && peer.hops !== 128"
                                    class="flex my-auto text-sm text-sem-fg-muted space-x-1"
                                >
                                    <span>•</span>
                                    <span v-if="peer.hops === 0 || peer.hops === 1">{{ $t("messages.direct") }}</span>
                                    <span v-else>{{ $t("messages.hops", { count: peer.hops }) }}</span>
                                </span>

                                <!-- snr -->
                                <span v-if="peer.snr != null" class="flex my-auto space-x-1">
                                    <span>•</span>
                                    <span>{{ $t("messages.snr", { snr: peer.snr }) }}</span>
                                </span>
                            </div>
                        </div>
                    </div>
                </template>
            </SidebarVirtualList>
            <div v-else class="h-full overflow-y-auto" @scroll="onPeersScroll">
                <div v-if="searchedPeers.length > 0" class="w-full">
                    <div
                        v-for="peer of searchedPeers"
                        :key="peer.destination_hash"
                        v-memo="[
                            peer.destination_hash,
                            peer.updated_at,
                            peer.hops,
                            peer.snr,
                            selectedDestinationHash === peer.destination_hash,
                            configStore.config.banished_effect_enabled && isBlocked(peer.destination_hash),
                            timeAgoTick,
                            isRightSidebar,
                        ]"
                        :class="[
                            'flex cursor-pointer p-2 relative',
                            selectionEdgeBorderClass,
                            peer.destination_hash === selectedDestinationHash
                                ? 'bg-sem-accent/10 border-sem-accent'
                                : 'bg-sem-surface border-transparent hover:bg-sem-surface-muted/80',
                        ]"
                        @click="onPeerClick(peer)"
                    >
                        <!-- banished overlay -->
                        <div
                            v-if="configStore.config.banished_effect_enabled && isBlocked(peer.destination_hash)"
                            class="banished-overlay"
                            :style="{ background: configStore.config.banished_color + '33' }"
                        >
                            <span
                                class="banished-text text-[10px]! opacity-100! tracking-widest! border! px-1! py-0.5! text-white! shadow-lg!"
                                :style="{ 'background-color': configStore.config.banished_color }"
                                >{{ configStore.config.banished_text }}</span
                            >
                        </div>

                        <div class="my-auto mr-2">
                            <LxmfUserIcon
                                :custom-image="peer.contact_image"
                                :icon-name="peer.lxmf_user_icon?.icon_name"
                                :icon-foreground-colour="peer.lxmf_user_icon?.foreground_colour"
                                :icon-background-colour="peer.lxmf_user_icon?.background_colour"
                                icon-class="shrink-0"
                                :icon-style="messageIconStyle"
                            />
                        </div>
                        <div class="min-w-0 flex-1">
                            <div class="text-sem-fg truncate" :title="peer.custom_display_name ?? peer.display_name">
                                {{ peer.custom_display_name ?? peer.display_name }}
                            </div>
                            <div class="flex space-x-1 text-sem-fg-muted text-sm">
                                <!-- time ago -->
                                <span class="flex my-auto space-x-1">
                                    {{ formatTimeAgo(peer.updated_at) }}
                                </span>

                                <!-- hops away -->
                                <span
                                    v-if="peer.hops != null && peer.hops !== 128"
                                    class="flex my-auto text-sm text-sem-fg-muted space-x-1"
                                >
                                    <span>•</span>
                                    <span v-if="peer.hops === 0 || peer.hops === 1">{{ $t("messages.direct") }}</span>
                                    <span v-else>{{ $t("messages.hops", { count: peer.hops }) }}</span>
                                </span>

                                <!-- snr -->
                                <span v-if="peer.snr != null" class="flex my-auto space-x-1">
                                    <span>•</span>
                                    <span>{{ $t("messages.snr", { snr: peer.snr }) }}</span>
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
                <div
                    v-else-if="isSearchingAnnounces && peersSearchTerm.trim() !== ''"
                    class="mx-auto my-auto text-center leading-5"
                >
                    <div class="flex flex-col text-sem-fg">
                        <div class="mx-auto mb-1 text-sem-fg-muted">
                            <MaterialDesignIcon icon-name="loading" class="size-6 animate-spin" />
                        </div>
                        <div class="font-semibold">{{ $t("messages.searching_announces") }}</div>
                    </div>
                </div>
                <div v-else-if="peersSearchTerm.trim() !== ''" class="mx-auto my-auto text-center leading-5">
                    <div class="flex flex-col text-sem-fg">
                        <div class="mx-auto mb-1 text-sem-fg-muted">
                            <MaterialDesignIcon icon-name="account-off-outline" class="size-6" />
                        </div>
                        <div class="font-semibold">{{ $t("messages.no_search_results") }}</div>
                        <div>{{ $t("messages.no_search_results_peers") }}</div>
                    </div>
                </div>
                <div v-else class="mx-auto my-auto text-center leading-5">
                    <div class="flex flex-col text-sem-fg">
                        <div class="mx-auto mb-1 text-sem-fg-muted">
                            <MaterialDesignIcon icon-name="account-search-outline" class="size-6" />
                        </div>
                        <div class="font-semibold">{{ $t("messages.no_peers_discovered") }}</div>
                        <div>{{ $t("messages.waiting_for_announce") }}</div>
                        <div class="mt-3 flex flex-wrap justify-center gap-2">
                            <button
                                type="button"
                                class="primary-chip text-sm"
                                data-testid="announces-announce-now"
                                @click="announceNow"
                            >
                                {{ $t("messages.announce_now") }}
                            </button>
                            <RouterLink :to="{ name: 'interfaces' }" class="secondary-chip text-sm">
                                {{ $t("app.open_interfaces") }}
                            </RouterLink>
                        </div>
                    </div>
                </div>
            </div>
            <div v-if="isLoadingMoreAnnounces" class="shrink-0 p-4 text-center">
                <MaterialDesignIcon icon-name="loading" class="size-6 animate-spin text-sem-fg-muted" />
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SearchInput from "../SearchInput.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";
import { MIN_VIRTUAL_SIDEBAR_ITEMS } from "../../js/sidebarListVirtual.js";
import SidebarVirtualList from "../SidebarVirtualList.vue";
import SidebarFilterBar from "./SidebarFilterBar.vue";

const configStore = useConfigStore();

defineProps({
    tab: { type: String, required: true },
    edgeBorderClass: { type: String, required: true },
    peersSearchTerm: { type: String, required: true },
    totalPeersCount: { type: Number, required: true },
    isSearchingAnnounces: { type: Boolean, required: true },
    onPeersSearchInput: { type: Function, required: true },
    activeAnnounceFilterIds: { type: Array, required: true },
    onAnnounceFilterToggle: { type: Function, required: true },
    onSidebarDefsChanged: { type: Function, required: true },
    searchedPeers: { type: Array, required: true },
    onPeersScroll: { type: Function, required: true },
    selectedDestinationHash: { type: String, required: true },
    isBlocked: { type: Function, required: true },
    timeAgoTick: { type: Number, required: true },
    isRightSidebar: { type: Boolean, required: true },
    selectionEdgeBorderClass: { type: String, required: true },
    messageIconStyle: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    formatTimeAgo: { type: Function, required: true },
    onPeerClick: { type: Function, required: true },
    isLoadingMoreAnnounces: { type: Boolean, required: true },
    announceNow: { type: Function, required: true },
});
</script>
