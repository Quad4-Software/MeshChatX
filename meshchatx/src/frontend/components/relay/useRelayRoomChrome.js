// SPDX-License-Identifier: 0BSD

import { invokeRelayChatExposedMethod, relayChatExposedProxy as exposedSetupState } from "./relayChatExposedBridge.js";
import { useRelayRoomChromeHighlight } from "./useRelayRoomChromeHighlight.js";
import { useRelayRoomChromeMenus } from "./useRelayRoomChromeMenus.js";
import { useRelayRoomChromePrefs } from "./useRelayRoomChromePrefs.js";
import { useRelayRoomChromeLayout } from "./useRelayRoomChromeLayout.js";
import { useRelayRoomChromeHost } from "./useRelayRoomChromeHost.js";
import { useRelayRoomChromeSidebar } from "./useRelayRoomChromeSidebar.js";

export function useRelayRoomChrome(options = {}) {
    function displayName(...args) {
        return invokeRelayChatExposedMethod("displayName", args);
    }
    function openAddHub(...args) {
        return invokeRelayChatExposedMethod("openAddHub", args);
    }
    function connectHub(...args) {
        return invokeRelayChatExposedMethod("connectHub", args);
    }
    function disconnectHub(...args) {
        return invokeRelayChatExposedMethod("disconnectHub", args);
    }
    function openSettings(...args) {
        return invokeRelayChatExposedMethod("openSettings", args);
    }
    function copyHash(...args) {
        return invokeRelayChatExposedMethod("copyHash", args);
    }
    function shareHubLink(...args) {
        return invokeRelayChatExposedMethod("shareHubLink", args);
    }
    function leaveRoom(...args) {
        return invokeRelayChatExposedMethod("leaveRoom", args);
    }
    function fetchHubs(...args) {
        return invokeRelayChatExposedMethod("fetchHubs", args);
    }
    function removeHub(...args) {
        return invokeRelayChatExposedMethod("removeHub", args);
    }

    const relayPrefs = useRelayRoomChromePrefs(options);
    const relaySidebar = useRelayRoomChromeSidebar(options);
    const relayHighlight = useRelayRoomChromeHighlight({
        ...options,
        exposedSetupState,
        persistRelayPrefs: relayPrefs.persistRelayPrefs,
        isOwnRelayMessage: relayPrefs.isOwnRelayMessage,
        isIgnoredMsg: relayPrefs.isIgnoredMsg,
        displayName,
        updateUnreadBadge: relaySidebar.updateUnreadBadge,
    });
    const relayLayout = useRelayRoomChromeLayout(options);
    const relayHost = useRelayRoomChromeHost(options);
    const relayChromeMenus = useRelayRoomChromeMenus({
        ...options,
        getExposedSetupState: () => exposedSetupState,
        openAddHub,
        _setSelectedHub: relayLayout._setSelectedHub,
        connectHub,
        disconnectHub,
        openSettings,
        copyHash,
        shareHubLink,
        leaveRoom,
        fetchHubs,
        removeHub,
    });

    return {
        ...relayPrefs,
        ...relayHighlight,
        ...relayLayout,
        ...relayHost,
        ...relaySidebar,
        ...relayChromeMenus,
    };
}
