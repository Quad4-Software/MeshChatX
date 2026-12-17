<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <!-- create hub dialog -->
    <div v-if="showCreateHub" :class="RELAY_HOST_MODAL_OVERLAY" @click.self="showCreateHub = false">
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
                    <button type="button" :class="btnSecondary" @click="showCreateHub = false">
                        {{ $t("common.cancel") }}
                    </button>
                    <button type="submit" :class="btnPrimary">{{ $t("relay_chat.create_hub") }}</button>
                </div>
            </form>
        </div>
    </div>

    <!-- hosted hub settings dialog -->
    <div v-if="showHostHubSettings" :class="RELAY_HOST_MODAL_OVERLAY" @click.self="showHostHubSettings = false">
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
                    <button type="button" :class="btnSecondary" @click="showHostHubSettings = false">
                        {{ $t("common.cancel") }}
                    </button>
                    <button type="submit" :class="btnPrimary">{{ $t("relay_chat.save") }}</button>
                </div>
            </form>
        </div>
    </div>

    <!-- add hub dialog -->
    <div
        v-if="showAddHub"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        @click.self="showAddHub = false"
    >
        <div class="w-full max-w-md rounded-2xl border border-sem-border-card bg-sem-surface p-5 shadow-xl">
            <h2 class="mb-4 text-lg font-semibold">{{ $t("relay_chat.add_hub_title") }}</h2>
            <form class="space-y-4" @submit.prevent="addHub">
                <div class="space-y-1.5">
                    <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                        $t("relay_chat.hub_hash")
                    }}</label>
                    <input
                        v-model="addHubForm.hub_hash"
                        type="text"
                        :placeholder="$t('relay_chat.hub_hash_placeholder')"
                        class="input-field font-mono"
                    />
                </div>
                <div class="space-y-1.5">
                    <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                        $t("relay_chat.hub_name")
                    }}</label>
                    <input
                        v-model="addHubForm.name"
                        type="text"
                        :placeholder="$t('relay_chat.hub_name_placeholder')"
                        class="input-field"
                    />
                </div>
                <div class="rounded-lg border border-sem-border/70">
                    <button
                        type="button"
                        class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium text-sem-fg-secondary transition-colors hover:bg-sem-surface/40"
                        @click="addHubAdvancedOpen = !addHubAdvancedOpen"
                    >
                        <MaterialDesignIcon
                            :icon-name="addHubAdvancedOpen ? 'chevron-down' : 'chevron-right'"
                            class="size-4 shrink-0"
                        />
                        {{ $t("relay_chat.advanced") }}
                    </button>
                    <div v-show="addHubAdvancedOpen" class="space-y-1.5 border-t border-sem-border/70 px-3 py-3">
                        <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                            $t("relay_chat.dest_name")
                        }}</label>
                        <input
                            v-model="addHubForm.dest_name"
                            type="text"
                            placeholder="rrc.hub"
                            class="input-field font-mono"
                        />
                    </div>
                </div>
                <div class="flex justify-end gap-2 pt-1">
                    <button type="button" :class="btnSecondary" @click="showAddHub = false">
                        {{ $t("common.cancel") }}
                    </button>
                    <button type="submit" :class="btnPrimary">{{ $t("relay_chat.add_hub") }}</button>
                </div>
            </form>
        </div>
    </div>

    <!-- hub settings dialog -->
    <div
        v-if="showSettings"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        @click.self="showSettings = false"
    >
        <div class="w-full max-w-md rounded-2xl border border-sem-border-card bg-sem-surface p-5 shadow-xl">
            <h2 class="mb-4 text-lg font-semibold">{{ $t("relay_chat.settings") }}</h2>
            <form class="space-y-4" @submit.prevent="saveSettings">
                <div class="space-y-2">
                    <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                        $t("relay_chat.hub_icon")
                    }}</label>
                    <div class="flex items-center gap-3">
                        <div
                            class="flex size-12 shrink-0 items-center justify-center rounded-xl border border-sem-border bg-sem-canvas"
                        >
                            <MaterialDesignIcon
                                :icon-name="settingsHubIconPreview"
                                class="size-7"
                                :class="settingsHubStatusIconClass"
                            />
                        </div>
                        <div class="flex min-w-0 flex-1 flex-wrap gap-2">
                            <button type="button" :class="[btnSecondary, 'py-1.5! text-xs!']" @click="openIconPicker">
                                <MaterialDesignIcon icon-name="image-edit-outline" class="size-4" />
                                {{ $t("relay_chat.hub_icon_choose") }}
                            </button>
                            <button
                                v-if="settingsForm.hub_icon"
                                type="button"
                                class="text-xs text-sem-accent hover:underline"
                                @click="settingsForm.hub_icon = null"
                            >
                                {{ $t("relay_chat.hub_icon_reset_default") }}
                            </button>
                        </div>
                    </div>
                </div>
                <div class="space-y-1.5">
                    <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                        $t("relay_chat.hub_display_name")
                    }}</label>
                    <input
                        v-model="settingsForm.custom_name"
                        type="text"
                        :placeholder="settingsForm.default_name"
                        class="input-field"
                    />
                    <button
                        v-if="settingsForm.has_custom_name"
                        type="button"
                        class="text-xs text-sem-accent hover:underline"
                        @click="settingsForm.custom_name = ''"
                    >
                        {{ $t("relay_chat.revert_hub_name") }}
                    </button>
                </div>
                <label class="setting-toggle flex items-start gap-3">
                    <Toggle id="rrc-auto-reconnect" v-model="settingsForm.auto_reconnect" />
                    <span class="min-w-0 text-sm">
                        <span class="font-medium text-sem-fg">{{ $t("relay_chat.auto_reconnect") }}</span>
                    </span>
                </label>
                <label class="setting-toggle flex items-start gap-3">
                    <Toggle id="rrc-auto-list" v-model="settingsForm.auto_list" />
                    <span class="min-w-0 text-sm">
                        <span class="font-medium text-sem-fg">{{ $t("relay_chat.auto_list") }}</span>
                    </span>
                </label>
                <label class="setting-toggle flex items-start gap-3">
                    <Toggle id="rrc-auto-who" v-model="settingsForm.auto_who" />
                    <span class="min-w-0 text-sm">
                        <span class="font-medium text-sem-fg">{{ $t("relay_chat.auto_who") }}</span>
                    </span>
                </label>
                <div>
                    <button
                        type="button"
                        class="text-xs text-sem-accent hover:underline"
                        :disabled="applyingOptionsToAllHubs"
                        @click="applyOptionsToAllHubs"
                    >
                        {{ $t("relay_chat.apply_auto_options_all_hubs") }}
                    </button>
                </div>
                <div class="space-y-1.5">
                    <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                        $t("relay_chat.nickname")
                    }}</label>
                    <input
                        v-model="settingsForm.nick"
                        type="text"
                        :placeholder="$t('relay_chat.nickname_placeholder')"
                        class="input-field"
                    />
                </div>
                <div class="flex justify-end gap-2 pt-1">
                    <button type="button" :class="btnSecondary" @click="showSettings = false">
                        {{ $t("common.cancel") }}
                    </button>
                    <button type="submit" :class="btnPrimary">{{ $t("relay_chat.save") }}</button>
                </div>
            </form>
        </div>
    </div>

    <!-- local chat preferences: ignored peers + highlight words -->
    <div
        v-if="showChatPrefs"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        @click.self="showChatPrefs = false"
    >
        <div class="w-full max-w-md rounded-2xl border border-sem-border-card bg-sem-surface p-5 shadow-xl">
            <h2 class="mb-4 text-lg font-semibold">{{ $t("relay_chat.chat_prefs") }}</h2>
            <div class="space-y-5">
                <label class="setting-toggle flex items-start gap-3">
                    <Toggle id="rrc-hide-join-part" :model-value="hideJoinPart" @update:model-value="setHideJoinPart" />
                    <span class="min-w-0 text-sm">
                        <span class="font-medium text-sem-fg">{{ $t("relay_chat.prefs_hide_join_part") }}</span>
                        <span class="block text-xs text-sem-fg-muted">{{
                            $t("relay_chat.prefs_hide_join_part_hint")
                        }}</span>
                    </span>
                </label>
                <label class="setting-toggle flex items-start gap-3">
                    <Toggle
                        id="rrc-show-duplicate-count"
                        :model-value="showDuplicateCount"
                        @update:model-value="setShowDuplicateCount"
                    />
                    <span class="min-w-0 text-sm">
                        <span class="font-medium text-sem-fg">{{ $t("relay_chat.prefs_show_duplicate_count") }}</span>
                        <span class="block text-xs text-sem-fg-muted">{{
                            $t("relay_chat.prefs_show_duplicate_count_hint")
                        }}</span>
                    </span>
                </label>
                <div class="space-y-2">
                    <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                        $t("relay_chat.prefs_highlight_words")
                    }}</label>
                    <p class="text-xs text-sem-fg-muted">{{ $t("relay_chat.prefs_highlight_hint") }}</p>
                    <div class="flex gap-2">
                        <input
                            v-model="highlightWordDraft"
                            type="text"
                            :placeholder="$t('relay_chat.prefs_highlight_placeholder')"
                            class="input-field"
                            @keydown.enter.prevent="addHighlightWord"
                        />
                        <button
                            type="button"
                            :class="[btnSecondary, 'shrink-0']"
                            :disabled="!highlightWordDraft.trim()"
                            @click="addHighlightWord"
                        >
                            {{ $t("common.add") }}
                        </button>
                    </div>
                    <div v-if="highlightWords.length" class="flex flex-wrap gap-1.5 pt-1">
                        <span
                            v-for="w in highlightWords"
                            :key="w"
                            class="inline-flex items-center gap-1 rounded-full border border-sem-border bg-sem-canvas px-2.5 py-1 text-xs font-medium text-sem-fg"
                        >
                            {{ w }}
                            <button
                                type="button"
                                class="text-sem-fg-muted hover:text-sem-danger"
                                :title="$t('common.delete')"
                                @click="removeHighlightWord(w)"
                            >
                                <MaterialDesignIcon icon-name="close" class="size-3.5" />
                            </button>
                        </span>
                    </div>
                </div>
                <div class="space-y-2">
                    <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                        $t("relay_chat.prefs_ignored")
                    }}</label>
                    <p class="text-xs text-sem-fg-muted">{{ $t("relay_chat.prefs_ignored_hint") }}</p>
                    <div
                        v-if="ignoredPeers.length === 0"
                        class="rounded-lg border border-dashed border-sem-border px-3 py-4 text-center text-xs text-sem-fg-muted"
                    >
                        {{ $t("relay_chat.prefs_ignored_empty") }}
                    </div>
                    <ul v-else class="max-h-48 space-y-1 overflow-y-auto custom-scrollbar pr-1">
                        <li
                            v-for="peer in ignoredPeers"
                            :key="peer.hash || peer.name"
                            class="flex items-center gap-2 rounded-lg border border-sem-border bg-sem-canvas px-2.5 py-1.5"
                        >
                            <span class="min-w-0 flex-1 truncate text-sm font-medium text-sem-fg">
                                {{ peer.name || peer.hash }}
                            </span>
                            <button
                                type="button"
                                class="shrink-0 rounded-md px-2 py-0.5 text-xs font-medium text-sem-accent hover:bg-sem-surface/60"
                                @click="removeIgnoredPeer(peer)"
                            >
                                {{ $t("relay_chat.unignore") }}
                            </button>
                        </li>
                    </ul>
                </div>
            </div>
            <div class="flex justify-end gap-2 pt-4">
                <button type="button" :class="btnSecondary" @click="showChatPrefs = false">
                    {{ $t("common.close") }}
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import Toggle from "../forms/Toggle.vue";

const showCreateHub = defineModel("showCreateHub", { type: Boolean, default: false });
const showHostHubSettings = defineModel("showHostHubSettings", { type: Boolean, default: false });
const showAddHub = defineModel("showAddHub", { type: Boolean, default: false });
const showSettings = defineModel("showSettings", { type: Boolean, default: false });
const showChatPrefs = defineModel("showChatPrefs", { type: Boolean, default: false });
const addHubAdvancedOpen = defineModel("addHubAdvancedOpen", { type: Boolean, default: false });
const createHubForm = defineModel("createHubForm", { type: Object, required: true });
const hostHubSettingsForm = defineModel("hostHubSettingsForm", { type: Object, required: true });
const addHubForm = defineModel("addHubForm", { type: Object, required: true });
const settingsForm = defineModel("settingsForm", { type: Object, required: true });
const highlightWordDraft = defineModel("highlightWordDraft", {
    default: "",
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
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
    hostAnnounceIntervalMinutesShown: { type: [String, Number], default: null },
    hostAnnounceIntervalSliderPos: { type: Number, default: undefined },
    hostAnnounceIntervalLabel: { type: String, default: null },
    saveHostHubSettings: { type: Function, required: true },
    onHostAnnounceIntervalFocus: { type: Function, required: true },
    onHostAnnounceIntervalInput: { type: Function, required: true },
    onHostAnnounceIntervalBlur: { type: Function, required: true },
    onHostAnnounceIntervalSlider: { type: Function, required: true },
    addHub: { type: Function, required: true },
    settingsHubIconPreview: { type: String, default: null },
    settingsHubStatusIconClass: { type: [String, Object, Array], default: null },
    saveSettings: { type: Function, required: true },
    openIconPicker: { type: Function, required: true },
    applyOptionsToAllHubs: { type: Function, required: true },
    applyingOptionsToAllHubs: { type: Boolean, default: false },
    hideJoinPart: { type: Boolean, required: true },
    showDuplicateCount: { type: Boolean, required: true },
    highlightWords: { type: Array, required: true },
    ignoredPeers: { type: Array, required: true },
    setHideJoinPart: { type: Function, required: true },
    setShowDuplicateCount: { type: Function, required: true },
    addHighlightWord: { type: Function, required: true },
    removeHighlightWord: { type: Function, required: true },
    removeIgnoredPeer: { type: Function, required: true },
});
</script>
