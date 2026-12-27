// SPDX-License-Identifier: 0BSD

import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import GlobalEmitter from "../../js/GlobalEmitter";
import DesktopUtils from "../../js/DesktopUtils";
import { beginLatest, isLatest } from "../../js/idlePower.js";
import { useUnreadStore } from "../../js/stores/unreadStore";

export function useAppShellTelephony(options = {}) {
    const {
        activeCall,
        shellRunning,
        startShellPollIntervals,
        config,
        toneGenerator,
        voicemailStatus,
        initiationStatus,
        initiationTargetHash,
        initiationTargetName,
        wasDeclined,
        isCallEnded,
        lastCall,
        endedTimeout,
        isCallWindowOpen,
        route,
        ringtonePlayer,
        ringtoneAutoplayBlocked,
        isFetchingRingtone,
        isMicMuting,
        isSpeakerMuting,
        propagationNodeStatus,
        userInitiatedPropagationSync,
        telephoneFlight,
    } = options;

    async function updatePropagationNodeStatus() {
        try {
            const response = await window.api.get(apiPath("/lxmf/propagation-node/status"));
            propagationNodeStatus.value = response.data.propagation_node_status;
            const state = propagationNodeStatus.value?.state;
            if (
                userInitiatedPropagationSync.value &&
                state &&
                ![
                    "path_requested",
                    "link_establishing",
                    "link_established",
                    "request_sent",
                    "receiving",
                    "response_received",
                ].includes(state)
            ) {
                userInitiatedPropagationSync.value = false;
            }
        } catch {
            // do nothing on error
        }
    }

    async function updateRingtonePlayer() {
        // Stop current player if any
        if (ringtonePlayer.value) {
            ringtonePlayer.value.pause();
            ringtonePlayer.value = null;
        }
        if (config.value?.custom_ringtone_enabled) {
            try {
                const response = await window.api.get(apiPath("/telephone/ringtones/status"));
                const status = response.data;
                if (status.has_custom_ringtone && status.id) {
                    ringtonePlayer.value = new Audio(apiPath(`/telephone/ringtones/${status.id}/audio`));
                    ringtonePlayer.value.loop = true;
                    if (status.volume !== undefined) {
                        ringtonePlayer.value.volume = status.volume;
                    }
                }
            } catch (e) {
                console.error("Failed to update ringtone player:", e);
            }
        }
    }

    function playRingtone() {
        if (!ringtonePlayer.value || ringtoneAutoplayBlocked.value) {
            return;
        }
        if (ringtonePlayer.value.paused) {
            ringtonePlayer.value.play().catch((e) => {
                if (e?.name === "NotAllowedError") {
                    // Browser autoplay policy blocked playback until user gesture.
                    // Stop retry spam. We retry once user interacts again.
                    ringtoneAutoplayBlocked.value = true;
                    return;
                }
                console.warn("Failed to play custom ringtone:", e);
            });
        }
    }

    function stopRingtone() {
        if (ringtonePlayer.value) {
            try {
                ringtonePlayer.value.pause();
                ringtonePlayer.value.currentTime = 0;
            } catch {
                // ignore errors during pause
            }
        }
    }

    async function updateTelephoneStatus(options = {}) {
        if (!telephoneFlight._telephoneLatest) {
            telephoneFlight._telephoneLatest = {
                seq: 0,
            };
        }
        const seq = beginLatest(telephoneFlight._telephoneLatest);
        try {
            // fetch status
            const response = await window.api.get(apiPath("/telephone/status"));
            if (!isLatest(telephoneFlight._telephoneLatest, seq)) {
                return;
            }
            const oldCall = activeCall.value;
            const newCall = response.data.active_call;

            // update ui
            activeCall.value = newCall;
            const callPresenceChanged = (oldCall != null) !== (newCall != null);
            if (callPresenceChanged && shellRunning.value) {
                startShellPollIntervals();
            }
            if (activeCall.value) {
                toneGenerator.value.stop();
            }
            voicemailStatus.value = response.data.voicemail;
            initiationStatus.value = response.data.initiation_status;
            initiationTargetHash.value = response.data.initiation_target_hash;
            initiationTargetName.value = response.data.initiation_target_name;
            useUnreadStore().missedCallsCount = response.data?.missed_calls_unread_count ?? 0;

            // Update call ended state if needed
            const justEnded = oldCall != null && activeCall.value == null;
            const forceHistory = options.forceHistoryRefresh === true;
            if (justEnded || forceHistory) {
                if (justEnded) {
                    lastCall.value = oldCall;
                    if (config.value?.telephone_tone_generator_enabled) {
                        toneGenerator.value.setVolume(config.value.telephone_tone_generator_volume);
                        toneGenerator.value.playBusyTone();
                    }
                }

                // Trigger history refresh
                GlobalEmitter.emit(EMITTER_EVENTS.TELEPHONE_HISTORY_UPDATED);
                if (justEnded && !wasDeclined.value) {
                    isCallEnded.value = true;
                }
                if (justEnded) {
                    if (endedTimeout.value) clearTimeout(endedTimeout.value);
                    endedTimeout.value = setTimeout(() => {
                        isCallEnded.value = false;
                        wasDeclined.value = false;
                        lastCall.value = null;
                    }, 5000);
                }
            }

            // Handle outgoing ringback tone
            if (initiationStatus.value === "Ringing...") {
                if (config.value?.telephone_tone_generator_enabled) {
                    toneGenerator.value.setVolume(config.value.telephone_tone_generator_volume);
                    toneGenerator.value.playRingback();
                }
            } else if (!initiationStatus.value && !activeCall.value && !isCallEnded.value) {
                // Only stop if we're not ringing, in a call, or just finished a call (busy tone playing)
                toneGenerator.value.stop();
            }

            // Handle power management for calls
            if (DesktopUtils.isDesktop()) {
                if (activeCall.value) {
                    window.desktop.setPowerSaveBlocker(true);
                } else if (!initiationStatus.value) {
                    window.desktop.setPowerSaveBlocker(false);
                }
            }

            // Handle opening call in separate window if enabled
            if (
                (activeCall.value || initiationStatus.value) &&
                config.value?.desktop_open_calls_in_separate_window &&
                DesktopUtils.isDesktop()
            ) {
                if (!isCallWindowOpen.value && !route.meta.isPopout) {
                    isCallWindowOpen.value = true;
                    window.open("/call.html", "MeshChatXCallWindow", "width=600,height=800,noopener");
                }
            } else {
                isCallWindowOpen.value = false;
            }

            // Handle ringtone (only for incoming ringing)
            if (activeCall.value?.status === 4 && activeCall.value?.is_incoming) {
                // Call is ringing
                if (!ringtonePlayer.value && config.value?.custom_ringtone_enabled && !isFetchingRingtone.value) {
                    isFetchingRingtone.value = true;
                    try {
                        const caller_hash = activeCall.value.remote_identity_hash;
                        const ringResponse = await window.api.get(
                            apiPath(`/telephone/ringtones/status?caller_hash=${caller_hash}`)
                        );
                        const status = ringResponse.data;
                        if (status.has_custom_ringtone && status.id) {
                            // Double check if we still need to play it (call might have ended during await)
                            if (activeCall.value?.status === 4) {
                                // Stop any existing player just in case
                                stopRingtone();
                                ringtonePlayer.value = new Audio(apiPath(`/telephone/ringtones/${status.id}/audio`));
                                ringtonePlayer.value.loop = true;
                                if (status.volume !== undefined) {
                                    ringtonePlayer.value.volume = status.volume;
                                }
                                playRingtone();
                            }
                        }
                    } finally {
                        isFetchingRingtone.value = false;
                    }
                } else if (ringtonePlayer.value && activeCall.value?.status === 4) {
                    playRingtone();
                }
            } else {
                // Not ringing
                if (ringtonePlayer.value) {
                    stopRingtone();
                    ringtonePlayer.value = null;
                }
            }

            // Preserve local mute state if we're currently toggling
            if (newCall && oldCall) {
                newCall.is_mic_muted = oldCall.is_mic_muted;
                newCall.is_speaker_muted = oldCall.is_speaker_muted;
            }

            // If call just ended, show ended state for a few seconds
            if (justEnded) {
                // Handled above
            } else if (activeCall.value != null) {
                // if a new call starts, clear ended state
                isCallEnded.value = false;
                wasDeclined.value = false;
                lastCall.value = null;
                if (endedTimeout.value) clearTimeout(endedTimeout.value);
            } else if (!endedTimeout.value) {
                // If no call and no ended state timeout active, ensure everything is reset
                isCallEnded.value = false;
                wasDeclined.value = false;
                lastCall.value = null;
            }
        } catch {
            // do nothing on error
        }
    }

    function onOverlayHangup() {
        if (activeCall.value && activeCall.value.is_incoming && activeCall.value.status === 4) {
            wasDeclined.value = true;
        }
    }

    function onToggleMic(isMuted) {
        isMicMuting.value = true;
        if (activeCall.value) {
            activeCall.value.is_mic_muted = isMuted;
        }
        setTimeout(() => {
            isMicMuting.value = false;
        }, 2000);
    }

    function onToggleSpeaker(isMuted) {
        isSpeakerMuting.value = true;
        if (activeCall.value) {
            activeCall.value.is_speaker_muted = isMuted;
        }
        setTimeout(() => {
            isSpeakerMuting.value = false;
        }, 2000);
    }

    return {
        updatePropagationNodeStatus,
        updateRingtonePlayer,
        playRingtone,
        stopRingtone,
        updateTelephoneStatus,
        onOverlayHangup,
        onToggleMic,
        onToggleSpeaker,
    };
}
