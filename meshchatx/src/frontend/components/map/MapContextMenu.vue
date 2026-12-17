<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- context menu -->
    <ContextMenuPanel
        v-click-outside="{ handler: closeContextMenu, capture: true }"
        :show="showContextMenu"
        :x="contextMenuPos.x"
        :y="contextMenuPos.y"
        panel-class="z-120 overflow-hidden text-sm"
    >
        <template #header>
            <div class="px-3 py-2 font-semibold border-b border-sem-border text-sem-fg-secondary">
                {{ contextMenuFeature ? "Feature actions" : "Map actions" }}
            </div>
        </template>
        <ContextMenuItem
            v-if="contextMenuFeature && isEditableDrawFeature(contextMenuFeature)"
            @click="contextSelectFeature"
        >
            <MaterialDesignIcon icon-name="cursor-default" class="size-4" />
            Select / Move
        </ContextMenuItem>
        <ContextMenuItem
            v-if="contextMenuFeature && isEditableDrawFeature(contextMenuFeature)"
            @click="contextEditFeatureInfo"
        >
            <MaterialDesignIcon icon-name="pencil" class="size-4" />
            {{ $t("map.feature_edit") }}
        </ContextMenuItem>
        <ContextMenuItem v-if="contextMenuFeature && isEditableDrawFeature(contextMenuFeature)" @click="contextAddNote">
            <MaterialDesignIcon icon-name="note-edit" class="size-4" />
            Add / Edit Note
        </ContextMenuItem>
        <ContextMenuItem
            v-if="contextMenuFeature && isEditableDrawFeature(contextMenuFeature)"
            item-class="text-sem-danger"
            @click="contextDeleteFeature"
        >
            <MaterialDesignIcon icon-name="delete" class="size-4" />
            Delete
        </ContextMenuItem>
        <ContextMenuItem @click="contextCopyCoords">
            <MaterialDesignIcon icon-name="crosshairs-gps" class="size-4" />
            {{ $t("map.copy_coords") }}
        </ContextMenuItem>
        <ContextMenuItem @click="contextPingHere">
            <MaterialDesignIcon icon-name="send" class="size-4" />
            {{ $t("map.ping_here") }}
        </ContextMenuItem>
        <ContextMenuItem v-if="!contextMenuFeature" @click="contextClearMap">
            <MaterialDesignIcon icon-name="delete-sweep" class="size-4" />
            Clear drawings
        </ContextMenuItem>
        <ContextMenuDivider />
        <div class="px-3 py-2 border-t border-sem-border space-y-1 max-w-[18rem]">
            <div class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted mb-1">
                {{ $t("map.context_coords") }}
            </div>
            <button
                v-for="row in contextMenuCoordRows"
                :key="row.format"
                type="button"
                class="w-full text-left rounded-md px-1.5 py-1 hover:bg-sem-surface-muted transition-colors"
                :title="$t('map.copy_coords_format', { format: row.label })"
                @click="contextCopyCoordFormat(row.format)"
            >
                <div class="text-[9px] uppercase tracking-wider text-sem-fg-muted">{{ row.label }}</div>
                <div class="text-[11px] font-mono text-sem-fg tabular-nums break-all leading-snug">
                    {{ row.text || "…" }}
                </div>
            </button>
        </div>
    </ContextMenuPanel>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ContextMenuItem from "../contextmenu/ContextMenuItem.vue";
import ContextMenuPanel from "../contextmenu/ContextMenuPanel.vue";
import ContextMenuDivider from "../contextmenu/ContextMenuDivider.vue";

defineProps({
    showContextMenu: {
        required: true,
        validator: (value) => typeof value === "boolean",
    },
    contextMenuPos: {
        required: true,
        validator: (value) =>
            value != null && typeof value === "object" && Number.isFinite(value.x) && Number.isFinite(value.y),
    },
    contextMenuFeature: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    contextMenuCoordRows: {
        required: true,
        validator: (value) => value == null || Array.isArray(value),
    },
    closeContextMenu: {
        required: true,
        validator: (value) => typeof value === "function",
    },
    isEditableDrawFeature: {
        required: true,
        validator: (value) => typeof value === "function",
    },
    contextSelectFeature: {
        required: true,
        validator: (value) => typeof value === "function",
    },
    contextEditFeatureInfo: {
        required: true,
        validator: (value) => typeof value === "function",
    },
    contextAddNote: {
        required: true,
        validator: (value) => typeof value === "function",
    },
    contextDeleteFeature: {
        required: true,
        validator: (value) => typeof value === "function",
    },
    contextCopyCoords: {
        required: true,
        validator: (value) => typeof value === "function",
    },
    contextPingHere: {
        required: true,
        validator: (value) => typeof value === "function",
    },
    contextClearMap: {
        required: true,
        validator: (value) => typeof value === "function",
    },
    contextCopyCoordFormat: {
        required: true,
        validator: (value) => typeof value === "function",
    },
});
</script>
