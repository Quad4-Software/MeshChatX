<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <ToolsPageHeader
            icon="route"
            :title="$t('tools.rnpath.title')"
            :description="$t('tools.rnpath.description')"
            accent="indigo"
        >
            <template #actions>
                <button
                    class="p-2 text-sem-fg-muted hover:text-sem-info text-sem-fg-muted dark:hover:text-sem-info transition-colors"
                    title="Refresh"
                    @click="refreshAll"
                >
                    <MaterialDesignIcon
                        icon-name="refresh"
                        class="size-6"
                        :class="{ 'animate-spin-reverse': isLoading }"
                    />
                </button>
            </template>
        </ToolsPageHeader>

        <div
            class="flex-1 overflow-y-auto min-w-0 p-3 sm:p-4 md:p-6 space-y-4 sm:space-y-6 pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
            <!-- tabs -->
            <div class="-mx-3 sm:mx-0 overflow-x-auto border-b border-sem-border">
                <div class="flex min-w-0 px-3 sm:px-0">
                    <button
                        v-for="tabName in ['table', 'rates', 'actions']"
                        :key="tabName"
                        type="button"
                        class="shrink-0 px-4 sm:px-6 py-3 text-sm font-semibold transition-colors border-b-2 -mb-px"
                        :class="[
                            tab === tabName
                                ? 'text-sem-info border-sem-info dark:text-sem-info dark:border-sem-info'
                                : 'text-sem-fg-muted border-transparent hover:text-sem-fg text-sem-fg-muted dark:hover:text-sem-fg',
                        ]"
                        @click="tab = tabName"
                    >
                        {{ tabName.charAt(0).toUpperCase() + tabName.slice(1) }}
                    </button>
                </div>
            </div>

            <!-- path table -->
            <div v-if="tab === 'table'" class="space-y-4">
                <div class="rounded-lg border border-sem-border bg-sem-surface p-3 sm:p-4 space-y-3">
                    <div class="text-sm font-semibold">{{ $t("rnstatus.remote_query") }}</div>
                    <p class="text-xs text-sem-fg-muted">{{ $t("rnstatus.remote_query_hint") }}</p>
                    <div class="grid gap-3 lg:grid-cols-2">
                        <input
                            v-model="remoteHash"
                            type="text"
                            class="input-field font-mono text-xs"
                            :placeholder="$t('rnstatus.remote_transport_placeholder')"
                        />
                        <input
                            v-model.number="remoteTimeout"
                            type="number"
                            min="1"
                            class="input-field text-sm"
                            :placeholder="$t('rnstatus.remote_timeout')"
                        />
                    </div>
                    <ManagementIdentityPicker v-model="identityPath" default-name="mgmt" />
                    <div v-if="activeRemoteHash" class="flex flex-wrap items-center gap-2 text-xs">
                        <span class="font-mono text-sem-warning">{{
                            $t("rnstatus.remote_active", { hash: activeRemoteHash })
                        }}</span>
                        <button type="button" class="secondary-chip px-2 py-1 text-xs" @click="clearRemote">
                            {{ $t("rnstatus.use_local") }}
                        </button>
                    </div>
                </div>
                <!-- filters -->
                <div
                    class="rounded-lg border border-sem-border bg-sem-surface p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4"
                >
                    <div class="relative">
                        <input
                            v-model="searchQuery"
                            type="text"
                            placeholder="Search Hash or Via..."
                            class="input-field pr-10"
                            autocomplete="off"
                        />
                        <MaterialDesignIcon
                            icon-name="magnify"
                            class="pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-sem-fg-muted"
                            aria-hidden="true"
                        />
                    </div>
                    <select v-model="filterInterface" class="input-field">
                        <option value="">All Interfaces</option>
                        <option v-for="iface in interfaces" :key="iface" :value="iface">
                            {{ iface }}
                        </option>
                    </select>
                    <div class="flex items-center gap-2">
                        <span class="text-xs font-semibold text-sem-fg-muted uppercase min-w-fit">Hops:</span>
                        <input
                            v-model.number="filterHops"
                            type="number"
                            min="0"
                            max="128"
                            placeholder="Any"
                            class="input-field"
                        />
                    </div>
                    <div
                        class="flex flex-wrap items-center justify-start sm:justify-end gap-x-4 gap-y-2 sm:flex-nowrap lg:col-span-1"
                    >
                        <div class="flex flex-col items-start sm:items-end">
                            <span class="text-[10px] font-bold text-sem-fg-muted uppercase">Total</span>
                            <span class="text-sm font-bold">{{ totalItems }}</span>
                        </div>
                        <div class="flex flex-col items-start sm:items-end">
                            <span class="text-[10px] font-bold text-sem-success uppercase">Responsive</span>
                            <span class="text-sm font-bold text-sem-success">{{ responsiveItems }}</span>
                        </div>
                        <div class="flex flex-col items-start sm:items-end">
                            <span class="text-[10px] font-bold text-sem-danger uppercase">Unresponsive</span>
                            <span class="text-sm font-bold text-sem-danger">{{ unresponsiveItems }}</span>
                        </div>
                    </div>
                </div>

                <div
                    v-if="pathTable.length === 0"
                    class="rounded-lg border border-sem-border bg-sem-surface p-8 sm:p-12 text-center text-sem-fg-muted"
                >
                    No paths found matching your criteria.
                </div>
                <div v-else class="grid gap-4">
                    <div
                        v-for="path in pathTable"
                        :key="path.hash"
                        class="rounded-lg border border-sem-border bg-sem-surface p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        :class="[
                            path.state === 2
                                ? 'border-l-green-500'
                                : path.state === 1
                                  ? 'border-l-red-500'
                                  : 'border-l-gray-300 dark:border-l-zinc-700',
                        ]"
                    >
                        <div class="min-w-0">
                            <div class="flex flex-wrap items-center gap-2 mb-1">
                                <span class="font-mono text-sm font-bold text-sem-info dark:text-sem-info truncate">
                                    {{ path.hash }}
                                </span>
                                <span
                                    class="px-2 py-0.5 text-[10px] font-bold bg-sem-info/15 dark:bg-sem-info/15 text-sem-info dark:text-sem-info rounded-sm uppercase tracking-wider"
                                >
                                    {{ path.hops }} {{ path.hops === 1 ? "hop" : "hops" }}
                                </span>
                                <span
                                    class="px-2 py-0.5 text-[10px] font-bold rounded-sm uppercase tracking-wider"
                                    :class="getStateColor(path.state)"
                                >
                                    {{ getStateText(path.state) }}
                                </span>
                            </div>
                            <div class="text-xs text-sem-fg-muted font-mono truncate">
                                via {{ path.via }} on {{ path.interface }}
                            </div>
                            <div class="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-[10px]">
                                <div class="text-sem-fg-muted">
                                    <span class="font-semibold uppercase">Last Updated:</span>
                                    {{ path.timestamp ? formatDate(path.timestamp) : "Unknown" }}
                                </div>
                                <div class="text-sem-fg-muted">
                                    <span class="font-semibold uppercase">Expires:</span> {{ formatDate(path.expires) }}
                                </div>
                                <div v-if="path.announce_hash" class="text-sem-fg-muted">
                                    <span class="font-semibold uppercase">Announce Hash:</span> {{ path.announce_hash }}
                                </div>
                                <div
                                    v-if="path.value != null || path.used != null || path.lr_cost != null"
                                    class="text-sem-fg-muted"
                                >
                                    <span class="font-semibold uppercase">Stamps:</span>
                                    <template v-if="path.value != null">value {{ path.value }}</template>
                                    <template v-if="path.used != null"> · used {{ path.used }}</template>
                                    <template v-if="path.lr_cost != null"> · lr_cost {{ path.lr_cost }}</template>
                                </div>
                            </div>
                        </div>
                        <button
                            class="px-3 py-1.5 text-xs font-semibold text-sem-danger hover:bg-sem-danger/15 dark:text-sem-danger dark:hover:bg-sem-danger/15 rounded-lg transition-colors border border-sem-danger dark:border-sem-danger"
                            @click="dropPath(path.hash)"
                        >
                            Drop Path
                        </button>
                    </div>
                </div>

                <!-- pagination -->
                <div
                    v-if="totalPages > 1"
                    class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg border border-sem-border bg-sem-surface p-3 sm:p-4"
                >
                    <div class="flex items-center gap-2">
                        <button
                            class="p-2 rounded-lg hover:bg-sem-surface-muted disabled:opacity-50 transition-colors"
                            :disabled="currentPage === 1"
                            @click="currentPage--"
                        >
                            <MaterialDesignIcon icon-name="chevron-left" class="size-5" />
                        </button>
                        <span class="text-sm font-medium"> Page {{ currentPage }} of {{ totalPages }} </span>
                        <button
                            class="p-2 rounded-lg hover:bg-sem-surface-muted disabled:opacity-50 transition-colors"
                            :disabled="currentPage === totalPages"
                            @click="currentPage++"
                        >
                            <MaterialDesignIcon icon-name="chevron-right" class="size-5" />
                        </button>
                    </div>
                    <div class="flex items-center gap-2 justify-between sm:justify-end w-full sm:w-auto">
                        <span class="text-xs text-sem-fg-muted uppercase font-semibold">Show:</span>
                        <select
                            v-model="itemsPerPage"
                            class="bg-transparent border-none text-sm font-bold text-sem-fg focus:ring-0 cursor-pointer"
                        >
                            <option :value="20">20</option>
                            <option :value="50">50</option>
                            <option :value="100">100</option>
                            <option :value="250">250</option>
                        </select>
                    </div>
                </div>
            </div>

            <!-- announce rates -->
            <div v-if="tab === 'rates'" class="space-y-4">
                <div
                    v-if="rateTable.length === 0"
                    class="rounded-lg border border-sem-border bg-sem-surface p-8 sm:p-12 text-center text-sem-fg-muted"
                >
                    No announce rate data available.
                </div>
                <div v-else class="grid gap-4">
                    <div
                        v-for="rate in rateTable"
                        :key="rate.hash"
                        class="rounded-lg border border-sem-border bg-sem-surface p-3 sm:p-4"
                    >
                        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                            <span class="font-mono text-sm font-bold text-sem-info dark:text-sem-info truncate">
                                {{ rate.hash }}
                            </span>
                            <span
                                v-if="rate.blocked_until > Date.now() / 1000"
                                class="px-2 py-0.5 text-[10px] font-bold bg-sem-danger/15 text-sem-danger rounded-sm"
                            >
                                RATE LIMITED
                            </span>
                        </div>
                        <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
                            <div>
                                <div class="text-[10px] uppercase text-sem-fg-muted">Last Heard</div>
                                <div class="text-xs font-medium">{{ formatTimeAgo(rate.last) }}</div>
                            </div>
                            <div>
                                <div class="text-[10px] uppercase text-sem-fg-muted">Announces</div>
                                <div class="text-xs font-medium">{{ rate.timestamps.length }}</div>
                            </div>
                            <div>
                                <div class="text-[10px] uppercase text-sem-fg-muted">Violations</div>
                                <div
                                    class="text-xs font-medium"
                                    :class="rate.rate_violations > 0 ? 'text-sem-danger' : ''"
                                >
                                    {{ rate.rate_violations }}
                                </div>
                            </div>
                            <div>
                                <div class="text-[10px] uppercase text-sem-fg-muted">Rate</div>
                                <div class="text-xs font-medium">{{ calculateRate(rate) }} / hr</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- manual actions -->
            <div v-if="tab === 'actions'" class="max-w-2xl mx-auto space-y-6">
                <!-- request path -->
                <section class="rounded-lg border border-sem-border bg-sem-surface p-4 sm:p-6 space-y-4">
                    <h2 class="text-lg font-bold">Request Path</h2>
                    <p class="text-sm text-sem-fg-muted">Broadcast a path request for a destination hash.</p>
                    <div class="flex flex-col sm:flex-row gap-2">
                        <input
                            v-model="requestHash"
                            type="text"
                            placeholder="Destination Hash (32 hex chars)"
                            class="input-field flex-1 min-w-0 font-mono"
                        />
                        <button
                            type="button"
                            class="px-4 py-2.5 sm:py-2 bg-sem-info text-white rounded-lg font-semibold hover:bg-sem-info transition active:scale-95 disabled:opacity-50 shrink-0"
                            :disabled="requestHash.length !== 32"
                            @click="requestPath"
                        >
                            Request
                        </button>
                    </div>
                </section>

                <!-- drop all via -->
                <section class="rounded-lg border border-sem-border bg-sem-surface p-4 sm:p-6 space-y-4">
                    <h2 class="text-lg font-bold">Drop All Via</h2>
                    <p class="text-sm text-sem-fg-muted">
                        Remove all known paths routed through a specific transport instance.
                    </p>
                    <div class="flex flex-col sm:flex-row gap-2">
                        <input
                            v-model="dropViaHash"
                            type="text"
                            placeholder="Transport Instance Hash"
                            class="input-field flex-1 min-w-0 font-mono"
                        />
                        <button
                            type="button"
                            class="px-4 py-2.5 sm:py-2 bg-sem-action-danger text-sem-action-danger-text rounded-lg font-semibold hover:bg-sem-danger transition active:scale-95 disabled:opacity-50 shrink-0"
                            :disabled="dropViaHash.length !== 32"
                            @click="dropAllVia"
                        >
                            Drop All
                        </button>
                    </div>
                </section>

                <!-- drop queues -->
                <section class="rounded-lg border border-sem-border bg-sem-surface p-4 sm:p-6 space-y-4">
                    <h2 class="text-lg font-bold">Drop Announce Queues</h2>
                    <p class="text-sm text-sem-fg-muted">
                        Clear all outbound announce packets currently queued on all interfaces.
                    </p>
                    <button
                        type="button"
                        class="w-full px-4 py-3 bg-sem-action-danger text-sem-action-danger-text rounded-lg font-semibold hover:bg-sem-action-danger-hover transition active:scale-95"
                        @click="dropAnnounceQueues"
                    >
                        Purge All Queues
                    </button>
                </section>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ToastUtils from "../../js/ToastUtils";
import DialogUtils from "../../js/DialogUtils";
import Utils from "../../js/Utils";
import ToolsPageHeader from "./ToolsPageHeader.vue";
import ManagementIdentityPicker from "./ManagementIdentityPicker.vue";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import * as rnpathApi from "../../js/api/rnpath.js";

defineOptions({ name: "RNPathPage" });

const { t } = useI18n({ useScope: "global" });

const tab = ref("table");
const isLoading = ref(false);
const pathTable = ref([]);
const rateTable = ref([]);
const requestHash = ref("");
const dropViaHash = ref("");
const searchQuery = ref("");
const filterInterface = ref("");
const filterHops = ref(null);
const currentPage = ref(1);
const itemsPerPage = ref(50);
const totalItems = ref(0);
const responsiveItems = ref(0);
const unresponsiveItems = ref(0);
const interfaces = ref([]);
const remoteHash = ref("");
const identityPath = ref("");
const remoteTimeout = ref(15);
const activeRemoteHash = ref("");
let isUnmounted = false;
let tableSeq = 0;
let searchDebounce = null;

const totalPages = computed(() => Math.ceil(totalItems.value / itemsPerPage.value));

function remoteQueryParams() {
    const remote = (remoteHash.value || "").trim();
    if (!remote) {
        return {};
    }
    const params = { remote };
    if (identityPath.value) {
        params.identity_path = identityPath.value;
    }
    if (remoteTimeout.value) {
        params.timeout = remoteTimeout.value;
    }
    return params;
}

function clearRemote() {
    remoteHash.value = "";
    activeRemoteHash.value = "";
    refreshAll();
}

async function refreshAll() {
    const seq = ++tableSeq;
    isLoading.value = true;
    try {
        const remoteParams = remoteQueryParams();
        if (remoteParams.remote && !remoteParams.identity_path) {
            if (isUnmounted || seq !== tableSeq) {
                return;
            }
            activeRemoteHash.value = remoteParams.remote;
            pathTable.value = [];
            totalItems.value = 0;
            responsiveItems.value = 0;
            unresponsiveItems.value = 0;
            isLoading.value = false;
            return;
        }
        const [pathRes, rateRes, ifaceRes, discRes] = await Promise.all([
            fetchPathTable(),
            rnpathApi.listRates({ params: remoteParams }),
            window.api.get(apiPath("/reticulum/interfaces")),
            window.api.get(apiPath("/reticulum/discovered-interfaces")).catch(() => ({ data: {} })),
        ]);
        if (isUnmounted || seq !== tableSeq) {
            return;
        }
        pathTable.value = Array.isArray(pathRes.table) ? pathRes.table : [];
        totalItems.value = pathRes.total;
        responsiveItems.value = pathRes.responsive;
        unresponsiveItems.value = pathRes.unresponsive;
        activeRemoteHash.value = pathRes.remote || rateRes.data?.remote || "";
        rateTable.value = Array.isArray(rateRes.data?.rates) ? rateRes.data.rates : [];
        const nameSet = new Set(Object.keys(ifaceRes.data?.interfaces || {}));
        for (const row of discRes.data?.active || []) {
            if (row?.name) {
                nameSet.add(String(row.name));
            }
        }
        for (const d of discRes.data?.interfaces || []) {
            if (d && typeof d === "object" && d.name) {
                nameSet.add(String(d.name));
            }
        }
        interfaces.value = Array.from(nameSet).sort();
    } catch (e) {
        if (isUnmounted || seq !== tableSeq) {
            return;
        }
        console.error(e);
        const detail = e?.response?.data?.message || e?.message || "";
        ToastUtils.error(detail ? `${t("tools.rnpath.failed_fetch")}: ${detail}` : t("tools.rnpath.failed_fetch"));
    } finally {
        if (!isUnmounted && seq === tableSeq) {
            isLoading.value = false;
        }
    }
}

async function refreshTable() {
    const seq = ++tableSeq;
    isLoading.value = true;
    try {
        const res = await fetchPathTable();
        if (isUnmounted || seq !== tableSeq) {
            return;
        }
        pathTable.value = Array.isArray(res.table) ? res.table : [];
        totalItems.value = res.total;
        responsiveItems.value = res.responsive;
        unresponsiveItems.value = res.unresponsive;
        activeRemoteHash.value = res.remote || "";
    } catch (e) {
        if (isUnmounted || seq !== tableSeq) {
            return;
        }
        console.error(e);
        const detail = e?.response?.data?.message || e?.message || "";
        ToastUtils.error(detail ? `${t("tools.rnpath.failed_fetch")}: ${detail}` : t("tools.rnpath.failed_fetch"));
    } finally {
        if (!isUnmounted && seq === tableSeq) {
            isLoading.value = false;
        }
    }
}

async function fetchPathTable() {
    const remoteParams = remoteQueryParams();
    if (remoteParams.remote && !remoteParams.identity_path) {
        return {
            table: [],
            total: 0,
            responsive: 0,
            unresponsive: 0,
            remote: remoteParams.remote,
        };
    }
    let hops = undefined;
    if (filterHops.value !== null && filterHops.value !== "") {
        const parsed = Number(filterHops.value);
        if (!Number.isFinite(parsed)) {
            throw new Error(t("tools.rnpath.invalid_hops"));
        }
        hops = parsed;
    }
    const params = {
        page: currentPage.value,
        limit: itemsPerPage.value,
        search: (searchQuery.value || "").slice(0, 200) || undefined,
        interface: filterInterface.value || undefined,
        hops,
        ...remoteParams,
    };
    const res = await rnpathApi.getTable({ params });
    return res.data;
}

function getStateColor(state) {
    if (state === 2) return "bg-sem-success/15 text-sem-success dark:bg-sem-success/15 dark:text-sem-success";
    if (state === 1) return "bg-sem-danger/15 text-sem-danger dark:bg-sem-danger/15 dark:text-sem-danger";
    return "bg-sem-surface-muted text-sem-fg bg-sem-surface dark:text-sem-fg-muted";
}

function getStateText(state) {
    if (state === 2) return "RESPONSIVE";
    if (state === 1) return "UNRESPONSIVE";
    return "UNKNOWN";
}

async function dropPath(hash) {
    if (!(await DialogUtils.confirm(t("tools.rnpath.drop_confirm", { hash })))) {
        return;
    }
    try {
        const res = await window.api.post(apiPath("/rnpath/drop"), { destination_hash: hash });
        if (res.data.success) {
            ToastUtils.success(t("tools.rnpath.path_dropped"));
            refreshAll();
        } else {
            ToastUtils.error(t("tools.rnpath.failed_drop"));
        }
    } catch {
        ToastUtils.error(t("tools.rnpath.error_drop"));
    }
}

async function requestPath() {
    try {
        await window.api.post(apiPath("/rnpath/request"), { destination_hash: requestHash.value });
        ToastUtils.success(t("tools.rnpath.path_requested", { hash: requestHash.value.substring(0, 8) }));
        requestHash.value = "";
    } catch {
        ToastUtils.error(t("tools.rnpath.failed_request"));
    }
}

async function dropAllVia() {
    if (!(await DialogUtils.confirm(t("tools.rnpath.drop_via_confirm", { hash: dropViaHash.value })))) {
        return;
    }
    try {
        const res = await window.api.post(apiPath("/rnpath/drop-via"), {
            transport_instance_hash: dropViaHash.value,
        });
        if (res.data.success) {
            ToastUtils.success(t("tools.rnpath.paths_dropped"));
            dropViaHash.value = "";
            refreshAll();
        }
    } catch {
        ToastUtils.error(t("tools.rnpath.failed_drop_paths"));
    }
}

async function dropAnnounceQueues() {
    if (!(await DialogUtils.confirm(t("tools.rnpath.purge_confirm")))) {
        return;
    }
    try {
        await window.api.post(apiPath("/rnpath/drop-queues"));
        ToastUtils.success(t("tools.rnpath.queues_purged"));
    } catch {
        ToastUtils.error(t("tools.rnpath.failed_purge"));
    }
}

function calculateRate(rate) {
    if (rate.timestamps.length === 0) return 0;
    const startTs = rate.timestamps[0];
    const span = Math.max(Date.now() / 1000 - startTs, 3600.0);
    const spanHours = span / 3600.0;
    return (rate.timestamps.length / spanHours).toFixed(2);
}

function formatDate(ts) {
    return new Date(ts * 1000).toLocaleString();
}

function formatTimeAgo(ts) {
    return Utils.formatSecondsAgo(Math.floor(Date.now() / 1000 - ts));
}

watch(searchQuery, () => {
    currentPage.value = 1;
    if (searchDebounce) {
        clearTimeout(searchDebounce);
    }
    searchDebounce = setTimeout(() => {
        searchDebounce = null;
        void refreshTable();
    }, 250);
});

watch(filterInterface, () => {
    currentPage.value = 1;
    refreshTable();
});

watch(filterHops, () => {
    currentPage.value = 1;
    refreshTable();
});

watch(currentPage, () => {
    refreshTable();
});

watch(itemsPerPage, () => {
    currentPage.value = 1;
    refreshTable();
});

onMounted(() => {
    isUnmounted = false;
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    refreshAll();
});

onBeforeUnmount(() => {
    isUnmounted = true;
    tableSeq += 1;
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    if (searchDebounce) {
        clearTimeout(searchDebounce);
        searchDebounce = null;
    }
});

function onIdentitySwitched() {
    pathTable.value = [];
    rateTable.value = [];
    interfaces.value = [];
    totalItems.value = 0;
    responsiveItems.value = 0;
    unresponsiveItems.value = 0;
    void refreshAll();
}

defineExpose({
    tab,
    isLoading,
    pathTable,
    rateTable,
    requestHash,
    dropViaHash,
    searchQuery,
    filterInterface,
    filterHops,
    currentPage,
    itemsPerPage,
    totalItems,
    responsiveItems,
    unresponsiveItems,
    interfaces,
    remoteHash,
    identityPath,
    remoteTimeout,
    activeRemoteHash,
    totalPages,
    remoteQueryParams,
    clearRemote,
    refreshAll,
    refreshTable,
    fetchPathTable,
    getStateColor,
    getStateText,
    dropPath,
    requestPath,
    dropAllVia,
    dropAnnounceQueues,
    calculateRate,
    formatDate,
    formatTimeAgo,
});
</script>

<style scoped>
@reference "../../style.css";
.input-field {
    @apply bg-sem-surface-muted/80 dark:bg-sem-surface/80 border border-sem-border text-sm rounded-xl focus:ring-2 focus:ring-sem-info focus:border-sem-info dark:focus:ring-sem-info/50 dark:focus:border-sem-info block w-full p-3 text-sem-fg transition;
}
</style>
