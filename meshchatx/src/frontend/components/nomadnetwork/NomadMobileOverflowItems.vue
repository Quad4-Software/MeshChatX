<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <DropDownMenuItem @click="reloadNodePage">
        <MaterialDesignIcon icon-name="refresh" class="size-5" />
        <span>{{ $t("common.refresh") }}</span>
    </DropDownMenuItem>
    <DropDownMenuItem v-if="!isPrivate && (pageArchives.length > 0 || nodePageContent)" @click="toggleArchiveDropdown">
        <MaterialDesignIcon icon-name="archive" class="size-5" />
        <span>{{ $t("app.archives") }}</span>
    </DropDownMenuItem>
    <DropDownMenuItem @click="toggleNodePageSource">
        <MaterialDesignIcon icon-name="code-tags" class="size-5" />
        <span>{{ isShowingNodePageSource ? $t("nomadnet.hide_source") : $t("app.toggle_source") }}</span>
    </DropDownMenuItem>
    <DropDownMenuItem v-if="selectedNode" @click="runPathFinderQuickRequest">
        <MaterialDesignIcon icon-name="map-marker-path" class="size-5" />
        <span>{{ $t("nomadnet.path_finder_quick_request") }}</span>
    </DropDownMenuItem>
    <DropDownMenuItem v-if="selectedNode" @click="runPathFinderForceFind">
        <MaterialDesignIcon icon-name="map-marker-radius" class="size-5" />
        <span>{{ $t("nomadnet.path_finder_force_find") }}</span>
    </DropDownMenuItem>
    <DropDownMenuItem v-if="selectedNode" @click="runPathFinderDropAndRequest">
        <MaterialDesignIcon icon-name="reload-alert" class="size-5" />
        <span>{{ $t("nomadnet.path_finder_drop_and_request") }}</span>
    </DropDownMenuItem>
    <DropDownMenuItem v-if="showMicronRendererInMobileMenu" @click="applyNomadMicronDefaultEngine('js')">
        <MaterialDesignIcon icon-name="language-javascript" class="size-5" />
        <span>{{ $t("nomadnet.renderer_menu_js") }}</span>
    </DropDownMenuItem>
    <DropDownMenuItem v-if="showMicronRendererInMobileMenu" @click="applyNomadMicronDefaultEngine('wasm')">
        <MaterialDesignIcon icon-name="memory" class="size-5" />
        <span>{{ $t("nomadnet.renderer_menu_wasm") }}</span>
    </DropDownMenuItem>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import DropDownMenuItem from "../DropDownMenuItem.vue";

defineProps({
    reloadNodePage: {
        type: Function,
        required: true,
    },
    toggleArchiveDropdown: {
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
    applyNomadMicronDefaultEngine: {
        type: Function,
        required: true,
    },
    isPrivate: {
        type: Boolean,
        required: true,
    },
    showMicronRendererInMobileMenu: {
        type: Boolean,
        required: true,
    },
    isShowingNodePageSource: {
        type: Boolean,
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
    selectedNode: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
});
</script>
