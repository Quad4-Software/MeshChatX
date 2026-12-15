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
export const messagesPageMethodImpl = {
    dismissUnreadForVisiblePanes() {},
    dismissUnreadForOpenDestination() {},
    syncUnreadCount() {},
    onComposeNewMessage() {},
    getConversations() {},
};
export const messagesPageStaticMethods = {
    dismissUnreadForVisiblePanes(...args) {
        return messagesPageMethodImpl.dismissUnreadForVisiblePanes(...args);
    },
    dismissUnreadForOpenDestination(...args) {
        return messagesPageMethodImpl.dismissUnreadForOpenDestination(...args);
    },
    syncUnreadCount(...args) {
        return messagesPageMethodImpl.syncUnreadCount(...args);
    },
    onComposeNewMessage(...args) {
        return messagesPageMethodImpl.onComposeNewMessage(...args);
    },
    getConversations(...args) {
        return messagesPageMethodImpl.getConversations(...args);
    },
};
export default { methods: messagesPageStaticMethods };
</script>

<script setup>
import { computed, getCurrentInstance, ref, watch, onMounted, onBeforeUnmount, nextTick } from "vue";
import { useRouter, useRoute } from "vue-router";
import { useTranslateUi } from "../../js/localeLoader.js";
import {
    messagesPageStaticMethods as messagesStaticMethodsBridge,
    messagesPageMethodImpl as messagesMethodImplBridge,
} from "./MessagesPage.vue";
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
    conversationListSignature as buildConversationListSignature,
    countUnreadConversations,
    syncConversationListInPlace,
} from "../../js/lxmfConversationListSync";
import { loadFeatureSidebarCollapsed, saveFeatureSidebarCollapsed } from "../../js/browserLayoutStore";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import { isRetryableHttpError } from "../../js/httpRetry.js";
import { runWhenIdentityHttpReady } from "../../js/identityHttpReady.js";
import { dropConversationPrefetch, prefetchConversationFirstPage } from "../../js/conversationPrefetch.js";
import { apiPath, EMITTER_EVENTS, WS_EVENTS } from "../../js/constants";
import { documentIsHidden, noteVisibilityEdge, takeVisibleResume } from "../../js/idlePower.js";
import * as announcesApi from "../../js/api/announces.js";
import * as lxmfApi from "../../js/api/lxmf.js";
import { CONVERSATION_MESSAGES_PAGE_SIZE } from "./conversationDisplayGroups.js";
import { useMessagePanes } from "../../js/messages/useMessagePanes.js";
import AppModal from "../AppModal.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";
import QrScannerDialog from "../QrScannerDialog.vue";

defineOptions({ name: "MessagesPage" });

const props = defineProps({
    destinationHash: {
        type: String,
        required: false,
        default: null,
    },
});

const setupInstance = getCurrentInstance();
let injectedRouter = null;
let injectedRoute = null;
try {
    injectedRouter = useRouter();
    injectedRoute = useRoute();
} catch {
    // unit tests may provide $router mocks
}
const t = useTranslateUi();

function resolveRouter() {
    return setupInstance?.proxy?.$router ?? injectedRouter;
}
function resolveRoute() {
    return setupInstance?.proxy?.$route ?? injectedRoute;
}

const reloadInterval = ref(null);
const conversationRefreshTimeout = ref(null);
const peersRefreshTimeout = ref(null);
const conversationsAbortController = ref(null);
const announcesAbortController = ref(null);
const config = ref(snapshotGlobalConfig());
const hasLoadedConversations = ref(false);
const messagesListSidebarCollapsed = ref(loadFeatureSidebarCollapsed("messages") ?? false);
const peers = ref({});
const conversations = ref([]);
const conversationListSignature = ref("");
const announcesLoaded = ref(false);
const folders = ref([]);
const selectedFolderId = ref(null);
const pageSize = ref(50);
const hasMoreConversations = ref(true);
const isLoadingMore = ref(false);
const hasMoreAnnounces = ref(true);
const isLoadingMoreAnnounces = ref(false);
const isSearchingAnnounces = ref(false);
const totalPeersCount = ref(0);
const peersSearchTerm = ref("");
const lxmfDeliveryAnnounces = ref([]);
const conversationSearchTerm = ref("");
const filterUnreadOnly = ref(false);
const filterFailedOnly = ref(false);
const filterHasAttachmentsOnly = ref(false);
const isLoadingConversations = ref(false);
const pinnedPeerHashes = ref([]);
const isIngestModalOpen = ref(false);
const ingestUri = ref("");
const isIngestScannerModalOpen = ref(false);
const isMobileComposeModalOpen = ref(false);
const isMobileComposeScannerOpen = ref(false);
const isMobileComposeSubmitting = ref(false);
const mobileComposeAddress = ref("");
const nearbyPeers = ref([]);
const isLoadingNearbyPeers = ref(false);
const nearbyPeersAbortController = ref(null);
const windowWidth = ref(typeof window !== "undefined" ? window.innerWidth : 1024);

const foldersImportInputRef = ref(null);
const mobileComposeAddressInputRef = ref(null);

let paneViewers = {};
let _liveTransportReadyWatch = null;
let _stopIdentityReadyLoads = null;
let _onConversationsVisibility = null;
let _messagesVis = { hidden: documentIsHidden() };
let _messagesResume = { last: null };
let _skipSelectedFolderRestore = false;
let _announcesSilentRefreshInFlight = false;

const popoutRouteType = computed(() => {
    if (resolveRoute()?.meta?.popoutType) {
        return resolveRoute().meta.popoutType;
    }
    return resolveRoute()?.query?.popout ?? getHashPopoutValue();
});

const isPopoutMode = computed(() => {
    return popoutRouteType.value === "conversation";
});

const messagesSidebarPosition = computed(() => {
    const p = config.value?.messages_sidebar_position;
    return p === "right" ? "right" : "left";
});

const messagesSidebarOnRight = computed(() => {
    return messagesSidebarPosition.value === "right";
});

const cameraSupported = computed(() => {
    return isCameraSupported();
});

const isMobileComposeFullscreen = computed(() => {
    return windowWidth.value < 640;
});

const nearbyPeerIconStyle = computed(() => {
    const size = config.value?.message_icon_size || 28;
    return { width: `${size}px`, height: `${size}px` };
});

const isShowingIngestPaperMessageModal = computed(() => {
    return isIngestModalOpen.value;
});

function startConversationsPollInterval() {
    if (reloadInterval.value) {
        clearInterval(reloadInterval.value);
        reloadInterval.value = null;
    }
    if (documentIsHidden()) {
        return;
    }
    const pollMs = useNetworkStore().liveTransportReady ? 60000 : 15000;
    reloadInterval.value = setInterval(() => {
        if (documentIsHidden()) {
            clearInterval(reloadInterval.value);
            reloadInterval.value = null;
            return;
        }
        if (
            useNetworkStore().networkStarting &&
            !useNetworkStore().networkReady &&
            !useNetworkStore().networkDegraded
        ) {
            return;
        }
        getConversations();
        getFolders();
        refreshAnnouncesSilently();
    }, pollMs);
}

function syncUnreadCount() {
    // Nav badge must track the server total from /api/v1/notifications.
    // Overwriting it with this page's loaded rows undercounts when there are
    // more conversations, an unread filter, a folder, or an active search.
    const listIsPartial =
        hasMoreConversations.value ||
        filterUnreadOnly.value ||
        selectedFolderId.value != null ||
        Boolean(conversationSearchTerm.value && conversationSearchTerm.value.trim());
    if (listIsPartial) {
        GlobalEmitter.emit(EMITTER_EVENTS.NOTIFICATIONS_CHANGED);
        return;
    }
    useUnreadStore().unreadConversationsCount = countUnreadConversations(conversations.value);
}

function onIdentitySwitched() {
    conversationsAbortController.value?.abort();
    // Nearby peers and any scanned address belong to the previous
    // identity's announce view; close the composer outright.
    isMobileComposeModalOpen.value = false;
    isMobileComposeScannerOpen.value = false;
    resetMobileComposeState();
    conversations.value = [];
    conversationListSignature.value = "";
    hasMoreConversations.value = true;
    hasLoadedConversations.value = false;
    lxmfDeliveryAnnounces.value = [];
    announcesLoaded.value = false;
    folders.value = [];
    selectedFolderId.value = null;
    _skipSelectedFolderRestore = true;
    for (const pane of panes.value || []) {
        if (pane && typeof pane === "object") {
            pane.peer = null;
        }
    }
    persistPanes();
    getConfig();
    getConversations();
    getFolders();
    loadConversationPins();
}

function onAnnouncesTabActivated() {
    if (announcesLoaded.value) {
        return;
    }
    announcesLoaded.value = true;
    getLxmfDeliveryAnnounces();
}

async function onComposeNewMessage(destinationHash) {
    if (destinationHash == null) {
        if (selectedPeer.value) {
            // A popout window is bound to one conversation - leave it alone.
            if (isPopoutMode.value) {
                return;
            }
            // Header Compose used to silently no-op while a chat was open.
            // Surface an empty pane on wide multi-pane layouts, otherwise
            // close the open conversation so the compose form shows.
            if (canAddPane.value) {
                addPane();
                syncRouteToFocusedPane();
            } else {
                onCloseConversationViewer();
            }
        }
        nextTick(() => {
            const composeInput = document.getElementById("compose-input");
            if (composeInput) {
                composeInput.focus();
            }
        });
        return;
    }

    destinationHash = Utils.normalizeMeshchatHashHex(destinationHash);

    await getLxmfDeliveryAnnounce(destinationHash);

    const existingPeer = peers.value[destinationHash];
    if (existingPeer) {
        onPeerClick(existingPeer);
        messagesStaticMethodsBridge.dismissUnreadForOpenDestination(destinationHash);
        return;
    }

    if (destinationHash.length !== 32) {
        DialogUtils.alert(t("common.invalid_address"));
        return;
    }

    const existingConversation = conversations.value.find(
        (c) => Utils.normalizeMeshchatHashHex(c.destination_hash) === destinationHash
    );
    onPeerClick({
        display_name: existingConversation?.display_name ?? "Anonymous Peer",
        custom_display_name: existingConversation?.custom_display_name ?? null,
        destination_hash: destinationHash,
        is_unread: existingConversation?.is_unread === true,
    });
    messagesStaticMethodsBridge.dismissUnreadForOpenDestination(destinationHash);
}

async function getConfig() {
    try {
        const response = await window.api.get(apiPath("/config"));
        const next = response.data?.config;
        if (next && typeof next === "object") {
            useConfigStore().mergeConfig(next);
            config.value = next;
        }
    } catch (e) {
        console.log(e);
        config.value = snapshotGlobalConfig();
    }
}

function onConfigEvent(json) {
    const next = json?.config;
    if (next && typeof next === "object") {
        useConfigStore().mergeConfig(next);
        config.value = next;
    }
}

function onAnnounceEvent(json) {
    const aspect = json?.announce?.aspect;
    if (aspect === "lxmf.delivery") {
        updatePeerFromAnnounce(json.announce);
    }
}

function dropCachedConversationFirstPage(msg) {
    // A stashed first page painted on re-open would be older than the
    // sidebar, which already reflects this event. Both directions are
    // dropped because is_incoming is not reliable on event payloads.
    if (!msg || typeof msg !== "object") {
        return;
    }
    dropConversationPrefetch(msg.source_hash);
    dropConversationPrefetch(msg.destination_hash);
}

function onLxmfDeliveryEvent(json) {
    dropCachedConversationFirstPage(json?.lxmf_message);
    if (documentIsHidden()) {
        return;
    }
    requestConversationsRefresh();
}

function onLxmfMessageCreatedEvent(json) {
    dropCachedConversationFirstPage(json?.lxmf_message);
    onOutboundMessageCreated(json.lxmf_message);
}

function onLxmfMessageStateUpdatedEvent(json) {
    dropCachedConversationFirstPage(json?.lxmf_message);
    onOutboundMessageStateUpdated(json.lxmf_message);
}

function onLxmfTelemetryEvent(json) {
    // update tracking status if peer matches
    const destHash = json.destination_hash;
    if (peers.value[destHash]) {
        peers.value[destHash].is_tracking = json.is_tracking;
    }
    applyToPanePeers(destHash, { is_tracking: json.is_tracking });
}

async function onWebsocketMessage(message) {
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
        case "config":
            return onConfigEvent(json);
        case "announce":
            return onAnnounceEvent(json);
        case "lxmf.delivery":
            return onLxmfDeliveryEvent(json);
        case "lxmf_message_created":
            return onLxmfMessageCreatedEvent(json);
        case "lxmf_message_state_updated":
            return onLxmfMessageStateUpdatedEvent(json);
        case "lxmf.telemetry":
            return onLxmfTelemetryEvent(json);
        case "lxm.ingest_uri.result":
            return onLxmIngestUriResultEvent(json);
        default:
            break;
    }
}

async function onLxmIngestUriResultEvent(json) {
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
        await resolveRouter().push({ name: "map", query });
        return;
    }
    if (json.status === "success") {
        ingestUri.value = "";
        if (json.ingest_type === "lxma_contact" && json.destination_hash) {
            await messagesStaticMethodsBridge.onComposeNewMessage(json.destination_hash);
        } else {
            await getConversations();
        }
        return;
    }
    if (json.status === "error" || json.status === "warning" || json.status === "info") {
        const fallback =
            json.status === "error" ? t("messages.failed_send_ingest") : t("messages.paper_ingest_not_added");
        ToastUtils.show(json.message || fallback, json.status === "error" ? "error" : json.status);
    }
}

async function getLxmfDeliveryAnnounces(append = false) {
    if (!append) {
        announcesLoaded.value = true;
    }
    // capture the controller that belongs to *this* call so a later,
    // superseding call can't have its own finally block clear the
    // loading state for an in-flight search out from under it.
    let myController = announcesAbortController.value;
    try {
        if (!append) {
            if (announcesAbortController.value) {
                announcesAbortController.value.abort();
            }
            announcesAbortController.value = new AbortController();
            myController = announcesAbortController.value;
            isSearchingAnnounces.value = true;
        } else if (!announcesAbortController.value) {
            announcesAbortController.value = new AbortController();
            myController = announcesAbortController.value;
        }
        if (!append) {
            // Wipe before the await, not after: announces pushed over
            // the websocket while the request is in flight must not be
            // discarded when the response lands.
            peers.value = {};
        }
        const offset = append ? Object.keys(peers.value).length : 0;
        const response = await announcesApi.listAnnounces({
            params: {
                aspect: "lxmf.delivery",
                limit: pageSize.value,
                offset: offset,
                search: peersSearchTerm.value,
            },
            signal: myController.signal,
        });

        const newAnnounces = response.data.announces;

        totalPeersCount.value = response.data.total_count || 0;

        for (const ann of newAnnounces) {
            updatePeerFromAnnounce(ann);
        }

        hasMoreAnnounces.value = newAnnounces.length === pageSize.value;
    } catch (e) {
        if (window.api.isCancel?.(e)) return;
        console.log(e);
        if (!append) {
            // Allow the next tab activation to retry; otherwise a
            // fetch that fails during backend cold start (Android)
            // leaves the announces tab empty until a manual search.
            announcesLoaded.value = false;
        }
    } finally {
        if (announcesAbortController.value === myController) {
            isLoadingMoreAnnounces.value = false;
            if (!append) {
                isSearchingAnnounces.value = false;
            }
        }
    }
}

async function refreshAnnouncesSilently() {
    if (!announcesLoaded.value) {
        return;
    }
    if (isSearchingAnnounces.value || isLoadingMoreAnnounces.value || _announcesSilentRefreshInFlight) {
        return;
    }
    _announcesSilentRefreshInFlight = true;
    try {
        const response = await announcesApi.listAnnounces({
            params: {
                aspect: "lxmf.delivery",
                limit: pageSize.value,
                offset: 0,
                search: peersSearchTerm.value,
            },
        });
        totalPeersCount.value = response.data.total_count || 0;
        for (const ann of response.data.announces || []) {
            updatePeerFromAnnounce(ann);
        }
    } catch (e) {
        console.log(e);
    } finally {
        _announcesSilentRefreshInFlight = false;
    }
}

async function loadMoreAnnounces() {
    if (isLoadingMoreAnnounces.value || !hasMoreAnnounces.value) return;
    isLoadingMoreAnnounces.value = true;
    await getLxmfDeliveryAnnounces(true);
}

async function getLxmfDeliveryAnnounce(destinationHash) {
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
            updatePeerFromAnnounce(lxmfDeliveryAnnounce);
        }
    } catch (e) {
        // do nothing if failed to load announce
        console.log(e);
    }
}

async function getConversations(append = false) {
    let myController = conversationsAbortController.value;
    try {
        if (!append) {
            if (conversationsAbortController.value) {
                conversationsAbortController.value.abort();
            }
            conversationsAbortController.value = new AbortController();
            myController = conversationsAbortController.value;
        } else if (!conversationsAbortController.value) {
            conversationsAbortController.value = new AbortController();
            myController = conversationsAbortController.value;
        }
        // Empty list means there is nothing to render while a new
        // query lands. Keep the loading state up so the empty-state
        // for a different filter does not flash in between fetches.
        const shouldShowInitialLoading = !append && conversations.value.length === 0;
        if (shouldShowInitialLoading) {
            isLoadingConversations.value = true;
        }

        const offset = append ? conversations.value.length : 0;
        const response = await lxmfApi.listConversations({
            params: {
                ...buildConversationQueryParams(),
                limit: pageSize.value,
                offset: offset,
            },
            signal: myController.signal,
        });
        if (!response) {
            return;
        }

        const newConversations = response.data.conversations;
        if (!append) {
            const nextSignature = buildConversationListSignature(newConversations);
            if (nextSignature === conversationListSignature.value) {
                hasLoadedConversations.value = true;
                hasMoreConversations.value = newConversations.length === pageSize.value;
                // Open panes can still be unread if mark-as-read raced an earlier fetch.
                messagesStaticMethodsBridge.dismissUnreadForVisiblePanes();
                syncOpenPaneIdentity();
                return;
            }
        }

        if (append) {
            conversations.value = [...conversations.value, ...newConversations];
            conversationListSignature.value = buildConversationListSignature(conversations.value);
        } else {
            const nextSignature = buildConversationListSignature(newConversations);
            if (nextSignature !== conversationListSignature.value) {
                conversationListSignature.value = nextSignature;
                if (conversations.value.length === 0) {
                    conversations.value = newConversations.slice();
                } else {
                    const structureChanged = syncConversationListInPlace(conversations.value, newConversations);
                    if (!structureChanged) {
                        conversations.value = conversations.value.slice();
                    }
                }
            }
        }

        for (const conversation of newConversations) {
            if (!conversation?.destination_hash) continue;
            const existingPeer = peers.value[conversation.destination_hash] || {};
            let displayName = conversation.display_name ?? existingPeer.display_name;
            if (
                displayName === "Anonymous Peer" &&
                existingPeer.display_name &&
                existingPeer.display_name !== "Anonymous Peer"
            ) {
                displayName = existingPeer.display_name;
            }
            peers.value[conversation.destination_hash] = {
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
                conversations.value.find((row) => row?.destination_hash === conversation.destination_hash) ||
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
        syncOpenPaneIdentity();

        hasLoadedConversations.value = true;
        hasMoreConversations.value = newConversations.length === pageSize.value;
        if (!append) {
            messagesStaticMethodsBridge.dismissUnreadForVisiblePanes();
        }
    } catch (e) {
        if (window.api?.isCancel?.(e)) return;
        console.log(e);
    } finally {
        if (conversationsAbortController.value === myController) {
            isLoadingConversations.value = false;
            isLoadingMore.value = false;
        }
    }
}

async function loadConversationPins() {
    try {
        const response = await window.api.get(apiPath("/lxmf/conversation-pins"));
        pinnedPeerHashes.value = response.data.peer_hashes || [];
    } catch (e) {
        console.log(e);
    }
}

async function onToggleConversationPin(destinationHash) {
    try {
        const response = await window.api.post(apiPath("/lxmf/conversation-pins/toggle"), {
            destination_hash: destinationHash,
        });
        pinnedPeerHashes.value = response.data.peer_hashes || [];
    } catch (e) {
        ToastUtils.error(t("messages.failed_toggle_pin"));
        console.log(e);
    }
}

function peerHashFromMessage(msg) {
    const mine = (config.value?.lxmf_address_hash || "").toLowerCase();
    const source = (msg?.source_hash || "").toLowerCase();
    if (mine && source === mine) {
        return msg.destination_hash;
    }
    if (msg?.source_hash) {
        return msg.source_hash;
    }
    return msg?.destination_hash;
}

function peerDisplayNameForConversationSidebar(peerHash) {
    const conv = conversations.value.find((c) => c.destination_hash === peerHash);
    if (conv) {
        return conv.custom_display_name ?? conv.display_name ?? "Anonymous Peer";
    }
    const peer = peers.value[peerHash];
    return peer?.custom_display_name ?? peer?.display_name ?? "Anonymous Peer";
}

function onOutboundComposeEnqueued(payload) {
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
    const peerDisplay = peerDisplayNameForConversationSidebar(peerHash);
    const preview = lxmfConversationListPreview(stub, {
        myLxmfAddressHash: config.value?.lxmf_address_hash || "",
        peerDisplayName: peerDisplay,
        t: t,
    });
    const idx = conversations.value.findIndex((c) => c.destination_hash === peerHash);
    if (idx !== -1) {
        const conv = conversations.value[idx];
        conv.latest_message_preview = preview;
        conv.latest_message_title = stub.title;
        conv.latest_message_created_at = nowSec;
        conv.updated_at = new Date(nowSec * 1000).toISOString();
    } else {
        const peer = peers.value[peerHash];
        conversations.value.unshift({
            destination_hash: peerHash,
            display_name: peer?.display_name ?? selectedPeer.value?.display_name ?? "Anonymous Peer",
            custom_display_name: peer?.custom_display_name ?? selectedPeer.value?.custom_display_name ?? null,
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
        resolvePeerDisplayName(peerHash);
    }
}

function onOutboundMessageCreated(msg) {
    const peerHash = peerHashFromMessage(msg);
    const peerDisplay = peerDisplayNameForConversationSidebar(peerHash);
    const preview = lxmfConversationListPreview(msg, {
        myLxmfAddressHash: config.value?.lxmf_address_hash || "",
        peerDisplayName: peerDisplay,
        t: t,
    });
    const idx = conversations.value.findIndex((c) => c.destination_hash === peerHash);
    if (idx !== -1) {
        const conv = conversations.value[idx];
        conv.latest_message_preview = preview;
        conv.latest_message_title = msg.title;
        conv.latest_message_created_at = msg.timestamp;
        conv.updated_at = new Date(msg.timestamp * 1000).toISOString();
    } else {
        const peer = peers.value[peerHash];
        conversations.value.unshift({
            destination_hash: peerHash,
            display_name: peer?.display_name ?? selectedPeer.value?.display_name ?? "Anonymous Peer",
            custom_display_name: peer?.custom_display_name ?? selectedPeer.value?.custom_display_name ?? null,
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
        resolvePeerDisplayName(peerHash);
    }
}

function onOutboundMessageStateUpdated(msg) {
    const peerHash = peerHashFromMessage(msg);
    const conv = conversations.value.find((c) => c.destination_hash === peerHash);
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
}

async function resolvePeerDisplayName(peerHash) {
    try {
        const response = await lxmfApi.listConversations({
            params: { search: peerHash, limit: 1 },
        });
        const results = response.data.conversations;
        if (!results || results.length === 0) return;

        const fresh = results[0];
        if (fresh.destination_hash !== peerHash) return;

        const conv = conversations.value.find((c) => c.destination_hash === peerHash);
        if (conv) {
            if (fresh.display_name && fresh.display_name !== "Anonymous Peer") {
                conv.display_name = fresh.display_name;
            }
            if (fresh.custom_display_name) conv.custom_display_name = fresh.custom_display_name;
            if (fresh.contact_image) conv.contact_image = fresh.contact_image;
            if (fresh.lxmf_user_icon) conv.lxmf_user_icon = fresh.lxmf_user_icon;
            if (fresh.is_contact) conv.is_contact = fresh.is_contact;
        }

        for (const pane of panes.value) {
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
}

function selectedFolderStorageKey() {
    const id = String(config.value?.identity_hash || "anon")
        .toLowerCase()
        .replace(/[^0-9a-f]/g, "")
        .slice(0, 16);
    return `meshchatx_messages_selected_folder_id_${id || "anon"}`;
}

function persistSelectedFolder() {
    if (typeof localStorage === "undefined") {
        return;
    }
    try {
        if (selectedFolderId.value != null) {
            localStorage.setItem(selectedFolderStorageKey(), String(selectedFolderId.value));
        } else {
            localStorage.removeItem(selectedFolderStorageKey());
        }
    } catch {
        // ignore storage errors
    }
}

function restoreSelectedFolder() {
    if (typeof localStorage === "undefined") {
        return;
    }
    try {
        const raw = localStorage.getItem(selectedFolderStorageKey());
        if (raw == null) {
            return;
        }
        const id = Number(raw);
        const folderExists = Array.isArray(folders.value) && folders.value.some((f) => f.id === id);
        if (folderExists) {
            selectedFolderId.value = id;
        } else {
            localStorage.removeItem(selectedFolderStorageKey());
        }
    } catch {
        // ignore storage errors
    }
}

async function getFolders() {
    try {
        const response = await window.api.get(apiPath("/lxmf/folders"));
        folders.value = response.data;
        if (_skipSelectedFolderRestore) {
            _skipSelectedFolderRestore = false;
        } else {
            restoreSelectedFolder();
        }
    } catch (e) {
        if (!isRetryableHttpError(e)) {
            console.error("Failed to load folders", e);
        }
    }
}

async function onCreateFolder(name) {
    try {
        await window.api.post(apiPath("/lxmf/folders"), { name });
        await getFolders();
        ToastUtils.success(t("messages.folder_created"));
    } catch {
        ToastUtils.error(t("messages.failed_create_folder"));
    }
}

async function onRenameFolder({ id, name }) {
    try {
        await window.api.patch(apiPath(`/lxmf/folders/${id}`), { name });
        await getFolders();
        ToastUtils.success(t("messages.folder_renamed"));
    } catch {
        ToastUtils.error(t("messages.failed_rename_folder"));
    }
}

async function onDeleteFolder(id) {
    try {
        await window.api.delete(apiPath(`/lxmf/folders/${id}`));
        if (selectedFolderId.value === id) {
            selectedFolderId.value = null;
            persistSelectedFolder();
        }
        await getFolders();
        await getConversations();
        ToastUtils.success(t("messages.folder_deleted"));
    } catch {
        ToastUtils.error(t("messages.failed_delete_folder"));
    }
}

async function onMoveToFolder({ peer_hashes, folder_id }) {
    try {
        // Treat 0 as null (Uncategorized) for the backend
        const targetFolderId = folder_id === 0 ? null : folder_id;
        await window.api.post(apiPath("/lxmf/conversations/move-to-folder"), {
            peer_hashes,
            folder_id: targetFolderId,
        });
        await getConversations();
        ToastUtils.success(t("messages.moved_to_folder"));
    } catch {
        ToastUtils.error(t("messages.failed_move_folder"));
    }
}

async function onBulkMarkAsRead(destination_hashes) {
    try {
        await window.api.post(apiPath("/lxmf/conversations/bulk-mark-as-read"), {
            destination_hashes,
        });
        GlobalEmitter.emit(EMITTER_EVENTS.NOTIFICATIONS_CHANGED);
        for (const h of destination_hashes || []) {
            NotificationUtils.clearMessageNotifications(h);
        }
        await getConversations();
        ToastUtils.success(t("messages.marked_read"));
    } catch {
        ToastUtils.error(t("messages.failed_mark_read"));
    }
}

async function onMarkAllAsRead() {
    try {
        await window.api.post(apiPath("/lxmf/conversations/bulk-mark-as-read"), {
            mark_all: true,
        });
        GlobalEmitter.emit(EMITTER_EVENTS.NOTIFICATIONS_CHANGED);
        NotificationUtils.clearAllMessageNotifications();
        await messagesStaticMethodsBridge.getConversations();
        ToastUtils.success(t("messages.marked_all_read"));
    } catch {
        ToastUtils.error(t("messages.failed_mark_read"));
    }
}

async function onBulkDelete(destination_hashes) {
    try {
        const confirmed = await DialogUtils.confirm(
            t("messages.delete_conversations_confirm"),
            t("messages.delete_conversations_title")
        );
        if (!confirmed) return;

        await window.api.post(apiPath("/lxmf/conversations/bulk-delete"), {
            destination_hashes,
        });
        await getConversations();
        ToastUtils.success(t("messages.conversations_deleted"));
    } catch {
        ToastUtils.error(t("messages.failed_delete_conversations"));
    }
}

async function onExportFolders() {
    try {
        const response = await window.api.get(apiPath("/lxmf/folders/export"));
        const data = JSON.stringify(response.data, null, 2);
        const blob = new Blob([data], { type: "application/json" });
        await DownloadUtils.downloadFile(`meshchatx-folders-${new Date().toISOString().slice(0, 10)}.json`, blob);
    } catch {
        ToastUtils.error(t("messages.failed_export_folders"));
    }
}

function onImportFolders() {
    const input = foldersImportInputRef.value;
    if (input && typeof input.click === "function") {
        input.click();
    }
}

async function onMessagesImported() {
    await getConversations();
}

function onFoldersImportFileSelected(event) {
    const target = event.target;
    const file = target.files?.[0];
    target.value = "";
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (re) => {
        try {
            const data = JSON.parse(re.target.result);
            await window.api.post(apiPath("/lxmf/folders/import"), data);
            await getFolders();
            await getConversations();
            ToastUtils.success(t("messages.folders_imported"));
        } catch {
            ToastUtils.error(t("messages.failed_import_folders"));
        }
    };
    reader.readAsText(file);
}

function onFolderClick(folderId) {
    selectedFolderId.value = folderId;
    persistSelectedFolder();
    requestConversationsRefresh();
}

async function loadMoreConversations() {
    if (isLoadingMore.value || !hasMoreConversations.value) return;
    isLoadingMore.value = true;
    await getConversations(true);
}

function buildConversationQueryParams() {
    const params = {};
    if (conversationSearchTerm.value && conversationSearchTerm.value.trim() !== "") {
        params.search = conversationSearchTerm.value.trim();
    }
    if (filterUnreadOnly.value) {
        params.filter_unread = true;
    }
    if (filterFailedOnly.value) {
        params.filter_failed = true;
    }
    if (filterHasAttachmentsOnly.value) {
        params.filter_has_attachments = true;
    }
    if (selectedFolderId.value !== null) {
        params.folder_id = selectedFolderId.value;
    }
    return params;
}

function updatePeerFromAnnounce(announce) {
    const existing = peers.value[announce.destination_hash] || {};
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
    peers.value[announce.destination_hash] = merged;
    applyAnnouncedNameToOpenSurfaces(announce.destination_hash, merged.display_name);
}

function sameDestinationHash(a, b) {
    if (!a || !b) {
        return false;
    }
    if (a === b) {
        return true;
    }
    const left = Utils.normalizeMeshchatHashHex(a);
    const right = Utils.normalizeMeshchatHashHex(b);
    return Boolean(left) && left === right;
}

function preferKnownDisplayName(current, incoming) {
    const incomingAnonymous = !incoming || incoming === "Anonymous Peer";
    const currentKnown = current && current !== "Anonymous Peer";
    if (incomingAnonymous && currentKnown) {
        return current;
    }
    return incoming || current || "Anonymous Peer";
}

function syncOpenPaneIdentity() {
    for (const pane of panes.value || []) {
        const peer = pane?.peer;
        if (!peer?.destination_hash) {
            continue;
        }
        const conversation = (conversations.value || []).find((row) =>
            sameDestinationHash(row?.destination_hash, peer.destination_hash)
        );
        if (!conversation) {
            continue;
        }
        const nextName = preferKnownDisplayName(peer.display_name, conversation.display_name);
        const nextCustom = conversation.custom_display_name ?? peer.custom_display_name ?? null;
        const nameSame = (peer.display_name || "") === (nextName || "");
        const customSame = (peer.custom_display_name ?? null) === (nextCustom ?? null);
        if (nameSame && customSame) {
            continue;
        }
        applyToPanePeers(peer.destination_hash, {
            display_name: nextName,
            custom_display_name: nextCustom,
        });
    }
}

function applyAnnouncedNameToOpenSurfaces(destinationHash, displayName) {
    if (!destinationHash || !displayName || displayName === "Anonymous Peer") {
        return;
    }
    for (const conversation of conversations.value || []) {
        if (!sameDestinationHash(conversation?.destination_hash, destinationHash)) {
            continue;
        }
        if (conversation.custom_display_name) {
            continue;
        }
        if (conversation.display_name !== displayName) {
            conversation.display_name = displayName;
        }
    }
    for (const pane of panes.value || []) {
        const peer = pane?.peer;
        if (!peer || !sameDestinationHash(peer.destination_hash, destinationHash)) {
            continue;
        }
        if (peer.display_name === displayName) {
            continue;
        }
        applyToPanePeers(peer.destination_hash, { display_name: displayName });
    }
}

function onUpdatePeerTracking({ destination_hash, is_tracking }) {
    if (peers.value[destination_hash]) {
        peers.value[destination_hash].is_tracking = is_tracking;
    }
    applyToPanePeers(destination_hash, { is_tracking });
}

function onPeerClick(peer) {
    // update selected peer
    selectedPeer.value = peer;

    // update current route
    const routeName = isPopoutMode.value ? "messages-popout" : "messages";
    const routeOptions = {
        name: routeName,
        params: {
            destinationHash: peer.destination_hash,
        },
    };
    if (!isPopoutMode.value && resolveRoute()?.query) {
        routeOptions.query = { ...resolveRoute().query };
    }
    resolveRouter().replace(routeOptions);
}

function onConversationHover(conversation) {
    const hash = conversation?.destination_hash;
    if (!hash || panes.value?.some((p) => p?.peer?.destination_hash === hash)) {
        return;
    }
    prefetchConversationFirstPage(window.api, hash, CONVERSATION_MESSAGES_PAGE_SIZE);
}

function onConversationClick(conversation) {
    // object must stay compatible with format of peers
    onPeerClick(conversation);

    // mark conversation as read in the pane that now displays it
    const viewer = paneViewers?.[focusedPaneId.value];
    viewer?.markConversationAsRead?.(conversation);
}

function dismissUnreadForVisiblePanes({ force = false } = {}) {
    const seen = new Set();
    for (const pane of panes.value || []) {
        const normalized = Utils.normalizeMeshchatHashHex(pane?.peer?.destination_hash || "");
        if (!normalized || seen.has(normalized)) {
            continue;
        }
        seen.add(normalized);
        const conversation =
            conversations.value.find((c) => Utils.normalizeMeshchatHashHex(c.destination_hash) === normalized) ||
            pane.peer;
        if (!force && conversation?.is_unread !== true) {
            continue;
        }
        messagesStaticMethodsBridge.dismissUnreadForOpenDestination(normalized);
    }
}

function dismissUnreadForOpenDestination(destinationHash) {
    const normalized = Utils.normalizeMeshchatHashHex(destinationHash || "");
    if (!normalized) {
        return;
    }
    const conversation =
        conversations.value.find((c) => Utils.normalizeMeshchatHashHex(c.destination_hash) === normalized) ||
        panes.value?.find((p) => Utils.normalizeMeshchatHashHex(p?.peer?.destination_hash) === normalized)?.peer ||
        selectedPeer.value;
    if (!conversation) {
        return;
    }
    const viewer =
        paneViewers?.[focusedPaneId.value] || Object.values(paneViewers || {}).find((v) => v?.markConversationAsRead);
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
}

function onCloseConversationViewer() {
    // clear selected peer
    selectedPeer.value = null;

    if (isPopoutMode.value) {
        window.close();
        return;
    }

    // update current route
    const routeName = isPopoutMode.value ? "messages-popout" : "messages";
    const routeOptions = { name: routeName };
    if (!isPopoutMode.value && resolveRoute()?.query) {
        routeOptions.query = { ...resolveRoute().query };
    }
    resolveRouter().replace(routeOptions);
}

function registerPaneViewer(paneId, instance) {
    if (!paneViewers) {
        paneViewers = {};
    }
    if (instance) {
        paneViewers[paneId] = instance;
    } else {
        delete paneViewers[paneId];
    }
}

function peerFromDestinationHash(destinationHash) {
    const conversation = conversations.value.find((c) => c.destination_hash === destinationHash);
    if (conversation) {
        return conversation;
    }
    const peer = peers.value[destinationHash];
    if (peer) {
        return peer;
    }
    return {
        destination_hash: destinationHash,
        display_name: "Anonymous Peer",
        custom_display_name: null,
    };
}

function syncRouteToFocusedPane() {
    const peer = selectedPeer.value;
    const routeName = isPopoutMode.value ? "messages-popout" : "messages";
    const routeOptions = { name: routeName };
    if (peer?.destination_hash) {
        routeOptions.params = { destinationHash: peer.destination_hash };
    }
    if (!isPopoutMode.value && resolveRoute()?.query) {
        routeOptions.query = { ...resolveRoute().query };
    }
    resolveRouter().replace(routeOptions);
}

function requestConversationsRefresh() {
    if (conversationRefreshTimeout.value) {
        clearTimeout(conversationRefreshTimeout.value);
    }
    // An empty list plus a pending refresh would flash the empty
    // state for the debounce window, so mark it loading now.
    if (conversations.value.length === 0) {
        isLoadingConversations.value = true;
    }
    conversationRefreshTimeout.value = setTimeout(() => {
        getConversations();
    }, 250);
}

function onConversationSearchChanged(term) {
    conversationSearchTerm.value = term;
    requestConversationsRefresh();
}

function onConversationFilterChanged(filterKey) {
    if (filterKey === "unread") {
        filterUnreadOnly.value = !filterUnreadOnly.value;
    } else if (filterKey === "failed") {
        filterFailedOnly.value = !filterFailedOnly.value;
    } else if (filterKey === "attachments") {
        filterHasAttachmentsOnly.value = !filterHasAttachmentsOnly.value;
    }
    requestConversationsRefresh();
}

function onPeersSearchChanged(term) {
    peersSearchTerm.value = term;
    isSearchingAnnounces.value = true;
    if (peersRefreshTimeout.value) {
        clearTimeout(peersRefreshTimeout.value);
    }
    peersRefreshTimeout.value = setTimeout(() => {
        getLxmfDeliveryAnnounces();
    }, 500);
}

function openIngestPaperMessageModal() {
    ingestUri.value = "";
    isIngestModalOpen.value = true;
}

function openIngestScannerModal() {
    isIngestScannerModalOpen.value = true;
}

function onIngestQrScanned(qr) {
    if (!/^lxm(a|f)?:\/\//i.test(qr)) {
        // Keep the scanner open so the user can try another code;
        // the dialog dedupes repeat scans of the same payload.
        ToastUtils.error(t("messages.invalid_qr_uri"));
        return;
    }
    ingestUri.value = qr;
    isIngestScannerModalOpen.value = false;
    ingestPaperMessage();
}

async function pasteFromClipboard() {
    try {
        ingestUri.value = await navigator.clipboard.readText();
    } catch {
        ToastUtils.error(t("messages.failed_read_clipboard"));
    }
}

async function ingestPaperMessage() {
    if (!ingestUri.value) return;

    try {
        const sent = WebSocketConnection.send(
            JSON.stringify({
                type: "lxm.ingest_uri",
                uri: ingestUri.value,
            })
        );
        if (!sent) {
            ToastUtils.error(t("messages.failed_send_ingest"));
            return;
        }
        isIngestModalOpen.value = false;
    } catch {
        ToastUtils.error(t("messages.failed_send_ingest"));
    }
}

function getHashPopoutValue() {
    const hash = window.location.hash || "";
    const match = hash.match(/popout=([^&]+)/);
    return match ? decodeURIComponent(match[1]) : null;
}

function onWindowResize() {
    windowWidth.value = window.innerWidth;
}

function openMobileCompose() {
    mobileComposeAddress.value = "";
    isMobileComposeModalOpen.value = true;
}

function resetMobileComposeState() {
    nearbyPeersAbortController.value?.abort();
    nearbyPeersAbortController.value = null;
    nearbyPeers.value = [];
    isLoadingNearbyPeers.value = false;
    mobileComposeAddress.value = "";
    // isMobileComposeSubmitting is owned by submitMobileCompose's
    // finally block; clearing it here would reopen the double-submit
    // window while onComposeNewMessage is still in flight.
}

async function loadNearbyPeers() {
    nearbyPeersAbortController.value?.abort();
    nearbyPeersAbortController.value = new AbortController();
    const myController = nearbyPeersAbortController.value;
    isLoadingNearbyPeers.value = true;
    nearbyPeers.value = [];
    try {
        const response = await announcesApi.listNearbyPeers({
            params: { limit: 20 },
            signal: myController.signal,
        });
        if (nearbyPeersAbortController.value !== myController) {
            return;
        }
        nearbyPeers.value = response?.data?.peers || [];
    } catch (e) {
        if (window.api.isCancel?.(e)) {
            return;
        }
        console.log(e);
        if (nearbyPeersAbortController.value === myController) {
            nearbyPeers.value = [];
        }
    } finally {
        if (nearbyPeersAbortController.value === myController) {
            isLoadingNearbyPeers.value = false;
        }
    }
}

function nearbyPeerHopsLabel(peer) {
    const hops = peer?.hops;
    if (hops == null || hops === 128) {
        return t("tools.propagation_nodes.unknown_hops");
    }
    if (hops === 0 || hops === 1) {
        return t("messages.direct");
    }
    return t("messages.hops", { count: hops });
}

function fillMobileComposeAddress(destinationHash) {
    const normalized = Utils.normalizeMeshchatHashHex(destinationHash || "");
    if (normalized.length !== 32) {
        return;
    }
    mobileComposeAddress.value = normalized;
    nextTick(() => {
        mobileComposeAddressInputRef.value?.focus();
    });
}

function extractComposeAddressFromScan(input) {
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
}

function onMobileComposeQrScanned(qr) {
    const hash = extractComposeAddressFromScan(qr);
    if (!hash) {
        // Keep the scanner open so the user can try another code.
        ToastUtils.error(t("messages.invalid_lxmf_qr"));
        return;
    }
    mobileComposeAddress.value = hash;
    isMobileComposeScannerOpen.value = false;
}

function openIngestFromMobileCompose() {
    isMobileComposeModalOpen.value = false;
    openIngestPaperMessageModal();
}

function showMyQrFromMobileCompose() {
    isMobileComposeModalOpen.value = false;
    GlobalEmitter.emit("open-lxmf-qr");
}

async function submitMobileCompose() {
    const raw = mobileComposeAddress.value.trim();
    if (!raw || isMobileComposeSubmitting.value) {
        return;
    }
    const normalized = Utils.normalizeMeshchatHashHex(raw);
    if (normalized.length !== 32) {
        // Stay in the modal so the user can fix the address.
        DialogUtils.alert(t("common.invalid_address"));
        return;
    }
    isMobileComposeSubmitting.value = true;
    isMobileComposeModalOpen.value = false;
    mobileComposeAddress.value = "";
    try {
        await messagesStaticMethodsBridge.onComposeNewMessage(normalized);
    } finally {
        isMobileComposeSubmitting.value = false;
    }
}

const {
    panes,
    focusedPaneId,
    paneFlex,
    resizingPaneIds,
    dragOverPaneId,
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
    restorePanes,
    persistPanes,
    syncOpenDestinationHashes,
    applyToPanePeers,
    focusPane,
    addPane,
    paneFlexValue,
    startPaneResize,
    onPaneResizeMove,
    endPaneResize,
    resetPaneSizes,
    teardownPaneResize,
    onPaneDragOver,
    onPaneDragLeave,
    onPaneDrop,
    onAddZoneDragOver,
    onAddZoneDragLeave,
    onAddZoneDrop,
    onPaneClose,
    onPanePeerUpdate,
    onConversationDragStart,
    onConversationDragEnd,
    teardownConversationDragWatch,
    setupPaneViewportWatchers,
    teardownPaneViewportWatchers,
    openPeerInSplit,
} = useMessagePanes({
    isPopoutMode: () => isPopoutMode.value,
    getConfig: () => config.value,
    peerFromDestinationHash,
    onPeerClick,
    getPaneViewers: () => paneViewers,
    onCloseConversationViewer,
    syncRouteToFocusedPane,
});

function initMessagesPageCreated() {
    paneViewers = {};
    restorePanes(props.destinationHash);
    syncOpenDestinationHashes();
}

watch(messagesListSidebarCollapsed, (collapsed) => {
    saveFeatureSidebarCollapsed("messages", collapsed);
});

watch(isMobileComposeModalOpen, (open) => {
    if (open) {
        loadNearbyPeers();
    } else {
        resetMobileComposeState();
    }
});

watch(
    conversations,
    () => {
        messagesStaticMethodsBridge.syncUnreadCount();
    },
    { deep: true }
);

watch(
    () => props.destinationHash,
    (newHash) => {
        if (!newHash) {
            return;
        }
        isMobileComposeModalOpen.value = false;
        // Avoid a redundant reload when the route change originates from selecting a
        // conversation/peer in this page. The focused pane already shows that peer, so
        // re-running onComposeNewMessage would set selectedPeer to a different object
        // reference for the same hash and re-trigger a full message reload (visible flash).
        const currentHash = selectedPeer.value?.destination_hash;
        const normalizedNew = Utils.normalizeMeshchatHashHex(newHash);
        if (currentHash && Utils.normalizeMeshchatHashHex(currentHash) === normalizedNew) {
            // Still dismiss unread / nav badge when the chat is already open.
            messagesStaticMethodsBridge.dismissUnreadForOpenDestination(normalizedNew);
            return;
        }
        messagesStaticMethodsBridge.onComposeNewMessage(newHash);
    }
);

onMounted(() => {
    initMessagesPageCreated();
    setupPaneViewportWatchers();
    if (typeof window !== "undefined") {
        window.addEventListener("resize", onWindowResize, { passive: true });
    }

    // listen for websocket events
    onWsEvent(WS_EVENTS.CONFIG, onConfigEvent);
    onWsEvent(WS_EVENTS.ANNOUNCE, onAnnounceEvent);
    onWsEvent(WS_EVENTS.LXMF_DELIVERY, onLxmfDeliveryEvent);
    onWsEvent(WS_EVENTS.LXMF_MESSAGE_CREATED, onLxmfMessageCreatedEvent);
    onWsEvent(WS_EVENTS.LXMF_MESSAGE_STATE_UPDATED, onLxmfMessageStateUpdatedEvent);
    onWsEvent(WS_EVENTS.LXMF_TELEMETRY, onLxmfTelemetryEvent);
    onWsEvent(WS_EVENTS.LXM_INGEST_URI_RESULT, onLxmIngestUriResultEvent);
    GlobalEmitter.on(EMITTER_EVENTS.COMPOSE_NEW_MESSAGE, onComposeNewMessage);
    GlobalEmitter.on(EMITTER_EVENTS.REFRESH_CONVERSATIONS, requestConversationsRefresh);
    GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, requestConversationsRefresh);
    GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, refreshAnnouncesSilently);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);

    _stopIdentityReadyLoads = runWhenIdentityHttpReady(() => {
        getConfig();
        getConversations();
        loadConversationPins();
        getFolders();
    });

    // Poll while visible. WS refresh-conversations covers most live updates.
    startConversationsPollInterval();
    _liveTransportReadyWatch = watch(
        () => useNetworkStore().liveTransportReady,
        () => {
            startConversationsPollInterval();
        }
    );

    _messagesVis = { hidden: documentIsHidden() };
    _messagesResume = { last: null };
    _onConversationsVisibility = () => {
        const edge = noteVisibilityEdge(_messagesVis, documentIsHidden());
        if (!edge.changed) {
            return;
        }
        if (edge.becameHidden) {
            if (reloadInterval.value) {
                clearInterval(reloadInterval.value);
                reloadInterval.value = null;
            }
            return;
        }
        startConversationsPollInterval();
        if (!takeVisibleResume(_messagesResume)) {
            return;
        }
        requestConversationsRefresh();
        refreshAnnouncesSilently();
    };
    if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", _onConversationsVisibility);
    }

    // compose message if a destination hash was provided on page load
    if (props.destinationHash) {
        messagesStaticMethodsBridge.onComposeNewMessage(props.destinationHash);
    } else if (selectedPeer.value?.destination_hash) {
        // Nav to /messages with no hash still restores the last open pane from storage.
        // Force-dismiss unread so returning from another page clears badges/notifications.
        messagesStaticMethodsBridge.dismissUnreadForVisiblePanes({ force: true });
        syncRouteToFocusedPane();
    }
});

onBeforeUnmount(() => {
    clearInterval(reloadInterval.value);
    if (typeof _liveTransportReadyWatch === "function") {
        _liveTransportReadyWatch();
        _liveTransportReadyWatch = null;
    }
    clearTimeout(conversationRefreshTimeout.value);
    clearTimeout(peersRefreshTimeout.value);
    if (typeof _stopIdentityReadyLoads === "function") {
        _stopIdentityReadyLoads();
        _stopIdentityReadyLoads = null;
    }
    if (_onConversationsVisibility && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", _onConversationsVisibility);
    }
    conversationsAbortController.value?.abort();
    announcesAbortController.value?.abort();
    nearbyPeersAbortController.value?.abort();
    isIngestScannerModalOpen.value = false;
    if (typeof window !== "undefined") {
        window.removeEventListener("resize", onWindowResize);
    }
    teardownPaneViewportWatchers();
    teardownPaneResize();
    teardownConversationDragWatch();
    setOpenDestinationHashes([]);

    // stop listening for websocket events
    offWsEvent(WS_EVENTS.CONFIG, onConfigEvent);
    offWsEvent(WS_EVENTS.ANNOUNCE, onAnnounceEvent);
    offWsEvent(WS_EVENTS.LXMF_DELIVERY, onLxmfDeliveryEvent);
    offWsEvent(WS_EVENTS.LXMF_MESSAGE_CREATED, onLxmfMessageCreatedEvent);
    offWsEvent(WS_EVENTS.LXMF_MESSAGE_STATE_UPDATED, onLxmfMessageStateUpdatedEvent);
    offWsEvent(WS_EVENTS.LXMF_TELEMETRY, onLxmfTelemetryEvent);
    offWsEvent(WS_EVENTS.LXM_INGEST_URI_RESULT, onLxmIngestUriResultEvent);
    GlobalEmitter.off(EMITTER_EVENTS.COMPOSE_NEW_MESSAGE, onComposeNewMessage);
    GlobalEmitter.off(EMITTER_EVENTS.REFRESH_CONVERSATIONS, requestConversationsRefresh);
    GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, requestConversationsRefresh);
    GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, refreshAnnouncesSilently);
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
});

messagesMethodImplBridge.dismissUnreadForVisiblePanes = dismissUnreadForVisiblePanes;
messagesMethodImplBridge.dismissUnreadForOpenDestination = dismissUnreadForOpenDestination;
messagesMethodImplBridge.syncUnreadCount = syncUnreadCount;
messagesMethodImplBridge.onComposeNewMessage = onComposeNewMessage;
messagesMethodImplBridge.getConversations = getConversations;

defineExpose({
    config,
    conversations,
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
