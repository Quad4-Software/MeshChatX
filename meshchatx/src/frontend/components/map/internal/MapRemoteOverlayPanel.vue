<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="space-y-3 rounded-xl border border-sem-border bg-sem-surface-muted/80 dark:bg-sem-surface p-3">
        <div class="flex items-center justify-between gap-2">
            <span class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest">{{
                $t("map.remote_overlays_title")
            }}</span>
            <button
                type="button"
                class="text-[10px] font-bold uppercase text-sem-accent disabled:opacity-40"
                :disabled="loading || disabled"
                @click="reload"
            >
                {{ $t("map.remote_overlays_reload") }}
            </button>
        </div>

        <div class="grid grid-cols-1 gap-2">
            <label class="text-[10px] text-sem-fg-muted space-y-1">
                <span>{{ $t("map.remote_overlays_kind") }}</span>
                <select
                    v-model="kind"
                    class="w-full rounded-lg border border-sem-border bg-sem-surface px-2 py-1.5 text-[11px] text-sem-fg"
                >
                    <option value="nomadnet_file">NomadNet /file/</option>
                    <option value="rngit_files">RNGit sparse</option>
                </select>
            </label>
            <label class="text-[10px] text-sem-fg-muted space-y-1">
                <span>{{ $t("map.remote_overlays_url") }}</span>
                <input
                    v-model="url"
                    type="text"
                    class="w-full rounded-lg border border-sem-border bg-sem-surface px-2 py-1.5 text-[11px]"
                    :placeholder="kind === 'rngit_files' ? 'rns://hash/group/repo' : 'hash:/file/maps/layer.geojson'"
                />
            </label>
            <label v-if="kind === 'rngit_files'" class="text-[10px] text-sem-fg-muted space-y-1">
                <span>{{ $t("map.remote_overlays_paths") }}</span>
                <textarea
                    v-model="pathsText"
                    rows="3"
                    class="w-full rounded-lg border border-sem-border bg-sem-surface px-2 py-1.5 text-[11px] font-mono"
                    placeholder="maps/layer.geojson"
                />
            </label>
            <label v-if="kind === 'rngit_files'" class="text-[10px] text-sem-fg-muted space-y-1">
                <span>{{ $t("map.remote_overlays_ref") }}</span>
                <input
                    v-model="refName"
                    type="text"
                    class="w-full rounded-lg border border-sem-border bg-sem-surface px-2 py-1.5 text-[11px]"
                    placeholder="HEAD / tag / commit"
                />
            </label>
            <label class="text-[10px] text-sem-fg-muted space-y-1">
                <span>{{ $t("map.remote_overlays_refresh_interval") }}</span>
                <input
                    v-model.number="refreshInterval"
                    type="number"
                    min="0"
                    class="w-full rounded-lg border border-sem-border bg-sem-surface px-2 py-1.5 text-[11px]"
                />
            </label>
            <button
                type="button"
                class="py-2 px-2 text-[10px] font-bold uppercase rounded-lg bg-sem-info hover:bg-sem-action-primary text-sem-action-primary-text disabled:opacity-40"
                :disabled="disabled || importing || !url.trim()"
                @click="importSources"
            >
                {{ importing ? $t("map.remote_overlays_importing") : $t("map.remote_overlays_import") }}
            </button>
            <p v-if="jobPhase" class="text-[9px] text-sem-fg-muted">{{ jobPhase }}</p>
        </div>

        <div v-if="overlays.length" class="space-y-2 border-t border-sem-border pt-2">
            <div
                v-for="overlay in overlays"
                :key="overlay.id"
                class="rounded-lg border border-sem-border bg-sem-surface/60 p-2 space-y-1.5"
            >
                <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                        <div class="text-[11px] font-semibold text-sem-fg truncate">
                            {{ overlay.name }}
                        </div>
                        <div class="text-[9px] text-sem-fg-muted truncate">
                            {{ overlay.kind }} · {{ overlay.status }}
                            <span v-if="overlay.format"> · {{ overlay.format }}</span>
                        </div>
                        <div v-if="overlay.last_error" class="text-[9px] text-sem-danger truncate">
                            {{ overlay.last_error }}
                        </div>
                    </div>
                    <label class="flex items-center gap-1 text-[9px] text-sem-fg-muted shrink-0">
                        <input
                            type="checkbox"
                            :checked="Boolean(overlay.visible)"
                            @change="toggleVisible(overlay, $event.target.checked)"
                        />
                        {{ $t("map.remote_overlays_visible") }}
                    </label>
                </div>
                <div class="flex flex-wrap gap-1">
                    <button
                        type="button"
                        class="px-1.5 py-1 text-[9px] font-bold uppercase rounded bg-sem-surface-muted"
                        :disabled="disabled"
                        @click="refresh(overlay)"
                    >
                        {{ $t("map.remote_overlays_refresh") }}
                    </button>
                    <button
                        type="button"
                        class="px-1.5 py-1 text-[9px] font-bold uppercase rounded bg-sem-surface-muted"
                        :disabled="disabled || overlay.status !== 'ready'"
                        @click="$emit('export-overlay', { id: overlay.id, format: 'geojson' })"
                    >
                        GeoJSON
                    </button>
                    <button
                        type="button"
                        class="px-1.5 py-1 text-[9px] font-bold uppercase rounded bg-sem-surface-muted"
                        :disabled="disabled || overlay.status !== 'ready'"
                        @click="$emit('export-overlay', { id: overlay.id, format: 'kml' })"
                    >
                        KML
                    </button>
                    <button
                        type="button"
                        class="px-1.5 py-1 text-[9px] font-bold uppercase rounded bg-sem-surface-muted"
                        :disabled="disabled || overlay.status !== 'ready'"
                        @click="$emit('export-overlay', { id: overlay.id, format: 'kmz' })"
                    >
                        KMZ
                    </button>
                    <button
                        type="button"
                        class="px-1.5 py-1 text-[9px] font-bold uppercase rounded bg-sem-surface-muted"
                        :disabled="disabled || overlay.status !== 'ready'"
                        @click="$emit('copy-overlay-to-drawings', overlay)"
                    >
                        {{ $t("map.remote_overlays_copy_drawings") }}
                    </button>
                    <button
                        type="button"
                        class="px-1.5 py-1 text-[9px] font-bold uppercase rounded bg-sem-danger/15 text-red-600 dark:bg-sem-danger/15 dark:text-sem-danger"
                        :disabled="disabled"
                        @click="remove(overlay)"
                    >
                        {{ $t("map.remote_overlays_delete") }}
                    </button>
                </div>
            </div>
        </div>
        <p v-else class="text-[9px] text-sem-fg-muted">{{ $t("map.remote_overlays_empty") }}</p>
    </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { apiPath } from "../../../js/constants";

defineOptions({ name: "MapRemoteOverlayPanel" });

interface RemoteOverlay {
    id: string;
    [key: string]: unknown;
}

withDefaults(
    defineProps<{
        disabled?: boolean;
    }>(),
    {
        disabled: false,
    }
);

const emit = defineEmits<{
    "overlays-changed": [overlays: RemoteOverlay[]];
    "export-overlay": [overlay: RemoteOverlay];
    "copy-overlay-to-drawings": [overlay: RemoteOverlay];
    error: [error: unknown];
}>();

const kind = ref("nomadnet_file");
const url = ref("");
const pathsText = ref("");
const refName = ref("HEAD");
const refreshInterval = ref(0);
const overlays = ref<RemoteOverlay[]>([]);
const loading = ref(false);
const importing = ref(false);
const jobPhase = ref("");
const jobGeneration = ref(0);

let pollTimer: ReturnType<typeof setInterval> | null = null;
const activeJobId = ref<string | null>(null);

function clearPoll() {
    if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
    }
}

async function reload() {
    loading.value = true;
    try {
        const res = await window.api.get(apiPath("/map/overlays"));
        overlays.value = res?.overlays || [];
        emit("overlays-changed", overlays.value);
    } catch (e) {
        emit("error", e);
    } finally {
        loading.value = false;
    }
}

async function importSources() {
    const body: {
        kind: string;
        url: string;
        refresh_interval_seconds: number;
        ref?: string;
        paths?: string[];
    } = {
        kind: kind.value,
        url: url.value.trim(),
        refresh_interval_seconds: Number(refreshInterval.value) || 0,
    };
    if (kind.value === "rngit_files") {
        body.ref = refName.value || "HEAD";
        body.paths = pathsText.value
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean);
    }
    importing.value = true;
    jobPhase.value = "queued";
    try {
        const res = await window.api.post(apiPath("/map/overlays"), body);
        overlays.value = res?.overlays || overlays.value;
        emit("overlays-changed", overlays.value);
        if (res?.job_id) {
            watchJob(res.job_id);
        }
    } catch (e) {
        emit("error", e);
        importing.value = false;
        jobPhase.value = "";
    }
}

function watchJob(jobId: string) {
    clearPoll();
    activeJobId.value = jobId;
    const gen = ++jobGeneration.value;
    pollTimer = setInterval(async () => {
        if (gen !== jobGeneration.value) {
            return;
        }
        try {
            const job = await window.api.get(apiPath(`/map/overlays/jobs/${jobId}`));
            if (gen !== jobGeneration.value) {
                return;
            }
            jobPhase.value = job?.phase || job?.status || "";
            if (job?.status === "success" || job?.status === "error" || job?.status === "cancelled") {
                clearPoll();
                importing.value = false;
                await reload();
                if (job.status !== "success") {
                    emit("error", job.error || job.status);
                }
            }
        } catch (e) {
            clearPoll();
            importing.value = false;
            emit("error", e);
        }
    }, 1000);
}

async function refresh(overlay: RemoteOverlay) {
    try {
        const res = await window.api.post(apiPath(`/map/overlays/${overlay.id}/refresh`), {});
        if (res?.job_id) {
            importing.value = true;
            watchJob(res.job_id);
        }
    } catch (e) {
        emit("error", e);
    }
}

async function toggleVisible(overlay: RemoteOverlay, visible: boolean) {
    try {
        await window.api.patch(apiPath(`/map/overlays/${overlay.id}`), { visible: Boolean(visible) });
        await reload();
    } catch (e) {
        emit("error", e);
    }
}

async function remove(overlay: RemoteOverlay) {
    try {
        await window.api.delete(apiPath(`/map/overlays/${overlay.id}`));
        await reload();
    } catch (e) {
        emit("error", e);
    }
}

onMounted(() => {
    reload();
});

onBeforeUnmount(() => {
    clearPoll();
});

defineExpose({
    kind,
    url,
    pathsText,
    refName,
    refreshInterval,
    overlays,
    loading,
    importing,
    jobPhase,
    jobGeneration,
    activeJobId,
    reload,
    importSources,
    watchJob,
    refresh,
    toggleVisible,
    remove,
});
</script>
