// SPDX-License-Identifier: 0BSD

import DialogUtils from "../DialogUtils";
import DownloadUtils from "../DownloadUtils";
import GlobalEmitter from "../GlobalEmitter";
import ToastUtils from "../ToastUtils";
import NotificationUtils from "../NotificationUtils";
import { lxmfConversationListPreview } from "../lxmfConversationPreview";
import {
    conversationListSignature as buildConversationListSignature,
    syncConversationListInPlace,
} from "../lxmfConversationListSync";
import { isRetryableHttpError } from "../httpRetry.js";
import { apiPath, EMITTER_EVENTS } from "../constants";
import * as announcesApi from "../api/announces.js";
import * as lxmfApi from "../api/lxmf.js";
import {
    messagesPageStaticMethods as messagesStaticMethodsBridge,
    messagesPageMethodImpl as messagesMethodImplBridge,
} from "./messagesPageBridge.js";

export const MESSAGES_PEERS_MAP_CAP = 1000;
const STATE_BY_MESSAGE_HASH_CAP = 200;

function peerAnnounceTime(peer) {
    const raw = peer?.updated_at ?? peer?.last_heard ?? 0;
    if (typeof raw === "number" && Number.isFinite(raw)) {
        return raw;
    }
    const parsed = Date.parse(raw);
    return Number.isFinite(parsed) ? parsed : 0;
}

export function capMessagesPeersMap(peersMap, cap = MESSAGES_PEERS_MAP_CAP) {
    if (!peersMap || typeof peersMap !== "object") {
        return;
    }
    const keys = Object.keys(peersMap);
    if (keys.length <= cap) {
        return;
    }
    const ranked = keys.map((hash) => ({ hash, t: peerAnnounceTime(peersMap[hash]) }));
    ranked.sort((a, b) => a.t - b.t);
    const excess = keys.length - cap;
    for (let i = 0; i < excess; i++) {
        delete peersMap[ranked[i].hash];
    }
}

function pruneStateByMessageHash(conversations) {
    if (!Array.isArray(conversations)) {
        return;
    }
    for (const conv of conversations) {
        const map = conv?._stateByMessageHash;
        if (!map || typeof map !== "object") {
            continue;
        }
        const keys = Object.keys(map);
        if (keys.length <= STATE_BY_MESSAGE_HASH_CAP) {
            continue;
        }
        const drop = keys.length - STATE_BY_MESSAGE_HASH_CAP;
        for (let i = 0; i < drop; i++) {
            delete map[keys[i]];
        }
    }
}

export function useMessageListData(options = {}) {
    const {
        announcesLoaded,
        announcesAbortController,
        isSearchingAnnounces,
        peers,
        pageSize,
        peersSearchTerm,
        totalPeersCount,
        hasMoreAnnounces,
        isLoadingMoreAnnounces,
        conversationsAbortController,
        conversations,
        isLoadingConversations,
        conversationListSignature,
        hasLoadedConversations,
        hasMoreConversations,
        isLoadingMore,
        pinnedPeerHashes,
        config,
        folders,
        selectedFolderId,
        foldersImportInputRef,
        panes,
        selectedPeer,
        updatePeerFromAnnounce,
        buildConversationQueryParams,
        syncOpenPaneIdentity,
        requestConversationsRefresh,
        t,
        getMessagesFetchGeneration,
    } = options;

    function fetchGeneration() {
        return typeof getMessagesFetchGeneration === "function" ? getMessagesFetchGeneration() : 0;
    }

    let _announcesSilentRefreshInFlight = false;
    let _skipSelectedFolderRestore = false;
    let nextConversationOffset = null;

    async function getLxmfDeliveryAnnounces(append = false) {
        if (!append) {
            announcesLoaded.value = true;
        }
        // capture the controller that belongs to *this* call so a later,
        // superseding call can't have its own finally block clear the
        // loading state for an in-flight search out from under it.
        let myController = announcesAbortController.value;
        try {
            if (!append) {
                if (announcesAbortController.value) {
                    announcesAbortController.value.abort();
                }
                announcesAbortController.value = new AbortController();
                myController = announcesAbortController.value;
                isSearchingAnnounces.value = true;
            } else if (!announcesAbortController.value) {
                announcesAbortController.value = new AbortController();
                myController = announcesAbortController.value;
            }
            if (!append) {
                // Wipe before the await, not after: announces pushed over
                // the websocket while the request is in flight must not be
                // discarded when the response lands.
                peers.value = {};
            }
            const offset = append ? Object.keys(peers.value).length : 0;
            const response = await announcesApi.listAnnounces({
                params: {
                    aspect: "lxmf.delivery",
                    limit: pageSize.value,
                    offset: offset,
                    search: peersSearchTerm.value,
                },
                signal: myController.signal,
            });

            if (myController.signal.aborted || announcesAbortController.value !== myController) return;
            const newAnnounces = response.data.announces;

            totalPeersCount.value = response.data.total_count || 0;

            for (const ann of newAnnounces) {
                updatePeerFromAnnounce(ann);
            }
            capMessagesPeersMap(peers.value);

            hasMoreAnnounces.value = newAnnounces.length === pageSize.value;
        } catch (e) {
            if (myController?.signal.aborted || window.api?.isCancel?.(e)) return;
            console.log(e);
            if (!append) {
                // Allow the next tab activation to retry; otherwise a
                // fetch that fails during backend cold start (Android)
                // leaves the announces tab empty until a manual search.
                announcesLoaded.value = false;
            }
        } finally {
            if (announcesAbortController.value === myController) {
                isLoadingMoreAnnounces.value = false;
                if (!append) {
                    isSearchingAnnounces.value = false;
                }
            }
        }
    }

    async function refreshAnnouncesSilently() {
        if (!announcesLoaded.value) {
            return;
        }
        if (isSearchingAnnounces.value || isLoadingMoreAnnounces.value || _announcesSilentRefreshInFlight) {
            return;
        }
        _announcesSilentRefreshInFlight = true;
        const controller = announcesAbortController.value;
        const search = peersSearchTerm.value;
        try {
            const response = await announcesApi.listAnnounces({
                params: {
                    aspect: "lxmf.delivery",
                    limit: pageSize.value,
                    offset: 0,
                    search,
                },
            });
            if (
                controller?.signal.aborted ||
                controller !== announcesAbortController.value ||
                search !== peersSearchTerm.value
            )
                return;
            totalPeersCount.value = response.data.total_count || 0;
            for (const ann of response.data.announces || []) {
                updatePeerFromAnnounce(ann);
            }
            capMessagesPeersMap(peers.value);
        } catch (e) {
            console.log(e);
        } finally {
            _announcesSilentRefreshInFlight = false;
        }
    }

    async function loadMoreAnnounces() {
        if (isLoadingMoreAnnounces.value || !hasMoreAnnounces.value) return;
        isLoadingMoreAnnounces.value = true;
        await getLxmfDeliveryAnnounces(true);
    }

    async function getLxmfDeliveryAnnounce(destinationHash) {
        try {
            // fetch announce for destination hash
            const response = await announcesApi.listAnnounces({
                params: {
                    destination_hash: destinationHash,
                    limit: 1,
                },
            });

            // update ui
            const lxmfDeliveryAnnounces = response.data.announces;
            for (const lxmfDeliveryAnnounce of lxmfDeliveryAnnounces) {
                updatePeerFromAnnounce(lxmfDeliveryAnnounce);
            }
            capMessagesPeersMap(peers.value);
        } catch (e) {
            // do nothing if failed to load announce
            console.log(e);
        }
    }

    async function getConversations(append = false) {
        let myController = conversationsAbortController.value;
        try {
            if (!append) {
                if (conversationsAbortController.value) {
                    conversationsAbortController.value.abort();
                }
                conversationsAbortController.value = new AbortController();
                myController = conversationsAbortController.value;
            } else if (!conversationsAbortController.value) {
                conversationsAbortController.value = new AbortController();
                myController = conversationsAbortController.value;
            }
            // Empty list means there is nothing to render while a new
            // query lands. Keep the loading state up so the empty-state
            // for a different filter does not flash in between fetches.
            const shouldShowInitialLoading = !append && conversations.value.length === 0;
            if (shouldShowInitialLoading) {
                isLoadingConversations.value = true;
            }

            const filters = buildConversationQueryParams();
            const limit = pageSize.value;
            let offset = append ? (nextConversationOffset ?? conversations.value.length) : 0;
            const newConversations = [];
            do {
                const response = await lxmfApi.listConversations({
                    params: { ...filters, limit, offset },
                    signal: myController.signal,
                });
                if (!response || myController.signal.aborted || conversationsAbortController.value !== myController) {
                    return;
                }
                const { conversations: rows, next_offset: next } = response.data;
                newConversations.push(...rows);
                if (next === undefined) {
                    offset = rows.length === limit ? offset + rows.length : null;
                    break;
                }
                offset = Number.isSafeInteger(next) && next > offset ? next : null;
            } while (offset !== null && newConversations.length < limit);
            nextConversationOffset = offset;
            hasMoreConversations.value = offset !== null;
            if (append) {
                const byHash = new Map(conversations.value.map((row) => [row.destination_hash, row]));
                for (const row of newConversations) {
                    const existing = byHash.get(row.destination_hash);
                    if (existing) Object.assign(existing, row);
                    else byHash.set(row.destination_hash, row);
                }
                conversations.value = Array.from(byHash.values());
                conversationListSignature.value = buildConversationListSignature(conversations.value);
            } else {
                const nextSignature = buildConversationListSignature(newConversations);
                if (nextSignature === conversationListSignature.value) {
                    hasLoadedConversations.value = true;
                    pruneStateByMessageHash(conversations.value);
                    // Open panes can still be unread if mark-as-read raced an earlier fetch.
                    messagesStaticMethodsBridge.dismissUnreadForVisiblePanes();
                    syncOpenPaneIdentity();
                    return;
                }
                conversationListSignature.value = nextSignature;
                if (!syncConversationListInPlace(conversations.value, newConversations)) {
                    conversations.value = conversations.value.slice();
                }
            }

            for (const conversation of newConversations) {
                if (!conversation?.destination_hash) continue;
                const existingPeer = peers.value[conversation.destination_hash] || {};
                let displayName = conversation.display_name ?? existingPeer.display_name;
                if (
                    displayName === "Anonymous Peer" &&
                    existingPeer.display_name &&
                    existingPeer.display_name !== "Anonymous Peer"
                ) {
                    displayName = existingPeer.display_name;
                }
                peers.value[conversation.destination_hash] = {
                    ...existingPeer,
                    destination_hash: conversation.destination_hash,
                    display_name: displayName,
                    custom_display_name: conversation.custom_display_name ?? existingPeer.custom_display_name,
                    contact_image: conversation.contact_image ?? existingPeer.contact_image,
                    lxmf_user_icon: conversation.lxmf_user_icon ?? existingPeer.lxmf_user_icon,
                    updated_at: conversation.updated_at ?? existingPeer.updated_at,
                    is_tracking: conversation.is_tracking ?? existingPeer.is_tracking,
                };
                const live =
                    conversations.value.find((row) => row?.destination_hash === conversation.destination_hash) ||
                    conversation;
                if (
                    displayName &&
                    displayName !== "Anonymous Peer" &&
                    (!live.display_name || live.display_name === "Anonymous Peer") &&
                    !live.custom_display_name
                ) {
                    live.display_name = displayName;
                }
            }
            capMessagesPeersMap(peers.value);
            pruneStateByMessageHash(conversations.value);
            syncOpenPaneIdentity();

            hasLoadedConversations.value = true;
            if (!append) {
                messagesStaticMethodsBridge.dismissUnreadForVisiblePanes();
            }
        } catch (e) {
            if (window.api?.isCancel?.(e)) return;
            console.log(e);
        } finally {
            if (conversationsAbortController.value === myController) {
                isLoadingConversations.value = false;
                isLoadingMore.value = false;
            }
        }
    }

    async function loadConversationPins() {
        const generation = fetchGeneration();
        try {
            const response = await window.api.get(apiPath("/lxmf/conversation-pins"));
            if (generation !== fetchGeneration()) {
                return;
            }
            pinnedPeerHashes.value = response.data.peer_hashes || [];
        } catch (e) {
            console.log(e);
        }
    }

    async function onToggleConversationPin(destinationHash) {
        try {
            const response = await window.api.post(apiPath("/lxmf/conversation-pins/toggle"), {
                destination_hash: destinationHash,
            });
            pinnedPeerHashes.value = response.data.peer_hashes || [];
        } catch (e) {
            ToastUtils.error(t("messages.failed_toggle_pin"));
            console.log(e);
        }
    }

    function peerHashFromMessage(msg) {
        const mine = (config.value?.lxmf_address_hash || "").toLowerCase();
        const source = (msg?.source_hash || "").toLowerCase();
        if (mine && source === mine) {
            return msg.destination_hash;
        }
        if (msg?.source_hash) {
            return msg.source_hash;
        }
        return msg?.destination_hash;
    }

    function peerDisplayNameForConversationSidebar(peerHash) {
        const conv = conversations.value.find((c) => c.destination_hash === peerHash);
        if (conv) {
            return conv.custom_display_name ?? conv.display_name ?? "Anonymous Peer";
        }
        const peer = peers.value[peerHash];
        return peer?.custom_display_name ?? peer?.display_name ?? "Anonymous Peer";
    }

    function onOutboundComposeEnqueued(payload) {
        if (!payload || !payload.peerHash) {
            return;
        }
        updateOutboundPreview(payload.peerHash, {
            content: payload.previewText || "",
            title: payload.title || "",
            fields: payload.fields || {},
            hash: payload.pendingHash || "",
            source_hash: config.value?.lxmf_address_hash,
            timestamp: Math.floor(Date.now() / 1000),
            is_incoming: false,
        });
    }

    function onOutboundMessageCreated(msg) {
        updateOutboundPreview(peerHashFromMessage(msg), msg);
    }

    function updateOutboundPreview(peerHash, msg) {
        if (!peerHash) return;
        const preview = lxmfConversationListPreview(msg, {
            myLxmfAddressHash: config.value?.lxmf_address_hash || "",
            peerDisplayName: peerDisplayNameForConversationSidebar(peerHash),
            t,
        });
        const fields = msg.fields;
        const latest = {
            latest_message_preview: preview,
            latest_message_title: msg.title,
            latest_message_created_at: msg.timestamp,
            updated_at: new Date(msg.timestamp * 1000).toISOString(),
            has_attachments: Boolean(fields?.image || fields?.audio || fields?.file_attachments?.length),
        };
        const conversation = conversations.value.find((c) => c.destination_hash === peerHash);
        if (conversation) {
            Object.assign(conversation, latest);
            return;
        }
        const selected = selectedPeer.value?.destination_hash === peerHash ? selectedPeer.value : null;
        const peer = peers.value[peerHash] ?? selected;
        conversations.value.unshift({
            destination_hash: peerHash,
            display_name: peer?.display_name ?? selected?.display_name ?? "Anonymous Peer",
            custom_display_name: peer?.custom_display_name ?? selected?.custom_display_name ?? null,
            contact_image: peer?.contact_image ?? null,
            lxmf_user_icon: peer?.lxmf_user_icon ?? null,
            is_unread: false,
            is_tracking: peer?.is_tracking ?? false,
            failed_messages_count: 0,
            is_contact: peer?.is_contact ?? false,
            ...latest,
        });
        resolvePeerDisplayName(peerHash);
    }

    function onOutboundMessageStateUpdated(msg) {
        const peerHash = peerHashFromMessage(msg);
        const conv = conversations.value.find((c) => c.destination_hash === peerHash);
        if (!conv) return;

        // Track state per message hash. A single conversation-level
        // _lastKnownState misattributes transitions when updates for
        // different messages arrive interleaved, corrupting the
        // failed_messages_count delta.
        const msgKey = msg.hash || "__unknown__";
        if (!conv._stateByMessageHash) {
            conv._stateByMessageHash = {};
        }
        const oldState = conv._stateByMessageHash[msgKey];
        const newState = msg.state;
        conv._stateByMessageHash[msgKey] = newState;
        pruneStateByMessageHash([conv]);

        if (newState === "failed" && oldState !== "failed") {
            conv.failed_messages_count = (conv.failed_messages_count || 0) + 1;
        } else if (oldState === "failed" && newState !== "failed") {
            conv.failed_messages_count = Math.max(0, (conv.failed_messages_count || 1) - 1);
        }
    }

    async function resolvePeerDisplayName(peerHash) {
        try {
            const response = await lxmfApi.listConversations({
                params: { search: peerHash, limit: 1 },
            });
            const results = response.data.conversations;
            if (!results || results.length === 0) return;

            const fresh = results[0];
            if (fresh.destination_hash !== peerHash) return;

            const conv = conversations.value.find((c) => c.destination_hash === peerHash);
            if (conv) {
                if (fresh.display_name && fresh.display_name !== "Anonymous Peer") {
                    conv.display_name = fresh.display_name;
                }
                if (fresh.custom_display_name) conv.custom_display_name = fresh.custom_display_name;
                if (fresh.contact_image) conv.contact_image = fresh.contact_image;
                if (fresh.lxmf_user_icon) conv.lxmf_user_icon = fresh.lxmf_user_icon;
                if (fresh.is_contact) conv.is_contact = fresh.is_contact;
            }

            for (const pane of panes.value) {
                if (!pane.peer || pane.peer.destination_hash !== peerHash) {
                    continue;
                }
                const incomingName = fresh.display_name;
                const shouldUpdate =
                    incomingName && incomingName !== "Anonymous Peer" && incomingName !== pane.peer.display_name;
                if (shouldUpdate) {
                    pane.peer = {
                        ...pane.peer,
                        display_name: incomingName,
                        custom_display_name: fresh.custom_display_name ?? pane.peer.custom_display_name,
                    };
                }
            }
        } catch {
            // non-critical
        }
    }

    function selectedFolderStorageKey() {
        const id = String(config.value?.identity_hash || "anon")
            .toLowerCase()
            .replace(/[^0-9a-f]/g, "")
            .slice(0, 16);
        return `meshchatx_messages_selected_folder_id_${id || "anon"}`;
    }

    function persistSelectedFolder() {
        if (typeof localStorage === "undefined") {
            return;
        }
        try {
            if (selectedFolderId.value != null) {
                localStorage.setItem(selectedFolderStorageKey(), String(selectedFolderId.value));
            } else {
                localStorage.removeItem(selectedFolderStorageKey());
            }
        } catch {
            // ignore storage errors
        }
    }

    function restoreSelectedFolder() {
        if (typeof localStorage === "undefined") {
            return;
        }
        try {
            const raw = localStorage.getItem(selectedFolderStorageKey());
            if (raw == null) {
                return;
            }
            const id = Number(raw);
            const folderExists = Array.isArray(folders.value) && folders.value.some((f) => f.id === id);
            if (folderExists) {
                selectedFolderId.value = id;
            } else {
                localStorage.removeItem(selectedFolderStorageKey());
            }
        } catch {
            // ignore storage errors
        }
    }

    async function getFolders() {
        const generation = fetchGeneration();
        try {
            const response = await window.api.get(apiPath("/lxmf/folders"));
            if (generation !== fetchGeneration()) {
                return;
            }
            folders.value = response.data;
            if (_skipSelectedFolderRestore) {
                _skipSelectedFolderRestore = false;
            } else {
                restoreSelectedFolder();
            }
        } catch (e) {
            if (!isRetryableHttpError(e)) {
                console.error("Failed to load folders", e);
            }
        }
    }

    async function onCreateFolder(name) {
        try {
            await window.api.post(apiPath("/lxmf/folders"), { name });
            await getFolders();
            ToastUtils.success(t("messages.folder_created"));
        } catch {
            ToastUtils.error(t("messages.failed_create_folder"));
        }
    }

    async function onRenameFolder({ id, name }) {
        try {
            await window.api.patch(apiPath(`/lxmf/folders/${id}`), { name });
            await getFolders();
            ToastUtils.success(t("messages.folder_renamed"));
        } catch {
            ToastUtils.error(t("messages.failed_rename_folder"));
        }
    }

    async function onDeleteFolder(id) {
        try {
            await window.api.delete(apiPath(`/lxmf/folders/${id}`));
            if (selectedFolderId.value === id) {
                selectedFolderId.value = null;
                persistSelectedFolder();
            }
            await getFolders();
            await getConversations();
            ToastUtils.success(t("messages.folder_deleted"));
        } catch {
            ToastUtils.error(t("messages.failed_delete_folder"));
        }
    }

    async function onMoveToFolder({ peer_hashes, folder_id }) {
        try {
            // Treat 0 as null (Uncategorized) for the backend
            const targetFolderId = folder_id === 0 ? null : folder_id;
            await window.api.post(apiPath("/lxmf/conversations/move-to-folder"), {
                peer_hashes,
                folder_id: targetFolderId,
            });
            await getConversations();
            ToastUtils.success(t("messages.moved_to_folder"));
        } catch {
            ToastUtils.error(t("messages.failed_move_folder"));
        }
    }

    async function onBulkMarkAsRead(destination_hashes) {
        try {
            await window.api.post(apiPath("/lxmf/conversations/bulk-mark-as-read"), {
                destination_hashes,
            });
            GlobalEmitter.emit(EMITTER_EVENTS.NOTIFICATIONS_CHANGED);
            for (const h of destination_hashes || []) {
                NotificationUtils.clearMessageNotifications(h);
            }
            await getConversations();
            ToastUtils.success(t("messages.marked_read"));
        } catch {
            ToastUtils.error(t("messages.failed_mark_read"));
        }
    }

    async function onMarkAllAsRead() {
        try {
            await window.api.post(apiPath("/lxmf/conversations/bulk-mark-as-read"), {
                mark_all: true,
            });
            GlobalEmitter.emit(EMITTER_EVENTS.NOTIFICATIONS_CHANGED);
            NotificationUtils.clearAllMessageNotifications();
            await messagesStaticMethodsBridge.getConversations();
            ToastUtils.success(t("messages.marked_all_read"));
        } catch {
            ToastUtils.error(t("messages.failed_mark_read"));
        }
    }

    async function onBulkDelete(destination_hashes) {
        try {
            const confirmed = await DialogUtils.confirm(
                t("messages.delete_conversations_confirm"),
                t("messages.delete_conversations_title")
            );
            if (!confirmed) return;

            await window.api.post(apiPath("/lxmf/conversations/bulk-delete"), {
                destination_hashes,
            });
            await getConversations();
            ToastUtils.success(t("messages.conversations_deleted"));
        } catch {
            ToastUtils.error(t("messages.failed_delete_conversations"));
        }
    }

    async function onExportFolders() {
        try {
            const response = await window.api.get(apiPath("/lxmf/folders/export"));
            const data = JSON.stringify(response.data, null, 2);
            const blob = new Blob([data], { type: "application/json" });
            await DownloadUtils.downloadFile(`meshchatx-folders-${new Date().toISOString().slice(0, 10)}.json`, blob);
        } catch {
            ToastUtils.error(t("messages.failed_export_folders"));
        }
    }

    function onImportFolders() {
        const input = foldersImportInputRef.value;
        if (input && typeof input.click === "function") {
            input.click();
        }
    }

    async function onMessagesImported() {
        await getConversations();
    }

    function onFoldersImportFileSelected(event) {
        const target = event.target;
        const file = target.files?.[0];
        target.value = "";
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (re) => {
            try {
                const data = JSON.parse(re.target.result);
                await window.api.post(apiPath("/lxmf/folders/import"), data);
                await getFolders();
                await getConversations();
                ToastUtils.success(t("messages.folders_imported"));
            } catch {
                ToastUtils.error(t("messages.failed_import_folders"));
            }
        };
        reader.readAsText(file);
    }

    function onFolderClick(folderId) {
        selectedFolderId.value = folderId;
        persistSelectedFolder();
        requestConversationsRefresh();
    }

    return {
        getLxmfDeliveryAnnounces,
        refreshAnnouncesSilently,
        loadMoreAnnounces,
        getLxmfDeliveryAnnounce,
        getConversations,
        loadConversationPins,
        onToggleConversationPin,
        peerHashFromMessage,
        peerDisplayNameForConversationSidebar,
        onOutboundComposeEnqueued,
        onOutboundMessageCreated,
        onOutboundMessageStateUpdated,
        resolvePeerDisplayName,
        selectedFolderStorageKey,
        persistSelectedFolder,
        restoreSelectedFolder,
        getFolders,
        onCreateFolder,
        onRenameFolder,
        onDeleteFolder,
        onMoveToFolder,
        onBulkMarkAsRead,
        onMarkAllAsRead,
        onBulkDelete,
        onExportFolders,
        onImportFolders,
        onMessagesImported,
        onFoldersImportFileSelected,
        onFolderClick,
        markSkipSelectedFolderRestore: () => {
            _skipSelectedFolderRestore = true;
        },
    };
}
