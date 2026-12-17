<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- conversations -->
    <div
        v-if="tab === 'conversations'"
        :class="[
            'relative flex-1 flex flex-col bg-sem-canvas border-sem-border overflow-hidden min-h-0',
            edgeBorderClass,
        ]"
        @dragenter.prevent="onMessagesImportDragEnter"
        @dragover.prevent="onMessagesImportDragOver"
        @dragleave="onMessagesImportDragLeave"
        @drop.prevent="onMessagesImportDrop"
    >
        <MessagesSidebarFolders
            v-model:folders-expanded="foldersExpanded"
            :folder-menu="folderMenu"
            :folders="folders"
            :selected-folder-id="selectedFolderId"
            :drag-over-folder-id="dragOverFolderId"
            :create-folder="createFolder"
            :rename-folder="renameFolder"
            :delete-folder="deleteFolder"
            :on-drag-over="onDragOver"
            :on-drag-leave="onDragLeave"
            :on-drop-on-folder="onDropOnFolder"
            @export-folders="emit('export-folders')"
            @import-folders="emit('import-folders')"
            @folder-click="emit('folder-click', $event)"
        />

        <div
            v-if="networkReady && enabledInterfacesCount === 0"
            class="mx-2 my-1 flex items-center gap-2 rounded-lg border border-sem-warning/40 bg-sem-warning/10 px-3 py-2 text-xs text-sem-fg"
            data-testid="no-interfaces-banner"
        >
            <MaterialDesignIcon icon-name="alert-outline" class="size-4 shrink-0 text-sem-warning" />
            <span class="min-w-0 flex-1">{{ $t("messages.no_interfaces_warning") }}</span>
            <RouterLink :to="{ name: 'interfaces' }" class="primary-chip shrink-0 text-xs">
                {{ $t("app.open_interfaces") }}
            </RouterLink>
        </div>

        <MessagesSidebarSearch
            :conversations="conversations"
            :is-filter-active="isFilterActive"
            :conversation-search-term="conversationSearchTerm"
            :on-conversation-search-input="onConversationSearchInput"
            :active-conversation-filter-ids="activeConversationFilterIds"
            :on-sidebar-filter-toggle="onSidebarFilterToggle"
            :on-sidebar-defs-changed="onSidebarDefsChanged"
            :selection-mode="selectionMode"
            :toggle-selection-mode="toggleSelectionMode"
            :all-selected="allSelected"
            :toggle-select-all="toggleSelectAll"
            :selected-hashes="selectedHashes"
            :bulk-mark-as-read="bulkMarkAsRead"
            :bulk-delete="bulkDelete"
            :move-menu="moveMenu"
            :move-selected-to-folder="moveSelectedToFolder"
            :folders="folders"
        />

        <!-- conversations -->
        <div class="flex h-full min-h-0">
            <div v-if="isLoading" class="w-full p-3 space-y-3">
                <div v-for="n in 6" :key="'conv-skel-' + n" class="flex items-center gap-3">
                    <Skeleton variant="avatar" />
                    <div class="flex-1 space-y-2 min-w-0">
                        <Skeleton variant="line" root-class="w-2/3" />
                        <Skeleton variant="line" root-class="w-1/2 h-2" />
                    </div>
                </div>
                <LoadingState :message="$t('messages.loading_conversations')" root-class="py-4" />
            </div>
            <div v-else-if="displayedConversations.length > 0" class="w-full h-full min-h-0">
                <SidebarVirtualList
                    v-if="displayedConversations.length >= MIN_VIRTUAL_SIDEBAR_ITEMS"
                    class="h-full"
                    :items="displayedConversations"
                    :item-key="(item) => item.destination_hash"
                    @scroll="onConversationsScroll"
                >
                    <template #item="{ item: conversation }">
                        <div
                            v-memo="[
                                conversation.destination_hash,
                                conversation.updated_at,
                                conversation.is_unread,
                                conversation.failed_messages_count,
                                selectedDestinationHash === conversation.destination_hash,
                                configStore.config.banished_effect_enabled && isBlocked(conversation.destination_hash),
                                selectionMode,
                                selectedHashes.has(conversation.destination_hash),
                                pinnedSet.has(conversation.destination_hash),
                                timeAgoTick,
                                isRightSidebar,
                            ]"
                            :class="[
                                'flex cursor-pointer px-2 py-2 relative group conversation-item',
                                selectionEdgeBorderClass,
                                conversation.destination_hash === selectedDestinationHash
                                    ? 'bg-sem-accent/10 border-sem-accent'
                                    : 'bg-sem-surface border-transparent hover:bg-sem-surface-muted/80',
                                selectedHashes.has(conversation.destination_hash) ? 'bg-sem-surface-muted/80' : '',
                            ]"
                            draggable="true"
                            @click="onConversationRowActivate(conversation)"
                            @mouseenter="onConversationHover(conversation)"
                            @focusin="onConversationHover(conversation)"
                            @touchstart.passive="onConversationTouchStart($event, conversation)"
                            @touchmove="onConversationTouchMove"
                            @touchend="onConversationTouchEnd"
                            @touchcancel="onConversationTouchEnd"
                            @contextmenu="onRightClick($event, conversation.destination_hash)"
                            @dragstart="onDragStart($event, conversation.destination_hash)"
                            @dragend="onDragEnd"
                        >
                            <!-- Selection Checkbox -->
                            <div v-if="selectionMode" class="my-auto mr-3 px-1">
                                <input
                                    type="checkbox"
                                    :checked="selectedHashes.has(conversation.destination_hash)"
                                    class="rounded-sm border-sem-border text-sem-accent focus:ring-sem-focus"
                                    @click.stop
                                    @change="toggleSelectConversation(conversation.destination_hash)"
                                />
                            </div>

                            <MessagesSidebarBanishedOverlay :conversation="conversation" :is-blocked="isBlocked" />

                            <div class="my-auto mr-2">
                                <LxmfUserIcon
                                    :custom-image="conversation.contact_image"
                                    :icon-name="
                                        conversation.lxmf_user_icon ? conversation.lxmf_user_icon.icon_name : ''
                                    "
                                    :icon-foreground-colour="
                                        conversation.lxmf_user_icon ? conversation.lxmf_user_icon.foreground_colour : ''
                                    "
                                    :icon-background-colour="
                                        conversation.lxmf_user_icon ? conversation.lxmf_user_icon.background_colour : ''
                                    "
                                    icon-class="shrink-0"
                                    :icon-style="messageIconStyle"
                                />
                            </div>
                            <div class="mr-auto w-full pr-2 min-w-0">
                                <div class="flex justify-between gap-2 min-w-0">
                                    <div
                                        class="text-sem-fg truncate min-w-0"
                                        :title="conversation.custom_display_name ?? conversation.display_name"
                                        :class="{
                                            'font-semibold':
                                                (conversation.is_unread &&
                                                    conversation.destination_hash !== selectedDestinationHash) ||
                                                conversation.failed_messages_count > 0,
                                        }"
                                    >
                                        {{ conversation.custom_display_name ?? conversation.display_name }}
                                    </div>
                                    <div class="text-sem-fg-muted text-xs whitespace-nowrap shrink-0">
                                        {{ formatTimeAgo(conversation.updated_at) }}
                                    </div>
                                </div>
                                <div class="text-sem-fg-muted text-xs mt-0.5 truncate">
                                    {{
                                        stripMarkdown(
                                            conversation.latest_message_preview ?? conversation.latest_message_title
                                        ) ?? $t("messages.no_messages_yet")
                                    }}
                                </div>
                            </div>
                            <div class="flex flex-col items-center justify-between ml-1 py-1 shrink-0">
                                <div class="flex items-center space-x-1">
                                    <div
                                        v-if="pinnedSet.has(conversation.destination_hash)"
                                        class="text-sem-accent"
                                        :title="$t('messages.pinned')"
                                    >
                                        <MaterialDesignIcon icon-name="pin" class="w-4 h-4" />
                                    </div>
                                    <div v-if="conversation.has_attachments" class="text-sem-fg-muted">
                                        <MaterialDesignIcon icon-name="paperclip" class="w-4 h-4" />
                                    </div>
                                    <div
                                        v-if="
                                            conversation.is_unread &&
                                            conversation.destination_hash !== selectedDestinationHash
                                        "
                                        class="my-auto ml-1"
                                    >
                                        <div class="bg-sem-accent rounded-full p-1"></div>
                                    </div>
                                    <div v-else-if="conversation.failed_messages_count" class="my-auto ml-1">
                                        <div class="bg-sem-danger dark:bg-sem-danger rounded-full p-1"></div>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    class="p-1 opacity-0 group-hover:opacity-100 hover:bg-sem-surface-muted rounded-lg transition-all"
                                    @click.stop="onRightClick($event, conversation.destination_hash)"
                                >
                                    <MaterialDesignIcon icon-name="dots-vertical" class="size-4 text-sem-fg-muted" />
                                </button>
                            </div>
                        </div>
                    </template>
                </SidebarVirtualList>
                <div v-else class="h-full overflow-y-auto" @scroll="onConversationsScroll">
                    <div
                        v-for="conversation of displayedConversations"
                        :key="conversation.destination_hash"
                        v-memo="[
                            conversation.destination_hash,
                            conversation.updated_at,
                            conversation.is_unread,
                            conversation.failed_messages_count,
                            selectedDestinationHash === conversation.destination_hash,
                            configStore.config.banished_effect_enabled && isBlocked(conversation.destination_hash),
                            selectionMode,
                            selectedHashes.has(conversation.destination_hash),
                            pinnedSet.has(conversation.destination_hash),
                            timeAgoTick,
                            isRightSidebar,
                        ]"
                        :class="[
                            'flex cursor-pointer px-2 py-2 relative group conversation-item',
                            selectionEdgeBorderClass,
                            conversation.destination_hash === selectedDestinationHash
                                ? 'bg-sem-accent/10 border-sem-accent'
                                : 'bg-sem-surface border-transparent hover:bg-sem-surface-muted/80',
                            selectedHashes.has(conversation.destination_hash) ? 'bg-sem-surface-muted/80' : '',
                        ]"
                        draggable="true"
                        @click="onConversationRowActivate(conversation)"
                        @mouseenter="onConversationHover(conversation)"
                        @focusin="onConversationHover(conversation)"
                        @touchstart.passive="onConversationTouchStart($event, conversation)"
                        @touchmove="onConversationTouchMove"
                        @touchend="onConversationTouchEnd"
                        @touchcancel="onConversationTouchEnd"
                        @contextmenu="onRightClick($event, conversation.destination_hash)"
                        @dragstart="onDragStart($event, conversation.destination_hash)"
                        @dragend="onDragEnd"
                    >
                        <div v-if="selectionMode" class="my-auto mr-3 px-1">
                            <input
                                type="checkbox"
                                :checked="selectedHashes.has(conversation.destination_hash)"
                                class="rounded-sm border-sem-border text-sem-accent focus:ring-sem-focus"
                                @click.stop
                                @change="toggleSelectConversation(conversation.destination_hash)"
                            />
                        </div>
                        <div
                            v-if="
                                configStore.config.banished_effect_enabled && isBlocked(conversation.destination_hash)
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
                        <div class="my-auto mr-2">
                            <LxmfUserIcon
                                :custom-image="conversation.contact_image"
                                :icon-name="conversation.lxmf_user_icon ? conversation.lxmf_user_icon.icon_name : ''"
                                :icon-foreground-colour="
                                    conversation.lxmf_user_icon ? conversation.lxmf_user_icon.foreground_colour : ''
                                "
                                :icon-background-colour="
                                    conversation.lxmf_user_icon ? conversation.lxmf_user_icon.background_colour : ''
                                "
                                icon-class="shrink-0"
                                :icon-style="messageIconStyle"
                            />
                        </div>
                        <div class="mr-auto w-full pr-2 min-w-0">
                            <div class="flex justify-between gap-2 min-w-0">
                                <div
                                    class="text-sem-fg truncate min-w-0"
                                    :title="conversation.custom_display_name ?? conversation.display_name"
                                    :class="{
                                        'font-semibold':
                                            (conversation.is_unread &&
                                                conversation.destination_hash !== selectedDestinationHash) ||
                                            conversation.failed_messages_count > 0,
                                    }"
                                >
                                    {{ conversation.custom_display_name ?? conversation.display_name }}
                                </div>
                                <div class="text-sem-fg-muted text-xs whitespace-nowrap shrink-0">
                                    {{ formatTimeAgo(conversation.updated_at) }}
                                </div>
                            </div>
                            <div class="text-sem-fg-muted text-xs mt-0.5 truncate">
                                {{
                                    stripMarkdown(
                                        conversation.latest_message_preview ?? conversation.latest_message_title
                                    ) ?? $t("messages.no_messages_yet")
                                }}
                            </div>
                        </div>
                        <div class="flex flex-col items-center justify-between ml-1 py-1 shrink-0">
                            <div class="flex items-center space-x-1">
                                <div
                                    v-if="pinnedSet.has(conversation.destination_hash)"
                                    class="text-sem-accent"
                                    :title="$t('messages.pinned')"
                                >
                                    <MaterialDesignIcon icon-name="pin" class="w-4 h-4" />
                                </div>
                                <div v-if="conversation.has_attachments" class="text-sem-fg-muted">
                                    <MaterialDesignIcon icon-name="paperclip" class="w-4 h-4" />
                                </div>
                                <div
                                    v-if="
                                        conversation.is_unread &&
                                        conversation.destination_hash !== selectedDestinationHash
                                    "
                                    class="my-auto ml-1"
                                >
                                    <div class="bg-sem-accent rounded-full p-1"></div>
                                </div>
                                <div v-else-if="conversation.failed_messages_count" class="my-auto ml-1">
                                    <div class="bg-sem-danger dark:bg-sem-danger rounded-full p-1"></div>
                                </div>
                            </div>
                            <button
                                type="button"
                                class="p-1 opacity-0 group-hover:opacity-100 hover:bg-sem-surface-muted rounded-lg transition-all"
                                @click.stop="onRightClick($event, conversation.destination_hash)"
                            >
                                <MaterialDesignIcon icon-name="dots-vertical" class="size-4 text-sem-fg-muted" />
                            </button>
                        </div>
                    </div>
                </div>

                <MessagesSidebarContextMenu
                    :context-menu="contextMenu"
                    :bulk-mark-as-read="bulkMarkAsRead"
                    :mark-all-as-read="markAllAsRead"
                    :is-context-target-pinned="isContextTargetPinned"
                    :toggle-pin-from-context-menu="togglePinFromContextMenu"
                    :open-in-split-from-context-menu="openInSplitFromContextMenu"
                    :copy-lxmf-from-context-menu="copyLxmfFromContextMenu"
                    :context-menu-ingest-paper-message="contextMenuIngestPaperMessage"
                    :is-blocked="isBlocked"
                    :lift-banishment-from-conversation-menu="liftBanishmentFromConversationMenu"
                    :toggle-telemetry-trust="toggleTelemetryTrust"
                    :folders="folders"
                    :move-selected-to-folder="moveSelectedToFolder"
                    :bulk-delete="bulkDelete"
                />

                <!-- loading more spinner -->
                <div v-if="isLoadingMore" class="p-4 text-center">
                    <MaterialDesignIcon icon-name="loading" class="size-6 animate-spin text-sem-fg-muted" />
                </div>
            </div>
            <div v-else class="mx-auto mt-3 w-full text-center leading-5 px-3">
                <LoadingState v-if="isLoading" :message="$t('messages.loading_conversations')" />

                <EmptyState
                    v-else-if="conversations.length === 0 && !isFilterActive"
                    plain
                    icon="tray-remove"
                    :title="$t('messages.no_conversations')"
                    :description="$t('messages.no_conversations_hint')"
                >
                    <template #action>
                        <div class="flex flex-wrap justify-center gap-2">
                            <button
                                type="button"
                                class="primary-chip text-sm"
                                data-testid="messages-see-announces"
                                @click="tab = 'announces'"
                            >
                                {{ $t("messages.see_announces_cta") }}
                            </button>
                            <button
                                type="button"
                                class="secondary-chip text-sm"
                                data-testid="messages-show-qr"
                                @click="showMyQr"
                            >
                                {{ $t("messages.show_my_qr") }}
                            </button>
                            <RouterLink
                                :to="{ name: 'contacts' }"
                                class="secondary-chip text-sm"
                                data-testid="messages-add-contact"
                            >
                                {{ $t("messages.add_contact_cta") }}
                            </RouterLink>
                        </div>
                    </template>
                </EmptyState>

                <EmptyState
                    v-else-if="isFilterActive"
                    icon="magnify-close"
                    :title="$t('messages.no_search_results')"
                    :description="$t('messages.no_search_results_conversations')"
                />
            </div>
        </div>

        <div
            v-if="messageImportDragOver"
            class="pointer-events-none absolute inset-0 z-50 flex items-center justify-center border-2 border-dashed border-sem-accent bg-sem-accent/10"
        >
            <div class="px-4 text-center">
                <MaterialDesignIcon icon-name="import" class="mx-auto size-8 text-sem-accent" />
                <p class="mt-2 text-sm font-semibold text-sem-accent">
                    {{ $t("maintenance.import_messages") }}
                </p>
                <p class="text-xs text-sem-accent/80">
                    {{ $t("maintenance.import_messages_desc") }}
                </p>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";
import EmptyState from "../EmptyState.vue";
import LoadingState from "../LoadingState.vue";
import Skeleton from "../Skeleton.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";
import { MIN_VIRTUAL_SIDEBAR_ITEMS } from "../../js/sidebarListVirtual.js";
import SidebarVirtualList from "../SidebarVirtualList.vue";
import MessagesSidebarFolders from "./MessagesSidebarFolders.vue";
import MessagesSidebarSearch from "./MessagesSidebarSearch.vue";
import MessagesSidebarBanishedOverlay from "./MessagesSidebarBanishedOverlay.vue";
import MessagesSidebarContextMenu from "./MessagesSidebarContextMenu.vue";

const configStore = useConfigStore();

const tab = defineModel("tab", { type: String, default: "conversations" });
const foldersExpanded = defineModel("foldersExpanded", { type: Boolean, default: false });

const emit = defineEmits(["export-folders", "import-folders", "folder-click"]);

defineProps({
    edgeBorderClass: { type: String, required: true },
    onMessagesImportDragEnter: { type: Function, required: true },
    onMessagesImportDragOver: { type: Function, required: true },
    onMessagesImportDragLeave: { type: Function, required: true },
    onMessagesImportDrop: { type: Function, required: true },
    folderMenu: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    folders: { type: Array, required: true },
    selectedFolderId: {
        default: null,
        validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    },
    dragOverFolderId: {
        default: null,
        validator: (value) => value == null || value === "all" || typeof value === "number",
    },
    createFolder: { type: Function, required: true },
    renameFolder: { type: Function, required: true },
    deleteFolder: { type: Function, required: true },
    onDragOver: { type: Function, required: true },
    onDragLeave: { type: Function, required: true },
    onDropOnFolder: { type: Function, required: true },
    networkReady: { type: Boolean, required: true },
    enabledInterfacesCount: {
        default: null,
        validator: (value) => value == null || typeof value === "number",
    },
    conversations: { type: Array, required: true },
    isFilterActive: { type: Boolean, required: true },
    conversationSearchTerm: { type: String, required: true },
    onConversationSearchInput: { type: Function, required: true },
    activeConversationFilterIds: { type: Array, required: true },
    onSidebarFilterToggle: { type: Function, required: true },
    onSidebarDefsChanged: { type: Function, required: true },
    selectionMode: { type: Boolean, required: true },
    toggleSelectionMode: { type: Function, required: true },
    allSelected: { type: Boolean, required: true },
    toggleSelectAll: { type: Function, required: true },
    selectedHashes: { type: Object, required: true },
    bulkMarkAsRead: { type: Function, required: true },
    bulkDelete: { type: Function, required: true },
    moveMenu: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    moveSelectedToFolder: { type: Function, required: true },
    isLoading: { type: Boolean, required: true },
    displayedConversations: { type: Array, required: true },
    onConversationsScroll: { type: Function, required: true },
    selectedDestinationHash: { type: String, required: true },
    isBlocked: { type: Function, required: true },
    pinnedSet: { type: Object, required: true },
    timeAgoTick: { type: Number, required: true },
    isRightSidebar: { type: Boolean, required: true },
    selectionEdgeBorderClass: { type: String, required: true },
    onConversationRowActivate: { type: Function, required: true },
    onConversationHover: { type: Function, required: true },
    onConversationTouchStart: { type: Function, required: true },
    onConversationTouchMove: { type: Function, required: true },
    onConversationTouchEnd: { type: Function, required: true },
    onRightClick: { type: Function, required: true },
    onDragStart: { type: Function, required: true },
    onDragEnd: { type: Function, required: true },
    toggleSelectConversation: { type: Function, required: true },
    messageIconStyle: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    formatTimeAgo: { type: Function, required: true },
    stripMarkdown: { type: Function, required: true },
    contextMenu: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    markAllAsRead: { type: Function, required: true },
    isContextTargetPinned: { type: Boolean, required: true },
    togglePinFromContextMenu: { type: Function, required: true },
    openInSplitFromContextMenu: { type: Function, required: true },
    copyLxmfFromContextMenu: { type: Function, required: true },
    contextMenuIngestPaperMessage: { type: Function, required: true },
    liftBanishmentFromConversationMenu: { type: Function, required: true },
    toggleTelemetryTrust: { type: Function, required: true },
    isLoadingMore: { type: Boolean, required: true },
    showMyQr: { type: Function, required: true },
    messageImportDragOver: { type: Boolean, required: true },
});
</script>
