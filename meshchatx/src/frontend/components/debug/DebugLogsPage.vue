<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <ToolsPageHeader icon="console" :title="$t('debug.title')" :description="$t('debug.description')" accent="zinc">
            <template #actions>
                <button type="button" class="secondary-chip px-4 py-2 text-sm" @click="refreshActive">
                    <MaterialDesignIcon icon-name="refresh" class="w-4 h-4" />
                    Refresh
                </button>
                <button type="button" class="primary-chip px-4 py-2 text-sm" @click="copyActive">
                    <MaterialDesignIcon icon-name="content-copy" class="w-4 h-4" />
                    Copy All
                </button>
            </template>
        </ToolsPageHeader>
        <div
            class="flex-1 overflow-y-auto flex flex-col w-full px-3 sm:px-4 md:px-5 lg:px-8 py-3 sm:py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
            <div class="fused-panel flex flex-col flex-1 w-full max-w-6xl mx-auto min-h-0">
                <div class="fused-section space-y-4">
                    <div
                        class="flex flex-nowrap sm:flex-wrap gap-2 border-b border-sem-border pb-2 overflow-x-auto overscroll-x-contain -mx-4 px-4 sm:mx-0 sm:px-0 no-scrollbar"
                    >
                        <button
                            type="button"
                            class="shrink-0 px-4 py-2 text-sm rounded-md transition-colors"
                            :class="
                                activeTab === 'logs'
                                    ? 'bg-sem-action-primary text-sem-action-primary-text'
                                    : 'bg-sem-surface-muted text-sem-fg-secondary hover:bg-sem-surface-raised'
                            "
                            @click="switchTab('logs')"
                        >
                            {{ $t("debug.tab_logs") }}
                        </button>
                        <button
                            type="button"
                            class="shrink-0 px-4 py-2 text-sm rounded-md transition-colors"
                            :class="
                                activeTab === 'access'
                                    ? 'bg-sem-action-primary text-sem-action-primary-text'
                                    : 'bg-sem-surface-muted text-sem-fg-secondary hover:bg-sem-surface-raised'
                            "
                            @click="switchTab('access')"
                        >
                            {{ $t("debug.tab_access_attempts") }}
                        </button>
                    </div>

                    <div
                        v-if="activeTab === 'logs'"
                        class="flex flex-wrap gap-3 items-center bg-sem-surface/60 p-3 rounded-lg border border-sem-border"
                    >
                        <div class="flex-1 min-w-[200px]">
                            <SearchInput
                                v-model="search"
                                compact
                                :placeholder="$t('debug.search_logs_placeholder')"
                                @input="debouncedSearch"
                            />
                        </div>

                        <select
                            v-model="level"
                            class="block pl-3 pr-10 py-2 text-base border-sem-border focus:outline-hidden focus:ring-sem-focus focus:border-sem-focus-border sm:text-sm rounded-md bg-sem-surface text-sem-fg"
                            @change="refreshLogs"
                        >
                            <option value="">{{ $t("debug.level_all") }}</option>
                            <option value="DEBUG">Debug</option>
                            <option value="INFO">Info</option>
                            <option value="WARNING">Warning</option>
                            <option value="ERROR">Error</option>
                            <option value="CRITICAL">Critical</option>
                        </select>

                        <label class="inline-flex items-center cursor-pointer">
                            <input
                                v-model="is_anomaly"
                                type="checkbox"
                                class="form-checkbox h-4 w-4 text-sem-accent transition duration-150 ease-in-out"
                                @change="refreshLogs"
                            />
                            <span class="ml-2 text-sm text-sem-fg-secondary">{{ $t("debug.anomalies_only") }}</span>
                        </label>
                    </div>

                    <div
                        v-else
                        class="flex flex-wrap gap-3 items-center bg-sem-surface/60 p-3 rounded-lg border border-sem-border"
                    >
                        <div class="flex-1 min-w-[200px]">
                            <SearchInput
                                v-model="accessSearch"
                                compact
                                :placeholder="$t('debug.search_access_placeholder')"
                                @input="debouncedAccessSearch"
                            />
                        </div>
                        <select
                            v-model="accessOutcome"
                            class="block pl-3 pr-10 py-2 text-base border-sem-border focus:outline-hidden focus:ring-sem-focus focus:border-sem-focus-border sm:text-sm rounded-md bg-sem-surface text-sem-fg"
                            @change="refreshAccessAttempts"
                        >
                            <option value="">{{ $t("debug.outcome_all") }}</option>
                            <option value="success">success</option>
                            <option value="failed_password">failed_password</option>
                            <option value="rate_limited">rate_limited</option>
                            <option value="lockout">lockout</option>
                            <option value="invalid_json">invalid_json</option>
                            <option value="auth_not_setup">auth_not_setup</option>
                            <option value="password_required">password_required</option>
                            <option value="weak_password">weak_password</option>
                            <option value="setup_already_done">setup_already_done</option>
                        </select>
                    </div>
                </div>

                <div class="fused-section p-0 flex-1 flex flex-col min-h-0 overflow-hidden">
                    <div
                        v-if="activeTab === 'logs'"
                        class="debug-log-scroll flex-1 overflow-auto p-2 sm:p-4 font-mono text-[9px] sm:text-[10px] md:text-xs max-sm:leading-snug sm:leading-snug md:leading-relaxed select-text touch-pan-x bg-sem-surface min-h-0"
                    >
                        <div
                            v-if="logs.length === 0"
                            class="text-sem-fg-muted italic text-center py-10 text-sm sm:text-base"
                        >
                            {{ loading ? $t("debug.loading_logs") : $t("debug.no_logs") }}
                        </div>
                        <div
                            v-for="(log, index) in logs"
                            :key="index"
                            class="debug-log-row border-b border-sem-border/50 py-1 sm:py-1.5 flex gap-1.5 sm:gap-3 max-sm:flex-nowrap max-sm:min-w-max hover:bg-sem-surface-muted cursor-copy"
                            :class="{ 'bg-sem-danger/10': log.is_anomaly }"
                            title="Tap to copy this log entry"
                            @click="copyLogLine(log)"
                        >
                            <span class="text-sem-fg-muted shrink-0 max-sm:text-[8px]">{{
                                formatTime(log.timestamp)
                            }}</span>
                            <span
                                :class="levelClass(log.level)"
                                class="w-11 sm:w-12 shrink-0 font-bold uppercase max-sm:text-[8px] max-sm:tracking-tight"
                                >{{ log.level }}</span
                            >
                            <span
                                class="text-sem-info shrink-0 w-[4.5rem] sm:w-24 overflow-hidden text-ellipsis italic max-sm:text-[8px]"
                                >[{{ log.module }}]</span
                            >
                            <span class="text-sem-fg flex-1 max-sm:whitespace-nowrap sm:wrap-break-word">
                                {{ log.message }}
                                <span
                                    v-if="log.is_anomaly"
                                    class="ml-2 inline-flex items-center px-1.5 py-0.5 rounded-full text-[8px] font-medium bg-sem-surface border border-sem-danger/40 text-sem-danger uppercase"
                                >
                                    <MaterialDesignIcon icon-name="alert-circle" class="w-2.5 h-2.5 mr-1" />
                                    {{ log.anomaly_type || "anomaly" }}
                                </span>
                            </span>
                        </div>
                    </div>

                    <div
                        v-else
                        class="debug-log-scroll flex-1 overflow-auto p-2 sm:p-4 font-mono text-[9px] sm:text-[10px] md:text-xs max-sm:leading-snug sm:leading-snug md:leading-relaxed select-text touch-pan-x bg-sem-surface min-h-0"
                    >
                        <div
                            v-if="accessAttempts.length === 0"
                            class="text-sem-fg-muted italic text-center py-10 text-sm sm:text-base"
                        >
                            {{ accessLoading ? $t("debug.loading_access") : $t("debug.no_access") }}
                        </div>
                        <div
                            v-for="row in accessAttempts"
                            :key="row.id"
                            class="border-b border-sem-border/50 py-1.5 sm:py-2 flex flex-col gap-0.5 sm:gap-1 hover:bg-sem-surface-muted cursor-copy"
                            title="Tap to copy this access entry"
                            @click="copyAccessLine(row)"
                        >
                            <div
                                class="flex flex-wrap gap-x-2 gap-y-0.5 sm:gap-x-3 sm:gap-y-1 items-center max-sm:text-[9px]"
                            >
                                <span class="text-sem-fg-muted shrink-0">{{ formatTime(row.created_at) }}</span>
                                <span class="text-sem-warning font-semibold">{{ row.outcome }}</span>
                                <span class="text-sem-info max-sm:break-all sm:min-w-0"
                                    >{{ row.method }} {{ row.path }}</span
                                >
                            </div>
                            <div class="text-sem-fg-secondary break-all pl-0 max-sm:text-[8px]">
                                <span class="text-sem-fg-muted">IP</span> {{ row.client_ip }}
                            </div>
                            <div class="text-sem-fg-muted break-all max-sm:text-[8px]">
                                <span class="text-sem-fg-muted">UA</span> {{ row.user_agent || "-" }}
                            </div>
                            <div v-if="row.detail" class="text-sem-fg-muted max-sm:text-[8px] sm:text-[10px]">
                                {{ row.detail }}
                            </div>
                        </div>
                    </div>

                    <div
                        class="px-4 py-3 flex items-center justify-between border-t border-sem-border bg-sem-surface-muted/50"
                    >
                        <div class="flex-1 flex justify-between sm:hidden">
                            <button
                                class="relative inline-flex items-center px-4 py-2 border border-sem-border text-sm font-medium rounded-md text-sem-fg bg-sem-surface hover:bg-sem-surface-muted disabled:opacity-50"
                                :disabled="listOffset === 0"
                                @click="prevPage"
                            >
                                Previous
                            </button>
                            <button
                                class="ml-3 relative inline-flex items-center px-4 py-2 border border-sem-border text-sm font-medium rounded-md text-sem-fg bg-sem-surface hover:bg-sem-surface-muted disabled:opacity-50"
                                :disabled="listOffset + limit >= listTotal"
                                @click="nextPage"
                            >
                                Next
                            </button>
                        </div>
                        <div class="hidden sm:flex-1 sm:flex sm:items-center sm:justify-between">
                            <div>
                                <p class="text-sm text-sem-fg-muted font-mono">
                                    Showing
                                    <span class="font-bold">{{ listTotal === 0 ? 0 : listOffset + 1 }}</span>
                                    to
                                    <span class="font-bold">{{ Math.min(listOffset + limit, listTotal) }}</span>
                                    of
                                    <span class="font-bold">{{ listTotal }}</span>
                                    results
                                </p>
                            </div>
                            <div class="flex gap-2">
                                <button
                                    class="secondary-chip px-3 py-1 text-xs disabled:opacity-50"
                                    :disabled="listOffset === 0"
                                    @click="prevPage"
                                >
                                    <MaterialDesignIcon icon-name="chevron-left" class="w-4 h-4" />
                                    Previous
                                </button>
                                <button
                                    class="secondary-chip px-3 py-1 text-xs disabled:opacity-50"
                                    :disabled="listOffset + limit >= listTotal"
                                    @click="nextPage"
                                >
                                    Next
                                    <MaterialDesignIcon icon-name="chevron-right" class="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useTranslateUi } from "../../js/localeLoader.js";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SearchInput from "../SearchInput.vue";
import ToastUtils from "../../js/ToastUtils";
import * as debugApi from "../../js/api/debug.js";
import ToolsPageHeader from "../tools/ToolsPageHeader.vue";
import { documentIsHidden, noteVisibilityEdge, takeVisibleResume } from "../../js/idlePower.js";
import GlobalEmitter from "../../js/GlobalEmitter";
import { EMITTER_EVENTS } from "../../js/constants";

defineOptions({ name: "DebugLogsPage" });

const t = useTranslateUi();

const activeTab = ref("logs");
const logs = ref([]);
const total = ref(0);
const limit = ref(100);
const offset = ref(0);
const search = ref("");
const level = ref("");
const is_anomaly = ref(false);
const loading = ref(false);
let updateInterval = null;
let searchTimeout = null;
const accessAttempts = ref([]);
const accessTotal = ref(0);
const accessOffset = ref(0);
const accessSearch = ref("");
const accessOutcome = ref("");
const accessLoading = ref(false);
let accessSearchTimeout = null;
let logsLoadSeq = 0;
let accessLoadSeq = 0;
let _debugLogsVis = { hidden: false };
let _debugLogsResume = { last: null };
let _debugLogsVisibilityHandler = null;

const listOffset = computed(() => (activeTab.value === "logs" ? offset.value : accessOffset.value));

const listTotal = computed(() => (activeTab.value === "logs" ? total.value : accessTotal.value));

function switchTab(tab) {
    activeTab.value = tab;
    if (tab === "access" && accessAttempts.value.length === 0 && !accessLoading.value) {
        refreshAccessAttempts();
    }
}

function refreshActive() {
    if (activeTab.value === "logs") refreshLogs();
    else refreshAccessAttempts();
}

async function refreshLogs(silent = false) {
    const seq = ++logsLoadSeq;
    if (!silent) loading.value = true;
    try {
        const params = {
            limit: limit.value,
            offset: offset.value,
            search: search.value || undefined,
            level: level.value || undefined,
            is_anomaly: is_anomaly.value ? true : undefined,
        };
        const response = await debugApi.listLogs({ params });
        if (seq !== logsLoadSeq) {
            return;
        }
        logs.value = response.data.logs;
        total.value = response.data.total;
    } catch (e) {
        if (seq !== logsLoadSeq) {
            return;
        }
        console.log("Failed to fetch logs", e);
        if (!silent) ToastUtils.error(t("debug.failed_fetch_logs"));
    } finally {
        if (!silent && seq === logsLoadSeq) loading.value = false;
    }
}

async function refreshAccessAttempts(silent = false) {
    const seq = ++accessLoadSeq;
    if (!silent) accessLoading.value = true;
    try {
        const params = {
            limit: limit.value,
            offset: accessOffset.value,
            search: accessSearch.value || undefined,
            outcome: accessOutcome.value || undefined,
        };
        const response = await debugApi.listAccessAttempts({ params });
        if (seq !== accessLoadSeq) {
            return;
        }
        accessAttempts.value = response.data.attempts;
        accessTotal.value = response.data.total;
    } catch (e) {
        if (seq !== accessLoadSeq) {
            return;
        }
        console.log("Failed to fetch access attempts", e);
        if (!silent) ToastUtils.error(t("debug.failed_fetch_access"));
    } finally {
        if (!silent && seq === accessLoadSeq) accessLoading.value = false;
    }
}

function debouncedSearch() {
    if (searchTimeout) clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
        offset.value = 0;
        refreshLogs();
    }, 500);
}

function debouncedAccessSearch() {
    if (accessSearchTimeout) clearTimeout(accessSearchTimeout);
    accessSearchTimeout = setTimeout(() => {
        accessOffset.value = 0;
        refreshAccessAttempts();
    }, 500);
}

function prevPage() {
    if (activeTab.value === "logs") {
        if (offset.value >= limit.value) {
            offset.value -= limit.value;
            refreshLogs();
        }
    } else if (accessOffset.value >= limit.value) {
        accessOffset.value -= limit.value;
        refreshAccessAttempts();
    }
}

function nextPage() {
    if (activeTab.value === "logs") {
        if (offset.value + limit.value < total.value) {
            offset.value += limit.value;
            refreshLogs();
        }
    } else if (accessOffset.value + limit.value < accessTotal.value) {
        accessOffset.value += limit.value;
        refreshAccessAttempts();
    }
}

function formatTime(timestamp) {
    try {
        const ts = typeof timestamp === "number" ? timestamp * 1000 : timestamp;
        const date = new Date(ts);
        return date.toLocaleString();
    } catch {
        return timestamp;
    }
}

function levelClass(levelName) {
    const l = levelName.toUpperCase();
    if (l === "ERROR" || l === "CRITICAL") return "text-sem-danger";
    if (l === "WARNING") return "text-sem-warning";
    if (l === "INFO") return "text-sem-info";
    if (l === "DEBUG") return "text-sem-fg-muted";
    return "text-sem-fg-muted/70";
}

async function copyActive() {
    if (activeTab.value === "logs") {
        const logText = logs.value
            .map(
                (l) =>
                    `${formatTime(l.timestamp)} [${l.level}] [${l.module}] ${l.message}${l.is_anomaly ? " [ANOMALY:" + l.anomaly_type + "]" : ""}`
            )
            .join("\n");
        try {
            await navigator.clipboard.writeText(logText);
            ToastUtils.success(t("debug.logs_copied"));
        } catch {
            ToastUtils.error(t("debug.failed_copy_logs"));
        }
    } else {
        const lines = accessAttempts.value.map((r) =>
            [
                formatTime(r.created_at),
                r.outcome,
                r.method,
                r.path,
                r.client_ip,
                r.user_agent || "",
                r.detail || "",
            ].join(" | ")
        );
        try {
            await navigator.clipboard.writeText(lines.join("\n"));
            ToastUtils.success(t("debug.access_copied"));
        } catch {
            ToastUtils.error(t("debug.failed_copy_access"));
        }
    }
}

async function copyLogLine(log) {
    const line = `${formatTime(log.timestamp)} [${log.level}] [${log.module}] ${log.message}${log.is_anomaly ? " [ANOMALY:" + (log.anomaly_type || "unknown") + "]" : ""}`;
    try {
        await navigator.clipboard.writeText(line);
        ToastUtils.success(t("debug.logs_copied"));
    } catch {
        ToastUtils.error(t("debug.failed_copy_logs"));
    }
}

async function copyAccessLine(row) {
    const line = [
        formatTime(row.created_at),
        row.outcome,
        row.method,
        row.path,
        row.client_ip,
        row.user_agent || "",
        row.detail || "",
    ].join(" | ");
    try {
        await navigator.clipboard.writeText(line);
        ToastUtils.success(t("debug.access_copied"));
    } catch {
        ToastUtils.error(t("debug.failed_copy_access"));
    }
}

function onIdentitySwitched() {
    logsLoadSeq += 1;
    accessLoadSeq += 1;
    logs.value = [];
    total.value = 0;
    offset.value = 0;
    accessAttempts.value = [];
    accessTotal.value = 0;
    accessOffset.value = 0;
    refreshActive();
}

function isLogsTailView() {
    return activeTab.value === "logs" && offset.value === 0 && !search.value && !is_anomaly.value && !level.value;
}

onMounted(() => {
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    refreshLogs();
    updateInterval = setInterval(() => {
        if (!isLogsTailView()) {
            return;
        }
        if (documentIsHidden()) {
            return;
        }
        refreshLogs(true);
    }, 5000);
    _debugLogsVis = { hidden: documentIsHidden() };
    _debugLogsResume = { last: null };
    _debugLogsVisibilityHandler = () => {
        const edge = noteVisibilityEdge(_debugLogsVis, documentIsHidden());
        if (!edge.changed || !edge.becameVisible) {
            return;
        }
        if (!isLogsTailView()) {
            return;
        }
        if (!takeVisibleResume(_debugLogsResume)) {
            return;
        }
        refreshLogs(true);
    };
    if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", _debugLogsVisibilityHandler);
    }
});

onBeforeUnmount(() => {
    logsLoadSeq += 1;
    accessLoadSeq += 1;
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    if (updateInterval) {
        clearInterval(updateInterval);
    }
    if (_debugLogsVisibilityHandler && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", _debugLogsVisibilityHandler);
    }
    if (searchTimeout) {
        clearTimeout(searchTimeout);
    }
    if (accessSearchTimeout) {
        clearTimeout(accessSearchTimeout);
    }
});
</script>

<style scoped>
.debug-log-scroll {
    -webkit-text-size-adjust: 100%;
    text-size-adjust: 100%;
}
</style>
