<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div :class="sidebarRootClass">
        <NomadSidebarCollapsedRail
            v-if="effectiveCollapsed"
            v-model:tab="tab"
            :collapsed-favourite-preview="collapsedFavouritePreview"
            :collapsed-announce-nodes-preview="collapsedAnnounceNodesPreview"
            :selected-destination-hash="selectedDestinationHash"
            :favourite-display-name="favouriteDisplayName"
            :on-favourite-click="onFavouriteClick"
            :on-node-click="onNodeClick"
            @toggle-collapse="$emit('toggle-collapse')"
        />
        <template v-else>
            <div class="-mb-px flex h-10 min-w-0 items-stretch border-b border-sem-border bg-sem-surface">
                <div class="flex min-w-0 flex-1">
                    <button
                        type="button"
                        class="sidebar-tab focus-ring-inset"
                        :class="{ 'sidebar-tab--active': tab === 'favourites' }"
                        @click="tab = 'favourites'"
                    >
                        {{ $t("nomadnet.favourites") }}
                    </button>
                    <button
                        type="button"
                        class="sidebar-tab focus-ring-inset"
                        :class="{ 'sidebar-tab--active': tab === 'announces' }"
                        @click="tab = 'announces'"
                    >
                        {{ $t("nomadnet.announces") }}
                    </button>
                </div>
                <button
                    type="button"
                    class="hidden sm:flex shrink-0 items-center border-b-2 border-transparent px-1.5 text-sem-fg-muted hover:bg-sem-surface-muted dark:hover:bg-sem-surface transition-colors focus-ring-inset"
                    @click="$emit('toggle-collapse')"
                >
                    <MaterialDesignIcon icon-name="chevron-left" class="size-5" />
                </button>
            </div>

            <!-- mobile-only URL entry: below sm the viewer pane (with its
                 empty-state URL input) is hidden until a node opens -->
            <div class="flex items-center gap-1.5 border-b border-sem-border px-2 py-1.5 sm:hidden">
                <input
                    v-model="mobileUrlInput"
                    type="text"
                    :placeholder="$t('nomadnet.enter_nomadnet_url')"
                    class="input-field w-full min-w-0"
                    @keyup.enter="submitMobileUrl"
                />
                <IconButton :title="$t('nomadnet.nav_go')" class="shrink-0" @click="submitMobileUrl">
                    <MaterialDesignIcon icon-name="arrow-right" class="size-5" />
                </IconButton>
            </div>

            <div v-if="tab === 'favourites'" class="flex-1 flex flex-col min-h-0">
                <div class="p-3 border-b border-sem-border space-y-2">
                    <input
                        v-model="favouritesSearchTerm"
                        type="text"
                        :placeholder="$t('nomadnet.search_favourites_placeholder', { count: favourites.length })"
                        class="input-field w-full"
                    />
                    <div v-if="favouritesSelectionMode" class="flex flex-col gap-2 px-2 py-2 bg-sem-info/15 rounded-lg">
                        <div class="flex items-center gap-2 min-w-0 w-full">
                            <div class="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                                <input
                                    type="checkbox"
                                    :checked="allVisibleFavouritesSelected"
                                    class="rounded-sm border-sem-border text-sem-info focus:ring-sem-accent shrink-0"
                                    @change="toggleSelectAllVisibleFavourites"
                                />
                                <span class="text-xs font-semibold text-sem-info truncate leading-none">
                                    {{ $t("nomadnet.bulk_selected_count", { count: selectedFavouriteHashes.length }) }}
                                </span>
                            </div>
                            <div class="flex items-center gap-2 shrink-0">
                                <div class="relative inline-flex items-center">
                                    <button
                                        type="button"
                                        class="inline-flex items-center whitespace-nowrap rounded px-0 py-0.5 text-xs font-bold leading-none text-sem-accent hover:underline disabled:pointer-events-none disabled:opacity-40"
                                        :disabled="selectedFavouriteHashes.length === 0"
                                        @click="favouriteBulkMoveMenuOpen = !favouriteBulkMoveMenuOpen"
                                    >
                                        {{ $t("nomadnet.bulk_move_to_section") }}
                                    </button>
                                    <div
                                        v-if="favouriteBulkMoveMenuOpen"
                                        v-click-outside="{ handler: closeFavouriteBulkMoveMenu, capture: true }"
                                        class="absolute right-0 top-full mt-1 z-60"
                                    >
                                        <div
                                            class="dropdown-caret pointer-events-none absolute -top-[5px] right-3 border-t border-l border-sem-border"
                                            aria-hidden="true"
                                        ></div>
                                        <div
                                            class="min-w-[10rem] max-h-56 overflow-y-auto bg-sem-surface rounded-xl shadow-xl border border-sem-border py-1"
                                        >
                                            <button
                                                v-for="section in orderedSections"
                                                :key="'bulk-move-' + section.id"
                                                type="button"
                                                class="w-full text-left px-3 py-2 text-sm text-sem-fg-muted hover:bg-sem-surface-muted"
                                                @click="bulkMoveSelectedFavouritesToSection(section.id)"
                                            >
                                                {{ section.name }}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    class="inline-flex items-center whitespace-nowrap rounded px-0 py-0.5 text-xs font-bold leading-none text-sem-danger hover:underline disabled:pointer-events-none disabled:opacity-40"
                                    :disabled="selectedFavouriteHashes.length === 0"
                                    @click="bulkRemoveSelectedFavourites"
                                >
                                    {{ $t("nomadnet.bulk_remove") }}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="flex items-center justify-between px-3 pt-2 text-xs text-sem-fg-muted">
                    <div class="flex items-center gap-1 min-w-0">
                        <button
                            type="button"
                            class="shrink-0 inline-flex items-center justify-center p-0.5 rounded-sm text-sem-fg-muted hover:text-sem-info transition-colors leading-none"
                            :title="$t('nomadnet.sidebar_selection_mode')"
                            :class="{ 'text-sem-info': favouritesSelectionMode }"
                            @click.stop="toggleFavouritesSelectionMode"
                        >
                            <span class="block size-[14px]">
                                <MaterialDesignIcon icon-name="checkbox-multiple-marked-outline" />
                            </span>
                        </button>
                        <span class="font-medium truncate">{{ $t("nomadnet.sections") }}</span>
                    </div>
                    <button
                        type="button"
                        class="inline-flex items-center gap-1 text-xs font-medium text-sem-accent hover:text-sem-info"
                        @click="createSection"
                    >
                        <MaterialDesignIcon icon-name="plus" class="size-4" />
                        <span>{{ $t("nomadnet.add_section") }}</span>
                    </button>
                </div>
                <div class="flex-1 overflow-y-auto px-2 pb-4">
                    <div v-if="favouritesSearchNoResults" class="empty-state empty-state--panel">
                        <MaterialDesignIcon icon-name="star-outline" class="w-8 h-8" />
                        <div class="font-semibold">{{ $t("nomadnet.favourites_search_no_results") }}</div>
                        <div class="text-sm text-sem-fg-muted">
                            {{ $t("nomadnet.favourites_search_try_other") }}
                        </div>
                    </div>
                    <div v-else class="space-y-3 pt-2">
                        <div
                            v-if="favourites.length === 0"
                            class="empty-state empty-state--compact border border-dashed border-sem-border rounded-xl py-4 mb-1"
                        >
                            <MaterialDesignIcon icon-name="star-outline" class="w-8 h-8" />
                            <div class="font-semibold">{{ $t("nomadnet.no_favourites") }}</div>
                            <div class="text-sm text-sem-fg-muted">
                                {{ $t("nomadnet.add_nodes_from_announces") }}
                            </div>
                        </div>
                        <div
                            v-for="section in sectionsWithFavourites"
                            :key="section.id"
                            class="rounded-xl"
                            :class="[
                                dragOverSectionId === section.id ? 'ring-1 ring-sem-info bg-sem-info/15' : '',
                                draggingSectionOverId === section.id ? 'ring-1 ring-sem-info bg-sem-info/15' : '',
                            ]"
                            @dragover.prevent="onSectionDragOver(section.id)"
                            @dragleave="onSectionDragLeave"
                            @drop.prevent="onDropOnSection(section.id)"
                        >
                            <div
                                class="flex items-center justify-between px-2 py-1 cursor-pointer select-none"
                                draggable="true"
                                @click="toggleSectionCollapse(section.id)"
                                @contextmenu="openSectionContextMenu($event, section)"
                                @dragstart="onSectionDragStart(section.id)"
                                @dragover.prevent="onSectionReorderDragOver(section.id)"
                                @drop.prevent="onSectionDrop(section.id)"
                                @dragend="onSectionDragEnd"
                            >
                                <div class="flex items-center gap-2 flex-1 min-w-0">
                                    <MaterialDesignIcon
                                        :icon-name="section.collapsed ? 'chevron-right' : 'chevron-down'"
                                        class="size-4 text-sem-fg-muted shrink-0"
                                    />
                                    <template v-if="editingSectionId === section.id">
                                        <input
                                            :ref="(el) => setSectionInputRef(section.id, el)"
                                            v-model="editingSectionName"
                                            type="text"
                                            class="flex-1 bg-transparent border-b border-sem-accent text-xs font-medium text-sem-fg focus:outline-hidden min-w-0"
                                            @click.stop
                                            @keydown.enter="saveSectionName"
                                            @keydown.esc="cancelEditingSection"
                                            @blur="saveSectionName"
                                        />
                                        <button
                                            type="button"
                                            class="p-1 text-sem-success hover:text-sem-success shrink-0"
                                            @click.stop="saveSectionName"
                                        >
                                            <MaterialDesignIcon icon-name="check" class="size-4" />
                                        </button>
                                    </template>
                                    <span
                                        v-else
                                        class="text-xs font-medium text-sem-fg-muted truncate"
                                        @click.stop="startEditingSection(section)"
                                    >
                                        {{ section.name }}
                                    </span>
                                    <span
                                        v-if="section.collapsed"
                                        class="text-[10px] font-semibold text-sem-fg-muted bg-sem-surface-muted px-2 py-0.5 rounded-full shrink-0"
                                    >
                                        {{ section.favourites.length }}
                                    </span>
                                </div>
                            </div>
                            <div class="h-px bg-sem-surface-muted mx-1"></div>
                            <div v-if="!section.collapsed" class="space-y-2 pt-2 pb-1 px-1">
                                <div
                                    v-for="favourite of section.favourites"
                                    :key="favourite.destination_hash"
                                    class="favourite-card relative"
                                    :class="[
                                        favourite.destination_hash === selectedDestinationHash
                                            ? 'favourite-card--active'
                                            : '',
                                        isFavouriteRowDragging(favourite.destination_hash)
                                            ? 'favourite-card--dragging'
                                            : '',
                                        favouritesSelectionMode &&
                                        selectedFavouriteHashes.includes(favourite.destination_hash)
                                            ? 'ring-1 ring-sem-info dark:ring-sem-info/50'
                                            : '',
                                    ]"
                                    draggable="true"
                                    @click="onFavouriteRowActivate(favourite)"
                                    @contextmenu="openFavouriteContextMenu($event, favourite, section.id)"
                                    @dragstart="onFavouriteDragStart($event, favourite, section.id)"
                                    @dragover.prevent="onFavouriteDragOver($event)"
                                    @drop.prevent="onFavouriteDrop($event, section.id, favourite)"
                                    @dragend="onFavouriteDragEnd"
                                >
                                    <div
                                        v-if="favouritesSelectionMode"
                                        class="my-auto mr-1 px-0.5 shrink-0"
                                        @click.stop
                                    >
                                        <input
                                            type="checkbox"
                                            :checked="selectedFavouriteHashes.includes(favourite.destination_hash)"
                                            class="rounded-sm border-sem-border text-sem-info focus:ring-sem-accent"
                                            @change="toggleSelectFavourite(favourite.destination_hash)"
                                        />
                                    </div>
                                    <div
                                        v-if="
                                            configStore.config.banished_effect_enabled &&
                                            isBlocked(favourite.destination_hash)
                                        "
                                        class="banished-overlay"
                                        :style="{ background: configStore.config.banished_color + '33' }"
                                    >
                                        <span
                                            class="banished-text text-[10px]! opacity-100! tracking-widest! border! px-1! py-0.5! text-white! shadow-lg!"
                                            :style="{ 'background-color': configStore.config.banished_color }"
                                            >{{ configStore.config.banished_text }}</span
                                        >
                                    </div>

                                    <div class="favourite-card__icon shrink-0">
                                        <MaterialDesignIcon icon-name="server-network" class="w-5 h-5" />
                                    </div>
                                    <div class="min-w-0 flex-1">
                                        <div
                                            class="min-w-0 text-sm font-semibold text-sem-fg truncate"
                                            :title="favouriteDisplayName(favourite)"
                                        >
                                            {{ favouriteDisplayName(favourite) }}
                                        </div>
                                        <div
                                            class="text-xs text-sem-fg-muted hover:text-sem-info cursor-pointer inline-flex items-center"
                                            :title="$t('common.copy_to_clipboard')"
                                            @click.stop="copyToClipboard(favourite.destination_hash, 'Address')"
                                        >
                                            {{ formatDestinationHash(favourite.destination_hash) }}
                                        </div>
                                    </div>
                                    <IconButton
                                        class="shrink-0 text-gray-500 dark:text-sem-fg-secondary"
                                        @click.stop="openFavouriteContextMenu($event, favourite, section.id)"
                                    >
                                        <MaterialDesignIcon icon-name="dots-vertical" class="w-5 h-5" />
                                    </IconButton>
                                </div>
                                <div
                                    v-if="section.favourites.length === 0"
                                    class="text-xs text-sem-fg-muted px-3 pb-2 italic"
                                >
                                    {{ $t("nomadnet.no_favourites_in_section") }}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <NomadFavouriteContextMenu
                    :favourite-context-menu="favouriteContextMenu"
                    :favourite-context-identifies-on-connect="favouriteContextIdentifiesOnConnect"
                    :sections-with-favourites="sectionsWithFavourites"
                    :is-blocked="isBlocked"
                    :close-context-menus="closeContextMenus"
                    :rename-favourite-from-context="renameFavouriteFromContext"
                    :toggle-identify-on-connect-from-context="toggleIdentifyOnConnectFromContext"
                    :banish-favourite-from-context="banishFavouriteFromContext"
                    :unblock-favourite-from-context="unblockFavouriteFromContext"
                    :remove-favourite-from-context="removeFavouriteFromContext"
                    :move-context-favourite-to-section="moveContextFavouriteToSection"
                />

                <NomadSectionContextMenu
                    :section-context-menu="sectionContextMenu"
                    :default-section-id="defaultSectionId"
                    :close-context-menus="closeContextMenus"
                    :rename-section-from-context="renameSectionFromContext"
                    :export-section-favourites-from-context="exportSectionFavouritesFromContext"
                    :remove-section-from-context="removeSectionFromContext"
                />
            </div>

            <NomadSidebarAnnouncePane
                v-else
                :nodes-search-term="nodesSearchTerm"
                :total-nodes-count="totalNodesCount"
                :is-searching-nodes="isSearchingNodes"
                :on-nodes-search-input="onNodesSearchInput"
                :announces-selection-mode="announcesSelectionMode"
                :toggle-announces-selection-mode="toggleAnnouncesSelectionMode"
                :announces-sort="announcesSort"
                :on-announces-sort-change="onAnnouncesSortChange"
                :all-visible-announces-selected="allVisibleAnnouncesSelected"
                :toggle-select-all-visible-announces="toggleSelectAllVisibleAnnounces"
                :selected-announce-hashes="selectedAnnounceHashes"
                :bulk-add-selected-announces-to-favourites="bulkAddSelectedAnnouncesToFavourites"
                :bulk-banish-selected-announces="bulkBanishSelectedAnnounces"
                :searched-nodes="searchedNodes"
                :on-nodes-scroll="onNodesScroll"
                :selected-destination-hash="selectedDestinationHash"
                :open-announce-context-menu="openAnnounceContextMenu"
                :is-blocked="isBlocked"
                :on-announce-row-activate="onAnnounceRowActivate"
                :toggle-select-announce="toggleSelectAnnounce"
                :format-time-ago-for-i18n="formatTimeAgoForI18n"
                :copy-to-clipboard="copyToClipboard"
                :format-destination-hash="formatDestinationHash"
                :on-block-node="onBlockNode"
                :on-unblock-node="onUnblockNode"
                :config-store="configStore"
                :is-loading-more-nodes="isLoadingMoreNodes"
                :announce-context-menu="announceContextMenu"
                :close-context-menus="closeContextMenus"
                :is-favourite="isFavourite"
                :add-favourite-from-context="addFavouriteFromContext"
                :block-announce-from-context="blockAnnounceFromContext"
                :unblock-announce-from-context="unblockAnnounceFromContext"
            />
        </template>
    </div>
</template>

<script setup>
defineOptions({ name: "NomadNetworkSidebar" });
const props = defineProps({
    nodes: { type: Object, required: true },
    favourites: { type: Array, required: true },
    selectedDestinationHash: { type: String, default: "" },
    nodesSearchTerm: { type: String, default: "" },
    totalNodesCount: { type: Number, default: 0 },
    isLoadingMoreNodes: { type: Boolean, default: false },
    isSearchingNodes: { type: Boolean, default: false },
    hasMoreNodes: { type: Boolean, default: false },
    collapsed: { type: Boolean, default: false },
});

const emit = defineEmits([
    "node-click",
    "rename-favourite",
    "remove-favourite",
    "add-favourite",
    "toggle-identify-on-connect",
    "nodes-search-changed",
    "load-more-nodes",
    "toggle-collapse",
    "bulk-remove-favourites",
    "bulk-add-favourites",
    "navigate-url",
]);

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import NomadFavouriteContextMenu from "./NomadFavouriteContextMenu.vue";
import NomadSectionContextMenu from "./NomadSectionContextMenu.vue";
import NomadSidebarCollapsedRail from "./NomadSidebarCollapsedRail.vue";
import NomadSidebarAnnouncePane from "./NomadSidebarAnnouncePane.vue";
import IconButton from "../IconButton.vue";

import { useNomadNetworkSidebar } from "./useNomadNetworkSidebar.js";

const {
    instance,
    globalT,
    t,
    configStore,
    tab,
    announcesSort,
    mobileUrlInput,
    favouritesSelectionMode,
    announcesSelectionMode,
    selectedFavouriteHashes,
    selectedAnnounceHashes,
    favouriteBulkMoveMenuOpen,
    favouriteContextMenu,
    sectionContextMenu,
    announceContextMenu,
    smUp,
    smUpMql,
    smUpResize,
    sectionInputRefs,
    setSectionInputRef,
    effectiveCollapsed,
    favouriteContextIdentifiesOnConnect,
    sidebarRootClass,
    blockedDestinations,
    nodeUpdatedAtTs,
    nodeCreatedAtTs,
    nodesOrderedByLatestAnnounce,
    nodesOrderedByAnnounceSort,
    searchedNodes,
    collapsedAnnounceNodesPreview,
    flatVisibleAnnounceDestinationHashes,
    allVisibleFavouritesSelected,
    allVisibleAnnouncesSelected,
    toggleFavouritesSelectionMode,
    toggleAnnouncesSelectionMode,
    onAnnouncesSortChange,
    exitFavouritesSelectionMode,
    exitAnnouncesSelectionMode,
    toggleSelectFavourite,
    toggleSelectAnnounce,
    toggleSelectAllVisibleFavourites,
    toggleSelectAllVisibleAnnounces,
    onFavouriteRowActivate,
    onAnnounceRowActivate,
    closeFavouriteBulkMoveMenu,
    bulkMoveSelectedFavouritesToSection,
    bulkRemoveSelectedFavourites,
    bulkBanishSelectedAnnounces,
    bulkAddSelectedAnnouncesToFavourites,
    startEditingSection,
    isBlocked,
    isFavourite,
    favouriteDisplayName,
    addFavouriteFromContext,
    blockAnnounceFromContext,
    unblockAnnounceFromContext,
    onBlockNode,
    onUnblockNode,
    onNodeClick,
    onFavouriteClick,
    onRenameFavourite,
    onRemoveFavourite,
    onFavouriteDragStart,
    onFavouriteDragOver,
    onFavouriteDrop,
    onFavouriteDragEnd,
    onSectionDragOver,
    onSectionDragLeave,
    onDropOnSection,
    onSectionDragStart,
    onSectionReorderDragOver,
    onSectionDrop,
    onSectionDragEnd,
    openFavouriteContextMenu,
    openSectionContextMenu,
    exportSectionFavouritesFromContext,
    closeContextMenus,
    openAnnounceContextMenu,
    getFavouriteByHash,
    renameFavouriteFromContext,
    toggleIdentifyOnConnectFromContext,
    removeFavouriteFromContext,
    banishFavouriteFromContext,
    unblockFavouriteFromContext,
    moveContextFavouriteToSection,
    renameSectionFromContext,
    removeSectionFromContext,
    copyToClipboard,
    submitMobileUrl,
    onNodesSearchInput,
    onNodesScroll,
    formatTimeAgoForI18n,
    formatDestinationHash,
    favouritesSearchTerm,
    defaultSectionId,
    sections,
    sectionOrder,
    favouritesBySection,
    editingSectionId,
    editingSectionName,
    draggingFavouriteHash,
    draggingFavouriteHashes,
    draggingFavouriteSectionId,
    dragOverSectionId,
    draggingSectionId,
    draggingSectionOverId,
    orderedSections,
    sectionsWithFavourites,
    favouritesSearchNoResults,
    collapsedFavouritePreview,
    flatVisibleFavouriteDestinationHashes,
    persistFavouriteLayout,
    ensureFavouriteLayout,
    moveFavouriteToSection,
    moveFavouritesToSection,
    isFavouriteRowDragging,
    toggleSectionCollapse,
    createSection,
    saveSectionName,
    cancelEditingSection,
} = useNomadNetworkSidebar(props, emit);
</script>

<style scoped>
@reference "../../style.css";
.sidebar-tab {
    @apply flex h-full w-1/2 items-center justify-center text-sm font-medium text-sem-fg-muted border-b-2 border-transparent transition;
}
.sidebar-tab--active {
    @apply text-sem-info border-sem-accent dark:border-sem-info;
}
.favourite-card {
    @apply flex items-center gap-3 rounded-lg px-2 py-1.5 cursor-pointer hover:bg-sem-surface-muted/80 hover:z-10;
}
.favourite-card--active {
    @apply bg-sem-info/15;
}
.favourite-card__icon {
    @apply w-9 h-9 rounded-lg bg-sem-surface-muted flex items-center justify-center text-gray-500 dark:text-sem-fg-secondary;
}
.favourite-card--dragging {
    @apply opacity-60 ring-1 ring-sem-info;
}
:deep(.empty-state) {
    @apply flex flex-col items-center justify-center text-center gap-2 text-sem-fg-muted;
}
:deep(.empty-state--compact) {
    @apply justify-center py-3;
}
:deep(.empty-state--panel) {
    @apply min-h-[min(50vh,18rem)] py-10 sm:min-h-[min(45vh,20rem)];
}
</style>
