<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <ToolsPageHeader
            icon="map-marker-path"
            :title="$t('tools.rnpath_trace.title')"
            :description="$t('tools.rnpath_trace.description')"
            accent="blue"
        >
            <template #actions>
                <button
                    v-if="traceResult"
                    class="p-2 text-sem-fg-muted hover:text-sem-info dark:hover:text-sem-info transition-colors shrink-0"
                    title="Refresh Trace"
                    @click="runTrace"
                >
                    <MaterialDesignIcon icon-name="refresh" :class="['size-5', { 'animate-spin': isLoading }]" />
                </button>
            </template>
        </ToolsPageHeader>

        <div class="flex-1 overflow-y-auto min-w-0">
            <div
                class="p-3 sm:p-4 md:p-6 max-w-5xl mx-auto space-y-4 sm:space-y-6 pb-[max(1rem,env(safe-area-inset-bottom))]"
            >
                <!-- main input card -->
                <div class="rounded-lg border border-sem-border bg-sem-surface p-3 sm:p-4 md:p-6">
                    <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                        <div class="relative flex-1 min-w-0">
                            <input
                                v-model="destinationHash"
                                type="text"
                                placeholder="input destination hash"
                                class="w-full pl-4 pr-12 py-3 bg-sem-surface-muted border border-sem-border rounded-lg text-sm md:text-base font-mono focus:ring-2 focus:ring-sem-info/50 focus:border-sem-info outline-hidden transition-all dark:text-white"
                                @keyup.enter="runTrace"
                            />
                            <div
                                class="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none text-sem-fg-muted"
                            >
                                <MaterialDesignIcon icon-name="identifier" class="size-5" />
                            </div>
                        </div>
                        <button
                            type="button"
                            class="w-full sm:w-auto sm:min-w-12 h-12 sm:h-14 px-4 sm:px-0 bg-sem-info hover:bg-sem-info text-white rounded-lg flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50 shrink-0"
                            :disabled="!isValidHash || isLoading"
                            title="Trace Path"
                            @click="runTrace"
                        >
                            <MaterialDesignIcon
                                v-if="!isLoading"
                                icon-name="keyboard-return"
                                class="size-6 sm:size-7"
                            />
                            <MaterialDesignIcon v-else icon-name="loading" class="size-6 animate-spin" />
                            <span class="sm:hidden font-semibold">{{ $t("tools.rnpath_trace.trace") }}</span>
                        </button>
                    </div>
                </div>

                <!-- results area -->
                <div v-if="traceResult || isLoading || error" class="space-y-6">
                    <!-- loading state -->
                    <div
                        v-if="isLoading"
                        class="rounded-lg border border-sem-border bg-sem-surface p-8 sm:p-12 flex flex-col items-center justify-center gap-4"
                    >
                        <div class="relative">
                            <div
                                class="w-12 h-12 border-4 border-sem-info dark:border-sem-info border-t-indigo-600 rounded-full animate-spin"
                            ></div>
                        </div>
                        <div class="text-sm font-medium text-sem-fg-muted">
                            {{ $t("tools.rnpath_trace.tracing") }}
                        </div>
                    </div>

                    <!-- error state -->
                    <div
                        v-else-if="error"
                        class="rounded-lg border border-sem-danger/60 bg-sem-danger/10 p-4 sm:p-6 bg-sem-danger/15 dark:bg-sem-danger/15"
                    >
                        <div class="flex items-start gap-3 text-sem-danger">
                            <MaterialDesignIcon icon-name="alert-circle" class="size-5 md:size-6 shrink-0 mt-0.5" />
                            <div class="space-y-1">
                                <div class="font-bold text-sm md:text-base">Trace Error</div>
                                <div class="text-xs md:text-sm opacity-90 break-all whitespace-pre-wrap font-mono">
                                    {{ error }}
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- success state -->
                    <div
                        v-else-if="traceResult"
                        class="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500"
                    >
                        <!-- compact summary bar -->
                        <div class="rounded-lg border border-sem-border bg-sem-surface p-1 overflow-hidden">
                            <div class="flex flex-wrap items-center divide-x divide-gray-100 dark:divide-zinc-800">
                                <div class="flex-1 min-w-[120px] p-3 md:p-4 flex flex-col items-center text-center">
                                    <div class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest mb-1">
                                        {{ $t("tools.rnpath_trace.total_hops") }}
                                    </div>
                                    <div class="text-xl md:text-2xl font-black text-sem-info dark:text-sem-info">
                                        {{ traceResult.hops }}
                                    </div>
                                </div>
                                <div class="flex-1 min-w-[120px] p-3 md:p-4 flex flex-col items-center text-center">
                                    <div class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest mb-1">
                                        {{ $t("tools.rnpath_trace.interface") }}
                                    </div>
                                    <div class="text-xs md:text-sm font-bold text-sem-fg-secondary truncate max-w-full">
                                        {{ traceResult.interface || "None" }}
                                    </div>
                                </div>
                                <div
                                    class="flex-1 min-w-[120px] p-3 md:p-4 flex flex-col items-center text-center hidden sm:flex"
                                >
                                    <div class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest mb-1">
                                        {{ $t("tools.rnpath_trace.next_hop") }}
                                    </div>
                                    <div
                                        class="text-[10px] md:text-xs font-mono font-bold text-sem-fg-muted truncate max-w-full"
                                    >
                                        {{ traceResult.next_hop || "N/A" }}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- path visualization -->
                        <div class="rounded-lg border border-sem-border bg-sem-surface p-4 sm:p-6 md:p-10 lg:p-16">
                            <!-- Desktop View (Horizontal) -->
                            <div class="hidden md:flex items-start justify-center min-w-fit py-4">
                                <template v-for="(node, idx) in traceResult.path" :key="'d-' + idx">
                                    <!-- node item -->
                                    <div class="flex flex-col items-center group relative w-32 shrink-0">
                                        <div
                                            class="w-14 h-14 rounded-2xl flex items-center justify-center transition-all duration-300 shadow-md group-hover:shadow-sem-action-primary/20 group-hover:scale-110 z-10"
                                            :class="getNodeClass(node)"
                                        >
                                            <MaterialDesignIcon :icon-name="getNodeIcon(node)" class="size-7" />
                                        </div>
                                        <div class="mt-4 text-center px-2 w-full">
                                            <div class="text-[11px] font-bold text-sem-fg truncate">
                                                {{
                                                    node.name ||
                                                    formatHash(node.hash) ||
                                                    (node.type === "unknown"
                                                        ? $t("tools.rnpath_trace.unknown_hops", { count: node.count })
                                                        : "")
                                                }}
                                            </div>
                                            <div
                                                v-if="node.interface"
                                                class="text-[9px] text-sem-info font-mono font-bold mt-0.5 truncate"
                                            >
                                                {{ node.interface }}
                                            </div>
                                        </div>

                                        <!-- tooltip -->
                                        <div
                                            v-if="node.hash"
                                            class="absolute -top-10 left-1/2 -translate-x-1/2 bg-sem-surface text-sem-fg text-[10px] px-2 py-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-all shadow-xl border border-sem-border pointer-events-none font-mono whitespace-nowrap z-20"
                                        >
                                            {{ node.hash }}
                                        </div>
                                    </div>

                                    <!-- connector -->
                                    <div
                                        v-if="idx < traceResult.path.length - 1"
                                        class="flex-1 min-w-[40px] max-w-[100px] mt-7 h-0.5 relative"
                                    >
                                        <div
                                            class="absolute inset-0 bg-sem-info/30"
                                            :class="{
                                                'border-t-2 border-dashed border-sem-info dark:border-sem-info bg-transparent h-0':
                                                    traceResult.path[idx + 1].type === 'unknown' ||
                                                    node.type === 'unknown',
                                            }"
                                        ></div>
                                        <div
                                            v-if="
                                                traceResult.path[idx + 1].type !== 'unknown' && node.type !== 'unknown'
                                            "
                                            class="absolute right-0 -top-1 w-2 h-2 rounded-full bg-sem-info shadow-xs shadow-sem-action-primary/50"
                                        ></div>
                                    </div>
                                </template>
                            </div>

                            <!-- Mobile View (Vertical) -->
                            <div class="md:hidden space-y-0">
                                <template v-for="(node, idx) in traceResult.path" :key="'m-' + idx">
                                    <div class="flex gap-4">
                                        <!-- timeline axis -->
                                        <div class="flex flex-col items-center w-10 shrink-0">
                                            <div
                                                class="w-10 h-10 rounded-xl flex items-center justify-center shadow-md z-10"
                                                :class="getNodeClass(node)"
                                            >
                                                <MaterialDesignIcon :icon-name="getNodeIcon(node)" class="size-5" />
                                            </div>
                                            <div
                                                v-if="idx < traceResult.path.length - 1"
                                                class="w-0.5 flex-1 min-h-[40px] my-1"
                                                :class="
                                                    traceResult.path[idx + 1].type === 'unknown' ||
                                                    node.type === 'unknown'
                                                        ? 'border-l-2 border-dashed border-sem-info dark:border-sem-info'
                                                        : 'bg-sem-info/30'
                                                "
                                            ></div>
                                        </div>

                                        <!-- content -->
                                        <div class="flex-1 pb-6 pt-1 min-w-0">
                                            <div class="font-bold text-sm text-sem-fg truncate">
                                                {{
                                                    node.name ||
                                                    (node.type === "unknown"
                                                        ? $t("tools.rnpath_trace.unknown_hops", { count: node.count })
                                                        : formatHash(node.hash))
                                                }}
                                            </div>
                                            <div
                                                v-if="node.hash"
                                                class="text-[10px] font-mono text-sem-fg-muted mt-0.5 truncate"
                                            >
                                                {{ node.hash }}
                                            </div>
                                            <div
                                                v-if="node.interface"
                                                class="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 bg-sem-info/15 dark:bg-sem-info/15 text-sem-info dark:text-sem-info rounded-sm text-[9px] font-bold uppercase tracking-wider"
                                            >
                                                <MaterialDesignIcon icon-name="router-wireless" class="size-3" />
                                                {{ node.interface }}
                                            </div>
                                        </div>
                                    </div>
                                </template>
                            </div>
                        </div>

                        <!-- action buttons -->
                        <div class="flex flex-col sm:flex-row items-center justify-center gap-3">
                            <button
                                class="w-full sm:w-auto px-6 py-3 bg-sem-info/15 hover:bg-sem-info/15 dark:bg-sem-info/15 dark:hover:bg-sem-info/15 text-sem-info dark:text-sem-info rounded-2xl font-bold transition flex items-center justify-center gap-2 text-sm"
                                @click="pingDestination"
                            >
                                <MaterialDesignIcon icon-name="radar" class="size-5" />
                                {{ $t("tools.rnpath_trace.ping_test") }}
                            </button>
                            <button
                                class="w-full sm:w-auto px-6 py-3 bg-sem-surface border border-sem-border hover:bg-sem-surface-muted text-sem-fg-muted rounded-2xl font-bold transition flex items-center justify-center gap-2 text-sm"
                                @click="copyDestinationHash"
                            >
                                <MaterialDesignIcon icon-name="content-copy" class="size-5" />
                                {{ $t("common.copy_to_clipboard") }}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ToastUtils from "../../js/ToastUtils";
import ToolsPageHeader from "./ToolsPageHeader.vue";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import { useTranslateUi } from "../../js/localeLoader.js";

defineOptions({ name: "RNPathTracePage" });

const t = useTranslateUi();
const route = useRoute();
const router = useRouter();

const destinationHash = ref("");
const isLoading = ref(false);
type TraceNode = {
    type?: string;
    name?: string;
    hash?: string;
    interface?: string;
    count?: number;
};

type TraceResult = {
    path: TraceNode[];
    [key: string]: any;
};

const traceResult = ref<TraceResult | null>(null);
const error = ref<string | null>(null);

const isValidHash = computed(() => /^[0-9a-f]{32}$/i.test(destinationHash.value));

onMounted(() => {
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    if (route.query.hash) {
        destinationHash.value = route.query.hash as string;
        if (isValidHash.value) {
            runTrace();
        }
    }
});

onBeforeUnmount(() => {
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
});

function onIdentitySwitched() {
    destinationHash.value = "";
    traceResult.value = null;
    error.value = null;
    isLoading.value = false;
}

async function runTrace() {
    if (!isValidHash.value) return;

    isLoading.value = true;
    error.value = null;
    traceResult.value = null;

    try {
        const res = await window.api.get(apiPath(`/rnpath/trace/${destinationHash.value}`));
        if (res.data.error) {
            error.value = res.data.error;
        } else {
            traceResult.value = res.data;
        }
    } catch (e: any) {
        console.error(e);
        error.value =
            e.response?.data?.error || e.response?.data?.message || "Failed to communicate with the backend handler.";
    } finally {
        isLoading.value = false;
    }
}

function getNodeClass(node) {
    if (node.type === "local") return "bg-sem-action-primary text-sem-action-primary-text";
    if (node.type === "destination") return "bg-sem-success text-white";
    if (node.type === "unknown")
        return "bg-sem-surface-muted text-gray-400 dark:text-sem-fg-secondary border-2 border-dashed border-sem-border shadow-none";
    return "bg-sem-info text-white";
}

function getNodeIcon(node) {
    if (node.type === "local") return "home";
    if (node.type === "destination") return "flag-variant";
    if (node.type === "unknown") return "dots-horizontal";
    return "router-wireless";
}

function formatHash(hash) {
    if (!hash) return "";
    return hash.substring(0, 8) + "...";
}

function pingDestination() {
    router.push({
        name: "ping",
        query: {
            hash: destinationHash.value,
            autostart: "1",
        },
    });
}

function copyDestinationHash() {
    if (destinationHash.value) {
        navigator.clipboard.writeText(destinationHash.value);
        ToastUtils.success(t("common.copied"));
    }
}

defineExpose({
    destinationHash,
    isLoading,
    traceResult,
    error,
    isValidHash,
    runTrace,
    getNodeClass,
    getNodeIcon,
    formatHash,
    pingDestination,
    copyDestinationHash,
});
</script>
