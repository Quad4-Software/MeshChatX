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
            :network-starting-label="$t('app.network_starting')"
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
import QRCode from "qrcode";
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

function isNavItemVisible(item) {
    if (!item) {
        return false;
    }
    if (item.visibleWhen === "rrcEnabled") {
        return rrcEnabled.value;
    }
    return true;
}

function navBadgeCount(item) {
    const source = item?.badge?.source;
    if (source === "unreadConversationsCount") {
        return unreadConversationsCount.value;
    }
    if (source === "relayChatUnreadCount") {
        return relayChatUnreadCount.value;
    }
    if (source === "missedCallsCount") {
        return missedCallsCount.value;
    }
    return 0;
}

function navBadgeText(item) {
    const count = navBadgeCount(item);
    const cap = item?.badge?.cap ?? 99;
    return count > cap ? `${cap}+` : String(count);
}

function onNavItemClick(item) {
    if (item.action === "syncMessages") {
        syncPropagationNode();
    } else if (item.action === "toggleTheme") {
        toggleTheme();
    } else if (item.route) {
        router.push(item.route);
    }
}

function enterSidebarNavEdit() {
    if (isSidebarCollapsed.value || isSidebarNavEditing.value) {
        return;
    }
    const view = applyNavLayout(rawVisibleNavItems.value, sidebarNavLayoutSaved.value, {
        includeEmptyGroups: useGroupedAppSidebar.value,
    });
    sidebarNavLayoutDraft.value = captureNavLayout(view.primaryGroups, view.moreItems);
    isSidebarNavEditing.value = true;
    if (useGroupedAppSidebar.value) {
        isShowingMoreNav.value = true;
    }
}

function discardSidebarNavEdit() {
    isSidebarNavEditing.value = false;
    sidebarNavLayoutDraft.value = null;
}

function saveSidebarNavLayout() {
    if (isSidebarCollapsed.value || !isSidebarNavEditing.value) {
        return;
    }
    const layout = sidebarNavLayoutDraft.value;
    if (!layout) {
        discardSidebarNavEdit();
        return;
    }
    saveAppSidebarNavLayout(layout);
    sidebarNavLayoutSaved.value = cloneNavLayout(layout);
    discardSidebarNavEdit();
    ToastUtils.success(t("app.nav_layout_saved"));
}

function onSidebarNavReorder(op) {
    if (!isSidebarNavEditing.value || isSidebarCollapsed.value || !op) {
        return;
    }
    const preservePlacement = !useGroupedAppSidebar.value;
    const items = rawVisibleNavItems.value;
    let layout = sidebarNavLayoutDraft.value;
    if (!layout) {
        return;
    }
    if (op.kind === "item") {
        layout = moveNavItem(layout, op.itemId, op.target, items, {
            preservePlacement,
        });
    } else if (op.kind === "group") {
        layout = moveNavGroup(layout, op.groupId, op.beforeGroupId);
    } else if (op.kind === "item-offset") {
        layout = moveNavItemByOffset(layout, op.itemId, op.delta, items, {
            preservePlacement,
        });
    } else if (op.kind === "group-offset") {
        layout = moveNavGroupByOffset(layout, op.groupId, op.delta);
    }
    sidebarNavLayoutDraft.value = layout;
}

function onMoreNavToggle() {
    if (isSidebarCollapsed.value) {
        router.push({
            name: "about",
        });
        return;
    }
    isShowingMoreNav.value = !isShowingMoreNav.value;
}

function openCommandPalette() {
    const palette = commandPalette.value;
    if (palette && typeof palette.open === "function") {
        void palette.open();
    }
}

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

async function updatePropagationNodeStatus() {
    try {
        const response = await window.api.get(apiPath("/lxmf/propagation-node/status"));
        propagationNodeStatus.value = response.data.propagation_node_status;
        const state = propagationNodeStatus.value?.state;
        if (
            userInitiatedPropagationSync.value &&
            state &&
            ![
                "path_requested",
                "link_establishing",
                "link_established",
                "request_sent",
                "receiving",
                "response_received",
            ].includes(state)
        ) {
            userInitiatedPropagationSync.value = false;
        }
    } catch {
        // do nothing on error
    }
}

async function updateRingtonePlayer() {
    // Stop current player if any
    if (ringtonePlayer.value) {
        ringtonePlayer.value.pause();
        ringtonePlayer.value = null;
    }
    if (config.value?.custom_ringtone_enabled) {
        try {
            const response = await window.api.get(apiPath("/telephone/ringtones/status"));
            const status = response.data;
            if (status.has_custom_ringtone && status.id) {
                ringtonePlayer.value = new Audio(apiPath(`/telephone/ringtones/${status.id}/audio`));
                ringtonePlayer.value.loop = true;
                if (status.volume !== undefined) {
                    ringtonePlayer.value.volume = status.volume;
                }
            }
        } catch (e) {
            console.error("Failed to update ringtone player:", e);
        }
    }
}

function playRingtone() {
    if (!ringtonePlayer.value || ringtoneAutoplayBlocked.value) {
        return;
    }
    if (ringtonePlayer.value.paused) {
        ringtonePlayer.value.play().catch((e) => {
            if (e?.name === "NotAllowedError") {
                // Browser autoplay policy blocked playback until user gesture.
                // Stop retry spam. We retry once user interacts again.
                ringtoneAutoplayBlocked.value = true;
                return;
            }
            console.warn("Failed to play custom ringtone:", e);
        });
    }
}

function stopRingtone() {
    if (ringtonePlayer.value) {
        try {
            ringtonePlayer.value.pause();
            ringtonePlayer.value.currentTime = 0;
        } catch {
            // ignore errors during pause
        }
    }
}

async function updateTelephoneStatus(options = {}) {
    if (!telephoneFlight._telephoneLatest) {
        telephoneFlight._telephoneLatest = {
            seq: 0,
        };
    }
    const seq = beginLatest(telephoneFlight._telephoneLatest);
    try {
        // fetch status
        const response = await window.api.get(apiPath("/telephone/status"));
        if (!isLatest(telephoneFlight._telephoneLatest, seq)) {
            return;
        }
        const oldCall = activeCall.value;
        const newCall = response.data.active_call;

        // update ui
        activeCall.value = newCall;
        const callPresenceChanged = (oldCall != null) !== (newCall != null);
        if (callPresenceChanged && shellRunning.value) {
            startShellPollIntervals();
        }
        if (activeCall.value) {
            toneGenerator.value.stop();
        }
        voicemailStatus.value = response.data.voicemail;
        initiationStatus.value = response.data.initiation_status;
        initiationTargetHash.value = response.data.initiation_target_hash;
        initiationTargetName.value = response.data.initiation_target_name;
        useUnreadStore().missedCallsCount = response.data?.missed_calls_unread_count ?? 0;

        // Update call ended state if needed
        const justEnded = oldCall != null && activeCall.value == null;
        const forceHistory = options.forceHistoryRefresh === true;
        if (justEnded || forceHistory) {
            if (justEnded) {
                lastCall.value = oldCall;
                if (config.value?.telephone_tone_generator_enabled) {
                    toneGenerator.value.setVolume(config.value.telephone_tone_generator_volume);
                    toneGenerator.value.playBusyTone();
                }
            }

            // Trigger history refresh
            GlobalEmitter.emit(EMITTER_EVENTS.TELEPHONE_HISTORY_UPDATED);
            if (justEnded && !wasDeclined.value) {
                isCallEnded.value = true;
            }
            if (justEnded) {
                if (endedTimeout.value) clearTimeout(endedTimeout.value);
                endedTimeout.value = setTimeout(() => {
                    isCallEnded.value = false;
                    wasDeclined.value = false;
                    lastCall.value = null;
                }, 5000);
            }
        }

        // Handle outgoing ringback tone
        if (initiationStatus.value === "Ringing...") {
            if (config.value?.telephone_tone_generator_enabled) {
                toneGenerator.value.setVolume(config.value.telephone_tone_generator_volume);
                toneGenerator.value.playRingback();
            }
        } else if (!initiationStatus.value && !activeCall.value && !isCallEnded.value) {
            // Only stop if we're not ringing, in a call, or just finished a call (busy tone playing)
            toneGenerator.value.stop();
        }

        // Handle power management for calls
        if (DesktopUtils.isDesktop()) {
            if (activeCall.value) {
                window.desktop.setPowerSaveBlocker(true);
            } else if (!initiationStatus.value) {
                window.desktop.setPowerSaveBlocker(false);
            }
        }

        // Handle opening call in separate window if enabled
        if (
            (activeCall.value || initiationStatus.value) &&
            config.value?.desktop_open_calls_in_separate_window &&
            DesktopUtils.isDesktop()
        ) {
            if (!isCallWindowOpen.value && !route.meta.isPopout) {
                isCallWindowOpen.value = true;
                window.open("/call.html", "MeshChatXCallWindow", "width=600,height=800,noopener");
            }
        } else {
            isCallWindowOpen.value = false;
        }

        // Handle ringtone (only for incoming ringing)
        if (activeCall.value?.status === 4 && activeCall.value?.is_incoming) {
            // Call is ringing
            if (!ringtonePlayer.value && config.value?.custom_ringtone_enabled && !isFetchingRingtone.value) {
                isFetchingRingtone.value = true;
                try {
                    const caller_hash = activeCall.value.remote_identity_hash;
                    const ringResponse = await window.api.get(
                        apiPath(`/telephone/ringtones/status?caller_hash=${caller_hash}`)
                    );
                    const status = ringResponse.data;
                    if (status.has_custom_ringtone && status.id) {
                        // Double check if we still need to play it (call might have ended during await)
                        if (activeCall.value?.status === 4) {
                            // Stop any existing player just in case
                            stopRingtone();
                            ringtonePlayer.value = new Audio(apiPath(`/telephone/ringtones/${status.id}/audio`));
                            ringtonePlayer.value.loop = true;
                            if (status.volume !== undefined) {
                                ringtonePlayer.value.volume = status.volume;
                            }
                            playRingtone();
                        }
                    }
                } finally {
                    isFetchingRingtone.value = false;
                }
            } else if (ringtonePlayer.value && activeCall.value?.status === 4) {
                playRingtone();
            }
        } else {
            // Not ringing
            if (ringtonePlayer.value) {
                stopRingtone();
                ringtonePlayer.value = null;
            }
        }

        // Preserve local mute state if we're currently toggling
        if (newCall && oldCall) {
            newCall.is_mic_muted = oldCall.is_mic_muted;
            newCall.is_speaker_muted = oldCall.is_speaker_muted;
        }

        // If call just ended, show ended state for a few seconds
        if (justEnded) {
            // Handled above
        } else if (activeCall.value != null) {
            // if a new call starts, clear ended state
            isCallEnded.value = false;
            wasDeclined.value = false;
            lastCall.value = null;
            if (endedTimeout.value) clearTimeout(endedTimeout.value);
        } else if (!endedTimeout.value) {
            // If no call and no ended state timeout active, ensure everything is reset
            isCallEnded.value = false;
            wasDeclined.value = false;
            lastCall.value = null;
        }
    } catch {
        // do nothing on error
    }
}

function onOverlayHangup() {
    if (activeCall.value && activeCall.value.is_incoming && activeCall.value.status === 4) {
        wasDeclined.value = true;
    }
}

function onToggleMic(isMuted) {
    isMicMuting.value = true;
    if (activeCall.value) {
        activeCall.value.is_mic_muted = isMuted;
    }
    setTimeout(() => {
        isMicMuting.value = false;
    }, 2000);
}

function onToggleSpeaker(isMuted) {
    isSpeakerMuting.value = true;
    if (activeCall.value) {
        activeCall.value.is_speaker_muted = isMuted;
    }
    setTimeout(() => {
        isSpeakerMuting.value = false;
    }, 2000);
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

const showMainShell = computed(() => {
    if (!useAuthStore().authSessionResolved) {
        return false;
    }
    if (route?.name === "auth") {
        return false;
    }
    if (!useAuthStore().authEnabled) {
        return true;
    }
    return useAuthStore().authenticated;
});

const fatalError = computed(() => {
    return fatalErrorState.active;
});

const currentPopoutType = computed(() => {
    if (route?.meta?.popoutType) {
        return route.meta.popoutType;
    }
    return route?.query?.popout ?? getHashPopoutValue();
});

const isPopoutMode = computed(() => {
    return currentPopoutType.value != null;
});

const sidebarDisplayVersion = computed(() => {
    const info = appInfo.value || {};
    if (info.display_version) {
        return info.display_version;
    }
    const base = info.version || "";
    if (info.is_dev_build && base && !String(base).endsWith("-dev")) {
        return `${base}-dev`;
    }
    return base;
});

const sidebarVersionLabel = computed(() => {
    const version = sidebarDisplayVersion.value;
    if (!version) {
        return "";
    }
    const label = t("about.version", {
        version,
    });
    const short =
        appInfo.value?.git_commit_short ||
        (appInfo.value?.git_commit ? String(appInfo.value.git_commit).slice(0, 7) : "");
    if (appInfo.value?.is_dev_build && short) {
        return `${label} ${short}`;
    }
    return label;
});

const sidebarChannel = computed(() => {
    return normalizeReleaseChannel(appInfo.value?.build_channel);
});

const sidebarChannelLabel = computed(() => {
    if (!appInfo.value?.version) {
        return "";
    }
    return t(channelLabelKey(sidebarChannel.value));
});

const sidebarChannelBadgeClass = computed(() => {
    return channelBadgeClass(sidebarChannel.value);
});

const sidebarVersionTitle = computed(() => {
    const base = sidebarVersionLabel.value;
    const channel = sidebarChannelLabel.value;
    if (base && channel) {
        return `${base} (${channel})`;
    }
    return base;
});

const unreadConversationsCount = computed(() => {
    return useUnreadStore().unreadConversationsCount;
});

const relayChatUnreadCount = computed(() => {
    return useUnreadStore().relayChatUnreadCount;
});

const missedCallsCount = computed(() => {
    return useUnreadStore().missedCallsCount;
});

const rrcEnabled = computed(() => {
    return useConfigStore().config?.rrc_enabled !== false;
});

const rawVisibleNavItems = computed(() => {
    return listNavItems().filter((item) => !item.action && isNavItemVisible(item));
});

const rawTopNavItems = computed(() => {
    return listNavItems().filter((item) => isNavItemVisible(item));
});

const topNavItems = computed(() => {
    void topNavLayoutState.itemIds;
    return orderedTopNavItems(rawTopNavItems.value, topNavLayoutState.itemIds);
});

const activeNavLayout = computed(() => {
    if (isSidebarNavEditing.value && sidebarNavLayoutDraft.value) {
        return sidebarNavLayoutDraft.value;
    }
    return sidebarNavLayoutSaved.value;
});

const navLayoutView = computed(() => {
    return applyNavLayout(rawVisibleNavItems.value, activeNavLayout.value, {
        includeEmptyGroups: isSidebarNavEditing.value && useGroupedAppSidebar.value,
    });
});

const visibleNavItems = computed(() => {
    if (!useGroupedAppSidebar.value) {
        return orderItemsByLayout(rawVisibleNavItems.value, activeNavLayout.value);
    }
    const view = navLayoutView.value;
    return [...view.primaryGroups.flatMap((group) => group.items), ...view.moreItems];
});

const moreNavItems = computed(() => {
    return navLayoutView.value.moreItems;
});

const primaryNavGroups = computed(() => {
    return navLayoutView.value.primaryGroups;
});

const useGroupedAppSidebar = computed(() => {
    const layout = config.value?.app_sidebar_layout;
    return layout !== "classic";
});

const commandPaletteTitle = computed(() => {
    return t("command_palette.open_hint");
});

const lastAnnouncedSidebarLabel = computed(() => {
    if (!config.value?.last_announced_at) {
        return "";
    }
    void lastAnnouncedTick.value;
    return formatSecondsAgo(config.value.last_announced_at);
});

const propagationSyncOverlayIcon = computed(() => {
    if (isSyncingPropagationNode.value) {
        return "sync";
    }
    if (propagationSyncResult.value === "success") {
        return "check-circle";
    }
    if (propagationSyncResult.value === "error") {
        return "alert-circle";
    }
    return "sync";
});

const isSyncingPropagationNode = computed(() => {
    // Only treat sync as "running" in the chrome when the user started it.
    // Background auto-sync must not keep the header spinner forever.
    if (!userInitiatedPropagationSync.value) {
        return false;
    }
    return [
        "path_requested",
        "link_establishing",
        "link_established",
        "request_sent",
        "receiving",
        "response_received",
    ].includes(propagationNodeStatus.value?.state);
});

const inboundDeliveryCount = computed(() => {
    const count = propagationNodeStatus.value?.inbound_delivery_count;
    return Number.isFinite(Number(count)) ? Math.max(0, Number(count)) : 0;
});

const activeCallTab = computed(() => {
    return useConfigStore().activeCallTab;
});

const showWsDisconnectedBanner = computed(() => {
    return shellRunning.value && wsDisconnected.value && route?.name !== "auth";
});

const backendOfflineBannerLabel = computed(() => {
    const duration = wsDisconnectedDurationText.value;
    const durationSuffix = duration ? ` · ${duration}` : "";
    if (backendProcessExited.value) {
        const code = backendExitCode.value != null && backendExitCode.value !== "" ? ` (${backendExitCode.value})` : "";
        return `${t("app.backend_process_stopped")}${code}${durationSuffix}`;
    }
    return `${t("app.backend_disconnected")}${durationSuffix}`;
});

const showBackendRecoveryActions = computed(() => {
    return (
        showWsDisconnectedBanner.value &&
        backendProcessExited.value &&
        DesktopUtils.isDesktop() &&
        typeof window.desktop?.restartBackend === "function"
    );
});

const showNetworkDegradedBanner = computed(() => {
    return Boolean(useNetworkStore().networkDegraded) && route?.name !== "auth";
});

const showNetworkStartingBanner = computed(() => {
    return (
        Boolean(useNetworkStore().networkStarting) &&
        !useNetworkStore().networkDegraded &&
        !useNetworkStore().networkReady &&
        route?.name !== "auth"
    );
});

const showLanBindNoAuthBanner = computed(() => {
    return shouldShowLanBindNoAuthBanner({
        dismissed: lanBindNoAuthBannerDismissed.value,
        isDesktop: DesktopUtils.isDesktop(),
        isAndroid: isMeshChatXAndroid(),
        authEnabled: useAuthStore().authEnabled,
        isLoopbackBind: useAuthStore().isLoopbackBind,
        routeName: route?.name,
    });
});

const showInsecureRemoteAccessBanner = computed(() => {
    return shouldShowInsecureRemoteAccessBanner({
        dismissed: insecureRemoteAccessBannerDismissed.value,
        appInfo: appInfo.value,
        routeName: route?.name,
    });
});

const networkDegradedBannerLabel = computed(() => {
    const detail = useNetworkStore().networkDegradedError;
    if (detail && String(detail).trim()) {
        return String(detail).trim();
    }
    return t("app.network_degraded");
});

const showDatabaseRecoveryActions = computed(() => {
    return isDatabaseRecoveryError(useNetworkStore().networkDegradedError);
});

const identitySidebarLabel = computed(() => {
    const raw = displayName.value;
    const name = raw != null && String(raw).trim() !== "" ? String(raw).trim() : "";
    return name || t("app.my_identity");
});

const shellCanvasStyle = computed(() => {
    if (!config.value) {
        return {};
    }
    return {
        backgroundColor: shellCanvasBackgroundStyle(config.value, effectiveThemeMode.value),
    };
});

const effectiveThemeMode = computed(() => {
    return resolveEffectiveTheme(config.value?.theme, systemPrefersDark.value);
});

const isDarkTheme = computed(() => {
    return effectiveThemeMode.value === "dark";
});

const themeToggleIcon = computed(() => {
    if (config.value?.theme === "system") {
        return "theme-light-dark";
    }
    return isDarkTheme.value ? "brightness-6" : "brightness-4";
});

const themeToggleTitle = computed(() => {
    if (config.value?.theme === "system") {
        return t("app.system_theme");
    }
    return isDarkTheme.value ? t("app.light_theme") : t("app.dark_theme");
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
