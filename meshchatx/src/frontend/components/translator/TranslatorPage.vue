<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <ToolsPageHeader
            icon="translate"
            :title="$t('translator.title')"
            :description="$t('translator.description')"
            accent="indigo"
        />
        <div
            class="flex-1 overflow-y-auto w-full px-4 md:px-5 lg:px-8 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
            <div class="w-full max-w-4xl mx-auto">
                <div class="fused-panel">
                    <div class="fused-section space-y-4">
                        <div class="text-sm font-semibold text-sem-fg">
                            {{ $t("translator.pack_library") }}
                        </div>
                        <p class="text-sm text-sem-fg-muted">
                            {{ $t("translator.pack_library_description") }}
                        </p>
                        <div class="flex flex-wrap items-center gap-2">
                            <input
                                ref="packFileInput"
                                type="file"
                                accept=".zip,.tar,.tar.gz,.tgz"
                                class="hidden"
                                @change="onPackFileSelected"
                            />
                            <button type="button" class="primary-chip text-xs px-3.5 py-2" @click="selectPackFile">
                                {{ $t("translator.import_pack") }}
                            </button>
                            <span v-if="isImporting" class="text-xs text-sem-fg-muted">{{
                                $t("translator.importing")
                            }}</span>
                        </div>
                        <div v-if="groupedInstalled.length" class="space-y-2">
                            <div
                                v-for="group in groupedInstalled"
                                :key="group.key"
                                class="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-sem-surface/60 border border-sem-border"
                            >
                                <div class="min-w-0">
                                    <div class="text-sm font-medium text-sem-fg">
                                        {{ installedGroupTitle(group) }}
                                    </div>
                                    <div class="text-xs text-sem-fg-muted">
                                        {{ installedGroupPairCodes(group) }}
                                        ·
                                        {{ $t("translator.size_kb", { size: Math.ceil(group.size / 1024) }) }}
                                        <template v-if="installedGroupVersionLabel(group)">
                                            · {{ installedGroupVersionLabel(group) }}
                                        </template>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    class="text-xs text-sem-danger hover:underline shrink-0"
                                    @click="removeInstalledGroup(group)"
                                >
                                    {{ $t("translator.remove") }}
                                </button>
                            </div>
                        </div>
                        <div v-else class="text-sm text-sem-warning">
                            {{ $t("translator.no_packs") }}
                        </div>

                        <div class="border-t border-sem-border pt-3">
                            <div class="flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    class="secondary-chip text-xs px-3.5 py-2"
                                    :disabled="isLoadingCatalog"
                                    @click="toggleCatalog"
                                >
                                    {{ showCatalog ? $t("translator.hide_catalog") : $t("translator.show_catalog") }}
                                </button>
                                <button
                                    v-if="showCatalog && catalogPairs.length"
                                    type="button"
                                    class="secondary-chip text-xs px-3.5 py-2"
                                    :disabled="isDownloadingAll"
                                    @click="downloadAll"
                                >
                                    {{
                                        isDownloadingAll ? $t("translator.downloading") : $t("translator.download_all")
                                    }}
                                </button>
                                <input
                                    v-if="showCatalog && catalogPairs.length"
                                    v-model="catalogSearch"
                                    type="text"
                                    class="input-field flex-1 min-w-32 max-w-56 text-xs px-2.5 py-1.5"
                                    :placeholder="$t('translator.search_packs')"
                                />
                            </div>
                            <div v-if="catalogError" class="mt-2 text-xs text-sem-danger">
                                {{ catalogError }}
                            </div>
                            <div
                                v-if="showCatalog && filteredCatalog.length"
                                class="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
                            >
                                <div
                                    v-for="group in filteredCatalog"
                                    :key="group.key"
                                    class="flex items-center justify-between p-2 rounded-lg bg-sem-surface/60 border border-sem-border"
                                >
                                    <div class="min-w-0">
                                        <div class="text-xs font-medium text-sem-fg truncate">
                                            {{ groupLabel(group) }}
                                        </div>
                                        <div class="text-[10px] text-sem-fg-muted">
                                            {{ group.architecture }} ·
                                            {{ $t("translator.size_kb", { size: Math.ceil(group.size / 1024) }) }}
                                        </div>
                                    </div>
                                    <button
                                        v-if="groupCatalogAction(group) !== 'installed'"
                                        type="button"
                                        class="text-xs text-sem-info hover:underline shrink-0 ml-2"
                                        :disabled="isGroupDownloading(group) || isDownloadingAll"
                                        @click="downloadGroup(group)"
                                    >
                                        {{
                                            isGroupDownloading(group)
                                                ? $t("translator.downloading")
                                                : groupCatalogAction(group) === "update"
                                                  ? $t("translator.update")
                                                  : $t("translator.download")
                                        }}
                                    </button>
                                    <span v-else class="text-xs text-sem-success shrink-0 ml-2">{{
                                        $t("translator.installed")
                                    }}</span>
                                </div>
                            </div>
                            <div
                                v-else-if="showCatalog && catalogPairs.length && !filteredCatalog.length"
                                class="mt-2 text-xs text-sem-fg-muted"
                            >
                                {{ $t("translator.no_search_results") }}
                            </div>
                            <div v-if="fetchError" class="mt-2 text-xs text-sem-danger">
                                {{ fetchError }}
                            </div>
                        </div>
                    </div>

                    <div class="fused-section space-y-4">
                        <div class="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                            <div class="flex-1">
                                <label class="glass-label mb-2">{{ $t("translator.source_language") }}</label>
                                <select v-model="sourceLang" class="input-field w-full">
                                    <option v-for="opt in sourceOptions" :key="opt.value" :value="opt.value">
                                        {{ opt.label }}
                                    </option>
                                </select>
                            </div>
                            <button
                                type="button"
                                class="p-2 rounded-lg border border-sem-border bg-sem-surface text-sem-fg hover:bg-sem-surface-muted"
                                :title="$t('translator.swap_languages')"
                                @click="swapLanguages"
                            >
                                <MaterialDesignIcon icon-name="swap-horizontal" class="size-5" />
                            </button>
                            <div class="flex-1">
                                <label class="glass-label mb-2">{{ $t("translator.target_language") }}</label>
                                <select v-model="targetLang" class="input-field w-full">
                                    <option v-for="opt in targetOptions" :key="opt.value" :value="opt.value">
                                        {{ opt.label }}
                                    </option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <label class="glass-label mb-2">{{ $t("translator.input_text") }}</label>
                            <textarea
                                v-model="inputText"
                                rows="5"
                                class="input-field w-full resize-y"
                                :placeholder="$t('translator.input_placeholder')"
                            />
                        </div>

                        <div class="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                class="primary-chip px-4 py-2"
                                :disabled="!canTranslate || isTranslating"
                                @click="runTranslate"
                            >
                                <span v-if="isTranslating" class="flex items-center gap-2">
                                    <MaterialDesignIcon icon-name="loading" class="size-4 animate-spin" />
                                    {{ $t("translator.translating") }}
                                </span>
                                <span v-else>{{ $t("translator.translate") }}</span>
                            </button>
                            <button
                                type="button"
                                class="secondary-chip px-3.5 py-2"
                                :disabled="!inputText"
                                @click="
                                    inputText = '';
                                    outputText = '';
                                    error = null;
                                "
                            >
                                {{ $t("translator.clear") }}
                            </button>
                            <button
                                v-if="outputText"
                                type="button"
                                class="secondary-chip px-3.5 py-2"
                                @click="copyOutput"
                            >
                                {{ $t("translator.copy") }}
                            </button>
                        </div>

                        <div v-if="error" class="p-3 rounded-lg bg-sem-danger/10 text-sm text-sem-danger">
                            {{ error }}
                        </div>

                        <div v-if="outputText" class="space-y-2">
                            <label class="glass-label">{{ $t("translator.output_text") }}</label>
                            <div
                                class="p-3 rounded-lg bg-sem-surface/60 border border-sem-border whitespace-pre-wrap text-sm text-sem-fg"
                            >
                                {{ outputText }}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ToolsPageHeader from "../tools/ToolsPageHeader.vue";
import * as TranslationService from "../../js/TranslationService.js";
import { copyTextToClipboard } from "../../js/clipboardUtils.js";
import { apiPath } from "../../js/constants";
import { confirmInternetAccess } from "../../js/internetAccessConfirm.js";
import {
    catalogByPair,
    groupCatalogUiState,
    installedByPair,
    installedGroupPairCodes,
    installedGroupVersionLabel,
    mergeCatalogGroups,
    mergeInstalledGroups,
    pairsToSyncForGroup,
} from "../../js/translation/pairGroups.js";

defineOptions({ name: "TranslatorPage" });

const { t } = useI18n({ useScope: "global" });
const route = useRoute();

const packFileInput = ref(null);
const packs = ref([]);
const sourceLang = ref("");
const targetLang = ref("");
const inputText = ref("");
const outputText = ref("");
const isTranslating = ref(false);
const isImporting = ref(false);
const showCatalog = ref(false);
const catalogPairs = ref([]);
const catalogError = ref(null);
const isLoadingCatalog = ref(false);
const downloadingPairs = ref({});
const isDownloadingAll = ref(false);
const catalogSearch = ref("");
const fetchError = ref(null);
const error = ref(null);
const modelsUrl = ref("https://s3.quad4.io/firefox-models");
let modelsUrlPromise = null;

const canTranslate = computed(
    () => inputText.value.trim() && sourceLang.value && targetLang.value && sourceLang.value !== targetLang.value
);

const installedPairs = computed(() =>
    packs.value.map((p) => ({
        pair: p.pair,
        from: p.from || p.pair.slice(0, 2),
        to: p.to || p.pair.slice(2, 4),
    }))
);

const installedPairSet = computed(() => new Set(packs.value.map((p) => p.pair)));

const catalogPairMap = computed(() => catalogByPair(catalogPairs.value));

const installedPackMap = computed(() => installedByPair(packs.value));

function groupLabel(group) {
    const fromName = languageName(group.from);
    const toName = languageName(group.to);
    return group.directions.length > 1 ? `${fromName} <-> ${toName}` : `${fromName} -> ${toName}`;
}

const groupedInstalled = computed(() =>
    mergeInstalledGroups(packs.value).sort((a, b) =>
        groupLabel(a).localeCompare(groupLabel(b), undefined, {
            sensitivity: "base",
        })
    )
);

const mergedCatalog = computed(() =>
    mergeCatalogGroups(catalogPairs.value).sort((a, b) =>
        groupLabel(a).localeCompare(groupLabel(b), undefined, {
            sensitivity: "base",
        })
    )
);

const filteredCatalog = computed(() => {
    const query = (catalogSearch.value || "").trim().toLowerCase();
    if (!query) {
        return mergedCatalog.value;
    }
    return mergedCatalog.value.filter((group) => {
        if (group.directions.some((pair) => pair.includes(query))) {
            return true;
        }
        return groupLabel(group).toLowerCase().includes(query);
    });
});

const languageOptions = computed(() => {
    const userLocale = (navigator.language || "en").slice(0, 2);
    let displayNames;
    try {
        displayNames = new Intl.DisplayNames([userLocale], { type: "language" });
    } catch {
        displayNames = { of: (code) => code };
    }
    const codes = new Set();
    for (const p of installedPairs.value) {
        codes.add(p.from);
        codes.add(p.to);
    }
    const opts = Array.from(codes).map((code) => ({
        value: code,
        label: displayNames.of(code) || code,
    }));
    return opts.sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" }));
});

const sourceOptions = computed(() => languageOptions.value);
const targetOptions = computed(() => languageOptions.value);

async function loadPacks() {
    try {
        packs.value = await TranslationService.listPacks();
        guessDefaultLanguages();
    } catch (e) {
        console.error("Failed to load packs:", e);
        error.value = t("translator.load_packs_failed");
    }
}

function guessDefaultLanguages() {
    if (!packs.value.length) {
        return;
    }
    const first = packs.value[0];
    sourceLang.value = first.from || first.pair.slice(0, 2);
    targetLang.value = first.to || first.pair.slice(2, 4);
    if (sourceLang.value === targetLang.value) {
        const diff = packs.value.find((p) => (p.from || p.pair.slice(0, 2)) !== (p.to || p.pair.slice(2, 4)));
        if (diff) {
            sourceLang.value = diff.from || diff.pair.slice(0, 2);
            targetLang.value = diff.to || diff.pair.slice(2, 4);
        }
    }
}

function languageName(code) {
    const userLocale = (navigator.language || "en").slice(0, 2);
    try {
        return new Intl.DisplayNames([userLocale], { type: "language" }).of(code) || code;
    } catch {
        return code;
    }
}

function installedGroupTitle(group) {
    return groupLabel(group);
}

function groupCatalogAction(group) {
    return groupCatalogUiState(group, installedPairSet.value, installedPackMap.value, catalogPairMap.value);
}

function isGroupDownloading(group) {
    return Boolean(downloadingPairs.value[group.key]);
}

async function ensureModelsUrl() {
    if (!modelsUrlPromise) {
        modelsUrlPromise = (async () => {
            try {
                const response = await window.api.get(apiPath("/config"));
                const configured = response?.data?.config?.translation_models_url;
                modelsUrl.value = configured || "https://s3.quad4.io/firefox-models";
            } catch {
                modelsUrl.value = modelsUrl.value || "https://s3.quad4.io/firefox-models";
            }
            return modelsUrl.value;
        })();
    }
    return modelsUrlPromise;
}

async function downloadGroup(group) {
    if (isGroupDownloading(group)) {
        return;
    }
    const toFetch = pairsToSyncForGroup(group, installedPairSet.value, installedPackMap.value, catalogPairMap.value);
    if (!toFetch.length) {
        return;
    }
    const confirmed = await confirmInternetAccess({
        t,
        action: t("internet_confirm.action_translator_download_pack", { language: groupLabel(group) }),
        url: await ensureModelsUrl(),
    });
    if (!confirmed) {
        return;
    }
    downloadingPairs.value = { ...downloadingPairs.value, [group.key]: true };
    fetchError.value = null;
    const failed = [];
    try {
        for (const pair of toFetch) {
            try {
                await TranslationService.downloadPack(pair);
            } catch (e) {
                console.error(`Failed to download pack ${pair}:`, e);
                failed.push(pair);
            }
        }
        if (failed.length) {
            fetchError.value = t("translator.download_failed", {
                pair: failed.map((p) => p.toUpperCase()).join(", "),
            });
        }
        await loadPacks();
    } finally {
        const next = { ...downloadingPairs.value };
        delete next[group.key];
        downloadingPairs.value = next;
    }
}

async function toggleCatalog() {
    if (showCatalog.value) {
        showCatalog.value = false;
        return;
    }
    if (!catalogPairs.value.length && !isLoadingCatalog.value) {
        const confirmed = await confirmInternetAccess({
            t,
            action: t("internet_confirm.action_translator_catalog"),
            url: await ensureModelsUrl(),
        });
        if (!confirmed) {
            showCatalog.value = false;
            return;
        }
    }
    showCatalog.value = true;
    if (catalogPairs.value.length || isLoadingCatalog.value) {
        return;
    }
    isLoadingCatalog.value = true;
    catalogError.value = null;
    try {
        catalogPairs.value = await TranslationService.fetchCatalog();
    } catch (e) {
        console.error("Failed to load pack catalog:", e);
        catalogError.value = t("translator.catalog_failed");
    } finally {
        isLoadingCatalog.value = false;
    }
}

async function downloadAll() {
    if (isDownloadingAll.value) {
        return;
    }
    const confirmed = await confirmInternetAccess({
        t,
        action: t("internet_confirm.action_translator_download_all"),
        url: await ensureModelsUrl(),
    });
    if (!confirmed) {
        return;
    }
    isDownloadingAll.value = true;
    fetchError.value = null;
    try {
        const result = await TranslationService.downloadAllPacks();
        if (result?.failed?.length) {
            fetchError.value = t("translator.download_failed_some", {
                count: result.failed.length,
            });
        }
        await loadPacks();
    } catch (e) {
        console.error("Failed to download packs:", e);
        fetchError.value = t("translator.download_failed_all");
    } finally {
        isDownloadingAll.value = false;
    }
}

function selectPackFile() {
    packFileInput.value?.click();
}

async function onPackFileSelected(event) {
    const file = event.target.files?.[0];
    if (!file) {
        return;
    }
    isImporting.value = true;
    error.value = null;
    try {
        await TranslationService.importPack(file);
        await loadPacks();
    } catch (e) {
        console.error("Pack import failed:", e);
        error.value = String(e.message || e);
    } finally {
        isImporting.value = false;
        event.target.value = "";
    }
}

async function removePack(pair) {
    try {
        await TranslationService.removePack(pair);
        await loadPacks();
    } catch (e) {
        console.error("Pack removal failed:", e);
        error.value = String(e.message || e);
    }
}

async function removeInstalledGroup(group) {
    for (const dir of group.directions) {
        try {
            await TranslationService.removePack(dir.pair);
        } catch (e) {
            console.error(`Pack removal failed for ${dir.pair}:`, e);
            error.value = String(e.message || e);
            break;
        }
    }
    await loadPacks();
}

function swapLanguages() {
    [sourceLang.value, targetLang.value] = [targetLang.value, sourceLang.value];
}

async function runTranslate() {
    if (!canTranslate.value) {
        return;
    }
    isTranslating.value = true;
    error.value = null;
    outputText.value = "";
    try {
        const result = await TranslationService.translate({
            from: sourceLang.value,
            to: targetLang.value,
            text: inputText.value,
        });
        outputText.value = result?.target?.text || "";
    } catch (e) {
        console.error("Translation failed:", e);
        error.value = t("translator.translation_failed");
    } finally {
        isTranslating.value = false;
    }
}

async function copyOutput() {
    try {
        await copyTextToClipboard(outputText.value);
    } catch (e) {
        console.error("Copy failed:", e);
    }
}

onMounted(() => {
    loadPacks();
    const q = route?.query;
    if (q?.text) {
        inputText.value = String(q.text);
    }
    if (q?.source && q?.target) {
        sourceLang.value = String(q.source);
        targetLang.value = String(q.target);
    }
});

defineExpose({
    packs,
    sourceLang,
    targetLang,
    inputText,
    outputText,
    isTranslating,
    isImporting,
    showCatalog,
    catalogPairs,
    catalogError,
    isLoadingCatalog,
    downloadingPairs,
    isDownloadingAll,
    catalogSearch,
    fetchError,
    error,
    modelsUrl,
    ensureModelsUrl,
    canTranslate,
    installedPairs,
    installedPairSet,
    catalogPairMap,
    installedPackMap,
    groupedInstalled,
    mergedCatalog,
    filteredCatalog,
    languageOptions,
    sourceOptions,
    targetOptions,
    loadPacks,
    guessDefaultLanguages,
    languageName,
    groupLabel,
    installedGroupPairCodes,
    installedGroupVersionLabel,
    installedGroupTitle,
    groupCatalogAction,
    isGroupDownloading,
    downloadGroup,
    toggleCatalog,
    downloadAll,
    selectPackFile,
    onPackFileSelected,
    removePack,
    removeInstalledGroup,
    swapLanguages,
    runTranslate,
    copyOutput,
});
</script>
