<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- hub settings dialog -->
    <div
        v-if="showSettings"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        @click.self="$emit('update:showSettings', false)"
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
                    <button type="button" :class="btnSecondary" @click="$emit('update:showSettings', false)">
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

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import Toggle from "../forms/Toggle.vue";

const settingsForm = defineModel("settingsForm", { type: Object, required: true });

defineProps({
    showSettings: { type: Boolean, required: true },
    settingsHubIconPreview: { type: String, default: null },
    settingsHubStatusIconClass: { type: [String, Object, Array], default: null },
    btnSecondary: { type: [String, Object], default: null },
    btnPrimary: { type: [String, Object], default: null },
    applyingOptionsToAllHubs: { type: Boolean, default: false },
    saveSettings: { type: Function, required: true },
    openIconPicker: { type: Function, required: true },
    applyOptionsToAllHubs: { type: Function, required: true },
});

defineEmits(["update:showSettings"]);
</script>
