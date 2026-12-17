<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="showMapPingModal"
        class="fixed inset-0 z-200 flex items-center justify-center bg-black/40 p-4"
        role="dialog"
        aria-modal="true"
        @click.self="$emit('update:showMapPingModal', false)"
    >
        <div class="bg-sem-surface rounded-xl shadow-2xl max-w-md w-full p-4 border border-sem-border text-sem-fg">
            <div class="flex items-center justify-between mb-3">
                <h3 class="font-bold text-lg">{{ $t("map.ping_modal_title") }}</h3>
                <button
                    type="button"
                    class="p-1 rounded-lg hover:bg-sem-surface-muted"
                    @click="$emit('update:showMapPingModal', false)"
                >
                    <MaterialDesignIcon icon-name="close" class="size-5" />
                </button>
            </div>
            <p class="text-xs text-sem-fg-muted mb-2">
                {{ mapPingSummary }}
            </p>
            <label class="block text-[10px] font-bold text-sem-fg-muted uppercase mb-1">{{
                $t("map.ping_destination")
            }}</label>
            <select
                v-model="pingDestinationHash"
                class="w-full mb-2 bg-sem-surface border border-sem-border rounded-lg px-3 py-2 text-sm text-sem-fg"
            >
                <option value="">{{ $t("map.ping_pick_conversation") }}</option>
                <option v-for="p in conversationOptions" :key="p.hash" :value="p.hash">
                    {{ p.label }}
                </option>
            </select>
            <button
                type="button"
                class="w-full py-2 mb-3 text-sm font-bold bg-sem-info hover:bg-sem-action-primary text-sem-action-primary-text rounded-lg"
                :disabled="!pingDestinationHash"
                @click="sendMapPing"
            >
                {{ $t("map.ping_send") }}
            </button>
            <button
                type="button"
                class="w-full py-2 text-sm font-semibold bg-sem-surface-muted rounded-lg"
                @click="$emit('update:showMapPingModal', false)"
            >
                {{ $t("common.cancel") }}
            </button>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    showMapPingModal: {
        type: Boolean,
        required: true,
    },
    mapPingSummary: {
        type: String,
        required: true,
    },
    conversationOptions: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    sendMapPing: {
        type: Function,
        required: true,
    },
});

defineEmits(["update:showMapPingModal"]);

const pingDestinationHash = defineModel("pingDestinationHash", {
    type: String,
    required: true,
});
</script>
