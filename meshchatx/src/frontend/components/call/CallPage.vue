<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <CallPageFrame
        v-model:active-tab="activeTab"
        v-model:call-history-search="callHistorySearch"
        v-model:call-minimized="callMinimized"
        v-model:destination-hash="destinationHash"
        v-model:is-call-input-focused="isCallInputFocused"
        v-model:selected-audio-input-id="selectedAudioInputId"
        v-model:selected-audio-output-id="selectedAudioOutputId"
        v-model:selected-audio-profile-id="selectedAudioProfileId"
        v-model:selected-call-mode-id="selectedCallModeId"
        v-model:discovery-search="discoverySearch"
        v-model:voicemail-search="voicemailSearch"
        v-model:contacts-search="contactsSearch"
        v-model:is-ringtone-editor-open="isRingtoneEditorOpen"
        v-model:editing-ringtone-name="editingRingtoneName"
        v-model:recording-search="recordingSearch"
        :unread-voicemails-count="unreadVoicemailsCount"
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
        :total-discovery-count="totalDiscoveryCount"
        :discovery-announces="discoveryAnnounces"
        :has-more-discovery="hasMoreDiscovery"
        :format-time-ago="formatTimeAgo"
        :on-discovery-search-input="onDiscoverySearchInput"
        :load-more-discovery="loadMoreDiscovery"
        :on-phonebook-call="onPhonebookCall"
        :voicemail-status="voicemailStatus"
        :voicemails="voicemails"
        :is-generating-greeting="isGeneratingGreeting"
        :is-uploading-greeting="isUploadingGreeting"
        :is-playing-greeting="isPlayingGreeting"
        :on-voicemail-search-input="onVoicemailSearchInput"
        :on-voicemail-update-config="onVoicemailUpdateConfig"
        :on-voicemail-patch-config="onVoicemailPatchConfig"
        :on-voicemail-save-and-generate="onVoicemailSaveAndGenerate"
        :upload-greeting="uploadGreeting"
        :start-recording-greeting-mic="startRecordingGreetingMic"
        :stop-recording-greeting-mic="stopRecordingGreetingMic"
        :delete-greeting="deleteGreeting"
        :play-greeting="playGreeting"
        :mark-voicemail-as-read="markVoicemailAsRead"
        :delete-voicemail="deleteVoicemail"
        :contacts="contacts"
        :on-contacts-search-input="onContactsSearchInput"
        :open-add-contact-modal="openAddContactModal"
        :open-edit-contact-modal="openEditContactModal"
        :delete-contact="deleteContact"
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
        :recordings="recordings"
        :playing-recording-id="playingRecordingId"
        :playing-side="playingSide"
        :on-recording-search-input="onRecordingSearchInput"
        :play-recording="playRecording"
        :delete-recording="deleteRecording"
        v-model:is-contact-modal-open="isContactModalOpen"
        :editing-contact="editingContact"
        :contact-form="contactForm"
        :on-contact-image-change="onContactImageChange"
        :save-contact="saveContact"
    />
</template>

<script setup>
import { useNetworkStore } from "../../js/stores/networkStore";
import { useConfigStore } from "../../js/stores/configStore";
import GlobalEmitter from "../../js/GlobalEmitter";
import { markMissedCallsViewed } from "./callMissed.js";
import { EMITTER_EVENTS } from "../../js/constants";
import Utils from "../../js/Utils";
import { useCallAudioDevices } from "../../js/call/useCallAudioDevices.js";
import { useCallWebAudio } from "./useCallWebAudio.js";
import { useCallMediaLibrary } from "./useCallMediaLibrary.js";
import { useCallPageDirectory } from "./useCallPageDirectory.js";
import { useCallPagePolling } from "./useCallPagePolling.js";
import { useCallPageSession } from "./useCallPageSession.js";
import { useCallPageStatus } from "./useCallPageStatus.js";
import {
    capturePeakLevel,
    extractInt16Samples,
    computeSignalLevel,
    normalizeAudioLevel,
    formatBitrate,
} from "../../js/call/callAudioLevel.js";
import {
    isEditableEventTarget,
    resizeAudioVisualizerCanvas,
    resolveMissingMicErrorKey,
} from "../../js/call/callPageUi.js";
import {
    formatDestinationHash,
    formatBytes,
    formatNumber,
    formatDateTime,
    formatTimeAgo,
    formatDuration,
} from "./callFormat.js";
import CallPhonebookTab from "./tabs/CallPhonebookTab.vue";
import CallContactsTab from "./tabs/CallContactsTab.vue";
import CallVoicemailTab from "./tabs/CallVoicemailTab.vue";
import CallTabBar from "./tabs/CallTabBar.vue";
import CallMinimizedBar from "./CallMinimizedBar.vue";
import CallActiveCard from "./CallActiveCard.vue";
import CallHistoryPanel from "./CallHistoryPanel.vue";
import CallDurationReadout from "./CallDurationReadout.vue";
import CallSuggestionsDropdown from "./CallSuggestionsDropdown.vue";
import CallWebAudioDevices from "./CallWebAudioDevices.vue";
import CallPhoneTab from "./CallPhoneTab.vue";
import CallLxstDisabledState from "./CallLxstDisabledState.vue";
import CallRingtoneTab from "./CallRingtoneTab.vue";
import CallRecordingsTab from "./CallRecordingsTab.vue";
import CallPageFrame from "./CallPageFrame.vue";
import { ref, computed, watch, onMounted, onBeforeUnmount, getCurrentInstance } from "vue";

import { useTranslateUi } from "../../js/localeLoader.js";
import { useRouter, useRoute } from "vue-router";

defineOptions({ name: "CallPage" });

const t = useTranslateUi();
const instance = getCurrentInstance();
let injectedRoute;
let injectedRouter;
try {
    injectedRoute = useRoute();
} catch (e) {
    void e;
}
try {
    injectedRouter = useRouter();
} catch (e) {
    void e;
}
function resolveRoute() {
    return instance?.proxy?.$route ?? injectedRoute ?? { query: {}, meta: {}, name: undefined };
}
function resolveRouter() {
    return instance?.proxy?.$router ?? injectedRouter;
}

const forceUpdateTick = ref(0);
const {
    audioInputDevices,
    audioOutputDevices,
    selectedAudioInputId,
    selectedAudioOutputId,
    getMediaDevicesApi,
    hasEnumerateDevicesApi,
    logWebAudioFailure,
    pickWebAudioMicConstraints,
    getUserMediaWithMicFallback,
    refreshAudioDevices,
} = useCallAudioDevices();

const callPageCtx = {
    historyInterval: null,
    statusInterval: null,
    callDataGeneration: 0,
    callDialGeneration: 0,
    statusRequest: 0,
    appliedStatus: 0,
};
let _liveTransportReadyWatch = null;

const playingRingtoneId = ref(null);

const config = ref(null);
const activeCall = ref(null);
const webAudioBridgeRequired = ref(false);
const audioProfiles = ref([]);
const selectedAudioProfileId = ref(null);
const callModes = ref([]);
const selectedCallModeId = ref(1);
const localPttActive = ref(false);
const pttKeyHeld = ref(false);
const destinationHash = ref("");
const callHistory = ref([]);
const callHistorySearch = ref("");
const callHistoryLimit = ref(10);
const callHistoryOffset = ref(0);
const hasMoreCallHistory = ref(false);
const isCallEnded = ref(false);
const wasDeclined = ref(false);
const wasVoicemail = ref(false);
const lastCall = ref(null);
const endedTimeout = ref(null);
const activeTab = ref("phone");
const voicemails = ref([]);
const unreadVoicemailsCount = ref(0);
const voicemailStatus = ref({
    has_espeak: false,
    is_recording: false,
    is_greeting_recording: false,
    has_greeting: false,
});
const isGeneratingGreeting = ref(false);
const isUploadingGreeting = ref(false);
const isUploadingRingtone = ref(false);
const playingVoicemailId = ref(null);
const audioPlayer = ref(null);
const isPlayingGreeting = ref(false);
const isPlayingRingtone = ref(false);
const ringtoneStatus = ref({
    has_custom_ringtone: false,
    enabled: false,
});
const ringtones = ref([]);
const editingRingtoneId = ref(null);
const editingRingtoneName = ref("");
const elapsedTimeInterval = ref(null);
const voicemailSearch = ref("");
const discoverySearch = ref("");
const discoveryAnnounces = ref([]);
const totalDiscoveryCount = ref(0);
const discoveryLimit = ref(10);
const discoveryOffset = ref(0);
const hasMoreDiscovery = ref(true);
const contactsSearch = ref("");
const contacts = ref([]);
const isContactModalOpen = ref(false);
const editingContact = ref(null);
const contactForm = ref({
    name: "",
    remote_identity_hash: "",
    lxmf_address: "",
    lxst_address: "",
});
const searchDebounceTimers = ref({});
const selectedSuggestionIndex = ref(-1);
const isCallInputFocused = ref(false);
const recordings = ref([]);
const isMicMuting = ref(false);
const isSpeakerMuting = ref(false);
const recordingSearch = ref("");
const playingRecordingId = ref(null);
const playingSide = ref(null);
const isRingtoneEditorOpen = ref(false);
const editingRingtoneForAudio = ref(null);
const localMicMuted = ref(false);
const localSpeakerMuted = ref(false);
const initiationStatus = ref(null);
const initiationTargetHash = ref(null);
const initiationTargetName = ref(null);
const audioWs = ref(null);
const audioCtx = ref(null);
const audioStream = ref(null);
const audioSourceNode = ref(null);
const audioNoiseHighpass = ref(null);
const audioNoiseCompressor = ref(null);
const audioProcessor = ref(null);
const audioWorkletNode = ref(null);
const audioSilentGain = ref(null);
const audioFrameMs = ref(60);
const webAudioStartBlocked = ref(false);
const webAudioMicReady = ref(false);
const webAudioStartInFlight = ref(false);
const remoteAudioEl = ref(null);
const remoteAudioDest = ref(null);
const useAndroidNativeTelephone = ref(false);
const androidNativeTelephoneListener = ref(null);
const localAudioLevel = ref(0);
const remoteAudioLevel = ref(0);
const localAudioTarget = ref(0);
const remoteAudioTarget = ref(0);
const visualizerRafId = ref(null);
const visualizerPhase = ref(0);
const visualizerEnabled = ref(true);
const prevCallTxBytes = ref(0);
const prevCallRxBytes = ref(0);
const callMinimized = ref(false);

const webAudioBridgeEnabled = computed(() => {
    return Boolean(webAudioBridgeRequired.value || config.value?.telephone_web_audio_enabled);
});

Object.assign(callPageCtx, {
    t,
    config,
    activeCall,
    audioProfiles,
    selectedAudioProfileId,
    callModes,
    selectedCallModeId,
    localPttActive,
    pttKeyHeld,
    destinationHash,
    callHistory,
    callHistorySearch,
    callHistoryLimit,
    callHistoryOffset,
    hasMoreCallHistory,
    isCallEnded,
    wasDeclined,
    wasVoicemail,
    lastCall,
    endedTimeout,
    activeTab,
    unreadVoicemailsCount,
    searchDebounceTimers,
    discoverySearch,
    discoveryAnnounces,
    totalDiscoveryCount,
    discoveryLimit,
    discoveryOffset,
    hasMoreDiscovery,
    contacts,
    isContactModalOpen,
    editingContact,
    contactForm,
    selectedSuggestionIndex,
    isCallInputFocused,
    isMicMuting,
    isSpeakerMuting,
    localMicMuted,
    localSpeakerMuted,
    initiationStatus,
    initiationTargetHash,
    initiationTargetName,
    resolveRoute,
    resolveRouter,
    isEditableEventTarget,
    markMissedCallsViewed,
});

const {
    addContactFromHistory,
    openMessageFromHistory,
    getHistory,
    loadMoreCallHistory,
    debounceSearch,
    onCallHistorySearchInput,
    getDiscovery,
    loadMoreDiscovery,
    onDiscoverySearchInput,
    clearHistory,
    blockIdentity,
    handleCallInputUp,
    handleCallInputDown,
    handleCallInputEnter,
    selectSuggestion,
    onCallInputBlur,
    newCallSuggestions,
} = useCallPageDirectory(callPageCtx);
Object.assign(callPageCtx, {
    addContactFromHistory,
    openMessageFromHistory,
    getHistory,
    loadMoreCallHistory,
    debounceSearch,
    onCallHistorySearchInput,
    getDiscovery,
    loadMoreDiscovery,
    onDiscoverySearchInput,
    clearHistory,
    blockIdentity,
});

const {
    getConfig,
    onIdentitySwitched,
    updateConfig,
    getAudioProfiles,
    getCallModes,
    getStatus,
    toggleDoNotDisturb,
    toggleAllowCallsFromContactsOnly,
    toggleTelephoneAnnounceEnabled,
    toggleCallRecording,
    abandonPendingStatus,
} = useCallPageStatus(callPageCtx);
Object.assign(callPageCtx, {
    getConfig,
    onIdentitySwitched,
    updateConfig,
    getAudioProfiles,
    getCallModes,
    getStatus,
});

const {
    callAudioVisualizer,
    disableAudioVisualizer,
    updateVisualizerFromCallStats,
    startAudioVisualizer,
    stopAudioVisualizer,
    isMeshChatXAndroid,
    getAudioContextConstructor,
    disableWebAudioBridgeWithError,
    ensureWebAudio,
    onToggleWebAudio,
    restartWebAudio,
    _isWebAudioStartStale,
    startWebAudio,
    onRefreshAudioDevices,
    requestAudioPermission,
    playRemotePcm,
    _bindAndroidNativeTelephone,
    _unbindAndroidNativeTelephone,
    stopWebAudio,
} = useCallWebAudio({
    t,
    config,
    activeCall,
    webAudioBridgeRequired,
    webAudioBridgeEnabled,
    selectedAudioInputId,
    selectedAudioOutputId,
    audioWs,
    audioCtx,
    audioStream,
    audioSourceNode,
    audioNoiseHighpass,
    audioNoiseCompressor,
    audioProcessor,
    audioWorkletNode,
    audioSilentGain,
    audioFrameMs,
    webAudioStartBlocked,
    webAudioMicReady,
    webAudioStartInFlight,
    remoteAudioEl,
    remoteAudioDest,
    useAndroidNativeTelephone,
    androidNativeTelephoneListener,
    localAudioLevel,
    remoteAudioLevel,
    localAudioTarget,
    remoteAudioTarget,
    visualizerRafId,
    visualizerPhase,
    visualizerEnabled,
    prevCallTxBytes,
    prevCallRxBytes,
    updateConfig,
    logWebAudioFailure,
    getMediaDevicesApi,
    getUserMediaWithMicFallback,
    refreshAudioDevices,
});

const {
    call,
    answerCall,
    hangupCall,
    sendToVoicemail,
    switchAudioProfile,
    switchCallMode,
    onPttKeyDown,
    onPttKeyUp,
    onPttWindowBlur,
    setPttActive,
    toggleMicrophone,
    toggleSpeaker,
} = useCallPageSession(callPageCtx);
Object.assign(callPageCtx, {
    call,
    setPttActive,
});

const {
    getVoicemailStatus,
    getRingtoneStatus,
    getRingtones,
    deleteRingtone,
    setPrimaryRingtone,
    startEditingRingtone,
    saveRingtoneName,
    uploadRingtone,
    playRingtonePreview,
    openRingtoneEditor,
    onPhonebookCall,
    onRingtoneSaved,
    getVoicemails,
    onVoicemailSearchInput,
    onVoicemailPatchConfig,
    onVoicemailUpdateConfig,
    onVoicemailSaveAndGenerate,
    getContactByHash,
    getContacts,
    onContactsSearchInput,
    hydrateContactVisuals,
    openAddContactModal,
    openEditContactModal,
    saveContact,
    deleteContact,
    onContactImageChange,
    copyHash,
    generateGreeting,
    uploadGreeting,
    deleteGreeting,
    startRecordingGreetingMic,
    stopRecordingGreetingMic,
    playVoicemail,
    markVoicemailAsRead,
    playLatestVoicemail,
    deleteVoicemail,
    getRecordings,
    onRecordingSearchInput,
    playRecording,
    deleteRecording,
    playGreeting,
} = useCallMediaLibrary({
    t,
    config,
    call,
    debounceSearch,
    updateConfig,
    voicemailSearch,
    voicemailStatus,
    voicemails,
    unreadVoicemailsCount,
    isGeneratingGreeting,
    isUploadingGreeting,
    isUploadingRingtone,
    playingVoicemailId,
    audioPlayer,
    isPlayingGreeting,
    isPlayingRingtone,
    playingRingtoneId,
    ringtoneStatus,
    ringtones,
    editingRingtoneId,
    editingRingtoneName,
    editingRingtoneForAudio,
    isRingtoneEditorOpen,
    recordingSearch,
    recordings,
    playingRecordingId,
    playingSide,
    contactsSearch,
    contacts,
    isContactModalOpen,
    editingContact,
    contactForm,
    activeTab,
    destinationHash,
    callHistory,
    activeCall,
    lastCall,
    getCallDataGeneration: () => callPageCtx.callDataGeneration,
});

const showWebAudioDeviceSelector = computed(() => {
    // Android routes call audio through the native mic/speaker, not a
    // browser device picker, so the Web Audio device selector only
    // applies to browser and desktop hosts.
    return webAudioBridgeEnabled.value && !isMeshChatXAndroid();
});
const isMicMuted = computed(() => {
    return localMicMuted.value;
});
const isSpeakerMuted = computed(() => {
    return localSpeakerMuted.value;
});
const isHalfDuplexCall = computed(() => {
    return Boolean(activeCall.value && activeCall.value.status === 6 && activeCall.value.is_half_duplex);
});
const callNeedsFastPolling = computed(() => {
    // initiationStatus covers outgoing setup before active_call exists.
    return Boolean(activeCall.value || initiationStatus.value);
});

Object.assign(callPageCtx, {
    getVoicemailStatus,
    getRingtoneStatus,
    getVoicemails,
    getRecordings,
    getContacts,
    hydrateContactVisuals,
    ensureWebAudio,
    stopWebAudio,
    requestAudioPermission,
    callNeedsFastPolling,
    isHalfDuplexCall,
    webAudioBridgeEnabled,
});

const { startHistoryPollInterval, startStatusPollInterval, onWebsocketReconnected, stopPollIntervals } =
    useCallPagePolling(callPageCtx);

const elapsedTime = computed(() => {
    void forceUpdateTick.value;

    if (!activeCall.value?.call_start_time) {
        return null;
    }
    const elapsed = Math.floor(Date.now() / 1000 - activeCall.value.call_start_time);
    return Utils.formatMinutesSeconds(elapsed);
});
const callDuration = computed(() => {
    void forceUpdateTick.value;

    if (!isCallEnded.value || !lastCall.value?.call_start_time) {
        return null;
    }
    const duration = Math.floor(Date.now() / 1000 - lastCall.value.call_start_time);
    return Utils.formatMinutesSeconds(duration);
});

watch(destinationHash, () => {
    selectedSuggestionIndex.value = -1;
});
watch(activeTab, (newTab) => {
    useConfigStore().activeCallTab = newTab;
    if (newTab === "recordings") {
        getRecordings();
    }
});
watch(activeCall, () => {
    stopAudioVisualizer();
});
watch(callNeedsFastPolling, () => {
    startStatusPollInterval();
    startHistoryPollInterval();
});

onMounted(() => {
    getConfig();
    getAudioProfiles();
    getCallModes();
    getStatus();
    getHistory();
    getVoicemails();
    getRecordings();
    getContacts();
    getDiscovery();
    getVoicemailStatus();
    getRingtones();
    getRingtoneStatus();
    GlobalEmitter.on(EMITTER_EVENTS.TELEPHONE_HISTORY_UPDATED, getHistory);
    GlobalEmitter.on(EMITTER_EVENTS.TELEPHONE_HISTORY_UPDATED, getVoicemails);
    GlobalEmitter.on(EMITTER_EVENTS.TELEPHONE_HISTORY_UPDATED, getStatus);
    GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);

    startStatusPollInterval();
    _liveTransportReadyWatch = watch(
        () => useNetworkStore().liveTransportReady,
        () => {
            startStatusPollInterval();
        }
    );

    startHistoryPollInterval();

    // update elapsed time every second
    elapsedTimeInterval.value = setInterval(() => {
        forceUpdateTick.value++;
    }, 1000);

    window.addEventListener("keydown", onPttKeyDown);
    window.addEventListener("keyup", onPttKeyUp);
    window.addEventListener("blur", onPttWindowBlur);

    // autofill destination hash and tab from query string
    const routeDestinationHash = resolveRoute().query.destination_hash;
    if (routeDestinationHash) {
        destinationHash.value = routeDestinationHash;
    }
    const tab = resolveRoute().query.tab;
    if (tab) {
        activeTab.value = tab;
    }
});

onBeforeUnmount(() => {
    abandonPendingStatus();
    GlobalEmitter.off(EMITTER_EVENTS.TELEPHONE_HISTORY_UPDATED, getHistory);
    GlobalEmitter.off(EMITTER_EVENTS.TELEPHONE_HISTORY_UPDATED, getVoicemails);
    GlobalEmitter.off(EMITTER_EVENTS.TELEPHONE_HISTORY_UPDATED, getStatus);
    GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    if (typeof _liveTransportReadyWatch === "function") {
        _liveTransportReadyWatch();
        _liveTransportReadyWatch = null;
    }

    stopPollIntervals();
    if (elapsedTimeInterval.value) clearInterval(elapsedTimeInterval.value);
    if (endedTimeout.value) clearTimeout(endedTimeout.value);
    for (const timer of Object.values(searchDebounceTimers.value)) {
        clearTimeout(timer);
    }
    searchDebounceTimers.value = {};
    window.removeEventListener("keydown", onPttKeyDown);
    window.removeEventListener("keyup", onPttKeyUp);
    window.removeEventListener("blur", onPttWindowBlur);
    if (localPttActive.value) {
        setPttActive(false);
    }
    stopAudioVisualizer();
    if (audioPlayer.value) {
        audioPlayer.value.pause();
        audioPlayer.value = null;
    }
    stopWebAudio();
});

defineExpose({
    config,
    activeCall,
    webAudioBridgeRequired,
    audioProfiles,
    selectedAudioProfileId,
    callModes,
    selectedCallModeId,
    localPttActive,
    pttKeyHeld,
    destinationHash,
    callHistory,
    callHistorySearch,
    callHistoryLimit,
    callHistoryOffset,
    hasMoreCallHistory,
    isCallEnded,
    wasDeclined,
    wasVoicemail,
    lastCall,
    endedTimeout,
    activeTab,
    voicemails,
    unreadVoicemailsCount,
    voicemailStatus,
    isGeneratingGreeting,
    isUploadingGreeting,
    isUploadingRingtone,
    playingVoicemailId,
    audioPlayer,
    isPlayingGreeting,
    isPlayingRingtone,
    ringtoneStatus,
    ringtones,
    editingRingtoneId,
    editingRingtoneName,
    elapsedTimeInterval,
    voicemailSearch,
    discoverySearch,
    discoveryAnnounces,
    totalDiscoveryCount,
    discoveryLimit,
    discoveryOffset,
    hasMoreDiscovery,
    contactsSearch,
    contacts,
    isContactModalOpen,
    editingContact,
    contactForm,
    searchDebounceTimers,
    selectedSuggestionIndex,
    isCallInputFocused,
    recordings,
    isMicMuting,
    isSpeakerMuting,
    recordingSearch,
    playingRecordingId,
    playingSide,
    isRingtoneEditorOpen,
    editingRingtoneForAudio,
    localMicMuted,
    localSpeakerMuted,
    initiationStatus,
    initiationTargetHash,
    initiationTargetName,
    audioWs,
    audioCtx,
    audioStream,
    audioSourceNode,
    audioNoiseHighpass,
    audioNoiseCompressor,
    audioProcessor,
    audioWorkletNode,
    audioSilentGain,
    audioFrameMs,
    webAudioStartBlocked,
    webAudioMicReady,
    webAudioStartInFlight,
    remoteAudioEl,
    remoteAudioDest,
    useAndroidNativeTelephone,
    androidNativeTelephoneListener,
    localAudioLevel,
    remoteAudioLevel,
    localAudioTarget,
    remoteAudioTarget,
    visualizerRafId,
    visualizerPhase,
    visualizerEnabled,
    prevCallTxBytes,
    prevCallRxBytes,
    callMinimized,
    webAudioBridgeEnabled,
    showWebAudioDeviceSelector,
    isMicMuted,
    isSpeakerMuted,
    isHalfDuplexCall,
    callNeedsFastPolling,
    elapsedTime,
    callDuration,
    newCallSuggestions,
    startStatusPollInterval,
    onWebsocketReconnected,
    formatDestinationHash,
    formatBytes,
    formatNumber,
    formatBitrate,
    formatDateTime,
    formatTimeAgo,
    formatDuration,
    capturePeakLevel,
    extractInt16Samples,
    computeSignalLevel,
    normalizeAudioLevel,
    disableAudioVisualizer,
    updateVisualizerFromCallStats,
    resizeAudioVisualizerCanvas,
    startAudioVisualizer,
    stopAudioVisualizer,
    isMeshChatXAndroid,
    getAudioContextConstructor,
    disableWebAudioBridgeWithError,
    ensureWebAudio,
    onToggleWebAudio,
    restartWebAudio,
    _isWebAudioStartStale,
    startWebAudio,
    onRefreshAudioDevices,
    requestAudioPermission,
    resolveMissingMicErrorKey,
    playRemotePcm,
    _bindAndroidNativeTelephone,
    _unbindAndroidNativeTelephone,
    stopWebAudio,
    getConfig,
    onIdentitySwitched,
    updateConfig,
    getAudioProfiles,
    getCallModes,
    getStatus,
    addContactFromHistory,
    openMessageFromHistory,
    getHistory,
    loadMoreCallHistory,
    debounceSearch,
    onCallHistorySearchInput,
    getDiscovery,
    loadMoreDiscovery,
    onDiscoverySearchInput,
    toggleDoNotDisturb,
    toggleAllowCallsFromContactsOnly,
    toggleTelephoneAnnounceEnabled,
    toggleCallRecording,
    clearHistory,
    markMissedCallsViewed,
    blockIdentity,
    getVoicemailStatus,
    getRingtoneStatus,
    getRingtones,
    deleteRingtone,
    setPrimaryRingtone,
    startEditingRingtone,
    saveRingtoneName,
    uploadRingtone,
    playRingtonePreview,
    openRingtoneEditor,
    onPhonebookCall,
    onRingtoneSaved,
    getVoicemails,
    onVoicemailSearchInput,
    onVoicemailPatchConfig,
    onVoicemailUpdateConfig,
    onVoicemailSaveAndGenerate,
    getContactByHash,
    getContacts,
    onContactsSearchInput,
    hydrateContactVisuals,
    openAddContactModal,
    openEditContactModal,
    saveContact,
    deleteContact,
    onContactImageChange,
    copyHash,
    generateGreeting,
    uploadGreeting,
    deleteGreeting,
    startRecordingGreetingMic,
    stopRecordingGreetingMic,
    playVoicemail,
    markVoicemailAsRead,
    playLatestVoicemail,
    deleteVoicemail,
    getRecordings,
    onRecordingSearchInput,
    playRecording,
    deleteRecording,
    playGreeting,
    call,
    handleCallInputUp,
    handleCallInputDown,
    handleCallInputEnter,
    selectSuggestion,
    onCallInputBlur,
    answerCall,
    hangupCall,
    sendToVoicemail,
    switchAudioProfile,
    switchCallMode,
    isEditableEventTarget,
    onPttKeyDown,
    onPttKeyUp,
    onPttWindowBlur,
    setPttActive,
    toggleMicrophone,
    toggleSpeaker,
    getMediaDevicesApi,
    hasEnumerateDevicesApi,
    logWebAudioFailure,
    pickWebAudioMicConstraints,
    getUserMediaWithMicFallback,
    refreshAudioDevices,
});
</script>
