<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex h-full min-h-0 flex-col overflow-hidden bg-sem-canvas text-sem-fg">
        <div class="shrink-0 border-b border-sem-border px-3 py-3 sm:px-4">
            <div class="mx-auto flex w-full max-w-6xl flex-col gap-3">
                <div class="flex items-start justify-between gap-3">
                    <div class="min-w-0">
                        <h1 class="text-lg font-semibold sm:text-xl">{{ $t("archives.title") }}</h1>
                        <p class="mt-0.5 text-xs text-sem-fg-muted sm:text-sm">{{ $t("archives.description") }}</p>
                    </div>
                    <button
                        v-if="viewingArchive && !isWideSplit"
                        type="button"
                        class="rounded-lg p-2 text-sem-fg-muted hover:bg-sem-surface/60"
                        :title="$t('archives.close_viewer')"
                        @click="closeViewer"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-5" />
                    </button>
                </div>

                <SearchInput
                    v-show="!viewingArchive || isWideSplit"
                    v-model="searchQuery"
                    type="search"
                    :placeholder="$t('archives.search_placeholder')"
                    :loading="isSearching"
                    :clear-title="$t('archives.clear_search')"
                    @input="onSearchInput"
                    @clear="clearSearch"
                />

                <div
                    v-show="!viewingArchive || isWideSplit"
                    class="flex flex-wrap items-center gap-2 text-xs text-sem-fg-muted"
                >
                    <span
                        v-if="pagination.total_count > 0"
                        class="rounded-full bg-sem-surface-muted px-2 py-0.5 font-medium"
                    >
                        {{
                            searchQuery
                                ? $t("archives.matches_count", { count: pagination.total_count })
                                : $t("archives.showing_range", {
                                      start: rangeStart,
                                      end: rangeEnd,
                                      total: pagination.total_count,
                                  })
                        }}
                    </span>
                    <button
                        type="button"
                        class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium text-sem-accent transition-colors hover:bg-sem-surface-muted disabled:opacity-50"
                        :disabled="isExportingAll"
                        @click="exportAllArchives"
                    >
                        <MaterialDesignIcon
                            :icon-name="isExportingAll ? 'loading' : 'download'"
                            class="size-3"
                            :class="{ 'animate-spin': isExportingAll }"
                        />
                        {{ $t("archives.export_all") }}
                    </button>
                    <label class="ml-auto flex items-center gap-1.5">
                        <span>{{ $t("archives.filter_node") }}</span>
                        <select
                            v-model="nodeFilter"
                            class="rounded-lg border border-sem-border bg-sem-canvas px-2 py-1 text-xs text-sem-fg"
                            @change="onFilterChange"
                        >
                            <option value="">{{ $t("archives.all_nodes") }}</option>
                            <option v-for="node in nodeOptions" :key="node.hash" :value="node.hash">
                                {{ node.label }}
                            </option>
                        </select>
                    </label>
                </div>
            </div>
        </div>

        <div
            class="mx-auto flex min-h-0 w-full max-w-6xl flex-1 overflow-hidden"
            :class="isWideSplit ? 'flex-row' : 'flex-col'"
        >
            <div
                v-show="!viewingArchive || isWideSplit"
                class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
                :class="{ 'lg:max-w-md lg:border-r lg:border-sem-border xl:max-w-lg': isWideSplit && viewingArchive }"
            >
                <div v-if="loadError" class="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
                    <MaterialDesignIcon icon-name="alert-circle-outline" class="size-10 text-sem-danger" />
                    <p class="text-sm">{{ $t("archives.search_failed") }}</p>
                    <button type="button" class="text-xs font-medium text-sem-accent" @click="getArchives">
                        {{ $t("archives.retry") }}
                    </button>
                </div>

                <div
                    v-else-if="!isLoading && archives.length === 0"
                    class="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center"
                >
                    <MaterialDesignIcon icon-name="text-search" class="size-12 text-sem-fg-muted opacity-40" />
                    <p class="text-sm font-medium">
                        {{ searchQuery ? $t("archives.no_results") : $t("archives.no_archives") }}
                    </p>
                    <p class="max-w-sm text-xs text-sem-fg-muted">
                        {{ searchQuery ? $t("archives.adjust_filters") : $t("archives.browse_to_archive") }}
                    </p>
                    <button
                        v-if="searchQuery"
                        type="button"
                        class="mt-2 text-xs font-medium text-sem-accent"
                        @click="clearSearch"
                    >
                        {{ $t("archives.clear_search") }}
                    </button>
                </div>

                <div v-else class="flex-1 overflow-y-auto">
                    <div
                        v-if="isLoading && archives.length === 0"
                        class="grid grid-cols-1 gap-3 p-3 sm:p-4"
                        :class="{ 'sm:grid-cols-2 xl:grid-cols-3': !viewingArchive }"
                        aria-hidden="true"
                    >
                        <Skeleton v-for="n in 6" :key="'archive-skel-' + n" variant="card" root-class="h-44" />
                    </div>
                    <div
                        v-else
                        class="grid grid-cols-1 gap-3 p-3 sm:p-4"
                        :class="{ 'sm:grid-cols-2 xl:grid-cols-3': !viewingArchive }"
                    >
                        <ArchiveCard
                            v-for="archive in archives"
                            :key="archive.id"
                            :archive="archive"
                            :active="viewingArchive?.id === archive.id"
                            :exporting="exportingArchiveId === archive.id"
                            :render-preview="cardPreviewHtml"
                            :preview-classes="previewClasses(archive)"
                            :preview-epoch="previewEpoch"
                            @open="openArchive"
                            @export="exportArchiveCard"
                        />
                    </div>

                    <div
                        v-if="pagination.total_pages > 1"
                        class="flex items-center justify-center gap-3 border-t border-sem-border px-3 py-3"
                    >
                        <button
                            type="button"
                            class="rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-40"
                            :disabled="pagination.page <= 1 || isLoading"
                            @click="goPage(pagination.page - 1)"
                        >
                            {{ $t("archives.prev_page") }}
                        </button>
                        <span class="text-xs text-sem-fg-muted">
                            {{
                                $t("archives.page_of", {
                                    page: pagination.page,
                                    total_pages: pagination.total_pages,
                                })
                            }}
                        </span>
                        <button
                            type="button"
                            class="rounded-lg px-3 py-1.5 text-xs font-medium disabled:opacity-40"
                            :disabled="pagination.page >= pagination.total_pages || isLoading"
                            @click="goPage(pagination.page + 1)"
                        >
                            {{ $t("archives.next_page") }}
                        </button>
                    </div>
                </div>
            </div>

            <div
                v-if="viewingArchive"
                class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-sem-canvas"
                :class="{ 'border-t border-sem-border lg:border-t-0': !isWideSplit }"
            >
                <div class="flex shrink-0 items-center gap-1 border-b border-sem-border px-2 py-2">
                    <button
                        type="button"
                        class="rounded-lg p-1 text-sem-fg-muted hover:bg-sem-surface/60 lg:hidden"
                        :title="$t('archives.back_to_list')"
                        @click="closeViewer"
                    >
                        <MaterialDesignIcon icon-name="arrow-left" class="size-5" />
                    </button>
                    <div class="min-w-0 flex-1 px-1">
                        <div class="truncate text-xs text-sem-fg-muted">{{ viewingArchive.node_name }}</div>
                        <div class="truncate font-mono text-sm">{{ viewingArchive.page_path || "/" }}</div>
                    </div>
                    <button
                        type="button"
                        class="rounded-lg p-2 text-sem-fg hover:bg-sem-surface/60 disabled:opacity-40"
                        :disabled="isRecrawling"
                        :title="$t('archives.recrawl')"
                        @click="recrawlArchive(viewingArchive)"
                    >
                        <MaterialDesignIcon
                            :icon-name="isRecrawling ? 'loading' : 'refresh'"
                            class="size-4"
                            :class="{ 'animate-spin': isRecrawling }"
                        />
                    </button>
                    <button
                        type="button"
                        class="rounded-lg p-2 text-sem-fg hover:bg-sem-surface/60"
                        :title="$t('archives.export_mu')"
                        @click="exportArchiveAsMu(viewingArchive)"
                    >
                        <MaterialDesignIcon icon-name="download" class="size-4" />
                    </button>
                    <button
                        type="button"
                        class="rounded-lg p-2 text-sem-accent hover:bg-sem-surface/60"
                        :title="$t('archives.open_live')"
                        @click="openInNomadnet(viewingArchive)"
                    >
                        <MaterialDesignIcon icon-name="open-in-new" class="size-4" />
                    </button>
                    <button
                        type="button"
                        class="rounded-lg p-2 text-sem-fg-muted hover:bg-sem-surface/60"
                        :title="$t('archives.never_crawl')"
                        @click="optOutNode(viewingArchive)"
                    >
                        <MaterialDesignIcon icon-name="cancel" class="size-4" />
                    </button>
                    <button
                        type="button"
                        class="rounded-lg p-2 text-sem-danger hover:bg-sem-surface/60"
                        :title="$t('archives.delete_snapshot')"
                        @click="deleteArchive(viewingArchive)"
                    >
                        <MaterialDesignIcon icon-name="trash-can-outline" class="size-4" />
                    </button>
                    <button
                        type="button"
                        class="hidden rounded-lg p-2 text-sem-fg-muted hover:bg-sem-surface/60 lg:inline-flex"
                        :title="$t('archives.close_viewer')"
                        @click="closeViewer"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-5" />
                    </button>
                </div>

                <div class="nodeContainer flex-1 overflow-y-auto overscroll-contain p-4">
                    <div v-if="isLoadingViewer" class="flex h-full items-center justify-center text-sem-fg-muted">
                        <MaterialDesignIcon icon-name="refresh" class="size-8 animate-spin-reverse" />
                    </div>
                    <!-- eslint-disable vue/no-v-html -- sanitized via renderNomadPageByPath -->
                    <div
                        v-else
                        class="h-full selection:bg-sem-accent/30"
                        :class="archiveViewerClasses"
                        @click.capture="onArchiveContentClick"
                        v-html="renderedContent"
                    ></div>
                    <!-- eslint-enable vue/no-v-html -->
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useTranslateUi } from "../../js/localeLoader.js";
import { useConfigStore } from "../../js/stores/configStore";

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SearchInput from "../SearchInput.vue";
import Skeleton from "../Skeleton.vue";
import ArchiveCard from "./ArchiveCard.vue";
import DownloadUtils from "../../js/DownloadUtils";
import MicronParser from "../../js/MicronParser.js";
import {
    preloadNomadMicronWasm,
    invalidateNomadMicronWasmPreload,
    isMicronWasmBundled,
} from "../../js/MicronWasmLoader.js";
import {
    renderNomadPageByPath,
    isolateNomadLinksInHtml,
    stripDomClobberingAttributes,
} from "../../js/NomadPageRenderer.js";
import { handleRichHtmlLinkClick } from "../../js/NomadRichHtmlLinks.js";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import * as nomadnetApi from "../../js/api/nomadnet.js";

defineOptions({ name: "ArchivesPage" });

const instance = getCurrentInstance();
const injectedRouter = useRouter();
const injectedRoute = useRoute();
function resolveRouter() {
    return instance?.proxy?.$router ?? injectedRouter;
}
function resolveRoute() {
    return instance?.proxy?.$route ?? injectedRoute;
}
const t = useTranslateUi();

const SPLIT_MIN_WIDTH = 1024;

const archives = ref([]);
const isLoading = ref(false);
const isSearching = ref(false);
const isLoadingViewer = ref(false);
const isRecrawling = ref(false);
const loadError = ref(false);
const viewingArchive = ref(null);
const archiveOpenSeq = ref(0);
const renderedContent = ref("");
const exportingArchiveId = ref(null);
const isExportingAll = ref(false);
const searchQuery = ref("");
const nodeFilter = ref("");
const nodeOptions = ref([]);
const searchTimeout = ref(null);
const isWideSplit = ref(false);
const cardPreviewCache = ref({});
const previewEpoch = ref(0);
const pagination = ref({ page: 1, limit: 25, total_count: 0, total_pages: 0 });
const nomadMicronWasmReady = ref(false);
let archivesLoadSeq = 0;
let isUnmounted = false;
let stopWasmWatch = null;
let stopEngineWatch = null;

const rangeStart = computed(() => {
    if (!pagination.value.total_count) return 0;
    return (pagination.value.page - 1) * pagination.value.limit + 1;
});

const rangeEnd = computed(() => {
    return Math.min(pagination.value.page * pagination.value.limit, pagination.value.total_count);
});

const nomadMicronWasmFeatureEffective = computed(() => {
    return isMicronWasmBundled() && (useConfigStore().config || {}).nomad_micron_wasm_enabled === true;
});

const nomadMicronWasmActive = computed(() => {
    const engineWasm = (useConfigStore().config?.nomad_micron_default_engine || "js") === "wasm";
    return (
        nomadMicronWasmFeatureEffective.value &&
        nomadMicronWasmReady.value === true &&
        typeof globalThis.micronConvert === "function" &&
        engineWasm
    );
});

const nomadRenderOptions = computed(() => {
    const c = useConfigStore().config || {};
    const hash = viewingArchive.value?.destination_hash || null;
    const engineWasm = (c.nomad_micron_default_engine || "js") === "wasm";
    return {
        renderMarkdown: c.nomad_render_markdown_enabled !== false,
        renderHtml: c.nomad_render_html_enabled !== false,
        renderPlaintext: c.nomad_render_plaintext_enabled !== false,
        nomadDestinationHash: hash,
        nomad_micron_wasm_use:
            nomadMicronWasmFeatureEffective.value && nomadMicronWasmReady.value === true && engineWasm,
    };
});

const archiveViewerClasses = computed(() => {
    return pathViewerClasses(viewingArchive.value?.page_path);
});

watch(viewingArchive, (newVal) => {
    if (newVal && newVal.content != null) {
        renderedContent.value = t("archives.rendering");
        nextTick(() => {
            if (isUnmounted || viewingArchive.value !== newVal) {
                return;
            }
            renderedContent.value = renderFullContent(newVal);
        });
    } else if (!newVal) {
        renderedContent.value = "";
    }
});

watch(archives, () => {
    resetCardPreviews();
});

onMounted(() => {
    isUnmounted = false;
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    updateWideSplit();
    window.addEventListener("resize", updateWideSplit);
    const q = resolveRoute().query?.q;
    if (typeof q === "string" && q) {
        searchQuery.value = q;
    }
    getArchives();
    stopWasmWatch = watch(
        () => useConfigStore().config?.nomad_micron_wasm_enabled,
        async (enabled) => {
            if (!isMicronWasmBundled()) {
                nomadMicronWasmReady.value = false;
                return;
            }
            if (!enabled) {
                nomadMicronWasmReady.value = false;
                return;
            }
            invalidateNomadMicronWasmPreload();
            const ok = await preloadNomadMicronWasm();
            if (isUnmounted) {
                return;
            }
            nomadMicronWasmReady.value = ok;
            resetCardPreviews();
            const a = viewingArchive.value;
            if (a) {
                renderedContent.value = renderFullContent(a);
            }
        }
    );
    stopEngineWatch = watch(
        () => useConfigStore().config?.nomad_micron_default_engine,
        () => {
            resetCardPreviews();
            const a = viewingArchive.value;
            if (a) {
                renderedContent.value = renderFullContent(a);
            }
        }
    );
    if (isMicronWasmBundled() && useConfigStore().config?.nomad_micron_wasm_enabled === true) {
        preloadNomadMicronWasm().then((ok) => {
            if (isUnmounted) {
                return;
            }
            nomadMicronWasmReady.value = ok === true;
            resetCardPreviews();
            const a = viewingArchive.value;
            if (a && ok) {
                renderedContent.value = renderFullContent(a);
            }
        });
    }
});

onBeforeUnmount(() => {
    isUnmounted = true;
    archivesLoadSeq += 1;
    archiveOpenSeq.value += 1;
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    window.removeEventListener("resize", updateWideSplit);
    if (searchTimeout.value) {
        clearTimeout(searchTimeout.value);
        searchTimeout.value = null;
    }
    if (typeof stopWasmWatch === "function") {
        stopWasmWatch();
        stopWasmWatch = null;
    }
    if (typeof stopEngineWatch === "function") {
        stopEngineWatch();
        stopEngineWatch = null;
    }
});

function updateWideSplit() {
    isWideSplit.value = typeof window !== "undefined" && window.innerWidth >= SPLIT_MIN_WIDTH;
}

function resetCardPreviews() {
    cardPreviewCache.value = {};
    previewEpoch.value += 1;
}

function shortHash(hash) {
    return (hash || "").substring(0, 12);
}

function escapeHtml(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function highlightMatch(snippet) {
    const safe = escapeHtml(snippet);
    const q = (searchQuery.value || "").trim();
    if (!q || q.length < 2) {
        return safe;
    }
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    try {
        // eslint-disable-next-line security/detect-non-literal-regexp -- query is escaped above
        const re = new RegExp(`(${escaped})`, "ig");
        return safe.replace(re, '<mark class="bg-sem-accent/30 text-inherit rounded-sm px-0.5">$1</mark>');
    } catch {
        return safe;
    }
}

function pathViewerClasses(pagePath) {
    if (!pagePath) {
        return ["wrap-break-word", "whitespace-pre-wrap", "text-sem-fg"];
    }
    const pl = (pagePath || "").split("`")[0].toLowerCase();
    const isRich = pl.endsWith(".mu") || pl.endsWith(".md") || pl.endsWith(".html");
    const isHtml = pl.endsWith(".html");
    const isMd = pl.endsWith(".md");
    const classes = ["wrap-break-word"];
    if (isRich) {
        classes.push("nomad-page-rich");
    } else {
        classes.push("whitespace-pre-wrap");
    }
    if (isHtml) {
        classes.push("nomad-page-html-host");
    } else {
        classes.push("text-sem-fg");
    }
    if (isMd) {
        classes.push("nomad-markdown-host");
    }
    return classes;
}

function previewClasses(archive) {
    return pathViewerClasses(archive?.page_path);
}

function cardPreviewHtml(archive) {
    const cacheKey = `${archive.id}:${archive.hash || ""}:${nomadMicronWasmActive.value ? "w" : "j"}`;
    if (cardPreviewCache.value[cacheKey]) {
        return cardPreviewCache.value[cacheKey];
    }
    const source = archive.preview || archive.snippet || "";
    if (!source) {
        return "";
    }
    let html = renderPreviewHtml(archive.page_path, source, archive.destination_hash);
    if (searchQuery.value && archive.snippet && !archive.preview) {
        html = highlightMatch(archive.snippet);
    }
    cardPreviewCache.value[cacheKey] = html;
    return html;
}

function renderPreviewHtml(pagePath, content, destinationHash) {
    if (!content) {
        return "";
    }
    try {
        return renderContentByPath(pagePath, content, destinationHash);
    } catch {
        return escapeHtml(content).replace(/\n/g, "<br>");
    }
}

async function getArchives() {
    const seq = ++archivesLoadSeq;
    isLoading.value = true;
    isSearching.value = Boolean(searchQuery.value);
    loadError.value = false;
    try {
        const params = {
            page: pagination.value.page,
            limit: pagination.value.limit,
            include_content: false,
        };
        if (searchQuery.value) {
            params.q = searchQuery.value;
        }
        if (nodeFilter.value) {
            params.destination_hash = nodeFilter.value;
        }
        const response = await nomadnetApi.listArchives({ params });
        if (isUnmounted || seq !== archivesLoadSeq) {
            return;
        }
        const data = response?.data || {};
        archives.value = Array.isArray(data.archives) ? data.archives : [];
        const pag = data.pagination || {};
        pagination.value = {
            page: pag.page || pagination.value.page,
            limit: pag.limit || pagination.value.limit,
            total_count: pag.total_count || 0,
            total_pages: pag.total_pages || 0,
        };
        refreshNodeOptions();
    } catch (e) {
        if (isUnmounted || seq !== archivesLoadSeq) {
            return;
        }
        console.error("Failed to load archives:", e);
        loadError.value = true;
        ToastUtils.error(t("archives.search_failed"));
    } finally {
        if (!isUnmounted && seq === archivesLoadSeq) {
            isLoading.value = false;
            isSearching.value = false;
        }
    }
}

function refreshNodeOptions() {
    const map = new Map();
    for (const a of archives.value) {
        if (!a || a.destination_hash == null) {
            continue;
        }
        if (!map.has(a.destination_hash)) {
            map.set(a.destination_hash, {
                hash: a.destination_hash,
                label: `${a.node_name} (${shortHash(a.destination_hash)})`,
            });
        }
    }
    if (nodeFilter.value && !map.has(nodeFilter.value)) {
        map.set(nodeFilter.value, {
            hash: nodeFilter.value,
            label: shortHash(nodeFilter.value),
        });
    }
    nodeOptions.value = Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
}

function onSearchInput() {
    clearTimeout(searchTimeout.value);
    isSearching.value = true;
    searchTimeout.value = setTimeout(() => {
        pagination.value.page = 1;
        getArchives();
    }, 300);
}

function clearSearch() {
    if (searchTimeout.value) {
        clearTimeout(searchTimeout.value);
        searchTimeout.value = null;
    }
    searchQuery.value = "";
    pagination.value.page = 1;
    getArchives();
}

function onFilterChange() {
    pagination.value.page = 1;
    getArchives();
}

function goPage(page) {
    pagination.value.page = page;
    getArchives();
}

async function openArchive(archive) {
    // Sequence guard so rapid clicks resolve last-request-wins and a
    // late response after closeViewer cannot reopen the viewer.
    const seq = ++archiveOpenSeq.value;
    isLoadingViewer.value = true;
    viewingArchive.value = { ...archive, content: archive.content || null };
    try {
        const response = await window.api.get(apiPath(`/nomadnet/archives/${archive.id}`));
        if (isUnmounted || seq !== archiveOpenSeq.value) {
            return;
        }
        const full = response?.data?.archive;
        if (!full || typeof full !== "object") {
            throw new Error("Malformed archive response");
        }
        viewingArchive.value = full;
        renderedContent.value = renderFullContent(full);
    } catch (e) {
        if (isUnmounted || seq !== archiveOpenSeq.value) {
            return;
        }
        console.error("Failed to load archive:", e);
        ToastUtils.error(t("archives.failed_load"));
        viewingArchive.value = null;
    } finally {
        if (!isUnmounted && seq === archiveOpenSeq.value) {
            isLoadingViewer.value = false;
        }
    }
}

function closeViewer() {
    archiveOpenSeq.value += 1;
    isLoadingViewer.value = false;
    viewingArchive.value = null;
    renderedContent.value = "";
}

function onIdentitySwitched() {
    archivesLoadSeq += 1;
    archives.value = [];
    closeViewer();
    pagination.value = { ...pagination.value, page: 1 };
    void getArchives();
}

async function recrawlArchive(archive) {
    if (!archive || isRecrawling.value) {
        return;
    }
    isRecrawling.value = true;
    const toastKey = `archives-recrawl-${archive.id || archive.destination_hash}`;
    ToastUtils.loading(t("archives.recrawl_pending"), 0, toastKey);
    try {
        const response = await window.api.post(apiPath("/nomadnet/archives/recrawl"), {
            destination_hash: archive.destination_hash,
            page_path: archive.page_path,
        });
        ToastUtils.dismiss(toastKey);
        if (isUnmounted) {
            return;
        }
        const next = response.data.archive;
        ToastUtils.success(t("archives.recrawl_done"));
        if (next) {
            // Only refresh the viewer when it still shows the archive
            // that was recrawled.
            const viewingSame =
                viewingArchive.value != null &&
                ((archive.id != null && viewingArchive.value.id === archive.id) ||
                    (viewingArchive.value.destination_hash === archive.destination_hash &&
                        viewingArchive.value.page_path === archive.page_path));
            if (viewingSame) {
                viewingArchive.value = next;
                renderedContent.value = renderFullContent(next);
            }
            const idx = archives.value.findIndex(
                (a) => a.destination_hash === next.destination_hash && a.page_path === next.page_path
            );
            if (idx >= 0) {
                archives.value.splice(idx, 1, {
                    ...archives.value[idx],
                    ...next,
                    content: undefined,
                });
            } else {
                archives.value.unshift({
                    ...next,
                    content: undefined,
                });
            }
            resetCardPreviews();
        } else {
            await getArchives();
        }
    } catch (e) {
        ToastUtils.dismiss(toastKey);
        if (isUnmounted) {
            return;
        }
        console.error("Recrawl failed:", e);
        const msg = e?.response?.data?.message || t("archives.recrawl_failed");
        ToastUtils.error(msg);
    } finally {
        if (!isUnmounted) {
            isRecrawling.value = false;
        }
    }
}

async function deleteArchive(archive) {
    if (!(await DialogUtils.confirm(t("archives.delete_snapshot_confirm")))) {
        return;
    }
    try {
        await nomadnetApi.deleteArchives({
            data: { ids: [archive.id] },
        });
        archives.value = archives.value.filter((a) => a.id !== archive.id);
        if (viewingArchive.value?.id === archive.id) {
            closeViewer();
        }
        pagination.value.total_count = Math.max(0, pagination.value.total_count - 1);
        ToastUtils.success(t("archives.deleted"));
    } catch (e) {
        console.error("Failed to delete archive:", e);
        ToastUtils.error(t("archives.failed_delete"));
    }
}

async function optOutNode(archive) {
    if (!(await DialogUtils.confirm(t("archives.never_crawl_confirm")))) {
        return;
    }
    try {
        await window.api.post(apiPath("/nomadnet/crawl/opt-outs"), {
            destination_hash: archive.destination_hash,
            reason: "user",
        });
        ToastUtils.success(t("archives.never_crawl_saved"));
    } catch (e) {
        console.error("Failed to opt out node:", e);
        ToastUtils.error(t("archives.never_crawl_failed"));
    }
}

function openInNomadnet(archive) {
    resolveRouter().push({
        name: "nomadnetwork",
        params: { destinationHash: archive.destination_hash },
        query: {
            path: archive.page_path,
            archive_id: archive.id,
        },
    });
}

function onArchiveContentClick(event) {
    handleRichHtmlLinkClick(event, {
        onNomadUrl: (url) => {
            const [hash, ...pathParts] = url.split(":");
            const path = pathParts.join(":");
            resolveRouter().push({
                name: "nomadnetwork",
                params: { destinationHash: hash },
                query: { path: path },
            });
        },
        onOpenNode: (destination) => {
            const [hash, ...pathParts] = destination.split(":");
            const path = pathParts.join(":") || "/page/index.mu";
            resolveRouter().push({
                name: "nomadnetwork",
                params: { destinationHash: hash },
                query: { path: path },
            });
        },
    });
}

async function downloadTextAsFile(content, filename) {
    const blob = new Blob([content ?? ""], { type: "text/plain;charset=utf-8" });
    await DownloadUtils.downloadFile(filename, blob);
}

function muExportBasename(archive) {
    let base = (archive.page_path || "page").split("/").pop() || "page";
    base = base.replace(/[\\/:*?"<>|]+/g, "_").trim() || "page";
    return base;
}

function muExportFilename(archive) {
    let base = muExportBasename(archive);
    const lower = base.toLowerCase();
    const allowed = [".mu", ".md", ".txt", ".html"];
    if (allowed.some((ext) => lower.endsWith(ext))) {
        return base;
    }
    const without = base.includes(".") ? base.replace(/\.[^.]+$/, "") : base;
    return `${without || "page"}.mu`;
}

function muExportFilenameDisambiguated(archive) {
    const name = muExportFilename(archive);
    const m = name.match(/^(.+)(\.[^.]+)$/);
    const stem = m ? m[1] : name.replace(/\.[^.]+$/, "");
    const ext = m ? m[2] : ".mu";
    const short = (archive.hash || "snap").substring(0, 8);
    return `${stem}_${short}${ext}`;
}

function exportArchiveAsMu(archive) {
    if (!archive) {
        return;
    }
    downloadTextAsFile(archive.content, muExportFilename(archive));
}

async function exportArchiveCard(archive) {
    if (!archive || exportingArchiveId.value === archive.id) {
        return;
    }
    exportingArchiveId.value = archive.id;
    try {
        let content = archive.content;
        if (content == null) {
            const response = await window.api.get(apiPath(`/nomadnet/archives/${archive.id}`));
            if (isUnmounted) {
                return;
            }
            content = response.data.archive?.content ?? "";
        }
        await downloadTextAsFile(content, muExportFilename(archive));
    } catch (e) {
        if (isUnmounted) {
            return;
        }
        console.error("Archive export failed:", e);
        ToastUtils.error(t("archives.export_failed"));
    } finally {
        if (!isUnmounted) {
            exportingArchiveId.value = null;
        }
    }
}

async function exportAllArchives() {
    if (isExportingAll.value) {
        return;
    }
    isExportingAll.value = true;
    try {
        const params = {};
        if (searchQuery.value) {
            params.q = searchQuery.value;
        }
        if (nodeFilter.value) {
            params.destination_hash = nodeFilter.value;
        }
        const response = await nomadnetApi.getArchivesExport({
            params,
            responseType: "blob",
        });
        const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
        if (isUnmounted) {
            return;
        }
        await DownloadUtils.downloadFromApiResponse(response, `meshchatx-archives-${stamp}.zip`);
    } catch (e) {
        if (isUnmounted) {
            return;
        }
        console.error("Export all archives failed:", e);
        ToastUtils.error(t("archives.export_all_failed"));
    } finally {
        if (!isUnmounted) {
            isExportingAll.value = false;
        }
    }
}

function renderContentByPath(pagePath, content, destinationHash) {
    const pathPart = (pagePath || "").split("`")[0];
    const pl = pathPart.toLowerCase();
    const hasKnownExt = /\.(mu|md|txt|html)$/.test(pl);
    const micronOpts = {
        useWasm: nomadMicronWasmActive.value,
    };
    const dest = destinationHash || null;
    if (!hasKnownExt && String(content).includes("`")) {
        let out = new MicronParser().convertMicronToHtml(content, {}, micronOpts);
        if (dest) {
            out = isolateNomadLinksInHtml(out, dest);
        }
        return stripDomClobberingAttributes(out);
    }
    if (!hasKnownExt) {
        // Treat extensionless Nomad pages as Micron (common for index paths).
        let out = new MicronParser().convertMicronToHtml(content, {}, micronOpts);
        if (dest) {
            out = isolateNomadLinksInHtml(out, dest);
        }
        return stripDomClobberingAttributes(out);
    }
    // Remote markup rendered into the main document must not carry
    // id/name attributes that could clobber window globals.
    return stripDomClobberingAttributes(
        renderNomadPageByPath(pathPart, content, {}, MicronParser, {
            ...nomadRenderOptions.value,
            nomadDestinationHash: dest || nomadRenderOptions.value.nomadDestinationHash,
        })
    );
}

function renderFullContent(archive) {
    if (!archive?.content) {
        return "";
    }
    try {
        return renderContentByPath(
            archive.page_path,
            archive.content,
            archive.destination_hash || viewingArchive.value?.destination_hash
        );
    } catch (e) {
        console.error("Archive render failed", e);
        return escapeHtml(archive.content);
    }
}

defineExpose({
    archives,
    isLoading,
    isSearching,
    viewingArchive,
    renderedContent,
    searchQuery,
    nodeFilter,
    pagination,
    goPage,
    muExportFilename,
    muExportFilenameDisambiguated,
    muExportBasename,
    renderFullContent,
    cardPreviewHtml,
    downloadTextAsFile,
    archiveViewerClasses,
    openInNomadnet,
    onArchiveContentClick,
});
</script>

<style scoped>
.nodeContainer {
    contain: content;
}

:deep(.archive-card-preview) {
    mask-image: linear-gradient(to bottom, #000 70%, transparent 100%);
}

:deep(.nodeContainer) a,
:deep(.archive-card-preview) a {
    color: #3b82f6;
    text-decoration: underline;
}

:deep(.nodeContainer) p,
:deep(.archive-card-preview) p {
    margin: 0.5rem 0;
}

:deep(.nodeContainer) h1,
:deep(.nodeContainer) h2,
:deep(.nodeContainer) h3,
:deep(.archive-card-preview) h1,
:deep(.archive-card-preview) h2,
:deep(.archive-card-preview) h3 {
    margin: 1.25rem 0 0.75rem 0;
    font-weight: bold;
    line-height: 1.2;
}

:deep(.nodeContainer) h1,
:deep(.archive-card-preview) h1 {
    font-size: 1.5rem;
}
:deep(.nodeContainer) h2,
:deep(.archive-card-preview) h2 {
    font-size: 1.25rem;
}
:deep(.nodeContainer) h3,
:deep(.archive-card-preview) h3 {
    font-size: 1.1rem;
}

:deep(.nodeContainer) hr {
    margin: 1.5rem 0;
    border: 0;
    border-top: 1px solid rgba(255, 255, 255, 0.1);
}
</style>

<style>
@import "../../css/nomad-page-chrome.css";
</style>
