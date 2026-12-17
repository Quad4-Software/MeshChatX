<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Section Context Menu (Teleport to body) -->
    <Teleport to="body">
        <ContextMenuPanel
            v-click-outside="{
                handler: closeContextMenus,
                capture: true,
                isActive: sectionContextMenu.show,
            }"
            :show="sectionContextMenu.show"
            :x="sectionContextMenu.x"
            :y="sectionContextMenu.y"
            panel-class="z-200"
        >
            <ContextMenuItem @click="renameSectionFromContext">
                <MaterialDesignIcon icon-name="pencil" class="size-4 text-sem-fg-muted" />
                Rename Section
            </ContextMenuItem>
            <ContextMenuItem @click="exportSectionFavouritesFromContext">
                <MaterialDesignIcon icon-name="file-export" class="size-4 text-sem-fg-muted" />
                {{ $t("nomadnet.export_section_favourites") }}
            </ContextMenuItem>
            <ContextMenuItem
                :item-class="
                    'text-sem-danger' +
                    (sectionContextMenu.sectionId === defaultSectionId ? ' opacity-50 cursor-not-allowed' : '')
                "
                :disabled="sectionContextMenu.sectionId === defaultSectionId"
                @click="removeSectionFromContext"
            >
                <MaterialDesignIcon icon-name="delete" class="size-4 text-sem-danger" />
                Delete Section
            </ContextMenuItem>
        </ContextMenuPanel>
    </Teleport>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ContextMenuItem from "../contextmenu/ContextMenuItem.vue";
import ContextMenuPanel from "../contextmenu/ContextMenuPanel.vue";

defineProps({
    sectionContextMenu: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    defaultSectionId: {},
    closeContextMenus: { type: Function },
    renameSectionFromContext: { type: Function },
    exportSectionFavouritesFromContext: { type: Function },
    removeSectionFromContext: { type: Function },
});
</script>
