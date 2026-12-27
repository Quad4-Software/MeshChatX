<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div class="flex flex-1 min-w-0 h-full overflow-hidden" :class="{ 'flex-row-reverse': messagesSidebarOnRight }">
        <input
            ref="foldersImportInput"
            type="file"
            accept=".json,application/json"
            class="sr-only absolute m-[-1px] h-px w-px overflow-hidden border-0 p-0 whitespace-nowrap"
            tabindex="-1"
            aria-hidden="true"
            @change="onFoldersImportFileSelected"
        />
        <MessagesSidebar
            v-if="!isPopoutMode"
            :class="{ 'hidden sm:flex': destinationHash }"
            :sidebar-position="messagesSidebarPosition"
            :collapsed="messagesListSidebarCollapsed"
            :conversations="conversations"
            :peers="peers"
            :folders="folders"
            :selected-folder-id="selectedFolderId"
            :selected-destination-hash="selectedPeer?.destination_hash || ''"
            :conversation-search-term="conversationSearchTerm"
            :filter-unread-only="filterUnreadOnly"
            :filter-failed-only="filterFailedOnly"
            :filter-has-attachments-only="filterHasAttachmentsOnly"
            :is-loading="isLoadingConversations"
            :is-loading-more="isLoadingMore"
            :has-more-conversations="hasMoreConversations"
            :is-loading-more-announces="isLoadingMoreAnnounces"
            :is-searching-announces="isSearchingAnnounces"
            :has-more-announces="hasMoreAnnounces"
            :peers-search-term="peersSearchTerm"
            :total-peers-count="totalPeersCount"
            :pinned-peer-hashes="pinnedPeerHashes"
            @conversation-click="onConversationClick"
            @conversation-hover="onConversationHover"
            @peer-click="onPeerClick"
            @conversation-search-changed="onConversationSearchChanged"
            @conversation-filter-changed="onConversationFilterChanged"
            @peers-search-changed="onPeersSearchChanged"
            @ingest-paper-message="openIngestPaperMessageModal"
            @load-more="loadMoreConversations"
            @load-more-announces="loadMoreAnnounces"
            @announces-tab-activated="onAnnouncesTabActivated"
            @folder-click="onFolderClick"
            @create-folder="onCreateFolder"
            @rename-folder="onRenameFolder"
            @delete-folder="onDeleteFolder"
            @move-to-folder="onMoveToFolder"
            @bulk-mark-as-read="onBulkMarkAsRead"
            @mark-all-as-read="onMarkAllAsRead"
            @bulk-delete="onBulkDelete"
            @export-folders="onExportFolders"
            @import-folders="onImportFolders"
            @messages-imported="onMessagesImported"
            @toggle-conversation-pin="onToggleConversationPin"
            @toggle-collapse="messagesListSidebarCollapsed = !messagesListSidebarCollapsed"
            @conversation-drag-start="onConversationDragStart"
            @conversation-drag-end="onConversationDragEnd"
            @open-in-split="openPeerInSplit"
        />

        <MessagesPanesContainer
            :destination-hash="destinationHash"
            :visible-panes="visiblePanes"
            :resizing-pane-ids="resizingPaneIds"
            :start-pane-resize="startPaneResize"
            :reset-pane-sizes="resetPaneSizes"
            :pane-flex-value="paneFlexValue"
            :multi-pane-active="multiPaneActive"
            :focused-pane-id="focusedPaneId"
            :drag-over-pane-id="dragOverPaneId"
            :focus-pane="focusPane"
            :on-pane-drag-over="onPaneDragOver"
            :on-pane-drag-leave="onPaneDragLeave"
            :on-pane-drop="onPaneDrop"
            :register-pane-viewer="registerPaneViewer"
            :config="config"
            :conversations="conversations"
            :on-pane-peer-update="onPanePeerUpdate"
            :on-update-peer-tracking="onUpdatePeerTracking"
            :on-pane-close="onPaneClose"
            :request-conversations-refresh="requestConversationsRefresh"
            :on-outbound-compose-enqueued="onOutboundComposeEnqueued"
            :can-add-pane="canAddPane"
            :is-conversation-dragging="isConversationDragging"
            :is-drag-over-add-zone="isDragOverAddZone"
            :on-add-zone-drag-over="onAddZoneDragOver"
            :on-add-zone-drag-leave="onAddZoneDragLeave"
            :on-add-zone-drop="onAddZoneDrop"
            :add-pane="addPane"
        />

        <MessagesMobileComposeButton
            :is-popout-mode="isPopoutMode"
            :destination-hash="destinationHash"
            :open-mobile-compose="openMobileCompose"
        />

        <AppModal
            v-model="isMobileComposeModalOpen"
            :title="$t('messages.mobile_compose_title')"
            :fullscreen="isMobileComposeFullscreen"
            :max-width="448"
            show-close
            panel-class="max-sm:rounded-none!"
        >
            <div class="p-5 space-y-4">
                <MessagesMobileComposeHint />
                <div>
                    <MessagesMobileComposeLabel />
                    <input
                        id="mobile-compose-destination"
                        ref="mobileComposeAddressInput"
                        v-model="mobileComposeAddress"
                        type="text"
                        autocomplete="off"
                        autocorrect="off"
                        spellcheck="false"
                        :placeholder="$t('messages.mobile_compose_destination_placeholder')"
                        class="input-field w-full"
                        @keydown.enter="submitMobileCompose"
                    />
                </div>

                <MessagesNearbyPeers
                    :is-loading-nearby-peers="isLoadingNearbyPeers"
                    :nearby-peers="nearbyPeers"
                    :nearby-peer-icon-style="nearbyPeerIconStyle"
                    :nearby-peer-hops-label="nearbyPeerHopsLabel"
                    :fill-mobile-compose-address="fillMobileComposeAddress"
                />

                <MessagesMobileComposeActions
                    v-model:is-mobile-compose-scanner-open="isMobileComposeScannerOpen"
                    :mobile-compose-address="mobileComposeAddress"
                    :is-mobile-compose-submitting="isMobileComposeSubmitting"
                    :submit-mobile-compose="submitMobileCompose"
                    :camera-supported="cameraSupported"
                    :show-my-qr-from-mobile-compose="showMyQrFromMobileCompose"
                    :open-ingest-from-mobile-compose="openIngestFromMobileCompose"
                />
            </div>
        </AppModal>

        <QrScannerDialog
            v-model="isMobileComposeScannerOpen"
            :title="$t('messages.scan_qr')"
            :hint="$t('messages.scanner_hint')"
            @scan="onMobileComposeQrScanned"
        />

        <MessagesIngestPaperModal
            v-model:is-ingest-modal-open="isIngestModalOpen"
            v-model:ingest-uri="ingestUri"
            :camera-supported="cameraSupported"
            :ingest-paper-message="ingestPaperMessage"
            :paste-from-clipboard="pasteFromClipboard"
            :open-ingest-scanner-modal="openIngestScannerModal"
        />

        <QrScannerDialog
            v-model="isIngestScannerModalOpen"
            :title="$t('messages.scan_qr')"
            :hint="$t('messages.scanner_hint')"
            @scan="onIngestQrScanned"
        />
    </div>
</template>

<script setup>
defineOptions({ name: "MessagesPage" });

const props = defineProps({
    destinationHash: {
        type: String,
        required: false,
        default: null,
    },
});

import AppModal from "../AppModal.vue";
import QrScannerDialog from "../QrScannerDialog.vue";
import MessagesSidebar from "./MessagesSidebar.vue";
import MessagesPanesContainer from "./MessagesPanesContainer.vue";
import MessagesIngestPaperModal from "./MessagesIngestPaperModal.vue";
import MessagesNearbyPeers from "./MessagesNearbyPeers.vue";
import MessagesMobileComposeActions from "./MessagesMobileComposeActions.vue";
import MessagesMobileComposeButton from "./MessagesMobileComposeButton.vue";
import MessagesMobileComposeHint from "./MessagesMobileComposeHint.vue";
import MessagesMobileComposeLabel from "./MessagesMobileComposeLabel.vue";

import { useMessagesPage } from "./useMessagesPage.js";

const {
    snapshotGlobalConfig,
    resolveRouter,
    resolveRoute,
    startConversationsPollInterval,
    syncUnreadCount,
    onIdentitySwitched,
    onAnnouncesTabActivated,
    onComposeNewMessage,
    getConfig,
    onConfigEvent,
    onAnnounceEvent,
    onLxmfDeliveryEvent,
    onLxmfMessageCreatedEvent,
    onLxmfMessageStateUpdatedEvent,
    onLxmfTelemetryEvent,
    onWebsocketMessage,
    onLxmIngestUriResultEvent,
    loadMoreConversations,
    buildConversationQueryParams,
    updatePeerFromAnnounce,
    syncOpenPaneIdentity,
    applyAnnouncedNameToOpenSurfaces,
    onUpdatePeerTracking,
    onPeerClick,
    onConversationHover,
    onConversationClick,
    dismissUnreadForVisiblePanes,
    dismissUnreadForOpenDestination,
    onCloseConversationViewer,
    registerPaneViewer,
    peerFromDestinationHash,
    syncRouteToFocusedPane,
    requestConversationsRefresh,
    onConversationSearchChanged,
    onConversationFilterChanged,
    onPeersSearchChanged,
    openIngestPaperMessageModal,
    openIngestScannerModal,
    onIngestQrScanned,
    pasteFromClipboard,
    ingestPaperMessage,
    onWindowResize,
    openMobileCompose,
    resetMobileComposeState,
    loadNearbyPeers,
    nearbyPeerHopsLabel,
    fillMobileComposeAddress,
    onMobileComposeQrScanned,
    openIngestFromMobileCompose,
    showMyQrFromMobileCompose,
    submitMobileCompose,
    initMessagesPageCreated,
    t,
    config,
    hasLoadedConversations,
    messagesListSidebarCollapsed,
    peers,
    conversations,
    conversationListSignature,
    announcesLoaded,
    folders,
    selectedFolderId,
    pageSize,
    hasMoreConversations,
    isLoadingMore,
    hasMoreAnnounces,
    isLoadingMoreAnnounces,
    isSearchingAnnounces,
    totalPeersCount,
    peersSearchTerm,
    lxmfDeliveryAnnounces,
    conversationSearchTerm,
    filterUnreadOnly,
    filterFailedOnly,
    filterHasAttachmentsOnly,
    isLoadingConversations,
    pinnedPeerHashes,
    isIngestModalOpen,
    ingestUri,
    isIngestScannerModalOpen,
    isMobileComposeModalOpen,
    isMobileComposeScannerOpen,
    isMobileComposeSubmitting,
    mobileComposeAddress,
    nearbyPeers,
    isLoadingNearbyPeers,
    windowWidth,
    foldersImportInputRef,
    mobileComposeAddressInputRef,
    popoutRouteType,
    isPopoutMode,
    messagesSidebarPosition,
    messagesSidebarOnRight,
    cameraSupported,
    isMobileComposeFullscreen,
    nearbyPeerIconStyle,
    isShowingIngestPaperMessageModal,
    panes,
    focusedPaneId,
    paneFlex,
    resizingPaneIds,
    dragOverPaneId,
    focusPane,
    onPaneDragOver,
    onPaneDragLeave,
    onAddZoneDragOver,
    onAddZoneDragLeave,
    onConversationDragEnd,
    isDragOverAddZone,
    isConversationDragging,
    isWideViewport,
    isWideEnoughForThreePanes,
    focusedPane,
    visiblePanes,
    multiPaneActive,
    multiPaneEnabled,
    maxPanes,
    canAddPane,
    selectedPeer,
    applyToPanePeers,
    addPane,
    paneFlexValue,
    startPaneResize,
    onPaneResizeMove,
    endPaneResize,
    resetPaneSizes,
    onPaneDrop,
    onAddZoneDrop,
    onPaneClose,
    onPanePeerUpdate,
    onConversationDragStart,
    openPeerInSplit,
    paneViewers,
    getConversations,
    getLxmfDeliveryAnnounces,
    getFolders,
    onCreateFolder,
    onRenameFolder,
    onDeleteFolder,
    onMoveToFolder,
    onBulkMarkAsRead,
    onMarkAllAsRead,
    onBulkDelete,
    onExportFolders,
    onImportFolders,
    onMessagesImported,
    onFoldersImportFileSelected,
    onFolderClick,
    onToggleConversationPin,
    onOutboundComposeEnqueued,
    onOutboundMessageCreated,
    onOutboundMessageStateUpdated,
    resolvePeerDisplayName,
    loadMoreAnnounces,
} = useMessagesPage(props);

defineExpose({
    config,
    conversations,
    folders,
    peers,
    selectedPeer,
    focusedPane,
    paneFlex,
    maxPanes,
    multiPaneEnabled,
    isWideViewport,
    isWideEnoughForThreePanes,
    paneViewers,
    isSearchingAnnounces,
    isLoadingConversations,
    isLoadingMoreAnnounces,
    announcesLoaded,
    isShowingIngestPaperMessageModal,
    isMobileComposeModalOpen,
    onConversationSearchChanged,
    onPeersSearchChanged,
    getConversations,
    getLxmfDeliveryAnnounces,
    onAnnouncesTabActivated,
    onComposeNewMessage,
    onIdentitySwitched,
    onWebsocketMessage,
    dismissUnreadForOpenDestination,
    dismissUnreadForVisiblePanes,
    updatePeerFromAnnounce,
    onAnnounceEvent,
    onLxmfMessageCreatedEvent,
    onLxmfDeliveryEvent,
    onBulkMarkAsRead,
    onMarkAllAsRead,
    totalPeersCount,
    syncUnreadCount,
    panes,
    focusedPaneId,
    visiblePanes,
    multiPaneActive,
    canAddPane,
    addPane,
    paneFlexValue,
    startPaneResize,
    onPaneResizeMove,
    endPaneResize,
    resetPaneSizes,
    onPaneClose,
    onPanePeerUpdate,
    onPaneDrop,
    onAddZoneDrop,
    onConversationDragStart,
    isConversationDragging,
    isDragOverAddZone,
    dragOverPaneId,
    applyToPanePeers,
    openPeerInSplit,
    get $router() {
        return resolveRouter();
    },
});
</script>
