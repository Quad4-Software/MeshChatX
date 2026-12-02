<template>
    <div class="flex flex-col gap-4">
        <div class="flex flex-wrap items-center gap-2">
            <button
                type="button"
                class="rounded-xl bg-sem-action-primary hover:bg-sem-action-primary-hover text-sem-action-primary-text px-3 py-1.5 text-sm font-medium flex items-center gap-1"
                @click="openCreatePack"
            >
                <MaterialDesignIcon icon-name="folder-plus-outline" class="size-4" />
                {{ $t("sticker_packs.create") }}
            </button>
            <button
                type="button"
                class="rounded-xl border border-sem-border dark:border-sem-border px-3 py-1.5 text-sm hover:border-sem-success flex items-center gap-1"
                @click="triggerInstallInput"
            >
                <MaterialDesignIcon icon-name="package-down" class="size-4" />
                {{ $t("sticker_packs.install_from_file") }}
            </button>
            <input
                ref="installFileInput"
                type="file"
                accept=".json,application/json"
                class="hidden"
                @change="onInstallFile"
            />
        </div>

        <div v-if="packs.length === 0" class="text-sm text-sem-fg-muted">
            {{ $t("sticker_packs.empty") }}
        </div>

        <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div
                v-for="pack in packs"
                :key="pack.id"
                class="rounded-xl border border-sem-border p-3 bg-white/60 dark:bg-sem-surface/80 flex flex-col gap-2"
            >
                <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                        <div class="font-semibold text-sem-fg truncate">
                            {{ pack.title }}
                        </div>
                        <div class="text-xs text-sem-fg-muted">
                            {{
                                $t("sticker_packs.count_label", {
                                    count: pack.sticker_count,
                                })
                            }}
                            &middot;
                            {{ $t(`sticker_packs.type_${pack.pack_type}`) }}
                        </div>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                        <button
                            type="button"
                            class="rounded-lg p-1.5 hover:bg-sem-surface-muted hover:bg-sem-surface-muted text-sem-fg-muted"
                            :title="$t('sticker_packs.export')"
                            @click="exportPack(pack)"
                        >
                            <MaterialDesignIcon icon-name="export" class="size-4" />
                        </button>
                        <button
                            type="button"
                            class="rounded-lg p-1.5 hover:bg-sem-danger/15 dark:hover:bg-red-950/30 text-sem-danger"
                            :title="$t('sticker_packs.delete')"
                            @click="deletePack(pack)"
                        >
                            <MaterialDesignIcon icon-name="trash-can-outline" class="size-4" />
                        </button>
                    </div>
                </div>
                <div v-if="pack.stickers && pack.stickers.length > 0" class="grid grid-cols-6 gap-1.5 mt-1">
                    <StickerView
                        v-for="s in pack.stickers.slice(0, 12)"
                        :key="s.id"
                        :src="stickerImageUrl(s.id)"
                        :image-type="s.image_type"
                        size="xs"
                        class="rounded-sm border border-sem-border bg-sem-surface-muted"
                    />
                </div>
                <div v-else class="text-xs text-sem-fg-muted italic mt-1">
                    {{ $t("sticker_packs.empty_pack") }}
                </div>
            </div>
        </div>

        <div
            v-if="createOpen"
            class="fixed inset-0 z-150 flex items-center justify-center bg-black/60 p-4"
            @click.self="createOpen = false"
        >
            <div class="w-full max-w-md rounded-2xl bg-sem-surface shadow-2xl border border-sem-border">
                <header class="px-4 py-3 border-b border-sem-border font-semibold">
                    {{ $t("sticker_packs.create_title") }}
                </header>
                <div class="p-4 flex flex-col gap-3">
                    <input
                        v-model="newPackTitle"
                        type="text"
                        class="rounded-lg border border-sem-border dark:border-sem-border px-2 py-1.5 bg-sem-surface"
                        :placeholder="$t('sticker_packs.field_title')"
                        maxlength="80"
                    />
                    <input
                        v-model="newPackShortName"
                        type="text"
                        class="rounded-lg border border-sem-border dark:border-sem-border px-2 py-1.5 bg-sem-surface"
                        :placeholder="$t('sticker_packs.field_short_name')"
                        maxlength="32"
                    />
                    <textarea
                        v-model="newPackDescription"
                        class="rounded-lg border border-sem-border dark:border-sem-border px-2 py-1.5 bg-sem-surface"
                        :placeholder="$t('sticker_packs.field_description')"
                        rows="2"
                        maxlength="280"
                    />
                    <select
                        v-model="newPackType"
                        class="rounded-lg border border-sem-border dark:border-sem-border px-2 py-1.5 bg-sem-surface text-sem-fg"
                    >
                        <option value="static">{{ $t("sticker_packs.type_static") }}</option>
                        <option value="animated">{{ $t("sticker_packs.type_animated") }}</option>
                        <option value="video">{{ $t("sticker_packs.type_video") }}</option>
                        <option value="mixed">{{ $t("sticker_packs.type_mixed") }}</option>
                    </select>
                    <label class="flex items-center gap-2 text-sm">
                        <input v-model="newPackStrict" type="checkbox" />
                        {{ $t("sticker_packs.strict_label") }}
                    </label>
                </div>
                <footer
                    class="flex items-center justify-end gap-2 px-4 py-3 border-t border-sem-border bg-sem-surface-muted/50"
                >
                    <button
                        type="button"
                        class="rounded-lg border border-sem-border dark:border-sem-border px-3 py-1.5 text-sm"
                        @click="createOpen = false"
                    >
                        {{ $t("common.cancel") }}
                    </button>
                    <button
                        type="button"
                        class="rounded-lg bg-sem-action-primary hover:bg-sem-action-primary-hover text-sem-action-primary-text px-3 py-1.5 text-sm"
                        :disabled="!newPackTitle"
                        @click="confirmCreatePack"
                    >
                        {{ $t("sticker_packs.create") }}
                    </button>
                </footer>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import StickerView from "./StickerView.vue";
import ToastUtils from "../../js/ToastUtils.js";
import DialogUtils from "../../js/DialogUtils.js";
import { apiPath } from "../../js/constants";
import { useTranslateUi } from "../../js/localeLoader.js";

defineOptions({ name: "StickerPacksManager" });

const t = useTranslateUi();
const packs = ref<any[]>([]);
const createOpen = ref(false);
const newPackTitle = ref("");
const newPackShortName = ref("");
const newPackDescription = ref("");
const newPackType = ref("mixed");
const newPackStrict = ref(true);
const installFileInput = ref<HTMLInputElement | null>(null);

async function loadPacks() {
    try {
        const r = await window.api.get(apiPath("/sticker-packs"));
        packs.value = r.data?.packs || [];
    } catch (e) {
        console.error(e);
        packs.value = [];
        ToastUtils.error(t("app.sync_error_generic"));
    }
}

function stickerImageUrl(id) {
    return apiPath(`/stickers/${id}/image`);
}

function openCreatePack() {
    newPackTitle.value = "";
    newPackShortName.value = "";
    newPackDescription.value = "";
    newPackType.value = "mixed";
    newPackStrict.value = true;
    createOpen.value = true;
}

async function confirmCreatePack() {
    try {
        await window.api.post(apiPath("/sticker-packs"), {
            title: newPackTitle.value,
            short_name: newPackShortName.value || null,
            description: newPackDescription.value || null,
            pack_type: newPackType.value,
            is_strict: newPackStrict.value,
        });
        createOpen.value = false;
        ToastUtils.success(t("sticker_packs.created"));
        await loadPacks();
    } catch (e) {
        const err = e?.response?.data?.error || "create_failed";
        ToastUtils.error(`${t("sticker_packs.create_failed")}: ${err}`);
    }
}

async function exportPack(pack) {
    try {
        const r = await window.api.get(apiPath(`/sticker-packs/${pack.id}/export`));
        const blob = new Blob([JSON.stringify(r.data, null, 2)], {
            type: "application/json",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        const safe = (pack.short_name || pack.title || "pack").toLowerCase().replace(/[^a-z0-9_-]+/g, "_") || "pack";
        a.href = url;
        a.download = `${safe}.meshchatxpack.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        ToastUtils.success(t("sticker_packs.exported"));
    } catch (e) {
        console.error(e);
        ToastUtils.error(t("sticker_packs.export_failed"));
    }
}

async function deletePack(pack) {
    const confirmed = await DialogUtils.confirm(t("sticker_packs.confirm_delete", { title: pack.title }));
    if (!confirmed) return;
    try {
        await window.api.delete(apiPath(`/sticker-packs/${pack.id}`));
        ToastUtils.success(t("sticker_packs.deleted"));
        await loadPacks();
    } catch (e) {
        console.error(e);
        ToastUtils.error(t("sticker_packs.delete_failed"));
    }
}

function triggerInstallInput() {
    installFileInput.value?.click();
}

async function onInstallFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
        const text = await file.text();
        const doc = JSON.parse(text);
        const r = await window.api.post(apiPath("/sticker-packs/install"), {
            ...doc,
            replace_duplicates: false,
        });
        const data = r.data || {};
        ToastUtils.success(
            t("sticker_packs.installed", {
                imported: data.imported || 0,
            })
        );
        await loadPacks();
    } catch (e) {
        const err = e?.response?.data?.error || "install_failed";
        ToastUtils.error(`${t("sticker_packs.install_failed")}: ${err}`);
    }
}

onMounted(() => {
    loadPacks();
});

defineExpose({
    packs,
    createOpen,
    newPackTitle,
    newPackShortName,
    newPackDescription,
    newPackType,
    newPackStrict,
    loadPacks,
    stickerImageUrl,
    openCreatePack,
    confirmCreatePack,
    exportPack,
    deletePack,
    triggerInstallInput,
    onInstallFile,
});
</script>
