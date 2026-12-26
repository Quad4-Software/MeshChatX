// SPDX-License-Identifier: 0BSD

import { computed } from "vue";
import { apiPath } from "../../js/constants";
import * as announcesApi from "../../js/api/announces.js";
import ToastUtils from "../../js/ToastUtils";
import DialogUtils from "../../js/DialogUtils";

export function useCallPageDirectory(ctx) {
    const t = ctx.t;
    const callHistory = ctx.callHistory;
    const callHistorySearch = ctx.callHistorySearch;
    const callHistoryLimit = ctx.callHistoryLimit;
    const callHistoryOffset = ctx.callHistoryOffset;
    const hasMoreCallHistory = ctx.hasMoreCallHistory;
    const searchDebounceTimers = ctx.searchDebounceTimers;
    const discoverySearch = ctx.discoverySearch;
    const discoveryAnnounces = ctx.discoveryAnnounces;
    const totalDiscoveryCount = ctx.totalDiscoveryCount;
    const discoveryLimit = ctx.discoveryLimit;
    const discoveryOffset = ctx.discoveryOffset;
    const hasMoreDiscovery = ctx.hasMoreDiscovery;
    const contacts = ctx.contacts;
    const isContactModalOpen = ctx.isContactModalOpen;
    const editingContact = ctx.editingContact;
    const contactForm = ctx.contactForm;
    const destinationHash = ctx.destinationHash;
    const selectedSuggestionIndex = ctx.selectedSuggestionIndex;
    const isCallInputFocused = ctx.isCallInputFocused;

    async function addContactFromHistory(entry) {
        editingContact.value = null;
        contactForm.value = {
            name: entry.remote_identity_name || "",
            remote_identity_hash: entry.remote_identity_hash || "",
            lxmf_address: entry.remote_destination_hash || "",
            lxst_address: entry.remote_telephony_hash || "",
            preferred_ringtone_id: null,
        };
        isContactModalOpen.value = true;
    }
    function openMessageFromHistory(entry) {
        const hash = entry.remote_destination_hash || entry.remote_identity_hash;
        if (!hash) return;
        ctx.resolveRouter().push({ name: "messages", params: { destinationHash: hash } });
    }
    async function getHistory(loadMore = false) {
        const generation = ctx.callDataGeneration;
        try {
            if (!loadMore) {
                callHistoryOffset.value = 0;
            }

            const response = await window.api.get(
                apiPath(
                    `/telephone/history?limit=${callHistoryLimit.value}&offset=${callHistoryOffset.value}${
                        callHistorySearch.value ? `&search=${encodeURIComponent(callHistorySearch.value)}` : ""
                    }`
                )
            );

            if (generation !== ctx.callDataGeneration) {
                return;
            }

            const newItems = response.data.call_history || [];
            if (loadMore) {
                callHistory.value = [...callHistory.value, ...newItems];
            } else {
                callHistory.value = newItems;
            }

            hasMoreCallHistory.value = newItems.length === callHistoryLimit.value;
            ctx.hydrateContactVisuals();
        } catch (e) {
            console.log(e);
        }
    }
    async function loadMoreCallHistory() {
        callHistoryOffset.value += callHistoryLimit.value;
        await ctx.getHistory(true);
    }
    // Each search box gets its own timer so typing in one input cannot
    // cancel another input's pending search.
    function debounceSearch(key, fn, delayMs) {
        clearTimeout(searchDebounceTimers.value[key]);
        searchDebounceTimers.value[key] = setTimeout(() => {
            delete searchDebounceTimers.value[key];
            fn();
        }, delayMs);
    }
    function onCallHistorySearchInput() {
        debounceSearch("callHistory", () => ctx.getHistory(), 500);
    }
    async function getDiscovery(loadMore = false) {
        try {
            if (!loadMore) {
                discoveryOffset.value = 0;
                hasMoreDiscovery.value = true;
            }

            const response = await announcesApi.listAnnounces({
                params: {
                    aspect: "lxst.telephony",
                    limit: discoveryLimit.value,
                    offset: discoveryOffset.value,
                    search: discoverySearch.value,
                },
            });

            const newItems = response.data.announces || [];
            totalDiscoveryCount.value = response.data.total_count || 0;
            if (loadMore) {
                discoveryAnnounces.value = [...discoveryAnnounces.value, ...newItems];
            } else {
                discoveryAnnounces.value = newItems;
            }

            hasMoreDiscovery.value = newItems.length === discoveryLimit.value;
        } catch (e) {
            console.log(e);
        }
    }
    async function loadMoreDiscovery() {
        discoveryOffset.value += discoveryLimit.value;
        await ctx.getDiscovery(true);
    }
    function onDiscoverySearchInput() {
        debounceSearch("discovery", () => ctx.getDiscovery(), 500);
    }
    async function clearHistory() {
        if (!(await DialogUtils.confirm(t("common.delete_confirm")))) return;
        try {
            await window.api.delete(apiPath("/telephone/history"));
            callHistory.value = [];
            await ctx.markMissedCallsViewed();
            ToastUtils.success(t("call.call_history_cleared"));
        } catch (e) {
            console.error(e);
            ToastUtils.error(t("call.failed_to_clear_call_history"));
        }
    }
    async function blockIdentity(hash) {
        if (!(await DialogUtils.confirm(t("call.banish_identity_confirm")))) return;
        try {
            await window.api.post(apiPath("/blocked-destinations"), {
                destination_hash: hash,
            });
            ToastUtils.success(t("call.identity_banished"));
            ctx.getHistory();
        } catch {
            ToastUtils.error(t("call.failed_to_banish_identity"));
        }
    }
    function handleCallInputUp() {
        if (newCallSuggestions.value.length > 0) {
            if (selectedSuggestionIndex.value > 0) {
                selectedSuggestionIndex.value--;
            } else {
                selectedSuggestionIndex.value = newCallSuggestions.value.length - 1;
            }
        }
    }
    function handleCallInputDown() {
        if (newCallSuggestions.value.length > 0) {
            if (selectedSuggestionIndex.value < newCallSuggestions.value.length - 1) {
                selectedSuggestionIndex.value++;
            } else {
                selectedSuggestionIndex.value = 0;
            }
        }
    }
    function handleCallInputEnter() {
        if (selectedSuggestionIndex.value >= 0 && selectedSuggestionIndex.value < newCallSuggestions.value.length) {
            const suggestion = newCallSuggestions.value[selectedSuggestionIndex.value];
            selectSuggestion(suggestion);
        } else {
            ctx.call(destinationHash.value);
        }
    }
    function selectSuggestion(suggestion) {
        destinationHash.value = suggestion.hash;
        isCallInputFocused.value = false;
        selectedSuggestionIndex.value = -1;
        ctx.call(destinationHash.value);
    }
    function onCallInputBlur() {
        // Delay blur to allow mousedown on suggestions
        setTimeout(() => {
            isCallInputFocused.value = false;
            selectedSuggestionIndex.value = -1;
        }, 200);
    }

    const newCallSuggestions = computed(() => {
        if (!isCallInputFocused.value) return [];

        const search = destinationHash.value.toLowerCase().trim();
        const suggestions = [];
        const seenHashes = new Set();

        // 1. Check contacts
        contacts.value.forEach((c) => {
            if (!seenHashes.has(c.remote_identity_hash)) {
                if (
                    !search ||
                    c.name.toLowerCase().includes(search) ||
                    c.remote_identity_hash.toLowerCase().includes(search)
                ) {
                    suggestions.push({
                        name: c.name,
                        hash: c.remote_telephony_hash || c.remote_destination_hash || c.remote_identity_hash,
                        type: "contact",
                        icon: "account",
                    });
                    seenHashes.add(c.remote_identity_hash);
                }
            }
        });

        // 2. Check call history
        callHistory.value.forEach((h) => {
            if (!seenHashes.has(h.remote_identity_hash)) {
                if (
                    !search ||
                    (h.remote_identity_name && h.remote_identity_name.toLowerCase().includes(search)) ||
                    h.remote_identity_hash.toLowerCase().includes(search)
                ) {
                    suggestions.push({
                        name: h.remote_identity_name || h.remote_identity_hash.substring(0, 8),
                        hash: h.remote_telephony_hash || h.remote_destination_hash || h.remote_identity_hash,
                        type: "history",
                        icon: "history",
                    });
                    seenHashes.add(h.remote_identity_hash);
                }
            }
        });

        return suggestions.slice(0, 8);
    });

    return {
        addContactFromHistory,
        openMessageFromHistory,
        getHistory,
        loadMoreCallHistory,
        debounceSearch,
        onCallHistorySearchInput,
        getDiscovery,
        loadMoreDiscovery,
        onDiscoverySearchInput,
        clearHistory,
        blockIdentity,
        handleCallInputUp,
        handleCallInputDown,
        handleCallInputEnter,
        selectSuggestion,
        onCallInputBlur,
        newCallSuggestions,
    };
}
