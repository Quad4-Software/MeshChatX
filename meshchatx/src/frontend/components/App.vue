<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div
        :class="{ dark: isDarkTheme }"
        class="h-dvh min-h-0 w-full flex flex-col transition-colors"
        :style="shellCanvasStyle"
    >
        <a v-if="showMainShell" href="#main-content" class="skip-link">{{ $t("app.skip_to_content") }}</a>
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
            <main
                v-if="isPopoutMode"
                id="main-content"
                class="flex flex-1 h-full w-full overflow-hidden transition-colors"
                :style="shellCanvasStyle"
            >
                <RouterView class="flex-1" />
            </main>

            <template v-else>
                <header
                    class="z-100 flex shrink-0 bg-sem-surface border-sem-border border-b min-h-12 sm:min-h-14 shadow-xs transition-colors pt-[env(safe-area-inset-top,0px)]"
                >
                    <div
                        class="flex w-full min-h-12 sm:min-h-14 flex-wrap items-center gap-0 overflow-x-hidden no-scrollbar pl-2 pr-2 sm:flex-nowrap sm:overflow-x-auto sm:ps-0 sm:pe-3"
                    >
                        <button
                            type="button"
                            class="sm:hidden shrink-0 mr-2 inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-sem-fg-muted hover:text-sem-fg"
                            @click="isSidebarOpen = !isSidebarOpen"
                        >
                            <MaterialDesignIcon :icon-name="isSidebarOpen ? 'close' : 'menu'" class="size-6" />
                        </button>
                        <div class="flex min-w-0 flex-1 items-center gap-2 sm:flex-initial sm:gap-3">
                            <div class="hidden shrink-0 justify-start sm:flex sm:w-12 sm:justify-center">
                                <div
                                    class="flex h-10 w-10 cursor-pointer items-center justify-center overflow-hidden rounded-xl sm:h-12 sm:w-12"
                                    @click="onAppNameClick"
                                >
                                    <img
                                        class="h-9 w-9 max-h-full max-w-full object-contain sm:h-11 sm:w-11"
                                        :src="logoUrl"
                                        alt=""
                                    />
                                </div>
                            </div>
                            <div class="hidden min-w-0 leading-tight sm:block">
                                <div
                                    class="font-semibold cursor-pointer text-sem-fg hover:text-sem-accent transition-colors tracking-tight text-base"
                                    @click="onAppNameClick"
                                >
                                    {{ $t("app.name") }}
                                </div>
                                <div class="text-xs text-sem-fg-muted">
                                    {{ $t("app.tagline") }}
                                </div>
                            </div>
                        </div>
                        <div
                            class="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1 mr-0 sm:mr-2"
                        >
                            <button
                                type="button"
                                class="relative hidden sm:inline-flex rounded-full p-1.5 text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                                :title="themeToggleTitle"
                                @click="toggleTheme"
                            >
                                <MaterialDesignIcon :icon-name="themeToggleIcon" class="w-5 h-5" />
                            </button>
                            <LanguageSelector class="hidden sm:block" @language-change="onLanguageChange" />
                            <button
                                type="button"
                                class="hidden sm:inline-flex rounded-full p-1.5 text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                                :title="commandPaletteTitle"
                                :aria-label="commandPaletteTitle"
                                data-testid="header-command-palette"
                                @click="openCommandPalette"
                            >
                                <MaterialDesignIcon icon-name="magnify" class="w-5 h-5" />
                            </button>
                            <template v-for="item in topNavItems" :key="item.id">
                                <LanguageSelector
                                    v-if="item.action === 'languageSelector'"
                                    :data-testid="`header-nav-${item.id}`"
                                    @language-change="onLanguageChange"
                                />
                                <button
                                    v-else
                                    type="button"
                                    class="relative inline-flex rounded-full p-2 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:p-1.5 items-center justify-center text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                                    :class="{ 'text-sem-accent': $route.name === item.route?.name }"
                                    :title="
                                        item.action === 'syncMessages'
                                            ? isSyncingPropagationNode
                                                ? $t('app.syncing')
                                                : $t(item.labelKey)
                                            : $t(item.labelKey)
                                    "
                                    :aria-label="
                                        item.action === 'syncMessages'
                                            ? isSyncingPropagationNode
                                                ? $t('app.syncing')
                                                : $t(item.labelKey)
                                            : $t(item.labelKey)
                                    "
                                    :data-testid="`header-nav-${item.id}`"
                                    @click="onNavItemClick(item)"
                                >
                                    <span v-if="item.action === 'syncMessages'" class="relative inline-flex size-5">
                                        <MaterialDesignIcon icon-name="email-outline" class="size-5" />
                                        <MaterialDesignIcon
                                            :icon-name="propagationSyncOverlayIcon"
                                            class="absolute -top-1 -right-1.5 size-3 rounded-full bg-sem-canvas"
                                            :class="{
                                                'animate-spin-reverse text-sem-info': isSyncingPropagationNode,
                                                'text-sem-success':
                                                    !isSyncingPropagationNode && propagationSyncResult === 'success',
                                                'text-sem-danger':
                                                    !isSyncingPropagationNode && propagationSyncResult === 'error',
                                                'text-sem-fg-muted':
                                                    !isSyncingPropagationNode && propagationSyncResult == null,
                                            }"
                                        />
                                    </span>
                                    <MaterialDesignIcon v-else :icon-name="item.icon" class="w-5 h-5" />
                                    <span
                                        v-if="navBadgeCount(item) > 0"
                                        class="absolute -top-0.5 -right-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-sem-action-danger px-1 text-[10px] font-bold leading-none text-sem-action-danger-text"
                                    >
                                        {{ navBadgeText(item) }}
                                    </span>
                                </button>
                            </template>
                            <button
                                v-if="inboundDeliveryCount > 0"
                                type="button"
                                class="sm:hidden rounded-full p-2 min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-sem-warning hover:bg-sem-warning/15 dark:hover:bg-sem-warning/15 transition-colors"
                                :title="$t('app.cancel_inbound_deliveries')"
                                @click="cancelInboundDeliveries"
                            >
                                <MaterialDesignIcon icon-name="close-circle-outline" class="w-5 h-5" />
                            </button>
                            <button
                                v-if="inboundDeliveryCount > 0"
                                type="button"
                                class="hidden sm:flex rounded-full"
                                @click="cancelInboundDeliveries"
                            >
                                <span
                                    class="flex items-center text-sem-warning dark:text-sem-warning bg-sem-warning/15 border border-sem-warning dark:border-sem-warning hover:border-sem-warning dark:hover:border-amber-500/60 px-2.5 py-1.5 rounded-full shadow-xs transition"
                                >
                                    <MaterialDesignIcon icon-name="close-circle-outline" class="size-5" />
                                    <span class="hidden sm:inline-block my-auto mx-1 text-sm font-medium">{{
                                        $t("app.cancel_inbound_deliveries_count", { count: inboundDeliveryCount })
                                    }}</span>
                                </span>
                            </button>
                            <button
                                type="button"
                                class="inline-flex rounded-full min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-center"
                                :title="$t('app.compose')"
                                :aria-label="$t('app.compose')"
                                data-testid="header-compose"
                                @click="composeNewMessage"
                            >
                                <span
                                    class="flex items-center rounded-full border border-sem-action-primary bg-sem-action-primary px-2.5 py-1.5 text-sem-action-primary-text shadow-xs transition hover:bg-sem-action-primary-hover"
                                >
                                    <MaterialDesignIcon icon-name="email" class="size-5" />
                                    <span class="hidden sm:inline-block my-auto mx-1 text-sm font-semibold">{{
                                        $t("app.compose")
                                    }}</span>
                                </span>
                            </button>
                        </div>
                    </div>
                </header>

                <!-- middle -->
                <div
                    ref="middle"
                    class="relative flex flex-1 w-full overflow-hidden transition-colors"
                    :style="shellCanvasStyle"
                >
                    <!-- sidebar backdrop for mobile -->
                    <div
                        v-if="isSidebarOpen"
                        class="absolute inset-0 z-65 bg-black/20 backdrop-blur-xs sm:hidden"
                        @click="isSidebarOpen = false"
                    ></div>

                    <!-- sidebar -->
                    <div
                        class="absolute inset-y-0 left-0 z-70 transform transition-all duration-300 ease-in-out sm:relative sm:inset-auto sm:z-0 sm:flex sm:translate-x-0"
                        :class="[
                            isSidebarOpen ? 'translate-x-0' : '-translate-x-full',
                            isSidebarCollapsed ? 'w-14' : 'w-80 md:max-lg:w-64 lg:w-80',
                        ]"
                    >
                        <div
                            class="flex h-full w-full flex-col overflow-y-auto border-r border-sem-border bg-sem-canvas"
                        >
                            <!-- toggle button for desktop (h-10 aligns with Messages/Nomad collapse rows) -->
                            <div
                                class="h-10 shrink-0 items-center gap-1 border-b border-sem-border px-2"
                                :class="[
                                    isSidebarNavEditing && !isSidebarCollapsed ? 'flex' : 'hidden sm:flex',
                                    isSidebarCollapsed ? 'justify-center' : 'justify-end',
                                ]"
                            >
                                <button
                                    v-if="isSidebarNavEditing && !isSidebarCollapsed"
                                    type="button"
                                    class="p-1.5 rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                                    data-testid="sidebar-nav-layout-save"
                                    :title="$t('common.save')"
                                    :aria-label="$t('common.save')"
                                    @click="saveSidebarNavLayout"
                                >
                                    <MaterialDesignIcon icon-name="content-save" class="size-5" />
                                </button>
                                <button
                                    type="button"
                                    class="p-1.5 rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted transition-colors hidden sm:inline-flex"
                                    @click="isSidebarCollapsed = !isSidebarCollapsed"
                                >
                                    <MaterialDesignIcon
                                        :icon-name="isSidebarCollapsed ? 'chevron-right' : 'chevron-left'"
                                        class="size-5"
                                    />
                                </button>
                            </div>

                            <!-- mobile-only quick settings row (theme + language) -->
                            <div
                                class="sm:hidden flex items-center justify-between gap-2 px-3 py-2 border-b border-sem-border"
                            >
                                <button
                                    type="button"
                                    class="flex items-center gap-2 flex-1 rounded-lg px-2 py-1.5 text-sm font-medium text-sem-fg hover:bg-sem-surface-muted transition-colors"
                                    :title="themeToggleTitle"
                                    @click="toggleTheme"
                                >
                                    <MaterialDesignIcon :icon-name="themeToggleIcon" class="w-5 h-5 shrink-0" />
                                    <span class="truncate">{{ themeToggleTitle }}</span>
                                </button>
                                <LanguageSelector @language-change="onLanguageChange" />
                            </div>

                            <template v-if="useGroupedAppSidebar">
                                <AppSidebarNav
                                    :primary-nav-groups="primaryNavGroups"
                                    :more-nav-items="moreNavItems"
                                    :is-collapsed="isSidebarCollapsed"
                                    :is-editing="isSidebarNavEditing"
                                    :is-showing-more-nav="isShowingMoreNav"
                                    :unread-conversations-count="unreadConversationsCount"
                                    :relay-chat-unread-count="relayChatUnreadCount"
                                    :missed-calls-count="missedCallsCount"
                                    @more-toggle="onMoreNavToggle"
                                    @edit-start="enterSidebarNavEdit"
                                    @nav-reorder="onSidebarNavReorder"
                                />
                            </template>
                            <AppSidebarClassicNav
                                v-else
                                :nav-items="visibleNavItems"
                                :is-collapsed="isSidebarCollapsed"
                                :is-editing="isSidebarNavEditing"
                                :unread-conversations-count="unreadConversationsCount"
                                :relay-chat-unread-count="relayChatUnreadCount"
                                :missed-calls-count="missedCallsCount"
                                @edit-start="enterSidebarNavEdit"
                                @nav-reorder="onSidebarNavReorder"
                            />

                            <div>
                                <AppSidebarAccountFooter
                                    v-if="config && useGroupedAppSidebar"
                                    :config="config"
                                    :display-name="displayName"
                                    :identity-label="identitySidebarLabel"
                                    :last-announced-label="lastAnnouncedSidebarLabel"
                                    :is-collapsed="isSidebarCollapsed"
                                    @update:display-name="onDisplayNameUpdate"
                                    @save-identity="flushIdentitySave"
                                    @send-announce="sendAnnounce"
                                    @announce-interval-change="onAnnounceIntervalChange"
                                    @copy-value="copyValue"
                                    @open-lxmf-qr="openLxmfQr"
                                />
                                <AppSidebarClassicFooter
                                    v-else-if="config"
                                    :config="config"
                                    :display-name="displayName"
                                    :identity-label="identitySidebarLabel"
                                    :last-announced-label="lastAnnouncedSidebarLabel"
                                    :is-collapsed="isSidebarCollapsed"
                                    @update:display-name="onDisplayNameUpdate"
                                    @save-identity="flushIdentitySave"
                                    @send-announce="sendAnnounce"
                                    @announce-interval-change="onAnnounceIntervalChange"
                                    @copy-value="copyValue"
                                    @open-lxmf-qr="openLxmfQr"
                                />

                                <div v-if="appInfo?.version" class="shrink-0 border-t border-sem-border bg-sem-canvas">
                                    <RouterLink
                                        :to="{ name: 'about' }"
                                        class="flex items-center gap-2 py-2 text-[10px] font-mono text-sem-fg-muted transition-colors hover:text-sem-fg text-sem-fg-muted dark:hover:text-sem-fg-secondary focus-ring-inset"
                                        :class="isSidebarCollapsed ? 'justify-center px-0' : 'justify-start px-3'"
                                        data-testid="sidebar-app-version"
                                        :title="sidebarVersionTitle"
                                    >
                                        <MaterialDesignIcon
                                            v-if="isSidebarCollapsed"
                                            icon-name="information-outline"
                                            class="size-4"
                                        />
                                        <template v-else>
                                            <span>{{ sidebarVersionLabel }}</span>
                                            <span
                                                v-if="sidebarChannelLabel"
                                                class="inline-flex h-4 items-center rounded-xs px-1.5 text-[9px] font-black uppercase tracking-tighter"
                                                :class="sidebarChannelBadgeClass"
                                                data-testid="sidebar-channel-badge"
                                            >
                                                {{ sidebarChannelLabel }}
                                            </span>
                                        </template>
                                    </RouterLink>
                                </div>
                            </div>
                        </div>
                    </div>

                    <main id="main-content" class="flex flex-1 min-w-0 overflow-hidden">
                        <RouterView
                            v-slot="{ Component, route: viewRoute }"
                            class="flex-1 min-w-0 h-full bg-sem-canvas"
                        >
                            <template v-if="Component">
                                <KeepAlive>
                                    <component
                                        :is="Component"
                                        v-if="viewRoute.meta.keepAlive"
                                        :key="viewRoute.name"
                                        class="flex-1 min-w-0 h-full bg-sem-canvas"
                                    />
                                </KeepAlive>
                                <Transition name="route-view-fade" mode="out-in">
                                    <component
                                        :is="Component"
                                        v-if="!viewRoute.meta.keepAlive"
                                        :key="viewRoute.meta.stableKey ? viewRoute.name : viewRoute.fullPath"
                                        class="flex-1 min-w-0 h-full bg-sem-canvas"
                                    />
                                </Transition>
                            </template>
                        </RouterView>
                    </main>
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

        <!-- LXMF QR modal -->
        <div
            v-if="showLxmfQr"
            class="fixed inset-0 z-190 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
            @click.self="showLxmfQr = false"
        >
            <div class="w-full max-w-sm bg-sem-surface rounded-2xl shadow-2xl overflow-hidden">
                <div class="px-4 py-3 border-b border-sem-border flex items-center justify-between">
                    <h3 class="text-sm font-semibold text-sem-fg">Identity QR (LXMA)</h3>
                    <button
                        type="button"
                        class="text-sem-fg-muted hover:text-sem-fg transition-colors"
                        @click="showLxmfQr = false"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-5" />
                    </button>
                </div>
                <div class="p-4 space-y-3">
                    <div class="flex justify-center">
                        <img
                            v-if="lxmfQrDataUrl"
                            :src="lxmfQrDataUrl"
                            alt="LXMF QR"
                            class="w-48 h-48 bg-sem-surface rounded-xl border border-sem-border"
                        />
                    </div>
                    <div
                        v-if="config?.lxmf_address_hash"
                        class="text-xs font-mono text-sem-fg-secondary text-center wrap-break-word"
                    >
                        {{ getMyIdentityUri() }}
                    </div>
                    <div class="flex justify-center">
                        <button
                            type="button"
                            class="px-3 py-1.5 text-xs font-semibold text-sem-accent hover:underline"
                            @click="copyIdentityUri"
                        >
                            {{ $t("common.copy") }}
                        </button>
                    </div>
                </div>
            </div>
        </div>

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
import { applyAuthStatusToStores, fetchAuthStatus } from "../js/authSessionSync.js";
import { countRelayMentions } from "../js/relayMentionCount.js";
import { isRetryableHttpError } from "../js/httpRetry.js";
import Utils from "../js/Utils";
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
import {
    MEMORY_WARNING_TOAST_KEY,
    evaluateClientHeapSample,
    handleHealthWarningPayload,
    markMemoryWarningDismissed,
    showMemoryWarningToastIfNeeded,
} from "../js/healthMemoryWarning.js";
import {
    HEAP_SAMPLE_MS,
    beginLatest,
    documentIsHidden,
    isLatest,
    noteVisibilityEdge,
    runSingleFlight,
    shellPollPlan,
    takeVisibleResume,
} from "../js/idlePower.js";
import { showDatabaseHealthIssuesToastIfNeeded, resetDatabaseHealthWarningState } from "../js/databaseHealthWarning.js";
import MaterialDesignIcon from "./MaterialDesignIcon.vue";
import QRCode from "qrcode";
import LanguageSelector from "./LanguageSelector.vue";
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
import AppSidebarAccountFooter from "./layout/AppSidebarAccountFooter.vue";
import AppSidebarNav from "./layout/AppSidebarNav.vue";
import AppSidebarClassicNav from "./layout/AppSidebarClassicNav.vue";
import AppSidebarClassicFooter from "./layout/AppSidebarClassicFooter.vue";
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

const IDENTITY_SAVE_DEBOUNCE_MS = 500;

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

let _shellAuthWatchStop;
let _meshWaitStarted;
let _shellVis;
let _shellResume;
let _telephoneLatest;
let _telephoneFlight;
let _shellVisibilityHandler;
let _clientHeapMemoryTimer;
let _unreadCountTimeout;
let _relayUnreadCountTimeout;
let _pendingConfigSet;
let _isPropagationSyncPolling;
let _propagationSyncPollTimer;
let _networkDegradedRecoveryWatchStop;
let _unsubOpenConversations;
let _propagationSyncResultTimer;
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

function startShellAuthWatch() {
    if (typeof _shellAuthWatchStop === "function") {
        _shellAuthWatchStop();
    }
    _shellAuthWatchStop = watch(
        () => [
            useAuthStore().authSessionResolved,
            useAuthStore().authEnabled,
            useAuthStore().authenticated,
            route?.name,
        ],
        () => applyShellAuthState(),
        {
            immediate: true,
        }
    );
}

function applyShellAuthState() {
    if (!useAuthStore().authSessionResolved) {
        return;
    }
    const needShell = !useAuthStore().authEnabled || (useAuthStore().authenticated && route.name !== "auth");
    if (needShell && !shellRunning.value) {
        if (
            useNetworkStore().networkStarting &&
            !useNetworkStore().networkReady &&
            !useNetworkStore().networkDegraded
        ) {
            waitForMeshThenStartShell();
            return;
        }
        startShell();
    } else if (!needShell && shellRunning.value) {
        stopShell();
    }
}

function waitForMeshThenStartShell() {
    if (_meshWaitStarted) {
        return;
    }
    _meshWaitStarted = true;
    const stopWatch = watch(
        () => [useNetworkStore().networkReady, useNetworkStore().networkDegraded, useNetworkStore().networkStarting],
        () => {
            if (
                useNetworkStore().networkReady ||
                useNetworkStore().networkDegraded ||
                !useNetworkStore().networkStarting
            ) {
                stopWatch();
                _meshWaitStarted = false;
                if (!shellRunning.value) {
                    applyShellAuthState();
                }
            }
        },
        {
            immediate: true,
        }
    );
}

function startShell() {
    if (shellRunning.value) {
        return;
    }
    shellRunning.value = true;
    wsLiveSyncHandle.value = installWsLiveSync({
        connection: LiveTransport,
        onNeedsResync: async () => {
            await resyncShellAfterWebsocketReconnect();
        },
    });
    LiveTransport.on("disconnected", onWsShellDisconnected);
    LiveTransport.on("connected", onWsShellConnected);
    LiveTransport.on("ready", onLiveTransportReady);
    LiveTransport.on("queue_expired", onLiveQueueExpired);
    LiveTransport.on("transport_fallback", onTransportFallback);
    void bootstrapLiveTransport();
    registerShellWsHandlers();
    startClientHeapMemoryWatch();
    GlobalEmitter.on(EMITTER_EVENTS.TOAST_DISMISSED, onToastDismissedShell);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHING_START, onIdentitySwitchingStartShell);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHING_ABORT, onIdentitySwitchingAbortShell);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED_APPLY, onIdentitySwitchedApplyShell);
    GlobalEmitter.on(EMITTER_EVENTS.SYNC_PROPAGATION_NODE, onSyncPropagationNodeShell);
    GlobalEmitter.on(EMITTER_EVENTS.CONFIG_UPDATED, onConfigUpdatedExternally);
    GlobalEmitter.on(EMITTER_EVENTS.KEYBOARD_SHORTCUT, onKeyboardShortcutShell);
    GlobalEmitter.on(EMITTER_EVENTS.BLOCK_STATUS_CHANGED, onBlockStatusChangedShell);
    GlobalEmitter.on(EMITTER_EVENTS.SHOW_CHANGELOG, onShowChangelogShell);
    GlobalEmitter.on(EMITTER_EVENTS.SHOW_TUTORIAL, onShowTutorialShell);
    GlobalEmitter.on(EMITTER_EVENTS.TUTORIAL_FINISHED, onTutorialFinishedShell);
    GlobalEmitter.on(EMITTER_EVENTS.CHANGELOG_CLOSED, onChangelogClosedShell);
    GlobalEmitter.on(EMITTER_EVENTS.NOTIFICATIONS_CHANGED, updateUnreadConversationsCount);
    GlobalEmitter.on("open-lxmf-qr", openLxmfQr);
    GlobalEmitter.on("send-announce", sendAnnounce);
    getAppInfo();
    getConfig();
    getBlockedDestinations();
    getKeyboardShortcuts();
    updateRingtonePlayer();
    updateTelephoneStatus();
    updatePropagationNodeStatus();
    GlobalEmitter.on(BATTERY_SAVER_CHANGED_EVENT, onBatterySaverPrefsChangedShell);
    _shellVis = {
        hidden: documentIsHidden(),
    };
    _shellResume = {
        last: null,
    };
    _telephoneLatest = {
        seq: 0,
    };
    _telephoneFlight = {
        busy: false,
        again: false,
    };
    if (!_shellVisibilityHandler && typeof document !== "undefined") {
        _shellVisibilityHandler = () => onShellDocumentVisibilityChange();
        document.addEventListener("visibilitychange", _shellVisibilityHandler);
    }
    startShellPollIntervals();
    updateUnreadConversationsCount();
    updateRelayChatUnreadCount();
}

async function bootstrapLiveTransport() {
    try {
        const status = await window.api.get(apiPath("/status"));
        const wt = status?.data?.webtransport || {};
        const mode = config.value?.live_transport_mode || "auto";
        LiveTransport.configure({
            mode,
            webtransport: wt,
        });
    } catch {
        LiveTransport.configure({
            mode: config.value?.live_transport_mode || "auto",
            webtransport: {
                server_available: false,
            },
        });
    }
    await LiveTransport.connect();
}

function onLiveTransportReady() {
    liveTransportReady.value = true;
    useNetworkStore().liveTransportReady = true;
    startShellPollIntervals();
    onWsShellReady();
}

function onLiveQueueExpired() {
    ToastUtils.warning(t("app.live_queue_expired"));
}

function onTransportFallback() {
    ToastUtils.warning(t("app.live_transport_fallback_websocket"));
}

function onShellDocumentVisibilityChange() {
    if (!shellRunning.value) {
        return;
    }
    if (!_shellVis) {
        _shellVis = {
            hidden: false,
        };
    }
    const edge = noteVisibilityEdge(_shellVis, documentIsHidden());
    if (!edge.changed) {
        return;
    }
    startShellPollIntervals();
    startClientHeapMemoryWatch();
    if (!edge.becameVisible) {
        return;
    }
    if (!_shellResume) {
        _shellResume = {
            last: null,
        };
    }
    if (!takeVisibleResume(_shellResume)) {
        return;
    }
    updateTelephoneStatus();
    updatePropagationNodeStatus();
    updateUnreadConversationsCount();
    updateRelayChatUnreadCount();
    getAppInfo();
    lastAnnouncedTick.value += 1;
}

function startShellPollIntervals() {
    clearInterval(reloadInterval.value);
    clearInterval(appInfoInterval.value);
    clearInterval(unreadCountInterval.value);
    reloadInterval.value = null;
    appInfoInterval.value = null;
    unreadCountInterval.value = null;
    if (!shellRunning.value) {
        return;
    }
    const prefs = loadBatterySaverPrefs();
    const plan = shellPollPlan({
        liveReady: liveTransportReady.value === true,
        documentHidden: documentIsHidden(),
        callActive: activeCall.value != null,
    });
    if (plan.telephoneMs != null) {
        reloadInterval.value = setInterval(
            () => {
                if (!_telephoneFlight) {
                    _telephoneFlight = {
                        busy: false,
                        again: false,
                    };
                }
                void runSingleFlight(_telephoneFlight, () => pollShellTelephoneOnce());
            },
            applyBackgroundPollInterval(plan.telephoneMs, prefs)
        );
    }
    if (plan.appInfoMs != null) {
        appInfoInterval.value = setInterval(
            () => {
                getAppInfo();
            },
            applyBackgroundPollInterval(plan.appInfoMs, prefs)
        );
    }
    if (plan.unreadMs != null) {
        unreadCountInterval.value = setInterval(
            () => {
                updateUnreadConversationsCount();
                updateRelayChatUnreadCount();
            },
            applyBackgroundPollInterval(plan.unreadMs, prefs)
        );
    }
}

async function pollShellTelephoneOnce() {
    if (!shellRunning.value) {
        return;
    }
    await updateTelephoneStatus();
    if (!shellRunning.value) {
        return;
    }
    await updatePropagationNodeStatus();
    if (!shellRunning.value) {
        return;
    }
    lastAnnouncedTick.value += 1;
    if (documentIsHidden() && activeCall.value == null) {
        startShellPollIntervals();
        startClientHeapMemoryWatch();
    }
}

function onBatterySaverPrefsChangedShell() {
    if (shellRunning.value) {
        startShellPollIntervals();
    }
}

function onToastDismissedShell({ key }) {
    if (key === MEMORY_WARNING_TOAST_KEY) {
        markMemoryWarningDismissed();
    }
}

function startClientHeapMemoryWatch() {
    stopClientHeapMemoryWatch();
    if (documentIsHidden()) {
        return;
    }
    _clientHeapMemoryTimer = setInterval(() => {
        sampleClientHeapMemory();
    }, HEAP_SAMPLE_MS);
    sampleClientHeapMemory();
}

function stopClientHeapMemoryWatch() {
    if (_clientHeapMemoryTimer != null) {
        clearInterval(_clientHeapMemoryTimer);
        _clientHeapMemoryTimer = null;
    }
}

function sampleClientHeapMemory() {
    if (documentIsHidden()) {
        return;
    }
    let memoryInfo;
    try {
        memoryInfo = performance?.memory ?? null;
    } catch {
        memoryInfo = null;
    }
    const result = evaluateClientHeapSample(memoryInfo);
    if (result.shouldWarn) {
        showMemoryWarningToastIfNeeded(ToastUtils, {
            fromClientHeap: true,
        });
    }
}

function stopShell() {
    if (!shellRunning.value) {
        return;
    }
    shellRunning.value = false;
    stopClientHeapMemoryWatch();
    if (_shellVisibilityHandler && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", _shellVisibilityHandler);
        _shellVisibilityHandler = null;
    }
    GlobalEmitter.off(EMITTER_EVENTS.TOAST_DISMISSED, onToastDismissedShell);
    clearInterval(reloadInterval.value);
    reloadInterval.value = null;
    clearInterval(appInfoInterval.value);
    appInfoInterval.value = null;
    clearInterval(unreadCountInterval.value);
    unreadCountInterval.value = null;
    GlobalEmitter.off(BATTERY_SAVER_CHANGED_EVENT, onBatterySaverPrefsChangedShell);
    LiveTransport.off("disconnected", onWsShellDisconnected);
    LiveTransport.off("connected", onWsShellConnected);
    LiveTransport.off("ready", onLiveTransportReady);
    LiveTransport.off("queue_expired", onLiveQueueExpired);
    LiveTransport.off("transport_fallback", onTransportFallback);
    if (wsLiveSyncHandle.value) {
        wsLiveSyncHandle.value.dispose();
        wsLiveSyncHandle.value = null;
    }
    unregisterShellWsHandlers();
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHING_START, onIdentitySwitchingStartShell);
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHING_ABORT, onIdentitySwitchingAbortShell);
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED_APPLY, onIdentitySwitchedApplyShell);
    GlobalEmitter.off(EMITTER_EVENTS.SYNC_PROPAGATION_NODE, onSyncPropagationNodeShell);
    GlobalEmitter.off(EMITTER_EVENTS.CONFIG_UPDATED, onConfigUpdatedExternally);
    GlobalEmitter.off(EMITTER_EVENTS.KEYBOARD_SHORTCUT, onKeyboardShortcutShell);
    GlobalEmitter.off(EMITTER_EVENTS.BLOCK_STATUS_CHANGED, onBlockStatusChangedShell);
    GlobalEmitter.off(EMITTER_EVENTS.SHOW_CHANGELOG, onShowChangelogShell);
    GlobalEmitter.off(EMITTER_EVENTS.SHOW_TUTORIAL, onShowTutorialShell);
    GlobalEmitter.off(EMITTER_EVENTS.TUTORIAL_FINISHED, onTutorialFinishedShell);
    GlobalEmitter.off(EMITTER_EVENTS.CHANGELOG_CLOSED, onChangelogClosedShell);
    GlobalEmitter.off(EMITTER_EVENTS.NOTIFICATIONS_CHANGED, updateUnreadConversationsCount);
    GlobalEmitter.off("open-lxmf-qr", openLxmfQr);
    GlobalEmitter.off("send-announce", sendAnnounce);
    resetWsDisconnectBanner();
    backendRestarting.value = false;
    liveTransportReady.value = false;
    useNetworkStore().liveTransportReady = false;
    LiveTransport.destroy();
}

async function onRestartBackend() {
    if (!window.desktop?.restartBackend) {
        return;
    }
    backendRestarting.value = true;
    try {
        const result = await window.desktop.restartBackend();
        if (!result?.ok) {
            ToastUtils.error(result?.error || t("app.restart_backend_failed"));
            return;
        }
        ToastUtils.info(t("app.restart_backend_started"));
    } catch {
        ToastUtils.error(t("app.restart_backend_failed"));
    } finally {
        backendRestarting.value = false;
    }
}

function onOpenInterfacesForRecovery() {
    router.push({
        name: "interfaces",
    });
}

function onOpenSettingsForRecovery() {
    router.push({
        name: "settings",
    });
}

function onDismissLanBindNoAuthBanner() {
    dismissLanBindNoAuthBanner();
    lanBindNoAuthBannerDismissed.value = true;
}

function onDismissInsecureRemoteAccessBanner() {
    dismissInsecureRemoteAccessBanner();
    insecureRemoteAccessBannerDismissed.value = true;
}

function onOpenBackupsForRecovery() {
    router.push({
        name: "about",
        hash: "#about-database-backups",
    });
}

async function onAutoRecoverDatabase() {
    if (databaseAutoRecovering.value) {
        return;
    }
    if (!(await DialogUtils.confirm(t("about.auto_recover_confirm")))) {
        return;
    }
    databaseAutoRecovering.value = true;
    try {
        const response = await window.api.post(apiPath("/database/auto-recover"), {
            relaunch: true,
        });
        const strategy = response.data?.strategy;
        const msg = response.data?.message;
        if (strategy === "restore_backup") {
            ToastUtils.success(msg || t("about.auto_recover_backup"));
            if (response.data?.requires_relaunch) {
                return;
            }
        } else if (strategy === "sqlite_recovery") {
            ToastUtils.success(msg || t("about.recovery_complete"));
            await onRecoverNetwork();
        } else {
            ToastUtils.error(msg || t("about.auto_recover_failed"));
        }
    } catch (e) {
        const err = e.response?.data?.message || e.response?.data?.error || t("about.auto_recover_failed");
        ToastUtils.error(err);
    } finally {
        databaseAutoRecovering.value = false;
    }
}

function maybeNavigateNetworkRecovery() {
    if (!useNetworkStore().networkDegraded || route?.name === "auth") {
        return;
    }
    const loc = recoveryLocationForNetworkError(useNetworkStore().networkDegradedError);
    if (!loc) {
        return;
    }
    if (loc.name === "about" && route?.name === "about" && route?.hash === "#about-database-backups") {
        return;
    }
    router.push(loc).catch(() => {});
}

async function onRecoverNetwork() {
    if (networkRecovering.value) {
        return;
    }
    networkRecovering.value = true;
    try {
        const response = await window.api.post(apiPath("/reticulum/recover"), {});
        if (response.data?.status?.network_ready) {
            useNetworkStore().networkDegraded = false;
            useNetworkStore().networkDegradedError = null;
            ToastUtils.success(response.data.message || t("app.network_recovered"));
            return;
        }
        const err = response.data?.error || response.data?.message || t("app.network_recover_failed");
        useNetworkStore().networkDegradedError = err;
        ToastUtils.error(err);
    } catch (e) {
        const err = e.response?.data?.error || e.response?.data?.message || t("app.network_recover_failed");
        useNetworkStore().networkDegradedError = err;
        ToastUtils.error(err);
    } finally {
        networkRecovering.value = false;
    }
}

async function onViewBackendCrashReport() {
    if (!window.desktop?.openBackendCrashReport) {
        return;
    }
    try {
        const result = await window.desktop.openBackendCrashReport();
        if (!result?.ok) {
            ToastUtils.error(result?.error || t("app.view_backend_logs_failed"));
        }
    } catch {
        ToastUtils.error(t("app.view_backend_logs_failed"));
    }
}

async function resyncShellAfterWebsocketReconnect() {
    const failed = [];
    const step = async (name, fn) => {
        try {
            await fn();
        } catch {
            failed.push(name);
        }
    };
    await step("authStatus", async () => {
        const status = await fetchAuthStatus(window.api);
        applyAuthStatusToStores(status);
    });
    await step("csrfToken", () => fetchCsrfToken(window.api));
    await step("appInfo", () => getAppInfo());
    await step("config", () => getConfig());
    await step("blockedDestinations", () => getBlockedDestinations());
    await step("keyboardShortcuts", () => getKeyboardShortcuts());
    await step("ringtone", () => updateRingtonePlayer());
    await step("telephoneStatus", () => updateTelephoneStatus());
    await step("propagationStatus", () => updatePropagationNodeStatus());
    if (failed.length) {
        console.warn(`resync after websocket reconnect: failed steps: ${failed.join(", ")}`);
    }
    GlobalEmitter.emit(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, {
        degraded: failed.length > 0,
        failed,
    });
}

function onIdentitySwitchingStartShell() {
    isSwitchingIdentity.value = true;
    setTimeout(() => {
        if (isSwitchingIdentity.value) {
            isSwitchingIdentity.value = false;
        }
    }, 45000);
}

function onIdentitySwitchingAbortShell() {
    isSwitchingIdentity.value = false;
}

function onIdentitySwitchedApplyShell(payload) {
    applyIdentitySwitched(payload).catch(() => {});
}

async function applyIdentitySwitched(json) {
    const hash = json?.identity_hash;
    const endSwitchUi = (aborted = false) => {
        isSwitchingIdentity.value = false;
        if (aborted) {
            GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHING_ABORT);
        }
    };
    if (hash == null || hash === "") {
        endSwitchUi(true);
        return;
    }
    const now = Date.now();
    if (identitySwitchDedupeHash.value === hash && now - identitySwitchDedupeAt.value < 10000) {
        endSwitchUi(false);
        return;
    }
    identitySwitchDedupeHash.value = hash;
    identitySwitchDedupeAt.value = now;
    try {
        if (json?.requires_reauth && useAuthStore().authEnabled) {
            ToastUtils.info(t("identities.sign_in_after_switch"));
            useAuthStore().authenticated = false;
            try {
                await fetchCsrfToken(window.api);
            } catch {
                // Next mutating request will refresh CSRF when auth completes.
            }
            if (route?.name !== "auth") {
                router.push("/auth");
            }
            endSwitchUi(true);
            return;
        }
        ToastUtils.success(t("identities.switched"));
        resetDatabaseHealthWarningState();
        if (wsLiveSyncHandle.value) {
            wsLiveSyncHandle.value.clearCursor();
        }
        useUnreadStore().unreadConversationsCount = 0;
        useUnreadStore().missedCallsCount = 0;
        useUnreadStore().relayChatUnreadCount = 0;
        useIdentityStore().blockedDestinations = [];
        // Config merges keep stale keys from the old identity, and a
        // pending interface-reload banner belongs to the old one too.
        useConfigStore().resetConfig();
        useInterfaceChangesStore().$reset();

        // Drop device-global UI caches that must not follow the new identity.
        clearMessagePanes();
        try {
            if (typeof window !== "undefined" && window.localStorage) {
                window.localStorage.removeItem(STORAGE_KEYS.MICRON_EDITOR_CONTENT);
            }
        } catch {
            // ignore
        }
        try {
            await micronStorage.clearAll();
        } catch {
            // ignore
        }
        await getConfig();
        await updateRingtonePlayer();
        await getAppInfo();
        await getBlockedDestinations();
        updateTelephoneStatus();
        updateUnreadConversationsCount();
        updateRelayChatUnreadCount();
        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, json);
    } catch (e) {
        console.error("applyIdentitySwitched failed", e);
        ToastUtils.error(t("identities.failed_switch"));
        endSwitchUi(true);
        return;
    }
    endSwitchUi(false);
}

function onSyncPropagationNodeShell() {
    syncPropagationNode();
}

function onKeyboardShortcutShell(action) {
    handleKeyboardShortcut(action);
}

function onBlockStatusChangedShell() {
    getBlockedDestinations();
}

function onShowChangelogShell() {
    changelogModal.value?.show();
}

function onShowTutorialShell() {
    skipChangelogAfterTutorial.value = false;
    tutorialModal.value?.show();
}

function onTutorialFinishedShell() {
    skipChangelogAfterTutorial.value = true;
}

function onChangelogClosedShell() {
    maybeShowChannelPrompt();
}

function maybeShowAndroidStorageUpgrade() {
    const prompt = androidStorageUpgradePrompt.value;
    if (!prompt || typeof prompt.showUpgrade !== "function") {
        return false;
    }
    return prompt.showUpgrade();
}

async function maybeShowPostInstallPrompt() {
    const host = postInstallPromptHost.value;
    if (!host || typeof host.showNext !== "function") {
        return false;
    }
    return host.showNext();
}

function onAndroidStorageUpgradeCompleted() {
    // prompt handles restart when user copies to external storage
}

function updateUnreadConversationsCount() {
    if (_unreadCountTimeout) {
        clearTimeout(_unreadCountTimeout);
    }
    _unreadCountTimeout = setTimeout(async () => {
        try {
            const response = await notificationsApi.listNotifications({
                params: {
                    unread: true,
                    limit: 1,
                },
            });
            useUnreadStore().unreadConversationsCount = response.data?.lxmf_total_unread_count ?? 0;
        } catch (e) {
            if (!isRetryableHttpError(e)) {
                console.error("Failed to update unread conversations count", e);
            }
        }
    }, 300);
}

function updateRelayChatUnreadCount() {
    if (!rrcEnabled.value) {
        useUnreadStore().relayChatUnreadCount = 0;
        return;
    }
    if (_relayUnreadCountTimeout) {
        clearTimeout(_relayUnreadCountTimeout);
    }
    _relayUnreadCountTimeout = setTimeout(async () => {
        try {
            const response = await window.api.get(apiPath("/rrc/hubs"));
            const hubs = response.data?.hubs || [];
            useUnreadStore().relayChatUnreadCount = countRelayMentions(hubs);
        } catch (e) {
            if (!isRetryableHttpError(e)) {
                console.error("Failed to update relay chat mention count", e);
            }
        }
    }, 300);
}

function onConfigUpdatedExternally(newConfig) {
    if (!newConfig || typeof newConfig !== "object") {
        return;
    }
    useConfigStore().mergeConfig(newConfig);
    config.value = newConfig;
    displayName.value = newConfig.display_name;
}

function applyAppearanceThemeFromConfig(config) {
    applyAppearanceTheme(config, {
        prefersDark: systemPrefersDark.value,
    });
    applyFontConfig(config);
}

function applyShellAppearance() {
    if (typeof document === "undefined") {
        return;
    }
    const glassOn = config.value?.ui_glass_enabled !== false;
    document.documentElement.dataset.uiGlass = glassOn ? "1" : "0";
}

function getHashPopoutValue() {
    const hash = window.location.hash || "";
    const match = hash.match(/popout=([^&]+)/);
    return match ? decodeURIComponent(match[1]) : null;
}

function registerShellWsHandlers() {
    unregisterShellWsHandlers();
    const handlers = getShellWsHandlers();
    for (const [type, handler] of Object.entries(handlers)) {
        const bound = (payload) => handler(payload);
        onWsEvent(type, bound);
        shellWsHandlerCleanups.value.push(() => offWsEvent(type, bound));
    }
}

function handleActiveSessionsUpdated(json) {
    const count = Number(json?.count ?? 0);
    const warningEnabled =
        json?.warning_enabled !== undefined
            ? json.warning_enabled !== false
            : config.value?.multi_session_warning_enabled !== false;
    const decision = shouldShowMultiSessionToast(
        count,
        warningEnabled,
        multiSessionWarningActive.value,
        json?.sessions
    );
    multiSessionWarningActive.value = decision.warned;
    if (decision.show) {
        ToastUtils.warning(
            t("app.multi_session_warning", {
                count,
            })
        );
    }
}

function unregisterShellWsHandlers() {
    for (const cleanup of shellWsHandlerCleanups.value) {
        cleanup();
    }
    shellWsHandlerCleanups.value = [];
}

function getShellWsHandlers() {
    return {
        error: (json) => {
            const code = json?.code;
            if (code === "auth_required") {
                useAuthStore().authenticated = false;
                if (route?.name !== "auth") {
                    router.push("/auth");
                }
                ToastUtils.error(t("app.live_auth_required"));
                return;
            }
            if (code === "rate_limited") {
                ToastUtils.warning(json?.message || t("app.live_rate_limited"));
                return;
            }
            if (code === "config_set_failed") {
                ToastUtils.error(t("common.save_failed"));
                return;
            }
            if (json?.message) {
                ToastUtils.warning(String(json.message));
            }
        },
        "config.set": (json) => {
            if (json?.status === "success" && json?.request_id && _pendingConfigSet) {
                const pending = _pendingConfigSet;
                if (pending.requestId === json.request_id) {
                    pending.resolve(true);
                    _pendingConfigSet = null;
                }
            }
        },
        [WS_EVENTS.CONFIG]: (json) => {
            const next = json?.config;
            if (next && typeof next === "object") {
                useConfigStore().mergeConfig(next);
                config.value = next;
                displayName.value = next.display_name;
                LiveTransport.configure({
                    mode: next.live_transport_mode || "auto",
                });
            }
        },
        [WS_EVENTS.APP_SESSIONS_UPDATED]: (json) => {
            handleActiveSessionsUpdated(json);
        },
        [WS_EVENTS.KEYBOARD_SHORTCUTS]: (json) => {
            KeyboardShortcuts.setShortcuts(json.shortcuts);
        },
        announced: (json) => {
            applyAnnouncedEvent(json);
        },
        telephone_ringing: (json) => {
            if (config.value?.do_not_disturb_enabled) {
                return;
            }
            if (
                (config.value?.telephone_allow_calls_from_contacts_only || config.value?.block_all_from_strangers) &&
                !json.is_contact
            ) {
                return;
            }
            if (initiationStatus.value) {
                return;
            }
            NotificationUtils.showIncomingCallNotification(json.remote_identity_name || json.remote_identity_hash);
            updateTelephoneStatus();
            playRingtone();
        },
        telephone_missed_call: (json) => {
            NotificationUtils.showMissedCallNotification(json.remote_identity_name || json.remote_identity_hash);
            updateTelephoneStatus();
        },
        telephone_initiation_status: (json) => {
            initiationStatus.value = json.status;
            initiationTargetHash.value = json.target_hash;
            initiationTargetName.value = json.target_name;
            if (initiationStatus.value === "Ringing...") {
                if (config.value?.telephone_tone_generator_enabled) {
                    toneGenerator.value.setVolume(config.value.telephone_tone_generator_volume);
                    toneGenerator.value.playRingback();
                }
            } else if (initiationStatus.value === null) {
                toneGenerator.value.stop();
            }
        },
        new_voicemail: (json) => {
            NotificationUtils.showNewVoicemailNotification(json.remote_identity_name || json.remote_identity_hash);
            updateTelephoneStatus();
        },
        telephone_call_established: () => {
            stopRingtone();
            ringtonePlayer.value = null;
            toneGenerator.value.stop();
            NotificationUtils.cancelIncomingCallNotification();
            updateTelephoneStatus();
            // Ensure CallPage is mounted so Android native audio / web
            // audio can attach after answer from overlay or notification.
            if (route?.name !== "call" || route?.query?.tab !== "phone") {
                router.push({
                    name: "call",
                    query: {
                        tab: "phone",
                    },
                });
            }
        },
        telephone_call_ended: async () => {
            stopRingtone();
            NotificationUtils.cancelIncomingCallNotification();
            ringtonePlayer.value = null;
            if (config.value?.telephone_tone_generator_enabled) {
                toneGenerator.value.setVolume(config.value.telephone_tone_generator_volume);
                toneGenerator.value.playBusyTone();
            }
            await updateTelephoneStatus({
                forceHistoryRefresh: true,
            });
        },
        blocked_destinations: (json) => {
            useIdentityStore().blockedDestinations = json.blocked_destinations || [];
        },
        [WS_EVENTS.RRC_MESSAGE]: (json) => {
            if (json.mention || json.message?.mention) {
                updateRelayChatUnreadCount();
            }
        },
        [WS_EVENTS.RRC_CHANGE]: () => {
            updateRelayChatUnreadCount();
        },
        [WS_EVENTS.LXMF_DELIVERY]: async (json) => {
            if (json.sieve_suppress_notifications) {
                return;
            }
            const lxmfMessage = json.lxmf_message;
            const isIncoming = lxmfMessage?.is_incoming === true;
            const userFacing = isUserFacingLxmfDeliveryMessage(lxmfMessage);
            const sourceHash = deliverySourceHash(json);
            const openHashes = listOpenDestinationHashes();
            const sourceOpen = openHashes.includes(String(sourceHash || "").toLowerCase());
            // Minimized desktop windows often keep hasFocus true while
            // visibilityState is hidden. Require both for "in foreground".
            const hasFocus =
                typeof document !== "undefined" ? document.visibilityState !== "hidden" && document.hasFocus() : true;
            const policyBase = {
                isIncoming,
                sieveSuppress: Boolean(json.sieve_suppress_notifications),
                dnd: Boolean(config.value?.do_not_disturb_enabled),
                hasFocus,
                openDestinationHashes: openHashes,
                sourceHash,
                userFacing,
            };

            // DND suppresses OS notifications and sound only. Unread badge must
            // still refresh so the Messages nav does not freeze while DND is on.
            if (isIncoming && userFacing && !sourceOpen) {
                updateUnreadConversationsCount();
            }
            let playedNotificationSound = false;
            if (shouldPlayMessageSound(policyBase)) {
                playedNotificationSound = await NotificationSoundUtils.play(config.value);
            }
            if (shouldShowOsMessageNotification(policyBase)) {
                NotificationUtils.showNewMessageNotification(
                    json.remote_identity_name,
                    lxmfMessage?.content || lxmfMessage?.title || "",
                    playedNotificationSound,
                    sourceHash
                );
            }
        },
        [WS_EVENTS.LXM_INGEST_URI_RESULT]: async (json) => {
            const handled = await handleLxmIngestUriResult(json, {
                router: router,
                toast: ToastUtils,
            });
            if (handled) {
                return;
            }
            if (json.status === "success") {
                ToastUtils.success(json.message);
            } else if (json.status === "error") {
                ToastUtils.error(json.message);
            } else if (json.status === "warning") {
                ToastUtils.warning(json.message);
            } else {
                ToastUtils.info(json.message);
            }
        },
        database_health_warning: (json) => {
            showDatabaseHealthIssuesToastIfNeeded(json.issues, ToastUtils);
        },
        health_warning: (json) => {
            handleHealthWarningPayload(json, ToastUtils);
        },
        identity_switched: async (json) => {
            await applyIdentitySwitched(json);
        },
        [WS_EVENTS.RNCP_RECEIVE_COMPLETED]: (json) => {
            if (route?.name !== "rncp") {
                const detail =
                    json.status === "completed" && json.saved_path ? json.saved_path : json.error || json.status || "";
                if (json.status === "completed") {
                    ToastUtils.success(`${t("rncp.received_file")}${detail ? ": " + detail : ""}`);
                    if (DesktopUtils.isDesktop()) {
                        DesktopUtils.showNotification(t("rncp.received_file"), detail || "");
                    }
                } else {
                    ToastUtils.error(`${t("rncp.receive_failed")}${detail ? ": " + detail : ""}`);
                }
            }
        },
    };
}

async function getAppInfo() {
    try {
        const response = await window.api.get(apiPath("/app/info"));
        const info = response.data.app_info;
        // A backend restart into a different build leaves cached shell
        // assets stale. Reload once rather than run a mixed-version UI.
        const signature = info ? `${info.version || ""}|${info.git_commit || ""}` : "";
        if (signature && bootVersionSignature.value == null) {
            bootVersionSignature.value = signature;
        } else if (signature && signature !== bootVersionSignature.value) {
            if (!sessionStorage.getItem("meshchatx.version_reload")) {
                sessionStorage.setItem("meshchatx.version_reload", "1");
                window.location.reload();
                return;
            }
        }
        appInfo.value = info;

        // Gate features that need a newer backend - hide/disable UI
        // for capabilities absent from older backends.
        if (info) {
            useConfigStore().backendCapabilities = info.capabilities || {};
            useConfigStore().backendApiVersion = info.api_version ?? 1;
        }
        showDatabaseHealthIssuesToastIfNeeded(appInfo.value.database_health_issues, ToastUtils);

        // check URL params for modal triggers
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.has("show-guide")) {
            tutorialModal.value.show();
            // remove param from URL
            urlParams.delete("show-guide");
            const newUrl = window.location.pathname + (urlParams.toString() ? `?${urlParams.toString()}` : "");
            window.history.replaceState({}, "", newUrl);
        } else if (urlParams.has("changelog")) {
            if (!tutorialModal.value?.visible) {
                changelogModal.value.show();
            }
            // remove param from URL
            urlParams.delete("changelog");
            const newUrl = window.location.pathname + (urlParams.toString() ? `?${urlParams.toString()}` : "");
            window.history.replaceState({}, "", newUrl);
        } else if (!hasCheckedForModals.value) {
            // check if we should show tutorial or changelog (only on first load)
            hasCheckedForModals.value = true;
            if (appInfo.value && !appInfo.value.tutorial_seen) {
                tutorialModal.value.show();
            } else if (maybeShowAndroidStorageUpgrade()) {
                // upgrade prompt for existing internal-storage installs
            } else if (await maybeShowPostInstallPrompt()) {
                // registry prompts for existing users (bump revision to re-show)
            } else if (
                appInfo.value &&
                !skipChangelogAfterTutorial.value &&
                appInfo.value.changelog_seen_version !== "999.999.999" &&
                appInfo.value.changelog_seen_version !== appInfo.value.version
            ) {
                // never stack the changelog over a tutorial that is
                // already on screen. It wins the next check instead
                if (tutorialModal.value?.visible) {
                    return;
                }
                // show changelog if version changed and not silenced forever
                changelogModal.value.show();
            } else if (maybeShowChannelPrompt()) {
                // Testing/Beta one-time prompt after changelog
            }
        }
    } catch (e) {
        // do nothing if failed to load app info
        console.log(e);
    }
}

function maybeShowChannelPrompt() {
    if (!shouldShowChannelPrompt(appInfo.value)) {
        return false;
    }
    const modal = channelPromptModal.value;
    if (!modal || typeof modal.show !== "function") {
        return false;
    }
    return modal.show(appInfo.value) === true;
}

async function getConfig() {
    try {
        const response = await window.api.get(apiPath("/config"));
        const next = response.data?.config;
        if (next && typeof next === "object") {
            useConfigStore().mergeConfig(next);
            config.value = next;
            displayName.value = next.display_name;
        }
    } catch (e) {
        // do nothing if failed to load config
        console.log(e);
    }
}

function applyAnnouncedEvent(json) {
    const identityHash = typeof json?.identity_hash === "string" ? json.identity_hash : "";
    if (identityHash && config.value?.identity_hash && identityHash !== config.value.identity_hash) {
        return;
    }
    const raw = json?.last_announced_at;
    if (raw != null && raw !== "") {
        const ts = Number(raw);
        if (config.value && Number.isFinite(ts)) {
            useConfigStore().mergeConfig({
                last_announced_at: ts,
            });
            config.value = {
                ...config.value,
                last_announced_at: ts,
            };
            return;
        }
    }
    getConfig();
}

async function getBlockedDestinations() {
    try {
        const response = await window.api.get(apiPath("/blocked-destinations"));
        useIdentityStore().blockedDestinations = response.data.blocked_destinations || [];
    } catch (e) {
        console.log("Failed to load blocked destinations:", e);
    }
}

async function getKeyboardShortcuts() {
    LiveTransport.send(
        JSON.stringify({
            type: "keyboard_shortcuts.get",
        })
    );
}

async function sendAnnounce() {
    try {
        await window.api.post(apiPath("/announce"));
        ToastUtils.success(t("app.announce_sent"));
    } catch (e) {
        ToastUtils.error(t("app.failed_announce"));
        console.log(e);
    }
    await getConfig();
}

async function copyValue(value, label) {
    if (!value) return;
    try {
        await navigator.clipboard.writeText(value);
        ToastUtils.success(`${label} copied`);
    } catch {
        ToastUtils.success(value);
    }
}

async function openLxmfQr() {
    if (!config.value?.lxmf_address_hash) return;
    try {
        const uri = getMyIdentityUri();
        lxmfQrDataUrl.value = await QRCode.toDataURL(uri, {
            margin: 1,
            scale: 6,
        });
        showLxmfQr.value = true;
    } catch {
        ToastUtils.error(t("common.error"));
    }
}

function getMyIdentityUri() {
    if (!config.value?.lxmf_address_hash) return null;
    const publicKey = config.value?.identity_public_key;
    // Bare hash when the pubkey is unknown: lxmf:// is not accepted
    // by every LXMF client, while the 32-hex form is.
    return publicKey ? `lxma://${config.value.lxmf_address_hash}:${publicKey}` : config.value.lxmf_address_hash;
}

async function copyIdentityUri() {
    const uri = getMyIdentityUri();
    if (!uri) return;
    await copyValue(uri, "Identity URI");
}

async function updateConfig(config, label = null) {
    try {
        if (window.api?.patch) {
            const next = await patchServerConfig(config, window.api);
            useConfigStore().mergeConfig(next);
            config.value = {
                ...config.value,
                ...next,
            };
        } else {
            const requestId = `cfg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            const ok = await new Promise((resolve) => {
                const timer = setTimeout(() => {
                    if (_pendingConfigSet?.requestId === requestId) {
                        _pendingConfigSet = null;
                    }
                    resolve(false);
                }, 8000);
                _pendingConfigSet = {
                    requestId,
                    resolve: (value) => {
                        clearTimeout(timer);
                        resolve(value);
                    },
                };
                LiveTransport.sendQueued(
                    JSON.stringify({
                        type: "config.set",
                        config: config,
                        request_id: requestId,
                    })
                );
            });
            if (!ok) {
                throw new Error("config.set failed or timed out");
            }
            useConfigStore().mergeConfig(config);
            config.value = {
                ...config.value,
                ...config,
            };
        }
        if (label) {
            ToastUtils.success(
                t("app.setting_auto_saved", {
                    label: t(`app.${label.toLowerCase().replace(/ /g, "_")}`),
                })
            );
        }
    } catch (e) {
        console.error(e);
        if (label) {
            ToastUtils.error(t("common.save_failed"));
        }
    }
}

function onDisplayNameUpdate(value) {
    displayName.value = value;
    if (!String(value ?? "").trim()) {
        // An empty field is a step towards typing a new name. Saving
        // it would report a save that changed nothing.
        if (identitySaveTimer.value != null) {
            clearTimeout(identitySaveTimer.value);
            identitySaveTimer.value = null;
        }
        return;
    }
    scheduleIdentitySave();
}

function scheduleIdentitySave() {
    if (identitySaveTimer.value != null) {
        clearTimeout(identitySaveTimer.value);
    }
    identitySaveTimer.value = setTimeout(() => {
        identitySaveTimer.value = null;
        void saveIdentitySettings();
    }, IDENTITY_SAVE_DEBOUNCE_MS);
}

function flushIdentitySave() {
    if (identitySaveTimer.value != null) {
        clearTimeout(identitySaveTimer.value);
        identitySaveTimer.value = null;
    }
    if (!String(displayName.value ?? "").trim()) {
        // Leaving the field empty restores the saved name and says
        // so, instead of silently reverting after a claimed save.
        displayName.value = config.value?.display_name ?? "";
        ToastUtils.info(t("app.display_name_required"));
        return;
    }
    void saveIdentitySettings();
}

async function saveIdentitySettings() {
    const nextName = displayName.value;
    const currentName = config.value?.display_name ?? "";
    if (String(nextName) === String(currentName)) {
        return;
    }
    if (!String(nextName ?? "").trim()) {
        return;
    }
    await updateConfig(
        {
            display_name: nextName,
        },
        "display_name_placeholder"
    );
}

async function onAnnounceIntervalSecondsChange() {
    await updateConfig(
        {
            auto_announce_interval_seconds: config.value.auto_announce_interval_seconds,
        },
        "announce_interval"
    );
}

async function onAnnounceIntervalChange(seconds) {
    if (!config.value) {
        return;
    }
    config.value.auto_announce_interval_seconds = seconds;
    await onAnnounceIntervalSecondsChange();
}

async function toggleTheme() {
    if (!config.value) {
        return;
    }
    const nextTheme = isDarkTheme.value ? "light" : "dark";
    config.value.theme = nextTheme;
    await updateConfig(
        {
            theme: nextTheme,
        },
        "theme"
    );
}

async function applyLocale(langCode) {
    if (!langCode) {
        return;
    }
    const ok = await setLocale(i18n, langCode);
    if (!ok) {
        await setLocale(i18n, "en");
    }
}

async function onLanguageChange(langCode) {
    const code = normalizeUiLocaleCode(langCode);
    // Switch UI first so a slow or failed PATCH cannot leave the shell stuck on English.
    await applyLocale(code);
    await updateConfig(
        {
            language: code,
        },
        "language"
    );
}

async function composeNewMessage() {
    // go to messages route
    await router.push({
        name: "messages",
    });

    // emit global event handled by MessagesPage
    GlobalEmitter.emit(EMITTER_EVENTS.COMPOSE_NEW_MESSAGE);
}

function emitPropagationSyncState() {
    GlobalEmitter.emit(EMITTER_EVENTS.PROPAGATION_SYNC_STATE, {
        syncing: isSyncingPropagationNode.value,
        result: propagationSyncResult.value,
    });
}

function markPropagationSyncResult(result) {
    propagationSyncResult.value = result;
    if (_propagationSyncResultTimer != null) {
        clearTimeout(_propagationSyncResultTimer);
    }
    _propagationSyncResultTimer = setTimeout(() => {
        propagationSyncResult.value = null;
        _propagationSyncResultTimer = null;
        emitPropagationSyncState();
    }, 8000);
    emitPropagationSyncState();
}

async function syncPropagationNode() {
    const propagationSyncToastKey = "propagation-sync-status";
    // ask to stop syncing if already syncing
    if (isSyncingPropagationNode.value) {
        if (await DialogUtils.confirm(t("app.stop_sync_confirm"))) {
            await stopSyncingPropagationNode();
        }
        return;
    }
    userInitiatedPropagationSync.value = true;

    // request sync
    try {
        const preferredHash = config.value?.lxmf_preferred_propagation_node_destination_hash;
        if (preferredHash) {
            // Best-effort path priming. /sync also requests a path.
            // Do not abort sync if this POST fails (stale CSRF / brief offline
            // after a backgrounded web tab).
            try {
                await postRequestPath(window.api, preferredHash);
            } catch {
                // continue to sync
            }
        }
        await window.api.post(apiPath("/lxmf/propagation-node/sync"));
    } catch (e) {
        userInitiatedPropagationSync.value = false;
        markPropagationSyncResult("error");
        const errorMessage = e.response?.data?.message ?? e.response?.data?.error ?? t("app.sync_error_generic");
        if (e.response?.data?.code === "propagation_node_not_configured") {
            ToastUtils.show(errorMessage, "error", 8000, "propagation-node-not-configured", {
                label: t("common.configure"),
                handler: () =>
                    router.push({
                        name: "propagation-nodes",
                    }),
            });
        } else {
            ToastUtils.error(errorMessage);
        }
        return;
    }
    await updatePropagationNodeStatus();

    // Guard to prevent overlapping poll calls
    _isPropagationSyncPolling = false;
    const pollStartedAt = Date.now();
    const propagationSyncPollTimeoutMs = 120000;
    const poll = async () => {
        if (_isPropagationSyncPolling) return;
        _isPropagationSyncPolling = true;
        try {
            await updatePropagationNodeStatus();
            if (isSyncingPropagationNode.value) {
                if (Date.now() - pollStartedAt > propagationSyncPollTimeoutMs) {
                    if (_propagationSyncPollTimer != null) {
                        clearInterval(_propagationSyncPollTimer);
                        _propagationSyncPollTimer = null;
                    }
                    await stopSyncingPropagationNode();
                    userInitiatedPropagationSync.value = false;
                    markPropagationSyncResult("error");
                    ToastUtils.error(
                        t("app.sync_error", {
                            status: propagationSyncStatusLabel("path_timeout"),
                        })
                    );
                    return;
                }
                ToastUtils.loading(propagationSyncLiveToastMessage(), 0, propagationSyncToastKey);
                return;
            }
            if (_propagationSyncPollTimer != null) {
                clearInterval(_propagationSyncPollTimer);
                _propagationSyncPollTimer = null;
            }
            userInitiatedPropagationSync.value = false;
            ToastUtils.dismiss(propagationSyncToastKey);
            const status = propagationNodeStatus.value?.state;
            const messagesReceived = propagationNodeStatus.value?.messages_received ?? 0;
            const messagesStored = propagationNodeStatus.value?.messages_stored ?? 0;
            const deliveryConfirmations = propagationNodeStatus.value?.delivery_confirmations ?? 0;
            const messagesHidden = propagationNodeStatus.value?.messages_hidden ?? 0;
            if (status === "complete" || status === "idle") {
                markPropagationSyncResult("success");
                const base = t("app.sync_complete", {
                    count: messagesReceived,
                });
                const details = `${messagesStored} stored, ${deliveryConfirmations} confirmations, ${messagesHidden} hidden`;
                ToastUtils.success(`${base} (${details})`);
            } else {
                markPropagationSyncResult("error");
                ToastUtils.error(
                    t("app.sync_error", {
                        status: propagationSyncStatusLabel(status),
                    })
                );
            }
        } finally {
            _isPropagationSyncPolling = false;
        }
    };
    if (isSyncingPropagationNode.value) {
        ToastUtils.loading(propagationSyncLiveToastMessage(), 0, propagationSyncToastKey);
        emitPropagationSyncState();
        _propagationSyncPollTimer = setInterval(poll, 500);
    } else {
        userInitiatedPropagationSync.value = false;
    }
    await poll();
}

function propagationSyncStatusLabel(state) {
    if (state == null || state === "") {
        return t("app.propagation_sync_state.unknown");
    }
    const key = `app.propagation_sync_state.${state}`;
    const translated = t(key);
    return translated !== key ? translated : t("app.propagation_sync_state.unknown");
}

function propagationSyncLiveToastMessage() {
    const status = propagationNodeStatus.value?.state ?? "unknown";
    const progress = Math.round(propagationNodeStatus.value?.progress ?? 0);
    return t("app.propagation_sync_live", {
        status: propagationSyncStatusLabel(status),
        progress,
    });
}

async function stopSyncingPropagationNode() {
    const propagationSyncToastKey = "propagation-sync-status";
    try {
        await window.api.post(apiPath("/lxmf/propagation-node/stop-sync"));
    } catch {
        // do nothing on error
    }
    if (_propagationSyncPollTimer != null) {
        clearInterval(_propagationSyncPollTimer);
        _propagationSyncPollTimer = null;
    }
    // Clear the polling guard flag
    _isPropagationSyncPolling = false;
    userInitiatedPropagationSync.value = false;
    ToastUtils.dismiss(propagationSyncToastKey);
    await updatePropagationNodeStatus();
}

async function cancelInboundDeliveries() {
    const count = inboundDeliveryCount.value;
    if (count <= 0) {
        return;
    }
    if (
        !(await DialogUtils.confirm(
            t("app.cancel_inbound_confirm", {
                count,
            })
        ))
    ) {
        return;
    }
    try {
        const response = await window.api.post(apiPath("/lxmf/propagation-node/cancel-inbound"), {});
        const cancelled = response?.data?.cancelled ?? 0;
        ToastUtils.success(
            t("app.cancel_inbound_done", {
                count: cancelled,
            })
        );
        if (response?.data?.inbound_deliveries) {
            propagationNodeStatus.value = {
                ...(propagationNodeStatus.value || {}),
                inbound_delivery_count: response.data.inbound_delivery_count ?? 0,
                inbound_deliveries: response.data.inbound_deliveries,
            };
        } else {
            await updatePropagationNodeStatus();
        }
    } catch (e) {
        ToastUtils.error(e.response?.data?.message ?? t("app.cancel_inbound_failed"));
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

function formatSecondsAgo(seconds) {
    return Utils.formatSecondsAgo(seconds);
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
    if (!_telephoneLatest) {
        _telephoneLatest = {
            seq: 0,
        };
    }
    const seq = beginLatest(_telephoneLatest);
    try {
        // fetch status
        const response = await window.api.get(apiPath("/telephone/status"));
        if (!isLatest(_telephoneLatest, seq)) {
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

function handleProtocolLink(url) {
    try {
        const normalizedUrl = String(url || "").trim();
        if (!normalizedUrl) {
            return;
        }
        if (/^meshchatx:\/\/app\/messages\/?/i.test(normalizedUrl)) {
            router.push({
                name: "messages",
            });
            return;
        }
        if (/^meshchatx:\/\/app\/call\/?/i.test(normalizedUrl)) {
            router.push({
                name: "call",
                query: {
                    tab: "phone",
                },
            });
            return;
        }
        try {
            const u = new URL(normalizedUrl);
            const proto = u.protocol.toLowerCase();
            const host = u.hostname.toLowerCase();
            if ((proto === "meshchatx:" || proto === "meshchat:") && host === "docs") {
                let rel = u.searchParams.get("reticulum") ?? u.searchParams.get("path") ?? "";
                rel = String(rel).trim();
                if (!rel && u.pathname && u.pathname !== "/") {
                    try {
                        rel = decodeURIComponent(u.pathname.replace(/^\/+/, ""));
                    } catch {
                        rel = u.pathname.replace(/^\/+/, "");
                    }
                }
                if (rel) {
                    router.push({
                        name: "documentation",
                        query: {
                            reticulum: encodeURIComponent(rel),
                        },
                    });
                } else {
                    router.push({
                        name: "documentation",
                    });
                }
                return;
            }
        } catch {
            /* not a valid URL, continue */
        }
        if (/^(meshchatx|meshchat):\/\/map\b/i.test(normalizedUrl)) {
            confirmProtocolLinkIngest(normalizedUrl, true);
            return;
        }
        if (/^(meshchatx|meshchat):\/\/relay\b/i.test(normalizedUrl)) {
            openRelayShareLink(normalizedUrl);
            return;
        }
        if (/^(meshchatx|meshchat):\/\//i.test(normalizedUrl)) {
            try {
                const u = new URL(normalizedUrl);
                const host = (u.hostname || "").toLowerCase();
                if (host && !["map", "docs", "relay", "app"].includes(host)) {
                    ToastUtils.error(
                        t("messages.unknown_meshchatx_link", {
                            host,
                        })
                    );
                    return;
                }
            } catch {
                ToastUtils.error(t("messages.unknown_meshchatx_link_generic"));
                return;
            }
        }
        if (/^lxm(a|f)?:\/\//i.test(normalizedUrl) && !/^lxmf:\/\/[0-9a-f]{32}\/?$/i.test(normalizedUrl)) {
            confirmProtocolLinkIngest(normalizedUrl, false);
        }

        // lxma://<hash>:<pubkey> or lxmf://<hash> or rns://<hash>
        const cleanUrl = normalizedUrl
            .replace(/^lxma:\/\//i, "")
            .replace(/^lxmf:\/\//i, "")
            .replace(/^rns:\/\//i, "");
        const hash = cleanUrl.split(":")[0].split("/")[0].replace("/", "");
        if (hash && hash.length === 32) {
            router.push({
                name: "messages",
                params: {
                    destinationHash: hash,
                },
            });
        }
    } catch (e) {
        console.error("Failed to handle protocol link:", e);
    }
}

function confirmProtocolLinkIngest(uri, isMap) {
    const scheme = isMap ? "" : (String(uri).match(/^lxm[af]?:\/\//i) || [""])[0].replace(/:\/\/$/i, "") || "lxm";
    const message = isMap
        ? t("app.confirm_ingest_map_link")
        : t("app.confirm_ingest_message_link", {
              scheme,
              size: Math.max(1, Math.round(String(uri).length / 1024)),
          });
    DialogUtils.confirm(message).then((confirmed) => {
        if (!confirmed) {
            return;
        }
        LiveTransport.send(
            JSON.stringify({
                type: "lxm.ingest_uri",
                uri,
            })
        );
    });
}

async function openRelayShareLink(uri) {
    const parsed = parseRelayUri(uri);
    if (!parsed) {
        ToastUtils.error(t("messages.relay_link_invalid"));
        return;
    }
    if (useConfigStore().config?.rrc_enabled === false) {
        ToastUtils.warning(t("messages.relay_link_disabled"));
        return;
    }
    try {
        const result = await applyRelayShareLink(parsed);
        await router.push({
            name: "relay-chat",
            query: {
                hub: result.hub_hash,
                ...(result.room
                    ? {
                          room: result.room,
                      }
                    : {}),
            },
        });
        ToastUtils.success(t("messages.relay_link_opened"));
    } catch (e) {
        ToastUtils.error(e.response?.data?.message || t("messages.relay_link_failed"));
    }
}

function handleKeyboardShortcut(action) {
    switch (action) {
        case "nav_messages":
            router.push({
                name: "messages",
            });
            break;
        case "nav_nomad":
            router.push({
                name: "nomadnetwork",
            });
            break;
        case "nav_map":
            router.push({
                name: "map",
            });
            break;
        case "nav_paper":
            router.push({
                name: "paper-message",
            });
            break;
        case "nav_archives":
            router.push({
                name: "archives",
            });
            break;
        case "nav_calls":
            router.push({
                name: "call",
            });
            break;
        case "nav_settings":
            router.push({
                name: "settings",
            });
            break;
        case "compose_message":
            composeNewMessage();
            break;
        case "sync_messages":
            syncPropagationNode();
            break;
        case "command_palette":
            commandPalette.value?.toggle();
            break;
        case "toggle_sidebar":
            isSidebarCollapsed.value = !isSidebarCollapsed.value;
            break;
    }
}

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
        startShellPollIntervals();
    },
    onReconnect: () => resyncShellAfterWebsocketReconnect(),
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
    if (typeof _shellAuthWatchStop === "function") {
        _shellAuthWatchStop();
        _shellAuthWatchStop = null;
    }
    if (_propagationSyncPollTimer != null) {
        clearInterval(_propagationSyncPollTimer);
        _propagationSyncPollTimer = null;
    }
    // Clear polling guard flag on unmount
    _isPropagationSyncPolling = false;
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
