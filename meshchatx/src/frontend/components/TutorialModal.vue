<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <TutorialModalShell
        v-if="!isPage"
        v-model="visible"
        :dialog-fullscreen="dialogFullscreen"
        :current-step="currentStep"
        :total-steps="totalSteps"
        :config="config"
        :on-language-change="onLanguageChange"
        :toggle-theme="toggleTheme"
        :reticulum-busy="reticulumBusy"
        v-model:android-storage-setup-choice="androidStorageSetupChoice"
        :migration-offer="migrationOffer"
        :migration-busy="migrationBusy"
        :migration-migrate="migrationMigrate"
        :migration-fresh="migrationFresh"
        :android-storage-setup="androidStorageSetup"
        :android-storage-busy="androidStorageBusy"
        :apply-android-storage-setup="applyAndroidStorageSetup"
        v-model:identity-name="identityName"
        v-model:identity-import-base32="identityImportBase32"
        :original-identity-hash="originalIdentityHash"
        :format-identity-hash="formatIdentityHash"
        :tutorial-nav-busy="tutorialNavBusy"
        :identity-mode="identityMode"
        :set-identity-mode="setIdentityMode"
        :default-username="defaultUsername"
        :identity-import-file="identityImportFile"
        :on-identity-import-file-change="onIdentityImportFileChange"
        :on-identity-import-base32-input="onIdentityImportBase32Input"
        :identity-import-error="identityImportError"
        :connection-setup-busy="connectionSetupBusy"
        :connection-mode="connectionMode"
        :use-recommended-mode="useRecommendedMode"
        :use-discovery-mode="useDiscoveryMode"
        :use-local-mode="useLocalMode"
        :use-manual-mode="useManualMode"
        :bootstrap-pick-busy="bootstrapPickBusy"
        :pick-random-tcp-bootstraps="pickRandomTcpBootstraps"
        :bootstrap-selected-labels="bootstrapSelectedLabels"
        :selected-bootstrap-keys="selectedBootstrapKeys"
        v-model:default-bootstrap-only="defaultBootstrapOnly"
        :bootstrap-action-busy="bootstrapActionBusy"
        :persist-default-bootstrap-only="persistDefaultBootstrapOnly"
        :is-page="isPage"
        :goto-add-interface="gotoAddInterface"
        :has-any-bootstraps-to-show="hasAnyBootstrapsToShow"
        v-model:bootstrap-list-search="bootstrapListSearch"
        :sorted-discovered-interfaces="sortedDiscoveredInterfaces"
        v-model:bootstrap-discovered-section-open="bootstrapDiscoveredSectionOpen"
        :filtered-discovered-for-bootstrap="filteredDiscoveredForBootstrap"
        :is-bootstrap-selected="isBootstrapSelected"
        :toggle-bootstrap="toggleBootstrap"
        :get-discovery-icon="getDiscoveryIcon"
        v-model:bootstrap-community-section-open="bootstrapCommunitySectionOpen"
        :community-interfaces="communityInterfaces"
        :filtered-community-for-bootstrap="filteredCommunityForBootstrap"
        :loading-interfaces="loadingInterfaces"
        :selected-bootstrap-count="selectedBootstrapCount"
        :skip-bootstraps="skipBootstraps"
        :confirm-bootstraps="confirmBootstraps"
        :saving-propagation="savingPropagation"
        :enable-auto-propagation="enableAutoPropagation"
        :next-step="nextStep"
        :reticulum-bundled-docs-url="reticulumBundledDocsUrl"
        :goto-route="gotoRoute"
        :interface-added-via-tutorial="interfaceAddedViaTutorial"
        :previous-step="previousStep"
        :skip-tutorial="skipTutorial"
        :show-footer-continue="showFooterContinue"
        :has-identity-import-input="hasIdentityImportInput"
        :handle-primary-action="handlePrimaryAction"
        :finishing-tutorial="finishingTutorial"
        :finish-tutorial="finishTutorial"
    />

    <TutorialPageShell
        v-else
        :current-step="currentStep"
        :total-steps="totalSteps"
        :config="config"
        :on-language-change="onLanguageChange"
        :toggle-theme="toggleTheme"
        :reticulum-busy="reticulumBusy"
        v-model:android-storage-setup-choice="androidStorageSetupChoice"
        :migration-offer="migrationOffer"
        :migration-busy="migrationBusy"
        :migration-migrate="migrationMigrate"
        :migration-fresh="migrationFresh"
        :android-storage-setup="androidStorageSetup"
        :android-storage-busy="androidStorageBusy"
        :apply-android-storage-setup="applyAndroidStorageSetup"
        v-model:identity-name="identityName"
        v-model:identity-import-base32="identityImportBase32"
        :original-identity-hash="originalIdentityHash"
        :format-identity-hash="formatIdentityHash"
        :tutorial-nav-busy="tutorialNavBusy"
        :identity-mode="identityMode"
        :set-identity-mode="setIdentityMode"
        :default-username="defaultUsername"
        :identity-import-file="identityImportFile"
        :on-identity-import-file-change="onIdentityImportFileChange"
        :on-identity-import-base32-input="onIdentityImportBase32Input"
        :identity-import-error="identityImportError"
        :connection-setup-busy="connectionSetupBusy"
        :connection-mode="connectionMode"
        :use-recommended-mode="useRecommendedMode"
        :use-discovery-mode="useDiscoveryMode"
        :use-local-mode="useLocalMode"
        :use-manual-mode="useManualMode"
        :bootstrap-pick-busy="bootstrapPickBusy"
        :pick-random-tcp-bootstraps="pickRandomTcpBootstraps"
        :bootstrap-selected-labels="bootstrapSelectedLabels"
        :selected-bootstrap-keys="selectedBootstrapKeys"
        v-model:default-bootstrap-only="defaultBootstrapOnly"
        :bootstrap-action-busy="bootstrapActionBusy"
        :persist-default-bootstrap-only="persistDefaultBootstrapOnly"
        :is-page="isPage"
        :goto-add-interface="gotoAddInterface"
        :has-any-bootstraps-to-show="hasAnyBootstrapsToShow"
        v-model:bootstrap-list-search="bootstrapListSearch"
        :sorted-discovered-interfaces="sortedDiscoveredInterfaces"
        v-model:bootstrap-discovered-section-open="bootstrapDiscoveredSectionOpen"
        :filtered-discovered-for-bootstrap="filteredDiscoveredForBootstrap"
        :is-bootstrap-selected="isBootstrapSelected"
        :toggle-bootstrap="toggleBootstrap"
        :get-discovery-icon="getDiscoveryIcon"
        v-model:bootstrap-community-section-open="bootstrapCommunitySectionOpen"
        :community-interfaces="communityInterfaces"
        :filtered-community-for-bootstrap="filteredCommunityForBootstrap"
        :loading-interfaces="loadingInterfaces"
        :selected-bootstrap-count="selectedBootstrapCount"
        :skip-bootstraps="skipBootstraps"
        :confirm-bootstraps="confirmBootstraps"
        :saving-propagation="savingPropagation"
        :enable-auto-propagation="enableAutoPropagation"
        :next-step="nextStep"
        :reticulum-bundled-docs-url="reticulumBundledDocsUrl"
        :goto-route="gotoRoute"
        :previous-step="previousStep"
        :skip-tutorial="skipTutorial"
        :show-footer-continue="showFooterContinue"
        :has-identity-import-input="hasIdentityImportInput"
        :handle-primary-action="handlePrimaryAction"
        :finishing-tutorial="finishingTutorial"
        :finish-tutorial="finishTutorial"
    />
</template>

<script setup>
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { useConfigStore } from "../js/stores/configStore";
import { useInterfaceChangesStore } from "../js/stores/interfaceChangesStore.js";
import logoUrl from "../assets/images/logo.png";
import AndroidStorageBridge from "../js/AndroidStorageBridge.js";
import ToastUtils from "../js/ToastUtils";
import DialogUtils from "../js/DialogUtils";
import GlobalEmitter from "../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS, WS_EVENTS } from "../js/constants";
import { onWsEvent, offWsEvent } from "../js/registries/wsEventRegistry.js";
import { bundledReticulumDocsUrl } from "../js/reticulumDocsEntryUrl.js";
import { useTutorialIdentity } from "../js/tutorial/useTutorialIdentity.js";
import { normalizeUiLocaleCode, setLocale } from "../js/localeLoader.js";
import TutorialModalShell from "./tutorial/TutorialModalShell.vue";
import TutorialPageShell from "./tutorial/TutorialPageShell.vue";
import { parseDiscoveryBool } from "../js/tutorial/tutorialDiscoveryParse.js";
import { copyToClipboard, formatLastHeard, getDiscoveryIcon } from "../js/interfaces/interfaceDiscoveryFormat.js";
import {
    communityBootstrapExcludedFromRandom,
    dedupeBootstrapEntries,
    shuffleArrayInPlace,
} from "./tutorialBootstrap.js";
import { clearPendingInterfaceChanges, hasAutoInterface, noteDiscoveryPatchResult } from "./tutorialInterfaceState.js";
import { MAX_BOOTSTRAP_SELECTIONS } from "./tutorialBootstrapLimit.js";

defineOptions({ name: "TutorialModal" });

const instance = getCurrentInstance();
const ownerInstance = instance;
const injectedRouter = useRouter();
const injectedRoute = useRoute();
function resolveRouter() {
    return instance?.proxy?.$router ?? injectedRouter;
}
function resolveRoute() {
    return instance?.proxy?.$route ?? injectedRoute;
}
const { t, locale } = useI18n({ useScope: "global" });
const i18n = { locale };
const configStore = useConfigStore();
const visible = ref(false);
const currentStep = ref(1);
const totalSteps = ref(6);
const communityInterfaces = ref([]);
const loadingInterfaces = ref(false);
const interfaceAddedViaTutorial = ref(false);
const connectionMode = ref(null);
const selectedBootstrapKeys = ref([]);
const addedBootstrapKeys = ref([]);
const addingBootstraps = ref(false);
const addingLocal = ref(false);
const reloadingReticulum = ref(false);
const reticulumReloading = ref(false);
const identityActionBusy = ref(false);
const discoveredInterfaces = ref([]);
const discoveredActive = ref([]);
const loadingDiscovered = ref(false);
const savingDiscovery = ref(false);
const savingPropagation = ref(false);
const discoveryInterval = ref(null);
const markingSeen = ref(false);
const windowWidth = ref(typeof window !== "undefined" ? window.innerWidth : 1024);
const windowHeight = ref(typeof window !== "undefined" ? window.innerHeight : 768);
const defaultBootstrapOnly = ref(false);
const bootstrapListSearch = ref("");
const bootstrapDiscoveredSectionOpen = ref(true);
const bootstrapCommunitySectionOpen = ref(true);
const bootstrapAutoPickDone = ref(false);
const pickingRandomBootstraps = ref(false);
const addingRecommended = ref(false);
const migrationOffer = ref(null);
const migrationBusy = ref(false);
const androidStorageSetup = ref(null);
const androidStorageSetupChoice = ref("external");
const androidStorageBusy = ref(false);
const androidStorageBridge = ref(null);
let onWindowResize = null;

const __tutorialIdentity = useTutorialIdentity({
    t,
    goToStep: (step) => {
        currentStep.value = step;
    },
});
const {
    identityMode,
    identityName,
    identityImportBase32,
    identityImportFile,
    identityImportInProgress,
    identityImportError,
    identityImportedHash,
    originalIdentityHash,
    finishingTutorial,
    resetIdentitySetupState,
    setIdentityMode,
    normalizeBase32,
    formatIdentityHash,
    onIdentityImportBase32Input,
    loadIdentitySetupDefaults,
    onIdentityImportFileChange,
    importIdentityFromFile,
    importIdentityFromBase32,
    handleIdentityContinue,
    activateImportedIdentity,
    defaultUsername,
    hasIdentityImportInput,
} = __tutorialIdentity;

const isPage = computed(() => {
    return resolveRoute()?.meta?.isPage === true;
});
const dialogFullscreen = computed(() => {
    // landscape phones and the on-screen keyboard leave too little
    // height for a floating card, so use the whole viewport
    return windowWidth.value < 768 || windowHeight.value < 500;
});
const config = computed(() => {
    return useConfigStore().config;
});
const sortedDiscoveredInterfaces = computed(() => {
    return [...discoveredInterfaces.value].sort((a, b) => (b.last_heard || 0) - (a.last_heard || 0));
});
const interfacesWithLocation = computed(() => {
    return discoveredInterfaces.value.filter((iface) => iface.latitude != null && iface.longitude != null);
});
const bootstrapCommunityKey = computed(() => {
    return (iface) => `comm:${iface.name}`;
});
const bootstrapDiscoveredKey = computed(() => {
    return (iface) => `disc:${iface.discovery_hash || iface.name}`;
});
const hasAnyBootstrapsToShow = computed(() => {
    return communityInterfaces.value.length > 0 || sortedDiscoveredInterfaces.value.length > 0;
});
const filteredDiscoveredForBootstrap = computed(() => {
    const list = sortedDiscoveredInterfaces.value;
    const q = (bootstrapListSearch.value || "").trim().toLowerCase();
    if (!q) {
        return list;
    }
    return list.filter((iface) => {
        const parts = [
            iface.name,
            iface.type,
            iface.reachable_on,
            String(iface.port ?? ""),
            iface.status,
            iface.discovery_hash,
        ].filter(Boolean);
        return parts.join(" ").toLowerCase().includes(q);
    });
});
const filteredCommunityForBootstrap = computed(() => {
    const list = communityInterfaces.value;
    const q = (bootstrapListSearch.value || "").trim().toLowerCase();
    if (!q) {
        return list;
    }
    return list.filter((iface) => {
        const parts = [iface.name, iface.target_host, String(iface.target_port ?? ""), iface.type].filter(Boolean);
        return parts.join(" ").toLowerCase().includes(q);
    });
});
const selectedBootstrapCount = computed(() => {
    return selectedBootstrapKeys.value.length;
});
const reticulumBundledDocsUrl = computed(() => {
    return bundledReticulumDocsUrl(locale.value);
});
const bootstrapSelectedLabels = computed(() => {
    return selectedBootstrapKeys.value.map((k) => bootstrapDisplayLabelForKey(k)).filter(Boolean);
});
const showFooterContinue = computed(() => {
    if (currentStep.value === 3 || currentStep.value === 4) {
        return false;
    }
    return currentStep.value < totalSteps.value;
});
const reticulumBusy = computed(() => {
    // Local reload call in flight, or the backend broadcast a
    // reticulum_reload_status with in_progress for a reload triggered
    // anywhere else (settings, interfaces page, discovery PATCH).
    return reloadingReticulum.value || reticulumReloading.value;
});
const connectionSetupBusy = computed(() => {
    return addingRecommended.value || savingDiscovery.value || addingLocal.value || reticulumBusy.value;
});
const bootstrapPickBusy = computed(() => {
    return pickingRandomBootstraps.value || loadingInterfaces.value || loadingDiscovered.value || reticulumBusy.value;
});
const bootstrapActionBusy = computed(() => {
    return pickingRandomBootstraps.value || addingBootstraps.value || reticulumBusy.value;
});
const tutorialNavBusy = computed(() => {
    return (
        connectionSetupBusy.value ||
        bootstrapActionBusy.value ||
        savingPropagation.value ||
        finishingTutorial.value ||
        identityImportInProgress.value ||
        identityActionBusy.value ||
        migrationBusy.value ||
        androidStorageBusy.value
    );
});

watch(visible, (value) => {
    if (!value) {
        onVisibleUpdate(false);
    }
});
watch(communityInterfaces, () => {
    nextTick(() => void maybeAutoPickBootstrapTcp());
});
watch(discoveredInterfaces, () => {
    nextTick(() => void maybeAutoPickBootstrapTcp());
});
watch(currentStep, (val) => {
    if (val === 4) {
        nextTick(() => void maybeAutoPickBootstrapTcp());
    }
});

onMounted(() => {
    onWindowResize = () => {
        windowWidth.value = window.innerWidth;
        windowHeight.value = window.innerHeight;
    };
    window.addEventListener("resize", onWindowResize, { passive: true });
    // The backend broadcasts reticulum_reload_status for every stack
    // reload, including ones this wizard did not trigger. Track it so
    // mutating controls lock while the stack is being rebuilt.
    onWsEvent(WS_EVENTS.RETICULUM_RELOAD_STATUS, onReticulumReloadStatus);
    GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    if (isPage.value) {
        loadIdentitySetupDefaults();
        loadDiscoveryBootstrapDefaults();
        loadCommunityInterfaces();
        loadDiscoveredInterfaces();
        refreshMigrationOffer();
        refreshAndroidStorageSetup();
        discoveryInterval.value = setInterval(() => {
            loadDiscoveredInterfaces();
        }, 5000);
    }
});

onBeforeUnmount(() => {
    if (onWindowResize) {
        window.removeEventListener("resize", onWindowResize);
    }
    if (discoveryInterval.value) {
        clearInterval(discoveryInterval.value);
    }
    offWsEvent(WS_EVENTS.RETICULUM_RELOAD_STATUS, onReticulumReloadStatus);
    GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
});

async function toggleTheme() {
    const newTheme = config.value.theme === "dark" ? "light" : "dark";
    try {
        await window.api.patch(apiPath("/config"), {
            theme: newTheme,
        });
        useConfigStore().config.theme = newTheme;
    } catch (e) {
        console.error("Failed to update theme:", e);
    }
}

async function onLanguageChange(langCode) {
    const code = normalizeUiLocaleCode(langCode);
    try {
        await setLocale(i18n, code);
        await window.api.patch(apiPath("/config"), {
            language: code,
        });
        useConfigStore().config.language = code;
    } catch (e) {
        console.error("Failed to update language:", e);
    }
}

async function show() {
    visible.value = true;
    currentStep.value = 1;
    resetIdentitySetupState();
    interfaceAddedViaTutorial.value = false;
    connectionMode.value = null;
    selectedBootstrapKeys.value = [];
    addedBootstrapKeys.value = [];
    bootstrapListSearch.value = "";
    bootstrapDiscoveredSectionOpen.value = true;
    bootstrapCommunitySectionOpen.value = true;
    bootstrapAutoPickDone.value = false;
    await refreshMigrationOffer();
    await refreshAndroidStorageSetup();
    await loadIdentitySetupDefaults();
    await loadDiscoveryBootstrapDefaults();
    await loadCommunityInterfaces();
    await loadDiscoveredInterfaces();

    if (discoveryInterval.value) {
        clearInterval(discoveryInterval.value);
    }
    discoveryInterval.value = setInterval(() => {
        loadDiscoveredInterfaces();
    }, 5000);
}

async function loadCommunityInterfaces() {
    loadingInterfaces.value = true;
    try {
        const response = await window.api.get(apiPath("/community-interfaces"));
        communityInterfaces.value = response.data.interfaces || [];
    } catch (e) {
        console.error("Failed to load community interfaces:", e);
    } finally {
        loadingInterfaces.value = false;
    }
}

async function loadDiscoveredInterfaces() {
    loadingDiscovered.value = true;
    try {
        const response = await window.api.get(apiPath("/reticulum/discovered-interfaces"));
        discoveredInterfaces.value = response.data?.interfaces ?? [];
        discoveredActive.value = response.data?.active ?? [];
    } catch (e) {
        console.error("Failed to load discovered interfaces:", e);
    } finally {
        loadingDiscovered.value = false;
    }
}

async function refreshMigrationOffer() {
    migrationOffer.value = null;
    try {
        const response = await window.api.get(apiPath("/app/info"));
        const m = response.data?.app_info?.migration;
        if (m && m.show_choice) {
            migrationOffer.value = m;
        }
    } catch (e) {
        console.error("Failed to load migration status:", e);
    }
}

function ensureAndroidStorageBridge() {
    if (!androidStorageBridge.value) {
        androidStorageBridge.value = new AndroidStorageBridge();
    }
    return androidStorageBridge.value;
}

function refreshAndroidStorageSetup() {
    androidStorageSetup.value = null;
    const bridge = ensureAndroidStorageBridge();
    if (!bridge.isAndroidHost()) {
        return;
    }
    const status = bridge.getStatus();
    if (status?.needs_setup_choice) {
        androidStorageSetup.value = status;
        androidStorageSetupChoice.value = status.active_mode === "internal" ? "internal" : "external";
    }
}

async function applyAndroidStorageSetup() {
    if (androidStorageBusy.value || !androidStorageSetup.value) {
        return;
    }
    const bridge = ensureAndroidStorageBridge();
    const mode = androidStorageSetupChoice.value || "external";
    androidStorageBusy.value = true;
    try {
        const result = bridge.applySetupChoice(mode, androidStorageSetup.value);
        if (result.restarted) {
            ToastUtils.success(t("android_storage.restart_to_apply"));
        } else {
            androidStorageSetup.value = null;
        }
    } catch (e) {
        ToastUtils.error(t("android_storage.failed"));
        console.error(e);
    } finally {
        androidStorageBusy.value = false;
    }
}

async function migrationMigrate() {
    if (migrationBusy.value || !migrationOffer.value) return;
    migrationBusy.value = true;
    try {
        await window.api.post(apiPath("/setup/storage-migration"), { action: "migrate" });
        ToastUtils.success(t("tutorial.migration_done_restart"));
        if (window.desktop && typeof window.desktop.relaunch === "function") {
            await window.desktop.relaunch();
        }
    } catch (e) {
        ToastUtils.error(e.response?.data?.error || t("tutorial.migration_failed"));
        console.error(e);
    } finally {
        migrationBusy.value = false;
    }
}

async function migrationFresh() {
    if (migrationBusy.value || !migrationOffer.value) return;
    migrationBusy.value = true;
    try {
        await window.api.post(apiPath("/setup/storage-migration"), { action: "fresh" });
        ToastUtils.success(t("tutorial.migration_done_restart"));
        if (window.desktop && typeof window.desktop.relaunch === "function") {
            await window.desktop.relaunch();
        }
    } catch (e) {
        ToastUtils.error(e.response?.data?.error || t("tutorial.migration_failed"));
        console.error(e);
    } finally {
        migrationBusy.value = false;
    }
}

function onReticulumReloadStatus(json) {
    reticulumReloading.value = Boolean(json && typeof json === "object" && json.in_progress !== false);
}

function onWebsocketReconnected() {
    // A reload "done" broadcast can be lost while the socket is down;
    // resync the busy flag instead of leaving the wizard locked.
    reticulumReloading.value = false;
}

async function reloadReticulum() {
    reloadingReticulum.value = true;
    try {
        await window.api.post(apiPath("/reticulum/reload"));
        clearPendingInterfaceChanges();
        return true;
    } catch (e) {
        console.error("Failed to reload Reticulum:", e);
        ToastUtils.error(t("tutorial.failed_reload_rns"));
        return false;
    } finally {
        reloadingReticulum.value = false;
    }
}

async function addLocalAutoInterface() {
    if (await hasAutoInterface()) {
        return "existing";
    }
    await window.api.post(apiPath("/reticulum/interfaces/add"), {
        name: "Local Network",
        type: "AutoInterface",
        enabled: true,
    });
    useInterfaceChangesStore().hasPendingInterfaceChanges = true;
    useInterfaceChangesStore().modifiedInterfaceNames.add("Local Network");
    return "added";
}

async function useRecommendedMode() {
    if (connectionSetupBusy.value) {
        return;
    }
    addingRecommended.value = true;
    try {
        const addResult = await addLocalAutoInterface();

        const payload = {
            discover_interfaces: true,
            autoconnect_discovered_interfaces: 3,
            default_bootstrap_only: false,
        };
        const discoveryResponse = await window.api.patch(apiPath("/reticulum/discovery"), payload);
        noteDiscoveryPatchResult(discoveryResponse);
        defaultBootstrapOnly.value = false;

        ToastUtils.success(t("tutorial.mode_recommended_added"));
        connectionMode.value = "recommended";
        currentStep.value = 4;
        bootstrapListSearch.value = "";
        bootstrapDiscoveredSectionOpen.value = true;
        bootstrapCommunitySectionOpen.value = true;
        bootstrapAutoPickDone.value = false;
        await loadCommunityInterfaces();
        await loadDiscoveredInterfaces();
        await pickRandomTcpBootstraps({ silent: true, auto: true, count: 3 });
        bootstrapAutoPickDone.value = true;
        interfaceAddedViaTutorial.value = addResult === "added";
    } catch (e) {
        console.error("Failed to apply recommended connection mode:", e);
        ToastUtils.error(
            e.response?.data?.message || t("tutorial.failed_add_local") || t("tutorial.failed_enable_discovery")
        );
    } finally {
        addingRecommended.value = false;
    }
}

async function useDiscoveryMode() {
    if (connectionSetupBusy.value) {
        return;
    }
    savingDiscovery.value = true;
    try {
        const payload = {
            discover_interfaces: true,
            autoconnect_discovered_interfaces: 3,
            default_bootstrap_only: false,
        };
        const discoveryResponse = await window.api.patch(apiPath("/reticulum/discovery"), payload);
        noteDiscoveryPatchResult(discoveryResponse);
        defaultBootstrapOnly.value = false;
        ToastUtils.success(t("tutorial.discovery_enabled"));
        connectionMode.value = "discovery";
        currentStep.value = 4;
        bootstrapListSearch.value = "";
        bootstrapDiscoveredSectionOpen.value = true;
        bootstrapCommunitySectionOpen.value = true;
        bootstrapAutoPickDone.value = false;
        await loadCommunityInterfaces();
        await loadDiscoveredInterfaces();
        await maybeAutoPickBootstrapTcp();
    } catch (e) {
        console.error("Failed to enable discovery:", e);
        ToastUtils.error(t("tutorial.failed_enable_discovery"));
    } finally {
        savingDiscovery.value = false;
    }
}

async function useLocalMode() {
    if (connectionSetupBusy.value) {
        return;
    }
    addingLocal.value = true;
    try {
        const addResult = await addLocalAutoInterface();
        interfaceAddedViaTutorial.value = addResult === "added";
        ToastUtils.success(t("tutorial.local_added"));
        const reloaded = await reloadReticulum();
        if (!reloaded) {
            return;
        }
        connectionMode.value = "local";
        currentStep.value = 5;
    } catch (e) {
        console.error("Failed to add AutoInterface:", e);
        ToastUtils.error(e.response?.data?.message || t("tutorial.failed_add_local"));
    } finally {
        addingLocal.value = false;
    }
}

function useManualMode() {
    if (connectionSetupBusy.value) {
        return;
    }
    connectionMode.value = "manual";
    currentStep.value = 5;
}

function isBootstrapSelected(key) {
    return selectedBootstrapKeys.value.includes(key);
}

function toggleBootstrap(key) {
    if (bootstrapActionBusy.value) {
        return;
    }
    const idx = selectedBootstrapKeys.value.indexOf(key);
    if (idx >= 0) {
        selectedBootstrapKeys.value.splice(idx, 1);
    } else {
        if (selectedBootstrapKeys.value.length >= MAX_BOOTSTRAP_SELECTIONS) {
            ToastUtils.warning(t("tutorial.bootstrap_selection_limit", { count: MAX_BOOTSTRAP_SELECTIONS }));
            return;
        }
        selectedBootstrapKeys.value.push(key);
    }
}

function bootstrapDisplayLabelForKey(key) {
    if (!key) {
        return "";
    }
    if (key.startsWith("comm:")) {
        const name = key.slice(5);
        const iface = communityInterfaces.value.find((c) => c.name === name);
        return iface?.name || name;
    }
    if (key.startsWith("disc:")) {
        const suffix = key.slice(5);
        const iface = discoveredInterfaces.value.find((d) => String(d.discovery_hash || d.name) === suffix);
        return iface?.name || suffix;
    }
    return key;
}

function pickEligibleCommunityTcpBootstrapForRandom() {
    const out = [];
    for (const iface of communityInterfaces.value) {
        const t = iface.type;
        if (t !== "TCPClientInterface" && t !== "BackboneInterface") {
            continue;
        }
        const host = String(iface.target_host || "").trim();
        const port = iface.target_port;
        if (!host || port === undefined || port === null || port === "") {
            continue;
        }
        if (communityBootstrapExcludedFromRandom(iface)) {
            continue;
        }
        out.push({
            key: `comm:${iface.name}`,
            kind: "community",
            iface,
            dedupe: `${host.toLowerCase()}:${Number(port)}`,
        });
    }
    return out;
}

function pickEligibleTcpBootstrapEntries() {
    const out = [];
    for (const iface of communityInterfaces.value) {
        const t = iface.type;
        if (t !== "TCPClientInterface" && t !== "BackboneInterface") {
            continue;
        }
        const host = String(iface.target_host || "").trim();
        const port = iface.target_port;
        if (!host || port === undefined || port === null || port === "") {
            continue;
        }
        out.push({
            key: `comm:${iface.name}`,
            kind: "community",
            iface,
            dedupe: `${host.toLowerCase()}:${Number(port)}`,
        });
    }
    for (const iface of discoveredInterfaces.value) {
        const host = String(iface.reachable_on || "").trim();
        const port = iface.port;
        if (!host || port === undefined || port === null || port === "") {
            continue;
        }
        const typ = iface.type || "";
        if (typ && typ !== "BackboneInterface" && typ !== "TCPClientInterface") {
            continue;
        }
        out.push({
            key: `disc:${iface.discovery_hash || iface.name}`,
            kind: "discovered",
            iface,
            dedupe: `${host.toLowerCase()}:${Number(port)}`,
        });
    }
    return out;
}

async function pickRandomTcpBootstraps(options = {}) {
    const silent = options.silent === true;
    const auto = options.auto === true;
    // bootstrapActionBusy covers an in-flight pick, bootstrap adds,
    // and any Reticulum reload so selection cannot churn mid-reload.
    if (bootstrapActionBusy.value) {
        return;
    }
    pickingRandomBootstraps.value = true;
    // Yield once so the busy spinner can paint before selection work.
    await Promise.resolve();
    try {
        let entries = pickEligibleCommunityTcpBootstrapForRandom();
        entries = dedupeBootstrapEntries(entries);
        if (entries.length === 0) {
            if (!silent && !auto) {
                ToastUtils.warning(t("tutorial.bootstrap_pick_random_none"));
            }
            return;
        }
        const inst = getCurrentInstance() ?? ownerInstance;
        const shuffleFn = inst?.setupState?.shuffleArrayInPlace;
        if (typeof shuffleFn === "function") {
            shuffleFn(entries);
        } else {
            shuffleArrayInPlace(entries);
        }
        const wanted = Number.isFinite(options.count) ? Number(options.count) : 3;
        const take = Math.min(Math.max(1, wanted), entries.length);
        selectedBootstrapKeys.value = entries.slice(0, take).map((e) => e.key);
        const labels = selectedBootstrapKeys.value.map((k) => bootstrapDisplayLabelForKey(k));
        if (!silent && !auto) {
            ToastUtils.success(
                t("tutorial.bootstrap_pick_random_done", {
                    count: take,
                    names: labels.join(", "),
                })
            );
        }
    } finally {
        pickingRandomBootstraps.value = false;
    }
}

async function maybeAutoPickBootstrapTcp() {
    if (bootstrapAutoPickDone.value) {
        return;
    }
    if (currentStep.value !== 4 || connectionMode.value !== "discovery") {
        return;
    }
    if (selectedBootstrapKeys.value.length > 0) {
        return;
    }
    if (pickingRandomBootstraps.value) {
        return;
    }
    const entries = dedupeBootstrapEntries(pickEligibleCommunityTcpBootstrapForRandom());
    if (entries.length === 0) {
        return;
    }
    await pickRandomTcpBootstraps({ silent: true, auto: true });
    if (selectedBootstrapKeys.value.length > 0) {
        bootstrapAutoPickDone.value = true;
    }
}

function buildBootstrapPayload(item) {
    if (item.kind === "discovered") {
        const iface = item.iface;
        const payload = {
            name: iface.name || `Discovered ${iface.discovery_hash || ""}`.trim(),
            type: iface.type === "BackboneInterface" ? "TCPClientInterface" : iface.type,
            enabled: true,
            bootstrap_only: defaultBootstrapOnly.value === true,
        };
        if (iface.reachable_on) {
            payload.target_host = iface.reachable_on;
        }
        if (iface.port) {
            payload.target_port = iface.port;
        }
        return payload;
    }
    const iface = item.iface;
    return {
        name: iface.name,
        type: iface.type,
        target_host: iface.target_host,
        target_port: iface.target_port,
        enabled: true,
        bootstrap_only: defaultBootstrapOnly.value === true,
    };
}

async function loadDiscoveryBootstrapDefaults() {
    try {
        const response = await window.api.get(apiPath("/reticulum/discovery"));
        const d = response.data?.discovery ?? {};
        defaultBootstrapOnly.value = parseDiscoveryBool(d.default_bootstrap_only);
    } catch (e) {
        console.error(e);
        defaultBootstrapOnly.value = false;
    }
}

async function persistDefaultBootstrapOnly(value) {
    if (bootstrapActionBusy.value) {
        return;
    }
    try {
        const response = await window.api.patch(apiPath("/reticulum/discovery"), {
            default_bootstrap_only: value === true,
        });
        noteDiscoveryPatchResult(response);
        defaultBootstrapOnly.value = value === true;
    } catch (e) {
        console.error("Failed to save default_bootstrap_only:", e);
        ToastUtils.error(t("tutorial.failed_save_bootstrap_only"));
        defaultBootstrapOnly.value = !value;
    }
}

async function confirmBootstraps() {
    if (bootstrapActionBusy.value) {
        return;
    }
    if (selectedBootstrapKeys.value.length === 0) {
        ToastUtils.warning(t("tutorial.bootstrap_pick_at_least_one"));
        return;
    }
    addingBootstraps.value = true;
    // Adding interfaces is sequential and each add churns the
    // Reticulum stack. A huge selection would soft-lock onboarding.
    const selectedKeys = selectedBootstrapKeys.value.slice(0, MAX_BOOTSTRAP_SELECTIONS);
    const items = [];
    for (const key of selectedKeys) {
        if (addedBootstrapKeys.value.includes(key)) continue;
        if (key.startsWith("comm:")) {
            const iface = communityInterfaces.value.find((c) => `comm:${c.name}` === key);
            if (iface) items.push({ key, kind: "community", iface });
        } else if (key.startsWith("disc:")) {
            const iface = discoveredInterfaces.value.find((d) => `disc:${d.discovery_hash || d.name}` === key);
            if (iface) items.push({ key, kind: "discovered", iface });
        }
    }
    let added = 0;
    for (const item of items) {
        try {
            const payload = buildBootstrapPayload(item);
            if (!payload.target_host) continue;
            await window.api.post(apiPath("/reticulum/interfaces/add"), payload);
            addedBootstrapKeys.value.push(item.key);
            useInterfaceChangesStore().hasPendingInterfaceChanges = true;
            useInterfaceChangesStore().modifiedInterfaceNames.add(payload.name);
            added += 1;
        } catch (e) {
            console.error("Failed to add bootstrap interface:", e);
            ToastUtils.error(e.response?.data?.message || t("tutorial.failed_add_bootstrap"));
        }
    }
    if (added === 0) {
        ToastUtils.warning(t("tutorial.failed_add_bootstrap_none"));
        addingBootstraps.value = false;
        return;
    }
    interfaceAddedViaTutorial.value = true;
    ToastUtils.success(t("tutorial.bootstrap_added", { count: added }));
    const reloaded = await reloadReticulum();
    addingBootstraps.value = false;
    if (reloaded) {
        currentStep.value = 5;
    }
}

function skipBootstraps() {
    if (bootstrapActionBusy.value) {
        return;
    }
    currentStep.value = 5;
}

async function enableAutoPropagation() {
    savingPropagation.value = true;
    try {
        await window.api.patch(apiPath("/config"), {
            lxmf_preferred_propagation_node_auto_select: true,
        });
        if (useConfigStore().config) {
            useConfigStore().config.lxmf_preferred_propagation_node_auto_select = true;
        }
        ToastUtils.success(t("tutorial.auto_propagation_enabled"));
        nextStep();
    } catch (e) {
        console.error("Failed to enable auto-propagation:", e);
        ToastUtils.error(e.response?.data?.message || t("tutorial.failed_enable_propagation"));
    } finally {
        savingPropagation.value = false;
    }
}

function mapAllDiscovered() {
    if (!isPage.value) {
        visible.value = false;
    }
    resolveRouter().push({
        name: "map",
        query: { view: "discovered" },
    });
}

function gotoAddInterface() {
    void closeWithPendingImportGuard().then((closed) => {
        if (!closed) {
            return;
        }
        if (resolveRouter()) {
            resolveRouter().push({ path: "/interfaces/add" });
        }
    });
}

function gotoRoute(routeName) {
    void closeWithPendingImportGuard().then((closed) => {
        if (!closed) {
            return;
        }
        if (resolveRouter()) {
            resolveRouter().push({ name: routeName });
        }
    });
}

async function closeWithPendingImportGuard() {
    if (identityImportedHash.value && identityImportedHash.value !== originalIdentityHash.value) {
        const activate = await DialogUtils.confirm(t("tutorial.identity_import_pending_activate"));
        if (activate) {
            const activated = await activateImportedIdentity();
            if (!activated) {
                return false;
            }
        } else {
            ToastUtils.warning(t("tutorial.identity_import_pending_kept"));
        }
    }
    if (!isPage.value) {
        visible.value = false;
    }
    return true;
}

async function handlePrimaryAction() {
    if (currentStep.value === 2) {
        if (identityActionBusy.value) {
            return;
        }
        identityActionBusy.value = true;
        try {
            await handleIdentityContinue();
        } finally {
            identityActionBusy.value = false;
        }
        return;
    }
    nextStep();
}

function nextStep() {
    if (currentStep.value >= totalSteps.value) return;
    if (currentStep.value === 3) {
        if (!connectionMode.value) {
            ToastUtils.warning(t("tutorial.connect_mode_required"));
            return;
        }
        if (connectionMode.value !== "discovery" && connectionMode.value !== "recommended") {
            currentStep.value = 5;
            return;
        }
    }
    if (currentStep.value === 4) {
        ToastUtils.warning(t("tutorial.bootstrap_pick_at_least_one"));
        return;
    }
    currentStep.value++;
    if (currentStep.value === 4) {
        bootstrapListSearch.value = "";
        bootstrapDiscoveredSectionOpen.value = true;
        bootstrapCommunitySectionOpen.value = true;
    }
}

function previousStep() {
    if (tutorialNavBusy.value) {
        return;
    }
    if (currentStep.value <= 1) return;
    if (currentStep.value === 6) {
        currentStep.value = 5;
        return;
    }
    if (currentStep.value === 5 && connectionMode.value !== "discovery" && connectionMode.value !== "recommended") {
        currentStep.value = 3;
        return;
    }
    currentStep.value--;
}

async function skipTutorial() {
    if (tutorialNavBusy.value) {
        return;
    }
    if (!(await DialogUtils.confirm(t("tutorial.skip_confirm")))) {
        return;
    }
    if (identityImportedHash.value && identityImportedHash.value !== originalIdentityHash.value) {
        const activate = await DialogUtils.confirm(t("tutorial.identity_import_pending_activate"));
        if (activate) {
            const activated = await activateImportedIdentity();
            if (!activated) {
                return;
            }
        } else {
            ToastUtils.warning(t("tutorial.identity_import_pending_kept"));
        }
    }
    visible.value = false;
    markSeen();
}

async function markSeen() {
    if (markingSeen.value) return;
    markingSeen.value = true;
    try {
        await window.api.post(apiPath("/app/tutorial/seen"));
    } catch (e) {
        console.error("Failed to mark tutorial as seen:", e);
    } finally {
        markingSeen.value = false;
    }
}

async function finishTutorial() {
    if (finishingTutorial.value || tutorialNavBusy.value) {
        return;
    }
    finishingTutorial.value = true;
    try {
        if (useInterfaceChangesStore().hasPendingInterfaceChanges) {
            const reloaded = await reloadReticulum();
            if (!reloaded) {
                return;
            }
        }
        if (identityImportedHash.value && identityImportedHash.value !== originalIdentityHash.value) {
            const activated = await activateImportedIdentity();
            if (!activated) {
                return;
            }
        }
        await markSeen();
        try {
            await window.api.post(apiPath("/announce"));
        } catch (e) {
            console.warn("Failed to announce after tutorial:", e);
        }
        visible.value = false;
        GlobalEmitter.emit(EMITTER_EVENTS.TUTORIAL_FINISHED);
        if (interfaceAddedViaTutorial.value) {
            ToastUtils.success(t("tutorial.ready_finished"));
        }
    } finally {
        finishingTutorial.value = false;
    }
}

async function onVisibleUpdate(val) {
    if (!val) {
        // Closing without finish still marks seen, but warn if import was pending.
        if (identityImportedHash.value && identityImportedHash.value !== originalIdentityHash.value) {
            ToastUtils.warning(t("tutorial.identity_import_pending_kept"));
        }
        markSeen();
    }
}

defineExpose({
    activateImportedIdentity,
    addLocalAutoInterface,
    addedBootstrapKeys,
    addingBootstraps,
    addingLocal,
    addingRecommended,
    androidStorageBridge,
    androidStorageBusy,
    androidStorageSetup,
    androidStorageSetupChoice,
    applyAndroidStorageSetup,
    bootstrapActionBusy,
    bootstrapAutoPickDone,
    bootstrapCommunityKey,
    bootstrapCommunitySectionOpen,
    bootstrapDiscoveredKey,
    bootstrapDiscoveredSectionOpen,
    bootstrapDisplayLabelForKey,
    bootstrapListSearch,
    bootstrapPickBusy,
    bootstrapSelectedLabels,
    buildBootstrapPayload,
    clearPendingInterfaceChanges,
    closeWithPendingImportGuard,
    communityBootstrapExcludedFromRandom,
    communityInterfaces,
    config,
    configStore,
    confirmBootstraps,
    connectionMode,
    connectionSetupBusy,
    copyToClipboard,
    currentStep,
    dedupeBootstrapEntries,
    defaultBootstrapOnly,
    defaultUsername,
    dialogFullscreen,
    discoveredActive,
    discoveredInterfaces,
    discoveryInterval,
    enableAutoPropagation,
    ensureAndroidStorageBridge,
    filteredCommunityForBootstrap,
    filteredDiscoveredForBootstrap,
    finishTutorial,
    finishingTutorial,
    formatIdentityHash,
    formatLastHeard,
    getDiscoveryIcon,
    gotoAddInterface,
    gotoRoute,
    handleIdentityContinue,
    handlePrimaryAction,
    hasAnyBootstrapsToShow,
    hasAutoInterface,
    hasIdentityImportInput,
    identityActionBusy,
    identityImportBase32,
    identityImportError,
    identityImportFile,
    identityImportInProgress,
    identityImportedHash,
    identityMode,
    identityName,
    importIdentityFromBase32,
    importIdentityFromFile,
    interfaceAddedViaTutorial,
    interfacesWithLocation,
    isBootstrapSelected,
    isPage,
    loadCommunityInterfaces,
    loadDiscoveredInterfaces,
    loadDiscoveryBootstrapDefaults,
    loadIdentitySetupDefaults,
    loadingDiscovered,
    loadingInterfaces,
    mapAllDiscovered,
    markSeen,
    markingSeen,
    maybeAutoPickBootstrapTcp,
    migrationBusy,
    migrationFresh,
    migrationMigrate,
    migrationOffer,
    nextStep,
    normalizeBase32,
    noteDiscoveryPatchResult,
    onIdentityImportBase32Input,
    onIdentityImportFileChange,
    onLanguageChange,
    onReticulumReloadStatus,
    onVisibleUpdate,
    onWebsocketReconnected,
    onWindowResize,
    originalIdentityHash,
    parseDiscoveryBool,
    persistDefaultBootstrapOnly,
    pickEligibleCommunityTcpBootstrapForRandom,
    pickEligibleTcpBootstrapEntries,
    pickRandomTcpBootstraps,
    pickingRandomBootstraps,
    previousStep,
    refreshAndroidStorageSetup,
    refreshMigrationOffer,
    reloadReticulum,
    reloadingReticulum,
    resetIdentitySetupState,
    reticulumBundledDocsUrl,
    reticulumBusy,
    reticulumReloading,
    savingDiscovery,
    savingPropagation,
    selectedBootstrapCount,
    selectedBootstrapKeys,
    setIdentityMode,
    show,
    showFooterContinue,
    skipBootstraps,
    shuffleArrayInPlace,
    skipTutorial,
    sortedDiscoveredInterfaces,
    toggleBootstrap,
    toggleTheme,
    totalSteps,
    tutorialNavBusy,
    useDiscoveryMode,
    useLocalMode,
    useManualMode,
    useRecommendedMode,
    visible,
    windowHeight,
    windowWidth,
    $refs: instance?.proxy?.$refs,
});
</script>

<style scoped src="./tutorialModal.css"></style>
