<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <ToolsPageHeader
            icon="code-tags"
            :title="$t('tools.micron_editor.title')"
            :description="$t('tools.micron_editor.description')"
            accent="teal"
        >
            <template #actions>
                <button
                    type="button"
                    class="secondary-chip py-1! px-3!"
                    :title="$t('tools.micron_editor.insert_image')"
                    @click="onInsertImageClick"
                >
                    <MaterialDesignIcon icon-name="image-plus" class="w-3.5 h-3.5" />
                    <span class="hidden sm:inline">{{ $t("tools.micron_editor.insert_image") }}</span>
                </button>
                <input
                    ref="imageInputRef"
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/tiff"
                    multiple
                    class="hidden"
                    @change="onImageFilePicked"
                />
                <button
                    type="button"
                    class="secondary-chip py-1! px-3! text-sem-danger! hover:bg-sem-danger/10! dark:hover:bg-sem-danger/20!"
                    @click="resetAll"
                >
                    <MaterialDesignIcon icon-name="refresh" class="w-3.5 h-3.5" />
                    <span class="hidden sm:inline">{{ $t("tools.micron_editor.reset") }}</span>
                </button>
                <button type="button" class="secondary-chip py-1! px-3!" @click="downloadFile">
                    <MaterialDesignIcon icon-name="download" class="w-3.5 h-3.5" />
                    <span class="hidden sm:inline">{{ $t("tools.micron_editor.save") }}</span>
                </button>
                <div class="relative">
                    <button type="button" class="primary-chip py-1! px-3!" @click="togglePublishMenu">
                        <MaterialDesignIcon icon-name="publish" class="w-3.5 h-3.5" />
                        <span class="hidden sm:inline">{{ $t("tools.micron_editor.publish") }}</span>
                    </button>
                    <div
                        v-if="showPublishMenu"
                        v-click-outside="() => (showPublishMenu = false)"
                        class="absolute right-0 top-full mt-1 w-72 z-50"
                    >
                        <div
                            class="dropdown-caret pointer-events-none absolute -top-[5px] right-3 border-t border-l border-sem-border"
                            aria-hidden="true"
                        ></div>
                        <div class="bg-sem-surface rounded-xl shadow-xl border border-sem-border py-2">
                            <div class="px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-sem-fg-muted">
                                {{ $t("tools.micron_editor.publish_to_mesh_server") }}
                            </div>
                            <div v-if="pageNodes.length === 0" class="px-3 py-2 text-xs text-sem-fg-muted space-y-2">
                                <div>{{ $t("tools.micron_editor.publish_no_servers") }}</div>
                                <button
                                    type="button"
                                    class="w-full text-left rounded-lg bg-sem-success px-3 py-2 text-sm font-semibold text-white hover:bg-sem-success"
                                    :disabled="publishBusy"
                                    @click="createMeshServerAndPublish"
                                >
                                    {{ $t("tools.micron_editor.publish_create_and_publish") }}
                                </button>
                                <router-link
                                    to="/mesh-server"
                                    class="inline-block text-sem-accent hover:underline"
                                    @click="showPublishMenu = false"
                                >
                                    {{ $t("tools.micron_editor.publish_manage_servers") }}
                                </router-link>
                            </div>
                            <template v-else>
                                <button
                                    v-for="pn in pageNodes"
                                    :key="pn.node_id"
                                    type="button"
                                    class="w-full text-left px-3 py-2 text-sm hover:bg-sem-surface-muted flex items-center gap-2 transition-colors disabled:opacity-50"
                                    :disabled="publishBusy"
                                    @click="publishToNode(pn)"
                                >
                                    <div
                                        class="w-2 h-2 rounded-full shrink-0"
                                        :class="pn.running ? 'bg-sem-success' : 'bg-sem-fg-muted'"
                                    ></div>
                                    <span class="truncate text-sem-fg">{{ pn.name }}</span>
                                    <span v-if="!pn.running" class="ml-auto text-[10px] text-sem-fg-muted shrink-0">{{
                                        $t("tools.micron_editor.publish_will_start")
                                    }}</span>
                                </button>
                                <div class="border-t border-sem-border mt-1 pt-1">
                                    <button
                                        type="button"
                                        class="w-full text-left px-3 py-2 text-xs text-sem-fg-muted hover:bg-sem-surface-muted transition-colors disabled:opacity-50"
                                        :disabled="publishBusy"
                                        @click="createMeshServerAndPublish"
                                    >
                                        {{ $t("tools.micron_editor.publish_create_and_publish") }}
                                    </button>
                                    <button
                                        type="button"
                                        class="w-full text-left px-3 py-2 text-xs text-sem-fg-muted hover:bg-sem-surface-muted transition-colors disabled:opacity-50"
                                        :disabled="publishBusy"
                                        @click="openPublishSite"
                                    >
                                        {{ $t("tools.micron_editor.publish_site") }}
                                    </button>
                                </div>
                            </template>
                            <div v-if="lastPublished?.destinationHash" class="border-t border-sem-border mt-1 pt-1">
                                <button
                                    type="button"
                                    class="w-full text-left px-3 py-2 text-xs font-medium text-sem-success dark:text-sem-success hover:bg-sem-surface-muted transition-colors flex items-center gap-2"
                                    @click="openPublishedInNomadNet"
                                >
                                    <MaterialDesignIcon icon-name="web" class="w-3.5 h-3.5" />
                                    <span class="truncate">{{
                                        $t("tools.micron_editor.publish_open_in_nomadnet", {
                                            page: lastPublished.pageName,
                                        })
                                    }}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
                <button
                    v-if="wasmBundled"
                    type="button"
                    class="secondary-chip py-1! px-2! gap-1 text-[11px]!"
                    :class="{
                        'text-sem-success! dark:text-sem-success! border-sem-success! dark:border-sem-success!':
                            useWasm,
                    }"
                    :disabled="wasmLoading"
                    :title="$t(useWasm ? 'tools.micron_editor.wasm_active' : 'tools.micron_editor.wasm_inactive')"
                    @click="toggleWasmEngine"
                >
                    <span
                        v-if="wasmLoading"
                        class="w-3 h-3 rounded-full border-2 border-current border-t-transparent animate-spin"
                    ></span>
                    <MaterialDesignIcon
                        v-else
                        :icon-name="useWasm ? 'lightning-bolt' : 'lightning-bolt-outline'"
                        class="w-3.5 h-3.5"
                    />
                    <span class="hidden sm:inline">{{ useWasm ? "WASM" : "JS" }}</span>
                </button>
                <button v-if="isMobileView" type="button" class="primary-chip py-1! px-3!" @click="toggleView">
                    <MaterialDesignIcon :icon-name="showEditor ? 'eye' : 'pencil'" class="w-3.5 h-3.5" />
                    {{ showEditor ? $t("tools.micron_editor.view_preview") : $t("tools.micron_editor.edit") }}
                </button>
            </template>
        </ToolsPageHeader>

        <!-- Tab Bar -->
        <div
            class="flex items-center px-3 sm:px-4 py-1 gap-1 border-b border-sem-border bg-sem-surface-muted overflow-x-auto no-scrollbar shrink-0"
        >
            <div
                v-for="(tab, index) in tabs"
                :key="tab.id"
                draggable="true"
                class="group flex items-center h-8 px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                :class="[
                    activeTabIndex === index
                        ? 'bg-sem-surface text-sem-success dark:text-sem-success shadow-xs'
                        : 'text-sem-fg-muted hover:bg-sem-surface/50 hover:text-sem-fg',
                    dragOverTabIndex === index && dragTabIndex !== index ? 'ring-2 ring-sem-success' : '',
                ]"
                @click="activeTabIndex = index"
                @dragstart="onTabDragStart(index)"
                @dragover.prevent="dragOverTabIndex = index"
                @dragleave="dragOverTabIndex = -1"
                @drop.prevent="onTabDrop(index)"
                @dragend="
                    dragTabIndex = -1;
                    dragOverTabIndex = -1;
                "
            >
                <span v-if="editingTabIndex !== index" @dblclick="startEditingTab(index)">{{ tab.name }}</span>
                <input
                    v-else
                    ref="tabInput"
                    v-model="editingTabName"
                    class="bg-transparent border-none focus:ring-0 w-20 p-0 text-inherit"
                    @blur="finishEditingTab"
                    @keyup.enter="finishEditingTab"
                    @click.stop
                />
                <button
                    v-if="tabs.length > 1"
                    type="button"
                    class="ml-1 inline-flex min-h-[28px] min-w-[28px] items-center justify-center opacity-100 lg:opacity-0 lg:group-hover:opacity-100 hover:text-sem-danger transition-opacity"
                    @click.stop="removeTab(index)"
                >
                    <MaterialDesignIcon icon-name="close" class="size-3" />
                </button>
            </div>
            <button
                class="flex items-center justify-center size-8 text-sem-fg-muted hover:text-sem-success transition-colors"
                @click="addTab"
            >
                <MaterialDesignIcon icon-name="plus" class="size-4" />
            </button>
        </div>

        <div class="flex-1 flex overflow-hidden min-w-0 pb-[env(safe-area-inset-bottom)]">
            <!-- Editor Pane -->
            <div
                v-if="tabs.length > 0"
                :class="[
                    'relative flex-1 overflow-hidden flex flex-col',
                    isMobileView && !showEditor ? 'hidden' : '',
                    !isMobileView ? 'border-r border-sem-border' : '',
                ]"
                @dragover.prevent="onEditorDragOver"
                @dragleave="onEditorDragLeave"
                @drop.prevent="onEditorDrop"
            >
                <textarea
                    ref="editorRef"
                    v-model="tabs[activeTabIndex].content"
                    class="flex-1 w-full bg-sem-surface text-sem-fg p-4 font-mono text-sm resize-none focus:outline-hidden"
                    :placeholder="$t('tools.micron_editor.placeholder')"
                    @input="handleInput"
                    @paste="onEditorPaste"
                ></textarea>
                <div
                    v-if="imageDragOver"
                    class="pointer-events-none absolute inset-0 ring-2 ring-inset ring-sem-success bg-sem-warning/15"
                ></div>
            </div>

            <!-- Preview Pane (Always dark to match NomadNet browser vibe) -->
            <div
                :class="[
                    'flex-1 overflow-hidden flex flex-col bg-sem-surface',
                    isMobileView && showEditor ? 'hidden' : '',
                ]"
            >
                <!-- eslint-disable vue/no-v-html -- sanitized via convertMicronToHtml -->
                <div
                    ref="previewRef"
                    class="flex-1 overflow-auto text-sem-fg p-4 font-mono text-sm whitespace-pre-wrap wrap-break-word nodeContainer"
                    @click="onPreviewClick"
                    v-html="renderedContent"
                ></div>
                <!-- eslint-enable vue/no-v-html -->
            </div>
        </div>

        <PublishSiteModal
            :show="showPublishSiteModal"
            :tabs="tabs"
            :page-nodes="pageNodes"
            :busy="publishBusy"
            @close="showPublishSiteModal = false"
            @publish="publishSite"
        />
    </div>
</template>

<script setup>
import { ref, watch, nextTick, onMounted, onBeforeUnmount, getCurrentInstance } from "vue";
import { useI18n } from "vue-i18n";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import MicronParser from "../../js/MicronParser.js";
import { micronStorage } from "../../js/MicronStorage";
import { preloadNomadMicronWasm, isMicronWasmBundled } from "../../js/MicronWasmLoader";
import DialogUtils from "../../js/DialogUtils";
import DownloadUtils from "../../js/DownloadUtils";
import ToastUtils from "../../js/ToastUtils";
import LinkUtils from "../../js/LinkUtils.js";
import Utils from "../../js/Utils";
import { handleRichHtmlLinkClick } from "../../js/NomadRichHtmlLinks.js";
import ToolsPageHeader from "../tools/ToolsPageHeader.vue";
import PublishSiteModal from "./PublishSiteModal.vue";
import GlobalEmitter from "../../js/GlobalEmitter";
import { EMITTER_EVENTS } from "../../js/constants";
import * as pageNodesApi from "../../js/api/pageNodes.js";
import { useMicronPublish } from "../../js/micron/useMicronPublish.js";
import {
    isSupportedImageFile,
    imageAltFromName,
    openExternalHttpUrl,
    sanitizeImageFileName,
} from "../../js/micron/micronEditorImages.js";
import { getGuideContent } from "../../js/micron/micronEditorSamples.js";

defineOptions({ name: "MicronEditorPage" });

const NOMAD_DESTINATION_HASH = /^[a-fA-F0-9]{32}$/;

const MAX_EDITOR_IMAGE_BYTES = 8 * 1024 * 1024;
const LOCAL_IMAGE_REF_REGEX = /(?<![0-9a-fA-F]):\/(media|file)\/([A-Za-z0-9._-]+)/g;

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

const routerHolder = { current: null };
let isUnmounted = false;
let imagesLoadSeq = 0;
let contentLoadSeq = 0;

function pushRoute(payload) {
    const r = routerHolder.current ?? inst?.proxy?.$router;
    return r?.push?.(payload);
}

const tabs = ref([]);
const activeTabIndex = ref(0);
const renderedContent = ref("");
const showEditor = ref(true);
const isMobileView = ref(false);
const storageKey = "micron_editor_content";
const editingTabIndex = ref(-1);
const editingTabName = ref("");
const dragTabIndex = ref(-1);
const dragOverTabIndex = ref(-1);
const useWasm = ref(false);
const wasmReady = ref(false);
const wasmBundled = isMicronWasmBundled();
const wasmLoading = ref(false);
const localImages = ref({});
const imageDragOver = ref(false);
const storageSaveFailed = ref(false);

const imageInputRef = ref(null);
const editorRef = ref(null);
const previewRef = ref(null);
const tabInput = ref(null);

const {
    showPublishMenu,
    showPublishSiteModal,
    pageNodes,
    publishBusy,
    lastPublished,
    togglePublishMenu,
    pageBaseWithExtension,
    isUnsetMicronTabName,
    resolvePublishPageBase,
    openPublishedInNomadNet,
    createMeshServerAndPublish,
    publishToNode,
    openPublishSite,
    buildSiteIndexPage,
    publishSite,
} = useMicronPublish({
    t: (key, params) => t(key, params),
    pushRoute,
    getActiveTab: () => tabs.value[activeTabIndex.value],
    uploadImages: (node, contents) => uploadLocalImagesToNode(node, contents),
});

watch(activeTabIndex, () => {
    renderActiveTab();
});

function handleResize() {
    isMobileView.value = window.innerWidth < 768;
    if (!isMobileView.value) {
        showEditor.value = true;
    }
}

function handleInput() {
    renderActiveTab();
    saveContent();
}

function onInsertImageClick() {
    imageInputRef.value?.click();
}

function onImageFilePicked(event) {
    const files = [...(event.target?.files || [])];
    event.target.value = "";
    if (files.length > 0) {
        addImageFiles(files);
    }
}

function onEditorPaste(event) {
    const items = event.clipboardData?.items || [];
    const files = [];
    for (const item of items) {
        if (item.kind !== "file") {
            continue;
        }
        const file = item.getAsFile();
        if (file && isSupportedImageFile(file)) {
            files.push(file);
        }
    }
    if (files.length > 0) {
        event.preventDefault();
        addImageFiles(files);
    }
}

function onEditorDragOver(event) {
    const types = event.dataTransfer?.types || [];
    if ([...types].includes("Files")) {
        imageDragOver.value = true;
    }
}

function onEditorDragLeave(event) {
    if (event.relatedTarget && event.currentTarget.contains(event.relatedTarget)) {
        return;
    }
    imageDragOver.value = false;
}

function onEditorDrop(event) {
    imageDragOver.value = false;
    const dropped = [...(event.dataTransfer?.files || [])];
    if (dropped.length === 0) {
        return;
    }
    const images = dropped.filter((file) => isSupportedImageFile(file));
    if (images.length === 0) {
        ToastUtils.warning(t("tools.micron_editor.image_not_supported", { name: dropped[0].name || "file" }));
        return;
    }
    addImageFiles(images);
}

function dedupeImageName(name) {
    const dot = name.lastIndexOf(".");
    const stem = dot >= 0 ? name.slice(0, dot) : name;
    const ext = dot >= 0 ? name.slice(dot) : "";
    let candidate = name;
    let counter = 2;
    while (localImages.value[`media/${candidate}`]) {
        candidate = `${stem}-${counter}${ext}`;
        counter++;
    }
    return candidate;
}

async function addImageFiles(files) {
    for (const file of files) {
        if (!isSupportedImageFile(file)) {
            ToastUtils.warning(t("tools.micron_editor.image_not_supported", { name: file.name || "file" }));
            continue;
        }
        if (file.size > MAX_EDITOR_IMAGE_BYTES) {
            ToastUtils.warning(
                t("tools.micron_editor.image_too_large", {
                    name: file.name || "image",
                    max: Utils.formatBytes(MAX_EDITOR_IMAGE_BYTES),
                })
            );
            continue;
        }
        const name = dedupeImageName(sanitizeImageFileName(file));
        const path = `media/${name}`;
        const record = { path, name, type: file.type, size: file.size, blob: file };
        try {
            await micronStorage.saveImage(record);
        } catch (error) {
            console.warn("Failed to persist editor image:", error);
        }
        if (isUnmounted) {
            return;
        }
        const previousUrl = localImages.value[path]?.objectUrl;
        if (previousUrl) {
            URL.revokeObjectURL(previousUrl);
        }
        localImages.value = {
            ...localImages.value,
            [path]: { ...record, objectUrl: URL.createObjectURL(file) },
        };
        insertImageMarkup(record);
        ToastUtils.success(t("tools.micron_editor.image_added", { name }));
    }
}

function insertImageMarkup(asset) {
    const alt = imageAltFromName(asset.name);
    insertTextAtCursor(`\`[${alt}\`:/${asset.path}\`img=1;s=${asset.size}]`, true);
}

function insertTextAtCursor(text, block = false) {
    const tab = tabs.value[activeTabIndex.value];
    if (!tab) {
        return;
    }
    const el = editorRef.value;
    const content = tab.content || "";
    let start = content.length;
    let end = content.length;
    if (el) {
        start = el.selectionStart ?? content.length;
        end = el.selectionEnd ?? start;
    }
    let insert = text;
    if (block) {
        if (start > 0 && !content.slice(0, start).endsWith("\n")) {
            insert = "\n" + insert;
        }
        if (end < content.length && !content.slice(end).startsWith("\n")) {
            insert = insert + "\n";
        }
    }
    tab.content = content.slice(0, start) + insert + content.slice(end);
    const caret = start + insert.length;
    nextTick(() => {
        const textarea = editorRef.value;
        if (textarea) {
            textarea.focus();
            textarea.setSelectionRange(caret, caret);
        }
    });
    handleInput();
}

function normalizeLocalImageKey(rawPath) {
    let p = String(rawPath || "").trim();
    if (!p || /^[0-9a-fA-F]{32}:/.test(p)) {
        return null;
    }
    p = p.split("`")[0].split("?")[0].split("#")[0];
    if (p.startsWith(":")) {
        p = p.slice(1);
    }
    if (p.startsWith("/")) {
        p = p.slice(1);
    }
    if ((!p.startsWith("media/") && !p.startsWith("file/")) || p.includes("..")) {
        return null;
    }
    return p;
}

function applyLocalImagesToPreview() {
    const container = previewRef.value;
    if (!container) {
        return;
    }
    for (const el of container.querySelectorAll(".mu-image")) {
        const key = normalizeLocalImageKey(
            el.getAttribute("data-mu-image-path") || el.getAttribute("data-mu-image-url")
        );
        const asset = key ? localImages.value[key] : null;
        if (!asset?.objectUrl) {
            continue;
        }
        const img = el.querySelector(".mu-image-output");
        if (img) {
            img.src = asset.objectUrl;
            img.removeAttribute("hidden");
        }
        const load = el.querySelector('.mu-image-action[data-mu-image-action="load"]');
        if (load) {
            load.textContent = t("tools.micron_editor.image_local_loaded");
            load.setAttribute("data-mu-image-action", "view");
        }
        const size = el.querySelector(".mu-image-size");
        if (size && !size.textContent) {
            size.textContent = Utils.formatBytes(asset.size);
        }
    }
}

async function loadLocalImages() {
    const seq = ++imagesLoadSeq;
    const map = {};
    try {
        const records = await micronStorage.loadImages();
        if (isUnmounted || seq !== imagesLoadSeq) {
            return;
        }
        for (const rec of records || []) {
            if (!rec?.path || !rec?.blob) {
                continue;
            }
            map[rec.path] = {
                path: rec.path,
                name: rec.name || rec.path.split("/").pop(),
                type: rec.type || rec.blob.type || "application/octet-stream",
                size: rec.size != null ? rec.size : rec.blob.size,
                blob: rec.blob,
                objectUrl: URL.createObjectURL(rec.blob),
            };
        }
    } catch (error) {
        if (isUnmounted || seq !== imagesLoadSeq) {
            return;
        }
        console.warn("Failed to load editor images:", error);
    }
    if (isUnmounted || seq !== imagesLoadSeq) {
        for (const asset of Object.values(map)) {
            if (asset?.objectUrl) {
                URL.revokeObjectURL(asset.objectUrl);
            }
        }
        return;
    }
    revokeLocalImageUrls();
    localImages.value = map;
}

function revokeLocalImageUrls() {
    for (const asset of Object.values(localImages.value || {})) {
        if (asset?.objectUrl) {
            URL.revokeObjectURL(asset.objectUrl);
        }
    }
    localImages.value = {};
}

function collectLocalImageAssets(contents) {
    const found = new Map();
    for (const content of contents || []) {
        if (!content) {
            continue;
        }
        for (const match of String(content).matchAll(LOCAL_IMAGE_REF_REGEX)) {
            const key = `${match[1]}/${match[2]}`;
            const asset = localImages.value[key];
            if (asset?.blob) {
                found.set(key, asset);
            }
        }
    }
    return [...found.values()];
}

async function uploadLocalImagesToNode(node, contents) {
    const assets = collectLocalImageAssets(contents);
    let failed = 0;
    for (const asset of assets) {
        try {
            const formData = new FormData();
            formData.append("file", asset.blob, asset.name);
            await pageNodesApi.createFiles(node.node_id, formData, {
                headers: { "Content-Type": "multipart/form-data" },
            });
        } catch (error) {
            console.warn(`Failed to upload image ${asset.name}:`, error);
            failed++;
        }
    }
    if (failed > 0) {
        ToastUtils.warning(
            t("tools.micron_editor.publish_images_failed", {
                failed,
                total: assets.length,
                server: node.name || "",
            })
        );
    }
    return { uploaded: assets.length - failed, failed };
}

function openNomadDestination(destination) {
    const raw = String(destination || "")
        .trim()
        .replace(/^nomadnetwork:\/\//i, "")
        .replace(/^lxmf:\/\//i, "");
    if (!raw) {
        return;
    }
    const httpHref = LinkUtils.httpUrlHrefOrNull(raw);
    if (httpHref) {
        openExternalHttpUrl(httpHref);
        return;
    }
    const [hash, ...pathParts] = raw.split(":");
    if (!NOMAD_DESTINATION_HASH.test(hash)) {
        return;
    }
    const pathPart = pathParts.join(":") || "/page/index.mu";
    const pagePath = pathPart.split("`")[0].split("?")[0];
    pushRoute({
        name: "nomadnetwork",
        params: { destinationHash: hash },
        query: { path: pagePath },
    });
}

function onPreviewClick(event) {
    handleRichHtmlLinkClick(event, {
        scrollRoot: previewRef.value,
        onNomadUrl: (url) => openNomadDestination(url),
        onOpenNode: (destination) => openNomadDestination(destination),
    });
}

function renderActiveTab() {
    if (tabs.value.length === 0 || !tabs.value[activeTabIndex.value]) {
        renderedContent.value = "";
        return;
    }
    try {
        const parser = new MicronParser(true);
        renderedContent.value = parser.convertMicronToHtml(
            tabs.value[activeTabIndex.value].content,
            {},
            { useWasm: useWasm.value && wasmReady.value }
        );
    } catch (error) {
        console.error("Error rendering micron:", error);
        const msg = String(error?.message ?? error ?? "unknown error")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
        renderedContent.value = `<p style="color: red;">Error rendering: ${msg}</p>`;
    }
    nextTick(() => applyLocalImagesToPreview());
}

function toggleView() {
    showEditor.value = !showEditor.value;
}

async function toggleWasmEngine() {
    if (!wasmBundled) return;
    if (useWasm.value) {
        useWasm.value = false;
        renderActiveTab();
        return;
    }
    wasmLoading.value = true;
    try {
        const ready = await preloadNomadMicronWasm();
        wasmReady.value = ready === true && typeof globalThis.micronConvert === "function";
        if (wasmReady.value) {
            useWasm.value = true;
            renderActiveTab();
        }
    } finally {
        wasmLoading.value = false;
    }
}

async function saveContent() {
    try {
        await micronStorage.saveTabs(tabs.value);
        storageSaveFailed.value = false;
    } catch (error) {
        console.warn("Failed to save content to IndexedDB:", error);
        if (!storageSaveFailed.value) {
            storageSaveFailed.value = true;
            ToastUtils.error(t("app.sync_error_generic"));
        }
    }
}

async function loadContent() {
    const seq = ++contentLoadSeq;
    try {
        const savedTabs = await micronStorage.loadTabs();
        if (isUnmounted || seq !== contentLoadSeq) {
            return;
        }
        if (savedTabs && savedTabs.length > 0) {
            tabs.value = savedTabs;
        } else {
            const oldContent = localStorage.getItem(storageKey);
            if (oldContent) {
                tabs.value = [
                    {
                        id: Date.now(),
                        name: t("tools.micron_editor.main_tab"),
                        content: oldContent,
                    },
                    createGuideTab(Date.now() + 1),
                ];
                localStorage.removeItem(storageKey);
                await micronStorage.saveTabs(tabs.value);
            } else {
                tabs.value = [createDefaultTab(), createGuideTab(Date.now() + 1)];
                await micronStorage.saveTabs(tabs.value);
            }
        }
    } catch (error) {
        if (isUnmounted || seq !== contentLoadSeq) {
            return;
        }
        console.warn("Failed to load content from IndexedDB:", error);
        tabs.value = [createDefaultTab(), createGuideTab(Date.now() + 1)];
    }
    if (isUnmounted || seq !== contentLoadSeq) {
        return;
    }
    activeTabIndex.value = 0;
}

function createDefaultTab() {
    return {
        id: Date.now(),
        name: t("tools.micron_editor.main_tab"),
        content: getDefaultContent(),
    };
}

function createGuideTab(id = Date.now()) {
    return {
        id: id,
        name: t("tools.micron_editor.guide_tab"),
        content: getGuideContent(),
    };
}

function addTab() {
    const newTab = {
        id: Date.now(),
        name: `${t("tools.micron_editor.new_tab")} ${tabs.value.length + 1}`,
        content: "",
    };
    tabs.value.push(newTab);
    activeTabIndex.value = tabs.value.length - 1;
    saveContent();
}

function onTabDragStart(index) {
    dragTabIndex.value = index;
}

function onTabDrop(index) {
    const from = dragTabIndex.value;
    dragTabIndex.value = -1;
    dragOverTabIndex.value = -1;
    if (from < 0 || from === index) {
        return;
    }
    moveTab(from, index);
}

function moveTab(from, to) {
    if (from === to || from < 0 || to < 0 || from >= tabs.value.length || to >= tabs.value.length) {
        return;
    }
    const [moved] = tabs.value.splice(from, 1);
    tabs.value.splice(to, 0, moved);
    if (activeTabIndex.value === from) {
        activeTabIndex.value = to;
    } else if (from < activeTabIndex.value && to >= activeTabIndex.value) {
        activeTabIndex.value -= 1;
    } else if (from > activeTabIndex.value && to <= activeTabIndex.value) {
        activeTabIndex.value += 1;
    }
    saveContent();
}

async function removeTab(index) {
    if (await DialogUtils.confirm(t("tools.micron_editor.confirm_delete_tab"))) {
        tabs.value.splice(index, 1);
        if (activeTabIndex.value >= tabs.value.length) {
            activeTabIndex.value = Math.max(0, tabs.value.length - 1);
        }
        saveContent();
    }
}

function startEditingTab(index) {
    editingTabIndex.value = index;
    editingTabName.value = tabs.value[index].name;
    nextTick(() => {
        const raw = tabInput.value;
        const el = Array.isArray(raw) ? raw[0] : raw;
        el?.focus();
    });
}

function finishEditingTab() {
    if (editingTabIndex.value !== -1) {
        if (editingTabName.value.trim()) {
            tabs.value[editingTabIndex.value].name = editingTabName.value.trim();
        }
        editingTabIndex.value = -1;
        saveContent();
    }
}

async function resetAll() {
    if (await DialogUtils.confirm(t("tools.micron_editor.confirm_reset"))) {
        await micronStorage.clearAll();
        revokeLocalImageUrls();
        tabs.value = [createDefaultTab(), createGuideTab(Date.now() + 1)];
        activeTabIndex.value = 0;
        renderActiveTab();
        await saveContent();
    }
}

function getDefaultContent() {
    const b = "`";
    return `${b}Ffd0
${b}=
            _                                                           _
           (_)                                                         (_)
  _ __ ___  _  ___ _ __ ___  _ __ ______ _ __   __ _ _ __ ___  ___ _ __ _ ___
 | '_ \` _ \\| |/ __| '__/ _ \\| '_ \\______| '_ \\ / _\` | '__/ __|/ _ \\ '__| / __|
 | | | | | | | (__| | | (_) | | | |     | |_) | (_| | |  \\__ \\\\  __/ |_ | \\__ \\\\
 |_| |_| |_|_|\\___|_|  \\___/|_| |_|     | .__/ \\__,_|_|  |___/\\___|_(_)| |___/
                                        | |                           _/ |
                                        |_|                          |__/

${b}=
${b}f

${b}!Welcome to Micron Editor${b}!
-
Micron is a lightweight, terminal-friendly monospace markup format used in Reticulum applications such as ${b}!MeshChatX${b}! and ${b}!NomadNet${b}!.

Micron supports sections, dividers, links, partials, anchors, tables, folding headings, and dynamic input fields for low-bandwidth mesh pages.

Open the ${b}!${t("tools.micron_editor.guide_tab")}${b}! tab for the full reference, or use ${b}+${b} to add another file.

${b}!With Micron, you can${b}${b}:

${b}c Align${b}b

${b}r text,

${b}a
${b}c
set ${b}B005 backgrounds, ${b}b and ${b}*${b} ${b}B777${b}Ffffcombine any number of${b}f${b}b${b}_${b}_ ${b}Ff00f${b}Ff80o${b}Ffd0r${b}F9f0m${b}F0f2a${b}F0fdt${b}F07ft${b}F43fi${b}F70fn${b}Fe0fg ${b}ftags.
${b}${b}

>Getting Started

Start editing your Micron markup in the editor pane. The preview will update automatically.

>Formatting

Text can be ${b}!bold${b}! by using \\${b}!, \\${b}_, and \\${b}*.

>Colors

Foreground colors: ${b}Ff00${b}Ff80o${b}Ffd0r${b}F9f0m${b}F0f2a${b}F0fdt${b}F07ft${b}F43fi${b}F70fn${b}Fe0fg${b}f
Background colors: ${b}Bf00${b}Bf80o${b}Bfd0r${b}B9f0m${b}B0f2a${b}B0fdt${b}B07ft${b}B43fi${b}B70fn${b}Be0fg${b}b

>Links

Create links with \\${b}[ tag: ${b}_${b}[Example Link${b}example.com]${b}]${b}_

>Literals

Use \\${b}= to start/end literal blocks that won't be interpreted.

${b}=
This is a literal block
${b}=
`;
}

function downloadFile() {
    const content = tabs.value[activeTabIndex.value].content;
    const blob = new Blob([content], { type: "text/plain" });
    const name = `${tabs.value[activeTabIndex.value].name.replace(/\s+/g, "_")}.mu`;
    DownloadUtils.downloadFile(name, blob);
}

async function onIdentitySwitched() {
    try {
        localStorage.removeItem(storageKey);
    } catch {
        // ignore
    }
    try {
        await micronStorage.clearAll();
    } catch {
        // ignore
    }
    revokeLocalImageUrls();
    tabs.value = [createDefaultTab(), createGuideTab(Date.now() + 1)];
    activeTabIndex.value = 0;
    try {
        await micronStorage.saveTabs(tabs.value);
    } catch {
        // ignore
    }
    renderActiveTab();
}

onMounted(async () => {
    isUnmounted = false;
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    await loadContent();
    if (isUnmounted) {
        return;
    }
    await loadLocalImages();
    if (isUnmounted) {
        return;
    }
    handleResize();
    window.addEventListener("resize", handleResize);
    renderActiveTab();
});

onBeforeUnmount(() => {
    isUnmounted = true;
    imagesLoadSeq += 1;
    contentLoadSeq += 1;
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    window.removeEventListener("resize", handleResize);
    revokeLocalImageUrls();
});

defineExpose({
    tabs,
    activeTabIndex,
    renderedContent,
    showEditor,
    isMobileView,
    localImages,
    lastPublished,
    showPublishSiteModal,
    renderActiveTab,
    isUnsetMicronTabName,
    resolvePublishPageBase,
    publishToNode,
    createMeshServerAndPublish,
    pageBaseWithExtension,
    moveTab,
    buildSiteIndexPage,
    publishSite,
    onIdentitySwitched,
    addImageFiles,
    dedupeImageName,
    sanitizeImageFileName,
    collectLocalImageAssets,
    get $router() {
        return routerHolder.current ?? inst?.proxy?.$router;
    },
    set $router(v) {
        routerHolder.current = v;
    },
});
</script>

<style scoped>
.nodeContainer {
    font-family:
        "Roboto Mono Nerd Font", ui-monospace, "Cascadia Mono", "SF Mono", Menlo, Consolas, "Liberation Mono", monospace;
    line-height: normal;
    letter-spacing: normal;
    font-variant-ligatures: none;
    font-feature-settings: normal;
}

:deep(.Mu-nl) {
    cursor: pointer;
    text-decoration: none;
}
:deep(.Mu-mnt) {
    display: inline-block;
    box-sizing: border-box;
    min-width: 1ch;
    width: 1ch;
    max-width: 1ch;
    text-align: center;
    white-space: pre;
    text-decoration: inherit;
    vertical-align: baseline;
    line-height: 1.25;
}
:deep(.Mu-mnt-full) {
    display: inline-block;
    box-sizing: border-box;
    min-width: 2ch;
    width: 2ch;
    max-width: 2ch;
    text-align: center;
    white-space: pre;
    text-decoration: inherit;
    vertical-align: baseline;
    line-height: 1.25;
}
:deep(.Mu-mws) {
    text-decoration: inherit;
    display: inline-block;
    white-space: pre-wrap;
}

:deep(a.Mu-nl),
:deep(a.nomadnet-link) {
    cursor: pointer;
    text-decoration: none;
    color: inherit;
}
</style>

<style>
@import "../../css/nomad-page-chrome.css";
</style>
