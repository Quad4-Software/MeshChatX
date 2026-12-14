<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex min-w-0 h-full flex-1 flex-col">
        <div class="flex h-full w-full flex-col bg-sem-canvas">
            <div class="w-full h-full overflow-y-auto">
                <div class="mx-auto w-full max-w-4xl p-4 md:p-6 flex-1 flex flex-col min-h-full">
                    <CallTabBar
                        :active-tab="activeTab"
                        :unread-voicemails-count="unreadVoicemailsCount"
                        @update:active-tab="activeTab = $event"
                    />

                    <!-- Phone Tab -->
                    <div v-if="activeTab === 'phone'" class="flex-1 flex flex-col pt-2">
                        <!-- LXST Disabled State -->
                        <div
                            v-if="config && !config.telephone_enabled"
                            class="flex-1 flex flex-col items-center justify-center py-12 px-4"
                        >
                            <div
                                class="w-full max-w-md bg-sem-surface border border-sem-border rounded-2xl p-8 flex flex-col items-center text-center shadow-xl"
                            >
                                <div
                                    class="size-16 bg-sem-danger/10 rounded-full flex items-center justify-center mb-4"
                                >
                                    <MaterialDesignIcon icon-name="phone-off" class="size-8 text-sem-danger" />
                                </div>
                                <h2 class="text-xl font-bold text-sem-fg mb-2">
                                    {{ $t("call.lxst_disabled_title") }}
                                </h2>
                                <p class="text-sm text-sem-fg-muted mb-6">
                                    {{ $t("call.lxst_disabled_body") }}
                                </p>
                                <button
                                    type="button"
                                    class="primary-chip rounded-2xl! py-3! px-6! text-sm! focus-ring-sem"
                                    @click="updateConfig({ telephone_enabled: true })"
                                >
                                    <MaterialDesignIcon icon-name="phone" class="size-5" />
                                    {{ $t("call.enable_lxst") }}
                                </button>
                            </div>
                        </div>

                        <template v-if="config?.telephone_enabled">
                            <!-- Minimized call bar -->
                            <div
                                v-if="callMinimized && activeCall"
                                class="w-full flex-shrink-0 border-b border-sem-border"
                            >
                                <div class="flex items-center gap-3 px-4 py-2 bg-sem-info/10 backdrop-blur-sm">
                                    <div class="relative">
                                        <div
                                            class="size-8 rounded-full bg-sem-surface-muted flex items-center justify-center overflow-hidden"
                                        >
                                            <LxmfUserIcon
                                                :custom-image="activeCall?.custom_image"
                                                :icon-name="activeCall?.remote_icon?.icon_name || 'account'"
                                                :icon-foreground-colour="activeCall?.remote_icon?.foreground_colour"
                                                :icon-background-colour="activeCall?.remote_icon?.background_colour"
                                                icon-class="size-7"
                                            />
                                        </div>
                                        <div
                                            class="absolute -bottom-0.5 -right-0.5 size-2.5 bg-sem-success rounded-full border-2 border-sem-canvas"
                                        ></div>
                                    </div>
                                    <div class="flex-1 min-w-0">
                                        <div class="text-sm font-bold text-sem-fg truncate">
                                            {{ activeCall?.remote_identity_name || $t("call.unknown") }}
                                        </div>
                                        <div class="text-[10px] text-sem-fg-muted flex items-center gap-2">
                                            <span class="size-1.5 bg-sem-success rounded-full animate-pulse"></span>
                                            <span>{{ $t("call.active") }}</span>
                                            <span v-if="elapsedTime" class="font-mono">· {{ elapsedTime }}</span>
                                        </div>
                                    </div>
                                    <div class="flex items-center gap-1 shrink-0">
                                        <button
                                            type="button"
                                            class="size-8 flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-sem-fg-muted"
                                            title="Expand call"
                                            @click="callMinimized = false"
                                        >
                                            <MaterialDesignIcon icon-name="chevron-up" class="size-5" />
                                        </button>
                                        <button
                                            type="button"
                                            class="size-8 flex items-center justify-center rounded-full hover:bg-sem-danger/10 dark:hover:bg-sem-danger/10 transition-colors text-sem-danger"
                                            title="Hangup"
                                            @click="hangupCall"
                                        >
                                            <MaterialDesignIcon icon-name="phone-hangup" class="size-4 rotate-135" />
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <!-- Full call UI or settings -->
                            <div
                                v-if="(activeCall || isCallEnded || initiationStatus) && !callMinimized"
                                class="flex-1 flex flex-col items-center justify-center py-12 px-4"
                            >
                                <div
                                    class="w-full max-w-md border-b border-sem-border p-8! flex flex-col items-center text-center relative overflow-hidden"
                                >
                                    <!-- Recording indicator -->
                                    <div
                                        v-if="activeCall && activeCall.is_recording"
                                        class="absolute top-4 right-4 z-20 flex items-center gap-1.5 px-2 py-1 bg-sem-danger/10 rounded-full border border-sem-danger/20"
                                    >
                                        <div class="size-2 bg-sem-danger rounded-full animate-pulse"></div>
                                        <span class="text-[10px] font-bold text-sem-danger uppercase tracking-wider"
                                            >Recording</span
                                        >
                                    </div>

                                    <div class="relative mb-8">
                                        <div
                                            class="size-32 mx-auto bg-sem-surface-muted rounded-full flex items-center justify-center border-4 border-sem-canvas shadow-2xl relative z-10"
                                            :class="{
                                                'ring-4 ring-sem-accent/20 animate-pulse':
                                                    activeCall && activeCall.status === 4,
                                            }"
                                        >
                                            <LxmfUserIcon
                                                :custom-image="(activeCall || lastCall)?.custom_image"
                                                :icon-name="
                                                    (activeCall || lastCall)?.remote_icon
                                                        ? (activeCall || lastCall).remote_icon.icon_name
                                                        : ''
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
                                            {{
                                                (activeCall || lastCall)?.remote_identity_name ||
                                                initiationTargetName ||
                                                $t("call.unknown")
                                            }}
                                        </h2>
                                        <div
                                            v-if="
                                                (activeCall || lastCall)?.remote_identity_hash || initiationTargetHash
                                            "
                                            class="text-xs font-mono text-sem-fg-muted tracking-wider"
                                        >
                                            {{
                                                formatDestinationHash(
                                                    (activeCall || lastCall)?.remote_identity_hash ||
                                                        initiationTargetHash
                                                )
                                            }}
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

                                    <!-- call status -->
                                    <div class="relative z-10 mb-8">
                                        <div
                                            class="px-4 py-2 bg-sem-surface-muted/50 rounded-2xl inline-block border border-sem-border"
                                        >
                                            <template v-if="wasDeclined">
                                                <span class="text-sem-danger font-bold text-sm">{{
                                                    $t("call.call_declined")
                                                }}</span>
                                            </template>
                                            <template v-else-if="isCallEnded">
                                                <span class="text-sem-fg-muted font-bold text-sm">{{
                                                    $t("call.call_ended")
                                                }}</span>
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
                                                        v-else-if="
                                                            activeCall &&
                                                            activeCall.is_incoming &&
                                                            activeCall.status === 4
                                                        "
                                                        class="text-sem-accent font-bold text-sm"
                                                        >{{ $t("call.incoming_call") }}</span
                                                    >
                                                    <span
                                                        v-else
                                                        class="text-sem-fg-muted font-bold text-sm flex items-center gap-2"
                                                    >
                                                        <span v-if="activeCall && activeCall.status === 0"
                                                            >Busy...</span
                                                        >
                                                        <span
                                                            v-else-if="activeCall && activeCall.status === 1"
                                                            class="text-sem-danger"
                                                            >Rejected</span
                                                        >
                                                        <span
                                                            v-else-if="activeCall && activeCall.status === 2"
                                                            class="animate-pulse"
                                                            >Calling...</span
                                                        >
                                                        <span v-else-if="activeCall && activeCall.status === 3"
                                                            >Available</span
                                                        >
                                                        <span
                                                            v-else-if="activeCall && activeCall.status === 4"
                                                            class="animate-pulse"
                                                            >Ringing...</span
                                                        >
                                                        <span v-else-if="activeCall && activeCall.status === 5">{{
                                                            $t("call.establishing_link")
                                                        }}</span>
                                                        <span
                                                            v-else-if="activeCall && activeCall.status === 6"
                                                            class="text-sem-success flex items-center gap-2"
                                                        >
                                                            <span
                                                                class="size-2 bg-sem-success rounded-full animate-ping"
                                                            ></span>
                                                            Connected
                                                        </span>
                                                        <span v-else-if="activeCall"
                                                            >Status: {{ activeCall.status }}</span
                                                        >
                                                    </span>

                                                    <!-- Duration -->
                                                    <div
                                                        v-if="activeCall && activeCall.status === 6 && elapsedTime"
                                                        class="text-xs font-mono text-sem-fg-muted mt-1"
                                                    >
                                                        {{ elapsedTime }}
                                                    </div>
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
                                                        {{
                                                            activeCall.is_half_duplex
                                                                ? $t("call.half_duplex")
                                                                : $t("call.full_duplex")
                                                        }}
                                                        <span v-if="activeCall.is_half_duplex">
                                                            ·
                                                            {{
                                                                localPttActive
                                                                    ? $t("call.ptt_transmitting")
                                                                    : $t("call.ptt_listening")
                                                            }}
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
                                        <div
                                            v-if="isCallEnded && callDuration"
                                            class="text-xs font-mono text-sem-fg-muted mt-2"
                                        >
                                            Duration: {{ callDuration }}
                                        </div>

                                        <!-- Play Voicemail Button -->
                                        <div v-if="isCallEnded && wasVoicemail" class="mt-6 animate-fade-in">
                                            <button
                                                type="button"
                                                class="px-6 py-3 rounded-full bg-sem-action-info hover:bg-sem-action-info-hover text-sem-action-info-text font-bold flex items-center gap-2 shadow-lg shadow-sem-accent/30 transition-all hover:scale-105"
                                                @click="playLatestVoicemail"
                                            >
                                                <MaterialDesignIcon
                                                    :icon-name="playingVoicemailId ? 'stop' : 'play'"
                                                    class="size-6"
                                                />
                                                <span>{{ playingVoicemailId ? "Stop" : "Play Voicemail" }}</span>
                                            </button>
                                        </div>
                                    </div>

                                    <!-- settings during connected call -->
                                    <div v-if="activeCall && activeCall.status === 6" class="w-full relative z-10 mb-8">
                                        <div class="flex flex-col gap-4">
                                            <select
                                                v-model="selectedAudioProfileId"
                                                class="input-field rounded-xl! py-2! shadow-xs"
                                                @change="switchAudioProfile(selectedAudioProfileId)"
                                            >
                                                <option
                                                    v-for="audioProfile in audioProfiles"
                                                    :key="audioProfile.id"
                                                    :value="audioProfile.id"
                                                >
                                                    {{ audioProfile.name }}
                                                </option>
                                            </select>

                                            <select
                                                v-model="selectedCallModeId"
                                                class="input-field rounded-xl! py-2! shadow-xs"
                                                @change="switchCallMode(selectedCallModeId)"
                                            >
                                                <option
                                                    v-for="callMode in callModes"
                                                    :key="callMode.id"
                                                    :value="callMode.id"
                                                >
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
                                                    :title="
                                                        isSpeakerMuted
                                                            ? $t('call.unmute_speaker')
                                                            : $t('call.mute_speaker')
                                                    "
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
                                                <span>{{
                                                    localPttActive
                                                        ? $t("call.ptt_transmitting")
                                                        : $t("call.ptt_hold_to_talk")
                                                }}</span>
                                            </button>
                                            <div
                                                v-if="isHalfDuplexCall"
                                                class="text-center text-[11px] text-sem-fg-muted"
                                            >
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

                                        <!-- hangup/decline call -->
                                        <button
                                            type="button"
                                            class="w-full flex items-center justify-center gap-2 rounded-2xl bg-sem-action-danger py-4 text-sm font-bold text-sem-action-danger-text shadow-xl shadow-sem-danger/20 hover:bg-sem-action-danger-hover transition-all duration-200"
                                            @click="hangupCall"
                                        >
                                            <MaterialDesignIcon icon-name="phone-hangup" class="size-5 rotate-135" />
                                            <span>{{
                                                activeCall && activeCall.is_incoming && activeCall.status === 4
                                                    ? $t("call.decline")
                                                    : $t("call.hangup")
                                            }}</span>
                                        </button>
                                    </div>
                                </div>
                            </div>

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
                                                    <!-- Suggestions Dropdown -->
                                                    <div
                                                        v-if="isCallInputFocused && newCallSuggestions.length > 0"
                                                        class="absolute z-50 left-0 right-0 mt-1 bg-sem-surface border border-sem-border rounded-xl shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200"
                                                    >
                                                        <div
                                                            v-for="(suggestion, index) in newCallSuggestions"
                                                            :key="suggestion.hash"
                                                            class="px-4 py-2.5 flex items-center gap-3 cursor-pointer transition-colors"
                                                            :class="[
                                                                index === selectedSuggestionIndex
                                                                    ? 'bg-sem-info/10 text-sem-info'
                                                                    : 'hover:bg-sem-surface-muted/50 text-sem-fg-muted',
                                                            ]"
                                                            @mousedown.prevent="selectSuggestion(suggestion)"
                                                        >
                                                            <div
                                                                class="shrink-0 size-8 rounded-full flex items-center justify-center text-xs"
                                                                :class="
                                                                    suggestion.type === 'contact'
                                                                        ? 'bg-sem-info/10 text-sem-info'
                                                                        : 'bg-sem-surface-muted text-sem-fg-muted'
                                                                "
                                                            >
                                                                <MaterialDesignIcon
                                                                    :icon-name="suggestion.icon"
                                                                    class="size-4"
                                                                />
                                                            </div>
                                                            <div class="flex-1 min-w-0">
                                                                <div class="text-sm font-bold truncate">
                                                                    {{ suggestion.name }}
                                                                </div>
                                                                <div
                                                                    class="text-[10px] font-mono opacity-50 truncate hover:text-sem-accent transition-colors cursor-copy"
                                                                    :title="suggestion.hash"
                                                                    @mousedown.stop="copyHash(suggestion.hash)"
                                                                >
                                                                    {{ formatDestinationHash(suggestion.hash) }}
                                                                </div>
                                                            </div>
                                                            <div
                                                                v-if="suggestion.type === 'contact'"
                                                                class="text-[10px] uppercase font-bold tracking-widest opacity-30"
                                                            >
                                                                Contact
                                                            </div>
                                                        </div>
                                                    </div>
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
                                                            :label="
                                                                isMeshChatXAndroid()
                                                                    ? 'Native Audio Bridge'
                                                                    : 'Web Audio Bridge'
                                                            "
                                                            @update:model-value="onToggleWebAudio"
                                                        />
                                                        <div class="text-xs text-sem-fg-muted px-1">
                                                            <template v-if="isMeshChatXAndroid()">
                                                                Always on for Android calls. Audio goes through the
                                                                phone's native mic and speaker (AudioRecord and
                                                                AudioTrack), never the WebView's browser microphone API.
                                                            </template>
                                                            <template v-else-if="webAudioBridgeRequired">
                                                                Required on this host (no LXST host audio device).
                                                                Browser mic and speaker are used for calls.
                                                            </template>
                                                            <template v-else>
                                                                Web audio bridge allows web/desktop-shell to hook into
                                                                LXST backend for passing microphone and audio streams to
                                                                active telephone calls.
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
                                                    <div
                                                        class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest px-1"
                                                    >
                                                        {{ $t("call.default_quality") }}
                                                    </div>
                                                    <select
                                                        v-if="config"
                                                        v-model="config.telephone_audio_profile_id"
                                                        class="input-field min-w-0 rounded-lg! border-sem-border! py-1! px-2! text-xs! ! lg:min-w-[120px]"
                                                        @change="
                                                            updateConfig({
                                                                telephone_audio_profile_id:
                                                                    config.telephone_audio_profile_id,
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
                                                    <div
                                                        class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest px-1"
                                                    >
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
                                                        <option
                                                            v-for="callMode in callModes"
                                                            :key="callMode.id"
                                                            :value="callMode.id"
                                                        >
                                                            {{ callMode.name }}
                                                        </option>
                                                    </select>
                                                </div>

                                                <!-- Web Audio Device Selection -->
                                                <div v-if="showWebAudioDeviceSelector" class="flex flex-col gap-2 mt-2">
                                                    <div class="flex flex-col gap-1">
                                                        <div
                                                            class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest px-1"
                                                        >
                                                            Microphone
                                                        </div>
                                                        <select
                                                            v-model="selectedAudioInputId"
                                                            class="input-field py-1! px-2! text-[10px]! rounded-lg! border-sem-border! ! min-w-[120px]"
                                                            @change="restartWebAudio"
                                                        >
                                                            <option
                                                                v-for="(d, idx) in audioInputDevices"
                                                                :key="d.deviceId || `in-${idx}`"
                                                                :value="d.deviceId"
                                                            >
                                                                {{ d.label || "Microphone" }}
                                                            </option>
                                                        </select>
                                                    </div>
                                                    <div class="flex flex-col gap-1">
                                                        <div
                                                            class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest px-1"
                                                        >
                                                            Speaker
                                                        </div>
                                                        <select
                                                            v-model="selectedAudioOutputId"
                                                            class="input-field py-1! px-2! text-[10px]! rounded-lg! border-sem-border! ! min-w-[120px]"
                                                            @change="restartWebAudio"
                                                        >
                                                            <option
                                                                v-for="(d, idx) in audioOutputDevices"
                                                                :key="d.deviceId || `out-${idx}`"
                                                                :value="d.deviceId"
                                                            >
                                                                {{ d.label || "Speaker" }}
                                                            </option>
                                                        </select>
                                                    </div>
                                                    <button
                                                        class="text-[10px] bg-sem-surface-muted text-sem-fg-muted py-1 rounded-lg font-bold uppercase tracking-wider hover:bg-sem-surface-raised transition-colors"
                                                        type="button"
                                                        @click="onRefreshAudioDevices"
                                                    >
                                                        Refresh Devices
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <!-- Call History -->
                            <div
                                v-if="callHistory.length > 0 && !activeCall && !isCallEnded"
                                class="space-y-4 max-w-3xl mx-auto w-full"
                            >
                                <div class="w-full border-b border-sem-border p-0! overflow-hidden">
                                    <div
                                        class="px-5 py-4 border-b border-sem-border flex flex-col gap-4 bg-transparent"
                                    >
                                        <div class="flex justify-between items-center">
                                            <div class="flex items-center gap-2">
                                                <div class="p-1.5 bg-sem-surface-muted/50 rounded-lg">
                                                    <MaterialDesignIcon
                                                        icon-name="history"
                                                        class="size-4 text-sem-fg-muted"
                                                    />
                                                </div>
                                                <h3
                                                    class="text-xs font-bold text-sem-fg-muted uppercase tracking-widest"
                                                >
                                                    Call History
                                                </h3>
                                            </div>
                                            <button
                                                type="button"
                                                class="text-[10px] text-sem-fg-muted hover:text-sem-danger font-bold uppercase tracking-wider transition-colors bg-sem-surface px-2 py-1 rounded-md border border-sem-border"
                                                @click="clearHistory"
                                            >
                                                {{ $t("app.clear_history") }}
                                            </button>
                                        </div>
                                        <SearchInput
                                            v-model="callHistorySearch"
                                            compact
                                            :placeholder="$t('call.search_history')"
                                            @input="onCallHistorySearchInput"
                                        />
                                    </div>
                                    <ul class="divide-y divide-sem-border">
                                        <li
                                            v-for="entry in callHistory"
                                            :key="entry.id"
                                            class="px-5 py-4 hover:bg-sem-info/10 transition-colors group"
                                        >
                                            <div class="flex items-center space-x-4">
                                                <div class="relative shrink-0">
                                                    <LxmfUserIcon
                                                        :custom-image="
                                                            entry.contact_image ||
                                                            getContactByHash(entry.remote_identity_hash)?.custom_image
                                                        "
                                                        :icon-name="
                                                            entry.remote_icon ? entry.remote_icon.icon_name : ''
                                                        "
                                                        :icon-foreground-colour="
                                                            entry.remote_icon ? entry.remote_icon.foreground_colour : ''
                                                        "
                                                        :icon-background-colour="
                                                            entry.remote_icon ? entry.remote_icon.background_colour : ''
                                                        "
                                                        icon-class="size-10"
                                                    />
                                                    <div
                                                        class="absolute -bottom-1 -right-1 bg-sem-surface rounded-full p-0.5 shadow-xs border border-sem-border shrink-0 flex items-center justify-center size-5"
                                                    >
                                                        <MaterialDesignIcon
                                                            :icon-name="
                                                                entry.is_incoming ? 'phone-incoming' : 'phone-outgoing'
                                                            "
                                                            :class="
                                                                entry.is_incoming
                                                                    ? 'text-sem-accent'
                                                                    : 'text-sem-success'
                                                            "
                                                            class="size-3"
                                                        />
                                                    </div>
                                                </div>

                                                <div class="flex-1 min-w-0">
                                                    <div class="flex items-center justify-between">
                                                        <div class="text-sm font-bold text-sem-fg truncate">
                                                            {{ entry.remote_identity_name || $t("call.unknown") }}
                                                        </div>
                                                        <div class="text-[10px] text-sem-fg-muted font-mono shrink-0">
                                                            {{
                                                                entry.timestamp
                                                                    ? formatDateTime(entry.timestamp * 1000)
                                                                    : ""
                                                            }}
                                                        </div>
                                                    </div>

                                                    <div class="flex items-center justify-between mt-0.5">
                                                        <div class="min-w-0">
                                                            <div
                                                                class="flex items-center gap-2 text-[10px] text-sem-fg-muted"
                                                            >
                                                                <span class="capitalize">{{ entry.status }}</span>
                                                                <span
                                                                    v-if="entry.duration_seconds > 0"
                                                                    class="text-sem-fg-muted"
                                                                    >•</span
                                                                >
                                                                <span v-if="entry.duration_seconds > 0">{{
                                                                    formatDuration(entry.duration_seconds)
                                                                }}</span>
                                                            </div>
                                                            <div
                                                                class="text-[10px] font-mono text-sem-fg-muted truncate mt-0.5 cursor-pointer hover:text-sem-accent transition-colors"
                                                                :title="
                                                                    entry.remote_telephony_hash ||
                                                                    entry.remote_destination_hash ||
                                                                    entry.remote_identity_hash
                                                                "
                                                                @click.stop="
                                                                    copyHash(
                                                                        entry.remote_telephony_hash ||
                                                                            entry.remote_destination_hash ||
                                                                            entry.remote_identity_hash
                                                                    )
                                                                "
                                                            >
                                                                {{
                                                                    formatDestinationHash(
                                                                        entry.remote_telephony_hash ||
                                                                            entry.remote_destination_hash ||
                                                                            entry.remote_identity_hash
                                                                    )
                                                                }}
                                                            </div>
                                                        </div>

                                                        <div
                                                            class="flex items-center gap-1.5 opacity-100 transition-opacity shrink-0 ml-4 lg:opacity-0 lg:group-hover:opacity-100"
                                                        >
                                                            <button
                                                                v-if="!entry.is_contact"
                                                                type="button"
                                                                class="p-1.5 rounded-lg text-sem-fg-muted hover:text-sem-accent hover:bg-sem-info/10 transition-all shrink-0"
                                                                title="Add to contacts"
                                                                @click="addContactFromHistory(entry)"
                                                            >
                                                                <MaterialDesignIcon
                                                                    icon-name="account-plus"
                                                                    class="size-4"
                                                                />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                class="p-1.5 rounded-lg text-sem-fg-muted hover:text-sem-danger hover:bg-sem-danger/10 transition-all shrink-0"
                                                                :title="$t('common.block')"
                                                                @click="blockIdentity(entry.remote_identity_hash)"
                                                            >
                                                                <MaterialDesignIcon
                                                                    icon-name="account-remove"
                                                                    class="size-4"
                                                                />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                class="p-1.5 rounded-lg text-sem-fg-muted hover:text-sem-accent hover:bg-sem-info/10 transition-all shrink-0"
                                                                :title="$t('contacts.send_message')"
                                                                @click="openMessageFromHistory(entry)"
                                                            >
                                                                <MaterialDesignIcon
                                                                    icon-name="message-text-outline"
                                                                    class="size-4"
                                                                />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                class="flex items-center gap-1.5 px-3 py-1 bg-sem-action-primary text-sem-action-primary-text rounded-lg text-[10px] font-bold hover:bg-sem-action-primary-hover transition-all shadow-md shadow-sem-action-primary/10 shrink-0"
                                                                @click="
                                                                    destinationHash =
                                                                        entry.remote_telephony_hash ||
                                                                        entry.remote_destination_hash ||
                                                                        entry.remote_identity_hash;
                                                                    activeTab = 'phone';
                                                                    $nextTick(() => call(destinationHash));
                                                                "
                                                            >
                                                                <MaterialDesignIcon icon-name="phone" class="size-3" />
                                                                {{ $t("call.call_back") }}
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </li>
                                    </ul>
                                    <div
                                        v-if="hasMoreCallHistory"
                                        class="p-4 border-t border-sem-border text-center bg-sem-surface-muted/30"
                                    >
                                        <button
                                            type="button"
                                            class="text-xs font-bold text-sem-accent hover:underline uppercase tracking-wider"
                                            @click="loadMoreCallHistory"
                                        >
                                            {{ $t("call.load_more") }}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </template>
                    </div>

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
                                <h3
                                    class="text-sm font-bold text-sem-fg uppercase tracking-wider mb-6 flex items-center gap-2"
                                >
                                    <MaterialDesignIcon icon-name="music" class="size-5 text-sem-accent" />
                                    {{ $t("call.ringtone_settings") }}
                                </h3>

                                <div class="space-y-6">
                                    <!-- Enabled Toggle & Volume -->
                                    <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                                        <div class="flex-1">
                                            <div class="flex items-center justify-between mb-1">
                                                <div class="text-sm font-semibold text-sem-fg">
                                                    {{ $t("call.enable_custom_ringtone") }}
                                                </div>
                                                <button
                                                    class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden"
                                                    :class="
                                                        config.custom_ringtone_enabled
                                                            ? 'bg-sem-action-primary'
                                                            : 'bg-sem-surface-muted'
                                                    "
                                                    @click="
                                                        config.custom_ringtone_enabled =
                                                            !config.custom_ringtone_enabled;
                                                        updateConfig({
                                                            custom_ringtone_enabled: config.custom_ringtone_enabled,
                                                        });
                                                    "
                                                >
                                                    <span
                                                        class="pointer-events-none inline-block h-5 w-5 transform rounded-full bg-sem-action-primary-text shadow-sm ring-0 transition duration-200 ease-in-out"
                                                        :class="
                                                            config.custom_ringtone_enabled
                                                                ? 'translate-x-5'
                                                                : 'translate-x-0'
                                                        "
                                                    ></span>
                                                </button>
                                            </div>
                                            <div class="text-xs text-sem-fg-muted">
                                                {{ $t("call.enable_custom_ringtone_description") }}
                                            </div>
                                        </div>

                                        <div class="flex-1 md:max-w-xs">
                                            <div class="flex items-center justify-between mb-2">
                                                <label
                                                    class="text-xs font-bold text-sem-fg-muted uppercase tracking-wider"
                                                >
                                                    {{ $t("call.ringtone_volume") }}
                                                </label>
                                                <span class="text-xs font-mono text-sem-fg-muted"
                                                    >{{ config.ringtone_volume }}%</span
                                                >
                                            </div>
                                            <input
                                                v-model.number="config.ringtone_volume"
                                                type="range"
                                                min="0"
                                                max="100"
                                                class="w-full h-1.5 bg-sem-surface-muted rounded-lg appearance-none cursor-pointer accent-sem-accent"
                                                @change="updateConfig({ ringtone_volume: config.ringtone_volume })"
                                            />
                                        </div>
                                    </div>

                                    <!-- Tone Generator Settings -->
                                    <div
                                        class="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pt-4 border-t border-sem-border/50"
                                    >
                                        <div class="flex-1">
                                            <div class="flex items-center justify-between mb-1">
                                                <div class="text-sm font-semibold text-sem-fg">Tone Generator</div>
                                                <button
                                                    class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden"
                                                    :class="
                                                        config.telephone_tone_generator_enabled
                                                            ? 'bg-sem-action-primary'
                                                            : 'bg-sem-surface-muted'
                                                    "
                                                    @click="
                                                        config.telephone_tone_generator_enabled =
                                                            !config.telephone_tone_generator_enabled;
                                                        updateConfig({
                                                            telephone_tone_generator_enabled:
                                                                config.telephone_tone_generator_enabled,
                                                        });
                                                    "
                                                >
                                                    <span
                                                        class="pointer-events-none inline-block h-5 w-5 transform rounded-full bg-sem-action-primary-text shadow-sm ring-0 transition duration-200 ease-in-out"
                                                        :class="
                                                            config.telephone_tone_generator_enabled
                                                                ? 'translate-x-5'
                                                                : 'translate-x-0'
                                                        "
                                                    ></span>
                                                </button>
                                            </div>
                                            <div class="text-xs text-sem-fg-muted">
                                                Play audio feedback during call dialing and disconnection.
                                            </div>
                                        </div>

                                        <div v-if="config.telephone_tone_generator_enabled" class="flex-1 md:max-w-xs">
                                            <div class="flex items-center justify-between mb-2">
                                                <label
                                                    class="text-xs font-bold text-sem-fg-muted uppercase tracking-wider"
                                                >
                                                    Tone Volume
                                                </label>
                                                <span class="text-xs font-mono text-sem-fg-muted"
                                                    >{{ config.telephone_tone_generator_volume }}%</span
                                                >
                                            </div>
                                            <input
                                                v-model.number="config.telephone_tone_generator_volume"
                                                type="range"
                                                min="0"
                                                max="100"
                                                class="w-full h-1.5 bg-sem-surface-muted rounded-lg appearance-none cursor-pointer accent-sem-accent"
                                                @change="
                                                    updateConfig({
                                                        telephone_tone_generator_volume:
                                                            config.telephone_tone_generator_volume,
                                                    })
                                                "
                                            />
                                        </div>
                                    </div>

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
                                            <label class="text-sm font-semibold text-sem-fg-muted">
                                                My Ringtones
                                            </label>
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
                                                    <div
                                                        v-if="editingRingtoneId === ringtone.id"
                                                        class="flex items-center gap-2"
                                                    >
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
                                                    <div
                                                        class="text-[10px] text-sem-fg-muted truncate"
                                                        :title="ringtone.filename"
                                                    >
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
                                                            isPlayingRingtone && playingRingtoneId === ringtone.id
                                                                ? 'Stop'
                                                                : 'Preview'
                                                        "
                                                        @click="playRingtonePreview(ringtone)"
                                                    >
                                                        <MaterialDesignIcon
                                                            :icon-name="
                                                                isPlayingRingtone && playingRingtoneId === ringtone.id
                                                                    ? 'stop'
                                                                    : 'play'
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
                                            <MaterialDesignIcon
                                                icon-name="music-off"
                                                class="size-8 text-sem-fg-muted mb-2"
                                            />
                                            <div class="text-xs text-sem-fg-muted">
                                                {{ $t("call.no_custom_ringtone_uploaded") }}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </template>
                        </div>
                    </div>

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
                                    <MaterialDesignIcon
                                        icon-name="microphone-off"
                                        class="size-12 text-sem-fg-muted mx-auto mb-2"
                                    />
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
                                                        >{{
                                                            formatDestinationHash(recording.remote_identity_hash)
                                                        }}</span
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
                                                                playingRecordingId === recording.id &&
                                                                playingSide === 'rx'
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
                                                                playingRecordingId === recording.id &&
                                                                playingSide === 'tx'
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
                </div>
            </div>
        </div>

        <!-- Contact Modal -->
        <div
            v-if="isContactModalOpen"
            class="fixed inset-0 z-150 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs transition-opacity"
            @click.self="isContactModalOpen = false"
        >
            <div
                class="w-full max-w-lg bg-sem-surface rounded-3xl shadow-2xl overflow-hidden transform transition-all scale-100"
            >
                <div
                    class="px-6 py-5 border-b border-sem-border flex items-center justify-between bg-sem-surface-muted/50 dark:bg-sem-surface/50"
                >
                    <div class="flex items-center gap-3">
                        <div class="p-2 bg-sem-info/10 text-sem-accent rounded-xl">
                            <MaterialDesignIcon icon-name="account-plus" class="size-6" />
                        </div>
                        <h3 class="text-xl font-bold text-sem-fg tracking-tight">
                            {{ editingContact ? $t("call.edit_contact") : $t("call.add_contact") }}
                        </h3>
                    </div>
                    <button
                        type="button"
                        class="p-2 text-sem-fg-muted hover:text-sem-fg-muted hover:text-sem-fg hover:bg-sem-surface-muted rounded-full transition-all"
                        @click="isContactModalOpen = false"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-6" />
                    </button>
                </div>

                <div class="p-6 space-y-6">
                    <div class="space-y-4">
                        <div class="flex flex-col items-center justify-center pb-4">
                            <div class="relative group">
                                <div
                                    class="size-24 rounded-full overflow-hidden bg-sem-surface-muted border-2 border-dashed border-sem-border flex items-center justify-center"
                                >
                                    <img
                                        v-if="contactForm.custom_image"
                                        :src="contactForm.custom_image"
                                        class="w-full h-full object-cover"
                                    />
                                    <MaterialDesignIcon
                                        v-else
                                        icon-name="camera-plus"
                                        class="size-8 text-sem-fg-muted"
                                    />
                                </div>
                                <button
                                    type="button"
                                    class="absolute inset-0 flex items-center justify-center bg-black/40 text-white opacity-0 group-hover:opacity-100 transition-opacity rounded-full"
                                    @click="contactImageInput?.click?.()"
                                >
                                    <span class="text-xs font-bold">{{
                                        contactForm.custom_image ? "Change" : "Upload"
                                    }}</span>
                                </button>
                                <button
                                    v-if="contactForm.custom_image"
                                    type="button"
                                    class="absolute -top-1 -right-1 p-1 bg-sem-action-danger text-sem-action-danger-text rounded-full shadow-lg hover:bg-sem-action-danger-hover transition-colors"
                                    @click="contactForm.custom_image = null"
                                >
                                    <MaterialDesignIcon icon-name="close" class="size-3" />
                                </button>
                            </div>
                            <input
                                ref="contactImageInput"
                                type="file"
                                class="hidden"
                                accept="image/*"
                                @change="onContactImageChange"
                            />
                            <p class="text-[10px] text-sem-fg-muted mt-2 uppercase font-bold tracking-widest">
                                Profile Image
                            </p>
                        </div>
                        <div>
                            <label
                                class="block text-xs font-bold text-sem-fg-muted uppercase tracking-wider mb-1.5 ml-1"
                            >
                                {{ $t("call.contact_name") }}
                            </label>
                            <input
                                v-model="contactForm.name"
                                type="text"
                                class="input-field"
                                placeholder="e.g. John Doe"
                            />
                        </div>
                        <div>
                            <label
                                class="block text-xs font-bold text-sem-fg-muted uppercase tracking-wider mb-1.5 ml-1"
                            >
                                {{ $t("call.identity_hash") }}
                            </label>
                            <input
                                v-model="contactForm.remote_identity_hash"
                                type="text"
                                class="input-field font-mono text-sm"
                                placeholder="e.g. a39610c89d18bb48c73e429582423c24"
                            />
                        </div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label
                                    class="block text-xs font-bold text-sem-fg-muted uppercase tracking-wider mb-1.5 ml-1"
                                >
                                    {{ $t("app.lxmf_address") }}
                                </label>
                                <input
                                    v-model="contactForm.lxmf_address"
                                    type="text"
                                    class="input-field font-mono text-xs"
                                    :placeholder="$t('common.optional')"
                                />
                            </div>
                            <div>
                                <label
                                    class="block text-xs font-bold text-sem-fg-muted uppercase tracking-wider mb-1.5 ml-1"
                                >
                                    {{ $t("identities.lxst_address") }}
                                </label>
                                <input
                                    v-model="contactForm.lxst_address"
                                    type="text"
                                    class="input-field font-mono text-xs"
                                    :placeholder="$t('common.optional')"
                                />
                            </div>
                        </div>
                        <div>
                            <label
                                class="block text-xs font-bold text-sem-fg-muted uppercase tracking-wider mb-1.5 ml-1"
                            >
                                {{ $t("call.preferred_ringtone") }}
                            </label>
                            <select v-model="contactForm.preferred_ringtone_id" class="input-field">
                                <option :value="null">{{ $t("call.default_global_setting") }}</option>
                                <option :value="-1">{{ $t("call.random") }}</option>
                                <optgroup :label="$t('call.uploaded_ringtones')">
                                    <option v-for="rt in ringtones" :key="rt.id" :value="rt.id">
                                        {{ rt.display_name }}
                                    </option>
                                </optgroup>
                            </select>
                        </div>
                    </div>

                    <div class="flex gap-3 mt-8">
                        <button
                            type="button"
                            class="flex-1 px-6 py-3 rounded-2xl bg-sem-surface-muted text-sem-fg-muted font-bold hover:bg-sem-surface-muted hover:bg-sem-surface-muted transition-all active:scale-95"
                            @click="isContactModalOpen = false"
                        >
                            {{ $t("common.cancel") }}
                        </button>
                        <button
                            type="button"
                            class="flex-2 px-6 py-3 rounded-2xl bg-sem-action-primary text-sem-action-primary-text font-bold shadow-lg shadow-sem-action-primary/20 hover:bg-sem-action-primary-hover transition-all active:scale-95"
                            @click="saveContact(contactForm)"
                        >
                            {{ $t("call.save_contact") }}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { useNetworkStore } from "../../js/stores/networkStore";
import { useConfigStore } from "../../js/stores/configStore";
import { useUnreadStore } from "../../js/stores/unreadStore";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import * as announcesApi from "../../js/api/announces.js";
import * as telephoneApi from "../../js/api/telephone.js";
import Utils from "../../js/Utils";
import Compressor from "compressorjs";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SearchInput from "../SearchInput.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";
import Toggle from "../forms/Toggle.vue";
import ToastUtils from "../../js/ToastUtils";
import DialogUtils from "../../js/DialogUtils";
import {
    WEB_AUDIO_MIC_TOAST_KEY,
    classifyGetUserMediaError,
    isBraveBrowser,
    isMeshChatXAndroid as detectMeshChatXAndroid,
    promptMicrophoneAccess,
    queryMicrophonePermissionState,
} from "../../js/webAudioMicPermission";
import { useCallAudioDevices } from "../../js/call/useCallAudioDevices.js";
import { ensureAudioContextRunning } from "../../js/audioContextUtils.js";
import { createLinearResampler } from "../../js/telephonePcmResampler.js";
import { opusFrameSamples, schedulePlaybackTime } from "../../js/telephonePlaybackScheduler.js";
import RingtoneEditor from "./audio/RingtoneEditor.vue";
import CallPhonebookTab from "./tabs/CallPhonebookTab.vue";
import CallContactsTab from "./tabs/CallContactsTab.vue";
import CallVoicemailTab from "./tabs/CallVoicemailTab.vue";
import CallTabBar from "./tabs/CallTabBar.vue";
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick, getCurrentInstance } from "vue";

// Keep this as a same-origin static asset URL so strict CSP can load it.
const telephonePcmCaptureWorkletUrl = "/assets/js/telephone-pcm-capture.worklet.js";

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
let _webAudioStartGen = 0;
let _audioAttachRetries = 0;
let _playbackNextTime = 0;
let _remoteAudioDestCtx = null;
let _remoteAudioSinkId = null;
let webAudioFrameMs = 20;

const ringtoneUpload = ref(null);
const contactImageInput = ref(null);
const callAudioVisualizer = ref(null);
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

function startStatusPollInterval() {
    if (statusInterval) {
        clearInterval(statusInterval);
        statusInterval = null;
    }
    const statusMs = useNetworkStore().liveTransportReady ? 15000 : callNeedsFastPolling.value ? 1000 : 5000;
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
function formatDestinationHash(hash) {
    return Utils.formatDestinationHash(hash);
}
function formatBytes(bytes) {
    return Utils.formatBytes(bytes || 0);
}
function formatNumber(value) {
    return Utils.formatNumber(value || 0);
}
function formatBitrate(bps) {
    const rate = Number(bps) || 0;
    if (rate < 1000) return `${Math.round(rate)} bps`;
    if (rate < 1000000) return `${(rate / 1000).toFixed(1)} kbps`;
    return `${(rate / 1000000).toFixed(2)} Mbps`;
}
function formatDateTime(timestamp) {
    return Utils.convertUnixMillisToLocalDateTimeString(timestamp);
}
function formatTimeAgo(datetimeString) {
    return Utils.formatTimeAgo(datetimeString);
}
function formatDuration(seconds) {
    return Utils.formatMinutesSeconds(seconds);
}
function capturePeakLevel(samples) {
    if (!samples || samples.length === 0) return 0;
    let peak = 0;
    for (let i = 0; i < samples.length; i += 1) {
        const value = Math.abs(samples[i]);
        if (value > peak) peak = value;
    }
    return peak;
}
function extractInt16Samples(payload) {
    if (!payload) return null;
    if (payload instanceof ArrayBuffer) {
        // Int16Array throws on an odd byteLength; drop the trailing
        // byte instead of crashing the frame handler.
        return new Int16Array(payload, 0, payload.byteLength >> 1);
    }
    if (ArrayBuffer.isView(payload)) {
        const byteLengthEven = Math.floor(payload.byteLength / 2) * 2;
        return new Int16Array(payload.buffer, payload.byteOffset, byteLengthEven / 2);
    }
    return null;
}
function computeSignalLevel(samples, scale = 1) {
    if (!samples || samples.length === 0) return 0;
    let peak = 0;
    let sumSq = 0;
    for (let i = 0; i < samples.length; i += 1) {
        const value = Math.abs(samples[i]) / scale;
        if (value > peak) peak = value;
        sumSq += value * value;
    }
    const rms = Math.sqrt(sumSq / samples.length);
    const boosted = Math.max(peak * 0.8, rms * 2.4);
    return normalizeAudioLevel(boosted);
}
function normalizeAudioLevel(level) {
    if (!Number.isFinite(level)) return 0;
    const normalized = level > 1 && level <= 100 ? level / 100 : level;
    return Math.max(0, Math.min(1, normalized));
}
function disableAudioVisualizer() {
    visualizerEnabled.value = false;
    stopAudioVisualizer();
}
function updateVisualizerFromCallStats(newCall, oldCall) {
    if (!newCall || newCall.status !== 6) {
        prevCallTxBytes.value = 0;
        prevCallRxBytes.value = 0;
        localAudioTarget.value = 0;
        remoteAudioTarget.value = 0;
        return;
    }

    // Real PCM levels are preferred, and this is a fallback when bridge/native
    // audio telemetry is unavailable but link stats are present.
    if (audioWs.value || useAndroidNativeTelephone.value) {
        prevCallTxBytes.value = Number(newCall.tx_bytes || 0);
        prevCallRxBytes.value = Number(newCall.rx_bytes || 0);
        return;
    }

    const tx = Number(newCall.tx_bytes || 0);
    const rx = Number(newCall.rx_bytes || 0);
    const prevTx = oldCall && oldCall.hash === newCall.hash ? prevCallTxBytes.value : tx;
    const prevRx = oldCall && oldCall.hash === newCall.hash ? prevCallRxBytes.value : rx;
    const txDelta = Math.max(0, tx - prevTx);
    const rxDelta = Math.max(0, rx - prevRx);

    // Convert byte deltas to subtle activity levels with soft cap.
    const txLevel = normalizeAudioLevel(Math.log10(1 + txDelta) / 2.8);
    const rxLevel = normalizeAudioLevel(Math.log10(1 + rxDelta) / 2.8);
    localAudioTarget.value = Math.max(localAudioTarget.value, txLevel);
    remoteAudioTarget.value = Math.max(remoteAudioTarget.value, rxLevel);
    localAudioLevel.value = Math.max(localAudioLevel.value, localAudioTarget.value);
    remoteAudioLevel.value = Math.max(remoteAudioLevel.value, remoteAudioTarget.value);

    prevCallTxBytes.value = tx;
    prevCallRxBytes.value = rx;
}
function resizeAudioVisualizerCanvas(canvas) {
    if (!canvas) return false;
    const cssWidth = Math.max(160, Math.floor(canvas.clientWidth || 256));
    const cssHeight = Math.max(56, Math.floor(canvas.clientHeight || 72));
    const dpr = Math.max(1, Number(window.devicePixelRatio) || 1);
    const targetWidth = Math.floor(cssWidth * dpr);
    const targetHeight = Math.floor(cssHeight * dpr);
    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
    }
    return true;
}
function startAudioVisualizer() {
    if (!visualizerEnabled.value || visualizerRafId.value) {
        return;
    }
    if (typeof window.requestAnimationFrame !== "function" || typeof window.cancelAnimationFrame !== "function") {
        disableAudioVisualizer();
        return;
    }
    const canvas = callAudioVisualizer.value;
    if (!canvas || typeof canvas.getContext !== "function") {
        return;
    }
    if (!resizeAudioVisualizerCanvas(canvas)) {
        disableAudioVisualizer();
        return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
        disableAudioVisualizer();
        return;
    }

    const loop = () => {
        const currentCanvas = callAudioVisualizer.value;
        if (!currentCanvas || typeof currentCanvas.getContext !== "function") {
            stopAudioVisualizer();
            return;
        }
        if (!resizeAudioVisualizerCanvas(currentCanvas)) {
            disableAudioVisualizer();
            return;
        }
        const currentCtx = currentCanvas.getContext("2d");
        if (!currentCtx) {
            disableAudioVisualizer();
            return;
        }

        const width = currentCanvas.width;
        const height = currentCanvas.height;
        const centerY = height / 2;
        visualizerPhase.value += 0.065;
        localAudioTarget.value *= 0.985;
        remoteAudioTarget.value *= 0.985;
        localAudioLevel.value = Math.max(localAudioLevel.value * 0.965, localAudioTarget.value);
        remoteAudioLevel.value = Math.max(remoteAudioLevel.value * 0.965, remoteAudioTarget.value);

        currentCtx.clearRect(0, 0, width, height);
        currentCtx.fillStyle = "rgba(10, 12, 18, 0.9)";
        currentCtx.fillRect(0, 0, width, height);

        currentCtx.strokeStyle = "rgba(156, 163, 175, 0.22)";
        currentCtx.lineWidth = 1;
        currentCtx.beginPath();
        currentCtx.moveTo(0, centerY);
        currentCtx.lineTo(width, centerY);
        currentCtx.stroke();

        const drawWave = (level, color, phaseOffset, direction) => {
            const clampedLevel = normalizeAudioLevel(level);
            if (clampedLevel < 0.003) {
                return;
            }
            const amp = clampedLevel * (height * 0.4);
            currentCtx.beginPath();
            currentCtx.strokeStyle = color;
            currentCtx.lineWidth = 2;
            const step = 4;
            for (let x = 0; x <= width; x += step) {
                const t = (x / width) * Math.PI * 6 + visualizerPhase.value + phaseOffset;
                const envelope = 0.5 + 0.5 * Math.sin((x / width) * Math.PI);
                const y = centerY + direction * Math.sin(t) * amp * envelope;
                if (x === 0) {
                    currentCtx.moveTo(x, y);
                } else {
                    currentCtx.lineTo(x, y);
                }
            }
            currentCtx.stroke();
        };

        drawWave(localAudioLevel.value, "rgba(34, 211, 238, 0.95)", 0, -1);
        drawWave(remoteAudioLevel.value, "rgba(167, 139, 250, 0.95)", Math.PI / 2, 1);

        visualizerRafId.value = window.requestAnimationFrame(loop);
    };

    visualizerRafId.value = window.requestAnimationFrame(loop);
}
function stopAudioVisualizer() {
    if (visualizerRafId.value) {
        window.cancelAnimationFrame(visualizerRafId.value);
        visualizerRafId.value = null;
    }
    localAudioLevel.value = 0;
    remoteAudioLevel.value = 0;
    localAudioTarget.value = 0;
    remoteAudioTarget.value = 0;
}
function isMeshChatXAndroid() {
    return detectMeshChatXAndroid();
}
function getAudioContextConstructor() {
    return window.AudioContext || window.webkitAudioContext || null;
}
async function disableWebAudioBridgeWithError(errorKey, error, stage = "unknown") {
    logWebAudioFailure(stage, error);
    ToastUtils.error(t(errorKey), 5000, WEB_AUDIO_MIC_TOAST_KEY);
    // On Android / headless hosts the backend forces web audio. Permanently
    // clearing the config flag just creates a retry/toast loop.
    if (!isMeshChatXAndroid() && !webAudioBridgeRequired.value) {
        if (config.value) {
            config.value.telephone_web_audio_enabled = false;
        }
        try {
            await updateConfig({ telephone_web_audio_enabled: false });
        } catch (updateError) {
            logWebAudioFailure("disable-config-update", updateError);
        }
    }
    stopWebAudio();
}
async function ensureWebAudio(webAudioStatus) {
    if (webAudioStatus && typeof webAudioStatus.required === "boolean") {
        webAudioBridgeRequired.value = webAudioStatus.required;
    }
    if (!webAudioStatus?.enabled) {
        stopWebAudio();
        return;
    }
    // Do not start web audio during voicemail
    if (activeCall.value?.is_voicemail) {
        stopWebAudio();
        return;
    }
    if (activeCall.value && webAudioStatus.enabled) {
        audioFrameMs.value = webAudioStatus.frame_ms || 60;
        await startWebAudio();
    } else {
        stopWebAudio();
    }
}
async function onToggleWebAudio(newVal) {
    if (!config.value) return;
    if (webAudioBridgeRequired.value && !newVal) {
        return;
    }
    const previousValue = config.value.telephone_web_audio_enabled;
    config.value.telephone_web_audio_enabled = newVal;
    try {
        if (newVal) {
            const permitted = await requestAudioPermission();
            if (!permitted) {
                config.value.telephone_web_audio_enabled = false;
                await updateConfig({ telephone_web_audio_enabled: false });
                return;
            }
        }
        await updateConfig({ telephone_web_audio_enabled: newVal });
        if (newVal) {
            if (activeCall.value) {
                await startWebAudio();
            }
        } else {
            stopWebAudio();
        }
    } catch {
        // revert on failure
        config.value.telephone_web_audio_enabled = previousValue;
    }
}
async function restartWebAudio() {
    webAudioStartBlocked.value = false;
    stopWebAudio();
    await startWebAudio();
}
// A startWebAudio() attempt goes stale once stopWebAudio() ran while
// an await was in flight (call ended, bridge disabled, device
// restart, or unmount) or the call went away. stopWebAudio() bumps
// _webAudioStartGen to invalidate the in-flight attempt.
function _isWebAudioStartStale(startGen) {
    return startGen !== (_webAudioStartGen || 0) || !activeCall.value;
}
async function startWebAudio() {
    if (!activeCall.value) {
        return;
    }
    if (isMeshChatXAndroid()) {
        stopWebAudio();
        if (!window.MeshChatXAndroid || typeof window.MeshChatXAndroid.startTelephoneNativeAudio !== "function") {
            await disableWebAudioBridgeWithError(
                "call.web_audio_not_available",
                new Error("Native audio bridge not linked"),
                "start-android-missing"
            );
            return;
        }
        const telMic = window.MeshChatXAndroid.isTelephoneNativeAudioAvailable;
        const micOk =
            typeof telMic === "function" ? telMic() : window.MeshChatXAndroid.isNativePcmAudioAvailable?.() === true;
        if (!micOk) {
            await disableWebAudioBridgeWithError(
                "call.microphone_permission_denied",
                new Error("RECORD_AUDIO not granted"),
                "start-android-perm"
            );
            return;
        }
        const ret = window.MeshChatXAndroid.startTelephoneNativeAudio();
        if (ret !== "ok") {
            await disableWebAudioBridgeWithError(
                "call.web_audio_not_available",
                new Error(String(ret || "native start")),
                "start-android"
            );
            return;
        }
        _bindAndroidNativeTelephone();
        useAndroidNativeTelephone.value = true;
        return;
    }
    if (audioWs.value && audioWs.value.readyState === WebSocket.OPEN) {
        try {
            audioWs.value.send(JSON.stringify({ type: "attach" }));
        } catch {
            // ignore
        }
        await ensureAudioContextRunning(audioCtx.value);
        return;
    }
    if (audioWs.value) {
        stopWebAudio();
    }
    if (webAudioStartInFlight.value || webAudioStartBlocked.value) {
        return;
    }
    webAudioStartInFlight.value = true;
    const startGen = _webAudioStartGen || 0;
    try {
        if (typeof window !== "undefined" && window.isSecureContext === false) {
            webAudioStartBlocked.value = true;
            await disableWebAudioBridgeWithError(
                "call.microphone_insecure_context",
                new Error("insecure context"),
                "start-preflight-insecure"
            );
            return;
        }
        const mediaDevices = getMediaDevicesApi();
        if (!mediaDevices) {
            webAudioStartBlocked.value = true;
            await disableWebAudioBridgeWithError(
                "call.web_audio_not_available",
                new Error("navigator.mediaDevices is unavailable"),
                "start-preflight-media-devices"
            );
            return;
        }
        // First capture must be unconstrained. enumerateDevices before
        // permission can lock onto Brave farbling ids and skip the prompt.
        selectedAudioInputId.value = "__meshchat_default_in__";
        const stream = await getUserMediaWithMicFallback(mediaDevices);
        if (_isWebAudioStartStale(startGen)) {
            // Call ended, web audio stopped, or the page unmounted
            // while the permission prompt was open — do not
            // resurrect the mic pipeline.
            try {
                stream.getTracks().forEach((track) => track.stop());
            } catch {
                // ignore
            }
            stopWebAudio();
            return;
        }
        audioStream.value = stream;
        webAudioMicReady.value = true;
        webAudioStartBlocked.value = false;
        await refreshAudioDevices();
        if (_isWebAudioStartStale(startGen)) {
            stopWebAudio();
            return;
        }

        if (!audioCtx.value) {
            const AudioContextCtor = getAudioContextConstructor();
            if (!AudioContextCtor) {
                throw new Error("AudioContext is unavailable");
            }
            try {
                audioCtx.value = new AudioContextCtor({ sampleRate: 48000 });
            } catch {
                audioCtx.value = new AudioContextCtor();
            }
        }

        await ensureAudioContextRunning(audioCtx.value);
        if (_isWebAudioStartStale(startGen)) {
            stopWebAudio();
            return;
        }

        const source = audioCtx.value.createMediaStreamSource(stream);
        audioSourceNode.value = source;
        let captureInput = source;

        // Lightweight mic cleanup stage before PCM capture:
        // - High-pass removes low rumble/fan hum.
        // - Compressor smooths sudden peaks and lifts speech intelligibility.
        if (
            typeof audioCtx.value.createBiquadFilter === "function" &&
            typeof audioCtx.value.createDynamicsCompressor === "function"
        ) {
            try {
                const highpass = audioCtx.value.createBiquadFilter();
                highpass.type = "highpass";
                highpass.frequency.value = 120;
                highpass.Q.value = 0.707;

                const compressor = audioCtx.value.createDynamicsCompressor();
                compressor.threshold.value = -45;
                compressor.knee.value = 30;
                compressor.ratio.value = 3;
                compressor.attack.value = 0.003;
                compressor.release.value = 0.25;

                source.connect(highpass);
                highpass.connect(compressor);
                captureInput = compressor;
                audioNoiseHighpass.value = highpass;
                audioNoiseCompressor.value = compressor;
            } catch (filterErr) {
                logWebAudioFailure("telephone-noise-filter", filterErr);
            }
        }
        const wsProtocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        const url = `${wsProtocol}//${window.location.host}/ws/telephone/audio`;

        const sendMicPcmToWs = (arrayBuffer) => {
            if (!audioWs.value || audioWs.value.readyState !== WebSocket.OPEN) {
                return;
            }
            // Real-time audio cannot usefully queue deep; on a stalled
            // network drop frames rather than grow bufferedAmount
            // without bound (~96 KB/s at 48 kHz/16-bit).
            if (audioWs.value.bufferedAmount > 256 * 1024) {
                return;
            }
            if (arrayBuffer && arrayBuffer.byteLength > 0) {
                audioWs.value.send(arrayBuffer);
            }
        };

        const floatChannelToInt16PcmBuffer = (ch0) => {
            const pcm = new Int16Array(ch0.length);
            for (let i = 0; i < ch0.length; i += 1) {
                const s = ch0[i];
                pcm[i] = Math.max(-1, Math.min(1, s)) * 0x7fff;
            }
            return pcm.buffer;
        };

        let micTapNode = null;

        if (
            globalThis.isSecureContext !== false &&
            audioCtx.value.audioWorklet &&
            typeof audioCtx.value.audioWorklet.addModule === "function"
        ) {
            try {
                await audioCtx.value.audioWorklet.addModule(telephonePcmCaptureWorkletUrl);
                if (_isWebAudioStartStale(startGen)) {
                    stopWebAudio();
                    return;
                }
                const processor = new AudioWorkletNode(audioCtx.value, "telephone-pcm-capture", {
                    numberOfInputs: 1,
                    numberOfOutputs: 1,
                    channelCount: 1,
                    processorOptions: {
                        frameSamples: opusFrameSamples(webAudioFrameMs || 20, 48000),
                    },
                });
                processor.port.onmessage = (event) => {
                    const pcmBuffer = event.data;
                    sendMicPcmToWs(pcmBuffer);
                    const samples = extractInt16Samples(pcmBuffer);
                    if (samples && samples.length > 0) {
                        const level = computeSignalLevel(samples, 0x7fff);
                        localAudioTarget.value = Math.max(localAudioTarget.value, level);
                        localAudioLevel.value = Math.max(localAudioLevel.value, localAudioTarget.value);
                    }
                };
                captureInput.connect(processor);
                audioWorkletNode.value = processor;
                micTapNode = processor;
            } catch (workletErr) {
                logWebAudioFailure("telephone-worklet-add", workletErr);
            }
        }

        if (!micTapNode) {
            if (typeof audioCtx.value.createScriptProcessor !== "function") {
                await disableWebAudioBridgeWithError(
                    "call.web_audio_not_available",
                    new Error("AudioWorklet and ScriptProcessor capture are unavailable"),
                    "start-preflight-audio-capture"
                );
                return;
            }
            try {
                const scriptNode = audioCtx.value.createScriptProcessor(4096, 1, 1);
                const scriptResampler = createLinearResampler(audioCtx.value.sampleRate || 48000, 48000);
                scriptNode.onaudioprocess = (e) => {
                    const ch0 = e.inputBuffer.getChannelData(0);
                    if (!ch0 || ch0.length === 0) {
                        return;
                    }
                    const level = computeSignalLevel(ch0, 1);
                    localAudioTarget.value = Math.max(localAudioTarget.value, level);
                    localAudioLevel.value = Math.max(localAudioLevel.value, localAudioTarget.value);
                    sendMicPcmToWs(floatChannelToInt16PcmBuffer(scriptResampler.process(ch0)));
                };
                captureInput.connect(scriptNode);
                audioProcessor.value = scriptNode;
                micTapNode = scriptNode;
            } catch (scriptErr) {
                await disableWebAudioBridgeWithError(
                    "call.web_audio_not_available",
                    scriptErr,
                    "start-preflight-script-processor"
                );
                return;
            }
        }

        const silentGain = audioCtx.value.createGain();
        silentGain.gain.value = 0;
        audioSilentGain.value = silentGain;
        micTapNode.connect(silentGain);
        silentGain.connect(audioCtx.value.destination);

        const ws = new WebSocket(url);
        ws.binaryType = "arraybuffer";
        ws.onopen = () => {
            ws.send(JSON.stringify({ type: "attach" }));
        };
        ws.onmessage = (event) => {
            if (typeof event.data === "string") {
                try {
                    const msg = JSON.parse(event.data);
                    if (msg.type === "web_audio.ready") {
                        webAudioFrameMs = msg.frame_ms;
                        if (audioWorkletNode.value) {
                            audioWorkletNode.value.port.postMessage({
                                frameSamples: opusFrameSamples(msg.frame_ms, 48000),
                            });
                        }
                    }
                    if (msg.type === "error") {
                        const errMsg = typeof msg.message === "string" ? msg.message : "";
                        if (errMsg.includes("Web audio is disabled in config")) {
                            if (!webAudioBridgeRequired.value && config.value) {
                                config.value.telephone_web_audio_enabled = false;
                            }
                            stopWebAudio();
                            return;
                        }
                        logWebAudioFailure("ws-server-error", new Error(msg.message || "unknown"));
                        if (
                            activeCall.value &&
                            typeof msg.message === "string" &&
                            msg.message.includes("No active call")
                        ) {
                            // Cap attach retries — an ended call whose
                            // ws stayed open would otherwise retry at
                            // ~6.6 req/sec forever.
                            _audioAttachRetries = (_audioAttachRetries || 0) + 1;
                            if (_audioAttachRetries > 100) {
                                return;
                            }
                            window.setTimeout(() => {
                                try {
                                    if (audioWs.value && audioWs.value.readyState === WebSocket.OPEN) {
                                        audioWs.value.send(JSON.stringify({ type: "attach" }));
                                    }
                                } catch {
                                    // ignore
                                }
                            }, 150);
                        } else {
                            _audioAttachRetries = 0;
                        }
                    }
                } catch {
                    // ignore non-json
                }
                return;
            }
            playRemotePcm(event.data);
        };
        ws.onerror = () => {
            stopWebAudio();
        };
        ws.onclose = () => {
            stopWebAudio();
        };
        audioWs.value = ws;
        refreshAudioDevices();
    } catch (err) {
        webAudioStartBlocked.value = true;
        const permissionState = await queryMicrophonePermissionState();
        const errorKey = classifyGetUserMediaError(err, {
            permissionState,
            isBrave: isBraveBrowser(),
        });
        await disableWebAudioBridgeWithError(errorKey, err, "start-catch");
    } finally {
        webAudioStartInFlight.value = false;
    }
}
async function onRefreshAudioDevices() {
    const permitted = await requestAudioPermission();
    if (!permitted || !activeCall.value || !webAudioBridgeEnabled.value) {
        return;
    }
    await restartWebAudio();
}
async function requestAudioPermission() {
    try {
        if (isMeshChatXAndroid()) {
            const tel = window.MeshChatXAndroid?.isTelephoneNativeAudioAvailable;
            if (typeof tel === "function" && tel()) {
                webAudioMicReady.value = true;
                webAudioStartBlocked.value = false;
                return true;
            }
            if (window.MeshChatXAndroid?.isNativePcmAudioAvailable?.()) {
                webAudioMicReady.value = true;
                webAudioStartBlocked.value = false;
                return true;
            }
        }
        if (typeof window !== "undefined" && window.isSecureContext === false) {
            ToastUtils.error(t("call.microphone_insecure_context"), 5000, WEB_AUDIO_MIC_TOAST_KEY);
            return false;
        }
        const mediaDevices = getMediaDevicesApi();
        if (!mediaDevices) {
            throw new Error("navigator.mediaDevices is unavailable");
        }
        // Wide-open { audio: true } is what opens the permission dialog.
        // Do not follow a failed probe with processing constraints.
        selectedAudioInputId.value = "__meshchat_default_in__";
        await promptMicrophoneAccess(mediaDevices);
        webAudioMicReady.value = true;
        webAudioStartBlocked.value = false;
        await refreshAudioDevices();
        return true;
    } catch (e) {
        logWebAudioFailure("request-permission", e);
        webAudioStartBlocked.value = true;
        const errorKey = await resolveMissingMicErrorKey(e);
        ToastUtils.error(t(errorKey), 5000, WEB_AUDIO_MIC_TOAST_KEY);
        return false;
    }
}
async function resolveMissingMicErrorKey(error) {
    const permissionState = await queryMicrophonePermissionState();
    if (error) {
        return classifyGetUserMediaError(error, {
            permissionState,
            isBrave: isBraveBrowser(),
        });
    }
    if (permissionState === "denied") {
        return "call.microphone_permission_denied";
    }
    if (permissionState === "prompt") {
        return isBraveBrowser() ? "call.microphone_prompt_blocked" : "call.microphone_permission_needed";
    }
    return isBraveBrowser() ? "call.microphone_prompt_blocked" : "call.no_audio_input_found";
}
function playRemotePcm(arrayBuffer) {
    if (!audioCtx.value || !arrayBuffer) {
        return;
    }
    const pcm = extractInt16Samples(arrayBuffer);
    if (!pcm) return;
    if (pcm.length === 0) return;
    const remoteLevel = computeSignalLevel(pcm, 0x7fff);
    remoteAudioTarget.value = Math.max(remoteAudioTarget.value, remoteLevel);
    remoteAudioLevel.value = Math.max(remoteAudioLevel.value, remoteAudioTarget.value);
    const floatBuf = new Float32Array(pcm.length);
    for (let i = 0; i < pcm.length; i += 1) {
        floatBuf[i] = pcm[i] / 0x7fff;
    }
    const audioBuffer = audioCtx.value.createBuffer(1, floatBuf.length, 48000);
    audioBuffer.copyToChannel(floatBuf, 0);
    const bufferSource = audioCtx.value.createBufferSource();
    bufferSource.buffer = audioBuffer;
    const schedule = schedulePlaybackTime(_playbackNextTime || 0, audioCtx.value.currentTime, audioBuffer.duration);
    _playbackNextTime = schedule.nextTime;
    if (schedule.dropped) {
        return;
    }
    const sinkId = selectedAudioOutputId.value;
    const useSetSinkId = sinkId && sinkId !== "__meshchat_default_out__" && "setSinkId" in HTMLMediaElement.prototype;
    if (useSetSinkId) {
        if (!remoteAudioEl.value) {
            remoteAudioEl.value = new Audio();
            remoteAudioEl.value.autoplay = true;
        }
        // Reuse one MediaStreamAudioDestinationNode for the element.
        // Building a fresh node and re-pointing srcObject on every
        // PCM frame (~16/s) makes the output crackle.
        if (!remoteAudioDest.value || _remoteAudioDestCtx !== audioCtx.value) {
            remoteAudioDest.value = audioCtx.value.createMediaStreamDestination();
            _remoteAudioDestCtx = audioCtx.value;
            remoteAudioEl.value.srcObject = remoteAudioDest.value.stream;
            _remoteAudioSinkId = null;
        }
        if (_remoteAudioSinkId !== sinkId) {
            _remoteAudioSinkId = sinkId;
            remoteAudioEl.value.setSinkId(sinkId).catch((err) => console.warn("setSinkId failed", err));
        }
        bufferSource.connect(remoteAudioDest.value);
        bufferSource.start(schedule.startAt);
    } else {
        bufferSource.connect(audioCtx.value.destination);
        bufferSource.start(schedule.startAt);
    }
}
function _bindAndroidNativeTelephone() {
    _unbindAndroidNativeTelephone();
    androidNativeTelephoneListener.value = (ev) => {
        const d = ev && ev.detail;
        if (d && d.kind === "levels") {
            localAudioTarget.value = Math.max(localAudioTarget.value, normalizeAudioLevel(d.tx_level));
            remoteAudioTarget.value = Math.max(remoteAudioTarget.value, normalizeAudioLevel(d.rx_level));
            localAudioLevel.value = Math.max(localAudioLevel.value, localAudioTarget.value);
            remoteAudioLevel.value = Math.max(remoteAudioLevel.value, remoteAudioTarget.value);
            return;
        }
        if (d && d.kind === "error" && d.detail) {
            logWebAudioFailure("android-native", new Error(String(d.sub || d.detail || "error")));
        }
    };
    window.addEventListener("meshchatx-native-telephone-audio", androidNativeTelephoneListener.value);
}
function _unbindAndroidNativeTelephone() {
    if (androidNativeTelephoneListener.value) {
        window.removeEventListener("meshchatx-native-telephone-audio", androidNativeTelephoneListener.value);
        androidNativeTelephoneListener.value = null;
    }
}
function stopWebAudio() {
    // Invalidate any in-flight startWebAudio() so it cannot rebuild
    // the mic/WS pipeline after teardown (call end, unmount, restart).
    _webAudioStartGen = (_webAudioStartGen || 0) + 1;
    _audioAttachRetries = 0;
    if (useAndroidNativeTelephone.value) {
        _unbindAndroidNativeTelephone();
        useAndroidNativeTelephone.value = false;
        try {
            if (window.MeshChatXAndroid?.stopTelephoneNativeAudio) {
                window.MeshChatXAndroid.stopTelephoneNativeAudio();
            }
        } catch (e) {
            logWebAudioFailure("android-native-stop", e);
        }
    }
    const ws = audioWs.value;
    audioWs.value = null;
    _playbackNextTime = 0;
    webAudioFrameMs = 20;
    if (ws) {
        try {
            ws.onopen = null;
            ws.onmessage = null;
            ws.onerror = null;
            ws.onclose = null;
            ws.close();
        } catch {
            // ignore
        }
    }
    if (audioSourceNode.value) {
        try {
            audioSourceNode.value.disconnect();
        } catch {
            // ignore
        }
        audioSourceNode.value = null;
    }
    if (audioNoiseHighpass.value) {
        try {
            audioNoiseHighpass.value.disconnect();
        } catch {
            // ignore
        }
        audioNoiseHighpass.value = null;
    }
    if (audioNoiseCompressor.value) {
        try {
            audioNoiseCompressor.value.disconnect();
        } catch {
            // ignore
        }
        audioNoiseCompressor.value = null;
    }
    if (audioProcessor.value) {
        try {
            audioProcessor.value.disconnect();
        } catch {
            // ignore
        }
        audioProcessor.value = null;
    }
    if (audioWorkletNode.value) {
        try {
            audioWorkletNode.value.port.onmessage = null;
        } catch {
            // ignore
        }
        try {
            audioWorkletNode.value.disconnect();
        } catch {
            // ignore
        }
        audioWorkletNode.value = null;
    }
    if (audioStream.value) {
        audioStream.value.getTracks().forEach((t) => t.stop());
        audioStream.value = null;
    }
    if (remoteAudioEl.value) {
        remoteAudioEl.value.srcObject = null;
        remoteAudioEl.value = null;
    }
    remoteAudioDest.value = null;
    _remoteAudioDestCtx = null;
    _remoteAudioSinkId = null;
    if (audioSilentGain.value) {
        try {
            audioSilentGain.value.disconnect();
        } catch {
            // ignore
        }
        audioSilentGain.value = null;
    }
    if (audioCtx.value && audioCtx.value.state !== "closed" && typeof audioCtx.value.close === "function") {
        audioCtx.value.close().catch(() => {
            // ignore
        });
    }
    audioCtx.value = null;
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
async function getStatus() {
    try {
        const response = await window.api.get(apiPath("/telephone/status"));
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

        if (response.data.web_audio) {
            await ensureWebAudio(response.data.web_audio);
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
        } else if (!endedTimeout.value) {
            // If no call and no ended state timeout active, ensure everything is reset
            isCallEnded.value = false;
            wasDeclined.value = false;
            wasVoicemail.value = false;
            lastCall.value = null;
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
async function markMissedCallsViewed() {
    try {
        await window.api.post(apiPath("/telephone/missed-calls/mark-viewed"));
        useUnreadStore().missedCallsCount = 0;
    } catch (e) {
        console.error(e);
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
async function getVoicemailStatus() {
    try {
        const response = await window.api.get(apiPath("/telephone/voicemail/status"));
        voicemailStatus.value = response.data;
    } catch (e) {
        console.log(e);
    }
}
async function getRingtoneStatus() {
    try {
        const response = await window.api.get(apiPath("/telephone/ringtones/status"));
        ringtoneStatus.value = response.data;
    } catch (e) {
        console.log(e);
    }
}
async function getRingtones() {
    try {
        const response = await window.api.get(apiPath("/telephone/ringtones"));
        ringtones.value = response.data;
    } catch (e) {
        console.error("Failed to get ringtones:", e);
    }
}
async function deleteRingtone(ringtone) {
    if (!(await DialogUtils.confirm(t("common.delete_confirm")))) return;
    try {
        await window.api.delete(apiPath(`/telephone/ringtones/${ringtone.id}`));
        ToastUtils.success(t("call.ringtone_deleted"));
        await getRingtones();
        await getRingtoneStatus();
    } catch (e) {
        console.error(e);
        ToastUtils.error(t("call.failed_to_delete_ringtone"));
    }
}
async function setPrimaryRingtone(ringtone) {
    try {
        await window.api.patch(apiPath(`/telephone/ringtones/${ringtone.id}`), {
            is_primary: true,
        });
        ToastUtils.success(t("call.primary_ringtone_set"));
        await getRingtones();
        await getRingtoneStatus();
    } catch (e) {
        console.error(e);
        ToastUtils.error(t("call.failed_to_set_primary_ringtone"));
    }
}
function startEditingRingtone(ringtone) {
    editingRingtoneId.value = ringtone.id;
    editingRingtoneName.value = ringtone.display_name;
}
async function saveRingtoneName() {
    try {
        await window.api.patch(apiPath(`/telephone/ringtones/${editingRingtoneId.value}`), {
            display_name: editingRingtoneName.value,
        });
        editingRingtoneId.value = null;
        await getRingtones();
    } catch (e) {
        console.error(e);
        ToastUtils.error(t("call.failed_to_update_ringtone_name"));
    }
}
async function uploadRingtone(event) {
    const file = event.target.files[0];
    if (!file) return;

    isUploadingRingtone.value = true;
    const formData = new FormData();
    formData.append("file", file);

    try {
        await telephoneApi.uploadRingtones(formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        });
        ToastUtils.success(t("call.ringtone_uploaded_successfully"));
        await getRingtones();
        await getRingtoneStatus();
    } catch (e) {
        console.error(e);
        ToastUtils.error(e.response?.data?.message || t("call.failed_to_upload_ringtone"));
    } finally {
        isUploadingRingtone.value = false;
        event.target.value = "";
    }
}
async function playRingtonePreview(ringtone) {
    if (isPlayingRingtone.value && playingRingtoneId.value === ringtone.id) {
        audioPlayer.value.pause();
        isPlayingRingtone.value = false;
        playingRingtoneId.value = null;
        return;
    }

    if (audioPlayer.value) {
        audioPlayer.value.pause();
    }

    playingRingtoneId.value = ringtone.id;
    audioPlayer.value = new Audio(apiPath(`/telephone/ringtones/${ringtone.id}/audio`));
    if (config.value?.ringtone_volume !== undefined) {
        audioPlayer.value.volume = config.value.ringtone_volume / 100.0;
    }
    audioPlayer.value.onended = () => {
        isPlayingRingtone.value = false;
        playingRingtoneId.value = null;
    };

    try {
        await audioPlayer.value.play();
        isPlayingRingtone.value = true;
    } catch (e) {
        console.error(e);
        ToastUtils.error(t("call.failed_to_play_ringtone"));
    }
}
function openRingtoneEditor(ringtone) {
    editingRingtoneForAudio.value = ringtone;
    isRingtoneEditorOpen.value = true;
}
function onPhonebookCall(hash) {
    destinationHash.value = hash;
    activeTab.value = "phone";
    nextTick(() => call(hash));
}
function onRingtoneSaved() {
    getRingtones();
    getRingtoneStatus();
}
async function getVoicemails() {
    try {
        const response = await telephoneApi.listVoicemails({
            params: { search: voicemailSearch.value },
        });
        voicemails.value = response.data.voicemails || [];
        unreadVoicemailsCount.value = response.data.unread_count || 0;
    } catch (e) {
        console.log(e);
    }
}
function onVoicemailSearchInput() {
    debounceSearch("voicemail", () => getVoicemails(), 300);
}
function onVoicemailPatchConfig(patch) {
    if (!config.value || !patch) return;
    Object.assign(config.value, patch);
}
function onVoicemailUpdateConfig(patch) {
    if (!config.value || !patch) return;
    Object.assign(config.value, patch);
    updateConfig(patch);
}
function onVoicemailSaveAndGenerate() {
    if (!config.value) return;
    updateConfig({ voicemail_greeting: config.value.voicemail_greeting });
    generateGreeting();
}
function getContactByHash(hash) {
    if (!hash) return null;
    return contacts.value.find((c) => c.remote_identity_hash === hash);
}
async function getContacts() {
    try {
        const response = await telephoneApi.listContacts({
            params: { search: contactsSearch.value },
        });
        contacts.value = response.data.contacts || (Array.isArray(response.data) ? response.data : []);
        hydrateContactVisuals();
    } catch (e) {
        console.log(e);
    }
}
function onContactsSearchInput() {
    debounceSearch("contacts", () => getContacts(), 300);
}
function hydrateContactVisuals() {
    const map = {};
    contacts.value.forEach((c) => {
        if (!c) return;
        const image = c.custom_image;
        const keys = [c.remote_identity_hash, c.lxmf_address, c.lxst_address].filter(Boolean);
        keys.forEach((k) => {
            map[k] = image;
        });
    });

    const applyImage = (target) => {
        if (!target) return;
        const key = target.remote_identity_hash || target.remote_destination_hash || target.remote_telephony_hash;
        if (key && map[key]) {
            target.custom_image = map[key];
        }
    };

    applyImage(activeCall.value);
    applyImage(lastCall.value);

    if (Array.isArray(callHistory.value) && callHistory.value.length > 0) {
        callHistory.value = callHistory.value.map((entry) => {
            const key = entry.remote_identity_hash || entry.remote_destination_hash || entry.remote_telephony_hash;
            if (key && map[key]) {
                return { ...entry, contact_image: map[key] };
            }
            return entry;
        });
    }
}
function openAddContactModal() {
    editingContact.value = null;
    contactForm.value = {
        name: "",
        remote_identity_hash: "",
        lxmf_address: "",
        lxst_address: "",
        preferred_ringtone_id: null,
        custom_image: null,
    };
    isContactModalOpen.value = true;
}
function openEditContactModal(contact) {
    editingContact.value = contact;
    contactForm.value = {
        id: contact.id,
        name: contact.name,
        remote_identity_hash: contact.remote_identity_hash,
        lxmf_address: contact.lxmf_address || "",
        lxst_address: contact.lxst_address || "",
        preferred_ringtone_id: contact.preferred_ringtone_id,
        custom_image: contact.custom_image,
    };
    isContactModalOpen.value = true;
}
async function saveContact(contact) {
    if (!contact.name || !contact.remote_identity_hash) {
        ToastUtils.error(t("call.name_and_hash_required"));
        return;
    }
    try {
        if (contact.id) {
            // if editing and image was cleared, let backend know
            if (editingContact.value && editingContact.value.custom_image && !contact.custom_image) {
                contact.clear_image = true;
            }
            await window.api.patch(apiPath(`/telephone/contacts/${contact.id}`), contact);
            ToastUtils.success(t("call.contact_updated"));
        } else {
            await window.api.post(apiPath("/telephone/contacts"), contact);
            ToastUtils.success(t("call.contact_added"));
        }
        isContactModalOpen.value = false;
        getContacts();
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("call.failed_to_save_contact"));
    }
}
async function deleteContact(contactId) {
    if (!(await DialogUtils.confirm(t("call.delete_contact_confirm")))) return;
    try {
        await window.api.delete(apiPath(`/telephone/contacts/${contactId}`));
        ToastUtils.success(t("call.contact_deleted"));
        getContacts();
    } catch {
        ToastUtils.error(t("call.failed_to_delete_contact"));
    }
}
function onContactImageChange(event) {
    const file = event.target.files[0];
    if (!file) return;

    new Compressor(file, {
        maxWidth: 256,
        maxHeight: 256,
        quality: 0.7,
        mimeType: "image/webp",
        success: (result) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                contactForm.value.custom_image = e.target.result;
            };
            reader.readAsDataURL(result);
        },
        error: (err) => {
            ToastUtils.error(err.message);
        },
    });
    event.target.value = "";
}
async function copyHash(hash) {
    try {
        await navigator.clipboard.writeText(hash);
        ToastUtils.success(t("call.hash_copied"));
    } catch (e) {
        console.error(e);
        ToastUtils.error(t("call.failed_to_copy_hash"));
    }
}
async function generateGreeting() {
    isGeneratingGreeting.value = true;
    try {
        await window.api.post(apiPath("/telephone/voicemail/generate-greeting"));
        ToastUtils.success(t("call.greeting_generated_successfully"));
        await getVoicemailStatus();
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("call.failed_to_generate_greeting"));
    } finally {
        isGeneratingGreeting.value = false;
    }
}
async function uploadGreeting(event) {
    const file = event.target.files[0];
    if (!file) return;

    isUploadingGreeting.value = true;
    const formData = new FormData();
    formData.append("file", file);

    try {
        await telephoneApi.uploadVoicemailGreeting(formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        });
        ToastUtils.success(t("call.greeting_uploaded_successfully"));
        await getVoicemailStatus();
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("call.failed_to_upload_greeting"));
    } finally {
        isUploadingGreeting.value = false;
        event.target.value = "";
    }
}
async function deleteGreeting() {
    if (!(await DialogUtils.confirm(t("call.delete_greeting_confirm")))) return;

    try {
        await window.api.delete(apiPath("/telephone/voicemail/greeting"));
        ToastUtils.success(t("call.greeting_deleted"));
        await getVoicemailStatus();
    } catch {
        ToastUtils.error(t("call.failed_to_delete_greeting"));
    }
}
async function startRecordingGreetingMic() {
    try {
        await window.api.post(apiPath("/telephone/voicemail/greeting/record/start"));
        await getVoicemailStatus();
    } catch {
        ToastUtils.error(t("call.failed_to_start_recording_greeting"));
    }
}
async function stopRecordingGreetingMic() {
    try {
        await window.api.post(apiPath("/telephone/voicemail/greeting/record/stop"));
        await getVoicemailStatus();
        ToastUtils.success(t("call.greeting_recorded_from_mic"));
    } catch {
        ToastUtils.error(t("call.failed_to_stop_recording_greeting"));
    }
}
async function playVoicemail(voicemail) {
    if (playingVoicemailId.value === voicemail.id) {
        if (audioPlayer.value) {
            audioPlayer.value.pause();
        }
        playingVoicemailId.value = null;
        return;
    }

    if (audioPlayer.value) {
        audioPlayer.value.pause();
    }

    playingVoicemailId.value = voicemail.id;
    audioPlayer.value = new Audio(apiPath(`/telephone/voicemails/${voicemail.id}/audio`));

    audioPlayer.value.addEventListener("error", (e) => {
        console.error("Audio player error:", e);
        ToastUtils.error(t("call.failed_to_play_voicemail") || "Failed to load voicemail audio");
        playingVoicemailId.value = null;
        audioPlayer.value = null;
    });

    audioPlayer.value.onended = () => {
        playingVoicemailId.value = null;
    };

    try {
        await audioPlayer.value.play();
    } catch (e) {
        console.error("Audio play failed:", e);
        playingVoicemailId.value = null;
    }

    markVoicemailAsRead(voicemail);
}
async function markVoicemailAsRead(voicemail) {
    if (!voicemail.is_read) {
        try {
            await window.api.post(apiPath(`/telephone/voicemails/${voicemail.id}/read`));
            voicemail.is_read = 1;
            unreadVoicemailsCount.value = Math.max(0, unreadVoicemailsCount.value - 1);
        } catch (e) {
            console.error(e);
        }
    }
}
function playLatestVoicemail() {
    if (voicemails.value.length > 0) {
        playVoicemail(voicemails.value[0]);
    }
}
async function deleteVoicemail(voicemailId) {
    try {
        await window.api.delete(apiPath(`/telephone/voicemails/${voicemailId}`));
        getVoicemails();
        ToastUtils.success(t("call.voicemail_deleted"));
    } catch {
        ToastUtils.error(t("call.failed_to_delete_voicemail"));
    }
}
async function getRecordings() {
    try {
        const response = await telephoneApi.listRecordings({
            params: { search: recordingSearch.value },
        });
        recordings.value = response.data.recordings || [];
    } catch (e) {
        console.error("Failed to get recordings:", e);
    }
}
function onRecordingSearchInput() {
    debounceSearch("recordings", () => getRecordings(), 500);
}
async function playRecording(recording, side) {
    if (playingRecordingId.value === recording.id && playingSide.value === side) {
        if (audioPlayer.value) {
            audioPlayer.value.pause();
        }
        playingRecordingId.value = null;
        playingSide.value = null;
        return;
    }

    if (audioPlayer.value) {
        audioPlayer.value.pause();
    }

    playingRecordingId.value = recording.id;
    playingSide.value = side;
    audioPlayer.value = new Audio(apiPath(`/telephone/recordings/${recording.id}/audio/${side}`));

    audioPlayer.value.onended = () => {
        playingRecordingId.value = null;
        playingSide.value = null;
        audioPlayer.value = null;
    };

    try {
        await audioPlayer.value.play();
    } catch (e) {
        console.error("Failed to play recording:", e);
        ToastUtils.error(t("call.failed_to_load_recording"));
        playingRecordingId.value = null;
        playingSide.value = null;
    }
}
async function deleteRecording(recordingId) {
    if (!(await DialogUtils.confirm(t("call.delete_recording_confirm")))) return;
    try {
        await window.api.delete(apiPath(`/telephone/recordings/${recordingId}`));
        getRecordings();
        ToastUtils.success(t("call.recording_deleted"));
    } catch {
        ToastUtils.error(t("call.failed_to_delete_recording"));
    }
}
async function playGreeting() {
    if (isPlayingGreeting.value) {
        audioPlayer.value.pause();
        isPlayingGreeting.value = false;
        return;
    }

    if (audioPlayer.value) {
        audioPlayer.value.pause();
    }

    isPlayingGreeting.value = true;
    audioPlayer.value = new Audio(apiPath("/telephone/voicemail/greeting/audio"));
    audioPlayer.value.play().catch(() => {
        ToastUtils.error(t("call.no_greeting_audio_found"));
        isPlayingGreeting.value = false;
    });
    audioPlayer.value.onended = () => {
        isPlayingGreeting.value = false;
    };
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

    try {
        if (webAudioBridgeEnabled.value) {
            await requestAudioPermission();
        }
        await window.api.post(apiPath(`/telephone/call/${hashToCall}`));
    } catch (e) {
        initiationStatus.value = null;
        ToastUtils.error(e.response?.data?.message || t("call.failed_to_initiate_call"));
    }
}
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
function isEditableEventTarget(target) {
    if (!target || !(target instanceof Element)) return false;
    const tag = (target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return true;
    return Boolean(target.isContentEditable);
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

const webAudioBridgeEnabled = computed(() => {
    return Boolean(webAudioBridgeRequired.value || config.value?.telephone_web_audio_enabled);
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
    markMissedCallsViewed();

    GlobalEmitter.on(EMITTER_EVENTS.TELEPHONE_HISTORY_UPDATED, getHistory);
    GlobalEmitter.on(EMITTER_EVENTS.TELEPHONE_HISTORY_UPDATED, getVoicemails);
    GlobalEmitter.on(EMITTER_EVENTS.TELEPHONE_HISTORY_UPDATED, markMissedCallsViewed);
    GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);

    startStatusPollInterval();
    _liveTransportReadyWatch = watch(
        () => useNetworkStore().liveTransportReady,
        () => {
            startStatusPollInterval();
        }
    );

    // poll for history/voicemails less frequently
    historyInterval = setInterval(() => {
        if (typeof document !== "undefined" && document.visibilityState === "hidden") {
            return;
        }
        getHistory();
        getVoicemails();
        getRecordings();
        getContacts();
        getDiscovery();
    }, 10000);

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
    GlobalEmitter.off(EMITTER_EVENTS.TELEPHONE_HISTORY_UPDATED, getHistory);
    GlobalEmitter.off(EMITTER_EVENTS.TELEPHONE_HISTORY_UPDATED, getVoicemails);
    GlobalEmitter.off(EMITTER_EVENTS.TELEPHONE_HISTORY_UPDATED, markMissedCallsViewed);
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
