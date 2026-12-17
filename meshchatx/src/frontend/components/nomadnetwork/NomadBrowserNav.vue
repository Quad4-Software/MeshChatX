<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- browser navigation -->
    <div
        class="nomad-browser-chrome flex w-full min-w-0 items-center gap-0.5 overflow-x-auto border-b border-sem-border bg-sem-surface px-2 py-0.5 sm:gap-1 sm:px-3"
    >
        <IconButton
            class="nomad-icon-btn shrink-0"
            :title="$t('nomadnet.nav_home')"
            @click="loadNodePage(selectedNode.destination_hash, defaultNodePagePath)"
        >
            <MaterialDesignIcon icon-name="home" class="size-5" />
        </IconButton>
        <IconButton
            class="nomad-icon-btn hidden lg:inline-flex shrink-0"
            :title="$t('common.refresh')"
            @click="reloadNodePage"
        >
            <MaterialDesignIcon icon-name="refresh" class="size-5" />
        </IconButton>
        <button
            type="button"
            class="nomad-labeled-btn hidden lg:inline-flex shrink-0"
            :title="isShowingNodePageSource ? $t('nomadnet.hide_source') : $t('nomadnet.view_source')"
            :aria-label="isShowingNodePageSource ? $t('nomadnet.hide_source') : $t('nomadnet.view_source')"
            :aria-pressed="isShowingNodePageSource ? 'true' : 'false'"
            :class="{ 'bg-sem-warning/15 text-sem-success': isShowingNodePageSource }"
            data-testid="nomad-view-source"
            @click="toggleNodePageSource"
        >
            <MaterialDesignIcon icon-name="code-tags" class="size-5 shrink-0" />
            <span class="max-w-[5.5rem] truncate">{{ $t("nomadnet.source_short") }}</span>
        </button>
        <IconButton
            class="nomad-icon-btn shrink-0"
            :title="$t('nomadnet.nav_back')"
            :disabled="nodePagePathHistory.length === 0"
            @click="loadPreviousNodePage"
        >
            <MaterialDesignIcon icon-name="arrow-left" class="size-5" />
        </IconButton>
        <div class="my-auto min-w-0 flex-1 px-0.5 sm:px-1">
            <input
                v-model="nodePagePathUrlInput"
                type="text"
                :placeholder="$t('nomadnet.enter_nomadnet_url')"
                class="nomad-url-input block w-full min-w-0"
                @keyup.enter="onNodePageUrlClick(nodePagePathUrlInput)"
            />
        </div>
        <button
            type="button"
            class="nomad-labeled-btn inline-flex md:hidden shrink-0"
            :title="nomadDisplayMode === 'fit' ? $t('nomadnet.display_mode_fit') : $t('nomadnet.display_mode_scroll')"
            :aria-label="
                nomadDisplayMode === 'fit' ? $t('nomadnet.display_mode_fit') : $t('nomadnet.display_mode_scroll')
            "
            :aria-pressed="nomadDisplayMode === 'scroll' ? 'true' : 'false'"
            data-testid="nomad-display-mode"
            @click="toggleNomadDisplayMode"
        >
            <MaterialDesignIcon
                :icon-name="nomadDisplayMode === 'fit' ? 'arrow-expand-horizontal' : 'arrow-collapse-horizontal'"
                class="size-5 shrink-0"
            />
            <span class="max-w-[5.5rem] truncate">{{
                nomadDisplayMode === "fit"
                    ? $t("nomadnet.display_mode_fit_short")
                    : $t("nomadnet.display_mode_scroll_short")
            }}</span>
        </button>
        <IconButton
            class="nomad-icon-btn hidden lg:inline-flex shrink-0"
            :title="$t('nomadnet.nav_go')"
            @click="onNodePageUrlClick(nodePagePathUrlInput)"
        >
            <MaterialDesignIcon icon-name="arrow-right" class="size-5" />
        </IconButton>
        <NomadDownloadsMenu v-if="!embedded" button-class="nomad-icon-btn" />

        <!-- path ops stay in the mobile ⋯ menu; below xl they
                         would squeeze the URL input on narrow screens.
                         The wrapper carries hidden: DropDownMenu's own
                         inline-block would win over it otherwise. -->
        <div v-if="selectedNode" class="hidden xl:block shrink-0">
            <DropDownMenu class="shrink-0">
                <template #button>
                    <button
                        type="button"
                        class="nomad-labeled-btn inline-flex text-sem-accent"
                        :title="$t('nomadnet.path_finder')"
                        :aria-label="$t('nomadnet.path_finder')"
                        :disabled="pathfinderInProgress"
                        data-testid="nomad-path-finder"
                    >
                        <MaterialDesignIcon
                            :icon-name="pathfinderInProgress ? 'loading' : 'map-marker-path'"
                            :class="['size-5 shrink-0', pathfinderInProgress ? 'animate-spin' : '']"
                        />
                        <span class="max-w-[5.5rem] truncate">{{ $t("nomadnet.path_short") }}</span>
                    </button>
                </template>
                <template #items>
                    <DropDownMenuItem @click="runPathFinderQuickRequest">
                        <MaterialDesignIcon icon-name="flash" class="size-5" />
                        <span>{{ $t("nomadnet.path_finder_quick_request") }}</span>
                    </DropDownMenuItem>
                    <DropDownMenuItem @click="runPathFinderForceFind">
                        <MaterialDesignIcon icon-name="map-marker-radius" class="size-5" />
                        <span>{{ $t("nomadnet.path_finder_force_find") }}</span>
                    </DropDownMenuItem>
                    <DropDownMenuItem @click="runPathFinderDropAndRequest">
                        <MaterialDesignIcon icon-name="reload-alert" class="size-5" />
                        <span>{{ $t("nomadnet.path_finder_drop_and_request") }}</span>
                    </DropDownMenuItem>
                    <DropDownMenuItem
                        v-if="!isPrivate && (hasArchivesForCurrentPage || pageArchives.length > 0)"
                        @click="loadLatestArchiveSnapshot"
                    >
                        <MaterialDesignIcon icon-name="archive-clock" class="size-5" />
                        <span>{{ $t("nomadnet.path_finder_load_archive") }}</span>
                    </DropDownMenuItem>
                </template>
            </DropDownMenu>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import IconButton from "../IconButton.vue";
import DropDownMenu from "../DropDownMenu.vue";
import DropDownMenuItem from "../DropDownMenuItem.vue";
import NomadDownloadsMenu from "./NomadDownloadsMenu.vue";

const nodePagePathUrlInput = defineModel("nodePagePathUrlInput");

defineProps({
    selectedNode: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    defaultNodePagePath: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    reloadNodePage: {
        type: Function,
        required: true,
    },
    isShowingNodePageSource: {
        type: Boolean,
        required: true,
    },
    toggleNodePageSource: {
        type: Function,
        required: true,
    },
    nodePagePathHistory: {
        type: Array,
        required: true,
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
        validator: (value) => value == null || typeof value === "string",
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
    isPrivate: {
        type: Boolean,
        required: true,
    },
    hasArchivesForCurrentPage: {
        type: Boolean,
        required: true,
    },
    pageArchives: {
        type: Array,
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
});
</script>
