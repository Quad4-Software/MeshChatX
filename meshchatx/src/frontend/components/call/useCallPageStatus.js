// SPDX-License-Identifier: 0BSD

import { apiPath } from "../../js/constants";
import ToastUtils from "../../js/ToastUtils";

export function useCallPageStatus(ctx) {
    const t = ctx.t;
    const config = ctx.config;
    const activeCall = ctx.activeCall;
    const audioProfiles = ctx.audioProfiles;
    const selectedAudioProfileId = ctx.selectedAudioProfileId;
    const callModes = ctx.callModes;
    const selectedCallModeId = ctx.selectedCallModeId;
    const localPttActive = ctx.localPttActive;
    const pttKeyHeld = ctx.pttKeyHeld;
    const isCallEnded = ctx.isCallEnded;
    const wasDeclined = ctx.wasDeclined;
    const wasVoicemail = ctx.wasVoicemail;
    const lastCall = ctx.lastCall;
    const endedTimeout = ctx.endedTimeout;
    const unreadVoicemailsCount = ctx.unreadVoicemailsCount;
    const isMicMuting = ctx.isMicMuting;
    const localMicMuted = ctx.localMicMuted;
    const localSpeakerMuted = ctx.localSpeakerMuted;
    const initiationStatus = ctx.initiationStatus;
    const initiationTargetHash = ctx.initiationTargetHash;
    const initiationTargetName = ctx.initiationTargetName;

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
        ctx.callDataGeneration += 1;
        activeCall.value = null;
        initiationStatus.value = null;
        ctx.getStatus();
        ctx.getConfig();
        ctx.getContacts();
        ctx.getHistory();
        ctx.getVoicemails();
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
        const request = ++ctx.statusRequest;
        try {
            const response = await window.api.get(apiPath("/telephone/status"));
            if (request <= ctx.appliedStatus) return;
            ctx.appliedStatus = request;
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

            ctx.hydrateContactVisuals();

            // If call just ended, refresh history and show ended state
            if (oldCall != null && activeCall.value == null) {
                ctx.getHistory();
                ctx.getVoicemails();
                lastCall.value = oldCall;
                isCallEnded.value = true;

                if (endedTimeout.value) clearTimeout(endedTimeout.value);
                endedTimeout.value = setTimeout(() => {
                    endedTimeout.value = null;
                    isCallEnded.value = false;
                    lastCall.value = null;

                    // Close window if we are in a popout
                    if (ctx.resolveRoute().meta.isPopout) {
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
                await ctx.ensureWebAudio(response.data.web_audio);
            } else if (oldCall && !newCall) {
                ctx.stopWebAudio();
            }
        } catch (e) {
            console.log(e);
        }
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

    function abandonPendingStatus() {
        ctx.appliedStatus = ctx.statusRequest;
    }

    return {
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
    };
}
