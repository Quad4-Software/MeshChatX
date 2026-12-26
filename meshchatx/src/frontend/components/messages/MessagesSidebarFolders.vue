<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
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
                            class="dropdown-caret pointer-events-none absolute -top-[5px] right-3 border-t border-l border-sem-border"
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
        <div v-if="foldersExpanded" class="flex flex-col max-h-48 overflow-y-auto overscroll-y-contain pb-1">
            <div
                class="px-3 py-1.5 flex items-center gap-2 cursor-pointer transition-colors text-sm"
                :class="[
                    selectedFolderId === null
                        ? 'bg-sem-surface-muted text-sem-accent font-semibold'
                        : 'text-sem-fg-muted hover:bg-sem-surface-muted',
                    dragOverFolderId === 'all' ? 'ring-2 ring-sem-accent ring-inset bg-sem-surface-muted' : '',
                ]"
                @click="$emit('folder-click', null)"
                @dragover="onDragOver($event, 'all')"
                @dragleave="onDragLeave"
                @drop="onDropOnFolder($event, null)"
            >
                <MaterialDesignIcon icon-name="inbox-outline" class="size-4 shrink-0" />
                <span class="min-w-0 truncate flex-1">{{ $t("messages.all_messages") }}</span>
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
                <MaterialDesignIcon icon-name="folder-outline" class="size-4 shrink-0" />
                <span class="min-w-0 truncate flex-1">{{ $t("messages.uncategorized") }}</span>
            </div>
            <div
                v-for="folder in folders"
                :key="folder.id"
                class="group px-3 py-1.5 flex items-center gap-2 cursor-pointer transition-colors text-sm"
                :class="[
                    selectedFolderId === folder.id
                        ? 'bg-sem-surface-muted text-sem-accent font-semibold'
                        : 'text-sem-fg-muted hover:bg-sem-surface-muted',
                    dragOverFolderId === folder.id ? 'ring-2 ring-sem-accent ring-inset bg-sem-surface-muted' : '',
                ]"
                @click="$emit('folder-click', folder.id)"
                @dragover="onDragOver($event, folder.id)"
                @dragleave="onDragLeave"
                @drop="onDropOnFolder($event, folder.id)"
            >
                <MaterialDesignIcon icon-name="folder" class="size-4 shrink-0" />
                <span class="min-w-0 truncate flex-1">{{ folder.name }}</span>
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
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const foldersExpanded = defineModel("foldersExpanded", { type: Boolean, default: false });

defineEmits(["export-folders", "import-folders", "folder-click"]);

defineProps({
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
});
</script>
