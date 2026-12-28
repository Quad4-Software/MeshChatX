<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        ref="nodeViewerRoot"
        class="flex flex-col h-full min-h-0 bg-sem-surface overflow-hidden sm:m-0 sm:border-0 relative"
    >
        <NomadBanishedOverlay :is-selected-node-blocked="isSelectedNodeBlocked" />

        <!-- header -->
        <div
            class="flex min-w-0 items-center gap-1 border-b px-2 py-0.5 sm:px-3"
            :class="isPrivate ? 'border-purple-500/50 bg-[#1a0b33] text-sem-info' : 'border-sem-border bg-sem-surface'"
        >
            <NomadPrivateBadge :is-private="isPrivate" />
            <!-- favourite button -->
            <NomadFavouriteButton
                :is-private="isPrivate"
                :selected-node="selectedNode"
                :is-favourite="isFavourite"
                :remove-favourite="removeFavourite"
                :add-favourite="addFavourite"
            />

            <NomadNodeInfoBar
                :selected-node="selectedNode"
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
            />

            <!-- archive button (mobile gets it in the overflow menu) -->
            <div
                v-if="!isPrivate && (pageArchives.length > 0 || nodePageContent)"
                ref="archiveAnchorDesktop"
                class="my-auto shrink-0 hidden lg:block"
            >
                <NomadArchiveButton :page-archives="pageArchives" :toggle-archive-dropdown="toggleArchiveDropdown" />
            </div>

            <NomadIdentifyButton
                :is-private="isPrivate"
                :selected-node-identifies-on-connect="selectedNodeIdentifiesOnConnect"
                :selected-node="selectedNode"
                :toggle-identify-on-connect="toggleIdentifyOnConnect"
            />

            <NomadImagePolicyMenu
                v-model:selected-node-image-loading-policy="selectedNodeImageLoadingPolicy"
                :is-private="isPrivate"
                :selected-node="selectedNode"
                :selected-node-images-auto-load="selectedNodeImagesAutoLoad"
                :selected-node-image-policy-label="selectedNodeImagePolicyLabel"
                :image-policy-options="imagePolicyOptions"
            />

            <NomadNodeDesktopActions
                v-model:selected-node-image-loading-policy="selectedNodeImageLoadingPolicy"
                :is-private="isPrivate"
                :selected-node-identifies-on-connect="selectedNodeIdentifiesOnConnect"
                :selected-node="selectedNode"
                :node-page-content="nodePageContent"
                :toggle-identify-on-connect="toggleIdentifyOnConnect"
                :open-nomad-page-translation="openNomadPageTranslation"
                :open-nomadnet-popout="openNomadnetPopout"
                :selected-node-images-auto-load="selectedNodeImagesAutoLoad"
                :selected-node-image-policy-label="selectedNodeImagePolicyLabel"
                :image-policy-options="imagePolicyOptions"
                :on-close-node-viewer="onCloseNodeViewer"
            />

            <div ref="archiveAnchorMobile" class="shrink-0 lg:hidden">
                <NomadMobileOverflowMenu
                    :reload-node-page="reloadNodePage"
                    :toggle-archive-dropdown="toggleArchiveDropdown"
                    :toggle-node-page-source="toggleNodePageSource"
                    :run-path-finder-quick-request="runPathFinderQuickRequest"
                    :run-path-finder-force-find="runPathFinderForceFind"
                    :run-path-finder-drop-and-request="runPathFinderDropAndRequest"
                    :apply-nomad-micron-default-engine="applyNomadMicronDefaultEngine"
                    :is-private="isPrivate"
                    :show-micron-renderer-in-mobile-menu="showMicronRendererInMobileMenu"
                    :is-showing-node-page-source="isShowingNodePageSource"
                    :page-archives="pageArchives"
                    :node-page-content="nodePageContent"
                    :selected-node="selectedNode"
                />
            </div>

            <NomadCloseNodeButton :on-close-node-viewer="onCloseNodeViewer" />
        </div>

        <NomadBrowserNav
            v-model:node-page-path-url-input="nodePagePathUrlInput"
            :selected-node="selectedNode"
            :default-node-page-path="defaultNodePagePath"
            :reload-node-page="reloadNodePage"
            :is-showing-node-page-source="isShowingNodePageSource"
            :toggle-node-page-source="toggleNodePageSource"
            :node-page-path-history="nodePagePathHistory"
            :load-previous-node-page="loadPreviousNodePage"
            :on-node-page-url-click="onNodePageUrlClick"
            :nomad-display-mode="nomadDisplayMode"
            :toggle-nomad-display-mode="toggleNomadDisplayMode"
            :embedded="embedded"
            :pathfinder-in-progress="pathfinderInProgress"
            :run-path-finder-quick-request="runPathFinderQuickRequest"
            :run-path-finder-force-find="runPathFinderForceFind"
            :run-path-finder-drop-and-request="runPathFinderDropAndRequest"
            :is-private="isPrivate"
            :has-archives-for-current-page="hasArchivesForCurrentPage"
            :page-archives="pageArchives"
            :load-latest-archive-snapshot="loadLatestArchiveSnapshot"
            :load-node-page="loadNodePage"
        />

        <!-- archive dropdown: anchored to whichever toggle is visible -->
        <NomadArchiveDropdown
            :is-archive-dropdown-open="isArchiveDropdownOpen"
            :archive-dropdown-style="archiveDropdownStyle"
            :page-archives="pageArchives"
            :node-page-content="nodePageContent"
            :format-date="formatDate"
            :manual-archive="manualArchive"
            :load-archived-page="loadArchivedPage"
        />

        <!-- page content: capture-phase clicks so <a href> is handled before browser default navigation -->
        <div
            :class="[
                'flex-1 min-h-0 min-w-0 flex flex-col overflow-x-hidden nodeContainer relative contain-[layout_paint]',
                nodeContainerOverflowClass,
                nomadRenderedShellFullBleed ? 'p-0 bg-transparent text-sem-fg' : 'p-3 bg-black text-white',
                nomadShellDark ? 'nomad-shell-dark' : '',
            ]"
            :style="nodeContainerShellStyle"
            @click.capture="onElementClick"
            @auxclick.capture="onElementClick"
            @contextmenu="onPageContextMenu"
            @touchstart.passive="onNodeContainerTouchStart"
            @touchmove.passive="onNodeContainerTouchMove"
            @touchend="onNodeContainerTouchEnd"
            @touchcancel="onNodeContainerTouchCancel"
        >
            <NomadGestureIndicators
                :nav-pull-distance="navPullDistance"
                :NAV_PULL_TRIGGER_PX="NAV_PULL_TRIGGER_PX"
                :nav-swipe-back-distance="navSwipeBackDistance"
                :NAV_SWIPE_BACK_TRIGGER_PX="NAV_SWIPE_BACK_TRIGGER_PX"
            />

            <NomadArchivedVersionNotice
                :is-showing-archived-version="isShowingArchivedVersion"
                :nomad-rendered-shell-full-bleed="nomadRenderedShellFullBleed"
                :archived-at="archivedAt"
                :format-date="formatDate"
                :reload-node-page="reloadNodePage"
            />

            <NomadPageBusyBanner
                v-if="showPageBusyBanner"
                :page-busy-banner-line="pageBusyBannerLine"
                :cancel-page-busy="cancelPageBusy"
            />
            <NomadCancelledPageState
                v-else-if="showCancelledPageState"
                :page-render-aborted="pageRenderAborted"
                :can-retry-crash-tab-render="canRetryCrashTabRender"
                :selected-node="selectedNode"
                :node-page-path="nodePagePath"
                :retry-crash-tab-render="retryCrashTabRender"
                :reload-node-page="reloadNodePage"
            />
            <NomadFailedPageState
                v-else-if="isFailedPageContent(nodePageContent)"
                :node-page-content="nodePageContent"
                :is-private="isPrivate"
                :has-archives-for-current-page="hasArchivesForCurrentPage"
                :selected-node="selectedNode"
                :toggle-archive-dropdown="toggleArchiveDropdown"
                :reload-node-page="reloadNodePage"
            />
            <NomadEmptyPageState
                v-else-if="showEmptyPageState"
                :selected-node="selectedNode"
                :reload-node-page="reloadNodePage"
            />
            <div
                v-if="showCrashTabHost"
                class="relative min-h-0 w-full min-w-0 overflow-hidden bg-black"
                :class="
                    showPageBusyBanner ||
                    showCancelledPageState ||
                    isFailedPageContent(nodePageContent) ||
                    showEmptyPageState
                        ? 'pointer-events-none absolute inset-0 opacity-0'
                        : 'flex-1'
                "
            >
                <NomadCrashTab
                    ref="crashTab"
                    class="absolute inset-0 h-full min-h-0 w-full min-w-0"
                    :path="nodePagePath || ''"
                    :content="crashTabPageContent"
                    :show-source="isShowingNodePageSource"
                    :page-partials="pagePartials"
                    :render-options="nomadRenderOptions"
                    :content-class="nomadCrashTabContentClass"
                    :color="nomadCrashTabColor"
                    :background="nomadCrashTabBackground"
                    :active="isActive"
                    :reveal="!showPageBusyBanner"
                    @contextmenu="onCrashTabContextMenu"
                    @navigate="onCrashTabNavigate"
                    @partials="onCrashTabPartials"
                    @images="onCrashTabImages"
                    @images-added="onCrashTabImagesAdded"
                    @image-action="onCrashTabImageAction"
                    @view-source="showPageSource"
                    @hung="onCrashTabHung"
                    @render-started="onCrashTabRenderStarted"
                    @render-done="onCrashTabRenderDone"
                    @aborted="onCrashTabAborted"
                    @shell-background="onCrashTabShellBackground"
                    @nav-gesture="onCrashTabNavGesture"
                />
            </div>
            <NomadMultilineHint :multiline-hint-visible="multilineHintVisible" />
        </div>

        <NomadPageDownloads
            :active-page-file-downloads="activePageFileDownloads"
            :download-percent="downloadPercent"
            :format-bytes-per-second="formatBytesPerSecond"
            :download-eta-label="downloadEtaLabel"
            :cancel-nomad-download="cancelNomadDownload"
        />
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { ref } from "vue";
import { isFailedPageContent } from "../../js/nomadnet/nomadPageFormat.js";
import { NAV_SWIPE_BACK_TRIGGER_PX, NAV_PULL_TRIGGER_PX } from "../../js/nomadNavGestures.js";
import { downloadPercent, formatBytesPerSecond } from "./nomadFormat.js";
import NomadBanishedOverlay from "./NomadBanishedOverlay.vue";
import NomadBrowserNav from "./NomadBrowserNav.vue";
import NomadNodeInfoBar from "./NomadNodeInfoBar.vue";
import NomadArchiveButton from "./NomadArchiveButton.vue";
import NomadFavouriteButton from "./NomadFavouriteButton.vue";
import NomadIdentifyButton from "./NomadIdentifyButton.vue";
import NomadImagePolicyMenu from "./NomadImagePolicyMenu.vue";
import NomadNodeDesktopActions from "./NomadNodeDesktopActions.vue";
import NomadMobileOverflowMenu from "./NomadMobileOverflowMenu.vue";
import NomadMultilineHint from "./NomadMultilineHint.vue";
import NomadPageDownloads from "./NomadPageDownloads.vue";
import NomadPrivateBadge from "./NomadPrivateBadge.vue";
import NomadPageBusyBanner from "./NomadPageBusyBanner.vue";
import NomadCancelledPageState from "./NomadCancelledPageState.vue";
import NomadCloseNodeButton from "./NomadCloseNodeButton.vue";
import NomadFailedPageState from "./NomadFailedPageState.vue";
import NomadEmptyPageState from "./NomadEmptyPageState.vue";
import NomadCrashTab from "./NomadCrashTab.vue";
import NomadArchiveDropdown from "./NomadArchiveDropdown.vue";
import NomadGestureIndicators from "./NomadGestureIndicators.vue";
import NomadArchivedVersionNotice from "./NomadArchivedVersionNotice.vue";

const selectedNodeImageLoadingPolicy = defineModel("selectedNodeImageLoadingPolicy", {
    validator: (value) => value == null || typeof value === "string",
});

const nodePagePathUrlInput = defineModel("nodePagePathUrlInput", {
    default: null,
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
    isSelectedNodeBlocked: {
        type: Boolean,
        required: true,
    },
    isPrivate: {
        type: Boolean,
        required: true,
    },
    selectedNode: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    isFavourite: {
        type: Function,
        required: true,
    },
    removeFavourite: {
        type: Function,
        required: true,
    },
    addFavourite: {
        type: Function,
        required: true,
    },
    formatDestinationHash: {
        type: Function,
        required: true,
    },
    copySelectedNodeAddress: {
        type: Function,
        required: true,
    },
    selectedNodePath: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    onDestinationPathClick: {
        type: Function,
        required: true,
    },
    navbarPageStats: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    nomadBrowserRendererChip: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    isLoadingNodePage: {
        type: Boolean,
        required: true,
    },
    micronParserGoRepoUrl: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    showMicronRendererInMobileMenu: {
        type: Boolean,
        required: true,
    },
    configStore: {
        required: true,
        validator: (value) => value != null && typeof value === "object",
    },
    applyNomadMicronDefaultEngine: {
        type: Function,
        required: true,
    },
    pageArchives: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    nodePageContent: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    toggleArchiveDropdown: {
        type: Function,
        required: true,
    },
    selectedNodeIdentifiesOnConnect: {
        type: Boolean,
        required: true,
    },
    toggleIdentifyOnConnect: {
        type: Function,
        required: true,
    },
    selectedNodeImagesAutoLoad: {
        type: Boolean,
        required: true,
    },
    selectedNodeImagePolicyLabel: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    imagePolicyOptions: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    openNomadPageTranslation: {
        type: Function,
        required: true,
    },
    openNomadnetPopout: {
        type: Function,
        required: true,
    },
    onCloseNodeViewer: {
        type: Function,
        required: true,
    },
    reloadNodePage: {
        type: Function,
        required: true,
    },
    toggleNodePageSource: {
        type: Function,
        required: true,
    },
    runPathFinderQuickRequest: {
        type: Function,
        required: true,
    },
    runPathFinderForceFind: {
        type: Function,
        required: true,
    },
    runPathFinderDropAndRequest: {
        type: Function,
        required: true,
    },
    isShowingNodePageSource: {
        type: Boolean,
        required: true,
    },
    defaultNodePagePath: {
        required: true,
        validator: (value) => typeof value === "string",
    },
    nodePagePathHistory: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    loadPreviousNodePage: {
        type: Function,
        required: true,
    },
    onNodePageUrlClick: {
        type: Function,
        required: true,
    },
    nomadDisplayMode: {
        required: true,
        validator: (value) => typeof value === "string",
    },
    toggleNomadDisplayMode: {
        type: Function,
        required: true,
    },
    embedded: {
        type: Boolean,
        required: true,
    },
    pathfinderInProgress: {
        type: Boolean,
        required: true,
    },
    hasArchivesForCurrentPage: {
        type: Boolean,
        required: true,
    },
    loadLatestArchiveSnapshot: {
        type: Function,
        required: true,
    },
    loadNodePage: {
        type: Function,
        required: true,
    },
    isArchiveDropdownOpen: {
        type: Boolean,
        required: true,
    },
    archiveDropdownStyle: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
    formatDate: {
        type: Function,
        required: true,
    },
    manualArchive: {
        type: Function,
        required: true,
    },
    loadArchivedPage: {
        type: Function,
        required: true,
    },
    nodeContainerOverflowClass: {
        required: true,
        validator: (value) => typeof value === "string",
    },
    nomadRenderedShellFullBleed: {
        type: Boolean,
        required: true,
    },
    nodeContainerShellStyle: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    nomadShellDark: {
        type: Boolean,
        required: true,
    },
    onElementClick: {
        type: Function,
        required: true,
    },
    onPageContextMenu: {
        type: Function,
        required: true,
    },
    onNodeContainerTouchStart: {
        type: Function,
        required: true,
    },
    onNodeContainerTouchMove: {
        type: Function,
        required: true,
    },
    onNodeContainerTouchEnd: {
        type: Function,
        required: true,
    },
    onNodeContainerTouchCancel: {
        type: Function,
        required: true,
    },
    navPullDistance: {
        required: true,
        validator: (value) => typeof value === "number",
    },
    navSwipeBackDistance: {
        required: true,
        validator: (value) => typeof value === "number",
    },
    isShowingArchivedVersion: {
        type: Boolean,
        required: true,
    },
    archivedAt: {
        default: null,
        validator: (value) => value == null || typeof value === "string" || typeof value === "number",
    },
    showPageBusyBanner: {
        type: Boolean,
        required: true,
    },
    pageBusyBannerLine: {
        required: true,
        validator: (value) => typeof value === "string",
    },
    cancelPageBusy: {
        type: Function,
        required: true,
    },
    showCancelledPageState: {
        type: Boolean,
        required: true,
    },
    pageRenderAborted: {
        type: Boolean,
        required: true,
    },
    canRetryCrashTabRender: {
        type: Boolean,
        required: true,
    },
    nodePagePath: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    retryCrashTabRender: {
        type: Function,
        required: true,
    },
    showEmptyPageState: {
        type: Boolean,
        required: true,
    },
    showCrashTabHost: {
        type: Boolean,
        required: true,
    },
    crashTabPageContent: {
        required: true,
        validator: (value) => typeof value === "string",
    },
    pagePartials: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
    nomadRenderOptions: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
    nomadCrashTabContentClass: {
        required: true,
        validator: (value) => typeof value === "string",
    },
    nomadCrashTabColor: {
        required: true,
        validator: (value) => typeof value === "string",
    },
    nomadCrashTabBackground: {
        required: true,
        validator: (value) => typeof value === "string",
    },
    isActive: {
        type: Boolean,
        required: true,
    },
    onCrashTabContextMenu: {
        type: Function,
        required: true,
    },
    onCrashTabNavigate: {
        type: Function,
        required: true,
    },
    onCrashTabPartials: {
        type: Function,
        required: true,
    },
    onCrashTabImages: {
        type: Function,
        required: true,
    },
    onCrashTabImagesAdded: {
        type: Function,
        required: true,
    },
    onCrashTabImageAction: {
        type: Function,
        required: true,
    },
    showPageSource: {
        type: Function,
        required: true,
    },
    onCrashTabHung: {
        type: Function,
        required: true,
    },
    onCrashTabRenderStarted: {
        type: Function,
        required: true,
    },
    onCrashTabRenderDone: {
        type: Function,
        required: true,
    },
    onCrashTabAborted: {
        type: Function,
        required: true,
    },
    onCrashTabShellBackground: {
        type: Function,
        required: true,
    },
    onCrashTabNavGesture: {
        type: Function,
        required: true,
    },
    multilineHintVisible: {
        type: Boolean,
        required: true,
    },
    activePageFileDownloads: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    downloadEtaLabel: {
        default: null,
        validator: (value) => value == null || typeof value === "function",
    },
    cancelNomadDownload: {
        type: Function,
        required: true,
    },
});

const nodeViewerRoot = ref(null);
const archiveAnchorDesktop = ref(null);
const archiveAnchorMobile = ref(null);
const crashTab = ref(null);

defineExpose({
    nodeViewerRoot,
    archiveAnchorDesktop,
    archiveAnchorMobile,
    crashTab,
});
</script>
