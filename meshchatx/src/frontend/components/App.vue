<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div
        :class="{ dark: isDarkTheme }"
        class="h-dvh min-h-0 w-full flex flex-col transition-colors"
        :style="shellCanvasStyle"
    >
        <AppSkipLink :show-main-shell="showMainShell" />
        <FatalErrorPage v-if="fatalError" :error="fatalError" />
        <AppShellBanners
            :show-emergency="Boolean(appInfo?.emergency)"
            :emergency-label="$t('app.emergency_mode_active')"
            :show-demo="authStore.demoMode"
            :demo-label="$t('app.demo_mode_active')"
            :show-ws-disconnected="showWsDisconnectedBanner"
            :ws-disconnected-label="backendOfflineBannerLabel"
            :show-backend-recovery-actions="showBackendRecoveryActions"
            :backend-restarting="backendRestarting"
            :restart-backend-label="$t('app.restart_backend')"
            :view-backend-logs-label="$t('app.view_backend_logs')"
            :show-ws-reconnected="wsReconnectedBanner"
            :ws-reconnected-label="$t('app.backend_reconnected')"
            :show-network-starting="showNetworkStartingBanner"
            :network-starting-label="isFirstStartup ? $t('app.network_starting_first_run') : $t('app.network_starting')"
            :show-lan-bind-no-auth="showLanBindNoAuthBanner"
            :lan-bind-no-auth-label="$t('app.lan_bind_no_auth_banner')"
            :dismiss-lan-bind-no-auth-label="$t('app.lan_bind_no_auth_dismiss')"
            :show-insecure-remote-access="showInsecureRemoteAccessBanner"
            :insecure-remote-access-label="$t('app.insecure_remote_access_banner')"
            :dismiss-insecure-remote-access-label="$t('app.lan_bind_no_auth_dismiss')"
            :show-network-degraded="showNetworkDegradedBanner"
            :network-degraded-label="networkDegradedBannerLabel"
            :network-recovering="networkRecovering"
            :recover-network-label="$t('app.recover_network')"
            :open-settings-label="$t('app.open_settings')"
            :show-open-backups="showDatabaseRecoveryActions"
            :open-backups-label="$t('app.open_backups')"
            :auto-recover-label="$t('common.auto_recover')"
            :auto-recovering="databaseAutoRecovering"
            :open-interfaces-label="$t('app.open_interfaces')"
            @restart-backend="onRestartBackend"
            @view-backend-logs="onViewBackendCrashReport"
            @recover-network="onRecoverNetwork"
            @open-settings="onOpenSettingsForRecovery"
            @dismiss-lan-bind-no-auth="onDismissLanBindNoAuthBanner"
            @dismiss-insecure-remote-access="onDismissInsecureRemoteAccessBanner"
            @open-backups="onOpenBackupsForRecovery"
            @auto-recover-database="onAutoRecoverDatabase"
            @open-interfaces="onOpenInterfacesForRecovery"
        />

        <main v-if="$route.name === 'auth'" id="main-content" role="main">
            <RouterView />
        </main>

        <template v-else-if="showMainShell">
            <AppPopoutMain :is-popout-mode="isPopoutMode" :shell-canvas-style="shellCanvasStyle" />

            <template v-if="!isPopoutMode">
                <AppHeaderBar
                    v-model:is-sidebar-open="isSidebarOpen"
                    :logo-url="logoUrl"
                    :on-app-name-click="onAppNameClick"
                    :theme-toggle-title="themeToggleTitle"
                    :theme-toggle-icon="themeToggleIcon"
                    :toggle-theme="toggleTheme"
                    :on-language-change="onLanguageChange"
                    :command-palette-title="commandPaletteTitle"
                    :open-command-palette="openCommandPalette"
                    :top-nav-items="topNavItems"
                    :is-syncing-propagation-node="isSyncingPropagationNode"
                    :propagation-sync-overlay-icon="propagationSyncOverlayIcon"
                    :propagation-sync-result="propagationSyncResult"
                    :on-nav-item-click="onNavItemClick"
                    :nav-badge-count="navBadgeCount"
                    :nav-badge-text="navBadgeText"
                    :inbound-delivery-count="inboundDeliveryCount"
                    :cancel-inbound-deliveries="cancelInboundDeliveries"
                    :compose-new-message="composeNewMessage"
                />

                <!-- middle -->
                <div
                    ref="middle"
                    class="relative flex flex-1 w-full overflow-hidden transition-colors"
                    :style="shellCanvasStyle"
                >
                    <AppSidebarBackdrop v-model:is-sidebar-open="isSidebarOpen" />

                    <AppSidebarShell
                        v-model:is-sidebar-collapsed="isSidebarCollapsed"
                        :is-sidebar-open="isSidebarOpen"
                        :is-sidebar-nav-editing="isSidebarNavEditing"
                        :save-sidebar-nav-layout="saveSidebarNavLayout"
                        :theme-toggle-title="themeToggleTitle"
                        :toggle-theme="toggleTheme"
                        :theme-toggle-icon="themeToggleIcon"
                        :on-language-change="onLanguageChange"
                        :use-grouped-app-sidebar="useGroupedAppSidebar"
                        :primary-nav-groups="primaryNavGroups"
                        :more-nav-items="moreNavItems"
                        :is-showing-more-nav="isShowingMoreNav"
                        :unread-conversations-count="unreadConversationsCount"
                        :relay-chat-unread-count="relayChatUnreadCount"
                        :missed-calls-count="missedCallsCount"
                        :on-more-nav-toggle="onMoreNavToggle"
                        :enter-sidebar-nav-edit="enterSidebarNavEdit"
                        :on-sidebar-nav-reorder="onSidebarNavReorder"
                        :visible-nav-items="visibleNavItems"
                        :config="config"
                        :display-name="displayName"
                        :identity-sidebar-label="identitySidebarLabel"
                        :last-announced-sidebar-label="lastAnnouncedSidebarLabel"
                        :on-display-name-update="onDisplayNameUpdate"
                        :flush-identity-save="flushIdentitySave"
                        :send-announce="sendAnnounce"
                        :on-announce-interval-change="onAnnounceIntervalChange"
                        :copy-value="copyValue"
                        :open-lxmf-qr="openLxmfQr"
                        :app-info="appInfo"
                        :sidebar-version-title="sidebarVersionTitle"
                        :sidebar-version-label="sidebarVersionLabel"
                        :sidebar-channel-label="sidebarChannelLabel"
                        :sidebar-channel-badge-class="sidebarChannelBadgeClass"
                    />

                    <AppMainContent />
                </div>
            </template>
        </template>
        <CallOverlay
            v-if="
                (activeCall || isCallEnded || wasDeclined || initiationStatus) &&
                !$route.meta.isPopout &&
                (!['call', 'call-popout'].includes($route.name) || activeCallTab !== 'phone') &&
                (!config?.desktop_open_calls_in_separate_window || !DesktopUtils.isDesktop())
            "
            :active-call="activeCall || lastCall"
            :is-ended="isCallEnded"
            :was-declined="wasDeclined"
            :voicemail-status="voicemailStatus"
            :initiation-status="initiationStatus"
            :initiation-target-hash="initiationTargetHash"
            :initiation-target-name="initiationTargetName"
            @hangup="onOverlayHangup"
            @toggle-mic="onToggleMic"
            @toggle-speaker="onToggleSpeaker"
        />
        <Toast />
        <ConfirmDialog />
        <PromptDialog />
        <CommandPalette ref="commandPalette" />
        <IntegrityWarningModal />
        <ChangelogModal ref="changelogModal" :app-version="appInfo?.version" />
        <ChannelPromptModal ref="channelPromptModal" />
        <TutorialModal ref="tutorialModal" />
        <AndroidStorageChoicePrompt
            ref="androidStorageUpgradePrompt"
            variant="upgrade"
            @completed="onAndroidStorageUpgradeCompleted"
        />
        <PostInstallPromptHost ref="postInstallPromptHost" />
        <ReticulumConfigChoicePrompt />

        <AppLxmfQrModal
            v-model:show-lxmf-qr="showLxmfQr"
            :lxmf-qr-data-url="lxmfQrDataUrl"
            :config="config"
            :get-my-identity-uri="getMyIdentityUri"
            :copy-identity-uri="copyIdentityUri"
        />

        <!-- identity switching overlay -->
        <AppIdentitySwitchOverlay :show="isSwitchingIdentity" :logo-url="logoUrl" />
    </div>
</template>

<script setup>
import { useAuthStore } from "../js/stores/authStore";
import { useNetworkStore } from "../js/stores/networkStore";
import { useConfigStore } from "../js/stores/configStore";
import { useInterfaceChangesStore } from "../js/stores/interfaceChangesStore.js";
import { useUnreadStore } from "../js/stores/unreadStore";
import { useIdentityStore } from "../js/stores/identityStore";
import { prewarmEmojiPicker } from "../js/emojiPickerPrewarm.js";
import DialogUtils from "../js/DialogUtils";
import LiveTransport from "../js/liveTransport.js";
import { installWsLiveSync } from "../js/wsLiveSync.js";
import { useWsDisconnectBanner } from "../js/app/useWsDisconnectBanner.js";
import { getHashPopoutValue } from "../js/app/shellHashPopout.js";
import { getKeyboardShortcuts } from "../js/app/appLiveRequests.js";
import { applyAuthStatusToStores, fetchAuthStatus } from "../js/authSessionSync.js";
import { countRelayMentions } from "../js/relayMentionCount.js";
import { isRetryableHttpError } from "../js/httpRetry.js";
import GlobalEmitter from "../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../js/constants";
import * as notificationsApi from "../js/api/notifications.js";
import NotificationUtils from "../js/NotificationUtils";
import NotificationSoundUtils from "../js/NotificationSoundUtils";
import {
    deliverySourceHash,
    isUserFacingLxmfDeliveryMessage,
    shouldPlayMessageSound,
    shouldShowOsMessageNotification,
} from "../js/notificationPolicy.js";
import { listOpenDestinationHashes, subscribeOpenDestinationHashes } from "../js/activeConversationStore.js";
import Toast from "./Toast.vue";
import ConfirmDialog from "./ConfirmDialog.vue";
import PromptDialog from "./PromptDialog.vue";
import ToastUtils from "../js/ToastUtils";
import { handleHealthWarningPayload } from "../js/healthMemoryWarning.js";
import { getBlockedDestinations, onToastDismissedShell } from "./app/appShellActions.js";
import {
    beginLatest,
    documentIsHidden,
    isLatest,
    noteVisibilityEdge,
    runSingleFlight,
    shellPollPlan,
    takeVisibleResume,
} from "../js/idlePower.js";
import { copyValue } from "../js/app/appClipboard.js";
import { startClientHeapMemoryWatch, stopClientHeapMemoryWatch } from "../js/app/shellHeapWatch.js";
import { showDatabaseHealthIssuesToastIfNeeded, resetDatabaseHealthWarningState } from "../js/databaseHealthWarning.js";
import CallOverlay from "./call/CallOverlay.vue";
import CommandPalette from "./CommandPalette.vue";
import IntegrityWarningModal from "./IntegrityWarningModal.vue";
import ChangelogModal from "./ChangelogModal.vue";
import ChannelPromptModal from "./ChannelPromptModal.vue";
import TutorialModal from "./TutorialModal.vue";
import {
    channelBadgeClass,
    channelLabelKey,
    normalizeReleaseChannel,
    shouldShowChannelPrompt,
} from "../js/releaseChannel.js";
import AndroidStorageChoicePrompt from "./AndroidStorageChoicePrompt.vue";
import ReticulumConfigChoicePrompt from "./ReticulumConfigChoicePrompt.vue";
import PostInstallPromptHost from "./PostInstallPromptHost.vue";
import AppShellBanners from "./layout/AppShellBanners.vue";
import AppIdentitySwitchOverlay from "./layout/AppIdentitySwitchOverlay.vue";
import AppSkipLink from "./app/AppSkipLink.vue";
import AppLxmfQrModal from "./app/AppLxmfQrModal.vue";
import AppHeaderBar from "./app/AppHeaderBar.vue";
import AppMainContent from "./app/AppMainContent.vue";
import AppPopoutMain from "./app/AppPopoutMain.vue";
import AppSidebarBackdrop from "./app/AppSidebarBackdrop.vue";
import AppSidebarShell from "./app/AppSidebarShell.vue";
import { formatSecondsAgo } from "./app/appFormat.js";
import { useAppShellLifecycle } from "./app/useAppShellLifecycle.js";
import { useAppShellTelephony } from "./app/useAppShellTelephony.js";
import { useAppShellChrome } from "./app/useAppShellChrome.js";
import { useAppIdentityPropagation } from "./app/useAppIdentityPropagation.js";
import { useAppProtocolLinks } from "./app/useAppProtocolLinks.js";
import FatalErrorPage from "./FatalErrorPage.vue";
import fatalErrorState from "../js/fatalErrorState.js";
import KeyboardShortcuts from "../js/KeyboardShortcuts";
import DesktopUtils from "../js/DesktopUtils";
import {
    shouldShowLanBindNoAuthBanner,
    dismissLanBindNoAuthBanner,
    isLanBindNoAuthBannerDismissed,
    shouldShowInsecureRemoteAccessBanner,
    dismissInsecureRemoteAccessBanner,
    isInsecureRemoteAccessBannerDismissed,
} from "../js/lanBindWarning.js";
import { isMeshChatXAndroid } from "../js/webAudioMicPermission.js";
import { postRequestPath } from "../js/reticulumPathfinding.js";
import { fetchCsrfToken } from "../js/csrfToken.js";
import ToneGenerator from "../js/ToneGenerator";
import { listNavItems } from "../js/registries/navRegistry";
import { orderedTopNavItems, topNavLayoutState } from "../js/appTopNavLayout";
import { onWsEvent, offWsEvent } from "../js/registries/wsEventRegistry";
import { shouldShowMultiSessionToast } from "../js/activeSessions.js";
import { isDatabaseRecoveryError, recoveryLocationForNetworkError } from "../js/networkRecovery.js";
import { handleLxmIngestUriResult } from "../js/ingestUriResultNavigation.js";
import { applyRelayShareLink, parseRelayUri } from "../js/relayLinkUtils.js";
import logoUrl from "../assets/images/logo.png";
import { loadFeatureSidebarCollapsed, saveFeatureSidebarCollapsed, clearMessagePanes } from "../js/browserLayoutStore";
import { micronStorage } from "../js/MicronStorage";
import {
    applyNavLayout,
    captureNavLayout,
    cloneNavLayout,
    loadAppSidebarNavLayout,
    moveNavGroup,
    moveNavGroupByOffset,
    moveNavItem,
    moveNavItemByOffset,
    orderItemsByLayout,
    saveAppSidebarNavLayout,
} from "../js/appSidebarNavLayout.js";
import {
    applyBackgroundPollInterval,
    BATTERY_SAVER_CHANGED_EVENT,
    loadBatterySaverPrefs,
} from "../js/settings/batterySaverPrefs.js";
import { normalizeUiLocaleCode, setLocale } from "../js/localeLoader.js";
import { patchServerConfig } from "../js/settings/settingsConfigService.js";
import {
    applyAppearanceTheme,
    resolveEffectiveTheme,
    shellCanvasBackgroundStyle,
    subscribeSystemTheme,
    systemPrefersDark as readSystemPrefersDark,
} from "../theme/themeEngine.js";
import { applyFontConfig } from "../js/fontLoader.js";
import { computed, onBeforeUnmount, onMounted, reactive, ref, toRefs, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

defineOptions({ name: "App" });

const i18n = useI18n({ useScope: "global" });
const { t } = i18n;
const router = useRouter();
const route = useRoute();
const authStore = useAuthStore();
const isShowingAnnounceSection = ref(false);

const state = reactive({
    reloadInterval: null,
    appInfoInterval: null,
    unreadCountInterval: null,
    liveTransportReady: false,
    wsLiveSyncHandle: null,
    lastAnnouncedTick: 0,
    isSidebarOpen: false,
    isSidebarCollapsed: false,
    isShowingMoreNav: false,
    isSidebarNavEditing: false,
    sidebarNavLayoutSaved: null,
    sidebarNavLayoutDraft: null,
    isSwitchingIdentity: false,
    shellRunning: false,
    displayName: "Anonymous Peer",
    identitySaveTimer: null,
    config: null,
    appInfo: null,
    bootVersionSignature: null,
    hasCheckedForModals: false,
    skipChangelogAfterTutorial: false,
    lanBindNoAuthBannerDismissed: isLanBindNoAuthBannerDismissed(),
    insecureRemoteAccessBannerDismissed: isInsecureRemoteAccessBannerDismissed(),
    showLxmfQr: false,
    lxmfQrDataUrl: null,
    activeCall: null,
    propagationNodeStatus: null,
    // null | "success" | "error" - transient result badge on the sync icon
    propagationSyncResult: null,
    isCallEnded: false,
    wasDeclined: false,
    lastCall: null,
    voicemailStatus: null,
    isMicMuting: false,
    isSpeakerMuting: false,
    endedTimeout: null,
    ringtonePlayer: null,
    ringtoneAutoplayBlocked: false,
    toneGenerator: new ToneGenerator(),
    isFetchingRingtone: false,
    initiationStatus: null,
    initiationTargetHash: null,
    initiationTargetName: null,
    isCallWindowOpen: false,
    backendRestarting: false,
    networkRecovering: false,
    databaseAutoRecovering: false,
    userInitiatedPropagationSync: false,
    identitySwitchDedupeHash: null,
    identitySwitchDedupeAt: 0,
    shellWsHandlerCleanups: [],
    multiSessionWarningActive: false,
    systemPrefersDark: readSystemPrefersDark(),
    unsubscribeSystemTheme: null,
});
const {
    reloadInterval,
    appInfoInterval,
    unreadCountInterval,
    liveTransportReady,
    wsLiveSyncHandle,
    lastAnnouncedTick,
    isSidebarOpen,
    isSidebarCollapsed,
    isShowingMoreNav,
    isSidebarNavEditing,
    sidebarNavLayoutSaved,
    sidebarNavLayoutDraft,
    isSwitchingIdentity,
    shellRunning,
    displayName,
    identitySaveTimer,
    config,
    appInfo,
    bootVersionSignature,
    hasCheckedForModals,
    skipChangelogAfterTutorial,
    lanBindNoAuthBannerDismissed,
    insecureRemoteAccessBannerDismissed,
    showLxmfQr,
    lxmfQrDataUrl,
    activeCall,
    propagationNodeStatus,
    propagationSyncResult,
    isCallEnded,
    wasDeclined,
    lastCall,
    voicemailStatus,
    isMicMuting,
    isSpeakerMuting,
    endedTimeout,
    ringtonePlayer,
    ringtoneAutoplayBlocked,
    toneGenerator,
    isFetchingRingtone,
    initiationStatus,
    initiationTargetHash,
    initiationTargetName,
    isCallWindowOpen,
    backendRestarting,
    networkRecovering,
    databaseAutoRecovering,
    userInitiatedPropagationSync,
    identitySwitchDedupeHash,
    identitySwitchDedupeAt,
    shellWsHandlerCleanups,
    multiSessionWarningActive,
    systemPrefersDark,
    unsubscribeSystemTheme,
} = toRefs(state);

let _networkDegradedRecoveryWatchStop;
let _unsubOpenConversations;
const telephoneFlight = {
    _telephoneLatest: undefined,
    _telephoneFlight: undefined,
};
const middle = ref(null);
const commandPalette = ref(null);
const changelogModal = ref(null);
const channelPromptModal = ref(null);
const tutorialModal = ref(null);
const androidStorageUpgradePrompt = ref(null);
const postInstallPromptHost = ref(null);

function openCommandPalette() {
    const palette = commandPalette.value;
    if (palette && typeof palette.open === "function") {
        void palette.open();
    }
}

const {
    updatePropagationNodeStatus,
    updateRingtonePlayer,
    playRingtone,
    stopRingtone,
    updateTelephoneStatus,
    onOverlayHangup,
    onToggleMic,
    onToggleSpeaker,
} = useAppShellTelephony({
    activeCall,
    shellRunning,
    startShellPollIntervals: () => shellLifecycleDeferred.startShellPollIntervals?.(),
    config,
    toneGenerator,
    voicemailStatus,
    initiationStatus,
    initiationTargetHash,
    initiationTargetName,
    wasDeclined,
    isCallEnded,
    lastCall,
    endedTimeout,
    isCallWindowOpen,
    route,
    ringtonePlayer,
    ringtoneAutoplayBlocked,
    isFetchingRingtone,
    isMicMuting,
    isSpeakerMuting,
    propagationNodeStatus,
    userInitiatedPropagationSync,
    telephoneFlight,
});

function onRingtoneUnlockGesture() {
    NotificationSoundUtils.unlockAutoplay();
    if (!ringtoneAutoplayBlocked.value) {
        return;
    }
    ringtoneAutoplayBlocked.value = false;
    if (activeCall.value?.status === 4 && activeCall.value?.is_incoming) {
        playRingtone();
    }
}

function onAppNameClick() {
    // user may be on mobile, and is unable to scroll back to sidebar, so let them tap app name to do it
    middle.value?.scrollTo({
        top: 0,
        left: 0,
        behavior: "smooth",
    });
    router.push("/messages");
}

function onAndroidIntentUri(event) {
    const uri = event?.detail;
    if (typeof uri !== "string" || uri.trim() === "") {
        return;
    }
    handleProtocolLink(uri.trim());
}

const shellLifecycleDeferred = {};
const shellModalDeferred = {};

const {
    wsDisconnected,
    wsDisconnectedDurationText,
    wsReconnectedBanner,
    backendProcessExited,
    backendExitCode,
    onWsShellDisconnected,
    onWsShellConnected,
    onWsShellReady,
    onBackendProcessExited,
    clearWsShellUiTimers,
    resetWsDisconnectBanner,
} = useWsDisconnectBanner({
    isShellRunning: () => shellRunning.value,
    onTransportDown: () => {
        liveTransportReady.value = false;
        useNetworkStore().liveTransportReady = false;
        shellLifecycleDeferred.startShellPollIntervals?.();
    },
    onReconnect: () => shellLifecycleDeferred.resyncShellAfterWebsocketReconnect?.(),
});

const shellChromeDeferred = {
    syncPropagationNode: null,
    toggleTheme: null,
};

const {
    isNavItemVisible,
    navBadgeCount,
    navBadgeText,
    onNavItemClick,
    enterSidebarNavEdit,
    discardSidebarNavEdit,
    saveSidebarNavLayout,
    onSidebarNavReorder,
    onMoreNavToggle,
    showMainShell,
    fatalError,
    currentPopoutType,
    isPopoutMode,
    sidebarDisplayVersion,
    sidebarVersionLabel,
    sidebarChannel,
    sidebarChannelLabel,
    sidebarChannelBadgeClass,
    sidebarVersionTitle,
    unreadConversationsCount,
    relayChatUnreadCount,
    missedCallsCount,
    rrcEnabled,
    rawVisibleNavItems,
    rawTopNavItems,
    topNavItems,
    activeNavLayout,
    navLayoutView,
    visibleNavItems,
    moreNavItems,
    primaryNavGroups,
    useGroupedAppSidebar,
    commandPaletteTitle,
    lastAnnouncedSidebarLabel,
    propagationSyncOverlayIcon,
    isSyncingPropagationNode,
    inboundDeliveryCount,
    activeCallTab,
    showWsDisconnectedBanner,
    backendOfflineBannerLabel,
    showBackendRecoveryActions,
    showNetworkDegradedBanner,
    showNetworkStartingBanner,
    showLanBindNoAuthBanner,
    showInsecureRemoteAccessBanner,
    isFirstStartup,
    networkDegradedBannerLabel,
    showDatabaseRecoveryActions,
    identitySidebarLabel,
    shellCanvasStyle,
    effectiveThemeMode,
    isDarkTheme,
    themeToggleIcon,
    themeToggleTitle,
} = useAppShellChrome({
    route,
    router,
    t,
    config,
    appInfo,
    displayName,
    lastAnnouncedTick,
    lanBindNoAuthBannerDismissed,
    insecureRemoteAccessBannerDismissed,
    userInitiatedPropagationSync,
    propagationNodeStatus,
    propagationSyncResult,
    shellRunning,
    wsDisconnected,
    wsDisconnectedDurationText,
    backendProcessExited,
    backendExitCode,
    isSidebarCollapsed,
    isSidebarNavEditing,
    sidebarNavLayoutSaved,
    sidebarNavLayoutDraft,
    isShowingMoreNav,
    systemPrefersDark,
    getSyncPropagationNode: () => shellChromeDeferred.syncPropagationNode,
    getToggleTheme: () => shellChromeDeferred.toggleTheme,
});

const {
    getAppInfo,
    getConfig,
    applyAnnouncedEvent,
    sendAnnounce,
    openLxmfQr,
    getMyIdentityUri,
    copyIdentityUri,
    updateConfig,
    onDisplayNameUpdate,
    flushIdentitySave,
    onAnnounceIntervalChange,
    onAnnounceIntervalSecondsChange,
    toggleTheme,
    applyLocale,
    onLanguageChange,
    composeNewMessage,
    syncPropagationNode,
    cancelInboundDeliveries,
    maybeShowChannelPrompt,
    teardownPropagationSyncPolling,
} = useAppIdentityPropagation({
    config,
    appInfo,
    bootVersionSignature,
    hasCheckedForModals,
    skipChangelogAfterTutorial,
    tutorialModal,
    changelogModal,
    channelPromptModal,
    displayName,
    identitySaveTimer,
    lxmfQrDataUrl,
    showLxmfQr,
    propagationNodeStatus,
    propagationSyncResult,
    userInitiatedPropagationSync,
    inboundDeliveryCount,
    isSyncingPropagationNode,
    isDarkTheme,
    router,
    t,
    i18n,
    maybeShowAndroidStorageUpgrade: () => shellModalDeferred.maybeShowAndroidStorageUpgrade?.(),
    maybeShowPostInstallPrompt: () => shellModalDeferred.maybeShowPostInstallPrompt?.(),
    updatePropagationNodeStatus,
});

shellChromeDeferred.syncPropagationNode = syncPropagationNode;
shellChromeDeferred.toggleTheme = toggleTheme;

const { handleProtocolLink, handleKeyboardShortcut } = useAppProtocolLinks({
    router,
    t,
    composeNewMessage,
    syncPropagationNode,
    commandPalette,
    isSidebarCollapsed,
});

const {
    startShellAuthWatch,
    stopShell,
    startShellPollIntervals,
    resyncShellAfterWebsocketReconnect,
    maybeNavigateNetworkRecovery,
    onRestartBackend,
    onOpenInterfacesForRecovery,
    onOpenSettingsForRecovery,
    onDismissLanBindNoAuthBanner,
    onDismissInsecureRemoteAccessBanner,
    onOpenBackupsForRecovery,
    onAutoRecoverDatabase,
    onRecoverNetwork,
    onViewBackendCrashReport,
    onAndroidStorageUpgradeCompleted,
    applyAppearanceThemeFromConfig,
    applyShellAppearance,
    clearShellAuthWatch,
    maybeShowAndroidStorageUpgrade,
    maybeShowPostInstallPrompt,
    applyIdentitySwitched,
    handleActiveSessionsUpdated,
    getShellWsHandlers,
    onIdentitySwitchedApplyShell,
    onIdentitySwitchingAbortShell,
} = useAppShellLifecycle({
    reloadInterval,
    appInfoInterval,
    unreadCountInterval,
    liveTransportReady,
    wsLiveSyncHandle,
    lastAnnouncedTick,
    isSwitchingIdentity,
    shellRunning,
    config,
    displayName,
    appInfo,
    lanBindNoAuthBannerDismissed,
    insecureRemoteAccessBannerDismissed,
    activeCall,
    initiationStatus,
    initiationTargetHash,
    initiationTargetName,
    ringtonePlayer,
    backendRestarting,
    networkRecovering,
    databaseAutoRecovering,
    identitySwitchDedupeHash,
    identitySwitchDedupeAt,
    shellWsHandlerCleanups,
    multiSessionWarningActive,
    skipChangelogAfterTutorial,
    systemPrefersDark,
    rrcEnabled,
    route,
    router,
    t,
    changelogModal,
    tutorialModal,
    androidStorageUpgradePrompt,
    postInstallPromptHost,
    toneGenerator,
    getAppInfo,
    getConfig,
    openLxmfQr,
    sendAnnounce,
    applyAnnouncedEvent,
    syncPropagationNode,
    maybeShowChannelPrompt,
    handleKeyboardShortcut,
    updateTelephoneStatus,
    updatePropagationNodeStatus,
    updateRingtonePlayer,
    playRingtone,
    stopRingtone,
    onWsShellDisconnected,
    onWsShellConnected,
    onWsShellReady,
    resetWsDisconnectBanner,
    telephoneFlight,
});

Object.assign(shellModalDeferred, {
    maybeShowAndroidStorageUpgrade,
    maybeShowPostInstallPrompt,
});
Object.assign(shellLifecycleDeferred, {
    startShellPollIntervals,
    resyncShellAfterWebsocketReconnect,
});

watch(route, (to, from) => {
    isSidebarOpen.value = false;
    // Close tutorial modal if it's open and we navigate away
    // Close tutorial modal if it's open and we navigate away
    if (from && from.name && tutorialModal.value && tutorialModal.value.visible) {
        tutorialModal.value.visible = false;
    }
});

watch(
    config,
    (newConfig) => {
        if (newConfig && newConfig.language) {
            void applyLocale(newConfig.language);
        }
        if (newConfig && newConfig.custom_ringtone_enabled !== undefined) {
            updateRingtonePlayer();
        }
        if (newConfig) {
            applyAppearanceThemeFromConfig(newConfig);
        }
        applyShellAppearance();
        NotificationUtils.syncAndroidNotificationContext(
            listOpenDestinationHashes(),
            Boolean(newConfig?.do_not_disturb_enabled)
        );
    },
    { deep: true }
);

watch(isSidebarCollapsed, (collapsed) => {
    saveFeatureSidebarCollapsed("app", collapsed);
    if (collapsed) {
        discardSidebarNavEdit();
    }
});

onMounted(() => {
    try {
        prewarmEmojiPicker();
        const savedSidebarCollapsed = loadFeatureSidebarCollapsed("app");
        if (savedSidebarCollapsed !== null) {
            isSidebarCollapsed.value = savedSidebarCollapsed;
        }
        sidebarNavLayoutSaved.value = loadAppSidebarNavLayout();
        const v = localStorage.getItem(STORAGE_KEYS.DETAILED_OUTBOUND_SEND_STATUS);
        if (v === "true" || v === "false") {
            useConfigStore().detailedOutboundSendStatus = v === "true";
        }
        const tg = localStorage.getItem(STORAGE_KEYS.MESSAGE_TIMESTAMP_GROUPING_ENABLED);
        if (tg === "true" || tg === "false") {
            useConfigStore().messageTimestampGroupingEnabled = tg === "true";
        }
        const tp = localStorage.getItem(STORAGE_KEYS.OUTBOUND_TRANSFER_PROGRESS_ENABLED);
        if (tp === "true" || tp === "false") {
            useConfigStore().outboundTransferProgressEnabled = tp === "true";
        }
    } catch {
        // ignore
    }
    startShellAuthWatch();
    _networkDegradedRecoveryWatchStop = watch(
        () => [useNetworkStore().networkDegraded, useNetworkStore().networkDegradedError],
        () => {
            maybeNavigateNetworkRecovery();
        }
    );
    maybeNavigateNetworkRecovery();
    unsubscribeSystemTheme.value = subscribeSystemTheme(window, (prefersDark) => {
        systemPrefersDark.value = prefersDark;
        if (config.value?.theme === "system") {
            applyAppearanceThemeFromConfig(config.value);
        }
    });
    applyShellAppearance();
    if (DesktopUtils.isDesktop()) {
        if (typeof window.desktop.onBackendProcessExited === "function") {
            window.desktop.onBackendProcessExited((payload) => {
                onBackendProcessExited(payload);
            });
        }
        window.desktop.onProtocolLink((url) => {
            handleProtocolLink(url);
        });
    }
    window.addEventListener("meshchatx-intent-uri", onAndroidIntentUri);
    window.addEventListener("pointerdown", onRingtoneUnlockGesture, true);
    window.addEventListener("keydown", onRingtoneUnlockGesture, true);
    _unsubOpenConversations = subscribeOpenDestinationHashes((hashes) => {
        NotificationUtils.syncAndroidNotificationContext(hashes, Boolean(config.value?.do_not_disturb_enabled));
    });
    NotificationUtils.syncAndroidNotificationContext(
        listOpenDestinationHashes(),
        Boolean(config.value?.do_not_disturb_enabled)
    );
});
onBeforeUnmount(() => {
    if (identitySaveTimer.value != null) {
        clearTimeout(identitySaveTimer.value);
        identitySaveTimer.value = null;
    }
    clearShellAuthWatch();
    teardownPropagationSyncPolling();
    stopShell();
    clearWsShellUiTimers();
    if (endedTimeout.value) clearTimeout(endedTimeout.value);
    stopRingtone();
    toneGenerator.value.stop();
    window.removeEventListener("meshchatx-intent-uri", onAndroidIntentUri);
    window.removeEventListener("pointerdown", onRingtoneUnlockGesture, true);
    window.removeEventListener("keydown", onRingtoneUnlockGesture, true);
    if (typeof _unsubOpenConversations === "function") {
        _unsubOpenConversations();
        _unsubOpenConversations = null;
    }
    if (typeof _networkDegradedRecoveryWatchStop === "function") {
        _networkDegradedRecoveryWatchStop();
        _networkDegradedRecoveryWatchStop = null;
    }
    if (typeof unsubscribeSystemTheme.value === "function") {
        unsubscribeSystemTheme.value();
        unsubscribeSystemTheme.value = null;
    }
});

defineExpose({
    config,
    displayName,
    enterSidebarNavEdit,
    flushIdentitySave,
    identitySidebarLabel,
    isShowingAnnounceSection,
    isSidebarCollapsed,
    isShowingMoreNav,
    isSidebarNavEditing,
    lastAnnouncedTick,
    moreNavItems,
    onDisplayNameUpdate,
    onSidebarNavReorder,
    primaryNavGroups,
    startShellPollIntervals,
});
</script>

<style>
@reference "../style.css";
.banished-overlay {
    @apply absolute inset-0 z-100 flex items-center justify-center overflow-hidden pointer-events-none rounded-[inherit];
    background: rgba(220, 38, 38, 0.12);
    backdrop-filter: blur(3px) saturate(180%);
}

.banished-text {
    @apply font-black tracking-[0.3em] uppercase pointer-events-none opacity-40;
    font-size: clamp(1.5rem, 8vw, 6rem);
    color: #dc2626;
    transform: rotate(-12deg);
    text-shadow: 0 0 15px rgba(220, 38, 38, 0.4);
    border: 0.2em solid #dc2626;
    padding: 0.15em 0.4em;
    border-radius: 0.15em;
    background: rgba(255, 255, 255, 0.05);
}

.fade-blur-enter-active,
.fade-blur-leave-active {
    transition: all 0.5s ease;
}

.fade-blur-enter-from,
.fade-blur-leave-to {
    opacity: 0;
    backdrop-filter: blur(0);
}
</style>
