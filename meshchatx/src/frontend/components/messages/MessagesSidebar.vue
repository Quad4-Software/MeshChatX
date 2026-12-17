<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div :class="sidebarRootClass">
        <div
            v-if="effectiveCollapsed"
            :class="['flex flex-col h-full min-h-0 bg-sem-surface border-sem-border', edgeBorderClass]"
        >
            <div class="hidden sm:flex h-10 shrink-0 items-center justify-center border-b border-sem-border px-2">
                <button
                    type="button"
                    class="p-1.5 rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                    @click="$emit('toggle-collapse')"
                >
                    <MaterialDesignIcon :icon-name="collapsedStripChevronIcon" class="size-5" />
                </button>
            </div>
            <div class="flex flex-col items-center gap-1 py-2 px-1 border-b border-sem-border">
                <button
                    type="button"
                    class="p-2 rounded-xl transition-colors"
                    :class="
                        tab === 'conversations'
                            ? 'bg-sem-action-primary text-sem-action-primary-text'
                            : 'text-sem-fg-muted hover:bg-sem-surface-muted'
                    "
                    @click="tab = 'conversations'"
                >
                    <MaterialDesignIcon icon-name="message-text" class="size-6" />
                </button>
                <button
                    type="button"
                    class="p-2 rounded-xl transition-colors"
                    :class="
                        tab === 'announces'
                            ? 'bg-sem-action-primary text-sem-action-primary-text'
                            : 'text-sem-fg-muted hover:bg-sem-surface-muted'
                    "
                    @click="tab = 'announces'"
                >
                    <MaterialDesignIcon icon-name="account-search-outline" class="size-6" />
                </button>
            </div>
            <div
                v-if="tab === 'conversations'"
                class="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden flex flex-col items-center gap-1 py-1 px-0.5"
            >
                <button
                    v-for="c in collapsedSidebarConversations"
                    :key="c.destination_hash"
                    type="button"
                    class="shrink-0 p-0.5 rounded-xl transition-colors focus:outline-hidden focus-visible:ring-2 focus-visible:ring-sem-focus"
                    :class="
                        selectedDestinationHash === c.destination_hash
                            ? 'ring-2 ring-sem-info/50 ring-offset-1 ring-offset-sem-surface'
                            : 'hover:bg-sem-surface/10'
                    "
                    :title="c.custom_display_name ?? c.display_name"
                    @click="onConversationClick(c)"
                    @mouseenter="onConversationHover(c)"
                    @focusin="onConversationHover(c)"
                >
                    <LxmfUserIcon
                        :custom-image="c.contact_image"
                        :icon-name="c.lxmf_user_icon ? c.lxmf_user_icon.icon_name : ''"
                        :icon-foreground-colour="c.lxmf_user_icon ? c.lxmf_user_icon.foreground_colour : ''"
                        :icon-background-colour="c.lxmf_user_icon ? c.lxmf_user_icon.background_colour : ''"
                        icon-class="size-9 shrink-0"
                        :icon-style="collapsedConversationIconStyle"
                    />
                </button>
            </div>
        </div>
        <template v-else>
            <!-- tabs (h-10 matches sidebar collapse row height) -->
            <div :class="['bg-sem-surface border-b border-sem-border', edgeBorderClass]">
                <div class="-mb-px flex h-10 min-w-0 items-stretch" :class="{ 'flex-row-reverse': isRightSidebar }">
                    <div class="flex min-w-0 flex-1">
                        <div
                            class="flex w-full cursor-pointer items-center justify-center border-b-2 px-1 text-center text-sm font-medium transition"
                            :class="[
                                tab === 'conversations'
                                    ? 'border-sem-accent text-sem-accent'
                                    : 'border-transparent text-sem-fg-muted hover:border-sem-border hover:text-sem-fg',
                            ]"
                            @click="tab = 'conversations'"
                        >
                            {{ $t("messages.conversations") }}
                        </div>
                        <div
                            class="flex w-full cursor-pointer items-center justify-center border-b-2 px-1 text-center text-sm font-medium transition"
                            :class="[
                                tab === 'announces'
                                    ? 'border-sem-accent text-sem-accent'
                                    : 'border-transparent text-sem-fg-muted hover:border-sem-border hover:text-sem-fg',
                            ]"
                            @click="tab = 'announces'"
                        >
                            {{ $t("messages.announces") }}
                        </div>
                    </div>
                    <button
                        type="button"
                        class="hidden sm:flex shrink-0 items-center border-b-2 border-transparent px-1.5 text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                        @click="$emit('toggle-collapse')"
                    >
                        <MaterialDesignIcon :icon-name="expandedTabBarChevronIcon" class="size-5" />
                    </button>
                </div>
            </div>

            <MessagesSidebarConversationList
                v-model:tab="tab"
                v-model:folders-expanded="foldersExpanded"
                :edge-border-class="edgeBorderClass"
                :on-messages-import-drag-enter="onMessagesImportDragEnter"
                :on-messages-import-drag-over="onMessagesImportDragOver"
                :on-messages-import-drag-leave="onMessagesImportDragLeave"
                :on-messages-import-drop="onMessagesImportDrop"
                :folder-menu="folderMenu"
                :folders="folders"
                :selected-folder-id="selectedFolderId"
                :drag-over-folder-id="dragOverFolderId"
                :create-folder="createFolder"
                :rename-folder="renameFolder"
                :delete-folder="deleteFolder"
                :on-drag-over="onDragOver"
                :on-drag-leave="onDragLeave"
                :on-drop-on-folder="onDropOnFolder"
                @export-folders="emit('export-folders')"
                @import-folders="emit('import-folders')"
                @folder-click="emit('folder-click', $event)"
                :network-ready="networkReady"
                :enabled-interfaces-count="enabledInterfacesCount"
                :conversations="conversations"
                :is-filter-active="isFilterActive"
                :conversation-search-term="conversationSearchTerm"
                :on-conversation-search-input="onConversationSearchInput"
                :active-conversation-filter-ids="activeConversationFilterIds"
                :on-sidebar-filter-toggle="onSidebarFilterToggle"
                :on-sidebar-defs-changed="onSidebarDefsChanged"
                :selection-mode="selectionMode"
                :toggle-selection-mode="toggleSelectionMode"
                :all-selected="allSelected"
                :toggle-select-all="toggleSelectAll"
                :selected-hashes="selectedHashes"
                :bulk-mark-as-read="bulkMarkAsRead"
                :bulk-delete="bulkDelete"
                :move-menu="moveMenu"
                :move-selected-to-folder="moveSelectedToFolder"
                :is-loading="isLoading"
                :displayed-conversations="displayedConversations"
                :on-conversations-scroll="onConversationsScroll"
                :selected-destination-hash="selectedDestinationHash"
                :is-blocked="isBlocked"
                :pinned-set="pinnedSet"
                :time-ago-tick="timeAgoTick"
                :is-right-sidebar="isRightSidebar"
                :selection-edge-border-class="selectionEdgeBorderClass"
                :on-conversation-row-activate="onConversationRowActivate"
                :on-conversation-hover="onConversationHover"
                :on-conversation-touch-start="onConversationTouchStart"
                :on-conversation-touch-move="onConversationTouchMove"
                :on-conversation-touch-end="onConversationTouchEnd"
                :on-right-click="onRightClick"
                :on-drag-start="onDragStart"
                :on-drag-end="onDragEnd"
                :toggle-select-conversation="toggleSelectConversation"
                :message-icon-style="messageIconStyle"
                :format-time-ago="formatTimeAgo"
                :strip-markdown="stripMarkdown"
                :context-menu="contextMenu"
                :mark-all-as-read="markAllAsRead"
                :is-context-target-pinned="isContextTargetPinned"
                :toggle-pin-from-context-menu="togglePinFromContextMenu"
                :open-in-split-from-context-menu="openInSplitFromContextMenu"
                :copy-lxmf-from-context-menu="copyLxmfFromContextMenu"
                :context-menu-ingest-paper-message="contextMenuIngestPaperMessage"
                :lift-banishment-from-conversation-menu="liftBanishmentFromConversationMenu"
                :toggle-telemetry-trust="toggleTelemetryTrust"
                :is-loading-more="isLoadingMore"
                :show-my-qr="showMyQr"
                :message-import-drag-over="messageImportDragOver"
            />

            <MessagesSidebarAnnounceList
                :tab="tab"
                :edge-border-class="edgeBorderClass"
                :peers-search-term="peersSearchTerm"
                :total-peers-count="totalPeersCount"
                :is-searching-announces="isSearchingAnnounces"
                :on-peers-search-input="onPeersSearchInput"
                :active-announce-filter-ids="activeAnnounceFilterIds"
                :on-announce-filter-toggle="onAnnounceFilterToggle"
                :on-sidebar-defs-changed="onSidebarDefsChanged"
                :searched-peers="searchedPeers"
                :on-peers-scroll="onPeersScroll"
                :selected-destination-hash="selectedDestinationHash"
                :is-blocked="isBlocked"
                :time-ago-tick="timeAgoTick"
                :is-right-sidebar="isRightSidebar"
                :selection-edge-border-class="selectionEdgeBorderClass"
                :message-icon-style="messageIconStyle"
                :format-time-ago="formatTimeAgo"
                :on-peer-click="onPeerClick"
                :is-loading-more-announces="isLoadingMoreAnnounces"
                :announce-now="announceNow"
            />
        </template>
    </div>
</template>

<script setup>
import { computed, reactive, ref, watch, nextTick, onMounted, onUnmounted, getCurrentInstance } from "vue";
import { useI18n } from "vue-i18n";
import { useConfigStore } from "../../js/stores/configStore";
import { useIdentityStore } from "../../js/stores/identityStore";
import { useNetworkStore } from "../../js/stores/networkStore";
import Utils from "../../js/Utils";
import DialogUtils from "../../js/DialogUtils";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS } from "../../js/constants";
import MarkdownRenderer from "../../js/MarkdownRenderer";
import ToastUtils from "../../js/ToastUtils";
import { useSidebarDrag } from "../../js/messages/useSidebarDrag.js";
import { sortConversationsPinnedFirst } from "../../js/lxmfConversationListSync";
import MessagesSidebarConversationList from "./MessagesSidebarConversationList.vue";
import MessagesSidebarAnnounceList from "./MessagesSidebarAnnounceList.vue";
import { isCustomFilterId, loadSidebarFilterLayout, matchesCustomQuery } from "../../js/messages/sidebarFilters.js";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";

defineOptions({ name: "MessagesSidebar" });

const peerSortTsCache = new WeakMap();

function sortTimestampForPeer(peer) {
    const key = peer.updated_at;
    const cached = peerSortTsCache.get(peer);
    if (cached && cached.updatedAt === key) {
        return cached.ts;
    }
    const ts = new Date(key).getTime();
    peerSortTsCache.set(peer, { updatedAt: key, ts });
    return ts;
}

function initialFoldersExpanded(folders, conversations) {
    let storedFoldersExpanded = null;
    try {
        if (typeof localStorage !== "undefined") {
            storedFoldersExpanded = localStorage.getItem(STORAGE_KEYS.FOLDERS_EXPANDED);
        }
    } catch {
        // ignore
    }
    if (storedFoldersExpanded !== null) {
        return storedFoldersExpanded !== "false";
    }
    return !((folders?.length ?? 0) === 0 && conversations.length === 0);
}

const props = defineProps({
    peers: { type: Object, required: true },
    conversations: { type: Array, required: true },
    folders: { type: Array, default: () => [] },
    selectedFolderId: { type: [Number, String], default: null },
    selectedDestinationHash: { type: String, default: "" },
    conversationSearchTerm: { type: String, default: "" },
    filterUnreadOnly: { type: Boolean, default: false },
    filterFailedOnly: { type: Boolean, default: false },
    filterHasAttachmentsOnly: { type: Boolean, default: false },
    isLoading: { type: Boolean, default: false },
    isLoadingMore: { type: Boolean, default: false },
    hasMoreConversations: { type: Boolean, default: false },
    isLoadingMoreAnnounces: { type: Boolean, default: false },
    isSearchingAnnounces: { type: Boolean, default: false },
    hasMoreAnnounces: { type: Boolean, default: false },
    peersSearchTerm: { type: String, default: "" },
    totalPeersCount: { type: Number, default: 0 },
    pinnedPeerHashes: { type: Array, default: () => [] },
    collapsed: { type: Boolean, default: false },
    sidebarPosition: {
        type: String,
        default: "left",
        validator: (v) => v === "left" || v === "right",
    },
});

const emit = defineEmits([
    "conversation-click",
    "conversation-hover",
    "peer-click",
    "conversation-search-changed",
    "conversation-filter-changed",
    "peers-search-changed",
    "ingest-paper-message",
    "load-more",
    "load-more-announces",
    "announces-tab-activated",
    "folder-click",
    "create-folder",
    "rename-folder",
    "delete-folder",
    "move-to-folder",
    "bulk-mark-as-read",
    "mark-all-as-read",
    "bulk-delete",
    "export-folders",
    "import-folders",
    "messages-imported",
    "toggle-conversation-pin",
    "toggle-collapse",
    "conversation-drag-start",
    "conversation-drag-end",
    "open-in-split",
]);

const inst = getCurrentInstance();

let t;
try {
    ({ t } = useI18n({ useScope: "global" }));
} catch {
    t = (key, params) => {
        const proxyT = inst?.proxy?.$t;
        if (typeof proxyT === "function") {
            return proxyT(key, params);
        }
        return key;
    };
}

const configStore = useConfigStore();

const {
    draggedHash,
    dragOverFolderId,
    messageImportDragOver,
    onDragStart,
    onDragEnd,
    onDragOver,
    onDragLeave,
    onDropOnFolder,
    onMessagesImportDragEnter,
    onMessagesImportDragOver,
    onMessagesImportDragLeave,
    onMessagesImportDrop,
} = useSidebarDrag({
    emit: (...args) => emit(...args),
    t: (key, params) => t(key, params),
});

const tab = ref("conversations");
const timeAgoTick = ref(0);
const foldersExpanded = ref(initialFoldersExpanded(props.folders, props.conversations));
const selectionMode = ref(false);
const selectedHashes = ref(new Set());
const folderMenu = reactive({ show: false });
const moveMenu = reactive({ show: false });
const contextMenu = reactive({
    show: false,
    x: 0,
    y: 0,
    targetHash: null,
    targetContact: null,
});
const smUp = ref(typeof window !== "undefined" ? window.innerWidth >= 640 : true);
let conversationLongPressTimer = null;
const conversationLongPressFired = ref(false);
const convoFavOnly = ref(false);
const convoCustomIds = ref(new Set());
const annFilterIds = ref(new Set());
const convoCustomQueries = ref({});
const annCustomQueries = ref({});
const enabledInterfacesCount = ref(null);

let _timeAgoInterval = null;
let _smUpMql = null;
let _smUpResize = null;

const networkReady = computed(() => useNetworkStore().networkReady);
const effectiveCollapsed = computed(() => props.collapsed && smUp.value);
const collapsedSidebarConversations = computed(() => displayedConversations.value.slice(0, 5));
const isRightSidebar = computed(() => props.sidebarPosition === "right");
const edgeBorderClass = computed(() => (isRightSidebar.value ? "border-l" : "border-r"));
const selectionEdgeBorderClass = computed(() => (isRightSidebar.value ? "border-r-2" : "border-l-2"));
const collapsedStripChevronIcon = computed(() => (isRightSidebar.value ? "chevron-left" : "chevron-right"));
const expandedTabBarChevronIcon = computed(() => (isRightSidebar.value ? "chevron-right" : "chevron-left"));
const collapsedConversationIconStyle = computed(() => ({ width: "36px", height: "36px" }));
const sidebarRootClass = computed(() => {
    const base = "flex flex-col min-h-0 transition-[width] duration-300 ease-in-out overflow-hidden";
    if (effectiveCollapsed.value) {
        return `${base} w-16 min-w-16 max-w-16`;
    }
    return `${base} w-full sm:w-80 sm:min-w-80 md:max-lg:w-64 md:max-lg:min-w-64 lg:w-80 lg:min-w-80`;
});
const isFilterActive = computed(
    () =>
        props.conversationSearchTerm !== "" ||
        props.filterUnreadOnly ||
        props.filterFailedOnly ||
        props.filterHasAttachmentsOnly ||
        convoFavOnly.value
);
const activeConversationFilterIds = computed(() => {
    const ids = [];
    if (props.filterUnreadOnly) ids.push("unread");
    if (props.filterFailedOnly) ids.push("failed");
    if (props.filterHasAttachmentsOnly) ids.push("attachments");
    if (convoFavOnly.value) ids.push("favourites");
    ids.push(...convoCustomIds.value);
    return ids;
});
const activeAnnounceFilterIds = computed(() => [...annFilterIds.value]);
const blockedDestinations = computed(() => useIdentityStore().blockedDestinations);
const pinnedSet = computed(() => new Set(props.pinnedPeerHashes || []));
const isContextTargetPinned = computed(() =>
    Boolean(contextMenu.targetHash && pinnedSet.value.has(contextMenu.targetHash))
);
const displayedConversations = computed(() => {
    const ordered = sortConversationsPinnedFirst(props.conversations, pinnedSet.value);
    let filtered = ordered;
    if (convoFavOnly.value) {
        filtered = filtered.filter((c) => pinnedSet.value.has(c.destination_hash));
    }
    for (const id of convoCustomIds.value) {
        const query = convoCustomQueries.value[id];
        filtered = filtered.filter((c) => matchesCustomQuery(c, query));
    }
    return filtered;
});
const peersOrderedByLatestAnnounce = computed(() => {
    const peers = Object.values(props.peers);
    const timedPeers = peers.map((p) => ({ p, t: sortTimestampForPeer(p) }));
    timedPeers.sort((a, b) => b.t - a.t);
    return timedPeers.map((tp) => tp.p);
});
const searchedPeers = computed(() => {
    const search = (props.peersSearchTerm || "").toLowerCase();
    const ordered = peersOrderedByLatestAnnounce.value;
    return ordered.filter((peer) => {
        if (annFilterIds.value.size > 0 && !announcePeerMatches(peer)) {
            return false;
        }
        if (!search) {
            return true;
        }
        const matchesDisplayName = String(peer.display_name ?? "")
            .toLowerCase()
            .includes(search);
        const matchesCustomDisplayName = String(peer.custom_display_name ?? "")
            .toLowerCase()
            .includes(search);
        const matchesDestinationHash = String(peer.destination_hash ?? "")
            .toLowerCase()
            .includes(search);
        return matchesDisplayName || matchesCustomDisplayName || matchesDestinationHash;
    });
});
const allSelected = computed(
    () => displayedConversations.value.length > 0 && selectedHashes.value.size === displayedConversations.value.length
);
const messageIconStyle = computed(() => {
    const size = useConfigStore().config?.message_icon_size || 28;
    return { width: `${size}px`, height: `${size}px` };
});

watch(tab, (newTab, oldTab) => {
    if (newTab === "announces" && oldTab !== "announces") {
        emit("announces-tab-activated");
        scheduleAnnouncesAutoLoadMore();
    }
});
watch(annFilterIds, () => scheduleAnnouncesAutoLoadMore(), { deep: true });
watch(searchedPeers, () => scheduleAnnouncesAutoLoadMore());
watch(networkReady, (ready) => {
    if (ready) {
        refreshEnabledInterfacesCount();
    }
});
watch(foldersExpanded, (newVal) => {
    try {
        if (typeof localStorage !== "undefined") {
            localStorage.setItem(STORAGE_KEYS.FOLDERS_EXPANDED, newVal);
        }
    } catch {
        // ignore
    }
});

onMounted(() => {
    GlobalEmitter.on(EMITTER_EVENTS.CONTACT_UPDATED, onContactUpdated);
    refreshCustomQueries();
    const tickMs = 60 * 1000;
    _timeAgoInterval = setInterval(() => {
        timeAgoTick.value = Date.now();
    }, tickMs);
    _smUpMql = window.matchMedia("(min-width: 640px)");
    _smUpResize = () => {
        smUp.value = _smUpMql.matches;
    };
    if (networkReady.value) {
        refreshEnabledInterfacesCount();
    }
    _smUpResize();
    _smUpMql.addEventListener("change", _smUpResize);
});

onUnmounted(() => {
    GlobalEmitter.off(EMITTER_EVENTS.CONTACT_UPDATED, onContactUpdated);
    if (_smUpMql && _smUpResize) {
        _smUpMql.removeEventListener("change", _smUpResize);
    }
    if (_timeAgoInterval) {
        clearInterval(_timeAgoInterval);
    }
    clearConversationLongPressTimer();
    if (draggedHash.value) {
        draggedHash.value = null;
        emit("conversation-drag-end");
    }
});

async function refreshEnabledInterfacesCount() {
    try {
        const response = await window.api.get(apiPath("/reticulum/interfaces"));
        const interfaces = response.data?.interfaces ?? {};
        enabledInterfacesCount.value = Object.values(interfaces).filter((iface) => {
            const value = iface?.interface_enabled ?? iface?.enabled;
            if (value == null) {
                return true;
            }
            if (typeof value === "boolean") {
                return value;
            }
            return ["true", "yes", "on", "1"].includes(String(value).trim().toLowerCase());
        }).length;
    } catch {
        enabledInterfacesCount.value = null;
    }
}

function showMyQr() {
    GlobalEmitter.emit("open-lxmf-qr");
}

function announceNow() {
    GlobalEmitter.emit("send-announce");
}

function onContactUpdated(data) {
    // update local contact info if context menu is showing this peer
    if (contextMenu.show && contextMenu.targetHash === data.remote_identity_hash) {
        fetchContactForContextMenu(data.remote_identity_hash);
    }
}

async function fetchContactForContextMenu(hash) {
    try {
        const response = await window.api.get(apiPath(`/telephone/contacts/check/${hash}`));
        if (response.data.is_contact) {
            contextMenu.targetContact = response.data.contact;
        } else {
            contextMenu.targetContact = null;
        }
    } catch (e) {
        console.error("Failed to fetch contact for context menu", e);
    }
}

function stripMarkdown(text) {
    return MarkdownRenderer.strip(text);
}

function toggleSelectionMode() {
    selectionMode.value = !selectionMode.value;
    if (!selectionMode.value) {
        selectedHashes.value.clear();
    }
}

function toggleSelectAll() {
    if (allSelected.value) {
        selectedHashes.value.clear();
    } else {
        displayedConversations.value.forEach((c) => selectedHashes.value.add(c.destination_hash));
    }
}

function toggleSelectConversation(hash) {
    if (selectedHashes.value.has(hash)) {
        selectedHashes.value.delete(hash);
    } else {
        selectedHashes.value.add(hash);
    }
}

async function onRightClick(event, hash) {
    if (event && event.type === "contextmenu") {
        if (!shouldOpenCustomContextMenu(event)) {
            return;
        }
        if (typeof event.preventDefault === "function") {
            event.preventDefault();
        }
    }
    if (selectionMode.value && !selectedHashes.value.has(hash)) {
        selectedHashes.value.add(hash);
    }
    contextMenu.x = event.clientX;
    contextMenu.y = event.clientY;
    contextMenu.targetHash = hash;
    contextMenu.show = true;
    contextMenu.targetContact = null;

    // fetch contact info for trust status
    await fetchContactForContextMenu(hash);
}

function togglePinFromContextMenu() {
    const h = contextMenu.targetHash;
    if (!h) {
        return;
    }
    emit("toggle-conversation-pin", h);
    contextMenu.show = false;
}

async function copyLxmfFromContextMenu() {
    const hash = contextMenu.targetHash;
    contextMenu.show = false;
    await copyConversationHash(hash);
}

function openInSplitFromContextMenu() {
    const hash = contextMenu.targetHash;
    contextMenu.show = false;
    if (hash) {
        emit("open-in-split", hash);
    }
}

async function createFolder() {
    const name = await DialogUtils.prompt(t("messages.enter_folder_name"), t("messages.new_folder"));
    if (name) {
        emit("create-folder", name);
    }
}

async function renameFolder(folder) {
    const name = await DialogUtils.prompt(t("messages.rename_folder"), folder.name);
    if (name && name !== folder.name) {
        emit("rename-folder", { id: folder.id, name });
    }
}

async function deleteFolder(folder) {
    const confirmed = await DialogUtils.confirm(
        t("messages.delete_folder_confirm", { name: folder.name }),
        t("messages.delete_folder")
    );
    if (confirmed) {
        emit("delete-folder", folder.id);
    }
}

async function toggleTelemetryTrust(hash) {
    const contact = contextMenu.targetContact;
    const newStatus = !contact?.is_telemetry_trusted;
    const conv = props.conversations.find((c) => c.destination_hash === hash);
    try {
        if (!contact) {
            await window.api.post(apiPath("/telephone/contacts"), {
                name: conv?.display_name || hash.substring(0, 8),
                remote_identity_hash: conv?.identity_hash || undefined,
                lxmf_address: hash,
                is_telemetry_trusted: true,
            });
        } else {
            await window.api.patch(apiPath(`/telephone/contacts/${contact.id}`), {
                is_telemetry_trusted: newStatus,
            });
        }
        GlobalEmitter.emit(EMITTER_EVENTS.CONTACT_UPDATED, {
            remote_identity_hash: conv?.identity_hash || hash,
            is_telemetry_trusted: newStatus,
        });
        contextMenu.show = false;
        DialogUtils.alert(newStatus ? t("app.telemetry_trust_granted_alert") : t("app.telemetry_trust_revoked_alert"));
    } catch (e) {
        DialogUtils.alert(t("app.telemetry_trust_failed"));
        console.error(e);
    }
}

function bulkMarkAsRead() {
    const hashes = selectionMode.value ? Array.from(selectedHashes.value) : [contextMenu.targetHash];
    emit("bulk-mark-as-read", hashes);
    contextMenu.show = false;
    moveMenu.show = false;
    folderMenu.show = false;
    if (selectionMode.value) toggleSelectionMode();
}

function markAllAsRead() {
    emit("mark-all-as-read");
    contextMenu.show = false;
    moveMenu.show = false;
    folderMenu.show = false;
}

function bulkDelete() {
    const hashes = selectionMode.value ? Array.from(selectedHashes.value) : [contextMenu.targetHash];
    emit("bulk-delete", hashes);
    contextMenu.show = false;
    moveMenu.show = false;
    folderMenu.show = false;
    if (selectionMode.value) toggleSelectionMode();
}

function moveSelectedToFolder(folderId) {
    const hashes = selectionMode.value ? Array.from(selectedHashes.value) : [contextMenu.targetHash];
    emit("move-to-folder", { peer_hashes: hashes, folder_id: folderId });
    contextMenu.show = false;
    moveMenu.show = false;
    folderMenu.show = false;
    if (selectionMode.value) toggleSelectionMode();
}

function isBlocked(destinationHash) {
    return blockedDestinations.value.some((b) => b.destination_hash === destinationHash);
}

function contextMenuIngestPaperMessage() {
    contextMenu.show = false;
    emit("ingest-paper-message");
}

async function liftBanishmentFromConversationMenu() {
    const hash = contextMenu.targetHash;
    if (!hash) {
        contextMenu.show = false;
        return;
    }
    try {
        await window.api.delete(apiPath(`/blocked-destinations/${hash}`));
        GlobalEmitter.emit(EMITTER_EVENTS.BLOCK_STATUS_CHANGED);
        DialogUtils.alert(t("banishment.banishment_lifted"));
    } catch (e) {
        DialogUtils.alert(t("banishment.failed_lift_banishment"));
        console.error(e);
    }
    contextMenu.show = false;
}

function onConversationRowActivate(conversation) {
    if (conversationLongPressFired.value) {
        conversationLongPressFired.value = false;
        return;
    }
    if (selectionMode.value) {
        toggleSelectConversation(conversation.destination_hash);
        return;
    }
    onConversationClick(conversation);
}

function onConversationTouchStart(_event, conversation) {
    if (smUp.value || selectionMode.value || isBlocked(conversation.destination_hash)) {
        return;
    }
    clearConversationLongPressTimer();
    conversationLongPressTimer = setTimeout(() => {
        conversationLongPressTimer = null;
        conversationLongPressFired.value = true;
        if (!selectionMode.value) {
            selectionMode.value = true;
            selectedHashes.value.add(conversation.destination_hash);
        }
        if (typeof navigator !== "undefined" && navigator.vibrate) {
            navigator.vibrate(25);
        }
    }, 500);
}

function onConversationTouchMove() {
    clearConversationLongPressTimer();
}

function onConversationTouchEnd() {
    clearConversationLongPressTimer();
}

function clearConversationLongPressTimer() {
    if (conversationLongPressTimer != null) {
        clearTimeout(conversationLongPressTimer);
        conversationLongPressTimer = null;
    }
}

function onConversationHover(conversation) {
    emit("conversation-hover", conversation);
}

function onConversationClick(conversation) {
    if (isBlocked(conversation.destination_hash)) {
        return;
    }
    emit("conversation-click", conversation);
}

function onPeerClick(peer) {
    if (isBlocked(peer.destination_hash)) {
        return;
    }
    emit("peer-click", peer);
}

function formatTimeAgo(datetimeString) {
    return Utils.formatTimeAgo(datetimeString);
}

function onConversationSearchInput(value) {
    emit("conversation-search-changed", value);
}

function onSidebarFilterToggle(filterId) {
    // favourites is a client-side filter: the conversations list is
    // already loaded and the pinned set lives here, so no refetch.
    if (filterId === "favourites") {
        convoFavOnly.value = !convoFavOnly.value;
        return;
    }
    if (isCustomFilterId(filterId)) {
        const next = new Set(convoCustomIds.value);
        if (next.has(filterId)) {
            next.delete(filterId);
        } else {
            next.add(filterId);
        }
        convoCustomIds.value = next;
        return;
    }
    emit("conversation-filter-changed", filterId);
}

function refreshCustomQueries() {
    const layout = loadSidebarFilterLayout();
    convoCustomQueries.value = Object.fromEntries((layout.custom?.conversations || []).map((d) => [d.id, d.query]));
    annCustomQueries.value = Object.fromEntries((layout.custom?.announces || []).map((d) => [d.id, d.query]));
}

function onSidebarDefsChanged() {
    refreshCustomQueries();
}

function onAnnounceFilterToggle(filterId) {
    const next = new Set(annFilterIds.value);
    if (next.has(filterId)) {
        next.delete(filterId);
    } else {
        next.add(filterId);
    }
    annFilterIds.value = next;
}

function announcePeerMatches(peer) {
    for (const id of annFilterIds.value) {
        if (isCustomFilterId(id) && !matchesCustomQuery(peer, annCustomQueries.value[id])) {
            return false;
        }
        if (id === "direct" && !(peer.hops === 0 || peer.hops === 1)) {
            return false;
        }
        if (id === "nearby" && !(peer.hops != null && peer.hops !== 128 && peer.hops <= 3)) {
            return false;
        }
        if (id === "pinned" && !pinnedSet.value.has(peer.destination_hash)) {
            return false;
        }
        if (id === "blocked" && !isBlocked(peer.destination_hash)) {
            return false;
        }
    }
    return true;
}

function onConversationsScroll(event) {
    const element = event.target;
    // if scrolled near bottom (within 200px)
    if (element.scrollHeight - element.scrollTop - element.clientHeight < 200) {
        if (props.hasMoreConversations && !props.isLoadingMore && !props.isLoading) {
            emit("load-more");
        }
    }
}

function onPeersScroll(event) {
    const element = event.target;
    // if scrolled near bottom (within 200px)
    if (element.scrollHeight - element.scrollTop - element.clientHeight < 200) {
        if (props.hasMoreAnnounces && !props.isLoadingMoreAnnounces) {
            emit("load-more-announces");
        }
    }
}

function scheduleAnnouncesAutoLoadMore() {
    nextTick(() => {
        if (tab.value !== "announces") {
            return;
        }
        if (annFilterIds.value.size === 0) {
            return;
        }
        if (!props.hasMoreAnnounces || props.isLoadingMoreAnnounces) {
            return;
        }
        if (searchedPeers.value.length < 20) {
            emit("load-more-announces");
        }
    });
}

function onPeersSearchInput(value) {
    emit("peers-search-changed", value);
}

async function copyConversationHash(hash) {
    if (!hash) {
        return;
    }
    try {
        await navigator.clipboard.writeText(hash);
        ToastUtils.success(t("common.copied"));
    } catch {
        ToastUtils.error(t("common.failed_to_copy"));
    }
}

defineExpose({
    tab,
    foldersExpanded,
    selectionMode,
    timeAgoTick,
    contextMenu,
    searchedPeers,
    peersOrderedByLatestAnnounce,
    displayedConversations,
    expandedTabBarChevronIcon,
    collapsedStripChevronIcon,
    onAnnounceFilterToggle,
});
</script>
