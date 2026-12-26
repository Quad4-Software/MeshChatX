<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div ref="nomadPageRoot" class="flex flex-1 min-w-0 h-full overflow-hidden">
        <!-- nomadnetwork sidebar -->
        <NomadNetworkSidebar
            v-if="!isPopoutMode"
            :class="{ 'hidden sm:flex': selectedNode }"
            :collapsed="nomadNetworkSidebarCollapsed"
            :nodes="nodes"
            :favourites="favourites"
            :selected-destination-hash="selectedNode?.destination_hash || ''"
            :nodes-search-term="nodesSearchTerm"
            :total-nodes-count="totalNodesCount"
            :is-loading-more-nodes="isLoadingMoreNodes"
            :is-searching-nodes="isSearchingNodes"
            :has-more-nodes="hasMoreNodes"
            @node-click="onNodeClick"
            @rename-favourite="onRenameFavourite"
            @remove-favourite="onRemoveFavourite"
            @add-favourite="addFavourite"
            @toggle-identify-on-connect="toggleIdentifyOnConnect"
            @bulk-remove-favourites="onBulkRemoveFavourites"
            @bulk-add-favourites="onBulkAddFavouritesFromAnnounces"
            @nodes-search-changed="onNodesSearchChanged"
            @navigate-url="onNodePageUrlClick"
            @load-more-nodes="loadMoreNodes"
            @toggle-collapse="nomadNetworkSidebarCollapsed = !nomadNetworkSidebarCollapsed"
        />

        <div
            class="flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas"
            :class="selectedNode ? 'flex' : 'hidden sm:flex'"
        >
            <!-- node -->
            <NomadNodeViewer
                v-if="selectedNode"
                ref="nomadNodeViewerRef"
                v-model:selected-node-image-loading-policy="selectedNodeImageLoadingPolicy"
                v-model:node-page-path-url-input="nodePagePathUrlInput"
                :is-selected-node-blocked="isSelectedNodeBlocked"
                :is-private="isPrivate"
                :selected-node="selectedNode"
                :is-favourite="isFavourite"
                :remove-favourite="removeFavourite"
                :add-favourite="addFavourite"
                :format-destination-hash="formatDestinationHash"
                :copy-selected-node-address="copySelectedNodeAddress"
                :selected-node-path="selectedNodePath"
                :on-destination-path-click="onDestinationPathClick"
                :navbar-page-stats="navbarPageStats"
                :nomad-browser-renderer-chip="nomadBrowserRendererChip"
                :is-loading-node-page="isLoadingNodePage"
                :micron-parser-go-repo-url="micronParserGoRepoUrl"
                :show-micron-renderer-in-mobile-menu="showMicronRendererInMobileMenu"
                :config-store="configStore"
                :apply-nomad-micron-default-engine="applyNomadMicronDefaultEngine"
                :page-archives="pageArchives"
                :node-page-content="nodePageContent"
                :toggle-archive-dropdown="toggleArchiveDropdown"
                :selected-node-identifies-on-connect="selectedNodeIdentifiesOnConnect"
                :toggle-identify-on-connect="toggleIdentifyOnConnect"
                :selected-node-images-auto-load="selectedNodeImagesAutoLoad"
                :selected-node-image-policy-label="selectedNodeImagePolicyLabel"
                :image-policy-options="imagePolicyOptions"
                :open-nomad-page-translation="openNomadPageTranslation"
                :open-nomadnet-popout="openNomadnetPopout"
                :on-close-node-viewer="onCloseNodeViewer"
                :reload-node-page="reloadNodePage"
                :toggle-node-page-source="toggleNodePageSource"
                :run-path-finder-quick-request="runPathFinderQuickRequest"
                :run-path-finder-force-find="runPathFinderForceFind"
                :run-path-finder-drop-and-request="runPathFinderDropAndRequest"
                :is-showing-node-page-source="isShowingNodePageSource"
                :default-node-page-path="defaultNodePagePath"
                :node-page-path-history="nodePagePathHistory"
                :load-previous-node-page="loadPreviousNodePage"
                :on-node-page-url-click="onNodePageUrlClick"
                :nomad-display-mode="nomadDisplayMode"
                :toggle-nomad-display-mode="toggleNomadDisplayMode"
                :embedded="embedded"
                :pathfinder-in-progress="pathfinderInProgress"
                :has-archives-for-current-page="hasArchivesForCurrentPage"
                :load-latest-archive-snapshot="loadLatestArchiveSnapshot"
                :load-node-page="loadNodePage"
                :is-archive-dropdown-open="isArchiveDropdownOpen"
                :archive-dropdown-style="archiveDropdownStyle"
                :format-date="formatDate"
                :manual-archive="manualArchive"
                :load-archived-page="loadArchivedPage"
                :node-container-overflow-class="nodeContainerOverflowClass"
                :nomad-rendered-shell-full-bleed="nomadRenderedShellFullBleed"
                :node-container-shell-style="nodeContainerShellStyle"
                :nomad-shell-dark="nomadShellDark"
                :on-element-click="onElementClick"
                :on-page-context-menu="onPageContextMenu"
                :on-node-container-touch-start="onNodeContainerTouchStart"
                :on-node-container-touch-move="onNodeContainerTouchMove"
                :on-node-container-touch-end="onNodeContainerTouchEnd"
                :on-node-container-touch-cancel="onNodeContainerTouchCancel"
                :nav-pull-distance="navPullDistance"
                :nav-swipe-back-distance="navSwipeBackDistance"
                :is-showing-archived-version="isShowingArchivedVersion"
                :archived-at="archivedAt"
                :show-page-busy-banner="showPageBusyBanner"
                :page-busy-banner-line="pageBusyBannerLine"
                :cancel-page-busy="cancelPageBusy"
                :show-cancelled-page-state="showCancelledPageState"
                :page-render-aborted="pageRenderAborted"
                :can-retry-crash-tab-render="canRetryCrashTabRender"
                :node-page-path="nodePagePath"
                :retry-crash-tab-render="retryCrashTabRender"
                :show-empty-page-state="showEmptyPageState"
                :show-crash-tab-host="showCrashTabHost"
                :crash-tab-page-content="crashTabPageContent"
                :page-partials="pagePartials"
                :nomad-render-options="nomadRenderOptions"
                :nomad-crash-tab-content-class="nomadCrashTabContentClass"
                :nomad-crash-tab-color="nomadCrashTabColor"
                :nomad-crash-tab-background="nomadCrashTabBackground"
                :is-active="isActive"
                :on-crash-tab-context-menu="onCrashTabContextMenu"
                :on-crash-tab-navigate="onCrashTabNavigate"
                :on-crash-tab-partials="onCrashTabPartials"
                :on-crash-tab-images="onCrashTabImages"
                :on-crash-tab-images-added="onCrashTabImagesAdded"
                :on-crash-tab-image-action="onCrashTabImageAction"
                :show-page-source="showPageSource"
                :on-crash-tab-hung="onCrashTabHung"
                :on-crash-tab-render-started="onCrashTabRenderStarted"
                :on-crash-tab-render-done="onCrashTabRenderDone"
                :on-crash-tab-aborted="onCrashTabAborted"
                :on-crash-tab-shell-background="onCrashTabShellBackground"
                :on-crash-tab-nav-gesture="onCrashTabNavGesture"
                :multiline-hint-visible="multilineHintVisible"
                :active-page-file-downloads="activePageFileDownloads"
                :download-eta-label="downloadEtaLabel"
                :cancel-nomad-download="cancelNomadDownload"
            />

            <NomadEmptyState
                v-else
                v-model:empty-nomad-url-input="emptyNomadUrlInput"
                :is-private="isPrivate"
                :on-node-page-url-click="onNodePageUrlClick"
            />
        </div>

        <NomadBrowserContextMenu
            v-if="!embedded"
            :show="standaloneContextMenu.show"
            :x="standaloneContextMenu.x"
            :y="standaloneContextMenu.y"
            :just-opened="standaloneContextMenu.justOpened"
            :has-active-page="standaloneContextHasActivePage"
            :can-favourite="!isPrivate && Boolean(selectedNode?.destination_hash)"
            :is-favourite="selectedNode ? isFavourite(selectedNode.destination_hash) : false"
            :can-download-page="standaloneContextCanDownloadPage"
            :show-tab-actions="false"
            @close="closeStandaloneContextMenu"
            @view-source="onStandaloneContextViewSource"
            @reload="onStandaloneContextReload"
            @favorite="onStandaloneContextFavorite"
            @download-page="onStandaloneContextDownloadPage"
        />
    </div>
</template>

<script setup>
import { useNetworkStore } from "../../js/stores/networkStore";
import { useConfigStore } from "../../js/stores/configStore";
import { useIdentityStore } from "../../js/stores/identityStore";
import LinkUtils from "../../js/LinkUtils";
import { handleRichHtmlLinkClick } from "../../js/NomadRichHtmlLinks.js";
import {
    renderNomadPageByPath,
    resolveNomadPageShellBackground,
    isolateNomadLinksInHtml,
} from "../../js/NomadPageRenderer";
import DialogUtils from "../../js/DialogUtils";
import { recordNomadVisit } from "../../js/nomadHistory";
import {
    afterHistoryRewind,
    captureHistoryPosition,
    shouldConsumeNomadBack,
} from "../../js/nomadnet/nomadHistoryBack.js";
import {
    appendDownloadChunk,
    consumeDownloadChunksAsBase64,
    consumeDownloadChunksAsText,
    detectNomadImageMimeFromBase64,
    formatDate,
    formatShortDuration,
    getLinkNavOptions,
    getNomadImageDataUrl,
    getNomadnetFileDownloadCallbackKey,
    getNomadnetPageDownloadCallbackKey,
    isFailedPageContent,
    nomadDownloadFileName,
} from "../../js/nomadnet/nomadPageFormat.js";
import WebSocketConnection from "../../js/WebSocketConnection";
import LiveTransport from "../../js/liveTransport.js";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import { apiPath, EMITTER_EVENTS, WS_EVENTS } from "../../js/constants";
import * as announcesApi from "../../js/api/announces.js";
import * as favouritesApi from "../../js/api/favourites.js";
import NomadNetworkSidebar from "./NomadNetworkSidebar.vue";
import NomadBrowserContextMenu from "./NomadBrowserContextMenu.vue";
import NomadDownloadsMenu from "./NomadDownloadsMenu.vue";
import NomadEmptyState from "./NomadEmptyState.vue";
import NomadNodeViewer from "./NomadNodeViewer.vue";
import {
    startNomadDownload,
    cancelNomadDownload,
    abandonNomadDownload,
    nomadDownloadsOwnsEvent,
    displayDownloadEta,
    formatDownloadEta,
} from "../../js/nomadnet/nomadDownloadsManager.js";
import Utils from "../../js/Utils";
import { formatDestinationHash, getNomadImageCacheKey } from "./nomadFormat.js";
import { NODE_PAGE_CACHE_MAX, NODE_PAGE_HISTORY_MAX } from "./nomadPageLimits.js";
import DownloadUtils from "../../js/DownloadUtils";
import AndroidDownloadBridge from "../../js/AndroidDownloadBridge";
import ToastUtils from "../../js/ToastUtils";
import { openAppContextMenuUnlessTextSelection } from "../../js/contextMenuUtils.js";
import { setNomadDisplayMode, NOMAD_DISPLAY_MODE_EVENT } from "../../js/nomadDisplayMode.js";
import { getDestinationPath, runDestinationPathFinder } from "../../js/reticulumPathfinding.js";
import DropDownMenuItem from "../DropDownMenuItem.vue";
import GlobalEmitter from "../../js/GlobalEmitter";
import { shouldPollKeepAliveEmbedded } from "../../js/keepAlivePoll.js";
import { documentIsHidden, nomadFavouritesPollMs, noteVisibilityEdge, takeVisibleResume } from "../../js/idlePower.js";
import { patchServerConfig } from "../../js/settings/settingsConfigService";
import {
    preloadNomadMicronWasm,
    invalidateNomadMicronWasmPreload,
    isMicronWasmBundled,
} from "../../js/MicronWasmLoader";
import { getEffectiveMicronWasmReleaseLabel, MICRON_WASM_OVERRIDE_CHANGED_EVENT } from "../../js/micronWasmVersion.js";
import ClickPopover from "../ClickPopover.vue";
import { saveFeatureSidebarCollapsed } from "../../js/browserLayoutStore";
import { createNomadPageState } from "./createNomadPageState.js";
import { isUnknownNodeDisplayName, resolveFavouriteUpsertDisplayName } from "../../js/nomadUnknownNodeName.js";
import { useNomadNodesList } from "../../js/nomadnet/useNomadNodesList.js";
import { useNomadDownloads } from "./useNomadDownloads.js";
import { useNomadPageContent } from "./useNomadPageContent.js";
import { useNomadNavigation } from "./useNomadNavigation.js";
import { useNomadPageComputeds } from "./useNomadPageComputeds.js";
import { buildNomadNetworkPageExpose } from "./nomadNetworkPageExpose.js";
import { useTranslateUi } from "../../js/localeLoader.js";
import {
    getCurrentInstance,
    inject,
    nextTick,
    onActivated,
    onBeforeUnmount,
    onDeactivated,
    onMounted,
    ref,
    toRefs,
    watch,
    watchEffect,
} from "vue";
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router";

defineOptions({
    name: "NomadNetworkPage",
});

const props = defineProps({
    destinationHash: { type: String, default: "" },
    embedded: { type: Boolean, default: false },
    tabsEnabled: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    isPrivate: { type: Boolean, default: false },
    initialPath: { type: String, default: null },
});
const emit = defineEmits(["navigate", "open-node", "close-tab"]);
const injectedNomadBrowserTabActions = inject("nomadBrowserTabActions", null);
const t = useTranslateUi();
const uiI18nRef = {
    get locale() {
        return getCurrentInstance()?.proxy?.$i18n?.locale ?? "en";
    },
};
const configStore = useConfigStore();

let exposedSetupState = null;
const isRouteActive = ref(true);
let _liveTransportReadyWatch = null;
let _nomadVis = { hidden: false };
let _nomadResume = { last: null };
let _nomadFavouritesVisibilityHandler = null;
let cancelHistoryRewind = null;

const instance = getCurrentInstance();
const emptyRoute = { name: "", params: {}, query: {}, meta: {}, fullPath: "" };
let injectedRouter;
let injectedRoute;
try {
    injectedRouter = useRouter();
} catch {
    injectedRouter = null;
}
try {
    injectedRoute = useRoute();
} catch {
    injectedRoute = null;
}

function currentRoute() {
    if (instance?.proxy?.$route != null) {
        return instance.proxy.$route;
    }
    return injectedRoute ?? emptyRoute;
}

function currentRouter() {
    const r = instance?.proxy?.$router ?? injectedRouter;
    if (r) {
        return r;
    }
    return {
        replace: () => Promise.resolve(),
        push: () => Promise.resolve(),
    };
}

const state = createNomadPageState();
const {
    reloadInterval,
    nodeDetailAbortController,
    nomadNetworkSidebarCollapsed,
    selectedNode,
    selectedNodePath,
    favourites,
    isLoadingNodePage,
    isShowingNodePageSource,
    nomadDisplayMode,
    nodePageRequestSequence,
    nodePagePath,
    nodePagePathUrlInput,
    emptyNomadUrlInput,
    nodePageContent,
    nodePageProgress,
    nodePageLoadPhase,
    pageLoadStartedAt,
    lastPageLoadDurationMs,
    lastPageContentBytes,
    nodePagePathHistory,
    historyPosition,
    nodePageCache,
    currentPageDownloadId,
    pendingNomadPageCancelWithoutId,
    pageRenderAborted,
    nomadRequestSeq,
    archiveDownloadSeq,
    pageDownloadIds,
    currentFileDownloadId,
    nomadnetPageDownloadCallbacks,
    nomadnetFileDownloadCallbacks,
    nomadPageDownloadChunkBuffers,
    nomadFileDownloadChunkBuffers,
    pageArchives,
    isArchiveDropdownOpen,
    archiveDropdownStyle,
    navTouchStartX,
    navTouchStartY,
    navTouchStartScrollTop,
    navSwipeEdgeActive,
    navSwipeBackDistance,
    navPullDistance,
    isLoadingArchives,
    hasArchivesForCurrentPage,
    isShowingArchivedVersion,
    archivedAt,
    isSelectedNodeBlocked,
    pagePartials,
    loadedPartialIds,
    partialIdsByKey,
    partialRefreshByKey,
    partialRefreshTimers,
    processPartialsRaf,
    crashTabPartials,
    crashTabImages,
    nomadImageCache,
    nomadImageDownloadCallbacks,
    nomadImagePerNodePolicies,
    isCrashTabRendering,
    multilineCleanup,
    multilineHintVisible,
    pathfinderInProgress,
    pendingLoadLatestArchive,
    nomadMicronWasmReady,
    micronWasmReleaseLabel,
    wasmBundled,
    pageShellBackground,
    standaloneContextMenu,
    nomadBrowserTabActions,
} = toRefs(state);

function resolveNomadBrowserTabActions() {
    return nomadBrowserTabActions.value ?? injectedNomadBrowserTabActions;
}

let _startedWithDestination;
const nomadPageRoot = ref(null);
const nomadNodeViewerRef = ref(null);
const nodeViewerRoot = ref(null);
const archiveAnchorDesktop = ref(null);
const archiveAnchorMobile = ref(null);
const crashTab = ref(null);

function unwrapExposedNomadNodeViewerRef(maybeRef) {
    if (maybeRef && typeof maybeRef === "object" && "value" in maybeRef) {
        return maybeRef.value;
    }
    return maybeRef ?? null;
}

function nomadNodeViewerExposedSurface() {
    const child = nomadNodeViewerRef.value;
    if (!child) {
        return null;
    }
    return child.$?.exposed ?? child;
}

function syncNomadNodeViewerDomRefs() {
    const exposed = nomadNodeViewerExposedSurface();
    if (!exposed) {
        nodeViewerRoot.value = null;
        archiveAnchorDesktop.value = null;
        archiveAnchorMobile.value = null;
        crashTab.value = null;
        return;
    }
    nodeViewerRoot.value = unwrapExposedNomadNodeViewerRef(exposed.nodeViewerRoot);
    archiveAnchorDesktop.value = unwrapExposedNomadNodeViewerRef(exposed.archiveAnchorDesktop);
    archiveAnchorMobile.value = unwrapExposedNomadNodeViewerRef(exposed.archiveAnchorMobile);
    crashTab.value = unwrapExposedNomadNodeViewerRef(exposed.crashTab);
}

watchEffect(() => {
    void nomadNodeViewerRef.value;
    void selectedNode.value;
    nextTick(syncNomadNodeViewerDomRefs);
});

const {
    nodes,
    totalNodesCount,
    hasMoreNodes,
    isLoadingMoreNodes,
    isSearchingNodes,
    nodesSearchTerm,
    nodesListAbortController,
    updateNodeFromAnnounce,
    getNomadnetworkNodeAnnounces,
    loadMoreNodes,
    onNodesSearchChanged,
} = useNomadNodesList();

// Tabs that opened on a node close it entirely. Tabs that started on
// the node list keep that list when the viewer closes.
_startedWithDestination = Boolean((props.destinationHash || "").trim());

async function copySelectedNodeAddress() {
    const hash = (selectedNode.value?.destination_hash || "").trim();
    if (!hash) {
        return;
    }
    try {
        await navigator.clipboard.writeText(hash);
        ToastUtils.success(t("common.copied"));
    } catch {
        ToastUtils.error(t("common.failed_to_copy"));
    }
}

function onWebsocketReconnected() {
    getFavourites();
    getNomadnetworkNodeAnnounces();
    resendInFlightNomadDownloads();
}

function resendInFlightNomadDownloads() {
    for (const map of [nomadnetPageDownloadCallbacks.value, nomadnetFileDownloadCallbacks.value]) {
        for (const key of Object.keys(map || {})) {
            const entry = map[key];
            if (!entry || !entry.sent || typeof entry.payload !== "string") {
                continue;
            }
            const oldDownloadId = entry.downloadId;
            entry.downloadId = null;
            if (oldDownloadId != null) {
                // clearing ids first keeps the "cancelled" event for
                // the old download from purging the resent entry or
                // flashing the cancelled UI state
                if (entry.primary && currentPageDownloadId.value === oldDownloadId) {
                    currentPageDownloadId.value = null;
                }
                if (currentFileDownloadId.value === oldDownloadId) {
                    currentFileDownloadId.value = null;
                }
                for (const imageContext of Object.values(nomadImageDownloadCallbacks.value || {})) {
                    if (imageContext && imageContext.downloadId === oldDownloadId) {
                        imageContext.downloadId = null;
                    }
                }
                WebSocketConnection.send(
                    JSON.stringify({
                        type: "nomadnet.download.cancel",
                        download_id: oldDownloadId,
                    })
                );
            }
            if (WebSocketConnection.send(entry.payload)) {
                continue;
            }
            // socket died between the reconnect event and this
            // resend: settle the entry the same way a failed
            // initial send does, so the download does not spin
            delete map[key];
            const reason = typeof t === "function" ? t("nomadnet.websocket_not_connected") : "websocket_not_connected";
            if (entry.onFailureCallback) {
                entry.onFailureCallback(reason);
            } else if (entry.primary && isLoadingNodePage.value) {
                isLoadingNodePage.value = false;
                nodePageLoadPhase.value = null;
                currentPageDownloadId.value = null;
                nodePageContent.value = `Failed loading page: ${reason}`;
                ToastUtils.error(typeof t === "function" ? t("nomadnet.failed_to_load_page") : "failed_to_load_page");
            }
        }
    }
}

function startFavouritesPollInterval() {
    if (reloadInterval.value) {
        clearInterval(reloadInterval.value);
        reloadInterval.value = null;
    }
    if (documentIsHidden()) {
        return;
    }
    const pollMs = nomadFavouritesPollMs(useNetworkStore().liveTransportReady === true);
    reloadInterval.value = setInterval(() => {
        if (documentIsHidden()) {
            clearInterval(reloadInterval.value);
            reloadInterval.value = null;
            return;
        }
        if (shouldPollFavourites()) {
            getFavourites();
        }
    }, pollMs);
}

function shouldPollFavourites() {
    return shouldPollKeepAliveEmbedded(props.embedded, props.isActive);
}

async function refreshMicronWasmReleaseLabel() {
    if (!isMicronWasmBundled()) {
        micronWasmReleaseLabel.value = null;
        return;
    }
    micronWasmReleaseLabel.value = await getEffectiveMicronWasmReleaseLabel();
}

const nomadComposableCtx = {
    props,
    emit,
    t,
    exposedSetupState,
    isRouteActive,
    configStore,
    currentRoute,
    currentRouter,
    nomadPageRoot,
    nodeViewerRoot,
    archiveAnchorDesktop,
    archiveAnchorMobile,
    crashTab,
    nodes,
    updateNodeFromAnnounce,
    getNomadnetworkNodeAnnounces,
    loadMoreNodes,
    onNodesSearchChanged,
    resolveNomadBrowserTabActions,
    injectedNomadBrowserTabActions,
    _startedWithDestination,
    uiI18nRef,
    reloadInterval,
    nodeDetailAbortController,
    nomadNetworkSidebarCollapsed,
    selectedNode,
    selectedNodePath,
    favourites,
    isLoadingNodePage,
    isShowingNodePageSource,
    nomadDisplayMode,
    nodePageRequestSequence,
    nodePagePath,
    nodePagePathUrlInput,
    emptyNomadUrlInput,
    nodePageContent,
    nodePageProgress,
    nodePageLoadPhase,
    pageLoadStartedAt,
    lastPageLoadDurationMs,
    lastPageContentBytes,
    nodePagePathHistory,
    historyPosition,
    nodePageCache,
    currentPageDownloadId,
    pendingNomadPageCancelWithoutId,
    pageRenderAborted,
    nomadRequestSeq,
    archiveDownloadSeq,
    pageDownloadIds,
    currentFileDownloadId,
    nomadnetPageDownloadCallbacks,
    nomadnetFileDownloadCallbacks,
    nomadPageDownloadChunkBuffers,
    nomadFileDownloadChunkBuffers,
    pageArchives,
    isArchiveDropdownOpen,
    archiveDropdownStyle,
    navTouchStartX,
    navTouchStartY,
    navTouchStartScrollTop,
    navSwipeEdgeActive,
    navSwipeBackDistance,
    navPullDistance,
    isLoadingArchives,
    hasArchivesForCurrentPage,
    isShowingArchivedVersion,
    archivedAt,
    isSelectedNodeBlocked,
    pagePartials,
    loadedPartialIds,
    partialIdsByKey,
    partialRefreshByKey,
    partialRefreshTimers,
    processPartialsRaf,
    crashTabPartials,
    crashTabImages,
    nomadImageCache,
    nomadImageDownloadCallbacks,
    nomadImagePerNodePolicies,
    isCrashTabRendering,
    multilineCleanup,
    multilineHintVisible,
    pathfinderInProgress,
    pendingLoadLatestArchive,
    nomadMicronWasmReady,
    micronWasmReleaseLabel,
    wasmBundled,
    pageShellBackground,
    standaloneContextMenu,
    nomadBrowserTabActions,
};

const nomadNavigationApi = useNomadNavigation(nomadComposableCtx);
Object.assign(nomadComposableCtx, nomadNavigationApi);
const nomadPageContentApi = useNomadPageContent(nomadComposableCtx);
Object.assign(nomadComposableCtx, nomadPageContentApi);
const nomadDownloadsApi = useNomadDownloads(nomadComposableCtx);
Object.assign(nomadComposableCtx, nomadDownloadsApi);
nomadNavigationApi.__syncBindings(nomadComposableCtx);
nomadPageContentApi.__syncBindings(nomadComposableCtx);
nomadDownloadsApi.__syncBindings(nomadComposableCtx);

const {
    _handleNomadWsPayload,
    addFavourite,
    applyFrameNavGestureProgress,
    applyNomadMicronDefaultEngine,
    applyPageDownloadCancelledUi,
    beginCrashTabRenderWait,
    cancelCrashTabRender,
    cancelPageBusy,
    cancelPageDownload,
    cancelPendingNomadPageSends,
    cancelStaleImageDownloads,
    checkIfSelectedNodeBlocked,
    clearNomadImageState,
    clearPartials,
    closeStandaloneContextMenu,
    consumeNomadBack,
    downloadEtaLabel,
    downloadNomadNetFile,
    downloadNomadNetPage,
    downloadPageToDisk,
    downloadPhaseLabel,
    dropNomadImageFileCallback,
    emitOpenNode,
    fetchArchives,
    finishNavGesture,
    generateNomadImageRequestId,
    getFavourites,
    getNodePath,
    getNomadImagePolicy,
    getNomadnetworkNodeAnnounce,
    hasNomadBackTarget,
    identifiesOnConnect,
    identify,
    isCancelledPageContent,
    isFavourite,
    isUnknownNodeName,
    loadArchivedPage,
    loadLatestArchiveSnapshot,
    loadNodePage,
    loadNomadImage,
    loadPreviousNodePage,
    manualArchive,
    onBulkAddFavouritesFromAnnounces,
    onBulkRemoveFavourites,
    onCloseNodeViewer,
    onCrashTabAborted,
    onCrashTabContextMenu,
    onCrashTabHung,
    onCrashTabImageAction,
    onCrashTabImages,
    onCrashTabImagesAdded,
    onCrashTabNavGesture,
    onCrashTabNavigate,
    onCrashTabPartials,
    onCrashTabRenderDone,
    onCrashTabRenderStarted,
    onCrashTabShellBackground,
    onDestinationPathClick,
    onElementClick,
    onNodeClick,
    onNodeContainerTouchCancel,
    onNodeContainerTouchEnd,
    onNodeContainerTouchMove,
    onNodeContainerTouchStart,
    onNodePageUrlClick,
    onNomadAnnounceEvent,
    onNomadDisplayModeChanged,
    onNomadDownloadCancelledEvent,
    onNomadFileDownloadEvent,
    onNomadImageDownloadFailure,
    onNomadImageDownloadProgress,
    onNomadImageDownloadSuccess,
    onNomadPageArchiveAddedEvent,
    onNomadPageArchivesEvent,
    onNomadPageDownloadEvent,
    onPageContextMenu,
    onRemoveFavourite,
    onRenameFavourite,
    onStandaloneContextDownloadPage,
    onStandaloneContextFavorite,
    onStandaloneContextReload,
    onStandaloneContextViewSource,
    onWebsocketMessage,
    onWsErrorEvent,
    openNomadPageTranslation,
    openNomadnetPopout,
    openStandaloneContextMenu,
    ownsNomadFileDownloadEvent,
    ownsNomadImageDownloadEvent,
    ownsNomadPageDownloadEvent,
    parseNomadnetworkUrl,
    positionArchiveDropdown,
    processPartials,
    purgeDownloadCallbacksForId,
    refreshMultilineExpansion,
    releasePageOwnedFileTransfers,
    reloadNodePage,
    rememberHistoryPosition,
    removeFavourite,
    renderPageContent,
    resetNavGestureState,
    resolveNodeForHash,
    resolveNomadImageDestination,
    retireNomadPageDownloadEntry,
    retryCrashTabRender,
    returnToNomadAnnounces,
    runPathFinderDropAndRequest,
    runPathFinderForceFind,
    runPathFinderQuickRequest,
    runStandaloneContextAction,
    scheduleImageLoads,
    scheduleProcessPartials,
    setCrashTabImage,
    setNomadImageCacheEntry,
    shouldOpenInNewTab,
    showPageSource,
    syncPageShellBackground,
    teardownMultilineExpansion,
    toggleArchiveDropdown,
    toggleFavouriteFromContext,
    toggleIdentifyOnConnect,
    toggleNodePageSource,
    toggleNomadDisplayMode,
} = nomadComposableCtx;

function onIdentitySwitched() {
    favourites.value = [];
    nodePageCache.value = {};
    nodes.value = {};
    selectedNode.value = null;
    nodePageContent.value = null;
    nomadImagePerNodePolicies.value = {};
    clearNomadImageState();
    clearPartials?.();
    getFavourites();
    getNomadnetworkNodeAnnounces();
}

const {
    defaultNodePagePath,
    standaloneContextHasActivePage,
    selectedNodeIdentifiesOnConnect,
    standaloneContextCanDownloadPage,
    activePageFileDownloads,
    showCancelledPageState,
    showEmptyPageState,
    showPageBusyBanner,
    pageBusyBannerLine,
    showCrashTabHost,
    crashTabPageContent,
    canRetryCrashTabRender,
    selectedNodeImageLoadingPolicy,
    imagePolicyOptions,
    selectedNodeImagePolicyLabel,
    selectedNodeImagesAutoLoad,
    nomadMicronWasmFeatureEffective,
    micronParserGoRepoUrl,
    nomadMicronWasmActive,
    nomadRenderOptions,
    nomadBrowserRendererChip,
    nodePagePathIsMicronMu,
    showMicronRendererInMobileMenu,
    blockedDestinations,
    popoutRouteType,
    isPopoutMode,
    navbarPageStats,
    nomadnetPageLoadingLine,
    crashTabContentKey,
    nomadCrashTabContentClass,
    nomadCrashTabColor,
    nomadCrashTabBackground,
    micronHeaderBackgroundCss,
    hasPageLoadFailed,
    nodeContainerOverflowClass,
    nodeContainerShellStyle,
    nomadShellDark,
    nomadRenderedShellFullBleed,
} = useNomadPageComputeds({
    t,
    uiI18nRef,
    currentRoute,
    selectedNode,
    nodePagePath,
    nodePageContent,
    pageRenderAborted,
    isLoadingNodePage,
    isCrashTabRendering,
    identifiesOnConnect,
    isCancelledPageContent,
    pageDownloadIds,
    nomadImagePerNodePolicies,
    getNomadImagePolicy,
    nomadMicronWasmReady,
    micronWasmReleaseLabel,
    isShowingNodePageSource,
    wasmBundled,
    lastPageLoadDurationMs,
    lastPageContentBytes,
    selectedNodePath,
    nodePageLoadPhase,
    nodePageProgress,
    pageShellBackground,
});

Object.assign(nomadComposableCtx, {
    defaultNodePagePath,
    isPopoutMode,
    nomadMicronWasmActive,
    nomadRenderOptions,
    nomadRenderedShellFullBleed,
    nodePagePathIsMicronMu,
});
nomadNavigationApi.__syncBindings(nomadComposableCtx);
nomadPageContentApi.__syncBindings(nomadComposableCtx);
nomadDownloadsApi.__syncBindings(nomadComposableCtx);

watch(nomadNetworkSidebarCollapsed, (collapsed) => {
    saveFeatureSidebarCollapsed("nomadnetwork", collapsed);
});

watch(crashTabContentKey, () => {
    loadedPartialIds.value = {};
    crashTabPartials.value = [];
});

watch(nomadRenderedShellFullBleed, () => {
    syncPageShellBackground();
});

watch(
    selectedNode,
    () => {
        checkIfSelectedNodeBlocked();
    },
    { deep: true }
);

watch(
    blockedDestinations,
    () => {
        checkIfSelectedNodeBlocked();
    },
    { deep: true }
);

function beforeRouteLeave(_to, _from, next) {
    if (props.embedded) {
        next();
        return;
    }
    if (!shouldConsumeNomadBack(historyPosition.value, hasNomadBackTarget())) {
        next();
        return;
    }
    if (typeof cancelHistoryRewind === "function") {
        cancelHistoryRewind();
    }
    cancelHistoryRewind = afterHistoryRewind(() => {
        cancelHistoryRewind = null;
        consumeNomadBack();
    });
    next(false);
}

onBeforeRouteLeave(beforeRouteLeave);

onActivated(() => {
    isRouteActive.value = true;
});
onDeactivated(() => {
    isRouteActive.value = false;
});

onMounted(() => {
    exposedSetupState = getCurrentInstance()?.setupState ?? null;
    nomadComposableCtx.exposedSetupState = exposedSetupState;
    nomadNavigationApi.__syncBindings(nomadComposableCtx);
    nomadPageContentApi.__syncBindings(nomadComposableCtx);
    nomadDownloadsApi.__syncBindings(nomadComposableCtx);

    rememberHistoryPosition();
    // listen for websocket messages
    onWsEvent(WS_EVENTS.ANNOUNCE, onNomadAnnounceEvent);
    onWsEvent(WS_EVENTS.NOMADNET_PAGE_DOWNLOAD, onNomadPageDownloadEvent);
    onWsEvent(WS_EVENTS.NOMADNET_FILE_DOWNLOAD, onNomadFileDownloadEvent);
    onWsEvent(WS_EVENTS.NOMADNET_DOWNLOAD_CANCELLED, onNomadDownloadCancelledEvent);
    onWsEvent(WS_EVENTS.NOMADNET_PAGE_ARCHIVES, onNomadPageArchivesEvent);
    onWsEvent(WS_EVENTS.NOMADNET_PAGE_ARCHIVE_ADDED, onNomadPageArchiveAddedEvent);
    onWsEvent(WS_EVENTS.ERROR, onWsErrorEvent);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    GlobalEmitter.on(MICRON_WASM_OVERRIDE_CHANGED_EVENT, refreshMicronWasmReleaseLabel);
    window.addEventListener(NOMAD_DISPLAY_MODE_EVENT, onNomadDisplayModeChanged);
    refreshMicronWasmReleaseLabel();
    watch(
        () => useConfigStore().config?.nomad_micron_wasm_enabled,
        async (enabled) => {
            if (!isMicronWasmBundled()) {
                nomadMicronWasmReady.value = false;
                return;
            }
            if (!enabled) {
                nomadMicronWasmReady.value = false;
                return;
            }
            invalidateNomadMicronWasmPreload();
            nomadMicronWasmReady.value = await preloadNomadMicronWasm();
        }
    );
    watch(
        () => useConfigStore().config?.nomad_micron_default_engine,
        () => {
            if (nodePageContent.value && nodePagePathIsMicronMu.value) {
                const content = nodePageContent.value;
                nodePageContent.value = null;
                nextTick(() => {
                    nodePageContent.value = content;
                    beginCrashTabRenderWait();
                });
            }
        }
    );
    if (isMicronWasmBundled() && useConfigStore().config?.nomad_micron_wasm_enabled === true) {
        preloadNomadMicronWasm().then((ok) => {
            nomadMicronWasmReady.value = ok === true;
        });
    }

    // load nomadnetwork node if a destination hash was provided on page load
    const bootstrapHash = (props.destinationHash || "").trim();
    if (bootstrapHash) {
        const bootstrapPath = props.embedded ? props.initialPath : currentRoute().query.path;
        const bootstrapArchiveId = props.embedded ? null : currentRoute().query.archive_id;
        (async () => {
            await getNomadnetworkNodeAnnounce(bootstrapHash);
            selectedNode.value = resolveNodeForHash(bootstrapHash);
            getNodePath(bootstrapHash);
            if (bootstrapArchiveId) {
                await loadArchivedPage(bootstrapArchiveId);
            } else if (bootstrapPath) {
                await onNodePageUrlClick(`${bootstrapHash}:${bootstrapPath}`);
            } else {
                await onNodePageUrlClick(`${bootstrapHash}:${defaultNodePagePath.value}`);
            }
        })();
    }
    getFavourites();
    getNomadnetworkNodeAnnounces();

    // update info every few seconds (slower when live transport is ready)
    startFavouritesPollInterval();
    _liveTransportReadyWatch = watch(
        () => useNetworkStore().liveTransportReady,
        () => {
            startFavouritesPollInterval();
        }
    );
    _nomadVis = {
        hidden: documentIsHidden(),
    };
    _nomadResume = {
        last: null,
    };
    _nomadFavouritesVisibilityHandler = () => {
        const edge = noteVisibilityEdge(_nomadVis, documentIsHidden());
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
        startFavouritesPollInterval();
        if (shouldPollFavourites() && takeVisibleResume(_nomadResume)) {
            getFavourites();
        }
    };
    if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", _nomadFavouritesVisibilityHandler);
    }
    GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    nextTick(() => scheduleProcessPartials());
});
onBeforeUnmount(() => {
    if (typeof cancelHistoryRewind === "function") {
        cancelHistoryRewind();
        cancelHistoryRewind = null;
    }
    if (processPartialsRaf.value != null) {
        cancelAnimationFrame(processPartialsRaf.value);
        processPartialsRaf.value = null;
    }
    clearInterval(reloadInterval.value);
    if (_nomadFavouritesVisibilityHandler && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", _nomadFavouritesVisibilityHandler);
        _nomadFavouritesVisibilityHandler = null;
    }
    if (typeof _liveTransportReadyWatch === "function") {
        _liveTransportReadyWatch();
        _liveTransportReadyWatch = null;
    }
    GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    window.removeEventListener(NOMAD_DISPLAY_MODE_EVENT, onNomadDisplayModeChanged);
    nodesListAbortController.value?.abort();
    nodeDetailAbortController.value?.abort();
    clearPartials();
    clearNomadImageState();
    if (isLoadingNodePage.value || currentPageDownloadId.value !== null) {
        cancelPageDownload();
    }
    nomadPageDownloadChunkBuffers.value = {};
    nomadFileDownloadChunkBuffers.value = {};
    for (const entry of Object.values(nomadnetPageDownloadCallbacks.value || {})) {
        entry?.cancelPendingSend?.();
    }
    nomadnetPageDownloadCallbacks.value = {};
    releasePageOwnedFileTransfers();
    nomadImageDownloadCallbacks.value = {};
    teardownMultilineExpansion();
    offWsEvent(WS_EVENTS.ANNOUNCE, onNomadAnnounceEvent);
    offWsEvent(WS_EVENTS.NOMADNET_PAGE_DOWNLOAD, onNomadPageDownloadEvent);
    offWsEvent(WS_EVENTS.NOMADNET_FILE_DOWNLOAD, onNomadFileDownloadEvent);
    offWsEvent(WS_EVENTS.NOMADNET_DOWNLOAD_CANCELLED, onNomadDownloadCancelledEvent);
    offWsEvent(WS_EVENTS.NOMADNET_PAGE_ARCHIVES, onNomadPageArchivesEvent);
    offWsEvent(WS_EVENTS.NOMADNET_PAGE_ARCHIVE_ADDED, onNomadPageArchiveAddedEvent);
    offWsEvent(WS_EVENTS.ERROR, onWsErrorEvent);
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    GlobalEmitter.off(MICRON_WASM_OVERRIDE_CHANGED_EVENT, refreshMicronWasmReleaseLabel);
});

defineExpose(
    buildNomadNetworkPageExpose(
        {
            nomadNavigationApi,
            nomadPageContentApi,
            nomadDownloadsApi,
        },
        {
            activePageFileDownloads,
            canRetryCrashTabRender,
            configStore,
            crashTabImages,
            crashTabPartials,
            currentFileDownloadId,
            currentPageDownloadId,
            defaultNodePagePath,
            favourites,
            formatShortDuration,
            getNomadImageDataUrl,
            getNomadnetPageDownloadCallbackKey,
            hasPageLoadFailed,
            historyPosition,
            isFailedPageContent,
            isLoadingArchives,
            isLoadingNodePage,
            isSearchingNodes,
            isShowingNodePageSource,
            loadedPartialIds,
            micronHeaderBackgroundCss,
            navPullDistance,
            navSwipeBackDistance,
            navSwipeEdgeActive,
            nodeContainerOverflowClass,
            nodePageCache,
            nodePageContent,
            nodePageLoadPhase,
            nodePagePath,
            nodePagePathHistory,
            nodePagePathIsMicronMu,
            nodes,
            nomadBrowserTabActions,
            nomadCrashTabBackground,
            nomadCrashTabColor,
            nomadCrashTabContentClass,
            nomadFileDownloadChunkBuffers,
            nomadImageCache,
            nomadImageDownloadCallbacks,
            nomadImagePerNodePolicies,
            nomadnetFileDownloadCallbacks,
            nomadnetPageDownloadCallbacks,
            nomadPageDownloadChunkBuffers,
            onNodesSearchChanged,
            pageArchives,
            pageBusyBannerLine,
            pagePartials,
            pageRenderAborted,
            pageShellBackground,
            partialIdsByKey,
            partialRefreshByKey,
            partialRefreshTimers,
            pendingNomadPageCancelWithoutId,
            resendInFlightNomadDownloads,
            selectedNode,
            selectedNodeIdentifiesOnConnect,
            selectedNodeImagesAutoLoad,
            showCancelledPageState,
            showCrashTabHost,
            showEmptyPageState,
            showMicronRendererInMobileMenu,
            showPageBusyBanner,
            standaloneContextMenu,
            updateNodeFromAnnounce,
            beforeRouteLeave,
        }
    )
);
</script>

<style src="./nomadNetworkPage.css"></style>
