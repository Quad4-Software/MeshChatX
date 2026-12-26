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
import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import * as announcesApi from "../../js/api/announces.js";
import Utils from "../../js/Utils";
import SearchInput from "../SearchInput.vue";
import Toggle from "../forms/Toggle.vue";
import ToastUtils from "../../js/ToastUtils";
import DialogUtils from "../../js/DialogUtils";
import { useCallAudioDevices } from "../../js/call/useCallAudioDevices.js";
import { useCallWebAudio } from "./useCallWebAudio.js";
import { useCallMediaLibrary } from "./useCallMediaLibrary.js";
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
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick, getCurrentInstance } from "vue";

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

let statusInterval = null;
let historyInterval = null;
let _liveTransportReadyWatch = null;
let callDataGeneration = 0;
let callDialGeneration = 0;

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

function startHistoryPollInterval() {
    if (historyInterval) {
        clearInterval(historyInterval);
        historyInterval = null;
    }
    const historyMs = callNeedsFastPolling.value ? 10000 : 30000;
    historyInterval = setInterval(() => {
        if (typeof document !== "undefined" && document.visibilityState === "hidden") {
            return;
        }
        getHistory();
        getVoicemails();
        getRecordings();
        getContacts();
        getDiscovery();
    }, historyMs);
}

function startStatusPollInterval() {
    if (statusInterval) {
        clearInterval(statusInterval);
        statusInterval = null;
    }
    const statusMs = callNeedsFastPolling.value ? 1000 : useNetworkStore().liveTransportReady ? 15000 : 5000;
    statusInterval = setInterval(() => {
        if (typeof document !== "undefined" && document.visibilityState === "hidden") {
            return;
        }
        getStatus();
        getVoicemailStatus();
        getRingtoneStatus();
    }, statusMs);
}
function onWebsocketReconnected() {
    getStatus();
    getHistory();
    getVoicemails();
    getVoicemailStatus();
}
async function getConfig() {
    try {
        const response = await window.api.get(apiPath("/config"));
        config.value = response.data.config;
    } catch (e) {
        console.log(e);
    }
}
function onIdentitySwitched() {
    // Config, contacts, and call history are per-identity. The
    // mount-time copies belong to the previous identity.
    callDataGeneration += 1;
    activeCall.value = null;
    initiationStatus.value = null;
    getStatus();
    getConfig();
    getContacts();
    getHistory();
    getVoicemails();
}
async function updateConfig(updates) {
    try {
        const response = await window.api.patch(apiPath("/config"), updates);
        if (response.data?.config) {
            config.value = response.data.config;
        }
        ToastUtils.success(t("call.settings_saved"));
    } catch {
        ToastUtils.error(t("call.failed_to_save_settings"));
    }
}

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

async function getAudioProfiles() {
    try {
        const response = await window.api.get(apiPath("/telephone/audio-profiles"));
        const profiles = Array.isArray(response.data.audio_profiles) ? response.data.audio_profiles : [];
        audioProfiles.value = profiles.filter((p) => p && p.available !== false);
        selectedAudioProfileId.value = response.data.default_audio_profile_id;
        if (response.data.codec2_available === false) {
            const hadCodec2 = profiles.some((p) => p && p.unavailable_reason === "codec2");
            if (hadCodec2) {
                ToastUtils.warning(t("call.codec2_unavailable"));
            }
        }
    } catch (e) {
        console.log(e);
    }
}
async function getCallModes() {
    try {
        const response = await window.api.get(apiPath("/telephone/call-modes"));
        const modes = Array.isArray(response.data.call_modes) ? response.data.call_modes : [];
        callModes.value = modes;
        if (response.data.default_call_mode_id != null) {
            selectedCallModeId.value = response.data.default_call_mode_id;
        }
    } catch (e) {
        console.log(e);
    }
}
let statusRequest = 0;
let appliedStatus = 0;

async function getStatus() {
    const request = ++statusRequest;
    try {
        const response = await window.api.get(apiPath("/telephone/status"));
        if (request <= appliedStatus) return;
        appliedStatus = request;
        const oldCall = activeCall.value;
        const newCall = response.data.active_call;

        // Sync local mute / PTT / mode state from backend
        if (newCall) {
            if (!oldCall || newCall.hash !== oldCall.hash) {
                localMicMuted.value = Boolean(newCall.is_mic_muted);
                localSpeakerMuted.value = Boolean(newCall.is_speaker_muted);
                localPttActive.value = Boolean(newCall.is_ptt_active);
            } else if (!isMicMuting.value) {
                localMicMuted.value = Boolean(
                    newCall.is_mic_muted ?? response.data.is_mic_muted ?? localMicMuted.value
                );
                localSpeakerMuted.value = Boolean(
                    newCall.is_speaker_muted ?? response.data.is_speaker_muted ?? localSpeakerMuted.value
                );
                if (!pttKeyHeld.value) {
                    localPttActive.value = Boolean(newCall.is_ptt_active);
                }
            }
            if (newCall.call_mode_id != null) {
                selectedCallModeId.value = newCall.call_mode_id;
            }
        } else {
            localPttActive.value = false;
            pttKeyHeld.value = false;
        }

        activeCall.value = newCall;
        initiationStatus.value = response.data.initiation_status;
        initiationTargetHash.value = response.data.initiation_target_hash;
        initiationTargetName.value = response.data.initiation_target_name;

        if (activeCall.value?.is_voicemail) {
            wasVoicemail.value = true;
        }

        if (response.data.voicemail) {
            unreadVoicemailsCount.value = response.data.voicemail.unread_count;
        }

        hydrateContactVisuals();

        // If call just ended, refresh history and show ended state
        if (oldCall != null && activeCall.value == null) {
            getHistory();
            getVoicemails();
            lastCall.value = oldCall;
            isCallEnded.value = true;

            if (endedTimeout.value) clearTimeout(endedTimeout.value);
            endedTimeout.value = setTimeout(() => {
                endedTimeout.value = null;
                isCallEnded.value = false;
                lastCall.value = null;

                // Close window if we are in a popout
                if (resolveRoute().meta.isPopout) {
                    window.close();
                }
            }, 5000);
        } else if (activeCall.value != null) {
            // if a new call starts, clear ended state
            isCallEnded.value = false;
            wasDeclined.value = false;
            wasVoicemail.value = false;
            lastCall.value = null;
            if (endedTimeout.value) clearTimeout(endedTimeout.value);
            endedTimeout.value = null;
        } else if (!endedTimeout.value) {
            // If no call and no ended state timeout active, ensure everything is reset
            isCallEnded.value = false;
            wasDeclined.value = false;
            wasVoicemail.value = false;
            lastCall.value = null;
        }
        if (response.data.web_audio) {
            await ensureWebAudio(response.data.web_audio);
        } else if (oldCall && !newCall) {
            stopWebAudio();
        }
    } catch (e) {
        console.log(e);
    }
}
async function addContactFromHistory(entry) {
    editingContact.value = null;
    contactForm.value = {
        name: entry.remote_identity_name || "",
        remote_identity_hash: entry.remote_identity_hash || "",
        lxmf_address: entry.remote_destination_hash || "",
        lxst_address: entry.remote_telephony_hash || "",
        preferred_ringtone_id: null,
    };
    isContactModalOpen.value = true;
}
function openMessageFromHistory(entry) {
    const hash = entry.remote_destination_hash || entry.remote_identity_hash;
    if (!hash) return;
    resolveRouter().push({ name: "messages", params: { destinationHash: hash } });
}
async function getHistory(loadMore = false) {
    const generation = callDataGeneration;
    try {
        if (!loadMore) {
            callHistoryOffset.value = 0;
        }

        const response = await window.api.get(
            apiPath(
                `/telephone/history?limit=${callHistoryLimit.value}&offset=${callHistoryOffset.value}${
                    callHistorySearch.value ? `&search=${encodeURIComponent(callHistorySearch.value)}` : ""
                }`
            )
        );

        if (generation !== callDataGeneration) {
            return;
        }

        const newItems = response.data.call_history || [];
        if (loadMore) {
            callHistory.value = [...callHistory.value, ...newItems];
        } else {
            callHistory.value = newItems;
        }

        hasMoreCallHistory.value = newItems.length === callHistoryLimit.value;
        hydrateContactVisuals();
    } catch (e) {
        console.log(e);
    }
}
async function loadMoreCallHistory() {
    callHistoryOffset.value += callHistoryLimit.value;
    await getHistory(true);
}
// Each search box gets its own timer so typing in one input cannot
// cancel another input's pending search.
function debounceSearch(key, fn, delayMs) {
    clearTimeout(searchDebounceTimers.value[key]);
    searchDebounceTimers.value[key] = setTimeout(() => {
        delete searchDebounceTimers.value[key];
        fn();
    }, delayMs);
}
function onCallHistorySearchInput() {
    debounceSearch("callHistory", () => getHistory(), 500);
}
async function getDiscovery(loadMore = false) {
    try {
        if (!loadMore) {
            discoveryOffset.value = 0;
            hasMoreDiscovery.value = true;
        }

        const response = await announcesApi.listAnnounces({
            params: {
                aspect: "lxst.telephony",
                limit: discoveryLimit.value,
                offset: discoveryOffset.value,
                search: discoverySearch.value,
            },
        });

        const newItems = response.data.announces || [];
        totalDiscoveryCount.value = response.data.total_count || 0;
        if (loadMore) {
            discoveryAnnounces.value = [...discoveryAnnounces.value, ...newItems];
        } else {
            discoveryAnnounces.value = newItems;
        }

        hasMoreDiscovery.value = newItems.length === discoveryLimit.value;
    } catch (e) {
        console.log(e);
    }
}
async function loadMoreDiscovery() {
    discoveryOffset.value += discoveryLimit.value;
    await getDiscovery(true);
}
function onDiscoverySearchInput() {
    debounceSearch("discovery", () => getDiscovery(), 500);
}
async function toggleDoNotDisturb(value) {
    try {
        await window.api.patch(apiPath("/config"), {
            do_not_disturb_enabled: value,
        });
        if (config.value) {
            config.value.do_not_disturb_enabled = value;
        }
        ToastUtils.success(value ? "Do Not Disturb enabled" : "Do Not Disturb disabled");
    } catch {
        ToastUtils.error(t("call.failed_to_update_dnd"));
    }
}
async function toggleAllowCallsFromContactsOnly(value) {
    try {
        await window.api.patch(apiPath("/config"), {
            telephone_allow_calls_from_contacts_only: value,
        });
        if (config.value) {
            config.value.telephone_allow_calls_from_contacts_only = value;
        }
        ToastUtils.success(value ? "Calls limited to contacts" : "Calls allowed from everyone");
    } catch {
        ToastUtils.error(t("call.failed_to_update_call_settings"));
    }
}
async function toggleTelephoneAnnounceEnabled(value) {
    try {
        await window.api.patch(apiPath("/config"), {
            telephone_announce_enabled: value,
        });
        if (config.value) {
            config.value.telephone_announce_enabled = value;
        }
        ToastUtils.success(value ? "Telephone announces enabled" : "Telephone announces disabled");
    } catch {
        ToastUtils.error(t("call.failed_to_update_call_settings"));
    }
}
async function toggleCallRecording(value) {
    try {
        await window.api.patch(apiPath("/config"), {
            call_recording_enabled: value,
        });
        if (config.value) {
            config.value.call_recording_enabled = value;
        }
        ToastUtils.success(value ? t("call.recording_enabled") : t("call.recording_disabled"));
    } catch {
        ToastUtils.error(t("call.failed_to_update_recording_status"));
    }
}
async function clearHistory() {
    if (!(await DialogUtils.confirm(t("common.delete_confirm")))) return;
    try {
        await window.api.delete(apiPath("/telephone/history"));
        callHistory.value = [];
        await markMissedCallsViewed();
        ToastUtils.success(t("call.call_history_cleared"));
    } catch (e) {
        console.error(e);
        ToastUtils.error(t("call.failed_to_clear_call_history"));
    }
}
async function blockIdentity(hash) {
    if (!(await DialogUtils.confirm(t("call.banish_identity_confirm")))) return;
    try {
        await window.api.post(apiPath("/blocked-destinations"), {
            destination_hash: hash,
        });
        ToastUtils.success(t("call.identity_banished"));
        getHistory();
    } catch {
        ToastUtils.error(t("call.failed_to_banish_identity"));
    }
}
async function call(identityHash) {
    if (!identityHash) {
        ToastUtils.error(t("call.enter_identity_hash_to_call_error"));
        return;
    }

    let hashToCall = identityHash.trim();
    // Accept lxmf:// URIs or pasted text, and RNS truncated hashes are 32 hex chars
    const hexMatch = hashToCall.match(/[0-9a-fA-F]{32,64}/);
    if (hexMatch) {
        hashToCall = hexMatch[0].slice(0, 32);
    }
    hashToCall = hashToCall.toLowerCase();

    // Try to resolve name from contacts
    const contact = contacts.value.find((c) => c.name.toLowerCase() === hashToCall.toLowerCase());
    if (contact) {
        hashToCall =
            contact.remote_identity_hash ||
            contact.remote_telephony_hash ||
            contact.lxst_address ||
            contact.lxmf_address;
    }

    // Provide immediate feedback
    destinationHash.value = hashToCall;
    const targetContact = contacts.value.find(
        (c) =>
            c.remote_identity_hash === hashToCall ||
            c.lxmf_address === hashToCall ||
            c.lxst_address === hashToCall ||
            c.remote_telephony_hash === hashToCall
    );
    initiationTargetHash.value = hashToCall;
    initiationTargetName.value = targetContact ? targetContact.name : null;
    activeTab.value = "phone";
    initiationStatus.value = "Initiating...";
    isCallEnded.value = false;
    wasDeclined.value = false;

    const dialGeneration = ++callDialGeneration;
    try {
        if (webAudioBridgeEnabled.value) {
            await requestAudioPermission();
            if (dialGeneration !== callDialGeneration) {
                initiationStatus.value = null;
                return;
            }
        }
        if (dialGeneration !== callDialGeneration) {
            initiationStatus.value = null;
            return;
        }
        await window.api.post(apiPath(`/telephone/call/${hashToCall}`));
        if (dialGeneration !== callDialGeneration) {
            return;
        }
    } catch (e) {
        if (dialGeneration !== callDialGeneration) {
            return;
        }
        initiationStatus.value = null;
        ToastUtils.error(e.response?.data?.message || t("call.failed_to_initiate_call"));
    }
}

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
    getCallDataGeneration: () => callDataGeneration,
});

function handleCallInputUp() {
    if (newCallSuggestions.value.length > 0) {
        if (selectedSuggestionIndex.value > 0) {
            selectedSuggestionIndex.value--;
        } else {
            selectedSuggestionIndex.value = newCallSuggestions.value.length - 1;
        }
    }
}
function handleCallInputDown() {
    if (newCallSuggestions.value.length > 0) {
        if (selectedSuggestionIndex.value < newCallSuggestions.value.length - 1) {
            selectedSuggestionIndex.value++;
        } else {
            selectedSuggestionIndex.value = 0;
        }
    }
}
function handleCallInputEnter() {
    if (selectedSuggestionIndex.value >= 0 && selectedSuggestionIndex.value < newCallSuggestions.value.length) {
        const suggestion = newCallSuggestions.value[selectedSuggestionIndex.value];
        selectSuggestion(suggestion);
    } else {
        call(destinationHash.value);
    }
}
function selectSuggestion(suggestion) {
    destinationHash.value = suggestion.hash;
    isCallInputFocused.value = false;
    selectedSuggestionIndex.value = -1;
    call(destinationHash.value);
}
function onCallInputBlur() {
    // Delay blur to allow mousedown on suggestions
    setTimeout(() => {
        isCallInputFocused.value = false;
        selectedSuggestionIndex.value = -1;
    }, 200);
}
async function answerCall() {
    try {
        if (webAudioBridgeEnabled.value) {
            await requestAudioPermission();
        }
        await window.api.post(apiPath("/telephone/answer"));
    } catch {
        ToastUtils.error(t("call.failed_to_answer_call"));
    }
}
async function hangupCall() {
    callDialGeneration += 1;
    initiationStatus.value = null;
    try {
        if (activeCall.value && activeCall.value.is_incoming && activeCall.value.status === 4) {
            wasDeclined.value = true;
        }
        await window.api.post(apiPath("/telephone/hangup"));
    } catch {
        ToastUtils.error(t("call.failed_to_hangup_call"));
    }
}
async function sendToVoicemail() {
    try {
        await window.api.post(apiPath("/telephone/send-to-voicemail"));
        ToastUtils.success(t("call.call_sent_to_voicemail"));
    } catch {
        ToastUtils.error(t("call.failed_to_send_to_voicemail"));
    }
}
async function switchAudioProfile(audioProfileId) {
    try {
        const response = await window.api.post(apiPath(`/telephone/switch-audio-profile/${audioProfileId}`));
        const resolved = response.data?.profile_id;
        if (resolved != null) {
            selectedAudioProfileId.value = resolved;
        }
        if (response.data?.remapped) {
            ToastUtils.warning(t("call.codec2_profile_remapped"));
        }
    } catch {
        ToastUtils.error(t("call.failed_to_switch_audio_profile"));
    }
}
async function switchCallMode(modeId) {
    try {
        const response = await window.api.post(apiPath(`/telephone/switch-call-mode/${modeId}`));
        const resolved = response.data?.mode_id;
        if (resolved != null) {
            selectedCallModeId.value = resolved;
        }
        localPttActive.value = Boolean(response.data?.is_ptt_active);
        if (activeCall.value) {
            activeCall.value.call_mode_id = resolved;
            activeCall.value.is_half_duplex = Boolean(response.data?.is_half_duplex);
            activeCall.value.is_ptt_active = localPttActive.value;
        }
        if (config.value) {
            config.value.telephone_call_mode_id = resolved;
        }
    } catch {
        ToastUtils.error(t("call.failed_to_switch_call_mode"));
    }
}
function onPttKeyDown(event) {
    if (event.code !== "Space" && event.key !== " ") return;
    if (event.repeat) return;
    if (isEditableEventTarget(event.target)) return;
    if (!isHalfDuplexCall.value) return;
    event.preventDefault();
    pttKeyHeld.value = true;
    setPttActive(true);
}
function onPttKeyUp(event) {
    if (event.code !== "Space" && event.key !== " ") return;
    if (!pttKeyHeld.value && !localPttActive.value) return;
    event.preventDefault();
    pttKeyHeld.value = false;
    setPttActive(false);
}
function onPttWindowBlur() {
    pttKeyHeld.value = false;
    if (localPttActive.value) {
        setPttActive(false);
    }
}
async function setPttActive(active) {
    if (!isHalfDuplexCall.value && active) {
        return;
    }
    const wantActive = Boolean(active);
    if (localPttActive.value === wantActive) {
        return;
    }
    localPttActive.value = wantActive;
    if (activeCall.value) {
        activeCall.value.is_ptt_active = wantActive;
    }
    try {
        await window.api.post(apiPath("/telephone/ptt"), { active: wantActive });
    } catch {
        localPttActive.value = !wantActive;
        if (activeCall.value) {
            activeCall.value.is_ptt_active = !wantActive;
        }
        if (wantActive) {
            ToastUtils.error(t("call.failed_to_set_ptt"));
        }
    }
}
async function toggleMicrophone() {
    try {
        const isCurrentlyMuted = localMicMuted.value;
        isMicMuting.value = true;

        // Optimistic update
        localMicMuted.value = !isCurrentlyMuted;
        if (activeCall.value) {
            activeCall.value.is_mic_muted = localMicMuted.value;
        }

        const endpoint = isCurrentlyMuted ? apiPath("/telephone/unmute-transmit") : apiPath("/telephone/mute-transmit");
        await window.api.post(endpoint);
        setTimeout(() => {
            isMicMuting.value = false;
        }, 500);
    } catch {
        // Revert on error
        localMicMuted.value = !localMicMuted.value;
        ToastUtils.error(t("call.failed_to_toggle_microphone"));
        isMicMuting.value = false;
    }
}
async function toggleSpeaker() {
    try {
        const isCurrentlyMuted = localSpeakerMuted.value;
        isSpeakerMuting.value = true;

        // Optimistic update
        localSpeakerMuted.value = !isCurrentlyMuted;
        if (activeCall.value) {
            activeCall.value.is_speaker_muted = localSpeakerMuted.value;
        }

        const endpoint = isCurrentlyMuted ? apiPath("/telephone/unmute-receive") : apiPath("/telephone/mute-receive");
        await window.api.post(endpoint);
        setTimeout(() => {
            isSpeakerMuting.value = false;
        }, 500);
    } catch {
        // Revert on error
        localSpeakerMuted.value = !localSpeakerMuted.value;
        ToastUtils.error(t("call.failed_to_toggle_speaker"));
        isSpeakerMuting.value = false;
    }
}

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
const newCallSuggestions = computed(() => {
    if (!isCallInputFocused.value) return [];

    const search = destinationHash.value.toLowerCase().trim();
    const suggestions = [];
    const seenHashes = new Set();

    // 1. Check contacts
    contacts.value.forEach((c) => {
        if (!seenHashes.has(c.remote_identity_hash)) {
            if (
                !search ||
                c.name.toLowerCase().includes(search) ||
                c.remote_identity_hash.toLowerCase().includes(search)
            ) {
                suggestions.push({
                    name: c.name,
                    hash: c.remote_telephony_hash || c.remote_destination_hash || c.remote_identity_hash,
                    type: "contact",
                    icon: "account",
                });
                seenHashes.add(c.remote_identity_hash);
            }
        }
    });

    // 2. Check call history
    callHistory.value.forEach((h) => {
        if (!seenHashes.has(h.remote_identity_hash)) {
            if (
                !search ||
                (h.remote_identity_name && h.remote_identity_name.toLowerCase().includes(search)) ||
                h.remote_identity_hash.toLowerCase().includes(search)
            ) {
                suggestions.push({
                    name: h.remote_identity_name || h.remote_identity_hash.substring(0, 8),
                    hash: h.remote_telephony_hash || h.remote_destination_hash || h.remote_identity_hash,
                    type: "history",
                    icon: "history",
                });
                seenHashes.add(h.remote_identity_hash);
            }
        }
    });

    return suggestions.slice(0, 8);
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
    appliedStatus = statusRequest;
    GlobalEmitter.off(EMITTER_EVENTS.TELEPHONE_HISTORY_UPDATED, getHistory);
    GlobalEmitter.off(EMITTER_EVENTS.TELEPHONE_HISTORY_UPDATED, getVoicemails);
    GlobalEmitter.off(EMITTER_EVENTS.TELEPHONE_HISTORY_UPDATED, getStatus);
    GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    if (typeof _liveTransportReadyWatch === "function") {
        _liveTransportReadyWatch();
        _liveTransportReadyWatch = null;
    }

    if (statusInterval) clearInterval(statusInterval);
    if (historyInterval) clearInterval(historyInterval);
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
