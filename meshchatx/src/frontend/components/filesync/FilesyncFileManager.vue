<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="space-y-4">
        <p class="text-sm text-sem-fg-muted">{{ $t("rns_filesync.manager_help") }}</p>

        <div class="flex flex-wrap items-center gap-2">
            <button
                type="button"
                class="secondary-chip px-3 py-1.5 text-sm"
                :disabled="busy || currentPath === ''"
                :title="$t('rns_filesync.browser_up')"
                @click="goUp"
            >
                <MaterialDesignIcon icon-name="arrow-up" class="w-4 h-4" />
                {{ $t("rns_filesync.browser_up") }}
            </button>
            <button type="button" class="secondary-chip px-3 py-1.5 text-sm" :disabled="busy" @click="refresh">
                {{ $t("rns_filesync.refresh") }}
            </button>
            <button type="button" class="secondary-chip px-3 py-1.5 text-sm" :disabled="busy" @click="triggerUpload">
                <MaterialDesignIcon icon-name="upload" class="w-4 h-4" />
                {{ $t("rns_filesync.upload") }}
            </button>
            <button
                type="button"
                class="secondary-chip px-3 py-1.5 text-sm"
                :disabled="busy || !syncDirectory"
                @click="$emit('open-folder')"
            >
                <MaterialDesignIcon icon-name="folder-open-outline" class="w-4 h-4" />
                {{ $t("rns_filesync.open_folder") }}
            </button>
            <input ref="fileInput" type="file" class="hidden" @change="onUploadSelected" />
        </div>

        <div class="input-field py-2! font-mono text-xs truncate" :title="breadcrumbLabel">
            {{ breadcrumbLabel }}
        </div>

        <div class="flex flex-col sm:flex-row gap-2">
            <input
                v-model="newFolderName"
                type="text"
                class="input-field flex-1 min-w-0 text-sm"
                :placeholder="$t('rns_filesync.browser_new_placeholder')"
                :disabled="busy"
                @keydown.enter.prevent="createFolder"
            />
            <button
                type="button"
                class="secondary-chip px-3 py-2 text-sm shrink-0"
                :disabled="busy || !newFolderName.trim()"
                @click="createFolder"
            >
                <MaterialDesignIcon icon-name="folder-plus-outline" class="w-4 h-4" />
                {{ $t("rns_filesync.browser_new") }}
            </button>
        </div>

        <div v-if="busy && entries.length === 0" class="text-sm text-sem-fg-muted">
            {{ $t("rns_filesync.manager_loading") }}
        </div>
        <div v-else-if="entries.length === 0" class="text-sm text-sem-fg-muted">
            {{ $t("rns_filesync.manager_empty") }}
        </div>
        <ul v-else class="space-y-2">
            <li
                v-for="entry in entries"
                :key="entry.path"
                class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg border border-sem-border"
            >
                <button
                    v-if="entry.type === 'dir'"
                    type="button"
                    class="min-w-0 flex items-center gap-2 text-left text-sm text-sem-fg hover:text-sem-success dark:hover:text-sem-success"
                    @click="enterDir(entry.path)"
                >
                    <MaterialDesignIcon icon-name="folder" class="w-5 h-5 shrink-0 text-sem-success" />
                    <span class="break-all">{{ entry.name }}</span>
                </button>
                <div v-else class="min-w-0 flex items-center gap-2 text-sm text-sem-fg">
                    <MaterialDesignIcon icon-name="file-outline" class="w-5 h-5 shrink-0 text-sem-fg-muted" />
                    <div class="min-w-0">
                        <div class="break-all">{{ entry.name }}</div>
                        <div class="text-xs text-sem-fg-muted mt-0.5">
                            {{ formatFileSize(entry.size) }}
                        </div>
                    </div>
                </div>
                <div class="flex flex-wrap gap-2 shrink-0">
                    <button
                        v-if="entry.type === 'file'"
                        type="button"
                        class="secondary-chip px-3 py-1.5 text-sm"
                        :disabled="busy"
                        @click="downloadEntry(entry)"
                    >
                        {{ $t("rns_filesync.download_local") }}
                    </button>
                    <button
                        type="button"
                        class="secondary-chip px-3 py-1.5 text-sm text-sem-danger"
                        :disabled="busy"
                        @click="deleteEntry(entry)"
                    >
                        {{ $t("rns_filesync.delete") }}
                    </button>
                </div>
            </li>
        </ul>
    </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ToastUtils from "../../js/ToastUtils";
import { apiPath } from "../../js/constants";
import * as filesyncApi from "../../js/api/filesync.js";
import DownloadUtils from "../../js/DownloadUtils";
import DialogUtils from "../../js/DialogUtils";
import Utils from "../../js/Utils";
import { useTranslateUi } from "../../js/localeLoader.js";

defineOptions({ name: "FilesyncFileManager" });

const props = withDefaults(
    defineProps<{
        syncDirectory?: string;
    }>(),
    {
        syncDirectory: "",
    }
);

defineEmits(["open-folder"]);

const t = useTranslateUi();
const busy = ref(false);
const currentPath = ref("");
const parentPath = ref<string | null>(null);
const entries = ref<any[]>([]);
const newFolderName = ref("");
const fileInput = ref<HTMLInputElement | null>(null);
let refreshSeq = 0;
let isUnmounted = false;

const breadcrumbLabel = computed(() => {
    if (!currentPath.value) {
        return t("rns_filesync.manager_root");
    }
    return currentPath.value;
});

watch(
    () => props.syncDirectory,
    () => {
        currentPath.value = "";
        refresh();
    }
);

onMounted(() => {
    isUnmounted = false;
    refresh();
});

onBeforeUnmount(() => {
    isUnmounted = true;
    refreshSeq += 1;
});

function formatFileSize(bytes) {
    return Utils.formatBytes(bytes || 0);
}

function joinPath(base, name) {
    const left = String(base || "").replace(/\/+$/, "");
    const right = String(name || "").replace(/^\/+/, "");
    if (!left) {
        return right;
    }
    if (!right) {
        return left;
    }
    return `${left}/${right}`;
}

async function refresh() {
    const requestId = (refreshSeq += 1);
    busy.value = true;
    try {
        const params: Record<string, string> = {};
        if (currentPath.value) {
            params.path = currentPath.value;
        }
        const response = await filesyncApi.getTree({ params });
        if (isUnmounted || requestId !== refreshSeq) {
            return;
        }
        const data = response?.data || {};
        entries.value = Array.isArray(data.entries) ? data.entries : [];
        currentPath.value = data.current != null ? String(data.current) : "";
        parentPath.value = data.parent === undefined ? null : data.parent;
    } catch (err: any) {
        if (isUnmounted || requestId !== refreshSeq) {
            return;
        }
        entries.value = [];
        ToastUtils.error(err?.response?.data?.message || err?.message || t("rns_filesync.error"));
    } finally {
        if (!isUnmounted && requestId === refreshSeq) {
            busy.value = false;
        }
    }
}

function enterDir(path) {
    currentPath.value = String(path || "");
    refresh();
}

function goUp() {
    if (parentPath.value === null || parentPath.value === undefined) {
        return;
    }
    currentPath.value = parentPath.value === "" ? "" : String(parentPath.value);
    refresh();
}

function triggerUpload() {
    fileInput.value?.click();
}

async function onUploadSelected(event) {
    const file = event?.target?.files?.[0];
    if (!file) {
        return;
    }
    busy.value = true;
    try {
        const formData = new FormData();
        formData.append("file", file);
        if (currentPath.value) {
            formData.append("path", currentPath.value);
        }
        await window.api.post(apiPath("/filesync/upload"), formData);
        ToastUtils.success(t("rns_filesync.upload_done"));
        await refresh();
    } catch (err: any) {
        ToastUtils.error(err?.response?.data?.message || err?.message || t("rns_filesync.error"));
    } finally {
        busy.value = false;
        if (event?.target) {
            event.target.value = "";
        }
    }
}

async function createFolder() {
    const name = String(newFolderName.value || "").trim();
    if (!name) {
        return;
    }
    busy.value = true;
    try {
        const path = joinPath(currentPath.value, name);
        await window.api.post(apiPath("/filesync/mkdir"), { path });
        ToastUtils.success(t("rns_filesync.browser_created"));
        newFolderName.value = "";
        await refresh();
    } catch (err: any) {
        ToastUtils.error(err?.response?.data?.message || err?.message || t("rns_filesync.error"));
    } finally {
        busy.value = false;
    }
}

async function downloadEntry(entry) {
    const path = entry?.path;
    if (!path) {
        return;
    }
    busy.value = true;
    try {
        const response = await filesyncApi.getContent({
            params: { path },
            responseType: "blob",
        });
        await DownloadUtils.downloadFromApiResponse(response, entry.name || "download");
        ToastUtils.success(t("rns_filesync.download_local_done"));
    } catch (err: any) {
        ToastUtils.error(err?.response?.data?.message || err?.message || t("rns_filesync.error"));
    } finally {
        busy.value = false;
    }
}

async function deleteEntry(entry) {
    const path = entry?.path;
    if (!path) {
        return;
    }
    const label = entry.name || path;
    if (!(await DialogUtils.confirm(t("rns_filesync.delete_confirm", { name: label })))) {
        return;
    }
    busy.value = true;
    try {
        await filesyncApi.deleteEntry({ data: { path } });
        ToastUtils.success(t("rns_filesync.delete_done"));
        await refresh();
    } catch (err: any) {
        ToastUtils.error(err?.response?.data?.message || err?.message || t("rns_filesync.error"));
    } finally {
        busy.value = false;
    }
}

defineExpose({
    busy,
    currentPath,
    parentPath,
    entries,
    newFolderName,
    refresh,
    enterDir,
    goUp,
    triggerUpload,
    onUploadSelected,
    createFolder,
    downloadEntry,
    deleteEntry,
});
</script>
