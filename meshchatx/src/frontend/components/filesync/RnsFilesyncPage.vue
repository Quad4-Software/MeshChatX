<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <ToolsPageHeader
            icon="folder-sync"
            :title="$t('rns_filesync.title')"
            :description="$t('rns_filesync.description')"
            :eyebrow="$t('rns_filesync.eyebrow')"
            accent="green"
        />
        <div
            class="flex-1 overflow-y-auto w-full px-4 md:px-5 lg:px-8 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
            <div class="w-full max-w-4xl mx-auto">
                <div class="fused-panel">
                    <div class="fused-section space-y-5">
                        <div
                            class="p-4 rounded-lg bg-sem-success/15 dark:bg-sem-success/15 border border-sem-success dark:border-sem-success"
                        >
                            <div class="text-xs font-bold uppercase tracking-wider text-sem-success mb-2">
                                {{ $t("rns_filesync.usage_steps") }}
                            </div>
                            <div
                                class="space-y-1.5 text-xs text-emerald-800/80 dark:text-emerald-300/80 leading-relaxed"
                            >
                                <p>{{ $t("rns_filesync.step_1") }}</p>
                                <p>{{ $t("rns_filesync.step_2") }}</p>
                                <p>{{ $t("rns_filesync.step_3") }}</p>
                            </div>
                        </div>

                        <div
                            class="border-b border-sem-border overflow-x-auto overscroll-x-contain -mx-4 px-4 sm:mx-0 sm:px-0"
                        >
                            <div class="flex w-max min-w-full sm:w-auto gap-1 sm:gap-2">
                                <button
                                    v-for="tab in tabs"
                                    :key="tab.id"
                                    type="button"
                                    :class="[
                                        activeTab === tab.id
                                            ? 'border-b-2 border-sem-success text-sem-success'
                                            : 'text-sem-fg-muted',
                                        'shrink-0 px-3 sm:px-4 py-2 text-sm font-semibold transition',
                                    ]"
                                    @click="activeTab = tab.id"
                                >
                                    {{ $t(tab.labelKey) }}
                                </button>
                            </div>
                        </div>

                        <div v-if="activeTab === 'folder'" class="space-y-4">
                            <div class="rounded-xl border border-sem-border bg-sem-surface-muted/40 p-4 space-y-4">
                                <div class="flex flex-wrap items-center gap-2">
                                    <span
                                        class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
                                        :class="
                                            status.running
                                                ? 'bg-sem-warning/15 text-sem-success'
                                                : 'bg-sem-surface-muted text-sem-fg-muted'
                                        "
                                    >
                                        <span
                                            class="size-1.5 rounded-full"
                                            :class="status.running ? 'bg-sem-success' : 'bg-sem-fg-muted'"
                                        ></span>
                                        {{
                                            status.running
                                                ? $t("rns_filesync.status_syncing")
                                                : $t("rns_filesync.status_stopped")
                                        }}
                                    </span>
                                    <span class="text-xs text-sem-fg-muted">
                                        {{ $t("rns_filesync.peers_count") }}:
                                        <strong class="text-sem-fg">{{ status.peers || 0 }}</strong>
                                    </span>
                                    <span class="text-xs text-sem-fg-muted">
                                        {{ $t("rns_filesync.files_count") }}:
                                        <strong class="text-sem-fg">{{ status.files || 0 }}</strong>
                                    </span>
                                </div>

                                <div>
                                    <label class="glass-label">{{ $t("rns_filesync.sync_directory") }}</label>
                                    <div class="flex gap-2">
                                        <input
                                            v-model="syncDirectory"
                                            type="text"
                                            class="input-field flex-1 min-w-0 font-mono text-sm"
                                            :disabled="status.running"
                                            :placeholder="$t('rns_filesync.sync_directory_placeholder')"
                                        />
                                        <button
                                            type="button"
                                            class="secondary-chip px-3 py-2 text-xs shrink-0"
                                            :disabled="busy || status.running"
                                            :title="$t('rns_filesync.browse_folder')"
                                            @click="openDirectoryBrowser"
                                        >
                                            <MaterialDesignIcon icon-name="folder-open-outline" class="w-4 h-4" />
                                            <span class="hidden sm:inline">{{ $t("rns_filesync.browse_folder") }}</span>
                                        </button>
                                        <button
                                            type="button"
                                            class="secondary-chip px-3 py-2 text-xs shrink-0"
                                            :disabled="busy || status.running"
                                            :title="$t('rns_filesync.use_shared_folder')"
                                            @click="useSharedFolder"
                                        >
                                            <MaterialDesignIcon icon-name="folder-account-outline" class="w-4 h-4" />
                                            <span class="hidden sm:inline">{{
                                                $t("rns_filesync.use_shared_folder")
                                            }}</span>
                                        </button>
                                        <button
                                            type="button"
                                            class="secondary-chip px-3 py-2 text-xs shrink-0"
                                            :disabled="busy || !syncDirectory"
                                            :title="$t('rns_filesync.open_folder')"
                                            @click="openSyncFolder"
                                        >
                                            <MaterialDesignIcon icon-name="folder" class="w-4 h-4" />
                                            <span class="hidden sm:inline">{{ $t("rns_filesync.open_folder") }}</span>
                                        </button>
                                    </div>
                                    <p class="mt-1.5 text-xs text-sem-fg-muted">
                                        {{ $t("rns_filesync.sync_directory_help") }}
                                    </p>
                                </div>

                                <div class="grid gap-3 sm:grid-cols-2">
                                    <div>
                                        <label class="glass-label">{{ $t("rns_filesync.announce_interval") }}</label>
                                        <input
                                            v-model.number="announceInterval"
                                            type="number"
                                            :min="MIN_ANNOUNCE_INTERVAL_SECONDS"
                                            class="input-field w-full"
                                        />
                                        <p class="mt-1 text-xs text-sem-fg-muted">
                                            {{ $t("rns_filesync.announce_interval_help") }}
                                        </p>
                                    </div>
                                    <div class="flex items-end">
                                        <label class="flex items-center gap-2 text-sm text-sem-fg pb-2">
                                            <input v-model="monitor" type="checkbox" class="rounded" />
                                            {{ $t("rns_filesync.monitor") }}
                                        </label>
                                    </div>
                                </div>

                                <div class="flex flex-wrap gap-2">
                                    <button
                                        v-if="!status.running"
                                        type="button"
                                        class="primary-chip px-4 py-2 text-sm"
                                        :disabled="busy"
                                        @click="startService"
                                    >
                                        <MaterialDesignIcon icon-name="play" class="w-4 h-4" />
                                        {{ $t("rns_filesync.start") }}
                                    </button>
                                    <button
                                        v-else
                                        type="button"
                                        class="secondary-chip px-4 py-2 text-sm text-sem-danger border-sem-danger dark:border-sem-danger/50"
                                        :disabled="busy"
                                        @click="stopService"
                                    >
                                        <MaterialDesignIcon icon-name="stop" class="w-4 h-4" />
                                        {{ $t("rns_filesync.stop") }}
                                    </button>
                                    <button
                                        type="button"
                                        class="secondary-chip px-4 py-2 text-sm"
                                        :disabled="busy || !status.running"
                                        @click="announceNow"
                                    >
                                        <MaterialDesignIcon icon-name="bullhorn" class="w-4 h-4" />
                                        {{ $t("rns_filesync.announce") }}
                                    </button>
                                    <button
                                        type="button"
                                        class="secondary-chip px-4 py-2 text-sm"
                                        :disabled="busy"
                                        @click="refreshStatus"
                                    >
                                        <MaterialDesignIcon icon-name="refresh" class="w-4 h-4" />
                                        {{ $t("rns_filesync.refresh") }}
                                    </button>
                                </div>
                            </div>

                            <div
                                v-if="status.destination_hash"
                                class="rounded-xl border border-sem-border p-4 space-y-2"
                            >
                                <div class="text-sm font-semibold text-sem-fg">
                                    {{ $t("rns_filesync.share_id") }}
                                </div>
                                <p class="text-xs text-sem-fg-muted">{{ $t("rns_filesync.share_id_help") }}</p>
                                <button
                                    type="button"
                                    class="w-full text-left font-mono text-xs break-all rounded-lg border border-sem-border bg-sem-surface-muted/50 px-3 py-2 hover:border-sem-success"
                                    @click="copyHash(status.destination_hash)"
                                >
                                    {{ status.destination_hash }}
                                </button>
                            </div>

                            <div
                                v-if="lastProgressLabel"
                                class="rounded-lg border border-sem-border px-3 py-2 text-xs text-sem-fg-muted"
                            >
                                {{ $t("rns_filesync.last_progress") }}: {{ lastProgressLabel }}
                            </div>
                        </div>

                        <div v-else-if="activeTab === 'devices'" class="space-y-4">
                            <p class="text-sm text-sem-fg-muted">{{ $t("rns_filesync.devices_help") }}</p>
                            <div class="flex flex-col sm:flex-row gap-2">
                                <input
                                    v-model="connectHash"
                                    type="text"
                                    class="input-field flex-1 font-mono text-sm"
                                    :placeholder="$t('rns_filesync.peer_hash_placeholder')"
                                />
                                <button
                                    type="button"
                                    class="primary-chip px-4 py-2 text-sm"
                                    :disabled="busy || !status.running"
                                    @click="connectPeer"
                                >
                                    <MaterialDesignIcon icon-name="link-variant" class="w-4 h-4" />
                                    {{ $t("rns_filesync.connect") }}
                                </button>
                            </div>
                            <button
                                type="button"
                                class="secondary-chip px-3 py-1.5 text-sm"
                                :disabled="busy"
                                @click="refreshPeers"
                            >
                                {{ $t("rns_filesync.refresh") }}
                            </button>
                            <div v-if="peers.length === 0" class="text-sm text-sem-fg-muted">
                                {{ $t("rns_filesync.no_peers") }}
                            </div>
                            <ul v-else class="space-y-2">
                                <li
                                    v-for="peer in peers"
                                    :key="peer.peer_id"
                                    class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg border border-sem-border"
                                >
                                    <div class="min-w-0">
                                        <div class="font-mono text-xs break-all text-sem-fg">{{ peer.peer_id }}</div>
                                        <div class="text-xs text-sem-fg-muted mt-1">
                                            {{ peerStatusLabel(peer) }}
                                            <span v-if="peer.destination_hash" class="font-mono">
                                                · {{ peer.destination_hash }}
                                            </span>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        class="secondary-chip px-3 py-1.5 text-sm text-sem-danger"
                                        :disabled="busy"
                                        @click="disconnectPeer(peer.peer_id)"
                                    >
                                        {{ $t("rns_filesync.disconnect") }}
                                    </button>
                                </li>
                            </ul>
                        </div>

                        <div v-else-if="activeTab === 'files'" class="space-y-4">
                            <FilesyncFileManager
                                ref="fileManager"
                                :sync-directory="syncDirectory"
                                @open-folder="openSyncFolder"
                            />
                        </div>

                        <div v-else-if="activeTab === 'remote'" class="space-y-4">
                            <p class="text-sm text-sem-fg-muted">{{ $t("rns_filesync.remote_help") }}</p>
                            <div class="flex flex-col sm:flex-row gap-2">
                                <select v-model="browsePeerId" class="input-field flex-1 font-mono text-sm">
                                    <option value="">{{ $t("rns_filesync.select_peer") }}</option>
                                    <option v-for="peer in peers" :key="peer.peer_id" :value="peer.peer_id">
                                        {{ peer.peer_id }}
                                    </option>
                                </select>
                                <button
                                    type="button"
                                    class="primary-chip px-4 py-2 text-sm"
                                    :disabled="busy || !status.running || !browsePeerId"
                                    @click="browsePeer"
                                >
                                    <MaterialDesignIcon icon-name="folder-open-outline" class="w-4 h-4" />
                                    {{ $t("rns_filesync.browse") }}
                                </button>
                            </div>
                            <div v-if="remoteFiles.length === 0" class="text-sm text-sem-fg-muted">
                                {{ $t("rns_filesync.no_remote_files") }}
                            </div>
                            <ul v-else class="space-y-2">
                                <li
                                    v-for="file in remoteFiles"
                                    :key="file.path || file"
                                    class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg border border-sem-border"
                                >
                                    <div class="min-w-0 text-sm break-all text-sem-fg">
                                        {{ file.path || file }}
                                        <span v-if="file.size != null" class="text-xs text-sem-fg-muted">
                                            · {{ formatFileSize(file.size) }}
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        class="secondary-chip px-3 py-1.5 text-sm"
                                        :disabled="busy || !browsePeerId"
                                        @click="downloadFile(file.path || file)"
                                    >
                                        {{ $t("rns_filesync.download") }}
                                    </button>
                                </li>
                            </ul>
                        </div>

                        <div v-else-if="activeTab === 'sharing'" class="space-y-4">
                            <p class="text-sm text-sem-fg-muted">{{ $t("rns_filesync.sharing_help") }}</p>
                            <label class="flex items-center gap-2 text-sm text-sem-fg">
                                <input v-model="aclEnforce" type="checkbox" class="rounded" @change="saveEnforce" />
                                {{ $t("rns_filesync.acl_enforce") }}
                            </label>
                            <div class="flex flex-col gap-3">
                                <input
                                    v-model="aclHash"
                                    type="text"
                                    class="input-field w-full font-mono text-sm"
                                    :placeholder="$t('rns_filesync.peer_hash_placeholder')"
                                />
                                <div class="flex flex-wrap items-center gap-4 text-sm text-sem-fg">
                                    <label class="flex items-center gap-1.5">
                                        <input v-model="aclRead" type="checkbox" class="rounded" />
                                        {{ $t("rns_filesync.perm_read") }}
                                    </label>
                                    <label class="flex items-center gap-1.5">
                                        <input v-model="aclWrite" type="checkbox" class="rounded" />
                                        {{ $t("rns_filesync.perm_write") }}
                                    </label>
                                    <label class="flex items-center gap-1.5">
                                        <input v-model="aclDelete" type="checkbox" class="rounded" />
                                        {{ $t("rns_filesync.perm_delete") }}
                                    </label>
                                </div>
                                <button
                                    type="button"
                                    class="primary-chip px-4 py-2 text-sm self-start"
                                    :disabled="busy"
                                    @click="grantAcl"
                                >
                                    {{ $t("rns_filesync.acl_grant") }}
                                </button>
                            </div>
                            <div v-if="aclRows.length === 0" class="text-sm text-sem-fg-muted">
                                {{ $t("rns_filesync.no_acl_rules") }}
                            </div>
                            <ul v-else class="space-y-2">
                                <li
                                    v-for="row in aclRows"
                                    :key="row.hash"
                                    class="p-3 rounded-lg border border-sem-border text-sm"
                                >
                                    <div class="font-mono text-xs break-all text-sem-fg">{{ row.hash }}</div>
                                    <div class="text-xs text-sem-fg-muted mt-1">{{ row.permsLabel }}</div>
                                </li>
                            </ul>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <FilesyncDirectoryBrowserModal
            :open="directoryBrowserOpen"
            :initial-path="syncDirectory"
            @close="directoryBrowserOpen = false"
            @select="onDirectorySelected"
        />
    </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { useTranslateUi } from "../../js/localeLoader.js";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ToastUtils from "../../js/ToastUtils";
import ToolsPageHeader from "../tools/ToolsPageHeader.vue";
import FilesyncDirectoryBrowserModal from "./FilesyncDirectoryBrowserModal.vue";
import FilesyncFileManager from "./FilesyncFileManager.vue";
import DesktopUtils from "../../js/DesktopUtils";
import Utils from "../../js/Utils";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import GlobalEmitter from "../../js/GlobalEmitter";
import {
    apiPath,
    DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
    EMITTER_EVENTS,
    MIN_ANNOUNCE_INTERVAL_SECONDS,
} from "../../js/constants";

defineOptions({ name: "RnsFilesyncPage" });

const t = useTranslateUi();

const activeTab = ref("folder");
const tabs = [
    { id: "folder", labelKey: "rns_filesync.tab_folder" },
    { id: "devices", labelKey: "rns_filesync.tab_devices" },
    { id: "files", labelKey: "rns_filesync.tab_files" },
    { id: "remote", labelKey: "rns_filesync.tab_remote" },
    { id: "sharing", labelKey: "rns_filesync.tab_sharing" },
];
const busy = ref(false);
const status = reactive({
    running: false,
    peers: 0,
    files: 0,
    destination_hash: null,
    sync_directory: "",
    storage_directory: "",
});
const syncDirectory = ref("");
const announceInterval = ref(DEFAULT_ANNOUNCE_INTERVAL_SECONDS);
const monitor = ref(true);
const connectHash = ref("");
const peers = ref([]);
const browsePeerId = ref("");
const remoteFiles = ref([]);
const aclEnforce = ref(true);
const aclHash = ref("");
const aclRead = ref(true);
const aclWrite = ref(false);
const aclDelete = ref(false);
const aclRules = ref({});
const lastProgress = ref(null);
const directoryBrowserOpen = ref(false);
const wsHandlers = ref([]);

const fileManager = ref(null);
let isUnmounted = false;
let statusSeq = 0;
let peersSeq = 0;
let aclSeq = 0;

const lastProgressLabel = computed(() => {
    const payload = lastProgress.value;
    if (!payload) {
        return "";
    }
    if (typeof payload === "string") {
        return payload;
    }
    const path = payload.path || payload.file || payload.name || "";
    const statusText = payload.status || payload.state || payload.phase || "";
    const bytes = payload.bytes ?? payload.transferred ?? payload.done;
    const total = payload.total ?? payload.size;
    const parts = [];
    if (path) {
        parts.push(String(path));
    }
    if (statusText) {
        parts.push(String(statusText));
    }
    if (bytes != null && total != null) {
        parts.push(`${formatFileSize(bytes)} / ${formatFileSize(total)}`);
    } else if (bytes != null) {
        parts.push(formatFileSize(bytes));
    }
    if (parts.length === 0) {
        try {
            return JSON.stringify(payload);
        } catch {
            return String(payload);
        }
    }
    return parts.join(" · ");
});

const aclRows = computed(() => {
    const rules = aclRules.value || {};
    const byHash = {};
    for (const perm of ["read", "write", "delete"]) {
        const targets = Array.isArray(rules[perm]) ? rules[perm] : [];
        for (const hash of targets) {
            if (!byHash[hash]) {
                byHash[hash] = new Set();
            }
            byHash[hash].add(perm);
        }
    }
    const labelMap = {
        read: t("rns_filesync.perm_read"),
        write: t("rns_filesync.perm_write"),
        delete: t("rns_filesync.perm_delete"),
    };
    return Object.keys(byHash)
        .sort()
        .map((hash) => ({
            hash,
            permsLabel: ["read", "write", "delete"]
                .filter((p) => byHash[hash].has(p))
                .map((p) => labelMap[p])
                .join(", "),
        }));
});

onMounted(async () => {
    isUnmounted = false;
    bindWs();
    GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    await refreshAll();
});

onBeforeUnmount(() => {
    isUnmounted = true;
    statusSeq += 1;
    peersSeq += 1;
    aclSeq += 1;
    GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    for (const [type, handler] of wsHandlers.value) {
        offWsEvent(type, handler);
    }
    wsHandlers.value = [];
});

function onWebsocketReconnected() {
    void refreshAll();
}

function onIdentitySwitched() {
    statusSeq += 1;
    peersSeq += 1;
    aclSeq += 1;
    peers.value = [];
    remoteFiles.value = [];
    aclRules.value = {};
    lastProgress.value = null;
    browsePeerId.value = "";
    void refreshAll();
}

function bindWs() {
    const bind = (type, handler) => {
        onWsEvent(type, handler);
        wsHandlers.value.push([type, handler]);
    };
    bind("filesync.sync.progress", (payload) => {
        lastProgress.value = payload && typeof payload === "object" ? payload : { status: String(payload) };
    });
    bind("filesync.peer.connected", async () => {
        await refreshPeers();
        await refreshStatus();
    });
    bind("filesync.peer.disconnected", async () => {
        await refreshPeers();
        await refreshStatus();
    });
    bind("filesync.file.updated", async () => {
        await refreshFileManager();
        ToastUtils.info(t("rns_filesync.file_updated"));
    });
    bind("filesync.file.deleted", async () => {
        await refreshFileManager();
        ToastUtils.info(t("rns_filesync.file_deleted"));
    });
    bind("filesync.error", (payload) => {
        const detail = payload?.error || payload?.message || "";
        ToastUtils.error(`${t("rns_filesync.error")}${detail ? ": " + detail : ""}`);
    });
}

function formatFileSize(bytes) {
    return Utils.formatBytes(bytes || 0);
}

function peerStatusLabel(peer) {
    const raw = peer?.status;
    if (raw === 1 || raw === "connected" || raw === true) {
        return t("rns_filesync.peer_connected");
    }
    if (raw === 0 || raw === "disconnected" || raw === false) {
        return t("rns_filesync.peer_disconnected");
    }
    return raw != null ? String(raw) : t("rns_filesync.peer_unknown");
}

function openDirectoryBrowser() {
    if (status.running) {
        ToastUtils.warning(t("rns_filesync.stop_before_change_folder"));
        return;
    }
    directoryBrowserOpen.value = true;
}

async function useSharedFolder() {
    if (status.running) {
        ToastUtils.warning(t("rns_filesync.stop_before_change_folder"));
        return;
    }
    const bridge = typeof window !== "undefined" ? window.MeshChatXAndroid : null;
    if (bridge && typeof bridge.hasAllFilesAccess === "function") {
        let hasAccess;
        try {
            hasAccess = Boolean(bridge.hasAllFilesAccess());
        } catch {
            hasAccess = false;
        }
        if (!hasAccess && typeof bridge.requestAllFilesAccess === "function") {
            const requestStarted = bridge.requestAllFilesAccess();
            if (requestStarted !== false) {
                ToastUtils.info(t("rns_filesync.shared_folder_permission_needed"));
            }
            return;
        }
    }
    busy.value = true;
    try {
        const response = await window.api.get(apiPath("/filesync/shared-directory-suggestion"));
        const path = String(response?.data?.path || "").trim();
        if (!path) {
            ToastUtils.error(t("rns_filesync.error"));
            return;
        }
        syncDirectory.value = path;
        ToastUtils.success(t("rns_filesync.shared_folder_selected"));
    } catch (err) {
        ToastUtils.error(err?.message || t("rns_filesync.error"));
    } finally {
        busy.value = false;
    }
}

function onDirectorySelected(path) {
    const cleaned = String(path || "").trim();
    if (!cleaned) {
        return;
    }
    syncDirectory.value = cleaned;
    ToastUtils.success(t("rns_filesync.folder_selected"));
}

async function openSyncFolder() {
    const path = String(syncDirectory.value || "").trim();
    if (!path) {
        return;
    }
    const ok = await DesktopUtils.openDirectoryOrCopy(path, () => ToastUtils.success(t("rns_filesync.path_copied")));
    if (!ok) {
        ToastUtils.info(path);
    }
}

async function refreshAll() {
    if (isUnmounted) {
        return;
    }
    await Promise.all([refreshStatus(), refreshPeers(), refreshAcl()]);
    if (isUnmounted) {
        return;
    }
    await refreshFileManager();
}

async function refreshFileManager() {
    const manager = fileManager.value;
    if (manager && typeof manager.refresh === "function") {
        await manager.refresh();
    }
}

async function refreshStatus() {
    const seq = ++statusSeq;
    try {
        const response = await window.api.get(apiPath("/filesync/status"));
        if (isUnmounted || seq !== statusSeq) {
            return;
        }
        const nextStatus = response?.data && typeof response.data === "object" ? response.data : {};
        Object.assign(status, nextStatus);
        if (nextStatus.sync_directory) {
            syncDirectory.value = nextStatus.sync_directory;
        }
        if (typeof nextStatus.announce_interval === "number") {
            announceInterval.value = nextStatus.announce_interval;
        }
        if (typeof nextStatus.monitor === "boolean") {
            monitor.value = nextStatus.monitor;
        }
    } catch (err) {
        if (isUnmounted || seq !== statusSeq) {
            return;
        }
        ToastUtils.error(err?.message || t("rns_filesync.error"));
    }
}

async function refreshPeers() {
    const seq = ++peersSeq;
    try {
        const response = await window.api.get(apiPath("/filesync/peers"));
        if (isUnmounted || seq !== peersSeq) {
            return;
        }
        const data = response?.data && typeof response.data === "object" ? response.data : {};
        peers.value = Array.isArray(data.peers) ? data.peers : [];
    } catch (err) {
        if (isUnmounted || seq !== peersSeq) {
            return;
        }
        ToastUtils.error(err?.message || t("rns_filesync.error"));
    }
}

async function refreshAcl() {
    const seq = ++aclSeq;
    try {
        const response = await window.api.get(apiPath("/filesync/acl"));
        if (isUnmounted || seq !== aclSeq) {
            return;
        }
        const data = response?.data && typeof response.data === "object" ? response.data : {};
        aclEnforce.value = Boolean(data.enforce);
        aclRules.value = data.rules && typeof data.rules === "object" ? data.rules : {};
    } catch (err) {
        if (isUnmounted || seq !== aclSeq) {
            return;
        }
        ToastUtils.error(err?.message || t("rns_filesync.error"));
    }
}

async function startService() {
    busy.value = true;
    try {
        if (!status.running && syncDirectory.value) {
            await window.api.patch(apiPath("/filesync/settings"), {
                sync_directory: syncDirectory.value,
                monitor: monitor.value,
                announce_interval: announceInterval.value,
            });
        }
        await window.api.post(apiPath("/filesync/start"), {
            sync_directory: syncDirectory.value || undefined,
            monitor: monitor.value,
            announce_interval: announceInterval.value,
        });
        ToastUtils.success(t("rns_filesync.started"));
        await refreshAll();
    } catch (err) {
        ToastUtils.error(err?.message || t("rns_filesync.error"));
    } finally {
        busy.value = false;
    }
}

async function stopService() {
    busy.value = true;
    try {
        await window.api.post(apiPath("/filesync/stop"), {});
        ToastUtils.success(t("rns_filesync.stopped"));
        await refreshAll();
    } catch (err) {
        ToastUtils.error(err?.message || t("rns_filesync.error"));
    } finally {
        busy.value = false;
    }
}

async function announceNow() {
    busy.value = true;
    try {
        await window.api.post(apiPath("/filesync/announce"), {});
        ToastUtils.success(t("rns_filesync.announced"));
    } catch (err) {
        ToastUtils.error(err?.message || t("rns_filesync.error"));
    } finally {
        busy.value = false;
    }
}

async function connectPeer() {
    busy.value = true;
    try {
        await window.api.post(apiPath("/filesync/connect"), {
            identity_hash: connectHash.value,
        });
        ToastUtils.success(t("rns_filesync.connected"));
        connectHash.value = "";
        await refreshPeers();
        await refreshStatus();
    } catch (err) {
        ToastUtils.error(err?.message || t("rns_filesync.error"));
    } finally {
        busy.value = false;
    }
}

async function disconnectPeer(peerId) {
    busy.value = true;
    try {
        await window.api.post(apiPath("/filesync/disconnect"), {
            peer_id: peerId,
        });
        ToastUtils.success(t("rns_filesync.disconnected"));
        await refreshPeers();
        await refreshStatus();
    } catch (err) {
        ToastUtils.error(err?.message || t("rns_filesync.error"));
    } finally {
        busy.value = false;
    }
}

async function browsePeer() {
    busy.value = true;
    try {
        const response = await window.api.post(apiPath("/filesync/browse"), {
            peer_id: browsePeerId.value,
        });
        const data = response?.data || {};
        remoteFiles.value = Array.isArray(data.files) ? data.files : [];
        ToastUtils.success(t("rns_filesync.browse_done"));
    } catch (err) {
        remoteFiles.value = [];
        ToastUtils.error(err?.message || t("rns_filesync.error"));
    } finally {
        busy.value = false;
    }
}

async function downloadFile(path) {
    busy.value = true;
    try {
        await window.api.post(apiPath("/filesync/download"), {
            peer_id: browsePeerId.value,
            path,
        });
        ToastUtils.info(t("rns_filesync.download_started"));
    } catch (err) {
        ToastUtils.error(err?.message || t("rns_filesync.error"));
    } finally {
        busy.value = false;
    }
}

async function grantAcl() {
    const perms = [];
    if (aclRead.value) perms.push("read");
    if (aclWrite.value) perms.push("write");
    if (aclDelete.value) perms.push("delete");
    busy.value = true;
    try {
        await window.api.post(apiPath("/filesync/acl"), {
            identity_hash: aclHash.value,
            perms,
            enforce: aclEnforce.value,
        });
        ToastUtils.success(t("rns_filesync.acl_updated"));
        aclHash.value = "";
        await refreshAcl();
    } catch (err) {
        ToastUtils.error(err?.message || t("rns_filesync.error"));
    } finally {
        busy.value = false;
    }
}

async function saveEnforce() {
    busy.value = true;
    try {
        await window.api.post(apiPath("/filesync/acl"), {
            enforce: aclEnforce.value,
        });
        ToastUtils.success(t("rns_filesync.acl_updated"));
        await refreshAcl();
    } catch (err) {
        ToastUtils.error(err?.message || t("rns_filesync.error"));
    } finally {
        busy.value = false;
    }
}

async function copyHash(hash) {
    try {
        await navigator.clipboard.writeText(hash);
        ToastUtils.success(t("rns_filesync.copied"));
    } catch {
        ToastUtils.error(t("rns_filesync.error"));
    }
}

defineExpose({
    syncDirectory,
    activeTab,
    directoryBrowserOpen,
    openDirectoryBrowser,
    onDirectorySelected,
    useSharedFolder,
    status,
    startService,
    connectHash,
    connectPeer,
    browsePeerId,
    browsePeer,
    remoteFiles,
    downloadFile,
    aclRules,
    aclRows,
    lastProgress,
    lastProgressLabel,
});
</script>
