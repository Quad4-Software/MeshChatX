<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <!-- Context Menu -->
    <ContextMenuPanel
        v-click-outside="{ handler: () => (contextMenu.show = false), capture: true }"
        :show="contextMenu.show"
        :x="contextMenu.x"
        :y="contextMenu.y"
        panel-class="z-100"
    >
        <ContextMenuItem @click="bulkMarkAsRead">
            <MaterialDesignIcon icon-name="email-open-outline" class="size-4 text-sem-fg-muted" />
            {{ $t("messages.mark_as_read") }}
        </ContextMenuItem>
        <ContextMenuItem @click="markAllAsRead">
            <MaterialDesignIcon icon-name="email-check-outline" class="size-4 text-sem-fg-muted" />
            {{ $t("messages.mark_all_as_read") }}
        </ContextMenuItem>
        <ContextMenuItem v-if="contextMenu.targetHash" @click="togglePinFromContextMenu">
            <MaterialDesignIcon
                :icon-name="isContextTargetPinned ? 'pin-off' : 'pin'"
                class="size-4 text-sem-fg-muted"
            />
            {{ isContextTargetPinned ? $t("messages.unpin_conversation") : $t("messages.pin_conversation") }}
        </ContextMenuItem>
        <ContextMenuItem v-if="contextMenu.targetHash" @click="openInSplitFromContextMenu">
            <MaterialDesignIcon icon-name="dock-right" class="size-4 text-sem-fg-muted" />
            {{ $t("messages.open_in_split") }}
        </ContextMenuItem>
        <ContextMenuItem v-if="contextMenu.targetHash" @click="copyLxmfFromContextMenu">
            <MaterialDesignIcon icon-name="content-copy" class="size-4 text-sem-fg-muted" />
            {{ $t("messages.copy_lxmf") }}
        </ContextMenuItem>
        <ContextMenuItem @click="contextMenuIngestPaperMessage">
            <MaterialDesignIcon icon-name="qrcode-scan" class="size-4 text-sem-fg-muted" />
            {{ $t("messages.ingest_paper_message") }}
        </ContextMenuItem>
        <ContextMenuItem
            v-if="contextMenu.targetHash && isBlocked(contextMenu.targetHash)"
            item-class="text-sem-success"
            @click="liftBanishmentFromConversationMenu"
        >
            <MaterialDesignIcon icon-name="check-circle" class="size-4" />
            {{ $t("banishment.lift_banishment") }}
        </ContextMenuItem>
        <ContextMenuDivider />
        <ContextMenuItem
            v-if="configStore.config.telemetry_enabled"
            @click="toggleTelemetryTrust(contextMenu.targetHash)"
        >
            <MaterialDesignIcon
                :icon-name="contextMenu.targetContact?.is_telemetry_trusted ? 'shield-check' : 'shield-outline'"
                :class="
                    contextMenu.targetContact?.is_telemetry_trusted
                        ? 'size-4 text-sem-accent'
                        : 'size-4 text-sem-fg-muted'
                "
            />
            {{
                contextMenu.targetContact?.is_telemetry_trusted
                    ? $t("app.telemetry_trust_revoke")
                    : $t("app.telemetry_trust_grant")
            }}
        </ContextMenuItem>
        <ContextMenuDivider v-if="configStore.config.telemetry_enabled" />
        <ContextMenuSectionLabel>{{ $t("messages.move_to_folder") }}</ContextMenuSectionLabel>
        <ContextMenuItem @click="moveSelectedToFolder(null)">
            <MaterialDesignIcon icon-name="inbox-arrow-down" class="size-4 opacity-70" />
            {{ $t("messages.uncategorized") }}
        </ContextMenuItem>
        <div class="max-h-[200px] overflow-y-auto custom-scrollbar">
            <ContextMenuItem v-for="folder in folders" :key="folder.id" @click="moveSelectedToFolder(folder.id)">
                <MaterialDesignIcon icon-name="folder" class="size-4 opacity-70" />
                <span class="truncate">{{ folder.name }}</span>
            </ContextMenuItem>
        </div>
        <ContextMenuDivider />
        <ContextMenuItem item-class="text-sem-danger" @click="bulkDelete">
            <MaterialDesignIcon icon-name="trash-can-outline" class="size-4" />
            {{ $t("common.delete") }}
        </ContextMenuItem>
    </ContextMenuPanel>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ContextMenuDivider from "../contextmenu/ContextMenuDivider.vue";
import ContextMenuItem from "../contextmenu/ContextMenuItem.vue";
import ContextMenuPanel from "../contextmenu/ContextMenuPanel.vue";
import ContextMenuSectionLabel from "../contextmenu/ContextMenuSectionLabel.vue";

const configStore = useConfigStore();

defineProps({
    contextMenu: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    bulkMarkAsRead: { type: Function, required: true },
    markAllAsRead: { type: Function, required: true },
    isContextTargetPinned: { type: Boolean, required: true },
    togglePinFromContextMenu: { type: Function, required: true },
    openInSplitFromContextMenu: { type: Function, required: true },
    copyLxmfFromContextMenu: { type: Function, required: true },
    contextMenuIngestPaperMessage: { type: Function, required: true },
    isBlocked: { type: Function, required: true },
    liftBanishmentFromConversationMenu: { type: Function, required: true },
    toggleTelemetryTrust: { type: Function, required: true },
    folders: { type: Array, required: true },
    moveSelectedToFolder: { type: Function, required: true },
    bulkDelete: { type: Function, required: true },
});
</script>
