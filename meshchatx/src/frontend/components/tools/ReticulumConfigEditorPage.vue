<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <ToolsPageHeader
            icon="file-cog"
            :title="$t('tools.reticulum_config_editor.title')"
            :description="$t('tools.reticulum_config_editor.description')"
            accent="blue"
        >
            <template #actions>
                <button type="button" class="secondary-chip py-1! px-3!" :disabled="loading" @click="loadConfig">
                    <MaterialDesignIcon icon-name="refresh" class="w-3.5 h-3.5" />
                    <span class="hidden sm:inline">{{ $t("tools.reticulum_config_editor.reload") }}</span>
                </button>
                <button
                    type="button"
                    class="secondary-chip py-1! px-3!"
                    :class="{ 'ring-1 ring-sem-accent/40': showVersions }"
                    :disabled="loading"
                    @click="toggleVersions"
                >
                    <MaterialDesignIcon icon-name="history" class="w-3.5 h-3.5" />
                    <span class="hidden sm:inline">{{ $t("tools.reticulum_config_editor.versions") }}</span>
                </button>
                <button
                    type="button"
                    class="secondary-chip py-1! px-3! text-sem-danger! hover:bg-sem-danger/10!"
                    :disabled="loading || resetting"
                    @click="restoreDefaults"
                >
                    <MaterialDesignIcon icon-name="restore" class="w-3.5 h-3.5" />
                    <span class="hidden sm:inline">{{ $t("tools.reticulum_config_editor.restore_defaults") }}</span>
                </button>
                <button
                    type="button"
                    class="secondary-chip py-1! px-3!"
                    :disabled="!isDirty || saving"
                    @click="discardChanges"
                >
                    <MaterialDesignIcon icon-name="undo" class="w-3.5 h-3.5" />
                    <span class="hidden sm:inline">{{ $t("tools.reticulum_config_editor.discard") }}</span>
                </button>
                <button
                    type="button"
                    class="primary-chip py-1! px-3!"
                    :disabled="!isDirty || saving"
                    @click="saveConfig"
                >
                    <MaterialDesignIcon icon-name="content-save" class="w-3.5 h-3.5" />
                    <span class="hidden sm:inline">{{
                        saving ? $t("tools.reticulum_config_editor.saving") : $t("tools.reticulum_config_editor.save")
                    }}</span>
                </button>
            </template>
        </ToolsPageHeader>

        <div
            class="flex-1 min-h-0 overflow-hidden w-full px-3 sm:px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col"
        >
            <div class="space-y-4 w-full min-w-0 max-w-6xl mx-auto flex-1 min-h-0 flex flex-col">
                <p v-if="configPath" class="text-xs text-sem-fg-muted font-mono truncate shrink-0" :title="configPath">
                    {{ configPath }}
                </p>
                <div
                    v-if="showRestartReminder"
                    class="bg-sem-warning/15 text-sem-fg border border-sem-warning/40 p-4 sm:rounded-xl flex flex-wrap gap-3 items-center shrink-0"
                >
                    <div class="flex items-center gap-3">
                        <MaterialDesignIcon icon-name="alert" class="w-6 h-6 text-sem-warning" />
                        <div>
                            <div class="text-lg font-semibold">
                                {{ $t("tools.reticulum_config_editor.restart_required") }}
                            </div>
                            <div class="text-sm text-sem-fg-secondary">
                                {{ $t("tools.reticulum_config_editor.restart_description") }}
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        class="ml-auto inline-flex items-center gap-2 rounded-full bg-sem-action-warning px-4 py-1.5 text-sm font-bold text-sem-action-warning-text hover:bg-sem-action-warning-hover transition shadow-xs disabled:opacity-50"
                        :disabled="reloadingRns"
                        :class="reloadingRns ? '' : 'animate-pulse motion-reduce:animate-none'"
                        @click="reloadRns"
                    >
                        <MaterialDesignIcon icon-name="restart" class="w-4 h-4" />
                        {{ reloadingRns ? $t("app.reloading_rns") : $t("tools.reticulum_config_editor.restart_now") }}
                    </button>
                </div>

                <div
                    v-if="showVersions"
                    class="rounded-xl border border-sem-border bg-sem-surface shrink-0 max-h-56 overflow-y-auto"
                >
                    <div
                        class="flex items-center gap-1.5 px-3 py-2 border-b border-sem-border bg-sem-surface-muted/60 text-xs font-semibold text-sem-fg-secondary"
                    >
                        <MaterialDesignIcon icon-name="history" class="w-3.5 h-3.5" />
                        {{ $t("tools.reticulum_config_editor.versions") }}
                    </div>
                    <div v-if="versionsLoading" class="px-3 py-3 text-xs text-sem-fg-muted">
                        {{ $t("tools.reticulum_config_editor.loading") }}
                    </div>
                    <div v-else-if="!versions.length" class="px-3 py-3 text-xs text-sem-fg-muted">
                        {{ $t("tools.reticulum_config_editor.versions_empty") }}
                    </div>
                    <ul v-else class="divide-y divide-sem-border">
                        <li
                            v-for="version in versions"
                            :key="version.id"
                            class="flex items-center gap-2 px-3 py-2 text-xs"
                        >
                            <div class="flex-1 min-w-0">
                                <div class="font-semibold text-sem-fg truncate">
                                    {{ formatVersionTime(version.created_at) }}
                                </div>
                                <div class="text-sem-fg-muted truncate">
                                    {{ version.label || version.id }}
                                </div>
                            </div>
                            <button
                                type="button"
                                class="secondary-chip py-1! px-2!"
                                :disabled="restoringVersionId != null"
                                @click="previewVersion(version)"
                            >
                                {{ $t("tools.reticulum_config_editor.preview") }}
                            </button>
                            <button
                                type="button"
                                class="secondary-chip py-1! px-2!"
                                :disabled="restoringVersionId != null"
                                @click="restoreVersion(version)"
                            >
                                <MaterialDesignIcon
                                    v-if="restoringVersionId === version.id"
                                    icon-name="loading"
                                    class="w-3.5 h-3.5 animate-spin"
                                />
                                {{ $t("tools.reticulum_config_editor.restore_version") }}
                            </button>
                        </li>
                    </ul>
                </div>

                <div
                    class="rounded-xl border border-sem-border bg-sem-surface overflow-hidden flex-1 min-h-0 flex flex-col"
                >
                    <div
                        class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-sem-border bg-sem-surface-muted/60 text-xs text-sem-fg-muted shrink-0"
                    >
                        <span class="flex items-center gap-1.5">
                            <MaterialDesignIcon icon-name="information-outline" class="w-3.5 h-3.5" />
                            {{ $t("tools.reticulum_config_editor.info") }}
                        </span>
                        <span v-if="isDirty" class="text-sem-warning font-semibold">
                            {{ $t("tools.reticulum_config_editor.unsaved") }}
                        </span>
                    </div>
                    <div class="relative flex-1 min-h-[12rem]">
                        <textarea
                            ref="editorRef"
                            v-model="content"
                            spellcheck="false"
                            autocapitalize="off"
                            autocomplete="off"
                            autocorrect="off"
                            :placeholder="loading ? $t('tools.reticulum_config_editor.loading') : ''"
                            class="absolute inset-0 w-full h-full bg-sem-surface text-sem-fg p-4 font-mono text-xs sm:text-sm resize-none focus:outline-hidden"
                            @keydown.tab.prevent="insertTab"
                        ></textarea>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { ref, computed, nextTick, onBeforeUnmount, onMounted } from "vue";
import { useInterfaceChangesStore } from "../../js/stores/interfaceChangesStore.js";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ToastUtils from "../../js/ToastUtils";
import DialogUtils from "../../js/DialogUtils";
import ToolsPageHeader from "./ToolsPageHeader.vue";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import { useTranslateUi } from "../../js/localeLoader.js";

const t = useTranslateUi();

const content = ref("");
const originalContent = ref("");
const configPath = ref("");
const loading = ref(false);
const saving = ref(false);
const resetting = ref(false);
const reloadingRns = ref(false);
const hasSavedChanges = ref(false);
const showVersions = ref(false);
const versions = ref([]);
const versionsLoading = ref(false);
const restoringVersionId = ref(null);

const isDirty = computed(() => {
    return content.value !== originalContent.value;
});
const showRestartReminder = computed(() => {
    return hasSavedChanges.value || useInterfaceChangesStore().hasPendingInterfaceChanges;
});

onMounted(async () => {
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    await loadConfig();
});

onBeforeUnmount(() => {
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
});

function onIdentitySwitched() {
    content.value = "";
    originalContent.value = "";
    configPath.value = "";
    versions.value = [];
    showVersions.value = false;
    loading.value = false;
    void loadConfig();
}

async function loadConfig() {
    if (loading.value) return;
    try {
        loading.value = true;
        const response = await window.api.get(apiPath("/reticulum/config/raw"));
        content.value = response.data.content || "";
        originalContent.value = content.value;
        configPath.value = response.data.path || "";
    } catch (e) {
        ToastUtils.error(e.response?.data?.error || t("tools.reticulum_config_editor.failed_load"));
    } finally {
        loading.value = false;
    }
}

async function saveConfig() {
    if (saving.value || !isDirty.value) return;
    try {
        saving.value = true;
        ToastUtils.loading(t("tools.reticulum_config_editor.saving"), 0, "rns-config-save");
        const response = await window.api.put(apiPath("/reticulum/config/raw"), {
            content: content.value,
        });
        originalContent.value = content.value;
        configPath.value = response.data.path || configPath.value;
        hasSavedChanges.value = true;
        useInterfaceChangesStore().hasPendingInterfaceChanges = true;
        ToastUtils.success(response.data.message || t("tools.reticulum_config_editor.saved"));
    } catch (e) {
        ToastUtils.error(e.response?.data?.error || t("tools.reticulum_config_editor.failed_save"));
    } finally {
        ToastUtils.dismiss("rns-config-save");
        saving.value = false;
    }
}

async function restoreDefaults() {
    if (resetting.value) return;
    const confirmed = await DialogUtils.confirm(t("tools.reticulum_config_editor.confirm_restore"));
    if (!confirmed) return;
    try {
        resetting.value = true;
        ToastUtils.loading(t("tools.reticulum_config_editor.restoring"), 0, "rns-config-restore");
        const response = await window.api.post(apiPath("/reticulum/config/reset"));
        content.value = response.data.content || "";
        originalContent.value = content.value;
        configPath.value = response.data.path || configPath.value;
        hasSavedChanges.value = true;
        useInterfaceChangesStore().hasPendingInterfaceChanges = true;
        ToastUtils.success(response.data.message || t("tools.reticulum_config_editor.restored"));
    } catch (e) {
        ToastUtils.error(e.response?.data?.error || t("tools.reticulum_config_editor.failed_restore"));
    } finally {
        ToastUtils.dismiss("rns-config-restore");
        resetting.value = false;
    }
}

function discardChanges() {
    if (!isDirty.value) return;
    content.value = originalContent.value;
}

async function reloadRns() {
    if (reloadingRns.value) return;
    try {
        reloadingRns.value = true;
        ToastUtils.loading(t("app.reloading_rns"), 0, "rns-config-reload");
        const response = await window.api.post(apiPath("/reticulum/reload"));
        ToastUtils.success(response.data.message || t("tools.reticulum_config_editor.restart_done"));
        hasSavedChanges.value = false;
        useInterfaceChangesStore().hasPendingInterfaceChanges = false;
        if (useInterfaceChangesStore().modifiedInterfaceNames?.clear) {
            useInterfaceChangesStore().modifiedInterfaceNames.clear();
        }
        await loadConfig();
    } catch (e) {
        ToastUtils.error(e.response?.data?.error || t("tools.reticulum_config_editor.failed_restart"));
    } finally {
        ToastUtils.dismiss("rns-config-reload");
        reloadingRns.value = false;
    }
}

async function toggleVersions() {
    showVersions.value = !showVersions.value;
    if (showVersions.value) {
        await loadVersions();
    }
}

async function loadVersions() {
    if (versionsLoading.value) return;
    try {
        versionsLoading.value = true;
        const response = await window.api.get(apiPath("/reticulum/config/versions"));
        versions.value = Array.isArray(response.data?.versions) ? response.data.versions : [];
    } catch (e) {
        versions.value = [];
        ToastUtils.error(e.response?.data?.error || t("tools.reticulum_config_editor.failed_versions"));
    } finally {
        versionsLoading.value = false;
    }
}

function formatVersionTime(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
        return iso || "";
    }
    return date.toLocaleString();
}

async function previewVersion(version) {
    try {
        const response = await window.api.get(apiPath(`/reticulum/config/versions/${encodeURIComponent(version.id)}`));
        const nextContent = response.data?.version?.content;
        if (typeof nextContent === "string") {
            content.value = nextContent;
        }
    } catch (e) {
        ToastUtils.error(e.response?.data?.error || t("tools.reticulum_config_editor.failed_versions"));
    }
}

async function restoreVersion(version) {
    if (restoringVersionId.value != null) return;
    const confirmed = await DialogUtils.confirm(t("tools.reticulum_config_editor.confirm_restore_version"));
    if (!confirmed) return;
    try {
        restoringVersionId.value = version.id;
        const response = await window.api.post(
            apiPath(`/reticulum/config/versions/${encodeURIComponent(version.id)}/restore`)
        );
        content.value = response.data.content || "";
        originalContent.value = content.value;
        configPath.value = response.data.path || configPath.value;
        hasSavedChanges.value = true;
        useInterfaceChangesStore().hasPendingInterfaceChanges = true;
        ToastUtils.success(response.data.message || t("tools.reticulum_config_editor.restored"));
        await loadVersions();
    } catch (e) {
        ToastUtils.error(e.response?.data?.error || t("tools.reticulum_config_editor.failed_restore"));
    } finally {
        restoringVersionId.value = null;
    }
}

function insertTab(event) {
    const target = event.target;
    const start = target.selectionStart;
    const end = target.selectionEnd;
    const before = content.value.substring(0, start);
    const after = content.value.substring(end);
    content.value = `${before}  ${after}`;
    nextTick(() => {
        target.selectionStart = target.selectionEnd = start + 2;
    });
}
</script>
