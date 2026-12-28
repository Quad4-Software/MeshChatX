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
import { handleRichHtmlLinkClick } from "../../js/NomadRichHtmlLinks.js";
import { afterHistoryRewind, shouldConsumeNomadBack } from "../../js/nomadnet/nomadHistoryBack.js";
import { computed, onBeforeUnmount } from "vue";
import { onBeforeRouteLeave } from "vue-router";
import NomadNetworkSidebar from "./NomadNetworkSidebar.vue";
import NomadBrowserContextMenu from "./NomadBrowserContextMenu.vue";
import NomadEmptyState from "./NomadEmptyState.vue";
import NomadNodeViewer from "./NomadNodeViewer.vue";
import { useNomadNetworkPage } from "./useNomadNetworkPage.js";
import { buildNomadNetworkPageExpose } from "./nomadNetworkPageExpose.js";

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

const page = useNomadNetworkPage(props, emit);
const {
    copySelectedNodeAddress,
    configStore,
    state,
    nomadPageRoot,
    nomadNodeViewerRef,
    nomadNetworkSidebarCollapsed,
    selectedNode,
    selectedNodePath,
    favourites,
    isLoadingNodePage,
    isShowingNodePageSource,
    nomadDisplayMode,
    nodePagePath,
    nodePagePathUrlInput,
    emptyNomadUrlInput,
    nodePageContent,
    nodePagePathHistory,
    pageRenderAborted,
    pageArchives,
    isArchiveDropdownOpen,
    archiveDropdownStyle,
    navSwipeBackDistance,
    navPullDistance,
    hasArchivesForCurrentPage,
    isShowingArchivedVersion,
    archivedAt,
    isSelectedNodeBlocked,
    pagePartials,
    multilineHintVisible,
    pathfinderInProgress,
    standaloneContextMenu,
    nodes,
    totalNodesCount,
    hasMoreNodes,
    isLoadingMoreNodes,
    isSearchingNodes,
    nodesSearchTerm,
    loadMoreNodes,
    onNodesSearchChanged,
    addFavourite,
    applyNomadMicronDefaultEngine,
    cancelPageBusy,
    closeStandaloneContextMenu,
    downloadEtaLabel,
    identify,
    isFavourite,
    loadArchivedPage,
    loadLatestArchiveSnapshot,
    loadNodePage,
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
    onPageContextMenu,
    onRemoveFavourite,
    onRenameFavourite,
    onStandaloneContextDownloadPage,
    onStandaloneContextFavorite,
    onStandaloneContextReload,
    onStandaloneContextViewSource,
    openNomadPageTranslation,
    openNomadnetPopout,
    reloadNodePage,
    removeFavourite,
    retryCrashTabRender,
    runPathFinderDropAndRequest,
    runPathFinderForceFind,
    runPathFinderQuickRequest,
    showPageSource,
    toggleArchiveDropdown,
    toggleIdentifyOnConnect,
    toggleNodePageSource,
    toggleNomadDisplayMode,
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
    micronParserGoRepoUrl,
    nomadRenderOptions,
    nomadBrowserRendererChip,
    showMicronRendererInMobileMenu,
    isPopoutMode,
    navbarPageStats,
    nomadCrashTabContentClass,
    nomadCrashTabColor,
    nomadCrashTabBackground,
    nodeContainerOverflowClass,
    nodeContainerShellStyle,
    nomadShellDark,
    nomadRenderedShellFullBleed,
    downloadNomadNetPage,
    setCrashTabImage,
    updateNodeFromAnnounce,
    formatDestinationHash,
    formatDate,
    cancelNomadDownload,
    cancelPageDownload,
    cancelStaleImageDownloads,
    clearPartials,
    consumeNomadBack,
    crashTabImages,
    crashTabPartials,
    currentFileDownloadId,
    currentPageDownloadId,
    downloadNomadNetFile,
    downloadPageToDisk,
    fetchArchives,
    formatShortDuration,
    getNomadImageDataUrl,
    getNomadImagePolicy,
    getNomadnetPageDownloadCallbackKey,
    hasPageLoadFailed,
    historyPosition,
    isCancelledPageContent,
    isCrashTabRendering,
    isFailedPageContent,
    isLoadingArchives,
    loadNomadImage,
    loadedPartialIds,
    micronHeaderBackgroundCss,
    navSwipeEdgeActive,
    nodePageCache,
    nodePageLoadPhase,
    nodePagePathIsMicronMu,
    nomadBrowserTabActions,
    nomadFileDownloadChunkBuffers,
    nomadImageCache,
    nomadImageDownloadCallbacks,
    nomadImagePerNodePolicies,
    nomadPageDownloadChunkBuffers,
    nomadnetFileDownloadCallbacks,
    nomadnetPageDownloadCallbacks,
    onWebsocketMessage,
    onWsErrorEvent,
    ownsNomadImageDownloadEvent,
    ownsNomadPageDownloadEvent,
    pageShellBackground,
    parseNomadnetworkUrl,
    partialIdsByKey,
    partialRefreshByKey,
    partialRefreshTimers,
    pendingNomadPageCancelWithoutId,
    processPartials,
    renderPageContent,
    resendInFlightNomadDownloads,
    resolveNodeForHash,
    resolveNomadImageDestination,
    runStandaloneContextAction,
    setNomadImageCacheEntry,
    toggleFavouriteFromContext,
    wasmBundled,
} = page;

const config = computed({
    get: () => configStore.config,
    set: (value) => {
        configStore.config = value;
    },
});

void handleRichHtmlLinkClick;

let cancelHistoryRewind = null;

function beforeRouteLeave(_to, _from, next) {
    if (props.embedded) {
        next();
        return;
    }
    if (!shouldConsumeNomadBack(page.historyPosition.value, page.hasNomadBackTarget())) {
        next();
        return;
    }
    if (typeof cancelHistoryRewind === "function") {
        cancelHistoryRewind();
    }
    cancelHistoryRewind = afterHistoryRewind(() => {
        cancelHistoryRewind = null;
        page.consumeNomadBack();
    });
    next(false);
}

onBeforeRouteLeave(beforeRouteLeave);

onBeforeUnmount(() => {
    if (typeof cancelHistoryRewind === "function") {
        cancelHistoryRewind();
        cancelHistoryRewind = null;
    }
});

defineExpose(
    buildNomadNetworkPageExpose(
        {
            nomadNavigationApi: page.nomadNavigationApi,
            nomadPageContentApi: page.nomadPageContentApi,
            nomadDownloadsApi: page.nomadDownloadsApi,
        },
        {
            activePageFileDownloads: page.activePageFileDownloads,
            canRetryCrashTabRender: page.canRetryCrashTabRender,
            configStore: page.configStore,
            crashTabImages: page.crashTabImages,
            crashTabPartials: page.crashTabPartials,
            currentFileDownloadId: page.currentFileDownloadId,
            currentPageDownloadId: page.currentPageDownloadId,
            defaultNodePagePath: page.defaultNodePagePath,
            favourites: page.favourites,
            formatShortDuration: page.formatShortDuration,
            getNomadImageDataUrl: page.getNomadImageDataUrl,
            getNomadnetPageDownloadCallbackKey: page.getNomadnetPageDownloadCallbackKey,
            hasPageLoadFailed: page.hasPageLoadFailed,
            historyPosition: page.historyPosition,
            isFailedPageContent: page.isFailedPageContent,
            isLoadingArchives: page.isLoadingArchives,
            isLoadingNodePage: page.isLoadingNodePage,
            isSearchingNodes: page.isSearchingNodes,
            isShowingNodePageSource: page.isShowingNodePageSource,
            isCrashTabRendering: page.isCrashTabRendering,
            wasmBundled: page.wasmBundled,
            loadedPartialIds: page.loadedPartialIds,
            micronHeaderBackgroundCss: page.micronHeaderBackgroundCss,
            navPullDistance: page.navPullDistance,
            navSwipeBackDistance: page.navSwipeBackDistance,
            navSwipeEdgeActive: page.navSwipeEdgeActive,
            nodeContainerOverflowClass: page.nodeContainerOverflowClass,
            nodePageCache: page.nodePageCache,
            nodePageContent: page.nodePageContent,
            nodePageLoadPhase: page.nodePageLoadPhase,
            nodePagePath: page.nodePagePath,
            nodePagePathHistory: page.nodePagePathHistory,
            nodePagePathIsMicronMu: page.nodePagePathIsMicronMu,
            nodes: page.nodes,
            nomadBrowserTabActions: page.nomadBrowserTabActions,
            nomadCrashTabBackground: page.nomadCrashTabBackground,
            nomadCrashTabColor: page.nomadCrashTabColor,
            nomadCrashTabContentClass: page.nomadCrashTabContentClass,
            nomadFileDownloadChunkBuffers: page.nomadFileDownloadChunkBuffers,
            nomadImageCache: page.nomadImageCache,
            nomadImageDownloadCallbacks: page.nomadImageDownloadCallbacks,
            nomadImagePerNodePolicies: page.nomadImagePerNodePolicies,
            nomadnetFileDownloadCallbacks: page.nomadnetFileDownloadCallbacks,
            nomadnetPageDownloadCallbacks: page.nomadnetPageDownloadCallbacks,
            nomadPageDownloadChunkBuffers: page.nomadPageDownloadChunkBuffers,
            onNodesSearchChanged: page.onNodesSearchChanged,
            pageArchives: page.pageArchives,
            pageBusyBannerLine: page.pageBusyBannerLine,
            pagePartials: page.pagePartials,
            pageRenderAborted: page.pageRenderAborted,
            pageShellBackground: page.pageShellBackground,
            partialIdsByKey: page.partialIdsByKey,
            partialRefreshByKey: page.partialRefreshByKey,
            partialRefreshTimers: page.partialRefreshTimers,
            pendingNomadPageCancelWithoutId: page.pendingNomadPageCancelWithoutId,
            resendInFlightNomadDownloads: page.resendInFlightNomadDownloads,
            selectedNode: page.selectedNode,
            selectedNodeIdentifiesOnConnect: page.selectedNodeIdentifiesOnConnect,
            selectedNodeImagesAutoLoad: page.selectedNodeImagesAutoLoad,
            showCancelledPageState: page.showCancelledPageState,
            showCrashTabHost: page.showCrashTabHost,
            showEmptyPageState: page.showEmptyPageState,
            showMicronRendererInMobileMenu: page.showMicronRendererInMobileMenu,
            showPageBusyBanner: page.showPageBusyBanner,
            standaloneContextMenu: page.standaloneContextMenu,
            updateNodeFromAnnounce: page.updateNodeFromAnnounce,
            beforeRouteLeave,
        }
    )
);
</script>

<style src="./nomadNetworkPage.css"></style>
