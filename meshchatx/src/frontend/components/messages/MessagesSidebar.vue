<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div :class="sidebarRootClass">
        <div
            v-if="effectiveCollapsed"
            :class="['flex flex-col h-full min-h-0 bg-sem-surface border-sem-border', edgeBorderClass]"
        >
            <div class="hidden sm:flex h-10 shrink-0 items-center justify-center border-b border-sem-border px-2">
                <button
                    type="button"
                    class="p-1.5 rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                    @click="$emit('toggle-collapse')"
                >
                    <MaterialDesignIcon :icon-name="collapsedStripChevronIcon" class="size-5" />
                </button>
            </div>
            <div class="flex flex-col items-center gap-1 py-2 px-1 border-b border-sem-border">
                <button
                    type="button"
                    class="p-2 rounded-xl transition-colors"
                    :class="
                        tab === 'conversations'
                            ? 'bg-sem-action-primary text-sem-action-primary-text'
                            : 'text-sem-fg-muted hover:bg-sem-surface-muted'
                    "
                    @click="tab = 'conversations'"
                >
                    <MaterialDesignIcon icon-name="message-text" class="size-6" />
                </button>
                <button
                    type="button"
                    class="p-2 rounded-xl transition-colors"
                    :class="
                        tab === 'announces'
                            ? 'bg-sem-action-primary text-sem-action-primary-text'
                            : 'text-sem-fg-muted hover:bg-sem-surface-muted'
                    "
                    @click="tab = 'announces'"
                >
                    <MaterialDesignIcon icon-name="account-search-outline" class="size-6" />
                </button>
            </div>
            <div
                v-if="tab === 'conversations'"
                class="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden flex flex-col items-center gap-1 py-1 px-0.5"
            >
                <button
                    v-for="c in collapsedSidebarConversations"
                    :key="c.destination_hash"
                    type="button"
                    class="shrink-0 p-0.5 rounded-xl transition-colors focus:outline-hidden focus-visible:ring-2 focus-visible:ring-sem-focus"
                    :class="
                        selectedDestinationHash === c.destination_hash
                            ? 'ring-2 ring-sem-info/50 ring-offset-1 ring-offset-sem-surface'
                            : 'hover:bg-sem-surface/10'
                    "
                    :title="c.custom_display_name ?? c.display_name"
                    @click="onConversationClick(c)"
                    @mouseenter="onConversationHover(c)"
                    @focusin="onConversationHover(c)"
                >
                    <LxmfUserIcon
                        :custom-image="c.contact_image"
                        :icon-name="c.lxmf_user_icon ? c.lxmf_user_icon.icon_name : ''"
                        :icon-foreground-colour="c.lxmf_user_icon ? c.lxmf_user_icon.foreground_colour : ''"
                        :icon-background-colour="c.lxmf_user_icon ? c.lxmf_user_icon.background_colour : ''"
                        icon-class="size-9 shrink-0"
                        :icon-style="collapsedConversationIconStyle"
                    />
                </button>
            </div>
        </div>
        <template v-else>
            <!-- tabs (h-10 matches sidebar collapse row height) -->
            <div :class="['bg-sem-surface border-b border-sem-border', edgeBorderClass]">
                <div class="-mb-px flex h-10 min-w-0 items-stretch" :class="{ 'flex-row-reverse': isRightSidebar }">
                    <div class="flex min-w-0 flex-1">
                        <div
                            class="flex w-full cursor-pointer items-center justify-center border-b-2 px-1 text-center text-sm font-medium transition"
                            :class="[
                                tab === 'conversations'
                                    ? 'border-sem-accent text-sem-accent'
                                    : 'border-transparent text-sem-fg-muted hover:border-sem-border hover:text-sem-fg',
                            ]"
                            @click="tab = 'conversations'"
                        >
                            {{ $t("messages.conversations") }}
                        </div>
                        <div
                            class="flex w-full cursor-pointer items-center justify-center border-b-2 px-1 text-center text-sm font-medium transition"
                            :class="[
                                tab === 'announces'
                                    ? 'border-sem-accent text-sem-accent'
                                    : 'border-transparent text-sem-fg-muted hover:border-sem-border hover:text-sem-fg',
                            ]"
                            @click="tab = 'announces'"
                        >
                            {{ $t("messages.announces") }}
                        </div>
                    </div>
                    <button
                        type="button"
                        class="hidden sm:flex shrink-0 items-center border-b-2 border-transparent px-1.5 text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                        @click="$emit('toggle-collapse')"
                    >
                        <MaterialDesignIcon :icon-name="expandedTabBarChevronIcon" class="size-5" />
                    </button>
                </div>
            </div>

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
                <!-- Folders Section -->
                <div class="border-b border-sem-border bg-sem-canvas">
                    <div
                        class="flex cursor-pointer items-center justify-between px-3 py-2 transition-colors hover:bg-sem-surface-muted"
                        @click="foldersExpanded = !foldersExpanded"
                    >
                        <div class="flex items-center gap-2">
                            <MaterialDesignIcon
                                :icon-name="foldersExpanded ? 'chevron-down' : 'chevron-right'"
                                class="size-4 text-sem-fg-muted"
                            />
                            <span class="text-xs font-medium text-sem-fg-muted">
                                {{ $t("messages.folders") }}
                            </span>
                        </div>
                        <div class="flex gap-1" @click.stop>
                            <button
                                type="button"
                                class="p-1 text-sem-fg-muted hover:text-sem-info hover:bg-sem-surface-muted/50 rounded-lg transition-colors"
                                :title="$t('messages.create_folder')"
                                @click="createFolder"
                            >
                                <MaterialDesignIcon icon-name="folder-plus-outline" class="size-4" />
                            </button>
                            <div class="relative">
                                <button
                                    type="button"
                                    class="p-1 text-sem-fg-muted hover:text-sem-fg hover:bg-sem-surface-muted/50 rounded-lg transition-colors"
                                    @click="folderMenu.show = !folderMenu.show"
                                >
                                    <MaterialDesignIcon icon-name="dots-vertical" class="size-4" />
                                </button>
                                <div
                                    v-if="folderMenu.show"
                                    v-click-outside="{ handler: () => (folderMenu.show = false), capture: true }"
                                    class="absolute right-0 top-full mt-1 z-60 animate-in fade-in zoom-in duration-100"
                                >
                                    <div
                                        class="dropdown-caret pointer-events-none absolute -top-[4px] right-3 border-t border-l border-sem-border"
                                        aria-hidden="true"
                                    ></div>
                                    <div
                                        class="min-w-[160px] bg-sem-surface rounded-xl shadow-xl border border-sem-border py-1 overflow-hidden"
                                    >
                                        <button
                                            type="button"
                                            class="w-full flex items-center gap-2 px-3 py-2 text-sm text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                                            @click="
                                                $emit('export-folders');
                                                folderMenu.show = false;
                                            "
                                        >
                                            <MaterialDesignIcon icon-name="export" class="size-4" />
                                            <span>{{ $t("messages.export_folders") }}</span>
                                        </button>
                                        <button
                                            type="button"
                                            class="w-full flex items-center gap-2 px-3 py-2 text-sm text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                                            @click="
                                                $emit('import-folders');
                                                folderMenu.show = false;
                                            "
                                        >
                                            <MaterialDesignIcon icon-name="import" class="size-4" />
                                            <span>{{ $t("messages.import_folders") }}</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                    <div
                        v-if="foldersExpanded"
                        class="flex flex-col max-h-48 overflow-y-auto overscroll-y-contain pb-1"
                    >
                        <div
                            class="px-3 py-1.5 flex items-center gap-2 cursor-pointer transition-colors text-sm"
                            :class="[
                                selectedFolderId === null
                                    ? 'bg-sem-surface-muted text-sem-accent font-semibold'
                                    : 'text-sem-fg-muted hover:bg-sem-surface-muted',
                                dragOverFolderId === 'all'
                                    ? 'ring-2 ring-sem-accent ring-inset bg-sem-surface-muted'
                                    : '',
                            ]"
                            @click="$emit('folder-click', null)"
                            @dragover="onDragOver($event, 'all')"
                            @dragleave="onDragLeave"
                            @drop="onDropOnFolder($event, null)"
                        >
                            <MaterialDesignIcon icon-name="inbox-outline" class="size-4" />
                            <span class="truncate flex-1">{{ $t("messages.all_messages") }}</span>
                        </div>
                        <div
                            class="px-3 py-1.5 flex items-center gap-2 cursor-pointer transition-colors text-sm"
                            :class="[
                                selectedFolderId === 0
                                    ? 'bg-sem-surface-muted text-sem-accent font-semibold'
                                    : 'text-sem-fg-muted hover:bg-sem-surface-muted',
                                dragOverFolderId === 0 ? 'ring-2 ring-sem-accent ring-inset bg-sem-surface-muted' : '',
                            ]"
                            @click="$emit('folder-click', 0)"
                            @dragover="onDragOver($event, 0)"
                            @dragleave="onDragLeave"
                            @drop="onDropOnFolder($event, 0)"
                        >
                            <MaterialDesignIcon icon-name="folder-outline" class="size-4" />
                            <span class="truncate flex-1">{{ $t("messages.uncategorized") }}</span>
                        </div>
                        <div
                            v-for="folder in folders"
                            :key="folder.id"
                            class="group px-3 py-1.5 flex items-center gap-2 cursor-pointer transition-colors text-sm"
                            :class="[
                                selectedFolderId === folder.id
                                    ? 'bg-sem-surface-muted text-sem-accent font-semibold'
                                    : 'text-sem-fg-muted hover:bg-sem-surface-muted',
                                dragOverFolderId === folder.id
                                    ? 'ring-2 ring-sem-accent ring-inset bg-sem-surface-muted'
                                    : '',
                            ]"
                            @click="$emit('folder-click', folder.id)"
                            @dragover="onDragOver($event, folder.id)"
                            @dragleave="onDragLeave"
                            @drop="onDropOnFolder($event, folder.id)"
                        >
                            <MaterialDesignIcon icon-name="folder" class="size-4" />
                            <span class="truncate flex-1">{{ folder.name }}</span>
                            <div class="hidden group-hover:flex items-center gap-0.5">
                                <button
                                    type="button"
                                    class="p-1 hover:text-sem-accent hover:bg-sem-surface-muted rounded-lg transition-colors"
                                    @click.stop="renameFolder(folder)"
                                >
                                    <MaterialDesignIcon icon-name="pencil-outline" class="size-3.5" />
                                </button>
                                <button
                                    type="button"
                                    class="p-1 hover:text-sem-danger hover:bg-sem-surface-muted rounded-lg transition-colors"
                                    @click.stop="deleteFolder(folder)"
                                >
                                    <MaterialDesignIcon icon-name="trash-can-outline" class="size-3.5" />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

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

                <!-- search + filters -->
                <div
                    v-if="conversations.length > 0 || isFilterActive"
                    class="p-1 border-b border-sem-border space-y-1.5"
                >
                    <SearchInput
                        :model-value="conversationSearchTerm"
                        :placeholder="$t('messages.search_placeholder', { count: conversations.length })"
                        compact
                        @update:model-value="onConversationSearchInput"
                    />
                    <SidebarFilterBar
                        context="conversations"
                        :active="activeConversationFilterIds"
                        @toggle="onSidebarFilterToggle"
                        @defs-changed="onSidebarDefsChanged"
                    >
                        <template #leading>
                            <button
                                type="button"
                                class="p-1 mr-1 text-sem-fg-muted hover:text-sem-accent transition-colors"
                                :title="$t('nomadnet.sidebar_selection_mode')"
                                :class="{ 'text-sem-accent ': selectionMode }"
                                @click="toggleSelectionMode"
                            >
                                <MaterialDesignIcon icon-name="checkbox-multiple-marked-outline" class="size-5" />
                            </button>
                        </template>
                    </SidebarFilterBar>
                    <div
                        v-if="selectionMode"
                        class="flex items-center justify-between px-2 py-1 bg-sem-surface-muted rounded-lg"
                    >
                        <div class="flex items-center gap-2">
                            <input
                                type="checkbox"
                                :checked="allSelected"
                                class="rounded-sm border-sem-border text-sem-accent focus:ring-sem-focus"
                                @change="toggleSelectAll"
                            />
                            <span class="text-xs font-semibold text-sem-fg">
                                {{ $t("messages.bulk_selected_count", { count: selectedHashes.size }) }}
                            </span>
                        </div>
                        <div class="flex gap-2">
                            <button
                                type="button"
                                class="text-xs font-bold text-sem-accent hover:underline"
                                @click="bulkMarkAsRead"
                            >
                                {{ $t("messages.mark_as_read") }}
                            </button>
                            <button
                                type="button"
                                class="text-xs font-medium text-sem-danger hover:underline"
                                @click="bulkDelete"
                            >
                                {{ $t("common.delete") }}
                            </button>
                            <div class="relative">
                                <button
                                    type="button"
                                    class="text-xs font-bold text-sem-accent hover:underline"
                                    @click="moveMenu.show = !moveMenu.show"
                                >
                                    {{ $t("messages.move_to") }}
                                </button>
                                <div
                                    v-if="moveMenu.show"
                                    v-click-outside="{ handler: () => (moveMenu.show = false), capture: true }"
                                    class="absolute right-0 top-full mt-1 z-60 animate-in fade-in zoom-in duration-100"
                                >
                                    <div
                                        class="dropdown-caret pointer-events-none absolute -top-[4px] right-3 border-t border-l border-sem-border"
                                        aria-hidden="true"
                                    ></div>
                                    <div
                                        class="min-w-[160px] bg-sem-surface rounded-xl shadow-xl border border-sem-border py-1 overflow-hidden"
                                    >
                                        <button
                                            type="button"
                                            class="w-full text-left px-3 py-2 text-sm text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                                            @click="moveSelectedToFolder(null)"
                                        >
                                            {{ $t("messages.uncategorized") }}
                                        </button>
                                        <button
                                            v-for="folder in folders"
                                            :key="folder.id"
                                            type="button"
                                            class="w-full text-left px-3 py-2 text-sm text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                                            @click="moveSelectedToFolder(folder.id)"
                                        >
                                            {{ folder.name }}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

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
                                        configStore.config.banished_effect_enabled &&
                                            isBlocked(conversation.destination_hash),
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
                                        selectedHashes.has(conversation.destination_hash)
                                            ? 'bg-sem-surface-muted/80'
                                            : '',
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

                                    <!-- banished overlay -->
                                    <div
                                        v-if="
                                            configStore.config.banished_effect_enabled &&
                                            isBlocked(conversation.destination_hash)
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
                                            :icon-name="
                                                conversation.lxmf_user_icon ? conversation.lxmf_user_icon.icon_name : ''
                                            "
                                            :icon-foreground-colour="
                                                conversation.lxmf_user_icon
                                                    ? conversation.lxmf_user_icon.foreground_colour
                                                    : ''
                                            "
                                            :icon-background-colour="
                                                conversation.lxmf_user_icon
                                                    ? conversation.lxmf_user_icon.background_colour
                                                    : ''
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
                                                            conversation.destination_hash !==
                                                                selectedDestinationHash) ||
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
                                                    conversation.latest_message_preview ??
                                                        conversation.latest_message_title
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
                                            <MaterialDesignIcon
                                                icon-name="dots-vertical"
                                                class="size-4 text-sem-fg-muted"
                                            />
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
                                    configStore.config.banished_effect_enabled &&
                                        isBlocked(conversation.destination_hash),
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
                                        configStore.config.banished_effect_enabled &&
                                        isBlocked(conversation.destination_hash)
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
                                        :icon-name="
                                            conversation.lxmf_user_icon ? conversation.lxmf_user_icon.icon_name : ''
                                        "
                                        :icon-foreground-colour="
                                            conversation.lxmf_user_icon
                                                ? conversation.lxmf_user_icon.foreground_colour
                                                : ''
                                        "
                                        :icon-background-colour="
                                            conversation.lxmf_user_icon
                                                ? conversation.lxmf_user_icon.background_colour
                                                : ''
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
                                        <MaterialDesignIcon
                                            icon-name="dots-vertical"
                                            class="size-4 text-sem-fg-muted"
                                        />
                                    </button>
                                </div>
                            </div>
                        </div>

                        <!-- Context Menu -->
                        <ContextMenuPanel
                            v-click-outside="{ handler: () => (contextMenu.show = false), capture: true }"
                            :show="contextMenu.show"
                            :x="contextMenu.x"
                            :y="contextMenu.y"
                            panel-class="z-100"
                        >
                            <ContextMenuItem @click="bulkMarkAsRead">
                                <MaterialDesignIcon icon-name="email-open-outline" class="size-4 text-sem-fg-muted" />
                                {{ $t("messages.mark_as_read") }}
                            </ContextMenuItem>
                            <ContextMenuItem @click="markAllAsRead">
                                <MaterialDesignIcon icon-name="email-check-outline" class="size-4 text-sem-fg-muted" />
                                {{ $t("messages.mark_all_as_read") }}
                            </ContextMenuItem>
                            <ContextMenuItem v-if="contextMenu.targetHash" @click="togglePinFromContextMenu">
                                <MaterialDesignIcon
                                    :icon-name="isContextTargetPinned ? 'pin-off' : 'pin'"
                                    class="size-4 text-sem-fg-muted"
                                />
                                {{
                                    isContextTargetPinned
                                        ? $t("messages.unpin_conversation")
                                        : $t("messages.pin_conversation")
                                }}
                            </ContextMenuItem>
                            <ContextMenuItem v-if="contextMenu.targetHash" @click="openInSplitFromContextMenu">
                                <MaterialDesignIcon icon-name="dock-right" class="size-4 text-sem-fg-muted" />
                                {{ $t("messages.open_in_split") }}
                            </ContextMenuItem>
                            <ContextMenuItem v-if="contextMenu.targetHash" @click="copyLxmfFromContextMenu">
                                <MaterialDesignIcon icon-name="content-copy" class="size-4 text-sem-fg-muted" />
                                {{ $t("messages.copy_lxmf") }}
                            </ContextMenuItem>
                            <ContextMenuItem @click="contextMenuIngestPaperMessage">
                                <MaterialDesignIcon icon-name="qrcode-scan" class="size-4 text-sem-fg-muted" />
                                {{ $t("messages.ingest_paper_message") }}
                            </ContextMenuItem>
                            <ContextMenuItem
                                v-if="contextMenu.targetHash && isBlocked(contextMenu.targetHash)"
                                item-class="text-sem-success"
                                @click="liftBanishmentFromConversationMenu"
                            >
                                <MaterialDesignIcon icon-name="check-circle" class="size-4" />
                                {{ $t("banishment.lift_banishment") }}
                            </ContextMenuItem>
                            <ContextMenuDivider />
                            <ContextMenuItem
                                v-if="configStore.config.telemetry_enabled"
                                @click="toggleTelemetryTrust(contextMenu.targetHash)"
                            >
                                <MaterialDesignIcon
                                    :icon-name="
                                        contextMenu.targetContact?.is_telemetry_trusted
                                            ? 'shield-check'
                                            : 'shield-outline'
                                    "
                                    :class="
                                        contextMenu.targetContact?.is_telemetry_trusted
                                            ? 'size-4 text-sem-accent'
                                            : 'size-4 text-sem-fg-muted'
                                    "
                                />
                                {{
                                    contextMenu.targetContact?.is_telemetry_trusted
                                        ? $t("app.telemetry_trust_revoke")
                                        : $t("app.telemetry_trust_grant")
                                }}
                            </ContextMenuItem>
                            <ContextMenuDivider v-if="configStore.config.telemetry_enabled" />
                            <ContextMenuSectionLabel>{{ $t("messages.move_to_folder") }}</ContextMenuSectionLabel>
                            <ContextMenuItem @click="moveSelectedToFolder(null)">
                                <MaterialDesignIcon icon-name="inbox-arrow-down" class="size-4 opacity-70" />
                                {{ $t("messages.uncategorized") }}
                            </ContextMenuItem>
                            <div class="max-h-[200px] overflow-y-auto custom-scrollbar">
                                <ContextMenuItem
                                    v-for="folder in folders"
                                    :key="folder.id"
                                    @click="moveSelectedToFolder(folder.id)"
                                >
                                    <MaterialDesignIcon icon-name="folder" class="size-4 opacity-70" />
                                    <span class="truncate">{{ folder.name }}</span>
                                </ContextMenuItem>
                            </div>
                            <ContextMenuDivider />
                            <ContextMenuItem item-class="text-sem-danger" @click="bulkDelete">
                                <MaterialDesignIcon icon-name="trash-can-outline" class="size-4" />
                                {{ $t("common.delete") }}
                            </ContextMenuItem>
                        </ContextMenuPanel>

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

            <!-- discover -->
            <div
                v-if="tab === 'announces'"
                :class="[
                    'flex-1 flex flex-col bg-sem-canvas border-sem-border overflow-hidden min-h-0',
                    edgeBorderClass,
                ]"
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
                                    v-if="
                                        configStore.config.banished_effect_enabled && isBlocked(peer.destination_hash)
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
                                        :custom-image="peer.contact_image"
                                        :icon-name="peer.lxmf_user_icon?.icon_name"
                                        :icon-foreground-colour="peer.lxmf_user_icon?.foreground_colour"
                                        :icon-background-colour="peer.lxmf_user_icon?.background_colour"
                                        icon-class="shrink-0"
                                        :icon-style="messageIconStyle"
                                    />
                                </div>
                                <div class="min-w-0 flex-1">
                                    <div
                                        class="text-sem-fg truncate"
                                        :title="peer.custom_display_name ?? peer.display_name"
                                    >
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
                                            <span v-if="peer.hops === 0 || peer.hops === 1">{{
                                                $t("messages.direct")
                                            }}</span>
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
                                    v-if="
                                        configStore.config.banished_effect_enabled && isBlocked(peer.destination_hash)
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
                                        :custom-image="peer.contact_image"
                                        :icon-name="peer.lxmf_user_icon?.icon_name"
                                        :icon-foreground-colour="peer.lxmf_user_icon?.foreground_colour"
                                        :icon-background-colour="peer.lxmf_user_icon?.background_colour"
                                        icon-class="shrink-0"
                                        :icon-style="messageIconStyle"
                                    />
                                </div>
                                <div class="min-w-0 flex-1">
                                    <div
                                        class="text-sem-fg truncate"
                                        :title="peer.custom_display_name ?? peer.display_name"
                                    >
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
                                            <span v-if="peer.hops === 0 || peer.hops === 1">{{
                                                $t("messages.direct")
                                            }}</span>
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
    </div>
</template>

<script>
import { mapStores } from "pinia";
import { useConfigStore } from "../../js/stores/configStore";
import { useIdentityStore } from "../../js/stores/identityStore";
import { useNetworkStore } from "../../js/stores/networkStore";
import Utils from "../../js/Utils";
import DialogUtils from "../../js/DialogUtils";
import EmptyState from "../EmptyState.vue";
import LoadingState from "../LoadingState.vue";
import Skeleton from "../Skeleton.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SearchInput from "../SearchInput.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";
import ContextMenuDivider from "../contextmenu/ContextMenuDivider.vue";
import ContextMenuItem from "../contextmenu/ContextMenuItem.vue";
import ContextMenuPanel from "../contextmenu/ContextMenuPanel.vue";
import ContextMenuSectionLabel from "../contextmenu/ContextMenuSectionLabel.vue";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS } from "../../js/constants";
import MarkdownRenderer from "../../js/MarkdownRenderer";
import ToastUtils from "../../js/ToastUtils";
import { getCurrentInstance } from "vue";
import { useSidebarDrag } from "../../js/messages/useSidebarDrag.js";
import { sortConversationsPinnedFirst } from "../../js/lxmfConversationListSync";
import { MIN_VIRTUAL_SIDEBAR_ITEMS } from "../../js/sidebarListVirtual.js";
import SidebarVirtualList from "../SidebarVirtualList.vue";
import SidebarFilterBar from "./SidebarFilterBar.vue";
import { isCustomFilterId, loadSidebarFilterLayout, matchesCustomQuery } from "../../js/messages/sidebarFilters.js";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";

// Sort-timestamp cache keyed by peer object identity. Keeps the sort computed
// pure: no writes to reactive peer objects, and a re-announced peer object
// (or one whose updated_at string changed) recomputes instead of reusing a
// stale timestamp.
const peerSortTsCache = new WeakMap();

function sortTimestampForPeer(peer) {
    const key = peer.updated_at;
    const cached = peerSortTsCache.get(peer);
    if (cached && cached.updatedAt === key) {
        return cached.ts;
    }
    const ts = new Date(key).getTime();
    peerSortTsCache.set(peer, { updatedAt: key, ts });
    return ts;
}

export default {
    name: "MessagesSidebar",
    components: {
        EmptyState,
        LoadingState,
        Skeleton,
        MaterialDesignIcon,
        SearchInput,
        LxmfUserIcon,
        SidebarVirtualList,
        SidebarFilterBar,
        ContextMenuDivider,
        ContextMenuItem,
        ContextMenuPanel,
        ContextMenuSectionLabel,
    },
    props: {
        peers: {
            type: Object,
            required: true,
        },
        conversations: {
            type: Array,
            required: true,
        },
        folders: {
            type: Array,
            default: () => [],
        },
        selectedFolderId: {
            type: [Number, String],
            default: null,
        },
        selectedDestinationHash: {
            type: String,
            default: "",
        },
        conversationSearchTerm: {
            type: String,
            default: "",
        },
        filterUnreadOnly: {
            type: Boolean,
            default: false,
        },
        filterFailedOnly: {
            type: Boolean,
            default: false,
        },
        filterHasAttachmentsOnly: {
            type: Boolean,
            default: false,
        },
        isLoading: {
            type: Boolean,
            default: false,
        },
        isLoadingMore: {
            type: Boolean,
            default: false,
        },
        hasMoreConversations: {
            type: Boolean,
            default: false,
        },
        isLoadingMoreAnnounces: {
            type: Boolean,
            default: false,
        },
        isSearchingAnnounces: {
            type: Boolean,
            default: false,
        },
        hasMoreAnnounces: {
            type: Boolean,
            default: false,
        },
        peersSearchTerm: {
            type: String,
            default: "",
        },
        totalPeersCount: {
            type: Number,
            default: 0,
        },
        pinnedPeerHashes: {
            type: Array,
            default: () => [],
        },
        collapsed: {
            type: Boolean,
            default: false,
        },
        sidebarPosition: {
            type: String,
            default: "left",
            validator: (v) => v === "left" || v === "right",
        },
    },
    emits: [
        "conversation-click",
        "conversation-hover",
        "peer-click",
        "conversation-search-changed",
        "conversation-filter-changed",
        "peers-search-changed",
        "ingest-paper-message",
        "load-more",
        "load-more-announces",
        "announces-tab-activated",
        "folder-click",
        "create-folder",
        "rename-folder",
        "delete-folder",
        "move-to-folder",
        "bulk-mark-as-read",
        "mark-all-as-read",
        "bulk-delete",
        "export-folders",
        "import-folders",
        "messages-imported",
        "toggle-conversation-pin",
        "toggle-collapse",
        "conversation-drag-start",
        "conversation-drag-end",
        "open-in-split",
    ],
    setup() {
        const inst = getCurrentInstance();
        return {
            MIN_VIRTUAL_SIDEBAR_ITEMS,
            ...useSidebarDrag({
                emit: (...args) => inst?.proxy.$emit(...args),
                t: (key, params) => inst?.proxy.$t(key, params),
            }),
        };
    },
    data() {
        let foldersExpanded;
        let storedFoldersExpanded = null;
        try {
            if (typeof localStorage !== "undefined") {
                storedFoldersExpanded = localStorage.getItem(STORAGE_KEYS.FOLDERS_EXPANDED);
            }
        } catch {
            // ignore
        }
        if (storedFoldersExpanded !== null) {
            foldersExpanded = storedFoldersExpanded !== "false";
        } else {
            // Fresh/empty inbox: start collapsed so mobile doesn't waste space
            // on an empty Folders block. The header still expands on tap.
            foldersExpanded = !((this.folders?.length ?? 0) === 0 && this.conversations.length === 0);
        }
        return {
            tab: "conversations",
            timeAgoTick: 0,
            foldersExpanded,
            selectionMode: false,
            selectedHashes: new Set(),
            folderMenu: {
                show: false,
            },
            moveMenu: {
                show: false,
            },
            contextMenu: {
                show: false,
                x: 0,
                y: 0,
                targetHash: null,
                targetContact: null,
            },

            smUp: typeof window !== "undefined" ? window.innerWidth >= 640 : true,
            conversationLongPressTimer: null,
            conversationLongPressFired: false,
            convoFavOnly: false,
            convoCustomIds: new Set(),
            annFilterIds: new Set(),
            // id -> query map for custom filters, refreshed from the bar
            convoCustomQueries: {},
            annCustomQueries: {},
            enabledInterfacesCount: null,
        };
    },
    computed: {
        ...mapStores(useConfigStore),
        networkReady() {
            return useNetworkStore().networkReady;
        },
        effectiveCollapsed() {
            return this.collapsed && this.smUp;
        },
        collapsedSidebarConversations() {
            return this.displayedConversations.slice(0, 5);
        },
        isRightSidebar() {
            return this.sidebarPosition === "right";
        },
        edgeBorderClass() {
            return this.isRightSidebar ? "border-l" : "border-r";
        },
        selectionEdgeBorderClass() {
            return this.isRightSidebar ? "border-r-2" : "border-l-2";
        },
        collapsedStripChevronIcon() {
            return this.isRightSidebar ? "chevron-left" : "chevron-right";
        },
        expandedTabBarChevronIcon() {
            return this.isRightSidebar ? "chevron-right" : "chevron-left";
        },
        collapsedConversationIconStyle() {
            return { width: "36px", height: "36px" };
        },
        sidebarRootClass() {
            const base = "flex flex-col min-h-0 transition-[width] duration-300 ease-in-out overflow-hidden";
            if (this.effectiveCollapsed) {
                return `${base} w-16 min-w-16 max-w-16`;
            }
            return `${base} w-full sm:w-80 sm:min-w-80 md:max-lg:w-64 md:max-lg:min-w-64 lg:w-80 lg:min-w-80`;
        },
        isFilterActive() {
            return (
                this.conversationSearchTerm !== "" ||
                this.filterUnreadOnly ||
                this.filterFailedOnly ||
                this.filterHasAttachmentsOnly ||
                this.convoFavOnly
            );
        },
        activeConversationFilterIds() {
            const ids = [];
            if (this.filterUnreadOnly) {
                ids.push("unread");
            }
            if (this.filterFailedOnly) {
                ids.push("failed");
            }
            if (this.filterHasAttachmentsOnly) {
                ids.push("attachments");
            }
            if (this.convoFavOnly) {
                ids.push("favourites");
            }
            ids.push(...this.convoCustomIds);
            return ids;
        },
        activeAnnounceFilterIds() {
            return [...this.annFilterIds];
        },
        blockedDestinations() {
            return useIdentityStore().blockedDestinations;
        },
        pinnedSet() {
            return new Set(this.pinnedPeerHashes || []);
        },
        isContextTargetPinned() {
            return Boolean(this.contextMenu.targetHash && this.pinnedSet.has(this.contextMenu.targetHash));
        },
        displayedConversations() {
            const ordered = sortConversationsPinnedFirst(this.conversations, this.pinnedSet);
            let filtered = ordered;
            if (this.convoFavOnly) {
                filtered = filtered.filter((c) => this.pinnedSet.has(c.destination_hash));
            }
            for (const id of this.convoCustomIds) {
                const query = this.convoCustomQueries[id];
                filtered = filtered.filter((c) => matchesCustomQuery(c, query));
            }
            return filtered;
        },
        peersCount() {
            return Object.keys(this.peers).length;
        },
        peersOrderedByLatestAnnounce() {
            const peers = Object.values(this.peers);
            const timedPeers = peers.map((p) => ({
                p,
                t: sortTimestampForPeer(p),
            }));
            timedPeers.sort((a, b) => b.t - a.t);
            return timedPeers.map((tp) => tp.p);
        },
        searchedPeers() {
            const search = (this.peersSearchTerm || "").toLowerCase();
            const ordered = this.peersOrderedByLatestAnnounce;
            return ordered.filter((peer) => {
                if (this.annFilterIds.size > 0 && !this.announcePeerMatches(peer)) {
                    return false;
                }
                if (!search) {
                    return true;
                }
                const matchesDisplayName = String(peer.display_name ?? "")
                    .toLowerCase()
                    .includes(search);
                const matchesCustomDisplayName = String(peer.custom_display_name ?? "")
                    .toLowerCase()
                    .includes(search);
                const matchesDestinationHash = String(peer.destination_hash ?? "")
                    .toLowerCase()
                    .includes(search);
                return matchesDisplayName || matchesCustomDisplayName || matchesDestinationHash;
            });
        },
        hasUnreadConversations() {
            return this.conversations.some((c) => c.is_unread);
        },
        allSelected() {
            return (
                this.displayedConversations.length > 0 &&
                this.selectedHashes.size === this.displayedConversations.length
            );
        },
        messageIconStyle() {
            const size = useConfigStore().config?.message_icon_size || 28;
            return { width: `${size}px`, height: `${size}px` };
        },
    },
    watch: {
        tab(newTab, oldTab) {
            if (newTab === "announces" && oldTab !== "announces") {
                this.$emit("announces-tab-activated");
                this.scheduleAnnouncesAutoLoadMore();
            }
        },
        annFilterIds() {
            this.scheduleAnnouncesAutoLoadMore();
        },
        searchedPeers() {
            this.scheduleAnnouncesAutoLoadMore();
        },
        networkReady(ready) {
            if (ready) {
                this.refreshEnabledInterfacesCount();
            }
        },
        foldersExpanded(newVal) {
            try {
                if (typeof localStorage !== "undefined") {
                    localStorage.setItem(STORAGE_KEYS.FOLDERS_EXPANDED, newVal);
                }
            } catch {
                // ignore
            }
        },
    },
    mounted() {
        GlobalEmitter.on(EMITTER_EVENTS.CONTACT_UPDATED, this.onContactUpdated);
        this.refreshCustomQueries();
        const tickMs = 60 * 1000;
        this._timeAgoInterval = setInterval(() => {
            this.timeAgoTick = Date.now();
        }, tickMs);
        this._smUpMql = window.matchMedia("(min-width: 640px)");
        this._smUpResize = () => {
            this.smUp = this._smUpMql.matches;
        };
        if (this.networkReady) {
            this.refreshEnabledInterfacesCount();
        }
        this._smUpResize();
        this._smUpMql.addEventListener("change", this._smUpResize);
    },
    unmounted() {
        GlobalEmitter.off(EMITTER_EVENTS.CONTACT_UPDATED, this.onContactUpdated);
        if (this._smUpMql && this._smUpResize) {
            this._smUpMql.removeEventListener("change", this._smUpResize);
        }
        if (this._timeAgoInterval) clearInterval(this._timeAgoInterval);
        this.clearConversationLongPressTimer();
        // If the sidebar unmounts mid-drag the row's dragend never fires. Make
        // sure the page does not keep the drop strip visible forever.
        if (this.draggedHash) {
            this.draggedHash = null;
            this.$emit("conversation-drag-end");
        }
    },
    methods: {
        async refreshEnabledInterfacesCount() {
            try {
                const response = await window.api.get(apiPath("/reticulum/interfaces"));
                const interfaces = response.data?.interfaces ?? {};
                this.enabledInterfacesCount = Object.values(interfaces).filter((iface) => {
                    const value = iface?.interface_enabled ?? iface?.enabled;
                    if (value == null) {
                        return true;
                    }
                    if (typeof value === "boolean") {
                        return value;
                    }
                    return ["true", "yes", "on", "1"].includes(String(value).trim().toLowerCase());
                }).length;
            } catch {
                this.enabledInterfacesCount = null;
            }
        },
        showMyQr() {
            GlobalEmitter.emit("open-lxmf-qr");
        },
        announceNow() {
            GlobalEmitter.emit("send-announce");
        },
        onContactUpdated(data) {
            // update local contact info if context menu is showing this peer
            if (this.contextMenu.show && this.contextMenu.targetHash === data.remote_identity_hash) {
                this.fetchContactForContextMenu(data.remote_identity_hash);
            }
        },
        async fetchContactForContextMenu(hash) {
            try {
                const response = await window.api.get(apiPath(`/telephone/contacts/check/${hash}`));
                if (response.data.is_contact) {
                    this.contextMenu.targetContact = response.data.contact;
                } else {
                    this.contextMenu.targetContact = null;
                }
            } catch (e) {
                console.error("Failed to fetch contact for context menu", e);
            }
        },
        stripMarkdown(text) {
            return MarkdownRenderer.strip(text);
        },
        toggleSelectionMode() {
            this.selectionMode = !this.selectionMode;
            if (!this.selectionMode) {
                this.selectedHashes.clear();
            }
        },
        toggleSelectAll() {
            if (this.allSelected) {
                this.selectedHashes.clear();
            } else {
                this.displayedConversations.forEach((c) => this.selectedHashes.add(c.destination_hash));
            }
        },
        toggleSelectConversation(hash) {
            if (this.selectedHashes.has(hash)) {
                this.selectedHashes.delete(hash);
            } else {
                this.selectedHashes.add(hash);
            }
        },
        async onRightClick(event, hash) {
            if (event && event.type === "contextmenu") {
                if (!shouldOpenCustomContextMenu(event)) {
                    return;
                }
                if (typeof event.preventDefault === "function") {
                    event.preventDefault();
                }
            }
            if (this.selectionMode && !this.selectedHashes.has(hash)) {
                this.selectedHashes.add(hash);
            }
            this.contextMenu.x = event.clientX;
            this.contextMenu.y = event.clientY;
            this.contextMenu.targetHash = hash;
            this.contextMenu.show = true;
            this.contextMenu.targetContact = null;

            // fetch contact info for trust status
            await this.fetchContactForContextMenu(hash);
        },
        togglePinFromContextMenu() {
            const h = this.contextMenu.targetHash;
            if (!h) {
                return;
            }
            this.$emit("toggle-conversation-pin", h);
            this.contextMenu.show = false;
        },
        async copyLxmfFromContextMenu() {
            const hash = this.contextMenu.targetHash;
            this.contextMenu.show = false;
            await this.copyConversationHash(hash);
        },
        onFolderContextMenu(event) {
            event.preventDefault();
            // Show folder management menu
        },
        openInSplitFromContextMenu() {
            const hash = this.contextMenu.targetHash;
            this.contextMenu.show = false;
            if (hash) {
                this.$emit("open-in-split", hash);
            }
        },
        async createFolder() {
            const name = await DialogUtils.prompt(
                this.$t("messages.enter_folder_name"),
                this.$t("messages.new_folder")
            );
            if (name) {
                this.$emit("create-folder", name);
            }
        },
        async renameFolder(folder) {
            const name = await DialogUtils.prompt(this.$t("messages.rename_folder"), folder.name);
            if (name && name !== folder.name) {
                this.$emit("rename-folder", { id: folder.id, name });
            }
        },
        async deleteFolder(folder) {
            const confirmed = await DialogUtils.confirm(
                this.$t("messages.delete_folder_confirm", { name: folder.name }),
                this.$t("messages.delete_folder")
            );
            if (confirmed) {
                this.$emit("delete-folder", folder.id);
            }
        },
        async toggleTelemetryTrust(hash) {
            const contact = this.contextMenu.targetContact;
            const newStatus = !contact?.is_telemetry_trusted;
            const conv = this.conversations.find((c) => c.destination_hash === hash);
            try {
                if (!contact) {
                    await window.api.post(apiPath("/telephone/contacts"), {
                        name: conv?.display_name || hash.substring(0, 8),
                        remote_identity_hash: conv?.identity_hash || undefined,
                        lxmf_address: hash,
                        is_telemetry_trusted: true,
                    });
                } else {
                    await window.api.patch(apiPath(`/telephone/contacts/${contact.id}`), {
                        is_telemetry_trusted: newStatus,
                    });
                }
                GlobalEmitter.emit(EMITTER_EVENTS.CONTACT_UPDATED, {
                    remote_identity_hash: conv?.identity_hash || hash,
                    is_telemetry_trusted: newStatus,
                });
                this.contextMenu.show = false;
                DialogUtils.alert(
                    newStatus
                        ? this.$t("app.telemetry_trust_granted_alert")
                        : this.$t("app.telemetry_trust_revoked_alert")
                );
            } catch (e) {
                DialogUtils.alert(this.$t("app.telemetry_trust_failed"));
                console.error(e);
            }
        },
        bulkMarkAsRead() {
            const hashes = this.selectionMode ? Array.from(this.selectedHashes) : [this.contextMenu.targetHash];
            this.$emit("bulk-mark-as-read", hashes);
            this.contextMenu.show = false;
            this.moveMenu.show = false;
            this.folderMenu.show = false;
            if (this.selectionMode) this.toggleSelectionMode();
        },
        markAllAsRead() {
            this.$emit("mark-all-as-read");
            this.contextMenu.show = false;
            this.moveMenu.show = false;
            this.folderMenu.show = false;
        },
        bulkDelete() {
            const hashes = this.selectionMode ? Array.from(this.selectedHashes) : [this.contextMenu.targetHash];
            this.$emit("bulk-delete", hashes);
            this.contextMenu.show = false;
            this.moveMenu.show = false;
            this.folderMenu.show = false;
            if (this.selectionMode) this.toggleSelectionMode();
        },
        moveSelectedToFolder(folderId) {
            const hashes = this.selectionMode ? Array.from(this.selectedHashes) : [this.contextMenu.targetHash];
            this.$emit("move-to-folder", { peer_hashes: hashes, folder_id: folderId });
            this.contextMenu.show = false;
            this.moveMenu.show = false;
            this.folderMenu.show = false;
            if (this.selectionMode) this.toggleSelectionMode();
        },
        isBlocked(destinationHash) {
            return this.blockedDestinations.some((b) => b.destination_hash === destinationHash);
        },
        openIngestPaperMessageModal() {
            this.$emit("ingest-paper-message");
        },
        contextMenuIngestPaperMessage() {
            this.contextMenu.show = false;
            this.$emit("ingest-paper-message");
        },
        async liftBanishmentFromConversationMenu() {
            const hash = this.contextMenu.targetHash;
            if (!hash) {
                this.contextMenu.show = false;
                return;
            }
            try {
                await window.api.delete(apiPath(`/blocked-destinations/${hash}`));
                GlobalEmitter.emit(EMITTER_EVENTS.BLOCK_STATUS_CHANGED);
                DialogUtils.alert(this.$t("banishment.banishment_lifted"));
            } catch (e) {
                DialogUtils.alert(this.$t("banishment.failed_lift_banishment"));
                console.error(e);
            }
            this.contextMenu.show = false;
        },
        onConversationRowActivate(conversation) {
            if (this.conversationLongPressFired) {
                this.conversationLongPressFired = false;
                return;
            }
            if (this.selectionMode) {
                this.toggleSelectConversation(conversation.destination_hash);
                return;
            }
            this.onConversationClick(conversation);
        },
        onConversationTouchStart(_event, conversation) {
            if (this.smUp || this.selectionMode || this.isBlocked(conversation.destination_hash)) {
                return;
            }
            this.clearConversationLongPressTimer();
            this.conversationLongPressTimer = setTimeout(() => {
                this.conversationLongPressTimer = null;
                this.conversationLongPressFired = true;
                if (!this.selectionMode) {
                    this.selectionMode = true;
                    this.selectedHashes.add(conversation.destination_hash);
                }
                if (typeof navigator !== "undefined" && navigator.vibrate) {
                    navigator.vibrate(25);
                }
            }, 500);
        },
        onConversationTouchMove() {
            this.clearConversationLongPressTimer();
        },
        onConversationTouchEnd() {
            this.clearConversationLongPressTimer();
        },
        clearConversationLongPressTimer() {
            if (this.conversationLongPressTimer != null) {
                clearTimeout(this.conversationLongPressTimer);
                this.conversationLongPressTimer = null;
            }
        },
        onConversationHover(conversation) {
            this.$emit("conversation-hover", conversation);
        },
        onConversationClick(conversation) {
            if (this.isBlocked(conversation.destination_hash)) {
                return;
            }
            this.$emit("conversation-click", conversation);
        },
        onPeerClick(peer) {
            if (this.isBlocked(peer.destination_hash)) {
                return;
            }
            this.$emit("peer-click", peer);
        },
        formatTimeAgo: function (datetimeString) {
            return Utils.formatTimeAgo(datetimeString);
        },
        onConversationSearchInput(value) {
            this.$emit("conversation-search-changed", value);
        },
        onSidebarFilterToggle(filterId) {
            // favourites is a client-side filter: the conversations list is
            // already loaded and the pinned set lives here, so no refetch.
            if (filterId === "favourites") {
                this.convoFavOnly = !this.convoFavOnly;
                return;
            }
            if (isCustomFilterId(filterId)) {
                const next = new Set(this.convoCustomIds);
                if (next.has(filterId)) {
                    next.delete(filterId);
                } else {
                    next.add(filterId);
                }
                this.convoCustomIds = next;
                return;
            }
            this.$emit("conversation-filter-changed", filterId);
        },
        refreshCustomQueries() {
            const layout = loadSidebarFilterLayout();
            this.convoCustomQueries = Object.fromEntries(
                (layout.custom?.conversations || []).map((d) => [d.id, d.query])
            );
            this.annCustomQueries = Object.fromEntries((layout.custom?.announces || []).map((d) => [d.id, d.query]));
        },
        onSidebarDefsChanged() {
            this.refreshCustomQueries();
        },
        onAnnounceFilterToggle(filterId) {
            const next = new Set(this.annFilterIds);
            if (next.has(filterId)) {
                next.delete(filterId);
            } else {
                next.add(filterId);
            }
            this.annFilterIds = next;
        },
        announcePeerMatches(peer) {
            for (const id of this.annFilterIds) {
                if (isCustomFilterId(id) && !matchesCustomQuery(peer, this.annCustomQueries[id])) {
                    return false;
                }
                if (id === "direct" && !(peer.hops === 0 || peer.hops === 1)) {
                    return false;
                }
                if (id === "nearby" && !(peer.hops != null && peer.hops !== 128 && peer.hops <= 3)) {
                    return false;
                }
                if (id === "pinned" && !this.pinnedSet.has(peer.destination_hash)) {
                    return false;
                }
                if (id === "blocked" && !this.isBlocked(peer.destination_hash)) {
                    return false;
                }
            }
            return true;
        },
        onConversationsScroll(event) {
            const element = event.target;
            // if scrolled near bottom (within 200px)
            if (element.scrollHeight - element.scrollTop - element.clientHeight < 200) {
                if (this.hasMoreConversations && !this.isLoadingMore && !this.isLoading) {
                    this.$emit("load-more");
                }
            }
        },
        onPeersScroll(event) {
            const element = event.target;
            // if scrolled near bottom (within 200px)
            if (element.scrollHeight - element.scrollTop - element.clientHeight < 200) {
                if (this.hasMoreAnnounces && !this.isLoadingMoreAnnounces) {
                    this.$emit("load-more-announces");
                }
            }
        },
        // Filtered announce lists are client-side over the loaded page, so a
        // short filtered list can be too short to scroll and the scroll-driven
        // load-more never fires. Page forward automatically until the filtered
        // list fills up or the server runs out of rows.
        scheduleAnnouncesAutoLoadMore() {
            this.$nextTick(() => {
                if (this.tab !== "announces") {
                    return;
                }
                if (this.annFilterIds.size === 0) {
                    return;
                }
                if (!this.hasMoreAnnounces || this.isLoadingMoreAnnounces) {
                    return;
                }
                if (this.searchedPeers.length < 20) {
                    this.$emit("load-more-announces");
                }
            });
        },
        onPeersSearchInput(value) {
            this.$emit("peers-search-changed", value);
        },
        async copyConversationHash(hash) {
            if (!hash) {
                return;
            }
            try {
                await navigator.clipboard.writeText(hash);
                ToastUtils.success(this.$t("common.copied"));
            } catch {
                ToastUtils.error(this.$t("common.failed_to_copy"));
            }
        },
    },
};
</script>
