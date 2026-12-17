<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- create hub dialog -->
    <div v-if="showCreateHub" :class="RELAY_HOST_MODAL_OVERLAY" @click.self="$emit('update:showCreateHub', false)">
        <div :class="RELAY_HOST_MODAL_PANEL_COMPACT" @click.stop>
            <h2 class="mb-4 text-lg font-semibold text-sem-fg">{{ $t("relay_chat.create_hub_title") }}</h2>
            <form class="space-y-4" @submit.prevent="createServerHub">
                <div class="space-y-1.5">
                    <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                        $t("relay_chat.hub_name")
                    }}</label>
                    <input
                        v-model="createHubForm.name"
                        type="text"
                        :placeholder="$t('relay_chat.hub_name_placeholder')"
                        class="input-field"
                    />
                </div>
                <div class="space-y-1.5">
                    <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                        $t("relay_chat.host_greeting")
                    }}</label>
                    <input
                        v-model="createHubForm.greeting"
                        type="text"
                        :placeholder="$t('relay_chat.host_greeting_placeholder')"
                        class="input-field"
                    />
                </div>
                <label class="setting-toggle flex items-start gap-3">
                    <Toggle id="rrc-create-announce" v-model="createHubForm.announce" />
                    <span class="min-w-0 text-sm">
                        <span class="font-medium text-sem-fg">{{ $t("relay_chat.host_announce_periodically") }}</span>
                    </span>
                </label>
                <div v-if="createHubForm.announce" class="space-y-2">
                    <div class="flex items-center justify-between gap-2">
                        <label for="rrc-create-announce-interval" class="text-sm font-semibold text-sem-fg-secondary">{{
                            $t("relay_chat.host_announce_interval")
                        }}</label>
                        <input
                            id="rrc-create-announce-interval-input"
                            type="text"
                            inputmode="text"
                            autocomplete="off"
                            maxlength="12"
                            class="w-20 shrink-0 rounded-lg border border-sem-border bg-sem-canvas px-1.5 py-1 text-center text-xs font-bold text-sem-accent tabular-nums shadow-xs focus:border-sem-accent focus:outline-hidden focus:ring-1 focus:ring-sem-accent/40"
                            :value="createAnnounceIntervalMinutesShown"
                            :aria-label="$t('relay_chat.host_announce_interval')"
                            @focus="onCreateAnnounceIntervalFocus"
                            @input="onCreateAnnounceIntervalInput"
                            @blur="onCreateAnnounceIntervalBlur"
                        />
                    </div>
                    <input
                        id="rrc-create-announce-interval"
                        type="range"
                        min="0"
                        :max="announceSliderPosMax"
                        step="1"
                        :value="createAnnounceIntervalSliderPos"
                        class="w-full h-2 rounded-lg appearance-none cursor-pointer bg-sem-surface-muted accent-sem-accent"
                        @input="onCreateAnnounceIntervalSlider"
                    />
                    <p class="text-xs text-sem-fg-muted">
                        {{
                            $t("relay_chat.host_announce_interval_hint", {
                                interval: createAnnounceIntervalLabel,
                            })
                        }}
                    </p>
                </div>
                <div class="flex justify-end gap-2 pt-1">
                    <button type="button" :class="btnSecondary" @click="$emit('update:showCreateHub', false)">
                        {{ $t("common.cancel") }}
                    </button>
                    <button type="submit" :class="btnPrimary">{{ $t("relay_chat.create_hub") }}</button>
                </div>
            </form>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import Toggle from "../forms/Toggle.vue";

const createHubForm = defineModel("createHubForm", { type: Object, required: true });

defineProps({
    showCreateHub: { type: Boolean, required: true },
    RELAY_HOST_MODAL_OVERLAY: { type: [String, Object, Array], default: null },
    RELAY_HOST_MODAL_PANEL_COMPACT: { type: [String, Object, Array], default: null },
    btnSecondary: { type: [String, Object], default: null },
    btnPrimary: { type: [String, Object], default: null },
    createAnnounceIntervalMinutesShown: { type: [String, Number], default: null },
    announceSliderPosMax: { type: Number, default: undefined },
    createAnnounceIntervalSliderPos: { type: Number, default: undefined },
    createAnnounceIntervalLabel: { type: String, default: null },
    createServerHub: { type: Function, required: true },
    onCreateAnnounceIntervalFocus: { type: Function, required: true },
    onCreateAnnounceIntervalInput: { type: Function, required: true },
    onCreateAnnounceIntervalBlur: { type: Function, required: true },
    onCreateAnnounceIntervalSlider: { type: Function, required: true },
});

defineEmits(["update:showCreateHub"]);
</script>
