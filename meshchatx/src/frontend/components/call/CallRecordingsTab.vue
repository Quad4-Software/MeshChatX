<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Recordings Tab -->
    <div v-if="activeTab === 'recordings'" class="flex-1 flex flex-col max-w-3xl mx-auto w-full">
        <div class="mb-4">
            <SearchInput
                v-model="recordingSearch"
                :placeholder="$t('call.search_recordings')"
                @input="onRecordingSearchInput"
            />
        </div>

        <div class="flex-1 overflow-y-auto min-h-0">
            <div class="border-b border-sem-border overflow-hidden">
                <div v-if="recordings.length === 0" class="py-12 text-center">
                    <MaterialDesignIcon icon-name="microphone-off" class="size-12 text-sem-fg-muted mx-auto mb-2" />
                    <p class="text-sem-fg-muted text-sm">
                        {{ $t("call.no_recordings") }}
                    </p>
                </div>
                <ul v-else class="divide-y divide-sem-border">
                    <li
                        v-for="recording in recordings"
                        :key="recording.id"
                        class="px-4 py-4 hover:bg-sem-surface-muted/50 transition-colors"
                    >
                        <div class="flex items-start space-x-4">
                            <div class="shrink-0">
                                <LxmfUserIcon
                                    v-if="recording.remote_icon"
                                    :icon-name="recording.remote_icon.icon_name"
                                    :icon-foreground-colour="recording.remote_icon.foreground_colour"
                                    :icon-background-colour="recording.remote_icon.background_colour"
                                    class="size-10"
                                />
                                <div
                                    v-else
                                    class="size-10 rounded-full bg-sem-surface-muted flex items-center justify-center text-sem-fg-muted"
                                >
                                    <MaterialDesignIcon icon-name="account" class="size-6" />
                                </div>
                            </div>
                            <div class="flex-1 min-w-0">
                                <div class="flex items-center justify-between mb-1">
                                    <p class="text-sm font-bold text-sem-fg truncate">
                                        {{ recording.remote_identity_name || $t("call.unknown") }}
                                    </p>
                                    <span class="text-[10px] text-sem-fg-muted font-mono">
                                        {{ formatDateTime(recording.timestamp * 1000) }}
                                    </span>
                                </div>
                                <div class="flex items-center text-xs text-sem-fg-muted space-x-3 mb-3">
                                    <span class="flex items-center gap-1">
                                        <MaterialDesignIcon icon-name="clock-outline" class="size-3" />
                                        {{ formatDuration(recording.duration_seconds) }}
                                    </span>
                                    <span
                                        class="opacity-60 font-mono text-[10px] truncate"
                                        @click.stop="copyHash(recording.remote_identity_hash)"
                                        >{{ formatDestinationHash(recording.remote_identity_hash) }}</span
                                    >
                                </div>
                                <div class="flex items-center gap-2">
                                    <!-- RX Play -->
                                    <button
                                        type="button"
                                        class="px-2 py-1 rounded-md bg-sem-info/10 hover:bg-sem-info/20 text-sem-info text-[10px] font-bold uppercase tracking-wider transition-all flex items-center gap-1"
                                        @click="playRecording(recording, 'rx')"
                                    >
                                        <MaterialDesignIcon
                                            :icon-name="
                                                playingRecordingId === recording.id && playingSide === 'rx'
                                                    ? 'stop'
                                                    : 'play'
                                            "
                                            class="size-3"
                                        />
                                        {{ $t("call.remote_rx") }}
                                    </button>
                                    <!-- TX Play -->
                                    <button
                                        type="button"
                                        class="px-2 py-1 rounded-md bg-sem-success/10 hover:bg-sem-success/20 text-sem-success text-[10px] font-bold uppercase tracking-wider transition-all flex items-center gap-1"
                                        @click="playRecording(recording, 'tx')"
                                    >
                                        <MaterialDesignIcon
                                            :icon-name="
                                                playingRecordingId === recording.id && playingSide === 'tx'
                                                    ? 'stop'
                                                    : 'play'
                                            "
                                            class="size-3"
                                        />
                                        {{ $t("call.local_tx") }}
                                    </button>
                                    <div class="flex-1"></div>
                                    <!-- Download RX -->
                                    <a
                                        :href="`/api/v1/telephone/recordings/${recording.id}/audio/rx`"
                                        :download="`recording_${recording.id}_rx.opus`"
                                        class="p-1.5 text-sem-fg-muted hover:text-sem-accent transition-colors"
                                        :title="$t('call.download_rx')"
                                    >
                                        <MaterialDesignIcon icon-name="download" class="size-4" />
                                    </a>
                                    <!-- Download TX -->
                                    <a
                                        :href="`/api/v1/telephone/recordings/${recording.id}/audio/tx`"
                                        :download="`recording_${recording.id}_tx.opus`"
                                        class="p-1.5 text-sem-fg-muted hover:text-sem-success transition-colors"
                                        :title="$t('call.download_tx')"
                                    >
                                        <MaterialDesignIcon icon-name="download" class="size-4" />
                                    </a>
                                    <button
                                        type="button"
                                        class="p-1.5 text-sem-fg-muted hover:text-sem-danger transition-colors"
                                        @click="deleteRecording(recording.id)"
                                    >
                                        <MaterialDesignIcon icon-name="delete" class="size-4" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </li>
                </ul>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SearchInput from "../SearchInput.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";

const recordingSearch = defineModel("recordingSearch", {
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
    activeTab: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    recordings: {
        default: null,
        validator: (value) => value == null || Array.isArray(value),
    },
    playingRecordingId: {
        default: null,
        validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    },
    playingSide: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    onRecordingSearchInput: {
        type: Function,
        required: true,
    },
    formatDateTime: {
        type: Function,
        required: true,
    },
    formatDuration: {
        type: Function,
        required: true,
    },
    formatDestinationHash: {
        type: Function,
        required: true,
    },
    copyHash: {
        type: Function,
        required: true,
    },
    playRecording: {
        type: Function,
        required: true,
    },
    deleteRecording: {
        type: Function,
        required: true,
    },
});
</script>
