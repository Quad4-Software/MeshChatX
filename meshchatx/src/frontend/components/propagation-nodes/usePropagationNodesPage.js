// SPDX-License-Identifier: 0BSD

import { computed, getCurrentInstance, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { useTranslateUi } from "../../js/localeLoader.js";
import Utils from "../../js/Utils";
import ToastUtils from "../../js/ToastUtils";
import { copyTextToClipboard, readTextFromClipboard } from "../../js/clipboardUtils.js";
import { postDestinationPath } from "../../js/reticulumPathfinding.js";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS, WS_EVENTS } from "../../js/constants";
import * as lxmfApi from "../../js/api/lxmf.js";
import {
    incomingDeliveryBytesFromCustom,
    incomingDeliveryBytesFromPresetKey,
    syncIncomingDeliveryFieldsFromBytes,
} from "../../js/settings/incomingDeliveryLimit";
import { bytesToMb, mbToBytes } from "../../js/propagation/propagationByteFormat.js";

export function usePropagationNodesPage() {
    const t = useTranslateUi();

    let exposedSetupState = null;
    let isUnmounted = false;
    let configLoadSeq = 0;
    let nodesLoadSeq = 0;

    const searchTerm = ref("");
    const sortBy = ref("preferred");
    const propagationNodes = ref([]);
    const config = ref({
        lxmf_preferred_propagation_node_destination_hash: null,
        lxmf_preferred_propagation_node_auto_select: false,
        lxmf_local_propagation_node_address_hash: null,
        lxmf_delivery_transfer_limit_in_bytes: 1000 * 1000 * 10,
        lxmf_propagation_transfer_limit_in_bytes: 1000 * 256,
        lxmf_propagation_sync_limit_in_bytes: 1000 * 10240,
        lxmf_propagation_node_stamp_cost: 16,
    });
    const manualHashDraft = ref("");
    const isSavingPreferred = ref(false);
    const currentPage = ref(1);
    const itemsPerPage = ref(20);
    const saveTimeouts = reactive({
        deliveryLimit: null,
        propagationLimit: null,
        propagationSyncLimit: null,
        propagationStampCost: null,
    });
    const isLocalManagerCollapsed = ref(true);
    const localNodeDisplayNameDraft = ref("");
    const lxmfIncomingDeliveryPreset = ref("10mb");
    const lxmfIncomingDeliveryCustomAmount = ref(10);
    const lxmfIncomingDeliveryCustomUnit = ref("mb");
    const propagationLimitInputMb = ref(0);
    const propagationSyncLimitInputMb = ref(0);
    const nodePathsByHash = ref({});

    const incomingSizeOptions = computed(() => [
        { value: "1mb", label: "app.incoming_message_size_1mb" },
        { value: "10mb", label: "app.incoming_message_size_10mb" },
        { value: "25mb", label: "app.incoming_message_size_25mb" },
        { value: "50mb", label: "app.incoming_message_size_50mb" },
        { value: "1gb", label: "app.incoming_message_size_1gb" },
        { value: "custom", label: "app.incoming_message_size_custom" },
    ]);

    const sortOptions = computed(() => [
        { value: "preferred", label: "tools.propagation_nodes.sort_preferred" },
        { value: "recent", label: "tools.propagation_nodes.sort_recent" },
        { value: "oldest", label: "tools.propagation_nodes.sort_oldest" },
        { value: "name", label: "tools.propagation_nodes.sort_name" },
        { value: "name-desc", label: "tools.propagation_nodes.sort_name_desc" },
    ]);

    const localPropagationNode = computed(
        () => (propagationNodes.value || []).find((node) => node.is_local_node) ?? null
    );

    const localNodeIsRunning = computed(() => {
        const running = localPropagationNode.value?.local_node_stats?.is_running;
        if (typeof running === "boolean") {
            return running;
        }
        return Boolean(localPropagationNode.value?.is_propagation_enabled);
    });

    const localNodeStatsVisible = computed(() =>
        Boolean(localPropagationNode.value?.local_node_stats && localNodeIsRunning.value)
    );

    const searchedPropagationNodes = computed(() =>
        propagationNodes.value.filter((propagationNode) => {
            const search = searchTerm.value.toLowerCase();
            const matchesOperatorDisplayName =
                propagationNode.operator_display_name?.toLowerCase()?.includes(search) ?? false;
            const matchesDestinationHash = String(propagationNode.destination_hash || "")
                .toLowerCase()
                .includes(search);
            return matchesOperatorDisplayName || matchesDestinationHash;
        })
    );

    const sortedAndSearchedPropagationNodes = computed(() => {
        let nodes = [...searchedPropagationNodes.value];

        switch (sortBy.value) {
            case "name":
                nodes.sort((a, b) => {
                    const nameA = (
                        a.operator_display_name || t("tools.propagation_nodes.unknown_operator")
                    ).toLowerCase();
                    const nameB = (
                        b.operator_display_name || t("tools.propagation_nodes.unknown_operator")
                    ).toLowerCase();
                    return nameA.localeCompare(nameB);
                });
                break;
            case "name-desc":
                nodes.sort((a, b) => {
                    const nameA = (
                        a.operator_display_name || t("tools.propagation_nodes.unknown_operator")
                    ).toLowerCase();
                    const nameB = (
                        b.operator_display_name || t("tools.propagation_nodes.unknown_operator")
                    ).toLowerCase();
                    return nameB.localeCompare(nameA);
                });
                break;
            case "recent":
                nodes.sort((a, b) => {
                    const timeA = new Date(a.updated_at).getTime();
                    const timeB = new Date(b.updated_at).getTime();
                    return timeB - timeA;
                });
                break;
            case "oldest":
                nodes.sort((a, b) => {
                    const timeA = new Date(a.updated_at).getTime();
                    const timeB = new Date(b.updated_at).getTime();
                    return timeA - timeB;
                });
                break;
            case "preferred":
            default:
                nodes.sort((a, b) => {
                    const aIsPreferred =
                        config.value.lxmf_preferred_propagation_node_destination_hash === a.destination_hash;
                    const bIsPreferred =
                        config.value.lxmf_preferred_propagation_node_destination_hash === b.destination_hash;
                    if (aIsPreferred && !bIsPreferred) return -1;
                    if (!aIsPreferred && bIsPreferred) return 1;
                    if (a.is_local_node && !b.is_local_node) return -1;
                    if (!a.is_local_node && b.is_local_node) return 1;
                    const timeA = new Date(a.updated_at).getTime();
                    const timeB = new Date(b.updated_at).getTime();
                    return timeB - timeA;
                });
                break;
        }

        return nodes;
    });

    const totalPages = computed(() => Math.ceil(sortedAndSearchedPropagationNodes.value.length / itemsPerPage.value));

    const startIndex = computed(() => (currentPage.value - 1) * itemsPerPage.value);

    const endIndex = computed(() =>
        Math.min(startIndex.value + itemsPerPage.value, sortedAndSearchedPropagationNodes.value.length)
    );

    const paginatedNodes = computed(() =>
        sortedAndSearchedPropagationNodes.value.slice(startIndex.value, endIndex.value)
    );

    watch(searchTerm, () => {
        currentPage.value = 1;
    });

    watch(sortBy, () => {
        currentPage.value = 1;
    });

    function onWebsocketReconnected() {
        void Promise.all([getConfig(), loadPropagationNodes()]);
    }
    function onConfigEvent(json) {
        config.value = json.config;
        syncManagerInputsFromConfig();
        syncManualHashDraftFromConfig();
    }
    async function getConfig() {
        const seq = ++configLoadSeq;
        try {
            const response = await window.api.get(apiPath("/config"));
            if (isUnmounted || seq !== configLoadSeq) {
                return;
            }
            config.value =
                response?.data?.config && typeof response.data.config === "object"
                    ? response.data.config
                    : config.value;
            syncManagerInputsFromConfig();
            syncManualHashDraftFromConfig();
        } catch (e) {
            if (isUnmounted || seq !== configLoadSeq) {
                return;
            }
            console.log(e);
            ToastUtils.error(t("common.save_failed"));
        }
    }
    async function updateConfig(configPatch) {
        try {
            const response = await window.api.patch(apiPath("/config"), configPatch);
            if (isUnmounted) {
                return false;
            }
            config.value =
                response?.data?.config && typeof response.data.config === "object"
                    ? response.data.config
                    : config.value;
            syncManagerInputsFromConfig();
            return true;
        } catch (e) {
            if (isUnmounted) {
                return false;
            }
            ToastUtils.error(t("common.save_failed"));
            console.log(e);
            return false;
        }
    }
    async function loadPropagationNodes() {
        const seq = ++nodesLoadSeq;
        try {
            const response = await lxmfApi.listPropagationNodes({
                params: {
                    limit: 500,
                },
            });
            if (isUnmounted || seq !== nodesLoadSeq) {
                return;
            }
            const nodes = response?.data?.lxmf_propagation_nodes;
            propagationNodes.value = Array.isArray(nodes) ? nodes : [];
            await refreshPriorityNodePaths();
        } catch {
            if (isUnmounted || seq !== nodesLoadSeq) {
                return;
            }
            ToastUtils.error(t("tools.propagation_nodes.load_failed"));
        }
    }
    async function usePropagationNode(destination_hash) {
        const parsed = Utils.parseDestinationHash(destination_hash);
        if (!parsed) {
            ToastUtils.error(t("tools.propagation_nodes.invalid_hash"));
            return false;
        }
        const patch = {
            lxmf_preferred_propagation_node_destination_hash: parsed,
        };
        if (config.value.lxmf_preferred_propagation_node_auto_select) {
            patch.lxmf_preferred_propagation_node_auto_select = false;
        }
        const patchFn = exposedSetupState?.updateConfig ?? updateConfig;
        const didUpdate = await patchFn(patch);
        if (!didUpdate) {
            return false;
        }
        manualHashDraft.value = parsed;
        ToastUtils.success(t("tools.propagation_nodes.preferred_set"));
        const pathFn = exposedSetupState?.requestPathForNode ?? requestPathForNode;
        await pathFn(parsed);
        return true;
    }
    function isPreferredNode(destinationHash) {
        return config.value.lxmf_preferred_propagation_node_destination_hash === destinationHash;
    }
    async function selectPreferredNode(destinationHash) {
        const preferredCheck = exposedSetupState?.isPreferredNode ?? isPreferredNode;
        if (preferredCheck(destinationHash)) {
            return;
        }
        const selectFn = exposedSetupState?.usePropagationNode ?? usePropagationNode;
        await selectFn(destinationHash);
    }
    async function stopUsingPropagationNode() {
        const patchFn = exposedSetupState?.updateConfig ?? updateConfig;
        const didUpdate = await patchFn({
            lxmf_preferred_propagation_node_destination_hash: null,
        });
        if (!didUpdate) {
            return;
        }
        manualHashDraft.value = "";
        ToastUtils.success(t("tools.propagation_nodes.preferred_cleared"));
    }
    function syncManualHashDraftFromConfig() {
        const preferred = config.value.lxmf_preferred_propagation_node_destination_hash || "";
        manualHashDraft.value = preferred;
    }
    function onManualHashPaste(event) {
        const text = event.clipboardData?.getData("text") || "";
        const parsed = Utils.parseDestinationHash(text);
        if (!parsed) {
            return;
        }
        event.preventDefault();
        manualHashDraft.value = parsed;
    }
    async function pastePreferredHash() {
        const result = await readTextFromClipboard();
        if (!result.ok) {
            ToastUtils.error(t("messages.failed_read_clipboard"));
            return;
        }
        const parsed = Utils.parseDestinationHash(result.text);
        if (!parsed) {
            ToastUtils.error(t("tools.propagation_nodes.invalid_hash"));
            return;
        }
        manualHashDraft.value = parsed;
        const selectFn = exposedSetupState?.usePropagationNode ?? usePropagationNode;
        await selectFn(parsed);
    }
    async function copyPreferredHash() {
        const hash = config.value.lxmf_preferred_propagation_node_destination_hash;
        if (!hash) {
            return;
        }
        const ok = await copyTextToClipboard(hash);
        if (ok) {
            ToastUtils.success(t("common.copied"));
        } else {
            ToastUtils.error(t("common.failed_to_copy"));
        }
    }
    async function copyLocalNodeHash() {
        const hash = config.value.lxmf_local_propagation_node_address_hash;
        if (!hash) {
            return;
        }
        const ok = await copyTextToClipboard(hash);
        if (ok) {
            ToastUtils.success(t("common.copied"));
        } else {
            ToastUtils.error(t("common.failed_to_copy"));
        }
    }
    async function setPreferredFromDraft() {
        if (isSavingPreferred.value) {
            return;
        }
        isSavingPreferred.value = true;
        try {
            await usePropagationNode(manualHashDraft.value);
        } finally {
            isSavingPreferred.value = false;
        }
    }
    async function useLocalPropagationNode() {
        if (!localPropagationNode.value) return;
        const hash = localPropagationNode.value.destination_hash;
        const selectFn = exposedSetupState?.usePropagationNode ?? usePropagationNode;
        const pathFn = exposedSetupState?.requestPathForNode ?? requestPathForNode;
        await selectFn(hash);
        await pathFn(hash);
    }
    async function restartLocalPropagationNode() {
        try {
            await window.api.post(apiPath("/lxmf/propagation-node/restart"));
            ToastUtils.success(t("tools.propagation_nodes.local_restarted"));
            await Promise.all([getConfig(), loadPropagationNodes()]);
            await refreshPriorityNodePaths();
        } catch {
            ToastUtils.error(t("common.save_failed"));
        }
    }
    async function stopLocalPropagationNode() {
        try {
            await window.api.post(apiPath("/lxmf/propagation-node/stop"));
            ToastUtils.success(t("tools.propagation_nodes.local_stopped"));
            await Promise.all([getConfig(), loadPropagationNodes()]);
            await refreshPriorityNodePaths();
        } catch {
            ToastUtils.error(t("common.save_failed"));
        }
    }
    async function startLocalPropagationNode() {
        try {
            const didUpdate = await updateConfig({ lxmf_local_propagation_node_enabled: true });
            if (!didUpdate) {
                return;
            }
            ToastUtils.success(t("tools.propagation_nodes.local_started"));
            await Promise.all([getConfig(), loadPropagationNodes()]);
            await refreshPriorityNodePaths();
        } catch {
            ToastUtils.error(t("common.save_failed"));
        }
    }
    async function announceNow(showSuccessToast = true) {
        try {
            await window.api.post(apiPath("/announce"));
            if (showSuccessToast) {
                ToastUtils.success(t("tools.propagation_nodes.announce_triggered"));
            }
            await loadPropagationNodes();
            await refreshPriorityNodePaths();
        } catch {
            ToastUtils.error(t("common.save_failed"));
        }
    }
    async function saveLocalNodeDisplayName() {
        const nextName = (localNodeDisplayNameDraft.value || "").trim() || "Anonymous Peer";
        try {
            const didUpdate = await updateConfig({ display_name: nextName });
            if (!didUpdate) {
                return;
            }
            localNodeDisplayNameDraft.value = nextName;
            const announceFn = exposedSetupState?.announceNow ?? announceNow;
            await announceFn(false);
            ToastUtils.success(t("tools.propagation_nodes.name_saved"));
            await loadPropagationNodes();
            await refreshPriorityNodePaths();
        } catch {
            ToastUtils.error(t("common.save_failed"));
        }
    }
    async function resetLocalNodeDisplayName() {
        localNodeDisplayNameDraft.value = "Anonymous Peer";
        const saveFn = exposedSetupState?.saveLocalNodeDisplayName ?? saveLocalNodeDisplayName;
        await saveFn();
    }
    function syncManagerInputsFromConfig() {
        const displayName = (config.value.display_name || "").trim();
        localNodeDisplayNameDraft.value = displayName || "Anonymous Peer";
        const incoming = syncIncomingDeliveryFieldsFromBytes(config.value.lxmf_delivery_transfer_limit_in_bytes);
        lxmfIncomingDeliveryPreset.value = incoming.preset;
        lxmfIncomingDeliveryCustomAmount.value = incoming.customAmount;
        lxmfIncomingDeliveryCustomUnit.value = incoming.customUnit;
        propagationLimitInputMb.value = bytesToMb(config.value.lxmf_propagation_transfer_limit_in_bytes);
        propagationSyncLimitInputMb.value = bytesToMb(config.value.lxmf_propagation_sync_limit_in_bytes);
    }
    async function refreshPriorityNodePaths() {
        const hashes = new Set();
        const localHash = config.value.lxmf_local_propagation_node_address_hash;
        if (localHash) {
            hashes.add(localHash);
        }
        const preferredHash = config.value.lxmf_preferred_propagation_node_destination_hash;
        if (preferredHash) {
            hashes.add(preferredHash);
        }
        for (const hash of hashes) {
            await requestPathForNode(hash);
        }
    }
    async function requestPathForNode(destinationHash) {
        const hash = (destinationHash || "").trim();
        if (!hash) {
            return;
        }
        try {
            const response = await postDestinationPath(window.api, hash, {
                timeout: 4,
            });
            if (isUnmounted) {
                return;
            }
            nodePathsByHash.value = {
                ...nodePathsByHash.value,
                [hash]: response.data.path || null,
            };
        } catch {
            if (isUnmounted) {
                return;
            }
            nodePathsByHash.value = {
                ...nodePathsByHash.value,
                [hash]: null,
            };
        }
    }
    function nodePathFor(destinationHash) {
        const hash = (destinationHash || "").trim();
        if (!hash) {
            return null;
        }
        return nodePathsByHash.value[hash] || null;
    }
    function formatPathLabel(path) {
        if (!path) {
            return t("tools.propagation_nodes.no_path");
        }
        const hops = Number(path.hops);
        let hopsText = t("tools.propagation_nodes.unknown_hops");
        if (Number.isFinite(hops)) {
            hopsText =
                hops === 1
                    ? t("tools.propagation_nodes.hop_one")
                    : t("tools.propagation_nodes.hop_many", { count: hops });
        }
        const iface = path.next_hop_interface || t("tools.propagation_nodes.unknown_interface");
        return t("tools.propagation_nodes.path_via", { hops: hopsText, iface });
    }
    function formatDestinationHash(hash) {
        return Utils.formatDestinationHash(hash);
    }
    async function onLxmfIncomingDeliveryPresetChange() {
        if (lxmfIncomingDeliveryPreset.value === "custom") {
            const incoming = syncIncomingDeliveryFieldsFromBytes(config.value.lxmf_delivery_transfer_limit_in_bytes);
            lxmfIncomingDeliveryCustomAmount.value = incoming.customAmount;
            lxmfIncomingDeliveryCustomUnit.value = incoming.customUnit;
            return;
        }
        const bytes = incomingDeliveryBytesFromPresetKey(lxmfIncomingDeliveryPreset.value);
        if (bytes == null) {
            return;
        }
        await updateConfig({
            lxmf_delivery_transfer_limit_in_bytes: bytes,
        });
    }
    function onLxmfIncomingDeliveryCustomChange() {
        if (lxmfIncomingDeliveryPreset.value !== "custom") {
            return;
        }
        if (saveTimeouts.deliveryLimit) clearTimeout(saveTimeouts.deliveryLimit);
        saveTimeouts.deliveryLimit = setTimeout(async () => {
            const patchFn = exposedSetupState?.updateConfig ?? updateConfig;
            await patchFn({
                lxmf_delivery_transfer_limit_in_bytes: incomingDeliveryBytesFromCustom(
                    lxmfIncomingDeliveryCustomAmount.value,
                    lxmfIncomingDeliveryCustomUnit.value
                ),
            });
        }, 450);
    }
    function onPropagationTransferLimitChange() {
        if (saveTimeouts.propagationLimit) clearTimeout(saveTimeouts.propagationLimit);
        saveTimeouts.propagationLimit = setTimeout(async () => {
            const patchFn = exposedSetupState?.updateConfig ?? updateConfig;
            await patchFn({
                lxmf_propagation_transfer_limit_in_bytes: mbToBytes(propagationLimitInputMb.value),
            });
        }, 450);
    }
    function onPropagationSyncLimitChange() {
        if (saveTimeouts.propagationSyncLimit) clearTimeout(saveTimeouts.propagationSyncLimit);
        saveTimeouts.propagationSyncLimit = setTimeout(async () => {
            const patchFn = exposedSetupState?.updateConfig ?? updateConfig;
            await patchFn({
                lxmf_propagation_sync_limit_in_bytes: mbToBytes(propagationSyncLimitInputMb.value),
            });
        }, 450);
    }
    function onPropagationStampCostChange() {
        if (saveTimeouts.propagationStampCost) clearTimeout(saveTimeouts.propagationStampCost);
        saveTimeouts.propagationStampCost = setTimeout(async () => {
            let cost = Number(config.value.lxmf_propagation_node_stamp_cost);
            if (!Number.isFinite(cost) || cost < 13) {
                cost = 13;
            } else if (cost > 254) {
                cost = 254;
            }
            config.value.lxmf_propagation_node_stamp_cost = cost;
            const patchFn = exposedSetupState?.updateConfig ?? updateConfig;
            await patchFn({
                lxmf_propagation_node_stamp_cost: cost,
            });
        }, 450);
    }
    function formatTimeAgo(datetimeString) {
        return Utils.formatTimeAgo(datetimeString);
    }
    function formatSeconds(seconds) {
        if (seconds == null || Number.isNaN(Number(seconds))) return "0s";
        const total = Math.max(0, Number(seconds));
        if (total < 60) return `${Math.floor(total)}s`;
        const minutes = Math.floor(total / 60);
        if (minutes < 60) return `${minutes}m`;
        const hours = Math.floor(minutes / 60);
        if (hours < 24) return `${hours}h`;
        const days = Math.floor(hours / 24);
        return `${days}d`;
    }
    function formatByteSize(bytes) {
        const value = Number(bytes);
        if (!Number.isFinite(value) || value < 0) return "0 B";
        if (value < 1000) return `${Math.round(value)} B`;
        if (value < 1000 * 1000) return `${(value / 1000).toFixed(1)} KB`;
        if (value < 1000 * 1000 * 1000) return `${(value / (1000 * 1000)).toFixed(2)} MB`;
        return `${(value / (1000 * 1000 * 1000)).toFixed(2)} GB`;
    }
    function formatStorageUsage(stats) {
        if (!stats || typeof stats !== "object") {
            return "0 B";
        }
        const used = formatByteSize(stats.messagestore_bytes);
        const limitValue = Number(stats.messagestore_limit_bytes);
        if (!Number.isFinite(limitValue) || limitValue <= 0) {
            return used;
        }
        return `${used} / ${formatByteSize(limitValue)}`;
    }

    onBeforeUnmount(() => {
        isUnmounted = true;
        configLoadSeq += 1;
        nodesLoadSeq += 1;
        offWsEvent(WS_EVENTS.CONFIG, onConfigEvent);
        GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
        GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
        for (const timeoutKey of Object.keys(saveTimeouts)) {
            if (saveTimeouts[timeoutKey]) {
                clearTimeout(saveTimeouts[timeoutKey]);
            }
        }
    });

    function onIdentitySwitched() {
        for (const timeoutKey of Object.keys(saveTimeouts)) {
            if (saveTimeouts[timeoutKey]) {
                clearTimeout(saveTimeouts[timeoutKey]);
                saveTimeouts[timeoutKey] = null;
            }
        }
        configLoadSeq += 1;
        nodesLoadSeq += 1;
        void getConfig();
        void loadPropagationNodes();
    }

    onMounted(() => {
        isUnmounted = false;
        exposedSetupState = getCurrentInstance()?.setupState ?? null;
        onWsEvent(WS_EVENTS.CONFIG, onConfigEvent);
        GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
        GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);

        if (window.matchMedia && window.matchMedia("(max-width: 640px)").matches) {
            isLocalManagerCollapsed.value = true;
        }
        getConfig();
        loadPropagationNodes();
    });

    return {
        onWebsocketReconnected,
        onConfigEvent,
        getConfig,
        updateConfig,
        loadPropagationNodes,
        usePropagationNode,
        isPreferredNode,
        selectPreferredNode,
        stopUsingPropagationNode,
        syncManualHashDraftFromConfig,
        onManualHashPaste,
        pastePreferredHash,
        copyPreferredHash,
        copyLocalNodeHash,
        setPreferredFromDraft,
        useLocalPropagationNode,
        restartLocalPropagationNode,
        stopLocalPropagationNode,
        startLocalPropagationNode,
        announceNow,
        saveLocalNodeDisplayName,
        resetLocalNodeDisplayName,
        syncManagerInputsFromConfig,
        refreshPriorityNodePaths,
        requestPathForNode,
        nodePathFor,
        formatPathLabel,
        formatDestinationHash,
        onLxmfIncomingDeliveryPresetChange,
        onLxmfIncomingDeliveryCustomChange,
        onPropagationTransferLimitChange,
        onPropagationSyncLimitChange,
        onPropagationStampCostChange,
        formatTimeAgo,
        formatSeconds,
        formatByteSize,
        formatStorageUsage,
        onIdentitySwitched,
        t,
        searchTerm,
        sortBy,
        propagationNodes,
        config,
        manualHashDraft,
        isSavingPreferred,
        currentPage,
        itemsPerPage,
        saveTimeouts,
        isLocalManagerCollapsed,
        localNodeDisplayNameDraft,
        lxmfIncomingDeliveryPreset,
        lxmfIncomingDeliveryCustomAmount,
        lxmfIncomingDeliveryCustomUnit,
        propagationLimitInputMb,
        propagationSyncLimitInputMb,
        nodePathsByHash,
        incomingSizeOptions,
        sortOptions,
        localPropagationNode,
        localNodeIsRunning,
        localNodeStatsVisible,
        searchedPropagationNodes,
        sortedAndSearchedPropagationNodes,
        totalPages,
        startIndex,
        endIndex,
        paginatedNodes,
        bytesToMb,
        mbToBytes,
    };
}
