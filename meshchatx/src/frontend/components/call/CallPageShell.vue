<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <div class="mx-auto w-full max-w-4xl p-4 md:p-6 flex-1 flex flex-col min-h-full">
        <CallTabBar
            :active-tab="activeTab"
            :unread-voicemails-count="unreadVoicemailsCount"
            @update:active-tab="activeTab = $event"
        />

        <CallPhoneTab
            v-model:active-tab="activeTab"
            v-model:call-history-search="callHistorySearch"
            v-model:call-minimized="callMinimized"
            v-model:destination-hash="destinationHash"
            v-model:is-call-input-focused="isCallInputFocused"
            v-model:selected-audio-input-id="selectedAudioInputId"
            v-model:selected-audio-output-id="selectedAudioOutputId"
            v-model:selected-audio-profile-id="selectedAudioProfileId"
            v-model:selected-call-mode-id="selectedCallModeId"
            :config="config"
            :update-config="updateConfig"
            :active-call="activeCall"
            :elapsed-time="elapsedTime"
            :hangup-call="hangupCall"
            :last-call="lastCall"
            :is-call-ended="isCallEnded"
            :initiation-status="initiationStatus"
            :initiation-target-name="initiationTargetName"
            :initiation-target-hash="initiationTargetHash"
            :was-declined="wasDeclined"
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
            :handle-call-input-enter="handleCallInputEnter"
            :handle-call-input-up="handleCallInputUp"
            :handle-call-input-down="handleCallInputDown"
            :on-call-input-blur="onCallInputBlur"
            :new-call-suggestions="newCallSuggestions"
            :selected-suggestion-index="selectedSuggestionIndex"
            :select-suggestion="selectSuggestion"
            :copy-hash="copyHash"
            :call="call"
            :toggle-do-not-disturb="toggleDoNotDisturb"
            :toggle-allow-calls-from-contacts-only="toggleAllowCallsFromContactsOnly"
            :toggle-telephone-announce-enabled="toggleTelephoneAnnounceEnabled"
            :web-audio-bridge-enabled="webAudioBridgeEnabled"
            :web-audio-bridge-required="webAudioBridgeRequired"
            :is-mesh-chat-x-android="isMeshChatXAndroid"
            :on-toggle-web-audio="onToggleWebAudio"
            :show-web-audio-device-selector="showWebAudioDeviceSelector"
            :audio-input-devices="audioInputDevices"
            :audio-output-devices="audioOutputDevices"
            :restart-web-audio="restartWebAudio"
            :on-refresh-audio-devices="onRefreshAudioDevices"
            :call-history="callHistory"
            :has-more-call-history="hasMoreCallHistory"
            :clear-history="clearHistory"
            :on-call-history-search-input="onCallHistorySearchInput"
            :get-contact-by-hash="getContactByHash"
            :format-date-time="formatDateTime"
            :format-duration="formatDuration"
            :add-contact-from-history="addContactFromHistory"
            :block-identity="blockIdentity"
            :open-message-from-history="openMessageFromHistory"
            :load-more-call-history="loadMoreCallHistory"
        />

        <!-- Phonebook Tab -->
        <CallPhonebookTab
            :active="activeTab === 'phonebook'"
            :discovery-search="discoverySearch"
            :total-discovery-count="totalDiscoveryCount"
            :discovery-announces="discoveryAnnounces"
            :has-more-discovery="hasMoreDiscovery"
            :format-time-ago="formatTimeAgo"
            :format-destination-hash="formatDestinationHash"
            @update:discovery-search="discoverySearch = $event"
            @search-input="onDiscoverySearchInput"
            @copy-hash="copyHash"
            @load-more="loadMoreDiscovery"
            @call="onPhonebookCall"
        />

        <CallVoicemailTab
            :active="activeTab === 'voicemail'"
            :voicemail-search="voicemailSearch"
            :config="config"
            :voicemail-status="voicemailStatus"
            :voicemails="voicemails"
            :is-generating-greeting="isGeneratingGreeting"
            :is-uploading-greeting="isUploadingGreeting"
            :is-playing-greeting="isPlayingGreeting"
            :get-contact-by-hash="getContactByHash"
            :format-date-time="formatDateTime"
            :format-duration="formatDuration"
            :format-destination-hash="formatDestinationHash"
            @update:voicemail-search="voicemailSearch = $event"
            @search-input="onVoicemailSearchInput"
            @update-config="onVoicemailUpdateConfig"
            @patch-config="onVoicemailPatchConfig"
            @save-and-generate="onVoicemailSaveAndGenerate"
            @upload-greeting="uploadGreeting"
            @start-recording-greeting="startRecordingGreetingMic"
            @stop-recording-greeting="stopRecordingGreetingMic"
            @delete-greeting="deleteGreeting"
            @play-greeting="playGreeting"
            @copy-hash="copyHash"
            @mark-read="markVoicemailAsRead"
            @call-back="onPhonebookCall"
            @delete="deleteVoicemail"
        />

        <!-- Contacts Tab -->
        <CallContactsTab
            :active="activeTab === 'contacts'"
            :contacts-search="contactsSearch"
            :contacts="contacts"
            :format-destination-hash="formatDestinationHash"
            @update:contacts-search="contactsSearch = $event"
            @search-input="onContactsSearchInput"
            @add="openAddContactModal"
            @edit="openEditContactModal"
            @delete="deleteContact"
            @copy-hash="copyHash"
            @call="onPhonebookCall"
        />

        <!-- Ringtone Tab -->
        <CallRingtoneTab
            v-model:is-ringtone-editor-open="isRingtoneEditorOpen"
            v-model:editing-ringtone-name="editingRingtoneName"
            :active-tab="activeTab"
            :config="config"
            :update-config="updateConfig"
            :editing-ringtone-for-audio="editingRingtoneForAudio"
            :on-ringtone-saved="onRingtoneSaved"
            :ringtones="ringtones"
            :upload-ringtone="uploadRingtone"
            :editing-ringtone-id="editingRingtoneId"
            :save-ringtone-name="saveRingtoneName"
            :start-editing-ringtone="startEditingRingtone"
            :is-playing-ringtone="isPlayingRingtone"
            :playing-ringtone-id="playingRingtoneId"
            :play-ringtone-preview="playRingtonePreview"
            :open-ringtone-editor="openRingtoneEditor"
            :set-primary-ringtone="setPrimaryRingtone"
            :delete-ringtone="deleteRingtone"
        />

        <CallRecordingsTab
            v-model:recording-search="recordingSearch"
            :active-tab="activeTab"
            :recordings="recordings"
            :playing-recording-id="playingRecordingId"
            :playing-side="playingSide"
            :on-recording-search-input="onRecordingSearchInput"
            :format-date-time="formatDateTime"
            :format-duration="formatDuration"
            :format-destination-hash="formatDestinationHash"
            :copy-hash="copyHash"
            :play-recording="playRecording"
            :delete-recording="deleteRecording"
        />
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import CallPhonebookTab from "./tabs/CallPhonebookTab.vue";
import CallContactsTab from "./tabs/CallContactsTab.vue";
import CallVoicemailTab from "./tabs/CallVoicemailTab.vue";
import CallTabBar from "./tabs/CallTabBar.vue";
import CallPhoneTab from "./CallPhoneTab.vue";
import CallRingtoneTab from "./CallRingtoneTab.vue";
import CallRecordingsTab from "./CallRecordingsTab.vue";

const activeTab = defineModel("activeTab", {
    validator: (value) => value == null || typeof value === "string",
});
const callHistorySearch = defineModel("callHistorySearch", {
    validator: (value) => value == null || typeof value === "string",
});
const callMinimized = defineModel("callMinimized", {
    validator: (value) => value == null || typeof value === "boolean",
});
const destinationHash = defineModel("destinationHash", {
    validator: (value) => value == null || typeof value === "string",
});
const isCallInputFocused = defineModel("isCallInputFocused", {
    validator: (value) => value == null || typeof value === "boolean",
});
const selectedAudioInputId = defineModel("selectedAudioInputId", {
    validator: (value) => value == null || typeof value === "string",
});
const selectedAudioOutputId = defineModel("selectedAudioOutputId", {
    validator: (value) => value == null || typeof value === "string",
});
const selectedAudioProfileId = defineModel("selectedAudioProfileId", {
    validator: (value) => value == null || typeof value === "string",
});
const selectedCallModeId = defineModel("selectedCallModeId", {
    validator: (value) => value == null || typeof value === "number",
});
const discoverySearch = defineModel("discoverySearch", {
    validator: (value) => value == null || typeof value === "string",
});
const voicemailSearch = defineModel("voicemailSearch", {
    validator: (value) => value == null || typeof value === "string",
});
const contactsSearch = defineModel("contactsSearch", {
    validator: (value) => value == null || typeof value === "string",
});
const isRingtoneEditorOpen = defineModel("isRingtoneEditorOpen", {
    validator: (value) => value == null || typeof value === "boolean",
});
const editingRingtoneName = defineModel("editingRingtoneName", {
    validator: (value) => value == null || typeof value === "string",
});
const recordingSearch = defineModel("recordingSearch", {
    validator: (value) => value == null || typeof value === "string",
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
        required: true,
        validator: (value) => Array.isArray(value),
    },
    callModes: {
        required: true,
        validator: (value) => Array.isArray(value),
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
        required: true,
        validator: (value) => Array.isArray(value),
    },
    selectedSuggestionIndex: {
        required: true,
        validator: (value) => typeof value === "number",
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
        required: true,
        validator: (value) => Array.isArray(value),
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
    unreadVoicemailsCount: {
        required: true,
        validator: (value) => value == null || typeof value === "number",
    },
    totalDiscoveryCount: {
        required: true,
        validator: (value) => value == null || typeof value === "number",
    },
    discoveryAnnounces: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    hasMoreDiscovery: {
        type: Boolean,
        required: true,
    },
    formatTimeAgo: {
        type: Function,
        required: true,
    },
    onDiscoverySearchInput: {
        type: Function,
        required: true,
    },
    loadMoreDiscovery: {
        type: Function,
        required: true,
    },
    onPhonebookCall: {
        type: Function,
        required: true,
    },
    voicemailStatus: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    voicemails: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    isGeneratingGreeting: {
        type: Boolean,
        required: true,
    },
    isUploadingGreeting: {
        type: Boolean,
        required: true,
    },
    isPlayingGreeting: {
        type: Boolean,
        required: true,
    },
    onVoicemailSearchInput: {
        type: Function,
        required: true,
    },
    onVoicemailUpdateConfig: {
        type: Function,
        required: true,
    },
    onVoicemailPatchConfig: {
        type: Function,
        required: true,
    },
    onVoicemailSaveAndGenerate: {
        type: Function,
        required: true,
    },
    uploadGreeting: {
        type: Function,
        required: true,
    },
    startRecordingGreetingMic: {
        type: Function,
        required: true,
    },
    stopRecordingGreetingMic: {
        type: Function,
        required: true,
    },
    deleteGreeting: {
        type: Function,
        required: true,
    },
    playGreeting: {
        type: Function,
        required: true,
    },
    markVoicemailAsRead: {
        type: Function,
        required: true,
    },
    deleteVoicemail: {
        type: Function,
        required: true,
    },
    contacts: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    onContactsSearchInput: {
        type: Function,
        required: true,
    },
    openAddContactModal: {
        type: Function,
        required: true,
    },
    openEditContactModal: {
        type: Function,
        required: true,
    },
    deleteContact: {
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
        required: true,
        validator: (value) => Array.isArray(value),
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
    recordings: {
        required: true,
        validator: (value) => Array.isArray(value),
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
