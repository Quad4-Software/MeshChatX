<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div class="flex flex-1 min-w-0 h-full flex-col overflow-hidden bg-sem-canvas text-sem-fg">
        <div
            v-if="showTabStrip"
            class="flex h-9 shrink-0 items-stretch overflow-x-auto border-b border-sem-border bg-sem-surface-muted"
            role="tablist"
        >
            <button
                v-for="tab in tabs"
                :key="tab.id"
                type="button"
                role="tab"
                :aria-selected="tab.id === activeTabId"
                class="group flex min-w-[7rem] max-w-[14rem] items-center gap-1.5 border-r border-sem-border px-3 text-sm transition-colors focus-ring-inset"
                :class="
                    tab.id === activeTabId
                        ? 'bg-sem-canvas font-medium text-sem-fg'
                        : 'text-sem-fg-muted hover:bg-sem-surface/80'
                "
                @click="selectTab(tab.id)"
                @contextmenu="openTabContextMenu($event, tab)"
            >
                <MaterialDesignIcon icon-name="map" class="size-4 shrink-0 opacity-70" />
                <input
                    v-if="renamingTabId === tab.id"
                    ref="renameInput"
                    v-model="renameDraft"
                    type="text"
                    class="min-w-0 flex-1 border-b border-sem-accent bg-transparent text-sm text-sem-fg outline-hidden"
                    :maxlength="64"
                    @click.stop
                    @keydown.enter.prevent="commitRename"
                    @keydown.esc.prevent="cancelRename"
                    @blur="commitRename"
                />
                <span
                    v-else
                    class="min-w-0 flex-1 truncate text-left"
                    :title="$t('map.tab_rename_hint')"
                    @dblclick.stop="startRename(tab.id)"
                    @touchend.stop="onTabLabelTouchEnd(tab, $event)"
                >
                    {{ tabTitle(tab) }}
                </span>
                <span
                    class="shrink-0 rounded p-0.5 text-sem-fg-muted opacity-0 transition-opacity hover:bg-sem-surface hover:text-sem-fg group-hover:opacity-100 group-focus-within:opacity-100"
                    :title="$t('common.cancel')"
                    @click.stop="closeTab(tab.id)"
                >
                    <MaterialDesignIcon icon-name="close" class="size-4" />
                </span>
            </button>
            <button
                type="button"
                class="flex w-9 shrink-0 items-center justify-center text-sem-fg-muted transition-colors hover:bg-sem-surface/80 focus-ring-inset"
                :title="$t('map.new_tab_shortcut')"
                @click="addTab()"
            >
                <MaterialDesignIcon icon-name="plus" class="size-5" />
            </button>
        </div>

        <div class="flex flex-1 min-h-0 min-w-0 overflow-hidden">
            <MapPage
                v-for="tab in tabs"
                v-show="tab.id === activeTabId"
                :key="tab.storageId"
                embedded
                :tab-storage-id="tab.storageId"
                :tab-title="tabTitle(tab)"
                :is-active-tab="tab.id === activeTabId && isRouteActive"
                @update-title="onMapUpdateTitle(tab.id, $event)"
            />
        </div>

        <MapTabContextMenu
            :show="tabContextMenu.show"
            :x="tabContextMenu.x"
            :y="tabContextMenu.y"
            :just-opened="tabContextMenu.justOpened"
            :can-close-right="tabContextMenuCanCloseRight"
            :can-close-others="tabs.length > 1"
            :can-close-all="tabs.length > 1"
            @close="tabContextMenu.show = false"
            @rename="onContextRenameTab"
            @new-tab="onContextNewTab"
            @close-tab="onContextCloseTab"
            @close-right="onContextCloseTabsRight"
            @close-others="onContextCloseOtherTabs"
            @close-all="onContextCloseAllTabs"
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
    ref,
    watch,
} from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { useConfigStore } from "../../js/stores/configStore";
import MapPage from "./MapPage.vue";
import MapTabContextMenu from "./internal/MapTabContextMenu.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import TileCache from "../../js/TileCache";
import GlobalEmitter from "../../js/GlobalEmitter";
import { EMITTER_EVENTS } from "../../js/constants";
import { loadMapTabs, saveMapTabs } from "../../js/browserLayoutStore";
import { LEGACY_MAP_STATE_KEY, legacyMapTabStateKey, mapViewStateKey } from "../../js/mapStateKeys.js";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";

defineOptions({ name: "MapBrowser" });

const DOUBLE_TAP_MS = 400;

function createStorageId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }
    return `map-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

let t;
try {
    ({ t } = useI18n({ useScope: "global" }));
} catch {
    const instance = getCurrentInstance();
    t = (key, params) => {
        const proxyT = instance?.proxy?.$t;
        if (typeof proxyT === "function") {
            return proxyT(key, params);
        }
        return key;
    };
}

const mapBrowserInstance = getCurrentInstance();
let routerRoute = null;
try {
    routerRoute = useRoute();
} catch {
    routerRoute = null;
}

function currentRouteName() {
    return mapBrowserInstance?.proxy?.$route?.name ?? routerRoute?.name;
}

const tabs = ref([]);
const activeTabId = ref(null);
const nextTabId = ref(1);
const nextTabNumber = ref(1);
const isWideViewport = ref(false);
let mediaQuery = null;
let mediaQueryListener = null;
const renamingTabId = ref(null);
const renameDraft = ref("");
const lastLabelTap = ref({ tabId: null, time: 0 });
const isRouteActive = ref(true);

function activateMapRoute() {
    isRouteActive.value = true;
}

function deactivateMapRoute() {
    isRouteActive.value = false;
}

onActivated(activateMapRoute);
onDeactivated(deactivateMapRoute);
const tabContextMenu = ref({
    show: false,
    justOpened: false,
    x: 0,
    y: 0,
    tabId: null,
});
const renameInput = ref(null);

const showTabStrip = computed(() => isWideViewport.value && tabs.value.length > 0);
const activeTab = computed(() => tabs.value.find((tab) => tab.id === activeTabId.value) || null);
const tabContextMenuTabIndex = computed(() => tabs.value.findIndex((tab) => tab.id === tabContextMenu.value.tabId));
const tabContextMenuCanCloseRight = computed(() => {
    const index = tabContextMenuTabIndex.value;
    return index >= 0 && index < tabs.value.length - 1;
});
const tabLayoutSignature = computed(() => {
    const tabParts = tabs.value
        .map((tab) => `${tab.storageId || ""}|${tab.title || ""}|${tab.userRenamed ? "1" : "0"}`)
        .join("\u241f");
    const activeIndex = tabs.value.findIndex((tab) => tab.id === activeTabId.value);
    return `${activeIndex}\u241e${tabParts}`;
});

watch(tabLayoutSignature, () => {
    persistTabs();
});

function onIdentitySwitched() {
    tabs.value = [];
    activeTabId.value = null;
    saveMapTabs({ tabs: [], activeIndex: 0 });
    const storageId = createStorageId();
    void addTab(null, true, storageId);
}

function setupViewportWatcher() {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        isWideViewport.value = false;
        return;
    }
    mediaQuery = window.matchMedia("(min-width: 768px)");
    isWideViewport.value = mediaQuery.matches;
    mediaQueryListener = (event) => {
        isWideViewport.value = event.matches;
    };
    if (typeof mediaQuery.addEventListener === "function") {
        mediaQuery.addEventListener("change", mediaQueryListener);
    } else if (typeof mediaQuery.addListener === "function") {
        mediaQuery.addListener(mediaQueryListener);
    }
}

function teardownViewportWatcher() {
    if (!mediaQuery || !mediaQueryListener) {
        return;
    }
    if (typeof mediaQuery.removeEventListener === "function") {
        mediaQuery.removeEventListener("change", mediaQueryListener);
    } else if (typeof mediaQuery.removeListener === "function") {
        mediaQuery.removeListener(mediaQueryListener);
    }
    mediaQuery = null;
    mediaQueryListener = null;
}

function defaultTabTitle(tabNumber = nextTabNumber.value) {
    return t("map.tab_default_name", { number: tabNumber });
}

function addTab(title = null, activate = true, storageId = null) {
    const tabNumber = nextTabNumber.value++;
    const id = nextTabId.value++;
    const resolvedStorageId = storageId || createStorageId();
    tabs.value.push({
        id,
        storageId: resolvedStorageId,
        title: title || defaultTabTitle(tabNumber),
        userRenamed: Boolean(title),
        tabNumber,
    });
    if (activate) {
        activeTabId.value = id;
    }
    return id;
}

function tabTitle(tab) {
    if (tab.title) {
        return tab.title;
    }
    return t("map.new_tab");
}

function onMapUpdateTitle(tabId, title) {
    const tab = tabs.value.find((entry) => entry.id === tabId);
    if (!tab || tab.userRenamed) {
        return;
    }
    const trimmed = typeof title === "string" ? title.trim() : "";
    if (!trimmed) {
        return;
    }
    tab.title = trimmed.slice(0, 64);
}

function startRename(tabId) {
    const tab = tabs.value.find((entry) => entry.id === tabId);
    if (!tab) {
        return;
    }
    renamingTabId.value = tabId;
    renameDraft.value = tabTitle(tab);
    nextTick(() => {
        const input = renameInput.value;
        const el = Array.isArray(input) ? input.find((node) => node) : input;
        el?.focus?.();
        el?.select?.();
    });
}

function commitRename() {
    if (renamingTabId.value == null) {
        return;
    }
    const tab = tabs.value.find((entry) => entry.id === renamingTabId.value);
    if (tab) {
        const trimmed = renameDraft.value.trim();
        tab.title = trimmed || defaultTabTitle(nextTabNumber.value - 1);
        tab.userRenamed = Boolean(trimmed);
    }
    renamingTabId.value = null;
    renameDraft.value = "";
}

function cancelRename() {
    renamingTabId.value = null;
    renameDraft.value = "";
}

function onTabLabelTouchEnd(tab, event) {
    const now = Date.now();
    if (lastLabelTap.value.tabId === tab.id && now - lastLabelTap.value.time <= DOUBLE_TAP_MS) {
        lastLabelTap.value = { tabId: null, time: 0 };
        startRename(tab.id);
        event.preventDefault();
        return;
    }
    lastLabelTap.value = { tabId: tab.id, time: now };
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
    if (!isWideViewport.value || currentRouteName() !== "map") {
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

async function migrateLegacyMapState(storageId) {
    try {
        const identityHash = useConfigStore().config?.identity_hash || null;
        const tabKey = mapViewStateKey(identityHash, storageId);
        const existing = await TileCache.getMapState(tabKey);
        if (existing) {
            return;
        }
        const unscopedTab = await TileCache.getMapState(legacyMapTabStateKey(storageId));
        if (unscopedTab) {
            await TileCache.setMapState(tabKey, unscopedTab);
            return;
        }
        const legacy = await TileCache.getMapState(LEGACY_MAP_STATE_KEY);
        if (!legacy) {
            return;
        }
        await TileCache.setMapState(tabKey, legacy);
    } catch {
        // migration is best-effort
    }
}

async function restoreTabs() {
    const saved = loadMapTabs();
    if (!saved || saved.tabs.length === 0) {
        return false;
    }

    let maxTabNumber = 0;
    tabs.value = saved.tabs.map((tab, index) => {
        const tabNumber = Number.isInteger(tab.tabNumber) && tab.tabNumber > 0 ? tab.tabNumber : index + 1;
        maxTabNumber = Math.max(maxTabNumber, tabNumber);
        return {
            id: nextTabId.value++,
            storageId: typeof tab.storageId === "string" && tab.storageId ? tab.storageId : createStorageId(),
            title: typeof tab.title === "string" && tab.title ? tab.title : defaultTabTitle(tabNumber),
            userRenamed: tab.userRenamed === true,
            tabNumber,
        };
    });

    if (tabs.value.length === 0) {
        return false;
    }

    nextTabNumber.value = maxTabNumber + 1;

    const activeIndex =
        Number.isInteger(saved.activeIndex) && saved.activeIndex >= 0 && saved.activeIndex < tabs.value.length
            ? saved.activeIndex
            : 0;
    activeTabId.value = tabs.value[activeIndex].id;

    await migrateLegacyMapState(tabs.value[0].storageId);
    return true;
}

function persistTabs() {
    const activeIndex = tabs.value.findIndex((tab) => tab.id === activeTabId.value);
    saveMapTabs({
        tabs: tabs.value.map((tab) => ({
            storageId: tab.storageId,
            title: tab.title || null,
            userRenamed: tab.userRenamed === true,
            tabNumber: tab.tabNumber || null,
        })),
        activeIndex: activeIndex < 0 ? 0 : activeIndex,
    });
}

function openTabContextMenu(event, tab) {
    if (!shouldOpenCustomContextMenu(event)) {
        return;
    }
    if (event && typeof event.preventDefault === "function") {
        event.preventDefault();
    }
    selectTab(tab.id);
    tabContextMenu.value = {
        show: true,
        justOpened: true,
        x: event.clientX,
        y: event.clientY,
        tabId: tab.id,
    };
    setTimeout(() => {
        tabContextMenu.value.justOpened = false;
    }, 50);
}

function onContextRenameTab() {
    const tabId = tabContextMenu.value.tabId;
    tabContextMenu.value.show = false;
    if (tabId != null) {
        startRename(tabId);
    }
}

function onContextNewTab() {
    tabContextMenu.value.show = false;
    addTab();
}

function onContextCloseTab() {
    const tabId = tabContextMenu.value.tabId;
    tabContextMenu.value.show = false;
    if (tabId != null) {
        closeTab(tabId);
    }
}

function onContextCloseTabsRight() {
    const tabId = tabContextMenu.value.tabId;
    tabContextMenu.value.show = false;
    const index = tabs.value.findIndex((tab) => tab.id === tabId);
    if (index === -1) {
        return;
    }
    for (const tab of tabs.value.slice(index + 1)) {
        closeTab(tab.id);
    }
}

function onContextCloseOtherTabs() {
    const keepId = tabContextMenu.value.tabId;
    tabContextMenu.value.show = false;
    for (const tab of [...tabs.value]) {
        if (tab.id !== keepId) {
            closeTab(tab.id);
        }
    }
}

function onContextCloseAllTabs() {
    tabContextMenu.value.show = false;
    for (const tab of [...tabs.value]) {
        closeTab(tab.id);
    }
}

function selectTab(tabId) {
    if (renamingTabId.value != null) {
        commitRename();
    }
    if (activeTabId.value === tabId) {
        return;
    }
    activeTabId.value = tabId;
}

function closeTab(tabId) {
    if (renamingTabId.value === tabId) {
        cancelRename();
    }

    const index = tabs.value.findIndex((tab) => tab.id === tabId);
    if (index === -1) {
        return;
    }

    const closing = tabs.value[index];
    const wasActive = closing.id === activeTabId.value;
    tabs.value.splice(index, 1);

    if (tabs.value.length === 0) {
        addTab();
        return;
    }

    if (wasActive) {
        const neighbour = tabs.value[index] || tabs.value[index - 1] || tabs.value[0];
        activeTabId.value = neighbour.id;
    }
}

onMounted(async () => {
    setupViewportWatcher();
    window.addEventListener("keydown", handleKeydown, true);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);

    if (!(await restoreTabs())) {
        const storageId = createStorageId();
        await migrateLegacyMapState(storageId);
        await addTab(null, true, storageId);
    }
});

onBeforeUnmount(() => {
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    teardownViewportWatcher();
    window.removeEventListener("keydown", handleKeydown, true);
});

defineExpose({
    tabs,
    activeTabId,
    nextTabId,
    nextTabNumber,
    isWideViewport,
    renamingTabId,
    renameDraft,
    lastLabelTap,
    isRouteActive,
    activateMapRoute,
    deactivateMapRoute,
    tabContextMenu,
    showTabStrip,
    activeTab,
    tabContextMenuTabIndex,
    tabContextMenuCanCloseRight,
    tabLayoutSignature,
    addTab,
    tabTitle,
    onMapUpdateTitle,
    startRename,
    commitRename,
    cancelRename,
    onTabLabelTouchEnd,
    selectRelativeTab,
    selectTabByIndex,
    handleKeydown,
    migrateLegacyMapState,
    restoreTabs,
    persistTabs,
    openTabContextMenu,
    onContextRenameTab,
    onContextNewTab,
    onContextCloseTab,
    onContextCloseTabsRight,
    onContextCloseOtherTabs,
    onContextCloseAllTabs,
    selectTab,
    closeTab,
    onIdentitySwitched,
    setupViewportWatcher,
    teardownViewportWatcher,
    defaultTabTitle,
});
</script>
