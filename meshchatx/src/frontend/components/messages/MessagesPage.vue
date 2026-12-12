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

        <div
            ref="panesContainer"
            class="flex flex-1 overflow-hidden min-w-0 bg-sem-canvas"
            :class="destinationHash ? 'flex' : 'hidden sm:flex'"
        >
            <template v-for="(pane, paneIndex) in visiblePanes" :key="pane.id">
                <div
                    v-if="paneIndex > 0"
                    class="group/resizer relative w-1 shrink-0 cursor-col-resize bg-sem-border transition-colors hover:bg-sem-accent"
                    :class="{ 'bg-sem-accent': resizingPaneIds }"
                    role="separator"
                    aria-orientation="vertical"
                    @pointerdown="startPaneResize($event, visiblePanes[paneIndex - 1].id, pane.id)"
                    @dblclick="resetPaneSizes"
                >
                    <div class="absolute inset-y-0 -left-1.5 -right-1.5"></div>
                </div>
                <div
                    class="relative flex flex-col min-w-0 overflow-hidden transition-[box-shadow]"
                    :style="{ flexGrow: paneFlexValue(pane.id), flexShrink: 1, flexBasis: '0%' }"
                    :class="[
                        multiPaneActive && pane.id === focusedPaneId ? 'ring-2 ring-inset ring-sem-accent/60' : '',
                        dragOverPaneId === pane.id ? 'ring-2 ring-inset ring-sem-accent bg-sem-accent/5' : '',
                    ]"
                    @mousedown="focusPane(pane.id)"
                    @dragover.prevent="onPaneDragOver(pane.id)"
                    @dragleave="onPaneDragLeave(pane.id)"
                    @drop.prevent="onPaneDrop(pane.id, $event)"
                >
                    <ConversationViewer
                        :ref="(el) => registerPaneViewer(pane.id, el)"
                        :config="config"
                        :my-lxmf-address-hash="config?.lxmf_address_hash || ''"
                        :selected-peer="pane.peer"
                        :conversations="conversations"
                        @update:selected-peer="onPanePeerUpdate(pane.id, $event)"
                        @update-peer-tracking="onUpdatePeerTracking"
                        @close="onPaneClose(pane.id)"
                        @reload-conversations="requestConversationsRefresh"
                        @outbound-compose-enqueued="onOutboundComposeEnqueued"
                    />
                    <div
                        v-if="!pane.peer && dragOverPaneId === pane.id"
                        class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-sem-fg-secondary"
                    >
                        <MaterialDesignIcon icon-name="message-text-outline" class="size-8 opacity-70" />
                        <span class="text-sm">{{ $t("messages.select_conversation_for_pane") }}</span>
                    </div>
                </div>
            </template>

            <div
                v-if="canAddPane && isConversationDragging"
                class="hidden shrink-0 items-center border-l border-sem-border bg-sem-surface-muted sm:flex transition-colors"
                :class="{ 'bg-sem-accent/10 ring-2 ring-inset ring-sem-accent': isDragOverAddZone }"
                @dragover.prevent="onAddZoneDragOver"
                @dragleave="onAddZoneDragLeave"
                @drop.prevent="onAddZoneDrop($event)"
            >
                <button
                    type="button"
                    class="m-1 rounded-lg p-1.5 text-sem-fg-muted transition-colors hover:bg-sem-surface-raised hover:text-sem-fg focus-visible:ring-2 focus-visible:ring-sem-accent focus-visible:outline-none"
                    :title="$t('messages.open_in_split')"
                    @click="addPane"
                >
                    <MaterialDesignIcon icon-name="dock-right" class="size-5" />
                </button>
            </div>
        </div>

        <button
            v-if="!isPopoutMode && !destinationHash"
            type="button"
            class="sm:hidden fixed z-40 flex h-14 w-14 items-center justify-center rounded-full bg-sem-fg text-sem-canvas shadow-lg ring-1 ring-white/10 transition active:scale-95 right-[max(1rem,env(safe-area-inset-right,0px))] bottom-[max(1.25rem,env(safe-area-inset-bottom,0px))]"
            :title="$t('app.compose')"
            @click="openMobileCompose"
        >
            <MaterialDesignIcon icon-name="plus" class="size-7" />
        </button>

        <AppModal
            v-model="isMobileComposeModalOpen"
            :title="$t('messages.mobile_compose_title')"
            :fullscreen="isMobileComposeFullscreen"
            :max-width="448"
            show-close
            panel-class="max-sm:rounded-none!"
        >
            <div class="p-5 space-y-4">
                <p class="text-sm text-sem-fg-muted">
                    {{ $t("messages.select_peer_or_enter_address") }}
                </p>
                <div>
                    <label
                        class="block text-xs font-medium text-sem-fg-muted uppercase tracking-wider mb-1"
                        for="mobile-compose-destination"
                    >
                        {{ $t("app.lxmf_address_hash") }}
                    </label>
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

                <div>
                    <h4 class="text-xs font-medium text-sem-fg-muted uppercase tracking-wider mb-2">
                        {{ $t("messages.nearby_peers") }}
                    </h4>
                    <div v-if="isLoadingNearbyPeers" class="text-sm text-sem-fg-muted py-2">
                        {{ $t("messages.nearby_peers_loading") }}
                    </div>
                    <div v-else-if="nearbyPeers.length === 0" class="text-sm text-sem-fg-muted py-2">
                        {{ $t("messages.nearby_peers_empty") }}
                    </div>
                    <ul v-else class="max-h-60 overflow-y-auto -mx-2">
                        <li v-for="peer in nearbyPeers" :key="peer.destination_hash">
                            <button
                                type="button"
                                class="w-full flex items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-sem-surface-muted transition-colors focus-ring-sem"
                                @click="fillMobileComposeAddress(peer.destination_hash)"
                            >
                                <LxmfUserIcon
                                    :custom-image="peer.contact_image"
                                    :icon-name="peer.lxmf_user_icon?.icon_name"
                                    :icon-foreground-colour="peer.lxmf_user_icon?.foreground_colour"
                                    :icon-background-colour="peer.lxmf_user_icon?.background_colour"
                                    :icon-style="nearbyPeerIconStyle"
                                />
                                <span class="min-w-0 flex-1">
                                    <span class="block truncate text-sm font-medium text-sem-fg">
                                        {{ peer.custom_display_name ?? peer.display_name }}
                                    </span>
                                    <span class="block text-xs text-sem-fg-muted">
                                        {{ nearbyPeerHopsLabel(peer) }}
                                    </span>
                                </span>
                            </button>
                        </li>
                    </ul>
                </div>

                <div class="flex flex-col gap-2">
                    <button
                        type="button"
                        class="primary-chip w-full! rounded-xl! py-2.5! text-sm! focus-ring-sem disabled:opacity-50 disabled:pointer-events-none"
                        :disabled="!mobileComposeAddress.trim() || isMobileComposeSubmitting"
                        @click="submitMobileCompose"
                    >
                        {{ $t("app.compose") }}
                    </button>
                    <button
                        v-if="cameraSupported"
                        type="button"
                        class="secondary-chip w-full! rounded-xl! py-2.5! text-sm! focus-ring-sem"
                        @click="isMobileComposeScannerOpen = true"
                    >
                        <MaterialDesignIcon icon-name="qrcode-scan" class="size-5 shrink-0" />
                        {{ $t("messages.scan_lxmf") }}
                    </button>
                    <button
                        type="button"
                        class="secondary-chip w-full! rounded-xl! py-2.5! text-sm! focus-ring-sem"
                        data-testid="mobile-compose-show-qr"
                        @click="showMyQrFromMobileCompose"
                    >
                        <MaterialDesignIcon icon-name="qrcode" class="size-5 shrink-0" />
                        {{ $t("messages.show_my_qr") }}
                    </button>
                    <button
                        type="button"
                        class="secondary-chip w-full! rounded-xl! py-2.5! text-sm! focus-ring-sem"
                        @click="openIngestFromMobileCompose"
                    >
                        <MaterialDesignIcon icon-name="qrcode" class="size-5 shrink-0" />
                        {{ $t("messages.ingest_paper_message") }}
                    </button>
                </div>
            </div>
        </AppModal>

        <QrScannerDialog
            v-model="isMobileComposeScannerOpen"
            :title="$t('messages.scan_qr')"
            :hint="$t('messages.scanner_hint')"
            @scan="onMobileComposeQrScanned"
        />

        <!-- Ingest Paper Message Modal -->
        <div
            v-if="isIngestModalOpen"
            class="fixed inset-0 z-100 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
            @click.self="isIngestModalOpen = false"
        >
            <div class="w-full max-w-md bg-sem-surface rounded-2xl shadow-2xl overflow-hidden">
                <div class="px-6 py-4 border-b border-sem-border flex items-center justify-between">
                    <h3 class="text-lg font-bold text-sem-fg">{{ $t("messages.ingest_paper_message_title") }}</h3>
                    <button
                        type="button"
                        class="text-sem-fg-muted hover:text-sem-fg transition-colors"
                        @click="isIngestModalOpen = false"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-6" />
                    </button>
                </div>
                <div class="p-6">
                    <p class="text-sm text-sem-fg-muted mb-4">
                        {{ $t("messages.ingest_paper_message_desc") }}
                    </p>
                    <div class="space-y-4">
                        <div>
                            <label class="block text-xs font-medium text-sem-fg-muted uppercase tracking-wider mb-1">
                                {{ $t("messages.lxmf_uri_label") }}
                            </label>
                            <div class="flex gap-2">
                                <input
                                    v-model="ingestUri"
                                    type="text"
                                    placeholder="lxmf://... or lxma://..."
                                    class="input-field flex-1 min-w-0"
                                    @keydown.enter="ingestPaperMessage"
                                />
                                <button
                                    type="button"
                                    class="px-3 py-2 bg-sem-surface-muted text-sem-fg-muted rounded-lg hover:bg-sem-surface-muted focus-ring-sem transition-colors"
                                    :title="$t('messages.paste_from_clipboard')"
                                    @click="pasteFromClipboard"
                                >
                                    <MaterialDesignIcon icon-name="clipboard-text-outline" class="size-5" />
                                </button>
                                <button
                                    v-if="cameraSupported"
                                    type="button"
                                    class="px-3 py-2 bg-sem-surface-muted text-sem-fg-muted rounded-lg hover:bg-sem-surface-muted focus-ring-sem transition-colors"
                                    :title="$t('messages.scan_qr')"
                                    @click="openIngestScannerModal"
                                >
                                    <MaterialDesignIcon icon-name="qrcode-scan" class="size-5" />
                                </button>
                            </div>
                        </div>
                        <button
                            type="button"
                            class="primary-chip w-full! rounded-xl! py-2.5! text-sm! focus-ring-sem"
                            :disabled="!ingestUri"
                            @click="ingestPaperMessage"
                        >
                            {{ $t("messages.read_lxm") }}
                        </button>
                        <p v-if="!cameraSupported" class="text-xs text-sem-fg-muted">
                            {{ $t("messages.camera_not_supported") }}
                        </p>
                    </div>
                </div>
            </div>
        </div>

        <QrScannerDialog
            v-model="isIngestScannerModalOpen"
            :title="$t('messages.scan_qr')"
            :hint="$t('messages.scanner_hint')"
            @scan="onIngestQrScanned"
        />
    </div>
</template>

<script>
import { getCurrentInstance } from "vue";
import { useNetworkStore } from "../../js/stores/networkStore";
import { useConfigStore } from "../../js/stores/configStore";
import { useUnreadStore } from "../../js/stores/unreadStore";
import WebSocketConnection from "../../js/WebSocketConnection";
import Utils from "../../js/Utils";
import MessagesSidebar from "./MessagesSidebar.vue";
import ConversationViewer from "./ConversationViewer.vue";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";

function snapshotGlobalConfig() {
    return useConfigStore().config && typeof useConfigStore().config === "object" ? { ...useConfigStore().config } : {};
}
import DialogUtils from "../../js/DialogUtils";
import DownloadUtils from "../../js/DownloadUtils";
import GlobalEmitter from "../../js/GlobalEmitter";
import ToastUtils from "../../js/ToastUtils";
import NotificationUtils from "../../js/NotificationUtils";
import { setOpenDestinationHashes } from "../../js/activeConversationStore.js";
import { isCameraSupported } from "../../js/qrScannerUtils";
import { lxmfConversationListPreview } from "../../js/lxmfConversationPreview";
import {
    conversationListSignature,
    countUnreadConversations,
    syncConversationListInPlace,
} from "../../js/lxmfConversationListSync";
import { loadFeatureSidebarCollapsed, saveFeatureSidebarCollapsed } from "../../js/browserLayoutStore";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import { isRetryableHttpError } from "../../js/httpRetry.js";
import { runWhenIdentityHttpReady } from "../../js/identityHttpReady.js";
import { dropConversationPrefetch, prefetchConversationFirstPage } from "../../js/conversationPrefetch.js";
import { apiPath, EMITTER_EVENTS, WS_EVENTS } from "../../js/constants";
import * as announcesApi from "../../js/api/announces.js";
import * as lxmfApi from "../../js/api/lxmf.js";
import { CONVERSATION_MESSAGES_PAGE_SIZE } from "./conversationDisplayGroups.js";
import { useMessagePanes } from "../../js/messages/useMessagePanes.js";
import AppModal from "../AppModal.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";
import QrScannerDialog from "../QrScannerDialog.vue";

export default {
    name: "MessagesPage",
    components: {
        AppModal,
        ConversationViewer,
        LxmfUserIcon,
        MessagesSidebar,
        MaterialDesignIcon,
        QrScannerDialog,
    },
    props: {
        destinationHash: {
            type: String,
            required: false,
            default: null,
        },
    },
    setup() {
        const inst = getCurrentInstance();
        return {
            ...useMessagePanes({
                isPopoutMode: () => Boolean(inst?.proxy.isPopoutMode),
                getConfig: () => inst?.proxy.config,
                peerFromDestinationHash: (destinationHash) => inst?.proxy.peerFromDestinationHash(destinationHash),
                onPeerClick: (peer) => inst?.proxy.onPeerClick(peer),
                getPaneViewers: () => inst?.proxy.paneViewers,
                onCloseConversationViewer: () => inst?.proxy.onCloseConversationViewer(),
                syncRouteToFocusedPane: () => inst?.proxy.syncRouteToFocusedPane(),
            }),
        };
    },
    data() {
        return {
            reloadInterval: null,
            conversationRefreshTimeout: null,
            peersRefreshTimeout: null,
            conversationsAbortController: null,
            announcesAbortController: null,

            config: snapshotGlobalConfig(),
            hasLoadedConversations: false,
            messagesListSidebarCollapsed: loadFeatureSidebarCollapsed("messages") ?? false,
            peers: {},

            conversations: [],
            conversationListSignature: "",
            announcesLoaded: false,
            folders: [],
            selectedFolderId: null,
            pageSize: 50,
            hasMoreConversations: true,
            isLoadingMore: false,

            hasMoreAnnounces: true,
            isLoadingMoreAnnounces: false,
            isSearchingAnnounces: false,
            totalPeersCount: 0,
            peersSearchTerm: "",
            lxmfDeliveryAnnounces: [],

            conversationSearchTerm: "",
            filterUnreadOnly: false,
            filterFailedOnly: false,
            filterHasAttachmentsOnly: false,
            isLoadingConversations: false,

            pinnedPeerHashes: [],

            isIngestModalOpen: false,
            ingestUri: "",
            isIngestScannerModalOpen: false,
            isMobileComposeModalOpen: false,
            isMobileComposeScannerOpen: false,
            isMobileComposeSubmitting: false,
            mobileComposeAddress: "",
            nearbyPeers: [],
            isLoadingNearbyPeers: false,
            nearbyPeersAbortController: null,
            windowWidth: typeof window !== "undefined" ? window.innerWidth : 1024,
        };
    },
    computed: {
        popoutRouteType() {
            if (this.$route?.meta?.popoutType) {
                return this.$route.meta.popoutType;
            }
            return this.$route?.query?.popout ?? this.getHashPopoutValue();
        },
        isPopoutMode() {
            return this.popoutRouteType === "conversation";
        },
        messagesSidebarPosition() {
            const p = this.config?.messages_sidebar_position;
            return p === "right" ? "right" : "left";
        },
        messagesSidebarOnRight() {
            return this.messagesSidebarPosition === "right";
        },
        cameraSupported() {
            return isCameraSupported();
        },
        isMobileComposeFullscreen() {
            return this.windowWidth < 640;
        },
        nearbyPeerIconStyle() {
            const size = this.config?.message_icon_size || 28;
            return { width: `${size}px`, height: `${size}px` };
        },
    },
    watch: {
        messagesListSidebarCollapsed(collapsed) {
            saveFeatureSidebarCollapsed("messages", collapsed);
        },
        isMobileComposeModalOpen(open) {
            if (open) {
                this.loadNearbyPeers();
            } else {
                this.resetMobileComposeState();
            }
        },
        conversations() {
            this.syncUnreadCount();
        },
        destinationHash(newHash) {
            if (!newHash) {
                return;
            }
            this.isMobileComposeModalOpen = false;
            // Avoid a redundant reload when the route change originates from selecting a
            // conversation/peer in this page. The focused pane already shows that peer, so
            // re-running onComposeNewMessage would set selectedPeer to a different object
            // reference for the same hash and re-trigger a full message reload (visible flash).
            const currentHash = this.selectedPeer?.destination_hash;
            const normalizedNew = Utils.normalizeMeshchatHashHex(newHash);
            if (currentHash && Utils.normalizeMeshchatHashHex(currentHash) === normalizedNew) {
                // Still dismiss unread / nav badge when the chat is already open.
                this.dismissUnreadForOpenDestination(normalizedNew);
                return;
            }
            this.onComposeNewMessage(newHash);
        },
    },
    created() {
        this.paneViewers = {};
        this.restorePanes(this.destinationHash);
        this.syncOpenDestinationHashes();
    },
    beforeUnmount() {
        clearInterval(this.reloadInterval);
        if (typeof this._liveTransportReadyWatch === "function") {
            this._liveTransportReadyWatch();
            this._liveTransportReadyWatch = null;
        }
        clearTimeout(this.conversationRefreshTimeout);
        clearTimeout(this.peersRefreshTimeout);
        if (typeof this._stopIdentityReadyLoads === "function") {
            this._stopIdentityReadyLoads();
            this._stopIdentityReadyLoads = null;
        }
        if (this._onConversationsVisibility && typeof document !== "undefined") {
            document.removeEventListener("visibilitychange", this._onConversationsVisibility);
        }
        this.conversationsAbortController?.abort();
        this.announcesAbortController?.abort();
        this.nearbyPeersAbortController?.abort();
        this.isIngestScannerModalOpen = false;
        if (typeof window !== "undefined") {
            window.removeEventListener("resize", this.onWindowResize);
        }
        this.teardownPaneViewportWatchers();
        this.teardownPaneResize();
        this.teardownConversationDragWatch();
        setOpenDestinationHashes([]);

        // stop listening for websocket events
        offWsEvent(WS_EVENTS.CONFIG, this.onConfigEvent);
        offWsEvent(WS_EVENTS.ANNOUNCE, this.onAnnounceEvent);
        offWsEvent(WS_EVENTS.LXMF_DELIVERY, this.onLxmfDeliveryEvent);
        offWsEvent(WS_EVENTS.LXMF_MESSAGE_CREATED, this.onLxmfMessageCreatedEvent);
        offWsEvent(WS_EVENTS.LXMF_MESSAGE_STATE_UPDATED, this.onLxmfMessageStateUpdatedEvent);
        offWsEvent(WS_EVENTS.LXMF_TELEMETRY, this.onLxmfTelemetryEvent);
        offWsEvent(WS_EVENTS.LXM_INGEST_URI_RESULT, this.onLxmIngestUriResultEvent);
        GlobalEmitter.off(EMITTER_EVENTS.COMPOSE_NEW_MESSAGE, this.onComposeNewMessage);
        GlobalEmitter.off(EMITTER_EVENTS.REFRESH_CONVERSATIONS, this.requestConversationsRefresh);
        GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, this.requestConversationsRefresh);
        GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, this.refreshAnnouncesSilently);
        GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, this.onIdentitySwitched);
    },
    mounted() {
        this.setupPaneViewportWatchers();
        if (typeof window !== "undefined") {
            window.addEventListener("resize", this.onWindowResize, { passive: true });
        }

        // listen for websocket events
        onWsEvent(WS_EVENTS.CONFIG, this.onConfigEvent);
        onWsEvent(WS_EVENTS.ANNOUNCE, this.onAnnounceEvent);
        onWsEvent(WS_EVENTS.LXMF_DELIVERY, this.onLxmfDeliveryEvent);
        onWsEvent(WS_EVENTS.LXMF_MESSAGE_CREATED, this.onLxmfMessageCreatedEvent);
        onWsEvent(WS_EVENTS.LXMF_MESSAGE_STATE_UPDATED, this.onLxmfMessageStateUpdatedEvent);
        onWsEvent(WS_EVENTS.LXMF_TELEMETRY, this.onLxmfTelemetryEvent);
        onWsEvent(WS_EVENTS.LXM_INGEST_URI_RESULT, this.onLxmIngestUriResultEvent);
        GlobalEmitter.on(EMITTER_EVENTS.COMPOSE_NEW_MESSAGE, this.onComposeNewMessage);
        GlobalEmitter.on(EMITTER_EVENTS.REFRESH_CONVERSATIONS, this.requestConversationsRefresh);
        GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, this.requestConversationsRefresh);
        GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, this.refreshAnnouncesSilently);
        GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, this.onIdentitySwitched);

        this._stopIdentityReadyLoads = runWhenIdentityHttpReady(() => {
            this.getConfig();
            this.getConversations();
            this.loadConversationPins();
            this.getFolders();
        });

        // Poll while visible. WS refresh-conversations covers most live updates.
        this.startConversationsPollInterval();
        this._liveTransportReadyWatch = this.$watch(
            () => useNetworkStore().liveTransportReady,
            () => {
                this.startConversationsPollInterval();
            }
        );

        this._onConversationsVisibility = () => {
            if (typeof document !== "undefined" && document.visibilityState === "visible") {
                this.requestConversationsRefresh();
                this.refreshAnnouncesSilently();
            }
        };
        if (typeof document !== "undefined") {
            document.addEventListener("visibilitychange", this._onConversationsVisibility);
        }

        // compose message if a destination hash was provided on page load
        if (this.destinationHash) {
            this.onComposeNewMessage(this.destinationHash);
        } else if (this.selectedPeer?.destination_hash) {
            // Nav to /messages with no hash still restores the last open pane from storage.
            // Force-dismiss unread so returning from another page clears badges/notifications.
            this.dismissUnreadForVisiblePanes({ force: true });
            this.syncRouteToFocusedPane();
        }
    },
    methods: {
        startConversationsPollInterval() {
            if (this.reloadInterval) {
                clearInterval(this.reloadInterval);
                this.reloadInterval = null;
            }
            const pollMs = useNetworkStore().liveTransportReady ? 60000 : 15000;
            this.reloadInterval = setInterval(() => {
                if (typeof document !== "undefined" && document.visibilityState === "hidden") {
                    return;
                }
                if (
                    useNetworkStore().networkStarting &&
                    !useNetworkStore().networkReady &&
                    !useNetworkStore().networkDegraded
                ) {
                    return;
                }
                this.getConversations();
                this.getFolders();
                this.refreshAnnouncesSilently();
            }, pollMs);
        },
        syncUnreadCount() {
            // Nav badge must track the server total from /api/v1/notifications.
            // Overwriting it with this page's loaded rows undercounts when there are
            // more conversations, an unread filter, a folder, or an active search.
            const listIsPartial =
                this.hasMoreConversations ||
                this.filterUnreadOnly ||
                this.selectedFolderId != null ||
                Boolean(this.conversationSearchTerm && this.conversationSearchTerm.trim());
            if (listIsPartial) {
                GlobalEmitter.emit(EMITTER_EVENTS.NOTIFICATIONS_CHANGED);
                return;
            }
            useUnreadStore().unreadConversationsCount = countUnreadConversations(this.conversations);
        },
        onIdentitySwitched() {
            this.conversationsAbortController?.abort();
            // Nearby peers and any scanned address belong to the previous
            // identity's announce view; close the composer outright.
            this.isMobileComposeModalOpen = false;
            this.isMobileComposeScannerOpen = false;
            this.resetMobileComposeState();
            this.conversations = [];
            this.conversationListSignature = "";
            this.hasMoreConversations = true;
            this.hasLoadedConversations = false;
            this.lxmfDeliveryAnnounces = [];
            this.announcesLoaded = false;
            this.folders = [];
            this.selectedFolderId = null;
            this._skipSelectedFolderRestore = true;
            for (const pane of this.panes || []) {
                if (pane && typeof pane === "object") {
                    pane.peer = null;
                }
            }
            this.persistPanes();
            this.getConfig();
            this.getConversations();
            this.getFolders();
            this.loadConversationPins();
        },
        onAnnouncesTabActivated() {
            if (this.announcesLoaded) {
                return;
            }
            this.announcesLoaded = true;
            this.getLxmfDeliveryAnnounces();
        },
        async onComposeNewMessage(destinationHash) {
            if (destinationHash == null) {
                if (this.selectedPeer) {
                    // A popout window is bound to one conversation - leave it alone.
                    if (this.isPopoutMode) {
                        return;
                    }
                    // Header Compose used to silently no-op while a chat was open.
                    // Surface an empty pane on wide multi-pane layouts, otherwise
                    // close the open conversation so the compose form shows.
                    if (this.canAddPane) {
                        this.addPane();
                        this.syncRouteToFocusedPane();
                    } else {
                        this.onCloseConversationViewer();
                    }
                }
                this.$nextTick(() => {
                    const composeInput = document.getElementById("compose-input");
                    if (composeInput) {
                        composeInput.focus();
                    }
                });
                return;
            }

            destinationHash = Utils.normalizeMeshchatHashHex(destinationHash);

            await this.getLxmfDeliveryAnnounce(destinationHash);

            const existingPeer = this.peers[destinationHash];
            if (existingPeer) {
                this.onPeerClick(existingPeer);
                this.dismissUnreadForOpenDestination(destinationHash);
                return;
            }

            if (destinationHash.length !== 32) {
                DialogUtils.alert(this.$t("common.invalid_address"));
                return;
            }

            const existingConversation = this.conversations.find(
                (c) => Utils.normalizeMeshchatHashHex(c.destination_hash) === destinationHash
            );
            this.onPeerClick({
                display_name: existingConversation?.display_name ?? "Anonymous Peer",
                custom_display_name: existingConversation?.custom_display_name ?? null,
                destination_hash: destinationHash,
                is_unread: existingConversation?.is_unread === true,
            });
            this.dismissUnreadForOpenDestination(destinationHash);
        },
        async getConfig() {
            try {
                const response = await window.api.get(apiPath("/config"));
                const next = response.data?.config;
                if (next && typeof next === "object") {
                    useConfigStore().mergeConfig(next);
                    this.config = next;
                }
            } catch (e) {
                console.log(e);
                this.config = snapshotGlobalConfig();
            }
        },
        onConfigEvent(json) {
            const next = json?.config;
            if (next && typeof next === "object") {
                useConfigStore().mergeConfig(next);
                this.config = next;
            }
        },
        onAnnounceEvent(json) {
            const aspect = json?.announce?.aspect;
            if (aspect === "lxmf.delivery") {
                this.updatePeerFromAnnounce(json.announce);
            }
        },
        dropCachedConversationFirstPage(msg) {
            // A stashed first page painted on re-open would be older than the
            // sidebar, which already reflects this event. Both directions are
            // dropped because is_incoming is not reliable on event payloads.
            if (!msg || typeof msg !== "object") {
                return;
            }
            dropConversationPrefetch(msg.source_hash);
            dropConversationPrefetch(msg.destination_hash);
        },
        onLxmfDeliveryEvent(json) {
            this.dropCachedConversationFirstPage(json?.lxmf_message);
            this.requestConversationsRefresh();
        },
        onLxmfMessageCreatedEvent(json) {
            this.dropCachedConversationFirstPage(json?.lxmf_message);
            this.onOutboundMessageCreated(json.lxmf_message);
        },
        onLxmfMessageStateUpdatedEvent(json) {
            this.dropCachedConversationFirstPage(json?.lxmf_message);
            this.onOutboundMessageStateUpdated(json.lxmf_message);
        },
        onLxmfTelemetryEvent(json) {
            // update tracking status if peer matches
            const destHash = json.destination_hash;
            if (this.peers[destHash]) {
                this.peers[destHash].is_tracking = json.is_tracking;
            }
            this.applyToPanePeers(destHash, { is_tracking: json.is_tracking });
        },
        async onWebsocketMessage(message) {
            let json;
            try {
                if (
                    message &&
                    typeof message === "object" &&
                    typeof message.type === "string" &&
                    message.data === undefined
                ) {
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
                case "config":
                    return this.onConfigEvent(json);
                case "announce":
                    return this.onAnnounceEvent(json);
                case "lxmf.delivery":
                    return this.onLxmfDeliveryEvent(json);
                case "lxmf_message_created":
                    return this.onLxmfMessageCreatedEvent(json);
                case "lxmf_message_state_updated":
                    return this.onLxmfMessageStateUpdatedEvent(json);
                case "lxmf.telemetry":
                    return this.onLxmfTelemetryEvent(json);
                case "lxm.ingest_uri.result":
                    return this.onLxmIngestUriResultEvent(json);
                default:
                    break;
            }
        },
        async onLxmIngestUriResultEvent(json) {
            if (json.ingest_type === "map_view" && json.map_query) {
                const mq = json.map_query;
                const query = {
                    lat: String(mq.lat),
                    lon: String(mq.lon),
                    zoom: String(mq.zoom),
                };
                if (mq.layers) {
                    query.layers = mq.layers;
                }
                if (mq.label) {
                    query.label = mq.label;
                }
                await this.$router.push({ name: "map", query });
                return;
            }
            if (json.status === "success") {
                this.ingestUri = "";
                if (json.ingest_type === "lxma_contact" && json.destination_hash) {
                    await this.onComposeNewMessage(json.destination_hash);
                } else {
                    await this.getConversations();
                }
            }
        },
        async getLxmfDeliveryAnnounces(append = false) {
            if (!append) {
                this.announcesLoaded = true;
            }
            // capture the controller that belongs to *this* call so a later,
            // superseding call can't have its own finally block clear the
            // loading state for an in-flight search out from under it.
            let myController = this.announcesAbortController;
            try {
                if (!append) {
                    if (this.announcesAbortController) {
                        this.announcesAbortController.abort();
                    }
                    this.announcesAbortController = new AbortController();
                    myController = this.announcesAbortController;
                    this.isSearchingAnnounces = true;
                } else if (!this.announcesAbortController) {
                    this.announcesAbortController = new AbortController();
                    myController = this.announcesAbortController;
                }
                if (!append) {
                    // Wipe before the await, not after: announces pushed over
                    // the websocket while the request is in flight must not be
                    // discarded when the response lands.
                    this.peers = {};
                }
                const offset = append ? Object.keys(this.peers).length : 0;
                const response = await announcesApi.listAnnounces({
                    params: {
                        aspect: "lxmf.delivery",
                        limit: this.pageSize,
                        offset: offset,
                        search: this.peersSearchTerm,
                    },
                    signal: myController.signal,
                });

                const newAnnounces = response.data.announces;

                this.totalPeersCount = response.data.total_count || 0;

                for (const ann of newAnnounces) {
                    this.updatePeerFromAnnounce(ann);
                }

                this.hasMoreAnnounces = newAnnounces.length === this.pageSize;
            } catch (e) {
                if (window.api.isCancel?.(e)) return;
                console.log(e);
                if (!append) {
                    // Allow the next tab activation to retry; otherwise a
                    // fetch that fails during backend cold start (Android)
                    // leaves the announces tab empty until a manual search.
                    this.announcesLoaded = false;
                }
            } finally {
                if (this.announcesAbortController === myController) {
                    this.isLoadingMoreAnnounces = false;
                    if (!append) {
                        this.isSearchingAnnounces = false;
                    }
                }
            }
        },
        // Reconcile the announces tab after missed websocket events (Android
        // WebView suspension drops them). Silent: no peers wipe, no spinner,
        // and it never aborts or interferes with an in-flight search or
        // load-more page fetch.
        async refreshAnnouncesSilently() {
            if (!this.announcesLoaded) {
                return;
            }
            if (this.isSearchingAnnounces || this.isLoadingMoreAnnounces || this._announcesSilentRefreshInFlight) {
                return;
            }
            this._announcesSilentRefreshInFlight = true;
            try {
                const response = await announcesApi.listAnnounces({
                    params: {
                        aspect: "lxmf.delivery",
                        limit: this.pageSize,
                        offset: 0,
                        search: this.peersSearchTerm,
                    },
                });
                this.totalPeersCount = response.data.total_count || 0;
                for (const ann of response.data.announces || []) {
                    this.updatePeerFromAnnounce(ann);
                }
            } catch (e) {
                console.log(e);
            } finally {
                this._announcesSilentRefreshInFlight = false;
            }
        },
        async loadMoreAnnounces() {
            if (this.isLoadingMoreAnnounces || !this.hasMoreAnnounces) return;
            this.isLoadingMoreAnnounces = true;
            await this.getLxmfDeliveryAnnounces(true);
        },
        async getLxmfDeliveryAnnounce(destinationHash) {
            try {
                // fetch announce for destination hash
                const response = await announcesApi.listAnnounces({
                    params: {
                        destination_hash: destinationHash,
                        limit: 1,
                    },
                });

                // update ui
                const lxmfDeliveryAnnounces = response.data.announces;
                for (const lxmfDeliveryAnnounce of lxmfDeliveryAnnounces) {
                    this.updatePeerFromAnnounce(lxmfDeliveryAnnounce);
                }
            } catch (e) {
                // do nothing if failed to load announce
                console.log(e);
            }
        },
        async getConversations(append = false) {
            let myController = this.conversationsAbortController;
            try {
                if (!append) {
                    if (this.conversationsAbortController) {
                        this.conversationsAbortController.abort();
                    }
                    this.conversationsAbortController = new AbortController();
                    myController = this.conversationsAbortController;
                } else if (!this.conversationsAbortController) {
                    this.conversationsAbortController = new AbortController();
                    myController = this.conversationsAbortController;
                }
                // Empty list means there is nothing to render while a new
                // query lands. Keep the loading state up so the empty-state
                // for a different filter does not flash in between fetches.
                const shouldShowInitialLoading = !append && this.conversations.length === 0;
                if (shouldShowInitialLoading) {
                    this.isLoadingConversations = true;
                }

                const offset = append ? this.conversations.length : 0;
                const response = await lxmfApi.listConversations({
                    params: {
                        ...this.buildConversationQueryParams(),
                        limit: this.pageSize,
                        offset: offset,
                    },
                    signal: myController.signal,
                });
                if (!response) {
                    return;
                }

                const newConversations = response.data.conversations;
                if (!append) {
                    const nextSignature = conversationListSignature(newConversations);
                    if (nextSignature === this.conversationListSignature) {
                        this.hasLoadedConversations = true;
                        this.hasMoreConversations = newConversations.length === this.pageSize;
                        // Open panes can still be unread if mark-as-read raced an earlier fetch.
                        this.dismissUnreadForVisiblePanes();
                        this.syncOpenPaneIdentity();
                        return;
                    }
                }

                if (append) {
                    this.conversations = [...this.conversations, ...newConversations];
                    this.conversationListSignature = conversationListSignature(this.conversations);
                } else {
                    const nextSignature = conversationListSignature(newConversations);
                    if (nextSignature !== this.conversationListSignature) {
                        this.conversationListSignature = nextSignature;
                        if (this.conversations.length === 0) {
                            this.conversations = newConversations.slice();
                        } else {
                            const structureChanged = syncConversationListInPlace(this.conversations, newConversations);
                            if (!structureChanged) {
                                this.conversations = this.conversations.slice();
                            }
                        }
                    }
                }

                for (const conversation of newConversations) {
                    if (!conversation?.destination_hash) continue;
                    const existingPeer = this.peers[conversation.destination_hash] || {};
                    let displayName = conversation.display_name ?? existingPeer.display_name;
                    if (
                        displayName === "Anonymous Peer" &&
                        existingPeer.display_name &&
                        existingPeer.display_name !== "Anonymous Peer"
                    ) {
                        displayName = existingPeer.display_name;
                    }
                    this.peers[conversation.destination_hash] = {
                        ...existingPeer,
                        destination_hash: conversation.destination_hash,
                        display_name: displayName,
                        custom_display_name: conversation.custom_display_name ?? existingPeer.custom_display_name,
                        contact_image: conversation.contact_image ?? existingPeer.contact_image,
                        lxmf_user_icon: conversation.lxmf_user_icon ?? existingPeer.lxmf_user_icon,
                        updated_at: conversation.updated_at ?? existingPeer.updated_at,
                        is_tracking: conversation.is_tracking ?? existingPeer.is_tracking,
                    };
                    const live =
                        this.conversations.find((row) => row?.destination_hash === conversation.destination_hash) ||
                        conversation;
                    if (
                        displayName &&
                        displayName !== "Anonymous Peer" &&
                        (!live.display_name || live.display_name === "Anonymous Peer") &&
                        !live.custom_display_name
                    ) {
                        live.display_name = displayName;
                    }
                }
                this.syncOpenPaneIdentity();

                this.hasLoadedConversations = true;
                this.hasMoreConversations = newConversations.length === this.pageSize;
                if (!append) {
                    this.dismissUnreadForVisiblePanes();
                }
            } catch (e) {
                if (window.api?.isCancel?.(e)) return;
                console.log(e);
            } finally {
                if (this.conversationsAbortController === myController) {
                    this.isLoadingConversations = false;
                    this.isLoadingMore = false;
                }
            }
        },
        async loadConversationPins() {
            try {
                const response = await window.api.get(apiPath("/lxmf/conversation-pins"));
                this.pinnedPeerHashes = response.data.peer_hashes || [];
            } catch (e) {
                console.log(e);
            }
        },
        async onToggleConversationPin(destinationHash) {
            try {
                const response = await window.api.post(apiPath("/lxmf/conversation-pins/toggle"), {
                    destination_hash: destinationHash,
                });
                this.pinnedPeerHashes = response.data.peer_hashes || [];
            } catch (e) {
                ToastUtils.error(this.$t("messages.failed_toggle_pin"));
                console.log(e);
            }
        },
        peerHashFromMessage(msg) {
            return msg.is_incoming ? msg.source_hash : msg.destination_hash;
        },
        peerDisplayNameForConversationSidebar(peerHash) {
            const conv = this.conversations.find((c) => c.destination_hash === peerHash);
            if (conv) {
                return conv.custom_display_name ?? conv.display_name ?? "Anonymous Peer";
            }
            const peer = this.peers[peerHash];
            return peer?.custom_display_name ?? peer?.display_name ?? "Anonymous Peer";
        },
        onOutboundComposeEnqueued(payload) {
            if (!payload || !payload.peerHash) {
                return;
            }
            const peerHash = payload.peerHash;
            const nowSec = Math.floor(Date.now() / 1000);
            const stub = {
                content: payload.previewText || "",
                title: payload.title || "",
                fields: payload.fields || {},
                hash: payload.pendingHash || "",
                timestamp: nowSec,
                is_incoming: false,
            };
            const peerDisplay = this.peerDisplayNameForConversationSidebar(peerHash);
            const preview = lxmfConversationListPreview(stub, {
                myLxmfAddressHash: this.config?.lxmf_address_hash || "",
                peerDisplayName: peerDisplay,
                t: this.$t.bind(this),
            });
            const idx = this.conversations.findIndex((c) => c.destination_hash === peerHash);
            if (idx !== -1) {
                const conv = this.conversations[idx];
                conv.latest_message_preview = preview;
                conv.latest_message_title = stub.title;
                conv.latest_message_created_at = nowSec;
                conv.updated_at = new Date(nowSec * 1000).toISOString();
            } else {
                const peer = this.peers[peerHash];
                this.conversations.unshift({
                    destination_hash: peerHash,
                    display_name: peer?.display_name ?? this.selectedPeer?.display_name ?? "Anonymous Peer",
                    custom_display_name: peer?.custom_display_name ?? this.selectedPeer?.custom_display_name ?? null,
                    contact_image: peer?.contact_image ?? null,
                    lxmf_user_icon: peer?.lxmf_user_icon ?? null,
                    is_unread: false,
                    is_tracking: peer?.is_tracking ?? false,
                    failed_messages_count: 0,
                    has_attachments: false,
                    latest_message_preview: preview,
                    latest_message_title: stub.title,
                    latest_message_created_at: nowSec,
                    updated_at: new Date(nowSec * 1000).toISOString(),
                    is_contact: false,
                });
                this.resolvePeerDisplayName(peerHash);
            }
        },
        onOutboundMessageCreated(msg) {
            const peerHash = this.peerHashFromMessage(msg);
            const peerDisplay = this.peerDisplayNameForConversationSidebar(peerHash);
            const preview = lxmfConversationListPreview(msg, {
                myLxmfAddressHash: this.config?.lxmf_address_hash || "",
                peerDisplayName: peerDisplay,
                t: this.$t.bind(this),
            });
            const idx = this.conversations.findIndex((c) => c.destination_hash === peerHash);
            if (idx !== -1) {
                const conv = this.conversations[idx];
                conv.latest_message_preview = preview;
                conv.latest_message_title = msg.title;
                conv.latest_message_created_at = msg.timestamp;
                conv.updated_at = new Date(msg.timestamp * 1000).toISOString();
            } else {
                const peer = this.peers[peerHash];
                this.conversations.unshift({
                    destination_hash: peerHash,
                    display_name: peer?.display_name ?? this.selectedPeer?.display_name ?? "Anonymous Peer",
                    custom_display_name: peer?.custom_display_name ?? this.selectedPeer?.custom_display_name ?? null,
                    contact_image: peer?.contact_image ?? null,
                    lxmf_user_icon: peer?.lxmf_user_icon ?? null,
                    is_unread: false,
                    is_tracking: peer?.is_tracking ?? false,
                    failed_messages_count: 0,
                    has_attachments: false,
                    latest_message_preview: preview,
                    latest_message_title: msg.title,
                    latest_message_created_at: msg.timestamp,
                    updated_at: new Date(msg.timestamp * 1000).toISOString(),
                    is_contact: false,
                });
                this.resolvePeerDisplayName(peerHash);
            }
        },
        onOutboundMessageStateUpdated(msg) {
            const peerHash = this.peerHashFromMessage(msg);
            const conv = this.conversations.find((c) => c.destination_hash === peerHash);
            if (!conv) return;

            // Track state per message hash. A single conversation-level
            // _lastKnownState misattributes transitions when updates for
            // different messages arrive interleaved, corrupting the
            // failed_messages_count delta.
            const msgKey = msg.hash || "__unknown__";
            if (!conv._stateByMessageHash) {
                conv._stateByMessageHash = {};
            }
            const oldState = conv._stateByMessageHash[msgKey];
            const newState = msg.state;
            conv._stateByMessageHash[msgKey] = newState;

            if (newState === "failed" && oldState !== "failed") {
                conv.failed_messages_count = (conv.failed_messages_count || 0) + 1;
            } else if (oldState === "failed" && newState !== "failed") {
                conv.failed_messages_count = Math.max(0, (conv.failed_messages_count || 1) - 1);
            }
        },
        async resolvePeerDisplayName(peerHash) {
            try {
                const response = await lxmfApi.listConversations({
                    params: { search: peerHash, limit: 1 },
                });
                const results = response.data.conversations;
                if (!results || results.length === 0) return;

                const fresh = results[0];
                if (fresh.destination_hash !== peerHash) return;

                const conv = this.conversations.find((c) => c.destination_hash === peerHash);
                if (conv) {
                    if (fresh.display_name && fresh.display_name !== "Anonymous Peer") {
                        conv.display_name = fresh.display_name;
                    }
                    if (fresh.custom_display_name) conv.custom_display_name = fresh.custom_display_name;
                    if (fresh.contact_image) conv.contact_image = fresh.contact_image;
                    if (fresh.lxmf_user_icon) conv.lxmf_user_icon = fresh.lxmf_user_icon;
                    if (fresh.is_contact) conv.is_contact = fresh.is_contact;
                }

                for (const pane of this.panes) {
                    if (!pane.peer || pane.peer.destination_hash !== peerHash) {
                        continue;
                    }
                    const incomingName = fresh.display_name;
                    const shouldUpdate =
                        incomingName && incomingName !== "Anonymous Peer" && incomingName !== pane.peer.display_name;
                    if (shouldUpdate) {
                        pane.peer = {
                            ...pane.peer,
                            display_name: incomingName,
                            custom_display_name: fresh.custom_display_name ?? pane.peer.custom_display_name,
                        };
                    }
                }
            } catch {
                // non-critical
            }
        },
        selectedFolderStorageKey() {
            const id = String(this.config?.identity_hash || "anon")
                .toLowerCase()
                .replace(/[^0-9a-f]/g, "")
                .slice(0, 16);
            return `meshchatx_messages_selected_folder_id_${id || "anon"}`;
        },
        persistSelectedFolder() {
            if (typeof localStorage === "undefined") {
                return;
            }
            try {
                if (this.selectedFolderId != null) {
                    localStorage.setItem(this.selectedFolderStorageKey(), String(this.selectedFolderId));
                } else {
                    localStorage.removeItem(this.selectedFolderStorageKey());
                }
            } catch {
                // ignore storage errors
            }
        },
        restoreSelectedFolder() {
            if (typeof localStorage === "undefined") {
                return;
            }
            try {
                const raw = localStorage.getItem(this.selectedFolderStorageKey());
                if (raw == null) {
                    return;
                }
                const id = Number(raw);
                const folderExists = Array.isArray(this.folders) && this.folders.some((f) => f.id === id);
                if (folderExists) {
                    this.selectedFolderId = id;
                } else {
                    localStorage.removeItem(this.selectedFolderStorageKey());
                }
            } catch {
                // ignore storage errors
            }
        },
        async getFolders() {
            try {
                const response = await window.api.get(apiPath("/lxmf/folders"));
                this.folders = response.data;
                if (this._skipSelectedFolderRestore) {
                    this._skipSelectedFolderRestore = false;
                } else {
                    this.restoreSelectedFolder();
                }
            } catch (e) {
                if (!isRetryableHttpError(e)) {
                    console.error("Failed to load folders", e);
                }
            }
        },
        async onCreateFolder(name) {
            try {
                await window.api.post(apiPath("/lxmf/folders"), { name });
                await this.getFolders();
                ToastUtils.success(this.$t("messages.folder_created"));
            } catch {
                ToastUtils.error(this.$t("messages.failed_create_folder"));
            }
        },
        async onRenameFolder({ id, name }) {
            try {
                await window.api.patch(apiPath(`/lxmf/folders/${id}`), { name });
                await this.getFolders();
                ToastUtils.success(this.$t("messages.folder_renamed"));
            } catch {
                ToastUtils.error(this.$t("messages.failed_rename_folder"));
            }
        },
        async onDeleteFolder(id) {
            try {
                await window.api.delete(apiPath(`/lxmf/folders/${id}`));
                if (this.selectedFolderId === id) {
                    this.selectedFolderId = null;
                    this.persistSelectedFolder();
                }
                await this.getFolders();
                await this.getConversations();
                ToastUtils.success(this.$t("messages.folder_deleted"));
            } catch {
                ToastUtils.error(this.$t("messages.failed_delete_folder"));
            }
        },
        async onMoveToFolder({ peer_hashes, folder_id }) {
            try {
                // Treat 0 as null (Uncategorized) for the backend
                const targetFolderId = folder_id === 0 ? null : folder_id;
                await window.api.post(apiPath("/lxmf/conversations/move-to-folder"), {
                    peer_hashes,
                    folder_id: targetFolderId,
                });
                await this.getConversations();
                ToastUtils.success(this.$t("messages.moved_to_folder"));
            } catch {
                ToastUtils.error(this.$t("messages.failed_move_folder"));
            }
        },
        async onBulkMarkAsRead(destination_hashes) {
            try {
                await window.api.post(apiPath("/lxmf/conversations/bulk-mark-as-read"), {
                    destination_hashes,
                });
                GlobalEmitter.emit(EMITTER_EVENTS.NOTIFICATIONS_CHANGED);
                for (const h of destination_hashes || []) {
                    NotificationUtils.clearMessageNotifications(h);
                }
                await this.getConversations();
                ToastUtils.success(this.$t("messages.marked_read"));
            } catch {
                ToastUtils.error(this.$t("messages.failed_mark_read"));
            }
        },
        async onMarkAllAsRead() {
            try {
                await window.api.post(apiPath("/lxmf/conversations/bulk-mark-as-read"), {
                    mark_all: true,
                });
                GlobalEmitter.emit(EMITTER_EVENTS.NOTIFICATIONS_CHANGED);
                NotificationUtils.clearAllMessageNotifications();
                await this.getConversations();
                ToastUtils.success(this.$t("messages.marked_all_read"));
            } catch {
                ToastUtils.error(this.$t("messages.failed_mark_read"));
            }
        },
        async onBulkDelete(destination_hashes) {
            try {
                const confirmed = await DialogUtils.confirm(
                    this.$t("messages.delete_conversations_confirm"),
                    this.$t("messages.delete_conversations_title")
                );
                if (!confirmed) return;

                await window.api.post(apiPath("/lxmf/conversations/bulk-delete"), {
                    destination_hashes,
                });
                await this.getConversations();
                ToastUtils.success(this.$t("messages.conversations_deleted"));
            } catch {
                ToastUtils.error(this.$t("messages.failed_delete_conversations"));
            }
        },
        async onExportFolders() {
            try {
                const response = await window.api.get(apiPath("/lxmf/folders/export"));
                const data = JSON.stringify(response.data, null, 2);
                const blob = new Blob([data], { type: "application/json" });
                await DownloadUtils.downloadFile(
                    `meshchatx-folders-${new Date().toISOString().slice(0, 10)}.json`,
                    blob
                );
            } catch {
                ToastUtils.error(this.$t("messages.failed_export_folders"));
            }
        },
        onImportFolders() {
            const input = this.$refs.foldersImportInput;
            if (input && typeof input.click === "function") {
                input.click();
            }
        },
        async onMessagesImported() {
            await this.getConversations();
        },
        onFoldersImportFileSelected(event) {
            const target = event.target;
            const file = target.files?.[0];
            target.value = "";
            if (!file) return;

            const reader = new FileReader();
            reader.onload = async (re) => {
                try {
                    const data = JSON.parse(re.target.result);
                    await window.api.post(apiPath("/lxmf/folders/import"), data);
                    await this.getFolders();
                    await this.getConversations();
                    ToastUtils.success(this.$t("messages.folders_imported"));
                } catch {
                    ToastUtils.error(this.$t("messages.failed_import_folders"));
                }
            };
            reader.readAsText(file);
        },
        onFolderClick(folderId) {
            this.selectedFolderId = folderId;
            this.persistSelectedFolder();
            this.requestConversationsRefresh();
        },
        async loadMoreConversations() {
            if (this.isLoadingMore || !this.hasMoreConversations) return;
            this.isLoadingMore = true;
            await this.getConversations(true);
        },
        buildConversationQueryParams() {
            const params = {};
            if (this.conversationSearchTerm && this.conversationSearchTerm.trim() !== "") {
                params.search = this.conversationSearchTerm.trim();
            }
            if (this.filterUnreadOnly) {
                params.filter_unread = true;
            }
            if (this.filterFailedOnly) {
                params.filter_failed = true;
            }
            if (this.filterHasAttachmentsOnly) {
                params.filter_has_attachments = true;
            }
            if (this.selectedFolderId !== null) {
                params.folder_id = this.selectedFolderId;
            }
            return params;
        },
        updatePeerFromAnnounce: function (announce) {
            const existing = this.peers[announce.destination_hash] || {};
            const merged = { ...existing, ...announce };
            // The spread carries the sidebar's stale cached sort timestamp
            // forward onto what is effectively a newer announce.
            delete merged._updated_at_ts;
            if (
                announce.display_name === "Anonymous Peer" &&
                existing.display_name &&
                existing.display_name !== "Anonymous Peer"
            ) {
                merged.display_name = existing.display_name;
            }
            this.peers[announce.destination_hash] = merged;
            this.applyAnnouncedNameToOpenSurfaces(announce.destination_hash, merged.display_name);
        },
        sameDestinationHash(a, b) {
            if (!a || !b) {
                return false;
            }
            if (a === b) {
                return true;
            }
            const left = Utils.normalizeMeshchatHashHex(a);
            const right = Utils.normalizeMeshchatHashHex(b);
            return Boolean(left) && left === right;
        },
        preferKnownDisplayName(current, incoming) {
            const incomingAnonymous = !incoming || incoming === "Anonymous Peer";
            const currentKnown = current && current !== "Anonymous Peer";
            if (incomingAnonymous && currentKnown) {
                return current;
            }
            return incoming || current || "Anonymous Peer";
        },
        syncOpenPaneIdentity() {
            for (const pane of this.panes || []) {
                const peer = pane?.peer;
                if (!peer?.destination_hash) {
                    continue;
                }
                const conversation = (this.conversations || []).find((row) =>
                    this.sameDestinationHash(row?.destination_hash, peer.destination_hash)
                );
                if (!conversation) {
                    continue;
                }
                const nextName = this.preferKnownDisplayName(peer.display_name, conversation.display_name);
                const nextCustom = conversation.custom_display_name ?? peer.custom_display_name ?? null;
                const nameSame = (peer.display_name || "") === (nextName || "");
                const customSame = (peer.custom_display_name ?? null) === (nextCustom ?? null);
                if (nameSame && customSame) {
                    continue;
                }
                this.applyToPanePeers(peer.destination_hash, {
                    display_name: nextName,
                    custom_display_name: nextCustom,
                });
            }
        },
        applyAnnouncedNameToOpenSurfaces(destinationHash, displayName) {
            if (!destinationHash || !displayName || displayName === "Anonymous Peer") {
                return;
            }
            for (const conversation of this.conversations || []) {
                if (!this.sameDestinationHash(conversation?.destination_hash, destinationHash)) {
                    continue;
                }
                if (conversation.custom_display_name) {
                    continue;
                }
                if (conversation.display_name !== displayName) {
                    conversation.display_name = displayName;
                }
            }
            for (const pane of this.panes || []) {
                const peer = pane?.peer;
                if (!peer || !this.sameDestinationHash(peer.destination_hash, destinationHash)) {
                    continue;
                }
                if (peer.display_name === displayName) {
                    continue;
                }
                this.applyToPanePeers(peer.destination_hash, { display_name: displayName });
            }
        },
        onUpdatePeerTracking({ destination_hash, is_tracking }) {
            if (this.peers[destination_hash]) {
                this.peers[destination_hash].is_tracking = is_tracking;
            }
            this.applyToPanePeers(destination_hash, { is_tracking });
        },
        onPeerClick: function (peer) {
            // update selected peer
            this.selectedPeer = peer;

            // update current route
            const routeName = this.isPopoutMode ? "messages-popout" : "messages";
            const routeOptions = {
                name: routeName,
                params: {
                    destinationHash: peer.destination_hash,
                },
            };
            if (!this.isPopoutMode && this.$route?.query) {
                routeOptions.query = { ...this.$route.query };
            }
            this.$router.replace(routeOptions);
        },
        onConversationHover: function (conversation) {
            const hash = conversation?.destination_hash;
            if (!hash || this.panes?.some((p) => p?.peer?.destination_hash === hash)) {
                return;
            }
            prefetchConversationFirstPage(window.api, hash, CONVERSATION_MESSAGES_PAGE_SIZE);
        },
        onConversationClick: function (conversation) {
            // object must stay compatible with format of peers
            this.onPeerClick(conversation);

            // mark conversation as read in the pane that now displays it
            const viewer = this.paneViewers?.[this.focusedPaneId];
            viewer?.markConversationAsRead?.(conversation);
        },
        dismissUnreadForVisiblePanes({ force = false } = {}) {
            const seen = new Set();
            for (const pane of this.panes || []) {
                const normalized = Utils.normalizeMeshchatHashHex(pane?.peer?.destination_hash || "");
                if (!normalized || seen.has(normalized)) {
                    continue;
                }
                seen.add(normalized);
                const conversation =
                    this.conversations.find((c) => Utils.normalizeMeshchatHashHex(c.destination_hash) === normalized) ||
                    pane.peer;
                if (!force && conversation?.is_unread !== true) {
                    continue;
                }
                this.dismissUnreadForOpenDestination(normalized);
            }
        },
        dismissUnreadForOpenDestination(destinationHash) {
            const normalized = Utils.normalizeMeshchatHashHex(destinationHash || "");
            if (!normalized) {
                return;
            }
            const conversation =
                this.conversations.find((c) => Utils.normalizeMeshchatHashHex(c.destination_hash) === normalized) ||
                this.panes?.find((p) => Utils.normalizeMeshchatHashHex(p?.peer?.destination_hash) === normalized)
                    ?.peer ||
                this.selectedPeer;
            if (!conversation) {
                return;
            }
            const viewer =
                this.paneViewers?.[this.focusedPaneId] ||
                Object.values(this.paneViewers || {}).find((v) => v?.markConversationAsRead);
            if (viewer?.markConversationAsRead) {
                viewer.markConversationAsRead(conversation, { force: true });
                return;
            }
            // Viewer not mounted yet (restored panes). Optimistically clear local unread.
            const wasUnread = conversation.is_unread === true;
            if (wasUnread) {
                conversation.is_unread = false;
            }
            Promise.resolve(window.api.post(apiPath(`/lxmf/conversations/${normalized}/mark-as-read`)))
                .then(() => {
                    GlobalEmitter.emit(EMITTER_EVENTS.NOTIFICATIONS_CHANGED);
                    NotificationUtils.clearMessageNotifications(normalized);
                    if (wasUnread && useUnreadStore().unreadConversationsCount > 0) {
                        useUnreadStore().unreadConversationsCount -= 1;
                    }
                })
                .catch(() => {
                    if (wasUnread) {
                        conversation.is_unread = true;
                    }
                });
        },
        onCloseConversationViewer: function () {
            // clear selected peer
            this.selectedPeer = null;

            if (this.isPopoutMode) {
                window.close();
                return;
            }

            // update current route
            const routeName = this.isPopoutMode ? "messages-popout" : "messages";
            const routeOptions = { name: routeName };
            if (!this.isPopoutMode && this.$route?.query) {
                routeOptions.query = { ...this.$route.query };
            }
            this.$router.replace(routeOptions);
        },
        registerPaneViewer(paneId, instance) {
            if (!this.paneViewers) {
                this.paneViewers = {};
            }
            if (instance) {
                this.paneViewers[paneId] = instance;
            } else {
                delete this.paneViewers[paneId];
            }
        },
        peerFromDestinationHash(destinationHash) {
            const conversation = this.conversations.find((c) => c.destination_hash === destinationHash);
            if (conversation) {
                return conversation;
            }
            const peer = this.peers[destinationHash];
            if (peer) {
                return peer;
            }
            return {
                destination_hash: destinationHash,
                display_name: "Anonymous Peer",
                custom_display_name: null,
            };
        },
        syncRouteToFocusedPane() {
            const peer = this.selectedPeer;
            const routeName = this.isPopoutMode ? "messages-popout" : "messages";
            const routeOptions = { name: routeName };
            if (peer?.destination_hash) {
                routeOptions.params = { destinationHash: peer.destination_hash };
            }
            if (!this.isPopoutMode && this.$route?.query) {
                routeOptions.query = { ...this.$route.query };
            }
            this.$router.replace(routeOptions);
        },
        requestConversationsRefresh() {
            if (this.conversationRefreshTimeout) {
                clearTimeout(this.conversationRefreshTimeout);
            }
            // An empty list plus a pending refresh would flash the empty
            // state for the debounce window, so mark it loading now.
            if (this.conversations.length === 0) {
                this.isLoadingConversations = true;
            }
            this.conversationRefreshTimeout = setTimeout(() => {
                this.getConversations();
            }, 250);
        },
        onConversationSearchChanged(term) {
            this.conversationSearchTerm = term;
            this.requestConversationsRefresh();
        },
        onConversationFilterChanged(filterKey) {
            if (filterKey === "unread") {
                this.filterUnreadOnly = !this.filterUnreadOnly;
            } else if (filterKey === "failed") {
                this.filterFailedOnly = !this.filterFailedOnly;
            } else if (filterKey === "attachments") {
                this.filterHasAttachmentsOnly = !this.filterHasAttachmentsOnly;
            }
            this.requestConversationsRefresh();
        },
        onPeersSearchChanged(term) {
            this.peersSearchTerm = term;
            this.isSearchingAnnounces = true;
            if (this.peersRefreshTimeout) {
                clearTimeout(this.peersRefreshTimeout);
            }
            this.peersRefreshTimeout = setTimeout(() => {
                this.getLxmfDeliveryAnnounces();
            }, 500);
        },
        openIngestPaperMessageModal() {
            this.ingestUri = "";
            this.isIngestModalOpen = true;
        },
        openIngestScannerModal() {
            this.isIngestScannerModalOpen = true;
        },
        onIngestQrScanned(qr) {
            if (!/^lxm(a|f)?:\/\//i.test(qr)) {
                // Keep the scanner open so the user can try another code;
                // the dialog dedupes repeat scans of the same payload.
                ToastUtils.error(this.$t("messages.invalid_qr_uri"));
                return;
            }
            this.ingestUri = qr;
            this.isIngestScannerModalOpen = false;
            this.ingestPaperMessage();
        },
        async pasteFromClipboard() {
            try {
                this.ingestUri = await navigator.clipboard.readText();
            } catch {
                ToastUtils.error(this.$t("messages.failed_read_clipboard"));
            }
        },
        async ingestPaperMessage() {
            if (!this.ingestUri) return;

            try {
                const sent = WebSocketConnection.send(
                    JSON.stringify({
                        type: "lxm.ingest_uri",
                        uri: this.ingestUri,
                    })
                );
                if (!sent) {
                    ToastUtils.error(this.$t("messages.failed_send_ingest"));
                    return;
                }
                this.isIngestModalOpen = false;
            } catch {
                ToastUtils.error(this.$t("messages.failed_send_ingest"));
            }
        },
        getHashPopoutValue() {
            const hash = window.location.hash || "";
            const match = hash.match(/popout=([^&]+)/);
            return match ? decodeURIComponent(match[1]) : null;
        },
        onWindowResize() {
            this.windowWidth = window.innerWidth;
        },
        openMobileCompose() {
            this.mobileComposeAddress = "";
            this.isMobileComposeModalOpen = true;
        },
        resetMobileComposeState() {
            this.nearbyPeersAbortController?.abort();
            this.nearbyPeersAbortController = null;
            this.nearbyPeers = [];
            this.isLoadingNearbyPeers = false;
            this.mobileComposeAddress = "";
            // isMobileComposeSubmitting is owned by submitMobileCompose's
            // finally block; clearing it here would reopen the double-submit
            // window while onComposeNewMessage is still in flight.
        },
        async loadNearbyPeers() {
            this.nearbyPeersAbortController?.abort();
            this.nearbyPeersAbortController = new AbortController();
            const myController = this.nearbyPeersAbortController;
            this.isLoadingNearbyPeers = true;
            this.nearbyPeers = [];
            try {
                const response = await announcesApi.listNearbyPeers({
                    params: { limit: 20 },
                    signal: myController.signal,
                });
                if (this.nearbyPeersAbortController !== myController) {
                    return;
                }
                this.nearbyPeers = response?.data?.peers || [];
            } catch (e) {
                if (window.api.isCancel?.(e)) {
                    return;
                }
                console.log(e);
                if (this.nearbyPeersAbortController === myController) {
                    this.nearbyPeers = [];
                }
            } finally {
                if (this.nearbyPeersAbortController === myController) {
                    this.isLoadingNearbyPeers = false;
                }
            }
        },
        nearbyPeerHopsLabel(peer) {
            const hops = peer?.hops;
            if (hops == null || hops === 128) {
                return this.$t("tools.propagation_nodes.unknown_hops");
            }
            if (hops === 0 || hops === 1) {
                return this.$t("messages.direct");
            }
            return this.$t("messages.hops", { count: hops });
        },
        fillMobileComposeAddress(destinationHash) {
            const normalized = Utils.normalizeMeshchatHashHex(destinationHash || "");
            if (normalized.length !== 32) {
                return;
            }
            this.mobileComposeAddress = normalized;
            this.$nextTick(() => {
                this.$refs.mobileComposeAddressInput?.focus();
            });
        },
        extractComposeAddressFromScan(input) {
            const raw = (input || "").trim().toLowerCase();
            if (!raw) {
                return null;
            }
            // Accepts lxmf://, lxm://, lxma:// (identity+address payloads keep
            // the destination hash) and bare 32-char hex hashes.
            const isUri = /^lxm[af]?:\/\/[0-9a-f]{32}/.test(raw);
            const isRawHash = /^[0-9a-f]{32}$/.test(raw);
            if (!isUri && !isRawHash) {
                return null;
            }
            const hash = Utils.normalizeMeshchatHashHex(raw);
            return hash.length === 32 ? hash : null;
        },
        onMobileComposeQrScanned(qr) {
            const hash = this.extractComposeAddressFromScan(qr);
            if (!hash) {
                // Keep the scanner open so the user can try another code.
                ToastUtils.error(this.$t("messages.invalid_lxmf_qr"));
                return;
            }
            this.mobileComposeAddress = hash;
            this.isMobileComposeScannerOpen = false;
        },
        openIngestFromMobileCompose() {
            this.isMobileComposeModalOpen = false;
            this.openIngestPaperMessageModal();
        },
        showMyQrFromMobileCompose() {
            this.isMobileComposeModalOpen = false;
            GlobalEmitter.emit("open-lxmf-qr");
        },
        async submitMobileCompose() {
            const raw = this.mobileComposeAddress.trim();
            if (!raw || this.isMobileComposeSubmitting) {
                return;
            }
            const normalized = Utils.normalizeMeshchatHashHex(raw);
            if (normalized.length !== 32) {
                // Stay in the modal so the user can fix the address.
                DialogUtils.alert(this.$t("common.invalid_address"));
                return;
            }
            this.isMobileComposeSubmitting = true;
            this.isMobileComposeModalOpen = false;
            this.mobileComposeAddress = "";
            try {
                await this.onComposeNewMessage(normalized);
            } finally {
                this.isMobileComposeSubmitting = false;
            }
        },
    },
};
</script>
