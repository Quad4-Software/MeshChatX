<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Full call UI or settings -->
    <div
        v-if="(activeCall || isCallEnded || initiationStatus) && !callMinimized"
        class="flex-1 flex flex-col items-center justify-center py-12 px-4"
    >
        <div
            class="w-full max-w-md border-b border-sem-border p-8! flex flex-col items-center text-center relative overflow-hidden"
        >
            <CallRecordingIndicator :active-call="activeCall" />

            <div class="relative mb-8">
                <div
                    class="size-32 mx-auto bg-sem-surface-muted rounded-full flex items-center justify-center border-4 border-sem-canvas shadow-2xl relative z-10"
                    :class="{
                        'ring-4 ring-sem-accent/20 animate-pulse': activeCall && activeCall.status === 4,
                    }"
                >
                    <LxmfUserIcon
                        :custom-image="(activeCall || lastCall)?.custom_image"
                        :icon-name="
                            (activeCall || lastCall)?.remote_icon ? (activeCall || lastCall).remote_icon.icon_name : ''
                        "
                        :icon-foreground-colour="
                            (activeCall || lastCall)?.remote_icon
                                ? (activeCall || lastCall).remote_icon.foreground_colour
                                : ''
                        "
                        :icon-background-colour="
                            (activeCall || lastCall)?.remote_icon
                                ? (activeCall || lastCall).remote_icon.background_colour
                                : ''
                        "
                        icon-class="size-28"
                    />
                </div>

                <div
                    v-if="activeCall && activeCall.status === 6"
                    class="absolute -bottom-2 -right-2 bg-sem-action-success text-sem-action-success-text p-2 rounded-full shadow-lg border-4 border-sem-canvas z-20"
                >
                    <MaterialDesignIcon icon-name="phone-in-talk" class="size-5" />
                </div>
            </div>

            <div class="relative z-10 space-y-1 mb-8 flex flex-col items-center text-center">
                <h2 class="text-2xl font-bold text-sem-fg truncate max-w-[280px]">
                    {{ (activeCall || lastCall)?.remote_identity_name || initiationTargetName || $t("call.unknown") }}
                </h2>
                <div
                    v-if="(activeCall || lastCall)?.remote_identity_hash || initiationTargetHash"
                    class="text-xs font-mono text-sem-fg-muted tracking-wider"
                >
                    {{ formatDestinationHash((activeCall || lastCall)?.remote_identity_hash || initiationTargetHash) }}
                </div>
                <div
                    v-if="activeCall"
                    class="mt-1 flex items-center justify-center gap-2 text-[11px] text-sem-fg-muted"
                >
                    <span
                        v-if="activeCall.path_hops != null"
                        class="inline-flex items-center gap-1 rounded-full bg-sem-surface-muted px-2 py-0.5"
                    >
                        <MaterialDesignIcon icon-name="sitemap-outline" class="size-4" />
                        {{ activeCall.path_hops }} hops
                    </span>
                    <span
                        v-if="activeCall.path_interface"
                        class="inline-flex items-center gap-1 rounded-full bg-sem-surface-muted px-2 py-0.5 max-w-[16rem]"
                    >
                        <MaterialDesignIcon icon-name="access-point-network" class="size-4" />
                        <span class="truncate">{{ activeCall.path_interface }}</span>
                    </span>
                </div>
                <div
                    v-if="(activeCall || lastCall)?.is_contact || !!initiationTargetName"
                    class="inline-flex items-center gap-1 px-2 py-0.5 bg-sem-info/10 text-sem-info text-[10px] font-bold rounded-full uppercase tracking-wider"
                >
                    <MaterialDesignIcon icon-name="check-decagram" class="size-3" />
                    Contact
                </div>
            </div>

            <CallStatusReadout
                :was-declined="wasDeclined"
                :is-call-ended="isCallEnded"
                :active-call="activeCall"
                :initiation-status="initiationStatus"
                :elapsed-time="elapsedTime"
                :local-ptt-active="localPttActive"
                :call-duration="callDuration"
                :was-voicemail="wasVoicemail"
                :playing-voicemail-id="playingVoicemailId"
                :play-latest-voicemail="playLatestVoicemail"
                :format-number="formatNumber"
                :format-bytes="formatBytes"
                :format-bitrate="formatBitrate"
            />

            <!-- settings during connected call -->
            <div v-if="activeCall && activeCall.status === 6" class="w-full relative z-10 mb-8">
                <div class="flex flex-col gap-4">
                    <select
                        v-model="selectedAudioProfileId"
                        class="input-field rounded-xl! py-2! shadow-xs"
                        @change="switchAudioProfile(selectedAudioProfileId)"
                    >
                        <option v-for="audioProfile in audioProfiles" :key="audioProfile.id" :value="audioProfile.id">
                            {{ audioProfile.name }}
                        </option>
                    </select>

                    <select
                        v-model="selectedCallModeId"
                        class="input-field rounded-xl! py-2! shadow-xs"
                        @change="switchCallMode(selectedCallModeId)"
                    >
                        <option v-for="callMode in callModes" :key="callMode.id" :value="callMode.id">
                            {{ callMode.name }}
                        </option>
                    </select>

                    <div class="flex justify-center gap-4">
                        <!-- mute/unmute mic -->
                        <button
                            type="button"
                            :title="isMicMuted ? $t('call.unmute_mic') : $t('call.mute_mic')"
                            :class="[
                                isMicMuted
                                    ? 'bg-sem-action-danger text-sem-action-danger-text shadow-sem-danger/20'
                                    : 'bg-sem-surface-muted text-sem-fg-secondary hover:bg-sem-surface-muted hover:bg-sem-surface-muted shadow-sem-surface-muted/20 dark:shadow-sem-fg/20',
                            ]"
                            class="p-4 rounded-full shadow-lg transition-all duration-200"
                            @click="toggleMicrophone"
                        >
                            <MaterialDesignIcon
                                :icon-name="isMicMuted ? 'microphone-off' : 'microphone'"
                                class="size-6"
                            />
                        </button>

                        <!-- mute/unmute speaker -->
                        <button
                            type="button"
                            :title="isSpeakerMuted ? $t('call.unmute_speaker') : $t('call.mute_speaker')"
                            :class="[
                                isSpeakerMuted
                                    ? 'bg-sem-action-danger text-sem-action-danger-text shadow-sem-danger/20'
                                    : 'bg-sem-surface-muted text-sem-fg-secondary hover:bg-sem-surface-muted hover:bg-sem-surface-muted shadow-sem-surface-muted/20 dark:shadow-sem-fg/20',
                            ]"
                            class="p-4 rounded-full shadow-lg transition-all duration-200"
                            @click="toggleSpeaker"
                        >
                            <MaterialDesignIcon
                                :icon-name="isSpeakerMuted ? 'volume-off' : 'volume-high'"
                                class="size-6"
                            />
                        </button>
                    </div>

                    <button
                        v-if="isHalfDuplexCall"
                        type="button"
                        class="w-full flex items-center justify-center gap-2 rounded-2xl py-5 text-base font-bold shadow-xl transition-all duration-150 select-none touch-none"
                        :class="
                            localPttActive
                                ? 'bg-sem-action-warning text-sem-action-warning-text shadow-sem-warning/30 scale-[1.02]'
                                : 'bg-sem-action-primary text-sem-action-primary-text shadow-sem-action-primary/20 hover:bg-sem-action-primary-hover'
                        "
                        :title="$t('call.ptt_hold_hint')"
                        @pointerdown.prevent="setPttActive(true)"
                        @pointerup.prevent="setPttActive(false)"
                        @pointerleave="setPttActive(false)"
                        @pointercancel="setPttActive(false)"
                    >
                        <MaterialDesignIcon
                            :icon-name="localPttActive ? 'microphone' : 'access-point-network'"
                            class="size-7"
                        />
                        <span>{{ localPttActive ? $t("call.ptt_transmitting") : $t("call.ptt_hold_to_talk") }}</span>
                    </button>
                    <div v-if="isHalfDuplexCall" class="text-center text-[11px] text-sem-fg-muted">
                        {{ $t("call.ptt_spacebar_hint") }}
                    </div>
                </div>
            </div>

            <!-- actions -->
            <div v-if="activeCall" class="w-full relative z-10 flex flex-col gap-3">
                <div class="flex gap-3">
                    <!-- answer call -->
                    <button
                        v-if="activeCall && activeCall.is_incoming && activeCall.status === 4"
                        type="button"
                        class="flex-1 flex items-center justify-center gap-2 rounded-2xl bg-sem-action-success py-4 text-sm font-bold text-sem-action-success-text shadow-xl shadow-sem-success/20 hover:bg-sem-action-success-hover transition-all duration-200"
                        @click="answerCall"
                    >
                        <MaterialDesignIcon icon-name="phone" class="size-5" />
                        <span>{{ $t("call.accept") }}</span>
                    </button>

                    <!-- send to voicemail -->
                    <button
                        v-if="activeCall && activeCall.is_incoming && activeCall.status === 4"
                        type="button"
                        class="flex-1 flex items-center justify-center gap-2 rounded-2xl bg-sem-action-primary py-4 text-sm font-bold text-sem-action-primary-text shadow-xl shadow-sem-action-primary/20 hover:bg-sem-action-primary-hover transition-all duration-200"
                        @click="sendToVoicemail"
                    >
                        <MaterialDesignIcon icon-name="voicemail" class="size-5" />
                        <span>Voicemail</span>
                    </button>
                </div>

                <!-- minimize call -->
                <button
                    type="button"
                    class="flex items-center justify-center gap-2 rounded-2xl bg-sem-surface-muted py-3 px-4 text-sm font-bold text-sem-fg-muted hover:bg-sem-surface-muted hover:bg-sem-surface-muted transition-all duration-200"
                    @click="callMinimized = true"
                >
                    <MaterialDesignIcon icon-name="chevron-down" class="size-5" />
                    <span>{{ $t("call.minimize") }}</span>
                </button>

                <CallHangupButton :active-call="activeCall" :hangup-call="hangupCall" />
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";
import CallRecordingIndicator from "./CallRecordingIndicator.vue";
import CallStatusReadout from "./CallStatusReadout.vue";
import CallHangupButton from "./CallHangupButton.vue";

const callMinimized = defineModel("callMinimized", {
    type: Boolean,
    required: true,
});
const selectedAudioProfileId = defineModel("selectedAudioProfileId", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
});
const selectedCallModeId = defineModel("selectedCallModeId", {
    validator: (value) => value == null || typeof value === "number",
});

defineProps({
    activeCall: {
        default: null,
        validator: (value) => value == null || typeof value === "object",
    },
    lastCall: {
        default: null,
        validator: (value) => value == null || typeof value === "object",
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
    elapsedTime: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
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
    hangupCall: {
        type: Function,
        required: true,
    },
});
</script>
