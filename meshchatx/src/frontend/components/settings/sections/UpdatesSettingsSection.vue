<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <SettingsSectionBlock
        v-show="visible"
        eyebrow="Maintenance"
        :title="$t('updates.settings_title')"
        :description="$t('updates.settings_description')"
        body-class="space-y-4"
    >
        <div class="text-sm text-sem-fg-muted space-y-1">
            <div>
                {{ $t("updates.current_version") }}: {{ status.current_version || "?" }}
                <span v-if="status.channel">({{ status.channel }})</span>
            </div>
            <div v-if="lastCheckLine" class="text-xs">{{ lastCheckLine }}</div>
        </div>

        <div class="rounded-xl border border-sem-border p-3 space-y-2">
            <div class="text-sm font-medium">{{ $t("updates.disclosure_title") }}</div>
            <div class="text-xs text-sem-fg-muted space-y-1">
                <div v-for="m in disclosureMirrors" :key="m.url" class="break-all">{{ m.name }}: {{ m.url }}</div>
                <div>{{ $t("updates.disclosure_rns") }}: {{ disclosure.rns_destination || "meshchatx.update" }}</div>
                <div v-if="disclosure.signer_hashes && disclosure.signer_hashes.length">
                    {{ $t("updates.disclosure_signers") }}:
                    <span class="font-mono break-all">{{ disclosure.signer_hashes.join(", ") }}</span>
                </div>
                <div>{{ disclosure.note }}</div>
            </div>
        </div>

        <label class="setting-toggle">
            <div>
                <div class="text-sm font-medium">{{ $t("updates.enable") }}</div>
                <div class="text-xs text-sem-fg-muted">{{ $t("updates.enable_desc") }}</div>
            </div>
            <input type="checkbox" :checked="!!settings.enabled" :disabled="busy" @change="onEnabledToggle" />
        </label>

        <template v-if="settings.enabled">
            <div class="grid gap-3 sm:grid-cols-2">
                <label class="block text-sm">
                    <span class="text-sem-fg-muted">{{ $t("updates.transport") }}</span>
                    <select
                        class="mt-1 w-full rounded-lg border border-sem-border bg-sem-surface px-2 py-1.5 text-sm text-sem-fg"
                        :value="settings.transport"
                        :disabled="busy"
                        @change="savePatch({ transport: $event.target.value })"
                    >
                        <option value="auto">{{ $t("updates.transport_auto") }}</option>
                        <option value="clearnet">{{ $t("updates.transport_clearnet") }}</option>
                        <option value="rns">{{ $t("updates.transport_rns") }}</option>
                    </select>
                </label>
                <label class="block text-sm">
                    <span class="text-sem-fg-muted">{{ $t("updates.channel") }}</span>
                    <select
                        class="mt-1 w-full rounded-lg border border-sem-border bg-sem-surface px-2 py-1.5 text-sm text-sem-fg"
                        :value="settings.channel || status.channel"
                        :disabled="busy"
                        @change="savePatch({ channel: $event.target.value })"
                    >
                        <option value="stable">stable</option>
                        <option value="beta">beta</option>
                        <option value="testing">testing</option>
                    </select>
                </label>
                <label class="block text-sm">
                    <span class="text-sem-fg-muted">{{ $t("updates.apply_policy") }}</span>
                    <select
                        class="mt-1 w-full rounded-lg border border-sem-border bg-sem-surface px-2 py-1.5 text-sm text-sem-fg"
                        :value="settings.apply_policy"
                        :disabled="busy"
                        @change="savePatch({ apply_policy: $event.target.value })"
                    >
                        <option value="manual">{{ $t("updates.apply_manual") }}</option>
                        <option value="on_restart">{{ $t("updates.apply_on_restart") }}</option>
                    </select>
                </label>
                <label class="block text-sm">
                    <span class="text-sem-fg-muted">{{ $t("updates.max_download_mb") }}</span>
                    <input
                        type="number"
                        min="1"
                        max="8192"
                        class="mt-1 w-full rounded-lg border border-sem-border bg-sem-surface px-2 py-1.5 text-sm"
                        :value="settings.max_download_mb"
                        :disabled="busy"
                        @change="savePatch({ max_download_mb: Number($event.target.value) })"
                    />
                </label>
                <label class="block text-sm">
                    <span class="text-sem-fg-muted">{{ $t("updates.check_interval_hours") }}</span>
                    <input
                        type="number"
                        min="6"
                        max="720"
                        step="0.5"
                        class="mt-1 w-full rounded-lg border border-sem-border bg-sem-surface px-2 py-1.5 text-sm"
                        :value="settings.check_interval_hours"
                        :disabled="busy"
                        @change="savePatch({ check_interval_hours: Number($event.target.value) })"
                    />
                </label>
                <label class="block text-sm">
                    <span class="text-sem-fg-muted">{{ $t("updates.rns_rate_kbps") }}</span>
                    <input
                        type="number"
                        min="8"
                        max="10240"
                        class="mt-1 w-full rounded-lg border border-sem-border bg-sem-surface px-2 py-1.5 text-sm"
                        :value="settings.rns_rate_kbps"
                        :disabled="busy"
                        @change="savePatch({ rns_rate_kbps: Number($event.target.value) })"
                    />
                </label>
                <label class="block text-sm">
                    <span class="text-sem-fg-muted">{{ $t("updates.slow_link_kbps") }}</span>
                    <input
                        type="number"
                        min="1"
                        max="100000"
                        class="mt-1 w-full rounded-lg border border-sem-border bg-sem-surface px-2 py-1.5 text-sm"
                        :value="settings.slow_link_kbps"
                        :disabled="busy"
                        @change="savePatch({ slow_link_kbps: Number($event.target.value) })"
                    />
                </label>
            </div>

            <label class="setting-toggle">
                <div>
                    <div class="text-sm font-medium">{{ $t("updates.auto_check") }}</div>
                    <div class="text-xs text-sem-fg-muted">{{ $t("updates.auto_check_desc") }}</div>
                </div>
                <input
                    type="checkbox"
                    :checked="!!settings.auto_check"
                    :disabled="busy"
                    @change="savePatch({ auto_check: $event.target.checked })"
                />
            </label>
            <label class="setting-toggle">
                <div>
                    <div class="text-sm font-medium">{{ $t("updates.auto_download") }}</div>
                    <div class="text-xs text-sem-fg-muted">{{ $t("updates.auto_download_desc") }}</div>
                </div>
                <input
                    type="checkbox"
                    :checked="!!settings.auto_download"
                    :disabled="busy"
                    @change="savePatch({ auto_download: $event.target.checked })"
                />
            </label>
            <label class="setting-toggle">
                <div>
                    <div class="text-sm font-medium">{{ $t("updates.peer_relay") }}</div>
                    <div class="text-xs text-sem-fg-muted">{{ $t("updates.peer_relay_desc") }}</div>
                </div>
                <input
                    type="checkbox"
                    :checked="!!settings.peer_relay"
                    :disabled="busy"
                    @change="savePatch({ peer_relay: $event.target.checked })"
                />
            </label>

            <div class="space-y-2">
                <label class="block text-sm">
                    <span class="text-sem-fg-muted">{{ $t("updates.custom_mirrors") }}</span>
                    <textarea
                        class="mt-1 w-full rounded-lg border border-sem-border bg-sem-surface px-2 py-1.5 text-sm font-mono"
                        rows="3"
                        :value="mirrorsText"
                        :disabled="busy"
                        :placeholder="$t('updates.custom_mirrors_hint')"
                        @change="onMirrorsChange"
                    ></textarea>
                </label>
                <label class="block text-sm">
                    <span class="text-sem-fg-muted">{{ $t("updates.signer_hashes") }}</span>
                    <textarea
                        class="mt-1 w-full rounded-lg border border-sem-border bg-sem-surface px-2 py-1.5 text-sm font-mono"
                        rows="2"
                        :value="signersText"
                        :disabled="busy"
                        :placeholder="$t('updates.signer_hashes_hint')"
                        @change="onSignersChange"
                    ></textarea>
                </label>
                <label class="block text-sm">
                    <span class="text-sem-fg-muted">{{ $t("updates.rns_seeds") }}</span>
                    <textarea
                        class="mt-1 w-full rounded-lg border border-sem-border bg-sem-surface px-2 py-1.5 text-sm font-mono"
                        rows="2"
                        :value="seedsText"
                        :disabled="busy"
                        :placeholder="$t('updates.rns_seeds_hint')"
                        @change="onSeedsChange"
                    ></textarea>
                </label>
                <div class="text-xs text-sem-fg-muted">{{ $t("updates.mirrors_signers_note") }}</div>
            </div>
        </template>

        <div v-if="checkResult" class="text-sm space-y-2">
            <div v-if="checkResult.error" class="text-sem-danger">{{ checkResult.error }}</div>
            <div v-else-if="checkResult.update" class="space-y-2">
                <span class="font-medium text-sem-success">
                    {{ $t("updates.available", { version: checkResult.update.version }) }}
                </span>
                <div class="text-xs text-sem-fg-muted break-all">{{ checkResult.update.artifact.name }}</div>
                <button
                    type="button"
                    class="px-3 py-1.5 rounded-lg bg-sem-action-success text-sem-action-success-text text-sm font-medium hover:opacity-90 disabled:opacity-50"
                    :disabled="busy || !settings.enabled"
                    @click="download"
                >
                    {{ downloading ? $t("updates.downloading") : $t("updates.download_apply") }}
                </button>
            </div>
            <div v-else class="text-sem-fg-muted">{{ $t("updates.up_to_date") }}</div>
        </div>

        <div v-if="progress && progress.phase && progress.phase !== 'idle'" class="text-xs text-sem-fg-muted">
            {{ progress.phase }}
            <template v-if="progress.size">
                ({{ fmtBytes(progress.downloaded || 0) }} / {{ fmtBytes(progress.size) }})</template
            >
            <template v-if="progress.reused"
                >, {{ $t("updates.bytes_reused", { count: fmtBytes(progress.reused) }) }}</template
            >
        </div>

        <div v-if="pending" class="rounded-xl border border-sem-warning bg-sem-warning/15 p-3 text-sm space-y-2">
            <div class="font-medium">
                {{ $t("updates.pending_ready", { version: pendingVersion }) }}
            </div>
            <div class="text-xs text-sem-fg-muted break-all">
                <div v-for="a in pending.artifacts || []" :key="a.file">{{ a.file }}</div>
            </div>
            <div v-if="pending.apply_policy === 'on_restart'" class="text-xs text-sem-fg-muted">
                {{ $t("updates.pending_on_restart") }}
            </div>
            <div class="flex flex-wrap gap-2">
                <button
                    v-if="canApplyPending"
                    type="button"
                    class="px-3 py-1.5 rounded-lg bg-sem-action-warning text-sem-action-warning-text text-sm font-medium hover:opacity-90 disabled:opacity-50"
                    :disabled="busy"
                    @click="applyPending"
                >
                    {{ $t("updates.restart_to_apply") }}
                </button>
                <button
                    type="button"
                    class="px-3 py-1.5 rounded-lg border border-sem-border text-sm hover:opacity-80 disabled:opacity-50"
                    :disabled="busy"
                    @click="showPendingInFolder"
                >
                    {{ $t("updates.show_file") }}
                </button>
                <button
                    type="button"
                    class="px-3 py-1.5 rounded-lg border border-sem-border text-sm hover:opacity-80 disabled:opacity-50"
                    :disabled="busy"
                    @click="discard"
                >
                    {{ $t("updates.discard") }}
                </button>
            </div>
            <div v-if="pendingManualNote" class="text-xs text-sem-fg-muted">
                {{ pendingManualNote }}
            </div>
        </div>

        <div class="flex flex-wrap gap-2">
            <button
                type="button"
                class="px-3 py-1.5 rounded-lg bg-sem-action-primary text-sem-action-primary-text text-sm font-medium hover:opacity-90 disabled:opacity-50"
                :disabled="busy || !settings.enabled"
                @click="check"
            >
                {{ busyCheck ? $t("updates.checking") : $t("updates.check_now") }}
            </button>
            <label
                class="px-3 py-1.5 rounded-lg border border-sem-border text-sm cursor-pointer hover:opacity-80"
                :class="{ 'opacity-50 pointer-events-none': busy || !settings.enabled }"
            >
                {{ $t("updates.apply_file") }}
                <input type="file" class="hidden" :disabled="busy || !settings.enabled" @change="onFileChosen" />
            </label>
        </div>

        <div v-if="notice" class="text-sm text-sem-fg-muted">{{ notice }}</div>
        <div v-if="errorText" class="text-sm text-sem-danger">{{ errorText }}</div>
    </SettingsSectionBlock>
</template>

<script setup>
import { computed, getCurrentInstance, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import SettingsSectionBlock from "../SettingsSectionBlock.vue";
import {
    applyUpdateFile,
    checkUpdate,
    discardUpdate,
    downloadUpdate,
    getPendingUpdate,
    getUpdateProgress,
    getUpdateStatus,
    updateSettings,
} from "../../../js/api/update.js";
import DesktopUtils from "../../../js/DesktopUtils";
import { confirmInternetAccess, isRemoteInternetUrl } from "../../../js/internetAccessConfirm.js";

defineOptions({ name: "UpdatesSettingsSection" });

defineProps({
    visible: { type: Boolean, default: true },
});

let t;
try {
    ({ t } = useI18n({ useScope: "global" }));
} catch {
    const instance = getCurrentInstance();
    t = (key, params) => {
        const proxyT = instance?.proxy?.$t;
        if (typeof proxyT === "function") {
            return proxyT(key, params);
        }
        return key;
    };
}

const status = ref({});
const settings = ref({});
const disclosure = ref({});
const checkResult = ref(null);
const pending = ref(null);
const progress = ref(null);
const busyCheck = ref(false);
const busyDownload = ref(false);
const busyApply = ref(false);
const busySettings = ref(false);
const notice = ref("");
const errorText = ref("");
const mirrorsText = ref("");
const signersText = ref("");
const seedsText = ref("");
let progressTimer = null;

const busy = computed(() => busyCheck.value || busyDownload.value || busyApply.value || busySettings.value);
const downloading = computed(() => busyDownload.value);
const disclosureMirrors = computed(() => (disclosure.value && disclosure.value.mirrors) || []);

function clearnetUpdateUrls() {
    if ((settings.value.transport || "auto") === "rns") {
        return [];
    }
    const urls = [
        ...disclosureMirrors.value.map((mirror) => mirror && mirror.url),
        ...((settings.value && settings.value.custom_mirrors) || []),
    ].filter(isRemoteInternetUrl);
    return urls.length ? urls : ["https://github.com"];
}

const lastCheckLine = computed(() => {
    const lc = status.value.last_check;
    if (!lc) return "";
    const parts = [t("updates.last_check"), lc.at, lc.result];
    if (lc.version) parts.push(lc.version);
    if (lc.detail) parts.push(lc.detail);
    return parts.filter(Boolean).join(" - ");
});
const pendingVersion = computed(() => {
    const arts = (pending.value && pending.value.artifacts) || [];
    return arts.length ? arts[0].version || "" : "";
});
const canApplyPending = computed(
    () => DesktopUtils.isDesktop() && !!window.desktop && typeof window.desktop.applyUpdate === "function"
);
const pendingManualNote = computed(() => {
    const arts = (pending.value && pending.value.artifacts) || [];
    const a = arts[0];
    if (a && a.apply && a.apply.mode === "manual") {
        return a.apply.instructions || t("updates.manual_install_notice");
    }
    return "";
});

async function refresh() {
    try {
        const [statusRes, pendingRes] = await Promise.all([getUpdateStatus(), getPendingUpdate()]);
        const s = statusRes.data || {};
        status.value = s;
        settings.value = s.settings || {};
        disclosure.value = s.disclosure || {};
        pending.value = (pendingRes.data && pendingRes.data.pending) || null;
        syncTexts();
    } catch {
        status.value = {};
        settings.value = {};
    }
}

function syncTexts() {
    mirrorsText.value = (settings.value.custom_mirrors || []).join("\n");
    signersText.value = (settings.value.signer_hashes || []).join("\n");
    seedsText.value = (settings.value.rns_seeds || []).join("\n");
}

async function savePatch(patch) {
    busySettings.value = true;
    errorText.value = "";
    try {
        const res = await updateSettings(patch);
        const s = (res && res.data) || {};
        status.value = s;
        settings.value = s.settings || {};
        disclosure.value = s.disclosure || {};
        syncTexts();
    } catch (e) {
        errorText.value = errMsg(e) || t("updates.settings_failed");
    } finally {
        busySettings.value = false;
    }
}

async function onEnabledToggle(event) {
    const enabled = !!event.target.checked;
    const urls = clearnetUpdateUrls();
    if (enabled && urls.length) {
        const confirmed = await confirmInternetAccess({
            t,
            action: t("internet_confirm.action_updates_enable"),
            urls,
        });
        if (!confirmed) {
            event.target.checked = false;
            return;
        }
    }
    await savePatch({ enabled });
}

function linesToList(text) {
    return String(text || "")
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
}

async function onMirrorsChange(event) {
    mirrorsText.value = event.target.value;
    await savePatch({ custom_mirrors: linesToList(mirrorsText.value) });
}

async function onSignersChange(event) {
    signersText.value = event.target.value;
    await savePatch({ signer_hashes: linesToList(signersText.value) });
}

async function onSeedsChange(event) {
    seedsText.value = event.target.value;
    await savePatch({ rns_seeds: linesToList(seedsText.value) });
}

async function check() {
    const urls = clearnetUpdateUrls();
    if (urls.length) {
        const confirmed = await confirmInternetAccess({
            t,
            action: t("internet_confirm.action_updates_check"),
            urls,
        });
        if (!confirmed) {
            return;
        }
    }
    busyCheck.value = true;
    errorText.value = "";
    notice.value = "";
    try {
        const res = await checkUpdate({});
        checkResult.value = (res && res.data) || null;
        if (checkResult.value && checkResult.value.status === "update_available") {
            notice.value = "";
        } else if (checkResult.value && checkResult.value.status === "up_to_date") {
            notice.value = t("updates.up_to_date");
        } else if (checkResult.value && checkResult.value.error) {
            errorText.value = checkResult.value.error;
        }
        await refresh();
    } catch (e) {
        errorText.value = errMsg(e) || t("updates.check_failed");
    } finally {
        busyCheck.value = false;
    }
}

async function download() {
    const urls = clearnetUpdateUrls();
    if (urls.length) {
        const confirmed = await confirmInternetAccess({
            t,
            action: t("internet_confirm.action_updates_download"),
            urls,
        });
        if (!confirmed) {
            return;
        }
    }
    busyDownload.value = true;
    errorText.value = "";
    startProgressPolling();
    try {
        const artifact = checkResult.value && checkResult.value.update && checkResult.value.update.artifact;
        const res = await downloadUpdate(artifact ? { artifact } : {});
        const d = (res && res.data) || {};
        if (d.status === "staged") {
            notice.value = t("updates.staged_notice");
            checkResult.value = null;
        } else {
            errorText.value = d.detail || t("updates.download_failed");
        }
        await refresh();
    } catch (e) {
        errorText.value = errMsg(e) || t("updates.download_failed");
    } finally {
        busyDownload.value = false;
        stopProgressPolling();
        await refresh();
    }
}

function startProgressPolling() {
    stopProgressPolling();
    progressTimer = setInterval(async () => {
        try {
            const res = await getUpdateProgress();
            progress.value = (res && res.data) || null;
        } catch {
            /* ignore */
        }
    }, 800);
}

function stopProgressPolling() {
    if (progressTimer) {
        clearInterval(progressTimer);
        progressTimer = null;
    }
}

async function onFileChosen(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    busyApply.value = true;
    errorText.value = "";
    try {
        const res = await applyUpdateFile(file);
        const d = (res && res.data) || {};
        if (d.status === "staged") {
            notice.value = t("updates.staged_notice");
        } else {
            errorText.value = t("updates.file_rejected");
        }
        await refresh();
    } catch (e) {
        errorText.value = errMsg(e) || t("updates.file_rejected");
    } finally {
        busyApply.value = false;
    }
}

async function applyPending() {
    busyApply.value = true;
    try {
        if (window.desktop && typeof window.desktop.applyUpdate === "function") {
            await window.desktop.applyUpdate();
        }
    } catch (e) {
        errorText.value = errMsg(e) || t("updates.apply_failed");
    } finally {
        busyApply.value = false;
    }
}

async function showPendingInFolder() {
    const arts = (pending.value && pending.value.artifacts) || [];
    const a = arts[0];
    if (!a) return;
    const dir = (await DesktopUtils.pendingUpdateDir) ? DesktopUtils.pendingUpdateDir() : null;
    if (dir) {
        DesktopUtils.showPathInFolder(dir);
    } else if (a.file) {
        DesktopUtils.copyTextToClipboard(a.file).catch(() => {});
        notice.value = a.file;
    }
}

async function discard() {
    busyApply.value = true;
    try {
        await discardUpdate();
        pending.value = null;
        checkResult.value = null;
    } catch (e) {
        errorText.value = errMsg(e) || t("updates.apply_failed");
    } finally {
        busyApply.value = false;
        await refresh();
    }
}

function fmtBytes(n) {
    n = Number(n) || 0;
    if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + " MB";
    if (n >= 1024) return (n / 1024).toFixed(1) + " KB";
    return n + " B";
}

function errMsg(e) {
    const d = e && e.response && e.response.data;
    if (d && typeof d === "object" && d.error) return d.error;
    if (d && typeof d === "string") return d;
    return (e && e.message) || "";
}

onMounted(async () => {
    await refresh();
});

onBeforeUnmount(() => {
    stopProgressPolling();
});
</script>
