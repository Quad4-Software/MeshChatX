<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-1 min-w-0 h-full overflow-hidden bg-sem-canvas">
        <div class="flex-1 flex flex-col min-h-0 overflow-hidden p-4 md:p-6">
            <div class="max-w-5xl mx-auto w-full shrink-0 space-y-0 border-b border-sem-border pb-6">
                <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                        <h1 class="text-2xl font-bold text-sem-fg">{{ $t("contacts.title") }}</h1>
                        <p class="text-sm text-sem-fg-muted">
                            {{ $t("contacts.description") }}
                        </p>
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                        <button type="button" class="secondary-chip" @click="openMyIdentityDialog">
                            <MaterialDesignIcon icon-name="qrcode" class="size-4" />
                            {{ $t("contacts.share_my_identity") }}
                        </button>
                        <button
                            type="button"
                            class="secondary-chip justify-center px-3 sm:px-4"
                            :disabled="totalContactsCount === 0"
                            :title="$t('contacts.export_contacts')"
                            @click="exportContacts"
                        >
                            <MaterialDesignIcon icon-name="file-export" class="size-4" />
                            <span class="hidden sm:inline">{{ $t("contacts.export_contacts") }}</span>
                        </button>
                        <button
                            type="button"
                            class="secondary-chip justify-center px-3 sm:px-4"
                            :title="$t('contacts.import_contacts')"
                            @click="openImportDialog"
                        >
                            <MaterialDesignIcon icon-name="file-import" class="size-4" />
                            <span class="hidden sm:inline">{{ $t("contacts.import_contacts") }}</span>
                        </button>
                        <button type="button" class="primary-chip hidden sm:inline-flex" @click="openAddDialog">
                            <MaterialDesignIcon icon-name="plus" class="size-4" />
                            {{ $t("contacts.add_contact") }}
                        </button>
                    </div>
                </div>
            </div>

            <div class="max-w-5xl mx-auto w-full flex flex-col flex-1 min-h-0 space-y-0 pt-4">
                <div class="shrink-0 border-b border-sem-border pb-3">
                    <SearchInput
                        v-model="contactsSearch"
                        :placeholder="$t('contacts.search_placeholder')"
                        @input="onContactsSearchInput"
                    />
                </div>

                <div class="min-w-0 flex-1 min-h-0 flex flex-col">
                    <template v-if="isLoading && contacts.length === 0">
                        <LoadingState :message="$t('contacts.loading')" />
                    </template>
                    <EmptyState
                        v-else-if="!isLoading && contacts.length === 0"
                        icon="account-multiple-outline"
                        :title="$t('contacts.no_contacts')"
                        root-class="mt-4"
                    />
                    <SidebarVirtualList
                        v-else-if="mergedContacts.length >= MIN_VIRTUAL_SIDEBAR_ITEMS"
                        class="flex-1 min-h-0 divide-y divide-sem-border/60"
                        :items="mergedContacts"
                        :item-key="(item) => item.id"
                    >
                        <template #item="{ item: contact }">
                            <div
                                class="group flex cursor-default items-center gap-3 px-1 py-3 transition-colors hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface"
                                @contextmenu="openContextMenu($event, contact)"
                            >
                                <div class="shrink-0">
                                    <LxmfUserIcon
                                        :custom-image="contact.custom_image"
                                        :icon-name="contact.remote_icon ? contact.remote_icon.icon_name : ''"
                                        :icon-foreground-colour="
                                            contact.remote_icon ? contact.remote_icon.foreground_colour : ''
                                        "
                                        :icon-background-colour="
                                            contact.remote_icon ? contact.remote_icon.background_colour : ''
                                        "
                                        icon-class="size-10 sm:size-12"
                                    />
                                </div>
                                <div class="min-w-0 flex-1">
                                    <div class="font-semibold text-sem-fg truncate">
                                        {{ contact.name }}
                                    </div>
                                    <div class="flex flex-col gap-0.5">
                                        <div
                                            v-if="contact.remote_destination_hash"
                                            class="flex items-center gap-1.5 min-w-0"
                                        >
                                            <MaterialDesignIcon
                                                icon-name="message-text-outline"
                                                class="size-4 text-sem-info shrink-0"
                                            />
                                            <button
                                                type="button"
                                                class="text-xs font-mono text-sem-fg-muted truncate hover:text-sem-accent text-left"
                                                :title="contact.remote_destination_hash"
                                                @click.stop="copyContactHash(contact.remote_destination_hash)"
                                            >
                                                {{ formatContactHash(contact.remote_destination_hash) }}
                                            </button>
                                        </div>
                                        <div
                                            v-if="contact.remote_telephony_hash"
                                            class="flex items-center gap-1.5 min-w-0"
                                        >
                                            <MaterialDesignIcon
                                                icon-name="phone-outline"
                                                class="size-4 text-sem-success shrink-0"
                                            />
                                            <button
                                                type="button"
                                                class="text-xs font-mono text-sem-fg-muted truncate hover:text-sem-accent text-left"
                                                :title="contact.remote_telephony_hash"
                                                @click.stop="copyContactHash(contact.remote_telephony_hash)"
                                            >
                                                {{ formatContactHash(contact.remote_telephony_hash) }}
                                            </button>
                                        </div>
                                        <span
                                            v-if="!contact.remote_destination_hash && !contact.remote_telephony_hash"
                                            class="text-xs font-mono text-sem-fg-muted break-all"
                                            >{{ contact.lxmf_address || contact.remote_identity_hash }}</span
                                        >
                                    </div>
                                </div>
                                <div
                                    class="flex items-center gap-1 opacity-100 transition-opacity lg:opacity-0 lg:group-hover:opacity-100"
                                >
                                    <button
                                        type="button"
                                        class="p-1.5 rounded-lg text-sem-fg-muted hover:bg-sem-surface-raised hover:text-sem-accent transition-colors"
                                        :title="$t('contacts.send_message')"
                                        @click.stop="openConversation(contact)"
                                    >
                                        <MaterialDesignIcon icon-name="message-text-outline" class="size-5" />
                                    </button>
                                    <button
                                        type="button"
                                        class="p-1.5 rounded-lg text-sem-fg-muted hover:bg-sem-surface-raised hover:text-sem-accent transition-colors"
                                        :title="$t('contacts.call_contact')"
                                        @click.stop="callContact(contact)"
                                    >
                                        <MaterialDesignIcon icon-name="phone-outline" class="size-5" />
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    class="p-1.5 rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-fg transition-colors"
                                    :title="$t('contacts.actions')"
                                    @click.stop="openContextMenu($event, contact)"
                                >
                                    <MaterialDesignIcon icon-name="dots-vertical" class="size-5" />
                                </button>
                            </div>
                        </template>
                    </SidebarVirtualList>
                    <div v-else class="divide-y divide-sem-border/60 overflow-y-auto flex-1 min-h-0">
                        <div
                            v-for="contact in mergedContacts"
                            :key="contact.id"
                            class="group flex cursor-default items-center gap-3 px-1 py-3 transition-colors hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface"
                            @contextmenu="openContextMenu($event, contact)"
                        >
                            <div class="shrink-0">
                                <LxmfUserIcon
                                    :custom-image="contact.custom_image"
                                    :icon-name="contact.remote_icon ? contact.remote_icon.icon_name : ''"
                                    :icon-foreground-colour="
                                        contact.remote_icon ? contact.remote_icon.foreground_colour : ''
                                    "
                                    :icon-background-colour="
                                        contact.remote_icon ? contact.remote_icon.background_colour : ''
                                    "
                                    icon-class="size-10 sm:size-12"
                                />
                            </div>
                            <div class="min-w-0 flex-1">
                                <div class="font-semibold text-sem-fg truncate">
                                    {{ contact.name }}
                                </div>
                                <div class="flex flex-col gap-0.5">
                                    <div
                                        v-if="contact.remote_destination_hash"
                                        class="flex items-center gap-1.5 min-w-0"
                                    >
                                        <MaterialDesignIcon
                                            icon-name="message-text-outline"
                                            class="size-4 text-sem-info shrink-0"
                                        />
                                        <button
                                            type="button"
                                            class="text-xs font-mono text-sem-fg-muted truncate hover:text-sem-accent text-left"
                                            :title="contact.remote_destination_hash"
                                            @click.stop="copyContactHash(contact.remote_destination_hash)"
                                        >
                                            {{ formatContactHash(contact.remote_destination_hash) }}
                                        </button>
                                    </div>
                                    <div v-if="contact.remote_telephony_hash" class="flex items-center gap-1.5 min-w-0">
                                        <MaterialDesignIcon
                                            icon-name="phone-outline"
                                            class="size-4 text-sem-success shrink-0"
                                        />
                                        <button
                                            type="button"
                                            class="text-xs font-mono text-sem-fg-muted truncate hover:text-sem-accent text-left"
                                            :title="contact.remote_telephony_hash"
                                            @click.stop="copyContactHash(contact.remote_telephony_hash)"
                                        >
                                            {{ formatContactHash(contact.remote_telephony_hash) }}
                                        </button>
                                    </div>
                                    <span
                                        v-if="!contact.remote_destination_hash && !contact.remote_telephony_hash"
                                        class="text-xs font-mono text-sem-fg-muted break-all"
                                        >{{ contact.lxmf_address || contact.remote_identity_hash }}</span
                                    >
                                </div>
                            </div>
                            <div
                                class="flex items-center gap-1 opacity-100 transition-opacity lg:opacity-0 lg:group-hover:opacity-100"
                            >
                                <button
                                    type="button"
                                    class="p-1.5 rounded-lg text-sem-fg-muted hover:bg-sem-surface-raised hover:text-sem-accent transition-colors"
                                    :title="$t('contacts.send_message')"
                                    @click.stop="openConversation(contact)"
                                >
                                    <MaterialDesignIcon icon-name="message-text-outline" class="size-5" />
                                </button>
                                <button
                                    type="button"
                                    class="p-1.5 rounded-lg text-sem-fg-muted hover:bg-sem-surface-raised hover:text-sem-accent transition-colors"
                                    :title="$t('contacts.call_contact')"
                                    @click.stop="callContact(contact)"
                                >
                                    <MaterialDesignIcon icon-name="phone-outline" class="size-5" />
                                </button>
                            </div>
                            <button
                                type="button"
                                class="p-1.5 rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-fg transition-colors"
                                :title="$t('contacts.actions')"
                                @click.stop="openContextMenu($event, contact)"
                            >
                                <MaterialDesignIcon icon-name="dots-vertical" class="size-5" />
                            </button>
                        </div>
                        <div v-if="hasMoreContacts && !isLoadingMore" class="pt-2 flex justify-center">
                            <button type="button" class="secondary-chip" @click="loadMoreContacts">
                                {{ $t("contacts.load_more") }}
                            </button>
                        </div>
                        <div v-if="isLoadingMore" class="py-3 flex justify-center">
                            <div
                                class="size-6 border-2 border-sem-accent/30 border-t-sem-accent rounded-full animate-spin"
                            />
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <button
            type="button"
            class="sm:hidden fixed z-180 flex h-14 w-14 items-center justify-center rounded-full bg-sem-action-primary text-sem-action-primary-text shadow-lg ring-1 ring-sem-border transition active:scale-95 hover:bg-sem-action-primary-hover right-[max(1rem,env(safe-area-inset-right,0px))] bottom-[max(1.25rem,env(safe-area-inset-bottom,0px))]"
            :title="$t('contacts.add_contact')"
            @click="openAddDialog"
        >
            <MaterialDesignIcon icon-name="plus" class="size-7" />
        </button>

        <!-- Contact context menu -->
        <ContextMenuPanel
            v-click-outside="{ handler: closeContextMenu, capture: true }"
            :show="contextMenu.visible"
            :x="contextMenu.x"
            :y="contextMenu.y"
            panel-class="z-210"
        >
            <ContextMenuItem @click="openConversation(contextMenu.contact)">
                <MaterialDesignIcon icon-name="message-text-outline" class="size-4" />
                {{ $t("contacts.send_message") }}
            </ContextMenuItem>
            <ContextMenuItem @click="callContact(contextMenu.contact)">
                <MaterialDesignIcon icon-name="phone-outline" class="size-4" />
                {{ $t("contacts.call_contact") }}
            </ContextMenuItem>
            <ContextMenuDivider />
            <ContextMenuItem @click="editContactName(contextMenu.contact)">
                <MaterialDesignIcon icon-name="pencil-outline" class="size-4" />
                {{ $t("contacts.edit_contact") }}
            </ContextMenuItem>
            <ContextMenuItem @click="shareContact(contextMenu.contact)">
                <MaterialDesignIcon icon-name="share-variant" class="size-4" />
                {{ $t("contacts.share_contact") }}
            </ContextMenuItem>
            <ContextMenuItem @click="copyContactUri(contextMenu.contact)">
                <MaterialDesignIcon icon-name="content-copy" class="size-4" />
                {{ $t("contacts.copy_contact_uri") }}
            </ContextMenuItem>
            <ContextMenuDivider />
            <ContextMenuItem item-class="text-sem-danger" @click="removeContact(contextMenu.contact)">
                <MaterialDesignIcon icon-name="delete-outline" class="size-4" />
                {{ $t("contacts.remove_contact") }}
            </ContextMenuItem>
        </ContextMenuPanel>

        <!-- Add contact dialog -->
        <div
            v-if="isAddDialogOpen"
            v-escape-close="closeAddDialog"
            class="fixed inset-0 z-200 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
            @click.self="closeAddDialog"
        >
            <div
                role="dialog"
                aria-modal="true"
                class="w-full max-w-lg rounded-2xl bg-sem-surface shadow-2xl overflow-hidden"
            >
                <div class="px-5 py-4 border-b border-sem-border flex items-center justify-between">
                    <h3 class="text-lg font-bold text-sem-fg">{{ $t("contacts.add_contact") }}</h3>
                    <button type="button" class="text-sem-fg-muted hover:text-sem-fg" @click="closeAddDialog">
                        <MaterialDesignIcon icon-name="close" class="size-5" />
                    </button>
                </div>
                <div class="p-5 space-y-4">
                    <div>
                        <label class="block text-xs uppercase tracking-wider font-semibold text-sem-fg-muted mb-1">
                            {{ $t("contacts.contact_name_optional") }}
                        </label>
                        <input
                            v-model="newContactName"
                            type="text"
                            class="input-field"
                            :placeholder="$t('contacts.contact_name_placeholder')"
                        />
                    </div>
                    <div>
                        <label class="block text-xs uppercase tracking-wider font-semibold text-sem-fg-muted mb-1">
                            {{ $t("contacts.hash_or_uri") }}
                        </label>
                        <div class="relative">
                            <input
                                v-model="newContactInput"
                                type="text"
                                class="input-field font-mono"
                                :class="cameraSupported ? 'pr-12!' : ''"
                                :placeholder="$t('contacts.hash_or_uri_placeholder')"
                                @keydown.enter.prevent="submitAddContact"
                            />
                            <button
                                v-if="cameraSupported"
                                type="button"
                                class="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-8 h-8 rounded-lg text-sem-fg-muted hover:text-sem-accent hover:bg-sem-surface-raised transition"
                                :title="$t('contacts.scan_qr')"
                                @click="openScannerDialog"
                            >
                                <MaterialDesignIcon icon-name="qrcode-scan" class="size-5" />
                            </button>
                        </div>
                    </div>
                    <div class="flex flex-wrap gap-2">
                        <button type="button" class="secondary-chip" @click="pasteFromClipboard">
                            <MaterialDesignIcon icon-name="clipboard-text-outline" class="size-4" />
                            {{ $t("contacts.paste") }}
                        </button>
                        <button v-if="cameraSupported" type="button" class="secondary-chip" @click="openScannerDialog">
                            <MaterialDesignIcon icon-name="qrcode-scan" class="size-4" />
                            {{ $t("contacts.scan_qr") }}
                        </button>
                    </div>
                </div>
                <div class="px-5 py-4 border-t border-sem-border flex justify-end gap-2">
                    <button type="button" class="secondary-chip" @click="closeAddDialog">
                        {{ $t("common.cancel") }}
                    </button>
                    <button
                        type="button"
                        class="primary-chip"
                        :disabled="!newContactInput || isSubmitting"
                        @click="submitAddContact"
                    >
                        <MaterialDesignIcon
                            :icon-name="isSubmitting ? 'loading' : 'check'"
                            class="size-4"
                            :class="{ 'animate-spin': isSubmitting }"
                        />
                        {{ $t("contacts.add_contact") }}
                    </button>
                </div>
            </div>
        </div>

        <!-- Scanner dialog -->
        <QrScannerDialog
            v-model="isScannerDialogOpen"
            :title="$t('contacts.scan_qr')"
            :hint="$t('contacts.scanner_hint')"
            @scan="onScannerQrScanned"
        />

        <!-- Import contacts dialog -->
        <div
            v-if="isImportDialogOpen"
            v-escape-close="closeImportDialog"
            class="fixed inset-0 z-200 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
            @click.self="closeImportDialog"
        >
            <div
                role="dialog"
                aria-modal="true"
                class="w-full max-w-lg rounded-2xl bg-sem-surface shadow-2xl overflow-hidden"
            >
                <div class="px-5 py-4 border-b border-sem-border flex items-center justify-between">
                    <h3 class="text-lg font-bold text-sem-fg">
                        {{ $t("contacts.import_modal_title") }}
                    </h3>
                    <button type="button" class="text-sem-fg-muted hover:text-sem-fg" @click="closeImportDialog">
                        <MaterialDesignIcon icon-name="close" class="size-5" />
                    </button>
                </div>
                <div class="p-5 space-y-4">
                    <p class="text-sm text-sem-fg-muted">
                        {{ $t("contacts.import_file_hint") }}
                    </p>
                    <input
                        ref="importFileInput"
                        type="file"
                        accept=".json,application/json"
                        class="hidden"
                        @change="onImportFileChange"
                    />
                    <button
                        type="button"
                        class="secondary-chip w-full justify-center"
                        @click="importFileInput?.click()"
                    >
                        <MaterialDesignIcon icon-name="file-upload" class="size-4" />
                        {{ $t("contacts.import_contacts") }}
                    </button>
                    <p v-if="importError" class="text-sm text-sem-danger">{{ importError }}</p>
                </div>
            </div>
        </div>

        <!-- My identity dialog -->
        <div
            v-if="isMyIdentityDialogOpen"
            v-escape-close="closeMyIdentityDialog"
            class="fixed inset-0 z-200 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
            @click.self="isMyIdentityDialogOpen = false"
        >
            <div
                role="dialog"
                aria-modal="true"
                class="w-full max-w-md rounded-2xl bg-sem-surface shadow-2xl overflow-hidden"
            >
                <div class="px-5 py-4 border-b border-sem-border flex items-center justify-between">
                    <h3 class="text-lg font-bold text-sem-fg">
                        {{ $t("contacts.share_my_identity") }}
                    </h3>
                    <button
                        type="button"
                        class="text-sem-fg-muted hover:text-sem-fg"
                        @click="isMyIdentityDialogOpen = false"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-5" />
                    </button>
                </div>
                <div class="p-5 space-y-4">
                    <div class="flex justify-center">
                        <img
                            v-if="myQrDataUrl"
                            :src="myQrDataUrl"
                            alt="Identity QR"
                            class="w-52 h-52 rounded-xl border border-sem-border bg-sem-surface"
                        />
                    </div>
                    <div class="text-xs font-mono break-all text-center text-sem-fg-muted">
                        {{ myIdentityUri }}
                    </div>
                    <div class="flex justify-center gap-2">
                        <button
                            type="button"
                            class="secondary-chip"
                            @click="copyToClipboard(myIdentityUri, $t('contacts.identity_uri_copied'))"
                        >
                            <MaterialDesignIcon icon-name="content-copy" class="size-4" />
                            {{ $t("common.copy") }}
                        </button>
                        <button type="button" class="primary-chip" @click="shareUri(myIdentityUri)">
                            <MaterialDesignIcon icon-name="share-variant" class="size-4" />
                            {{ $t("contacts.share") }}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
defineOptions({ name: "ContactsPage" });

import EmptyState from "../EmptyState.vue";
import LoadingState from "../LoadingState.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SearchInput from "../SearchInput.vue";
import QrScannerDialog from "../QrScannerDialog.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";
import ContextMenuDivider from "../contextmenu/ContextMenuDivider.vue";
import ContextMenuItem from "../contextmenu/ContextMenuItem.vue";
import ContextMenuPanel from "../contextmenu/ContextMenuPanel.vue";
import SidebarVirtualList from "../SidebarVirtualList.vue";

import { MIN_VIRTUAL_SIDEBAR_ITEMS } from "../../js/sidebarListVirtual.js";
import { useContactsPage } from "./useContactsPage.js";

const {
    resolveRouter,
    onIdentitySwitched,
    getConfig,
    buildMyIdentityUri,
    getContacts,
    loadMoreContacts,
    onContactsSearchInput,
    openAddDialog,
    openImportDialog,
    closeImportDialog,
    onImportFileChange,
    importContacts,
    exportContacts,
    closeAddDialog,
    openMyIdentityDialog,
    closeMyIdentityDialog,
    parseLxmaUri,
    extractDestinationHash,
    submitAddContact,
    onLxmIngestUriResult,
    removeContact,
    editContactName,
    openConversation,
    callContact,
    openContextMenu,
    closeContextMenu,
    fetchContactLxmaUri,
    copyContactUri,
    formatContactHash,
    copyContactHash,
    shareContact,
    shareUri,
    copyToClipboard,
    pasteFromClipboard,
    openScannerDialog,
    onScannerQrScanned,
    t,
    contacts,
    contactsSearch,
    isLoading,
    isLoadingMore,
    contactsPageSize,
    contactsOffset,
    totalContactsCount,
    config,
    myIdentityUri,
    myQrDataUrl,
    isMyIdentityDialogOpen,
    isAddDialogOpen,
    isSubmitting,
    newContactName,
    newContactInput,
    isScannerDialogOpen,
    pendingLxmaImport,
    contextMenu,
    isImportDialogOpen,
    importError,
    importFileInput,
    cameraSupported,
    hasMoreContacts,
    mergedContacts,
} = useContactsPage();

defineExpose({
    parseLxmaUri,
    submitAddContact,
    newContactInput,
    newContactName,
    exportContacts,
    importContacts,
    totalContactsCount,
    contacts,
    editContactName,
});
</script>

<style scoped>
@reference "../../style.css";
.glass-card {
    @apply bg-sem-glass backdrop-blur-sm border border-sem-border rounded-2xl shadow-xs p-4;
}

.input-field {
    @apply bg-sem-surface border border-sem-border text-sm rounded-xl focus:ring-2 focus:ring-sem-focus focus:border-sem-accent block w-full p-2.5 text-sem-fg transition;
}

.primary-chip {
    @apply inline-flex items-center gap-1 rounded-xl bg-sem-action-primary hover:bg-sem-action-primary-hover text-sem-action-primary-text px-3 py-2 text-xs font-semibold transition disabled:opacity-60;
}

.secondary-chip {
    @apply inline-flex items-center gap-1 rounded-xl bg-sem-surface-muted hover:bg-sem-surface-raised text-sem-fg-secondary px-3 py-2 text-xs font-semibold transition;
}
</style>
