<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="space-y-3 rounded-xl border border-sem-border bg-sem-surface-muted/80 dark:bg-sem-surface p-3">
        <div class="flex items-center justify-between gap-2">
            <span class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest">{{
                $t("map.vector_exchange_title")
            }}</span>
        </div>
        <label class="flex items-center gap-2 text-[10px] text-sem-fg-muted cursor-pointer select-none">
            <input v-model="mergeImport" type="checkbox" class="rounded-sm border-sem-border dark:border-sem-border" />
            {{ $t("map.vector_exchange_merge") }}
        </label>
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <button
                type="button"
                class="py-2 px-2 text-[10px] font-bold uppercase rounded-lg bg-sem-surface border border-sem-border text-sem-fg hover:bg-sem-surface-muted disabled:opacity-40"
                :disabled="disabled"
                @click="triggerGeoJsonPick"
            >
                {{ $t("map.vector_import_geojson") }}
            </button>
            <button
                type="button"
                class="py-2 px-2 text-[10px] font-bold uppercase rounded-lg bg-sem-surface border border-sem-border text-sem-fg hover:bg-sem-surface-muted disabled:opacity-40"
                :disabled="disabled"
                @click="triggerKmlPick"
            >
                {{ $t("map.vector_import_kml") }}
            </button>
            <button
                type="button"
                class="py-2 px-2 text-[10px] font-bold uppercase rounded-lg bg-sem-surface border border-sem-border text-sem-fg hover:bg-sem-surface-muted disabled:opacity-40"
                :disabled="disabled"
                @click="triggerKmzPick"
            >
                {{ $t("map.vector_import_kmz") }}
            </button>
            <button
                type="button"
                class="py-2 px-2 text-[10px] font-bold uppercase rounded-lg bg-sem-surface border border-sem-border text-sem-fg hover:bg-sem-surface-muted disabled:opacity-40"
                :disabled="disabled"
                @click="triggerGpxPick"
            >
                {{ $t("map.vector_import_gpx") }}
            </button>
            <button
                type="button"
                class="flex items-center justify-center px-2 py-2 bg-sem-info hover:bg-sem-action-primary text-sem-action-primary-text rounded-lg transition-all text-[10px] font-bold uppercase tracking-tight shadow-xs active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                :disabled="disabled || !hasFeatures"
                @click="$emit('export-geojson')"
            >
                {{ $t("map.vector_export_geojson") }}
            </button>
            <button
                type="button"
                class="flex items-center justify-center px-2 py-2 bg-sem-info hover:bg-sem-action-primary text-sem-action-primary-text rounded-lg transition-all text-[10px] font-bold uppercase tracking-tight shadow-xs active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                :disabled="disabled || !hasFeatures"
                @click="$emit('export-kml')"
            >
                {{ $t("map.vector_export_kml") }}
            </button>
            <button
                type="button"
                class="flex items-center justify-center px-2 py-2 bg-sem-info hover:bg-sem-action-primary text-sem-action-primary-text rounded-lg transition-all text-[10px] font-bold uppercase tracking-tight shadow-xs active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                :disabled="disabled || !hasFeatures"
                @click="$emit('export-kmz')"
            >
                {{ $t("map.vector_export_kmz") }}
            </button>
            <button
                type="button"
                class="flex items-center justify-center px-2 py-2 bg-sem-info hover:bg-sem-action-primary text-sem-action-primary-text rounded-lg transition-all text-[10px] font-bold uppercase tracking-tight shadow-xs active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
                :disabled="disabled || !hasFeatures"
                @click="$emit('export-gpx')"
            >
                {{ $t("map.vector_export_gpx") }}
            </button>
        </div>
        <p class="text-[9px] text-sem-fg-muted leading-snug">
            {{ $t("map.vector_exchange_hint") }}
        </p>
        <input
            ref="geojsonInput"
            type="file"
            accept=".geojson,.json,application/geo+json,application/json"
            class="hidden"
            @change="onGeojsonFile"
        />
        <input
            ref="kmlInput"
            type="file"
            accept=".kml,.xml,text/xml,application/vnd.google-earth.kml+xml"
            class="hidden"
            @change="onKmlFile"
        />
        <input
            ref="kmzInput"
            type="file"
            accept=".kmz,application/vnd.google-earth.kmz,application/zip"
            class="hidden"
            @change="onKmzFile"
        />
        <input
            ref="gpxInput"
            type="file"
            accept=".gpx,application/gpx+xml,application/xml,text/xml"
            class="hidden"
            @change="onGpxFile"
        />
    </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { readGeoJsonToFeatures } from "../../../js/mapExchange/geoJsonCodec.js";
import { readKmlToFeatures } from "../../../js/mapExchange/kmlCodec.js";
import { readKmzToFeatures } from "../../../js/mapExchange/kmzCodec.js";
import { readGpxToFeatures } from "../../../js/mapExchange/gpxCodec.js";

defineOptions({ name: "MapVectorExchangePanel" });

withDefaults(
    defineProps<{
        disabled?: boolean;
        hasFeatures?: boolean;
    }>(),
    {
        disabled: false,
        hasFeatures: false,
    }
);

const emit = defineEmits<{
    "import-features": [payload: { features: unknown[]; merge: boolean }];
    "export-geojson": [];
    "export-kml": [];
    "export-kmz": [];
    "export-gpx": [];
    "import-error": [error: unknown];
}>();

const mergeImport = ref(true);
const geojsonInput = ref<HTMLInputElement | null>(null);
const kmlInput = ref<HTMLInputElement | null>(null);
const kmzInput = ref<HTMLInputElement | null>(null);
const gpxInput = ref<HTMLInputElement | null>(null);

function triggerGeoJsonPick() {
    geojsonInput.value?.click();
}

function triggerKmlPick() {
    kmlInput.value?.click();
}

function triggerKmzPick() {
    kmzInput.value?.click();
}

function triggerGpxPick() {
    gpxInput.value?.click();
}

function readFileText(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || ""));
        r.onerror = () => reject(new Error("read failed"));
        r.readAsText(file);
    });
}

function readFileArrayBuffer(file: File): Promise<ArrayBuffer> {
    return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result as ArrayBuffer);
        r.onerror = () => reject(new Error("read failed"));
        r.readAsArrayBuffer(file);
    });
}

function pickedFile(ev: Event): File | null {
    const input = ev.target as HTMLInputElement;
    const file = input.files && input.files[0];
    input.value = "";
    return file || null;
}

async function onGeojsonFile(ev: Event) {
    const file = pickedFile(ev);
    if (!file) {
        return;
    }
    try {
        const text = await readFileText(file);
        const features = readGeoJsonToFeatures(text, "EPSG:3857");
        emit("import-features", { features, merge: mergeImport.value });
    } catch (e) {
        console.error(e);
        emit("import-error", e);
    }
}

async function onKmlFile(ev: Event) {
    const file = pickedFile(ev);
    if (!file) {
        return;
    }
    try {
        const text = await readFileText(file);
        const features = readKmlToFeatures(text, "EPSG:3857");
        emit("import-features", { features, merge: mergeImport.value });
    } catch (e) {
        console.error(e);
        emit("import-error", e);
    }
}

async function onKmzFile(ev: Event) {
    const file = pickedFile(ev);
    if (!file) {
        return;
    }
    try {
        const buf = await readFileArrayBuffer(file);
        const features = await readKmzToFeatures(buf, "EPSG:3857");
        emit("import-features", { features, merge: mergeImport.value });
    } catch (e) {
        console.error(e);
        emit("import-error", e);
    }
}

async function onGpxFile(ev: Event) {
    const file = pickedFile(ev);
    if (!file) {
        return;
    }
    try {
        const text = await readFileText(file);
        const features = readGpxToFeatures(text, "EPSG:3857");
        emit("import-features", { features, merge: mergeImport.value });
    } catch (e) {
        console.error(e);
        emit("import-error", e);
    }
}

defineExpose({ mergeImport });
</script>
