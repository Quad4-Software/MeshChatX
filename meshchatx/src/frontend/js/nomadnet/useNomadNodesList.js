// @ts-check
// SPDX-License-Identifier: 0BSD

import { onUnmounted, ref } from "vue";

import * as announcesApi from "../api/announces.js";

/**
 * Sidebar node-list state for NomadNetworkPage: announce list fetching,
 * debounced search, "load more" pagination, and per-request abort
 * handling. Each non-append fetch aborts the previous in-flight request
 * and only the latest request is allowed to clear isSearchingNodes.
 */
const NODES_LOAD_MAX_RETRIES = 8;
const NODES_LOAD_RETRY_BASE_MS = 1000;
const NODES_LOAD_RETRY_CAP_MS = 30000;
/** Matches the NomadNet sidebar load-time fixture of 800 nodes. */
export const NOMAD_NODES_MAP_CAP = 800;

function nodeAnnounceTs(node) {
    if (typeof node?._updated_at_ts === "number" && Number.isFinite(node._updated_at_ts)) {
        return node._updated_at_ts;
    }
    const ts = new Date(node?.updated_at).getTime();
    return Number.isFinite(ts) ? ts : 0;
}

function stampNodeSortKeys(node) {
    if (!node || typeof node !== "object") {
        return node;
    }
    if (typeof node._updated_at_ts !== "number") {
        node._updated_at_ts = nodeAnnounceTs(node);
    }
    if (node._created_at_ts === undefined) {
        const ts = new Date(node.created_at || node.updated_at).getTime();
        node._created_at_ts = Number.isFinite(ts) ? ts : 0;
    }
    return node;
}

export function useNomadNodesList() {
    const nodes = ref({});
    const totalNodesCount = ref(0);
    const hasMoreNodes = ref(true);
    const isLoadingMoreNodes = ref(false);
    const isSearchingNodes = ref(false);
    const nodesSearchTerm = ref("");
    const pageSize = ref(50);
    // Rows inserted by live announces must not inflate the pagination offset:
    // they were never part of a fetched page, so counting them skips real
    // server rows on load-more.
    const fetchedCount = ref(0);
    const nodesRefreshTimeout = ref(null);
    const nodesListAbortController = ref(null);
    const nodesLoadRetryCount = ref(0);
    let disposed = false;

    function capNodesMap() {
        const entries = Object.entries(nodes.value);
        if (entries.length <= NOMAD_NODES_MAP_CAP) {
            return;
        }
        entries.sort((a, b) => nodeAnnounceTs(a[1]) - nodeAnnounceTs(b[1]));
        const next = { ...nodes.value };
        const drop = entries.length - NOMAD_NODES_MAP_CAP;
        for (let i = 0; i < drop; i++) {
            delete next[entries[i][0]];
        }
        nodes.value = next;
    }

    function updateNodeFromAnnounce(announce) {
        const existing = nodes.value[announce.destination_hash];
        if (!existing) {
            nodes.value[announce.destination_hash] = stampNodeSortKeys({ ...announce });
            capNodesMap();
            return;
        }
        // Live announce broadcasts are slim: keep the stored first-seen
        // timestamp, user-set name and bumped heard count so sorting and
        // naming stay correct without a refetch. The slim announce payload
        // fabricates created_at=now and nulls custom_display_name, so the
        // stored row wins for both.
        const merged = {
            ...announce,
            created_at: existing.created_at || announce.created_at,
            custom_display_name:
                announce.custom_display_name !== undefined && announce.custom_display_name !== null
                    ? announce.custom_display_name
                    : existing.custom_display_name,
            announce_count:
                announce.announce_count !== undefined && announce.announce_count !== null
                    ? announce.announce_count
                    : (Number(existing.announce_count) || 0) + 1,
        };
        // Preserve the cached sort keys from the stored row. Re-announces must
        // refresh the row's counters and "announced ago" text in place, not
        // yank it to the top of the sorted list and shift every row under the
        // user's cursor.
        if (existing._updated_at_ts !== undefined) {
            merged._updated_at_ts = existing._updated_at_ts;
        } else {
            delete merged._updated_at_ts;
        }
        if (existing._created_at_ts !== undefined) {
            merged._created_at_ts = existing._created_at_ts;
        } else {
            delete merged._created_at_ts;
        }
        nodes.value[announce.destination_hash] = stampNodeSortKeys(merged);
    }

    async function getNomadnetworkNodeAnnounces(append = false) {
        // capture the controller that belongs to *this* call so a later,
        // superseding call can't have its own finally block clear the
        // loading state for an in-flight search out from under it.
        let myController = nodesListAbortController.value;
        try {
            if (!append) {
                if (nodesListAbortController.value) {
                    nodesListAbortController.value.abort();
                }
                nodesListAbortController.value = new AbortController();
                myController = nodesListAbortController.value;
                isSearchingNodes.value = true;
            } else if (!nodesListAbortController.value) {
                nodesListAbortController.value = new AbortController();
                myController = nodesListAbortController.value;
            }
            const offset = append ? fetchedCount.value : 0;
            const response = await announcesApi.listAnnounces({
                params: {
                    aspect: "nomadnetwork.node",
                    limit: pageSize.value,
                    offset: offset,
                    search: nodesSearchTerm.value,
                },
                signal: myController.signal,
            });

            const nodeAnnounces = response.data.announces;
            if (!append) {
                nodes.value = {};
                fetchedCount.value = 0;
            }
            fetchedCount.value += nodeAnnounces.length;

            totalNodesCount.value = response.data.total_count || 0;

            for (const nodeAnnounce of nodeAnnounces) {
                updateNodeFromAnnounce(nodeAnnounce);
            }
            capNodesMap();

            nodesLoadRetryCount.value = 0;
            hasMoreNodes.value = nodeAnnounces.length === pageSize.value;
        } catch (e) {
            if (window.api?.isCancel?.(e)) return;
            console.log(e);
            // A failed first page must self-heal. Startup and identity
            // switch can outlast the HTTP retry window, and nothing else
            // refetches this list except typing in the search box.
            if (disposed) return;
            if (!append && nodesLoadRetryCount.value < NODES_LOAD_MAX_RETRIES) {
                const delay = Math.min(
                    NODES_LOAD_RETRY_BASE_MS * 2 ** nodesLoadRetryCount.value,
                    NODES_LOAD_RETRY_CAP_MS
                );
                nodesLoadRetryCount.value += 1;
                if (nodesRefreshTimeout.value) {
                    clearTimeout(nodesRefreshTimeout.value);
                }
                nodesRefreshTimeout.value = setTimeout(() => {
                    if (disposed) return;
                    getNomadnetworkNodeAnnounces();
                }, delay);
            }
        } finally {
            isLoadingMoreNodes.value = false;
            if (!append && nodesListAbortController.value === myController) {
                isSearchingNodes.value = false;
            }
        }
    }

    async function loadMoreNodes() {
        if (isLoadingMoreNodes.value || !hasMoreNodes.value) return;
        isLoadingMoreNodes.value = true;
        await getNomadnetworkNodeAnnounces(true);
    }

    function onNodesSearchChanged(term) {
        nodesSearchTerm.value = term;
        isSearchingNodes.value = true;
        if (nodesRefreshTimeout.value) {
            clearTimeout(nodesRefreshTimeout.value);
        }
        nodesRefreshTimeout.value = setTimeout(() => {
            getNomadnetworkNodeAnnounces();
        }, 500);
    }

    // A pending debounce must not fire after the component is gone.
    onUnmounted(() => {
        disposed = true;
        if (nodesRefreshTimeout.value) {
            clearTimeout(nodesRefreshTimeout.value);
            nodesRefreshTimeout.value = null;
        }
    });

    return {
        nodes,
        totalNodesCount,
        hasMoreNodes,
        isLoadingMoreNodes,
        isSearchingNodes,
        nodesSearchTerm,
        pageSize,
        nodesRefreshTimeout,
        nodesListAbortController,
        updateNodeFromAnnounce,
        getNomadnetworkNodeAnnounces,
        loadMoreNodes,
        onNodesSearchChanged,
    };
}
