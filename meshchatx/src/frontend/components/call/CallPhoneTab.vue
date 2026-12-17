<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <!-- Phone Tab -->
    <div v-if="activeTab === 'phone'" class="flex-1 flex flex-col pt-2">
        <CallLxstDisabledState :config="config" :update-config="updateConfig" />

        <template v-if="config?.telephone_enabled">
            <CallMinimizedBar
                v-model:call-minimized="callMinimized"
                :active-call="activeCall"
                :elapsed-time="elapsedTime"
                :hangup-call="hangupCall"
            />

            <CallActiveCard
                v-model:call-minimized="callMinimized"
                v-model:selected-audio-profile-id="selectedAudioProfileId"
                v-model:selected-call-mode-id="selectedCallModeId"
                :active-call="activeCall"
                :last-call="lastCall"
                :is-call-ended="isCallEnded"
                :initiation-status="initiationStatus"
                :initiation-target-name="initiationTargetName"
                :initiation-target-hash="initiationTargetHash"
                :was-declined="wasDeclined"
                :elapsed-time="elapsedTime"
                :local-ptt-active="localPttActive"
                :call-duration="callDuration"
                :was-voicemail="wasVoicemail"
                :playing-voicemail-id="playingVoicemailId"
                :is-mic-muted="isMicMuted"
                :is-speaker-muted="isSpeakerMuted"
                :is-half-duplex-call="isHalfDuplexCall"
                :audio-profiles="audioProfiles"
                :call-modes="callModes"
                :format-destination-hash="formatDestinationHash"
                :play-latest-voicemail="playLatestVoicemail"
                :format-number="formatNumber"
                :format-bytes="formatBytes"
                :format-bitrate="formatBitrate"
                :switch-audio-profile="switchAudioProfile"
                :switch-call-mode="switchCallMode"
                :toggle-microphone="toggleMicrophone"
                :toggle-speaker="toggleSpeaker"
                :set-ptt-active="setPttActive"
                :answer-call="answerCall"
                :send-to-voicemail="sendToVoicemail"
                :hangup-call="hangupCall"
            />

            <div
                v-if="!((activeCall || isCallEnded || initiationStatus) && !callMinimized)"
                class="space-y-6 my-6 max-w-3xl mx-auto w-full"
            >
                <div class="w-full border-b border-sem-border py-2">
                    <div class="flex items-center gap-3 mb-6">
                        <div class="bg-sem-info/10 p-2.5 rounded-2xl">
                            <MaterialDesignIcon icon-name="phone-plus" class="size-6 text-sem-accent" />
                        </div>
                        <div>
                            <h2 class="text-lg font-bold text-sem-fg leading-tight">New Call</h2>
                            <p class="text-xs text-sem-fg-muted">Enter an identity to call.</p>
                        </div>
                    </div>

                    <div class="space-y-4">
                        <div class="relative">
                            <div class="flex gap-2">
                                <div class="relative flex-1">
                                    <input
                                        v-model="destinationHash"
                                        type="text"
                                        :placeholder="$t('call.identity_or_name')"
                                        class="input-field"
                                        @keydown.enter.prevent="handleCallInputEnter"
                                        @keydown.up.prevent="handleCallInputUp"
                                        @keydown.down.prevent="handleCallInputDown"
                                        @focus="isCallInputFocused = true"
                                        @blur="onCallInputBlur"
                                    />
                                    <CallSuggestionsDropdown
                                        :is-call-input-focused="isCallInputFocused"
                                        :new-call-suggestions="newCallSuggestions"
                                        :selected-suggestion-index="selectedSuggestionIndex"
                                        :select-suggestion="selectSuggestion"
                                        :copy-hash="copyHash"
                                        :format-destination-hash="formatDestinationHash"
                                    />
                                </div>
                                <button
                                    type="button"
                                    class="bg-sem-action-primary hover:bg-sem-action-primary-hover text-sem-action-primary-text px-6 rounded-2xl font-bold shadow-lg shadow-sem-action-primary/20 transition-all flex items-center gap-2"
                                    @click="call(destinationHash)"
                                >
                                    <MaterialDesignIcon icon-name="phone" class="size-5" />
                                    Call
                                </button>
                            </div>
                        </div>

                        <div
                            class="pt-2 flex flex-col items-stretch gap-4 lg:flex-row lg:items-start lg:justify-between"
                        >
                            <div class="flex min-w-0 flex-1 flex-col gap-2">
                                <div v-if="config?.telephone_enabled" class="flex flex-col gap-2">
                                    <Toggle
                                        id="dnd-toggle"
                                        :model-value="config?.do_not_disturb_enabled"
                                        :label="$t('call.do_not_disturb')"
                                        @update:model-value="toggleDoNotDisturb"
                                    />
                                    <Toggle
                                        id="contacts-only-toggle"
                                        :model-value="config?.telephone_allow_calls_from_contacts_only"
                                        :label="$t('call.allow_calls_from_contacts_only')"
                                        @update:model-value="toggleAllowCallsFromContactsOnly"
                                    />
                                    <Toggle
                                        id="telephone-announce-toggle"
                                        :model-value="config?.telephone_announce_enabled"
                                        label="Announce Telephone Presence (LXST)"
                                        @update:model-value="toggleTelephoneAnnounceEnabled"
                                    />
                                    <div class="flex flex-col gap-1">
                                        <Toggle
                                            id="web-audio-toggle"
                                            :model-value="webAudioBridgeEnabled"
                                            :disabled="webAudioBridgeRequired"
                                            :label="isMeshChatXAndroid() ? 'Native Audio Bridge' : 'Web Audio Bridge'"
                                            @update:model-value="onToggleWebAudio"
                                        />
                                        <div class="text-xs text-sem-fg-muted px-1">
                                            <template v-if="isMeshChatXAndroid()">
                                                Always on for Android calls. Audio goes through the phone's native mic
                                                and speaker (AudioRecord and AudioTrack), never the WebView's browser
                                                microphone API.
                                            </template>
                                            <template v-else-if="webAudioBridgeRequired">
                                                Required on this host (no LXST host audio device). Browser mic and
                                                speaker are used for calls.
                                            </template>
                                            <template v-else>
                                                Web audio bridge allows web/desktop-shell to hook into LXST backend for
                                                passing microphone and audio streams to active telephone calls.
                                            </template>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div class="flex w-full shrink-0 flex-col gap-2 lg:w-auto">
                                <!-- <Toggle
                                            id="call-recording-toggle"
                                            :model-value="config?.call_recording_enabled"
                                            :label="$t('call.call_recording')"
                                            @update:model-value="toggleCallRecording"
                                        /> -->
                                <div class="flex flex-col gap-1">
                                    <div class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest px-1">
                                        {{ $t("call.default_quality") }}
                                    </div>
                                    <select
                                        v-if="config"
                                        v-model="config.telephone_audio_profile_id"
                                        class="input-field min-w-0 rounded-lg! border-sem-border! py-1! px-2! text-xs! ! lg:min-w-[120px]"
                                        @change="
                                            updateConfig({
                                                telephone_audio_profile_id: config.telephone_audio_profile_id,
                                            })
                                        "
                                    >
                                        <option
                                            v-for="audioProfile in audioProfiles"
                                            :key="audioProfile.id"
                                            :value="audioProfile.id"
                                        >
                                            {{ audioProfile.name }}
                                        </option>
                                    </select>
                                </div>
                                <div class="flex flex-col gap-1">
                                    <div class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest px-1">
                                        {{ $t("call.default_duplex") }}
                                    </div>
                                    <select
                                        v-if="config"
                                        v-model="config.telephone_call_mode_id"
                                        class="input-field min-w-0 rounded-lg! border-sem-border! py-1! px-2! text-xs! ! lg:min-w-[120px]"
                                        @change="
                                            updateConfig({
                                                telephone_call_mode_id: config.telephone_call_mode_id,
                                            })
                                        "
                                    >
                                        <option v-for="callMode in callModes" :key="callMode.id" :value="callMode.id">
                                            {{ callMode.name }}
                                        </option>
                                    </select>
                                </div>

                                <CallWebAudioDevices
                                    :show-web-audio-device-selector="showWebAudioDeviceSelector"
                                    v-model:selected-audio-input-id="selectedAudioInputId"
                                    v-model:selected-audio-output-id="selectedAudioOutputId"
                                    :audio-input-devices="audioInputDevices"
                                    :audio-output-devices="audioOutputDevices"
                                    :restart-web-audio="restartWebAudio"
                                    :on-refresh-audio-devices="onRefreshAudioDevices"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <CallHistoryPanel
                v-model:call-history-search="callHistorySearch"
                v-model:destination-hash="destinationHash"
                v-model:active-tab="activeTab"
                :call-history="callHistory"
                :active-call="activeCall"
                :is-call-ended="isCallEnded"
                :has-more-call-history="hasMoreCallHistory"
                :clear-history="clearHistory"
                :on-call-history-search-input="onCallHistorySearchInput"
                :get-contact-by-hash="getContactByHash"
                :format-date-time="formatDateTime"
                :format-duration="formatDuration"
                :copy-hash="copyHash"
                :format-destination-hash="formatDestinationHash"
                :add-contact-from-history="addContactFromHistory"
                :block-identity="blockIdentity"
                :open-message-from-history="openMessageFromHistory"
                :load-more-call-history="loadMoreCallHistory"
                :call="call"
            />
        </template>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import Toggle from "../forms/Toggle.vue";
import CallLxstDisabledState from "./CallLxstDisabledState.vue";
import CallMinimizedBar from "./CallMinimizedBar.vue";
import CallActiveCard from "./CallActiveCard.vue";
import CallSuggestionsDropdown from "./CallSuggestionsDropdown.vue";
import CallWebAudioDevices from "./CallWebAudioDevices.vue";
import CallHistoryPanel from "./CallHistoryPanel.vue";

const activeTab = defineModel("activeTab", {
    validator: (value) => value == null || typeof value === "string",
});
const callMinimized = defineModel("callMinimized", {
    type: Boolean,
    required: true,
});
const callHistorySearch = defineModel("callHistorySearch", {
    validator: (value) => value == null || typeof value === "string",
});
const destinationHash = defineModel("destinationHash", {
    validator: (value) => value == null || typeof value === "string",
});
const selectedAudioProfileId = defineModel("selectedAudioProfileId", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
});
const selectedCallModeId = defineModel("selectedCallModeId", {
    validator: (value) => value == null || typeof value === "number",
});
const selectedAudioInputId = defineModel("selectedAudioInputId", {
    validator: (value) => value == null || typeof value === "string",
});
const selectedAudioOutputId = defineModel("selectedAudioOutputId", {
    validator: (value) => value == null || typeof value === "string",
});

const isCallInputFocused = defineModel("isCallInputFocused", {
    type: Boolean,
    required: true,
});

defineProps({
    config: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    updateConfig: {
        type: Function,
        required: true,
    },
    activeCall: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    elapsedTime: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    hangupCall: {
        type: Function,
        required: true,
    },
    lastCall: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    isCallEnded: {
        type: Boolean,
        required: true,
    },
    initiationStatus: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    initiationTargetName: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    initiationTargetHash: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    wasDeclined: {
        type: Boolean,
        required: true,
    },
    localPttActive: {
        type: Boolean,
        required: true,
    },
    callDuration: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    wasVoicemail: {
        type: Boolean,
        required: true,
    },
    playingVoicemailId: {
        default: null,
        validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    },
    isMicMuted: {
        type: Boolean,
        required: true,
    },
    isSpeakerMuted: {
        type: Boolean,
        required: true,
    },
    isHalfDuplexCall: {
        type: Boolean,
        required: true,
    },
    audioProfiles: {
        type: Array,
        required: true,
    },
    callModes: {
        type: Array,
        required: true,
    },
    formatDestinationHash: {
        type: Function,
        required: true,
    },
    playLatestVoicemail: {
        type: Function,
        required: true,
    },
    formatNumber: {
        type: Function,
        required: true,
    },
    formatBytes: {
        type: Function,
        required: true,
    },
    formatBitrate: {
        type: Function,
        required: true,
    },
    switchAudioProfile: {
        type: Function,
        required: true,
    },
    switchCallMode: {
        type: Function,
        required: true,
    },
    toggleMicrophone: {
        type: Function,
        required: true,
    },
    toggleSpeaker: {
        type: Function,
        required: true,
    },
    setPttActive: {
        type: Function,
        required: true,
    },
    answerCall: {
        type: Function,
        required: true,
    },
    sendToVoicemail: {
        type: Function,
        required: true,
    },
    handleCallInputEnter: {
        type: Function,
        required: true,
    },
    handleCallInputUp: {
        type: Function,
        required: true,
    },
    handleCallInputDown: {
        type: Function,
        required: true,
    },
    onCallInputBlur: {
        type: Function,
        required: true,
    },
    newCallSuggestions: {
        type: Array,
        required: true,
    },
    selectedSuggestionIndex: {
        type: Number,
        required: true,
    },
    selectSuggestion: {
        type: Function,
        required: true,
    },
    copyHash: {
        type: Function,
        required: true,
    },
    call: {
        type: Function,
        required: true,
    },
    toggleDoNotDisturb: {
        type: Function,
        required: true,
    },
    toggleAllowCallsFromContactsOnly: {
        type: Function,
        required: true,
    },
    toggleTelephoneAnnounceEnabled: {
        type: Function,
        required: true,
    },
    webAudioBridgeEnabled: {
        type: Boolean,
        required: true,
    },
    webAudioBridgeRequired: {
        type: Boolean,
        required: true,
    },
    isMeshChatXAndroid: {
        type: Function,
        required: true,
    },
    onToggleWebAudio: {
        type: Function,
        required: true,
    },
    showWebAudioDeviceSelector: {
        type: Boolean,
        required: true,
    },
    audioInputDevices: {
        default: null,
        validator: (value) => value == null || Array.isArray(value),
    },
    audioOutputDevices: {
        default: null,
        validator: (value) => value == null || Array.isArray(value),
    },
    restartWebAudio: {
        type: Function,
        required: true,
    },
    onRefreshAudioDevices: {
        type: Function,
        required: true,
    },
    callHistory: {
        type: Array,
        required: true,
    },
    hasMoreCallHistory: {
        type: Boolean,
        required: true,
    },
    clearHistory: {
        type: Function,
        required: true,
    },
    onCallHistorySearchInput: {
        type: Function,
        required: true,
    },
    getContactByHash: {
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
    addContactFromHistory: {
        type: Function,
        required: true,
    },
    blockIdentity: {
        type: Function,
        required: true,
    },
    openMessageFromHistory: {
        type: Function,
        required: true,
    },
    loadMoreCallHistory: {
        type: Function,
        required: true,
    },
});
</script>
