<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        ref="panesContainer"
        class="flex flex-1 overflow-hidden min-w-0 bg-sem-canvas"
        :class="destinationHash ? 'flex' : 'hidden sm:flex'"
    >
        <template v-for="(pane, paneIndex) in visiblePanes" :key="pane.id">
            <MessagesPaneResizer
                :pane-index="paneIndex"
                :resizing-pane-ids="resizingPaneIds"
                :visible-panes="visiblePanes"
                :pane="pane"
                :start-pane-resize="startPaneResize"
                :reset-pane-sizes="resetPaneSizes"
            />
            <div
                class="relative flex flex-col min-w-0 overflow-hidden transition-[box-shadow]"
                :style="{ flexGrow: paneFlexValue(pane.id), flexShrink: 1, flexBasis: '0%' }"
                :class="[
                    multiPaneActive && pane.id === focusedPaneId ? 'ring-2 ring-inset ring-sem-accent/60' : '',
                    dragOverPaneId === pane.id ? 'ring-2 ring-inset ring-sem-accent bg-sem-accent/5' : '',
                ]"
                @mousedown="focusPane(pane.id)"
                @dragover.prevent="onPaneDragOver(pane.id)"
                @dragleave="onPaneDragLeave(pane.id)"
                @drop.prevent="onPaneDrop(pane.id, $event)"
            >
                <ConversationViewer
                    :ref="(el) => registerPaneViewer(pane.id, el)"
                    :config="config"
                    :my-lxmf-address-hash="config?.lxmf_address_hash || ''"
                    :selected-peer="pane.peer"
                    :conversations="conversations"
                    @update:selected-peer="onPanePeerUpdate(pane.id, $event)"
                    @update-peer-tracking="onUpdatePeerTracking"
                    @close="onPaneClose(pane.id)"
                    @reload-conversations="requestConversationsRefresh"
                    @outbound-compose-enqueued="onOutboundComposeEnqueued"
                />
                <MessagesPaneDropHint :pane="pane" :drag-over-pane-id="dragOverPaneId" />
            </div>
        </template>

        <MessagesAddPaneZone
            :can-add-pane="canAddPane"
            :is-conversation-dragging="isConversationDragging"
            :is-drag-over-add-zone="isDragOverAddZone"
            :on-add-zone-drag-over="onAddZoneDragOver"
            :on-add-zone-drag-leave="onAddZoneDragLeave"
            :on-add-zone-drop="onAddZoneDrop"
            :add-pane="addPane"
        />
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import ConversationViewer from "./ConversationViewer.vue";
import MessagesAddPaneZone from "./MessagesAddPaneZone.vue";
import MessagesPaneResizer from "./MessagesPaneResizer.vue";
import MessagesPaneDropHint from "./MessagesPaneDropHint.vue";

defineProps({
    destinationHash: {
        validator: (value) => value == null || typeof value === "string",
    },
    visiblePanes: {
        validator: (value) => value == null || Array.isArray(value),
    },
    resizingPaneIds: {
        validator: (value) => value == null || typeof value === "string",
    },
    startPaneResize: {
        validator: (value) => value == null || typeof value === "function",
    },
    resetPaneSizes: {
        validator: (value) => value == null || typeof value === "function",
    },
    paneFlexValue: {
        validator: (value) => value == null || typeof value === "function",
    },
    multiPaneActive: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    focusedPaneId: {
        validator: (value) => value == null || typeof value === "number",
    },
    dragOverPaneId: {
        validator: (value) => value == null || typeof value === "number",
    },
    focusPane: {
        validator: (value) => value == null || typeof value === "function",
    },
    onPaneDragOver: {
        validator: (value) => value == null || typeof value === "function",
    },
    onPaneDragLeave: {
        validator: (value) => value == null || typeof value === "function",
    },
    onPaneDrop: {
        validator: (value) => value == null || typeof value === "function",
    },
    registerPaneViewer: {
        validator: (value) => value == null || typeof value === "function",
    },
    config: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    conversations: {
        validator: (value) => value == null || Array.isArray(value),
    },
    onPanePeerUpdate: {
        validator: (value) => value == null || typeof value === "function",
    },
    onUpdatePeerTracking: {
        validator: (value) => value == null || typeof value === "function",
    },
    onPaneClose: {
        validator: (value) => value == null || typeof value === "function",
    },
    requestConversationsRefresh: {
        validator: (value) => value == null || typeof value === "function",
    },
    onOutboundComposeEnqueued: {
        validator: (value) => value == null || typeof value === "function",
    },
    canAddPane: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    isConversationDragging: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    isDragOverAddZone: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    onAddZoneDragOver: {
        validator: (value) => value == null || typeof value === "function",
    },
    onAddZoneDragLeave: {
        validator: (value) => value == null || typeof value === "function",
    },
    onAddZoneDrop: {
        validator: (value) => value == null || typeof value === "function",
    },
    addPane: {
        validator: (value) => value == null || typeof value === "function",
    },
});
</script>
