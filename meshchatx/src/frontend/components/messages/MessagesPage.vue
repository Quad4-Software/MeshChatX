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
import { computed, getCurrentInstance, ref, watch, onMounted, onBeforeUnmount, nextTick } from "vue";
import { useRouter, useRoute } from "vue-router";
import { useTranslateUi } from "../../js/localeLoader.js";
import {
    messagesPageStaticMethods as messagesStaticMethodsBridge,
    messagesPageMethodImpl as messagesMethodImplBridge,
} from "../../js/messages/messagesPageBridge.js";
import { useNetworkStore } from "../../js/stores/networkStore";
import { useConfigStore } from "../../js/stores/configStore";
import { useUnreadStore } from "../../js/stores/unreadStore";
import WebSocketConnection from "../../js/WebSocketConnection";
import Utils from "../../js/Utils";
import MessagesSidebar from "./MessagesSidebar.vue";
import MessagesPanesContainer from "./MessagesPanesContainer.vue";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";

function snapshotGlobalConfig() {
    return useConfigStore().config && typeof useConfigStore().config === "object" ? { ...useConfigStore().config } : {};
}
import DialogUtils from "../../js/DialogUtils";
import GlobalEmitter from "../../js/GlobalEmitter";
import ToastUtils from "../../js/ToastUtils";
import NotificationUtils from "../../js/NotificationUtils";
import { setOpenDestinationHashes } from "../../js/activeConversationStore.js";
import { isCameraSupported } from "../../js/qrScannerUtils";
import { countUnreadConversations } from "../../js/lxmfConversationListSync";
import { loadFeatureSidebarCollapsed, saveFeatureSidebarCollapsed } from "../../js/browserLayoutStore";
import { runWhenIdentityHttpReady } from "../../js/identityHttpReady.js";
import { prefetchConversationFirstPage } from "../../js/conversationPrefetch.js";
import { apiPath, EMITTER_EVENTS, WS_EVENTS } from "../../js/constants";
import { documentIsHidden, noteVisibilityEdge, takeVisibleResume } from "../../js/idlePower.js";
import * as announcesApi from "../../js/api/announces.js";
import { CONVERSATION_MESSAGES_PAGE_SIZE } from "./conversationDisplayGroups.js";
import { extractComposeAddressFromScan } from "./messagesComposeScan.js";
import { getHashPopoutValue } from "./messagesPopout.js";
import { useMessagePanes } from "../../js/messages/useMessagePanes.js";
import { capMessagesPeersMap, useMessageListData } from "../../js/messages/useMessageListData.js";
import {
    sameDestinationHash,
    preferKnownDisplayName,
    dropCachedConversationFirstPage,
} from "../../js/messages/messagesPageFormat.js";
import AppModal from "../AppModal.vue";
import QrScannerDialog from "../QrScannerDialog.vue";
import MessagesIngestPaperModal from "./MessagesIngestPaperModal.vue";
import MessagesNearbyPeers from "./MessagesNearbyPeers.vue";
import MessagesMobileComposeActions from "./MessagesMobileComposeActions.vue";
import MessagesMobileComposeButton from "./MessagesMobileComposeButton.vue";
import MessagesMobileComposeHint from "./MessagesMobileComposeHint.vue";
import MessagesMobileComposeLabel from "./MessagesMobileComposeLabel.vue";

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
const messagesFetchGeneration = ref(0);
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
    const shouldRefetchAnnounces = announcesLoaded.value;
    messagesFetchGeneration.value += 1;
    conversationsAbortController.value?.abort();
    announcesAbortController.value?.abort();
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
    peers.value = {};
    announcesLoaded.value = false;
    folders.value = [];
    pinnedPeerHashes.value = [];
    selectedFolderId.value = null;
    markSkipSelectedFolderRestore();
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
    if (shouldRefetchAnnounces) {
        onAnnouncesTabActivated();
    }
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
    const generation = messagesFetchGeneration.value;
    try {
        const response = await window.api.get(apiPath("/config"));
        if (generation !== messagesFetchGeneration.value) {
            return;
        }
        const next = response.data?.config;
        if (next && typeof next === "object") {
            useConfigStore().mergeConfig(next);
            config.value = next;
        }
    } catch (e) {
        if (generation !== messagesFetchGeneration.value) {
            return;
        }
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
    capMessagesPeersMap(peers.value);
    applyAnnouncedNameToOpenSurfaces(announce.destination_hash, merged.display_name);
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

const {
    getLxmfDeliveryAnnounces,
    refreshAnnouncesSilently,
    loadMoreAnnounces,
    getLxmfDeliveryAnnounce,
    getConversations,
    loadConversationPins,
    onToggleConversationPin,
    onOutboundComposeEnqueued,
    onOutboundMessageCreated,
    onOutboundMessageStateUpdated,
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
    markSkipSelectedFolderRestore,
    resolvePeerDisplayName,
} = useMessageListData({
    announcesLoaded,
    announcesAbortController,
    isSearchingAnnounces,
    peers,
    pageSize,
    peersSearchTerm,
    totalPeersCount,
    hasMoreAnnounces,
    isLoadingMoreAnnounces,
    conversationsAbortController,
    conversations,
    isLoadingConversations,
    conversationListSignature,
    hasLoadedConversations,
    hasMoreConversations,
    isLoadingMore,
    pinnedPeerHashes,
    config,
    folders,
    selectedFolderId,
    foldersImportInputRef,
    panes,
    selectedPeer,
    updatePeerFromAnnounce,
    buildConversationQueryParams,
    syncOpenPaneIdentity,
    requestConversationsRefresh,
    t,
    getMessagesFetchGeneration: () => messagesFetchGeneration.value,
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
    () =>
        (conversations.value || [])
            .map((conversation) => `${conversation?.destination_hash || ""}:${conversation?.is_unread ? "1" : "0"}`)
            .join("\u241e"),
    () => {
        messagesStaticMethodsBridge.syncUnreadCount();
    }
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
