// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";
import { apiPath } from "../../js/constants";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import { DEFAULT_ANNOUNCE_INTERVAL_SECONDS } from "../../js/relay/relayChatPageHostLimits.js";
import { encodeRoom } from "./relayComposer.js";
import { buildRelayShareMessage } from "../../js/relayLinkUtils.js";
import {
    invokeRelayChatExposedMethod,
    relayChatExposedProxy as exposedSetupState,
    relayChatInternal,
} from "./relayChatExposedBridge.js";

export function useRelayRoomSessionHost(options = {}) {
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
    function removeHub(...args) {
        return invokeRelayChatExposedMethod("removeHub", args);
    }

    async function fetchServers() {
        const seq = ++relayChatInternal._serversFetchSeq;
        const identityHash = useConfigStore().config?.identity_hash || "";
        try {
            const response = await window.api.get(apiPath("/rrc/servers"));
            if (seq !== relayChatInternal._serversFetchSeq) {
                return;
            }
            const currentIdentity = useConfigStore().config?.identity_hash || "";
            if (identityHash && currentIdentity && identityHash !== currentIdentity) {
                return;
            }
            const hubs = response.data?.hubs || [];
            for (const hub of hubs) {
                if (!roomForms.value[hub.id]) {
                    roomForms.value[hub.id] = { name: "", topic: "", private: false };
                }
            }
            serverHubs.value = hubs;
            hostUptimeAnchorMs.value = Date.now();
            hostUptimeTick.value = 0;
        } catch {
            // relay chat hosting may be unavailable for this identity
        }
    }
    function openCreateHub() {
        createHubForm.value = {
            name: "",
            greeting: "",
            announce: true,
            announce_interval_seconds: DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
        };
        createAnnounceIntervalDraft.value = null;
        showCreateHub.value = true;
    }
    async function createServerHub() {
        try {
            await window.api.post(apiPath("/rrc/servers"), {
                name: createHubForm.value.name.trim() || undefined,
                greeting: createHubForm.value.greeting.trim() || undefined,
                announce: createHubForm.value.announce,
                announce_interval_seconds: createHubForm.value.announce_interval_seconds,
            });
            showCreateHub.value = false;
            ToastUtils.success(t("relay_chat.host_hub_created"));
            await (exposedSetupState?.fetchServers ?? fetchServers)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    async function deleteServerHub(hub) {
        const confirmed = await DialogUtils.confirm(t("relay_chat.host_delete_hub_confirm"));
        if (!confirmed) {
            return;
        }
        try {
            await window.api.delete(apiPath(`/rrc/servers/${hub.id}`));
            ToastUtils.success(t("relay_chat.host_hub_deleted"));
            await (exposedSetupState?.fetchServers ?? fetchServers)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    async function startServerHub(hub) {
        try {
            await window.api.post(apiPath(`/rrc/servers/${hub.id}/start`));
            await (exposedSetupState?.fetchServers ?? fetchServers)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    async function stopServerHub(hub) {
        try {
            await window.api.post(apiPath(`/rrc/servers/${hub.id}/stop`));
            await (exposedSetupState?.fetchServers ?? fetchServers)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    async function announceServerHub(hub) {
        try {
            await window.api.post(apiPath(`/rrc/servers/${hub.id}/announce`));
            ToastUtils.success(t("relay_chat.host_announced"));
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    async function createRoom(hub) {
        const form = roomForms.value[hub.id] || {};
        const name = (form.name || "").trim();
        if (!name) {
            ToastUtils.warning(t("relay_chat.room_required"));
            return;
        }
        try {
            await window.api.post(apiPath(`/rrc/servers/${hub.id}/rooms`), {
                name,
                topic: (form.topic || "").trim() || undefined,
                private: !!form.private,
            });
            roomForms.value[hub.id] = { name: "", topic: "", private: false };
            ToastUtils.success(t("relay_chat.host_room_created"));
            await (exposedSetupState?.fetchServers ?? fetchServers)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    async function deleteRoom(hub, room) {
        const confirmed = await DialogUtils.confirm(t("relay_chat.host_delete_room_confirm"));
        if (!confirmed) {
            return;
        }
        try {
            await window.api.delete(
                apiPath(`/rrc/servers/${hub.id}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(room)}`)
            );
            ToastUtils.success(t("relay_chat.host_room_deleted"));
            await (exposedSetupState?.fetchServers ?? fetchServers)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    function openHostModeration(hub, { tab = "rooms", room = null } = {}) {
        if (!hub) {
            return;
        }
        if (tab === "members" && !hub.running) {
            ToastUtils.warning(t("relay_chat.host_hub_not_running"));
            return;
        }
        hostModeration.value = {
            hub,
            tab: tab === "members" ? "members" : "rooms",
            room: room || null,
        };
    }
    function closeHostModeration() {
        hostModeration.value = {
            hub: null,
            tab: "rooms",
            room: null,
        };
    }
    function copyHash(hash) {
        if (!hash) {
            return;
        }
        try {
            navigator.clipboard.writeText(hash);
            ToastUtils.success(t("relay_chat.hash_copied"));
        } catch {
            // clipboard may be unavailable
        }
    }
    async function shareHubLink({ hub_hash, name = "", room = "", aspect = "" } = {}) {
        const text = buildRelayShareMessage({
            hub: hub_hash,
            name,
            room,
            aspect,
        });
        if (!text) {
            ToastUtils.error(t("relay_chat.action_failed"));
            return;
        }
        try {
            await navigator.clipboard.writeText(text);
            ToastUtils.success(t("relay_chat.share_copied"));
        } catch {
            ToastUtils.error(t("relay_chat.action_failed"));
        }
    }
    async function joinHostedAsClient(hub) {
        if (!hub?.dest_hash) {
            return;
        }
        try {
            const response = await window.api.post(apiPath("/rrc/hubs"), {
                hub_hash: hub.dest_hash,
                name: hub.name || undefined,
                dest_name: "rrc.hub",
                connect: true,
            });
            ToastUtils.success(t("relay_chat.host_joined_as_client"));
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
            const added = response.data?.hub;
            if (added) {
                (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(added.hub_hash);
                expandedHubs.value[added.hub_hash] = true;
            } else {
                (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(hub.dest_hash);
                expandedHubs.value[hub.dest_hash] = true;
            }
            view.value = "chat";
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    async function leaveHostedAsClient(hub) {
        if (!hub?.dest_hash) {
            return;
        }
        const clientHub = hubs.value.find((h) => h.hub_hash === hub.dest_hash);
        if (!clientHub) {
            return;
        }
        await (exposedSetupState?.removeHub ?? removeHub)(clientHub);
    }

    return {
        fetchServers,
        openCreateHub,
        createServerHub,
        deleteServerHub,
        startServerHub,
        stopServerHub,
        announceServerHub,
        createRoom,
        deleteRoom,
        openHostModeration,
        closeHostModeration,
        copyHash,
        shareHubLink,
        joinHostedAsClient,
        leaveHostedAsClient,
    };
}
