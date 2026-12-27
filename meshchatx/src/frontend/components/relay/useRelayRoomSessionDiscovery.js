// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";
import { apiPath } from "../../js/constants";
import * as announcesApi from "../../js/api/announces.js";
import ToastUtils from "../../js/ToastUtils";
import { formatHash } from "../../js/relay/relayChatPageFormat.js";
import { relayChatExposedProxy as exposedSetupState, relayChatInternal } from "./relayChatExposedBridge.js";

export function useRelayRoomSessionDiscovery(options = {}) {
    const getExposedSetupState = options.getExposedSetupState ?? (() => exposedSetupState);
    const {
        t,
        hubs,
        discovered,
        discoverySearch,
        discoverySearchTimer,
        discoveryLoading,
        expandedHubs,
        view,
        fetchHubs,
        _setSelectedHub,
        fetchServers,
    } = options;

    function isHubAdded(destinationHash) {
        return hubs.value.some((hub) => hub.hub_hash === destinationHash);
    }
    function nodeName(node) {
        if (node.custom_display_name) {
            return node.custom_display_name;
        }
        if (node.display_name && node.display_name !== "Anonymous Peer") {
            return node.display_name;
        }
        return (getExposedSetupState()?.formatHash ?? formatHash)(node.destination_hash);
    }
    async function fetchDiscovered() {
        const seq = ++relayChatInternal._discoveredFetchSeq;
        const identityHash = useConfigStore().config?.identity_hash || "";
        try {
            const response = await announcesApi.listAnnounces({
                params: {
                    aspect: "rrc.hub",
                    limit: 200,
                    search: discoverySearch.value || undefined,
                },
            });
            if (seq !== relayChatInternal._discoveredFetchSeq) {
                return;
            }
            const currentIdentity = useConfigStore().config?.identity_hash || "";
            if (identityHash && currentIdentity && identityHash !== currentIdentity) {
                return;
            }
            discovered.value = response.data?.announces || [];
        } catch {
            if (seq !== relayChatInternal._discoveredFetchSeq) {
                return;
            }
            const currentIdentity = useConfigStore().config?.identity_hash || "";
            if (identityHash && currentIdentity && identityHash !== currentIdentity) {
                return;
            }
            discovered.value = [];
        }
    }
    async function refreshDiscovered() {
        discoveryLoading.value = true;
        try {
            await (getExposedSetupState()?.fetchDiscovered ?? fetchDiscovered)();
            ToastUtils.info(t("relay_chat.discovery_refreshed") + " (" + discovered.value.length + ")");
        } finally {
            discoveryLoading.value = false;
        }
    }
    function onDiscoverySearch() {
        if (discoverySearchTimer.value) {
            clearTimeout(discoverySearchTimer.value);
        }
        discoverySearchTimer.value = setTimeout(() => {
            (getExposedSetupState()?.fetchDiscovered ?? fetchDiscovered)();
        }, 300);
    }
    function upsertDiscovered(announce) {
        const index = discovered.value.findIndex((n) => n.destination_hash === announce.destination_hash);
        if (index >= 0) {
            discovered.value.splice(index, 1, announce);
        } else {
            discovered.value.unshift(announce);
        }
    }
    async function addFromDiscovery(node) {
        try {
            const response = await window.api.post(apiPath("/rrc/hubs"), {
                hub_hash: node.destination_hash,
                name: (getExposedSetupState()?.nodeName ?? nodeName)(node),
                dest_name: "rrc.hub",
                connect: true,
            });
            ToastUtils.success("relay_chat.discovery_added");
            await (getExposedSetupState()?.fetchHubs ?? fetchHubs)();
            const added = response.data?.hub;
            if (added) {
                (getExposedSetupState()?._setSelectedHub ?? _setSelectedHub)(added.hub_hash);
                expandedHubs.value[added.hub_hash] = true;
            }
            // Stay on the discovery view so several hubs can be added in
            // a row. the row button flips to Open once the hub is added.
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    function openDiscovered(node) {
        (getExposedSetupState()?._setSelectedHub ?? _setSelectedHub)(node.destination_hash);
        expandedHubs.value[node.destination_hash] = true;
        view.value = "chat";
    }
    function selectHostView() {
        view.value = "host";
        (getExposedSetupState()?.fetchServers ?? fetchServers)();
    }

    return {
        isHubAdded,
        nodeName,
        fetchDiscovered,
        refreshDiscovered,
        onDiscoverySearch,
        upsertDiscovered,
        addFromDiscovery,
        openDiscovered,
        selectHostView,
    };
}
