<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="space-y-3">
        <div
            v-if="!listenEnabled"
            class="rounded-xl border border-sem-border bg-sem-surface-muted/80 dark:bg-sem-surface p-3 space-y-2"
        >
            <p class="text-[11px] text-sem-fg-muted leading-snug">{{ $t("map.data_listen_off") }}</p>
            <button
                type="button"
                class="w-full py-2 px-2 text-[10px] font-bold uppercase rounded-lg bg-sem-info hover:bg-sem-action-primary text-sem-action-primary-text"
                @click="$emit('enable-listen')"
            >
                {{ $t("map.data_listen_enable") }}
            </button>
        </div>
        <template v-else>
            <input
                v-model="search"
                type="search"
                class="w-full rounded-lg border border-sem-border bg-sem-surface px-2 py-1.5 text-[12px]"
                :placeholder="$t('map.data_search')"
                @input="reload"
            />
            <p v-if="error" class="text-[11px] text-sem-warning">{{ error }}</p>
            <div v-if="!announces.length && !loading" class="text-[11px] text-sem-fg-muted">
                {{ $t("map.data_empty") }}
            </div>
            <div
                v-for="item in announces"
                :key="item.destination_hash"
                class="rounded-lg border border-sem-border p-2 space-y-1.5"
            >
                <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                        <div class="text-[12px] font-semibold text-sem-fg truncate">
                            {{ item.map_name || $t("map.data_heard_hash") }}
                        </div>
                        <div class="text-[10px] font-mono text-sem-fg-muted truncate">{{ item.destination_hash }}</div>
                        <div class="text-[10px] text-sem-fg-muted">
                            {{ $t("map.data_maps_count", { count: item.map_count || 0 }) }}
                        </div>
                    </div>
                    <button
                        type="button"
                        class="text-[10px] font-semibold text-sem-accent shrink-0 disabled:opacity-40"
                        :disabled="busyHash === item.destination_hash"
                        @click="openCatalog(item)"
                    >
                        {{
                            busyHash === item.destination_hash
                                ? $t("map.data_catalog_loading")
                                : $t("map.data_fetch_catalog")
                        }}
                    </button>
                </div>
                <div v-if="catalogLoaded(item.destination_hash)" class="space-y-1 border-t border-sem-border pt-1">
                    <p v-if="!(catalogs[item.destination_hash] || []).length" class="text-[10px] text-sem-fg-muted">
                        {{ $t("map.data_catalog_empty") }}
                    </p>
                    <div
                        v-for="entry in catalogs[item.destination_hash]"
                        :key="entry.id"
                        class="flex items-center justify-between gap-2"
                    >
                        <div class="min-w-0">
                            <div class="text-[11px] truncate">{{ entry.name }}</div>
                            <div class="text-[9px] text-sem-fg-muted">
                                {{ entry.format }} · {{ formatSize(entry.size) }}
                            </div>
                        </div>
                        <button
                            type="button"
                            class="text-[10px] font-semibold bg-sem-action-primary text-sem-action-primary-text rounded px-2 py-1 disabled:opacity-40"
                            :disabled="busyHash === item.destination_hash + entry.id"
                            @click="addOverlay(item.destination_hash, entry.id)"
                        >
                            {{ $t("map.data_add_overlay") }}
                        </button>
                    </div>
                </div>
            </div>
        </template>
    </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import ToastUtils from "../../../js/ToastUtils";
import GlobalEmitter from "../../../js/GlobalEmitter";
import { onWsEvent, offWsEvent } from "../../../js/registries/wsEventRegistry";
import { apiPath, EMITTER_EVENTS, WS_EVENTS } from "../../../js/constants";
import * as mapApi from "../../../js/api/map.js";
import { useTranslateUi } from "../../../js/localeLoader.js";

defineOptions({ name: "MapDiscoverPanel" });

function errorMessage(t: (key: string) => string, code: string | undefined) {
    if (code === "missing_path") {
        return t("map.data_missing_path");
    }
    if (code === "unavailable" || code === "link_unavailable") {
        return t("map.data_unavailable");
    }
    if (code === "request_failed" || code === "empty_response") {
        return t("map.data_request_failed");
    }
    if (code === "job_timeout") {
        return t("map.data_job_timeout");
    }
    if (code === "invalid_catalog" || code === "invalid_response") {
        return t("map.data_invalid_catalog");
    }
    if (code === "link_failed") {
        return t("map.data_link_failed");
    }
    return t("map.remote_overlays_error");
}

interface HeardAnnounce {
    destination_hash: string;
    [key: string]: unknown;
}

interface CatalogMapEntry {
    id: string;
    name?: string;
    format?: string;
    size?: number;
    [key: string]: unknown;
}

const props = withDefaults(
    defineProps<{
        listenEnabled?: boolean;
    }>(),
    {
        listenEnabled: false,
    }
);

const emit = defineEmits<{
    "overlays-changed": [];
    "enable-listen": [];
}>();

const t = useTranslateUi();

const search = ref("");
const announces = ref<HeardAnnounce[]>([]);
const catalogs = ref<Record<string, CatalogMapEntry[]>>({});
const loading = ref(false);
const error = ref("");
const busyHash = ref("");

let reloadTimer: ReturnType<typeof setTimeout> | null = null;

watch(
    () => props.listenEnabled,
    (enabled) => {
        if (enabled) {
            reload();
        } else {
            announces.value = [];
            catalogs.value = {};
            error.value = "";
        }
    },
    { immediate: true }
);

function onWebsocketReconnected() {
    if (props.listenEnabled) {
        reload();
    }
}

let onAnnounce: ((payload: any) => void) | null = null;

onMounted(() => {
    onAnnounce = (payload) => {
        if (!props.listenEnabled) {
            return;
        }
        const aspect = payload?.announce?.aspect;
        if (aspect === "map-data-v1") {
            reload();
        }
    };
    onWsEvent(WS_EVENTS.ANNOUNCE, onAnnounce);
    GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
});

onBeforeUnmount(() => {
    if (onAnnounce) {
        offWsEvent(WS_EVENTS.ANNOUNCE, onAnnounce);
    }
    GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    if (reloadTimer) {
        clearTimeout(reloadTimer);
    }
});

function catalogLoaded(hash: string) {
    return Object.prototype.hasOwnProperty.call(catalogs.value, hash);
}

function catalogToastKey(hash: string) {
    return `map-catalog-${hash}`;
}

function formatSize(n: unknown) {
    const v = Number(n) || 0;
    if (v < 1024) {
        return `${v} B`;
    }
    return `${(v / 1024).toFixed(1)} KiB`;
}

function reload() {
    if (reloadTimer) {
        clearTimeout(reloadTimer);
    }
    reloadTimer = setTimeout(() => loadHeard(), 200);
}

async function loadHeard() {
    if (!props.listenEnabled) {
        announces.value = [];
        loading.value = false;
        return;
    }
    loading.value = true;
    error.value = "";
    try {
        const response = await mapApi.getDataHeard({
            params: { search: search.value || undefined, limit: 250 },
        });
        announces.value = response.data.announces || [];
    } catch (e: any) {
        error.value = errorMessage(t, e.response?.data?.error);
    } finally {
        loading.value = false;
    }
}

async function openCatalog(item: HeardAnnounce) {
    const hash = item.destination_hash;
    busyHash.value = hash;
    error.value = "";
    const toastKey = catalogToastKey(hash);
    ToastUtils.loading(t("map.data_catalog_loading"), 0, toastKey);
    try {
        const response = await window.api.post(apiPath("/map/data/catalog"), {
            destination_hash: hash,
        });
        const maps = response.data.maps || [];
        catalogs.value = {
            ...catalogs.value,
            [hash]: maps,
        };
        ToastUtils.dismiss(toastKey);
        if (maps.length) {
            ToastUtils.success(t("map.data_catalog_ok", { count: maps.length }));
        } else {
            ToastUtils.info(t("map.data_catalog_empty"));
        }
    } catch (e: any) {
        ToastUtils.dismiss(toastKey);
        const code = e.response?.data?.error;
        error.value = errorMessage(t, code);
        ToastUtils.warning(error.value);
    } finally {
        busyHash.value = "";
    }
}

async function addOverlay(destinationHash: string, mapId: string) {
    busyHash.value = destinationHash + mapId;
    try {
        await window.api.post(apiPath("/map/data/add-overlay"), {
            destination_hash: destinationHash,
            map_id: mapId,
        });
        ToastUtils.success(t("map.remote_overlays_copied"));
        emit("overlays-changed");
    } catch (e: any) {
        const code = e.response?.data?.error;
        const msg = errorMessage(t, code);
        ToastUtils.error(msg);
    } finally {
        busyHash.value = "";
    }
}

defineExpose({ announces, catalogs, loading, error, reload, loadHeard, openCatalog, addOverlay });
</script>
