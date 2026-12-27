// SPDX-License-Identifier: 0BSD

import { apiPath } from "../../js/constants";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import { hubDisplayName, roomTrackKey } from "../../js/relay/relayChatPageFormat.js";
import { encodeRoom } from "./relayComposer.js";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";
import { getCurrentInstance, nextTick } from "vue";
import { relayChatExposedProxy as exposedSetupState } from "./relayChatExposedBridge.js";

export function useRelayRoomChromeMenus(options = {}) {
    const getExposedSetupState = options.getExposedSetupState ?? (() => exposedSetupState);
    const {
        t,
        sidebarMenu,
        messageMenu,
        expandedHubs,
        selectedHubHash,
        selectedRoom,
        removedRoomKeys,
        openAddHub,
        _setSelectedHub,
        connectHub,
        disconnectHub,
        openSettings,
        copyHash,
        shareHubLink,
        leaveRoom,
        fetchHubs,
        removeHub,
    } = options;

    function openSidebarContextMenu(event, { hub = null, room = null }) {
        if (!shouldOpenCustomContextMenu(event)) {
            return;
        }
        if (event && typeof event.preventDefault === "function") {
            event.preventDefault();
        }
        sidebarMenu.value = {
            show: true,
            x: event.clientX,
            y: event.clientY,
            hub,
            room,
        };
        (getExposedSetupState()?.closeMessageMenu ?? closeMessageMenu)();
    }
    function closeSidebarMenu() {
        sidebarMenu.value.show = false;
    }
    function openMessageContextMenu(event, msg) {
        if (!msg || msg.kind === "system" || msg.kind === "notice" || msg.kind === "error") {
            return;
        }
        if (event && !shouldOpenCustomContextMenu(event)) {
            return;
        }
        if (event && typeof event.preventDefault === "function") {
            event.preventDefault();
        }
        messageMenu.value = {
            show: true,
            x: event.clientX,
            y: event.clientY,
            msg,
        };
        (getExposedSetupState()?.closeSidebarMenu ?? closeSidebarMenu)();
    }
    function closeMessageMenu() {
        messageMenu.value.show = false;
    }
    function openAddHubFromMenu() {
        (getExposedSetupState()?.closeSidebarMenu ?? closeSidebarMenu)();
        (getExposedSetupState()?.openAddHub ?? openAddHub)();
    }
    function focusJoinRoomFromMenu() {
        const hub = sidebarMenu.value.hub;
        (getExposedSetupState()?.closeSidebarMenu ?? closeSidebarMenu)();
        if (!hub) {
            return;
        }
        (getExposedSetupState()?._setSelectedHub ?? _setSelectedHub)(hub.hub_hash);
        expandedHubs.value[hub.hub_hash] = true;
        nextTick(() => {
            getCurrentInstance()?.proxy?.$el?.querySelector?.(`input[data-rrc-join-name="${hub.hub_hash}"]`)?.focus();
        });
    }
    function connectHubFromMenu() {
        const hub = sidebarMenu.value.hub;
        (getExposedSetupState()?.closeSidebarMenu ?? closeSidebarMenu)();
        if (hub) {
            (getExposedSetupState()?.connectHub ?? connectHub)(hub);
        }
    }
    function disconnectHubFromMenu() {
        const hub = sidebarMenu.value.hub;
        (getExposedSetupState()?.closeSidebarMenu ?? closeSidebarMenu)();
        if (hub) {
            (getExposedSetupState()?.disconnectHub ?? disconnectHub)(hub);
        }
    }
    function openSettingsFromMenu() {
        const hub = sidebarMenu.value.hub;
        (getExposedSetupState()?.closeSidebarMenu ?? closeSidebarMenu)();
        if (hub) {
            (getExposedSetupState()?.openSettings ?? openSettings)(hub);
        }
    }
    function copyHubAddressFromMenu() {
        const hub = sidebarMenu.value.hub;
        (getExposedSetupState()?.closeSidebarMenu ?? closeSidebarMenu)();
        if (hub?.hub_hash) {
            (getExposedSetupState()?.copyHash ?? copyHash)(hub.hub_hash);
        }
    }
    function shareHubFromMenu() {
        const hub = sidebarMenu.value.hub;
        const room = sidebarMenu.value.room;
        (getExposedSetupState()?.closeSidebarMenu ?? closeSidebarMenu)();
        if (!hub) {
            return;
        }
        (getExposedSetupState()?.shareHubLink ?? shareHubLink)({
            hub_hash: hub.hub_hash,
            name: (getExposedSetupState()?.hubDisplayName ?? hubDisplayName)(hub),
            room: room || "",
            aspect: hub.dest_name || "",
        });
    }
    async function leaveRoomFromMenu() {
        const hub = sidebarMenu.value.hub;
        const room = sidebarMenu.value.room;
        (getExposedSetupState()?.closeSidebarMenu ?? closeSidebarMenu)();
        if (!hub || !room) {
            return;
        }
        if (selectedHubHash.value === hub.hub_hash && selectedRoom.value === room) {
            await (getExposedSetupState()?.leaveRoom ?? leaveRoom)();
            return;
        }
        const confirmed = await DialogUtils.confirmCustom(t("relay_chat.leave_room_confirm"));
        if (!confirmed) {
            return;
        }
        removedRoomKeys.value[(getExposedSetupState()?.roomTrackKey ?? roomTrackKey)(hub.hub_hash, room)] = true;
        try {
            await window.api.delete(
                apiPath(`/rrc/hubs/${hub.hub_hash}/rooms/${(getExposedSetupState()?.encodeRoom ?? encodeRoom)(room)}`)
            );
            ToastUtils.success(t("relay_chat.left_room"));
            await (getExposedSetupState()?.fetchHubs ?? fetchHubs)();
        } catch (e) {
            delete removedRoomKeys.value[(getExposedSetupState()?.roomTrackKey ?? roomTrackKey)(hub.hub_hash, room)];
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    function removeHubFromMenu() {
        const hub = sidebarMenu.value.hub;
        (getExposedSetupState()?.closeSidebarMenu ?? closeSidebarMenu)();
        if (hub) {
            (getExposedSetupState()?.removeHub ?? removeHub)(hub);
        }
    }

    return {
        openSidebarContextMenu,
        closeSidebarMenu,
        openMessageContextMenu,
        closeMessageMenu,
        openAddHubFromMenu,
        focusJoinRoomFromMenu,
        connectHubFromMenu,
        disconnectHubFromMenu,
        openSettingsFromMenu,
        copyHubAddressFromMenu,
        shareHubFromMenu,
        leaveRoomFromMenu,
        removeHubFromMenu,
    };
}
