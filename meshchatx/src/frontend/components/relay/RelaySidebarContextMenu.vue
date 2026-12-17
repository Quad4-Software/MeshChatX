<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <ContextMenuPanel
        v-click-outside="{ handler: closeSidebarMenu, capture: true }"
        :show="sidebarMenu.show"
        :x="sidebarMenu.x"
        :y="sidebarMenu.y"
    >
        <ContextMenuItem v-if="!sidebarMenu.hub" @click="openAddHubFromMenu">
            <MaterialDesignIcon icon-name="plus" class="size-4 text-sem-fg-muted" />
            {{ $t("relay_chat.ctx_add_hub") }}
        </ContextMenuItem>
        <template v-if="sidebarMenu.hub">
            <ContextMenuItem v-if="!sidebarMenu.room" @click="focusJoinRoomFromMenu">
                <MaterialDesignIcon icon-name="forum-plus-outline" class="size-4 text-sem-fg-muted" />
                {{ $t("relay_chat.ctx_add_room") }}
            </ContextMenuItem>
            <ContextMenuItem v-if="!sidebarMenu.room && !sidebarMenu.hub.connected" @click="connectHubFromMenu">
                <MaterialDesignIcon icon-name="link-variant" class="size-4 text-sem-fg-muted" />
                {{ $t("relay_chat.ctx_connect_hub") }}
            </ContextMenuItem>
            <ContextMenuItem v-if="!sidebarMenu.room && sidebarMenu.hub.connected" @click="disconnectHubFromMenu">
                <MaterialDesignIcon icon-name="link-variant-off" class="size-4 text-sem-fg-muted" />
                {{ $t("relay_chat.ctx_disconnect_hub") }}
            </ContextMenuItem>
            <ContextMenuItem @click="copyHubAddressFromMenu">
                <MaterialDesignIcon icon-name="content-copy" class="size-4 text-sem-fg-muted" />
                {{ $t("relay_chat.ctx_copy_hub_address") }}
            </ContextMenuItem>
            <ContextMenuItem @click="shareHubFromMenu">
                <MaterialDesignIcon icon-name="share-variant-outline" class="size-4 text-sem-fg-muted" />
                {{ sidebarMenu.room ? $t("relay_chat.ctx_share_room") : $t("relay_chat.ctx_share_hub") }}
            </ContextMenuItem>
            <ContextMenuItem @click="openSettingsFromMenu">
                <MaterialDesignIcon icon-name="cog-outline" class="size-4 text-sem-fg-muted" />
                {{ $t("relay_chat.ctx_hub_settings") }}
            </ContextMenuItem>
            <ContextMenuItem v-if="sidebarMenu.room" @click="leaveRoomFromMenu">
                <MaterialDesignIcon icon-name="exit-to-app" class="size-4 text-sem-fg-muted" />
                {{ $t("relay_chat.ctx_leave_room") }}
            </ContextMenuItem>
            <ContextMenuDivider />
            <ContextMenuItem class="text-sem-danger" @click="removeHubFromMenu">
                <MaterialDesignIcon icon-name="delete-outline" class="size-4" />
                {{ $t("relay_chat.ctx_remove_hub") }}
            </ContextMenuItem>
        </template>
    </ContextMenuPanel>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ContextMenuPanel from "../contextmenu/ContextMenuPanel.vue";
import ContextMenuItem from "../contextmenu/ContextMenuItem.vue";
import ContextMenuDivider from "../contextmenu/ContextMenuDivider.vue";

defineProps({
    sidebarMenu: {
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
    closeSidebarMenu: { type: Function, required: true },
    openAddHubFromMenu: { type: Function, required: true },
    focusJoinRoomFromMenu: { type: Function, required: true },
    connectHubFromMenu: { type: Function, required: true },
    disconnectHubFromMenu: { type: Function, required: true },
    copyHubAddressFromMenu: { type: Function, required: true },
    shareHubFromMenu: { type: Function, required: true },
    openSettingsFromMenu: { type: Function, required: true },
    leaveRoomFromMenu: { type: Function, required: true },
    removeHubFromMenu: { type: Function, required: true },
});
</script>
