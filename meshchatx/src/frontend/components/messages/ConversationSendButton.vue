<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="shrink-0 flex items-center">
        <SendMessageButton
            :is-sending-message="false"
            :can-send-message="canSendMessage"
            :can-open-send-menu="Boolean(selectedPeer)"
            :can-generate-paper="canGeneratePaperMessage"
            :delivery-method="newMessageDeliveryMethod"
            :compact="true"
            :sending-tooltip="sendMessagePathfindingTooltip"
            @send="onComposerSendClick"
            @delivery-method-changed="newMessageDeliveryMethod = $event"
            @send-command-or-request="enableNextSendAsCommandOrRequest"
            @send-paper-compose="generatePaperMessageFromComposition"
        />
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import SendMessageButton from "./composer/SendMessageButton.vue";

const newMessageDeliveryMethod = defineModel("newMessageDeliveryMethod", {
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
    canSendMessage: { type: Boolean, required: true },
    selectedPeer: { validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)) },
    canGeneratePaperMessage: { type: Boolean, required: true },
    sendMessagePathfindingTooltip: { validator: (value) => value == null || typeof value === "string" },
    onComposerSendClick: { type: Function, required: true },
    enableNextSendAsCommandOrRequest: { type: Function, required: true },
    generatePaperMessageFromComposition: { type: Function, required: true },
});
</script>
