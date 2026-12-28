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
import { afterHistoryRewind, shouldConsumeNomadBack } from "../../js/nomadnet/nomadHistoryBack.js";
import { onBeforeUnmount } from "vue";
import { onBeforeRouteLeave } from "vue-router";
import NomadNetworkPage from "./NomadNetworkPage.vue";
import NomadBrowserContextMenu from "./NomadBrowserContextMenu.vue";
import NomadDownloadsMenu from "./NomadDownloadsMenu.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import { useNomadNetworkBrowser } from "./useNomadNetworkBrowser.js";

defineOptions({ name: "NomadNetworkBrowser" });

const props = defineProps({
    destinationHash: {
        type: String,
        required: false,
        default: "",
    },
});

const browser = useNomadNetworkBrowser(props);
const {
    t,
    isTabMounted,
    addTab,
    onOpenNode,
    selectTab,
    onTabDragStart,
    onTabDragOver,
    onTabDrop,
    onTabDragEnd,
    closeTab,
    onTabNavigate,
    tabTitle,
    onContextNewPrivateTab,
    onHistoryEntryClick,
    setPageRef,
    openTabContextMenu,
    closeContextMenu,
    onContextViewSource,
    onContextReload,
    onContextFavorite,
    onContextDownloadPage,
    onContextCloseTabsRight,
    onContextCloseOtherTabs,
    onContextCloseAllTabs,
    historyBtn,
    tabs,
    activeTabId,
    dragTabIndex,
    contextMenu,
    isRouteActive,
    showHistoryMenu,
    tabsEnabled,
    privateTabsEnabled,
    historyEnabled,
    showTabStrip,
    contextMenuTab,
    contextMenuHasActivePage,
    contextMenuCanFavourite,
    contextMenuIsFavourite,
    contextMenuCanDownloadPage,
    contextMenuCanCloseTabsRight,
    contextMenuCanCloseOtherTabs,
    historyEntries,
    historyMenuTop,
    historyMenuRight,
} = browser;

let cancelHistoryRewind = null;

function beforeRouteLeaveHandler(_to, _from, next) {
    const page = browser.activeNomadPage();
    const hasTarget = Boolean(page && typeof page.hasNomadBackTarget === "function" && page.hasNomadBackTarget());
    if (!shouldConsumeNomadBack(browser.historyPosition.value, hasTarget)) {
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

onBeforeUnmount(() => {
    if (typeof cancelHistoryRewind === "function") {
        cancelHistoryRewind();
        cancelHistoryRewind = null;
    }
});

defineExpose({
    ...browser,
    beforeRouteLeaveHandler,
});
</script>
