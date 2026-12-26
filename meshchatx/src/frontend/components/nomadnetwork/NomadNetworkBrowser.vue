<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div class="flex flex-1 min-w-0 h-full flex-col overflow-hidden bg-sem-canvas text-sem-fg relative">
        <div class="relative">
            <div
                v-if="showTabStrip"
                class="nomad-tab-strip flex h-8 min-[900px]:h-9 shrink-0 flex-nowrap items-stretch overflow-x-auto overflow-y-hidden border-b border-sem-border bg-sem-surface-muted px-1 pt-0.5"
                role="tablist"
            >
                <button
                    v-for="(tab, tabIndex) in tabs"
                    :key="tab.id"
                    type="button"
                    role="tab"
                    draggable="true"
                    :aria-selected="tab.id === activeTabId"
                    class="group flex min-h-0 min-w-[6.5rem] max-w-[12rem] min-[900px]:min-w-[7rem] min-[900px]:max-w-[14rem] shrink-0 cursor-grab items-center gap-1 border border-transparent px-2 min-[900px]:px-3 text-xs min-[900px]:text-sm leading-none transition-[opacity,background-color,border-color] duration-150 rounded-t-lg active:cursor-grabbing focus-ring-inset"
                    :class="[
                        tab.private
                            ? tab.id === activeTabId
                                ? 'border-purple-500/60 border-b-transparent bg-[#2b1065] font-medium text-sem-info'
                                : 'text-purple-300/90 hover:bg-purple-900/40'
                            : tab.id === activeTabId
                              ? 'border-sem-border border-b-transparent bg-sem-canvas font-medium text-sem-fg'
                              : 'text-sem-fg-muted hover:bg-sem-surface/50',
                        dragTabIndex === tabIndex ? 'opacity-50' : '',
                    ]"
                    :title="tab.private ? $t('nomadnet.private_tab') : undefined"
                    @click="selectTab(tab.id)"
                    @dragstart="onTabDragStart(tabIndex, $event)"
                    @dragover.prevent="onTabDragOver(tabIndex)"
                    @drop.prevent="onTabDrop(tabIndex)"
                    @dragend="onTabDragEnd"
                    @contextmenu="openTabContextMenu($event, tab)"
                >
                    <span class="min-w-0 flex-1 truncate text-left leading-none">{{ tabTitle(tab) }}</span>
                    <span
                        class="shrink-0 rounded p-0.5 text-sem-fg-muted opacity-0 transition-opacity hover:bg-sem-surface hover:text-sem-fg group-hover:opacity-100 group-focus-within:opacity-100"
                        :class="tab.private ? 'hover:bg-purple-800/60 hover:text-sem-info' : ''"
                        :title="$t('common.cancel')"
                        draggable="false"
                        @click.stop="closeTab(tab.id)"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-3.5 min-[900px]:size-4" />
                    </span>
                </button>
                <button
                    type="button"
                    class="mb-0 flex h-full w-8 min-[900px]:w-9 shrink-0 items-center justify-center rounded-lg text-sem-fg-muted transition-colors hover:bg-sem-surface/80 focus-ring-inset"
                    :title="$t('nomadnet.new_tab_shortcut')"
                    @click="addTab()"
                >
                    <MaterialDesignIcon icon-name="plus" class="size-4 min-[900px]:size-5" />
                </button>
                <button
                    v-if="privateTabsEnabled"
                    type="button"
                    class="mb-0 flex h-full w-8 min-[900px]:w-9 shrink-0 items-center justify-center rounded-lg text-purple-400 transition-colors hover:bg-purple-900/40 hover:text-purple-200 focus-ring-inset"
                    :title="$t('nomadnet.new_private_tab_shortcut')"
                    @click="addTab('', null, null, true, true)"
                >
                    <MaterialDesignIcon icon-name="incognito" class="size-4 min-[900px]:size-5" />
                </button>
                <NomadDownloadsMenu v-if="showTabStrip" />
                <div v-if="historyEnabled" class="relative flex h-full items-center shrink-0">
                    <button
                        ref="historyBtn"
                        type="button"
                        class="mb-0 flex h-full w-8 min-[900px]:w-9 shrink-0 items-center justify-center rounded-lg text-sem-fg-muted transition-colors hover:bg-sem-surface/80 cursor-pointer focus-ring-inset"
                        :title="$t('nomadnet.history')"
                        @click="showHistoryMenu = !showHistoryMenu"
                    >
                        <MaterialDesignIcon icon-name="history" class="size-4 min-[900px]:size-5" />
                    </button>
                </div>
            </div>
            <!-- history dropdown - fixed positioning so the scrollable strip doesn't clip it -->
            <Teleport to="body">
                <div
                    v-if="showHistoryMenu"
                    v-click-outside="{ handler: () => (showHistoryMenu = false), capture: true }"
                    class="fixed z-50 max-h-64 w-64 overflow-y-auto rounded-xl border border-sem-border bg-sem-surface shadow-lg"
                    :style="{ top: historyMenuTop + 'px', right: historyMenuRight + 'px' }"
                >
                    <div
                        class="px-3 py-2 text-xs font-semibold uppercase tracking-wider text-sem-fg-muted border-b border-sem-border"
                    >
                        {{ $t("nomadnet.history") }}
                    </div>
                    <div v-if="historyEntries.length === 0" class="px-3 py-4 text-center text-xs text-sem-fg-muted">
                        {{ $t("nomadnet.no_history") }}
                    </div>
                    <button
                        v-for="entry in historyEntries"
                        :key="`${entry.destinationHash}:${entry.path}:${entry.ts}`"
                        type="button"
                        class="flex w-full flex-col gap-0.5 px-3 py-2 text-left cursor-pointer hover:bg-sem-surface-muted transition-colors"
                        @click="onHistoryEntryClick(entry)"
                    >
                        <div class="truncate text-xs font-medium text-sem-fg">{{ entry.title || entry.path }}</div>
                        <div class="truncate font-mono text-[10px] text-sem-fg-muted">{{ entry.path }}</div>
                    </button>
                </div>
            </Teleport>
            <NomadDownloadsMenu v-if="!showTabStrip" floating />
        </div>

        <div class="relative flex flex-1 min-h-0 min-w-0 overflow-hidden">
            <template v-for="tab in tabs" :key="tab.id">
                <NomadNetworkPage
                    v-if="isTabMounted(tab.id)"
                    v-show="tab.id === activeTabId"
                    :ref="(el) => setPageRef(tab.id, el)"
                    class="absolute inset-0 flex min-h-0 min-w-0"
                    embedded
                    :tabs-enabled="tabsEnabled"
                    :is-active="tab.id === activeTabId && isRouteActive"
                    :is-private="Boolean(tab.private)"
                    :destination-hash="tab.destinationHash"
                    :initial-path="tab.initialPath"
                    @navigate="onTabNavigate(tab.id, $event)"
                    @open-node="onOpenNode"
                    @close-tab="closeTab(tab.id)"
                />
            </template>
        </div>

        <NomadBrowserContextMenu
            :show="contextMenu.show"
            :x="contextMenu.x"
            :y="contextMenu.y"
            :just-opened="contextMenu.justOpened"
            :has-active-page="contextMenuHasActivePage"
            :can-favourite="contextMenuCanFavourite"
            :is-favourite="contextMenuIsFavourite"
            :can-download-page="contextMenuCanDownloadPage"
            :show-tab-actions="showTabStrip"
            :can-close-tabs-right="contextMenuCanCloseTabsRight"
            :can-close-other-tabs="contextMenuCanCloseOtherTabs"
            :can-close-all-tabs="tabs.length > 1"
            :context-tab-is-private="Boolean(contextMenuTab?.private)"
            @close="closeContextMenu"
            @view-source="onContextViewSource"
            @reload="onContextReload"
            @favorite="onContextFavorite"
            @download-page="onContextDownloadPage"
            @new-private-tab="onContextNewPrivateTab"
            @close-tabs-right="onContextCloseTabsRight"
            @close-other-tabs="onContextCloseOtherTabs"
            @close-all-tabs="onContextCloseAllTabs"
        />
    </div>
</template>

<script setup>
import {
    computed,
    getCurrentInstance,
    nextTick,
    onActivated,
    onBeforeUnmount,
    onDeactivated,
    onMounted,
    provide,
    ref,
    watch,
} from "vue";
import { useI18n } from "vue-i18n";
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router";
import { useConfigStore } from "../../js/stores/configStore";
import NomadNetworkPage from "./NomadNetworkPage.vue";
import NomadBrowserContextMenu from "./NomadBrowserContextMenu.vue";
import NomadDownloadsMenu from "./NomadDownloadsMenu.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import GlobalEmitter from "../../js/GlobalEmitter";
import { EMITTER_EVENTS } from "../../js/constants";
import { loadNomadTabs, saveNomadTabs } from "../../js/browserLayoutStore";
import { getNomadHistory } from "../../js/nomadHistory";
import LinkUtils from "../../js/LinkUtils";
import ToastUtils from "../../js/ToastUtils";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";
import {
    afterHistoryRewind,
    captureHistoryPosition,
    shouldConsumeNomadBack,
} from "../../js/nomadnet/nomadHistoryBack.js";

defineOptions({ name: "NomadNetworkBrowser" });

const props = defineProps({
    destinationHash: {
        type: String,
        required: false,
        default: "",
    },
});

const instance = getCurrentInstance();

let globalT = null;
let cancelHistoryRewind = null;
try {
    globalT = useI18n({ useScope: "global" }).t;
} catch {
    globalT = null;
}

function t(key, params) {
    const translate = instance?.proxy?.$t;
    if (typeof translate === "function") {
        return translate(key, params);
    }
    if (globalT) {
        return globalT(key, params);
    }
    return key;
}
const injectedRoute = useRoute();
const injectedRouter = useRouter();

const emptyRoute = { name: "", params: {}, query: {}, fullPath: "" };

function currentRoute() {
    if (instance?.proxy?.$route != null) {
        return instance.proxy.$route;
    }
    return injectedRoute ?? emptyRoute;
}

function currentRouter() {
    const router = instance?.proxy?.$router ?? injectedRouter;
    if (router) {
        return router;
    }
    return {
        replace: () => Promise.resolve(),
        push: () => Promise.resolve(),
    };
}

const historyBtn = ref(null);
const tabs = ref([]);
const activeTabId = ref(null);
const nextTabId = ref(1);
const isWideViewport = ref(false);
const mediaQuery = ref(null);
const mediaQueryListener = ref(null);
const dragTabIndex = ref(null);
const pageRefs = ref({});
const mountedTabIds = ref({});
const contextMenu = ref({
    show: false,
    justOpened: false,
    x: 0,
    y: 0,
    tabId: null,
});
const isRouteActive = ref(true);
const showHistoryMenu = ref(false);
const historyPosition = ref(null);

const tabsEnabled = computed(() => useConfigStore().config?.nomad_tabs_enabled !== false);

const privateTabsEnabled = computed(() => useConfigStore().config?.nomad_private_tabs_enabled !== false);

const historyEnabled = computed(() => useConfigStore().config?.nomad_history_enabled !== false);

const showTabStrip = computed(() => isWideViewport.value && tabsEnabled.value && tabs.value.length > 0);

const activeTab = computed(() => tabs.value.find((tab) => tab.id === activeTabId.value) || null);

const tabLayoutSignature = computed(() => {
    const persistable = tabs.value.filter((tab) => !tab.private);
    const serialized = persistable
        .map((tab) => `${tab.destinationHash || ""}|${tab.path || ""}|${tab.title || ""}`)
        .join("\u241f");
    const activeIndex = persistable.findIndex((tab) => tab.id === activeTabId.value);
    return `${activeIndex}\u241e${serialized}`;
});

const contextTabIndex = computed(() => {
    const tabId = contextMenu.value.tabId ?? activeTabId.value;
    return tabs.value.findIndex((tab) => tab.id === tabId);
});

const contextMenuTab = computed(() => {
    const tabId = contextMenu.value.tabId ?? activeTabId.value;
    return tabs.value.find((tab) => tab.id === tabId) || null;
});

const contextPageRef = computed(() => {
    const tabId = contextMenu.value.tabId ?? activeTabId.value;
    return tabId != null ? pageRefs.value[tabId] || null : null;
});

const contextMenuHasActivePage = computed(() => {
    const page = contextPageRef.value;
    return Boolean(page?.selectedNode && page?.nodePagePath);
});

const contextMenuCanFavourite = computed(() => {
    if (contextMenuTab.value?.private) {
        return false;
    }
    return Boolean(contextPageRef.value?.selectedNode?.destination_hash);
});

const contextMenuIsFavourite = computed(() => {
    const page = contextPageRef.value;
    const hash = page?.selectedNode?.destination_hash;
    return hash && typeof page.isFavourite === "function" ? page.isFavourite(hash) : false;
});

const contextMenuCanDownloadPage = computed(() => {
    const page = contextPageRef.value;
    return Boolean(page?.nodePageContent && page?.nodePagePath && !page?.isFailedPageContent?.(page.nodePageContent));
});

const contextMenuCanCloseTabsRight = computed(
    () => contextTabIndex.value >= 0 && contextTabIndex.value < tabs.value.length - 1
);

const contextMenuCanCloseOtherTabs = computed(() => tabs.value.length > 1 && contextTabIndex.value >= 0);

const historyEntries = computed(() => getNomadHistory());

const historyMenuTop = computed(() => {
    const btn = historyBtn.value;
    if (!btn) return 32;
    return btn.getBoundingClientRect().bottom + 4;
});

const historyMenuRight = computed(() => {
    const btn = historyBtn.value;
    if (!btn) return 8;
    const rect = btn.getBoundingClientRect();
    return Math.max(8, window.innerWidth - rect.right);
});

function beforeRouteLeaveHandler(_to, _from, next) {
    const page = activeNomadPage();
    const hasTarget = Boolean(page && typeof page.hasNomadBackTarget === "function" && page.hasNomadBackTarget());
    if (!shouldConsumeNomadBack(historyPosition.value, hasTarget)) {
        next();
        return;
    }
    if (typeof cancelHistoryRewind === "function") {
        cancelHistoryRewind();
    }
    cancelHistoryRewind = afterHistoryRewind(() => {
        cancelHistoryRewind = null;
        if (page && typeof page.consumeNomadBack === "function") {
            page.consumeNomadBack();
        }
    });
    next(false);
}

try {
    onBeforeRouteLeave(beforeRouteLeaveHandler);
} catch {
    /* no router view */
}

function onActivatedHandler(host) {
    isRouteActive.value = true;
    rememberHistoryPosition();
    const route = host?.$route ?? currentRoute();
    applyIncomingNomadRoute(route);
}

function onDeactivatedHandler() {
    isRouteActive.value = false;
}

onActivated(() => onActivatedHandler(instance?.proxy));
onDeactivated(onDeactivatedHandler);

provide("nomadBrowserTabActions", {
    openContextMenu: openPageContextMenu,
    closeContextMenu: closeContextMenu,
    getContextTabId: () => contextMenu.value.tabId ?? activeTabId.value,
});

function applyIncomingNomadRoute(route) {
    if (route?.name !== "nomadnetwork") {
        return;
    }
    if (route.query?.newTab === "1") {
        consumeNewTabRouteQuery(route);
        return;
    }
    const destinationHash = (route.params?.destinationHash || props.destinationHash || "").trim();
    if (!destinationHash) {
        return;
    }
    const activeHash = (activeTab.value?.destinationHash || "").trim();
    const routePath = route.query?.path || null;
    if (destinationHash === activeHash) {
        // Same node, different page: drive the existing tab to the
        // requested path instead of showing its stale page.
        if (routePath && activeTab.value && routePath !== activeTab.value.path) {
            loadPathInTab(activeTab.value, destinationHash, routePath);
        }
        return;
    }
    onOpenNode({
        destinationHash,
        pagePath: routePath,
        activate: true,
    });
}

function onIdentitySwitched() {
    tabs.value = [];
    activeTabId.value = null;
    pageRefs.value = {};
    mountedTabIds.value = {};
    addTab();
    saveNomadTabs({ tabs: [], activeIndex: 0 });
}

function setupViewportWatcher() {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        isWideViewport.value = false;
        return;
    }
    mediaQuery.value = window.matchMedia("(min-width: 768px)");
    isWideViewport.value = mediaQuery.value.matches;
    mediaQueryListener.value = (event) => {
        isWideViewport.value = event.matches;
    };
    if (typeof mediaQuery.value.addEventListener === "function") {
        mediaQuery.value.addEventListener("change", mediaQueryListener.value);
    } else if (typeof mediaQuery.value.addListener === "function") {
        mediaQuery.value.addListener(mediaQueryListener.value);
    }
}

function teardownViewportWatcher() {
    if (!mediaQuery.value || !mediaQueryListener.value) {
        return;
    }
    if (typeof mediaQuery.value.removeEventListener === "function") {
        mediaQuery.value.removeEventListener("change", mediaQueryListener.value);
    } else if (typeof mediaQuery.value.removeListener === "function") {
        mediaQuery.value.removeListener(mediaQueryListener.value);
    }
    mediaQuery.value = null;
    mediaQueryListener.value = null;
}

function mountTab(tabId) {
    if (tabId == null || mountedTabIds.value[tabId]) {
        return;
    }
    mountedTabIds.value = { ...mountedTabIds.value, [tabId]: true };
}

function isTabMounted(tabId) {
    return Boolean(mountedTabIds.value[tabId]);
}

function unmountTab(tabId) {
    if (tabId == null || !mountedTabIds.value[tabId]) {
        return;
    }
    delete pageRefs.value[tabId];
    const nextMounted = { ...mountedTabIds.value };
    delete nextMounted[tabId];
    mountedTabIds.value = nextMounted;
}

function addTab(destinationHash = "", initialPath = null, title = null, activate = true, isPrivate = false) {
    const id = nextTabId.value++;
    tabs.value.push({
        id,
        destinationHash: destinationHash || "",
        initialPath: initialPath || null,
        path: initialPath || null,
        title: title || null,
        private: Boolean(isPrivate),
    });
    if (activate) {
        activeTabId.value = id;
        mountTab(id);
        syncRoute();
    }
    return id;
}

function onOpenNode(payload) {
    const destinationHash = payload?.destinationHash || "";
    const forceNewTab = payload?.forceNewTab === true;
    const openPrivate = payload?.private === true || Boolean(activeTab.value?.private);

    if (destinationHash && !forceNewTab) {
        const existing = tabs.value.find(
            (tab) => tab.destinationHash === destinationHash && Boolean(tab.private) === openPrivate
        );
        if (existing) {
            if (payload?.title) {
                existing.title = payload.title;
            }
            const pagePath = typeof payload?.pagePath === "string" && payload.pagePath ? payload.pagePath : null;
            if (pagePath && pagePath !== existing.path) {
                loadPathInTab(existing, destinationHash, pagePath);
            }
            if (payload?.activate !== false) {
                selectTab(existing.id);
            }
            return;
        }
    }

    addTab(
        destinationHash,
        payload?.pagePath || null,
        payload?.title || null,
        payload?.activate !== false,
        openPrivate
    );
}

// Drives an existing tab to a different page on the same node. The
// tab record is updated so unmounted tabs pick the path up when they
// mount, and the live page component loads it when mounted.
function loadPathInTab(tab, destinationHash, pagePath) {
    if (!tab || !pagePath) {
        return;
    }
    tab.initialPath = pagePath;
    tab.path = pagePath;
    const page = pageRefs.value[tab.id];
    if (page && typeof page.onNodePageUrlClick === "function") {
        page.onNodePageUrlClick(`${destinationHash}:${pagePath}`);
    }
}

function selectRelativeTab(offset) {
    if (tabs.value.length < 2) {
        return;
    }
    const index = tabs.value.findIndex((tab) => tab.id === activeTabId.value);
    if (index === -1) {
        return;
    }
    const nextIndex = (index + offset + tabs.value.length) % tabs.value.length;
    selectTab(tabs.value[nextIndex].id);
}

function selectTabByIndex(index) {
    if (index >= 0 && index < tabs.value.length) {
        selectTab(tabs.value[index].id);
    }
}

function handleKeydown(event) {
    if (!tabsEnabled.value || currentRoute()?.name !== "nomadnetwork") {
        return;
    }

    const isMac = navigator.platform.toUpperCase().indexOf("MAC") >= 0;
    const mod = isMac ? event.metaKey : event.ctrlKey;
    const hasModifier = event.ctrlKey || event.metaKey || event.altKey;
    const isInput =
        ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
    if (isInput && !hasModifier) {
        return;
    }

    const key = event.key.toLowerCase();

    if (mod && key === "t") {
        event.preventDefault();
        event.stopPropagation();
        addTab();
        return;
    }
    if (mod && event.shiftKey && key === "p") {
        event.preventDefault();
        event.stopPropagation();
        addTab("", null, null, true, true);
        return;
    }
    if (mod && key === "w") {
        event.preventDefault();
        event.stopPropagation();
        if (activeTabId.value != null) {
            closeTab(activeTabId.value);
        }
        return;
    }
    if (event.ctrlKey && key === "tab") {
        event.preventDefault();
        event.stopPropagation();
        selectRelativeTab(event.shiftKey ? -1 : 1);
        return;
    }
    if (event.ctrlKey && key === "pageup") {
        event.preventDefault();
        event.stopPropagation();
        selectRelativeTab(-1);
        return;
    }
    if (event.ctrlKey && key === "pagedown") {
        event.preventDefault();
        event.stopPropagation();
        selectRelativeTab(1);
        return;
    }
    if (mod && key >= "1" && key <= "9") {
        event.preventDefault();
        event.stopPropagation();
        selectTabByIndex(parseInt(key, 10) - 1);
    }
}

function restoreTabs(routeHash, routePath, forceNewTab = false) {
    const saved = loadNomadTabs();
    if (!saved || saved.tabs.length === 0) {
        return false;
    }

    tabs.value = saved.tabs
        .map((tab) => ({
            id: nextTabId.value++,
            destinationHash:
                typeof tab.destinationHash === "string" && /^[0-9a-fA-F]{32}$/.test(tab.destinationHash)
                    ? tab.destinationHash
                    : "",
            initialPath: sanitizeNomadTabPath(tab.path),
            path: sanitizeNomadTabPath(tab.path),
            title: typeof tab.title === "string" ? tab.title : null,
            private: false,
        }))
        .filter((tab) => !isExternalNomadTabPath(tab.path));

    if (tabs.value.length === 0) {
        return false;
    }

    const activeIndex =
        Number.isInteger(saved.activeIndex) && saved.activeIndex >= 0 && saved.activeIndex < tabs.value.length
            ? saved.activeIndex
            : 0;
    activeTabId.value = tabs.value[activeIndex].id;

    if (routeHash) {
        if (forceNewTab) {
            addTab(routeHash, routePath);
        } else {
            const existing = tabs.value.find((tab) => tab.destinationHash === routeHash);
            if (existing) {
                activeTabId.value = existing.id;
            } else {
                addTab(routeHash, routePath);
            }
        }
    }

    syncRoute();
    return true;
}

function sanitizeNomadTabPath(path) {
    if (typeof path !== "string" || path.length === 0) {
        return null;
    }
    if (LinkUtils.httpUrlHrefOrNull(path.trim())) {
        return null;
    }
    return path;
}

function isExternalNomadTabPath(path) {
    return typeof path === "string" && LinkUtils.httpUrlHrefOrNull(path.trim()) != null;
}

function persistTabs() {
    const persistable = tabs.value.filter((tab) => !tab.private);
    if (persistable.length === 0) {
        saveNomadTabs({ tabs: [], activeIndex: 0 });
        return;
    }
    let activeIndex = persistable.findIndex((tab) => tab.id === activeTabId.value);
    if (activeIndex < 0) {
        activeIndex = 0;
    }
    saveNomadTabs({
        tabs: persistable.map((tab) => ({
            destinationHash: tab.destinationHash || "",
            path: sanitizeNomadTabPath(tab.path),
            title: tab.title || null,
        })),
        activeIndex,
    });
}

function selectTab(tabId) {
    if (activeTabId.value === tabId) {
        return;
    }
    const tab = tabs.value.find((entry) => entry.id === tabId);
    if (!tab) {
        ToastUtils.warning(t("nomadnet.tab_switch_failed"));
        return;
    }
    activeTabId.value = tabId;
    mountTab(tabId);
    syncRoute();
    nextTick(() => {
        verifyActiveTabPage(tab);
    });
}

function verifyActiveTabPage(tab) {
    const page = pageRefs.value[tab.id];
    if (!page || typeof page.getEmbeddedTabStateHash !== "function") {
        return;
    }
    const expectedHash = (tab.destinationHash || "").trim();
    const loadedHash = page.getEmbeddedTabStateHash();
    if (!expectedHash || !loadedHash || expectedHash === loadedHash) {
        return;
    }
    if (typeof page.restoreEmbeddedTabState === "function") {
        page.restoreEmbeddedTabState(expectedHash, tab.path);
    }
    ToastUtils.warning(t("nomadnet.tab_content_mismatch"));
}

function onTabDragStart(index, event) {
    dragTabIndex.value = index;
    if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", String(index));
    }
}

function onTabDragOver(index) {
    if (dragTabIndex.value === null || dragTabIndex.value === index) {
        return;
    }
    const [moved] = tabs.value.splice(dragTabIndex.value, 1);
    tabs.value.splice(index, 0, moved);
    dragTabIndex.value = index;
}

function onTabDrop() {
    dragTabIndex.value = null;
    persistTabs();
}

function onTabDragEnd() {
    dragTabIndex.value = null;
}

function closeTab(tabId) {
    const index = tabs.value.findIndex((tab) => tab.id === tabId);
    if (index === -1) {
        return;
    }

    const wasActive = tabs.value[index].id === activeTabId.value;
    tabs.value.splice(index, 1);
    unmountTab(tabId);

    if (tabs.value.length === 0) {
        addTab();
        return;
    }

    if (wasActive) {
        const neighbour = tabs.value[index] || tabs.value[index - 1] || tabs.value[0];
        activeTabId.value = neighbour.id;
        mountTab(neighbour.id);
    }
    syncRoute();
}

function onTabNavigate(tabId, payload) {
    const tab = tabs.value.find((entry) => entry.id === tabId);
    if (!tab) {
        return;
    }
    if (payload?.destinationHash != null) {
        tab.destinationHash = payload.destinationHash;
    }
    if (payload?.pagePath != null) {
        tab.path = payload.pagePath;
    }
    if (payload?.title != null) {
        tab.title = payload.title;
    }
    if (tab.id === activeTabId.value) {
        syncRoute();
    }
}

function tabTitle(tab) {
    if (tab.title) {
        return tab.title;
    }
    if (tab.destinationHash) {
        return tab.destinationHash.slice(0, 12);
    }
    return tab.private ? t("nomadnet.private_tab") : t("nomadnet.new_tab");
}

function onContextNewPrivateTab() {
    closeContextMenu();
    addTab("", null, null, true, true);
}

function onHistoryEntryClick(entry) {
    showHistoryMenu.value = false;
    currentRouter().push({
        name: "nomadnetwork",
        params: { destinationHash: entry.destinationHash },
        query: { path: entry.path },
    });
}

function syncRoute() {
    const tab = activeTab.value;
    // Private tabs keep destination state in memory only (SearXNG-style).
    // Do not put the hash or page path in the URL bar, history, or window title.
    const targetHash = tab?.private ? "" : tab?.destinationHash || "";
    const currentHash = currentRoute()?.params?.destinationHash || "";
    const currentPath = currentRoute()?.query?.path || "";
    const needsClearPrivateQuery = Boolean(tab?.private) && Boolean(currentPath);
    if (targetHash === currentHash && !needsClearPrivateQuery) {
        return;
    }
    const routeOptions = {
        name: "nomadnetwork",
        params: { destinationHash: targetHash },
    };
    if (currentRoute()?.query) {
        routeOptions.query = { ...currentRoute().query };
        delete routeOptions.query.path;
        delete routeOptions.query.archive_id;
        delete routeOptions.query.newTab;
    }
    currentRouter()
        .replace(routeOptions)
        .catch(() => {});
}

function handleNomadOpenNode(payload) {
    const destinationHash = (payload?.destinationHash || "").trim();
    if (!destinationHash) {
        return;
    }
    try {
        if (currentRoute()?.name !== "nomadnetwork") {
            currentRouter()
                .push({
                    name: "nomadnetwork",
                    params: { destinationHash },
                    query: { newTab: "1" },
                })
                .then(() => {
                    consumeNewTabRouteQuery(currentRoute());
                })
                .catch(() => {
                    ToastUtils.error(t("nomadnet.open_node_failed"));
                });
            return;
        }
        onOpenNode({
            ...payload,
            destinationHash,
            forceNewTab: payload?.forceNewTab !== false,
        });
    } catch (e) {
        console.error(e);
        ToastUtils.error(t("nomadnet.open_node_failed"));
    }
}

function consumeNewTabRouteQuery(route) {
    if (route?.name !== "nomadnetwork" || route.query?.newTab !== "1") {
        return;
    }
    const destinationHash = (route.params?.destinationHash || "").trim();
    if (!destinationHash) {
        return;
    }
    clearNewTabQuery();
    onOpenNode({
        destinationHash,
        pagePath: route.query?.path || null,
        forceNewTab: true,
    });
}

function clearNewTabQuery() {
    if (currentRoute()?.query?.newTab !== "1") {
        return;
    }
    const query = { ...currentRoute().query };
    delete query.newTab;
    currentRouter()
        .replace({ ...currentRoute(), query })
        .catch(() => {});
}

function setPageRef(tabId, el) {
    if (el) {
        pageRefs.value[tabId] = el;
        return;
    }
    delete pageRefs.value[tabId];
}

function activeNomadPage() {
    const tabId = activeTabId.value;
    return tabId != null ? pageRefs.value[tabId] || null : null;
}

function rememberHistoryPosition() {
    historyPosition.value = captureHistoryPosition(historyPosition.value);
}

function openTabContextMenu(event, tab) {
    if (!shouldOpenCustomContextMenu(event)) {
        return;
    }
    if (event && typeof event.preventDefault === "function") {
        event.preventDefault();
    }
    selectTab(tab.id);
    contextMenu.value = {
        show: true,
        justOpened: true,
        x: event.clientX,
        y: event.clientY,
        tabId: tab.id,
    };
    setTimeout(() => {
        contextMenu.value.justOpened = false;
    }, 50);
}

function openPageContextMenu(event) {
    contextMenu.value = {
        show: true,
        justOpened: true,
        x: event.clientX,
        y: event.clientY,
        tabId: activeTabId.value,
    };
    setTimeout(() => {
        contextMenu.value.justOpened = false;
    }, 50);
}

function closeContextMenu() {
    contextMenu.value.show = false;
}

async function runContextPageAction(actionFn) {
    const page = contextPageRef.value;
    if (!page) {
        ToastUtils.warning(t("nomadnet.context_menu_page_unavailable"));
        closeContextMenu();
        return;
    }
    try {
        await actionFn(page);
    } catch (error) {
        console.error("nomad browser context menu action failed", error);
        ToastUtils.error(t("nomadnet.context_menu_action_failed"));
    } finally {
        closeContextMenu();
    }
}

function onContextViewSource() {
    runContextPageAction((page) => page.showPageSource());
}

function onContextReload() {
    runContextPageAction((page) => page.reloadNodePage());
}

function onContextFavorite() {
    runContextPageAction((page) => page.toggleFavouriteFromContext());
}

function onContextDownloadPage() {
    runContextPageAction((page) => page.downloadPageToDisk());
}

function onContextCloseTabsRight() {
    const tabId = contextMenu.value.tabId ?? activeTabId.value;
    closeTabsToRight(tabId);
    closeContextMenu();
}

function onContextCloseOtherTabs() {
    const tabId = contextMenu.value.tabId ?? activeTabId.value;
    closeOtherTabs(tabId);
    closeContextMenu();
}

function onContextCloseAllTabs() {
    closeAllTabs();
    closeContextMenu();
}

function closeTabsToRight(tabId) {
    const index = tabs.value.findIndex((tab) => tab.id === tabId);
    if (index === -1) {
        return;
    }
    const removeIds = tabs.value.slice(index + 1).map((tab) => tab.id);
    removeIds.forEach((id) => closeTab(id));
}

function closeOtherTabs(tabId) {
    const keepId = tabId;
    const removeIds = tabs.value.filter((tab) => tab.id !== keepId).map((tab) => tab.id);
    removeIds.forEach((id) => closeTab(id));
    selectTab(keepId);
}

function closeAllTabs() {
    tabs.value = [];
    pageRefs.value = {};
    addTab();
}

watch(tabLayoutSignature, () => {
    persistTabs();
});

watch(
    () => currentRoute().fullPath + JSON.stringify(currentRoute().query) + JSON.stringify(currentRoute().params),
    () => {
        const to = currentRoute();
        applyIncomingNomadRoute(to);
        if (to?.name === "nomadnetwork") {
            rememberHistoryPosition();
        }
    }
);

onMounted(() => {
    setupViewportWatcher();
    window.addEventListener("keydown", handleKeydown, true);

    const initialHash = (props.destinationHash || currentRoute()?.params?.destinationHash || "").trim();
    const initialPath = currentRoute()?.query?.path || null;
    const forceNewTab = currentRoute()?.query?.newTab === "1";

    if (!restoreTabs(initialHash, initialPath, forceNewTab)) {
        addTab(initialHash, initialPath);
    }
    if (forceNewTab) {
        clearNewTabQuery();
    }

    GlobalEmitter.on(EMITTER_EVENTS.NOMAD_OPEN_NODE, handleNomadOpenNode);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    mountTab(activeTabId.value);
    rememberHistoryPosition();
});

onBeforeUnmount(() => {
    if (typeof cancelHistoryRewind === "function") {
        cancelHistoryRewind();
        cancelHistoryRewind = null;
    }
    GlobalEmitter.off(EMITTER_EVENTS.NOMAD_OPEN_NODE, handleNomadOpenNode);
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    teardownViewportWatcher();
    window.removeEventListener("keydown", handleKeydown, true);
});
</script>
