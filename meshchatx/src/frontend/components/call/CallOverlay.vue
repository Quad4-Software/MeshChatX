<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="activeCall || initiationStatus || isEnded || wasDeclined"
        class="fixed z-90 w-[min(20rem,calc(100%-1.5rem))] max-sm:left-1/2 max-sm:-translate-x-1/2 max-sm:right-auto sm:right-4 bottom-[max(1rem,env(safe-area-inset-bottom,0px))] max-sm:bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] bg-sem-surface rounded-2xl shadow-2xl border border-sem-border overflow-hidden transition-all duration-300"
        :class="{ 'ring-2 ring-sem-danger ring-opacity-50': isEnded || wasDeclined }"
    >
        <!-- Header -->
        <div class="p-3 flex items-center bg-sem-surface-muted/50 border-b border-sem-border">
            <div class="flex-1 flex items-center space-x-2">
                <div
                    class="size-2 rounded-full"
                    :class="isEnded || wasDeclined ? 'bg-sem-danger' : 'bg-sem-success animate-pulse'"
                ></div>
                <button
                    type="button"
                    class="flex items-center space-x-2 hover:opacity-70 transition-opacity group"
                    :title="$t('call.go_to_phone_page')"
                    @click="goToPhonePage"
                >
                    <span
                        class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-wider group-hover:text-sem-fg dark:group-hover:text-sem-fg"
                    >
                        {{
                            wasDeclined
                                ? $t("call.call_declined")
                                : isEnded
                                  ? $t("call.call_ended")
                                  : activeCall && activeCall.is_voicemail
                                    ? $t("call.recording_voicemail")
                                    : activeCall && activeCall.status === 6
                                      ? $t("call.active_call")
                                      : initiationStatus
                                        ? initiationStatus === "Initiating..." ||
                                          initiationStatus === "Resolving identity..." ||
                                          initiationStatus === "Discovering path/identity..." ||
                                          initiationStatus === "Requesting path..." ||
                                          initiationStatus === "Dialing..." ||
                                          initiationStatus === "Calling..." ||
                                          initiationStatus === "Ringing..." ||
                                          initiationStatus === "Establishing link..."
                                            ? initiationStatus
                                            : $t("call.initiation")
                                        : $t("call.call_status")
                        }}
                    </span>
                    <MaterialDesignIcon
                        icon-name="open-in-new"
                        class="size-3 text-sem-fg-muted group-hover:text-sem-fg-secondary dark:group-hover:text-sem-fg-secondary"
                    />
                </button>
                <div v-if="activeCall && activeCall.is_recording && !isEnded" class="flex items-center gap-1 ml-2">
                    <div class="size-1.5 bg-sem-danger rounded-full animate-pulse"></div>
                    <span class="text-[8px] font-bold text-sem-danger uppercase tracking-tighter">REC</span>
                </div>
            </div>
            <button
                v-if="!isEnded"
                type="button"
                class="p-1 hover:bg-sem-surface-muted hover:bg-sem-surface-muted rounded-lg transition-colors"
                @click="isMinimized = !isMinimized"
            >
                <MaterialDesignIcon
                    :icon-name="isMinimized ? 'chevron-up' : 'chevron-down'"
                    class="size-4 text-sem-fg-muted"
                />
            </button>
        </div>

        <div v-show="!isMinimized" class="p-4">
            <!-- icon and name -->
            <div class="flex flex-col items-center mb-4">
                <div
                    class="p-2 rounded-full mb-3"
                    :class="isEnded || wasDeclined ? 'bg-sem-danger/15' : 'bg-sem-info/15'"
                >
                    <LxmfUserIcon
                        :custom-image="activeCall ? activeCall.custom_image : null"
                        :icon-name="activeCall && activeCall.remote_icon ? activeCall.remote_icon.icon_name : ''"
                        :icon-foreground-colour="
                            activeCall && activeCall.remote_icon ? activeCall.remote_icon.foreground_colour : ''
                        "
                        :icon-background-colour="
                            activeCall && activeCall.remote_icon ? activeCall.remote_icon.background_colour : ''
                        "
                        icon-class="size-14"
                    />
                </div>
                <div class="text-center w-full min-w-0">
                    <div class="font-bold text-sem-fg truncate px-2">
                        {{
                            (activeCall ? activeCall.remote_identity_name : initiationTargetName) || $t("call.unknown")
                        }}
                    </div>
                    <div
                        v-if="activeCall ? activeCall.is_contact : !!initiationTargetName"
                        class="text-[10px] text-sem-accent font-medium mt-0.5"
                    >
                        In contacts
                    </div>
                    <div class="text-[10px] text-sem-fg-muted font-mono truncate px-4">
                        {{
                            (activeCall ? activeCall.remote_identity_hash : initiationTargetHash)
                                ? formatDestinationHash(
                                      activeCall ? activeCall.remote_identity_hash : initiationTargetHash
                                  )
                                : ""
                        }}
                    </div>
                </div>
            </div>

            <!-- Status -->
            <div class="text-center mb-6">
                <div
                    v-if="activeCall"
                    class="text-sm font-medium"
                    :class="[
                        isEnded || wasDeclined
                            ? 'text-sem-danger animate-pulse'
                            : activeCall.is_voicemail
                              ? 'text-sem-danger animate-pulse'
                              : activeCall && activeCall.status === 6
                                ? 'text-sem-success'
                                : 'text-sem-fg-muted',
                    ]"
                >
                    <span v-if="wasDeclined">{{ $t("call.call_declined") }}</span>
                    <span v-else-if="isEnded">{{ $t("call.call_ended") }}</span>
                    <span v-else-if="activeCall.is_voicemail" class="flex items-center justify-center gap-2">
                        <MaterialDesignIcon icon-name="record" class="size-4" />
                        {{ $t("call.recording_voicemail") }}
                    </span>
                    <span v-else-if="activeCall && activeCall.is_incoming && activeCall.status === 4">{{
                        $t("call.incoming_call")
                    }}</span>
                    <span v-else-if="activeCall && activeCall.status === 0">{{ $t("call.busy") }}</span>
                    <span v-else-if="activeCall && activeCall.status === 1">{{ $t("call.rejected") }}</span>
                    <span v-else-if="activeCall && activeCall.status === 2">{{ $t("call.calling") }}</span>
                    <span v-else-if="activeCall && activeCall.status === 3">{{ $t("call.available") }}</span>
                    <span v-else-if="activeCall && activeCall.status === 4">{{ $t("call.ringing") }}</span>
                    <span v-else-if="activeCall && activeCall.status === 5">{{ $t("call.establishing_link") }}</span>
                    <span v-else-if="activeCall && activeCall.status === 6">{{ $t("call.connected") }}</span>
                    <span v-else-if="activeCall">{{ $t("call.status") }}: {{ activeCall.status }}</span>
                </div>
                <div v-else-if="initiationStatus" class="text-sm font-medium text-sem-accent animate-pulse">
                    {{ initiationStatus }}
                </div>
                <div
                    v-if="activeCall && activeCall.status === 6 && !isEnded && elapsedTime"
                    class="text-xs text-sem-fg-muted mt-1 font-mono"
                >
                    {{ elapsedTime }}
                </div>
                <div v-if="isEnded && callDuration" class="text-xs text-sem-fg-muted mt-1 font-mono">
                    {{ callDuration }}
                </div>
            </div>

            <!-- Stats (only when connected and not minimized) -->
            <div
                v-if="activeCall && activeCall.status === 6 && !isEnded"
                class="mb-4 p-2 bg-sem-surface-muted/50 rounded-lg text-[10px] text-sem-fg-muted grid grid-cols-2 gap-1"
            >
                <div class="flex items-center space-x-1">
                    <MaterialDesignIcon icon-name="arrow-up" class="size-3" />
                    <span>{{ formatBytes(activeCall.tx_bytes || 0) }}</span>
                </div>
                <div class="flex items-center space-x-1">
                    <MaterialDesignIcon icon-name="arrow-down" class="size-3" />
                    <span>{{ formatBytes(activeCall.rx_bytes || 0) }}</span>
                </div>
                <div class="col-span-2 text-center font-semibold uppercase tracking-wider">
                    {{ localHalfDuplex ? $t("call.half_duplex") : $t("call.full_duplex") }}
                    <span v-if="localHalfDuplex">
                        · {{ localPttActive ? $t("call.ptt_transmitting") : $t("call.ptt_listening") }}
                    </span>
                </div>
            </div>

            <!-- Controls -->
            <div v-if="!isEnded && !wasDeclined" class="flex flex-wrap justify-center gap-2 px-2">
                <!-- Duplex toggle -->
                <button
                    v-if="activeCall && activeCall.status === 6"
                    type="button"
                    :title="localHalfDuplex ? $t('call.switch_to_full_duplex') : $t('call.switch_to_half_duplex')"
                    class="p-2.5 rounded-full transition-all duration-200 bg-sem-surface-muted text-sem-fg-muted hover:bg-sem-surface-muted hover:bg-sem-surface-muted"
                    @click="toggleDuplexMode"
                >
                    <MaterialDesignIcon
                        :icon-name="localHalfDuplex ? 'access-point-network' : 'swap-horizontal'"
                        class="size-5"
                    />
                </button>

                <!-- Mute Mic -->
                <button
                    type="button"
                    :title="isMicMuted ? $t('call.unmute_mic') : $t('call.mute_mic')"
                    class="p-2.5 rounded-full transition-all duration-200"
                    :class="
                        isMicMuted
                            ? 'bg-sem-action-danger text-sem-action-danger-text shadow-lg shadow-sem-action-danger/30'
                            : 'bg-sem-surface-muted text-sem-fg-muted hover:bg-sem-surface-muted hover:bg-sem-surface-muted'
                    "
                    @click="toggleMicrophone"
                >
                    <MaterialDesignIcon :icon-name="isMicMuted ? 'microphone-off' : 'microphone'" class="size-5" />
                </button>

                <!-- Mute Speaker -->
                <button
                    type="button"
                    :title="isSpeakerMuted ? $t('call.unmute_speaker') : $t('call.mute_speaker')"
                    class="p-2.5 rounded-full transition-all duration-200"
                    :class="
                        isSpeakerMuted
                            ? 'bg-sem-action-danger text-sem-action-danger-text shadow-lg shadow-sem-action-danger/30'
                            : 'bg-sem-surface-muted text-sem-fg-muted hover:bg-sem-surface-muted hover:bg-sem-surface-muted'
                    "
                    @click="toggleSpeaker"
                >
                    <MaterialDesignIcon :icon-name="isSpeakerMuted ? 'volume-off' : 'volume-high'" class="size-5" />
                </button>

                <!-- Hangup -->
                <button
                    type="button"
                    :title="
                        activeCall && activeCall.is_incoming && activeCall.status === 4
                            ? $t('call.decline_call')
                            : $t('call.hangup_call')
                    "
                    class="p-2.5 rounded-full bg-sem-action-danger text-sem-action-danger-text hover:bg-sem-action-danger-hover shadow-lg shadow-sem-action-danger/30 transition-all duration-200"
                    @click="hangupCall(null)"
                >
                    <MaterialDesignIcon icon-name="phone-hangup" class="size-5 rotate-135" />
                </button>

                <!-- Send to Voicemail (if incoming) -->
                <button
                    v-if="activeCall && activeCall.is_incoming && activeCall.status === 4"
                    type="button"
                    :title="$t('call.send_to_voicemail')"
                    class="p-2.5 rounded-full bg-sem-action-info text-sem-action-info-text hover:bg-sem-action-info-hover shadow-lg shadow-sem-action-info/30 transition-all duration-200"
                    @click="sendToVoicemail"
                >
                    <MaterialDesignIcon icon-name="voicemail" class="size-5" />
                </button>

                <!-- Answer (if incoming) -->
                <button
                    v-if="activeCall && activeCall.is_incoming && activeCall.status === 4"
                    type="button"
                    :title="$t('call.answer_call')"
                    class="p-2.5 rounded-full bg-sem-action-success text-sem-action-success-text hover:bg-sem-action-success-hover shadow-lg shadow-sem-action-success/30"
                    @click="answerCall(null)"
                >
                    <MaterialDesignIcon icon-name="phone" class="size-5" />
                </button>
            </div>

            <button
                v-if="activeCall && activeCall.status === 6 && localHalfDuplex && !isEnded"
                type="button"
                class="mt-3 w-full flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white select-none touch-none"
                :class="localPttActive ? 'bg-sem-warning' : 'bg-sem-info'"
                @pointerdown.prevent="setPttActive(true)"
                @pointerup.prevent="setPttActive(false)"
                @pointerleave="setPttActive(false)"
                @pointercancel="setPttActive(false)"
            >
                <MaterialDesignIcon icon-name="microphone" class="size-5" />
                <span>{{ localPttActive ? $t("call.ptt_transmitting") : $t("call.ptt_hold_to_talk") }}</span>
            </button>
        </div>

        <!-- Ended State Voicemail Playback -->
        <div
            v-if="isEnded && activeCall && activeCall.is_voicemail && voicemailStatus && voicemailStatus.latest_id"
            class="px-4 pb-4"
        >
            <AudioWaveformPlayer :src="`/api/v1/telephone/voicemails/${voicemailStatus.latest_id}/audio`" />
        </div>

        <!-- Minimized State -->
        <div v-show="isMinimized && !isEnded" class="px-4 py-2 flex items-center justify-between bg-sem-surface">
            <div class="flex items-center space-x-2 overflow-hidden mr-2 min-w-0">
                <LxmfUserIcon
                    :custom-image="activeCall ? activeCall.custom_image : null"
                    :icon-name="activeCall && activeCall.remote_icon ? activeCall.remote_icon.icon_name : ''"
                    :icon-foreground-colour="
                        activeCall && activeCall.remote_icon ? activeCall.remote_icon.foreground_colour : ''
                    "
                    :icon-background-colour="
                        activeCall && activeCall.remote_icon ? activeCall.remote_icon.background_colour : ''
                    "
                    icon-class="size-6 shrink-0"
                />
                <div class="flex flex-col min-w-0">
                    <span class="text-sm font-medium text-sem-fg-secondary truncate block">
                        {{
                            (activeCall ? activeCall.remote_identity_name : initiationTargetName) || $t("call.unknown")
                        }}
                    </span>
                    <span
                        v-if="activeCall && activeCall.status === 6 && elapsedTime"
                        class="text-[10px] text-sem-fg-muted font-mono"
                    >
                        {{ elapsedTime }}
                    </span>
                </div>
            </div>
            <div class="flex items-center space-x-1">
                <button
                    type="button"
                    class="p-1.5 hover:bg-sem-surface-muted rounded-sm transition-colors"
                    @click="toggleMicrophone"
                >
                    <MaterialDesignIcon
                        :icon-name="isMicMuted ? 'microphone-off' : 'microphone'"
                        class="size-4"
                        :class="isMicMuted ? 'text-sem-danger' : 'text-sem-fg-muted'"
                    />
                </button>
                <button
                    type="button"
                    class="p-1.5 hover:bg-sem-danger/15 dark:hover:bg-sem-danger/15 rounded-sm transition-colors"
                    @click="hangupCall"
                >
                    <MaterialDesignIcon icon-name="phone-hangup" class="size-4 text-sem-danger rotate-135" />
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, getCurrentInstance, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";
import AudioWaveformPlayer from "../messages/AudioWaveformPlayer.vue";
import Utils from "../../js/Utils";
import { apiPath } from "../../js/constants";
import ToastUtils from "../../js/ToastUtils";
import { promptMicrophoneAccessFromWindow } from "../../js/webAudioMicPermission";

defineOptions({ name: "CallOverlay" });

const props = defineProps({
    activeCall: {
        type: Object,
        default: null,
    },
    isEnded: {
        type: Boolean,
        default: false,
    },
    wasDeclined: {
        type: Boolean,
        default: false,
    },
    voicemailStatus: {
        type: Object,
        default: null,
    },
    initiationStatus: {
        type: String,
        default: null,
    },
    initiationTargetHash: {
        type: String,
        default: null,
    },
    initiationTargetName: {
        type: String,
        default: null,
    },
});

const emit = defineEmits(["hangup", "toggle-mic", "toggle-speaker"]);

function resolveGlobalT() {
    try {
        return useI18n({ useScope: "global" }).t;
    } catch {
        return getCurrentInstance()?.proxy?.$t ?? ((key) => key);
    }
}
const t = resolveGlobalT();
const router = useRouter();
const route = useRoute();

const isMinimized = ref(false);
const isMicMuting = ref(false);
const isSpeakerMuting = ref(false);
let elapsedTimeInterval = null;
const isPlayingVoicemail = ref(false);
const audioPlayer = ref(null);
const localMicMuted = ref(false);
const localSpeakerMuted = ref(false);
const localPttActive = ref(false);
const localHalfDuplex = ref(false);
const elapsedTimeClock = ref(0);
let micMuteResetTimeout = null;
let speakerMuteResetTimeout = null;

const isMicMuted = computed(() => localMicMuted.value);
const isSpeakerMuted = computed(() => localSpeakerMuted.value);

const elapsedTime = computed(() => {
    void elapsedTimeClock.value;
    if (!props.activeCall?.call_start_time) {
        return null;
    }
    const elapsed = Math.floor(Date.now() / 1000 - props.activeCall.call_start_time);
    return Utils.formatMinutesSeconds(elapsed);
});

const callDuration = computed(() => {
    void elapsedTimeClock.value;
    if (!props.isEnded || !props.activeCall?.call_start_time) {
        return null;
    }
    const duration = Math.floor(Date.now() / 1000 - props.activeCall.call_start_time);
    return Utils.formatMinutesSeconds(duration);
});

watch(
    () => props.activeCall,
    (newCall, oldCall) => {
        if (newCall) {
            if (!oldCall || newCall.hash !== oldCall.hash) {
                localMicMuted.value = Boolean(newCall.is_mic_muted);
                localSpeakerMuted.value = Boolean(newCall.is_speaker_muted);
                localPttActive.value = Boolean(newCall.is_ptt_active);
                localHalfDuplex.value = Boolean(newCall.is_half_duplex);
            } else {
                localPttActive.value = Boolean(newCall.is_ptt_active);
                localHalfDuplex.value = Boolean(newCall.is_half_duplex);
            }
        } else {
            localPttActive.value = false;
            localHalfDuplex.value = false;
        }
    },
    { immediate: true }
);

function startElapsedClock() {
    if (elapsedTimeInterval) {
        clearInterval(elapsedTimeInterval);
        elapsedTimeInterval = null;
    }
    if (typeof document !== "undefined" && document.hidden) {
        return;
    }
    elapsedTimeInterval = setInterval(() => {
        elapsedTimeClock.value++;
    }, 1000);
}

function onElapsedVisibility() {
    startElapsedClock();
}

onMounted(() => {
    startElapsedClock();
    if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", onElapsedVisibility);
    }
});

onBeforeUnmount(() => {
    if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onElapsedVisibility);
    }
    if (elapsedTimeInterval) {
        clearInterval(elapsedTimeInterval);
    }
    if (micMuteResetTimeout) {
        clearTimeout(micMuteResetTimeout);
        micMuteResetTimeout = null;
    }
    if (speakerMuteResetTimeout) {
        clearTimeout(speakerMuteResetTimeout);
        speakerMuteResetTimeout = null;
    }
    if (audioPlayer.value) {
        try {
            audioPlayer.value.pause();
        } catch {
            // ignore
        }
        audioPlayer.value = null;
    }
});

function goToPhonePage() {
    router.push({ name: "call", query: { tab: "phone" } });
}

function formatDestinationHash(hash) {
    return Utils.formatDestinationHash(hash);
}

function formatBytes(bytes) {
    return Utils.formatBytes(bytes || 0);
}

async function answerCall() {
    try {
        try {
            await promptMicrophoneAccessFromWindow();
        } catch {
            // CallPage surfaces mic errors after navigation. Keep answer
            // on the click gesture so Brave can still show a prompt.
        }
        await window.api.post(apiPath("/telephone/answer"));
        // Native Android audio (and desktop web-audio) only attach from
        // CallPage. Overlay accept must open the phone tab or the call
        // stays silent after answer.
        if (route?.name !== "call" || route?.query?.tab !== "phone") {
            await router.push({ name: "call", query: { tab: "phone" } });
        }
    } catch {
        ToastUtils.error(t("call.failed_to_answer_call"));
    }
}

async function hangupCall() {
    try {
        emit("hangup");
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

async function toggleMicrophone() {
    try {
        const isCurrentlyMuted = localMicMuted.value;
        isMicMuting.value = true;

        localMicMuted.value = !isCurrentlyMuted;
        emit("toggle-mic", !isCurrentlyMuted);

        const endpoint = isCurrentlyMuted ? apiPath("/telephone/unmute-transmit") : apiPath("/telephone/mute-transmit");
        await window.api.post(endpoint);

        micMuteResetTimeout = setTimeout(() => {
            micMuteResetTimeout = null;
            isMicMuting.value = false;
        }, 500);
    } catch {
        isMicMuting.value = false;
        localMicMuted.value = !localMicMuted.value;
        ToastUtils.error(t("call.failed_to_toggle_microphone"));
    }
}

async function toggleSpeaker() {
    try {
        const isCurrentlyMuted = localSpeakerMuted.value;
        isSpeakerMuting.value = true;

        localSpeakerMuted.value = !isCurrentlyMuted;
        emit("toggle-speaker", !isCurrentlyMuted);

        const endpoint = isCurrentlyMuted ? apiPath("/telephone/unmute-receive") : apiPath("/telephone/mute-receive");
        await window.api.post(endpoint);

        speakerMuteResetTimeout = setTimeout(() => {
            speakerMuteResetTimeout = null;
            isSpeakerMuting.value = false;
        }, 500);
    } catch {
        isSpeakerMuting.value = false;
        localSpeakerMuted.value = !localSpeakerMuted.value;
        ToastUtils.error(t("call.failed_to_toggle_speaker"));
    }
}

async function toggleDuplexMode() {
    if (!props.activeCall || props.activeCall.status !== 6) return;
    const nextMode = localHalfDuplex.value ? 1 : 2;
    try {
        const response = await window.api.post(apiPath(`/telephone/switch-call-mode/${nextMode}`));
        localPttActive.value = Boolean(response.data?.is_ptt_active);
        localHalfDuplex.value = Boolean(response.data?.is_half_duplex);
    } catch {
        ToastUtils.error(t("call.failed_to_switch_call_mode"));
    }
}

async function setPttActive(active) {
    if (!props.activeCall || props.activeCall.status !== 6 || !localHalfDuplex.value) {
        if (active) return;
    }
    const wantActive = Boolean(active);
    if (localPttActive.value === wantActive) return;
    localPttActive.value = wantActive;
    try {
        await window.api.post(apiPath("/telephone/ptt"), { active: wantActive });
    } catch {
        localPttActive.value = !wantActive;
        if (wantActive) {
            ToastUtils.error(t("call.failed_to_set_ptt"));
        }
    }
}

async function playLatestVoicemail() {
    if (isPlayingVoicemail.value) {
        if (audioPlayer.value) {
            audioPlayer.value.pause();
        }
        isPlayingVoicemail.value = false;
        return;
    }

    const voicemailId = props.voicemailStatus?.latest_id;
    if (!voicemailId) return;

    isPlayingVoicemail.value = true;
    audioPlayer.value = new Audio(apiPath(`/telephone/voicemails/${voicemailId}/audio`));
    audioPlayer.value.onended = () => {
        isPlayingVoicemail.value = false;
        audioPlayer.value = null;
    };

    try {
        await audioPlayer.value.play();
    } catch (e) {
        console.error("Failed to play voicemail:", e);
        isPlayingVoicemail.value = false;
    }
}

defineExpose({
    goToPhonePage,
    formatDestinationHash,
    formatBytes,
    answerCall,
    hangupCall,
    sendToVoicemail,
    toggleMicrophone,
    toggleSpeaker,
    toggleDuplexMode,
    setPttActive,
    playLatestVoicemail,
});
</script>
