<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas text-sem-fg">
        <div class="flex-1 overflow-y-auto overflow-x-hidden w-full px-3 sm:px-5 md:px-5 lg:px-8 py-3 sm:py-4">
            <div class="space-y-0 w-full min-w-0 max-w-6xl xl:max-w-7xl 2xl:max-w-360 mx-auto flex-1">
                <div
                    v-if="showRestartReminder"
                    class="bg-sem-warning text-white border border-amber-500/30 p-4 sm:rounded-xl flex flex-wrap gap-3 items-center mb-3 sm:mb-4"
                >
                    <div class="flex items-center gap-3">
                        <MaterialDesignIcon icon-name="alert" class="w-6 h-6" />
                        <div>
                            <div class="text-lg font-semibold">{{ $t("interfaces.restart_required") }}</div>
                            <div class="text-sm">{{ $t("interfaces.restart_description") }}</div>
                        </div>
                    </div>
                    <button
                        v-if="isDesktop"
                        type="button"
                        class="ml-auto inline-flex items-center gap-2 rounded-full bg-sem-surface px-4 py-1.5 text-sm font-bold text-sem-warning hover:bg-sem-surface transition shadow-xs"
                        @click="relaunch"
                    >
                        <MaterialDesignIcon icon-name="restart" class="w-4 h-4" />
                        {{ $t("interfaces.restart_now") }}
                    </button>
                </div>

                <InterfacesHero
                    v-model:searchTerm="searchTerm"
                    v-model:typeFilter="typeFilter"
                    :showRestartReminder="showRestartReminder"
                    :showImportInterfacesModal="showImportInterfacesModal"
                    :exportInterfaces="exportInterfaces"
                    :reloadingRns="reloadingRns"
                    :reloadRns="reloadRns"
                    :sortedInterfaceTypes="sortedInterfaceTypes"
                />

                <div class="interfaces-section space-y-4">
                    <div class="flex flex-wrap gap-2">
                        <button
                            v-for="tab in ['overview', 'discovery']"
                            :key="tab"
                            type="button"
                            :class="tabChipClass(activeTab === tab)"
                            @click="activeTab = tab"
                        >
                            <span v-if="tab === 'overview'">Overview</span>
                            <span v-else>Discovery Settings</span>
                        </button>
                    </div>

                    <div v-if="activeTab === 'overview'" class="space-y-4">
                        <InterfacesConfiguredPanel
                            :filteredInterfaces="filteredInterfaces"
                            :filterChipClass="filterChipClass"
                            :statusFilter="statusFilter"
                            :setStatusFilter="setStatusFilter"
                            :isReticulumRunning="isReticulumRunning"
                            :enableInterface="enableInterface"
                            :disableInterface="disableInterface"
                            :editInterface="editInterface"
                            :exportInterface="exportInterface"
                            :shareInterface="shareInterface"
                            :deleteInterface="deleteInterface"
                            :restartInterface="restartInterface"
                            :interfacesLoaded="interfacesLoaded"
                            :interfacesWithStats="interfacesWithStats"
                        />

                        <div class="interfaces-subpanel space-y-3">
                            <div class="flex flex-col gap-3 min-w-0 lg:flex-row lg:items-start lg:justify-between">
                                <div class="min-w-0 flex-1">
                                    <div class="text-xs uppercase tracking-wide text-sem-fg-muted">
                                        Discovered Interfaces
                                    </div>
                                    <div class="text-xl font-semibold text-sem-fg">
                                        Recently Heard Announces
                                        <span
                                            v-if="sortedDiscoveredInterfaces.length > 0"
                                            class="ml-2 text-sm font-medium text-sem-fg-muted"
                                            >({{ sortedDiscoveredInterfaces.length }})</span
                                        >
                                    </div>
                                    <div class="text-sm text-sem-fg-muted">
                                        Discovery runs continually. Heard announces stay listed. Connected entries show
                                        a green pill. Disconnected entries are dimmed with a red label.
                                    </div>
                                </div>
                                <div class="flex flex-wrap gap-2 items-center shrink-0 min-w-0">
                                    <div class="flex gap-1.5 mr-2">
                                        <button
                                            type="button"
                                            :class="filterChipClass(discoveredStatusFilter === 'all')"
                                            class="py-1! px-3!"
                                            @click="discoveredStatusFilter = 'all'"
                                        >
                                            {{ $t("interfaces.all") }}
                                        </button>
                                        <button
                                            type="button"
                                            :class="filterChipClass(discoveredStatusFilter === 'connected')"
                                            class="py-1! px-3!"
                                            @click="discoveredStatusFilter = 'connected'"
                                        >
                                            {{ $t("interfaces.connected_only") }}
                                        </button>
                                    </div>
                                    <button
                                        v-if="interfacesWithLocation.length > 0"
                                        type="button"
                                        class="secondary-chip text-xs bg-sem-warning/15 hover:bg-sem-warning/15 text-sem-accent border-sem-accent/30"
                                        @click="mapAllDiscovered"
                                    >
                                        <MaterialDesignIcon icon-name="map-marker-multiple" class="w-4 h-4" />
                                        Map All ({{ interfacesWithLocation.length }})
                                    </button>
                                    <button
                                        type="button"
                                        class="secondary-chip text-xs"
                                        :disabled="exportingDiscoveredInterfaces"
                                        @click="exportDiscoveredInterfaces"
                                    >
                                        <MaterialDesignIcon icon-name="export" class="w-4 h-4" />
                                        Export
                                    </button>
                                    <button
                                        type="button"
                                        class="secondary-chip text-xs"
                                        :disabled="importingDiscoveredInterfaces"
                                        @click="onImportDiscoveredClick"
                                    >
                                        <MaterialDesignIcon icon-name="import" class="w-4 h-4" />
                                        Import
                                    </button>
                                    <input
                                        ref="discoveredImportInputRef"
                                        type="file"
                                        accept=".zip,application/zip"
                                        class="hidden"
                                        @change="onDiscoveredImportFile"
                                    />
                                    <button
                                        type="button"
                                        class="secondary-chip text-xs"
                                        @click="refreshDiscoveredInterfacesList"
                                    >
                                        <MaterialDesignIcon icon-name="refresh" class="w-4 h-4" />
                                        Refresh
                                    </button>
                                </div>
                            </div>

                            <div
                                v-if="sortedDiscoveredInterfaces.length === 0"
                                class="text-sm text-gray-500 dark:text-sem-fg-secondary"
                            >
                                {{ discoveredEmptyMessage }}
                            </div>

                            <InterfacesDiscoveredGrid
                                v-else
                                :pagedDiscoveredInterfaces="pagedDiscoveredInterfaces"
                                :isDiscoveredConnected="isDiscoveredConnected"
                                :isDiscoveredBlacklisted="isDiscoveredBlacklisted"
                                :getDiscoveryIcon="getDiscoveryIcon"
                                :formatLastHeard="formatLastHeard"
                                :discoveredBytes="discoveredBytes"
                                :copyToClipboard="copyToClipboard"
                                :discoveredNetworkName="discoveredNetworkName"
                                :discoveredPassphrase="discoveredPassphrase"
                                :maskPassphrase="maskPassphrase"
                                :closeDiscoveryActionsMenu="closeDiscoveryActionsMenu"
                                :toggleDiscoveryActionsMenu="toggleDiscoveryActionsMenu"
                                :openDiscoveryActionKey="openDiscoveryActionKey"
                                :discoveryKey="discoveryKey"
                                :useDiscoveredInterface="useDiscoveredInterface"
                                :copyDiscoveredConfigEntry="copyDiscoveredConfigEntry"
                                :savingDiscoveryAction="savingDiscoveryAction"
                                :addDiscoveredInterfaceToList="addDiscoveredInterfaceToList"
                                :goToMap="goToMap"
                            />

                            <InterfacesDiscoveredPagination
                                v-model:discovered-page-size="discoveredPageSize"
                                v-model:discovered-page="discoveredPage"
                                :sorted-discovered-interfaces="sortedDiscoveredInterfaces"
                                :discovered-range-start="discoveredRangeStart"
                                :discovered-range-end="discoveredRangeEnd"
                                :discovered-page-count="discoveredPageCount"
                            />
                        </div>
                    </div>

                    <InterfacesDiscoverySettings
                        v-else
                        v-model:discoveryConfig="discoveryConfig"
                        :savingDiscovery="savingDiscovery"
                        :saveDiscoveryConfig="saveDiscoveryConfig"
                    />
                </div>
            </div>
        </div>

        <RouterLink
            :to="{ name: 'interfaces.add' }"
            class="sm:hidden fixed z-60 flex h-14 w-14 items-center justify-center rounded-full bg-sem-action-primary text-sem-action-primary-text shadow-lg ring-1 ring-sem-info transition active:scale-95 right-[max(1rem,env(safe-area-inset-right,0px))] bottom-[max(1.25rem,env(safe-area-inset-bottom,0px))]"
            :title="$t('interfaces.add_interface')"
        >
            <MaterialDesignIcon icon-name="plus" class="w-7 h-7" />
        </RouterLink>

        <ImportInterfacesModal ref="importInterfacesModalRef" @dismissed="onImportInterfacesModalDismissed" />
    </div>
</template>

<script setup>
import { computed, ref, watch, onMounted, onBeforeUnmount } from "vue";
import { useRouter } from "vue-router";
import { useTranslateUi } from "../../js/localeLoader.js";
import { useNetworkStore } from "../../js/stores/networkStore";
import { useInterfaceChangesStore } from "../../js/stores/interfaceChangesStore.js";
import DialogUtils from "../../js/DialogUtils";
import DesktopUtils from "../../js/DesktopUtils";
import Utils from "../../js/Utils";
import ImportInterfacesModal from "./ImportInterfacesModal.vue";
import DownloadUtils from "../../js/DownloadUtils";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import InterfacesHero from "./InterfacesHero.vue";
import InterfacesConfiguredPanel from "./InterfacesConfiguredPanel.vue";
import InterfacesDiscoveredGrid from "./InterfacesDiscoveredGrid.vue";
import InterfacesDiscoveredPagination from "./InterfacesDiscoveredPagination.vue";
import InterfacesDiscoverySettings from "./InterfacesDiscoverySettings.vue";
import ToastUtils from "../../js/ToastUtils";
import { copyTextToClipboard } from "../../js/clipboardUtils.js";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS } from "../../js/constants";
import { useInterfaceListFilters } from "../../js/interfaces/useInterfaceListFilters.js";
import { BATTERY_SAVER_CHANGED_EVENT, loadBatterySaverPrefs } from "../../js/settings/batterySaverPrefs.js";
import { documentIsHidden, interfacePollPlan, noteVisibilityEdge, takeVisibleResume } from "../../js/idlePower.js";
import { parseBool } from "../../js/interfaces/addInterfaceParseUtils.js";
import {
    discoveryKey,
    formatLastHeard,
    readFileAsBase64,
    normalizeDiscoveryPatternInput,
    sanitizeDiscoveryPattern,
    discoveryFilterCandidates,
    matchesDiscoveryGlob,
    getDiscoveryIcon,
    discoveredNetworkName,
    discoveredPassphrase,
    maskPassphrase,
    interfaceStatLinkUp,
    discoveryPatternToken,
    copyToClipboard,
} from "../../js/interfaces/interfaceDiscoveryFormat.js";
import { setDiscoveredInterfacePrefill } from "../../js/interfaces/discoveredInterfacePrefill.js";

const DEFAULT_DISCOVERED_INTERFACES_CAP = 500;

defineOptions({ name: "InterfacesPage" });

const t = useTranslateUi();
const router = useRouter();

const interfaces = ref({});
const interfacesLoaded = ref(false);
const interfaceStats = ref({});
let reloadInterval = null;
let loadInterfacesSeq = 0;
let loadDiscoveredInterfacesSeq = 0;
const reloadingRns = ref(false);
const isReticulumRunning = ref(true);
const discoveryConfig = ref({
    discover_interfaces: false,
    interface_discovery_sources: "",
    interface_discovery_whitelist: "",
    interface_discovery_blacklist: "",
    required_discovery_value: null,
    autoconnect_discovered_interfaces: null,
    default_gravity: null,
    autoconnect_interface_mode: "",
    autoconnect_interface_gravity: null,
    autoconnect_announces_to_internal: false,
    autoconnect_unverified_implementations: false,
    default_bootstrap_only: false,
    discovered_interfaces_max_return: null,
    interface_discovery_unknown_after_days: null,
    interface_discovery_stale_after_days: null,
    interface_discovery_remove_after_days: null,
    network_identity: "",
});
const savingDiscovery = ref(false);
const savingDiscoveryAction = ref(false);
const openDiscoveryActionKey = ref(null);
const discoveredInterfaces = ref([]);
const discoveredActive = ref([]);
const exportingDiscoveredInterfaces = ref(false);
const importingDiscoveredInterfaces = ref(false);
const discoveredStatusFilter = ref("all");
const discoveredPage = ref(1);
const discoveredPageSize = ref(48);
let discoveryInterval = null;
const activeTab = ref("overview");

const importInterfacesModalRef = ref(null);
const discoveredImportInputRef = ref(null);

const hasPendingInterfaceChanges = computed(() => useInterfaceChangesStore().hasPendingInterfaceChanges);
const modifiedInterfaceNames = computed(() => useInterfaceChangesStore().modifiedInterfaceNames);

const interfacesWithStats = computed(() => {
    const results = [];
    for (const [interfaceName, iface] of Object.entries(interfaces.value || {})) {
        iface._name = interfaceName;
        iface._stats = interfaceStats.value[interfaceName];
        iface._restart_required = modifiedInterfaceNames.value.has(interfaceName);
        results.push(iface);
    }
    return results;
});

const { searchTerm, statusFilter, typeFilter, filteredInterfaces, setStatusFilter } = useInterfaceListFilters({
    getInterfaces: () => interfacesWithStats.value,
});

let _batterySaverPrefsHandler = null;
let _interfacesVisibilityHandler = null;
let _interfacesVis = { hidden: documentIsHidden() };
let _interfacesResume = { last: null };
let _liveTransportReadyWatch = null;

const isDesktop = computed(() => {
    return DesktopUtils.isDesktop();
});

const discoveredInterfacesCap = computed(() => {
    const value = Number(discoveryConfig.value?.discovered_interfaces_max_return);
    if (Number.isFinite(value) && value > 0) {
        return Math.min(value, 50_000);
    }
    return DEFAULT_DISCOVERED_INTERFACES_CAP;
});

const showRestartReminder = computed(() => {
    return hasPendingInterfaceChanges.value;
});

const sortedInterfaceTypes = computed(() => {
    const types = new Set();
    interfacesWithStats.value.forEach((iface) => types.add(iface.type));
    return Array.from(types).sort();
});

const sortedDiscoveredInterfaces = computed(() => {
    const search = searchTerm.value.toLowerCase().trim();
    let list = [...discoveredInterfaces.value];
    if (discoveredStatusFilter.value === "connected") {
        list = list.filter((iface) => isDiscoveredConnected(iface));
    }
    if (typeFilter.value !== "all") {
        list = list.filter((iface) => iface.type === typeFilter.value);
    }
    if (search) {
        list = list.filter((iface) => {
            const haystack = [
                iface.name,
                iface.type,
                iface.reachable_on,
                iface.port,
                iface.transport_id,
                iface.network_id,
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();
            return haystack.includes(search);
        });
    }
    return list.sort((a, b) => (b.last_heard || 0) - (a.last_heard || 0));
});

const pagedDiscoveredInterfaces = computed(() => {
    const start = (discoveredPage.value - 1) * discoveredPageSize.value;
    return sortedDiscoveredInterfaces.value.slice(start, start + discoveredPageSize.value);
});

const discoveredPageCount = computed(() => {
    return Math.max(1, Math.ceil(sortedDiscoveredInterfaces.value.length / discoveredPageSize.value));
});

const discoveredRangeStart = computed(() => {
    if (sortedDiscoveredInterfaces.value.length === 0) return 0;
    return (discoveredPage.value - 1) * discoveredPageSize.value + 1;
});

const discoveredRangeEnd = computed(() => {
    return Math.min(discoveredPage.value * discoveredPageSize.value, sortedDiscoveredInterfaces.value.length);
});

const interfacesWithLocation = computed(() => {
    return discoveredInterfaces.value.filter((iface) => iface.latitude != null && iface.longitude != null);
});

const activeInterfaceStats = computed(() => {
    return Object.values(interfaceStats.value || {});
});

const tabChipClass = computed(() => {
    return (isActive) => (isActive ? "primary-chip text-xs" : "secondary-chip text-xs");
});

const discoveredActiveTransportIds = computed(() => {
    const set = new Set();
    discoveredActive.value.forEach((a) => {
        if (a.transport_id) {
            set.add(String(a.transport_id).toLowerCase());
        }
    });
    return set;
});

const discoveredEmptyMessage = computed(() => {
    if (!isReticulumRunning.value) {
        return "LXMF/Reticulum is not running. Discovery cannot listen for announces.";
    }
    if (!discoveryConfig.value.discover_interfaces) {
        return "Discovery is disabled. Enable it to start listening for announces.";
    }
    return "Discovery is working, be patient while it waits for announces.";
});

const discoveryAutoconnectMetadataPresent = computed(() => {
    const fromActive = (discoveredActive.value || []).some(
        (a) => a.autoconnect_source != null && a.autoconnect_source !== undefined
    );
    const fromStats = (activeInterfaceStats.value || []).some(
        (s) => s.autoconnect_source != null && s.autoconnect_source !== undefined
    );
    return fromActive || fromStats;
});

function onIdentitySwitched() {
    discoveredInterfaces.value = [];
    discoveredActive.value = [];
    loadInterfaces();
    updateInterfaceStats();
    loadDiscoveryConfig();
    loadDiscoveredInterfaces();
}

function onWebsocketReconnected() {
    loadInterfaces();
    updateInterfaceStats();
    loadDiscoveryConfig();
    loadDiscoveredInterfaces();
}

function startInterfacePollIntervals() {
    clearInterval(reloadInterval);
    clearInterval(discoveryInterval);
    reloadInterval = null;
    discoveryInterval = null;
    const prefs = loadBatterySaverPrefs();
    const liveReady = useNetworkStore().liveTransportReady === true;
    const saverStatsMs =
        prefs.enabled && prefs.reduceInterfacesDiscovery ? prefs.interfacesStatsPollSeconds * 1000 : null;
    const saverDiscoveryMs =
        prefs.enabled && prefs.reduceInterfacesDiscovery ? prefs.interfacesDiscoveryPollSeconds * 1000 : null;
    const plan = interfacePollPlan({
        liveReady,
        documentHidden: documentIsHidden(),
        saverStatsMs,
        saverDiscoveryMs,
    });
    if (plan.statsMs != null) {
        const statsMs = plan.statsMs;
        reloadInterval = setInterval(() => {
            if (documentIsHidden()) {
                clearInterval(reloadInterval);
                reloadInterval = null;
                return;
            }
            updateInterfaceStats();
        }, statsMs);
    }
    if (plan.discoveryMs != null) {
        const discoveryMs = plan.discoveryMs;
        discoveryInterval = setInterval(() => {
            if (documentIsHidden()) {
                clearInterval(discoveryInterval);
                discoveryInterval = null;
                return;
            }
            loadDiscoveredInterfaces();
        }, discoveryMs);
    }
}

function relaunch() {
    DesktopUtils.relaunch();
}

function trackInterfaceChange(interfaceName = null) {
    useInterfaceChangesStore().hasPendingInterfaceChanges = true;
    if (interfaceName) {
        useInterfaceChangesStore().modifiedInterfaceNames.add(interfaceName);
    }
}

function untrackInterfaceChange(interfaceName) {
    // A change that was applied live via RNS interface management
    // no longer needs a full stack restart.
    const store = useInterfaceChangesStore();
    if (interfaceName) {
        store.modifiedInterfaceNames.delete(interfaceName);
    }
    if (store.modifiedInterfaceNames.size === 0) {
        store.hasPendingInterfaceChanges = false;
    }
}

async function loadInterfaces() {
    const seq = ++loadInterfacesSeq;
    try {
        const response = await window.api.get(apiPath("/reticulum/interfaces"));
        if (seq !== loadInterfacesSeq) {
            return;
        }
        interfaces.value = response.data.interfaces;

        // also check app info for running state
        const appInfoResponse = await window.api.get(apiPath("/app/info"));
        if (seq !== loadInterfacesSeq) {
            return;
        }
        isReticulumRunning.value = appInfoResponse.data.app_info.is_reticulum_running;
    } catch {
        // do nothing if failed to load interfaces
    } finally {
        if (seq === loadInterfacesSeq) {
            interfacesLoaded.value = true;
        }
    }
}

async function updateInterfaceStats() {
    try {
        // fetch interface stats
        const response = await window.api.get(apiPath("/interface-stats"));

        // Replace the map so deleted/renamed interfaces do not keep
        // stale Connected indicators for discovery peers.
        const nextStats = {};
        const interfaces = response.data.interface_stats?.interfaces ?? [];
        for (const iface of interfaces) {
            const key = iface.interface_name ?? iface.short_name;
            if (key) {
                nextStats[key] = iface;
            }
        }
        interfaceStats.value = nextStats;
    } catch {
        // do nothing if failed to load interfaces
    }
}

async function enableInterface(interfaceName) {
    // enable interface
    try {
        const response = await window.api.post(apiPath("/reticulum/interfaces/enable"), {
            name: interfaceName,
        });
        if (response?.data?.applied_live === true) {
            untrackInterfaceChange(interfaceName);
        } else {
            trackInterfaceChange(interfaceName);
        }
    } catch (e) {
        DialogUtils.alert(e?.response?.data?.error || e?.response?.data?.message || t("interfaces.failed_enable"));
        console.log(e);
    }

    // reload interfaces
    await loadInterfaces();
}

async function disableInterface(interfaceName) {
    // disable interface
    try {
        const response = await window.api.post(apiPath("/reticulum/interfaces/disable"), {
            name: interfaceName,
        });
        if (response?.data?.applied_live === true) {
            untrackInterfaceChange(interfaceName);
        } else {
            trackInterfaceChange(interfaceName);
        }
    } catch (e) {
        DialogUtils.alert(e?.response?.data?.error || e?.response?.data?.message || t("interfaces.failed_disable"));
        console.log(e);
    }

    // reload interfaces
    await loadInterfaces();
}

async function restartInterface(interfaceName) {
    // live reload via RNS 1.5.5 interface management
    try {
        const response = await window.api.post(apiPath("/reticulum/interfaces/reload"), {
            name: interfaceName,
        });
        ToastUtils.success(response?.data?.message || t("interfaces.reloaded"));
        untrackInterfaceChange(interfaceName);
    } catch (e) {
        DialogUtils.alert(
            e?.response?.data?.error || e?.response?.data?.message || t("interfaces.failed_reload_interface")
        );
        console.log(e);
    }

    // reload interfaces
    await loadInterfaces();
}

async function editInterface(interfaceName) {
    router.push({
        name: "interfaces.edit",
        query: {
            interface_name: interfaceName,
        },
    });
}

async function deleteInterface(interfaceName) {
    // ask user to confirm deleting conversation history
    if (!(await DialogUtils.confirm(t("interfaces.delete_confirm")))) {
        return;
    }

    // delete interface
    try {
        const response = await window.api.post(apiPath("/reticulum/interfaces/delete"), {
            name: interfaceName,
        });
        if (response?.data?.applied_live === true) {
            untrackInterfaceChange(interfaceName);
        } else {
            trackInterfaceChange(interfaceName);
        }
    } catch (e) {
        DialogUtils.alert(t("interfaces.failed_delete"));
        console.log(e);
    }

    // reload interfaces
    await loadInterfaces();
}

async function exportInterfaces() {
    try {
        // fetch exported interfaces
        const response = await window.api.post(apiPath("/reticulum/interfaces/export"));

        // download file to browser
        await DownloadUtils.downloadFile("meshchat_interfaces.txt", new Blob([response.data]));
    } catch (e) {
        DialogUtils.alert(t("interfaces.failed_export_all"));
        console.error(e);
    }
}

async function exportInterface(interfaceName) {
    try {
        // fetch exported interfaces
        const response = await window.api.post(apiPath("/reticulum/interfaces/export"), {
            selected_interface_names: [interfaceName],
        });

        // download file to browser
        await DownloadUtils.downloadFile(`${interfaceName}.txt`, new Blob([response.data]));
    } catch (e) {
        DialogUtils.alert(t("interfaces.failed_export_single"));
        console.error(e);
    }
}

async function shareInterface(iface) {
    try {
        const response = await window.api.post(apiPath("/reticulum/interfaces/export"), {
            selected_interface_names: [iface._name],
        });
        const text = typeof response.data === "string" ? response.data : String(response.data || "");
        await copyTextToClipboard(text);
        ToastUtils.success(t("interfaces.copied_share"));
    } catch (e) {
        DialogUtils.alert(t("interfaces.failed_export_single"));
        console.error(e);
    }
}

function showImportInterfacesModal() {
    importInterfacesModalRef.value.show();
}

function onImportInterfacesModalDismissed(imported = false, appliedLive = false) {
    // reload interfaces as something may have been imported
    loadInterfaces();
    // imported interfaces are attached live by the backend. Only
    // flag a restart when that did not take.
    if (imported && !appliedLive) {
        trackInterfaceChange();
    }
}

async function loadDiscoveredInterfaces() {
    const seq = ++loadDiscoveredInterfacesSeq;
    try {
        const response = await window.api.get(apiPath("/reticulum/discovered-interfaces"));
        if (seq !== loadDiscoveredInterfacesSeq) {
            return false;
        }
        const incoming = response.data?.interfaces ?? [];
        const active = response.data?.active ?? [];

        const merged = new Map();
        const existingByKey = new Map();
        discoveredInterfaces.value.forEach((iface) => {
            existingByKey.set(discoveryKey(iface), iface);
        });
        const addOrUpdate = (iface, isNew = false) => {
            const key = discoveryKey(iface);
            const existing = merged.get(key) || existingByKey.get(key);
            const lastHeard = iface.last_heard ?? existing?.last_heard ?? Math.floor(Date.now() / 1000);
            merged.set(key, {
                ...existing,
                ...iface,
                last_heard: lastHeard,
                __isNew: isNew || existing?.__isNew,
            });
        };

        discoveredInterfaces.value.forEach((iface) => addOrUpdate(iface, false));
        incoming.forEach((iface) => addOrUpdate(iface, true));

        // Bound the accumulation: keep the most recently heard entries.
        const mergedList = Array.from(merged.values());
        const cap = discoveredInterfacesCap.value;
        if (mergedList.length > cap) {
            mergedList.sort((a, b) => (b.last_heard ?? 0) - (a.last_heard ?? 0));
            mergedList.length = cap;
        }
        if (seq !== loadDiscoveredInterfacesSeq) {
            return false;
        }
        discoveredInterfaces.value = mergedList;
        discoveredActive.value = active;
        return true;
    } catch (e) {
        console.log(e);
        return false;
    }
}

function isDiscoveredConnected(iface) {
    const reach = iface.reachable_on;
    const port = iface.port;
    const nid = iface.network_id ? String(iface.network_id).toLowerCase() : null;
    if (iface.transport_id && discoveredActiveTransportIds.value.has(String(iface.transport_id).toLowerCase())) {
        return true;
    }
    const hasMeta = discoveryAutoconnectMetadataPresent.value;
    for (const a of discoveredActive.value || []) {
        const host = a.target_host || a.remote || a.listen_ip;
        const p = a.target_port || a.listen_port;
        if (!host || p == null || !reach || port == null) continue;
        if (String(host) !== String(reach) || Number(p) !== Number(port)) continue;
        const asrc = a.autoconnect_source;
        if (asrc != null && asrc !== undefined) {
            if (nid !== null && String(asrc).toLowerCase() !== nid) continue;
            return true;
        }
        if (!hasMeta) return true;
    }
    return activeInterfaceStats.value.some((s) => {
        const hostMatch =
            (s.target_host && reach && s.target_host === reach) || (s.remote && reach && s.remote === reach);
        const portMatch =
            (s.target_port && port && Number(s.target_port) === Number(port)) ||
            (s.listen_port && port && Number(s.listen_port) === Number(port));
        if (!hostMatch || !portMatch || !interfaceStatLinkUp(s)) return false;
        const asrc = s.autoconnect_source;
        if (asrc != null && asrc !== undefined) {
            if (nid !== null) return String(asrc).toLowerCase() === nid;
            return true;
        }
        return !hasMeta;
    });
}

function goToMap(iface) {
    if (iface.latitude == null || iface.longitude == null) return;
    router.push({
        name: "map",
        query: {
            lat: iface.latitude,
            lon: iface.longitude,
            label: iface.name,
        },
    });
}

function mapAllDiscovered() {
    router.push({
        name: "map",
        query: { view: "discovered" },
    });
}

function discoveredBytes(iface) {
    if (!isDiscoveredConnected(iface)) return null;

    const tid = iface.transport_id ? String(iface.transport_id).toLowerCase() : null;
    if (tid) {
        const byTid = (discoveredActive.value || []).find((a) => {
            if (!a.transport_id) return false;
            if (String(a.transport_id).toLowerCase() !== tid) return false;
            return interfaceStatLinkUp(a);
        });
        if (byTid && (byTid.txb !== undefined || byTid.rxb !== undefined)) {
            return {
                tx: formatBytes(byTid.txb ?? 0),
                rx: formatBytes(byTid.rxb ?? 0),
            };
        }
    }

    const reach = iface.reachable_on;
    const port = iface.port;
    const nid = iface.network_id ? String(iface.network_id).toLowerCase() : null;
    const hasMeta = discoveryAutoconnectMetadataPresent.value;

    const byActive = (discoveredActive.value || []).find((a) => {
        const host = a.target_host || a.remote || a.listen_ip;
        const p = a.target_port || a.listen_port;
        if (!host || p == null || !reach || port == null) return false;
        if (String(host) !== String(reach) || Number(p) !== Number(port)) return false;
        if (!interfaceStatLinkUp(a)) return false;
        const asrc = a.autoconnect_source;
        if (asrc != null && asrc !== undefined) {
            if (nid !== null) return String(asrc).toLowerCase() === nid;
            return true;
        }
        return !hasMeta;
    });
    if (byActive && (byActive.txb !== undefined || byActive.rxb !== undefined)) {
        return {
            tx: formatBytes(byActive.txb ?? 0),
            rx: formatBytes(byActive.rxb ?? 0),
        };
    }

    const stats = activeInterfaceStats.value || [];
    const match = stats.find((s) => {
        const host = s.target_host || s.remote || s.listen_ip;
        const p = s.target_port || s.listen_port;
        if (!host || !reach || port == null || p == null) return false;
        if (String(host) !== String(reach) || Number(p) !== Number(port)) return false;
        if (!interfaceStatLinkUp(s)) return false;
        const asrc = s.autoconnect_source;
        if (asrc != null && asrc !== undefined) {
            if (nid !== null) return String(asrc).toLowerCase() === nid;
            return true;
        }
        return !hasMeta;
    });
    if (!match || (match.txb === undefined && match.rxb === undefined)) return null;
    return {
        tx: formatBytes(match.txb ?? 0),
        rx: formatBytes(match.rxb ?? 0),
    };
}

function formatBytes(bytes) {
    return Utils.formatBytes(bytes || 0);
}

async function loadDiscoveryConfig() {
    try {
        const response = await window.api.get(apiPath("/reticulum/discovery"));
        const discovery = response.data?.discovery ?? {};
        discoveryConfig.value.discover_interfaces = parseBool(discovery.discover_interfaces);
        discoveryConfig.value.interface_discovery_sources = discovery.interface_discovery_sources ?? "";
        discoveryConfig.value.interface_discovery_whitelist = discovery.interface_discovery_whitelist ?? "";
        discoveryConfig.value.interface_discovery_blacklist = discovery.interface_discovery_blacklist ?? "";
        discoveryConfig.value.required_discovery_value =
            discovery.required_discovery_value !== undefined &&
            discovery.required_discovery_value !== null &&
            discovery.required_discovery_value !== ""
                ? Number(discovery.required_discovery_value)
                : null;
        discoveryConfig.value.autoconnect_discovered_interfaces =
            discovery.autoconnect_discovered_interfaces !== undefined &&
            discovery.autoconnect_discovered_interfaces !== null &&
            discovery.autoconnect_discovered_interfaces !== ""
                ? Number(discovery.autoconnect_discovered_interfaces)
                : null;
        discoveryConfig.value.default_gravity =
            discovery.default_gravity !== undefined &&
            discovery.default_gravity !== null &&
            discovery.default_gravity !== ""
                ? Number(discovery.default_gravity)
                : null;
        const numericOrNull = (value) => (value !== undefined && value !== null && value !== "" ? Number(value) : null);
        discoveryConfig.value.discovered_interfaces_max_return = numericOrNull(
            discovery.discovered_interfaces_max_return
        );
        discoveryConfig.value.interface_discovery_unknown_after_days = numericOrNull(
            discovery.interface_discovery_unknown_after_days
        );
        discoveryConfig.value.interface_discovery_stale_after_days = numericOrNull(
            discovery.interface_discovery_stale_after_days
        );
        discoveryConfig.value.interface_discovery_remove_after_days = numericOrNull(
            discovery.interface_discovery_remove_after_days
        );
        discoveryConfig.value.autoconnect_interface_mode = discovery.autoconnect_interface_mode ?? "";
        discoveryConfig.value.autoconnect_interface_gravity =
            discovery.autoconnect_interface_gravity !== undefined &&
            discovery.autoconnect_interface_gravity !== null &&
            discovery.autoconnect_interface_gravity !== ""
                ? Number(discovery.autoconnect_interface_gravity)
                : null;
        discoveryConfig.value.autoconnect_announces_to_internal = parseBool(
            discovery.autoconnect_announces_to_internal ?? false
        );
        discoveryConfig.value.autoconnect_unverified_implementations = parseBool(
            discovery.autoconnect_unverified_implementations ?? false
        );
        discoveryConfig.value.default_bootstrap_only = parseBool(discovery.default_bootstrap_only ?? false);
        discoveryConfig.value.network_identity = discovery.network_identity ?? "";
    } catch (e) {
        console.log(e);
    }
}

async function saveDiscoveryConfig() {
    if (savingDiscovery.value) return;
    savingDiscovery.value = true;
    try {
        ToastUtils.loading(t("app.reloading_rns"), 0, "interfaces-discovery-save");
        const payload = {
            discover_interfaces: discoveryConfig.value.discover_interfaces,
            interface_discovery_sources: discoveryConfig.value.interface_discovery_sources || null,
            interface_discovery_whitelist: discoveryConfig.value.interface_discovery_whitelist || null,
            interface_discovery_blacklist: discoveryConfig.value.interface_discovery_blacklist || null,
            required_discovery_value:
                discoveryConfig.value.required_discovery_value === null ||
                discoveryConfig.value.required_discovery_value === ""
                    ? null
                    : Number(discoveryConfig.value.required_discovery_value),
            autoconnect_discovered_interfaces:
                discoveryConfig.value.autoconnect_discovered_interfaces === null ||
                discoveryConfig.value.autoconnect_discovered_interfaces === ""
                    ? null
                    : Number(discoveryConfig.value.autoconnect_discovered_interfaces),
            default_gravity:
                discoveryConfig.value.default_gravity === null || discoveryConfig.value.default_gravity === ""
                    ? null
                    : Number(discoveryConfig.value.default_gravity),
            autoconnect_interface_mode: discoveryConfig.value.autoconnect_interface_mode || null,
            autoconnect_interface_gravity:
                discoveryConfig.value.autoconnect_interface_gravity === null ||
                discoveryConfig.value.autoconnect_interface_gravity === ""
                    ? null
                    : Number(discoveryConfig.value.autoconnect_interface_gravity),
            autoconnect_announces_to_internal: discoveryConfig.value.autoconnect_announces_to_internal === true,
            autoconnect_unverified_implementations:
                discoveryConfig.value.autoconnect_unverified_implementations === true,
            default_bootstrap_only: discoveryConfig.value.default_bootstrap_only,
            discovered_interfaces_max_return:
                discoveryConfig.value.discovered_interfaces_max_return === null ||
                discoveryConfig.value.discovered_interfaces_max_return === ""
                    ? null
                    : Number(discoveryConfig.value.discovered_interfaces_max_return),
            interface_discovery_unknown_after_days:
                discoveryConfig.value.interface_discovery_unknown_after_days === null ||
                discoveryConfig.value.interface_discovery_unknown_after_days === ""
                    ? null
                    : Number(discoveryConfig.value.interface_discovery_unknown_after_days),
            interface_discovery_stale_after_days:
                discoveryConfig.value.interface_discovery_stale_after_days === null ||
                discoveryConfig.value.interface_discovery_stale_after_days === ""
                    ? null
                    : Number(discoveryConfig.value.interface_discovery_stale_after_days),
            interface_discovery_remove_after_days:
                discoveryConfig.value.interface_discovery_remove_after_days === null ||
                discoveryConfig.value.interface_discovery_remove_after_days === ""
                    ? null
                    : Number(discoveryConfig.value.interface_discovery_remove_after_days),
            network_identity: discoveryConfig.value.network_identity || null,
        };

        await window.api.patch(apiPath("/reticulum/discovery"), payload);
        ToastUtils.dismiss("interfaces-discovery-save");
        ToastUtils.success(t("interfaces.discovery_settings_saved"));
        await loadDiscoveryConfig();
    } catch (e) {
        ToastUtils.dismiss("interfaces-discovery-save");
        ToastUtils.error(t("interfaces.failed_save_discovery"));
        console.log(e);
    } finally {
        savingDiscovery.value = false;
    }
}

async function exportDiscoveredInterfaces() {
    if (exportingDiscoveredInterfaces.value) return;
    exportingDiscoveredInterfaces.value = true;
    try {
        const response = await window.api.get(apiPath("/reticulum/discovered-interfaces/export"), {
            responseType: "blob",
        });
        const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
        await DownloadUtils.downloadFromApiResponse(response, `meshchatx-discovered-interfaces-${stamp}.zip`);
    } catch (e) {
        ToastUtils.error(t("interfaces.discovered_export_failed"));
        console.log(e);
    } finally {
        exportingDiscoveredInterfaces.value = false;
    }
}

function onImportDiscoveredClick() {
    discoveredImportInputRef.value?.click();
}

async function onDiscoveredImportFile(event) {
    const file = event?.target?.files?.[0];
    if (event?.target) {
        event.target.value = null;
    }
    if (!file) return;
    importingDiscoveredInterfaces.value = true;
    try {
        const encoded = await readFileAsBase64(file);
        const response = await window.api.post(apiPath("/reticulum/discovered-interfaces/import"), {
            data: encoded,
        });
        const imported = response.data?.imported ?? 0;
        const skipped = response.data?.skipped ?? 0;
        ToastUtils.success(t("interfaces.discovered_import_result", { imported, skipped }));
        await refreshDiscoveredInterfacesList();
    } catch (e) {
        ToastUtils.error(t("interfaces.discovered_import_failed"));
        console.log(e);
    } finally {
        importingDiscoveredInterfaces.value = false;
    }
}

function toggleDiscoveryActionsMenu(iface) {
    const key = discoveryKey(iface);
    openDiscoveryActionKey.value = openDiscoveryActionKey.value === key ? null : key;
}

function closeDiscoveryActionsMenu() {
    openDiscoveryActionKey.value = null;
}

function isDiscoveredBlacklisted(iface) {
    const blacklist = normalizeDiscoveryPatternInput(discoveryConfig.value.interface_discovery_blacklist).map(
        (pattern) => sanitizeDiscoveryPattern(pattern).toLowerCase()
    );
    if (!blacklist.length) return false;
    const candidates = discoveryFilterCandidates(iface);
    return blacklist.some((pattern) => candidates.some((candidate) => matchesDiscoveryGlob(pattern, candidate)));
}

async function addDiscoveredInterfaceToList(iface, action) {
    if (savingDiscoveryAction.value) return;
    const token = discoveryPatternToken(iface);
    openDiscoveryActionKey.value = null;
    if (!token) {
        ToastUtils.error("Unable to identify a filter token from this announce");
        return;
    }

    savingDiscoveryAction.value = true;
    try {
        const whitelist = normalizeDiscoveryPatternInput(discoveryConfig.value.interface_discovery_whitelist);
        const blacklist = normalizeDiscoveryPatternInput(discoveryConfig.value.interface_discovery_blacklist);
        const tokenLower = token.toLowerCase();
        const dedupe = (list) =>
            list.filter(
                (entry, index, arr) =>
                    arr.findIndex((candidate) => candidate.toLowerCase() === entry.toLowerCase()) === index
            );

        let nextWhitelist = [...whitelist];
        let nextBlacklist = [...blacklist];
        if (action === "allow") {
            nextWhitelist.push(token);
            nextWhitelist = dedupe(nextWhitelist);
            nextBlacklist = nextBlacklist.filter((entry) => entry.toLowerCase() !== tokenLower);
        } else {
            nextBlacklist.push(token);
            nextBlacklist = dedupe(nextBlacklist);
            nextWhitelist = nextWhitelist.filter((entry) => entry.toLowerCase() !== tokenLower);
        }

        const payload = {
            interface_discovery_whitelist: nextWhitelist.length ? nextWhitelist.join(",") : null,
            interface_discovery_blacklist: nextBlacklist.length ? nextBlacklist.join(",") : null,
        };
        await window.api.patch(apiPath("/reticulum/discovery"), payload);
        discoveryConfig.value.interface_discovery_whitelist = payload.interface_discovery_whitelist || "";
        discoveryConfig.value.interface_discovery_blacklist = payload.interface_discovery_blacklist || "";
        ToastUtils.success(
            action === "allow" ? `Added ${token} to discovery whitelist` : `Added ${token} to discovery blacklist`
        );
    } catch (e) {
        ToastUtils.error(t("interfaces.failed_save_discovery"));
        console.log(e);
    } finally {
        savingDiscoveryAction.value = false;
    }
}

function copyDiscoveredConfigEntry(iface) {
    openDiscoveryActionKey.value = null;
    const entry = iface?.config_entry;
    if (!entry) {
        ToastUtils.error(t("interfaces.discovered_no_config"));
        return;
    }
    copyToClipboard(entry, t("interfaces.discovered_config_block"));
}

function useDiscoveredInterface(iface) {
    openDiscoveryActionKey.value = null;
    if (!iface) return;
    const prefill = {
        name: iface.name || "",
        type: iface.type || null,
        target_host: iface.reachable_on || iface.target_host || iface.remote || null,
        target_port: iface.port || iface.target_port || null,
        transport_identity: iface.transport_id || iface.transport_identity || null,
        network_name: discoveredNetworkName(iface),
        passphrase: discoveredPassphrase(iface),
        discoverable: iface.discoverable || null,
        config_entry: iface.config_entry || null,
        frequency: iface.frequency ?? null,
        bandwidth: iface.bandwidth ?? null,
        spreadingfactor: iface.sf ?? iface.spreadingfactor ?? null,
        codingrate: iface.cr ?? iface.codingrate ?? null,
        latitude: iface.latitude ?? null,
        longitude: iface.longitude ?? null,
        height: iface.height ?? null,
    };
    setDiscoveredInterfacePrefill(prefill);
    router.push({
        name: "interfaces.add",
        query: { from_discovered: "1" },
    });
}

async function refreshDiscoveredInterfacesList() {
    const ok = await loadDiscoveredInterfaces();
    if (ok) {
        ToastUtils.success(t("interfaces.discovery_list_refreshed"));
    } else {
        ToastUtils.error(t("interfaces.discovery_list_refresh_failed"));
    }
}

function filterChipClass(isActive) {
    return isActive ? "primary-chip text-xs" : "secondary-chip text-xs";
}

async function reloadRns() {
    if (reloadingRns.value) return;

    try {
        reloadingRns.value = true;
        ToastUtils.loading(t("app.reloading_rns"), 0, "interfaces-rns-reload");
        const response = await window.api.post(apiPath("/reticulum/reload"));
        ToastUtils.success(response.data.message);
        useInterfaceChangesStore().hasPendingInterfaceChanges = false;
        useInterfaceChangesStore().modifiedInterfaceNames.clear();
        await loadInterfaces();
    } catch (e) {
        ToastUtils.error(e.response?.data?.error || t("interfaces.failed_reload"));
        console.error(e);
    } finally {
        ToastUtils.dismiss("interfaces-rns-reload");
        reloadingRns.value = false;
    }
}

watch(discoveredStatusFilter, (value) => {
    discoveredPage.value = 1;
    try {
        localStorage.setItem(STORAGE_KEYS.INTERFACES_DISCOVERED_STATUS_FILTER, value);
    } catch {
        /* ignore */
    }
});

watch(searchTerm, () => {
    discoveredPage.value = 1;
});

watch(typeFilter, () => {
    discoveredPage.value = 1;
});

watch(discoveredPageCount, (count) => {
    if (discoveredPage.value > count) {
        discoveredPage.value = count;
    }
});

watch(sortedDiscoveredInterfaces, () => {
    if (discoveredPage.value > discoveredPageCount.value) {
        discoveredPage.value = discoveredPageCount.value;
    }
});

onMounted(() => {
    try {
        const df = localStorage.getItem(STORAGE_KEYS.INTERFACES_DISCOVERED_STATUS_FILTER);
        if (df === "all" || df === "connected") {
            discoveredStatusFilter.value = df;
        }
    } catch {
        /* ignore */
    }
    loadInterfaces();
    updateInterfaceStats();
    loadDiscoveryConfig();
    loadDiscoveredInterfaces();

    _batterySaverPrefsHandler = () => {
        startInterfacePollIntervals();
    };
    GlobalEmitter.on(BATTERY_SAVER_CHANGED_EVENT, _batterySaverPrefsHandler);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    _liveTransportReadyWatch = watch(
        () => useNetworkStore().liveTransportReady,
        () => {
            startInterfacePollIntervals();
        }
    );
    _interfacesVis = { hidden: documentIsHidden() };
    _interfacesResume = { last: null };
    _interfacesVisibilityHandler = () => {
        const edge = noteVisibilityEdge(_interfacesVis, documentIsHidden());
        if (!edge.changed) {
            return;
        }
        startInterfacePollIntervals();
        if (!edge.becameVisible || !takeVisibleResume(_interfacesResume)) {
            return;
        }
        updateInterfaceStats();
        loadDiscoveredInterfaces();
    };
    document.addEventListener("visibilitychange", _interfacesVisibilityHandler);
    startInterfacePollIntervals();
});

onBeforeUnmount(() => {
    clearInterval(reloadInterval);
    clearInterval(discoveryInterval);
    if (_interfacesVisibilityHandler && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", _interfacesVisibilityHandler);
        _interfacesVisibilityHandler = null;
    }
    if (_batterySaverPrefsHandler) {
        GlobalEmitter.off(BATTERY_SAVER_CHANGED_EVENT, _batterySaverPrefsHandler);
    }
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    if (typeof _liveTransportReadyWatch === "function") {
        _liveTransportReadyWatch();
        _liveTransportReadyWatch = null;
    }
});

defineExpose({
    interfaces,
    interfaceStats,
    interfacesWithStats,
    filteredInterfaces,
    discoveredInterfaces,
    sortedDiscoveredInterfaces,
    pagedDiscoveredInterfaces,
    discoveredPage,
    discoveredPageSize,
    discoveredPageCount,
    discoveredRangeStart,
    discoveredRangeEnd,
    discoveredStatusFilter,
    discoveryConfig,
    loadInterfaces,
    updateInterfaceStats,
    loadDiscoveredInterfaces,
    reloadRns,
    discoveredNetworkName,
    discoveredPassphrase,
    maskPassphrase,
    copyDiscoveredConfigEntry,
    useDiscoveredInterface,
    setStatusFilter,
    searchTerm,
    typeFilter,
});
</script>

<style scoped>
@reference "../../style.css";
.interfaces-section {
    @apply w-full border-b border-sem-border dark:border-sem-border py-4 sm:py-6;
}
.interfaces-section--hero {
    @apply border-b border-sem-border dark:border-sem-border py-4 sm:py-6;
}
.interfaces-subpanel {
    @apply mt-4 pt-4 border-t border-sem-border dark:border-sem-border first:mt-0 first:pt-0 first:border-0;
}
.fill-up::before {
    content: "";
    position: absolute;
    inset: 0;
    background: currentColor;
    opacity: 0.15;
    border-radius: inherit;
    animation: fillUp 1.5s ease-in-out infinite;
    pointer-events: none;
}
@keyframes fillUp {
    0% {
        clip-path: inset(100% 0 0 0);
    }
    50% {
        clip-path: inset(0% 0 0 0);
    }
    100% {
        clip-path: inset(0% 0 0 0);
    }
}
</style>
