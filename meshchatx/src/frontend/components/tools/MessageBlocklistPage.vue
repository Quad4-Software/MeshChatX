<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <ToolsPageHeader
            icon="shield-alert"
            :title="$t('tools.message_blocklist.title')"
            :description="$t('tools.message_blocklist.description')"
            accent="rose"
        />
        <div class="flex-1 overflow-y-auto w-full pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div class="p-3 sm:p-4 md:p-6 max-w-4xl mx-auto w-full space-y-4 min-w-0">
                <div class="rounded-xl border border-sem-border bg-sem-surface p-4 space-y-4">
                    <label class="inline-flex items-center gap-3 cursor-pointer">
                        <input
                            v-model="enabled"
                            type="checkbox"
                            class="rounded-sm border-sem-border size-4"
                            @change="onEnabledChange"
                        />
                        <span class="text-sm font-medium text-sem-fg">
                            {{ $t("tools.message_blocklist.enable_label") }}
                        </span>
                    </label>
                    <p class="text-xs text-sem-fg-muted">
                        {{ $t("tools.message_blocklist.enable_hint") }}
                    </p>
                </div>

                <div
                    class="rounded-xl border border-sem-border bg-sem-surface p-4 space-y-4"
                    :class="enabled ? '' : 'opacity-60'"
                >
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <h2 class="text-base font-semibold text-sem-fg">
                            {{ $t("tools.message_blocklist.entries_heading") }}
                        </h2>
                        <div class="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border border-sem-border text-sem-fg hover:bg-gray-50 dark:hover:bg-sem-surface transition-colors"
                                @click="exportList"
                            >
                                <MaterialDesignIcon icon-name="export" class="size-4" />
                                {{ $t("tools.message_blocklist.export") }}
                            </button>
                            <button
                                type="button"
                                class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border border-sem-border text-sem-fg hover:bg-gray-50 dark:hover:bg-sem-surface transition-colors"
                                @click="triggerImport"
                            >
                                <MaterialDesignIcon icon-name="import" class="size-4" />
                                {{ $t("tools.message_blocklist.import") }}
                            </button>
                            <input
                                ref="importFileInput"
                                type="file"
                                accept=".json,application/json"
                                class="hidden"
                                @change="onImportFile"
                            />
                            <button
                                type="button"
                                class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-rose-600 text-white hover:bg-rose-700 transition-colors"
                                @click="addEntry"
                            >
                                <MaterialDesignIcon icon-name="plus" class="size-4" />
                                {{ $t("tools.message_blocklist.add_entry") }}
                            </button>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label
                                class="block text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest mb-1"
                                >{{ $t("tools.message_blocklist.scope_label") }}</label
                            >
                            <select
                                v-model="blocklist.scope"
                                class="w-full px-3 py-2 rounded-lg border border-sem-border bg-sem-surface text-sm text-sem-fg"
                            >
                                <option value="everyone">
                                    {{ $t("tools.message_blocklist.scope_everyone") }}
                                </option>
                                <option value="contacts">
                                    {{ $t("tools.message_blocklist.scope_contacts") }}
                                </option>
                                <option value="non_contacts">
                                    {{ $t("tools.message_blocklist.scope_non_contacts") }}
                                </option>
                            </select>
                        </div>
                        <div class="space-y-2">
                            <div class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest">
                                {{ $t("tools.message_blocklist.match_in_label") }}
                            </div>
                            <label class="inline-flex items-center gap-2 text-sm text-sem-fg">
                                <input
                                    v-model="blocklist.match_message"
                                    type="checkbox"
                                    class="rounded-sm border-sem-border"
                                />
                                {{ $t("tools.message_blocklist.match_message") }}
                            </label>
                            <label class="inline-flex items-center gap-2 text-sm text-sem-fg">
                                <input
                                    v-model="blocklist.match_peer_fields"
                                    type="checkbox"
                                    class="rounded-sm border-sem-border"
                                />
                                {{ $t("tools.message_blocklist.match_peer_fields") }}
                            </label>
                        </div>
                    </div>

                    <div v-if="blocklist.entries.length === 0" class="text-sm text-sem-fg-muted py-6 text-center">
                        {{ $t("tools.message_blocklist.empty_entries") }}
                    </div>

                    <div v-else class="space-y-3">
                        <div
                            v-for="(entry, index) in blocklist.entries"
                            :key="entry.id"
                            class="rounded-lg border border-sem-border p-3 space-y-3 bg-sem-surface-muted/80 dark:bg-sem-surface"
                        >
                            <div class="flex flex-wrap items-center justify-between gap-2">
                                <label class="inline-flex items-center gap-2 text-sm text-sem-fg">
                                    <input
                                        v-model="entry.enabled"
                                        type="checkbox"
                                        class="rounded-sm border-sem-border"
                                    />
                                    {{ $t("tools.message_blocklist.entry_enabled") }}
                                </label>
                                <div class="flex items-center gap-1">
                                    <button
                                        type="button"
                                        class="p-1.5 rounded-lg text-sem-danger hover:bg-sem-danger/15 dark:hover:bg-red-950/40"
                                        :title="$t('tools.message_blocklist.remove_entry')"
                                        @click="removeEntry(index)"
                                    >
                                        <MaterialDesignIcon icon-name="delete-outline" class="size-5" />
                                    </button>
                                </div>
                            </div>
                            <div class="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
                                <input
                                    v-model="entry.text"
                                    type="text"
                                    class="w-full px-3 py-2 rounded-lg border border-sem-border bg-sem-surface text-sm text-sem-fg font-mono"
                                    :placeholder="$t('tools.message_blocklist.entry_placeholder')"
                                />
                                <select
                                    v-model="entry.match_mode"
                                    class="px-3 py-2 rounded-lg border border-sem-border bg-sem-surface text-sm text-sem-fg"
                                >
                                    <option value="substring">
                                        {{ $t("tools.message_blocklist.match_mode_substring") }}
                                    </option>
                                    <option value="regex">
                                        {{ $t("tools.message_blocklist.match_mode_regex") }}
                                    </option>
                                </select>
                            </div>
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-2 pt-2">
                        <button
                            type="button"
                            class="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50 transition-colors"
                            :disabled="isSaving"
                            @click="save"
                        >
                            <MaterialDesignIcon icon-name="content-save-outline" class="size-4" />
                            <span v-if="isSaving">{{ $t("tools.message_blocklist.saving") }}</span>
                            <span v-else>{{ $t("tools.message_blocklist.save") }}</span>
                        </button>
                        <button
                            type="button"
                            class="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-sem-border text-sem-fg hover:bg-gray-50 dark:hover:bg-sem-surface transition-colors"
                            @click="reload"
                        >
                            <MaterialDesignIcon icon-name="refresh" class="size-4" />
                            {{ $t("tools.message_blocklist.revert") }}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { ref, onBeforeUnmount, onMounted } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ToolsPageHeader from "./ToolsPageHeader.vue";
import ToastUtils from "../../js/ToastUtils";
import DownloadUtils from "../../js/DownloadUtils";
import DialogUtils from "../../js/DialogUtils";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import { useTranslateUi } from "../../js/localeLoader.js";

function newEntryId() {
    return Math.random().toString(16).slice(2, 18);
}

const t = useTranslateUi();

const importFileInput = ref(null);

const enabled = ref(false);
const blocklist = ref({
    scope: "non_contacts",
    match_peer_fields: false,
    match_message: true,
    entries: [],
});
const isSaving = ref(false);
let isUnmounted = false;
let loadSeq = 0;

onMounted(async () => {
    isUnmounted = false;
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    await reload();
});

onBeforeUnmount(() => {
    isUnmounted = true;
    loadSeq += 1;
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
});

function onIdentitySwitched() {
    enabled.value = false;
    blocklist.value = {
        scope: "non_contacts",
        match_peer_fields: false,
        match_message: true,
        entries: [],
    };
    void reload();
}

function mapFromApi(raw) {
    const scope = raw.scope === "contacts" || raw.scope === "non_contacts" ? raw.scope : "everyone";
    const match_peer_fields = !!raw.match_peer_fields;
    const match_message = raw.match_message !== false;
    const entries = Array.isArray(raw.entries)
        ? raw.entries.map((e) => ({
              id: e.id || newEntryId(),
              enabled: e.enabled !== false,
              text: e.text || "",
              match_mode: e.match_mode === "regex" ? "regex" : "substring",
          }))
        : [];
    return {
        scope,
        match_peer_fields,
        match_message: match_peer_fields || match_message ? match_message : true,
        entries,
    };
}

function normalizeForSave() {
    const match_peer_fields = !!blocklist.value.match_peer_fields;
    const match_message = !!blocklist.value.match_message;
    const targets_ok = match_peer_fields || match_message;
    return {
        scope:
            blocklist.value.scope === "contacts" || blocklist.value.scope === "non_contacts"
                ? blocklist.value.scope
                : "everyone",
        match_peer_fields: targets_ok ? match_peer_fields : false,
        match_message: targets_ok ? match_message : true,
        entries: (blocklist.value.entries || []).map((e) => ({
            id: e.id,
            enabled: !!e.enabled,
            text: String(e.text || "").trim(),
            match_mode: e.match_mode === "regex" ? "regex" : "substring",
        })),
    };
}

function addEntry() {
    blocklist.value.entries.push({
        id: newEntryId(),
        enabled: true,
        text: "",
        match_mode: "substring",
    });
}

function removeEntry(index) {
    blocklist.value.entries.splice(index, 1);
}

async function reload() {
    const seq = ++loadSeq;
    try {
        const res = await window.api.get(apiPath("/lxmf/message-blocklist"));
        if (isUnmounted || seq !== loadSeq) {
            return;
        }
        enabled.value = !!res.data.enabled;
        blocklist.value = mapFromApi(res.data.blocklist || {});
    } catch (e) {
        if (isUnmounted || seq !== loadSeq) {
            return;
        }
        console.error(e);
        ToastUtils.error(t("tools.message_blocklist.load_failed"));
    }
}

async function save() {
    const seq = loadSeq;
    isSaving.value = true;
    try {
        const payload = {
            enabled: enabled.value,
            blocklist: normalizeForSave(),
        };
        const res = await window.api.put(apiPath("/lxmf/message-blocklist"), payload);
        if (isUnmounted || seq !== loadSeq) {
            return;
        }
        enabled.value = !!res.data.enabled;
        blocklist.value = mapFromApi(res.data.blocklist || {});
        ToastUtils.success(t("tools.message_blocklist.saved"));
    } catch (e) {
        if (isUnmounted || seq !== loadSeq) {
            return;
        }
        const msg =
            (e.response && e.response.data && e.response.data.message) ||
            e.message ||
            t("tools.message_blocklist.save_failed");
        ToastUtils.error(msg);
    } finally {
        if (!isUnmounted) {
            isSaving.value = false;
        }
    }
}

async function onEnabledChange() {
    const seq = loadSeq;
    try {
        await window.api.put(apiPath("/lxmf/message-blocklist"), {
            enabled: enabled.value,
            blocklist: normalizeForSave(),
        });
        if (isUnmounted || seq !== loadSeq) {
            return;
        }
        ToastUtils.success(
            enabled.value ? t("tools.message_blocklist.enabled_toast") : t("tools.message_blocklist.disabled_toast")
        );
    } catch {
        if (isUnmounted || seq !== loadSeq) {
            return;
        }
        enabled.value = !enabled.value;
        ToastUtils.error(t("tools.message_blocklist.save_failed"));
    }
}

async function exportList() {
    try {
        const res = await window.api.get(apiPath("/lxmf/message-blocklist/export"));
        const blob = new Blob([JSON.stringify(res.data, null, 2)], {
            type: "application/json",
        });
        await DownloadUtils.downloadFile("meshchatx_message_blocklist.json", blob);
        ToastUtils.success(t("tools.message_blocklist.exported"));
    } catch (e) {
        console.error(e);
        ToastUtils.error(t("tools.message_blocklist.export_failed"));
    }
}

function triggerImport() {
    importFileInput.value?.click();
}

async function onImportFile(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) {
        return;
    }
    const merge = await DialogUtils.confirm(t("tools.message_blocklist.import_merge_confirm"));
    try {
        const text = await file.text();
        const document = JSON.parse(text);
        const res = await window.api.post(apiPath("/lxmf/message-blocklist/import"), {
            document,
            merge,
        });
        blocklist.value = mapFromApi(res.data.blocklist || {});
        ToastUtils.success(
            merge ? t("tools.message_blocklist.imported_merge") : t("tools.message_blocklist.imported_replace")
        );
    } catch (e) {
        const msg =
            (e.response && e.response.data && e.response.data.message) ||
            e.message ||
            t("tools.message_blocklist.import_failed");
        ToastUtils.error(msg);
    }
}
</script>
