<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- hosted hub settings dialog -->
    <div
        v-if="showHostHubSettings"
        :class="RELAY_HOST_MODAL_OVERLAY"
        @click.self="$emit('update:showHostHubSettings', false)"
    >
        <div :class="RELAY_HOST_MODAL_PANEL_COMPACT" @click.stop>
            <h2 class="mb-4 text-lg font-semibold text-sem-fg">{{ $t("relay_chat.host_hub_settings") }}</h2>
            <form class="space-y-4" @submit.prevent="saveHostHubSettings">
                <div class="space-y-1.5">
                    <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                        $t("relay_chat.hub_name")
                    }}</label>
                    <input
                        v-model="hostHubSettingsForm.name"
                        type="text"
                        :placeholder="$t('relay_chat.hub_name_placeholder')"
                        class="input-field"
                    />
                </div>
                <label class="setting-toggle flex items-start gap-3">
                    <Toggle id="rrc-host-announce" v-model="hostHubSettingsForm.announce" />
                    <span class="min-w-0 text-sm">
                        <span class="font-medium text-sem-fg">{{ $t("relay_chat.host_announce_periodically") }}</span>
                    </span>
                </label>
                <div v-if="hostHubSettingsForm.announce" class="space-y-2">
                    <div class="flex items-center justify-between gap-2">
                        <label for="rrc-host-announce-interval" class="text-sm font-semibold text-sem-fg-secondary">{{
                            $t("relay_chat.host_announce_interval")
                        }}</label>
                        <input
                            id="rrc-host-announce-interval-input"
                            type="text"
                            inputmode="text"
                            autocomplete="off"
                            maxlength="12"
                            class="w-20 shrink-0 rounded-lg border border-sem-border bg-sem-canvas px-1.5 py-1 text-center text-xs font-bold text-sem-accent tabular-nums shadow-xs focus:border-sem-accent focus:outline-hidden focus:ring-1 focus:ring-sem-accent/40"
                            :value="hostAnnounceIntervalMinutesShown"
                            :aria-label="$t('relay_chat.host_announce_interval')"
                            @focus="onHostAnnounceIntervalFocus"
                            @input="onHostAnnounceIntervalInput"
                            @blur="onHostAnnounceIntervalBlur"
                        />
                    </div>
                    <input
                        id="rrc-host-announce-interval"
                        type="range"
                        min="0"
                        :max="announceSliderPosMax"
                        step="1"
                        :value="hostAnnounceIntervalSliderPos"
                        class="w-full h-2 rounded-lg appearance-none cursor-pointer bg-sem-surface-muted accent-sem-accent"
                        @input="onHostAnnounceIntervalSlider"
                    />
                    <p class="text-xs text-sem-fg-muted">
                        {{
                            $t("relay_chat.host_announce_interval_hint", {
                                interval: hostAnnounceIntervalLabel,
                            })
                        }}
                    </p>
                </div>
                <div class="space-y-1.5">
                    <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                        $t("relay_chat.host_rate_limit")
                    }}</label>
                    <input
                        id="rrc-host-rate-limit"
                        v-model.number="hostHubSettingsForm.rate_limit_msgs_per_minute"
                        type="number"
                        min="1"
                        max="10000"
                        step="1"
                        class="input-field w-32 tabular-nums"
                        :aria-label="$t('relay_chat.host_rate_limit')"
                    />
                    <p class="text-xs text-sem-fg-muted">{{ $t("relay_chat.host_rate_limit_hint") }}</p>
                </div>
                <div class="flex justify-end gap-2 pt-1">
                    <button type="button" :class="btnSecondary" @click="$emit('update:showHostHubSettings', false)">
                        {{ $t("common.cancel") }}
                    </button>
                    <button type="submit" :class="btnPrimary">{{ $t("relay_chat.save") }}</button>
                </div>
            </form>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import Toggle from "../forms/Toggle.vue";

const hostHubSettingsForm = defineModel("hostHubSettingsForm", { type: Object, required: true });

defineProps({
    showHostHubSettings: { type: Boolean, required: true },
    RELAY_HOST_MODAL_OVERLAY: { type: [String, Object, Array], default: null },
    RELAY_HOST_MODAL_PANEL_COMPACT: { type: [String, Object, Array], default: null },
    btnSecondary: { type: [String, Object], default: null },
    btnPrimary: { type: [String, Object], default: null },
    hostAnnounceIntervalMinutesShown: { type: [String, Number], default: null },
    announceSliderPosMax: { type: Number, default: undefined },
    hostAnnounceIntervalSliderPos: { type: Number, default: undefined },
    hostAnnounceIntervalLabel: { type: String, default: null },
    saveHostHubSettings: { type: Function, required: true },
    onHostAnnounceIntervalFocus: { type: Function, required: true },
    onHostAnnounceIntervalInput: { type: Function, required: true },
    onHostAnnounceIntervalBlur: { type: Function, required: true },
    onHostAnnounceIntervalSlider: { type: Function, required: true },
});

defineEmits(["update:showHostHubSettings"]);
</script>
