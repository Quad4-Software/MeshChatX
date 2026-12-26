<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <ToolsPageHeader
            icon="swap-horizontal"
            :title="$t('rncp.title')"
            :description="$t('rncp.description')"
            :eyebrow="$t('rncp.file_transfer')"
            accent="green"
        />
        <div
            class="flex-1 overflow-y-auto w-full px-4 md:px-5 lg:px-8 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
            <div class="w-full max-w-4xl mx-auto">
                <div class="fused-panel">
                    <div class="fused-section space-y-5">
                        <div
                            class="p-4 rounded-lg bg-sem-info/15 dark:bg-sem-info/15 border border-sem-info dark:border-sem-info"
                        >
                            <div class="text-xs font-bold uppercase tracking-wider text-sem-accent mb-2">
                                {{ $t("rncp.usage_steps") }}
                            </div>
                            <div class="space-y-1.5">
                                <!-- eslint-disable vue/no-v-html -- sanitized via renderMarkdown -->
                                <p
                                    class="text-xs text-blue-800/80 dark:text-blue-300/80 leading-relaxed"
                                    @click="handleMessageClick"
                                    v-html="renderMarkdown($t('rncp.step_1'))"
                                ></p>
                                <p
                                    class="text-xs text-blue-800/80 dark:text-blue-300/80 leading-relaxed"
                                    @click="handleMessageClick"
                                    v-html="renderMarkdown($t('rncp.step_2'))"
                                ></p>
                                <p
                                    class="text-xs text-blue-800/80 dark:text-blue-300/80 leading-relaxed"
                                    @click="handleMessageClick"
                                    v-html="renderMarkdown($t('rncp.step_3'))"
                                ></p>
                                <!-- eslint-enable vue/no-v-html -->
                            </div>
                        </div>

                        <div
                            class="border-b border-sem-border overflow-x-auto overscroll-x-contain -mx-4 px-4 sm:mx-0 sm:px-0"
                        >
                            <div class="flex w-max min-w-full sm:w-auto gap-1 sm:gap-2">
                                <button
                                    type="button"
                                    :class="[
                                        activeTab === 'send'
                                            ? 'border-b-2 border-sem-accent text-sem-accent'
                                            : 'text-sem-fg-muted',
                                        'shrink-0 px-3 sm:px-4 py-2 text-sm font-semibold transition',
                                    ]"
                                    @click="activeTab = 'send'"
                                >
                                    {{ $t("rncp.send_file") }}
                                </button>
                                <button
                                    type="button"
                                    :class="[
                                        activeTab === 'fetch'
                                            ? 'border-b-2 border-sem-accent text-sem-accent'
                                            : 'text-sem-fg-muted',
                                        'shrink-0 px-3 sm:px-4 py-2 text-sm font-semibold transition',
                                    ]"
                                    @click="activeTab = 'fetch'"
                                >
                                    {{ $t("rncp.fetch_file") }}
                                </button>
                                <button
                                    type="button"
                                    :class="[
                                        activeTab === 'listen'
                                            ? 'border-b-2 border-sem-accent text-sem-accent'
                                            : 'text-sem-fg-muted',
                                        'shrink-0 px-3 sm:px-4 py-2 text-sm font-semibold transition',
                                    ]"
                                    @click="activeTab = 'listen'"
                                >
                                    {{ $t("rncp.listen") }}
                                </button>
                            </div>
                        </div>

                        <div v-if="activeTab === 'send'" class="space-y-4">
                            <div class="grid lg:grid-cols-2 gap-4">
                                <div>
                                    <label class="glass-label">{{ $t("rncp.destination_hash") }}</label>
                                    <input
                                        v-model="sendDestinationHash"
                                        type="text"
                                        placeholder="e.g. 7b746057a7294469799cd8d7d429676a"
                                        class="input-field font-mono"
                                    />
                                </div>
                                <div>
                                    <label class="glass-label">{{ $t("rncp.file_path") }}</label>
                                    <div class="flex gap-2">
                                        <input
                                            v-model="sendFilePath"
                                            type="text"
                                            placeholder="/path/to/file"
                                            class="input-field flex-1 min-w-0"
                                        />
                                        <input
                                            ref="sendFileInput"
                                            type="file"
                                            class="hidden"
                                            @change="onWebSendFilePicked"
                                        />
                                        <button
                                            type="button"
                                            class="secondary-chip px-3 py-2 text-xs shrink-0"
                                            :title="$t('rncp.browse_file')"
                                            @click="pickSendFile"
                                        >
                                            <MaterialDesignIcon icon-name="folder-open-outline" class="w-4 h-4" />
                                            {{ $t("rncp.browse_file") }}
                                        </button>
                                    </div>
                                </div>
                            </div>
                            <div class="grid lg:grid-cols-2 gap-4">
                                <div>
                                    <label class="glass-label">{{ $t("rncp.timeout_seconds") }}</label>
                                    <input v-model="sendTimeout" type="number" min="1" class="input-field" />
                                </div>
                                <div class="flex items-end">
                                    <label class="flex items-center gap-2 cursor-pointer">
                                        <input v-model="sendNoCompress" type="checkbox" class="rounded-sm" />
                                        <span class="text-sm text-sem-fg">{{ $t("rncp.disable_compression") }}</span>
                                    </label>
                                </div>
                            </div>
                            <div class="flex gap-2">
                                <button
                                    v-if="!sendInProgress"
                                    type="button"
                                    class="primary-chip px-4 py-2 text-sm"
                                    @click="sendFile"
                                >
                                    <MaterialDesignIcon icon-name="upload" class="w-4 h-4" />
                                    {{ $t("rncp.send_file") }}
                                </button>
                                <button
                                    v-else
                                    type="button"
                                    class="secondary-chip px-4 py-2 text-sm text-sem-danger border-sem-danger dark:border-sem-danger/50"
                                    @click="cancelSend"
                                >
                                    <MaterialDesignIcon icon-name="close" class="w-4 h-4" />
                                    {{ $t("rncp.cancel") }}
                                </button>
                            </div>
                            <div v-if="sendProgress > 0" class="space-y-2">
                                <div class="flex justify-between text-sm">
                                    <span class="text-sem-fg">{{ $t("rncp.progress") }}</span>
                                    <span class="text-sem-fg">{{ Math.round(sendProgress * 100) }}%</span>
                                </div>
                                <div class="w-full bg-sem-surface-muted rounded-full h-2">
                                    <div
                                        class="bg-sem-info h-2 rounded-full transition-all"
                                        :style="{ width: sendProgress * 100 + '%' }"
                                    ></div>
                                </div>
                            </div>
                            <div
                                v-if="sendResult"
                                class="p-3 rounded-lg space-y-2"
                                :class="
                                    sendResult.success
                                        ? 'bg-sem-success/15 text-sem-success'
                                        : 'bg-sem-danger/15 text-sem-danger'
                                "
                            >
                                <div>{{ sendResult.message }}</div>
                                <div
                                    v-if="sendResult.success && sendResult.filePath"
                                    class="font-mono text-xs break-all"
                                >
                                    {{ sendResult.filePath }}
                                </div>
                                <div v-if="sendResult.success && sendResult.filePath" class="flex gap-2">
                                    <button
                                        type="button"
                                        class="secondary-chip text-xs py-1 px-2"
                                        @click="openPathInOs(sendResult.filePath)"
                                    >
                                        {{ $t("rncp.show_in_folder") }}
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div v-if="activeTab === 'fetch'" class="space-y-4">
                            <div class="grid lg:grid-cols-2 gap-4">
                                <div>
                                    <label class="glass-label">{{ $t("rncp.destination_hash") }}</label>
                                    <input
                                        v-model="fetchDestinationHash"
                                        type="text"
                                        placeholder="e.g. 7b746057a7294469799cd8d7d429676a"
                                        class="input-field font-mono"
                                    />
                                </div>
                                <div>
                                    <label class="glass-label">{{ $t("rncp.remote_file_path") }}</label>
                                    <input
                                        v-model="fetchFilePath"
                                        type="text"
                                        placeholder="/path/to/remote/file"
                                        class="input-field"
                                    />
                                </div>
                            </div>
                            <div class="grid lg:grid-cols-2 gap-4">
                                <div>
                                    <label class="glass-label">{{ $t("rncp.save_path_optional") }}</label>
                                    <div class="flex gap-2">
                                        <input
                                            v-model="fetchSavePath"
                                            type="text"
                                            :placeholder="$t('rncp.save_path_placeholder')"
                                            class="input-field flex-1 min-w-0"
                                        />
                                        <button
                                            type="button"
                                            class="secondary-chip px-3 py-2 text-xs shrink-0"
                                            :title="$t('rncp.browse_folder')"
                                            @click="pickFetchSaveDirectory"
                                        >
                                            <MaterialDesignIcon icon-name="folder-open-outline" class="w-4 h-4" />
                                            {{ $t("rncp.browse_folder") }}
                                        </button>
                                    </div>
                                </div>
                                <div>
                                    <label class="glass-label">{{ $t("rncp.timeout_seconds") }}</label>
                                    <input v-model="fetchTimeout" type="number" min="1" class="input-field" />
                                </div>
                            </div>
                            <div class="flex items-center gap-2">
                                <label class="flex items-center gap-2 cursor-pointer">
                                    <input v-model="fetchAllowOverwrite" type="checkbox" class="rounded-sm" />
                                    <span class="text-sm text-sem-fg">{{ $t("rncp.allow_overwrite") }}</span>
                                </label>
                            </div>
                            <div class="flex gap-2">
                                <button
                                    v-if="!fetchInProgress"
                                    type="button"
                                    class="primary-chip px-4 py-2 text-sm"
                                    @click="fetchFile"
                                >
                                    <MaterialDesignIcon icon-name="download" class="w-4 h-4" />
                                    {{ $t("rncp.fetch_file") }}
                                </button>
                                <button
                                    v-else
                                    type="button"
                                    class="secondary-chip px-4 py-2 text-sm text-sem-danger border-sem-danger dark:border-sem-danger/50"
                                    @click="cancelFetch"
                                >
                                    <MaterialDesignIcon icon-name="close" class="w-4 h-4" />
                                    {{ $t("rncp.cancel") }}
                                </button>
                            </div>
                            <div v-if="fetchProgress > 0" class="space-y-2">
                                <div class="flex justify-between text-sm">
                                    <span class="text-sem-fg">{{ $t("rncp.progress") }}</span>
                                    <span class="text-sem-fg">{{ Math.round(fetchProgress * 100) }}%</span>
                                </div>
                                <div class="w-full bg-sem-surface-muted rounded-full h-2">
                                    <div
                                        class="bg-sem-info h-2 rounded-full transition-all"
                                        :style="{ width: fetchProgress * 100 + '%' }"
                                    ></div>
                                </div>
                            </div>
                            <div
                                v-if="fetchResult"
                                class="p-3 rounded-lg space-y-2"
                                :class="
                                    fetchResult.success
                                        ? 'bg-sem-success/15 text-sem-success'
                                        : 'bg-sem-danger/15 text-sem-danger'
                                "
                            >
                                <div>{{ fetchResult.message }}</div>
                                <div
                                    v-if="fetchResult.success && fetchResult.savedPath"
                                    class="font-mono text-xs break-all"
                                >
                                    {{ fetchResult.savedPath }}
                                </div>
                                <div v-if="fetchResult.success && fetchResult.savedPath" class="flex gap-2">
                                    <button
                                        type="button"
                                        class="secondary-chip text-xs py-1 px-2"
                                        @click="openPathInOs(fetchResult.savedPath)"
                                    >
                                        {{ $t("rncp.show_in_folder") }}
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div v-if="activeTab === 'listen'" class="space-y-4">
                            <div>
                                <label class="glass-label">{{ $t("rncp.allowed_hashes") }}</label>
                                <textarea
                                    v-model="listenAllowedHashes"
                                    rows="4"
                                    placeholder="7b746057a7294469799cd8d7d429676a&#10;8c857168b830557080ad9e8e8e539787b"
                                    class="input-field font-mono text-sm"
                                ></textarea>
                            </div>
                            <div class="grid lg:grid-cols-2 gap-4">
                                <div>
                                    <label class="glass-label">{{ $t("rncp.fetch_jail_path") }}</label>
                                    <input
                                        v-model="listenFetchJail"
                                        type="text"
                                        placeholder="rncp_shared"
                                        class="input-field"
                                    />
                                </div>
                                <div class="flex items-end gap-4">
                                    <label class="flex items-center gap-2 cursor-pointer">
                                        <input v-model="listenFetchAllowed" type="checkbox" class="rounded-sm" />
                                        <span class="text-sm text-sem-fg">{{ $t("rncp.allow_fetch") }}</span>
                                    </label>
                                    <label class="flex items-center gap-2 cursor-pointer">
                                        <input v-model="listenAllowOverwrite" type="checkbox" class="rounded-sm" />
                                        <span class="text-sm text-sem-fg">{{ $t("rncp.allow_overwrite") }}</span>
                                    </label>
                                </div>
                            </div>
                            <p class="text-xs text-sem-fg-muted">
                                {{ $t("rncp.listening_active_background") }}
                            </p>
                            <div
                                v-if="receiveDirectory"
                                class="p-3 rounded-lg bg-sem-surface-muted dark:bg-sem-surface/80 border border-sem-border space-y-2"
                            >
                                <div class="text-xs font-semibold text-sem-fg-muted">
                                    {{ $t("rncp.receive_folder") }}
                                </div>
                                <div class="font-mono text-xs break-all text-sem-fg">
                                    {{ receiveDirectory }}
                                </div>
                                <button
                                    type="button"
                                    class="secondary-chip text-xs py-1.5 px-2"
                                    @click="openReceiveDirectory"
                                >
                                    <MaterialDesignIcon icon-name="folder-open-outline" class="w-4 h-4" />
                                    {{ $t("rncp.open_folder") }}
                                </button>
                            </div>
                            <div
                                v-if="lastReceiveEvent"
                                class="p-3 rounded-lg border space-y-2"
                                :class="
                                    lastReceiveEvent.status === 'completed'
                                        ? 'bg-sem-success/15 dark:bg-sem-success/15 border-sem-success dark:border-sem-success'
                                        : 'bg-sem-warning/15 dark:bg-sem-warning/15 border-sem-warning dark:border-sem-warning'
                                "
                            >
                                <div class="text-sm font-semibold text-sem-fg">
                                    {{
                                        lastReceiveEvent.status === "completed"
                                            ? $t("rncp.received_file")
                                            : $t("rncp.receive_failed")
                                    }}
                                </div>
                                <div v-if="lastReceiveEvent.saved_path" class="font-mono text-xs break-all">
                                    {{ lastReceiveEvent.saved_path }}
                                </div>
                                <div v-if="lastReceiveEvent.error" class="text-xs text-sem-danger">
                                    {{ lastReceiveEvent.error }}
                                </div>
                                <button
                                    v-if="lastReceiveEvent.saved_path"
                                    type="button"
                                    class="secondary-chip text-xs py-1 px-2"
                                    @click="openPathInOs(lastReceiveEvent.saved_path)"
                                >
                                    {{ $t("rncp.show_in_folder") }}
                                </button>
                            </div>
                            <div class="flex gap-2">
                                <button
                                    v-if="!listenActive"
                                    type="button"
                                    class="primary-chip px-4 py-2 text-sm"
                                    @click="startListen"
                                >
                                    <MaterialDesignIcon icon-name="play" class="w-4 h-4" />
                                    {{ $t("rncp.start_listening") }}
                                </button>
                                <button
                                    v-else
                                    type="button"
                                    class="secondary-chip px-4 py-2 text-sm text-sem-danger border-sem-danger dark:border-sem-danger/50"
                                    @click="stopListen"
                                >
                                    <MaterialDesignIcon icon-name="stop" class="w-4 h-4" />
                                    {{ $t("rncp.stop_listening") }}
                                </button>
                            </div>
                            <div v-if="listenDestinationHash" class="p-3 rounded-lg bg-sem-surface-muted text-sem-info">
                                <div class="font-semibold mb-1">{{ $t("rncp.listening_on") }}</div>
                                <div class="font-mono text-sm">{{ listenDestinationHash }}</div>
                            </div>
                            <div
                                v-if="listenResult"
                                class="p-3 rounded-lg"
                                :class="
                                    listenResult.success
                                        ? 'bg-sem-success/15 text-sem-success'
                                        : 'bg-sem-danger/15 text-sem-danger'
                                "
                            >
                                {{ listenResult.message }}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { getCurrentInstance, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useTranslateUi } from "../../js/localeLoader.js";
import DialogUtils from "../../js/DialogUtils";
import DesktopUtils from "../../js/DesktopUtils";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import MarkdownRenderer from "../../js/MarkdownRenderer";
import { handleRichHtmlLinkClick } from "../../js/NomadRichHtmlLinks.js";
import ToastUtils from "../../js/ToastUtils";
import ToolsPageHeader from "../tools/ToolsPageHeader.vue";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS, WS_EVENTS } from "../../js/constants";

const RNCP_LISTEN_PREFS_KEY = "meshchatx.rncp.listenForm.v1";

defineOptions({ name: "RNCPPage" });

const instance = getCurrentInstance();
const injectedRouter = useRouter();
function resolveRouter() {
    return instance?.proxy?.$router ?? injectedRouter;
}
const t = useTranslateUi();

const activeTab = ref("send");
const sendDestinationHash = ref(null);
const sendFilePath = ref(null);
const sendTimeout = ref(30);
const sendNoCompress = ref(false);
const sendInProgress = ref(false);
const sendProgress = ref(0);
const sendResult = ref(null);
const sendTransferId = ref(null);
const fetchDestinationHash = ref(null);
const fetchFilePath = ref(null);
const fetchSavePath = ref(null);
const fetchTimeout = ref(30);
const fetchAllowOverwrite = ref(false);
const fetchInProgress = ref(false);
const fetchProgress = ref(0);
const fetchResult = ref(null);
const listenAllowedHashes = ref("");
const listenFetchJail = ref(null);
const listenFetchAllowed = ref(false);
const listenAllowOverwrite = ref(false);
const listenActive = ref(false);
const listenDestinationHash = ref(null);
const listenResult = ref(null);
const receiveDirectory = ref(null);
const lastReceiveEvent = ref(null);
const fetchTransferId = ref(null);
const sendFileInput = ref(null);
let listenerStatusSeq = 0;
let isUnmounted = false;

watch(listenAllowedHashes, () => {
    saveRncpListenPrefs();
});
watch(listenFetchJail, () => {
    saveRncpListenPrefs();
});
watch(listenFetchAllowed, () => {
    saveRncpListenPrefs();
});
watch(listenAllowOverwrite, () => {
    saveRncpListenPrefs();
});

onMounted(() => {
    isUnmounted = false;
    onWsEvent(WS_EVENTS.RNCP_TRANSFER_PROGRESS, onTransferProgress);
    onWsEvent(WS_EVENTS.RNCP_RECEIVE_COMPLETED, onReceiveCompleted);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    loadRncpListenPrefs();
    syncListenerStatusFromServer();
});

onBeforeUnmount(() => {
    isUnmounted = true;
    listenerStatusSeq += 1;
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    offWsEvent(WS_EVENTS.RNCP_TRANSFER_PROGRESS, onTransferProgress);
    offWsEvent(WS_EVENTS.RNCP_RECEIVE_COMPLETED, onReceiveCompleted);
    cancelSend();
    cancelFetch();
});

function onIdentitySwitched() {
    listenActive.value = false;
    listenDestinationHash.value = null;
    receiveDirectory.value = null;
    lastReceiveEvent.value = null;
    sendResult.value = null;
    fetchResult.value = null;
    void syncListenerStatusFromServer();
}

function loadRncpListenPrefs() {
    try {
        const raw = localStorage.getItem(RNCP_LISTEN_PREFS_KEY);
        if (!raw) {
            return;
        }
        const o = JSON.parse(raw);
        if (typeof o.listenAllowedHashes === "string") {
            listenAllowedHashes.value = o.listenAllowedHashes;
        }
        if (o.listenFetchJail != null) {
            listenFetchJail.value = o.listenFetchJail;
        }
        if (typeof o.listenFetchAllowed === "boolean") {
            listenFetchAllowed.value = o.listenFetchAllowed;
        }
        if (typeof o.listenAllowOverwrite === "boolean") {
            listenAllowOverwrite.value = o.listenAllowOverwrite;
        }
    } catch {
        // ignore invalid storage
    }
}

function saveRncpListenPrefs() {
    try {
        localStorage.setItem(
            RNCP_LISTEN_PREFS_KEY,
            JSON.stringify({
                listenAllowedHashes: listenAllowedHashes.value,
                listenFetchJail: listenFetchJail.value,
                listenFetchAllowed: listenFetchAllowed.value,
                listenAllowOverwrite: listenAllowOverwrite.value,
            })
        );
    } catch {
        // ignore quota / private mode
    }
}

async function syncListenerStatusFromServer() {
    const seq = ++listenerStatusSeq;
    try {
        const response = await window.api.get(apiPath("/rncp/status"));
        if (isUnmounted || seq !== listenerStatusSeq) {
            return;
        }
        const s = response?.data && typeof response.data === "object" ? response.data : {};
        receiveDirectory.value = s.receive_directory || null;
        if (!s?.listening) {
            return;
        }
        listenActive.value = true;
        listenDestinationHash.value = s.destination_hash || null;
        if (Array.isArray(s.allowed_hashes) && s.allowed_hashes.length) {
            listenAllowedHashes.value = s.allowed_hashes.join("\n");
        }
        listenFetchAllowed.value = Boolean(s.fetch_allowed);
        listenFetchJail.value = s.fetch_jail || null;
        listenAllowOverwrite.value = Boolean(s.allow_overwrite);
    } catch (e) {
        if (isUnmounted || seq !== listenerStatusSeq) {
            return;
        }
        console.error(e);
    }
}

function notifyRncp(title, body) {
    const text = body || title;
    ToastUtils.success(text);
    if (DesktopUtils.isDesktop()) {
        DesktopUtils.showNotification(title, body || "");
    }
}

function notifyRncpError(title, body) {
    ToastUtils.error(body || title);
    if (DesktopUtils.isDesktop()) {
        DesktopUtils.showNotification(title, body || "", true);
    }
}

async function openPathInOs(filePath) {
    if (!filePath) {
        return;
    }
    const ok = await DesktopUtils.revealPathInFolderOrCopy(filePath, () => ToastUtils.success(t("common.copied")));
    if (!ok) {
        DialogUtils.alert(filePath);
    }
}

async function openReceiveDirectory() {
    if (!receiveDirectory.value) {
        await syncListenerStatusFromServer();
    }
    if (!receiveDirectory.value) {
        return;
    }
    const ok = await DesktopUtils.openDirectoryOrCopy(receiveDirectory.value, () =>
        ToastUtils.success(t("common.copied"))
    );
    if (!ok) {
        DialogUtils.alert(receiveDirectory.value);
    }
}

async function pickSendFile() {
    const p = await DesktopUtils.pickFile();
    if (p) {
        sendFilePath.value = p;
        return;
    }
    sendFileInput.value?.click();
}

function onWebSendFilePicked(event) {
    const f = event.target.files?.[0];
    event.target.value = "";
    if (!f) return;
    // Browsers only expose the basename. Require an explicit full path.
    sendFilePath.value = "";
    DialogUtils.alert(t("rncp.web_path_hint"));
}

async function pickFetchSaveDirectory() {
    const p = await DesktopUtils.pickDirectory();
    if (p) {
        fetchSavePath.value = p;
        return;
    }
    if (DesktopUtils.isDesktop()) {
        return;
    }
    const entered = await DialogUtils.prompt(t("rncp.web_save_path_prompt"));
    if (entered != null && String(entered).trim()) {
        fetchSavePath.value = String(entered).trim();
    }
}

function onTransferProgress(data) {
    const tid = data.transfer_id;
    const p = typeof data.progress === "number" ? data.progress : 0;
    if (sendInProgress.value) {
        if (!sendTransferId.value && tid) {
            sendTransferId.value = tid;
        }
        if (tid && sendTransferId.value === tid) {
            sendProgress.value = p;
        }
    } else if (fetchInProgress.value) {
        if (!fetchTransferId.value && tid) {
            fetchTransferId.value = tid;
        }
        if (tid && fetchTransferId.value === tid) {
            fetchProgress.value = p;
        }
    }
}

function onReceiveCompleted(data) {
    lastReceiveEvent.value = {
        status: data.status,
        saved_path: data.saved_path,
        error: data.error,
    };
    if (data.status === "completed" && data.saved_path) {
        notifyRncp(t("rncp.received_file"), data.saved_path);
    } else if (data.status !== "completed") {
        notifyRncpError(t("rncp.receive_failed"), data.error || data.status);
    }
}

async function sendFile() {
    if (!sendDestinationHash.value || sendDestinationHash.value.length !== 32) {
        DialogUtils.alert(t("rncp.invalid_hash"));
        return;
    }
    if (!sendFilePath.value) {
        DialogUtils.alert(t("rncp.provide_file_path"));
        return;
    }

    sendInProgress.value = true;
    sendProgress.value = 0;
    sendResult.value = null;
    sendTransferId.value = null;

    try {
        const response = await window.api.post(apiPath("/rncp/send"), {
            destination_hash: sendDestinationHash.value,
            file_path: sendFilePath.value,
            timeout: sendTimeout.value,
            no_compress: sendNoCompress.value,
        });

        sendTransferId.value = response.data.transfer_id;
        sendProgress.value = 1;
        const fp = response.data.file_path;
        sendResult.value = {
            success: true,
            message: t("rncp.file_sent_successfully", { id: response.data.transfer_id }),
            filePath: fp,
        };
        notifyRncp(t("rncp.send_complete"), fp || "");
    } catch (e) {
        console.error(e);
        sendResult.value = {
            success: false,
            message: e.response?.data?.message || t("rncp.failed_to_send"),
        };
    } finally {
        sendInProgress.value = false;
    }
}

async function cancelSend() {
    const transferId = sendTransferId.value;
    sendInProgress.value = false;
    sendProgress.value = 0;
    try {
        await window.api.post(apiPath("/rncp/cancel"), {
            transfer_id: transferId || undefined,
        });
    } catch (e) {
        console.error(e);
    }
}

async function fetchFile() {
    if (!fetchDestinationHash.value || fetchDestinationHash.value.length !== 32) {
        DialogUtils.alert(t("rncp.invalid_hash"));
        return;
    }
    if (!fetchFilePath.value) {
        DialogUtils.alert(t("rncp.provide_remote_file_path"));
        return;
    }

    fetchInProgress.value = true;
    fetchProgress.value = 0;
    fetchResult.value = null;
    fetchTransferId.value = null;

    try {
        const response = await window.api.post(apiPath("/rncp/fetch"), {
            destination_hash: fetchDestinationHash.value,
            file_path: fetchFilePath.value,
            timeout: fetchTimeout.value,
            save_path: fetchSavePath.value || null,
            allow_overwrite: fetchAllowOverwrite.value,
        });

        fetchProgress.value = 1;
        const saved = response.data.file_path;
        fetchResult.value = {
            success: true,
            message: t("rncp.file_fetched_successfully", {
                path: saved || "current directory",
            }),
            savedPath: saved,
        };
        notifyRncp(t("rncp.fetch_complete"), saved || "");
    } catch (e) {
        console.error(e);
        fetchResult.value = {
            success: false,
            message: e.response?.data?.message || t("rncp.failed_to_fetch"),
        };
    } finally {
        fetchInProgress.value = false;
    }
}

async function cancelFetch() {
    const transferId = fetchTransferId.value;
    fetchInProgress.value = false;
    fetchProgress.value = 0;
    try {
        await window.api.post(apiPath("/rncp/cancel"), {
            transfer_id: transferId || undefined,
        });
    } catch (e) {
        console.error(e);
    }
}

async function startListen() {
    const allowedHashes = listenAllowedHashes.value
        .split("\n")
        .map((h) => h.trim())
        .filter((h) => h.length === 32);

    if (allowedHashes.length === 0) {
        DialogUtils.alert(t("rncp.provide_allowed_hash"));
        return;
    }

    listenResult.value = null;

    try {
        const response = await window.api.post(apiPath("/rncp/listen"), {
            allowed_hashes: allowedHashes,
            fetch_allowed: listenFetchAllowed.value,
            fetch_jail: listenFetchJail.value || null,
            allow_overwrite: listenAllowOverwrite.value,
        });

        listenActive.value = true;
        listenDestinationHash.value = response.data.destination_hash;
        listenResult.value = {
            success: true,
            message: response.data.message,
        };
        saveRncpListenPrefs();
    } catch (e) {
        console.error(e);
        listenResult.value = {
            success: false,
            message: e.response?.data?.message || t("rncp.failed_to_start_listener"),
        };
    }
}

async function stopListen() {
    try {
        await window.api.post(apiPath("/rncp/stop"));
    } catch (e) {
        console.error(e);
        listenResult.value = {
            success: false,
            message: e.response?.data?.message || t("rncp.failed_to_stop_listener"),
        };
        return;
    }
    listenActive.value = false;
    listenDestinationHash.value = null;
    listenResult.value = null;
}

function renderMarkdown(text) {
    return MarkdownRenderer.render(text);
}

function handleMessageClick(event) {
    const hex32 = /^[a-fA-F0-9]{32}$/;
    handleRichHtmlLinkClick(event, {
        onNomadUrl: (url) => {
            const [hash, ...pathParts] = url.split(":");
            const path = pathParts.join(":");
            if (hex32.test(hash)) {
                resolveRouter().push({
                    name: "nomadnetwork",
                    params: { destinationHash: hash },
                    query: { path: path },
                });
            }
        },
        onLxmfAddress: (address) => {
            resolveRouter().push({
                name: "messages",
                params: { destinationHash: address },
            });
        },
    });
}
</script>
