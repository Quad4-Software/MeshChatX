<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- call status -->
    <div class="relative z-10 mb-8">
        <div class="px-4 py-2 bg-sem-surface-muted/50 rounded-2xl inline-block border border-sem-border">
            <template v-if="wasDeclined">
                <span class="text-sem-danger font-bold text-sm">{{ $t("call.call_declined") }}</span>
            </template>
            <template v-else-if="isCallEnded">
                <span class="text-sem-fg-muted font-bold text-sm">{{ $t("call.call_ended") }}</span>
            </template>
            <template v-else-if="activeCall">
                <div class="flex flex-col items-center">
                    <span
                        v-if="activeCall.is_voicemail"
                        class="text-sem-danger font-bold text-sm animate-pulse flex items-center gap-2"
                    >
                        <MaterialDesignIcon icon-name="record" class="size-4" />
                        {{ $t("call.recording_voicemail") }}
                    </span>
                    <span
                        v-else-if="activeCall && activeCall.is_incoming && activeCall.status === 4"
                        class="text-sem-accent font-bold text-sm"
                        >{{ $t("call.incoming_call") }}</span
                    >
                    <span v-else class="text-sem-fg-muted font-bold text-sm flex items-center gap-2">
                        <span v-if="activeCall && activeCall.status === 0">Busy...</span>
                        <span v-else-if="activeCall && activeCall.status === 1" class="text-sem-danger">Rejected</span>
                        <span v-else-if="activeCall && activeCall.status === 2" class="animate-pulse">Calling...</span>
                        <span v-else-if="activeCall && activeCall.status === 3">Available</span>
                        <span v-else-if="activeCall && activeCall.status === 4" class="animate-pulse">Ringing...</span>
                        <span v-else-if="activeCall && activeCall.status === 5">{{
                            $t("call.establishing_link")
                        }}</span>
                        <span
                            v-else-if="activeCall && activeCall.status === 6"
                            class="text-sem-success flex items-center gap-2"
                        >
                            <span class="size-2 bg-sem-success rounded-full animate-ping"></span>
                            Connected
                        </span>
                        <span v-else-if="activeCall">Status: {{ activeCall.status }}</span>
                    </span>

                    <CallDurationReadout :active-call="activeCall" :elapsed-time="elapsedTime" />
                    <div
                        v-if="activeCall && activeCall.status === 6"
                        class="mt-3 grid grid-cols-2 gap-2 text-xs w-full max-w-xs"
                    >
                        <div
                            class="rounded-xl bg-sem-surface-muted/70 border border-sem-border/70 px-2 py-1.5 text-left"
                        >
                            <div class="text-[10px] text-sem-fg-muted">
                                {{ $t("call.tx_packets") }}
                            </div>
                            <div class="font-semibold text-sem-fg">
                                {{ formatNumber(activeCall.tx_packets) }}
                            </div>
                        </div>
                        <div
                            class="rounded-xl bg-sem-surface-muted/70 border border-sem-border/70 px-2 py-1.5 text-left"
                        >
                            <div class="text-[10px] text-sem-fg-muted">
                                {{ $t("call.rx_packets") }}
                            </div>
                            <div class="font-semibold text-sem-fg">
                                {{ formatNumber(activeCall.rx_packets) }}
                            </div>
                        </div>
                        <div
                            class="rounded-xl bg-sem-surface-muted/70 border border-sem-border/70 px-2 py-1.5 text-left"
                        >
                            <div class="text-[10px] text-sem-fg-muted">
                                {{ $t("call.tx_data") }}
                            </div>
                            <div class="font-semibold text-sem-fg">
                                {{ formatBytes(activeCall.tx_bytes) }}
                            </div>
                        </div>
                        <div
                            class="rounded-xl bg-sem-surface-muted/70 border border-sem-border/70 px-2 py-1.5 text-left"
                        >
                            <div class="text-[10px] text-sem-fg-muted">
                                {{ $t("call.rx_data") }}
                            </div>
                            <div class="font-semibold text-sem-fg">
                                {{ formatBytes(activeCall.rx_bytes) }}
                            </div>
                        </div>
                        <div
                            class="rounded-xl bg-sem-surface-muted/70 border border-sem-border/70 px-2 py-1.5 text-left"
                        >
                            <div class="text-[10px] text-sem-fg-muted">
                                {{ $t("call.tx_rate") }}
                            </div>
                            <div class="font-semibold text-sem-fg">
                                {{ formatBitrate(activeCall.tx_bps) }}
                            </div>
                        </div>
                        <div
                            class="rounded-xl bg-sem-surface-muted/70 border border-sem-border/70 px-2 py-1.5 text-left"
                        >
                            <div class="text-[10px] text-sem-fg-muted">
                                {{ $t("call.rx_rate") }}
                            </div>
                            <div class="font-semibold text-sem-fg">
                                {{ formatBitrate(activeCall.rx_bps) }}
                            </div>
                        </div>
                    </div>
                    <div
                        v-if="activeCall && activeCall.status === 6"
                        class="mt-2 text-[10px] font-semibold uppercase tracking-wider text-sem-fg-muted"
                    >
                        {{ activeCall.is_half_duplex ? $t("call.half_duplex") : $t("call.full_duplex") }}
                        <span v-if="activeCall.is_half_duplex">
                            ·
                            {{ localPttActive ? $t("call.ptt_transmitting") : $t("call.ptt_listening") }}
                        </span>
                    </div>
                </div>
            </template>
            <template v-else-if="initiationStatus">
                <div class="flex flex-col items-center">
                    <span class="text-sem-accent font-bold text-sm animate-pulse">
                        {{ initiationStatus }}
                    </span>
                </div>
            </template>
        </div>
        <div v-if="isCallEnded && callDuration" class="text-xs font-mono text-sem-fg-muted mt-2">
            Duration: {{ callDuration }}
        </div>

        <!-- Play Voicemail Button -->
        <div v-if="isCallEnded && wasVoicemail" class="mt-6 animate-fade-in">
            <button
                type="button"
                class="px-6 py-3 rounded-full bg-sem-action-info hover:bg-sem-action-info-hover text-sem-action-info-text font-bold flex items-center gap-2 shadow-lg shadow-sem-accent/30 transition-all hover:scale-105"
                @click="playLatestVoicemail"
            >
                <MaterialDesignIcon :icon-name="playingVoicemailId ? 'stop' : 'play'" class="size-6" />
                <span>{{ playingVoicemailId ? "Stop" : "Play Voicemail" }}</span>
            </button>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import CallDurationReadout from "./CallDurationReadout.vue";

defineProps({
    wasDeclined: {
        type: Boolean,
        required: true,
    },
    isCallEnded: {
        type: Boolean,
        required: true,
    },
    activeCall: {
        default: null,
        validator: (value) => value == null || typeof value === "object",
    },
    initiationStatus: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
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
});
</script>
