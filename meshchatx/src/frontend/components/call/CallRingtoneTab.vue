<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <div v-if="activeTab === 'ringtone' && config" class="flex-1 space-y-6 max-w-3xl mx-auto w-full">
        <div class="w-full border-b border-sem-border py-6">
            <template v-if="isRingtoneEditorOpen">
                <RingtoneEditor
                    :ringtone="editingRingtoneForAudio"
                    @close="isRingtoneEditorOpen = false"
                    @saved="onRingtoneSaved"
                />
            </template>
            <template v-else>
                <h3 class="text-sm font-bold text-sem-fg uppercase tracking-wider mb-6 flex items-center gap-2">
                    <MaterialDesignIcon icon-name="music" class="size-5 text-sem-accent" />
                    {{ $t("call.ringtone_settings") }}
                </h3>

                <div class="space-y-6">
                    <CallRingtoneEnableToggle :config="config" :update-config="updateConfig" />

                    <CallToneSettings :config="config" :update-config="updateConfig" />

                    <!-- Preferred Ringtone for Non-Contacts -->
                    <div class="p-4 rounded-xl bg-sem-surface-muted border border-sem-border">
                        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                            <div>
                                <div class="text-sm font-semibold text-sem-fg">
                                    {{ $t("call.default_ringtone") }}
                                </div>
                                <div class="text-xs text-sem-fg-muted">
                                    {{ $t("call.ringtone_for_non_contacts") }}
                                </div>
                            </div>
                            <select
                                v-model="config.ringtone_preferred_id"
                                class="input-field py-1.5! px-3! text-sm! rounded-xl! border-sem-border! ! min-w-[200px]"
                                @change="
                                    updateConfig({
                                        ringtone_preferred_id: config.ringtone_preferred_id,
                                    })
                                "
                            >
                                <option :value="0">{{ $t("call.primary_system_default") }}</option>
                                <option :value="-1">{{ $t("call.random") }}</option>
                                <optgroup :label="$t('call.uploaded_ringtones')">
                                    <option v-for="rt in ringtones" :key="rt.id" :value="rt.id">
                                        {{ rt.display_name }}
                                    </option>
                                </optgroup>
                            </select>
                        </div>
                    </div>

                    <!-- Ringtone List -->
                    <div class="space-y-4">
                        <div class="flex items-center justify-between">
                            <label class="text-sm font-semibold text-sem-fg-muted"> My Ringtones </label>
                            <button
                                type="button"
                                class="text-xs font-bold text-sem-accent hover:underline flex items-center gap-1"
                                @click="ringtoneUpload?.click?.()"
                            >
                                <MaterialDesignIcon icon-name="plus" class="size-4" />
                                Upload New
                            </button>
                            <input
                                ref="ringtoneUpload"
                                type="file"
                                class="hidden"
                                accept="audio/*"
                                @change="uploadRingtone"
                            />
                        </div>

                        <div v-if="ringtones.length > 0" class="grid gap-3">
                            <div
                                v-for="ringtone in ringtones"
                                :key="ringtone.id"
                                class="group p-4 rounded-xl border border-sem-border bg-sem-surface-muted/50 flex items-center gap-4 transition-all hover:shadow-md overflow-hidden"
                                :class="{
                                    'ring-2 ring-sem-accent/20 bg-sem-info/10': ringtone.is_primary,
                                }"
                            >
                                <div class="flex-1 min-w-0 overflow-hidden">
                                    <div v-if="editingRingtoneId === ringtone.id" class="flex items-center gap-2">
                                        <input
                                            v-model="editingRingtoneName"
                                            class="text-sm bg-sem-surface border border-sem-border rounded-sm px-2 py-1 flex-1 min-w-0"
                                            @keyup.enter="saveRingtoneName"
                                            @blur="saveRingtoneName"
                                        />
                                    </div>
                                    <div v-else class="flex items-center gap-2 min-w-0">
                                        <span
                                            class="text-sm font-medium text-sem-fg truncate"
                                            :title="ringtone.display_name"
                                        >
                                            {{ ringtone.display_name }}
                                        </span>
                                        <span
                                            v-if="ringtone.is_primary"
                                            class="shrink-0 text-[10px] uppercase font-bold text-sem-accent bg-sem-info/10 px-1.5 py-0.5 rounded-sm"
                                        >
                                            Primary
                                        </span>
                                        <button
                                            class="shrink-0 opacity-0 group-hover:opacity-100 p-1 text-sem-fg-muted hover:text-sem-accent transition-opacity"
                                            @click="startEditingRingtone(ringtone)"
                                        >
                                            <MaterialDesignIcon icon-name="pencil" class="size-3" />
                                        </button>
                                    </div>
                                    <div class="text-[10px] text-sem-fg-muted truncate" :title="ringtone.filename">
                                        {{ ringtone.filename }}
                                    </div>
                                </div>

                                <div class="flex items-center gap-1">
                                    <a
                                        :href="`/api/v1/telephone/ringtones/${ringtone.id}/audio?download=1`"
                                        class="p-2 rounded-lg hover:bg-sem-surface-raised text-sem-fg-muted hover:text-sem-accent transition-colors"
                                        title="Download"
                                    >
                                        <MaterialDesignIcon icon-name="download" class="size-5" />
                                    </a>
                                    <button
                                        class="p-2 rounded-lg hover:bg-sem-surface-raised text-sem-fg-muted transition-colors"
                                        :title="
                                            isPlayingRingtone && playingRingtoneId === ringtone.id ? 'Stop' : 'Preview'
                                        "
                                        @click="playRingtonePreview(ringtone)"
                                    >
                                        <MaterialDesignIcon
                                            :icon-name="
                                                isPlayingRingtone && playingRingtoneId === ringtone.id ? 'stop' : 'play'
                                            "
                                            class="size-5"
                                        />
                                    </button>
                                    <button
                                        class="p-2 rounded-lg hover:bg-sem-surface-raised text-sem-fg-muted hover:text-sem-accent transition-colors"
                                        title="Edit Audio"
                                        @click="openRingtoneEditor(ringtone)"
                                    >
                                        <MaterialDesignIcon icon-name="content-cut" class="size-5" />
                                    </button>
                                    <button
                                        v-if="!ringtone.is_primary"
                                        class="p-2 rounded-lg hover:bg-sem-surface-raised text-sem-fg-muted hover:text-sem-accent transition-colors"
                                        title="Set as Primary"
                                        @click="setPrimaryRingtone(ringtone)"
                                    >
                                        <MaterialDesignIcon icon-name="star-outline" class="size-5" />
                                    </button>
                                    <button
                                        class="p-2 rounded-lg hover:bg-sem-surface-raised text-sem-fg-muted hover:text-sem-danger transition-colors"
                                        title="Delete"
                                        @click="deleteRingtone(ringtone)"
                                    >
                                        <MaterialDesignIcon icon-name="delete-outline" class="size-5" />
                                    </button>
                                </div>
                            </div>
                        </div>
                        <div
                            v-else
                            class="flex flex-col items-center justify-center p-8 border-2 border-dashed border-sem-border rounded-2xl bg-sem-surface-muted/30 dark:bg-sem-surface/20"
                        >
                            <MaterialDesignIcon icon-name="music-off" class="size-8 text-sem-fg-muted mb-2" />
                            <div class="text-xs text-sem-fg-muted">
                                {{ $t("call.no_custom_ringtone_uploaded") }}
                            </div>
                        </div>
                    </div>
                </div>
            </template>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { ref } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import RingtoneEditor from "./audio/RingtoneEditor.vue";
import CallRingtoneEnableToggle from "./CallRingtoneEnableToggle.vue";
import CallToneSettings from "./CallToneSettings.vue";

const ringtoneUpload = ref(null);

const isRingtoneEditorOpen = defineModel("isRingtoneEditorOpen", {
    validator: (value) => value == null || typeof value === "boolean",
});

const editingRingtoneName = defineModel("editingRingtoneName", {
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
    activeTab: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    config: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    updateConfig: {
        type: Function,
        required: true,
    },
    editingRingtoneForAudio: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    onRingtoneSaved: {
        type: Function,
        required: true,
    },
    ringtones: {
        default: null,
        validator: (value) => value == null || Array.isArray(value),
    },
    uploadRingtone: {
        type: Function,
        required: true,
    },
    editingRingtoneId: {
        default: null,
        validator: (value) => value == null || typeof value === "number",
    },
    saveRingtoneName: {
        type: Function,
        required: true,
    },
    startEditingRingtone: {
        type: Function,
        required: true,
    },
    isPlayingRingtone: {
        type: Boolean,
        required: true,
    },
    playingRingtoneId: {
        default: null,
        validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    },
    playRingtonePreview: {
        type: Function,
        required: true,
    },
    openRingtoneEditor: {
        type: Function,
        required: true,
    },
    setPrimaryRingtone: {
        type: Function,
        required: true,
    },
    deleteRingtone: {
        type: Function,
        required: true,
    },
});
</script>
