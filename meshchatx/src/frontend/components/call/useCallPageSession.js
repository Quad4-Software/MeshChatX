// SPDX-License-Identifier: 0BSD

import { apiPath } from "../../js/constants";
import ToastUtils from "../../js/ToastUtils";

export function useCallPageSession(ctx) {
    const t = ctx.t;
    const config = ctx.config;
    const activeCall = ctx.activeCall;
    const selectedAudioProfileId = ctx.selectedAudioProfileId;
    const selectedCallModeId = ctx.selectedCallModeId;
    const localPttActive = ctx.localPttActive;
    const pttKeyHeld = ctx.pttKeyHeld;
    const destinationHash = ctx.destinationHash;
    const wasDeclined = ctx.wasDeclined;
    const isCallEnded = ctx.isCallEnded;
    const activeTab = ctx.activeTab;
    const contacts = ctx.contacts;
    const isMicMuting = ctx.isMicMuting;
    const isSpeakerMuting = ctx.isSpeakerMuting;
    const localMicMuted = ctx.localMicMuted;
    const localSpeakerMuted = ctx.localSpeakerMuted;
    const initiationStatus = ctx.initiationStatus;
    const initiationTargetHash = ctx.initiationTargetHash;
    const initiationTargetName = ctx.initiationTargetName;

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

        const dialGeneration = ++ctx.callDialGeneration;
        try {
            if (ctx.webAudioBridgeEnabled.value) {
                await ctx.requestAudioPermission();
                if (dialGeneration !== ctx.callDialGeneration) {
                    initiationStatus.value = null;
                    return;
                }
            }
            if (dialGeneration !== ctx.callDialGeneration) {
                initiationStatus.value = null;
                return;
            }
            await window.api.post(apiPath(`/telephone/call/${hashToCall}`));
            if (dialGeneration !== ctx.callDialGeneration) {
                return;
            }
        } catch (e) {
            if (dialGeneration !== ctx.callDialGeneration) {
                return;
            }
            initiationStatus.value = null;
            ToastUtils.error(e.response?.data?.message || t("call.failed_to_initiate_call"));
        }
    }
    async function answerCall() {
        try {
            if (ctx.webAudioBridgeEnabled.value) {
                await ctx.requestAudioPermission();
            }
            await window.api.post(apiPath("/telephone/answer"));
        } catch {
            ToastUtils.error(t("call.failed_to_answer_call"));
        }
    }
    async function hangupCall() {
        ctx.callDialGeneration += 1;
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
        if (ctx.isEditableEventTarget(event.target)) return;
        if (!ctx.isHalfDuplexCall.value) return;
        event.preventDefault();
        pttKeyHeld.value = true;
        ctx.setPttActive(true);
    }
    function onPttKeyUp(event) {
        if (event.code !== "Space" && event.key !== " ") return;
        if (!pttKeyHeld.value && !localPttActive.value) return;
        event.preventDefault();
        pttKeyHeld.value = false;
        ctx.setPttActive(false);
    }
    function onPttWindowBlur() {
        pttKeyHeld.value = false;
        if (localPttActive.value) {
            ctx.setPttActive(false);
        }
    }
    async function setPttActive(active) {
        if (!ctx.isHalfDuplexCall.value && active) {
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

            const endpoint = isCurrentlyMuted
                ? apiPath("/telephone/unmute-transmit")
                : apiPath("/telephone/mute-transmit");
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

            const endpoint = isCurrentlyMuted
                ? apiPath("/telephone/unmute-receive")
                : apiPath("/telephone/mute-receive");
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

    return {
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
    };
}
