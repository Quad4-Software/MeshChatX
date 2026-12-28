// SPDX-License-Identifier: 0BSD

import { invokeRelayChatExposedMethod, relayChatExposedProxy as exposedSetupState } from "./relayChatExposedBridge.js";
import { useRelayRoomSessionDiscovery } from "./useRelayRoomSessionDiscovery.js";
import { useRelayRoomSessionComposer } from "./useRelayRoomSessionComposer.js";
import { useRelayRoomSessionJoin } from "./useRelayRoomSessionJoin.js";
import { useRelayRoomSessionHubs } from "./useRelayRoomSessionHubs.js";
import { useRelayRoomSessionHost } from "./useRelayRoomSessionHost.js";
import { useRelayRoomSessionEvents } from "./useRelayRoomSessionEvents.js";

export function useRelayRoomSession(options = {}) {
    const composer = useRelayRoomSessionComposer(options);
    const join = useRelayRoomSessionJoin(options);
    const hubs = useRelayRoomSessionHubs(options);
    const host = useRelayRoomSessionHost(options);
    const events = useRelayRoomSessionEvents(options);
    function fetchHubs(...args) {
        return invokeRelayChatExposedMethod("fetchHubs", args);
    }
    function _setSelectedHub(...args) {
        return invokeRelayChatExposedMethod("_setSelectedHub", args);
    }
    const relayDiscovery = useRelayRoomSessionDiscovery({
        ...options,
        getExposedSetupState: () => exposedSetupState,
        fetchHubs,
        _setSelectedHub,
        fetchServers: host.fetchServers,
    });

    return {
        clearLocalRoomUnread: composer.clearLocalRoomUnread,
        getMessagesScrollElement: composer.getMessagesScrollElement,
        roomTrackKey: composer.roomTrackKey,
        isHubGone: composer.isHubGone,
        isRoomGone: composer.isRoomGone,
        bindComposerOverlayObserver: composer.bindComposerOverlayObserver,
        scrollToBottom: composer.scrollToBottom,
        composerByteLength: composer.composerByteLength,
        adjustComposerHeight: composer.adjustComposerHeight,
        onComposerKeydown: composer.onComposerKeydown,
        buildQuotePrefix: composer.buildQuotePrefix,
        truncateToBytes: composer.truncateToBytes,
        joinRoomForm: join.joinRoomForm,
        isBadKeyErrorText: join.isBadKeyErrorText,
        openAddHub: hubs.openAddHub,
        openSettings: hubs.openSettings,
        openIconPicker: hubs.openIconPicker,
        onHubIconPicked: hubs.onHubIconPicked,
        isHubAdded: relayDiscovery.isHubAdded,
        nodeName: relayDiscovery.nodeName,
        onDiscoverySearch: relayDiscovery.onDiscoverySearch,
        upsertDiscovered: relayDiscovery.upsertDiscovered,
        openDiscovered: relayDiscovery.openDiscovered,
        selectHostView: relayDiscovery.selectHostView,
        openCreateHub: host.openCreateHub,
        openHostModeration: host.openHostModeration,
        closeHostModeration: host.closeHostModeration,
        copyHash: host.copyHash,
        onRrcChange: events.onRrcChange,
        onRrcMessage: events.onRrcMessage,
        onRrcServerChange: events.onRrcServerChange,
        onAnnounceEvent: events.onAnnounceEvent,
        onWebsocketMessage: events.onWebsocketMessage,
        markRoomRead: composer.markRoomRead,
        refreshMembers: composer.refreshMembers,
        sendMessage: composer.sendMessage,
        retryRelayMessage: composer.retryRelayMessage,
        joinRoom: join.joinRoom,
        joinAvailableRoom: join.joinAvailableRoom,
        promptForRoomKey: join.promptForRoomKey,
        handleBadKeyError: join.handleBadKeyError,
        joinRoomByName: join.joinRoomByName,
        leaveRoom: join.leaveRoom,
        clearMessages: join.clearMessages,
        connectHub: hubs.connectHub,
        disconnectHub: hubs.disconnectHub,
        addHub: hubs.addHub,
        removeHub: hubs.removeHub,
        saveSettings: hubs.saveSettings,
        applyOptionsToAllHubs: hubs.applyOptionsToAllHubs,
        fetchDiscovered: relayDiscovery.fetchDiscovered,
        refreshDiscovered: relayDiscovery.refreshDiscovered,
        addFromDiscovery: relayDiscovery.addFromDiscovery,
        fetchServers: host.fetchServers,
        createServerHub: host.createServerHub,
        deleteServerHub: host.deleteServerHub,
        startServerHub: host.startServerHub,
        stopServerHub: host.stopServerHub,
        announceServerHub: host.announceServerHub,
        createRoom: host.createRoom,
        deleteRoom: host.deleteRoom,
        shareHubLink: host.shareHubLink,
        joinHostedAsClient: host.joinHostedAsClient,
        leaveHostedAsClient: host.leaveHostedAsClient,
    };
}
