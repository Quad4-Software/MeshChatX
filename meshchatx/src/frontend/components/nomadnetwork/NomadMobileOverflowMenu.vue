<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <DropDownMenu class="shrink-0">
        <template #button>
            <IconButton :title="$t('messages.more_actions')" class="nomad-icon-btn text-sem-fg-muted">
                <MaterialDesignIcon icon-name="dots-horizontal" class="size-5" />
            </IconButton>
        </template>
        <template #items>
            <NomadMobileOverflowItems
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
        </template>
    </DropDownMenu>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import DropDownMenu from "../DropDownMenu.vue";
import IconButton from "../IconButton.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import NomadMobileOverflowItems from "./NomadMobileOverflowItems.vue";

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
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    selectedNode: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
});
</script>
