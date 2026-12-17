<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Favourite Context Menu (Teleport to body to avoid overflow clipping) -->
    <Teleport to="body">
        <ContextMenuPanel
            v-click-outside="{
                handler: () => {
                    if (!favouriteContextMenu.justOpened) closeContextMenus();
                },
                capture: true,
                isActive: favouriteContextMenu.show,
            }"
            :show="favouriteContextMenu.show"
            :x="favouriteContextMenu.x"
            :y="favouriteContextMenu.y"
            panel-class="z-200 min-w-56"
        >
            <ContextMenuItem @click="renameFavouriteFromContext">
                <MaterialDesignIcon icon-name="pencil" class="size-4 text-sem-fg-muted" />
                {{ $t("nomadnet.rename") }}
            </ContextMenuItem>
            <ContextMenuItem @click="toggleIdentifyOnConnectFromContext">
                <MaterialDesignIcon
                    icon-name="fingerprint"
                    class="size-4"
                    :class="favouriteContextIdentifiesOnConnect ? 'text-sem-accent' : 'text-sem-fg-muted'"
                />
                {{
                    favouriteContextIdentifiesOnConnect
                        ? $t("nomadnet.identify_on_connect_on")
                        : $t("nomadnet.identify_on_connect_off")
                }}
            </ContextMenuItem>
            <ContextMenuItem
                v-if="!isBlocked(favouriteContextMenu.targetHash)"
                item-class="text-sem-danger"
                @click="banishFavouriteFromContext"
            >
                <MaterialDesignIcon icon-name="gavel" class="size-4 text-sem-danger" />
                {{ $t("nomadnet.block_node") }}
            </ContextMenuItem>
            <ContextMenuItem v-else item-class="text-sem-success" @click="unblockFavouriteFromContext">
                <MaterialDesignIcon icon-name="check-circle" class="size-4 text-sem-success" />
                {{ $t("nomadnet.lift_banishment") }}
            </ContextMenuItem>
            <ContextMenuItem item-class="text-sem-danger" @click="removeFavouriteFromContext">
                <MaterialDesignIcon icon-name="trash-can" class="size-4 text-sem-danger" />
                {{ $t("nomadnet.remove") }}
            </ContextMenuItem>
            <ContextMenuDivider />
            <ContextMenuSectionLabel>Move to Section</ContextMenuSectionLabel>
            <div class="max-h-56 overflow-y-auto custom-scrollbar">
                <ContextMenuItem
                    v-for="section in sectionsWithFavourites"
                    :key="section.id + '-move'"
                    @click="moveContextFavouriteToSection(section.id)"
                >
                    <MaterialDesignIcon icon-name="folder" class="size-4 opacity-70" />
                    <span class="truncate">{{ section.name }}</span>
                </ContextMenuItem>
            </div>
        </ContextMenuPanel>
    </Teleport>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ContextMenuDivider from "../contextmenu/ContextMenuDivider.vue";
import ContextMenuItem from "../contextmenu/ContextMenuItem.vue";
import ContextMenuPanel from "../contextmenu/ContextMenuPanel.vue";
import ContextMenuSectionLabel from "../contextmenu/ContextMenuSectionLabel.vue";

defineProps({
    favouriteContextMenu: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    favouriteContextIdentifiesOnConnect: {},
    sectionsWithFavourites: {},
    isBlocked: { type: Function },
    closeContextMenus: { type: Function },
    renameFavouriteFromContext: { type: Function },
    toggleIdentifyOnConnectFromContext: { type: Function },
    banishFavouriteFromContext: { type: Function },
    unblockFavouriteFromContext: { type: Function },
    removeFavouriteFromContext: { type: Function },
    moveContextFavouriteToSection: { type: Function },
});
</script>
