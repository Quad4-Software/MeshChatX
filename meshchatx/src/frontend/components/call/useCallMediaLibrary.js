// SPDX-License-Identifier: 0BSD

import { nextTick } from "vue";
import { apiPath } from "../../js/constants";
import * as telephoneApi from "../../js/api/telephone.js";
import ToastUtils from "../../js/ToastUtils";
import DialogUtils from "../../js/DialogUtils";
import Compressor from "compressorjs";

export function useCallMediaLibrary(options = {}) {
    const {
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
        getCallDataGeneration,
    } = options;

    function callDataGeneration() {
        return typeof getCallDataGeneration === "function" ? getCallDataGeneration() : 0;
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
        const generation = callDataGeneration();
        try {
            const response = await telephoneApi.listVoicemails({
                params: { search: voicemailSearch.value },
            });
            if (generation !== callDataGeneration()) {
                return;
            }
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
        const generation = callDataGeneration();
        try {
            const response = await telephoneApi.listContacts({
                params: { search: contactsSearch.value },
            });
            if (generation !== callDataGeneration()) {
                return;
            }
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

    return {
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
    };
}
