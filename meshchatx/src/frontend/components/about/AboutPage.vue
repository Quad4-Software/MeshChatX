<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <div
            class="flex-1 overflow-y-auto overflow-x-hidden w-full min-w-0 px-3 sm:px-5 md:px-5 lg:px-8 py-4 sm:py-6 text-sem-fg"
        >
            <div class="space-y-0 w-full max-w-4xl mx-auto pb-16 sm:pb-24 min-w-0">
                <div v-if="!appInfo" class="about-section h-[51rem] animate-pulse" aria-hidden="true" />
                <AboutLoadedHeader
                    v-if="appInfo"
                    v-model:show-contact-support="showContactSupport"
                    :app-info="appInfo"
                    :logo-url="logoUrl"
                    :about-display-version="aboutDisplayVersion"
                    :about-channel-label="aboutChannelLabel"
                    :about-channel-badge-class="aboutChannelBadgeClass"
                    :formatted-ui-build-date="formattedUiBuildDate"
                    :is-desktop="isDesktop"
                    :reloading-rns="reloadingRns"
                    :about-show-channel-prompt-details="aboutShowChannelPromptDetails"
                    :about-channel-notes="aboutChannelNotes"
                    :about-focus-areas="aboutFocusAreas"
                    :about-bug-report-steps="aboutBugReportSteps"
                    :about-bug-report-target="aboutBugReportTarget"
                    :developer-lxmf-primary="developerLxmfPrimary"
                    :developer-lxmf-alternate="developerLxmfAlternate"
                    :monero-donate-address="moneroDonateAddress"
                    :show-tutorial="showTutorial"
                    :show-changelog="showChangelog"
                    :relaunch="relaunch"
                    :restart-rns="restartRns"
                    :shutdown="shutdown"
                    :on-about-bug-report-action="onAboutBugReportAction"
                    :copy-value="copyValue"
                    :format-bytes="formatBytes"
                />

                <div class="space-y-6">
                    <AboutSecuritySection
                        :app-info="appInfo"
                        :sandbox-summary-type-key="sandboxSummaryTypeKey"
                        :sandbox-feature-cards="sandboxFeatureCards"
                        :sandbox-summary-active="sandboxSummaryActive"
                        :status-pill-class="statusPillClass"
                        :acknowledge-integrity="acknowledgeIntegrity"
                        :sandbox-card-class="sandboxCardClass"
                        :sandbox-icon-class="sandboxIconClass"
                        :sandbox-badge-class="sandboxBadgeClass"
                    />

                    <AboutSessionsSection
                        :active-session-count="activeSessionCount"
                        :active-sessions="activeSessions"
                        :format-session-connected-at="formatSessionConnectedAt"
                    />

                    <AboutTechInfoSection
                        :app-info="appInfo"
                        :is-desktop="isDesktop"
                        :show-reticulum-config-file="showReticulumConfigFile"
                        :show-database-file="showDatabaseFile"
                    />

                    <AboutUsageSection
                        :app-info="appInfo"
                        :show-host-battery="showHostBattery"
                        :battery-saver-prefs="batterySaverPrefs"
                        :battery-saver-active-measures="batterySaverActiveMeasures"
                        :top-memory-consumer-label="topMemoryConsumerLabel"
                        :top-cpu-consumer-label="topCpuConsumerLabel"
                        :battery-usage-label="batteryUsageLabel"
                        :battery-usage-tone-class="batteryUsageToneClass"
                        :battery-usage-share-label="batteryUsageShareLabel"
                        :process-uptime-label="processUptimeLabel"
                        :path-table-size-label="pathTableSizeLabel"
                        :memory-pressure-label="memoryPressureLabel"
                        :memory-pressure-tone-class="memoryPressureToneClass"
                        :battery-status-tone-class="batteryStatusToneClass"
                        :battery-status-icon="batteryStatusIcon"
                        :battery-status-label="batteryStatusLabel"
                        :format-bytes="formatBytes"
                        :format-cpu-percent="formatCpuPercent"
                    />

                    <AboutDependencySection
                        :app-info="appInfo"
                        :logo-url="logoUrl"
                        :about-display-version="aboutDisplayVersion"
                        :runtime-info="runtimeInfo"
                    />

                    <div class="about-section">
                        <AboutDatabaseHealthSection
                            :database-action-in-progress="databaseActionInProgress"
                            :health-loading="healthLoading"
                            :get-database-health="getDatabaseHealth"
                            :vacuum-database="vacuumDatabase"
                            :run-auto-recover="runAutoRecover"
                            :run-recovery="runRecovery"
                            :database-health="databaseHealth"
                            :format-bytes="formatBytes"
                        />

                        <div id="about-database-backups" class="border-t border-sem-border pt-8 space-y-8">
                            <!-- Backups -->
                            <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                                <div class="space-y-1">
                                    <div class="font-black text-sem-fg text-sm tracking-tight flex items-center gap-2">
                                        <MaterialDesignIcon
                                            icon-name="content-save-all"
                                            class="size-4 text-sem-accent"
                                        />
                                        {{ $t("about.database_backups_title") }}
                                    </div>
                                    <div class="text-xs text-sem-fg-muted">
                                        {{ $t("about.database_backups_desc") }}
                                    </div>
                                </div>
                                <div class="flex flex-col sm:flex-row gap-2 shrink-0">
                                    <button
                                        type="button"
                                        class="primary-chip px-5! py-2.5! text-sm"
                                        :disabled="backupInProgress"
                                        @click="backupDatabase"
                                    >
                                        <MaterialDesignIcon icon-name="download" class="size-4 shrink-0" />
                                        <span v-if="backupInProgress">{{ $t("about.downloading") }}</span>
                                        <span v-else>{{ $t("about.download_backup") }}</span>
                                    </button>
                                    <button
                                        type="button"
                                        class="secondary-chip px-5! py-2.5! text-sm"
                                        :disabled="restoreInProgress"
                                        @click="$refs.restoreFileInput?.click()"
                                    >
                                        <MaterialDesignIcon icon-name="upload" class="size-4 shrink-0" />
                                        <span v-if="restoreInProgress">{{ $t("about.restoring") }}</span>
                                        <span v-else>{{ $t("about.restore_from_file") }}</span>
                                    </button>
                                    <input
                                        ref="restoreFileInput"
                                        type="file"
                                        accept=".zip,application/zip"
                                        class="hidden"
                                        @change="onRestoreFileChange"
                                    />
                                </div>
                            </div>

                            <AboutSnapshotsSection
                                v-model:snapshot-name="snapshotName"
                                :snapshots="snapshots"
                                :snapshots-total="snapshotsTotal"
                                :snapshots-offset="snapshotsOffset"
                                :snapshots-limit="snapshotsLimit"
                                :snapshot-in-progress="snapshotInProgress"
                                :format-bytes="formatBytes"
                                :create-snapshot="createSnapshot"
                                :download-snapshot="downloadSnapshot"
                                :restore-from-snapshot="restoreFromSnapshot"
                                :delete-snapshot="deleteSnapshot"
                                :prev-snapshots="prevSnapshots"
                                :next-snapshots="nextSnapshots"
                            />

                            <AboutAutoBackupsSection
                                :auto-backups="autoBackups"
                                :auto-backups-total="autoBackupsTotal"
                                :auto-backups-offset="autoBackupsOffset"
                                :auto-backups-limit="autoBackupsLimit"
                                :format-bytes="formatBytes"
                                :download-backup-file="downloadBackupFile"
                                :restore-from-snapshot="restoreFromSnapshot"
                                :delete-backup="deleteBackup"
                                :prev-backups="prevBackups"
                                :next-backups="nextBackups"
                            />
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div
            v-if="shutdownInProgress"
            class="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm"
            role="alertdialog"
            aria-modal="true"
            :aria-label="$t('common.shutting_down')"
        >
            <div class="flex flex-col items-center gap-3 rounded-2xl bg-sem-surface px-8 py-6 shadow-xl">
                <div class="size-8 animate-spin rounded-full border-2 border-sem-border border-t-sem-accent"></div>
                <div class="text-sm font-medium text-sem-fg">{{ $t("common.shutting_down") }}</div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, getCurrentInstance, ref, watch, onMounted, onBeforeUnmount, nextTick } from "vue";
import { useRoute } from "vue-router";
import { useTranslateUi } from "../../js/localeLoader.js";
import Utils from "../../js/Utils";
import DesktopUtils from "../../js/DesktopUtils";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import DownloadUtils from "../../js/DownloadUtils";
import GlobalEmitter from "../../js/GlobalEmitter";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import { apiPath, EMITTER_EVENTS, WS_EVENTS } from "../../js/constants";
import * as databaseApi from "../../js/api/database.js";
import {
    appBatteryUsageToneClass,
    batteryStatusIconName,
    formatAppBatteryShareLabel,
    formatAppBatteryUsageLabel,
    formatProcessUptime,
    getDeviceBatteryStatus,
    isNativeBatteryStatus,
} from "../../js/deviceBattery.js";
import {
    activeBatterySaverMeasures,
    applyBackgroundPollInterval,
    BATTERY_SAVER_CHANGED_EVENT,
    loadBatterySaverPrefs,
} from "../../js/settings/batterySaverPrefs.js";
import {
    ABOUT_HEALTH_MS,
    ABOUT_INFO_MS,
    documentIsHidden,
    noteVisibilityEdge,
    takeVisibleResume,
} from "../../js/idlePower.js";
import { mergeResourceBreakdown, topResourceByCpu, topResourceByRss } from "../../js/resourceBreakdown.js";
import {
    listSandboxFeatures,
    sandboxSummaryActive as computeSandboxSummaryActive,
    sandboxSummaryType,
} from "../../js/sandboxStatus.js";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import AboutSecuritySection from "./AboutSecuritySection.vue";
import AboutUsageSection from "./AboutUsageSection.vue";
import AboutDependencySection from "./AboutDependencySection.vue";
import AboutDatabaseHealthSection from "./AboutDatabaseHealthSection.vue";
import AboutSessionsSection from "./AboutSessionsSection.vue";
import AboutTechInfoSection from "./AboutTechInfoSection.vue";
import AboutSnapshotsSection from "./AboutSnapshotsSection.vue";
import AboutAutoBackupsSection from "./AboutAutoBackupsSection.vue";
import AboutLoadedHeader from "./AboutLoadedHeader.vue";
import { useDatabaseBackups } from "../../js/about/useDatabaseBackups.js";
import logoUrl from "../../assets/images/logo.png";
import {
    channelBadgeClass,
    channelBugReportTarget,
    channelLabelKey,
    normalizeReleaseChannel,
} from "../../js/releaseChannel.js";
import {
    aboutPageStaticMethods as aboutStaticMethodsBridge,
    aboutPageMethodImpl as aboutMethodImplBridge,
} from "../../js/about/aboutPageBridge.js";

defineOptions({ name: "AboutPage" });

const setupInstance = getCurrentInstance();
let injectedRoute = null;
try {
    injectedRoute = useRoute();
} catch {
    // unit tests may provide $router mocks
}
const t = useTranslateUi();

function resolveRoute() {
    return setupInstance?.proxy?.$route ?? injectedRoute;
}

const {
    snapshotName,
    snapshots,
    snapshotsTotal,
    snapshotsOffset,
    snapshotsLimit,
    snapshotInProgress,
    autoBackups,
    autoBackupsTotal,
    autoBackupsOffset,
    autoBackupsLimit,
    listSnapshots,
    listAutoBackups,
    downloadSnapshot,
    downloadBackupFile,
    deleteSnapshot,
    deleteBackup,
    nextSnapshots,
    prevSnapshots,
    nextBackups,
    prevBackups,
    createSnapshot,
} = useDatabaseBackups({
    t: (key, params) => t(key, params),
});

const appInfo = ref(null);
let updateInterval = null;
let healthInterval = null;
const databaseHealth = ref(null);
const databaseRecoveryActions = ref([]);
const databaseActionMessage = ref("");
const databaseActionError = ref("");
const databaseActionInProgress = ref(false);
const healthLoading = ref(false);
const desktopMemoryUsage = ref(null);
const batteryStatus = ref(null);
const batterySaverPrefs = ref(loadBatterySaverPrefs());
const backupInProgress = ref(false);
const backupMessage = ref("");
const backupError = ref("");
const restoreInProgress = ref(false);
const restoreMessage = ref("");
const restoreError = ref("");
const restoreFileName = ref("");
const restoreFile = ref(null);
const reloadingRns = ref(false);
const shutdownInProgress = ref(false);
const runtimeInfo = ref(null);
const showContactSupport = ref(false);
const developerLxmfPrimary = "f489752fbef161c64d65e385a4e9fc74";
const developerLxmfAlternate = "43d3309adf27fc446556121b553b56a6";
const moneroDonateAddress =
    "85PCX2jZRpUhzwicwmB2t2ZWfNH1YR8gY3TtCPyv8b65i1nGSahDTp3BnkEkLax74qTfD1ZZk6Swk9vLmjmpCghW3kd18gi";
const activeSessions = ref([]);
const activeSessionCount = ref(0);
let sessionsWsHandler = null;
const showAdvanced = ref(false);
const electronMemoryUsage = desktopMemoryUsage;
let _batterySaverPrefsHandler = null;
let _aboutVisibilityHandler = null;
let _aboutVis = { hidden: documentIsHidden() };
let _aboutResume = { last: null };

const isDesktop = computed(() => {
    return DesktopUtils.isDesktop();
});

const aboutDisplayVersion = computed(() => {
    const info = appInfo.value || {};
    if (info.display_version) {
        return info.display_version;
    }
    const base = info.version || "unknown";
    if (info.is_dev_build && !String(base).endsWith("-dev")) {
        return `${base}-dev`;
    }
    return base;
});

const aboutChannel = computed(() => {
    return normalizeReleaseChannel(appInfo.value?.build_channel);
});

const aboutChannelLabel = computed(() => {
    if (!appInfo.value) {
        return "";
    }
    return t(channelLabelKey(aboutChannel.value));
});

const aboutChannelBadgeClass = computed(() => {
    return channelBadgeClass(aboutChannel.value);
});

const aboutShowChannelPromptDetails = computed(() => {
    return aboutChannel.value === "testing" || aboutChannel.value === "beta";
});

const aboutChannelPrompt = computed(() => {
    const p = appInfo.value?.channel_prompt;
    return p && typeof p === "object" ? p : {};
});

const aboutFocusAreas = computed(() => {
    return Array.isArray(aboutChannelPrompt.value.focus_areas)
        ? aboutChannelPrompt.value.focus_areas.map((s) => String(s)).filter(Boolean)
        : [];
});

const aboutBugReportSteps = computed(() => {
    return Array.isArray(aboutChannelPrompt.value.bug_report_steps)
        ? aboutChannelPrompt.value.bug_report_steps.map((s) => String(s)).filter(Boolean)
        : [];
});

const aboutBugReportTarget = computed(() => {
    return channelBugReportTarget(aboutChannelPrompt.value);
});

const aboutChannelNotes = computed(() => {
    return typeof aboutChannelPrompt.value.notes === "string" ? aboutChannelPrompt.value.notes.trim() : "";
});

const formattedUiBuildDate = computed(() => {
    try {
        const raw = typeof __APP_BUILD_TIME__ !== "undefined" ? __APP_BUILD_TIME__ : "";
        if (!raw) {
            return "";
        }
        const d = new Date(raw);
        if (Number.isNaN(d.getTime())) {
            return raw;
        }
        return d.toLocaleDateString(undefined, {
            year: "numeric",
            month: "short",
            day: "numeric",
        });
    } catch {
        return "";
    }
});

const batteryStatusIcon = computed(() => {
    return batteryStatusIconName(batteryStatus.value);
});

const showHostBattery = computed(() => {
    return isNativeBatteryStatus(batteryStatus.value);
});

const batteryUsageLabel = computed(() => {
    return formatAppBatteryUsageLabel(appInfo.value?.battery_usage, (key, values) => t(key, values));
});

const batteryUsageShareLabel = computed(() => {
    return formatAppBatteryShareLabel(appInfo.value?.battery_usage, (key, values) => t(key, values));
});

const batteryUsageToneClass = computed(() => {
    return appBatteryUsageToneClass(appInfo.value?.battery_usage);
});

const batterySaverActiveMeasures = computed(() => {
    return activeBatterySaverMeasures(batterySaverPrefs.value);
});

const resourceBreakdownRows = computed(() => {
    return mergeResourceBreakdown(appInfo.value?.resource_breakdown, desktopMemoryUsage.value);
});

const topMemoryConsumerLabel = computed(() => {
    const top = topResourceByRss(resourceBreakdownRows.value);
    if (!top) return "";
    return `${top.name} (${formatBytes(top.rss || 0)})`;
});

const topCpuConsumerLabel = computed(() => {
    const top = topResourceByCpu(resourceBreakdownRows.value);
    if (!top) return "";
    return `${top.name} (${formatCpuPercent(top.cpu_percent)})`;
});

const processUptimeLabel = computed(() => {
    return formatProcessUptime(appInfo.value?.memory_usage?.create_time);
});

const pathTableSizeLabel = computed(() => {
    const cleanup = appInfo.value?.reticulum_stats?.memory_cleanup;
    const total = appInfo.value?.reticulum_stats?.total_paths;
    const pathSize =
        cleanup && typeof cleanup === "object" && cleanup.path_table_size != null ? cleanup.path_table_size : total;
    if (pathSize == null) {
        return null;
    }
    return t("about.path_table_count", { count: pathSize });
});

const memoryPressureLabel = computed(() => {
    const cleanup = appInfo.value?.reticulum_stats?.memory_cleanup;
    if (!cleanup || typeof cleanup !== "object") {
        return t("about.memory_pressure_normal");
    }
    if (cleanup.sqlite_relaxed) {
        return t("about.memory_pressure_relaxed");
    }
    return t("about.memory_pressure_normal");
});

const memoryPressureToneClass = computed(() => {
    const cleanup = appInfo.value?.reticulum_stats?.memory_cleanup;
    if (cleanup && typeof cleanup === "object" && cleanup.sqlite_relaxed) {
        return "text-sem-warning";
    }
    return "opacity-70";
});

const batteryStatusLabel = computed(() => {
    if (!batteryStatus.value || !batteryStatus.value.supported) {
        return t("about.env_battery_unavailable");
    }
    const level = batteryStatus.value.level != null ? `${batteryStatus.value.level}%` : t("about.path_unknown");
    if (batteryStatus.value.charging === true) {
        return t("about.env_battery_charging", { percent: level });
    }
    if (batteryStatus.value.charging === false) {
        return t("about.env_battery_on_battery", { percent: level });
    }
    return level;
});

const sandboxFeatureCards = computed(() => {
    return listSandboxFeatures(appInfo.value);
});

const sandboxSummaryActive = computed(() => {
    return computeSandboxSummaryActive(appInfo.value);
});

const sandboxSummaryTypeKey = computed(() => {
    return sandboxSummaryType(appInfo.value);
});

const batteryStatusToneClass = computed(() => {
    if (!batteryStatus.value || !batteryStatus.value.supported) {
        return "opacity-70";
    }
    if (batteryStatus.value.charging) {
        return "text-sem-success";
    }
    const level = batteryStatus.value.level;
    if (level != null && level <= 15) {
        return "text-sem-danger dark:text-sem-danger";
    }
    if (level != null && level <= 30) {
        return "text-sem-warning";
    }
    return "";
});

function onIdentitySwitched() {
    getAppInfo();
    getActiveSessions();
    getDatabaseHealth();
    snapshotsOffset.value = 0;
    autoBackupsOffset.value = 0;
    listSnapshots();
    listAutoBackups();
}

function onWebsocketReconnected() {
    getAppInfo();
    getActiveSessions();
}

function scrollToDatabaseBackupsIfNeeded() {
    const hash = typeof resolveRoute()?.hash === "string" ? resolveRoute().hash : "";
    if (!hash.includes("about-database-backups")) {
        return;
    }
    const el = document.getElementById("about-database-backups");
    if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
}

function restartAboutPollIntervals() {
    if (updateInterval) {
        clearInterval(updateInterval);
        updateInterval = null;
    }
    if (healthInterval) {
        clearInterval(healthInterval);
        healthInterval = null;
    }
    if (documentIsHidden()) {
        return;
    }
    const prefs = batterySaverPrefs.value || loadBatterySaverPrefs();
    const infoMs = applyBackgroundPollInterval(ABOUT_INFO_MS, prefs);
    const healthMs = applyBackgroundPollInterval(ABOUT_HEALTH_MS, prefs);
    updateInterval = setInterval(() => {
        getAppInfo();
        getActiveSessions();
    }, infoMs);
    healthInterval = setInterval(() => {
        getDatabaseHealth();
    }, healthMs);
}

async function restoreFromSnapshot(path) {
    if (restoreInProgress.value) {
        return;
    }
    restoreInProgress.value = true;
    try {
        if (!(await DialogUtils.confirm(t("about.restore_snapshot_confirm")))) {
            return;
        }
        const response = await window.api.post(apiPath("/database/restore"), { path });
        if (response.data.status === "success") {
            ToastUtils.success(t("about.database_restored"));
            const kept = response.data.result?.pre_restore_copy;
            if (kept) {
                ToastUtils.info(t("about.database_prerestore_kept", { path: kept }));
            }
            aboutStaticMethodsBridge.scheduleRestoreRelaunch();
        }
    } catch {
        ToastUtils.error(t("about.failed_restore_snapshot"));
    } finally {
        restoreInProgress.value = false;
    }
}

function scheduleRestoreRelaunch() {
    if (isDesktop.value) {
        setTimeout(() => DesktopUtils.relaunch(), 2000);
        return;
    }
    setTimeout(() => {
        window.location.reload();
    }, 2000);
}

async function getAppInfo() {
    try {
        const response = await window.api.get(apiPath("/app/info"));
        appInfo.value = {
            ...(appInfo.value || {}),
            ...(response?.data?.app_info || {}),
        };

        if (isDesktop.value) {
            desktopMemoryUsage.value = await DesktopUtils.getMemoryUsage();
            if (typeof window.desktop?.runtimeInfo === "function") {
                runtimeInfo.value = await window.desktop.runtimeInfo();
            }
        }
        await refreshBatteryStatus();
    } catch (e) {
        console.log(e);
    }
}

function applyActiveSessionsPayload(payload) {
    const sessions = Array.isArray(payload?.sessions) ? payload.sessions : [];
    activeSessions.value = sessions;
    const count = Number(payload?.count);
    activeSessionCount.value = Number.isFinite(count) ? count : sessions.length;
}

async function getActiveSessions() {
    try {
        const response = await window.api.get(apiPath("/app/sessions"));
        applyActiveSessionsPayload(response?.data || {});
    } catch (e) {
        console.log(e);
    }
}

function formatSessionConnectedAt(value) {
    const ts = Number(value);
    if (!Number.isFinite(ts) || ts <= 0) {
        return "unknown";
    }
    try {
        return new Date(ts * 1000).toLocaleString();
    } catch {
        return "unknown";
    }
}

async function refreshBatteryStatus() {
    try {
        batteryStatus.value = await getDeviceBatteryStatus();
    } catch {
        batteryStatus.value = null;
    }
}

async function acknowledgeIntegrity() {
    if (await DialogUtils.confirm(t("about.integrity_acknowledge_confirm"))) {
        try {
            await window.api.post(apiPath("/app/integrity/acknowledge"));
            ToastUtils.success(t("about.integrity_acknowledged"));
            await getAppInfo();
        } catch {
            ToastUtils.error(t("about.failed_acknowledge_integrity"));
        }
    }
}

async function getDatabaseHealth(showMessage = false) {
    healthLoading.value = true;
    try {
        const response = await window.api.get(apiPath("/database/health"));
        databaseHealth.value = response.data.database;
        if (showMessage) {
            databaseActionMessage.value = "Database health refreshed";
        }
        databaseActionError.value = "";
    } catch {
        databaseActionError.value = "Failed to load database health";
    } finally {
        healthLoading.value = false;
    }
}

async function vacuumDatabase() {
    if (databaseActionInProgress.value) {
        return;
    }
    databaseActionInProgress.value = true;
    databaseActionMessage.value = "";
    databaseActionError.value = "";
    databaseRecoveryActions.value = [];
    try {
        const response = await window.api.post(apiPath("/database/vacuum"));
        if (response.data.database?.health) {
            databaseHealth.value = response.data.database.health;
        }
        const msg = response.data.message || t("about.vacuum_complete");
        databaseActionMessage.value = msg;
        ToastUtils.success(t("about.vacuum_complete"));
    } catch (e) {
        databaseActionError.value = t("about.vacuum_failed");
        const detail = e?.response?.data?.message;
        ToastUtils.error(detail || t("about.vacuum_failed"));
        console.log(e);
    } finally {
        databaseActionInProgress.value = false;
    }
}

async function backupDatabase() {
    if (backupInProgress.value) {
        return;
    }
    backupInProgress.value = true;
    backupMessage.value = "";
    backupError.value = "";
    try {
        const response = await databaseApi.downloadBackup(null, {
            responseType: "arraybuffer",
        });
        const filename =
            response.headers["content-disposition"]?.split("filename=")?.[1]?.replace(/"/g, "") ||
            "meshchatx-backup.zip";
        await DownloadUtils.downloadFromApiResponse(response, filename);
        backupMessage.value = "Backup downloaded";
        await getDatabaseHealth();
    } catch (e) {
        backupError.value = "Backup failed";
        console.log(e);
    } finally {
        backupInProgress.value = false;
    }
}

async function restoreDatabase() {
    if (restoreInProgress.value) {
        return;
    }
    if (!restoreFile.value) {
        restoreError.value = t("about.restore_select_file");
        return;
    }
    if (!(await DialogUtils.confirm(t("about.restore_file_confirm")))) {
        restoreFile.value = null;
        restoreFileName.value = "";
        return;
    }
    restoreInProgress.value = true;
    restoreMessage.value = "";
    restoreError.value = "";
    try {
        const formData = new FormData();
        formData.append("file", restoreFile.value);
        const response = await databaseApi.restoreDatabase(formData, {
            headers: { "Content-Type": "multipart/form-data" },
        });
        restoreMessage.value = response.data.message || t("about.database_restored");
        databaseHealth.value = response.data.database?.health || databaseHealth.value;
        databaseRecoveryActions.value = response.data.database?.actions || databaseRecoveryActions.value;
        ToastUtils.success(t("about.database_restored"));
        const kept = response.data.result?.pre_restore_copy;
        if (kept) {
            ToastUtils.info(t("about.database_prerestore_kept", { path: kept }));
        }
        aboutStaticMethodsBridge.scheduleRestoreRelaunch();
        await getDatabaseHealth();
    } catch (e) {
        restoreError.value = t("about.failed_restore_file");
        ToastUtils.error(t("about.failed_restore_file"));
        console.log(e);
    } finally {
        restoreInProgress.value = false;
        restoreFile.value = null;
        restoreFileName.value = "";
    }
}

async function runAutoRecover() {
    if (databaseActionInProgress.value) {
        return;
    }
    if (!(await DialogUtils.confirm(t("about.auto_recover_confirm")))) {
        return;
    }
    databaseActionInProgress.value = true;
    databaseActionMessage.value = "";
    databaseActionError.value = "";
    try {
        const response = await window.api.post(apiPath("/database/auto-recover"), { relaunch: true });
        const strategy = response.data?.strategy;
        const msg = response.data?.message;
        if (strategy === "restore_backup") {
            ToastUtils.success(msg || t("about.auto_recover_backup"));
            if (response.data?.requires_relaunch) {
                aboutStaticMethodsBridge.scheduleRestoreRelaunch();
            }
        } else if (strategy === "sqlite_recovery") {
            if (response.data.database?.health) {
                databaseHealth.value = response.data.database.health;
            }
            databaseRecoveryActions.value = response.data.database?.actions || [];
            ToastUtils.success(msg || t("about.recovery_complete"));
        } else {
            databaseActionError.value = msg || t("about.auto_recover_failed");
            ToastUtils.error(databaseActionError.value);
        }
    } catch (e) {
        databaseActionError.value = t("about.auto_recover_failed");
        const detail = e?.response?.data?.message || e?.response?.data?.error;
        ToastUtils.error(detail || databaseActionError.value);
        console.log(e);
    } finally {
        databaseActionInProgress.value = false;
    }
}

async function runRecovery() {
    if (databaseActionInProgress.value) {
        return;
    }
    if (!(await DialogUtils.confirm(t("about.recovery_confirm")))) {
        return;
    }
    databaseActionInProgress.value = true;
    databaseActionMessage.value = "";
    databaseActionError.value = "";
    try {
        const response = await window.api.post(apiPath("/database/recover"));
        if (response.data.database?.health) {
            databaseHealth.value = response.data.database.health;
        }
        databaseRecoveryActions.value = response.data.database?.actions || [];
        const msg = response.data.message || t("about.recovery_complete");
        databaseActionMessage.value = msg;
        ToastUtils.success(t("about.recovery_complete"));
    } catch (e) {
        databaseActionError.value = t("about.recovery_failed");
        const detail = e?.response?.data?.message;
        ToastUtils.error(detail || t("about.recovery_failed"));
        console.log(e);
    } finally {
        databaseActionInProgress.value = false;
    }
}

async function copyValue(value, labelKey) {
    if (!value) {
        return;
    }
    const label = t(labelKey);
    try {
        await navigator.clipboard.writeText(value);
        ToastUtils.success(t("about.copied_label_to_clipboard", { label }));
    } catch {
        ToastUtils.error(t("about.failed_to_copy_label", { label }));
    }
}

function relaunch() {
    DesktopUtils.relaunch();
}

async function restartRns() {
    if (reloadingRns.value) return;
    try {
        reloadingRns.value = true;
        ToastUtils.loading(t("app.reloading_rns"), 0, "about-rns-reload");
        const response = await window.api.post(apiPath("/reticulum/reload"));
        ToastUtils.success(response?.data?.message || t("app.reloaded_rns"));
        await getAppInfo();
    } catch (e) {
        ToastUtils.error(e.response?.data?.error || t("settings.failed_reload_reticulum"));
    } finally {
        ToastUtils.dismiss("about-rns-reload");
        reloadingRns.value = false;
    }
}

async function shutdown() {
    if (await DialogUtils.confirm(t("about.shutdown_confirm"))) {
        shutdownInProgress.value = true;
        // If the shutdown request failed silently the app keeps
        // running, so release the overlay on a timeout as a failsafe.
        setTimeout(() => {
            shutdownInProgress.value = false;
        }, 20000);
        try {
            // try to notify backend first
            await window.api.post(apiPath("/app/shutdown"));
        } catch {
            // ignore errors if backend is already stopping
        }

        if (isDesktop.value) {
            DesktopUtils.shutdown();
        } else if (typeof window !== "undefined" && window.MeshChatXAndroid?.exitApp) {
            try {
                window.MeshChatXAndroid.exitApp();
            } catch {
                ToastUtils.success(t("about.shutdown_sent"));
            }
        } else {
            ToastUtils.success(t("about.shutdown_sent"));
        }
    }
}

async function onAboutBugReportAction() {
    if (!aboutBugReportTarget.value.value) {
        return;
    }
    try {
        await navigator.clipboard.writeText(aboutBugReportTarget.value.value);
        ToastUtils.success(
            aboutBugReportTarget.value.kind === "lxmf"
                ? t("channel_prompt.lxmf_copied")
                : t("channel_prompt.url_copied")
        );
    } catch {
        ToastUtils.error(
            aboutBugReportTarget.value.kind === "lxmf"
                ? t("channel_prompt.lxmf_copy_failed")
                : t("channel_prompt.url_copy_failed")
        );
    }
}

function showChangelog() {
    GlobalEmitter.emit(EMITTER_EVENTS.SHOW_CHANGELOG);
}

function showTutorial() {
    GlobalEmitter.emit(EMITTER_EVENTS.SHOW_TUTORIAL);
}

async function showReticulumConfigFile() {
    const reticulumConfigPath = appInfo.value.reticulum_config_path;
    if (!reticulumConfigPath) {
        return;
    }
    const ok = await DesktopUtils.revealPathInFolderOrCopy(reticulumConfigPath, () =>
        ToastUtils.success(t("common.copied"))
    );
    if (!ok) {
        DialogUtils.alert(reticulumConfigPath);
    }
}

async function showDatabaseFile() {
    const databasePath = appInfo.value.database_path;
    if (!databasePath) {
        return;
    }
    const ok = await DesktopUtils.revealPathInFolderOrCopy(databasePath, () => ToastUtils.success(t("common.copied")));
    if (!ok) {
        DialogUtils.alert(databasePath);
    }
}

function formatBytes(bytes) {
    return Utils.formatBytes(bytes);
}

function formatCpuPercent(value) {
    const n = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(n)) {
        return t("about.path_unknown");
    }
    return `${n.toFixed(n >= 10 ? 0 : 1)}%`;
}

async function onRestoreFileChange(event) {
    const input = event.target;
    const files = input.files;
    if (files && files[0]) {
        restoreFile.value = files[0];
        restoreFileName.value = files[0].name;
        restoreError.value = "";
        restoreMessage.value = "";
        await restoreDatabase();
    }
    // allow re-selecting the same file later
    input.value = "";
}

function statusPillClass(isGood) {
    return isGood
        ? "inline-flex items-center gap-1 rounded-full bg-sem-success/15 text-sem-success dark:bg-sem-success/15 dark:text-sem-success px-3 py-1 text-xs font-semibold"
        : "inline-flex items-center gap-1 rounded-full bg-sem-warning/15 text-sem-warning dark:bg-sem-warning/15 dark:text-sem-warning px-3 py-1 text-xs font-semibold";
}

function sandboxCardClass(card) {
    if (card.active) {
        return "border-sem-success bg-sem-success/5 dark:bg-sem-success/15";
    }
    if (card.warn) {
        return "border-amber-500/35 bg-sem-warning/5 dark:bg-sem-warning/15";
    }
    return "border-sem-border/60";
}

function sandboxIconClass(card) {
    if (card.active) {
        return "text-sem-success border-sem-success bg-sem-warning/15";
    }
    if (card.unavailable) {
        return "text-sem-fg-muted border-sem-border/60 bg-sem-surface-muted/70 dark:bg-sem-surface";
    }
    return "text-sem-fg-muted border-sem-border/60";
}

function sandboxBadgeClass(card) {
    if (card.active) {
        return "bg-sem-success/15 text-sem-success dark:bg-sem-success/15 dark:text-sem-success";
    }
    if (card.unavailable) {
        return "bg-sem-surface-muted text-sem-fg-muted dark:bg-sem-surface-raised dark:text-sem-fg-secondary";
    }
    if (card.warn) {
        return "bg-sem-warning/15 text-sem-warning dark:bg-sem-warning/15 dark:text-sem-warning";
    }
    return "bg-sem-surface-muted text-sem-fg-muted dark:bg-sem-surface-raised dark:text-sem-fg-secondary";
}

watch(
    () => resolveRoute()?.hash,
    () => {
        nextTick(() => {
            scrollToDatabaseBackupsIfNeeded();
        });
    }
);

onMounted(() => {
    getAppInfo();
    getActiveSessions();
    getDatabaseHealth();
    listSnapshots();
    listAutoBackups();
    _batterySaverPrefsHandler = (prefs) => {
        batterySaverPrefs.value = prefs || loadBatterySaverPrefs();
        restartAboutPollIntervals();
    };
    GlobalEmitter.on(BATTERY_SAVER_CHANGED_EVENT, _batterySaverPrefsHandler);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    sessionsWsHandler = (payload) => {
        applyActiveSessionsPayload(payload);
    };
    onWsEvent(WS_EVENTS.APP_SESSIONS_UPDATED, sessionsWsHandler);
    _aboutVis = { hidden: documentIsHidden() };
    _aboutResume = { last: null };
    _aboutVisibilityHandler = () => {
        const edge = noteVisibilityEdge(_aboutVis, documentIsHidden());
        if (!edge.changed) {
            return;
        }
        restartAboutPollIntervals();
        if (!edge.becameVisible || !takeVisibleResume(_aboutResume)) {
            return;
        }
        getAppInfo();
        getActiveSessions();
        getDatabaseHealth();
    };
    if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", _aboutVisibilityHandler);
    }
    restartAboutPollIntervals();
    nextTick(() => {
        scrollToDatabaseBackupsIfNeeded();
    });
});

onBeforeUnmount(() => {
    if (updateInterval) {
        clearInterval(updateInterval);
    }
    if (healthInterval) {
        clearInterval(healthInterval);
    }
    if (_aboutVisibilityHandler && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", _aboutVisibilityHandler);
        _aboutVisibilityHandler = null;
    }
    if (_batterySaverPrefsHandler) {
        GlobalEmitter.off(BATTERY_SAVER_CHANGED_EVENT, _batterySaverPrefsHandler);
    }
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    if (sessionsWsHandler) {
        offWsEvent(WS_EVENTS.APP_SESSIONS_UPDATED, sessionsWsHandler);
        sessionsWsHandler = null;
    }
});

aboutMethodImplBridge.scheduleRestoreRelaunch = scheduleRestoreRelaunch;
aboutMethodImplBridge.restoreFromSnapshot = restoreFromSnapshot;

defineExpose({
    Utils,
    logoUrl,
    showAdvanced,
    electronMemoryUsage,
    appInfo,
    shutdownInProgress,
    restoreInProgress,
    databaseActionMessage,
    databaseActionError,
    databaseRecoveryActions,
    topMemoryConsumerLabel,
    topCpuConsumerLabel,
    batteryUsageLabel,
    processUptimeLabel,
    showHostBattery,
    batterySaverActiveMeasures,
    activeSessionCount,
    desktopMemoryUsage,
    getAppInfo,
    shutdown,
    restartRns,
    vacuumDatabase,
    runRecovery,
    runAutoRecover,
    scheduleRestoreRelaunch,
    restoreFromSnapshot,
    createSnapshot,
    listSnapshots,
    listAutoBackups,
    snapshotsOffset,
    autoBackupsOffset,
});
</script>

<style scoped>
@reference "../../style.css";
:deep(.about-section) {
    @apply w-full border-b border-sem-border/60 py-6 sm:py-8 last:border-0;
}
:deep(.about-btn:focus-visible) {
    outline: 2px solid rgba(59, 130, 246, 0.35);
    outline-offset: 2px;
}
:deep(.about-action-btn) {
    @apply min-w-0 min-h-[40px] justify-center whitespace-nowrap;
}
</style>
