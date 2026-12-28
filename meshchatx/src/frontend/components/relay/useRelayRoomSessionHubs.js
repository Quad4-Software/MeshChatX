// SPDX-License-Identifier: 0BSD

import { apiPath } from "../../js/constants";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import { normalizeMdiIconName } from "../../js/mdiIconNames.js";
import { invokeRelayChatExposedMethod, relayChatExposedProxy as exposedSetupState } from "./relayChatExposedBridge.js";

export function useRelayRoomSessionHubs(options = {}) {
    const {
        props,
        t,
        instance,
        resolveRoute,
        resolveRouter,
        messages,
        messageList,
        messageListVirtual,
        composerInput,
        composerOverlay,
        composerOverlayHeight,
        composerByteLimit,
        hubs,
        hubsLoaded,
        selectedHub,
        selectedHubHash,
        selectedRoom,
        members,
        composer,
        replyTarget,
        sending,
        nickCycle,
        relayAtBottom,
        newMessagesBelow,
        joinRoomForms,
        removedHubHashes,
        removedRoomKeys,
        badKeyPromptInFlight,
        useVirtualMessageList,
        pushLiveMessage,
        deliveryFailToasted,
        highlightWords,
        expandedHubs,
        view,
        serverHubs,
        roomForms,
        discovered,
        discoverySearch,
        discoverySearchTimer,
        discoveryLoading,
        showAddHub,
        addHubAdvancedOpen,
        addHubForm,
        showSettings,
        settingsHubHash,
        settingsForm,
        settingsHub,
        showIconPicker,
        applyingOptionsToAllHubs,
        hostModeration,
        hostUptimeAnchorMs,
        hostUptimeTick,
        createHubForm,
        showCreateHub,
        createAnnounceIntervalDraft,
        saveDraft,
        loadDraft,
    } = options;
    function _setSelectedHub(...args) {
        return invokeRelayChatExposedMethod("_setSelectedHub", args);
    }
    function fetchHubs(...args) {
        return invokeRelayChatExposedMethod("fetchHubs", args);
    }

    async function connectHub(hub) {
        try {
            await window.api.post(apiPath(`/rrc/hubs/${hub.hub_hash}/connect`));
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    async function disconnectHub(hub) {
        try {
            await window.api.post(apiPath(`/rrc/hubs/${hub.hub_hash}/disconnect`));
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    function openAddHub() {
        addHubForm.value = { hub_hash: "", name: "", dest_name: "" };
        addHubAdvancedOpen.value = false;
        showAddHub.value = true;
    }
    async function addHub() {
        const hubHash = addHubForm.value.hub_hash.trim();
        if (!hubHash) {
            ToastUtils.warning(t("relay_chat.invalid_hub_hash"));
            return;
        }
        try {
            const response = await window.api.post(apiPath("/rrc/hubs"), {
                hub_hash: hubHash,
                name: addHubForm.value.name.trim() || undefined,
                dest_name: addHubForm.value.dest_name.trim() || undefined,
                connect: true,
            });
            showAddHub.value = false;
            ToastUtils.success(t("relay_chat.hub_added"));
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
            const added = response.data?.hub;
            if (added) {
                (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(added.hub_hash);
                expandedHubs.value[added.hub_hash] = true;
            }
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.invalid_hub_hash"));
        }
    }
    async function removeHub(hub) {
        const confirmed = await DialogUtils.confirm(t("relay_chat.remove_hub_confirm"));
        if (!confirmed) {
            return;
        }
        removedHubHashes.value[hub.hub_hash] = true;
        try {
            await window.api.delete(apiPath(`/rrc/hubs/${hub.hub_hash}`));
            if (selectedHubHash.value === hub.hub_hash) {
                (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(null);
            }
            ToastUtils.success(t("relay_chat.hub_removed"));
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        } catch (e) {
            delete removedHubHashes.value[hub.hub_hash];
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    function openSettings(hub) {
        settingsHubHash.value = hub.hub_hash;
        const defaultName = hub.hub_name_announced || hub.name || "";
        settingsForm.value = {
            auto_reconnect: hub.auto_reconnect !== false,
            auto_list: !!hub.auto_list,
            auto_who: !!hub.auto_who,
            nick: hub.nick_override || "",
            custom_name: hub.custom_name || "",
            default_name: defaultName,
            has_custom_name: Boolean(hub.custom_name),
            hub_icon: normalizeMdiIconName(hub.hub_icon),
        };
        showSettings.value = true;
    }
    function openIconPicker() {
        showIconPicker.value = true;
    }
    function onHubIconPicked(iconName) {
        settingsForm.value.hub_icon = normalizeMdiIconName(iconName);
    }
    async function saveSettings() {
        try {
            const payload = {
                auto_reconnect: settingsForm.value.auto_reconnect,
                auto_list: settingsForm.value.auto_list,
                auto_who: settingsForm.value.auto_who,
                nick: settingsForm.value.nick,
            };
            const trimmed = (settingsForm.value.custom_name || "").trim();
            if (!trimmed && settingsForm.value.has_custom_name) {
                payload.revert_custom_name = true;
            } else if (trimmed) {
                payload.custom_name = trimmed;
            }
            const icon = normalizeMdiIconName(settingsForm.value.hub_icon);
            const hadIcon = Boolean(settingsHub.value?.hub_icon);
            if (!icon && hadIcon) {
                payload.revert_hub_icon = true;
            } else if (icon) {
                payload.hub_icon = icon;
            }
            await window.api.patch(apiPath(`/rrc/hubs/${settingsHubHash.value}`), payload);
            showSettings.value = false;
            ToastUtils.success(t("relay_chat.settings_saved"));
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    async function applyOptionsToAllHubs() {
        if (applyingOptionsToAllHubs.value) {
            return;
        }
        applyingOptionsToAllHubs.value = true;
        try {
            await window.api.post(apiPath("/rrc/hubs/options"), {
                auto_reconnect: settingsForm.value.auto_reconnect,
                auto_list: settingsForm.value.auto_list,
                auto_who: settingsForm.value.auto_who,
            });
            ToastUtils.success(t("relay_chat.auto_options_applied_all_hubs"));
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        } finally {
            applyingOptionsToAllHubs.value = false;
        }
    }

    return {
        connectHub,
        disconnectHub,
        openAddHub,
        addHub,
        removeHub,
        openSettings,
        openIconPicker,
        onHubIconPicked,
        saveSettings,
        applyOptionsToAllHubs,
    };
}
